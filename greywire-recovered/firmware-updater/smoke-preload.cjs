const {contextBridge,ipcRenderer}=require('electron');
const noop=()=>{};
contextBridge.exposeInMainWorld('desktop',{
  platform:'darwin',isElectron:true,setTray:noop,setDockIcon:noop,
  setHotkeys:async()=>null,onHotkey:()=>noop,onTrayAction:()=>noop,
  watchBridge:async()=>({running:false,addresses:[],clients:0}),watchSend:noop,
  postWebhook:async()=>({ok:false}),onBattery:async()=>false,onPowerChange:()=>noop,
  focusWindow:async()=>{},nowPlaying:async()=>null,
  openFirmwareUpdater:()=>ipcRenderer.invoke('firmware-updater-open'),
  firmwareUpdaterState:()=>ipcRenderer.invoke('firmware-updater-state'),
  onFirmwareUpdaterState:cb=>{const fn=(_event,value)=>cb(value);ipcRenderer.on('firmware-updater-state',fn);return()=>ipcRenderer.removeListener('firmware-updater-state',fn)},
});
