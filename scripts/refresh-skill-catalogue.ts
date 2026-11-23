import {
  mkdir,
  readFile,
  rename,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod/mini';
import { marketCountSchema } from '../src/contracts/marketplace';
import {
  gitSkillSourceFields,
  repositorySchema,
} from '../src/contracts/skill-management';
import { mapLimited } from '../src/local-files/concurrency';
import { errorCode } from '../src/local-files/metadata';
import { frontMatter } from '../src/local-files/yaml-metadata';
import { skillCatalogueSchema } from '../src/main/marketplace-catalogue-data';
import type { SkillCatalogue } from '../src/main/marketplace-catalogue-data';
import {
  maxSkillMarkdownBytes,
  skillDefinition,
} from '../src/main/skill-package';
import {
  packageFiles,
  pinGitHubRepository,
  readGitHubBlob,
  readPublicJson,
} from '../src/main/skill-updates';
import type { PinnedRepository } from '../src/main/skill-updates';

type RepositoryIndex = SkillCatalogue['repositories'][number];
const pathPrefix = z
  .string()
  .check(
    z.refine(
      (value) =>
        value.endsWith('/') &&
        gitSkillSourceFields.path.safeParse(`${value}SKILL.md`).success,
    ),
  );
const sourceSchema = z.strictObject({
  repository: repositorySchema,
  paths: z.array(pathPrefix).check(z.minLength(1)),
});
const sourcesSchema = z.array(sourceSchema).check(
  z.minLength(1),
  z.refine(
    (sources) =>
      new Set(sources.map(({ repository }) => repository.toLowerCase()))
        .size === sources.length,
  ),
);
type RepositorySource = z.infer<typeof sourceSchema>;

const repositoryMetadata = z.object({ stargazers_count: marketCountSchema });
const output = 'catalogue/catalogue.json';
const work = '.local/catalogue-builder';

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'));
}

async function previousRepositories() {
  try {
    return skillCatalogueSchema.parse(await readJson(output)).repositories;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return [];
    throw error;
  }
}

function packageIsPortable(tree: PinnedRepository['tree'], file: string) {
  try {
    packageFiles(tree, file);
    return true;
  } catch {
    return false;
  }
}

function parseDefinition(bytes: Buffer) {
  try {
    return skillDefinition(frontMatter(bytes.toString('utf8')));
  } catch {
    return null;
  }
}

async function readRepository(
  { repository, paths }: RepositorySource,
  previous: RepositoryIndex | undefined,
): Promise<RepositoryIndex> {
  const signal = AbortSignal.timeout(45_000);
  const [pinned, metadata] = await Promise.all([
    pinGitHubRepository(repository, 'HEAD', signal),
    readPublicJson(
      new URL(`https://api.github.com/repos/${repository}`),
      signal,
    ),
  ]);
  if ('state' in pinned)
    throw new Error(`${repository}: repository tree ${pinned.state}`);
  if ('state' in metadata)
    throw new Error(`${repository}: repository metadata ${metadata.state}`);

  const originals = new Map(
    previous?.skills.map((skill) => [skill.path, skill]),
  );
  const files = pinned.tree.tree.filter(
    (entry) =>
      gitSkillSourceFields.path.safeParse(entry.path).success &&
      paths.some((prefix) => entry.path.startsWith(prefix)),
  );
  const results = await mapLimited(files, 4, async (file) => {
    const { path: filename, size, sha, mode, type } = file;
    if (
      type !== 'blob' ||
      mode !== '100644' ||
      size === undefined ||
      size <= 0 ||
      size > maxSkillMarkdownBytes ||
      !packageIsPortable(pinned.tree, filename)
    )
      return { reused: false, skill: null };
    const existing = originals.get(filename);
    if (existing?.blob === sha) return { reused: true, skill: existing };
    const bytes = await readGitHubBlob(
      repository,
      pinned.commit,
      filename,
      { size, sha },
      signal,
    ).catch((error: unknown) => {
      throw new Error(
        `${repository}/${filename}: could not verify the published file`,
        { cause: error },
      );
    });
    const definition = parseDefinition(bytes);
    const skill = definition
      ? { path: filename, blob: sha, ...definition }
      : null;
    return { reused: false, skill };
  });
  const skills = results.flatMap(({ skill }) => (skill ? [skill] : []));
  const reused = results.filter((result) => result.reused).length;
  console.log(repository, {
    skills: skills.length,
    reused,
    skipped: files.length - skills.length,
  });
  return {
    repository,
    commit: pinned.commit,
    repositoryStars:
      repositoryMetadata.safeParse(metadata.value).data?.stargazers_count ??
      null,
    skills,
  };
}

async function refreshCatalogue() {
  const lock = path.join(work, 'refresh.lock');
  const staged = path.join(lock, 'catalogue.json');
  await mkdir(work, { recursive: true });
  await mkdir(lock);
  try {
    const sources = sourcesSchema.parse(
      await readJson('catalogue/skill-sources.json'),
    );
    const previous = new Map(
      (await previousRepositories()).map((entry) => [entry.repository, entry]),
    );
    const repositories = await mapLimited(sources, 2, (source) =>
      readRepository(source, previous.get(source.repository)),
    );
    const snapshot = skillCatalogueSchema.parse({
      version: 1,
      generatedAt: new Date().toISOString(),
      repositories,
    });
    await writeFile(staged, `${JSON.stringify(snapshot, null, 2)}\n`, {
      flag: 'wx',
    });
    await rename(staged, output);
  } finally {
    await rm(staged, { force: true });
    await rmdir(lock);
  }
}

void refreshCatalogue().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Catalogue refresh failed',
  );
  process.exitCode = 1;
});
