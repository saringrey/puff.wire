const fs = require('node:fs');
const path = require('node:path');
const {app, BrowserWindow} = require('electron');
app.setPath('userData', '/private/tmp/puff-studio-settings-smoke');
app.whenReady().then(async () => {
  const win = new BrowserWindow({show:false,width:1280,height:820,webPreferences:{preload:path.resolve(__dirname,'../firmware-updater/smoke-preload.cjs'),sandbox:true,contextIsolation:true}});
  const errors=[];
  win.webContents.on('console-message',(_e,level,message)=>{if(level===3 && /TypeError|ReferenceError|Uncaught/.test(message)) errors.push(message)});
  try {
    await win.loadFile(path.resolve(__dirname,'../dist/index.html'));
    await win.webContents.executeJavaScript(`localStorage.setItem('greywire.intro',JSON.stringify({done:true,colorway:'onyx'}))`);
    await win.reload();
    await new Promise(r=>setTimeout(r,6500));
    const result=await win.webContents.executeJavaScript(`(async()=>{
      const wait=()=>new Promise(r=>setTimeout(r,150));
      const assert=(x,msg)=>{if(!x)throw Error(msg)};
      const tab=name=>{const el=[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent.includes(name));assert(el,'Missing tab '+name);el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));el.click()};
      tab('Lighting');await wait();
      const select=document.querySelector('#studio-source');assert(select,'Source chooser missing');
      const sources=[...select.options].map(x=>x.value);assert(sources.length===10,'Lost a source');
      const controls={};
      for(const source of sources){
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,source);select.dispatchEvent(new Event('change',{bubbles:true}));await wait();
        assert(document.querySelector('.studio-editor-body'),'Editor crashed: '+source);
        controls[source]=document.querySelector('.studio-editor-body').querySelectorAll('button,input,select,[role=slider]').length;
        if(source==='audio')assert(document.querySelector('[aria-label="Music visual preset"]').children.length===12,'Lost music preset');
      }
      select.value='preset';select.dispatchEvent(new Event('change',{bubbles:true}));await wait();
      const details=document.querySelector('.studio-utilities');details.open=true;await wait();
      assert(details.textContent.includes('Sleep timer'),'Sleep missing');assert(details.textContent.includes('Desk art'),'Desk art missing');details.open=false;
      tab('Settings');await wait();
      const buttons=[...document.querySelectorAll('.settings-categories button')];assert(buttons.length===5,'Missing category');
      const counts={};for(const button of buttons){button.click();await wait();const panels=[...document.querySelectorAll('.settings-content > section')].filter(x=>!x.hidden);assert(panels.length===1,'Multiple categories visible');counts[button.textContent]=panels[0].querySelectorAll('input,select,button').length;}
      buttons[1].click();await wait();
      const theme=document.querySelector('[aria-label="Theme name"]');const before=theme;buttons[2].click();await wait();buttons[1].click();await wait();assert(document.querySelector('[aria-label="Theme name"]')===before,'Settings remounted');
      assert(document.documentElement.scrollWidth<=innerWidth,'Horizontal overflow');
      return {sources,controls,categories:counts,settingsRetainState:true};
    })()`);
    fs.writeFileSync(path.join(__dirname,'settings.png'),(await win.webContents.capturePage()).toPNG());
    await win.webContents.executeJavaScript(`document.querySelector('[role=tab][value=lighting]')?.click();[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent.includes('Lighting')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}))`);
    await new Promise(r=>setTimeout(r,400));
    fs.writeFileSync(path.join(__dirname,'lighting.png'),(await win.webContents.capturePage()).toPNG());
    win.setSize(1000,720);await new Promise(r=>setTimeout(r,300));
    const overflow=await win.webContents.executeJavaScript(`document.documentElement.scrollWidth>innerWidth`);
    if(overflow)throw Error('Narrow window overflow');
    if(errors.length)throw Error(errors.join('\n'));
    console.log(JSON.stringify({passed:true,...result,errors}));
  } catch(e){fs.writeFileSync(path.join(__dirname,'failure.png'),(await win.webContents.capturePage()).toPNG());console.error(e);process.exitCode=1}
  finally {win.destroy();app.exit(process.exitCode||0)}
});
