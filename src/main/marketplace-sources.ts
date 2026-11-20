import { hash } from 'node:crypto';
import { isIP } from 'node:net';
import * as z from 'zod/mini';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
} from '../contracts/marketplace';
import {
  repositorySchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import { marketCategory, skillsDiscoveryQuery } from './marketplace-categories';
import { readPublicJson } from './skill-updates';

export type GitAsset = {
  kind: 'skill' | 'agent';
  repository: string;
  ref: string | null;
  file: string | null;
  hint: string | null;
};

export type MarketListing = {
  item: MarketItem;
  asset:
    | GitAsset
    | { kind: 'mcp'; config: { key: string; endpoint: string } | null }
    | { kind: 'plugin' };
};

type SourceResult = {
  state: MarketBrowseResult['state'];
  listings: MarketListing[];
  cursor: string | null;
  total: number | null;
};
type Category = MarketBrowse['category'];

const skillsSchema = z.object({
  skills: z.array(z.unknown()),
});
const skillSearchRow = z.object({
  id: z.string(),
  source: repositorySchema,
  skillId: z.optional(z.string()),
  name: z.string(),
  description: z.optional(z.nullable(z.string())),
});
const registrySchema = z.object({
  servers: z.array(z.unknown()),
  metadata: z.object({ nextCursor: z.optional(z.nullable(z.string())) }),
});
const serverSchema = z.object({
  server: z.object({
    name: z.string(),
    title: z.optional(z.string()),
    description: z.string(),
    version: z.string(),
    repository: z.optional(z.object({ url: z.string() })),
    remotes: z.optional(z.array(z.unknown())),
  }),
});
const remoteSchema = z.object({
  type: z.literal('streamable-http'),
  url: z.string(),
  headers: z.optional(z.array(z.unknown())),
  variables: z.optional(z.record(z.string(), z.unknown())),
});
const agentRowSchema = z.object({
  type: z.literal('file'),
  path: z.string().check(z.regex(/^agents\/[A-Za-z0-9_.-]+\.agent\.md$/u)),
});
const pluginCatalogueSchema = z.object({ plugins: z.array(z.unknown()) });
const pluginRowSchema = z.object({
  name: z.string().check(z.regex(/^[a-z\d][a-z\d-]{0,100}$/u)),
  description: z.optional(z.string()),
  version: z.optional(z.string()),
  repository: z.optional(z.string()),
  source: z.unknown(),
});

const registryUrl = 'https://registry.modelcontextprotocol.io/v0.1/servers';
const copilotCollection = 'github/awesome-copilot';

export function marketIdentity(identity: readonly (string | null)[]) {
  return hash('sha256', JSON.stringify(identity));
}

function result(
  listings: MarketListing[],
  cursor: string | null = null,
): SourceResult {
  return {
    state: 'ready',
    listings: uniqueListings(listings).slice(0, 120),
    cursor,
    total: null,
  };
}

function failed(state: 'unavailable' | 'rate-limited'): SourceResult {
  return { state, listings: [], cursor: null, total: null };
}

function uniqueListings(listings: MarketListing[]) {
  return [
    ...new Map(listings.map((listing) => [listing.item.id, listing])).values(),
  ];
}

function inCategory(listings: MarketListing[], category: Category) {
  return category === 'all'
    ? listings
    : listings.filter(({ item }) => item.category === category);
}

function pageListings(
  listings: MarketListing[],
  cursor: string | null,
  complete: boolean,
): SourceResult {
  const unique = uniqueListings(listings);
  const offset = cursor && /^\d{1,4}$/u.test(cursor) ? Number(cursor) : 0;
  const next = offset + 30;
  return {
    ...result(
      unique.slice(offset, next),
      next < unique.length ? String(next) : null,
    ),
    total: complete ? unique.length : null,
  };
}

function label(value: string, fallback: string, max = 256) {
  return value.trim().slice(0, max) || fallback.slice(0, max);
}

function passQuery(query: string, values: string[]) {
  const normalized = query.toLowerCase();
  return values.some((value) => value.toLowerCase().includes(normalized));
}

async function searchSkills(query: string, category: Category) {
  query = skillsDiscoveryQuery(query, category);
  if (query.length < 2) return result([]);
  const url = new URL('https://skills.sh/api/search');
  url.searchParams.set('q', query);
  const response = await readPublicJson(url);
  if ('state' in response) return failed(response.state);
  const parsed = skillsSchema.safeParse(response.value);
  if (!parsed.success) return failed('unavailable');
  const listings: MarketListing[] = [];
  for (const row of parsed.data.skills.slice(0, 120)) {
    const skill = skillSearchRow.safeParse(row);
    if (!skill.success) continue;
    const { id, source, skillId, name, description } = skill.data;
    if (!id.trim() || id.length > 512) continue;
    const summary = label(description ?? '', '', 2048) || null;
    listings.push({
      item: {
        id: marketIdentity(['skills', source.toLowerCase(), id]),
        kind: 'skill',
        category: marketCategory(name, summary),
        name: label(name, source),
        description: summary,
        source: 'skills',
        origin: source,
        url: `https://github.com/${source}`,
        version: null,
        setup: 'ready',
      },
      asset: {
        kind: 'skill',
        repository: source,
        ref: null,
        file: null,
        hint: (skillId ?? name).trim().slice(0, 128),
      },
    });
  }
  return result(inCategory(listings, category));
}

function publicEndpoint(value: unknown) {
  const option = remoteSchema.safeParse(value);
  if (
    !option.success ||
    option.data.headers?.length ||
    Object.keys(option.data.variables ?? {}).length
  )
    return null;
  const parsed = skillWebSourceSchema.safeParse(option.data.url);
  if (!parsed.success || /[{}]/u.test(parsed.data)) return null;
  const url = new URL(parsed.data);
  const host = url.hostname.replace(/^\[|\]$/gu, '');
  return !isIP(host) &&
    host.includes('.') &&
    !/\.(?:localhost|local|internal)\.?$/u.test(host)
    ? url.href
    : null;
}

function registryListing(row: unknown): MarketListing | null {
  const parsed = serverSchema.safeParse(row);
  if (!parsed.success) return null;
  const { name, title, description, version, repository, remotes } =
    parsed.data.server;
  if (!name.trim() || name.length > 256 || !version.trim()) return null;
  const repo = skillWebSourceSchema.safeParse(repository?.url);
  const versionUrl = new URL(
    `${registryUrl}/${encodeURIComponent(name)}/versions/latest`,
  );
  const endpoint =
    remotes?.map(publicEndpoint).find((value) => value !== null) ?? null;
  const key = name
    .split('/')
    .at(-1)
    ?.replace(/[^A-Za-z\d_-]+/gu, '-')
    .slice(0, 80);
  const config =
    endpoint && key?.match(/[A-Za-z\d]/u) ? { key, endpoint } : null;
  const summary = label(description, '', 2048) || null;
  return {
    item: {
      id: marketIdentity(['registry', name, version]),
      kind: 'mcp',
      category: marketCategory(
        `${title ?? ''} ${name.split('/').at(-1) ?? ''}`,
        summary,
      ),
      name: label(title ?? name, name),
      description: summary,
      source: 'registry',
      origin: name,
      url: repo.success ? repo.data : versionUrl.href,
      version: label(version, ''),
      setup: config ? 'ready' : 'configuration',
    },
    asset: { kind: 'mcp', config },
  };
}

async function browseRegistry(
  query: string,
  cursor: string | null,
  category: Category,
) {
  if (query && query.length < 3) return result([]);
  const url = new URL(registryUrl);
  url.searchParams.set('version', 'latest');
  url.searchParams.set('limit', '20');
  if (query) url.searchParams.set('search', query);
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await readPublicJson(url);
  if ('state' in response) return failed(response.state);
  const parsed = registrySchema.safeParse(response.value);
  if (!parsed.success) return failed('unavailable');
  const next = parsed.data.metadata.nextCursor;
  const listings = parsed.data.servers
    .slice(0, 120)
    .map(registryListing)
    .filter((row) => row !== null);
  return result(
    inCategory(listings, category),
    next && next !== cursor && next.length <= 1024 ? next : null,
  );
}

async function browseAgents(
  query: string,
  cursor: string | null,
  category: Category,
) {
  const url = new URL(
    `https://api.github.com/repos/${copilotCollection}/contents/agents`,
  );
  const response = await readPublicJson(url);
  if ('state' in response) return failed(response.state);
  const parsed = z.array(z.unknown()).safeParse(response.value);
  if (!parsed.success) return failed('unavailable');
  const listings: MarketListing[] = [];
  for (const row of parsed.data.slice(0, 1000)) {
    const candidate = agentRowSchema.safeParse(row);
    if (!candidate.success) continue;
    const file = candidate.data.path;
    if (!passQuery(query, [file])) continue;
    const name = file.slice('agents/'.length, -'.agent.md'.length);
    listings.push({
      item: {
        id: marketIdentity(['copilot', copilotCollection, file]),
        kind: 'agent',
        category: marketCategory(name, null),
        name,
        description: null,
        source: 'copilot',
        origin: copilotCollection,
        url: `https://github.com/${copilotCollection}/blob/main/${file}`,
        version: null,
        setup: 'ready',
      },
      asset: {
        kind: 'agent',
        repository: copilotCollection,
        ref: 'main',
        file,
        hint: null,
      },
    });
  }
  return pageListings(
    inCategory(listings, category),
    cursor,
    parsed.data.length < 1000,
  );
}

const pluginManifest = {
  codex: ['openai/plugins', 'main', '.agents/plugins/marketplace.json'],
  copilot: [
    copilotCollection,
    'marketplace',
    '.github/plugin/marketplace.json',
  ],
} as const;
type PluginSource = keyof typeof pluginManifest;

function pluginUrl(
  source: PluginSource,
  location: unknown,
  repositoryUrl: string | undefined,
) {
  const [repository, branch, file] = pluginManifest[source];
  const external = skillWebSourceSchema.safeParse(repositoryUrl);
  if (external.success) return external.data;
  const local = z
    .object({ source: z.literal('local'), path: z.string() })
    .safeParse(location);
  const rawDirectory = typeof location === 'string' ? location : '';
  const route = local.success ? local.data.path : rawDirectory;
  const directory = route.replace(/^\.\//u, '');
  return /^plugins\/[a-z\d][a-z\d-]{0,100}$/u.test(directory)
    ? `https://github.com/${repository}/tree/${branch}/${directory}`
    : `https://github.com/${repository}/blob/${branch}/${file}`;
}

async function readPlugins(source: PluginSource, query: string) {
  const [repository, branch, file] = pluginManifest[source];
  const url = new URL(
    `https://raw.githubusercontent.com/${repository}/${branch}/${file}`,
  );
  const response = await readPublicJson(url);
  if ('state' in response)
    return { state: response.state, listings: [] } as const;
  const parsed = pluginCatalogueSchema.safeParse(response.value);
  if (!parsed.success) return { state: 'unavailable', listings: [] } as const;
  const listings = parsed.data.plugins
    .slice(0, 500)
    .flatMap((row): MarketListing[] => {
      const plugin = pluginRowSchema.safeParse(row);
      if (!plugin.success) return [];
      const { name, description, version } = plugin.data;
      if (!passQuery(query, [name, description ?? ''])) return [];
      const summary = label(description ?? '', '', 2048) || null;
      return [
        {
          item: {
            id: marketIdentity([source, repository, name]),
            kind: 'plugin',
            category: marketCategory(name, summary),
            name,
            description: summary,
            source,
            origin: repository,
            url: pluginUrl(source, plugin.data.source, plugin.data.repository),
            version: label(version ?? '', '') || null,
            setup: 'editor',
          },
          asset: { kind: 'plugin' },
        },
      ];
    });
  return {
    state: 'ready',
    listings,
    complete: parsed.data.plugins.length <= 500,
  } as const;
}

async function browsePlugins(
  query: string,
  cursor: string | null,
  category: Category,
): Promise<SourceResult> {
  const [codex, copilot] = await Promise.all([
    readPlugins('codex', query),
    readPlugins('copilot', query),
  ]);
  if (codex.state !== 'ready' && copilot.state !== 'ready')
    return failed(codex.state);
  const listings = [...codex.listings, ...copilot.listings].sort((a, b) =>
    a.item.name.localeCompare(b.item.name),
  );
  const matches = inCategory(listings, category);
  if (codex.state === 'ready' && copilot.state === 'ready')
    return pageListings(matches, cursor, codex.complete && copilot.complete);
  if (cursor) return failed('unavailable');
  return { ...result(matches.slice(0, 30)), state: 'partial' };
}

export function browseMarketplace({
  kind,
  query,
  cursor,
  category,
}: MarketBrowse) {
  if (kind === 'all') return browseAll(query, category);
  if (kind === 'skill') return searchSkills(query, category);
  if (kind === 'mcp') return browseRegistry(query, cursor, category);
  if (kind === 'agent') return browseAgents(query, cursor, category);
  return browsePlugins(query, cursor, category);
}

async function browseAll(
  query: string,
  category: Category,
): Promise<SourceResult> {
  const responses = await Promise.all([
    searchSkills(query, category),
    browseRegistry(query, null, category),
    browseAgents(query, null, category),
    browsePlugins(query, null, category),
  ]);
  const listings = responses.flatMap(({ listings }) => listings.slice(0, 6));
  if (responses.every(({ state }) => state === 'ready'))
    return result(listings);
  return {
    ...result(listings),
    state: responses.some(
      ({ state }) => state === 'ready' || state === 'partial',
    )
      ? 'partial'
      : 'unavailable',
  };
}
