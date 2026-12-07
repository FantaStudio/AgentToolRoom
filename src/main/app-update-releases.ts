import * as z from 'zod/mini';
import { readPublicJson } from './skill-updates';

const releaseRepository = 'FantaStudio/AgentToolRoom';
const githubReleases = `https://github.com/${releaseRepository}/releases`;
const releasesUrl = new URL(
  `https://api.github.com/repos/${releaseRepository}/releases?per_page=20`,
);
export const desktopReleaseTimeout = 12_000;
export const desktopReleaseVersion = z
  .string()
  .check(z.regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/u));
const asset = z.object({ name: z.string(), state: z.string() });
const release = z.object({
  tag_name: z.string(),
  draft: z.boolean(),
  assets: z.array(asset).check(z.maxLength(100)),
});
const releaseList = z.array(release).check(z.maxLength(20));

type DesktopPlatform = 'macos' | 'windows';
export type DesktopRelease = { version: string; assets: ReadonlySet<string> };

export class DesktopReleaseError extends Error {
  constructor(readonly retryAfterMs = 0) {
    super('DESKTOP_RELEASE_UNAVAILABLE');
  }
}

function releaseTag(version: string) {
  return `v${desktopReleaseVersion.parse(version)}`;
}

export function desktopReleasePage(version: string) {
  return new URL(`${githubReleases}/tag/${releaseTag(version)}`);
}

export function desktopReleaseAssetUrl(version: string, file: string) {
  return new URL(
    `${githubReleases}/download/${releaseTag(version)}/${encodeURIComponent(file)}`,
  );
}

export function desktopInstallerName(
  platform: DesktopPlatform,
  version: string,
) {
  const suffix = platform === 'macos' ? 'macos-arm64.zip' : 'windows-x64.exe';
  return `Agent-Toolroom-${version}-${suffix}`;
}

export function desktopReleaseDownload(
  platform: DesktopPlatform,
  version: string,
) {
  return desktopReleaseAssetUrl(
    version,
    desktopInstallerName(platform, version),
  );
}

function versionOrder(left: string, right: string) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (const [index, part] of a.entries()) {
    const difference = part - (b[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

function latestCandidate(
  platform: DesktopPlatform,
  input: unknown,
  current: string,
) {
  let latest: DesktopRelease | null = null;
  for (const entry of releaseList.parse(input)) {
    if (entry.draft || !entry.tag_name.startsWith('v')) continue;
    const tag = desktopReleaseVersion.safeParse(entry.tag_name.slice(1));
    if (!tag.success || versionOrder(tag.data, latest?.version ?? current) <= 0)
      continue;
    const installer = desktopInstallerName(platform, tag.data);
    if (
      !entry.assets.some(
        ({ name, state }) => name === installer && state === 'uploaded',
      )
    )
      continue;
    // Include pending sidecar names so a signed release cannot fall back to
    // the manual path while GitHub is still making those assets available.
    latest = {
      version: tag.data,
      assets: new Set(entry.assets.map(({ name }) => name)),
    };
  }
  return latest;
}

export async function findLatestDesktopRelease(
  platform: DesktopPlatform,
  current: string,
  cancellation: AbortSignal,
): Promise<DesktopRelease | null> {
  desktopReleaseVersion.parse(current);
  const signal = AbortSignal.any([
    cancellation,
    AbortSignal.timeout(desktopReleaseTimeout),
  ]);
  const response = await readPublicJson(releasesUrl, signal);
  if ('state' in response) throw new DesktopReleaseError(response.retryAfterMs);
  return latestCandidate(platform, response.value, current);
}
