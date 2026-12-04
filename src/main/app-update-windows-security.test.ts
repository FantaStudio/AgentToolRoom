import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it, jest } from '@jest/globals';
import {
  checkWindowsInstaller,
  findWindowsUpdate,
  readWindowsPublicKey,
  verifyWindowsUpdate,
} from './app-update-windows-security';

const keys = generateKeyPairSync('ed25519');
const tag = '0.10.0';
const executable = `Agent-Toolroom-${tag}-windows-x64.exe`;
const asset = `Agent-Toolroom-${tag}-windows-x64.update.json`;
const signatureAsset = `${asset}.sig`;
const installerBytes = Buffer.from('synthetic NSIS bytes');
const sha512 = createHash('sha512').update(installerBytes).digest('base64');
const description = {
  format: 'agent-toolroom-nsis-x64-v1',
  version: tag,
  file: executable,
  sha512,
  size: installerBytes.length,
};
const metadata = Buffer.from(JSON.stringify(description));
const detachedSignature = (bytes: Buffer) =>
  Buffer.from(sign(null, bytes, keys.privateKey).toString('base64'));
const signature = detachedSignature(metadata);

afterEach(() => {
  jest.restoreAllMocks();
});

it('binds signed bytes to the release version, fixed filename and hash', () => {
  expect(verifyWindowsUpdate(metadata, signature, keys.publicKey, tag)).toEqual(
    description,
  );
  const changed = Buffer.from(JSON.stringify({ ...description, size: 2 }));
  const outside = Buffer.from(
    JSON.stringify({ ...description, file: '../setup.exe' }),
  );
  expect(() =>
    verifyWindowsUpdate(changed, signature, keys.publicKey, tag),
  ).toThrow();
  expect(() =>
    verifyWindowsUpdate(metadata, signature, keys.publicKey, '0.11.0'),
  ).toThrow();
  expect(() =>
    verifyWindowsUpdate(
      outside,
      detachedSignature(outside),
      keys.publicKey,
      tag,
    ),
  ).toThrow();
});

function release(value: string, names: string[], draft = false) {
  return {
    tag_name: `v${value}`,
    draft,
    prerelease: true,
    assets: names.map((name) => ({ name, state: 'uploaded' })),
  };
}

function fetchUrl(input: RequestInfo | URL) {
  return new URL(input instanceof Request ? input.url : input);
}

it('finds the numerically newer preview and never asks for a draft or an arbitrary release URL', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = fetchUrl(input);
    if (url.hostname === 'api.github.com') {
      return Promise.resolve(
        Response.json([
          release('40.0.0', ['Agent-Toolroom-40.0.0-windows-x64.exe'], true),
          release(tag, [executable, asset, signatureAsset]),
          release('0.9.9', ['Agent-Toolroom-0.9.9-windows-x64.exe']),
        ]),
      );
    }
    if (url.pathname.endsWith(`/v${tag}/${asset}`))
      return Promise.resolve(new Response(metadata.toString('utf8')));
    if (url.pathname.endsWith(`/v${tag}/${signatureAsset}`))
      return Promise.resolve(new Response(`${signature.toString('utf8')}\n`));
    throw new Error('Unexpected release asset URL.');
  });
  const cancellation = new AbortController().signal;
  await expect(
    findWindowsUpdate('0.9.9', keys.publicKey, cancellation),
  ).resolves.toEqual(description);
  await expect(
    findWindowsUpdate(tag, keys.publicKey, cancellation),
  ).resolves.toBeNull();
  expect(fetch).toHaveBeenCalledTimes(4);
});

it('refuses missing signatures and does not follow third-party redirects', async () => {
  const signedRelease = [release(tag, [executable, asset, signatureAsset])];
  const cancellation = new AbortController().signal;
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = fetchUrl(input);
    if (url.hostname === 'api.github.com')
      return Promise.resolve(Response.json(signedRelease));
    if (url.hostname === 'github.com')
      return Promise.resolve(
        Response.redirect('https://unrelated.example/update.json'),
      );
    throw new Error('Unsafe redirect was followed.');
  });
  await expect(
    findWindowsUpdate('0.9.9', keys.publicKey, cancellation),
  ).rejects.toThrow();
  expect(fetch.mock.calls.map(([url]) => fetchUrl(url).hostname)).toEqual([
    'api.github.com',
    'github.com',
    'github.com',
  ]);
  fetch
    .mockClear()
    .mockResolvedValue(Response.json([release(tag, [executable, asset])]));
  await expect(
    findWindowsUpdate('0.9.9', keys.publicKey, cancellation),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('uses the pinned Sparkle-format public key and rejects tampered installer bytes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'toolroom-update-'));
  try {
    const publicFile = path.join(root, 'update-public-key.txt');
    await writeFile(
      publicFile,
      keys.publicKey
        .export({ type: 'spki', format: 'der' })
        .subarray(-32)
        .toString('base64'),
    );
    const key = await readWindowsPublicKey(publicFile);
    const update = verifyWindowsUpdate(metadata, signature, key, tag);
    const file = path.join(root, executable);
    await writeFile(file, installerBytes);
    await expect(checkWindowsInstaller(file, update)).resolves.toBeUndefined();
    await writeFile(file, Buffer.alloc(installerBytes.length));
    await expect(checkWindowsInstaller(file, update)).rejects.toThrow();
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
