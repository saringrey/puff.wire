const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, which = process.argv[2] || 'stage', tmp = '/private/tmp/puffwire-code-font-' + which;
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, which === 'baseline' ? 'baseline/dist' : 'stage/dist'), tmp, { recursive: true });
app.setPath('userData', '/private/tmp/puffwire-code-font-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await wait(2600);
    await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.orb').click()`); await wait(600);
    await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`); await wait(1900);
    await run(`window.dispatchEvent(new PointerEvent('pointerup'))`); await wait(1400);
    console.log(await run(`(async()=>{
      await document.fonts.ready;
      const r=document.querySelector('#greywire-intro').shadowRoot;
      const el=r.querySelector('.gw-split>span');
      if(!el) throw Error('No splash wordmark');
      const fam=getComputedStyle(el).fontFamily;
      if(!/Code/.test(fam)) throw Error('Splash wordmark not Code: '+fam);
      if(!document.fonts.check('16px "Code"')) throw Error('Code face not loaded');
      return 'Splash wordmark renders in Code ('+fam+')';
    })()`));
    fs.writeFileSync(path.join(dir, 'code-splash.png'), (await win.webContents.capturePage()).toPNG());
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS code-font');
  } catch (e) { console.error('FAIL', e.message, errors); process.exitCode = 1; }
  finally { win.destroy(); app.exit(process.exitCode || 0); }
});