const fs=require('fs'),path=require('path');const {app,BrowserWindow,ipcMain}=require('electron');
app.setPath('userData','/private/tmp/greywire-concise-smoke');
ipcMain.handle('firmware-updater-state',()=>({open:false}));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:1280,height:820,webPreferences:{contextIsolation:true,sandbox:true,preload:path.resolve(__dirname,'../firmware-updater/smoke-preload.cjs')}});
 const errors=[];win.webContents.on('console-message',(_e,l,m)=>{if(l===3&&/Uncaught|ReferenceError|TypeError/.test(m))errors.push(m)});
 try{
  await win.loadFile(path.resolve(__dirname,'stage/dist/index.html'));
  await win.webContents.executeJavaScript(`localStorage.setItem('greywire.intro',JSON.stringify({done:true,colorway:'onyx'}))`);
  win.reload();await new Promise(r=>setTimeout(r,7000));
  const home=await win.webContents.executeJavaScript(`document.querySelector('.menu-hero').innerText`);
  if(!home.toLowerCase().includes('ready.')||home.includes('No cable')||home.includes('bring your sessions'))throw Error('Home copy regression: '+home);
  fs.writeFileSync(path.join(__dirname,'home.png'),(await win.webContents.capturePage()).toPNG());
  const result=await win.webContents.executeJavaScript(`(async()=>{
   const wait=()=>new Promise(r=>setTimeout(r,150));const assert=(x,m)=>{if(!x)throw Error(m)};
   const tab=text=>{const e=[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent.includes(text));assert(e,'Missing tab '+text);e.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));e.click()};
   tab('Lighting');await wait();const select=document.querySelector('#studio-source');assert(select,'Missing source chooser');const sources=[...select.options].map(x=>x.value);assert(sources.length===10,'Sources lost');
   const counts={};for(const source of sources){Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,source);select.dispatchEvent(new Event('change',{bubbles:true}));await wait();const body=document.querySelector('.studio-editor-body');assert(body,'Editor failed');counts[source]=body.querySelectorAll('button,input,select,[role=slider]').length;if(source==='audio')assert(body.querySelector('[aria-label="Music visual preset"]').children.length===12,'Music presets lost')}
   tab('Settings');await wait();const categories=[...document.querySelectorAll('.settings-categories button')];assert(categories.length===5,'Categories lost');for(const e of categories){e.click();await wait();assert([...document.querySelectorAll('.settings-content>section')].filter(x=>!x.hidden).length===1,'Category visibility')};categories.find(x=>x.textContent.includes('Mac')).click();await wait();
   assert(document.querySelector('#settings-mac').textContent.includes('Power saver'),'Mac controls missing');const replay=document.querySelector('.replay-setup');assert(replay && replay.getBoundingClientRect().height,'Replay not reachable');replay.click();await wait();
   const intro=document.querySelector('#greywire-intro');assert(intro?.shadowRoot,'Replay did not open setup');await new Promise(r=>setTimeout(r,2500));assert(intro.shadowRoot.querySelector('.orb'),'Setup start button missing');
   return {sources,counts,categories:categories.length,replayOpensSetup:true};
  })()`);
  await new Promise(r=>setTimeout(r,400));fs.writeFileSync(path.join(__dirname,'replay.png'),(await win.webContents.capturePage()).toPNG());
  if(errors.length)throw Error(errors.join('\n'));
  console.log(JSON.stringify({passed:true,home,...result,errors}));
 }catch(e){fs.writeFileSync(path.join(__dirname,'failure.png'),(await win.webContents.capturePage()).toPNG());console.error(e);process.exitCode=1}
 finally{win.destroy();app.exit(process.exitCode||0)}
});
