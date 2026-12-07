import { app, ipcMain, shell } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import {
  appUpdateArguments,
  appUpdateAutomaticArguments,
  appUpdateChannels,
  appUpdateSnapshotSchema,
} from '../contracts/app-update';
import type { AppUpdateSnapshot } from '../contracts/app-update';
import type { AppUpdateDriver, AppUpdateListener } from './app-update-driver';
import { createMacAppUpdateDriver } from './app-update-macos';
import { desktopReleasePage } from './app-update-releases';
import { createWindowsAppUpdateDriver } from './app-update-windows';

const unavailable: AppUpdateSnapshot = {
  platform: 'unsupported',
  automatic: false,
  status: 'idle',
  version: null,
};

function createDriver(notify: AppUpdateListener) {
  if (!app.isPackaged) return null;
  if (process.platform === 'darwin') return createMacAppUpdateDriver(notify);
  if (process.platform === 'win32') return createWindowsAppUpdateDriver(notify);
  return null;
}

export function registerAppUpdateIpc(
  authorize: (event: IpcMainInvokeEvent) => void,
  notify: AppUpdateListener,
) {
  const driver = createDriver((snapshot) => {
    notify(appUpdateSnapshotSchema.parse(snapshot));
  });
  const read = () =>
    appUpdateSnapshotSchema.parse(driver?.read() ?? unavailable);

  function registerCommand(
    channel: string,
    action: (updater: AppUpdateDriver) => Promise<void>,
  ) {
    ipcMain.handle(channel, async (event, ...args: unknown[]) => {
      authorize(event);
      appUpdateArguments.parse(args);
      if (driver) await action(driver);
      return read();
    });
  }

  ipcMain.handle(appUpdateChannels.read, (event, ...args: unknown[]) => {
    authorize(event);
    appUpdateArguments.parse(args);
    return read();
  });
  ipcMain.handle(
    appUpdateChannels.setAutomatic,
    async (event, ...args: unknown[]) => {
      authorize(event);
      const [value] = appUpdateAutomaticArguments.parse(args);
      await driver?.setAutomatic(value);
      return read();
    },
  );
  registerCommand(appUpdateChannels.check, (updater) => updater.check());
  registerCommand(appUpdateChannels.download, (updater) => updater.download());
  registerCommand(appUpdateChannels.install, (updater) => updater.install());
  registerCommand(appUpdateChannels.openRelease, async (updater) => {
    const { status, version } = updater.read();
    if (version && (status === 'available' || status === 'manual'))
      await shell.openExternal(desktopReleasePage(version).href);
  });
  app.once('will-quit', () => driver?.stop());
  return () => driver?.start();
}
