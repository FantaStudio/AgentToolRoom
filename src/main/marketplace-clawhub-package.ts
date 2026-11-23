import { hash } from 'node:crypto';
import path from 'node:path';
import { fromBufferPromise } from 'yauzl';
import type { Entry, ZipFile } from 'yauzl';
import * as z from 'zod/mini';
import {
  MarketplaceRateLimited,
  MarketplaceUnavailable,
} from './marketplace-config';
import type { ClawHubSkill } from './marketplace-feed';
import {
  InvalidSkillPackage,
  isPortableAsset,
  isProtectedAsset,
  isSkillPath,
  maxPackageBytes,
  maxPackageFiles,
  maxSkillMarkdownBytes,
} from './skill-package';
import type { SkillFile } from './skill-package';
import { readPublicJson, readPublicZip } from './skill-updates';
import type { PublicJsonResult } from './skill-updates';

const origin = 'https://clawhub.ai';
const semver = z
  .string()
  .check(
    z.maxLength(128),
    z.regex(/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/u),
  );
const detailsSchema = z.object({
  skill: z.object({ slug: z.string() }),
  owner: z.object({ handle: z.string() }),
  latestVersion: z.nullable(z.object({ version: semver })),
  moderation: z.optional(
    z.nullable(
      z.object({
        isSuspicious: z.optional(z.boolean()),
        isMalwareBlocked: z.optional(z.boolean()),
      }),
    ),
  ),
});
const fileSchema = z.object({
  path: z.string(),
  size: z.int().check(z.nonnegative()),
  sha256: z.string().check(z.regex(/^[a-f\d]{64}$/iu)),
});
const versionSchema = z.object({
  skill: z.object({ slug: z.string() }),
  version: z.object({
    version: semver,
    files: z
      .array(fileSchema)
      .check(z.minLength(1), z.maxLength(maxPackageFiles)),
  }),
});
const archiveMeta = z.object({ slug: z.string(), version: semver });
const metadataFile = '_meta.json';
const maxArchiveMetadataBytes = 4096;
export type ClawHubRelease = Omit<ClawHubSkill, 'version'> & {
  version: string;
};

function endpoint(route: string, { owner }: ClawHubSkill) {
  const url = new URL(route, origin);
  url.searchParams.set('ownerHandle', owner);
  return url;
}

export async function resolveClawHubVersion(
  skill: ClawHubSkill,
): Promise<
  Exclude<PublicJsonResult, { value: unknown }> | { version: string | null }
> {
  const url = endpoint(
    `/api/v1/skills/${encodeURIComponent(skill.slug)}`,
    skill,
  );
  const response = await readPublicJson(url);
  if ('state' in response) return response;
  const details = detailsSchema.safeParse(response.value).data;
  if (
    details?.skill.slug !== skill.slug ||
    details.owner.handle !== skill.owner
  )
    return { state: 'unavailable' } as const;
  if (details.moderation?.isSuspicious || details.moderation?.isMalwareBlocked)
    return { version: null };
  const latest = details.latestVersion?.version;
  if (!latest) return { version: null };
  return { version: semver.safeParse(skill.version).data ?? latest };
}

type ManifestFile = z.infer<typeof fileSchema>;

function portablePaths(files: ReadonlyMap<string, ManifestFile>) {
  const casefolded = new Map<string, string>();
  for (const file of files.keys()) {
    if (!isSkillPath(file) || !isPortableAsset(file) || isProtectedAsset(file))
      return false;
    for (let part = file; part !== '.'; part = path.posix.dirname(part)) {
      const key = part.normalize('NFC').toLowerCase();
      const prior = casefolded.get(key);
      if (
        (prior !== undefined && prior !== part) ||
        (part !== file && files.has(part))
      )
        return false;
      casefolded.set(key, part);
    }
  }
  return casefolded.size <= maxPackageFiles;
}

async function readManifest(release: ClawHubRelease, signal: AbortSignal) {
  const { slug, version } = release;
  const url = endpoint(
    `/api/v1/skills/${encodeURIComponent(slug)}/versions/${encodeURIComponent(version)}`,
    release,
  );
  const response = await readPublicJson(url, signal);
  if ('state' in response) throw publicFailure(response.state);
  const manifest = versionSchema.safeParse(response.value).data;
  if (manifest?.skill.slug !== slug || manifest.version.version !== version)
    throw new InvalidSkillPackage();
  const { files } = manifest.version;
  const mapping = new Map(files.map((file) => [file.path, file]));
  const definition = mapping.get('SKILL.md');
  if (
    !definition ||
    definition.size === 0 ||
    definition.size > maxSkillMarkdownBytes ||
    mapping.size !== files.length ||
    files.reduce((size, file) => size + file.size, 0) > maxPackageBytes ||
    !portablePaths(mapping)
  )
    throw new InvalidSkillPackage();
  const urlForArchive = endpoint('/api/v1/download', release);
  urlForArchive.searchParams.set('slug', manifest.skill.slug);
  urlForArchive.searchParams.set('version', manifest.version.version);
  return { files: mapping, urlForArchive };
}

function publicFailure(state: 'rate-limited' | 'unavailable') {
  return state === 'rate-limited'
    ? new MarketplaceRateLimited()
    : new MarketplaceUnavailable();
}

async function entryBytes(zip: ZipFile, entry: Entry, maximum: number) {
  const kind = (entry.externalFileAttributes >>> 16) & 0o170000;
  if (
    (kind !== 0 && kind !== 0o100000) ||
    (entry.externalFileAttributes & 0x10) !== 0 ||
    entry.uncompressedSize > maximum
  )
    throw new InvalidSkillPackage();
  const stream: AsyncIterable<unknown> = await zip.openReadStreamPromise(entry);
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of stream) {
    if (!Buffer.isBuffer(chunk)) throw new InvalidSkillPackage();
    length += chunk.length;
    if (length > maximum) throw new InvalidSkillPackage();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function readArchive(
  archive: Buffer,
  release: ClawHubRelease,
  files: Map<string, ManifestFile>,
) {
  const zip = await fromBufferPromise(archive, { strictFileNames: true });
  try {
    let needsEnvelope = ![...files.keys()].some(
      (file) => file === metadataFile || file.startsWith(`${metadataFile}/`),
    );
    if (zip.entryCount !== files.size + Number(needsEnvelope))
      throw new InvalidSkillPackage();
    const bundle: SkillFile[] = [];
    for await (const entry of zip.eachEntry()) {
      const relative = entry.fileName;
      if (relative === metadataFile && needsEnvelope) {
        const metadata = await entryBytes(zip, entry, maxArchiveMetadataBytes);
        const value: unknown = JSON.parse(metadata.toString('utf8'));
        const parsed = archiveMeta.safeParse(value).data;
        if (parsed?.slug !== release.slug || parsed.version !== release.version)
          throw new InvalidSkillPackage();
        needsEnvelope = false;
        continue;
      }
      const expected = files.get(relative);
      if (expected?.size !== entry.uncompressedSize)
        throw new InvalidSkillPackage();
      const bytes = await entryBytes(zip, entry, expected.size);
      if (hash('sha256', bytes) !== expected.sha256.toLowerCase())
        throw new InvalidSkillPackage();
      files.delete(relative);
      bundle.push({ relative, bytes, executable: false });
    }
    if (needsEnvelope || files.size) throw new InvalidSkillPackage();
    return bundle;
  } finally {
    zip.close();
  }
}

export async function downloadClawHubSkill(release: ClawHubRelease) {
  const signal = AbortSignal.timeout(20_000);
  const { files, urlForArchive } = await readManifest(release, signal);
  const response = await readPublicZip(
    urlForArchive,
    maxPackageBytes + 256 * 1024,
    signal,
  );
  if ('state' in response) throw publicFailure(response.state);
  try {
    return await readArchive(response.bytes, release, files);
  } catch {
    throw new InvalidSkillPackage();
  }
}
