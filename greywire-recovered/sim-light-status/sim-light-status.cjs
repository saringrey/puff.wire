/* Simulator Lighting Studio status harness.
   Run: ELECTRON_RUN_AS_NODE= ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ../greywire-recovered/sim-light-status/sim-light-status.cjs baseline|stage
   The baseline run must fail: Campfire preview animates but the status never resolves. */
const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, which = process.argv[2] || 'stage';
const src = path.join(dir, which === 'baseline' ? 'baseline/dist' : 'stage/dist');
const tmp = '/private/tmp/puffwire-sim-light-status-' + which;
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(src, tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__t={device:Ie,settings:je,session:Mt,intro:oi,leave:MD,lighting:qe};');
app.setPath('userData', '/private/tmp/puffwire-sim-light-status-profile-' + which + '-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (n) => fs.writeFileSync(path.join(dir, which + '-sim-light-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  try {
    await win.loadFile(path.join(tmp, 'index.html'));
    await wait(1200);
    await run(`(()=>{const x=window.__t;x.leave();x.intro.getState().finish()})()`);
    await wait(900);
    await run(`window.__sim.start()`);
    await wait(1200);
    console.log(await run(`(()=>{
      const d=window.__t.device.getState();
      if(d.connection!=='CONNECTED') throw Error('Simulator not connected: '+d.connection);
      if(!/sim/i.test(d.telemetry.deviceName)) throw Error('Not labelled simulator');
      return 'Simulator connected: '+d.telemetry.deviceName;
    })()`));

    await run(`(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes('Lighting'));if(!t)throw Error('No Lighting tab');t.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));t.click()})()`);
    await wait(700);
    await run(`(()=>{const b=[...document.querySelectorAll('.chapter-rail button')].find(e=>/Audio/i.test(e.textContent));if(!b)throw Error('No Audio chapter');b.click()})()`);
    await wait(500);
    console.log(await run(`(()=>{
      const tile=[...document.querySelectorAll('button[role=radio]')].find(e=>/Campfire/i.test(e.textContent));
      if(!tile) throw Error('No Campfire visual preset');
      tile.click();
      const s=window.__t.lighting.getState();
      if(s.audio.style!=='ember') throw Error('Campfire not selected: '+s.audio.style);
      return 'Campfire selected; preview style is ember';
    })()`));
    await wait(1500);
    await shot('campfire');
    console.log(await run(`(()=>{
      const d=window.__t.device.getState();
      const text=document.body.innerText;
      const waiting=(text.match(/Waiting for the first light frame[^\\n]*/)||['(none)'])[0];
      if(!d.lightStatus||d.lightStatus.ok!==true) throw Error('Simulator light status not resolved: '+JSON.stringify(d.lightStatus)+'; status text: '+waiting);
      if(!text.includes('Lighting live')) throw Error('Lighting Studio does not say live; status text: '+waiting);
      if(text.includes('Waiting for the first light frame')) throw Error('Lighting Studio still shows waiting copy: '+waiting);
      return 'Simulator Campfire preview resolves to Lighting live';
    })()`));
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS simulator light status (' + which + ')');
  } catch (e) {
    await shot('failure');
    console.error('FAIL', e.message, errors);
    process.exitCode = 1;
  } finally {
    win.destroy();
    app.exit(process.exitCode || 0);
  }
});
