import { contextBridge } from 'electron';

// The renderer only needs to know it is inside the desktop shell (for the
// traffic-light inset and drag region). No Node APIs are exposed.
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  isElectron: true,
});
