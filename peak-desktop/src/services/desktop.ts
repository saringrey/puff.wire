/**
 * Typed access to the Electron preload bridge. Every call is a no-op in a plain
 * browser (npm run dev:web), so the renderer never has to branch on it.
 */

export type HotkeyAction = 'heat' | 'boost' | 'swab';

export interface TrayState {
  title: string; // shown next to the menu bar icon, e.g. "512°F 81%"
  status: string; // first line of the menu
  profiles: Array<{ slot: number; name: string; active: boolean }>;
  canStop: boolean;
}

interface DesktopBridge {
  platform: string;
  isElectron: true;
  setTray(state: TrayState | null): void;
  setDockIcon(dataUrl: string | null): void;
  setHotkeys(enabled: boolean): Promise<Record<HotkeyAction, boolean>>;
  onHotkey(cb: (a: HotkeyAction) => void): () => void;
  onTrayAction(cb: (a: { type: 'profile'; slot: number } | { type: 'stop' } | { type: 'show' }) => void): () => void;
  watchBridge(port: number | null): Promise<{ running: boolean; addresses: string[]; clients: number; error?: string }>;
  watchSend(msg: unknown): void;
  postWebhook(url: string, body: unknown): Promise<{ ok: boolean; status: number; error?: string }>;
  onBattery(): Promise<boolean>;
  onPowerChange(cb: (onBattery: boolean) => void): () => void;
  focusWindow(): Promise<void>;
  nowPlaying?(): Promise<NowPlaying | null>;
  openFirmwareUpdater?(): Promise<{ open: boolean }>;
  firmwareUpdaterState?(): Promise<{ open: boolean }>;
  onFirmwareUpdaterState?(cb: (s: { open: boolean }) => void): () => void;
}

/** What Spotify or Apple Music is playing (macOS only). */
export interface NowPlaying {
  app: 'Spotify' | 'Music';
  title: string;
  artist: string;
  playing: boolean;
  art: string | null; // data: URL of the cover
}

const bridge = (window as unknown as { desktop?: DesktopBridge }).desktop;

export const desktop = {
  available: !!bridge,
  isMac: bridge?.platform === 'darwin',
  setTray: (s: TrayState | null) => bridge?.setTray(s),
  nowPlaying: async (): Promise<NowPlaying | null> => (await bridge?.nowPlaying?.().catch(() => null)) ?? null,
  setDockIcon: (d: string | null) => bridge?.setDockIcon(d),
  setHotkeys: async (on: boolean) => bridge?.setHotkeys(on) ?? null,
  onHotkey: (cb: (a: HotkeyAction) => void) => bridge?.onHotkey(cb) ?? (() => undefined),
  onTrayAction: (cb: Parameters<DesktopBridge['onTrayAction']>[0]) => bridge?.onTrayAction(cb) ?? (() => undefined),
  watchBridge: async (port: number | null) =>
    bridge?.watchBridge(port) ?? { running: false, addresses: [], clients: 0, error: 'Only available in the desktop app.' },
  watchSend: (msg: unknown) => bridge?.watchSend(msg),
  onBattery: async () => bridge?.onBattery() ?? false,
  onPowerChange: (cb: (onBattery: boolean) => void) => bridge?.onPowerChange(cb) ?? (() => undefined),
  focusWindow: () => (bridge ? void bridge.focusWindow() : window.focus()),
  /** Puffco's official updater (puffco.app) in its own sandboxed window. Desktop app only. */
  canUpdateFirmware: !!bridge?.openFirmwareUpdater,
  openFirmwareUpdater: async () => {
    if (!bridge?.openFirmwareUpdater) throw new Error('Only available in the desktop app.');
    return bridge.openFirmwareUpdater();
  },
  firmwareUpdaterState: async () => (await bridge?.firmwareUpdaterState?.()) ?? { open: false },
  onFirmwareUpdaterState: (cb: (s: { open: boolean }) => void) => bridge?.onFirmwareUpdaterState?.(cb) ?? (() => undefined),
  postWebhook: async (url: string, body: unknown) =>
    bridge?.postWebhook(url, body) ?? { ok: false, status: 0, error: 'Only available in the desktop app.' },
};
