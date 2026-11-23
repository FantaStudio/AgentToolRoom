import { hash } from 'node:crypto';
import { marketCountSchema } from '../contracts/marketplace';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
  MarketMeasure,
} from '../contracts/marketplace';
import type { PublicJsonResult } from './skill-updates';

export type GitAsset = {
  kind: 'skill' | 'agent';
  repository: string;
  ref: string | null;
  commit?: string;
  file: string | null;
  hint: string | null;
  agentProvider?: 'claude';
};

export type ClawHubSkill = {
  owner: string;
  slug: string;
  version: string | null;
};

export type MarketListing = {
  item: MarketItem;
  metadata?: { url: string; format: 'skill-page' | 'skill-file' };
  asset:
    | GitAsset
    | ({ kind: 'clawhub-skill' } & ClawHubSkill)
    | { kind: 'skill-link' }
    | { kind: 'mcp'; config: { key: string; endpoint: string } | null }
    | { kind: 'host' };
};

export type FeedRequest = Pick<
  MarketBrowse,
  'query' | 'category' | 'cursor' | 'clawHub'
> & {
  limit: number;
};
type FeedFailure = MarketBrowseResult['failures'][number]['state'];
export type FeedPage =
  | {
      state: 'ready';
      listings: MarketListing[];
      cursor: string | null;
      total: number | null;
    }
  | { state: FeedFailure };

export type PublicRead = (
  url: URL,
  cache?: 'document' | 'search',
) => Promise<PublicJsonResult>;
export type FeedReader = (
  read: PublicRead,
  request: FeedRequest,
) => Promise<FeedPage>;

export function feedRetryDeadline(
  { state, retryAfterMs }: Extract<PublicJsonResult, { state: FeedFailure }>,
  previous: number,
) {
  const delay = retryAfterMs ?? (state === 'rate-limited' ? 60_000 : 0);
  const until = Date.now() + delay;
  return delay > 0 && until > previous ? until : null;
}

export function marketIdentity(identity: readonly (string | null)[]) {
  return hash('sha256', JSON.stringify(identity));
}

export function marketText(value: string | undefined, limit: number) {
  return value?.trim().slice(0, limit) || null;
}

export function marketMeasures(
  values: Partial<Record<MarketMeasure['kind'], unknown>>,
): MarketMeasure[] {
  const kinds: readonly MarketMeasure['kind'][] = [
    'installs',
    'downloads',
    'stars',
    'repository-stars',
  ];
  return kinds.flatMap((kind) => {
    const value = marketCountSchema.safeParse(values[kind]).data;
    return value === undefined ? [] : [{ kind, value }];
  });
}

export function uniqueListings(listings: MarketListing[]) {
  return Array.from(
    new Map(listings.map((listing) => [listing.item.id, listing])).values(),
  );
}

export function feedPage(
  listings: MarketListing[],
  request: FeedRequest,
  cursor: string | null = null,
  total: number | null = null,
): Extract<FeedPage, { state: 'ready' }> {
  return {
    state: 'ready',
    listings: uniqueListings(listings)
      .filter(({ item }) => matchesCategory(item, request.category))
      .slice(0, request.limit),
    cursor,
    total,
  };
}

function matchesCategory(item: MarketItem, category: FeedRequest['category']) {
  return category === 'all' || item.category === category;
}

export function pageListings(
  listings: MarketListing[],
  { query, category, cursor, limit }: FeedRequest,
  complete = true,
): FeedPage {
  const search = query.toLowerCase();
  const matching = uniqueListings(listings).filter(
    ({ item }) =>
      matchesCategory(item, category) &&
      [item.name, item.origin, item.description ?? ''].some((value) =>
        value.toLowerCase().includes(search),
      ),
  );
  const offset = cursor ? Number(cursor) : 0;
  const next = offset + limit;
  return {
    state: 'ready',
    listings: matching.slice(offset, next),
    cursor: next < matching.length ? String(next) : null,
    total: complete ? matching.length : null,
  };
}

export function nextFeedCursor(
  value: string | null | undefined,
  request: FeedRequest,
) {
  return value && value !== request.cursor && value.length <= 1024
    ? value
    : null;
}
