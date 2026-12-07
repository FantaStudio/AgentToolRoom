import { existsSync } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { app, shell } from 'electron';
import { CancellationToken } from 'electron-updater';
import type { AppUpdateSnapshot } from '../contracts/app-update';
import { errorCode } from '../local-files/metadata';
import type { AppUpdateDriver } from './app-update-driver';
import {
  DesktopReleaseError,
  desktopReleaseDownload,
  desktopReleaseTimeout,
  findLatestDesktopRelease,
} from './app-update-releases';
import {
  createWindowsNsisUpdater,
  matchesVerifiedWindowsUpdate,
  signedWindowsProvider,
} from './app-update-windows-provider';
import {
  checkWindowsInstaller,
  readSignedWindowsUpdate,
  WindowsReleaseError,
  windowsInstallerUrl,
} from './app-update-windows-security';
import type { WindowsUpdateManifest } from './app-update-windows-security';

const startupDelay = 4_000;
const retryInterval = 60 * 60 * 1000;
const checkInterval = 24 * retryInterval;
const downloadTimeout = 15 * 60 * 1000;
const maxTimerDelay = 2_147_483_647;

async function automaticEnabled(disabledFile: string) {
  try {
    await access(disabledFile);
    return false;
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
    return true;
  }
}

class WindowsAppUpdates implements AppUpdateDriver {
  private readonly updater = createWindowsNsisUpdater();
  private loaded: Promise<void> | undefined;
  private saved = Promise.resolve();
  private snapshot: AppUpdateSnapshot = {
    platform: 'windows',
    automatic: false,
    status: 'idle',
    version: null,
  };
  private readonly disabledFile: string;
  private candidate: WindowsUpdateManifest | null = null;
  private installer: string | null = null;
  private timer: NodeJS.Timeout | undefined;
  private checking: AbortController | undefined;
  private downloading: CancellationToken | undefined;
  private installing = false;
  private readonly lifetime = new AbortController();
  private started = false;
  private retryAt = 0;

  constructor(
    private readonly keyFile: string | null,
    private readonly notify: (snapshot: AppUpdateSnapshot) => void,
  ) {
    this.disabledFile = path.join(
      app.getPath('userData'),
      'app-updates.disabled',
    );
    this.updater.on('error', () => {
      if (this.installing) {
        this.installing = false;
        this.installer = null;
        this.publish({ status: 'error' });
      }
    });
  }

  read() {
    return this.snapshot;
  }

  private loadPreference() {
    this.loaded ??= automaticEnabled(this.disabledFile)
      .then((automatic) => {
        this.publish({ automatic });
      })
      .catch(() => {
        this.publish({ status: 'error' });
      });
    return this.loaded;
  }

  private publish(change: Partial<AppUpdateSnapshot>) {
    if (this.lifetime.signal.aborted) return;
    this.snapshot = { ...this.snapshot, ...change };
    this.notify(this.snapshot);
  }

  start() {
    if (this.started) return;
    this.started = true;
    void this.loadPreference().then(() => {
      this.schedule(startupDelay);
    });
  }

  stop() {
    this.lifetime.abort();
    clearTimeout(this.timer);
    this.checking?.abort();
    this.downloading?.cancel();
  }

  setAutomatic(value: boolean) {
    const change = this.saved.then(async () => {
      await this.loadPreference();
      if (this.lifetime.signal.aborted || this.snapshot.automatic === value)
        return;
      if (value) {
        await rm(this.disabledFile, { force: true });
      } else {
        await mkdir(path.dirname(this.disabledFile), { recursive: true });
        await writeFile(this.disabledFile, '', { flag: 'a', mode: 0o600 });
      }
      this.publish({ automatic: value });
      this.schedule(startupDelay);
    });
    this.saved = change.catch(() => undefined);
    return change;
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (
      !this.started ||
      this.lifetime.signal.aborted ||
      !this.snapshot.automatic
    )
      return;
    this.timer = setTimeout(
      () => {
        void this.check();
      },
      Math.min(maxTimerDelay, Math.max(delay, this.retryAt - Date.now())),
    );
    this.timer.unref();
  }

  async check() {
    if (!this.started || this.lifetime.signal.aborted) return;
    if (
      this.checking ||
      this.downloading ||
      this.installing ||
      this.installer
    ) {
      this.schedule(checkInterval);
      return;
    }
    if (Date.now() < this.retryAt) {
      this.publish({ status: 'error', version: null });
      this.schedule(retryInterval);
      return;
    }
    const controller = new AbortController();
    this.checking = controller;
    this.candidate = null;
    this.publish({ status: 'checking', version: null });
    try {
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(desktopReleaseTimeout),
      ]);
      await this.discoverUpdate(signal);
      this.schedule(checkInterval);
    } catch (error) {
      if (error instanceof DesktopReleaseError)
        this.retryAt = Date.now() + error.retryAfterMs;
      this.publish({ status: 'error', version: null });
      this.schedule(retryInterval);
    } finally {
      this.checking = undefined;
    }
  }

  private async discoverUpdate(signal: AbortSignal) {
    const release = await findLatestDesktopRelease(
      'windows',
      app.getVersion(),
      signal,
    );
    signal.throwIfAborted();
    if (!release) {
      this.publish({ status: 'current' });
      return;
    }
    const update = await readSignedWindowsUpdate(release, this.keyFile, signal);
    signal.throwIfAborted();
    if (!update) {
      this.publish({ status: 'manual', version: release.version });
      return;
    }
    const url = windowsInstallerUrl(update);
    this.updater.setFeedURL({
      provider: 'custom',
      updateProvider: signedWindowsProvider(update, url),
    });
    const result = await this.updater.checkForUpdates();
    signal.throwIfAborted();
    if (!matchesVerifiedWindowsUpdate(result, update, url))
      throw new WindowsReleaseError();
    this.candidate = update;
    this.publish({ status: 'available', version: update.version });
  }

  async download() {
    const update = this.candidate;
    if (
      this.lifetime.signal.aborted ||
      this.snapshot.status !== 'available' ||
      !update
    )
      return;
    const token = new CancellationToken();
    this.downloading = token;
    const timeout = setTimeout(() => {
      token.cancel();
    }, downloadTimeout);
    timeout.unref();
    this.publish({ status: 'downloading' });
    try {
      const [installer, extraFile] = await this.updater.downloadUpdate(token);
      this.lifetime.signal.throwIfAborted();
      if (!installer || extraFile) throw new WindowsReleaseError();
      await checkWindowsInstaller(installer, update);
      this.lifetime.signal.throwIfAborted();
      this.installer = installer;
      this.publish({ status: 'ready' });
    } catch {
      this.publish({ status: 'error' });
    } finally {
      clearTimeout(timeout);
      this.downloading = undefined;
    }
  }

  async install() {
    if (this.lifetime.signal.aborted || this.installing) return;
    if (this.snapshot.status === 'manual' && this.snapshot.version) {
      await this.openManualRelease(this.snapshot.version);
      return;
    }
    const update = this.candidate;
    const installer = this.installer;
    if (!update || !installer) return;
    this.installing = true;
    try {
      // Recheck the cached bytes immediately before the explicit NSIS install.
      await checkWindowsInstaller(installer, update);
      this.lifetime.signal.throwIfAborted();
      this.updater.quitAndInstall();
    } catch {
      this.installing = false;
      this.installer = null;
      this.publish({ status: 'error' });
    }
  }

  private async openManualRelease(version: string) {
    this.installing = true;
    try {
      await shell.openExternal(desktopReleaseDownload('windows', version).href);
    } catch {
      this.publish({ status: 'error' });
    } finally {
      this.installing = false;
    }
  }
}

export function createWindowsAppUpdateDriver(
  onChange: (snapshot: AppUpdateSnapshot) => void,
): AppUpdateDriver | null {
  if (!app.isPackaged || process.platform !== 'win32' || process.arch !== 'x64')
    return null;
  const key = path.join(process.resourcesPath, 'app-update-public-key.txt');
  const signed =
    existsSync(key) &&
    existsSync(path.join(process.resourcesPath, 'app-update.yml'));
  return new WindowsAppUpdates(signed ? key : null, onChange);
}
