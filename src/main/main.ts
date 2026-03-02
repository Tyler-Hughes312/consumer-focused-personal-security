import { app, BrowserWindow, protocol } from 'electron';
import path from 'path';
import fs from 'fs';
import { registerIpcHandlers, setCurrentSecurityState } from './ipc';
import { loadSettings } from './store';
import * as connectionMonitor from './connectionMonitor';
import { applyEnforcement } from './https';

let mainWindow: BrowserWindow | null = null;

/** MIME types for renderer assets so ES modules load correctly (file:// often fails for type=module). */
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function getMimeType(filePath: string): string {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

/** Register app:// protocol to serve dist-renderer with correct MIME types (fixes white screen with loadFile + ES modules). */
function registerAppProtocol(rendererDir: string): void {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    // pathname is e.g. "/" or "/index.html" or "/assets/index-xxx.js"
    let requestPath = decodeURIComponent(url.pathname);
    if (requestPath.startsWith('/')) requestPath = requestPath.slice(1);
    if (!requestPath) requestPath = 'index.html';
    const resolved = path.resolve(rendererDir, path.normalize(requestPath));
    const relative = path.relative(rendererDir, resolved);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      return new Response('Forbidden', { status: 403 });
    }
    try {
      const body = fs.readFileSync(resolved);
      return new Response(body, {
        headers: { 'Content-Type': getMimeType(resolved) },
      });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') return new Response('Not Found', { status: 404 });
      throw err;
    }
  });
}

function createWindow(): void {
  const isDev = process.env.NODE_ENV !== 'production' || process.argv.includes('--dev');

  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  const sendToRenderer = (channel: string, ...args: unknown[]) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, ...args);
    }
  };

  (global as unknown as { sendSecurityEvent?: (c: string, ...a: unknown[]) => void }).sendSecurityEvent = (
    channel: string,
    ...args: unknown[]
  ) => {
    sendToRenderer('security:onEvent', channel, ...args);
  };

  mainWindow.on('closed', () => {
    (global as unknown as { sendSecurityEvent?: (c: string, ...a: unknown[]) => void }).sendSecurityEvent = undefined;
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadURL('app://./index.html');
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });
}

app.whenReady().then(() => {
  const isDev = process.env.NODE_ENV !== 'production' || process.argv.includes('--dev');
  if (!isDev) {
    const rendererDir = path.join(__dirname, '../../dist-renderer');
    registerAppProtocol(rendererDir);
  }

  const settings = loadSettings();
  setCurrentSecurityState({ httpsEnforced: settings.https.enforce });
  const sendToRenderer = (channel: string, ...args: unknown[]) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, ...args);
    }
  };
  registerIpcHandlers(sendToRenderer);
  applyEnforcement(settings, (type, payload) => sendToRenderer('security:onEvent', type, payload));
  createWindow();
  if (settings.connections.monitorEnabled) {
    connectionMonitor.startConnectionPolling();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
