const fs=require('fs'),path=require('path'),asar=require('../../peak-desktop/node_modules/@electron/asar'),{app,BrowserWindow,ipcMain}=require('electron');
const dir=__dirname,label=process.argv[2]||'candidate',tmp='/private/tmp/greywire-motion-quality-'+label,archive=path.join(dir,label==='baseline'?'before-app.asar':'app.asar');fs.rmSync(tmp,{recursive:true,force:true});asar.extractAll(archive,tmp);
const file=path.join(tmp,'dist/index.html'),html=fs.readFileSync(file,'utf8'),entry=html.match(/src="\.\/(.*?)"/)[1];
fs.writeFileSync(file,html.replace('<head>','<head><script>'+fs.readFileSync(path.join(dir,'probe.js'),'utf8')+'</script>'));
fs.appendFileSync(path.join(tmp,'dist',entry),'\nwindow.__quality={device:Ie,settings:je,lighting:qe,session:Mt,intro:oi,leave:MD};');
app.setPath('userData','/private/tmp/greywire-quality-'+Date.now());ipcMain.handle('firmware-updater-state',()=>({open:false}));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1280,height:820,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false,preload:path.resolve(dir,'../firmware-updater/smoke-preload.cjs')}}),errors=[],checks=[],notes={};
 win.webContents.on('console-message',(_e,l,m)=>{if(l===3&&/Uncaught|ReferenceError|TypeError/.test(m))errors.push(m)});
 const run=s=>win.webContents.executeJavaScript(s),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const check=async(name,code)=>{try{const result=await run(code);checks.push({name,pass:!!result});console.log((result?'PASS ':'FAIL ')+name)}catch(e){checks.push({name,pass:false,error:String(e)});console.log('FAIL '+name+' '+e)}};
 const tab=async name=>{await run(`(()=>{const b=[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes(${JSON.stringify(name)}));b.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));b.click()})()`);};
 try{
 await win.loadFile(file);await wait(600);await run(`__quality.leave();__quality.intro.getState().finish();__quality.device.setState({connection:'CONNECTED',telemetry:{deviceName:'Peak Pro',profiles:['Daily','Evening','Night','Low'].map((name,slot)=>({slot,name,tempF:490,durationS:45})),phase:'IDLE',batteryPct:80,tempF:72,activeSlot:0,charging:false,voltageV:3.9,voltageIsEstimate:true,powerW:null,dutyPct:null,dabs:120,chamber:'3DXL',resistanceOhm:null,firmware:'1.0',rssi:null,model:'Peak Pro',serial:'TEST',targetF:null,timeRemainingS:null,totalTimeS:null,stealth:false}})`);await wait(1200);
 await tab('Settings');await wait(700);await run(`document.querySelectorAll('.chapter-rail button')[1].click()`);await wait(120);
 await check('One chapter body; no duplicated outgoing controls',`document.querySelectorAll('.chapter-body').length===1&&!document.querySelector('.chapter-leave')`);
 await check('Chapter controls readable after 120ms without blur',`(()=>{const elements=[...document.querySelectorAll('.chapter-enter .chapter-body input,.chapter-enter .chapter-body button,.chapter-enter .chapter-body select')];return elements.length>0&&elements.every(e=>{let opacity=1;for(let n=e;n&&n!==document.body;n=n.parentElement){const c=getComputedStyle(n);opacity*=Number(c.opacity);if(/blur/.test(c.filter))return false}return opacity>.90})})()`);
 await run(`{const b=[...document.querySelectorAll('.chapter-rail button')];for(let i=0;i<b.length;i++)b[i].click()}`);await wait(300);
 await check('Rapid chapter navigation settles on final target',`document.querySelector('.chapter-rail button[aria-current=step]')?.textContent.trim()==='Startup'&&document.querySelectorAll('.chapter-enter').length===1`);
 // Edit and focus must remain responsive while navigating the new chapter wrapper.
 await run(`document.querySelector('.chapter-rail button').click()`);await wait(300);
 await check('Inputs keep native page keys while editing',`(()=>{const e=document.querySelector('input[aria-label=Nickname]');e.focus();const before=document.querySelector('.chapter-rail button[aria-current=step]').textContent;e.dispatchEvent(new KeyboardEvent('keydown',{key:'PageDown',bubbles:true,cancelable:true}));return document.activeElement===e&&document.querySelector('.chapter-rail button[aria-current=step]').textContent===before})()`);
 await tab('Session');await wait(350);await run(`document.querySelector('[aria-controls=session-details]').click()`);await wait(300);
 await check('Session details expand within 300ms',`document.querySelector('.session-details-shell').getAttribute('data-open')==='true'&&document.querySelector('#session-details').children.length>0`);
 await run(`document.querySelector('[aria-controls=session-details]').click()`);await wait(330);
 await check('Session details finish closing and release chart content',`document.querySelector('.session-details-shell').getAttribute('data-open')==='false'&&document.querySelector('#session-details').children.length===0`);
 await tab('Device');await wait(300);await run(`__quality.device.setState({telemetry:{...__quality.device.getState().telemetry,tempF:99}})`);await wait(220);
 await check('Live temperature keeps its display hierarchy',`parseFloat(getComputedStyle(document.querySelector('.menu-temperature')).fontSize)>=60&&parseFloat(getComputedStyle((document.querySelector('.menu-temperature').firstChild.nodeType===Node.TEXT_NODE?document.querySelector('.menu-temperature'):document.querySelector('.menu-temperature').firstElementChild)).fontSize)>=60`);
 await check('Live temperature reaches new value within 220ms',`document.querySelector('.menu-temperature').textContent.includes('99')`);
 // Palette: avoid activating an action; test focus, rapid arrows and the exit lifecycle.
 await run(`(()=>{const b=[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent.includes('Device'));b.focus();window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true,cancelable:true}))})()`);await wait(80);
 await check('Command palette accepts input immediately',`document.activeElement?.getAttribute('aria-label')==='Search actions'`);
 await run(`document.querySelector('[aria-label="Search actions"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))`);
 await check('Palette keeps Tab focus inside the active action',`document.activeElement?.getAttribute('role')==='option'&&document.activeElement.getAttribute('aria-selected')==='true'`);
 await run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))`);
 await check('Palette cycles Tab back to search',`document.activeElement?.getAttribute('aria-label')==='Search actions'`);
 await run(`(()=>{const e=document.querySelector('[aria-label="Search actions"]');for(let i=0;i<20;i++)e.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))})()`);await wait(80);
 await check('Keyboard palette selection remains visible',`(()=>{const e=document.querySelector('[role=option][aria-selected=true]'),l=e.closest('[role=listbox]'),a=e.getBoundingClientRect(),b=l.getBoundingClientRect();return a.top>=b.top-1&&a.bottom<=b.bottom+1})()`);
 await run(`document.querySelector('[aria-label="Search actions"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);await wait(220);
 await check('Palette closes and returns keyboard focus',`!document.querySelector('[aria-label="Command palette"]')&&document.activeElement?.getAttribute('role')==='tab'`);
 // Toggle reduced motion at runtime, rather than testing only initial media state.
 win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await wait(100);
 const hash=()=>run(`(()=>{const c=document.querySelector('.glyph-tide'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=3;i<a.length;i+=52)h=Math.imul(h^a[i],16777619);return h>>>0})()`),before=await hash();await wait(650);const after=await hash();checks.push({name:'Reduced motion freezes the decorative field at runtime',pass:before===after});
 await check('Reduced motion restores the native cursor',`!document.documentElement.classList.contains('gw-own-cursor')`);
 await tab('Session');await wait(70);await run(`document.querySelector('[aria-controls=session-details]').click()`);await wait(60);await run(`document.querySelector('[aria-controls=session-details]').click()`);await wait(100);
 await check('Reduced-motion details release resources without transition events',`document.querySelector('#session-details').children.length===0`);
 await run(`window.__motionHidden=true;document.dispatchEvent(new Event('visibilitychange'))`);await wait(100);await run('__motionProbe.start()');await wait(650);notes.hidden=await run('__motionProbe.stop()');checks.push({name:'Hidden window stops animation callbacks',pass:notes.hidden.loops.length===0});
 await run(`window.__motionHidden=false;document.dispatchEvent(new Event('visibilitychange'))`);await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await tab('Lighting');await wait(350);
 // Send real Chromium mouse input through an isolated webContents, not a simulated change handler.
 const slider=await run(`(()=>{const e=document.querySelector('.chapter-aside [role=slider]');if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),before:__quality.lighting.getState().brightness}})()`);
 if(slider){
  await run(`window.__sliderEvents=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])window.addEventListener(type,e=>__sliderEvents.push({type:e.type,x:e.clientX,y:e.clientY,buttons:e.buttons,pointerId:e.pointerId,target:e.target.getAttribute?.('role'),trusted:e.isTrusted}),true)`);
  notes.sliderTarget=await run(`(()=>{const e=document.querySelector('.chapter-aside [role=slider]'),r=e.getBoundingClientRect();const h=document.elementFromPoint(${slider.x},${slider.y});return {html:e.outerHTML,hit:h?.outerHTML?.slice(0,250),x:r.x,y:r.y,width:r.width,height:r.height}})()`);
  if(!win.webContents.debugger.isAttached())win.webContents.debugger.attach('1.3');
  await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:slider.x,y:slider.y});
  await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,x:slider.x,y:slider.y});
  await wait(60);
  await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:slider.x-70,y:slider.y});
  await wait(60);
  await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:slider.x-70,y:slider.y});
  await wait(180);const value=await run('__quality.lighting.getState().brightness');checks.push({name:'Brightness drag updates the lighting value promptly',pass:value!==slider.before});notes.slider={before:slider.before,after:value};notes.pointerEvents=await run('window.__sliderEvents');
  win.webContents.debugger.detach();win.hide();
 }else checks.push({name:'Brightness slider remains reachable',pass:false});
 await wait(500);fs.writeFileSync(path.join(dir,label+'-quality.png'),(await win.webContents.capturePage()).toPNG());
 }catch(e){errors.push(String(e));console.error(e)}finally{const result={label,checks,notes,errors};fs.writeFileSync(path.join(dir,label+'-quality.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({passed:checks.filter(x=>x.pass).length,total:checks.length,errors,notes:notes.slider}));win.destroy();app.exit(errors.length||checks.some(x=>!x.pass)?1:0)}
});
