const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mini', {
  onState: (fn) => ipcRenderer.on('music:state', (_e, s) => fn(s)),
  command: (c) => ipcRenderer.send('music:command', c),
  showMain: () => ipcRenderer.send('mini:show-main'),
  close: () => ipcRenderer.send('mini:close'),
});
