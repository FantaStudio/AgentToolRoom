import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { shell } from 'electron';
import type {
  CatalogueEntry,
  CatalogueFileRef,
  OpenFileResult,
  TrashFileState,
  TrashSkillsResult,
} from '../contracts/catalogue';
import { fileRevision } from '../local-files/revision';
import type { CatalogueService } from './catalogue-service';

export async function cataloguePath(home: string, displayPath: string) {
  if (displayPath === '~') return realpath(home);
  return displayPath.startsWith(`~${path.sep}`)
    ? path.join(await realpath(home), displayPath.slice(2))
    : displayPath;
}

export async function currentFile(entry: CatalogueEntry, home: string) {
  try {
    const { sourcePath, sourceRevision } = entry;
    const file = await cataloguePath(home, sourcePath);
    if (!path.isAbsolute(file) || (await realpath(file)) !== file) return null;
    const stat = await lstat(file, { bigint: true });
    return stat.isFile() && fileRevision(stat) === sourceRevision ? file : null;
  } catch {
    return null;
  }
}

export class CatalogueFilesBusy extends Error {}

export class CatalogueFiles {
  private changing = false;

  constructor(
    private readonly catalogue: CatalogueService,
    private readonly home: string,
  ) {}

  async open(reference: CatalogueFileRef): Promise<OpenFileResult> {
    const { entries } = await this.catalogue.read();
    const entry = entries.find(({ id }) => id === reference.id);
    if (entry?.sourceRevision !== reference.sourceRevision)
      return 'unavailable';
    const file = await currentFile(entry, this.home);
    if (!file) return 'unavailable';
    try {
      return (await shell.openPath(file)) === '' ? 'opened' : 'failed';
    } catch {
      return 'failed';
    }
  }

  async openSkillSource(id: string) {
    const { entries } = await this.catalogue.read();
    const skill = entries.find((entry) => entry.id === id)?.skill;
    if (skill?.origin !== 'installed' || !skill.webSource) return false;
    try {
      await shell.openExternal(skill.webSource);
      return true;
    } catch {
      return false;
    }
  }

  async trashSkills(
    references: readonly CatalogueFileRef[],
  ): Promise<TrashSkillsResult> {
    return this.change(async () => {
      const { entries } = await this.catalogue.read();
      const skills = new Map(
        entries
          .filter(({ kind }) => kind === 'skill')
          .map((entry) => [entry.id, entry]),
      );
      const attempts = new Map<string, Promise<TrashFileState>>();
      let queue: Promise<unknown> = Promise.resolve();
      return Promise.all(
        references.map(async ({ id, sourceRevision }) => {
          const entry = skills.get(id);
          if (entry?.sourceRevision !== sourceRevision)
            return { id, state: 'unavailable' as const };
          let attempt = attempts.get(entry.sourcePath);
          if (!attempt) {
            attempt = queue.then(() => this.trash(entry));
            attempts.set(entry.sourcePath, attempt);
            queue = attempt;
          }
          return { id, state: await attempt };
        }),
      ).then(async (outcomes) => ({
        outcomes,
        snapshot: await this.catalogue
          .rescanAfterFileChange()
          .catch(() => null),
      }));
    });
  }

  async change<T>(operation: () => Promise<T>): Promise<T> {
    if (this.changing) throw new CatalogueFilesBusy();
    this.changing = true;
    try {
      return await operation();
    } finally {
      this.changing = false;
    }
  }

  private async trash(entry: CatalogueEntry): Promise<TrashFileState> {
    const file = await currentFile(entry, this.home);
    if (!file || path.basename(file) !== 'SKILL.md') return 'unavailable';
    try {
      await shell.trashItem(file);
      return 'trashed';
    } catch {
      return 'failed';
    }
  }
}
