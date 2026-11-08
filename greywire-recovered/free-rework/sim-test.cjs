const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, which = process.argv[2] || 'stage';
const src = path.join(dir, which === 'baseline' ? 'baseline/dist' : 'stage/dist');
const tmp = '/private/tmp/puffwire-sim-test-' + which;
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(src, tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__t={device:Ie,settings:je,session:Mt,intro:oi,leave:MD};');
app.setPath('userData', '/private/tmp/puffwire-sim-profile-' + which + '-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (n) => fs.writeFileSync(path.join(dir, which + '-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = (s) => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await wait(2600);
    console.log(await intro(`(()=>{
      const head=r.querySelector('.mono-intro-header');
      if(head && (head.textContent.trim() || head.querySelector('canvas,[role=img]'))) throw Error('Header wordmark still present');
      return 'Top-center wordmark removed';
    })()`));
    // gate -> hold -> tiers
    await intro(`r.querySelector('.gw-hold-btn').click()`); await wait(600);
    await intro(`r.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`); await wait(1900);
    await run(`window.dispatchEvent(new PointerEvent('pointerup'))`); await wait(1200);
    console.log(await intro(`(()=>{
      const split=r.querySelector('.gw-split');
      if(!split) throw Error('No split wordmark');
      const [a,b]=split.children; const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
      if(ra.right>=rb.left) throw Error('puff/wire overlap');
      const gap=rb.left-ra.right; if(gap<innerWidth*0.2) throw Error('Insufficient clearance for model: '+gap);
      const free=[...r.querySelectorAll('p')].find(p=>p.textContent.includes('three clicks to freedom'));
      if(!free) throw Error('Freedom copy missing');
      const fr=free.getBoundingClientRect(); if(fr.left<innerWidth*0.6) throw Error('Freedom copy not on right: '+fr.left);
      const scroll=[...r.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Scroll'));
      if(!scroll||/begin/i.test(scroll.textContent)) throw Error('Scroll cue not shortened');
      return 'Split wordmark clears model; freedom copy left; scroll cue short';
    })()`));
    await shot('splash');
    console.log(await intro(`(()=>{
      const nav=r.querySelector('.mono-steps'); const btns=[...nav.querySelectorAll('button')];
      if(btns.some(b=>b.disabled)) throw Error('Setup tiers still locked');
      btns[1].click(); return 'All setup tiers reachable without a device';
    })()`));
    await wait(700);
    console.log(await intro(`(()=>{
      const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');
      const labels=[...sec.querySelectorAll('button')].map(b=>b.textContent.trim());
      if(!labels.includes('Connect later')||!labels.includes('Try simulator')) throw Error('Missing browse/sim options: '+labels);
      return 'Bluetooth tier offers Connect later and Try simulator';
    })()`));
    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');[...sec.querySelectorAll('button')].find(b=>b.textContent.trim()==='Try simulator').click()})()`);
    await wait(1500);
    console.log(await run(`(()=>{
      const d=window.__t.device.getState();
      if(d.connection!=='CONNECTED') throw Error('Simulator not connected: '+d.connection);
      if(!/sim/i.test(d.telemetry.deviceName)) throw Error('Not labelled simulator');
      if(!document.getElementById('gw-sim-chip')) throw Error('No simulator chip');
      return 'Simulator connects and is clearly labelled';
    })()`));
    await run(`window.__sim.setBattery(15)`); await wait(300);
    console.log(await run(`(async()=>{
      const d=window.__t.device; await d.getState().runProfile(0);
      if(d.getState().session) throw Error('Low battery heat not gated');
      if(!/Battery 15%/.test(d.getState().notice||'')) throw Error('No battery warning notice');
      await d.getState().runProfile(0);
      if(!d.getState().session) throw Error('Confirm-again heat blocked');
      return 'Low-battery warning gates first heat, confirm proceeds';
    })()`));
    await run(`window.__t.settings.setState({cooldownReminderS:1})`);
    await run(`window.__t.device.getState().stopSession()`); await wait(1600);
    console.log(await run(`(()=>{
      if(!/Cooldown reminder/.test(window.__t.device.getState().notice||'')) throw Error('No cooldown reminder');
      return 'Cooldown reminder fires after session';
    })()`));
    await run(`window.__sim.stop()`); await wait(600);
    console.log(await run(`(()=>{
      if(window.__t.device.getState().connection==='CONNECTED') throw Error('Sim exit left connected');
      if(document.getElementById('gw-sim-chip')) throw Error('Chip remains after exit');
      return 'Simulator exits cleanly';
    })()`));
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS sim-cooldown (' + which + ')');
  } catch (e) { await shot('failure'); console.error('FAIL', e.message, errors); process.exitCode = 1; }
  finally { win.destroy(); app.exit(process.exitCode || 0); }
});