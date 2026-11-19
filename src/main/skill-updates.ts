import * as z from 'zod/mini';
import type { CatalogueEntry } from '../contracts/catalogue';
import { gitShaSchema } from '../contracts/skill-management';
import type {
  SkillRevision,
  SkillUpdateReport,
  SkillUpdateState,
} from '../contracts/skill-management';

const treeSchema = z.object({
  sha: gitShaSchema,
  truncated: z.boolean(),
  tree: z.array(
    z.object({ path: z.string(), type: z.string(), sha: gitShaSchema }),
  ),
});
type GitTree = z.infer<typeof treeSchema>;
type TreeResult =
  { tree: GitTree } | { state: 'unavailable' | 'rate-limited' | 'limit' };
type TreeTarget = { repository: string; ref: string };
type Candidate = { id: string; revision: SkillRevision };

const maxResponseBytes = 8 * 1024 * 1024;
const maxTreeRequests = 24;
const requestsAtOnce = 4;

async function parseTree(response: Response): Promise<GitTree | null> {
  if (!response.body) return null;
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxResponseBytes) return null;
    parts.push(decoder.decode(chunk, { stream: true }));
  }
  parts.push(decoder.decode());
  const input: unknown = JSON.parse(parts.join(''));
  const tree = treeSchema.safeParse(input);
  return tree.success && !tree.data.truncated ? tree.data : null;
}

async function readGitHubTree({
  repository,
  ref,
}: TreeTarget): Promise<TreeResult> {
  const url = new URL(
    `https://api.github.com/repos/${repository}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
  );
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Agent Toolroom',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) {
      const rateLimited =
        response.status === 429 ||
        (response.status === 403 &&
          response.headers.get('x-ratelimit-remaining') === '0');
      await response.body?.cancel();
      return { state: rateLimited ? 'rate-limited' : 'unavailable' };
    }
    const tree = await parseTree(response);
    return tree ? { tree } : { state: 'unavailable' };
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
