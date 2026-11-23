import * as z from 'zod/mini';
import {
  marketCountSchema,
  marketWeeklyInstallsSchema,
} from '../contracts/marketplace';
import type { MarketPopularity } from '../contracts/marketplace';
import {
  repositorySchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import { frontMatter } from '../local-files/yaml-metadata';
import { feedRetryDeadline, marketText } from './marketplace-feed';
import type { MarketListing } from './marketplace-feed';
import { readPublicText } from './skill-updates';

type Target =
  | NonNullable<MarketListing['metadata']>
  | { format: 'repository'; url: string };
type PublicMetadata = MarketPopularity & { description: string | null };
type Entry = { result: Promise<PublicMetadata | null>; expires: number };

const maxConcurrent = 4;
const maxQueued = 48;
const maxCached = 512;
const skillMetadata = z.object({ description: z.string() });
const skillPage = z.object({
  '@type': z.literal('SoftwareApplication'),
  url: skillWebSourceSchema,
  description: z.optional(z.string()),
  interactionStatistic: z.optional(z.unknown()),
});
const installStatistic = z.object({
  interactionType: z.literal('https://schema.org/InstallAction'),
  userInteractionCount: marketCountSchema,
});
const repositoryPage = z.object({
  full_name: repositorySchema,
  stargazers_count: marketCountSchema,
});

function jsonValue(value: string): unknown {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return null;
  }
}

function weeklyInstalls(html: string) {
  const charts = html.matchAll(
    /<svg\b[^>]{0,2048}?\saria-label="Weekly installs: ([\d, ]{1,256})"/gu,
  );
  const label = charts.next().value?.[1];
  if (!label || !charts.next().done) return undefined;
  const values = label
    .split(', ')
    .map((count) =>
      /^(?:\d+|\d{1,3}(?:,\d{3})+)$/u.test(count)
        ? Number(count.replaceAll(',', ''))
        : Number.NaN,
    );
  return marketWeeklyInstallsSchema.safeParse(values).data;
}

function readSkillPage(html: string, url: URL): PublicMetadata | null {
  const tags =
    /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>/giu;
  for (const { 0: tag, index } of html.matchAll(tags)) {
    const start = index + tag.length;
    const end = html.indexOf('</script>', start);
    if (end < start || end - start > 65_536) continue;
    const page = skillPage.safeParse(jsonValue(html.slice(start, end))).data;
    if (!page) continue;
    const actual = new URL(page.url);
    if (
      actual.origin !== url.origin ||
      actual.pathname.toLowerCase() !== url.pathname.toLowerCase()
    )
      continue;
    return {
      description: marketText(page.description, 2048),
      installs: installStatistic.safeParse(page.interactionStatistic).data
        ?.userInteractionCount,
      weeklyInstalls: weeklyInstalls(html),
    };
  }
  return null;
}

function readSkillFile(markdown: string): PublicMetadata | null {
  const metadata = skillMetadata.safeParse(frontMatter(markdown)).data;
  const description = marketText(metadata?.description, 2048);
  return description ? { description } : null;
}

function readRepository(body: string, url: URL): PublicMetadata | null {
  const repo = repositoryPage.safeParse(jsonValue(body)).data;
  return repo &&
    url.pathname.toLowerCase() === '/repos/' + repo.full_name.toLowerCase()
    ? { description: null, repositoryStars: repo.stargazers_count }
    : null;
}

const readers = {
  'skill-page': readSkillPage,
  'skill-file': readSkillFile,
  repository: readRepository,
};

export class MarketplaceMetadata {
  private readonly cache = new Map<string, Entry>();
  private readonly backoff = new Map<string, number>();
  private readonly waiting: (() => void)[] = [];
  private active = 0;

  read(target: Target): Promise<PublicMetadata | null> {
    const previous = this.cache.get(target.url);
    if (previous && previous.expires > Date.now()) return previous.result;
    if (this.waiting.length >= maxQueued) return Promise.resolve(null);

    const entry: Entry = {
      result: this.load(target)
        .catch(() => null)
        .then((details) => {
          entry.expires = Date.now() + (details ? 30 * 60_000 : 60_000);
          return details;
        }),
      expires: Infinity,
    };
    this.cache.delete(target.url);
    this.cache.set(target.url, entry);
    if (this.cache.size > maxCached) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return entry.result;
  }

  private async load({ url: address, format }: Target) {
    if (this.active >= maxConcurrent)
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
      });
    else this.active += 1;

    try {
      const url = new URL(address);
      if ((this.backoff.get(url.origin) ?? 0) > Date.now()) return null;
      const response = await readPublicText(
        url,
        format === 'skill-page' ? 1024 * 1024 : 256 * 1024,
      );
      if ('value' in response) return readers[format](response.value, url);

      const until = feedRetryDeadline(
        response,
        this.backoff.get(url.origin) ?? 0,
      );
      if (until) this.backoff.set(url.origin, until);
      return null;
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}
