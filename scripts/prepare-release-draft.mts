import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import project from '../package.json' with { type: 'json' };
import desktop from '../release/app/package.json' with { type: 'json' };

const checksumName = 'SHA256SUMS.txt';
const numericTag = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const repositoryName = /^[\w.-]+\/[\w.-]+$/;
const commitSha = /^[a-f0-9]{40}$/;
const releaseId = /^[1-9]\d*$/;
const publicLogin = /^[a-z\d][a-z\d-]{0,38}$/i;
const verifiedAsset = /^sha256:[a-f0-9]{64}$/;
const versionOrder = new Intl.Collator('en', { numeric: true });

type Source = {
  repo: string;
  sha: string;
  tag: string;
  prerelease: boolean;
};

type Asset = {
  name: string;
  file: string;
  size: number;
  digest: string;
};

type Release = {
  id: string;
  tag: string;
  draft: boolean;
  prerelease: boolean;
  target: string;
};

function gh(...args: string[]): string {
  return execFileSync(ghBin, args, {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
}

function ghPost(endpoint: string, body: object, projection: string): string {
  return execFileSync(
    ghBin,
    ['api', '--method', 'POST', endpoint, '--input', '-', '--jq', projection],
    {
      encoding: 'utf8',
      input: JSON.stringify(body),
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  ).trim();
}

function lines(value: string) {
  return value.split('\n').filter(Boolean);
}

function parseRelease(row: string): Release {
  const [id, tag, draft, prerelease, target] = row.split('\t');
  if (
    !id ||
    !releaseId.test(id) ||
    !tag ||
    (draft !== 'true' && draft !== 'false') ||
    (prerelease !== 'true' && prerelease !== 'false') ||
    !target
  ) {
    throw new Error('GitHub returned invalid release fields.');
  }
  return {
    id,
    tag,
    draft: draft === 'true',
    prerelease: prerelease === 'true',
    target,
  };
}

const releaseFields =
  '[.id,.tag_name,.draft,.prerelease,.target_commitish] | @tsv';

function listReleases(repo: string) {
  return lines(
    gh(
      'api',
      `repos/${repo}/releases?per_page=100`,
      '--paginate',
      '--jq',
      `.[] | ${releaseFields}`,
    ),
  ).map(parseRelease);
}

function assertDraft(source: Source, release: Release) {
  if (
    !release.draft ||
    release.tag !== source.tag ||
    release.target !== source.sha ||
    release.prerelease !== source.prerelease
  ) {
    throw new Error(
      'The existing release must be a draft for this version, source commit, and prerelease setting.',
    );
  }
}

function readDraft(source: Source, id: string) {
  const draft = parseRelease(
    gh('api', `repos/${source.repo}/releases/${id}`, '--jq', releaseFields),
  );
  assertDraft(source, draft);
  return draft;
}

function assertRemoteSource(source: Source) {
  const status = gh(
    'api',
    `repos/${source.repo}/compare/${source.sha}...main?per_page=1`,
    '--jq',
    '.status',
  );
  if (status !== 'identical' && status !== 'ahead') {
    throw new Error('The build commit is no longer in the history of main.');
  }
  const exactTag = gh(
    'api',
    `repos/${source.repo}/git/matching-refs/tags/${source.tag}`,
    '--jq',
    `.[] | select(.ref == "refs/tags/${source.tag}") | .ref`,
  );
  if (!exactTag) return;
  const taggedCommit = gh(
    'api',
    `repos/${source.repo}/commits/${source.tag}`,
    '--jq',
    '.sha',
  );
  if (taggedCommit !== source.sha) {
    throw new Error('The existing release tag points to another commit.');
  }
}

function previousTag(source: Source, releases: readonly Release[]) {
  const candidates = releases
    .filter(
      (release) =>
        !release.draft &&
        numericTag.test(release.tag) &&
        versionOrder.compare(release.tag, source.tag) < 0,
    )
    .sort((left, right) => versionOrder.compare(right.tag, left.tag));
  for (const candidate of candidates) {
    const status = gh(
      'api',
      `repos/${source.repo}/compare/${candidate.tag}...${source.sha}?per_page=1`,
      '--jq',
      '.status',
    );
    if (status === 'ahead' || status === 'identical') return candidate.tag;
  }
  return undefined;
}

function contributors(source: Source, previous: string | undefined) {
  const commits = previous
    ? `compare/${previous}...${source.sha}?per_page=100`
    : `commits?sha=${source.sha}&per_page=100`;
  const collection = previous ? '.commits[]' : '.[]';
  const authors = lines(
    gh(
      'api',
      `repos/${source.repo}/${commits}`,
      '--paginate',
      '--jq',
      `${collection} | .author | select(.type == "User") | .login`,
    ),
  );
  const distinct = new Map<string, string>();
  for (const login of authors) {
    if (publicLogin.test(login)) distinct.set(login.toLowerCase(), login);
  }
  return [...distinct.values()].sort((left, right) =>
    left.localeCompare(right, 'en'),
  );
}

function releaseNotes(source: Source, previous: string | undefined) {
  const generated = ghPost(
    `repos/${source.repo}/releases/generate-notes`,
    {
      tag_name: source.tag,
      target_commitish: source.sha,
      ...(previous ? { previous_tag_name: previous } : {}),
      configuration_file_path: '.github/release.yml',
    },
    '.body',
  );
  const credits = contributors(source, previous);
  const github = `https://github.com/${source.repo}`;
  const compare = previous
    ? `${github}/compare/${previous}...${source.tag}`
    : undefined;
  const fullHistory =
    compare && !generated.includes(compare)
      ? `[Full comparison](${compare})\n\n`
      : '';
  const creditLinks = credits
    .map((login) => `[@${login}](https://github.com/${login})`)
    .join(', ');
  const creditSection = creditLinks
    ? `## Contributors\n\n${creditLinks}\n\n`
    : '';
  const generatedSection = generated ? `${generated}\n\n` : '';
  return `This ${source.prerelease ? 'preview' : 'release'} was built from [${source.sha.slice(0, 7)}](${github}/commit/${source.sha}).

${generatedSection}${fullHistory}${creditSection}## Downloads and verification

- **macOS 13+ on Apple Silicon.** Unzip the macOS archive and move Agent Toolroom.app to Applications.
- **Windows x64.** Run the Windows installer. Windows may show a SmartScreen warning. [Microsoft’s SmartScreen guidance](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)
- Compare your download’s SHA-256 with the corresponding entry in the attached \`SHA256SUMS.txt\`. Run \`shasum -a 256 <download>\` on macOS or \`Get-FileHash <download> -Algorithm SHA256\` in Windows PowerShell.

### First launch on macOS

This build has no Apple Developer ID signature or notarization. Follow these steps for the official ZIP after verifying its checksum.

1. Open **Agent Toolroom** from **Applications**. If macOS says it cannot verify the app, select **Done**.
2. Open **System Settings → Privacy & Security** and scroll to **Security**.
3. Next to Agent Toolroom, select **Open Anyway**. If the button is missing, try opening the app again and return to Settings.
4. Confirm with **Open** and enter your Mac login password if prompted.

[Apple’s instructions](https://support.apple.com/en-us/102445)

### Первый запуск на macOS

У сборки нет подписи Apple Developer ID и нотариального заверения Apple. Используйте эти шаги для официального ZIP после проверки контрольной суммы.

1. Откройте **Agent Toolroom** из папки **Программы**. Если macOS не может проверить приложение, нажмите **Готово**.
2. Откройте **Системные настройки → Конфиденциальность и безопасность** и прокрутите до раздела **Безопасность**.
3. Рядом с сообщением об Agent Toolroom нажмите **Все равно открыть**. Если кнопки нет, снова попробуйте запустить приложение и вернитесь в настройки.
4. Подтвердите действие кнопкой **Открыть** и при необходимости введите пароль входа в Mac.

[Инструкция Apple](https://support.apple.com/ru-ru/guide/mac-help/mh40617/mac)
`;
}

async function hashAsset(file: string): Promise<Asset> {
  await using handle = await open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  const info = await handle.stat();
  if (!info.isFile() || info.size === 0) {
    throw new Error(`Missing or invalid asset: ${path.basename(file)}`);
  }
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of handle.createReadStream({ autoClose: false })) {
    if (!Buffer.isBuffer(chunk)) {
      throw new TypeError('Release asset stream did not return bytes.');
    }
    bytes += chunk.length;
    hash.update(chunk);
  }
  if (bytes !== info.size || (await handle.stat()).mtimeMs !== info.mtimeMs) {
    throw new Error(
      `Release asset changed while reading: ${path.basename(file)}`,
    );
  }
  return {
    name: path.basename(file),
    file,
    size: info.size,
    digest: `sha256:${hash.digest('hex')}`,
  };
}

async function buildAsset(directory: string, name: string) {
  const files = await readdir(directory);
  if (files.length !== 1 || files[0] !== name) {
    throw new Error(`Expected exactly one artifact named ${name}.`);
  }
  return hashAsset(path.join(directory, name));
}

async function localAssets(directory: string, source: Source) {
  const base = `Agent-Toolroom-${source.tag.slice(1)}`;
  const [mac, windows] = await Promise.all([
    buildAsset(path.join(directory, 'macos-arm64'), `${base}-macos-arm64.zip`),
    buildAsset(path.join(directory, 'windows-x64'), `${base}-windows-x64.exe`),
  ]);
  const checksums = path.join(directory, checksumName);
  await writeFile(
    checksums,
    [mac, windows]
      .map(({ digest, name }) => `${digest.slice(7)}  ${name}\n`)
      .join(''),
  );
  return [mac, windows, await hashAsset(checksums)];
}

function missingAssets(
  source: Source,
  draft: Release,
  assets: readonly Asset[],
) {
  const rows = lines(
    gh(
      'api',
      `repos/${source.repo}/releases/${draft.id}/assets?per_page=100`,
      '--paginate',
      '--jq',
      '.[] | [.name,.size,.digest,.state] | @tsv',
    ),
  );
  const uploads = new Map<
    string,
    { size: string; digest: string; state: string }
  >();
  for (const row of rows) {
    const [name, size, digest, state] = row.split('\t');
    if (!name || !size || digest === undefined || !state || uploads.has(name)) {
      throw new Error('GitHub returned invalid or duplicate asset metadata.');
    }
    uploads.set(name, { size, digest, state });
  }
  return assets.filter((asset) => {
    const uploaded = uploads.get(asset.name);
    if (!uploaded) return true;
    if (
      uploaded.state !== 'uploaded' ||
      Number(uploaded.size) !== asset.size ||
      !verifiedAsset.test(uploaded.digest) ||
      uploaded.digest !== asset.digest
    ) {
      throw new Error(
        `The existing draft asset conflicts with this build: ${asset.name}`,
      );
    }
    return false;
  });
}

function stageDraft(source: Source, local: readonly Asset[]) {
  assertRemoteSource(source);
  const releases = listReleases(source.repo);
  const existing = releases.filter((release) => release.tag === source.tag);
  if (existing.length > 1) {
    throw new Error(
      'Multiple releases use this version. Review them before staging.',
    );
  }
  let draft = existing[0];
  if (draft) {
    assertDraft(source, draft);
  } else {
    const body = releaseNotes(source, previousTag(source, releases));
    assertRemoteSource(source);
    draft = parseRelease(
      ghPost(
        `repos/${source.repo}/releases`,
        {
          tag_name: source.tag,
          target_commitish: source.sha,
          name: `Agent Toolroom ${source.tag}`,
          body,
          draft: true,
          prerelease: source.prerelease,
        },
        releaseFields,
      ),
    );
    assertDraft(source, draft);
  }
  for (const asset of missingAssets(source, draft, local)) {
    assertRemoteSource(source);
    readDraft(source, draft.id);
    gh('release', 'upload', source.tag, asset.file, '--repo', source.repo);
  }
  const finalDraft = readDraft(source, draft.id);
  if (missingAssets(source, finalDraft, local).length > 0) {
    throw new Error('The draft is missing one or more verified assets.');
  }
  console.log(
    `Verified GitHub release draft for ${source.tag} (${source.sha.slice(0, 7)}).`,
  );
}

function executablePath(value: string | undefined, name: string) {
  if (!value || !path.isAbsolute(value)) {
    throw new Error(`Provide an absolute path for --${name}-bin.`);
  }
  return value;
}

const { values } = parseArgs({
  options: {
    repo: { type: 'string' },
    sha: { type: 'string' },
    artifacts: { type: 'string' },
    prerelease: { type: 'string' },
    'gh-bin': { type: 'string' },
    'git-bin': { type: 'string' },
  },
});
const { repo, sha, artifacts, prerelease } = values;
if (
  !repo ||
  !repositoryName.test(repo) ||
  !sha ||
  !commitSha.test(sha) ||
  !artifacts ||
  (prerelease !== 'true' && prerelease !== 'false')
) {
  throw new Error(
    'Usage: node scripts/prepare-release-draft.mts --repo OWNER/REPO --sha SHA --artifacts DIRECTORY --prerelease true|false --gh-bin ABSOLUTE_PATH --git-bin ABSOLUTE_PATH',
  );
}
const ghBin = executablePath(values['gh-bin'], 'gh');
const gitBin = executablePath(values['git-bin'], 'git');
const tag = `v${project.version}`;
if (project.version !== desktop.version || !numericTag.test(tag)) {
  throw new Error(
    'Both desktop version manifests must match the numeric release tag.',
  );
}
if (
  execFileSync(gitBin, ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !==
  sha
) {
  throw new Error(
    'The checked-out source does not match the requested release build commit.',
  );
}
const source = { repo, sha, tag, prerelease: prerelease === 'true' };
stageDraft(source, await localAssets(path.resolve(artifacts), source));
