import { afterEach, expect, it, jest } from '@jest/globals';
import { hash } from 'node:crypto';
import {
  clawHubFiles,
  clawHubManifest,
  clawHubRelease,
  clawHubZip,
} from '../../tests/fixtures/clawhub-release';
import type { MarketBrowse } from '../contracts/marketplace';
import { readClawHub } from './marketplace-clawhub-feed';
import {
  downloadClawHubSkill,
  resolveClawHubVersion,
} from './marketplace-clawhub-package';
import type { FeedRequest, PublicRead } from './marketplace-feed';
import { MarketplaceDiscovery } from './marketplace-sources';
import { InvalidSkillPackage } from './skill-package';

afterEach(() => {
  jest.restoreAllMocks();
});

function catalogueSkill(slug: string, stats: unknown) {
  return { ownerHandle: 'fixture-team', slug, displayName: slug, stats };
}

const search: FeedRequest = {
  category: 'all',
  query: 'topic',
  cursor: null,
  limit: 20,
  clawHub: { order: 'stars' },
};

it('ranks ClawHub search results with their own counts and preserves the distinction between zero and missing', async () => {
  const read = jest.fn<PublicRead>().mockResolvedValue({
    value: {
      results: [
        catalogueSkill('missing', { downloads: 900 }),
        catalogueSkill('two-stars', { downloads: 100, stars: 2 }),
        catalogueSkill('zero-stars', { downloads: 500, stars: 0 }),
        {
          ...catalogueSkill('ten-stars', undefined),
          source: 'clawhub',
          native: { skill: { stats: { downloads: 200, stars: 10 } } },
        },
        { ...catalogueSkill('mirror', { stars: 999 }), source: 'skills-sh' },
      ],
    },
  });
  const ranked = await readClawHub(read, search);
  expect(
    ranked.state === 'ready' && ranked.listings.map(({ item }) => item.name),
  ).toEqual(['ten-stars', 'two-stars', 'zero-stars', 'missing']);
  const filtered = await readClawHub(read, {
    ...search,
    clawHub: { order: 'downloads', minDownloads: 101, minStars: 0 },
  });
  expect(
    filtered.state === 'ready' &&
      filtered.listings.map(({ item }) => item.name),
  ).toEqual(['zero-stars', 'ten-stars']);
  const url = read.mock.calls[0]?.[0];
  expect(url?.pathname).toBe('/api/v1/search');
  expect(url?.searchParams.get('limit')).toBe('100');
  expect(url?.searchParams.has('sort')).toBe(false);
});

it('keeps server ranking through sparse pages and rejects continuations for different minima', async () => {
  const input: MarketBrowse = {
    ...search,
    source: 'clawhub',
    kind: 'skill',
    query: '',
    clawHub: { order: 'downloads', minDownloads: 100, minStars: 4 },
  };
  const cursors: Array<string | null> = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
    if (!(url instanceof URL)) throw new Error('Expected a public URL');
    expect(url.hostname).toBe('clawhub.ai');
    expect(url.searchParams.get('sort')).toBe('downloads');
    const cursor = url.searchParams.get('cursor');
    cursors.push(cursor);
    if (cursor === null)
      return Promise.resolve(
        Response.json({
          items: [catalogueSkill('popular', { downloads: 500, stars: 5 })],
          nextCursor: 'sparse',
        }),
      );
    if (cursor === 'sparse')
      return Promise.resolve(
        Response.json({
          items: [catalogueSkill('few-stars', { downloads: 400, stars: 3 })],
          nextCursor: 'ranked',
        }),
      );
    return Promise.resolve(
      Response.json({
        items: [
          catalogueSkill('still-eligible', { downloads: 101, stars: 6 }),
          catalogueSkill('fell-below', { downloads: 99, stars: 20 }),
        ],
        nextCursor: 'no-matches-beyond-this',
      }),
    );
  });
  const browse = new MarketplaceDiscovery();
  const first = await browse.browse(input);
  expect(first.listings.map(({ item }) => item.name)).toEqual(['popular']);
  expect(first.cursor).not.toBeNull();
  const stale = await browse.browse({
    ...input,
    cursor: first.cursor,
    clawHub: { order: 'downloads', minDownloads: 100, minStars: 5 },
  });
  expect(stale.state).toBe('unavailable');
  const next = await browse.browse({ ...input, cursor: first.cursor });
  expect(next.listings.map(({ item }) => item.name)).toEqual([
    'still-eligible',
  ]);
  expect(next.cursor).toBeNull();
  expect(cursors).toEqual([null, 'sparse', 'ranked']);
});

it('distinguishes a source-only ClawHub handoff from an unversioned hosted search hit', async () => {
  const read = jest.fn<PublicRead>().mockResolvedValue({
    value: {
      results: [
        {
          ...catalogueSkill('handoff', {}),
          version: null,
          install: { kind: 'github' },
        },
        {
          ...catalogueSkill('hosted', {}),
          version: null,
          install: { kind: 'clawhub' },
        },
      ],
    },
  });
  const result = await readClawHub(read, search);
  expect(
    result.state === 'ready' && result.listings.map(({ item }) => item.setup),
  ).toEqual(['editor', 'ready']);
});

function releaseResponses(
  files = clawHubManifest,
  owner = clawHubRelease.owner,
) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
    if (!(url instanceof URL)) throw new Error('Expected a public URL');
    expect(url.hostname).toBe('clawhub.ai');
    expect(url.searchParams.get('ownerHandle')).toBe(clawHubRelease.owner);
    const { slug, version } = clawHubRelease;
    if (url.pathname === `/api/v1/skills/${slug}`)
      return Promise.resolve(
        Response.json({
          owner: { handle: owner },
          skill: { slug },
          latestVersion: { version },
        }),
      );
    if (url.pathname === `/api/v1/skills/${slug}/versions/${version}`)
      return Promise.resolve(
        Response.json({
          skill: { slug },
          version: { version, files },
        }),
      );
    expect(url.pathname).toBe('/api/v1/download');
    expect(url.searchParams.get('slug')).toBe(slug);
    expect(url.searchParams.get('version')).toBe(version);
    return Promise.resolve(
      new Response(Uint8Array.from(Buffer.from(clawHubZip, 'base64'))),
    );
  });
}

it('resolves an unversioned search hit and verifies the exact hosted archive bytes', async () => {
  releaseResponses();
  await expect(
    resolveClawHubVersion({ ...clawHubRelease, version: null }),
  ).resolves.toEqual({
    version: clawHubRelease.version,
  });
  const files = await downloadClawHubSkill(clawHubRelease);
  expect(
    Object.fromEntries(
      files.map(({ relative, bytes }) => [relative, bytes.toString('utf8')]),
    ),
  ).toEqual(clawHubFiles);
  expect(files.every(({ executable }) => !executable)).toBe(true);
});

it('rejects another publisher even for the same slug and listed version', async () => {
  releaseResponses(clawHubManifest, 'separate-publisher');
  await expect(resolveClawHubVersion(clawHubRelease)).resolves.toEqual({
    state: 'unavailable',
  });
});

it('retains publisher-owned metadata when the ClawHub manifest lists it', async () => {
  const metadata = '{"slug": "review-kit", "version": "1.2.3"}';
  releaseResponses([
    ...clawHubManifest,
    {
      path: '_meta.json',
      size: Buffer.byteLength(metadata),
      sha256: hash('sha256', metadata),
    },
  ]);
  const bundle = await downloadClawHubSkill(clawHubRelease);
  expect(
    bundle
      .find(({ relative }) => relative === '_meta.json')
      ?.bytes.toString('utf8'),
  ).toBe(metadata);
});

it('rejects a valid ZIP if its bytes disagree with the version manifest', async () => {
  releaseResponses(
    clawHubManifest.map((file) => ({
      ...file,
      sha256: '0'.repeat(64),
    })),
  );
  await expect(downloadClawHubSkill(clawHubRelease)).rejects.toBeInstanceOf(
    InvalidSkillPackage,
  );
});

it.each(['../outside.md', 'Refs/other.md', 'refs', 'auth.json'])(
  'rejects a nonportable manifest path %s before downloading',
  async (path) => {
    const fetch = releaseResponses([
      ...clawHubManifest,
      { path, size: 8, sha256: '0'.repeat(64) },
    ]);
    await expect(downloadClawHubSkill(clawHubRelease)).rejects.toBeInstanceOf(
      InvalidSkillPackage,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
