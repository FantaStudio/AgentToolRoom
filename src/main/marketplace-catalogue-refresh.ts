import * as z from 'zod/mini';
import { marketCountSchema } from '../contracts/marketplace';
import {
  gitSkillSourceFields,
  repositorySchema,
} from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
import { frontMatter } from '../local-files/yaml-metadata';
import { skillCatalogueSchema } from './marketplace-catalogue-data';
import type { SkillCatalogue } from './marketplace-catalogue-data';
import { maxSkillMarkdownBytes, skillDefinition } from './skill-package';
import {
  GitHubBlobUnavailable,
  packageFiles,
  pinGitHubRepository,
  readGitHubBlob,
  readPublicJson,
} from './skill-updates';
import type { PinnedRepository } from './skill-updates';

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
export const catalogueSourcesSchema = z.array(sourceSchema).check(
  z.minLength(1),
  z.refine(
    (sources) =>
      new Set(sources.map(({ repository }) => repository.toLowerCase()))
        .size === sources.length,
  ),
);
type RepositorySource = z.infer<typeof sourceSchema>;

const repositoryMetadata = z.object({ stargazers_count: marketCountSchema });
type CatalogueSources = z.infer<typeof catalogueSourcesSchema>;

export class CatalogueRefreshError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number | undefined,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

type RefreshWork = {
  signal: AbortSignal;
  fail: (error: unknown) => void;
};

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

async function readAll<T, U>(
  items: readonly T[],
  concurrency: number,
  refresh: RefreshWork,
  read: (item: T) => Promise<U>,
) {
  const results = await mapLimited(items, concurrency, async (item) => {
    if (refresh.signal.aborted) return [];
    try {
      return [await read(item)];
    } catch (error) {
      // Stop new work and let every active worker settle before unlocking.
      refresh.fail(error);
      return [];
    }
  });
  refresh.signal.throwIfAborted();
  return results.flat();
}

async function readRepository(
  { repository, paths }: RepositorySource,
  previous: RepositoryIndex | undefined,
  refresh: RefreshWork,
) {
  const signal = AbortSignal.any([refresh.signal, AbortSignal.timeout(45_000)]);
  const [pinned, metadata] = await Promise.all([
    pinGitHubRepository(repository, 'HEAD', signal),
    readPublicJson(
      new URL(`https://api.github.com/repos/${repository}`),
      signal,
    ),
  ]);
  const retryAfterMs = Math.max(
    'state' in pinned ? (pinned.retryAfterMs ?? 0) : 0,
    'state' in metadata ? (metadata.retryAfterMs ?? 0) : 0,
  );
  if ('state' in pinned)
    throw new CatalogueRefreshError(
      `${repository}: repository tree ${pinned.state}`,
      retryAfterMs,
    );
  if ('state' in metadata)
    throw new CatalogueRefreshError(
      `${repository}: repository metadata ${metadata.state}`,
      retryAfterMs,
    );

  const originals = new Map(
    previous?.skills.map((skill) => [skill.path, skill]),
  );
  const files = pinned.tree.tree.filter(
    (entry) =>
      gitSkillSourceFields.path.safeParse(entry.path).success &&
      paths.some((prefix) => entry.path.startsWith(prefix)),
  );
  const results = await readAll(files, 4, refresh, async (file) => {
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
      throw new CatalogueRefreshError(
        `${repository}/${filename}: could not verify the published file`,
        error instanceof GitHubBlobUnavailable ? error.retryAfterMs : undefined,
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
  const index: RepositoryIndex = {
    repository,
    commit: pinned.commit,
    repositoryStars:
      repositoryMetadata.safeParse(metadata.value).data?.stargazers_count ??
      null,
    skills,
  };
  return {
    index,
    summary: {
      repository,
      skills: skills.length,
      reused,
      skipped: files.length - skills.length,
    },
  };
}

export async function rebuildSkillCatalogue(
  sources: CatalogueSources,
  previous: SkillCatalogue | null,
  refresh: AbortController,
) {
  const originals = new Map(
    previous?.repositories.map((entry) => [entry.repository, entry]),
  );
  let longestRetry = 0;
  const work: RefreshWork = {
    signal: refresh.signal,
    fail(error) {
      if (error instanceof CatalogueRefreshError)
        longestRetry = Math.max(longestRetry, error.retryAfterMs ?? 0);
      refresh.abort(error);
    },
  };
  const results = await readAll(sources, 2, work, (source) =>
    readRepository(source, originals.get(source.repository), work),
  ).catch((error: unknown) => {
    if (longestRetry === 0) throw error;
    const message =
      error instanceof Error ? error.message : 'Catalogue refresh failed';
    throw new CatalogueRefreshError(message, longestRetry, { cause: error });
  });
  const snapshot = skillCatalogueSchema.parse({
    version: 1,
    generatedAt: new Date().toISOString(),
    repositories: results.map(({ index }) => index),
  });
  return { snapshot, summaries: results.map(({ summary }) => summary) };
}
