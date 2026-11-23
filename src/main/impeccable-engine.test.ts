import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { hash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  ImpeccableEngineUnavailable,
  prepareImpeccableEngine,
} from './impeccable-engine';
import type { SkillFile } from './skill-package';

const version = '0.3.2';
const repository = 'pbakaus/impeccable';
const publisherEngine = 'verified engine fixture';
const digest = hash('sha256', publisherEngine);
const windows = process.platform === 'win32';
const platform = windows ? 'windows' : process.platform;
const binary = windows ? 'impeccable.exe' : 'impeccable';
const asset = `impeccable-${platform}-${process.arch}${windows ? '.exe' : ''}`;
const files: SkillFile[] = [
  {
    relative: 'scripts/impeccable',
    bytes: Buffer.from('#!/bin/sh\n'),
    executable: true,
  },
  {
    relative: 'scripts/VERSION',
    bytes: Buffer.from(`${version}\n`),
    executable: false,
  },
  {
    relative: 'scripts/engine-checksums.txt',
    bytes: Buffer.from(`${version} ${asset} ${digest}\n`),
    executable: false,
  },
];
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(
    path.join(await realpath(tmpdir()), 'impeccable-engine-'),
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});

function enginePath(release = version) {
  return path.join(directory, '.impeccable/bin', release, binary);
}

async function seedEngine(contents: string, release = version) {
  const file = enginePath(release);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, contents, { mode: 0o755 });
}

it('hydrates a cold cache from the publisher release and reuses verified bytes', async () => {
  await seedEngine('previous version', '0.3.1');
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: {
          location: 'https://release-assets.githubusercontent.com/fixture',
        },
      }),
    )
    .mockResolvedValueOnce(new Response(publisherEngine));
  await prepareImpeccableEngine(directory, repository, files);
  await prepareImpeccableEngine(directory, repository, files);
  expect(
    fetcher.mock.calls.map(([resource]) => {
      if (typeof resource === 'string') return resource;
      return resource instanceof URL ? resource.href : resource.url;
    }),
  ).toEqual([
    `https://github.com/${repository}/releases/download/engine-v${version}/${asset}`,
    'https://release-assets.githubusercontent.com/fixture',
  ]);
  await expect(readFile(enginePath(), 'utf8')).resolves.toBe(publisherEngine);
  await expect(readFile(enginePath('0.3.1'), 'utf8')).resolves.toBe(
    'previous version',
  );
  if (!windows) expect((await stat(enginePath())).mode & 0o111).toBe(0o111);
});

it('keeps existing bytes on checksum failure and repairs a damaged cache on retry', async () => {
  await seedEngine('incomplete cache');
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response('wrong digest'))
    .mockResolvedValueOnce(new Response(publisherEngine));
  await expect(
    prepareImpeccableEngine(directory, repository, files),
  ).rejects.toBeInstanceOf(ImpeccableEngineUnavailable);
  await expect(readFile(enginePath(), 'utf8')).resolves.toBe(
    'incomplete cache',
  );
  await prepareImpeccableEngine(directory, repository, files);
  await expect(readFile(enginePath(), 'utf8')).resolves.toBe(publisherEngine);
});

it('blocks redirects outside the publisher delivery hosts', async () => {
  const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { location: 'https://outside.example.test/engine' },
    }),
  );
  await expect(
    prepareImpeccableEngine(directory, repository, files),
  ).rejects.toBeInstanceOf(ImpeccableEngineUnavailable);
  expect(fetcher).toHaveBeenCalledTimes(1);
  await expect(stat(enginePath())).rejects.toMatchObject({ code: 'ENOENT' });
});

it('discards a verified response if setup was cancelled while downloading', async () => {
  const started = Promise.withResolvers<boolean>();
  const response = Promise.withResolvers<Response>();
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => {
    started.resolve(true);
    return response.promise;
  });
  const cancel = new AbortController();
  const preparing = prepareImpeccableEngine(
    directory,
    repository,
    files,
    cancel.signal,
  );
  await started.promise;
  cancel.abort();
  response.resolve(new Response(publisherEngine));
  await expect(preparing).rejects.toBeInstanceOf(ImpeccableEngineUnavailable);
  await expect(stat(enginePath())).rejects.toMatchObject({ code: 'ENOENT' });
});

it('leaves legacy and unrelated packages outside engine preparation', async () => {
  const fetcher = jest.spyOn(globalThis, 'fetch');
  await prepareImpeccableEngine(directory, 'other/impeccable', files);
  await prepareImpeccableEngine(directory, repository, []);
  expect(fetcher).not.toHaveBeenCalled();
  await expect(stat(enginePath())).rejects.toMatchObject({ code: 'ENOENT' });
});
