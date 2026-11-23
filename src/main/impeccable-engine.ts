import { hash } from 'node:crypto';
import { mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { errorCode } from '../local-files/metadata';
import { directoryBelow, readStableFile } from './skill-package';
import type { SkillFile } from './skill-package';
import { responseBytes } from './skill-updates';

export class ImpeccableEngineUnavailable extends Error {}

const repository = 'pbakaus/impeccable';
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

function engineRelease(files: readonly SkillFile[]) {
  const platform = platforms[process.platform];
  const { arch } = process;
  if (!platform || (arch !== 'arm64' && arch !== 'x64'))
    throw new ImpeccableEngineUnavailable();
  const binary = platform === 'windows' ? 'impeccable.exe' : 'impeccable';
  const asset = `impeccable-${platform}-${arch}${platform === 'windows' ? '.exe' : ''}`;
  const version = files
    .find(({ relative }) => relative === 'scripts/VERSION')
    ?.bytes.toString('utf8')
    .trim();
  if (!version || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/u.test(version))
    throw new ImpeccableEngineUnavailable();
  const checksums = files
    .find(({ relative }) => relative === 'scripts/engine-checksums.txt')
    ?.bytes.toString('utf8');
  const matches = checksums
    ?.split(/\r?\n/u)
    .map((row) => row.trim().split(/\s+/u))
    .filter(([release, filename]) => release === version && filename === asset);
  const digest = matches?.[0]?.[2];
  if (matches?.length !== 1 || !digest || !/^[a-f\d]{64}$/u.test(digest))
    throw new ImpeccableEngineUnavailable();
  return {
    relativeCache: `.impeccable/bin/${version}`,
    binary,
    digest,
    url: new URL(
      `https://github.com/${repository}/releases/download/engine-v${version}/${asset}`,
    ),
  };
}

async function readCachedEngine(file: string, digest: string) {
  try {
    const { bytes, mode } = await readStableFile(file, maximumEngineBytes);
    return hash('sha256', bytes) === digest
      ? {
          bytes,
          executable: process.platform === 'win32' || (mode & 0o111) !== 0,
        }
      : null;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null;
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
  directory: string,
  binary: string,
  bytes: Buffer,
  signal: AbortSignal,
) {
  const staging = await mkdtemp(path.join(directory, '.toolroom-engine-'));
  try {
    const incoming = path.join(staging, binary);
    await writeFile(incoming, bytes, { flag: 'wx', mode: 0o755 });
    if ((await realpath(directory)) !== directory)
      throw new ImpeccableEngineUnavailable();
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
  cancel?: AbortSignal,
) {
  if (
    origin.toLowerCase().replace(/\.git$/u, '') !== repository ||
    !files.some(({ relative }) => relative === launcher)
  )
    return;

  const timeout = AbortSignal.timeout(60_000);
  const signal = cancel ? AbortSignal.any([timeout, cancel]) : timeout;
  try {
    signal.throwIfAborted();
    const release = engineRelease(files);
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
    const directory = await directoryBelow(root, release.relativeCache);
    await publishEngine(directory, release.binary, bytes, signal);
  } catch {
    throw new ImpeccableEngineUnavailable();
  }
}
