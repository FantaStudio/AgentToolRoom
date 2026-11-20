import { lstat, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { MarketDestination } from '../contracts/marketplace';
import { mapLimited } from '../local-files/concurrency';
import { errorCode } from '../local-files/metadata';
import { skillTargets } from '../local-files/skill-targets';
import {
  fileIsCurrent,
  MarketplaceConflict,
  MarketplaceRecovery,
  MarketplaceStale,
  MarketplaceUnavailable,
  MarketplaceUnsupported,
  readLocalConfig,
  writeMarketplaceFile,
} from './marketplace-config';
import type { InstalledFiles, LocalConfig } from './marketplace-config';
import { readMarketSkillDefinition } from './marketplace-packages';
import type { MarketRecipe } from './marketplace-packages';
import {
  installerLockSchema,
  installerRowSchema,
  serializeLock,
} from './skill-lock-write';
import {
  createSkillDirectory,
  currentRevision,
  hasSkillName,
  installedContentHash,
  isSkillPath,
  readSkillPackage,
  readStableFile,
  skillPackageFingerprint,
} from './skill-package';
import type { SkillFile } from './skill-package';
import {
  downloadSkillFiles,
  folderSha,
  pinGitHubRepository,
} from './skill-updates';

const sharedCollection = '.agents/skills';
type SkillRecipe = Extract<MarketRecipe, { kind: 'skill' }>;
type Lock = ReturnType<typeof installerLockSchema.parse>;

export type PreparedSkill = {
  name: string;
  description: string | null;
  recipe: SkillRecipe;
  root: string;
  canonical: string;
  nativeCollection: string | null;
  lockFile: string;
  before: LocalConfig;
  lock: Lock;
  sharedRevision: string | null;
  paths: string[];
};

async function exists(file: string) {
  try {
    await lstat(file);
    return true;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return false;
    throw error;
  }
}

async function readInstallerLock(root: string, personal: boolean) {
  const version = personal ? 3 : 2;
  const file = personal ? '.agents/.skill-lock.json' : 'skills-lock.json';
  const before = await readLocalConfig(path.join(root, file));
  try {
    const parsed: unknown =
      before.revision === null
        ? { version, skills: {} }
        : JSON.parse(before.text);
    const lock = installerLockSchema.parse(parsed);
    if (lock.version !== version) throw new MarketplaceUnsupported();
    return { file, before, lock };
  } catch {
    throw new MarketplaceUnsupported();
  }
}

async function sharedSkillRevision(
  canonical: string,
  lock: Lock,
  name: string,
  recipe: SkillRecipe,
) {
  const directoryExists = await exists(path.dirname(canonical));
  if (!directoryExists && !Object.hasOwn(lock.skills, name)) return null;
  const row = installerRowSchema.safeParse(lock.skills[name]);
  if (!directoryExists || !row.success) throw new MarketplaceConflict();
  const recorded =
    lock.version === 3 ? row.data.skillFolderHash : row.data.commit;
  const expected = lock.version === 3 ? recipe.folderHash : recipe.commit;
  if (
    row.data.source.toLowerCase() !== recipe.repository.toLowerCase() ||
    row.data.skillPath !== recipe.file ||
    (row.data.ref ?? null) !== recipe.ref ||
    recorded !== expected
  )
    throw new MarketplaceConflict();
  const revision = await currentRevision(canonical).catch(() => null);
  if (!revision) throw new MarketplaceConflict();
  return revision;
}

async function ensureCollection(root: string, relative: string) {
  if (await exists(path.join(root, relative, 'SKILL.md')))
    throw new MarketplaceConflict();
}

export async function prepareSkill(
  root: string,
  destination: MarketDestination,
  recipe: SkillRecipe,
): Promise<PreparedSkill> {
  const fields = await readMarketSkillDefinition(recipe);
  const name = fields?.name;
  if (
    typeof name !== 'string' ||
    !/^[a-z\d]+(?:-[a-z\d]+)*$/u.test(name) ||
    name.length > 64 ||
    !isSkillPath(name) ||
    name === 'constructor' ||
    typeof fields?.description !== 'string' ||
    !fields.description.trim()
  )
    throw new MarketplaceUnsupported();
  const personal = destination.project === null;
  const target =
    skillTargets[destination.provider][personal ? 'home' : 'project'];
  const nativeCollection = target === sharedCollection ? null : target;
  const { file, before, lock } = await readInstallerLock(root, personal);
  const canonical = path.join(root, sharedCollection, name, 'SKILL.md');
  const sharedRevision = await sharedSkillRevision(
    canonical,
    lock,
    name,
    recipe,
  );
  if (sharedRevision && !nativeCollection) throw new MarketplaceConflict();
  const paths: string[] = [];
  if (!sharedRevision) {
    await ensureCollection(root, sharedCollection);
    paths.push(canonical, path.join(root, file));
  }
  if (nativeCollection) {
    await ensureCollection(root, nativeCollection);
    const native = path.join(root, nativeCollection, name, 'SKILL.md');
    if (await exists(path.dirname(native))) throw new MarketplaceConflict();
    paths.push(native);
  }
  return {
    name,
    description: fields.description.trim().slice(0, 2048),
    recipe,
    root,
    canonical,
    nativeCollection,
    lockFile: file,
    before,
    lock,
    sharedRevision,
    paths,
  };
}

async function packageFiles(recipe: SkillRecipe) {
  const pinned = await pinGitHubRepository(recipe.repository, recipe.commit);
  if ('state' in pinned) throw new MarketplaceUnavailable();
  if (
    pinned.commit !== recipe.commit ||
    folderSha(pinned.tree, recipe.file) !== recipe.folderHash
  )
    throw new MarketplaceStale();
  return downloadSkillFiles(recipe.repository, pinned, recipe.file);
}

function installedLock(prepared: PreparedSkill, bundle: SkillFile[]) {
  const { recipe, name, lock } = prepared;
  const time = new Date().toISOString();
  const row = {
    source: recipe.repository,
    sourceType: 'github',
    sourceUrl: `https://github.com/${recipe.repository}`,
    skillPath: recipe.file,
    skillName: name,
    ref: recipe.ref,
    installedAt: time,
    updatedAt: time,
    ...(lock.version === 3
      ? { skillFolderHash: recipe.folderHash }
      : { commit: recipe.commit, computedHash: installedContentHash(bundle) }),
  };
  return Buffer.from(
    serializeLock({ ...lock, skills: { ...lock.skills, [name]: row } }),
  );
}

async function writeSkill(
  root: string,
  collection: string,
  name: string,
  files: SkillFile[],
) {
  await ensureCollection(root, collection);
  const directory = await createSkillDirectory(root, collection, name, files);
  if (!directory) throw new MarketplaceConflict();
  return path.join(directory, 'SKILL.md');
}

async function discardNewSkill(
  definition: string,
  revision: string,
  bundle: SkillFile[],
) {
  const directory = path.dirname(definition);
  const current = await readSkillPackage(directory, revision, true);
  if (skillPackageFingerprint(current) !== skillPackageFingerprint(bundle))
    return false;
  const removed = await mapLimited(bundle, 4, async ({ relative, bytes }) => {
    const file = path.join(directory, relative);
    try {
      const observed = await readStableFile(file, bytes.length);
      if (
        !observed.bytes.equals(bytes) ||
        (await currentRevision(file)) !== observed.sourceRevision
      )
        return false;
      await unlink(file);
      return true;
    } catch {
      return false;
    }
  });
  if (removed.includes(false)) return false;
  const directories = new Set([directory]);
  for (const { relative } of bundle) {
    const file = path.join(directory, relative);
    for (
      let parent = path.dirname(file);
      parent !== directory;
      parent = path.dirname(parent)
    )
      directories.add(parent);
  }
  await [...directories]
    .sort((a, b) => b.length - a.length)
    .reduce(
      (pending, folder) => pending.then(() => rmdir(folder)),
      Promise.resolve(),
    );
  return true;
}

async function installSharedSkill(
  prepared: PreparedSkill,
  bundle: SkillFile[],
  written: InstalledFiles,
) {
  const { root, name, lockFile, before } = prepared;
  const bytes = installedLock(prepared, bundle);
  const definition = await writeSkill(root, sharedCollection, name, bundle);
  written.paths.push(definition);
  const revision = await currentRevision(definition);
  try {
    written.backup = await writeMarketplaceFile(root, lockFile, bytes, before);
  } catch (error) {
    const journalPublished =
      error instanceof MarketplaceRecovery && error.publishedFile !== null;
    if (
      !journalPublished &&
      revision &&
      (await discardNewSkill(definition, revision, bundle).catch(() => false))
    )
      written.paths.pop();
    throw error;
  }
  written.paths.push(path.join(root, lockFile));
}

export async function installPreparedSkill(
  prepared: PreparedSkill,
  written: InstalledFiles,
) {
  const {
    root,
    recipe,
    name,
    canonical,
    sharedRevision,
    nativeCollection,
    lockFile,
    before,
  } = prepared;
  const bundle = await packageFiles(recipe);
  if (!hasSkillName(bundle, name)) throw new MarketplaceUnsupported();
  if (!(await fileIsCurrent(path.join(root, lockFile), before.revision)))
    throw new MarketplaceStale();
  if (
    nativeCollection &&
    (await exists(path.join(root, nativeCollection, name)))
  )
    throw new MarketplaceConflict();
  if (sharedRevision) {
    const existing = await readSkillPackage(
      path.dirname(canonical),
      sharedRevision,
    );
    if (skillPackageFingerprint(existing) !== skillPackageFingerprint(bundle))
      throw new MarketplaceConflict();
  } else {
    if (await exists(path.dirname(canonical))) throw new MarketplaceConflict();
    await installSharedSkill(prepared, bundle, written);
  }
  if (!nativeCollection) return null;
  const copy = await writeSkill(root, nativeCollection, name, bundle);
  written.paths.push(copy);
  return { canonical, copy, bundle };
}
