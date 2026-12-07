import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { app, shell } from 'electron';
import type { AppUpdateSnapshot } from '../contracts/app-update';
import { errorCode } from '../local-files/metadata';
import type { AppUpdateDriver, AppUpdateListener } from './app-update-driver';
import {
  desktopReleaseDownload,
  DesktopReleaseError,
  findLatestDesktopRelease,
} from './app-update-releases';

const startupDelay = 4_000;
const retryInterval = 60 * 60 * 1000;
const checkInterval = 24 * retryInterval;
const maxTimerDelay = 2_147_483_647;

export class MacAppUpdates implements AppUpdateDriver {
  private readonly disabledFile: string;
  private snapshot: AppUpdateSnapshot = {
    platform: 'macos',
    automatic: false,
    status: 'idle',
    version: null,
  };
  private preference: Promise<void> | undefined;
  private savedPreference = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private pending:
    | {
        controller: AbortController;
        result: Promise<void>;
        background: boolean;
      }
    | undefined;
  private started = false;
  private stopped = false;
  private retryAt = 0;

  constructor(
    profile: string,
    private readonly currentVersion: string,
    private readonly openExternal: (url: string) => Promise<void>,
    private readonly notify: AppUpdateListener,
  ) {
    this.disabledFile = path.join(profile, 'app-updates.disabled');
  }

  read() {
    return this.snapshot;
  }

  private publish(change: Partial<AppUpdateSnapshot>) {
    if (this.stopped) return;
    this.snapshot = { ...this.snapshot, ...change };
    this.notify(this.snapshot);
  }

  private loadPreference() {
    this.preference ??= access(this.disabledFile).catch((error: unknown) => {
      if (errorCode(error) === 'ENOENT') this.publish({ automatic: true });
      else this.publish({ status: 'error' });
    });
    return this.preference;
  }

  start() {
    if (this.started || this.stopped) return;
    this.started = true;
    void this.loadPreference().then(() => {
      this.schedule(startupDelay);
    });
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.pending?.controller.abort();
  }

  setAutomatic(value: boolean) {
    const change = this.savedPreference.then(async () => {
      await this.loadPreference();
      if (this.stopped || this.snapshot.automatic === value) return;
      if (value) {
        await rm(this.disabledFile, { force: true });
      } else {
        await mkdir(path.dirname(this.disabledFile), { recursive: true });
        await writeFile(this.disabledFile, '', { flag: 'a', mode: 0o600 });
        if (this.pending?.background) this.pending.controller.abort();
      }
      this.publish({ automatic: value });
      this.schedule(startupDelay);
    });
    this.savedPreference = change.catch(() => undefined);
    return change;
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (!this.started || this.stopped || !this.snapshot.automatic) return;
    this.timer = setTimeout(
      () => {
        void this.checkRelease(true);
      },
      Math.min(maxTimerDelay, Math.max(delay, this.retryAt - Date.now())),
    );
    this.timer.unref();
  }

  check() {
    return this.checkRelease(false);
  }

  private async checkRelease(background: boolean) {
    if (!this.started || this.stopped) return;
    if (background && !this.snapshot.automatic) return;
    const pending = this.pending;
    if (pending) {
      if (!background) pending.background = false;
      await pending.result;
      if (!background && pending.controller.signal.aborted) {
        await this.checkRelease(false);
      }
      return;
    }
    if (Date.now() < this.retryAt) {
      this.publish({ status: 'error', version: null });
      this.schedule(retryInterval);
      return;
    }
    const controller = new AbortController();
    const result = this.findRelease(controller.signal).finally(() => {
      this.pending = undefined;
    });
    this.pending = { controller, result, background };
    await result;
  }

  private async findRelease(signal: AbortSignal) {
    const { status, version } = this.snapshot;
    this.publish({ status: 'checking', version: null });
    try {
      const release = await findLatestDesktopRelease(
        'macos',
        this.currentVersion,
        signal,
      );
      signal.throwIfAborted();
      this.retryAt = 0;
      this.publish({
        status: release ? 'available' : 'current',
        version: release?.version ?? null,
      });
      this.schedule(checkInterval);
    } catch (error) {
      if (signal.aborted) {
        this.publish({ status, version });
        return;
      }
      if (error instanceof DesktopReleaseError) {
        this.retryAt = Date.now() + error.retryAfterMs;
      }
      this.publish({ status: 'error', version: null });
      this.schedule(retryInterval);
    }
  }

  download() {
    return this.install();
  }

  async install() {
    const { status, version } = this.snapshot;
    if (this.stopped || status !== 'available' || version === null) return;
    await this.openExternal(desktopReleaseDownload('macos', version).href);
  }
}

export function createMacAppUpdateDriver(
  onChange: AppUpdateListener,
): AppUpdateDriver | null {
  if (process.arch !== 'arm64') return null;
  return new MacAppUpdates(
    app.getPath('userData'),
    app.getVersion(),
    (url) => shell.openExternal(url),
    onChange,
  );
}
