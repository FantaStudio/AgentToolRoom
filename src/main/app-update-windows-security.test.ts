import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it, jest } from '@jest/globals';
import {
  desktopReleaseDownload,
  desktopReleasePage,
  findLatestDesktopRelease,
} from './app-update-releases';
import {
  checkWindowsInstaller,
  readSignedWindowsUpdate,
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
    html_url: 'https://unrelated.example/phishing',
    assets: names.map((name) => ({
      name,
      state: 'uploaded',
      browser_download_url: 'https://unrelated.example/phishing',
    })),
  };
}

function fetchUrl(input: RequestInfo | URL) {
  return new URL(input instanceof Request ? input.url : input);
}

it('selects published numeric versions with an uploaded asset for the platform', async () => {
  const mac = '0.9.9';
  const macAsset = `Agent-Toolroom-${mac}-macos-arm64.zip`;
  const listing = [
    release('40.0.0', ['Agent-Toolroom-40.0.0-windows-x64.exe'], true),
    release('30.0.0', ['Agent-Toolroom-30.0.0-macos-x64.zip']),
    release('20.0.0-beta.1', ['Agent-Toolroom-20.0.0-beta.1-windows-x64.exe']),
    {
      ...release('10.0.0', []),
      assets: [{ name: 'Agent-Toolroom-10.0.0-macos-arm64.zip', state: 'new' }],
    },
    release(mac, [macAsset, 'Agent-Toolroom-0.9.9-windows-x64.exe']),
    release(tag, [executable, asset, signatureAsset]),
  ];
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(Response.json(listing)));
  const cancellation = new AbortController().signal;
  await expect(
    findLatestDesktopRelease('windows', '0.9.8', cancellation),
  ).resolves.toEqual({
    version: tag,
    assets: new Set([executable, asset, signatureAsset]),
  });
  await expect(
    findLatestDesktopRelease('macos', '0.9.8', cancellation),
  ).resolves.toEqual({
    version: mac,
    assets: new Set([macAsset, 'Agent-Toolroom-0.9.9-windows-x64.exe']),
  });
  await expect(
    findLatestDesktopRelease('windows', tag, cancellation),
  ).resolves.toBeNull();
  expect(new Set(fetch.mock.calls.map(([url]) => fetchUrl(url).href))).toEqual(
    new Set([
      'https://api.github.com/repos/FantaStudio/AgentToolRoom/releases?per_page=20',
    ]),
  );
  expect(desktopReleasePage(mac).href).toBe(
    `https://github.com/FantaStudio/AgentToolRoom/releases/tag/v${mac}`,
  );
  expect(desktopReleaseDownload('macos', mac).href).toBe(
    `https://github.com/FantaStudio/AgentToolRoom/releases/download/v${mac}/${macAsset}`,
  );
  expect(desktopReleaseDownload('windows', tag).href).toBe(
    `https://github.com/FantaStudio/AgentToolRoom/releases/download/v${tag}/${executable}`,
  );
});

it('retains the retry window reported by GitHub', async () => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(null, { status: 429, headers: { 'Retry-After': '60' } }),
    );
  await expect(
    findLatestDesktopRelease('macos', '0.9.8', new AbortController().signal),
  ).rejects.toMatchObject({ retryAfterMs: 60_000 });
});

it('offers the unsigned release without reading a key or downloading an asset', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('Unexpected request'));
  const cancellation = new AbortController().signal;
  const unsigned = { version: tag, assets: new Set([executable]) };
  await expect(
    readSignedWindowsUpdate(unsigned, null, cancellation),
  ).resolves.toBeNull();
  for (const names of [[asset], [signatureAsset], [asset, signatureAsset]]) {
    const declaredSigned = {
      ...unsigned,
      assets: new Set([executable, ...names]),
    };
    await expect(
      readSignedWindowsUpdate(declaredSigned, null, cancellation),
    ).rejects.toThrow();
  }
  expect(fetch).not.toHaveBeenCalled();
});

it('rejects incomplete or damaged sidecars and verifies signed assets from the pinned release', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'toolroom-update-'));
  try {
    await exerciseSidecars(root);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

function writeKeyFile(root: string) {
  const file = path.join(root, 'update-public-key.txt');
  const key = keys.publicKey.export({ type: 'spki', format: 'der' });
  return writeFile(file, key.subarray(-32).toString('base64')).then(() => file);
}

async function exerciseSidecars(root: string) {
  const keyFile = await writeKeyFile(root);
  const signed = {
    version: tag,
    assets: new Set([executable, asset, signatureAsset]),
  };
  const cancellation = new AbortController().signal;
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = fetchUrl(input);
    if (url.hostname === 'github.com')
      return Promise.resolve(
        Response.redirect('https://unrelated.example/update.json'),
      );
    throw new Error('Unsafe redirect was followed.');
  });
  await expect(
    readSignedWindowsUpdate(signed, keyFile, cancellation),
  ).rejects.toThrow();
  expect(fetch.mock.calls.map(([url]) => fetchUrl(url).hostname)).toEqual([
    'github.com',
    'github.com',
  ]);
  fetch.mockImplementation((input) => {
    const url = fetchUrl(input);
    const base = `https://github.com/FantaStudio/AgentToolRoom/releases/download/v${tag}/`;
    if (url.href === `${base}${asset}`)
      return Promise.resolve(new Response(metadata.toString('utf8')));
    if (url.href === `${base}${signatureAsset}`)
      return Promise.resolve(new Response(`${signature.toString('utf8')}\n`));
    throw new Error('Unexpected release asset URL.');
  });
  await expect(
    readSignedWindowsUpdate(signed, keyFile, cancellation),
  ).resolves.toEqual(description);
  fetch.mockImplementation(() => Promise.resolve(new Response('invalid')));
  await expect(
    readSignedWindowsUpdate(signed, keyFile, cancellation),
  ).rejects.toThrow();
}

it('uses the pinned Ed25519 public key and rejects tampered installer bytes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'toolroom-update-'));
  try {
    const publicFile = await writeKeyFile(root);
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
