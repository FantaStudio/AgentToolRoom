import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';
import project from '../package.json' with { type: 'json' };

const directory = path.resolve('.local/release');
await mkdir(directory, { recursive: true });
const extraResources = [...project.build.extraResources];
const publicKey = env.TOOLROOM_UPDATE_PUBLIC_KEY?.trim();
if (publicKey) {
  const bytes = Buffer.from(publicKey, 'base64');
  if (bytes.length !== 32 || bytes.toString('base64') !== publicKey) {
    throw new Error(
      'TOOLROOM_UPDATE_PUBLIC_KEY must contain a raw 32-byte Ed25519 public key in base64.',
    );
  }
  const keyFile = path.join(directory, 'app-update-public-key.txt');
  await writeFile(keyFile, `${publicKey}\n`, { mode: 0o644 });
  extraResources.push({ from: keyFile, to: 'app-update-public-key.txt' });
}

const config = {
  ...project.build,
  electronDist: 'node_modules/electron/dist',
  // The local config supplies the updater cache name. The in-app provider
  // supplies verified metadata and never reads an unsigned remote latest.yml.
  publish: {
    provider: 'generic',
    url: 'https://github.com/FantaStudio/AgentToolRoom/releases/',
  },
  extraResources,
  win: {
    icon: 'assets/agent-toolroom.png',
    artifactName: 'Agent-Toolroom-${version}-windows-x64.${ext}',
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    packElevateHelper: false,
  },
};

await writeFile(
  path.join(directory, 'windows.json'),
  `${JSON.stringify(config, null, 2)}\n`,
);
