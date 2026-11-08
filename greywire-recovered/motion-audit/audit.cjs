const fs=require('fs'),path=require('path'),asar=require('../../peak-desktop/node_modules/@electron/asar'),{app,BrowserWindow,ipcMain}=require('electron');
const dir=__dirname,label=process.argv[2]||'baseline',archive=path.join(dir,label==='baseline'?'before-app.asar':'app.asar'),tmp='/private/tmp/greywire-motion-'+label;
fs.rmSync(tmp,{recursive:true,force:true});asar.extractAll(archive,tmp);
const file=path.join(tmp,'dist/index.html'),html=fs.readFileSync(file,'utf8'),entry=html.match(/src="\.\/(.*?)"/)[1];
fs.writeFileSync(file,html.replace('<head>','<head><script>'+fs.readFileSync(path.join(dir,'probe.js'),'utf8')+'</script>'));
fs.appendFileSync(path.join(tmp,'dist',entry),'\nwindow.__motionTest={device:Ie,settings:je,lighting:qe,session:Mt,intro:oi,leave:MD};');
app.setPath('userData','/private/tmp/greywire-motion-profile-'+label+'-'+Date.now());ipcMain.handle('firmware-updater-state',()=>({open:false}));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1280,height:820,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false,preload:path.resolve(dir,'../firmware-updater/smoke-preload.cjs')}}),errors=[],report={label,scenarios:{},transitions:[],errors};
 win.webContents.on('console-message',(_e,l,m)=>{if(l===3&&/Uncaught|ReferenceError|TypeError/.test(m))errors.push(m)});
 const run=s=>win.webContents.executeJavaScript(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),shot=async n=>fs.writeFileSync(path.join(dir,label+'-'+n+'.png'),(await win.webContents.capturePage()).toPNG());
 const sample=async(name,ms,action)=>{console.log('Sampling '+name);await run('__motionProbe.start()');if(action)await action();await wait(ms);const value=await run('__motionProbe.stop()');value.rafMs=+value.loops.reduce((sum,x)=>sum+x.total,0).toFixed(1);const process=app.getAppMetrics().find(x=>x.pid===win.webContents.getOSProcessId());value.rendererCPU=process?.cpu?.percentCPUUsage;report.scenarios[name]=value;console.log(name,JSON.stringify({...value,loops:value.loops.slice(0,3)}))};
 const tab=async text=>{await run(`(()=>{const e=[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent.includes(${JSON.stringify(text)}));if(!e)throw Error('Missing tab');e.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));e.click()})()`)};
 try{
 console.log('Loading isolated '+label);await win.loadFile(file);console.log('Loaded');console.log('Profiler ready');await wait(2200);
 await sample('setup-idle',1500);await shot('gate');
 await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.orb').click()`);await wait(300);
 await sample('unlock',2400,()=>run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`));await run(`window.dispatchEvent(new PointerEvent('pointerup'))`);await wait(300);await shot('unlock');
 await run(`(()=>{const x=__motionTest;x.leave();x.intro.getState().finish();x.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:['Daily','Evening','Night','Low'].map((name,slot)=>({slot,name,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,voltageV:3.9,voltageIsEstimate:true,powerW:null,dutyPct:null,dabs:120,chamber:'3DXL',resistanceOhm:null,firmware:'1.0',rssi:null,model:'Peak Pro',serial:'TEST',targetF:null,timeRemainingS:null,totalTimeS:null,ledBrightness:1,stealth:false}})})()`);await wait(1400);
 await sample('home-idle',1800);
 await sample('home-pointer',1800,()=>run(`window.__pointerTimer=setInterval(()=>{const t=performance.now()/350;window.dispatchEvent(new PointerEvent('pointermove',{clientX:640+Math.cos(t)*350,clientY:410+Math.sin(t)*220,pointerType:'mouse',bubbles:true}))},16);`));await run('clearInterval(__pointerTimer)');await shot('home');
 for(const name of ['Session','Lighting','Settings']){
  await sample('tab-'+name,900,()=>tab(name));await wait(250);
  const item=await run(`(()=>{const e=document.querySelector('[role=tabpanel][data-state=active]')||document.querySelector('.gw-stage:not([hidden])');return {name:${JSON.stringify(name)},animations:document.getAnimations().filter(a=>a.playState==='running').map(a=>({name:a.animationName,remaining:a.effect?.getComputedTiming().endTime,selector:a.effect?.target?.className})).slice(0,25)}})()`);report.transitions.push(item);
 }
 await run(`(()=>{const a=[...document.querySelectorAll('.chapter-rail button')];a[1].click()})()`);await wait(120);
 report.chapterAt120ms=await run(`(()=>{let e=document.querySelector('.chapter-enter .chapter-body'),opacity=1,filters=[];for(let n=e;n&&n!==document.body;n=n.parentElement){const c=getComputedStyle(n);opacity*=Number(c.opacity);if(c.filter!=='none')filters.push(c.filter)}return {opacity,filters,outgoingControls:document.querySelectorAll('.chapter-leave button,.chapter-leave input,.chapter-leave select').length}})()`);
 await sample('chapter-switch',1800,async()=>{
  await run(`window.__chapterTimer=setInterval(()=>{const a=[...document.querySelectorAll('.chapter-rail button')];const i=a.findIndex(x=>x.getAttribute('aria-current')==='step');a[(i+1)%a.length]?.click()},220)`);
 });await run('clearInterval(__chapterTimer)');await wait(900);await shot('settings');
 await tab('Lighting');await wait(1000);await sample('studio-idle',1600);await shot('studio');
 // Reduced motion and low-power are measured independently of full-motion data.
 await run(`window.__motionReduced=true;window.dispatchEvent(new CustomEvent('greywire:motion-policy'));`);await wait(500);const checksum=()=>run(`(()=>{const c=document.querySelector('.glyph-tide'),ctx=c?.getContext('2d');if(!ctx)return null;const a=ctx.getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=3;i<a.length;i+=52)h=Math.imul(h^a[i],16777619);return h>>>0})()`);const frozenBefore=await checksum();await sample('reduced-idle',1400);report.reducedGlyphFrozen=frozenBefore===await checksum();report.reducedAnimations=await run(`document.getAnimations().filter(a=>a.playState==='running').map(a=>a.animationName)`);
 await run(`window.__motionReduced=false;window.dispatchEvent(new CustomEvent('greywire:motion-policy'));window.__motionHidden=true;document.dispatchEvent(new Event('visibilitychange'));`);await wait(150);await sample('hidden-idle',1000);await run(`window.__motionHidden=false;document.dispatchEvent(new Event('visibilitychange'));`);
 if(errors.length)throw Error(errors.join('\n'));
 }catch(e){report.failure=String(e);console.error(e);await shot('failure');process.exitCode=1}
 finally{fs.writeFileSync(path.join(dir,label+'-report.json'),JSON.stringify(report,null,2));win.destroy();app.exit(process.exitCode||0)}
});
