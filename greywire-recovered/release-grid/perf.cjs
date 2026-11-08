/* Frame-time probe: samples rAF intervals while the intro scene, cage, lightning and field all run. */
const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const stageArg = process.argv[2], label = process.argv[3] || path.basename(path.resolve(stageArg, '..'));
const dir = __dirname, tmp = '/private/tmp/puffwire-perf-' + label;
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.resolve(stageArg, 'dist'), tmp, { recursive: true });
app.setPath('userData', '/private/tmp/puffwire-perf-profile-' + label);
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await win.loadFile(path.join(tmp, 'index.html'));
  await wait(3600);
  // Hold the gate so the scene, the cage, the lightning and the field are all live at once.
  await run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;r.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))})()`);
  await wait(500);
  const stats = await run(`new Promise((res)=>{const ts=[];const t0=performance.now();
    const f=(t)=>{ts.push(t); if(performance.now()-t0<4000) requestAnimationFrame(f); else res(ts);};
    requestAnimationFrame(f);})`);
  const d = [];
  for (let i = 1; i < stats.length; i++) d.push(stats[i] - stats[i - 1]);
  d.sort((a, b) => a - b);
  const q = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(1);
  const over26 = d.filter((x) => x > 26).length;
  console.log(label.padEnd(14) + 'frames=' + d.length + '  p50=' + q(0.5) + 'ms  p95=' + q(0.95) + 'ms  worst=' + d[d.length - 1].toFixed(1) + 'ms  >26ms=' + over26);
  win.destroy(); app.exit(0);
});
