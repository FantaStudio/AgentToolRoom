import { createHash, createPublicKey, verify } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import * as z from 'zod/mini';
import { readBoundedFile } from '../local-files/metadata';
import {
  desktopInstallerName,
  desktopReleaseAssetUrl,
  desktopReleaseDownload,
  desktopReleaseVersion,
} from './app-update-releases';
import type { DesktopRelease } from './app-update-releases';

const redirectHosts = new Set([
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
]);
const maximumInstallerBytes = 512 * 1024 * 1024;
const manifestSchema = z.strictObject({
  format: z.literal('agent-toolroom-nsis-x64-v1'),
  version: desktopReleaseVersion,
  file: z.string().check(z.maxLength(96)),
  sha512: z.string().check(z.regex(/^[A-Za-z0-9+/]{86}==$/u)),
  size: z.int().check(z.positive(), z.lte(maximumInstallerBytes)),
});

export type WindowsUpdateManifest = z.infer<typeof manifestSchema>;

export class WindowsReleaseError extends Error {
  constructor() {
    super('WINDOWS_RELEASE_UNAVAILABLE');
  }
}

function decodeBase64(value: string, size: number) {
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length !== size || bytes.toString('base64') !== value)
    throw new WindowsReleaseError();
  return bytes;
}

export async function readWindowsPublicKey(file: string) {
  const { bytes } = await readBoundedFile(file, 64);
  const raw = decodeBase64(bytes.toString('utf8').trim(), 32);
  return createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]),
    format: 'der',
    type: 'spki',
  });
}

export function windowsInstallerUrl(manifest: WindowsUpdateManifest) {
  return desktopReleaseDownload('windows', manifest.version);
}

async function boundedResponse(response: Response, limit: number) {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new WindowsReleaseError();
  }
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts, length);
      length += value.byteLength;
      if (length > limit) throw new WindowsReleaseError();
      parts.push(value);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

async function readReleaseAsset(url: URL, limit: number, signal: AbortSignal) {
  const options = { redirect: 'manual', signal } satisfies RequestInit;
  const response = await fetch(url, options);
  if (response.status < 300 || response.status >= 400)
    return boundedResponse(response, limit);
  const location = response.headers.get('location');
  await response.body?.cancel();
  if (!location) throw new WindowsReleaseError();
  const resolved = new URL(location, url);
  if (
    resolved.protocol !== 'https:' ||
    !redirectHosts.has(resolved.hostname) ||
    resolved.port ||
    resolved.username ||
    resolved.password
  )
    throw new WindowsReleaseError();
  return boundedResponse(await fetch(resolved, options), limit);
}

export function verifyWindowsUpdate(
  bytes: Buffer,
  detachedSignature: Buffer,
  key: KeyObject,
  expectedVersion: string,
) {
  const signature = decodeBase64(detachedSignature.toString('utf8').trim(), 64);
  if (!verify(null, bytes, key, signature)) throw new WindowsReleaseError();
  const data: unknown = JSON.parse(bytes.toString('utf8'));
  const manifest = manifestSchema.parse(data);
  if (
    manifest.version !== expectedVersion ||
    manifest.file !== desktopInstallerName('windows', expectedVersion)
  )
    throw new WindowsReleaseError();
  decodeBase64(manifest.sha512, 64);
  return manifest;
}

export async function readSignedWindowsUpdate(
  candidate: DesktopRelease,
  keyFile: string | null,
  signal: AbortSignal,
) {
  const updateName = `Agent-Toolroom-${candidate.version}-windows-x64.update.json`;
  const signatureName = `${updateName}.sig`;
  const hasUpdate = candidate.assets.has(updateName);
  const hasSignature = candidate.assets.has(signatureName);
  if (!hasUpdate && !hasSignature) return null;
  if (!hasUpdate || !hasSignature || !keyFile) throw new WindowsReleaseError();
  const [key, bytes, signature] = await Promise.all([
    readWindowsPublicKey(keyFile),
    readReleaseAsset(
      desktopReleaseAssetUrl(candidate.version, updateName),
      4096,
      signal,
    ),
    readReleaseAsset(
      desktopReleaseAssetUrl(candidate.version, signatureName),
      192,
      signal,
    ),
  ]);
  return verifyWindowsUpdate(bytes, signature, key, candidate.version);
}

export async function checkWindowsInstaller(
  file: string,
  manifest: WindowsUpdateManifest,
) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const before = await handle.stat();
    if (!before.isFile() || before.size !== manifest.size)
      throw new WindowsReleaseError();
    const hash = createHash('sha512');
    let remaining = manifest.size;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      if (!Buffer.isBuffer(chunk) || chunk.length > remaining)
        throw new WindowsReleaseError();
      remaining -= chunk.length;
      hash.update(chunk);
    }
    const after = await handle.stat();
    if (
      remaining !== 0 ||
      before.mtimeMs !== after.mtimeMs ||
      before.size !== after.size ||
      hash.digest('base64') !== manifest.sha512
    )
      throw new WindowsReleaseError();
  } finally {
    await handle.close();
  }
}
