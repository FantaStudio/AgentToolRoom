import { hash } from 'node:crypto';
import path from 'node:path';
import type { CatalogueEntry, CatalogueFileRef } from '../contracts/catalogue';
import type {
  SkillAutoAction,
  SkillAutoActivity,
  SkillAutoItem,
  SkillAutoOverview,
  SkillAutoRun,
  SkillAutoStatus,
} from '../contracts/skill-auto';
import { revisionKey } from '../contracts/skill-management';
import type { SkillRevision } from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
import { CatalogueFilesBusy, currentFile } from './catalogue-files';
import type { CatalogueFiles } from './catalogue-files';
import type { CatalogueService } from './catalogue-service';
import { prepareImpeccableEngine } from './impeccable-engine';
import type {
  SkillAutoState,
  SkillAutoStore,
  TrackedSkillFolder,
} from './skill-auto-store';
import {
  hasInstallerRecord,
  installSkillVersion,
  readInstalledLock,
} from './skill-lock-write';
import {
  hasSkillName,
  matchesGitSkillFiles,
  observedSkillBlobs,
  readSkillPackage,
  skillPackageFingerprint,
} from './skill-package';
import type { SkillFile } from './skill-package';
import { fetchSkillVersion } from './skill-updates';
import type { SkillVersion } from './skill-updates';

const minute = 60_000;
const interval = 24 * 60 * minute;
const retryInterval = 60 * minute;
const resultVisibilityMs = 10_000;

function sourceKey({ repository, path: file, ref }: SkillRevision) {
  return hash(
    'sha256',
    JSON.stringify([
      repository.toLowerCase().replace(/\.git$/u, ''),
      file,
      ref ?? 'HEAD',
    ]),
  );
}

function sourceFor(entry: CatalogueEntry, state: SkillAutoState) {
  if (entry.skill?.origin === 'installed') return entry.skill.revision;
  if (entry.skill?.origin !== 'unknown') return null;
  const tracked = state.folders[entry.sourcePath];
  return tracked?.kind === 'copy' && tracked.name === entry.name
    ? tracked.revision
    : null;
}

type Target = { entry: CatalogueEntry; revision: SkillRevision };
type Prepared = {
  entry: CatalogueEntry;
  file: string;
  record: TrackedSkillFolder;
  blobs: ReturnType<typeof observedSkillBlobs>;
};
type GroupRun = {
  state: SkillAutoRun['state'];
  records: Record<string, TrackedSkillFolder>;
};
type ReportStage = (stage: SkillAutoActivity['stage']) => void;

function skillGroups(
  entries: CatalogueEntry[],
  state: SkillAutoState,
  source?: string,
) {
  const groups = new Map<string, Map<string, Target>>();
  for (const entry of entries) {
    const revision = sourceFor(entry, state);
    if (!revision) continue;
    const key = sourceKey(revision);
    if (source && key !== source) continue;
    const targets = groups.get(key) ?? new Map<string, Target>();
    if (!targets.has(entry.sourcePath) || entry.skill?.origin === 'installed')
      targets.set(entry.sourcePath, { entry, revision });
    groups.set(key, targets);
  }
  return groups;
}

function targetsFor(
  entries: CatalogueEntry[],
  state: SkillAutoState,
  key: string,
) {
  return [...(skillGroups(entries, state, key).get(key)?.values() ?? [])];
}

function groupStatus(state: SkillAutoState, source: string, locations: number) {
  const setting = state.subscriptions[source];
  return {
    source,
    enabled: !!setting,
    locations,
    lastRun: setting?.lastRun ?? null,
    nextCheckAt:
      setting && setting.nextCheck > Date.now()
        ? new Date(setting.nextCheck).toISOString()
        : null,
  };
}

function advancedRevision(
  revision: SkillRevision,
  latest: SkillVersion,
): SkillRevision {
  return {
    ...revision,
    hash: revision.kind === 'tree' ? latest.folderHash : latest.commit,
  };
}

function readEntryPackage(file: string, entry: CatalogueEntry) {
  return readSkillPackage(path.dirname(file), entry.sourceRevision, true);
}

function summarize(updated: number, skipped: number): SkillAutoRun['state'] {
  if (skipped) return updated ? 'partial' : 'skipped';
  return updated ? 'updated' : 'current';
}

export class SkillAutoUpdates {
  private stopped = false;
  private active: { key: string; controller: AbortController } | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private resultTimer: ReturnType<typeof setTimeout> | undefined;
  private pending: Promise<void> | undefined;
  private activity: SkillAutoActivity | null = null;

  constructor(
    private readonly catalogue: Pick<
      CatalogueService,
      'read' | 'rescanAfterFileChange'
    >,
    private readonly files: Pick<CatalogueFiles, 'change'>,
    private readonly store: SkillAutoStore,
    private readonly home: string,
    private readonly notifyCatalogueChanged?: () => void,
    private readonly notifyOverviewChanged?: () => void,
  ) {}

  start() {
    this.timer ??= setInterval(() => {
      void this.kick();
    }, minute);
    this.timer.unref();
    return this.kick();
  }

  stop() {
    this.stopped = true;
    this.active?.controller.abort();
    clearInterval(this.timer);
    clearTimeout(this.resultTimer);
    return this.pending;
  }

  async overview(): Promise<SkillAutoOverview> {
    const { subscriptions } = await this.store.read();
    return {
      enabledCount: Object.keys(subscriptions).length,
      activity: this.activity,
    };
  }

  async status(id: string): Promise<SkillAutoStatus> {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read(),
      this.store.read(),
    ]);
    const entry = snapshot.entries.find((candidate) => candidate.id === id);
    const revision = entry && sourceFor(entry, state);
    if (!revision) return null;
    const key = sourceKey(revision);
    return groupStatus(
      state,
      key,
      targetsFor(snapshot.entries, state, key).length,
    );
  }

  async list(): Promise<SkillAutoItem[]> {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read().catch(() => null),
      this.store.read(),
    ]);
    const rows = new Map<string, SkillAutoItem>();
    for (const [
      source,
      { name, repository, path: upstream, ref },
    ] of Object.entries(state.subscriptions)) {
      rows.set(source, {
        ...groupStatus(state, source, 0),
        name,
        repository,
        path: upstream,
        ref,
        reference: null,
      });
    }
    for (const [source, targets] of skillGroups(
      snapshot?.entries ?? [],
      state,
    )) {
      const values = [...targets.values()];
      const first =
        values.find(({ entry }) => entry.skill?.origin === 'installed') ??
        values.at(0);
      if (!first) continue;
      const { entry, revision } = first;
      rows.set(source, {
        ...groupStatus(state, source, targets.size),
        name: entry.name,
        repository: revision.repository,
        path: revision.path,
        ref: revision.ref,
        reference: { id: entry.id, sourceRevision: entry.sourceRevision },
      });
    }
    return [...rows.values()];
  }

  async set(action: SkillAutoAction): Promise<SkillAutoStatus> {
    if (action.type === 'disable') {
      await this.disable(action.source);
      return action.id ? this.status(action.id) : null;
    }
    await this.files.change(() => this.enable(action.reference, action.source));
    this.notifyOverviewChanged?.();
    const status = await this.status(action.reference.id);
    void this.kick();
    return status;
  }

  async noteCopy(
    entry: CatalogueEntry,
    destination: string,
    bundle: SkillFile[],
  ) {
    await this.store.change((state) => {
      const revision = sourceFor(entry, state);
      const checksum = skillPackageFingerprint(bundle);
      const previous = state.folders[entry.sourcePath];
      if (revision && (!previous || previous.fingerprint === checksum)) {
        state.folders[destination] = {
          kind: 'copy',
          name: entry.name,
          revision,
          fingerprint: checksum,
        };
      } else if (state.folders[destination]) {
        state.folders = Object.fromEntries(
          Object.entries(state.folders).filter(
            ([location]) => location !== destination,
          ),
        );
      }
    });
  }

  async noteManualUpdate(entry: CatalogueEntry, latest: SkillVersion) {
    const state = await this.store.read();
    const tracked = state.folders[entry.sourcePath];
    const revision = sourceFor(entry, state);
    if (!tracked || !revision) return;
    await this.store.change((next) => {
      next.folders[entry.sourcePath] = {
        ...tracked,
        revision: advancedRevision(revision, latest),
        fingerprint: skillPackageFingerprint(latest.files),
      };
    });
  }

  private async enable(reference: CatalogueFileRef, source: string) {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read(true),
      this.store.read(),
    ]);
    const entry = snapshot.entries.find(({ id }) => id === reference.id);
    const revision = entry && sourceFor(entry, state);
    if (
      !entry ||
      !revision ||
      entry.sourceRevision !== reference.sourceRevision
    )
      throw new Error('SKILL_AUTO_INVALID_REFERENCE');
    const key = sourceKey(revision);
    if (key !== source) throw new Error('SKILL_AUTO_INVALID_REFERENCE');
    if (state.subscriptions[key]) return;
    const targets = targetsFor(snapshot.entries, state, key);
    const prepared = await this.prepare(targets, state);
    const oldCopies = await this.findExistingCopies(
      snapshot.entries,
      state,
      prepared,
      entry.name,
    );
    await this.store.change((next) => {
      next.subscriptions[key] = {
        name: entry.name,
        repository: revision.repository,
        path: revision.path,
        ref: revision.ref,
        nextCheck: 0,
        lastRun: null,
      };
      Object.assign(next.folders, oldCopies);
      for (const target of prepared)
        next.folders[target.entry.sourcePath] = target.record;
    });
  }

  private async disable(key: string) {
    await this.store.change((next) => {
      next.subscriptions = Object.fromEntries(
        Object.entries(next.subscriptions).filter(([source]) => source !== key),
      );
    });
    this.notifyOverviewChanged?.();
    if (this.active?.key === key) {
      this.active.controller.abort();
      await this.pending;
    }
  }

  private async findExistingCopies(
    entries: CatalogueEntry[],
    state: SkillAutoState,
    prepared: Prepared[],
    name: string,
  ) {
    const matching = new Map(
      prepared.map(({ record }) => [record.fingerprint, record.revision]),
    );
    const possible = new Map(
      entries
        .filter(
          (entry) =>
            entry.name === name &&
            entry.skill?.origin === 'unknown' &&
            !state.folders[entry.sourcePath],
        )
        .map((entry) => [entry.sourcePath, entry]),
    );
    const copies = await mapLimited(
      [...possible.values()],
      2,
      async (entry) => {
        const file = await currentFile(entry, this.home);
        if (!file) return null;
        try {
          const checksum = skillPackageFingerprint(
            await readEntryPackage(file, entry),
          );
          const observed = matching.get(checksum);
          if (!observed) return null;
          const record: TrackedSkillFolder = {
            kind: 'copy',
            name,
            revision: observed,
            fingerprint: checksum,
          };
          return [entry.sourcePath, record] as const;
        } catch {
          return null;
        }
      },
    );
    return Object.fromEntries(copies.filter((copy) => copy !== null));
  }

  private async prepare(targets: Target[], state: SkillAutoState) {
    const ready = await mapLimited(targets, 2, async ({ entry, revision }) => {
      const file = await currentFile(entry, this.home);
      if (!file) return null;
      try {
        const bundle = await readEntryPackage(file, entry);
        const checksum = skillPackageFingerprint(bundle);
        const previous = state.folders[entry.sourcePath];
        if (previous && previous.fingerprint !== checksum) return null;
        const record: TrackedSkillFolder = {
          kind: entry.skill?.origin === 'installed' ? 'installer' : 'copy',
          name: entry.name,
          revision,
          fingerprint: checksum,
        };
        return {
          entry,
          file,
          record,
          blobs: observedSkillBlobs(bundle),
        };
      } catch {
        return null;
      }
    });
    return ready.filter((target) => target !== null);
  }

  private kick() {
    if (this.pending || this.stopped) return this.pending;
    this.pending = this.runDue()
      .catch(() => undefined)
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  private async runDue() {
    const state = await this.store.read();
    const next = Object.entries(state.subscriptions)
      .sort(([, left], [, right]) => left.nextCheck - right.nextCheck)
      .find(([, item]) => item.nextCheck <= Date.now());
    if (!next || this.stopped) return;
    const [key, { name }] = next;
    const controller = new AbortController();
    const active = { key, controller };
    this.active = active;
    const { signal } = controller;
    let outcome: SkillAutoRun['state'] = 'unavailable';
    const report: ReportStage = (stage) => {
      if (this.active === active && !signal.aborted)
        this.publish({ source: key, name, stage });
    };
    try {
      const result = await this.files.change(() => {
        report({ phase: 'checking' });
        return this.runGroup(key, signal, report);
      });
      outcome = result ?? outcome;
    } catch (error) {
      if (!(error instanceof CatalogueFilesBusy) && !signal.aborted)
        await this.finish(key, { state: 'unavailable', records: {} });
    } finally {
      this.active = undefined;
      if (
        this.activity?.source === key &&
        this.activity.stage.phase !== 'finished'
      ) {
        this.publish({
          source: key,
          name,
          stage: {
            phase: 'finished',
            outcome: signal.aborted ? 'cancelled' : outcome,
          },
        });
      }
    }
  }

  private publish(activity: SkillAutoActivity) {
    if (this.stopped) return;
    clearTimeout(this.resultTimer);
    this.activity = activity;
    this.notifyOverviewChanged?.();
    if (activity.stage.phase !== 'finished') return;
    this.resultTimer = setTimeout(() => {
      this.activity = null;
      this.notifyOverviewChanged?.();
    }, resultVisibilityMs);
    this.resultTimer.unref();
  }

  private async runGroup(
    key: string,
    signal: AbortSignal,
    report: ReportStage,
  ) {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read(true),
      this.store.read(),
    ]);
    if (!state.subscriptions[key] || signal.aborted) return;
    const targets = targetsFor(snapshot.entries, state, key);
    const ready = await this.prepare(targets, state);
    const result = await this.updateGroup(
      key,
      targets.length,
      ready,
      signal,
      report,
    );
    await this.finish(key, result);
    return result.state;
  }

  private async finish(key: string, result: GroupRun) {
    await this.store.change((state) => {
      Object.assign(state.folders, result.records);
      const setting = state.subscriptions[key];
      if (!setting || this.stopped) return;
      const now = new Date(Date.now());
      const retry =
        result.state === 'unavailable' ||
        result.state === 'runtime-unavailable';
      const delay = retry ? retryInterval : interval;
      state.subscriptions[key] = {
        ...setting,
        nextCheck: now.getTime() + delay,
        lastRun: { at: now.toISOString(), state: result.state },
      };
    });
  }

  private async updateGroup(
    key: string,
    locations: number,
    ready: Prepared[],
    signal: AbortSignal,
    report: ReportStage,
  ): Promise<GroupRun> {
    const records = Object.fromEntries(
      ready.map(({ entry, record }) => [entry.sourcePath, record]),
    );
    const [first, ...rest] = ready;
    if (!first)
      return { state: locations ? 'skipped' : 'unavailable', records };
    const latest = await fetchSkillVersion(first.record.revision, {
      related: rest.map(({ record }) => record.revision),
      signal,
      verifyLocal: true,
      onDownload: (completed, total) => {
        report({ phase: 'downloading', completed, total });
      },
    });
    if (latest.state === 'current')
      return { state: summarize(0, locations - ready.length), records };
    if (latest.state !== 'ready') return { state: 'unavailable', records };

    try {
      await prepareImpeccableEngine(
        this.home,
        first.record.revision.repository,
        latest.files,
        {
          signal,
          onPrepare: () => {
            report({ phase: 'preparing-engine' });
          },
        },
      );
    } catch {
      return { state: 'runtime-unavailable', records };
    }
    const checksum = skillPackageFingerprint(latest.files);
    let completed = 0;
    report({ phase: 'applying', completed, total: ready.length });
    const applied = await mapLimited(ready, 1, async (target) => {
      try {
        const updated = await this.apply(key, target, latest, checksum, signal);
        if (updated === 'updated') {
          records[target.entry.sourcePath] = {
            ...target.record,
            revision: advancedRevision(target.record.revision, latest),
            fingerprint: checksum,
          };
        }
        return updated;
      } catch {
        return 'skipped';
      } finally {
        report({
          phase: 'applying',
          completed: ++completed,
          total: ready.length,
        });
      }
    });
    const updated = applied.filter((result) => result === 'updated').length;
    const skipped =
      locations -
      ready.length +
      applied.filter((result) => result === 'skipped').length;
    if (updated) {
      const snapshot = await this.catalogue
        .rescanAfterFileChange()
        .catch(() => null);
      if (snapshot) this.notifyCatalogueChanged?.();
    }
    return { state: summarize(updated, skipped), records };
  }

  private async apply(
    key: string,
    { entry, file, record, blobs }: Prepared,
    latest: SkillVersion,
    checksum: string,
    signal: AbortSignal,
  ) {
    if (signal.aborted) return 'skipped';
    if (!hasSkillName(latest.files, entry.name)) return 'skipped';
    const before = latest.baselines.get(revisionKey(record.revision));
    if (before?.hash === latest.folderHash)
      return record.fingerprint === checksum ? 'current' : 'skipped';
    if (!matchesGitSkillFiles(blobs, before?.files)) return 'skipped';
    if (record.fingerprint === checksum) return 'current';
    const install = entry.skill?.origin === 'installed' ? entry.skill : null;
    const lock = install
      ? await readInstalledLock(this.home, path.dirname(file), install)
      : null;
    if (install && !lock) return 'skipped';
    signal.throwIfAborted();
    const result = await installSkillVersion(
      file,
      entry.sourceRevision,
      lock,
      latest,
      async () => {
        if (
          !install &&
          (await hasInstallerRecord(this.home, path.dirname(file)))
        )
          return false;
        const currentFiles = await readEntryPackage(file, entry);
        if (skillPackageFingerprint(currentFiles) !== record.fingerprint)
          return false;
        const { entries } = await this.catalogue.read();
        const current = entries.find(
          (candidate) =>
            candidate.id === entry.id &&
            candidate.sourceRevision === entry.sourceRevision,
        );
        const now = await this.store.read();
        const observed = current && sourceFor(current, now);
        return (
          !!now.subscriptions[key] &&
          !!observed &&
          sourceKey(observed) === key &&
          !signal.aborted
        );
      },
    );
    return result.state === 'updated' ? 'updated' : 'skipped';
  }
}
