import { hash } from 'node:crypto';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
} from '../contracts/marketplace';
import type { PublicJsonResult } from './skill-updates';

export type GitAsset = {
  kind: 'skill' | 'agent';
  repository: string;
  ref: string | null;
  file: string | null;
  hint: string | null;
  agentProvider?: 'claude';
};

export type MarketListing = {
  item: MarketItem;
  asset:
    | GitAsset
    | { kind: 'skill-link' }
    | { kind: 'mcp'; config: { key: string; endpoint: string } | null }
    | { kind: 'host' };
};

export type FeedRequest = Pick<
  MarketBrowse,
  'query' | 'category' | 'cursor'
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

export function marketIdentity(identity: readonly (string | null)[]) {
  return hash('sha256', JSON.stringify(identity));
}

export function marketText(value: string | undefined, limit: number) {
  return value?.trim().slice(0, limit) || null;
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
): FeedPage {
  return {
    state: 'ready',
    listings: uniqueListings(listings)
      .filter(({ item }) => matchesCategory(item, request.category))
      .slice(0, request.limit),
    cursor,
    total: null,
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
