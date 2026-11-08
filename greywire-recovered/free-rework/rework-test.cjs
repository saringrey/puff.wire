const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/puffwire-free-rework';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__t={device:Ie,settings:je,session:Mt,intro:oi,leave:MD,lighting:qe};');
app.setPath('userData', '/private/tmp/puffwire-free-rework-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (n) => fs.writeFileSync(path.join(dir, 'rework-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = (s) => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await wait(2600);
    console.log(await intro(`(()=>{
      const head=r.querySelector('.gw-gate-head'); if(!head) throw Error('No gate headline');
      if(head.textContent!=='freeyourpeak') throw Error('Headline not lowercase free your peak: '+head.textContent);
      const hr=head.getBoundingClientRect(); if(hr.left>innerWidth*0.3) throw Error('Headline not left');
      const free=r.querySelector('.gw-gate-freedom'); if(!free||!free.textContent.includes('three clicks')) throw Error('Freedom copy not three clicks');
      const fr=free.getBoundingClientRect(); if(fr.left<innerWidth*0.6) throw Error('Freedom copy not right');
      if(r.querySelector('.mono-gate [aria-pressed], .absolute.bottom-6.left-6')) throw Error('Sound toggle still present');
      return 'Gate: lowercase left headline, centre core, three-clicks right, no sound toggle';
    })()`));
    await shot('gate');
    await intro(`r.querySelector('.gw-hold-btn').click()`); await wait(500);
    await intro(`r.querySelector('.gw-hold-btn').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`);
    await wait(600);
    console.log(await intro(`(()=>{
      const c=parseFloat(r.querySelector('.intro').style.getPropertyValue('--gw-charge')||'0');
      if(!(c>0)) throw Error('Hold did not charge: '+c);
      return 'Press-hold core charges ('+c.toFixed(2)+')';
    })()`));
    await shot('hold');
    await wait(1600); await run(`window.dispatchEvent(new PointerEvent('pointerup'))`); await wait(1200);
    console.log(await intro(`(()=>{
      const btns=[...r.querySelectorAll('.mono-steps button')];
      if(btns.length!==5) throw Error('Expected 3 clicks + start + ready, got '+btns.length);
      btns[1].click(); return 'Three-click setup rail';
    })()`));
    await wait(700);
    console.log(await intro(`(()=>{
      const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');
      const h=sec.querySelector('h2').textContent;
      if(!/Device access permission/i.test(h)) throw Error('Step1 title: '+h);
      const panel=sec.querySelector('.mono-permission'); const bf=getComputedStyle(panel).backdropFilter||getComputedStyle(panel).webkitBackdropFilter;
      if(!/blur/.test(bf)) throw Error('Panel not blurred: '+bf);
      return 'Step 1 device access, glass blur panel';
    })()`));
    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');[...sec.querySelectorAll('button')].find(b=>/Connect later|Not now/.test(b.textContent)).click()})()`);
    await wait(900);
    console.log(await intro(`(()=>{
      const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');
      const h=sec.querySelector('h2').textContent;
      if(!/Audio reactivity/i.test(h)) throw Error('Step2 title: '+h);
      [...sec.querySelectorAll('button')].find(b=>/Allow/.test(b.textContent)).click(); return 'Step 2 audio reactivity grants music+album';
    })()`));
    await wait(900);
    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');const d=sec.querySelector('.mono-decline');if(d)d.click()})()`);
    await wait(900);
    console.log(await intro(`(()=>{
      const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');
      if(!/ready\?/i.test(sec.textContent)) throw Error('Not on ready');
      const checks=sec.querySelectorAll('.mono-summary .gw-check'); if(checks.length!==3) throw Error('Ready checkmarks: '+checks.length);
      const on=sec.querySelectorAll('.mono-summary .gw-on'); if(on.length<1) throw Error('No granted checkmark');
      const fam=getComputedStyle(sec.querySelector('.mono-ready-copy h2')).fontFamily; if(!/Code/.test(fam)) throw Error('Ready font not Code: '+fam);
      return 'Ready: Code face + granted checkmarks';
    })()`));
    await shot('ready');
    await intro(`(()=>{const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');s.querySelector('.orb').click();return 'entered'})()`);
    await wait(1800);
    await run(`window.__t.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:[0,1,2,3].map(slot=>({slot,name:'P'+slot,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,dabs:120,chamber:'3DXL'}})`);
    await wait(600);
    const tab = async (name) => { await run(`(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes(${JSON.stringify(name)}));t.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));t.click()})()`); await wait(700); };
    await tab('Lighting');
    console.log(await run(`(()=>{
      const rail=[...document.querySelectorAll('.chapter-rail button')].map(b=>b.textContent.trim());
      if(rail.length>4) throw Error('Too many categories: '+rail);
      if(!rail.some(x=>/Audio/.test(x))) throw Error('No Audio category: '+rail);
      if(rail.some(x=>/Album|Music/.test(x))) throw Error('Album/Music still a category: '+rail);
      return 'Lighting categories consolidated: '+rail.join(', ');
    })()`));
    await run(`(()=>{const b=[...document.querySelectorAll('.chapter-rail button')].find(x=>/Audio/.test(x.textContent));b.click()})()`); await wait(600);
    console.log(await run(`(()=>{
      const start=[...document.querySelectorAll('button')].find(b=>/Start listening/.test(b.textContent));
      const album=[...document.querySelectorAll('button')].find(b=>/Use album colours/.test(b.textContent));
      if(!start||!album) throw Error('Missing listening/album controls');
      const sr=start.getBoundingClientRect(), ar=album.getBoundingClientRect();
      if(ar.left<sr.right) throw Error('Album not right of Start listening');
      return 'Album art sits right of Start listening';
    })()`));
    await shot('lighting');
    await tab('Session');
    console.log(await run(`(()=>{
      const tb=document.querySelector('.session-toolbar'), nav=document.querySelector('.menu-navigation');
      if(!tb||!nav) throw Error('Missing toolbar/nav');
      if(!tb.classList.contains('gw-session-submenu')) throw Error('Toolbar not a sub-menu');
      const tr=tb.getBoundingClientRect(), nr=nav.getBoundingClientRect();
      if(tr.bottom>nr.top+1) throw Error('Sub-menu not above bottom nav');
      return 'Session tools sub-menu above bottom navigation';
    })()`));
    await shot('session');
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS free-rework');
  } catch (e) { await shot('failure'); console.error('FAIL', e.message, errors); process.exitCode = 1; }
  finally { win.destroy(); app.exit(process.exitCode || 0); }
});