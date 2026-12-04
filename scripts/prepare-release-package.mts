import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';
import project from '../package.json' with { type: 'json' };

const target = process.argv[2];
if (target !== 'macos' && target !== 'windows')
  throw new Error('Choose a release platform: macos or windows.');

const publicKey = env.TOOLROOM_UPDATE_PUBLIC_KEY?.trim() ?? '';
const bytes = Buffer.from(publicKey, 'base64');
if (bytes.length !== 32 || bytes.toString('base64') !== publicKey)
  throw new Error(
    'TOOLROOM_UPDATE_PUBLIC_KEY must contain a raw 32-byte Ed25519 public key in base64.',
  );

const directory = path.resolve('.local/release');
const sparkle = '.local/sparkle';
const common = {
  ...project.build,
  electronDist: 'node_modules/electron/dist',
};
const withResources = (...resources: { from: string; to: string }[]) => [
  ...common.extraResources,
  ...resources,
];

await mkdir(directory, { recursive: true });

async function macConfiguration() {
  const framework = `${sparkle}/Sparkle.framework`;
  const addon = `${sparkle}/app-update-sparkle.node`;
  const license = `${sparkle}/SPARKLE-LICENSE.txt`;
  await Promise.all([access(framework), access(addon), access(license)]);
  return {
    ...common,
    publish: null,
    mac: {
      ...common.mac,
      artifactName: 'Agent-Toolroom-${version}-macos-arm64.${ext}',
      extraFiles: [{ from: framework, to: 'Frameworks/Sparkle.framework' }],
      extraResources: [
        { from: addon, to: 'app-update-sparkle.node' },
        { from: license, to: 'SPARKLE-LICENSE.txt' },
      ],
      extendInfo: {
        SUFeedURL:
          'https://raw.githubusercontent.com/FantaStudio/AgentToolRoom/updates/appcast.xml',
        SUPublicEDKey: publicKey,
        SUVerifyUpdateBeforeExtraction: true,
        SURequireSignedFeed: true,
        SUSignedFeedFailureExpirationInterval: 0,
        SUEnableAutomaticChecks: true,
        SUAllowsAutomaticUpdates: false,
      },
    },
  };
}

async function windowsConfiguration() {
  const keyFile = path.join(directory, 'app-update-public-key.txt');
  await writeFile(keyFile, `${publicKey}\n`, { mode: 0o644 });
  return {
    ...common,
    // The local config supplies the updater cache name. The in-app provider
    // supplies verified metadata and never reads an unsigned remote latest.yml.
    publish: {
      provider: 'generic',
      url: 'https://github.com/FantaStudio/AgentToolRoom/releases/',
    },
    extraResources: withResources({
      from: keyFile,
      to: 'app-update-public-key.txt',
    }),
    win: {
      icon: 'assets/agent-toolroom.png',
      artifactName: 'Agent-Toolroom-${version}-windows-x64.${ext}',
    },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowElevation: false,
      allowToChangeInstallationDirectory: true,
      packElevateHelper: false,
    },
  };
}

const config =
  target === 'macos' ? await macConfiguration() : await windowsConfiguration();
await writeFile(
  path.join(directory, `${target}.json`),
  `${JSON.stringify(config, null, 2)}\n`,
);
