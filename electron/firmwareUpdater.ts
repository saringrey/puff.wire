/**
 * Opens Puffco's own updater (puffco.app) in a separate, sandboxed window so firmware updates come
 * from Puffco, never from grey.wire. That window gets no preload, no Node, its own session, Bluetooth
 * permission only, and can't navigate off Puffco's site.
 */
import { BrowserWindow, dialog, ipcMain, session, type IpcMainInvokeEvent } from 'electron';

export const OFFICIAL_URL = 'https://www.puffco.app/';

export function isOfficial(value: string): boolean {
  try {
    return ['https://puffco.app', 'https://www.puffco.app'].includes(new URL(value).origin);
  } catch {
    return false;
  }
}

export interface FirmwareUpdaterState {
  open: boolean;
}

export function installFirmwareUpdater(getController: () => BrowserWindow | null): void {
  let updater: BrowserWindow | null = null;
  const state = (): FirmwareUpdaterState => ({ open: !!updater });

  const notify = (): void => {
    const controller = getController();
    if (controller && !controller.isDestroyed()) controller.webContents.send('firmware-updater-state', state());
  };
  const trustedSender = (event: IpcMainInvokeEvent): boolean => {
    const controller = getController();
    return !!controller && event.sender === controller.webContents && event.senderFrame === controller.webContents.mainFrame;
  };

  ipcMain.handle('firmware-updater-state', (event) => {
    if (!trustedSender(event)) throw new Error('Only grey.wire can access the updater.');
    return state();
  });

  ipcMain.handle('firmware-updater-open', async (event) => {
    if (!trustedSender(event)) throw new Error('Only grey.wire can open the updater.');
    if (updater && !updater.isDestroyed()) {
      updater.show();
      updater.focus();
      return state();
    }

    const isolated = session.fromPartition('persist:puffco-official-firmware');
    isolated.setPermissionRequestHandler((contents, permission, callback) => {
      callback(contents === updater?.webContents && isOfficial(contents.getURL()) && (permission as string) === 'bluetooth');
    });
    isolated.setPermissionCheckHandler(
      (contents, permission, origin) => contents === updater?.webContents && isOfficial(origin) && (permission as string) === 'bluetooth',
    );

    const window = new BrowserWindow({
      title: 'Puffco Connect: official firmware updater',
      width: 1000,
      height: 740,
      minWidth: 720,
      minHeight: 580,
      backgroundColor: '#08090d',
      webPreferences: { session: isolated, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, backgroundThrottling: false },
    });
    updater = window;
    notify();

    // Puffco's page asks for a device; the user picks it explicitly (bootloader names included).
    let pending: ((deviceId: string) => void) | null = null;
    let choosing = false;
    let timer: NodeJS.Timeout | null = null;
    const settle = (deviceId: string): void => {
      if (timer) clearTimeout(timer);
      timer = null;
      const cb = pending;
      pending = null;
      cb?.(deviceId);
    };
    window.webContents.on('select-bluetooth-device', (e, devices, callback) => {
      e.preventDefault();
      if (!isOfficial(window.webContents.getURL())) {
        callback('');
        return;
      }
      pending = callback;
      if (!timer) timer = setTimeout(() => settle(''), 60_000);
      if (!devices.length || choosing) return;
      choosing = true;
      const choices = [...devices];
      dialog
        .showMessageBox(window, {
          type: 'question',
          title: 'Select your Peak for Puffco Connect',
          message: 'Choose the device you want Puffco to update.',
          detail: 'Put your Peak in pairing mode if it is not listed. Select Cancel to scan again.',
          buttons: ['Cancel', ...choices.map((d) => d.deviceName || 'Unnamed Bluetooth device')],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        .then(
          ({ response }) => settle(choices[response - 1]?.deviceId ?? ''),
          () => settle(''),
        )
        .finally(() => {
          choosing = false;
        });
    });

    const restrict = (e: Electron.Event, url: string): void => {
      if (!isOfficial(url)) e.preventDefault();
    };
    window.webContents.on('will-navigate', (e, url) => restrict(e, url));
    window.webContents.on('will-redirect', (e, url) => restrict(e, url));
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (isOfficial(url)) void window.loadURL(url);
      return { action: 'deny' };
    });
    window.on('closed', () => {
      settle('');
      if (updater === window) updater = null;
      notify();
    });

    try {
      await window.loadURL(OFFICIAL_URL);
    } catch (err) {
      console.error('Puffco Connect load failed:', err);
      if (!window.isDestroyed()) window.destroy();
      throw new Error('Puffco Connect could not load. Check your internet connection and try again.');
    }
    return state();
  });
}
