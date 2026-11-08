const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/puffwire-rename-test';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__renameTest={device:Ie,settings:je,lighting:qe,session:Mt,intro:oi,leave:MD};');
app.setPath('userData', '/private/tmp/puffwire-rename-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = s => win.webContents.executeJavaScript(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async n => fs.writeFileSync(path.join(dir, n + '.png'), (await win.webContents.capturePage()).toPNG());
  try {
    await win.loadFile(path.join(tmp, 'index.html'));
    await wait(2600);
    console.log(await run(`(() => {
      if (document.title !== 'puff.wire') throw Error('Window title: ' + document.title);
      const r = document.querySelector('#greywire-intro').shadowRoot;
      const dialog = r.querySelector('[role=dialog]');
      if (dialog.getAttribute('aria-label') !== 'Set up puff.wire') throw Error('Setup aria-label: ' + dialog.getAttribute('aria-label'));
      const mark = r.querySelector('.mono-intro-header [role=img]');
      if (!mark || mark.getAttribute('aria-label') !== 'puff.wire') throw Error('Intro wordmark label: ' + (mark && mark.getAttribute('aria-label')));
      if (!mark.querySelector('canvas') || !mark.querySelector('canvas').width) throw Error('Intro wordmark canvas missing');
      const all = r.textContent + '|' + [...r.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join('|');
      if (/grey\\.wire/i.test(all)) throw Error('Old brand still in setup');
      if (!all.includes('Let puff.wire')) throw Error('Permission tier copy not renamed');
      return 'Setup identity: title, dialog label, wordmark and permission copy are puff.wire';
    })()`));
    await shot('rename-gate');
    await run(`(() => { const x = window.__renameTest; x.leave(); x.intro.getState().finish(); x.device.setState({ connection: 'CONNECTED', telemetry: { deviceName: 'Peak Pro', profiles: ['Daily', 'Evening', 'Night', 'Low'].map((name, slot) => ({ slot, name, tempF: 490, durationS: 45 })), phase: 'IDLE', batteryPct: 80, tempF: 72, activeSlot: 0, charging: false, voltageV: 3.9, voltageIsEstimate: true, powerW: null, dutyPct: null, dabs: 120, chamber: '3DXL', resistanceOhm: null, firmware: '1.0', rssi: null, model: 'Peak Pro', serial: 'TEST', targetF: null, timeRemainingS: null, totalTimeS: null, ledBrightness: 1, stealth: false } }); })()`);
    await wait(1600);
    console.log(await run(`(() => {
      const brand = document.querySelector('.menu-brand [role=img]');
      if (!brand || brand.getAttribute('aria-label') !== 'puff.wire') throw Error('Menu pixel title label: ' + (brand && brand.getAttribute('aria-label')));
      if (!brand.querySelector('canvas') || !brand.querySelector('canvas').width) throw Error('Pixel title canvas missing');
      const all = document.body.innerText + '|' + [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join('|');
      if (/grey\\.wire/i.test(all)) throw Error('Old brand still in dashboard');
      if (!all.includes('puff.wire')) throw Error('New brand absent from dashboard');
      return 'Dashboard identity: pixel wordmark and copy are puff.wire, no old brand anywhere';
    })()`));
    await shot('rename-device');
    await run(`(() => { const t = [...document.querySelectorAll('[role=tab]')].find(e => e.textContent.includes('Settings')); t.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); t.click(); })()`);
    await wait(700);
    await shot('rename-settings');
    console.log(await run(`(() => {
      const all = document.body.innerText;
      if (/grey\\.wire/i.test(all)) throw Error('Old brand in Settings');
      return 'Settings copy clean';
    })()`));
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS rename layer: identity renamed end to end; no runtime errors.');
  } catch (e) { await shot('rename-failure'); console.error(e, errors); process.exitCode = 1; }
  finally { win.destroy(); app.exit(process.exitCode || 0); }
});