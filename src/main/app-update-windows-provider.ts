import { NoOpLogger, NsisUpdater, Provider } from 'electron-updater';
import type {
  UpdateCheckResult,
  UpdateFileInfo,
  UpdateInfo,
} from 'electron-updater';
import type { ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider';
import type { WindowsUpdateManifest } from './app-update-windows-security';

export function createWindowsNsisUpdater() {
  const updater = new NsisUpdater();
  updater.logger = new NoOpLogger();
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowDowngrade = false;
  updater.disableWebInstaller = true;
  updater.disableDifferentialDownload = true;
  return updater;
}

export function signedWindowsProvider(
  manifest: WindowsUpdateManifest,
  url: URL,
) {
  const info: UpdateFileInfo = {
    url: url.href,
    sha512: manifest.sha512,
    size: manifest.size,
  };
  return class extends Provider<UpdateInfo> {
    constructor(
      _options: unknown,
      _updater: unknown,
      runtime: ProviderRuntimeOptions,
    ) {
      super(runtime);
    }

    getLatestVersion() {
      return Promise.resolve({
        version: manifest.version,
        files: [info],
        path: url.href,
        sha512: manifest.sha512,
        releaseDate: '',
      });
    }

    resolveFiles() {
      return [{ url, info }];
    }
  };
}

export function matchesVerifiedWindowsUpdate(
  result: UpdateCheckResult | null,
  manifest: WindowsUpdateManifest,
  url: URL,
) {
  const update = result?.updateInfo;
  const [file] = update?.files ?? [];
  return (
    result?.isUpdateAvailable === true &&
    update?.version === manifest.version &&
    update.files.length === 1 &&
    file?.url === url.href &&
    file.sha512 === manifest.sha512 &&
    file.size === manifest.size
  );
}
