// System tray: keeps YouTube Music playing after the window is closed.

// What closing the main window does.
function closeAction({ quitting, musicPlaying }) {
  return !quitting && musicPlaying ? 'hide' : 'quit';
}

function buildTrayMenuTemplate(music, h) {
  const has = !!(music && music.title);
  return [
    { label: has && music.playing ? 'Pause' : 'Play', enabled: has, click: h.playpause },
    { label: 'Next', enabled: has, click: h.next },
    { label: 'Previous', enabled: has, click: h.prev },
    { type: 'separator' },
    { label: 'Show ClearTube', click: h.show },
    { label: 'Mini player', click: h.mini },
    { type: 'separator' },
    { label: 'Quit', click: h.quit },
  ];
}

function trayTooltip(music) {
  if (!music || !music.title || !music.playing) return 'ClearTube';
  const t = music.artist ? `${music.title} — ${music.artist}` : music.title;
  return t.length > 120 ? `${t.slice(0, 119)}…` : t; // Windows caps tooltips at 127 chars
}

function createTray({ iconPath, handlers }) {
  const { Tray, Menu, nativeImage } = require('electron');
  const tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 }));
  tray.on('click', handlers.show);
  let last = '';
  const update = (music) => {
    const key = JSON.stringify([music && music.title, music && music.artist, music && music.playing]);
    if (key === last) return;
    last = key;
    tray.setToolTip(trayTooltip(music));
    tray.setContextMenu(Menu.buildFromTemplate(buildTrayMenuTemplate(music, handlers)));
  };
  update(null);
  return { update, destroy: () => tray.destroy() };
}

module.exports = { closeAction, buildTrayMenuTemplate, trayTooltip, createTray };
