const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {installFirmwareUpdater,isOfficial} = require('./main.cjs');
function harness({failLoad=false}={}) {
  const handlers={}, windows=[], messages=[];
  const controller={isDestroyed:()=>false,webContents:{mainFrame:{},send:(...args)=>messages.push(args)}};
  const session={setPermissionRequestHandler(fn){this.request=fn},setPermissionCheckHandler(fn){this.check=fn}};
  let choose;
  class Window extends EventEmitter {
    constructor(options){super();this.options=options;this.destroyed=false;this.webContents=new EventEmitter();this.webContents.getURL=()=>this.url;this.webContents.setWindowOpenHandler=fn=>this.popup=fn;windows.push(this)}
    async loadURL(url){this.url=url;if(failLoad)throw Error('offline')}
    isDestroyed(){return this.destroyed}
    destroy(){this.destroyed=true;this.emit('closed')}
    show(){this.shown=true}
    focus(){this.focused=true}
  }
  installFirmwareUpdater({BrowserWindow:Window,ipcMain:{handle:(name,fn)=>handlers[name]=fn},session:{fromPartition:name=>{assert.equal(name,'persist:puffco-official-firmware');return session}},dialog:{showMessageBox:(_w,options)=>{session.chooser=options;return new Promise(resolve=>choose=resolve)}}},()=>controller);
  const event={sender:controller.webContents,senderFrame:controller.webContents.mainFrame};
  return {handlers,event,windows,messages,session,choose:response=>choose({response})};
}
test('only the official HTTPS origin is allowed',()=>{
  assert(isOfficial('https://puffco.app/#/home'));
  for(const url of ['http://puffco.app','https://puffco.app.evil.test','https://puffco.app@evil.test','file:///etc/passwd','javascript:alert(1)','https://puffco.app:8443'])assert(!isOfficial(url));
});
test('remote and subframe IPC calls cannot open the updater',async()=>{
  const h=harness();
  await assert.rejects(h.handlers['firmware-updater-open']({sender:{},senderFrame:{}}));
  await assert.rejects(h.handlers['firmware-updater-open']({...h.event,senderFrame:{}}));
  assert.equal(h.windows.length,0);
});
test('opens one isolated sandboxed official window with no preload',async()=>{
  const h=harness();
  assert.deepEqual(await h.handlers['firmware-updater-open'](h.event),{open:true});
  const w=h.windows[0], prefs=w.options.webPreferences;
  assert.equal(w.url,'https://www.puffco.app/');
  assert.equal(prefs.sandbox,true);assert.equal(prefs.contextIsolation,true);assert.equal(prefs.nodeIntegration,false);assert.equal(prefs.webSecurity,true);assert.equal(prefs.preload,undefined);
  await h.handlers['firmware-updater-open'](h.event);
  assert.equal(h.windows.length,1);assert(w.focused);
  let prevented=false;
  w.webContents.emit('will-navigate',{preventDefault:()=>prevented=true},'https://evil.test');
  assert(prevented);
  assert.deepEqual(w.popup({url:'https://evil.test'}),{action:'deny'});
  w.destroy();assert.deepEqual(h.handlers['firmware-updater-state'](h.event),{open:false});
});
test('Bluetooth requires explicit device selection and cancels on close',async()=>{
  const h=harness();await h.handlers['firmware-updater-open'](h.event);const w=h.windows[0];
  let selected=null;
  w.webContents.emit('select-bluetooth-device',{preventDefault(){}},[{deviceName:'Peak 00808',deviceId:'target'}],id=>selected=id);
  assert.equal(selected,null);assert.equal(h.session.chooser.defaultId,0);
  h.choose(1);await new Promise(resolve=>setImmediate(resolve));assert.equal(selected,'target');
  w.webContents.emit('select-bluetooth-device',{preventDefault(){}},[],id=>selected=id);
  w.destroy();assert.equal(selected,'');
});
test('an offline load releases the controller reservation',async()=>{
  const h=harness({failLoad:true});
  await assert.rejects(h.handlers['firmware-updater-open'](h.event),/could not load/);
  assert(h.windows[0].destroyed);
  assert.deepEqual(h.handlers['firmware-updater-state'](h.event),{open:false});
  assert.equal(h.messages.at(-1)[1].open,false);
});
