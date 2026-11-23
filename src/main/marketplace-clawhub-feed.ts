import * as z from 'zod/mini';
import type { ClawHubBrowse } from '../contracts/marketplace';
import { marketCategory } from './marketplace-categories';
import {
  feedPage,
  marketIdentity,
  marketMeasures,
  marketText,
  nextFeedCursor,
} from './marketplace-feed';
import type {
  FeedPage,
  FeedReader,
  FeedRequest,
  MarketListing,
  PublicRead,
} from './marketplace-feed';

const rows = z.array(z.unknown());
const searchResults = z.object({ results: rows });
const skillIndex = z.object({
  items: rows,
  nextCursor: z.nullable(z.string()),
});
const segment = z.string().check(z.regex(/^[A-Za-z\d][A-Za-z\d_.-]{0,127}$/u));
const skillRow = z.object({
  ownerHandle: segment,
  slug: segment,
  displayName: z.string(),
  summary: z.optional(z.nullable(z.string())),
  description: z.optional(z.nullable(z.string())),
  version: z.optional(z.nullable(z.string())),
  latestVersion: z.optional(z.nullable(z.object({ version: z.string() }))),
  stats: z.optional(z.unknown()),
  native: z.optional(z.unknown()),
  downloads: z.optional(z.unknown()),
  source: z.optional(z.string()),
  install: z.optional(z.object({ kind: z.string() })),
  trust: z.optional(
    z.object({
      installability: z.optional(z.string()),
      clawHubVerdict: z.optional(z.nullable(z.string())),
    }),
  ),
});
const statsSchema = z.object({
  downloads: z.optional(z.unknown()),
  installs: z.optional(z.unknown()),
  stars: z.optional(z.unknown()),
});
const nativeSchema = z.object({ skill: z.object({ stats: statsSchema }) });
const maximumSearchResults = 100;

function clawListing(row: unknown): MarketListing | null {
  const parsed = skillRow.safeParse(row);
  if (!parsed.success) return null;
  const {
    ownerHandle: owner,
    slug,
    displayName,
    summary,
    description,
    version: searchVersion,
    latestVersion,
    stats,
    native,
    downloads,
    source,
    install,
    trust,
  } = parsed.data;
  if (source && source !== 'clawhub') return null;
  const name = marketText(displayName, 256) ?? slug;
  const overview = marketText(summary ?? description ?? '', 2048);
  const measures =
    statsSchema.safeParse(stats).data ??
    nativeSchema.safeParse(native).data?.skill.stats;
  const version = marketText(searchVersion ?? latestVersion?.version, 256);
  const available =
    latestVersion !== null &&
    (install?.kind !== 'github' || version !== null) &&
    (trust?.installability === undefined ||
      trust.installability === 'installable') &&
    trust?.clawHubVerdict !== 'suspicious' &&
    trust?.clawHubVerdict !== 'malicious';
  return {
    item: {
      id: marketIdentity(['clawhub', owner, slug]),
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
      origin: owner,
      url: `https://clawhub.ai/${owner}/skills/${slug}`,
      version,
      setup: available ? 'ready' : 'editor',
    },
    asset: available
      ? { kind: 'clawhub-skill', owner, slug, version }
      : { kind: 'host' },
  };
}

type Metric = Exclude<ClawHubBrowse['order'], 'recommended'>;

function measure({ item }: MarketListing, kind: Metric) {
  return item.measures?.find((metric) => metric.kind === kind)?.value ?? -1;
}

function applyMinima(
  listings: MarketListing[],
  filters: ClawHubBrowse | undefined,
) {
  const { minDownloads, minStars } = filters ?? {};
  return listings.filter(
    (listing) =>
      (minDownloads === undefined ||
        measure(listing, 'downloads') >= minDownloads) &&
      (minStars === undefined || measure(listing, 'stars') >= minStars),
  );
}

function reachedMinimum(
  listings: MarketListing[],
  filters: ClawHubBrowse | undefined,
) {
  const last = listings.at(-1);
  const order = filters?.order;
  if (!last || !order || order === 'recommended') return false;
  const minimum =
    order === 'downloads' ? filters.minDownloads : filters.minStars;
  const value = measure(last, order);
  return minimum !== undefined && value >= 0 && value < minimum;
}

async function clawPage(
  read: PublicRead,
  request: FeedRequest,
  remainingSkips: number,
): Promise<FeedPage> {
  const { query, cursor, clawHub } = request;
  const limit =
    query && clawHub ? maximumSearchResults : Math.min(request.limit, 20);
  const url = new URL(
    query ? '/api/v1/search' : '/api/v1/skills',
    'https://clawhub.ai',
  );
  const order = clawHub?.order ?? 'recommended';
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('nonSuspiciousOnly', 'true');
  if (query) url.searchParams.set('q', query);
  else url.searchParams.set('sort', order);
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await read(url, 'search');
  if ('state' in response) return response;
  const parsed = query
    ? searchResults.safeParse(response.value).data
    : skillIndex.safeParse(response.value).data;
  if (!parsed) return { state: 'unavailable' } as const;
  const listings = ('results' in parsed ? parsed.results : parsed.items)
    .slice(0, limit)
    .map(clawListing)
    .filter((row) => row !== null);
  const eligible = applyMinima(listings, clawHub);
  if (query && order !== 'recommended')
    eligible.sort(
      (left, right) => measure(right, order) - measure(left, order),
    );
  const next =
    'nextCursor' in parsed && !reachedMinimum(listings, clawHub)
      ? nextFeedCursor(parsed.nextCursor, request)
      : null;
  const page = feedPage(eligible, { ...request, limit }, next);
  return page.listings.length || !page.cursor || remainingSkips === 0
    ? page
    : clawPage(read, { ...request, cursor: page.cursor }, remainingSkips - 1);
}

export const readClawHub: FeedReader = async (read, request) => {
  if (request.query.length === 1) return feedPage([], request);
  const { minDownloads, minStars } = request.clawHub ?? {};
  const hasMinimum = minDownloads !== undefined || minStars !== undefined;
  return clawPage(read, request, hasMinimum ? 2 : 0);
};
