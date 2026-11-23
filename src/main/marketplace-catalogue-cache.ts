import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod/mini';
import configuredSources from '../../catalogue/skill-sources.json';
import { skillIdSchema } from '../contracts/skill-management';
import { readBoundedFile } from '../local-files/metadata';
import { bundledSkillCatalogue } from './marketplace-catalogue';
import { skillCatalogueSchema } from './marketplace-catalogue-data';
import type { SkillCatalogue } from './marketplace-catalogue-data';
import { catalogueSourcesSchema } from './marketplace-catalogue-refresh';
import { marketIdentity } from './marketplace-feed';

export const skillCatalogueSources =
  catalogueSourcesSchema.parse(configuredSources);
const sourceKey = marketIdentity([JSON.stringify(skillCatalogueSources)]);
const pathsByRepository = new Map(
  skillCatalogueSources.map(({ repository, paths }) => [repository, paths]),
);
const maxCacheBytes = 4 * 1024 * 1024;
const cacheSchema = z.strictObject({
  sourceKey: skillIdSchema,
  nextCheck: z.int().check(z.nonnegative()),
  snapshot: z.nullable(skillCatalogueSchema),
});
type CatalogueCache = Omit<z.infer<typeof cacheSchema>, 'sourceKey'>;

export function skillCatalogueCacheFile(userData: string) {
  return path.join(userData, 'toolroom-marketplace-catalogue.json');
}

function matchesConfiguredSources({ repositories }: SkillCatalogue) {
  const origins = new Set(repositories.map(({ repository }) => repository));
  return (
    origins.size === repositories.length &&
    origins.size === pathsByRepository.size &&
    repositories.every(({ repository, skills }) => {
      const prefixes = pathsByRepository.get(repository);
      return (
        prefixes !== undefined &&
        skills.every(({ path }) =>
          prefixes.some((prefix) => path.startsWith(prefix)),
        )
      );
    })
  );
}

export async function readSkillCatalogueCache(
  file: string,
): Promise<CatalogueCache | null> {
  try {
    const { bytes } = await readBoundedFile(file, maxCacheBytes);
    const input: unknown = JSON.parse(bytes.toString('utf8'));
    const cached = cacheSchema.safeParse(input).data;
    if (cached?.sourceKey !== sourceKey) return null;
    const { nextCheck, snapshot } = cached;
    if (snapshot && !matchesConfiguredSources(snapshot)) return null;
    return { nextCheck, snapshot };
  } catch {
    return null;
  }
}

export function latestSkillCatalogue(cached: SkillCatalogue | null) {
  if (
    cached &&
    (!bundledSkillCatalogue ||
      Date.parse(cached.generatedAt) >=
        Date.parse(bundledSkillCatalogue.generatedAt))
  )
    return cached;
  return bundledSkillCatalogue;
}

export async function writeSkillCatalogueCache(
  file: string,
  value: CatalogueCache,
) {
  const content = JSON.stringify(cacheSchema.parse({ sourceKey, ...value }));
  if (Buffer.byteLength(content) > maxCacheBytes)
    throw new Error('The skill catalogue cache is too large');
  const directory = path.dirname(file);
  await mkdir(directory, { recursive: true });
  const staging = await mkdtemp(path.join(directory, '.toolroom-catalogue-'));
  try {
    const staged = path.join(staging, 'snapshot.json');
    await writeFile(staged, content, { flag: 'wx', mode: 0o600 });
    await rename(staged, file);
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}
