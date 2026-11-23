import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { bundledSkillCatalogue } from './marketplace-catalogue';
import {
  latestSkillCatalogue,
  readSkillCatalogueCache,
  skillCatalogueCacheFile,
  skillCatalogueSources,
  writeSkillCatalogueCache,
} from './marketplace-catalogue-cache';
import { SkillCatalogueUpdater } from './marketplace-catalogue-updater';

const seed = bundledSkillCatalogue;
if (!seed) throw new Error('The bundled catalogue fixture is missing');
const hour = 60 * 60 * 1000;
const day = 24 * hour;
const startDelay = 2000;
const commit = 'b'.repeat(40);
const tree = 'c'.repeat(40);
let directory: string;
let file: string;
let updater: SkillCatalogueUpdater | undefined;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'toolroom-catalogue-timer-'));
  file = skillCatalogueCacheFile(directory);
  jest.useFakeTimers({ doNotFake: ['setImmediate'] });
  jest.setSystemTime(
    Math.ceil(Date.parse(seed.generatedAt) / 1000) * 1000 + day,
  );
});

afterEach(async () => {
  await updater?.stop();
  updater = undefined;
  jest.useRealTimers();
  jest.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});

function githubReply(address: URL) {
  if (address.pathname.endsWith('/commits/HEAD'))
    return Response.json({ sha: commit, commit: { tree: { sha: tree } } });
  if (address.pathname.includes('/git/trees/'))
    return Response.json({ sha: tree, truncated: false, tree: [] });
  return Response.json({ stargazers_count: 7 });
}

async function savedCheck(nextCheck: number) {
  let observed: number | undefined;
  for (let probe = 0; probe < 100; probe += 1) {
    const cached = await readSkillCatalogueCache(file);
    observed = cached?.nextCheck;
    if (cached?.nextCheck === nextCheck) {
      await nextTurn();
      return cached;
    }
    await nextTurn();
  }
  throw new Error(
    `Expected next check ${String(nextCheck)}, observed ${String(observed)}`,
  );
}

it('uses a persisted daily deadline on restart and refreshes again when due', async () => {
  const remote = jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!(input instanceof URL)) throw new Error('Expected a GitHub URL');
    return Promise.resolve(githubReply(input));
  });
  const firstDue = Date.now() + startDelay;
  updater = new SkillCatalogueUpdater(file);
  updater.start();
  updater.start();
  await jest.advanceTimersByTimeAsync(startDelay);
  const saved = await savedCheck(firstDue + day);
  expect(saved.snapshot?.repositories.map((repo) => repo.commit)).toEqual(
    skillCatalogueSources.map(() => commit),
  );
  const expectedRequests = skillCatalogueSources.length * 3;
  expect(remote).toHaveBeenCalledTimes(expectedRequests);
  await updater.stop();

  updater = new SkillCatalogueUpdater(file);
  updater.start();
  await jest.advanceTimersByTimeAsync(startDelay);
  await nextTurn();
  expect(remote).toHaveBeenCalledTimes(expectedRequests);
  await jest.advanceTimersByTimeAsync(saved.nextCheck - Date.now());
  await savedCheck(firstDue + 2 * day);
  expect(remote).toHaveBeenCalledTimes(2 * expectedRequests);
});

it.each([
  { status: 503, delayHours: 1 },
  { status: 403, delayHours: 2 },
])(
  'keeps the last good snapshot and persists an upstream retry after $status',
  async ({ status, delayHours }) => {
    const start = Date.now() + startDelay;
    const nextCheck = start + delayHours * hour;
    await writeSkillCatalogueCache(file, { nextCheck: 0, snapshot: seed });
    jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (!(input instanceof URL)) throw new Error('Expected a GitHub URL');
      const headers =
        status === 403
          ? {
              'X-RateLimit-Remaining': '0',
              'X-RateLimit-Reset': String(nextCheck / 1000),
            }
          : {};
      return Promise.resolve(
        input.pathname.includes('/git/trees/')
          ? new Response(null, { status, headers })
          : githubReply(input),
      );
    });
    updater = new SkillCatalogueUpdater(file);
    updater.start();
    await jest.advanceTimersByTimeAsync(startDelay);
    expect((await savedCheck(nextCheck)).snapshot).toEqual(seed);
    await updater.stop();
    expect(await readSkillCatalogueCache(file)).toEqual({
      nextCheck,
      snapshot: seed,
    });
  },
);

it('cancels active requests when the desktop stops and keeps its retry reservation', async () => {
  await writeSkillCatalogueCache(file, { nextCheck: 0, snapshot: seed });
  const firstRequest = Promise.withResolvers<boolean>();
  const signals: AbortSignal[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
    const signal = init?.signal;
    if (!signal) throw new Error('Expect cancellable catalogue requests');
    signals.push(signal);
    firstRequest.resolve(true);
    return new Promise<Response>((_, reject) => {
      signal.addEventListener(
        'abort',
        () => {
          reject(new Error('Cancelled'));
        },
        { once: true },
      );
    });
  });
  const reserved = Date.now() + startDelay + hour;
  updater = new SkillCatalogueUpdater(file);
  updater.start();
  await jest.advanceTimersByTimeAsync(startDelay);
  await firstRequest.promise;
  await updater.stop();
  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(await readSkillCatalogueCache(file)).toEqual({
    nextCheck: reserved,
    snapshot: seed,
  });
});

it('retains the longest observed retry when a parallel failure drains on quit', async () => {
  const [first, second] = skillCatalogueSources;
  if (!first || !second) throw new Error('Expected two concurrent sources');
  const limited = Promise.withResolvers<boolean>();
  const aborting = Promise.withResolvers<boolean>();
  const drain = Promise.withResolvers<boolean>();
  await writeSkillCatalogueCache(file, { nextCheck: 0, snapshot: seed });
  jest.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (!(input instanceof URL)) throw new Error('Expected a GitHub URL');
    if (input.pathname === `/repos/${first.repository}`) {
      return limited.promise.then(async () => {
        await nextTurn();
        return new Response(null, { status: 503 });
      });
    }
    if (input.pathname === `/repos/${second.repository}`) {
      limited.resolve(true);
      return Promise.resolve(
        new Response(null, { status: 429, headers: { 'Retry-After': '7200' } }),
      );
    }
    if (input.pathname === `/repos/${second.repository}/commits/HEAD`) {
      const signal = init?.signal;
      if (!signal) throw new Error('Expected a cancellable commit read');
      return new Promise<Response>((_, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            aborting.resolve(true);
            void drain.promise.then(() => {
              reject(new Error('Commit cancelled'));
            });
          },
          { once: true },
        );
      });
    }
    return Promise.resolve(githubReply(input));
  });
  const nextCheck = Date.now() + startDelay + 2 * hour;
  updater = new SkillCatalogueUpdater(file);
  updater.start();
  await jest.advanceTimersByTimeAsync(startDelay);
  await aborting.promise;
  const completed = updater.stop();
  drain.resolve(true);
  await completed;
  expect(await readSkillCatalogueCache(file)).toEqual({
    nextCheck,
    snapshot: seed,
  });
});

it('selects a newer built-in and ignores an unreadable or mismatched cache', async () => {
  const stale = { ...seed, generatedAt: '2000-01-01T00:00:00Z' };
  expect(latestSkillCatalogue(stale)).toBe(seed);
  await writeSkillCatalogueCache(file, { nextCheck: 0, snapshot: seed });
  const raw = await readFile(file, 'utf8');
  await writeFile(
    file,
    raw.replace(
      /"sourceKey":"[a-f0-9]{64}"/u,
      `"sourceKey":"${'0'.repeat(64)}"`,
    ),
  );
  await expect(readSkillCatalogueCache(file)).resolves.toBeNull();
  await writeFile(file, '{corrupt');
  await expect(readSkillCatalogueCache(file)).resolves.toBeNull();
});
