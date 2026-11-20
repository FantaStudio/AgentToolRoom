import * as z from 'zod/mini';
import { marketCountSchema } from '../contracts/marketplace';
import {
  repositorySchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import { marketCategory, skillsDiscoveryQuery } from './marketplace-categories';
import {
  feedPage,
  marketIdentity,
  marketMeasures,
  marketText,
  nextFeedCursor,
  pageListings,
  uniqueListings,
} from './marketplace-feed';
import type { FeedReader, MarketListing } from './marketplace-feed';

const rows = z.array(z.unknown());
const skillsShSchema = z.object({ skills: rows });
const skillsShRow = z.object({
  id: z.string().check(z.minLength(1), z.maxLength(512)),
  source: repositorySchema,
  skillId: z.optional(z.string()),
  name: z.string(),
  description: z.optional(z.nullable(z.string())),
  installs: z.optional(z.unknown()),
});
const skillsMpSchema = z.object({
  success: z.literal(true),
  data: z.object({
    skills: rows,
    pagination: z.object({
      page: z.int().check(z.positive()),
      hasNext: z.boolean(),
      total: z.optional(z.unknown()),
      totalIsExact: z.optional(z.unknown()),
    }),
  }),
});
const skillsMpRow = z.object({
  id: z.string().check(z.minLength(1), z.maxLength(512)),
  name: z.string(),
  author: z.string(),
  description: z.optional(z.nullable(z.string())),
  githubUrl: skillWebSourceSchema,
  stars: z.optional(z.unknown()),
});
const clawSearch = z.object({ results: rows });
const clawIndex = z.object({ items: rows, nextCursor: z.nullable(z.string()) });
const clawSegment = z
  .string()
  .check(z.regex(/^[A-Za-z\d][A-Za-z\d_.-]{0,127}$/u));
const clawRow = z.object({
  ownerHandle: clawSegment,
  slug: clawSegment,
  displayName: z.string(),
  summary: z.optional(z.nullable(z.string())),
  description: z.optional(z.nullable(z.string())),
  version: z.optional(z.nullable(z.string())),
  latestVersion: z.optional(z.nullable(z.object({ version: z.string() }))),
  stats: z.optional(z.unknown()),
  native: z.optional(z.unknown()),
  downloads: z.optional(z.unknown()),
});
const clawStats = z.object({
  downloads: z.optional(z.unknown()),
  installs: z.optional(z.unknown()),
  stars: z.optional(z.unknown()),
});
const clawNative = z.object({ skill: z.object({ stats: clawStats }) });

function skillsShPage(source: string, id: string) {
  if (!id.toLowerCase().startsWith(`${source.toLowerCase()}/`)) return null;
  const slug = id.slice(source.length + 1);
  return /^[a-z\d][a-z\d-]{0,127}$/u.test(slug)
    ? `https://www.skills.sh/${source}/${slug}`
    : null;
}

export const readSkillsSh: FeedReader = async (read, request) => {
  const query = skillsDiscoveryQuery(request.query, request.category);
  if (query.length < 2) return feedPage([], request);
  const url = new URL('https://skills.sh/api/search');
  url.searchParams.set('q', query);
  const response = await read(url, 'search');
  if ('state' in response) return response;
  const parsed = skillsShSchema.safeParse(response.value);
  if (!parsed.success) return { state: 'unavailable' };
  const listings = parsed.data.skills
    .slice(0, 120)
    .flatMap((row): MarketListing[] => {
      const skill = skillsShRow.safeParse(row);
      if (!skill.success) return [];
      const { id, source, skillId, name, description, installs } = skill.data;
      const summary = marketText(description ?? '', 2048);
      const detailUrl = summary ? null : skillsShPage(source, id);
      return [
        {
          item: {
            id: marketIdentity(['skills', source.toLowerCase(), id]),
            kind: 'skill',
            category: marketCategory(name, summary),
            name: marketText(name, 256) ?? source,
            description: summary,
            ...(detailUrl ? { loadDescription: true } : {}),
            measures: marketMeasures({ installs }),
            source: 'skills',
            origin: source,
            url: `https://github.com/${source}`,
            version: null,
            setup: 'ready',
          },
          ...(detailUrl
            ? { description: { url: detailUrl, format: 'skill-page' } }
            : {}),
          asset: {
            kind: 'skill',
            repository: source,
            ref: null,
            file: null,
            hint: marketText(skillId ?? name, 128),
          },
        },
      ];
    });
  return pageListings(listings, { ...request, query: '' }, false);
};

export const readSkillsMp: FeedReader = async (read, request) => {
  const query = skillsDiscoveryQuery(request.query, request.category);
  if (query.length < 2) return feedPage([], request);
  const url = new URL('https://skillsmp.com/api/v1/skills/search');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(Math.min(request.limit, 20)));
  if (request.cursor) url.searchParams.set('page', request.cursor);
  const response = await read(url, 'search');
  if ('state' in response) return response;
  const parsed = skillsMpSchema.safeParse(response.value);
  if (!parsed.success) return { state: 'unavailable' };
  const { skills, pagination } = parsed.data.data;
  const listings = skills.slice(0, 120).flatMap((row): MarketListing[] => {
    const skill = skillsMpRow.safeParse(row);
    if (!skill.success) return [];
    const { id, name, author, description, githubUrl, stars } = skill.data;
    if (!githubUrl.startsWith('https://github.com/')) return [];
    const title = marketText(name, 256);
    const origin = marketText(author, 256);
    if (!title || !origin) return [];
    const summary = marketText(description ?? '', 2048);
    return [
      {
        item: {
          id: marketIdentity(['skillsmp', origin, id]),
          kind: 'skill',
          category: marketCategory(title, summary),
          name: title,
          description: summary,
          measures: marketMeasures({ 'repository-stars': stars }),
          source: 'skillsmp',
          origin,
          url: githubUrl,
          version: null,
          setup: 'ready',
        },
        asset: { kind: 'skill-link' },
      },
    ];
  });
  const next =
    pagination.hasNext && String(pagination.page) === (request.cursor ?? '1')
      ? String(pagination.page + 1)
      : null;
  const count = marketCountSchema.safeParse(pagination.total).data;
  const matchingTotal =
    request.query &&
    request.category === 'all' &&
    uniqueListings(listings).length === skills.length &&
    pagination.totalIsExact === true &&
    count !== undefined &&
    count >= skills.length &&
    (request.cursor || next || count === skills.length);
  return feedPage(listings, request, next, matchingTotal ? count : null);
};

function clawListing(row: unknown): MarketListing | null {
  const parsed = clawRow.safeParse(row);
  if (!parsed.success) return null;
  const {
    ownerHandle,
    slug,
    displayName,
    summary,
    description,
    version,
    latestVersion,
    stats,
    native,
    downloads,
  } = parsed.data;
  const name = marketText(displayName, 256) ?? slug;
  const overview = marketText(summary ?? description ?? '', 2048);
  const measures =
    clawStats.safeParse(stats).data ??
    clawNative.safeParse(native).data?.skill.stats;
  return {
    item: {
      id: marketIdentity(['clawhub', ownerHandle, slug]),
      kind: 'skill',
      category: marketCategory(`${name} ${slug}`, overview),
      name,
      description: overview,
      measures: marketMeasures({
        installs: measures?.installs,
        downloads: measures?.downloads ?? downloads,
        stars: measures?.stars,
      }),
      source: 'clawhub',
      origin: ownerHandle,
      url: `https://clawhub.ai/${ownerHandle}/skills/${slug}`,
      version: marketText(version ?? latestVersion?.version, 256),
      setup: 'editor',
    },
    asset: { kind: 'host' },
  };
}

export const readClawHub: FeedReader = async (read, request) => {
  const { query, cursor, limit } = request;
  if (query.length === 1) return feedPage([], request);
  const url = new URL(
    query
      ? 'https://clawhub.ai/api/v1/search'
      : 'https://clawhub.ai/api/v1/skills',
  );
  url.searchParams.set('limit', String(Math.min(limit, 20)));
  url.searchParams.set('nonSuspiciousOnly', 'true');
  if (query) url.searchParams.set('q', query);
  else url.searchParams.set('sort', 'recommended');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await read(url, 'search');
  if ('state' in response) return response;
  const parsed = query
    ? clawSearch.safeParse(response.value).data
    : clawIndex.safeParse(response.value).data;
  if (!parsed) return { state: 'unavailable' };
  const rows = 'results' in parsed ? parsed.results : parsed.items;
  const next =
    'nextCursor' in parsed ? nextFeedCursor(parsed.nextCursor, request) : null;
  return feedPage(
    rows
      .slice(0, 120)
      .map(clawListing)
      .filter((row) => row !== null),
    request,
    next,
  );
};
