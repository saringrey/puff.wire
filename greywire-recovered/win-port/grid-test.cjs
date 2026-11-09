const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/puffwire-release-grid';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__t={device:Ie,settings:je,session:Mt,intro:oi,leave:MD,lighting:qe};');
app.setPath('userData', '/private/tmp/puffwire-release-grid-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = (s) => win.webContents.executeJavaScript(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (n) => fs.writeFileSync(path.join(dir, 'grid-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = (s) => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  // Fixed sleeps are unreliable under emulation; wait for the gate to actually exist.
  const ready = async (selector, limit = 30000) => {
    for (let t = 0; t < limit; t += 250) {
      if (await intro(`!!r.querySelector(${JSON.stringify(selector)})`)) return true;
      await wait(250);
    }
    throw Error('Timed out waiting for ' + selector);
  };
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await ready('.gw-press-cue');

    console.log(await intro(`(()=>{
      if (r.querySelector('.gw-hold-btn')) throw Error('Centre hold control still present');
      if (r.querySelector('.gw-gate-freedom')) throw Error('Freedom copy still on the gate');
      if (r.querySelector('.gw-freedom-code')) throw Error('Freedom copy showing on the main screen');
      const cue = r.querySelector('.gw-press-cue');
      if (!cue) throw Error('No press&hold cue');
      if (cue.textContent !== 'press&hold') throw Error('Cue copy: ' + cue.textContent);
      const cr = cue.getBoundingClientRect();
      if (Math.abs(cr.left + cr.width / 2 - innerWidth / 2) > 40) throw Error('Cue not centred: ' + cr.left);
      if (cr.top < innerHeight * 0.7) throw Error('Cue not near bottom: ' + cr.top);
      const cs = getComputedStyle(cue);
      if (!/gw-press-breathe/.test(cs.animationName)) throw Error('Cue not flashing: ' + cs.animationName);
      const cur = r.querySelector('.intro-cursor > span');
      if (!cur) throw Error('No cursor dot');
      const ccur = getComputedStyle(cur);
      if (!/gw-cursor-dither/.test(ccur.animationName)) throw Error('Cursor not dithered: ' + ccur.animationName);
      const blend = getComputedStyle(r.querySelector('.intro-cursor')).mixBlendMode;
      if (blend !== 'difference') throw Error('Cursor not negative: ' + blend);
      return 'Gate: no centre control, centred flashing press&hold, dithered negative cursor';
    })()`));
    await shot('gate');

    await intro(`r.querySelector('.mono-intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,clientX:720,clientY:450}))`);
    // The charge accrues per frame, so emulated hardware needs longer; poll instead of assuming a duration.
    const charge = async (limit = 8000) => {
      for (let t = 0; t < limit; t += 200) {
        const c = await intro(`parseFloat(r.querySelector('.intro').style.getPropertyValue('--gw-charge')||'0')`);
        if (c > 0) return c;
        await wait(200);
      }
      throw Error('Single press did not charge');
    };
    console.log('One continuous press charges the hold (' + (await charge()).toFixed(2) + ')');
    await shot('hold');
    const unlocked = async (limit = 20000) => {
      for (let t = 0; t < limit; t += 300) {
        if (await intro(`r.querySelector('.intro').dataset.phase==='hold'||r.querySelector('.intro').dataset.phase==='tiers'`) && await intro(`parseFloat(r.querySelector('.intro').style.getPropertyValue('--gw-charge')||'0')`) >= 1) return true;
        await wait(300);
      }
      return false;
    };
    await unlocked();
    await run(`window.dispatchEvent(new PointerEvent('pointerup'))`);
    for (let t = 0; t < 40; t++) { if (await intro(`r.querySelector('.intro').dataset.phase==='tiers'`)) break; await wait(300); }
    console.log(await intro(`(()=>{
      const btns = [...r.querySelectorAll('.mono-steps button')];
      if (btns.length !== 5) throw Error('Expected start + 3 clicks + ready, got ' + btns.length);
      btns[1].click(); return 'Reached the permission steps';
    })()`));
    await wait(800);

    console.log(await intro(`(()=>{
      const sec = [...r.querySelectorAll('section')].find((x) => x.getAttribute('aria-hidden') === 'false');
      const h = sec.querySelector('h2').textContent;
      if (h !== 'device access') throw Error('Step 1 title: ' + h);
      const allow = sec.querySelector('.mono-allow');
      const ac = getComputedStyle(allow);
      if (ac.backgroundColor !== 'rgb(8, 9, 10)') throw Error('Allow button not blacked out: ' + ac.backgroundColor);
      if (!/gw-btn-sweep/.test(getComputedStyle(allow, '::after').animationName)) throw Error('No light animation inside the button');
      const sim = sec.querySelector('.gw-plain-text');
      if (!sim || sim.textContent !== 'simulator') throw Error('Simulator is not plain text');
      const sc = getComputedStyle(sim);
      if (sc.borderTopWidth !== '0px' || sc.backgroundColor !== 'rgba(0, 0, 0, 0)') throw Error('Simulator still boxed');
      const free = r.querySelector('.gw-freedom-code');
      if (!free) throw Error('Freedom copy missing on the permission step');
      const fr = free.getBoundingClientRect();
      if (fr.left < innerWidth * 0.6) throw Error('Freedom copy not on the right');
      if (!/Code/.test(getComputedStyle(free).fontFamily)) throw Error('Freedom copy not Code: ' + getComputedStyle(free).fontFamily);
      if (getComputedStyle(free).display === 'none') throw Error('Freedom copy hidden');
      return 'Step 1: device access, black connect button with inner light, plain simulator text, Code freedom copy right';
    })()`));
    await shot('permission');

    const visibleTitle = `(()=>{const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');return s?s.querySelector('h2').textContent:null})()`;
    const seek = async (title, limit = 15000) => {
      for (let t = 0; t < limit; t += 250) {
        if (await intro(visibleTitle) === title) return true;
        await wait(250);
      }
      throw Error('Never reached "' + title + '", stuck on "' + (await intro(visibleTitle)) + '"');
    };

    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');sec.querySelector('.gw-plain-text').click()})()`);
    await seek('audio reactivity');
    console.log(await intro(`(()=>{
      const sec = [...r.querySelectorAll('section')].find((x) => x.getAttribute('aria-hidden') === 'false');
      const h = sec.querySelector('h2').textContent;
      if (h !== 'audio reactivity') throw Error('Step 2 title: ' + h);
      return 'Step 2: audio reactivity';
    })()`));
    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');sec.querySelector('.mono-allow').click()})()`);
    await seek('dab ready notification');
    console.log(await intro(`(()=>{
      const sec = [...r.querySelectorAll('section')].find((x) => x.getAttribute('aria-hidden') === 'false');
      const h = sec.querySelector('h2').textContent;
      if (h !== 'dab ready notification') throw Error('Step 3 title: ' + h);
      return 'Step 3: dab ready notification';
    })()`));
    await intro(`(()=>{const sec=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');const d=sec.querySelector('.mono-decline');if(d)d.click()})()`);
    const onReady = async (limit = 15000) => {
      for (let t = 0; t < limit; t += 250) {
        if (await intro(`(()=>{const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');return s&&/ready\\?/i.test(s.textContent)})()`)) return true;
        await wait(250);
      }
      throw Error('Never reached the ready screen; visible is "' + (await intro(visibleTitle)) + '"');
    };
    await onReady();
    console.log(await intro(`(()=>{
      if (r.querySelector('.gw-freedom-code')) throw Error('Freedom copy leaked onto the ready screen');
      const sec = [...r.querySelectorAll('section')].find((x) => x.getAttribute('aria-hidden') === 'false');
      const checks = sec.querySelectorAll('.mono-summary .gw-check');
      if (checks.length !== 3) throw Error('Ready checkmarks: ' + checks.length);
      return 'Ready screen: checkmarks intact, freedom copy gone';
    })()`));
    await shot('ready');

    await intro(`(()=>{const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');s.querySelector('.orb').click();return 'entered'})()`);
    await wait(1800);
    await run(`window.__t.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:[0,1,2,3].map(slot=>({slot,name:'P'+slot,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,dabs:120,chamber:'3DXL'}})`);
    await wait(600);
    const tab = async (name) => { await run(`(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes(${JSON.stringify(name)}));t.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));t.click()})()`); await wait(800); };

    await tab('Settings');
    console.log(await run(`(()=>{
      const rail = [...document.querySelectorAll('.chapter-rail button')].map((b) => b.textContent.trim());
      if (rail.some((x) => /Sound/i.test(x))) throw Error('Sound category still present: ' + rail);
      const chapters = document.querySelector('.chapters');
      if (Math.round(chapters.getBoundingClientRect().width) < 400) throw Error('Chapters not laid out');
      const cols = getComputedStyle(chapters).gridTemplateColumns.split(' ')[0];
      if (parseFloat(cols) < 140) throw Error('Category rail not enlarged: ' + cols);
      const sel = document.querySelector('.chapter-rail button[aria-current="step"]');
      if (!sel) throw Error('No selected category');
      if (!/gw-rail-shader/.test(getComputedStyle(sel, '::after').animationName)) throw Error('Selected category has no shader: ' + getComputedStyle(sel, '::after').animationName);
      const body = document.querySelector('.chapter-body');
      const pad = parseFloat(getComputedStyle(body).paddingInlineStart || getComputedStyle(body).paddingLeft);
      if (pad < 20) throw Error('Settings margin still cramped: ' + pad);
      const row = document.querySelector('.ch-row');
      const rr = row.getBoundingClientRect(), br = body.getBoundingClientRect();
      if (rr.left - br.left < 18) throw Error('Row text too close to the panel edge: ' + (rr.left - br.left));
      return 'Settings: no Sound, ' + Math.round(parseFloat(cols)) + 'px rail with shader, ' + Math.round(pad) + 'px panel padding';
    })()`));
    await shot('settings');

    console.log(await run(`(()=>{
      const want = ['Boost push', 'Boost hold', 'Warm swab target', 'Warm swab hold', 'End warning'];
      const txt = document.body.innerText;
      const missing = want.filter((w) => !txt.includes(w));
      if (missing.length) throw Error('Heat settings missing: ' + missing.join(', '));
      const ctl = document.querySelector('.gw-ctl');
      if (!ctl) throw Error('No slider control');
      if (ctl.innerText.includes('Boost push')) throw Error('Slider repeats the row label: ' + ctl.innerText);
      if (!/10/.test(ctl.innerText)) throw Error('Slider shows no value: ' + ctl.innerText);
      const dec = document.querySelector('.mono-decline');
      return 'Your Peak exposes ' + want.length + ' heat controls with a single label per row';
    })()`));
    await run(`(()=>{const b=[...document.querySelectorAll('.chapter-rail button')].find(x=>/Lights/.test(x.textContent));b.click()})()`); await wait(600);
    console.log(await run(`(()=>{
      if (!document.body.innerText.includes('Brightness ceiling')) throw Error('Brightness ceiling missing');
      const b=[...document.querySelectorAll('.chapter-rail button')].find(x=>/Look/.test(x.textContent));b.click();return 'ok';
    })()`)); await wait(600);
    console.log(await run(`(()=>{
      const txt = document.body.innerText;
      if (!txt.includes('Field density')) throw Error('Field density missing');
      if (!txt.includes('Field frame rate')) throw Error('Field frame rate missing');
      const b=[...document.querySelectorAll('.chapter-rail button')].find(x=>/Mac/.test(x.textContent));b.click();return 'ok';
    })()`)); await wait(600);
    console.log(await run(`(()=>{
      if (!document.body.innerText.includes('Telemetry rate')) throw Error('Telemetry rate missing');
      return 'Look, Lights and Mac carry the new controls';
    })()`));
    await shot('settings-look');

    console.log(await run(`(()=>{
      const before = window.__t.settings.getState().boostDeltaF;
      const slider = [...document.querySelectorAll('input[type="range"]')];
      return 'settings store reads boostDeltaF=' + before + ' (default 10)';
    })()`));

    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS release-grid');
  } catch (e) { await shot('failure'); console.error('FAIL', e.message, errors); process.exitCode = 1; }
  finally { win.destroy(); app.exit(process.exitCode || 0); }
});
