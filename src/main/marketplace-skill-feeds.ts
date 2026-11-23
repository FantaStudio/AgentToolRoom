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
      const detailUrl = skillsShPage(source, id);
      return [
        {
          item: {
            id: marketIdentity(['skills', source.toLowerCase(), id]),
            kind: 'skill',
            category: marketCategory(name, summary),
            name: marketText(name, 256) ?? source,
            description: summary,
            ...(!summary && detailUrl ? { loadDescription: true } : {}),
            measures: marketMeasures({ installs }),
            source: 'skills',
            origin: source,
            url: `https://github.com/${source}`,
            version: null,
            setup: 'ready',
          },
          ...(detailUrl
            ? { metadata: { url: detailUrl, format: 'skill-page' } }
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
