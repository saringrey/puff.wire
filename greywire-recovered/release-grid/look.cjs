const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/puffwire-grid-shot';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
app.setPath('userData', '/private/tmp/puffwire-grid-shot-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (n) => fs.writeFileSync(path.join(dir, 'look-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = (s) => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  await win.loadFile(path.join(tmp, 'index.html'));
  await wait(4200);
  await shot('settled');
  await intro(`r.querySelector('.mono-intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,clientX:720,clientY:450}))`);
  await wait(950); await shot('hold-early');
  await wait(900); await shot('hold-charged');
  console.log(await intro(`(()=>{
    const c = parseFloat(r.querySelector('.intro').style.getPropertyValue('--gw-charge') || '0');
    const canvases = [...r.querySelectorAll('canvas')].map((cv, i) => {
      let ink = -1;
      try { const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let q = 3; q < d.length; q += 4) if (d[q] > 24) n++; ink = n; } catch (e) {}
      return i + ':' + cv.width + 'x' + cv.height + ' ink=' + ink;
    });
    return 'charge=' + c.toFixed(2) + ' | ' + canvases.join(' | ');
  })()`));
  await run(`window.dispatchEvent(new PointerEvent('pointerup'))`);
  await wait(220); await shot('release-snap');
  await wait(1200); await shot('released');
  win.destroy(); app.exit(0);
});
