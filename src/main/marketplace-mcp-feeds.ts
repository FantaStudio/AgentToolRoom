import { isIP } from 'node:net';
import * as z from 'zod/mini';
import { marketCountSchema } from '../contracts/marketplace';
import { skillWebSourceSchema } from '../contracts/skill-management';
import { marketCategory } from './marketplace-categories';
import {
  feedPage,
  marketIdentity,
  marketMeasures,
  marketText,
  nextFeedCursor,
  uniqueListings,
} from './marketplace-feed';
import type { FeedReader, MarketListing } from './marketplace-feed';

const registryEndpoints = {
  registry: 'https://registry.modelcontextprotocol.io/v0.1/servers',
  'github-mcp': 'https://api.mcp.github.com/v0.1/servers',
} as const;
type Registry = keyof typeof registryEndpoints;

const registrySchema = z.object({
  servers: z.array(z.unknown()),
  metadata: z.object({
    nextCursor: z.optional(z.nullable(z.string())),
    total: z.optional(z.unknown()),
  }),
});
const serverSchema = z.object({
  server: z.object({
    name: z.string(),
    title: z.optional(z.string()),
    description: z.string(),
    version: z.string(),
    repository: z.optional(z.object({ url: z.string() })),
    websiteUrl: z.optional(z.string()),
    remotes: z.optional(z.array(z.unknown())),
    _meta: z.optional(z.unknown()),
  }),
});
const githubMetadata = z.object({
  'io.modelcontextprotocol.registry/publisher-provided': z.object({
    github: z.object({ stargazerCount: z.optional(z.unknown()) }),
  }),
});
const remoteSchema = z.object({
  type: z.literal('streamable-http'),
  url: z.string(),
  headers: z.optional(z.array(z.unknown())),
  variables: z.optional(z.record(z.string(), z.unknown())),
});

function publicEndpoint(value: unknown) {
  const option = remoteSchema.safeParse(value);
  if (
    !option.success ||
    option.data.headers?.length ||
    Object.keys(option.data.variables ?? {}).length
  )
    return null;
  const parsed = skillWebSourceSchema.safeParse(option.data.url);
  if (!parsed.success || /[{}]|%7[bd]/iu.test(parsed.data)) return null;
  const url = new URL(parsed.data);
  const host = url.hostname.replace(/^\[|\]$/gu, '');
  return !isIP(host) &&
    host.includes('.') &&
    !/\.(?:localhost|local|internal)\.?$/u.test(host)
    ? url.href
    : null;
}

function registryListing(source: Registry, row: unknown): MarketListing | null {
  const parsed = serverSchema.safeParse(row);
  if (!parsed.success) return null;
  const {
    name,
    title,
    description,
    version,
    repository,
    websiteUrl,
    remotes,
    _meta,
  } = parsed.data.server;
  const publishedVersion = marketText(version, 256);
  if (
    !name.trim() ||
    name.length > 256 ||
    !name.isWellFormed() ||
    !publishedVersion
  )
    return null;
  const repo = skillWebSourceSchema.safeParse(repository?.url);
  const website = skillWebSourceSchema.safeParse(websiteUrl);
  const packageUrl =
    source === 'github-mcp'
      ? 'https://github.com/mcp'
      : `${registryEndpoints.registry}/${encodeURIComponent(name)}/versions/latest`;
  const endpoint = remotes?.map(publicEndpoint).find((value) => value !== null);
  const slug = name.split('/').at(-1) ?? '';
  const key = slug.replace(/[^A-Za-z\d_-]+/gu, '-').slice(0, 80);
  const config = endpoint && /[A-Za-z\d]/u.test(key) ? { key, endpoint } : null;
  const summary = marketText(description, 2048);
  const github =
    source === 'github-mcp' ? githubMetadata.safeParse(_meta).data : undefined;
  return {
    item: {
      id: marketIdentity([source, name, version]),
      kind: 'mcp',
      category: marketCategory(`${title ?? ''} ${slug}`, summary),
      name: marketText(title, 256) ?? name,
      description: summary,
      measures: marketMeasures({
        'repository-stars':
          github?.['io.modelcontextprotocol.registry/publisher-provided'].github
            .stargazerCount,
      }),
      source,
      origin: name,
      url: repo.data ?? website.data ?? packageUrl,
      version: publishedVersion,
      setup: config ? 'ready' : 'configuration',
    },
    asset: { kind: 'mcp', config },
  };
}

export function readMcpRegistry(source: Registry): FeedReader {
  return async (read, request) => {
    const { cursor, query, limit } = request;
    if (query && query.length < 3) return feedPage([], request);
    const url = new URL(registryEndpoints[source]);
    url.searchParams.set('version', 'latest');
    url.searchParams.set('limit', String(Math.min(limit, 20)));
    if (query) url.searchParams.set('search', query);
    if (cursor) url.searchParams.set('cursor', cursor);
    const response = await read(url);
    if ('state' in response) return response;
    const parsed = registrySchema.safeParse(response.value);
    if (!parsed.success) return { state: 'unavailable' };
    const listings = parsed.data.servers
      .slice(0, 120)
      .map((row) => registryListing(source, row))
      .filter((row) => row !== null);
    const { metadata, servers } = parsed.data;
    const next = nextFeedCursor(metadata.nextCursor, request);
    const total = marketCountSchema.safeParse(metadata.total).data;
    const reported =
      source === 'github-mcp' &&
      request.category === 'all' &&
      total !== undefined &&
      total >= servers.length &&
      (cursor || next || total === servers.length) &&
      uniqueListings(listings).length === servers.length
        ? total
        : null;
    return feedPage(listings, request, next, reported);
  };
}
