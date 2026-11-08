const fs = require('fs'), path = require('path'), { app, BrowserWindow, ipcMain } = require('electron');
const dir = __dirname, tmp = '/private/tmp/greywire-clean-test';
fs.rmSync(tmp, { recursive: true, force: true });
fs.cpSync(path.join(dir, 'stage/dist'), tmp, { recursive: true });
const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), entry = html.match(/src="\.\/(.*?)"/)[1];
fs.appendFileSync(path.join(tmp, entry), '\nwindow.__clean={device:Ie,settings:je,lighting:qe,session:Mt,intro:oi,leave:MD,accent:gwAccent,readable:gwReadable,presets:li};');
app.setPath('userData', '/private/tmp/greywire-clean-profile-' + Date.now());
ipcMain.handle('firmware-updater-state', () => ({ open: false }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true, sandbox: true, preload: path.resolve(dir, '../firmware-updater/smoke-preload.cjs') } });
  const errors = [];
  win.webContents.on('console-message', (_e, l, m) => { if (l === 3 && /Uncaught|ReferenceError|TypeError/.test(m)) errors.push(m); });
  const run = s => win.webContents.executeJavaScript(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const shot = async n => fs.writeFileSync(path.join(dir, 'clean-' + n + '.png'), (await win.webContents.capturePage()).toPNG());
  const intro = s => run(`(()=>{const r=document.querySelector('#greywire-intro').shadowRoot;return (${s})})()`);
  const tab = async name => { await run(`(()=>{const t=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes('${name}'));t.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));t.click()})()`); await wait(700); };
  try {
    await win.loadFile(path.join(tmp, 'index.html')); await wait(3500); await shot('gate');
    console.log(await intro(`(()=>{const w=[...r.querySelectorAll('.mono-gate-stack .mono-gate-word')];if(w.map(x=>x.textContent).join('/')!=='FREE/YOUR/PEAK')throw Error('Gate stack wrong: '+w.map(x=>x.textContent));const tops=w.map(x=>x.getBoundingClientRect().top);if(!(tops[0]<tops[1]&&tops[1]<tops[2]))throw Error('Gate not stacked');if(!['normal','0px'].includes(getComputedStyle(w[0]).wordSpacing))throw Error('Word spacing still collapsed');const orb=r.querySelector('.orb').getBoundingClientRect();if(orb.top<tops[2])throw Error('Orb not below stack');return 'Gate stacks FREE / YOUR / PEAK with the orb below'})()`));
    await intro(`r.querySelector('.orb').click()`); await wait(700);
    await intro(`r.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`); await wait(1900);
    await run(`window.dispatchEvent(new PointerEvent('pointerup'))`); await wait(1200); await shot('setup-arrow');
    console.log(await intro(`(()=>{const s=[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false');const arrow=s.querySelector('.mono-scroll-arrow');if(!arrow||arrow.tagName.toLowerCase()!=='svg')throw Error('No drawn scroll arrow');const cue=s.querySelector('.mono-scroll-arrow').closest('div').getBoundingClientRect(),rail=r.querySelector('.mono-steps').getBoundingClientRect();if(cue.bottom>rail.top)throw Error('Scroll cue still overlaps rail');if(cue.top<innerHeight/2)throw Error('Scroll cue not anchored near the bottom: '+cue.top);const line=s.querySelector('[data-line]');if(!['normal','0px'].includes(getComputedStyle(line).wordSpacing))throw Error('Hero word spacing collapsed');if(getComputedStyle(arrow).animationName!=='gw-nudge-down')throw Error('Arrow not animated');return 'Scroll arrow clears the step rail and animates'})()`));
    await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('button').click()`); await wait(1000);
    await run(`window.__clean.device.setState({connect:async()=>window.__clean.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:['Daily','Evening','Night','Low'].map((name,slot)=>({slot,name,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,voltageV:3.9,voltageIsEstimate:true,powerW:null,dutyPct:null,dabs:120,chamber:'3DXL',resistanceOhm:null,firmware:'1.0',rssi:null,model:'Peak Pro',serial:'TEST',targetF:null,timeRemainingS:null,totalTimeS:null,ledBrightness:1,stealth:false}})});document.querySelector('#greywire-intro').shadowRoot.querySelector('.mono-allow').click()`); await wait(1800);
    for (let i = 0; i < 3; i++) { await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('.mono-decline').click()`); await wait(1700); }
    await intro(`[...r.querySelectorAll('section')].find(x=>x.getAttribute('aria-hidden')==='false').querySelector('.orb').click()`); await wait(2200);
    await run(`window.dispatchEvent(new PointerEvent('pointermove',{clientX:400,clientY:400}))`); await wait(300);
    console.log(await run(`(()=>{const c=window.__clean,accent=c.accent();const root=getComputedStyle(document.documentElement);if(root.getPropertyValue('--gw-accent').trim()!==accent)throw Error('Accent var not published');const dot=getComputedStyle(document.querySelector('.menu-status-dot')).backgroundColor;const rgb=accent.match(/\\w\\w/g).map(x=>parseInt(x,16));if(dot!=='rgb('+rgb.join(', ')+')')throw Error('Status dot not profile accent: '+dot+' vs '+accent);const temp=getComputedStyle(document.querySelector('.menu-temperature')).color;if(temp!=='rgb(245, 247, 248)')throw Error('Temperature not solid white: '+temp);const digit=getComputedStyle(document.querySelector('.menu-temperature>span')).webkitTextFillColor;if(digit!=='rgb(245, 247, 248)')throw Error('Numeral glyph fill not white: '+digit);const launch=document.querySelector('.electric-launch');if(!launch||!launch.querySelector('svg.electric-edge'))throw Error('Launch edge missing');return 'Accent drives status; numerals solid white; accent='+accent})()`));
    const box = await run(`(()=>{const r=document.querySelector('.electric-launch').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await win.webContents.sendInputEvent({ type: 'mouseMove', x: box.x, y: box.y }); await wait(450);
    console.log(await run(`(()=>{const s=getComputedStyle(document.querySelector('.electric-launch'));if(!s.animationName.includes('gw-launch-sheen'))throw Error('No hover animation: '+s.animationName);if(!/matrix/.test(s.transform)||s.transform.includes('-2')===false)throw Error('No hover lift: '+s.transform);return 'Launch hover lifts and sweeps'})()`));
    await shot('device-hover');
    await win.webContents.sendInputEvent({ type: 'mouseMove', x: 5, y: 5 }); await wait(300);
    await tab('Session'); await shot('session');
    console.log(await run(`(()=>{const sel=document.querySelector('.session-profile[aria-pressed=true]');const border=getComputedStyle(sel).borderTopColor;const accent=window.__clean.accent();const rgb=accent.match(/\\w\\w/g).map(x=>parseInt(x,16));const mix=getComputedStyle(sel).borderTopColor;if(!border.includes(rgb[0])&&!mix.includes(rgb[0]))throw Error('Selected profile not accent: '+border);const other=document.querySelector('.session-profile:not([aria-pressed=true]) .session-profile-dot');if(getComputedStyle(other).backgroundColor!=='rgb(125, 131, 138)')throw Error('Idle profile dot not neutral');return 'Session selection uses the profile accent'})()`));
    await tab('Settings'); await shot('settings');
    await tab('Lighting');
    console.log(await run(`(()=>{const c=window.__clean,before=c.accent();c.lighting.setState({source:'preset',presetId:'sunset'});const after=c.accent();if(before===after)throw Error('Accent did not follow the selected profile');const p=c.presets.find(x=>x.id==='sunset');const want=c.readable(p.swatch[1]??p.swatch[0]);if(after!==want)throw Error('Accent is not the readable profile color: '+after+' vs '+want);if(getComputedStyle(document.documentElement).getPropertyValue('--gw-accent').trim()!==after)throw Error('Root accent var stale');return 'Accent follows profile: '+before+' -> '+after})()`));
    await wait(450);
    console.log(await run(`(()=>{const rgb=window.__clean.accent().match(/\\w\\w/g).map(x=>parseInt(x,16));const dot=getComputedStyle(document.querySelector('.menu-status-dot')).backgroundColor;if(dot!=='rgb('+rgb.join(', ')+')')throw Error('Status dot did not follow: '+dot);return 'Status dot follows the live accent'})()`));
    await tab('Session');
    console.log(await run(`(()=>{const sel=document.querySelector('.session-profile[aria-pressed=true]');if(!sel)throw Error('No selected profile card');const rgb=window.__clean.accent().match(/\\w\\w/g).map(x=>parseInt(x,16));const want='rgb('+rgb.join(', ')+')';const border=getComputedStyle(sel).borderTopColor,dot=getComputedStyle(sel.querySelector('.session-profile-dot')).backgroundColor;if(border!==want)throw Error('Selected card border stale: '+border+' vs '+want);if(dot!==want)throw Error('Selected card dot stale: '+dot+' vs '+want);return 'Selected session card follows the live accent'})()`));
    await shot('session-sunset');
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS clean layer');
  } catch (e) { await shot('failure'); console.error(e, errors); process.exitCode = 1; } finally { win.destroy(); app.exit(process.exitCode || 0); }
});