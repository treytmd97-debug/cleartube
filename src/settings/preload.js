const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cleartube', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (patch) => ipcRenderer.invoke('settings:set', patch),
  meta: () => ipcRenderer.invoke('settings:meta'),
  onChange: (fn) => ipcRenderer.on('settings:changed', (_e, s) => fn(s)),
});
