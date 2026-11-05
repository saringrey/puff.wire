import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

type HotkeyAction = 'heat' | 'boost' | 'swab';

function listen<T>(channel: string, cb: (v: T) => void): () => void {
  const handler = (_e: IpcRendererEvent, v: T) => cb(v);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

// A narrow, typed bridge; no Node APIs reach the renderer.
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  isElectron: true,
  setTray: (state: unknown) => ipcRenderer.send('tray', state),
  setDockIcon: (dataUrl: string | null) => ipcRenderer.send('dock-icon', dataUrl),
  setHotkeys: (enabled: boolean) => ipcRenderer.invoke('hotkeys', enabled),
  onHotkey: (cb: (a: HotkeyAction) => void) => listen('hotkey', cb),
  onTrayAction: (cb: (a: unknown) => void) => listen('tray-action', cb),
  watchBridge: (port: number | null) => ipcRenderer.invoke('watch-bridge', port),
  watchSend: (msg: unknown) => ipcRenderer.send('watch-send', msg),
  postWebhook: (url: string, body: unknown) => ipcRenderer.invoke('webhook', url, body),
  onBattery: () => ipcRenderer.invoke('power') as Promise<boolean>,
  onPowerChange: (cb: (onBattery: boolean) => void) => listen('power', cb),
  focusWindow: () => ipcRenderer.invoke('focus-window'),
  nowPlaying: () => ipcRenderer.invoke('now-playing'),
  openFirmwareUpdater: () => ipcRenderer.invoke('firmware-updater-open'),
  firmwareUpdaterState: () => ipcRenderer.invoke('firmware-updater-state'),
  onFirmwareUpdaterState: (cb: (s: { open: boolean }) => void) => listen('firmware-updater-state', cb),
});
