import { app, BrowserWindow, session, shell } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isAllowedAppNavigation, isSafeExternalUrl } from './urlPolicy';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// Device-name prefixes Chromium's chooser may list. The renderer's requestDevice()
// filters already restrict the scan to Puffco devices; this is a second guard.
const PUFFCO_NAME = /^(peak|puff|proxy|pivot)/i;
const SCAN_TIMEOUT_MS = 15_000;

function installBluetoothChooser(win: BrowserWindow): void {
  // Electron has no built-in Bluetooth chooser UI. Chromium emits the device list
  // repeatedly while scanning; we pick the first Puffco it reports, or cancel
  // (callback('')) after a timeout so requestDevice() rejects instead of hanging.
  let pending: ((deviceId: string) => void) | null = null;
  let timer: NodeJS.Timeout | null = null;

  const settle = (deviceId: string): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    const cb = pending;
    pending = null;
    cb?.(deviceId);
  };

  win.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    if (!pending) {
      pending = callback;
      timer = setTimeout(() => settle(''), SCAN_TIMEOUT_MS);
    } else {
      pending = callback; // Chromium hands a fresh callback with each list update.
    }
    const match = devices.find((d) => PUFFCO_NAME.test(d.deviceName));
    if (match) settle(match.deviceId);
  });
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: '#05060a',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    vibrancy: 'under-window',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  installBluetoothChooser(win);
  win.once('ready-to-show', () => win.show());

  const indexPath = path.join(__dirname, '../dist/index.html');
  const appUrl = DEV_URL ?? pathToFileURL(indexPath).href;

  // Open allowlisted links in the default browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // The window may only ever show the app itself (dev origin, or the packaged file).
  const stayOnApp = (event: Electron.Event, url: string): void => {
    if (!isAllowedAppNavigation(url, appUrl)) event.preventDefault();
  };
  win.webContents.on('will-navigate', stayOnApp);
  win.webContents.on('will-redirect', stayOnApp);

  if (DEV_URL) {
    void win.loadURL(DEV_URL);
  } else {
    void win.loadFile(indexPath);
  }
}

app.whenReady().then(() => {
  if (!DEV_URL) {
    // Production CSP. Dev skips it because Vite injects an inline HMR preamble.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:",
          ],
        },
      });
    });
  }

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
