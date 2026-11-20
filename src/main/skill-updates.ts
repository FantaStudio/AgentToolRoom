import { hash } from 'node:crypto';
import path from 'node:path';
import * as z from 'zod/mini';
import type { CatalogueEntry } from '../contracts/catalogue';
import { gitShaSchema } from '../contracts/skill-management';
import type {
  SkillRevision,
  SkillUpdateReport,
  SkillUpdateState,
} from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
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

const treeSchema = z.object({
  sha: gitShaSchema,
  truncated: z.boolean(),
  tree: z.array(
    z.object({
      path: z.string(),
      type: z.string(),
      sha: gitShaSchema,
      mode: z.optional(z.string()),
      size: z.optional(z.int()),
    }),
  ),
});
const commitSchema = z.object({
  sha: gitShaSchema,
  commit: z.object({ tree: z.object({ sha: gitShaSchema }) }),
});
type GitTree = z.infer<typeof treeSchema>;
type GitHubFailure = { state: 'unavailable' | 'rate-limited' };
type TreeResult = { tree: GitTree } | GitHubFailure;
type TreeTarget = { repository: string; ref: string };
type Candidate = { id: string; revision: SkillRevision };

const maxResponseBytes = 8 * 1024 * 1024;
const maxTreeRequests = 24;
const requestsAtOnce = 4;

async function responseBytes(response: Response, maximum: number) {
  if (!response.body) throw new InvalidSkillPackage();
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maximum) throw new InvalidSkillPackage();
    parts.push(chunk);
  }
  return Buffer.concat(parts, bytes);
}

async function githubRequest(url: URL, maximum: number, signal: AbortSignal) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Agent Toolroom',
    },
    redirect: 'error',
    signal,
  });
  if (response.ok) return { bytes: await responseBytes(response, maximum) };
  const rateLimited =
    response.status === 429 ||
    (response.status === 403 &&
      response.headers.get('x-ratelimit-remaining') === '0');
  await response.body?.cancel();
  return { state: rateLimited ? 'rate-limited' : 'unavailable' } as const;
}

async function readGitHubTree(
  { repository, ref }: TreeTarget,
  signal = AbortSignal.timeout(6500),
): Promise<TreeResult> {
  const url = new URL(
    `https://api.github.com/repos/${repository}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
  );
  try {
    const response = await githubRequest(url, maxResponseBytes, signal);
    if ('state' in response) return { state: response.state };
    const input: unknown = JSON.parse(response.bytes.toString('utf8'));
    const tree = treeSchema.safeParse(input);
    return tree.success && !tree.data.truncated
      ? { tree: tree.data }
      : { state: 'unavailable' };
  } catch {
    return { state: 'unavailable' };
  }
}

function folderSha(tree: GitTree, file: string) {
  if (!tree.tree.some((entry) => entry.path === file && entry.type === 'blob'))
    return undefined;
  const lastSlash = file.lastIndexOf('/');
  if (lastSlash < 0) return tree.sha;
  const folder = file.slice(0, lastSlash);
  return tree.tree.find(
    (entry) => entry.path === folder && entry.type === 'tree',
  )?.sha;
}

function key({ repository, ref }: TreeTarget) {
  return `${repository.toLowerCase()}:${ref}`;
}

function compare(
  { revision }: Candidate,
  trees: ReadonlyMap<string, TreeResult>,
): SkillUpdateState {
  const tip = trees.get(
    key({ repository: revision.repository, ref: revision.ref ?? 'HEAD' }),
  );
  if (!tip) return 'limit';
  if ('state' in tip) return tip.state;
  const latest = folderSha(tip.tree, revision.path);
  if (!latest) return 'missing';

  if (revision.kind === 'tree')
    return latest === revision.hash ? 'current' : 'available';
  const baseline = trees.get(
    key({ repository: revision.repository, ref: revision.hash }),
  );
  if (!baseline) return 'limit';
  if ('state' in baseline) return baseline.state;
  const installed = folderSha(baseline.tree, revision.path);
  if (!installed) return 'unavailable';
  return latest === installed ? 'current' : 'available';
}

export async function checkSkillUpdates(
  entries: readonly CatalogueEntry[],
): Promise<SkillUpdateReport> {
  const candidates = entries.flatMap(({ id, skill }): Candidate[] =>
    skill?.origin === 'installed' && skill.revision
      ? [{ id, revision: skill.revision }]
      : [],
  );
  const requests = new Map<string, TreeTarget>();
  for (const { revision } of candidates) {
    const { repository } = revision;
    const tip = { repository, ref: revision.ref ?? 'HEAD' };
    requests.set(key(tip), tip);
    if (revision.kind === 'commit') {
      const baseline = { repository, ref: revision.hash };
      requests.set(key(baseline), baseline);
    }
  }

  const allowed = [...requests].slice(0, maxTreeRequests);
  const trees = new Map<string, TreeResult>();
  const nextRequest = allowed.values();
  async function fetchNext(): Promise<void> {
    const next = nextRequest.next();
    if (next.done) return;
    const [id, target] = next.value;
    trees.set(id, await readGitHubTree(target));
    await fetchNext();
  }
  await Promise.all(
    Array.from({ length: Math.min(requestsAtOnce, allowed.length) }, fetchNext),
  );

  return {
    checkedAt: new Date().toISOString(),
    results: candidates.map((candidate) => ({
      ...candidate,
      state: compare(candidate, trees),
    })),
  };
}

export type SkillVersion = {
  state: 'ready';
  commit: string;
  folderHash: string;
  files: SkillFile[];
};
type VersionResult =
  SkillVersion | GitHubFailure | { state: 'current' | 'unsupported' };

function packageFiles(tree: GitTree, file: string) {
  const directory = path.posix.dirname(file);
  const prefix = directory === '.' ? '' : `${directory}/`;
  const assets = [];
  let totalBytes = 0;
  for (const entry of tree.tree) {
    if (!entry.path.startsWith(prefix) || entry.type === 'tree') continue;
    const relative = entry.path.slice(prefix.length);
    if (!isPortableAsset(relative)) continue;
    const { mode, size, sha } = entry;
    if (
      entry.type !== 'blob' ||
      (mode !== '100644' && mode !== '100755') ||
      size === undefined ||
      size < 0 ||
      !isSkillPath(relative) ||
      isProtectedAsset(relative) ||
      (relative === 'SKILL.md' && size > maxSkillMarkdownBytes)
    ) {
      throw new InvalidSkillPackage();
    }
    totalBytes += size;
    if (totalBytes > maxPackageBytes || assets.length >= maxPackageFiles)
      throw new InvalidSkillPackage();
    assets.push({ relative, size, sha, executable: mode === '100755' });
  }
  return assets;
}

async function downloadAsset(
  repository: string,
  commit: string,
  { relative, size, sha, executable }: ReturnType<typeof packageFiles>[number],
  upstreamFile: string,
  signal: AbortSignal,
): Promise<SkillFile> {
  const directory = path.posix.dirname(upstreamFile);
  const file = directory === '.' ? relative : `${directory}/${relative}`;
  const encoded = file.split('/').map(encodeURIComponent).join('/');
  const remote = new URL(
    `https://raw.githubusercontent.com/${repository}/${commit}/${encoded}`,
  );
  const response = await githubRequest(remote, size, signal);
  if (!('bytes' in response)) throw new Error('SKILL_ASSET_UNAVAILABLE');
  const { bytes } = response;
  // Bind the HTTPS response to the Git blob advertised by the pinned tree.
  const object = Buffer.concat([Buffer.from(`blob ${String(size)}\0`), bytes]);
  if (bytes.length !== size || hash('sha1', object) !== sha)
    throw new InvalidSkillPackage();
  return { relative, bytes, executable };
}

export async function fetchSkillVersion(
  revision: SkillRevision,
  related: readonly SkillRevision[] = [],
  cancel?: AbortSignal,
): Promise<VersionResult> {
  const { repository, ref, path: upstreamFile } = revision;
  const deadline = AbortSignal.timeout(30_000);
  const signal = cancel ? AbortSignal.any([deadline, cancel]) : deadline;
  const address = new URL(
    `https://api.github.com/repos/${repository}/commits/${encodeURIComponent(ref ?? 'HEAD')}`,
  );
  try {
    const response = await githubRequest(address, 2 * 1024 * 1024, signal);
    if ('state' in response) return { state: response.state };
    const input: unknown = JSON.parse(response.bytes.toString('utf8'));
    const commit = commitSchema.parse(input);
    const tip = await readGitHubTree(
      { repository, ref: commit.commit.tree.sha },
      signal,
    );
    if ('state' in tip) return tip;
    const folderHash = folderSha(tip.tree, upstreamFile);
    if (!folderHash) return { state: 'unavailable' };
    const baselines = await recordedFolders([revision, ...related], signal);
    if (baselines.every((before) => before === folderHash))
      return { state: 'current' };
    if (!baselines.some((before) => before && before !== folderHash))
      return { state: 'unavailable' };

    const files = await mapLimited(
      packageFiles(tip.tree, upstreamFile),
      requestsAtOnce,
      (asset) =>
        downloadAsset(repository, commit.sha, asset, upstreamFile, signal),
    );
    return { state: 'ready', commit: commit.sha, folderHash, files };
  } catch (error) {
    return {
      state:
        error instanceof InvalidSkillPackage ? 'unsupported' : 'unavailable',
    };
  }
}

function recordedFolders(
  revisions: readonly SkillRevision[],
  signal: AbortSignal,
) {
  const unique = new Map(
    revisions.map((revision) => [
      `${revision.kind}:${revision.hash}`,
      revision,
    ]),
  );
  return mapLimited([...unique.values()], requestsAtOnce, (revision) =>
    revision.kind === 'tree'
      ? Promise.resolve(revision.hash)
      : recordedFolderHash(revision, signal),
  );
}

async function recordedFolderHash(
  revision: SkillRevision,
  signal: AbortSignal,
) {
  const baseline = await readGitHubTree(
    { repository: revision.repository, ref: revision.hash },
    signal,
  );
  return 'tree' in baseline ? folderSha(baseline.tree, revision.path) : null;
}
