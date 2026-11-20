import { lstat, mkdir, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import type {
  CatalogueEntry,
  CatalogueFileRef,
  CatalogueSnapshot,
} from '../contracts/catalogue';
import type {
  SkillActionResult,
  SkillActionState,
  SkillDestination,
} from '../contracts/skill-actions';
import {
  displayPath,
  errorCode,
  SourceAccessError,
} from '../local-files/metadata';
import {
  customSkillSubdirectory,
  skillTargets,
} from '../local-files/skill-targets';
import {
  CatalogueFilesBusy,
  cataloguePath,
  currentFile,
} from './catalogue-files';
import type { CatalogueFiles } from './catalogue-files';
import type { CatalogueService } from './catalogue-service';
import type { SkillAutoUpdates } from './skill-auto-updates';
import {
  hasInstallerRecord,
  installSkillVersion,
  readInstalledLock,
} from './skill-lock-write';
import {
  directoryBelow,
  hasSkillName,
  InvalidSkillPackage,
  isSkillPath,
  readSkillPackage,
  writeSkillPackage,
} from './skill-package';
import type { SkillFile } from './skill-package';
import { fetchSkillVersion } from './skill-updates';

type ConfirmUpdate = (entry: CatalogueEntry) => Promise<boolean>;

function outcome(
  state: SkillActionState,
  snapshot: CatalogueSnapshot | null = null,
  backupPath: string | null = null,
): SkillActionResult {
  return { state, snapshot, backupPath };
}

async function destinationRoot(
  home: string,
  snapshot: CatalogueSnapshot,
  target: SkillDestination,
) {
  if (target.scope === 'home') {
    return {
      root: await realpath(home),
      relative: skillTargets[target.provider].home,
    };
  }
  if (target.scope === 'project') {
    if (!snapshot.projects.includes(target.project)) return null;
    return {
      root: await cataloguePath(home, target.project),
      relative: skillTargets[target.provider].project,
    };
  }
  const source = snapshot.customSources.find(({ id }) => id === target.id);
  if (source?.kind !== 'directory') return null;
  const root = await cataloguePath(home, source.path);
  return { root, relative: customSkillSubdirectory(root, source.provider) };
}

async function exists(file: string) {
  try {
    await lstat(file);
    return true;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return false;
    throw error;
  }
}

async function createCopy(
  target: { root: string; relative: string },
  name: string,
  bundle: SkillFile[],
) {
  const parent = await directoryBelow(target.root, target.relative);
  const directory = path.join(parent, name);
  try {
    await mkdir(directory);
  } catch (error) {
    if (errorCode(error) === 'EEXIST') return null;
    throw error;
  }
  try {
    await writeSkillPackage(directory, bundle);
    return directory;
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export class SkillActions {
  constructor(
    private readonly catalogue: CatalogueService,
    private readonly files: CatalogueFiles,
    private readonly home: string,
    private readonly confirm: ConfirmUpdate,
    private readonly automation: SkillAutoUpdates,
  ) {}

  copy(reference: CatalogueFileRef, target: SkillDestination) {
    return this.run(reference, async (entry, file, snapshot) => {
      const targetRoot = await destinationRoot(this.home, snapshot, target);
      if (!targetRoot) return outcome('stale');
      const name = entry.name;
      if (!isSkillPath(name) || name.includes('/'))
        return outcome('unsupported');
      const source = path.dirname(file);
      const parent = path.join(targetRoot.root, targetRoot.relative);
      if (await exists(path.join(parent, 'SKILL.md')))
        return outcome('not-collection');
      const destination = path.join(parent, name);
      if (await exists(destination)) return outcome('exists');
      const bundle = await readSkillPackage(source, reference.sourceRevision);
      if (await hasInstallerRecord(this.home, destination))
        return outcome('reserved');
      const directory = await createCopy(targetRoot, name, bundle);
      if (!directory) return outcome('exists');
      const copied = displayPath(
        path.join(directory, 'SKILL.md'),
        await realpath(this.home),
      );
      await this.automation
        .noteCopy(entry, copied, bundle)
        .catch(() => undefined);
      return outcome('copied', await this.rescanCopy(entry, copied));
    });
  }

  update(reference: CatalogueFileRef) {
    return this.run(reference, async (entry, file) => {
      const installation = entry.skill;
      if (installation?.origin !== 'installed' || !installation.revision)
        return outcome('unsupported');
      if (!(await this.confirm(entry))) return outcome('cancelled');
      const lock = await readInstalledLock(
        this.home,
        path.dirname(file),
        installation,
      );
      if (!lock) return outcome('changed-source');
      const latest = await fetchSkillVersion(installation.revision);
      if (latest.state !== 'ready') return outcome(latest.state);
      if (!hasSkillName(latest.files, entry.name))
        return outcome('unsupported');
      const result = await installSkillVersion(
        file,
        reference.sourceRevision,
        lock,
        latest,
      );
      if (result.state === 'updated')
        await this.automation
          .noteManualUpdate(entry, latest)
          .catch(() => undefined);
      const snapshot =
        result.state === 'updated' || result.backup
          ? await this.rescan()
          : null;
      return outcome(result.state, snapshot, result.backup);
    });
  }

  private async run(
    reference: CatalogueFileRef,
    operation: (
      entry: CatalogueEntry,
      file: string,
      snapshot: CatalogueSnapshot,
    ) => Promise<SkillActionResult>,
  ): Promise<SkillActionResult> {
    try {
      return await this.files.change(async () => {
        const snapshot = await this.catalogue.read();
        const entry = snapshot.entries.find(({ id }) => id === reference.id);
        if (
          entry?.kind !== 'skill' ||
          entry.sourceRevision !== reference.sourceRevision
        )
          return outcome('stale');
        const file = await currentFile(entry, this.home);
        return file ? operation(entry, file, snapshot) : outcome('stale');
      });
    } catch (error) {
      if (error instanceof CatalogueFilesBusy) return outcome('busy');
      if (
        error instanceof InvalidSkillPackage ||
        error instanceof SourceAccessError
      )
        return outcome('unsupported');
      return outcome('failed');
    }
  }

  private rescan() {
    return this.catalogue.rescanAfterFileChange().catch(() => null);
  }

  private async rescanCopy(entry: CatalogueEntry, copied: string) {
    const snapshot = await this.rescan();
    if (!snapshot || entry.skill?.origin !== 'own') return snapshot;
    const match = snapshot.entries.find(
      ({ sourcePath }) => sourcePath === copied,
    );
    return match
      ? this.catalogue.markSkill(match.id, true).catch(() => snapshot)
      : snapshot;
  }
}
