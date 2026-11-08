// Development smoke test: no Bluetooth requests or heat commands are issued.
const fs=require('node:fs');
const path=require('node:path');
const electron=require('electron');
const {app,BrowserWindow}=electron;
const data='/private/tmp/greywire-firmware-smoke';
fs.mkdirSync(data,{recursive:true});app.setPath('userData',data);
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async()=>{
  const controller=new BrowserWindow({show:false,width:1200,height:800,webPreferences:{preload:path.join(__dirname,'smoke-preload.cjs'),contextIsolation:true,sandbox:true}});
  require('./main.cjs').installFirmwareUpdater(electron,()=>controller);
  const errors=[];controller.webContents.on('console-message',(_event,level,message)=>{if(level===3 && /TypeError|ReferenceError|Uncaught/.test(message))errors.push(message)});
  try {
    await controller.loadFile(path.resolve(__dirname,'../dist/index.html'));
    const result=await controller.webContents.executeJavaScript(`(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      await wait(3500);
      const skip=[...document.querySelectorAll('button')].find(e=>e.textContent==='Skip for now');if(skip)skip.click();
      await wait(1200);
      const entry=[...document.querySelectorAll('button')].find(e=>e.textContent==='Firmware');
      if(!entry)throw Error('Firmware entry missing');entry.click();await wait(100);
      const dialog=document.querySelector('.firmware-dialog');
      if(!dialog?.open)throw Error('Firmware dialog did not open');
      if(!dialog.textContent.includes('Reported version'))throw Error('Version missing');
      return {dialog:dialog.textContent, width:dialog.getBoundingClientRect().width, viewport:innerWidth};
    })()`);
    fs.writeFileSync(path.join(__dirname,'firmware-panel.png'),(await controller.webContents.capturePage()).toPNG());
    const sender={sender:controller.webContents,senderFrame:controller.webContents.mainFrame};
    // Launch via the same narrow preload API exercised by the product button.
    await controller.webContents.executeJavaScript(`document.querySelector('.firmware-launch').click();undefined`);
    await new Promise(resolve=>setTimeout(resolve,7000));
    const updater=BrowserWindow.getAllWindows().find(window=>window!==controller);
    if(!updater || !require('./main.cjs').isOfficial(updater.webContents.getURL()))throw Error('Official updater did not load');
    const state=await controller.webContents.executeJavaScript(`window.desktop.firmwareUpdaterState()`);
    if(!state.open)throw Error('Updater state not reserved');
    updater.destroy();
    await new Promise(resolve=>setTimeout(resolve,100));
    const closed=await controller.webContents.executeJavaScript(`window.desktop.firmwareUpdaterState()`);
    if(closed.open)throw Error('Updater state not released');
    if(errors.length)throw Error(errors.join('\n'));
    console.log(JSON.stringify({passed:true,result,officialURL:'https://puffco.app/',errors}));
  }catch(error){console.error(error);process.exitCode=1}
  finally{BrowserWindow.getAllWindows().forEach(window=>window.destroy());app.exit(process.exitCode || 0)}
});
