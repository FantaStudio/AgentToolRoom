import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod/mini';
import type { SkillInstallation } from '../contracts/skill-management';
import { errorCode, maxMetadataBytes } from '../local-files/metadata';
import { cataloguePath } from './catalogue-files';
import {
  currentRevision,
  installedContentHash,
  InvalidSkillPackage,
  readStableFile,
  writeSkillPackage,
} from './skill-package';
import type { fetchSkillVersion } from './skill-updates';

type NewVersion = Extract<
  Awaited<ReturnType<typeof fetchSkillVersion>>,
  { state: 'ready' }
>;
const installerLockSchema = z.looseObject({
  version: z.int(),
  skills: z.record(z.string(), z.unknown()),
});
const installerRowSchema = z.looseObject({
  sourceType: z.literal('github'),
  source: z.string(),
  skillPath: z.string(),
  ref: z.optional(z.nullable(z.string())),
  skillName: z.optional(z.string()),
});

function installerRoot(directory: string) {
  const root = path.resolve(directory, '../../..');
  return path.dirname(directory) === path.join(root, '.agents', 'skills')
    ? root
    : null;
}

async function readLock(file: string) {
  const data = await readStableFile(file, maxMetadataBytes);
  const value: unknown = JSON.parse(data.bytes.toString('utf8'));
  return { data, lock: installerLockSchema.parse(value) };
}

export async function hasInstallerRecord(home: string, directory: string) {
  const root = installerRoot(directory);
  if (!root) return false;
  const files = [path.join(root, 'skills-lock.json')];
  if (root === (await cataloguePath(home, '~')))
    files.push(path.join(root, '.agents/.skill-lock.json'));
  const name = path.basename(directory);
  const records = await Promise.all(
    files.map(async (file) => {
      try {
        const { lock } = await readLock(file);
        return Object.hasOwn(lock.skills, name);
      } catch (error) {
        if (errorCode(error) === 'ENOENT') return false;
        throw error;
      }
    }),
  );
  return records.includes(true);
}

export async function readInstalledLock(
  home: string,
  directory: string,
  installation: SkillInstallation,
) {
  const { revision } = installation;
  if (!revision) return null;
  const root = installerRoot(directory);
  if (!root) return null;
  const personal = revision.kind === 'tree';
  if (personal && root !== (await cataloguePath(home, '~'))) return null;
  const expected = personal ? '.agents/.skill-lock.json' : 'skills-lock.json';
  const file = await cataloguePath(home, installation.lockPath);
  if (file !== path.join(root, expected)) return null;

  const { data, lock } = await readLock(file);
  if (lock.version !== (personal ? 3 : 2)) return null;
  const name = path.basename(directory);
  const row = installerRowSchema.safeParse(lock.skills[name]);
  if (!row.success) return null;
  const hash = personal ? row.data.skillFolderHash : row.data.commit;
  if (
    row.data.source !== revision.repository ||
    row.data.skillPath !== revision.path ||
    (row.data.ref ?? null) !== revision.ref ||
    hash !== revision.hash ||
    (row.data.skillName && row.data.skillName !== name)
  )
    return null;
  return {
    file,
    before: data.sourceRevision,
    mode: data.mode,
    lock,
    row: row.data,
    name,
    personal,
  };
}

type InstallerLock = NonNullable<Awaited<ReturnType<typeof readInstalledLock>>>;
type UpdateResult = {
  state: 'updated' | 'failed' | 'stale';
  backup: string | null;
};

function updatedRow(lock: InstallerLock, latest: NewVersion, time: string) {
  return {
    ...lock.row,
    updatedAt: time,
    ...(lock.personal
      ? { skillFolderHash: latest.folderHash }
      : {
          commit: latest.commit,
          computedHash: installedContentHash(latest.files),
        }),
  };
}

function serializeLock(lock: z.infer<typeof installerLockSchema>) {
  const formatted = `${JSON.stringify(lock, null, 2)}\n`;
  if (Buffer.byteLength(formatted) <= maxMetadataBytes) return formatted;
  const compact = `${JSON.stringify(lock)}\n`;
  if (Buffer.byteLength(compact) > maxMetadataBytes) {
    throw new InvalidSkillPackage();
  }
  return compact;
}

export async function installSkillVersion(
  definition: string,
  revision: string,
  lock: InstallerLock,
  latest: NewVersion,
): Promise<UpdateResult> {
  const directory = path.dirname(definition);
  const stage = await mkdtemp(path.join(path.dirname(directory), '.toolroom-'));
  let lockStage: string | undefined;
  let backup: string | null = null;
  try {
    const incoming = path.join(stage, 'incoming');
    await mkdir(incoming);
    await writeSkillPackage(incoming, latest.files);
    const next = { ...lock.lock, skills: { ...lock.lock.skills } };
    next.skills[lock.name] = updatedRow(lock, latest, new Date().toISOString());
    lockStage = await mkdtemp(
      path.join(path.dirname(lock.file), '.toolroom-lock-'),
    );
    const stagedLock = path.join(lockStage, 'lock.json');
    await writeFile(stagedLock, serializeLock(next), {
      flag: 'wx',
      mode: lock.mode,
    });

    if (
      (await currentRevision(definition)) !== revision ||
      (await currentRevision(lock.file)) !== lock.before
    )
      return { state: 'stale', backup: null };

    const previous = path.join(stage, 'previous');
    await rename(directory, previous);
    backup = previous;
    let installed = false;
    try {
      await rename(incoming, directory);
      installed = true;
      if ((await currentRevision(lock.file)) !== lock.before)
        throw new InvalidSkillPackage();
      await rename(stagedLock, lock.file);
    } catch (error) {
      if (installed) await rename(directory, incoming);
      await rename(previous, directory);
      backup = null;
      throw error;
    }
    return { state: 'updated', backup };
  } catch {
    return { state: 'failed', backup };
  } finally {
    if (lockStage)
      await rm(lockStage, { recursive: true, force: true }).catch(
        () => undefined,
      );
    if (!backup)
      await rm(stage, { recursive: true, force: true }).catch(() => undefined);
  }
}
