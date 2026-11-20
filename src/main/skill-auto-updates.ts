import { hash } from 'node:crypto';
import path from 'node:path';
import type { CatalogueEntry, CatalogueFileRef } from '../contracts/catalogue';
import type { SkillAutoRun, SkillAutoStatus } from '../contracts/skill-auto';
import { revisionKey } from '../contracts/skill-management';
import type { SkillRevision } from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
import { CatalogueFilesBusy, currentFile } from './catalogue-files';
import type { CatalogueFiles } from './catalogue-files';
import type { CatalogueService } from './catalogue-service';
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
  readSkillPackage,
  skillPackageFingerprint,
} from './skill-package';
import type { SkillFile } from './skill-package';
import { fetchSkillVersion } from './skill-updates';
import type { SkillVersion } from './skill-updates';

const minute = 60_000;
const interval = 24 * 60 * minute;
const retryInterval = 60 * minute;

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
};
type GroupRun = {
  state: SkillAutoRun['state'];
  records: Record<string, TrackedSkillFolder>;
};

function targetsFor(
  entries: CatalogueEntry[],
  state: SkillAutoState,
  key: string,
) {
  const found = new Map<string, Target>();
  for (const entry of entries) {
    const revision = sourceFor(entry, state);
    if (revision && sourceKey(revision) === key) {
      const previous = found.get(entry.sourcePath);
      if (!previous || entry.skill?.origin === 'installed')
        found.set(entry.sourcePath, { entry, revision });
    }
  }
  return [...found.values()];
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

async function fingerprint(file: string, entry: CatalogueEntry) {
  const files = await readSkillPackage(
    path.dirname(file),
    entry.sourceRevision,
    true,
  );
  return skillPackageFingerprint(files);
}

function summarize(updated: number, skipped: number): SkillAutoRun['state'] {
  if (skipped) return updated ? 'partial' : 'skipped';
  return updated ? 'updated' : 'current';
}

export class SkillAutoUpdates {
  private readonly controller = new AbortController();
  private timer: ReturnType<typeof setInterval> | undefined;
  private pending: Promise<void> | undefined;

  constructor(
    private readonly catalogue: Pick<
      CatalogueService,
      'read' | 'rescanAfterFileChange'
    >,
    private readonly files: Pick<CatalogueFiles, 'change'>,
    private readonly store: SkillAutoStore,
    private readonly home: string,
  ) {}

  start() {
    this.timer ??= setInterval(() => {
      void this.kick();
    }, minute);
    this.timer.unref();
    return this.kick();
  }

  stop() {
    this.controller.abort();
    clearInterval(this.timer);
    return this.pending;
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
    const setting = state.subscriptions[key];
    return {
      enabled: !!setting,
      locations: targetsFor(snapshot.entries, state, key).length,
      lastRun: setting?.lastRun ?? null,
    };
  }

  async set(
    reference: CatalogueFileRef,
    enabled: boolean,
  ): Promise<SkillAutoStatus> {
    if (enabled) {
      await this.files.change(() => this.enable(reference));
    } else {
      await this.disable(reference.id);
    }
    const status = await this.status(reference.id);
    if (enabled) void this.kick();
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

  private async enable(reference: CatalogueFileRef) {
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
    if (state.subscriptions[key]) return;
    const targets = targetsFor(snapshot.entries, state, key);
    const prepared = await this.prepare(targets, state);
    if (
      !prepared.some((target) => target.entry.sourcePath === entry.sourcePath)
    )
      throw new Error('SKILL_AUTO_UNAVAILABLE');
    const oldCopies = await this.findExistingCopies(
      snapshot.entries,
      state,
      prepared,
      entry.name,
      revision,
    );
    await this.store.change((next) => {
      next.subscriptions[key] = { nextCheck: 0, lastRun: null };
      Object.assign(next.folders, oldCopies);
      for (const target of prepared)
        next.folders[target.entry.sourcePath] = target.record;
    });
  }

  private async disable(id: string) {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read(),
      this.store.read(),
    ]);
    const entry = snapshot.entries.find((candidate) => candidate.id === id);
    const revision = entry && sourceFor(entry, state);
    if (revision) {
      const key = sourceKey(revision);
      await this.store.change((next) => {
        next.subscriptions = Object.fromEntries(
          Object.entries(next.subscriptions).filter(
            ([source]) => source !== key,
          ),
        );
      });
    }
  }

  private async findExistingCopies(
    entries: CatalogueEntry[],
    state: SkillAutoState,
    prepared: Prepared[],
    name: string,
    revision: SkillRevision,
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
          const checksum = await fingerprint(file, entry);
          const observed = matching.get(checksum);
          if (!observed || sourceKey(observed) !== sourceKey(revision))
            return null;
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
        const checksum = await fingerprint(file, entry);
        const previous = state.folders[entry.sourcePath];
        if (
          previous &&
          revisionKey(previous.revision) === revisionKey(revision) &&
          previous.fingerprint !== checksum
        )
          return null;
        const record: TrackedSkillFolder = {
          kind: entry.skill?.origin === 'installed' ? 'installer' : 'copy',
          name: entry.name,
          revision,
          fingerprint: checksum,
        };
        return { entry, file, record };
      } catch {
        return null;
      }
    });
    return ready.filter((target) => target !== null);
  }

  private kick() {
    if (this.pending || this.controller.signal.aborted) return this.pending;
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
    if (!next) return;
    const [key] = next;
    try {
      await this.files.change(() => this.runGroup(key));
    } catch (error) {
      if (!(error instanceof CatalogueFilesBusy))
        await this.finish(key, { state: 'unavailable', records: {} });
    }
  }

  private async runGroup(key: string) {
    const [snapshot, state] = await Promise.all([
      this.catalogue.read(true),
      this.store.read(),
    ]);
    if (!state.subscriptions[key] || this.controller.signal.aborted) return;
    const targets = targetsFor(snapshot.entries, state, key);
    const ready = await this.prepare(targets, state);
    const result = await this.updateGroup(key, targets.length, ready);
    await this.finish(key, result);
  }

  private async finish(key: string, result: GroupRun) {
    await this.store.change((state) => {
      Object.assign(state.folders, result.records);
      const setting = state.subscriptions[key];
      if (!setting || this.controller.signal.aborted) return;
      const now = new Date(Date.now());
      const delay = result.state === 'unavailable' ? retryInterval : interval;
      state.subscriptions[key] = {
        nextCheck: now.getTime() + delay,
        lastRun: { at: now.toISOString(), state: result.state },
      };
    });
  }

  private async updateGroup(
    key: string,
    locations: number,
    ready: Prepared[],
  ): Promise<GroupRun> {
    const records = Object.fromEntries(
      ready.map(({ entry, record }) => [entry.sourcePath, record]),
    );
    const [first, ...rest] = ready;
    if (!first)
      return { state: locations ? 'skipped' : 'unavailable', records };
    const latest = await fetchSkillVersion(
      first.record.revision,
      rest.map(({ record }) => record.revision),
      this.controller.signal,
    );
    if (latest.state === 'current')
      return { state: summarize(0, locations - ready.length), records };
    if (latest.state !== 'ready') return { state: 'unavailable', records };

    const checksum = skillPackageFingerprint(latest.files);
    const applied = await mapLimited(ready, 1, async (target) => {
      try {
        const updated = await this.apply(key, target, latest, checksum);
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
      }
    });
    const updated = applied.filter((result) => result === 'updated').length;
    const skipped =
      locations -
      ready.length +
      applied.filter((result) => result === 'skipped').length;
    if (updated)
      await this.catalogue.rescanAfterFileChange().catch(() => undefined);
    return { state: summarize(updated, skipped), records };
  }

  private async apply(
    key: string,
    { entry, file, record }: Prepared,
    latest: SkillVersion,
    checksum: string,
  ) {
    if (!hasSkillName(latest.files, entry.name)) return 'skipped';
    if (record.fingerprint === checksum) return 'current';
    const install = entry.skill?.origin === 'installed' ? entry.skill : null;
    const lock = install
      ? await readInstalledLock(this.home, path.dirname(file), install)
      : null;
    if (install && !lock) return 'skipped';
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
        if ((await fingerprint(file, entry)) !== record.fingerprint)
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
          !this.controller.signal.aborted
        );
      },
    );
    return result.state === 'updated' ? 'updated' : 'skipped';
  }
}
