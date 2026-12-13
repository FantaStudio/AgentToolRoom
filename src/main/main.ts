import { access, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, screen, session } from 'electron';
import type { IpcMainInvokeEvent, OpenDialogOptions } from 'electron';
import {
  markSkillArguments,
  openSkillSourceArguments,
  skillChannels,
} from '../contracts/skill-management';
import type { SkillUpdateReport } from '../contracts/skill-management';
import {
  copySkillArguments,
  skillActionChannels,
  updateSkillArguments,
} from '../contracts/skill-actions';
import {
  getSkillAutoUpdateArguments,
  setSkillAutoUpdateArguments,
  skillAutoChannels,
} from '../contracts/skill-auto';
import {
  appInfoArguments,
  appInfoChannel,
  appInfoSchema,
  catalogueGuideChannels,
} from '../contracts/app-info';
import { appUpdateChannels } from '../contracts/app-update';
import {
  launchAtLoginChannels,
  setLaunchAtLoginArguments,
} from '../contracts/launch-at-login';
import {
  catalogueArguments,
  catalogueChannels,
  chooseSourceArguments,
  openFileArguments,
  removeSourceArguments,
  trashSkillsArguments,
} from '../contracts/catalogue';
import { registerAppScheme, serveRendererAssets } from './app-protocol';
import { registerAppUpdateIpc } from './app-update-ipc';
import { toolroomMcpFlag } from './agent-integration-context';
import {
  registerAgentIntegrationIpc,
  startMcpMode,
} from './agent-integration-runtime';
import { CatalogueFiles } from './catalogue-files';
import { CatalogueService } from './catalogue-service';
import { DesktopPreferenceStore } from './desktop-preferences';
import { registerDesktopPreferencesIpc } from './desktop-preferences-ipc';
import { readLaunchAtLogin, setLaunchAtLogin } from './launch-at-login';
import { skillCatalogueCacheFile } from './marketplace-catalogue-cache';
import { SkillCatalogueUpdater } from './marketplace-catalogue-updater';
import { registerMarketplaceIpc } from './marketplace-ipc';
import { MarketplaceService } from './marketplace-service';
import { SkillActions } from './skill-actions';
import { SkillAutoStore } from './skill-auto-store';
import { SkillAutoUpdates } from './skill-auto-updates';
import { checkSkillUpdates } from './skill-updates';
import { getRendererLocation } from './renderer-location';

let mainWindow: BrowserWindow | undefined;

async function openWindow(entry: string) {
  const window = new BrowserWindow({
    title: app.name,
    ...screen.getPrimaryDisplay().workArea,
    minWidth: 400,
    minHeight: 430,
    backgroundColor: '#f7f6f2',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
    },
  });

  mainWindow = window;
  window.on('closed', () => {
    mainWindow = undefined;
  });
  window.once('ready-to-show', () => {
    window.show();
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  window.webContents.on('will-frame-navigate', (event) => {
    event.preventDefault();
  });

  try {
    await window.loadURL(entry);
  } catch (error) {
    if (!window.isDestroyed()) window.destroy();
    throw error;
  }
}

async function start() {
  const { entry, origin } = getRendererLocation(
    app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL,
  );

  serveRendererAssets(path.join(__dirname, '../renderer'));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_, __, callback) => {
    callback(false);
  });

  const preferences = new DesktopPreferenceStore(
    path.join(app.getPath('userData'), 'desktop-preferences.json'),
  );
  await preferences.beginSession().catch(() => undefined);
  const startBackgroundTasks = registerIpc(origin, preferences);
  await openWindow(entry);
  startBackgroundTasks();
  function activate() {
    if (!mainWindow) {
      void openWindow(entry).catch(handleStartupFailure);
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
  app.on('activate', activate);
  app.on('second-instance', activate);
}

function registerIpc(origin: string, preferences: DesktopPreferenceStore) {
  const userData = app.getPath('userData');
  const catalogueFile = skillCatalogueCacheFile(userData);
  const catalogueUpdates = new SkillCatalogueUpdater(catalogueFile);
  const home = homedir();
  const catalogue = new CatalogueService(
    home,
    path.join(userData, 'toolroom-catalogue.sqlite'),
  );
  const files = new CatalogueFiles(catalogue, home);
  async function usesEnglish() {
    const snapshot = await preferences.read().catch(() => null);
    return snapshot?.locale === 'en';
  }
  function notifyCatalogueChanged() {
    const contents = mainWindow?.webContents;
    if (contents && !contents.isDestroyed())
      contents.send(skillAutoChannels.changed);
  }
  function notifySkillAutoOverviewChanged() {
    const contents = mainWindow?.webContents;
    if (contents && !contents.isDestroyed())
      contents.send(skillAutoChannels.overviewChanged);
  }
  const automation = new SkillAutoUpdates(
    catalogue,
    files,
    new SkillAutoStore(path.join(userData, 'skill-auto-update.json')),
    home,
    notifyCatalogueChanged,
    notifySkillAutoOverviewChanged,
  );
  const marketplace = new MarketplaceService(
    catalogue,
    files,
    automation,
    home,
    notifyCatalogueChanged,
    catalogueFile,
  );
  const skills = new SkillActions(
    catalogue,
    files,
    home,
    async (entry) => {
      const window = mainWindow;
      if (!window) return false;
      const english = await usesEnglish();
      const explanation = english
        ? 'The previous folder will be backed up. Editors that use this file will receive the update.'
        : 'Предыдущая версия папки сохранится в резервной копии. Редакторы, которые используют этот файл, получат обновление.';
      const { response } = await dialog.showMessageBox(window, {
        type: 'question',
        message: english ? `Update ${entry.name}?` : `Обновить ${entry.name}?`,
        detail: `${entry.sourcePath}\n\n${explanation}`,
        buttons: english ? ['Cancel', 'Update'] : ['Отмена', 'Обновить'],
        defaultId: 0,
        cancelId: 0,
      });
      return response === 1;
    },
    automation,
  );
  void automation.start();
  let drainingFileChanges = false;
  app.on('before-quit', (event) => {
    const pending = [
      automation.stop(),
      marketplace.stop(),
      catalogueUpdates.stop(),
    ].filter((operation) => operation !== null && operation !== undefined);
    if (pending.length === 0) return;
    event.preventDefault();
    if (drainingFileChanges) return;
    drainingFileChanges = true;
    void Promise.allSettled(pending).then(() => {
      app.quit();
    });
  });
  const guideDismissal = path.join(userData, 'catalogue-guide-dismissed-v2');
  let choosingPath = false;
  let checkingSkills: Promise<SkillUpdateReport> | null = null;

  async function choosePath(options: OpenDialogOptions) {
    const window = mainWindow;
    if (choosingPath || !window) return null;
    choosingPath = true;
    try {
      const result = await dialog.showOpenDialog(window, options);
      return result.canceled ? null : (result.filePaths[0] ?? null);
    } finally {
      choosingPath = false;
    }
  }

  function authorize(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    if (
      event.sender !== mainWindow?.webContents ||
      frame === null ||
      frame !== event.sender.mainFrame ||
      frame.origin !== origin
    ) {
      throw new Error('Unauthorized application IPC sender');
    }
  }
  registerMarketplaceIpc(marketplace, authorize);
  registerAgentIntegrationIpc(authorize);
  registerDesktopPreferencesIpc(authorize, preferences);
  const startAppUpdates = registerAppUpdateIpc(authorize, (snapshot) => {
    const contents = mainWindow?.webContents;
    if (contents && !contents.isDestroyed())
      contents.send(appUpdateChannels.changed, snapshot);
  });

  ipcMain.handle(appInfoChannel, (event, ...args: unknown[]) => {
    authorize(event);
    appInfoArguments.parse(args);
    return appInfoSchema.parse({ version: app.getVersion() });
  });
  ipcMain.handle(launchAtLoginChannels.read, (event, ...args: unknown[]) => {
    authorize(event);
    appInfoArguments.parse(args);
    return readLaunchAtLogin();
  });
  ipcMain.handle(launchAtLoginChannels.set, (event, ...args: unknown[]) => {
    authorize(event);
    const [enabled] = setLaunchAtLoginArguments.parse(args);
    return setLaunchAtLogin(enabled);
  });
  ipcMain.handle(
    catalogueGuideChannels.read,
    async (event, ...args: unknown[]) => {
      authorize(event);
      appInfoArguments.parse(args);
      try {
        await access(guideDismissal);
        return false;
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 'ENOENT'
        )
          return true;
        throw new Error('CATALOGUE_GUIDE_UNAVAILABLE', { cause: error });
      }
    },
  );
  ipcMain.handle(
    catalogueGuideChannels.dismiss,
    async (event, ...args: unknown[]) => {
      authorize(event);
      appInfoArguments.parse(args);
      await mkdir(guideDismissal, { recursive: true });
      return true;
    },
  );
  ipcMain.handle(catalogueChannels.read, (event, ...args: unknown[]) => {
    authorize(event);
    catalogueArguments.parse(args);
    return catalogue.read();
  });
  ipcMain.handle(catalogueChannels.refresh, (event, ...args: unknown[]) => {
    authorize(event);
    catalogueArguments.parse(args);
    return catalogue.read(true);
  });
  ipcMain.handle(catalogueChannels.openFile, (event, ...args: unknown[]) => {
    authorize(event);
    const [reference] = openFileArguments.parse(args);
    return files.open(reference);
  });
  ipcMain.handle(catalogueChannels.trashSkills, (event, ...args: unknown[]) => {
    authorize(event);
    const [references] = trashSkillsArguments.parse(args);
    return files.trashSkills(references);
  });
  ipcMain.handle(skillChannels.check, (event, ...args: unknown[]) => {
    authorize(event);
    catalogueArguments.parse(args);
    checkingSkills ??= catalogue
      .read(true)
      .then(({ entries }) => checkSkillUpdates(entries))
      .finally(() => {
        checkingSkills = null;
      });
    return checkingSkills;
  });
  ipcMain.handle(skillActionChannels.copy, (event, ...args: unknown[]) => {
    authorize(event);
    const [reference, target] = copySkillArguments.parse(args);
    return skills.copy(reference, target);
  });
  ipcMain.handle(skillActionChannels.update, (event, ...args: unknown[]) => {
    authorize(event);
    const [reference] = updateSkillArguments.parse(args);
    return skills.update(reference);
  });
  ipcMain.handle(skillAutoChannels.get, (event, ...args: unknown[]) => {
    authorize(event);
    const [id] = getSkillAutoUpdateArguments.parse(args);
    return automation.status(id);
  });
  ipcMain.handle(skillAutoChannels.list, (event, ...args: unknown[]) => {
    authorize(event);
    catalogueArguments.parse(args);
    return automation.list();
  });
  ipcMain.handle(skillAutoChannels.set, (event, ...args: unknown[]) => {
    authorize(event);
    const [action] = setSkillAutoUpdateArguments.parse(args);
    return automation.set(action);
  });
  ipcMain.handle(skillAutoChannels.overview, (event, ...args: unknown[]) => {
    authorize(event);
    catalogueArguments.parse(args);
    return automation.overview();
  });
  ipcMain.handle(skillChannels.mark, (event, ...args: unknown[]) => {
    authorize(event);
    const [id, own] = markSkillArguments.parse(args);
    return catalogue.markSkill(id, own);
  });
  ipcMain.handle(skillChannels.openSource, (event, ...args: unknown[]) => {
    authorize(event);
    const [id] = openSkillSourceArguments.parse(args);
    return files.openSkillSource(id);
  });
  ipcMain.handle(
    catalogueChannels.attachProject,
    async (event, ...args: unknown[]) => {
      authorize(event);
      catalogueArguments.parse(args);
      const english = await usesEnglish();
      const root = await choosePath({
        title: english ? 'Attach project folder' : 'Подключить папку проекта',
        properties: ['openDirectory'],
        buttonLabel: english ? 'Attach' : 'Подключить',
      });
      return root
        ? catalogue.mutate({ type: 'attach-project', path: root })
        : null;
    },
  );
  ipcMain.handle(
    catalogueChannels.chooseSource,
    async (event, ...args: unknown[]) => {
      authorize(event);
      const [source] = chooseSourceArguments.parse(args);
      const directory = source.kind === 'directory';
      const english = await usesEnglish();
      const directoryTitle = english
        ? 'Choose a source folder'
        : 'Выбрать папку источника';
      const fileTitle = english
        ? 'Choose a configuration file'
        : 'Выбрать файл настроек';
      const selected = await choosePath({
        title: directory ? directoryTitle : fileTitle,
        properties: [
          directory ? 'openDirectory' : 'openFile',
          'showHiddenFiles',
        ],
        buttonLabel: english ? 'Attach' : 'Подключить',
      });
      return selected
        ? catalogue.mutate({ type: 'add-source', ...source, path: selected })
        : null;
    },
  );
  ipcMain.handle(
    catalogueChannels.removeSource,
    (event, ...args: unknown[]) => {
      authorize(event);
      const [id] = removeSourceArguments.parse(args);
      return catalogue.mutate({ type: 'remove-source', id });
    },
  );
  return () => {
    catalogueUpdates.start();
    startAppUpdates();
  };
}

function handleStartupFailure(error: unknown) {
  console.error('Agent Toolroom could not open its application window.', error);
  app.exit(1);
}

function launchDesktop() {
  app.enableSandbox();
  registerAppScheme();
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  if (app.requestSingleInstanceLock()) {
    void app.whenReady().then(start).catch(handleStartupFailure);
  } else app.quit();
}

app.setName('Agent Toolroom');
if (app.commandLine.hasSwitch(toolroomMcpFlag)) {
  void startMcpMode().catch(() => {
    process.stderr.write('Agent Toolroom could not start its MCP server.\n');
    app.exit(1);
  });
} else launchDesktop();
