import * as z from 'zod/mini';
import { skillWebSourceSchema } from '../contracts/skill-management';
import { frontMatter } from '../local-files/yaml-metadata';
import { feedRetryDeadline, marketText } from './marketplace-feed';
import type { MarketListing } from './marketplace-feed';
import { readPublicText } from './skill-updates';

type Target = NonNullable<MarketListing['description']>;
type Entry = { description: Promise<string | null>; expires: number };

const maxConcurrent = 4;
const maxQueued = 48;
const maxCached = 512;
const skillMetadata = z.object({ description: z.string() });
const skillPage = z.extend(skillMetadata, {
  '@type': z.literal('SoftwareApplication'),
  url: skillWebSourceSchema,
});

function jsonDescription(value: string, expected: URL) {
  try {
    const payload: unknown = JSON.parse(value);
    const page = skillPage.safeParse(payload);
    if (!page.success) return null;
    const actual = new URL(page.data.url);
    if (
      actual.origin !== expected.origin ||
      actual.pathname.toLowerCase() !== expected.pathname.toLowerCase()
    )
      return null;
    return marketText(page.data.description, 2048);
  } catch {
    return null;
  }
}

function pageDescription(html: string, url: URL) {
  const tags =
    /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>/giu;
  for (const { 0: tag, index } of html.matchAll(tags)) {
    const start = index + tag.length;
    const end = html.indexOf('</script>', start);
    if (end < start || end - start > 65_536) continue;
    const description = jsonDescription(html.slice(start, end), url);
    if (description) return description;
  }
  return null;
}

function skillDescription(markdown: string) {
  const metadata = skillMetadata.safeParse(frontMatter(markdown)).data;
  return marketText(metadata?.description, 2048);
}

export class MarketplaceDescriptions {
  private readonly cache = new Map<string, Entry>();
  private readonly backoff = new Map<string, number>();
  private readonly waiting: (() => void)[] = [];
  private active = 0;

  read(target: Target): Promise<string | null> {
    const previous = this.cache.get(target.url);
    if (previous && previous.expires > Date.now()) return previous.description;
    if (this.waiting.length >= maxQueued) return Promise.resolve(null);

    const entry: Entry = {
      description: this.load(target)
        .catch(() => null)
        .then((text) => {
          entry.expires = Date.now() + (text ? 30 * 60_000 : 60_000);
          return text;
        }),
      expires: Infinity,
    };
    this.cache.delete(target.url);
    this.cache.set(target.url, entry);
    if (this.cache.size > maxCached) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return entry.description;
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
      const page = format === 'skill-page';
      const response = await readPublicText(
        url,
        page ? 1024 * 1024 : 256 * 1024,
      );
      if ('value' in response)
        return page
          ? pageDescription(response.value, url)
          : skillDescription(response.value);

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
