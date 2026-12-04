import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const release = '2.10.1';
const asset = `Sparkle-${release}.tar.xz`;
const assetSize = 16_346_336;
const assetSha256 =
  '1a856d2a9edb8e628de88121d7be04cf0e2167f8641650b78fca00b14244cf27';
const assetUrl = `https://github.com/sparkle-project/Sparkle/releases/download/${release}/${asset}`;
const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

async function verifyArchive(file: string) {
  if ((await stat(file)).size !== assetSize) {
    throw new Error('Unexpected Sparkle archive size');
  }
  const digest = createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
  if (digest !== assetSha256) throw new Error('Invalid Sparkle archive digest');
}

async function compileBridge(stage: string) {
  const include = path.resolve(
    path.dirname(process.execPath),
    '../include/node',
  );
  await stat(path.join(include, 'node_api.h'));
  await exec('/usr/bin/xcrun', [
    '--sdk',
    'macosx',
    'clang',
    '-arch',
    'arm64',
    '-mmacosx-version-min=13.0',
    '-bundle',
    '-fobjc-arc',
    '-fvisibility=hidden',
    '-Wall',
    '-Wextra',
    '-Werror',
    '-undefined',
    'dynamic_lookup',
    '-I',
    include,
    '-F',
    stage,
    '-framework',
    'Foundation',
    '-framework',
    'Sparkle',
    '-rpath',
    '@loader_path/../Frameworks',
    '-o',
    path.join(stage, 'app-update-sparkle.node'),
    path.join(root, 'native/sparkle/bridge.m'),
  ]);
}

async function prepare(archive: string | undefined) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') {
    throw new Error(
      'The Sparkle bridge must be built on macOS with arm64 Node',
    );
  }
  const local = path.join(root, '.local');
  await mkdir(local, { recursive: true });
  const working = await mkdtemp(path.join(local, 'sparkle-'));
  const stage = path.join(working, 'stage');
  const file = archive ?? path.join(working, asset);
  try {
    if (!archive) {
      await exec('/usr/bin/curl', [
        '--silent',
        '--show-error',
        '--fail',
        '--location',
        '--proto',
        '=https',
        '--proto-redir',
        '=https',
        '--max-time',
        '120',
        '--max-filesize',
        String(assetSize),
        '--output',
        file,
        assetUrl,
      ]);
    }
    await verifyArchive(file);
    await mkdir(stage);
    await exec('/usr/bin/tar', [
      '-xf',
      file,
      '-C',
      stage,
      './Sparkle.framework',
      './bin/generate_appcast',
      './bin/generate_keys',
      './bin/sign_update',
      './LICENSE',
    ]);
    await rename(
      path.join(stage, 'LICENSE'),
      path.join(stage, 'SPARKLE-LICENSE.txt'),
    );
    await compileBridge(stage);
    const output = path.join(local, 'sparkle');
    await rm(output, { recursive: true, force: true });
    await rename(stage, output);
  } finally {
    await rm(working, { recursive: true, force: true });
  }
}

const { values } = parseArgs({ options: { archive: { type: 'string' } } });
await prepare(values.archive);
