import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { argv } from 'node:process';

type Release = {
  tag: string;
  publishedAt: string;
  prerelease: boolean;
  notes: string;
};

const root = path.resolve(import.meta.dirname, '..');
const releaseUrl = 'https://github.com/FantaStudio/AgentToolRoom/releases';
const firstPreviewTag = 'v0.1.0';
const versionPattern = /^v(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/u;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u;
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

function releaseAssets(tag: string) {
  const name = `Agent-Toolroom-${tag.slice(1)}`;
  return [
    `${name}-macos-arm64.zip`,
    `${name}-windows-x64.exe`,
    'SHA256SUMS.txt',
  ] as const;
}

function hasReleaseAsset(assets: readonly unknown[], name: string) {
  return assets.some(
    (asset) =>
      isRecord(asset) &&
      asset.name === name &&
      asset.state === 'uploaded' &&
      typeof asset.size === 'number' &&
      Number.isSafeInteger(asset.size) &&
      asset.size > 0,
  );
}

function isPublishedTimestamp(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    !timePattern.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    return false;
  }
  return (
    new Date(value).toISOString().replace('.000Z', 'Z') ===
    value.replace('.000Z', 'Z')
  );
}

function parseRelease(value: unknown): Release | undefined {
  if (!isRecord(value)) return undefined;
  const {
    tag_name: tag,
    published_at: publishedAt,
    draft,
    prerelease,
    assets,
    body,
  } = value;
  if (
    typeof tag !== 'string' ||
    !versionPattern.test(tag) ||
    draft !== false ||
    typeof prerelease !== 'boolean' ||
    !isPublishedTimestamp(publishedAt) ||
    !isList(assets)
  ) {
    return undefined;
  }
  if (!releaseAssets(tag).every((name) => hasReleaseAsset(assets, name))) {
    return undefined;
  }
  return {
    tag,
    publishedAt,
    prerelease,
    notes:
      typeof body === 'string' ? body.replaceAll(/\r\n?/gu, '\n').trim() : '',
  };
}

function compareTags(left: string, right: string) {
  const a = left.slice(1).split('.').map(Number);
  const b = right.slice(1).split('.').map(Number);
  for (const [index, part] of a.entries()) {
    const difference = part - (b[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

function readReleases(input: unknown) {
  if (!isList(input) || !input.every(isList)) {
    throw new Error(
      'Expected the paginated JSON array from gh api --paginate --slurp.',
    );
  }
  const releases = new Map<string, Release>();
  for (const value of input.flat()) {
    const release = parseRelease(value);
    if (!release) continue;
    if (releases.has(release.tag)) {
      throw new Error(`The API returned duplicate release ${release.tag}.`);
    }
    releases.set(release.tag, release);
  }
  return Array.from(releases.values()).sort((a, b) =>
    compareTags(b.tag, a.tag),
  );
}

function quoteNotes(notes: string) {
  return notes
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');
}

function changelogEntries(releases: readonly Release[]) {
  return releases
    .filter(({ tag }) => tag !== firstPreviewTag)
    .map(({ tag, publishedAt, prerelease, notes }) => {
      const status = prerelease ? ' · Prerelease' : '';
      const releasePage = `${releaseUrl}/tag/${tag}`;
      return [
        `## ${tag.slice(1)} · ${publishedAt.slice(0, 10)}${status}`,
        '',
        `[Release notes and downloads](${releasePage})`,
        ...(notes ? ['', quoteNotes(notes)] : []),
      ].join('\n');
    })
    .join('\n\n');
}

function listing(releases: readonly Release[]) {
  return `${JSON.stringify(
    {
      releases: releases.map(({ tag, publishedAt, prerelease }) => ({
        tag,
        publishedAt,
        prerelease,
      })),
    },
    null,
    2,
  )}\n`;
}

function assertCompleteFeed(current: unknown, releases: readonly Release[]) {
  if (!isRecord(current) || !isList(current.releases)) {
    throw new Error('Expected a valid checked-in release manifest.');
  }
  const supported = new Set(releases.map(({ tag }) => tag));
  for (const row of current.releases) {
    if (
      !isRecord(row) ||
      typeof row.tag !== 'string' ||
      !supported.has(row.tag)
    ) {
      throw new Error(
        'The published feed is missing a previously verified release.',
      );
    }
  }
}

function renderChangelog(changelog: string, releases: readonly Release[]) {
  const start = '<!-- release-history:start -->';
  const end = '<!-- release-history:end -->\n\n';
  const beginning = changelog.indexOf(start);
  const ending = changelog.indexOf(end);
  if (
    beginning < 0 ||
    ending < beginning + start.length ||
    changelog.lastIndexOf(start) !== beginning ||
    changelog.lastIndexOf(end) !== ending
  ) {
    throw new Error('Expected one release history section in CHANGELOG.md.');
  }
  const authored = changelog.slice(ending + end.length);
  const marker = '<!-- first-preview-notes -->';
  const position = authored.indexOf(marker);
  if (position < 0 || authored.lastIndexOf(marker) !== position) {
    throw new Error('Expected one first preview notes marker in CHANGELOG.md.');
  }
  const previewNotes = releases.find(
    ({ tag }) => tag === firstPreviewTag,
  )?.notes;
  const publishedPreview = previewNotes
    ? `### Published notes\n\n${quoteNotes(previewNotes)}`
    : '';
  const entries = changelogEntries(releases);
  return [
    changelog.slice(0, beginning),
    entries ? `${entries}\n\n` : '',
    authored.replace(marker, () => publishedPreview).trimEnd(),
    '\n',
  ].join('');
}

async function main() {
  const [, , source, ...rest] = argv;
  if (!source || rest.length) {
    throw new Error(
      'Usage: node scripts/sync-release-docs.mts <release-pages.json>',
    );
  }
  const input: unknown = JSON.parse(await readFile(source, 'utf8'));
  const releases = readReleases(input);
  const [latest] = releases;
  if (!latest)
    throw new Error('No complete published Toolroom release was found.');

  const [manifest, changelog] = await Promise.all([
    readFile(path.join(root, 'site/releases.json'), 'utf8'),
    readFile(path.join(root, 'CHANGELOG.md'), 'utf8'),
  ]);
  const current: unknown = JSON.parse(manifest);
  assertCompleteFeed(current, releases);
  const nextChangelog = renderChangelog(changelog, releases);
  const output = path.join(root, '.local', 'release-docs');
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(path.join(output, 'releases.json'), listing(releases)),
    writeFile(path.join(output, 'CHANGELOG.md'), nextChangelog),
  ]);
  console.log(
    `Validated ${String(releases.length)} published releases. Latest: ${latest.tag}.`,
  );
}

await main();
