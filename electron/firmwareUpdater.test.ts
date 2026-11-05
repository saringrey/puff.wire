import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the bits of Electron the updater touches.
const h = vi.hoisted(() => ({
  handlers: {} as Record<string, (event: unknown) => unknown>,
  windows: [] as Array<{ options: { webPreferences: Record<string, unknown> }; url?: string; destroyed: boolean; focused?: boolean; popup?: (d: { url: string }) => unknown; webContents: NodeJS.EventEmitter; destroy(): void }>,
  session: {} as { request?: unknown; check?: unknown; chooser?: { defaultId: number } },
  choose: null as null | ((r: { response: number }) => void),
  failLoad: false,
}));

vi.mock('electron', async () => {
  const { EventEmitter: Emitter } = await import('node:events');
  class Window extends Emitter {
    destroyed = false;
    url?: string;
    focused?: boolean;
    popup?: (d: { url: string }) => unknown;
    webContents = Object.assign(new Emitter(), {
      getURL: () => this.url,
      setWindowOpenHandler: (fn: (d: { url: string }) => unknown) => (this.popup = fn),
    });
    constructor(public options: unknown) {
      super();
      h.windows.push(this as never);
    }
    async loadURL(url: string) {
      this.url = url;
      if (h.failLoad) throw new Error('offline');
    }
    isDestroyed() {
      return this.destroyed;
    }
    destroy() {
      this.destroyed = true;
      this.emit('closed');
    }
    show() {}
    focus() {
      this.focused = true;
    }
  }
  return {
    BrowserWindow: Window,
    ipcMain: { handle: (name: string, fn: (event: unknown) => unknown) => (h.handlers[name] = fn) },
    session: {
      fromPartition: (name: string) => {
        expect(name).toBe('persist:puffco-official-firmware');
        return {
          setPermissionRequestHandler: (fn: unknown) => (h.session.request = fn),
          setPermissionCheckHandler: (fn: unknown) => (h.session.check = fn),
        };
      },
    },
    dialog: {
      showMessageBox: (_w: unknown, options: { defaultId: number }) => {
        h.session.chooser = options;
        return new Promise((resolve) => (h.choose = resolve));
      },
    },
  };
});

const { installFirmwareUpdater, isOfficial } = await import('./firmwareUpdater');

const messages: unknown[][] = [];
const controller = { isDestroyed: () => false, webContents: { mainFrame: {}, send: (...args: unknown[]) => messages.push(args) } };
const trusted = { sender: controller.webContents, senderFrame: controller.webContents.mainFrame };

beforeEach(() => {
  h.handlers = {};
  h.windows.length = 0;
  h.failLoad = false;
  messages.length = 0;
  installFirmwareUpdater(() => controller as never);
});

describe('firmware updater', () => {
  it('only allows the official HTTPS origin', () => {
    expect(isOfficial('https://puffco.app/#/home')).toBe(true);
    expect(isOfficial('https://www.puffco.app/')).toBe(true);
    for (const url of ['http://puffco.app', 'https://puffco.app.evil.test', 'https://puffco.app@evil.test', 'file:///etc/passwd', 'javascript:alert(1)', 'https://puffco.app:8443']) {
      expect(isOfficial(url)).toBe(false);
    }
  });

  it('refuses remote and subframe callers', async () => {
    await expect(h.handlers['firmware-updater-open']!({ sender: {}, senderFrame: {} })).rejects.toThrow();
    await expect(h.handlers['firmware-updater-open']!({ ...trusted, senderFrame: {} })).rejects.toThrow();
    expect(h.windows).toHaveLength(0);
  });

  it('opens one sandboxed window on puffco.app with no preload, and keeps it there', async () => {
    expect(await h.handlers['firmware-updater-open']!(trusted)).toEqual({ open: true });
    const w = h.windows[0]!;
    const prefs = w.options.webPreferences;
    expect(w.url).toBe('https://www.puffco.app/');
    expect(prefs).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true });
    expect(prefs.preload).toBeUndefined();

    await h.handlers['firmware-updater-open']!(trusted);
    expect(h.windows).toHaveLength(1);
    expect(w.focused).toBe(true);

    let prevented = false;
    w.webContents.emit('will-navigate', { preventDefault: () => (prevented = true) }, 'https://evil.test');
    expect(prevented).toBe(true);
    expect(w.popup!({ url: 'https://evil.test' })).toEqual({ action: 'deny' });

    w.destroy();
    expect(h.handlers['firmware-updater-state']!(trusted)).toEqual({ open: false });
  });

  it('needs an explicit device pick and cancels the request when closed', async () => {
    await h.handlers['firmware-updater-open']!(trusted);
    const w = h.windows[0]!;
    let selected: string | null = null;
    w.webContents.emit('select-bluetooth-device', { preventDefault() {} }, [{ deviceName: 'Peak 00808', deviceId: 'target' }], (id: string) => (selected = id));
    expect(selected).toBeNull();
    expect(h.session.chooser!.defaultId).toBe(0);
    h.choose!({ response: 1 });
    await new Promise((r) => setImmediate(r));
    expect(selected).toBe('target');

    w.webContents.emit('select-bluetooth-device', { preventDefault() {} }, [], (id: string) => (selected = id));
    w.destroy();
    expect(selected).toBe('');
  });

  it('releases the reservation when puffco.app fails to load', async () => {
    h.failLoad = true;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(h.handlers['firmware-updater-open']!(trusted)).rejects.toThrow(/could not load/);
    expect(h.windows[0]!.destroyed).toBe(true);
    expect(h.handlers['firmware-updater-state']!(trusted)).toEqual({ open: false });
    expect((messages.at(-1)![1] as { open: boolean }).open).toBe(false);
  });
});
