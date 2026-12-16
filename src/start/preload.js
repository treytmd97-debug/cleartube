const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cleartube', {
  choose: (site, remember) => ipcRenderer.send('start:choose', { site, remember: !!remember }),
});
