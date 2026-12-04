import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { app } from 'electron';
import * as z from 'zod/mini';
import {
  createWindowsNsisUpdater,
  matchesVerifiedWindowsUpdate,
  signedWindowsProvider,
} from '../../src/main/app-update-windows-provider';
import {
  checkWindowsInstaller,
  verifyWindowsUpdate,
} from '../../src/main/app-update-windows-security';

const fixtureSchema = z.strictObject({
  config: z.string(),
  installer: z.string(),
  version: z.string(),
});

async function exerciseUpdate() {
  const fixturePath = process.argv[2];
  if (!fixturePath) throw new Error('Missing native updater fixture.');
  const fixture = fixtureSchema.parse(
    JSON.parse(await readFile(fixturePath, 'utf8')),
  );
  const bytes = await readFile(fixture.installer);
  const file = `Agent-Toolroom-${fixture.version}-windows-x64.exe`;
  const metadata = Buffer.from(
    JSON.stringify({
      format: 'agent-toolroom-nsis-x64-v1',
      version: fixture.version,
      file,
      sha512: createHash('sha512').update(bytes).digest('base64'),
      size: bytes.length,
    }),
  );
  const key = generateKeyPairSync('ed25519');
  const signature = Buffer.from(
    sign(null, metadata, key.privateKey).toString('base64'),
  );
  assert.throws(() =>
    verifyWindowsUpdate(
      Buffer.concat([metadata, Buffer.from(' ')]),
      signature,
      key.publicKey,
      fixture.version,
    ),
  );
  const manifest = verifyWindowsUpdate(
    metadata,
    signature,
    key.publicKey,
    fixture.version,
  );
  let serveTampered = true;
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== `/${file}`) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Length': bytes.length,
      'Content-Type': 'application/octet-stream',
    });
    if (serveTampered) {
      response.write(Buffer.from([(bytes[0] ?? 0) ^ 1]));
      response.end(bytes.subarray(1));
    } else {
      response.end(bytes);
    }
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert(address && typeof address !== 'string');
    const url = new URL(`http://127.0.0.1:${String(address.port)}/${file}`);
    const updater = createWindowsNsisUpdater();
    updater.forceDevUpdateConfig = true;
    updater.updateConfigPath = fixture.config;
    updater.on('error', () => undefined);
    updater.setFeedURL({
      provider: 'custom',
      updateProvider: signedWindowsProvider(manifest, url),
    });
    const check = await updater.checkForUpdates();
    assert(matchesVerifiedWindowsUpdate(check, manifest, url));
    await assert.rejects(() => updater.downloadUpdate(), /checksum mismatch/u);
    serveTampered = false;
    const [downloaded, extraFile] = await updater.downloadUpdate();
    assert(downloaded && !extraFile);
    await checkWindowsInstaller(downloaded, manifest);
    updater.once('error', () => {
      app.exit(1);
    });
    updater.quitAndInstall(true, false);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

void app
  .whenReady()
  .then(exerciseUpdate)
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'Native update fixture failed.',
    );
    app.exit(1);
  });
