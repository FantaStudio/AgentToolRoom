import path from 'node:path';
import { app, BrowserWindow, ipcMain, session } from 'electron';
import {
  appInfoArguments,
  appInfoChannel,
  appInfoSchema,
} from '../contracts/app-info';
import { registerAppScheme, serveRendererAssets } from './app-protocol';
import { getRendererLocation } from './renderer-location';

let mainWindow: BrowserWindow | undefined;

app.setName('Agent Toolroom');
app.enableSandbox();
registerAppScheme();

async function openWindow(entry: string) {
  const window = new BrowserWindow({
    title: app.name,
    width: 1040,
    height: 720,
    minWidth: 400,
    minHeight: 430,
    backgroundColor: '#151918',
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

  ipcMain.handle(appInfoChannel, (event, ...args: unknown[]) => {
    const frame = event.senderFrame;
    if (
      event.sender !== mainWindow?.webContents ||
      frame === null ||
      frame !== event.sender.mainFrame ||
      frame.origin !== origin
    ) {
      throw new Error('Unauthorized application IPC sender');
    }

    appInfoArguments.parse(args);
    return appInfoSchema.parse({ version: app.getVersion() });
  });

  await openWindow(entry);
  app.on('activate', () => {
    if (!mainWindow) void openWindow(entry).catch(handleStartupFailure);
  });
}

function handleStartupFailure(error: unknown) {
  console.error('Agent Toolroom could not open its application window.', error);
  app.exit(1);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

void app.whenReady().then(start).catch(handleStartupFailure);
