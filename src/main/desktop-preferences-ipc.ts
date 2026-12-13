import { ipcMain, shell } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { appInfoArguments } from '../contracts/app-info';
import {
  desktopLocaleArguments,
  desktopPreferencesChannels,
  projectSupportArguments,
} from '../contracts/desktop-preferences';
import type { DesktopPreferenceStore } from './desktop-preferences';

const supportUrls = {
  repository: 'https://github.com/FantaStudio/AgentToolRoom',
  author: 'https://github.com/FantaStudio',
};

export function registerDesktopPreferencesIpc(
  authorize: (event: IpcMainInvokeEvent) => void,
  preferences: DesktopPreferenceStore,
) {
  ipcMain.handle(
    desktopPreferencesChannels.read,
    (event, ...args: unknown[]) => {
      authorize(event);
      appInfoArguments.parse(args);
      return preferences.read();
    },
  );
  ipcMain.handle(
    desktopPreferencesChannels.setLocale,
    async (event, ...args: unknown[]) => {
      authorize(event);
      const [locale] = desktopLocaleArguments.parse(args);
      await preferences.setLocale(locale);
      return preferences.read();
    },
  );
  ipcMain.handle(
    desktopPreferencesChannels.dismissSupport,
    async (event, ...args: unknown[]) => {
      authorize(event);
      appInfoArguments.parse(args);
      await preferences.dismissSupport();
      return preferences.read();
    },
  );
  ipcMain.handle(
    desktopPreferencesChannels.openSupport,
    async (event, ...args: unknown[]) => {
      authorize(event);
      const [target] = projectSupportArguments.parse(args);
      await shell.openExternal(supportUrls[target]);
      return true;
    },
  );
}
