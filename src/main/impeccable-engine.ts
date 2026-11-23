import { hash } from 'node:crypto';
import { constants } from 'node:fs';
import {
  access,
  mkdtemp,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { errorCode, SourceAccessError } from '../local-files/metadata';
import {
  impeccableRepository,
  isImpeccableRepository,
} from './impeccable-package';
import { directoryBelow, readStableFile } from './skill-package';
import type { SkillFile } from './skill-package';
import { responseBytes } from './skill-updates';

export class ImpeccableEngineUnavailable extends Error {}

const launcher = 'scripts/impeccable';
const maximumEngineBytes = 64 * 1024 * 1024;
const platforms: Partial<Record<NodeJS.Platform, string>> = {
  darwin: 'darwin',
  linux: 'linux',
  win32: 'windows',
};
const releaseHosts = new Set([
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
]);

export function impeccableEngineRelease(
  files: readonly SkillFile[],
  os: NodeJS.Platform,
  arch: string,
) {
  const platform = platforms[os];
  if (!platform || (arch !== 'arm64' && arch !== 'x64'))
    throw new ImpeccableEngineUnavailable();
  const binary = platform === 'windows' ? 'impeccable.exe' : 'impeccable';
  const nativeAsset = `impeccable-${platform}-${arch}${platform === 'windows' ? '.exe' : ''}`;
  const version = files
    .find(({ relative }) => relative === 'scripts/VERSION')
    ?.bytes.toString('utf8')
    .trim();
  if (!version || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/u.test(version))
    throw new ImpeccableEngineUnavailable();
  const checksums = files
    .find(({ relative }) => relative === 'scripts/engine-checksums.txt')
    ?.bytes.toString('utf8');
  const published =
    checksums
      ?.split(/\r?\n/u)
      .map((row) => row.trim().split(/\s+/u))
      .filter(([release]) => release === version) ?? [];
  const windowsArm = platform === 'windows' && arch === 'arm64';
  const asset =
    windowsArm && !published.some(([, name]) => name === nativeAsset)
      ? 'impeccable-windows-x64.exe'
      : nativeAsset;
  const matches = published.filter(([, name]) => name === asset);
  const digest = matches[0]?.[2];
  if (matches.length !== 1 || !digest || !/^[a-f\d]{64}$/u.test(digest))
    throw new ImpeccableEngineUnavailable();
  return {
    relativeCache: `.impeccable/bin/${version}`,
    binary,
    digest,
    url: new URL(
      `https://github.com/${impeccableRepository}/releases/download/engine-v${version}/${asset}`,
    ),
  };
}

async function readCachedEngine(file: string, digest: string) {
  try {
    const { bytes } = await readStableFile(file, maximumEngineBytes);
    if (hash('sha256', bytes) !== digest) return null;
    const executable =
      process.platform === 'win32' ||
      (await access(file, constants.X_OK).then(
        () => true,
        () => false,
      ));
    return { bytes, executable };
  } catch (error) {
    if (
      errorCode(error) === 'ENOENT' ||
      (error instanceof SourceAccessError && error.reason === 'limit')
    )
      return null;
    throw error;
  }
}

async function downloadEngine(url: URL, signal: AbortSignal) {
  const options = {
    headers: { 'User-Agent': 'Agent Toolroom' },
    redirect: 'manual',
    signal,
  } as const;
  let response = await fetch(url, options);
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location');
    await response.body?.cancel();
    const target = location && URL.parse(location, url);
    if (
      !target ||
      target.protocol !== 'https:' ||
      !releaseHosts.has(target.host) ||
      target.username ||
      target.password
    )
      throw new ImpeccableEngineUnavailable();
    response = await fetch(target, options);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ImpeccableEngineUnavailable();
  }
  return responseBytes(response, maximumEngineBytes);
}

async function publishEngine(
  home: string,
  { relativeCache, binary }: ReturnType<typeof impeccableEngineRelease>,
  bytes: Buffer,
  signal: AbortSignal,
) {
  const staging = await mkdtemp(path.join(home, '.toolroom-engine-'));
  try {
    const incoming = path.join(staging, binary);
    await writeFile(incoming, bytes, { flag: 'wx', mode: 0o755 });
    const directory = await directoryBelow(home, relativeCache);
    signal.throwIfAborted();
    await rename(incoming, path.join(directory, binary));
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function prepareImpeccableEngine(
  home: string,
  origin: string,
  files: readonly SkillFile[],
  {
    signal: cancel,
    onPrepare,
  }: { signal?: AbortSignal; onPrepare?: () => void } = {},
) {
  if (
    !isImpeccableRepository(origin) ||
    !files.some(({ relative }) => relative === launcher)
  )
    return;

  const timeout = AbortSignal.timeout(60_000);
  const signal = cancel ? AbortSignal.any([timeout, cancel]) : timeout;
  try {
    signal.throwIfAborted();
    onPrepare?.();
    const release = impeccableEngineRelease(
      files,
      process.platform,
      process.arch,
    );
    const root = await realpath(home);
    const cached = await readCachedEngine(
      path.join(root, release.relativeCache, release.binary),
      release.digest,
    );
    if (cached?.executable) return;
    signal.throwIfAborted();
    const bytes = cached?.bytes ?? (await downloadEngine(release.url, signal));
    if (hash('sha256', bytes) !== release.digest)
      throw new ImpeccableEngineUnavailable();
    await publishEngine(root, release, bytes, signal);
  } catch {
    throw new ImpeccableEngineUnavailable();
  }
}
