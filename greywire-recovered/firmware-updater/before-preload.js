"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
function listen(channel, cb) {
    const handler = (_e, v) => cb(v);
    electron_1.ipcRenderer.on(channel, handler);
    return () => electron_1.ipcRenderer.removeListener(channel, handler);
}
// A narrow, typed bridge; no Node APIs reach the renderer.
electron_1.contextBridge.exposeInMainWorld('desktop', {
    platform: process.platform,
    isElectron: true,
    setTray: (state) => electron_1.ipcRenderer.send('tray', state),
    setDockIcon: (dataUrl) => electron_1.ipcRenderer.send('dock-icon', dataUrl),
    setHotkeys: (enabled) => electron_1.ipcRenderer.invoke('hotkeys', enabled),
    onHotkey: (cb) => listen('hotkey', cb),
    onTrayAction: (cb) => listen('tray-action', cb),
    watchBridge: (port) => electron_1.ipcRenderer.invoke('watch-bridge', port),
    watchSend: (msg) => electron_1.ipcRenderer.send('watch-send', msg),
    postWebhook: (url, body) => electron_1.ipcRenderer.invoke('webhook', url, body),
    onBattery: () => electron_1.ipcRenderer.invoke('power'),
    onPowerChange: (cb) => listen('power', cb),
    focusWindow: () => electron_1.ipcRenderer.invoke('focus-window'),
    nowPlaying: () => electron_1.ipcRenderer.invoke('now-playing'),
});
