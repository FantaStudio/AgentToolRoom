import path from 'node:path';
import { parse as parseToml } from 'smol-toml';
import * as z from 'zod/mini';
import { providerIds } from '../contracts/catalogue';
import type { ProviderId } from '../contracts/catalogue';
import type { MarketItem, MarketPackage } from '../contracts/marketplace';
import { marketCategory } from './marketplace-categories';
import {
  gitSkillSourceFields,
  repositorySchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import { frontMatter } from '../local-files/yaml-metadata';
import {
  folderSha,
  packageFiles,
  pinGitHubRepository,
  readGitHubBlob,
} from './skill-updates';
import type { PinnedRepository } from './skill-updates';
import { isSkillPath, maxSkillMarkdownBytes } from './skill-package';
import { marketIdentity } from './marketplace-feed';
import type { ClawHubSkill, GitAsset, MarketListing } from './marketplace-feed';
import { resolveClawHubVersion } from './marketplace-clawhub-package';
import type { ClawHubRelease } from './marketplace-clawhub-package';

type BlobInfo = { size: number; sha: string };

export type MarketRecipe =
  | {
      kind: 'skill';
      repository: string;
      ref: string | null;
      file: string;
      commit: string;
      folderHash: string;
      definition: BlobInfo;
      resources: string[];
    }
  | { kind: 'mcp'; key: string; endpoint: string }
  | ({ kind: 'clawhub-skill' } & ClawHubRelease)
  | { kind: 'agent'; filename: string; bytes: Buffer };

export type ResolvedPackage = {
  view: MarketPackage;
  recipe: MarketRecipe | null;
};

export async function readMarketSkillDefinition(
  recipe: Extract<MarketRecipe, { kind: 'skill' }>,
  signal?: AbortSignal,
) {
  const raw = await readGitHubBlob(
    recipe.repository,
    recipe.commit,
    recipe.file,
    recipe.definition,
    signal,
  );
  return frontMatter(raw.toString('utf8'));
}

type PackageResolution =
  | { state: 'ready'; packages: ResolvedPackage[] }
  | { state: 'invalid' | 'unsupported' | 'unavailable' | 'rate-limited' };

const mcpProviders: ProviderId[] = ['codex', 'cursor', 'copilot'];
const gitPath = /^[A-Za-z\d_.-]+(?:\/[A-Za-z\d_.-]+)*$/u;
const agentFields = z.object({
  name: z.optional(z.string()),
  description: z.optional(z.string()),
  developer_instructions: z.optional(z.string()),
  tools: z.optional(z.union([z.string(), z.array(z.string())])),
});
const copilotAgentTarget = z.object({
  target: z.optional(z.enum(['vscode', 'github-copilot'])),
});

function cleanGitPath(value: string) {
  return (
    value.length <= 512 &&
    gitPath.test(value) &&
    value.split('/').every((part) => part !== '.' && part !== '..')
  );
}

function agentProvider(file: string): ProviderId | null {
  if (file.endsWith('.agent.md')) return 'copilot';
  if (/^(?:\.codex\/)?agents\/[A-Za-z\d_.-]+\.toml$/u.test(file))
    return 'codex';
  if (/^\.claude\/agents\/[A-Za-z\d_.-]+\.md$/u.test(file)) return 'claude';
  if (/^\.cursor\/agents\/[A-Za-z\d_.-]+\.md$/u.test(file)) return 'cursor';
  return null;
}

function parsePublicImport(input: string): GitAsset[] {
  const safe = skillWebSourceSchema.safeParse(input);
  if (!safe.success) return [];
  const url = new URL(safe.data);
  if (url.origin !== 'https://github.com') return [];
  let parts: string[];
  try {
    parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return [];
  }
  const [owner, repositoryName, mode, revision, ...segments] = parts;
  if (!owner || !repositoryName) return [];
  const repository = repositorySchema.safeParse(
    `${owner}/${repositoryName.replace(/\.git$/u, '')}`,
  );
  if (!repository.success) return [];
  const candidate = importRoute(
    repository.data,
    mode,
    revision,
    segments.join('/'),
  );
  const alternatives = segments
    .slice(0, 5)
    .map((_, index) =>
      importRoute(
        repository.data,
        mode,
        [revision, ...segments.slice(0, index + 1)].join('/'),
        segments.slice(index + 1).join('/'),
      ),
    );
  return [candidate, ...alternatives].filter((asset) => asset !== null);
}

function importRoute(
  repository: string,
  mode: string | undefined,
  revision: string | undefined,
  file: string,
): GitAsset | null {
  if (mode === undefined)
    return {
      kind: 'skill',
      repository,
      ref: null,
      file: null,
      hint: null,
    };
  if (mode !== 'tree' && mode !== 'blob') return null;
  const ref = gitSkillSourceFields.ref.safeParse(revision);
  if (!ref.success) return null;
  if (!file && mode === 'tree')
    return {
      kind: 'skill',
      repository,
      ref: ref.data,
      file: null,
      hint: null,
    };
  if (!cleanGitPath(file)) return null;
  if (mode === 'blob' && agentProvider(file))
    return {
      kind: 'agent',
      repository,
      ref: ref.data,
      file,
      hint: null,
    };
  const skillPath = mode === 'tree' ? `${file}/SKILL.md` : file;
  if (!gitSkillSourceFields.path.safeParse(skillPath).success) return null;
  return {
    kind: 'skill',
    repository,
    ref: ref.data,
    file: skillPath,
    hint: null,
  };
}

function boundedTitle(value: string | undefined, fallback: string) {
  return value?.trim().slice(0, 256) || fallback.slice(0, 256);
}

function repositoryItem(
  asset: GitAsset,
  pinned: PinnedRepository,
  file: string,
  source: MarketItem['source'],
  title: string,
  description: string | null,
): MarketItem {
  return {
    id: marketIdentity([
      'resolved',
      source,
      asset.kind,
      asset.repository,
      asset.ref,
      pinned.commit,
      file,
    ]),
    kind: asset.kind,
    category: marketCategory(title, description),
    name: title,
    description,
    source,
    origin: asset.repository,
    url: `https://github.com/${asset.repository}/blob/${pinned.commit}/${file}`,
    version: pinned.commit.slice(0, 12),
    setup: 'ready',
  };
}

function skillTitle(file: string, repository: string) {
  const directory = path.posix.dirname(file);
  return directory === '.'
    ? path.posix.basename(repository)
    : path.posix.basename(directory);
}

function skillCandidates(asset: GitAsset, pinned: PinnedRepository) {
  const candidates = pinned.tree.tree.filter(
    (entry) =>
      entry.type === 'blob' &&
      entry.mode === '100644' &&
      entry.size !== undefined &&
      entry.size > 0 &&
      entry.size <= maxSkillMarkdownBytes &&
      gitSkillSourceFields.path.safeParse(entry.path).success,
  );
  if (asset.file)
    return candidates.filter((entry) => entry.path === asset.file);
  if (!asset.hint) return candidates.slice(0, 80);
  const expected = asset.hint.toLowerCase();
  const matched = candidates.filter(
    (entry) =>
      skillTitle(entry.path, asset.repository).toLowerCase() === expected ||
      path.posix.dirname(entry.path).toLowerCase() === expected,
  );
  // Ambiguous catalogue slugs are resolved through an explicit package choice.
  return (matched.length ? matched : candidates).slice(0, 80);
}

function resolveSkills(
  asset: GitAsset,
  pinned: PinnedRepository,
  source: MarketItem['source'],
) {
  const packages: ResolvedPackage[] = [];
  for (const { path: file, size, sha } of skillCandidates(asset, pinned)) {
    const folderHash = folderSha(pinned.tree, file);
    if (!folderHash || size === undefined) continue;
    const resources = skillResources(pinned, file);
    if (!resources) continue;
    const view = repositoryItem(
      asset,
      pinned,
      file,
      source,
      skillTitle(file, asset.repository),
      null,
    );
    packages.push({
      view: {
        ...view,
        providers: providerIds,
        setup: 'ready',
        endpoint: null,
        definitionPath: file,
        agent: null,
      },
      recipe: {
        kind: 'skill',
        repository: asset.repository,
        ref: asset.ref,
        file,
        commit: pinned.commit,
        folderHash,
        definition: { size, sha },
        resources,
      },
    });
  }
  return packages;
}

function skillResources(pinned: PinnedRepository, file: string) {
  try {
    return packageFiles(pinned.tree, file)
      .map(({ relative }) => relative)
      .filter((relative) => relative !== 'SKILL.md');
  } catch {
    return null;
  }
}

async function resolveAgent(
  asset: GitAsset,
  pinned: PinnedRepository,
  source: MarketItem['source'],
) {
  const file = asset.file;
  const provider = file && (asset.agentProvider ?? agentProvider(file));
  if (!file || !provider) return [];
  const blob = pinned.tree.tree.find(({ path }) => path === file);
  if (
    blob?.type !== 'blob' ||
    blob.mode !== '100644' ||
    blob.size === undefined ||
    blob.size <= 0 ||
    blob.size > maxSkillMarkdownBytes
  )
    return [];
  const bytes = await readGitHubBlob(asset.repository, pinned.commit, file, {
    size: blob.size,
    sha: blob.sha,
  });
  const raw = bytes.toString('utf8');
  const input: unknown =
    provider === 'codex' ? parseToml(raw) : frontMatter(raw);
  const fields = agentFields.safeParse(input);
  if (
    !fields.success ||
    !fields.data.description?.trim() ||
    (provider === 'codex' &&
      (!fields.data.name?.trim() ||
        !fields.data.developer_instructions?.trim()))
  )
    return [];
  const agent = agentInfo(provider, input, fields.data.tools);
  if (!agent) return [];
  const filename = path.posix.basename(file);
  if (!isSkillPath(filename)) return [];
  const view = repositoryItem(
    asset,
    pinned,
    file,
    source,
    boundedTitle(
      fields.data.name,
      filename.replace(/(?:\.agent)?\.md$|\.toml$/u, ''),
    ),
    fields.data.description.trim().slice(0, 2048),
  );
  return [
    {
      view: {
        ...view,
        providers: [provider],
        setup: 'ready',
        endpoint: null,
        definitionPath: file,
        agent,
      },
      recipe: { kind: 'agent', filename, bytes },
    },
  ] satisfies ResolvedPackage[];
}

function agentInfo(
  provider: ProviderId,
  input: unknown,
  tools: string | string[] | undefined,
): MarketPackage['agent'] {
  const copilot = provider === 'copilot';
  const metadata = copilotAgentTarget.safeParse(copilot ? input : {});
  if (!metadata.success) return null;
  const entries = typeof tools === 'string' ? tools.split(',') : tools;
  const names = entries
    ?.map((tool) => tool.trim().slice(0, 256))
    .filter(Boolean);
  const nativeFormat = provider === 'codex' ? 'toml' : 'markdown';
  return {
    format: copilot ? 'copilot-markdown' : nativeFormat,
    target: metadata.data.target ?? null,
    tools: names?.slice(0, 64) ?? null,
  };
}

async function resolveGitPackage(
  asset: GitAsset,
  source: MarketItem['source'],
  signal = AbortSignal.timeout(15_000),
): Promise<PackageResolution> {
  try {
    const pinned = await pinGitHubRepository(
      asset.repository,
      asset.commit ?? asset.ref ?? 'HEAD',
      signal,
    );
    if ('state' in pinned) return pinned;
    if (asset.commit && pinned.commit !== asset.commit)
      return { state: 'unavailable' };
    const packages =
      asset.kind === 'skill'
        ? resolveSkills(asset, pinned, source)
        : await resolveAgent(asset, pinned, source);
    const only = packages.length === 1 ? packages[0] : undefined;
    if (only?.recipe?.kind === 'skill') {
      const fields = await readMarketSkillDefinition(only.recipe, signal);
      if (typeof fields?.description === 'string')
        only.view.description =
          fields.description.trim().slice(0, 2048) || null;
    }
    return packages.length
      ? { state: 'ready', packages }
      : { state: 'unsupported' };
  } catch {
    return { state: 'unavailable' };
  }
}

export async function resolvePublicImport(
  input: string,
  source: 'github' | 'skillsmp' = 'github',
): Promise<PackageResolution> {
  const assets = parsePublicImport(input).filter(
    ({ kind }) => source === 'github' || kind === 'skill',
  );
  if (!assets.length) return { state: 'invalid' };
  const signal = AbortSignal.timeout(15_000);
  for (const asset of assets) {
    const result = await resolveGitPackage(asset, source, signal);
    if (result.state !== 'unavailable' || signal.aborted) return result;
  }
  return { state: 'unavailable' };
}

export async function resolveMarketListing(
  listing: MarketListing,
): Promise<PackageResolution> {
  const { item, asset } = listing;
  if (asset.kind === 'skill' || asset.kind === 'agent')
    return resolveGitPackage(asset, item.source);
  if (asset.kind === 'skill-link')
    return resolvePublicImport(item.url, 'skillsmp');
  if (asset.kind === 'clawhub-skill') return resolveClawHubListing(item, asset);
  const recipe: MarketRecipe | null =
    asset.kind === 'mcp' && asset.config
      ? { kind: 'mcp', ...asset.config }
      : null;
  return {
    state: 'ready',
    packages: [
      {
        view: {
          ...item,
          providers: recipe ? mcpProviders : [],
          endpoint: recipe?.endpoint ?? null,
          definitionPath: null,
          agent: null,
        },
        recipe,
      },
    ],
  };
}

async function resolveClawHubListing(
  item: MarketItem,
  skill: ClawHubSkill,
): Promise<PackageResolution> {
  const published = await resolveClawHubVersion(skill);
  if ('state' in published) return published;
  const { version } = published;
  const recipe: MarketRecipe | null = version
    ? { kind: 'clawhub-skill', owner: skill.owner, slug: skill.slug, version }
    : null;
  return {
    state: 'ready',
    packages: [
      {
        view: {
          ...item,
          id: marketIdentity([
            'clawhub-release',
            skill.owner,
            skill.slug,
            version,
          ]),
          providers: recipe ? providerIds : [],
          setup: recipe ? 'ready' : 'editor',
          version,
          definitionPath: recipe ? 'SKILL.md' : null,
          endpoint: null,
          agent: null,
        },
        recipe,
      },
    ],
  };
}
