const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/greywire-ui-audit';
fs.rmSync(tmp, { recursive: true, force:true });
fs.cpSync(path.join(dir, 'baseline/dist'), tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__audit={device:Ie,settings:je,lighting:qe,session:Mt,intro:oi,leave:MD};');
app.setPath('userData', '/private/tmp/greywire-ui-audit-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = s => win.webContents.executeJavaScript(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async n => fs.writeFileSync(path.join(dir, 'audit-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = s => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;${s}})()`);
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await wait(3500); await shot('01-gate');
    console.log('GATE TEXT', await intro(`return r.querySelector('.mono-gate').innerText.replace(/\\n/g,'|')`));
    await intro(`r.querySelector('.orb').click()`); await wait(700); await shot('02-hold');
    await intro(`r.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`); await wait(1900);
    await run(`window.dispatchEvent(new PointerEvent('pointerup'))`); await wait(1200); await shot('03-hero');
    console.log('HERO TEXT', await intro(`const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');return s.innerText.replace(/\\n/g,'|')`));
    console.log('HERO OVERLAP', await intro(`const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');const cue=s.querySelector('.scroll-cue').parentElement.getBoundingClientRect(),rail=r.querySelector('.mono-steps').getBoundingClientRect();return {cue:[cue.top,cue.bottom],rail:[rail.top,rail.bottom],overlap:cue.bottom>rail.top&&cue.top<rail.bottom}`));
    await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('button').click()`); await wait(1200); await shot('04-setup-first');
    await run(`window.__audit.device.setState({connect:async()=>window.__audit.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:['Daily','Evening','Night','Low'].map((name,slot)=>({slot,name,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,voltageV:3.9,voltageIsEstimate:true,powerW:null,dutyPct:null,dabs:120,chamber:'3DXL',resistanceOhm:null,firmware:'1.0',rssi:null,model:'Peak Pro',serial:'TEST',targetF:null,timeRemainingS:null,totalTimeS:null,ledBrightness:1,stealth:false}})});document.querySelector('#greywire-intro').shadowRoot.querySelector('.mono-allow').click()`); await wait(1800);
    for (let i = 0; i < 3; i++) { await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('.mono-decline').click()`); await wait(1700); }
    await shot('05-ready');
    await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('.orb').click()`); await wait(2200);
    await run(`window.dispatchEvent(new PointerEvent('pointermove',{clientX:400,clientY:400}))`); await wait(300);
    await shot('06-device');
    const tab = async name => { await run(`(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes('${name}'));t.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));t.click()})()`); await wait(700); };
    await tab('Session'); await shot('07-session');
    await tab('Lighting'); await shot('08-lighting');
    await tab('Settings'); await shot('09-settings');
    await tab('Device'); await wait(2600); await shot('10-device-idle');
    console.log('COLORS', await run(`(()=>{const seen={};const chroma=c=>{const m=c.match(/rgba?\\(([^)]*)\\)/);if(!m)return false;const [r,g,b,a]=m[1].split(',').map(Number);if(a===0)return false;return Math.max(r,g,b)-Math.min(r,g,b)>18};for(const el of document.querySelectorAll('*')){const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;const s=getComputedStyle(el);for(const prop of ['color','backgroundColor','borderTopColor','outlineColor']){const c=s[prop];if(chroma(c)){const k=prop+' '+c;seen[k]=seen[k]||[];if(seen[k].length<3)seen[k].push(el.className&&el.className.baseVal!==undefined?el.className.baseVal:String(el.className).slice(0,40))}}}return seen})()`));
    await run(`window.__audit.device.setState({telemetry:null,connection:'DISCONNECTED'})`); await wait(600); await shot('11-offline');
    if (errors.length) throw Error(errors.join('\n'));
    console.log('AUDIT CAPTURED, no runtime errors');
  } catch (e) { await shot('failure'); console.error(e, errors); process.exitCode = 1; } finally { win.destroy(); app.exit(process.exitCode || 0); }
});