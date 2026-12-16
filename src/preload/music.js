// Preload for the YouTube Music view (isolated world): SponsorBlock markers and
// popups in the Music player, the settings gear, the ad-skip fallback, and
// reporting/controlling playback for the tray and mini player.
const { ipcRenderer, contextBridge } = require('electron');
const { createSponsorRuntime } = require('./sponsor-runtime');
const ui = require('./ui');
const { startAdSkipper } = require('./adskip');
const { startSponsor, VIDEO } = require('./sponsor-controller');

const BAR = 'ytmusic-player-bar';

let settings = null;
const settingsReady = ipcRenderer.invoke('settings:get').then((s) => { settings = s; });

const fetchViaMain = async (url) => {
  const r = await ipcRenderer.invoke('sponsorblock:fetch', url);
  return { ok: r.ok, status: r.status, json: async () => r.body };
};
const runtime = createSponsorRuntime({ fetchImpl: fetchViaMain, getSettings: () => settings });

const sponsor = startSponsor({
  runtime,
  getSettings: () => settings,
  settingsReady,
  barSelector: `${BAR} #progress-bar #sliderContainer`,
  popupHost: () => document.body,
});

ipcRenderer.on('settings:changed', (_e, s) => {
  const sbChanged = !settings || JSON.stringify(settings.sponsorblock) !== JSON.stringify(s.sponsorblock);
  settings = s;
  if (sbChanged && sponsor.currentId()) sponsor.resync();
});

// ---- Playback state for the tray and mini player ----
const text = (sel) => { const e = document.querySelector(sel); return e ? e.textContent.trim() : ''; };

function readState() {
  const v = document.querySelector(VIDEO);
  const img = document.querySelector(`${BAR} img.image`);
  const title = text(`${BAR} .title`);
  return {
    title,
    artist: text(`${BAR} .byline`).split('•')[0].trim(),
    art: img && img.src && !img.src.startsWith('data:') ? img.src : '',
    playing: !!(v && title && !v.paused && !v.ended),
    time: v && Number.isFinite(v.currentTime) ? v.currentTime : 0,
    duration: v && Number.isFinite(v.duration) ? v.duration : 0,
  };
}

let lastSent = '';
function report() {
  const s = readState();
  const key = JSON.stringify({ ...s, time: Math.floor(s.time) });
  if (key === lastSent) return;
  lastSent = key;
  ipcRenderer.send('music:state', s);
}

const click = (sel) => { const b = document.querySelector(`${BAR} ${sel}`); if (b) b.click(); };

ipcRenderer.on('music:command', (_e, cmd) => {
  const v = document.querySelector(VIDEO);
  if (cmd === 'playpause') click('#play-pause-button');
  else if (cmd === 'next') click('.next-button');
  else if (cmd === 'prev') click('.previous-button');
  else if (cmd === 'pause') { if (v && !v.paused) click('#play-pause-button'); }
  else if (cmd && Number.isFinite(cmd.seek) && v) v.currentTime = cmd.seek;
  setTimeout(report, 150);
});

for (const ev of ['play', 'pause', 'ended', 'loadeddata']) {
  document.addEventListener(ev, (e) => { if (sponsor.isMainVideo(e)) report(); }, true);
}

window.addEventListener('DOMContentLoaded', () => {
  setInterval(report, 1000);
  const gear = setInterval(() => {
    if (ui.addGearButton(() => ipcRenderer.send('settings:open'), 'ytmusic-nav-bar #left-content')) clearInterval(gear);
  }, 500);
  startAdSkipper(() => !settings || settings.adblock);
});

// Read-only hook for the smoke test.
contextBridge.exposeInMainWorld('__cleartube', { segmentCount: () => runtime.segments().length });
