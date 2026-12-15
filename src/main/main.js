const { app, BrowserWindow } = require('electron');
const { createApp } = require('./app');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let ct;
  app.on('second-instance', () => {
    const w = ct && ct.state.win;
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  app.whenReady().then(() => { ct = createApp(); return ct.start(); });
  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length && ct) ct.start(); });
}
