"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const ws_1 = require("ws");
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
// Device-name prefixes Chromium's chooser may list. The renderer's requestDevice()
// filters already restrict the scan to Puffco devices; this is a second guard.
const PUFFCO_NAME = /^(peak|puff|proxy|pivot)/i;
const SCAN_TIMEOUT_MS = 15_000;
const HOTKEYS = {
    heat: 'CommandOrControl+Alt+H',
    boost: 'CommandOrControl+Alt+B',
    swab: 'CommandOrControl+Alt+S',
};
// Renamed from "Peak Desktop": keep using its data folder so saved settings and presets carry over.
{
    const old = node_path_1.default.join(electron_1.app.getPath('appData'), 'Peak Desktop');
    if (node_fs_1.default.existsSync(old))
        electron_1.app.setPath('userData', old);
}
let win = null;
let tray = null;
let wss = null;
function installBluetoothChooser(w) {
    // Electron has no built-in Bluetooth chooser UI. Chromium emits the device list
    // repeatedly while scanning; we pick the first Puffco it reports, or cancel
    // (callback('')) after a timeout so requestDevice() rejects instead of hanging.
    let pending = null;
    let timer = null;
    const settle = (deviceId) => {
        if (timer)
            clearTimeout(timer);
        timer = null;
        const cb = pending;
        pending = null;
        cb?.(deviceId);
    };
    w.webContents.on('select-bluetooth-device', (event, devices, callback) => {
        event.preventDefault();
        if (!pending)
            timer = setTimeout(() => settle(''), SCAN_TIMEOUT_MS);
        pending = callback; // Chromium hands a fresh callback with each list update.
        const match = devices.find((d) => PUFFCO_NAME.test(d.deviceName));
        if (match)
            settle(match.deviceId);
    });
}
/** getDisplayMedia() in the renderer: main screen, plus Mac system audio when asked (macOS 13+). */
function installDisplayMedia() {
    electron_1.session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
        electron_1.desktopCapturer
            .getSources({ types: ['screen'] })
            .then((sources) => {
            const screen = sources[0];
            if (!screen)
                return callback({});
            callback(request.audioRequested ? { video: screen, audio: 'loopback' } : { video: screen });
        })
            .catch(() => callback({}));
    }, { useSystemPicker: false });
}
function send(channel, payload) {
    win?.webContents.send(channel, payload);
}
function createWindow() {
    win = new electron_1.BrowserWindow({
        width: 1360,
        height: 860,
        minWidth: 1100,
        minHeight: 720,
        show: false,
        backgroundColor: '#05060a',
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 18, y: 20 },
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.js'),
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
    win.on('closed', () => (win = null));
    win.webContents.setWindowOpenHandler(({ url }) => {
        void electron_1.shell.openExternal(url);
        return { action: 'deny' };
    });
    if (DEV_URL)
        void win.loadURL(DEV_URL);
    else
        void win.loadFile(node_path_1.default.join(__dirname, '../dist/index.html'));
}
function showWindow() {
    if (!win)
        createWindow();
    else {
        win.show();
        win.focus();
    }
}
// ------------------------------------------------------------------ menu bar
// 32×32 @2x template glyph of the rig (bulb, neck, base), black on transparent.
const trayIcon = () => {
    const img = electron_1.nativeImage.createFromBuffer(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAkElEQVR4nO1WQQ6AMAibxv9/eZ5MloihBQxi6NXR1oLMMRrJ2By1M4LPYkASNvOyBlZxqVZ7fsNOGtDIPS1VMQcWP3XWmkAY2gALpLfMrJgTeBKAhS+UW0SaEZovfQjTDXjughBu1AA93ahGegsQA563V+tLJPBvAwdx9pW1XSoB79cgAknA+6P57UWUfhc0ThmRFyZDA9b4AAAAAElFTkSuQmCC', 'base64'), { scaleFactor: 2 });
    img.setTemplateImage(true);
    return img;
};
function setTray(state) {
    if (!state) {
        tray?.destroy();
        tray = null;
        return;
    }
    if (!tray) {
        tray = new electron_1.Tray(trayIcon());
        tray.setToolTip('greyWIRE');
    }
    tray.setTitle(state.title, { fontType: 'monospacedDigit' });
    tray.setContextMenu(electron_1.Menu.buildFromTemplate([
        { label: state.status, enabled: false },
        { type: 'separator' },
        ...state.profiles.map((p) => ({
            label: `Heat ${p.name}`,
            type: 'checkbox',
            checked: p.active,
            click: () => send('tray-action', { type: 'profile', slot: p.slot }),
        })),
        { type: 'separator' },
        { label: 'Stop session', enabled: state.canStop, click: () => send('tray-action', { type: 'stop' }) },
        { label: 'Open greyWIRE', click: () => showWindow() },
        { type: 'separator' },
        { label: 'Quit', role: 'quit' },
    ]));
}
// ------------------------------------------------------------------ hotkeys
function setHotkeys(enabled) {
    for (const accel of Object.values(HOTKEYS))
        electron_1.globalShortcut.unregister(accel);
    const result = { heat: false, boost: false, swab: false };
    if (!enabled)
        return result;
    for (const [action, accel] of Object.entries(HOTKEYS)) {
        // register() returns false when another app already owns the shortcut.
        result[action] = electron_1.globalShortcut.register(accel, () => send('hotkey', action));
    }
    return result;
}
// ------------------------------------------------------------------ Watch bridge
function lanAddresses(port) {
    return Object.values(node_os_1.default.networkInterfaces())
        .flat()
        .filter((i) => !!i && i.family === 'IPv4' && !i.internal)
        .map((i) => `ws://${i.address}:${port}`);
}
function watchBridge(port) {
    return new Promise((resolve) => {
        if (wss) {
            wss.close();
            wss = null;
        }
        if (port === null)
            return resolve({ running: false, addresses: [], clients: 0 });
        const server = new ws_1.WebSocketServer({ port });
        server.once('listening', () => {
            wss = server;
            resolve({ running: true, addresses: lanAddresses(port), clients: 0 });
        });
        server.once('error', (e) => resolve({ running: false, addresses: [], clients: 0, error: e.message }));
        server.on('connection', (sock) => sock.send(JSON.stringify({ type: 'hello', app: 'peak-desktop', version: 1 })));
    });
}
// ------------------------------------------------------------------ IPC
electron_1.ipcMain.on('tray', (_e, state) => setTray(state));
electron_1.ipcMain.on('dock-icon', (_e, dataUrl) => {
    if (process.platform !== 'darwin' || !electron_1.app.dock)
        return;
    electron_1.app.dock.setIcon(dataUrl ? electron_1.nativeImage.createFromDataURL(dataUrl) : electron_1.nativeImage.createEmpty());
});
electron_1.ipcMain.handle('power', () => electron_1.powerMonitor.isOnBatteryPower());
electron_1.ipcMain.handle('now-playing', () => nowPlaying());
electron_1.ipcMain.handle('focus-window', () => showWindow());
electron_1.ipcMain.handle('hotkeys', (_e, enabled) => setHotkeys(enabled));
electron_1.ipcMain.handle('watch-bridge', async (_e, port) => {
    const r = await watchBridge(port);
    return { ...r, clients: wss?.clients.size ?? 0 };
});
electron_1.ipcMain.on('watch-send', (_e, msg) => {
    const data = JSON.stringify(msg);
    wss?.clients.forEach((c) => c.readyState === 1 && c.send(data));
});
electron_1.ipcMain.handle('webhook', async (_e, url, body) => {
    // Main-process fetch: the renderer's CSP blocks arbitrary hosts on purpose.
    if (!/^https?:\/\//i.test(url))
        return { ok: false, status: 0, error: 'Webhook URL must start with http:// or https://' };
    try {
        const res = await electron_1.net.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return { ok: res.ok, status: res.status };
    }
    catch (e) {
        return { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
    }
});
electron_1.app.whenReady().then(() => {
    if (!DEV_URL) {
        // Production CSP. Dev skips it because Vite injects an inline HMR preamble.
        electron_1.session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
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
    const sendPower = () => electron_1.BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('power', electron_1.powerMonitor.isOnBatteryPower()));
    electron_1.powerMonitor.on('on-battery', sendPower);
    electron_1.powerMonitor.on('on-ac', sendPower);
    electron_1.app.on('activate', showWindow);
});
electron_1.app.on('will-quit', () => {
    electron_1.globalShortcut.unregisterAll();
    wss?.close();
});
electron_1.app.on('window-all-closed', () => {
    // Keep running in the menu bar on macOS.
    if (process.platform !== 'darwin')
        electron_1.app.quit();
});
function osa(script) {
    return new Promise((resolve) => {
        (0, node_child_process_1.execFile)('osascript', ['-e', script], { timeout: 4000 }, (err, out) => resolve(err ? '' : out.trim()));
    });
}
const SEP = '\u241e';
let lastArtKey = '';
let lastArt = null;
/**
 * What Spotify or Apple Music is playing, with its cover art, so music sync can take the album's
 * colours. Asks only apps that are already running (it never launches them). macOS asks once
 * for permission to control them.
 */
async function nowPlaying() {
    if (process.platform !== 'darwin')
        return null;
    const spotify = await osa(`if application "Spotify" is running then tell application "Spotify" to return (name of current track) & "${SEP}" & (artist of current track) & "${SEP}" & (player state as string) & "${SEP}" & (artwork url of current track)`);
    if (spotify) {
        const [title = '', artist = '', state = '', url = ''] = spotify.split(SEP);
        if (url && url !== lastArtKey) {
            lastArtKey = url;
            lastArt = null;
            try {
                const r = await electron_1.net.fetch(url);
                if (r.ok)
                    lastArt = `data:${r.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
            }
            catch {
                lastArt = null;
            }
        }
        return { app: 'Spotify', title, artist, playing: state === 'playing', art: url ? lastArt : null };
    }
    const file = node_path_1.default.join(node_os_1.default.tmpdir(), 'greywire-art');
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
    if (!music)
        return null;
    const [title = '', artist = '', state = '', album = ''] = music.split(SEP);
    const key = `music:${artist}:${album}`;
    if (key !== lastArtKey) {
        lastArtKey = key;
        try {
            const b = node_fs_1.default.readFileSync(file);
            const mime = b[0] === 0x89 ? 'image/png' : 'image/jpeg';
            lastArt = `data:${mime};base64,${b.toString('base64')}`;
        }
        catch {
            lastArt = null;
        }
    }
    return { app: 'Music', title, artist, playing: state === 'playing', art: lastArt };
}
