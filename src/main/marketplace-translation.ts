import { detectAll } from 'tinyld';
import * as z from 'zod/mini';
import type { MarketTranslation } from '../contracts/marketplace';
import { MarketplaceRequestQueue } from './marketplace-request-queue';
import { readPublicJson } from './skill-updates';

const responseSchema = z.object({
  responseStatus: z.union([z.number(), z.string()]),
  responseData: z.optional(z.unknown()),
});
const translatedTextSchema = z.object({ translatedText: z.string() });
const maxBytes = 500;
const original: MarketTranslation = { state: 'original' };
const unavailable: MarketTranslation = { state: 'unavailable' };
const englishOpening =
  /^(?:checks|verifies|reviews|writes|runs|helps|provides|creates|generates|converts|explains|validates)\b/iu;
const borrowedTerms =
  /\b(?:best practices|code review|test summaries|release notes|continuous deployment|pdf tools)\b/giu;

function isEnglish(description: string) {
  if (/\p{Script=Cyrillic}/u.test(description)) return false;
  const prose = description.replace(borrowedTerms, ' ');
  if (!/\p{L}/u.test(prose)) return prose !== description;
  const [detected] = detectAll(prose);
  if (detected?.lang === 'en') return true;
  return (detected?.accuracy ?? 0) < 0.2 && englishOpening.test(description);
}

function segments(description: string) {
  const values: string[] = [];
  let current = '';
  let size = 0;
  for (const token of description.match(/\S+\s*/gu) ?? []) {
    const bytes = Buffer.byteLength(token);
    if (bytes > maxBytes) return [];
    if (size + bytes > maxBytes) {
      values.push(current.trim());
      current = '';
      size = 0;
    }
    current += token;
    size += bytes;
  }
  if (current) values.push(current.trim());
  return values;
}

export class MarketplaceTranslations {
  private readonly cache = new Map<string, Promise<MarketTranslation>>();
  private readonly queue = new MarketplaceRequestQueue(2, 8);
  private blockedUntil = 0;

  read(description: string): Promise<MarketTranslation> {
    const cached = this.cache.get(description);
    if (cached) return cached;
    if (!isEnglish(description)) return Promise.resolve(original);
    if (this.blockedUntil > Date.now()) return Promise.resolve(unavailable);

    const scheduled = this.queue.start(() => this.translate(description));
    if (!scheduled) return Promise.resolve(unavailable);
    const request = scheduled
      .catch(() => unavailable)
      .then((outcome) => {
        if (
          outcome.state !== 'translated' &&
          this.cache.get(description) === request
        )
          this.cache.delete(description);
        return outcome;
      });
    this.cache.set(description, request);
    if (this.cache.size > 128) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return request;
  }

  private async translate(description: string): Promise<MarketTranslation> {
    const signal = AbortSignal.timeout(10_000);
    const parts: string[] = [];
    for (const part of segments(description)) {
      if (signal.aborted || this.blockedUntil > Date.now()) return unavailable;
      const translation = await this.translateSegment(part, signal);
      if (!translation) return unavailable;
      parts.push(translation);
    }
    const text = parts.join(' ');
    return text.length <= 4096 && /\p{Script=Cyrillic}/u.test(text)
      ? { state: 'translated', text, original: description }
      : unavailable;
  }

  private async translateSegment(part: string, signal: AbortSignal) {
    const url = new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q', part);
    url.searchParams.set('langpair', 'en|ru');
    const reply = await readPublicJson(url, signal);
    if ('state' in reply) {
      this.backOff(reply.state === 'rate-limited', reply.retryAfterMs);
      return null;
    }
    const response = responseSchema.safeParse(reply.value).data;
    const status = Number(response?.responseStatus);
    if (status !== 200) {
      this.backOff(status === 429);
      return null;
    }
    return translatedTextSchema
      .safeParse(response?.responseData)
      .data?.translatedText.trim();
  }

  private backOff(limited: boolean, retryAfterMs = 0) {
    const delay = Math.max(retryAfterMs, limited ? 60 * 60_000 : 30_000);
    this.blockedUntil = Math.max(this.blockedUntil, Date.now() + delay);
  }
}
