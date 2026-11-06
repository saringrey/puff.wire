import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, Menu, nativeImage, net, powerMonitor, session, shell, Tray } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { installFirmwareUpdater } from './firmwareUpdater';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// Device-name prefixes Chromium's chooser may list. The renderer's requestDevice()
// filters already restrict the scan to Puffco devices; this is a second guard.
const PUFFCO_NAME = /^(peak|puff|proxy|pivot)/i;
const SCAN_TIMEOUT_MS = 15_000;

const HOTKEYS = {
  heat: 'CommandOrControl+Alt+H',
  boost: 'CommandOrControl+Alt+B',
  swab: 'CommandOrControl+Alt+S',
} as const;
type HotkeyAction = keyof typeof HOTKEYS;

// Renamed from "Peak Desktop", then "greyWIRE": keep using the oldest data folder that exists so saved
// settings, presets and the finished setup carry over.
for (const name of ['Peak Desktop', 'greyWIRE']) {
  const old = path.join(app.getPath('appData'), name);
  if (fs.existsSync(old)) {
    app.setPath('userData', old);
    break;
  }
}

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let wss: WebSocketServer | null = null;

interface TrayState {
  title: string;
  status: string;
  profiles: Array<{ slot: number; name: string; active: boolean }>;
  canStop: boolean;
}

function installBluetoothChooser(w: BrowserWindow): void {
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

  w.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault();
    if (!pending) timer = setTimeout(() => settle(''), SCAN_TIMEOUT_MS);
    pending = callback; // Chromium hands a fresh callback with each list update.
    const match = devices.find((d) => PUFFCO_NAME.test(d.deviceName));
    if (match) settle(match.deviceId);
  });
}

/** getDisplayMedia() in the renderer: main screen, plus Mac system audio when asked (macOS 13+). */
function installDisplayMedia(): void {
  session.defaultSession.setDisplayMediaRequestHandler(
    (request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          const screen = sources[0];
          if (!screen) return callback({});
          callback(request.audioRequested ? { video: screen, audio: 'loopback' } : { video: screen });
        })
        .catch(() => callback({}));
    },
    { useSystemPicker: false },
  );
}

function send(channel: string, payload: unknown): void {
  win?.webContents.send(channel, payload);
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    backgroundColor: '#05060a',
    title: app.getName(),
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 20 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Keep the light engine streaming at full rate while Spotify or anything else covers the window.
      backgroundThrottling: false,
      // The splash plays its reveal sound without waiting for a click.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  installBluetoothChooser(win);
  win.once('ready-to-show', () => win?.show());
  // With the inset title bar macOS still prints the window title, centred along the top, in full
  // screen. The window keeps its name for Mission Control and the Window menu, but not on screen.
  win.on('page-title-updated', (e) => e.preventDefault());
  win.on('enter-full-screen', () => win?.setTitle(''));
  win.on('leave-full-screen', () => win?.setTitle(app.getName()));
  win.on('closed', () => (win = null));

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (DEV_URL) void win.loadURL(DEV_URL);
  else void win.loadFile(path.join(__dirname, '../dist/index.html'));
}

function showWindow(): void {
  if (!win) createWindow();
  else {
    win.show();
    win.focus();
  }
}

// ------------------------------------------------------------------ menu bar

// 32×32 @2x template glyph of the rig (bulb, neck, base), black on transparent.
const trayIcon = (): Electron.NativeImage => {
  const img = nativeImage.createFromBuffer(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAkElEQVR4nO1WQQ6AMAibxv9/eZ5MloihBQxi6NXR1oLMMRrJ2By1M4LPYkASNvOyBlZxqVZ7fsNOGtDIPS1VMQcWP3XWmkAY2gALpLfMrJgTeBKAhS+UW0SaEZovfQjTDXjughBu1AA93ahGegsQA563V+tLJPBvAwdx9pW1XSoB79cgAknA+6P57UWUfhc0ThmRFyZDA9b4AAAAAElFTkSuQmCC',
    'base64',
  ),
  { scaleFactor: 2 },
);
  img.setTemplateImage(true);
  return img;
};

function setTray(state: TrayState | null): void {
  if (!state) {
    tray?.destroy();
    tray = null;
    return;
  }
  if (!tray) {
    tray = new Tray(trayIcon());
    tray.setToolTip('grey.wire');
  }
  tray.setTitle(state.title, { fontType: 'monospacedDigit' });
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: state.status, enabled: false },
      { type: 'separator' },
      ...state.profiles.map((p) => ({
        label: `Heat ${p.name}`,
        type: 'checkbox' as const,
        checked: p.active,
        click: () => send('tray-action', { type: 'profile', slot: p.slot }),
      })),
      { type: 'separator' },
      { label: 'Stop session', enabled: state.canStop, click: () => send('tray-action', { type: 'stop' }) },
      { label: 'Open grey.wire', click: () => showWindow() },
      { type: 'separator' },
      { label: 'Quit', role: 'quit' },
    ]),
  );
}

// ------------------------------------------------------------------ hotkeys

function setHotkeys(enabled: boolean): Record<HotkeyAction, boolean> {
  for (const accel of Object.values(HOTKEYS)) globalShortcut.unregister(accel);
  const result = { heat: false, boost: false, swab: false };
  if (!enabled) return result;
  for (const [action, accel] of Object.entries(HOTKEYS) as Array<[HotkeyAction, string]>) {
    // register() returns false when another app already owns the shortcut.
    result[action] = globalShortcut.register(accel, () => send('hotkey', action));
  }
  return result;
}

// ------------------------------------------------------------------ Watch bridge

function lanAddresses(port: number): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => `ws://${i.address}:${port}`);
}

function watchBridge(port: number | null): Promise<{ running: boolean; addresses: string[]; clients: number; error?: string }> {
  return new Promise((resolve) => {
    if (wss) {
      wss.close();
      wss = null;
    }
    if (port === null) return resolve({ running: false, addresses: [], clients: 0 });
    const server = new WebSocketServer({ port });
    server.once('listening', () => {
      wss = server;
      resolve({ running: true, addresses: lanAddresses(port), clients: 0 });
    });
    server.once('error', (e: Error) => resolve({ running: false, addresses: [], clients: 0, error: e.message }));
    server.on('connection', (sock: WebSocket) => sock.send(JSON.stringify({ type: 'hello', app: 'peak-desktop', version: 1 })));
  });
}

// ------------------------------------------------------------------ IPC

installFirmwareUpdater(() => win);
ipcMain.on('tray', (_e, state: TrayState | null) => setTray(state));
ipcMain.on('dock-icon', (_e, dataUrl: string | null) => {
  if (process.platform !== 'darwin' || !app.dock) return;
  app.dock.setIcon(dataUrl ? nativeImage.createFromDataURL(dataUrl) : nativeImage.createEmpty());
});
ipcMain.handle('power', () => powerMonitor.isOnBatteryPower());
ipcMain.handle('now-playing', () => nowPlaying());
ipcMain.handle('focus-window', () => showWindow());
ipcMain.handle('hotkeys', (_e, enabled: boolean) => setHotkeys(enabled));
ipcMain.handle('watch-bridge', async (_e, port: number | null) => {
  const r = await watchBridge(port);
  return { ...r, clients: wss?.clients.size ?? 0 };
});
ipcMain.on('watch-send', (_e, msg: unknown) => {
  const data = JSON.stringify(msg);
  wss?.clients.forEach((c) => c.readyState === 1 && c.send(data));
});
ipcMain.handle('webhook', async (_e, url: string, body: unknown) => {
  // Main-process fetch: the renderer's CSP blocks arbitrary hosts on purpose.
  if (!/^https?:\/\//i.test(url)) return { ok: false, status: 0, error: 'Webhook URL must start with http:// or https://' };
  try {
    const res = await net.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
  }
});

app.whenReady().then(() => {
  if (!DEV_URL) {
    // Production CSP. Dev skips it because Vite injects an inline HMR preamble.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: data:",
          ],
        },
      });
    });
  }
  installDisplayMedia();
  createWindow();
  // Tell the renderer when the Mac switches between battery and mains, for power saver.
  const sendPower = () => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('power', powerMonitor.isOnBatteryPower()));
  powerMonitor.on('on-battery', sendPower);
  powerMonitor.on('on-ac', sendPower);
  app.on('activate', showWindow);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  wss?.close();
});

app.on('window-all-closed', () => {
  // Keep running in the menu bar on macOS.
  if (process.platform !== 'darwin') app.quit();
});


// ------------------------------------------------------------------ now playing

interface NowPlaying {
  app: 'Spotify' | 'Music';
  title: string;
  artist: string;
  playing: boolean;
  art: string | null; // data: URL
}

function osa(script: string): Promise<string> {
  return new Promise((resolve) => {
    execFile('osascript', ['-e', script], { timeout: 4000 }, (err, out) => resolve(err ? '' : out.trim()));
  });
}

const SEP = '\u241e';
let lastArtKey = '';
let lastArt: string | null = null;

/**
 * What Spotify or Apple Music is playing, with its cover art, so music sync can take the album's
 * colours. Asks only apps that are already running (it never launches them). macOS asks once
 * for permission to control them.
 */
async function nowPlaying(): Promise<NowPlaying | null> {
  if (process.platform !== 'darwin') return null;
  const spotify = await osa(`if application "Spotify" is running then tell application "Spotify" to return (name of current track) & "${SEP}" & (artist of current track) & "${SEP}" & (player state as string) & "${SEP}" & (artwork url of current track)`);
  if (spotify) {
    const [title = '', artist = '', state = '', url = ''] = spotify.split(SEP);
    if (url && url !== lastArtKey) {
      lastArtKey = url;
      lastArt = null;
      try {
        const r = await net.fetch(url);
        if (r.ok) lastArt = `data:${r.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
      } catch {
        lastArt = null;
      }
    }
    return { app: 'Spotify', title, artist, playing: state === 'playing', art: url ? lastArt : null };
  }
  const file = path.join(os.tmpdir(), 'greywire-art');
  const music = await osa(`if application "Music" is running then
    tell application "Music"
      if player state is stopped then return ""
      set t to current track
      set out to (name of t) & "${SEP}" & (artist of t) & "${SEP}" & (player state as string) & "${SEP}" & (album of t)
      try
        set d to raw data of artwork 1 of t
      on error
        return out
      end try
    end tell
    set f to open for access (POSIX file "${file}") with write permission
    set eof f to 0
    write d to f
    close access f
    return out
  end if`);
  if (!music) return null;
  const [title = '', artist = '', state = '', album = ''] = music.split(SEP);
  const key = `music:${artist}:${album}`;
  if (key !== lastArtKey) {
    lastArtKey = key;
    try {
      const b = fs.readFileSync(file);
      const mime = b[0] === 0x89 ? 'image/png' : 'image/jpeg';
      lastArt = `data:${mime};base64,${b.toString('base64')}`;
    } catch {
      lastArt = null;
    }
  }
  return { app: 'Music', title, artist, playing: state === 'playing', art: lastArt };
}
