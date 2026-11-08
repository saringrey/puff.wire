/* Diagnose the hold gesture on whatever Electron runs this: reports phase and charge over time. */
const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/puffwire-holdprobe';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
app.setPath('userData', '/private/tmp/puffwire-holdprobe-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errs = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errs.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const intro = (s) => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  await win.loadFile(path.join(tmp, 'index.html'));
  for (let t = 0; t < 120; t++) { if (await intro(`!!r.querySelector('.gw-press-cue')`)) break; await wait(250); }
  console.log('arch=' + process.arch + ' phase=' + await intro(`r.querySelector('.intro').dataset.phase`));
  await intro(`r.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,clientX:720,clientY:450}))`);
  for (let i = 0; i < 8; i++) {
    await wait(400);
    const s = await intro(`JSON.stringify({phase:r.querySelector('.intro').dataset.phase, charge:r.querySelector('.intro').style.getPropertyValue('--gw-charge'), cue:!!r.querySelector('.gw-press-cue'), meter:!!r.querySelector('.gw-press-meter')})`);
    console.log('t+' + ((i + 1) * 400) + 'ms ' + s);
  }
  console.log('errors=' + JSON.stringify(errs));
  win.destroy(); app.exit(0);
});
