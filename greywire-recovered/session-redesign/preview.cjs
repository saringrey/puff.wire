const {app, BrowserWindow} = require('electron');
app.setPath('userData', '/private/tmp/greywire-session-preview');
app.whenReady().then(() => {
  const window = new BrowserWindow({width:1360,height:860,minWidth:1100,minHeight:720,webPreferences:{contextIsolation:true,sandbox:true}});
  window.loadURL('http://127.0.0.1:4173/session-preview.html');
});
app.on('window-all-closed', () => app.quit());
