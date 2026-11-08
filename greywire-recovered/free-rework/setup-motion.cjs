const fs=require('fs'),path=require('path'),asar=require('../../peak-desktop/node_modules/@electron/asar'),{app,BrowserWindow,ipcMain}=require('electron');
const dir=__dirname,tmp='/private/tmp/greywire-setup-motion';fs.rmSync(tmp,{recursive:true,force:true});asar.extractAll(path.join(dir,'app.asar'),tmp);const file=path.join(tmp,'dist/index.html');app.setPath('userData','/private/tmp/greywire-setup-motion-'+Date.now());ipcMain.handle('firmware-updater-state',()=>({open:false}));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1280,height:820,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false,preload:path.resolve(dir,'../firmware-updater/smoke-preload.cjs')}}),errors=[],checks=[];
 win.webContents.on('console-message',(_e,l,m)=>{if(l===3&&/Uncaught|ReferenceError|TypeError/.test(m))errors.push(m)});
 const run=s=>win.webContents.executeJavaScript(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(name,ok)=>{checks.push({name,pass:ok});console.log((ok?'PASS ':'FAIL ')+name)};
 try{
 await win.loadURL('about:blank');win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await win.loadFile(file);await wait(2800);
 check('Reduced-motion setup reaches its start gate',await run(`document.querySelector('#greywire-intro')?.shadowRoot.querySelector('.intro')?.dataset.phase==='gate'&&matchMedia('(prefers-reduced-motion: reduce)').matches`));
 await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.gw-hold-btn').click()`);await wait(100);
 await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`);await wait(200);await run(`window.dispatchEvent(new PointerEvent('pointercancel'))`);await wait(1800);
 check('Cancelled hold does not unlock the app',await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dataset.phase==='hold'`));
 await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}))`);for(let i=0;i<30;i++){if(await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dataset.phase==='tiers'`))break;await wait(100)}await run(`window.dispatchEvent(new PointerEvent('pointerup'))`);await wait(250);
 check('Reduced-motion hold completes without blocking setup',await run(`document.querySelector('#greywire-intro').shadowRoot.querySelector('.intro').dataset.phase==='tiers'`));
 win.setSize(1040,740);await wait(350);
 const image=await win.webContents.capturePage(),size=image.getSize(),bitmap=image.toBitmap(),scale=Math.sqrt(bitmap.length/(size.width*size.height*4)),width=Math.round(size.width*scale),height=Math.round(size.height*scale);let bright=0;const x0=Math.floor(width*.44),x1=Math.floor(width*.56),y0=Math.floor(height*.56),y1=Math.floor(height*.80);for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*width+x)*4;if(bitmap[i]>220&&bitmap[i+1]>220&&bitmap[i+2]>220)bright++}
 check('Reduced-motion rig redraws after resize',bright>1000);fs.writeFileSync(path.join(dir,'reduced-setup-resize.png'),image.toPNG());
 await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await wait(150);
 check('Motion can be re-enabled during setup',await run(`!matchMedia('(prefers-reduced-motion: reduce)').matches`));
 if(errors.length)throw Error(errors.join('\n'));
 }catch(e){errors.push(String(e));console.error(e)}finally{fs.writeFileSync(path.join(dir,'setup-motion-report.json'),JSON.stringify({checks,errors},null,2));win.destroy();app.exit(errors.length||checks.some(x=>!x.pass)?1:0)}
});
