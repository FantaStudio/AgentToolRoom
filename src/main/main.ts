import { homedir } from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, screen, session } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import {
  appInfoArguments,
  appInfoChannel,
  appInfoSchema,
} from '../contracts/app-info';
import { catalogueArguments, catalogueChannels } from '../contracts/catalogue';
import { registerAppScheme, serveRendererAssets } from './app-protocol';
import { CatalogueService } from './catalogue-service';
import { getRendererLocation } from './renderer-location';

let mainWindow: BrowserWindow | undefined;

app.setName('Agent Toolroom');
app.enableSandbox();
registerAppScheme();

async function openWindow(entry: string) {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const window = new BrowserWindow({
    title: app.name,
    width,
    height: Math.min(height, 720),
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

  registerIpc(origin);
  await openWindow(entry);
  app.on('activate', () => {
    if (!mainWindow) void openWindow(entry).catch(handleStartupFailure);
  });
}

function registerIpc(origin: string) {
  const catalogue = new CatalogueService(
    homedir(),
    path.join(app.getPath('userData'), 'toolroom-catalogue.sqlite'),
  );
  let choosingFolder = false;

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

  ipcMain.handle(appInfoChannel, (event, ...args: unknown[]) => {
    authorize(event);
    appInfoArguments.parse(args);
    return appInfoSchema.parse({ version: app.getVersion() });
  });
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
  ipcMain.handle(
    catalogueChannels.attachProject,
    async (event, ...args: unknown[]) => {
      authorize(event);
      catalogueArguments.parse(args);
      if (choosingFolder || !mainWindow) return null;
      choosingFolder = true;
      try {
        const result = await dialog.showOpenDialog(mainWindow, {
          title: 'Подключить папку проекта',
          properties: ['openDirectory'],
          buttonLabel: 'Подключить',
        });
        const root = result.filePaths[0];
        return !result.canceled && root ? await catalogue.attach(root) : null;
      } finally {
        choosingFolder = false;
      }
    },
  );
}

function handleStartupFailure(error: unknown) {
  console.error('Agent Toolroom could not open its application window.', error);
  app.exit(1);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

void app.whenReady().then(start).catch(handleStartupFailure);
