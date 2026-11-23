import { randomUUID } from 'node:crypto';
import { marketCountSchema, marketplaceFeeds } from '../contracts/marketplace';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketFeed,
  MarketKind,
} from '../contracts/marketplace';
import { readClawHub } from './marketplace-clawhub-feed';
import { toolroomSkillListings } from './marketplace-catalogue';
import {
  latestSkillCatalogue,
  readSkillCatalogueCache,
} from './marketplace-catalogue-cache';
import {
  feedRetryDeadline,
  pageListings,
  uniqueListings,
} from './marketplace-feed';
import type {
  FeedPage,
  FeedReader,
  FeedRequest,
  MarketListing,
  PublicRead,
} from './marketplace-feed';
import { readMcpRegistry } from './marketplace-mcp-feeds';
import {
  readAnthropicSkills,
  readGeminiExtensions,
  readManifestPlugins,
  readRepositoryAgents,
} from './marketplace-repository-feeds';
import { readSkillsMp, readSkillsSh } from './marketplace-skill-feeds';
import { readPublicJson } from './skill-updates';
import type { PublicJsonResult } from './skill-updates';

type Failures = MarketBrowseResult['failures'];
type SourceDocument = {
  url: string;
  result: Extract<PublicJsonResult, { value: unknown }>;
};
type Feed = {
  kind: MarketKind;
  source: MarketFeed;
  cursor: string | null;
  total: number | null;
  document?: SourceDocument;
  localListings?: MarketListing[];
};
type ReadPage = { feed: Feed; page: FeedPage };
type Continuation = {
  token: string;
  feeds: Feed[];
  total: number | null;
  completed: Map<Feed, ReadPage>;
  pending: Promise<BrowsePage> | null;
};
type Search = { scope: string; continuation: Continuation | null };
type BrowsePage = Omit<MarketBrowseResult, 'items'> & {
  listings: MarketListing[];
};

const readCopilotPlugins = readManifestPlugins('copilot');
const readers: Record<Exclude<MarketFeed, 'toolroom'>, FeedReader> = {
  skills: readSkillsSh,
  registry: readMcpRegistry('registry'),
  copilot: readRepositoryAgents('copilot'),
  codex: readManifestPlugins('codex'),
  'claude-official': readManifestPlugins('claude-official'),
  'claude-community': readManifestPlugins('claude-community'),
  'claude-work': readManifestPlugins('claude-work'),
  'anthropic-skills': readAnthropicSkills,
  cursor: readManifestPlugins('cursor'),
  gemini: readGeminiExtensions,
  voltagent: readRepositoryAgents('voltagent'),
  skillsmp: readSkillsMp,
  clawhub: readClawHub,
  'github-mcp': readMcpRegistry('github-mcp'),
};

function feedsFor({ kind, source }: MarketBrowse): Feed[] {
  const kinds =
    kind === 'all' ? (['skill', 'mcp', 'agent', 'plugin'] as const) : [kind];
  return kinds.flatMap((kind) =>
    marketplaceFeeds[kind]
      .filter((feed) =>
        source === 'all'
          ? feed !== 'skillsmp' && feed !== 'anthropic-skills'
          : source === feed,
      )
      .map((source) => ({ kind, source, cursor: null, total: null })),
  );
}

function failed(failures: Failures): BrowsePage {
  const state =
    failures.length && failures.every(({ state }) => state === 'rate-limited')
      ? 'rate-limited'
      : 'unavailable';
  return { state, failures, listings: [], cursor: null, total: null };
}

function retain<T>(
  cache: Map<string, T>,
  key: string,
  value: T,
  maximum: number,
) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > maximum) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

type CacheEntry = { expires: number; result: Promise<PublicJsonResult> };

function combinePages(pages: readonly ReadPage[]) {
  const failures = new Map<MarketFeed, Failures[number]>();
  const listings: MarketListing[] = [];
  const remaining: Feed[] = [];
  let total: number | null = 0;
  let available = 0;
  for (const { feed, page } of pages) {
    if (page.state !== 'ready') {
      failures.set(feed.source, { source: feed.source, state: page.state });
      continue;
    }
    available += 1;
    listings.push(...page.listings);
    if (page.cursor)
      remaining.push({ ...feed, cursor: page.cursor, total: page.total });
    const pageTotal =
      feed.cursor && page.total !== feed.total ? null : page.total;
    total =
      total === null || pageTotal === null
        ? null
        : (marketCountSchema.safeParse(total + pageTotal).data ?? null);
  }
  return {
    listings,
    remaining,
    total,
    available,
    failures: [...failures.values()],
  };
}

export class MarketplaceDiscovery {
  private active: Search | null = null;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly backoff = new Map<
    string,
    { until: number; state: Failures[number]['state'] }
  >();

  constructor(private readonly catalogueFile?: string) {}

  browse(input: MarketBrowse): Promise<BrowsePage> {
    const { kind, category, source, query, cursor, clawHub } = input;
    const scope = JSON.stringify([
      kind,
      category,
      source,
      query,
      ...(source === 'clawhub'
        ? [clawHub?.order, clawHub?.minDownloads, clawHub?.minStars]
        : []),
    ]);
    if (!cursor) {
      const search: Search = { scope, continuation: null };
      this.active = search;
      return this.readSearch(input, search);
    }
    const search = this.active;
    const continuation = search?.continuation;
    if (search?.scope !== scope || continuation?.token !== cursor)
      return Promise.resolve(failed([]));
    continuation.pending ??= this.readSearch(
      input,
      search,
      continuation,
    ).finally(() => {
      continuation.pending = null;
    });
    return continuation.pending;
  }

  private async readSearch(
    input: MarketBrowse,
    search: Search,
    continuation?: Continuation,
  ): Promise<BrowsePage> {
    const { kind, category, source, query, clawHub } = input;
    const selected = feedsFor(input);
    const feeds = continuation?.feeds ?? selected;
    const preview = kind === 'all' && source === 'all';
    const limit = preview ? 4 : Math.min(30, Math.floor(120 / selected.length));
    const pages = await Promise.all(
      feeds.map((feed) =>
        this.readPage(
          feed,
          {
            query,
            category,
            cursor: feed.cursor,
            limit,
            clawHub:
              source === 'clawhub'
                ? (clawHub ?? { order: 'recommended' })
                : undefined,
          },
          continuation,
        ),
      ),
    );

    const combined = combinePages(pages);
    const { failures, listings, remaining } = combined;
    if (failures.length && (continuation || !combined.available))
      return failed(failures);
    let total: number | null = null;
    if (!preview && !failures.length && combined.total !== null)
      total = continuation ? continuation.total : combined.total;
    const next =
      search === this.active && !preview && remaining.length
        ? randomUUID()
        : null;
    search.continuation = next
      ? {
          token: next,
          feeds: remaining,
          total,
          completed: new Map(),
          pending: null,
        }
      : null;
    return {
      state: failures.length ? 'partial' : 'ready',
      listings: uniqueListings(listings),
      failures,
      cursor: next,
      total,
    };
  }

  private async readPage(
    feed: Feed,
    request: FeedRequest,
    continuation: Continuation | undefined,
  ): Promise<ReadPage> {
    const completed = continuation?.completed.get(feed);
    if (completed) return completed;
    const result =
      feed.source === 'toolroom'
        ? await this.readLocalPage(feed, request)
        : await this.readPublicPage(feed, request, feed.source);
    if (result.page.state === 'ready')
      continuation?.completed.set(feed, result);
    return result;
  }

  private async readLocalPage(
    feed: Feed,
    request: FeedRequest,
  ): Promise<ReadPage> {
    let listings = feed.localListings;
    if (!listings) {
      const cached = this.catalogueFile
        ? await readSkillCatalogueCache(this.catalogueFile)
        : null;
      const catalogue = latestSkillCatalogue(cached?.snapshot ?? null);
      if (!catalogue) return { feed, page: { state: 'unavailable' } };
      listings = toolroomSkillListings(catalogue);
    }
    return {
      feed: { ...feed, localListings: listings },
      page: pageListings(listings, request),
    };
  }

  private async readPublicPage(
    feed: Feed,
    request: FeedRequest,
    source: keyof typeof readers,
  ): Promise<ReadPage> {
    const reader =
      feed.kind === 'plugin' && source === 'copilot'
        ? readCopilotPlugins
        : readers[source];
    let document = feed.document;
    const scopedRead: PublicRead = async (url, policy) => {
      if (document?.url === url.href) return document.result;
      const result = await this.read(url, policy);
      if (
        (policy === 'document' || feed.source === 'skills') &&
        'value' in result
      ) {
        document = { url: url.href, result };
      }
      return result;
    };
    const page = await reader(scopedRead, request).catch((): FeedPage => ({
      state: 'unavailable',
    }));
    return { feed: document ? { ...feed, document } : feed, page };
  }

  private readonly read: PublicRead = (url, cache) => {
    const cached = this.cache.get(url.href);
    if (cached && cached.expires > Date.now()) return cached.result;
    const wait = this.backoff.get(url.origin);
    if (wait && wait.until > Date.now())
      return Promise.resolve({ state: wait.state });
    const result = readPublicJson(url).then((response) => {
      if ('state' in response) {
        if (this.cache.get(url.href)?.result === result)
          this.cache.delete(url.href);
        const until = feedRetryDeadline(
          response,
          this.backoff.get(url.origin)?.until ?? 0,
        );
        if (until)
          this.backoff.set(url.origin, { until, state: response.state });
      }
      return response;
    });
    if (cache) {
      const ttl = cache === 'document' ? 5 * 60_000 : 60_000;
      retain(this.cache, url.href, { result, expires: Date.now() + ttl }, 32);
    }
    return result;
  };
}
