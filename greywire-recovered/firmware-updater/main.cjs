'use strict';
const OFFICIAL_URL = 'https://www.puffco.app/';
const isOfficial = value => {
  try { return ['https://puffco.app', 'https://www.puffco.app'].includes(new URL(value).origin); }
  catch { return false; }
};

function installFirmwareUpdater(electron, getController) {
  const { BrowserWindow, ipcMain, session, dialog } = electron;
  let updater = null;
  const notify = () => {
    const controller = getController();
    if (controller && !controller.isDestroyed()) controller.webContents.send('firmware-updater-state', { open: !!updater });
  };
  const trustedSender = event => {
    const controller = getController();
    return controller && event.sender === controller.webContents && event.senderFrame === controller.webContents.mainFrame;
  };
  const state = () => ({ open: !!updater });
  ipcMain.handle('firmware-updater-state', event => {
    if (!trustedSender(event)) throw new Error('Only greyWIRE can access the updater.');
    return state();
  });
  ipcMain.handle('firmware-updater-open', async event => {
    if (!trustedSender(event)) throw new Error('Only greyWIRE can open the updater.');
    if (updater && !updater.isDestroyed()) { updater.show(); updater.focus(); return state(); }
    const isolatedSession = session.fromPartition('persist:puffco-official-firmware');
    isolatedSession.setPermissionRequestHandler((contents, permission, callback) => {
      callback(contents === updater?.webContents && isOfficial(contents.getURL()) && permission === 'bluetooth');
    });
    isolatedSession.setPermissionCheckHandler((contents, permission, origin) =>
      contents === updater?.webContents && isOfficial(origin) && permission === 'bluetooth');
    const window = new BrowserWindow({
      title: 'Puffco Connect — official firmware updater', width: 1000, height: 740,
      minWidth: 720, minHeight: 580, backgroundColor: '#08090d',
      webPreferences: { session: isolatedSession, contextIsolation: true, nodeIntegration: false,
        sandbox: true, webSecurity: true, backgroundThrottling: false },
    });
    updater = window;
    notify();
    let pending = null, choosing = false, timer = null;
    const settle = deviceId => {
      clearTimeout(timer); timer = null;
      const callback = pending; pending = null;
      if (callback) callback(deviceId);
    };
    window.webContents.on('select-bluetooth-device', (event, devices, callback) => {
      event.preventDefault();
      if (!isOfficial(window.webContents.getURL())) { callback(''); return; }
      pending = callback;
      if (!timer) timer = setTimeout(() => settle(''), 60000);
      if (!devices.length || choosing) return;
      choosing = true;
      const choices = [...devices];
      dialog.showMessageBox(window, {
        type: 'question', title: 'Select your Peak for Puffco Connect',
        message: 'Choose the device you want Puffco to update.',
        detail: 'Put your Peak in pairing mode if it is not listed. Select Cancel to scan again.',
        buttons: ['Cancel', ...choices.map(device => device.deviceName || 'Unnamed Bluetooth device')],
        defaultId: 0, cancelId: 0, noLink: true,
      }).then(({ response }) => settle(choices[response - 1]?.deviceId ?? ''), () => settle(''))
        .finally(() => { choosing = false; });
    });
    const restrictNavigation = (event, url) => {
      if (!isOfficial(url ?? event.url)) event.preventDefault();
    };
    window.webContents.on('will-navigate', restrictNavigation);
    window.webContents.on('will-redirect', restrictNavigation);
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (isOfficial(url)) void window.loadURL(url);
      return { action: 'deny' };
    });
    window.on('closed', () => {
      settle('');
      if (updater === window) updater = null;
      notify();
    });
    try { await window.loadURL(OFFICIAL_URL); }
    catch (error) {
      console.error('Puffco Connect load failed:', error);
      if (!window.isDestroyed()) window.destroy();
      throw new Error('Puffco Connect could not load. Check your internet connection and try again.');
    }
    return state();
  });
}
module.exports = { installFirmwareUpdater, isOfficial, OFFICIAL_URL };
