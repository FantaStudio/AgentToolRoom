import { execFile } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { constants } from 'node:fs';
import { link, mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';

const execute = promisify(execFile);
const maximumInstallerBytes = 512 * 1024 * 1024;
const maximumArchiveBytes = 2 * 1024 * 1024 * 1024 - 1;
const checksumName = 'SHA256SUMS.txt';
const usage = [
  'Usage: node scripts/create-release-metadata.mts',
  '  --dir <staging-directory> --sparkle-bin <Sparkle-bin-directory>',
  '  --account <Keychain-account> --version <X.Y.Z>',
  '  --public-key <base64-Ed25519-public-key-used-in-the-builds>',
].join('\n');

function decodeBase64(value: string, length: number) {
  const raw = Buffer.from(value, 'base64');
  if (raw.length !== length || raw.toString('base64') !== value) {
    throw new Error(
      'Expected canonical base64 for the Ed25519 key or signature',
    );
  }
  return raw;
}

async function hashArtifact(file: string, limit: number) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const before = await handle.stat();
    if (!before.isFile() || before.size <= 0 || before.size > limit) {
      throw new Error(`Invalid release artifact: ${path.basename(file)}`);
    }
    const sha256 = createHash('sha256');
    const sha512 = createHash('sha512');
    let remaining = before.size;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      if (!Buffer.isBuffer(chunk) || chunk.length > remaining) {
        throw new Error(
          `Artifact changed while reading: ${path.basename(file)}`,
        );
      }
      remaining -= chunk.length;
      sha256.update(chunk);
      sha512.update(chunk);
    }
    const after = await handle.stat();
    if (
      remaining !== 0 ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs
    ) {
      throw new Error(`Artifact changed while reading: ${path.basename(file)}`);
    }
    return {
      size: before.size,
      sha256: sha256.digest('hex'),
      sha512: sha512.digest('base64'),
    };
  } finally {
    await handle.close();
  }
}

async function signManifest(
  signer: string,
  account: string,
  file: string,
  payload: Buffer,
  publicKey: Buffer,
) {
  const { stdout } = await execute(signer, ['--account', account, '-p', file], {
    maxBuffer: 4096,
  }).catch(() => {
    throw new Error('Sparkle could not sign the Windows update metadata');
  });
  const signature = stdout.trim();
  const key = createPublicKey({
    key: Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      publicKey,
    ]),
    format: 'der',
    type: 'spki',
  });
  if (!verify(null, payload, key, decodeBase64(signature, 64))) {
    throw new Error(
      'The signature does not match the public key in the builds',
    );
  }
  return signature;
}

async function publishFiles(
  stage: string,
  dir: string,
  names: readonly string[],
) {
  const linked = await Promise.allSettled(
    names.map(async (name) => {
      const destination = path.join(dir, name);
      await link(path.join(stage, name), destination);
      return destination;
    }),
  );
  if (linked.every(({ status }) => status === 'fulfilled')) return;
  await Promise.all(
    linked.flatMap((result) =>
      result.status === 'fulfilled' ? [rm(result.value, { force: true })] : [],
    ),
  );
  throw new Error(
    'Could not write metadata. Use a staging directory without existing sidecars or checksums.',
  );
}

async function createMetadata(
  dir: string,
  signer: string,
  account: string,
  version: string,
  publicKey: Buffer,
) {
  const stem = `Agent-Toolroom-${version}`;
  const archive = `${stem}-macos-arm64.zip`;
  const installer = `${stem}-windows-x64.exe`;
  const manifest = `${stem}-windows-x64.update.json`;
  const signature = `${manifest}.sig`;
  const [mac, windows] = await Promise.all([
    hashArtifact(path.join(dir, archive), maximumArchiveBytes),
    hashArtifact(path.join(dir, installer), maximumInstallerBytes),
  ]);
  const bytes = Buffer.from(
    `${JSON.stringify({
      format: 'agent-toolroom-nsis-x64-v1',
      version,
      file: installer,
      sha512: windows.sha512,
      size: windows.size,
    })}\n`,
  );
  const stage = await mkdtemp(path.join(dir, '.release-metadata-'));
  try {
    const unsigned = path.join(stage, manifest);
    await writeFile(unsigned, bytes, { flag: 'wx' });
    const signed = await signManifest(
      signer,
      account,
      unsigned,
      bytes,
      publicKey,
    );
    await writeFile(path.join(stage, signature), signed, { flag: 'wx' });
    await writeFile(
      path.join(stage, checksumName),
      `${mac.sha256}  ${archive}\n${windows.sha256}  ${installer}\n`,
      { flag: 'wx' },
    );
    await publishFiles(stage, dir, [manifest, signature, checksumName]);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean', short: 'h' },
      dir: { type: 'string' },
      'sparkle-bin': { type: 'string' },
      account: { type: 'string' },
      version: { type: 'string' },
      'public-key': { type: 'string' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const {
    dir,
    'sparkle-bin': bin,
    account,
    version,
    'public-key': publicKey,
  } = values;
  if (!dir || !bin || !account || !version || !publicKey)
    throw new Error(usage);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(account)) {
    throw new Error('Invalid Sparkle Keychain account label');
  }
  if (!/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/u.test(version)) {
    throw new Error('Version must be numeric X.Y.Z without a v prefix');
  }
  await createMetadata(
    path.resolve(dir),
    path.resolve(bin, 'sign_update'),
    account,
    version,
    decodeBase64(publicKey, 32),
  );
  console.log(
    `Verified and staged Windows update metadata and checksums for ${version}.`,
  );
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'Release metadata failed',
  );
  process.exitCode = 1;
}
