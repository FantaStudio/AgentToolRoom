import path from 'node:path';
import * as z from 'zod/mini';
import type { CatalogueEntry } from '../contracts/catalogue';
import { gitShaSchema, revisionKey } from '../contracts/skill-management';
import type {
  SkillRevision,
  SkillUpdateReport,
  SkillUpdateState,
} from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
import { impeccableLauncherBytes } from './impeccable-package';
import {
  gitBlobHash,
  InvalidSkillPackage,
  isPortableAsset,
  isProtectedAsset,
  isSkillPath,
  maxPackageBytes,
  maxPackageFiles,
  maxSkillMarkdownBytes,
} from './skill-package';
import type { SkillBlob, SkillFile } from './skill-package';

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
export type PinnedRepository = { commit: string; tree: GitTree };
type GitHubFailure = {
  state: 'unavailable' | 'rate-limited';
  retryAfterMs?: number;
};
type TreeResult = { tree: GitTree } | GitHubFailure;
type TreeTarget = { repository: string; ref: string };
type Candidate = { id: string; revision: SkillRevision };

const maxResponseBytes = 8 * 1024 * 1024;
const maxTreeRequests = 24;
const requestsAtOnce = 4;

function retryAfterMs(response: Response) {
  const value = response.headers.get('retry-after');
  if (!value) return undefined;
  const delay = /^\d+$/u.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - Date.now();
  return Number.isSafeInteger(delay) ? Math.max(0, delay) : undefined;
}

function rateLimitResetMs(response: Response) {
  const value = response.headers.get('x-ratelimit-reset');
  if (!value || !/^\d+$/u.test(value)) return undefined;
  const reset = Number(value) * 1000 - Date.now();
  return Number.isSafeInteger(reset) ? Math.max(0, reset) : undefined;
}

export async function responseBytes(response: Response, maximum: number) {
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

async function publicRequest(
  url: URL,
  maximum: number,
  signal: AbortSignal,
  accept = 'application/json',
): Promise<{ bytes: Buffer } | GitHubFailure> {
  const response = await fetch(url, {
    headers: {
      Accept:
        url.hostname === 'api.github.com'
          ? 'application/vnd.github+json'
          : accept,
      'User-Agent': 'Agent Toolroom',
    },
    redirect: 'error',
    signal,
  });
  if (response.ok) return { bytes: await responseBytes(response, maximum) };
  const github =
    url.hostname === 'api.github.com' || url.hostname === 'api.mcp.github.com';
  const exhausted = response.headers.get('x-ratelimit-remaining') === '0';
  const retry = retryAfterMs(response);
  const reset = github && exhausted ? rateLimitResetMs(response) : undefined;
  const delay = reset === undefined ? retry : Math.max(retry ?? 0, reset);
  const rateLimited =
    response.status === 429 ||
    (response.status === 403 && (exhausted || (github && retry !== undefined)));
  await response.body?.cancel();
  return {
    state: rateLimited ? 'rate-limited' : 'unavailable',
    ...(delay === undefined ? {} : { retryAfterMs: delay }),
  };
}

export async function readPublicText(
  url: URL,
  maximum: number,
): Promise<GitHubFailure | { value: string }> {
  try {
    const response = await publicRequest(
      url,
      maximum,
      AbortSignal.timeout(6000),
      'text/html, text/plain',
    );
    return 'state' in response
      ? response
      : { value: response.bytes.toString('utf8') };
  } catch {
    return { state: 'unavailable' };
  }
}

export type PublicJsonResult = GitHubFailure | { value: unknown };

export function readPublicZip(url: URL, maximum: number, signal: AbortSignal) {
  return publicRequest(url, maximum, signal, 'application/zip');
}

export async function readPublicJson(
  url: URL,
  signal = AbortSignal.timeout(10_000),
): Promise<PublicJsonResult> {
  try {
    const response = await publicRequest(url, maxResponseBytes, signal);
    if ('state' in response) return response;
    const value: unknown = JSON.parse(response.bytes.toString('utf8'));
    return { value };
  } catch {
    return { state: 'unavailable' };
  }
}

async function readGitHubTree(
  { repository, ref }: TreeTarget,
  signal = AbortSignal.timeout(6500),
): Promise<TreeResult> {
  const url = new URL(
    `https://api.github.com/repos/${repository}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
  );
  try {
    const response = await publicRequest(url, maxResponseBytes, signal);
    if ('state' in response) return response;
    const input: unknown = JSON.parse(response.bytes.toString('utf8'));
    const tree = treeSchema.safeParse(input);
    return tree.success && !tree.data.truncated
      ? { tree: tree.data }
      : { state: 'unavailable' };
  } catch {
    return { state: 'unavailable' };
  }
}

export function folderSha(tree: GitTree, file: string) {
  if (!tree.tree.some((entry) => entry.path === file && entry.type === 'blob'))
    return undefined;
  const lastSlash = file.lastIndexOf('/');
  if (lastSlash < 0) return tree.sha;
  const folder = file.slice(0, lastSlash);
  return tree.tree.find(
    (entry) => entry.path === folder && entry.type === 'tree',
  )?.sha;
}

export async function pinGitHubRepository(
  repository: string,
  ref: string,
  signal = AbortSignal.timeout(15_000),
): Promise<PinnedRepository | GitHubFailure> {
  const address = new URL(
    `https://api.github.com/repos/${repository}/commits/${encodeURIComponent(ref)}`,
  );
  const response = await readPublicJson(address, signal);
  if ('state' in response) return response;
  const commit = commitSchema.safeParse(response.value);
  if (!commit.success) return { state: 'unavailable' };
  const tip = await readGitHubTree(
    { repository, ref: commit.data.commit.tree.sha },
    signal,
  );
  if ('state' in tip) return tip;
  return tip.tree.sha === commit.data.commit.tree.sha
    ? { commit: commit.data.sha, tree: tip.tree }
    : { state: 'unavailable' };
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

type RecordedFolder = { hash: string; files: readonly SkillBlob[] | null };
export type SkillVersion = {
  state: 'ready';
  commit: string;
  folderHash: string;
  files: SkillFile[];
  baselines: ReadonlyMap<string, RecordedFolder | null>;
};
type VersionResult =
  SkillVersion | GitHubFailure | { state: 'current' | 'unsupported' };

export function packageFiles(tree: GitTree, file: string) {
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
  const bytes = await readGitHubBlob(
    repository,
    commit,
    file,
    { size, sha },
    signal,
  );
  return {
    relative,
    bytes: impeccableLauncherBytes(repository, relative, bytes),
    executable,
  };
}

export class GitHubBlobUnavailable extends Error {
  constructor(readonly retryAfterMs: number | undefined) {
    super('SKILL_ASSET_UNAVAILABLE');
  }
}

export async function readGitHubBlob(
  repository: string,
  commit: string,
  file: string,
  { size, sha }: { size: number; sha: string },
  signal = AbortSignal.timeout(10_000),
) {
  const encoded = file.split('/').map(encodeURIComponent).join('/');
  const remote = new URL(
    `https://raw.githubusercontent.com/${repository}/${commit}/${encoded}`,
  );
  const response = await publicRequest(remote, size, signal);
  if (!('bytes' in response))
    throw new GitHubBlobUnavailable(response.retryAfterMs);
  const { bytes } = response;
  // Bind the HTTPS response to the Git blob advertised by the pinned tree.
  if (bytes.length !== size || gitBlobHash(bytes) !== sha)
    throw new InvalidSkillPackage();
  return bytes;
}

export async function downloadSkillFiles(
  repository: string,
  pinned: PinnedRepository,
  upstreamFile: string,
  signal = AbortSignal.timeout(30_000),
  onProgress?: (completed: number, total: number) => void,
) {
  const assets = packageFiles(pinned.tree, upstreamFile);
  let completed = 0;
  let downloading = true;
  if (assets.length) onProgress?.(completed, assets.length);
  try {
    return await mapLimited(assets, requestsAtOnce, async (asset) => {
      const file = await downloadAsset(
        repository,
        pinned.commit,
        asset,
        upstreamFile,
        signal,
      );
      if (downloading && !signal.aborted)
        onProgress?.(++completed, assets.length);
      return file;
    });
  } finally {
    downloading = false;
  }
}

export async function fetchSkillVersion(
  revision: SkillRevision,
  {
    related = [],
    signal: cancel,
    verifyLocal = false,
    onDownload,
  }: {
    related?: readonly SkillRevision[];
    signal?: AbortSignal;
    verifyLocal?: boolean;
    onDownload?: (completed: number, total: number) => void;
  } = {},
): Promise<VersionResult> {
  const { repository, ref, path: upstreamFile } = revision;
  const deadline = AbortSignal.timeout(30_000);
  const signal = cancel ? AbortSignal.any([deadline, cancel]) : deadline;
  try {
    const tip = await pinGitHubRepository(repository, ref ?? 'HEAD', signal);
    if ('state' in tip) return tip;
    const folderHash = folderSha(tip.tree, upstreamFile);
    if (!folderHash) return { state: 'unavailable' };
    const baselines = await recordedFolders(
      [revision, ...related],
      folderHash,
      verifyLocal,
      signal,
    );
    const previous = [...baselines.values()];
    if (previous.every((before) => before?.hash === folderHash))
      return { state: 'current' };
    if (!previous.some((before) => before && before.hash !== folderHash))
      return { state: 'unavailable' };

    const files = await downloadSkillFiles(
      repository,
      tip,
      upstreamFile,
      signal,
      onDownload,
    );
    return { state: 'ready', commit: tip.commit, folderHash, files, baselines };
  } catch (error) {
    return {
      state:
        error instanceof InvalidSkillPackage ? 'unsupported' : 'unavailable',
    };
  }
}

async function recordedFolders(
  revisions: readonly SkillRevision[],
  latest: string,
  verifyLocal: boolean,
  signal: AbortSignal,
) {
  const unique = new Map(
    revisions.map((revision) => [revisionKey(revision), revision]),
  );
  const records = await mapLimited(
    [...unique],
    requestsAtOnce,
    async ([id, revision]) =>
      [
        id,
        await recordedFolder(revision, latest, verifyLocal, signal),
      ] as const,
  );
  return new Map(records);
}

async function recordedFolder(
  revision: SkillRevision,
  latest: string,
  verifyLocal: boolean,
  signal: AbortSignal,
): Promise<RecordedFolder | null> {
  const isTree = revision.kind === 'tree';
  if (isTree && (!verifyLocal || revision.hash === latest))
    return { hash: revision.hash, files: null };
  const baseline = await readGitHubTree(
    { repository: revision.repository, ref: revision.hash },
    signal,
  );
  if (!('tree' in baseline) || (isTree && baseline.tree.sha !== revision.hash))
    return null;
  const file = isTree ? 'SKILL.md' : revision.path;
  const hash = folderSha(baseline.tree, file);
  if (!hash) return null;
  try {
    const files =
      verifyLocal && hash !== latest ? packageFiles(baseline.tree, file) : null;
    return { hash, files };
  } catch {
    return null;
  }
}
