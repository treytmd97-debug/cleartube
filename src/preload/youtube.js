// Preload for the YouTube window (isolated world). Wires SponsorBlock, the ad-skip
// fallback, the tweaks and the settings gear into youtube.com.
const { ipcRenderer, contextBridge, webFrame } = require('electron');
const { createSponsorRuntime } = require('./sponsor-runtime');
const ui = require('./ui');
const { startAdSkipper } = require('./adskip');
const tweaks = require('./tweaks');

let settings = null;
const listeners = [];
const settingsReady = ipcRenderer.invoke('settings:get').then((s) => { settings = s; });
ipcRenderer.on('settings:changed', (_e, s) => {
  const sbChanged = !settings || JSON.stringify(settings.sponsorblock) !== JSON.stringify(s.sponsorblock);
  settings = s;
  tweaks.applyCss(s);
  if (sbChanged && currentId) { currentId = null; syncVideo(); }
  listeners.forEach((fn) => fn(s));
});

const fetchViaMain = async (url) => {
  const r = await ipcRenderer.invoke('sponsorblock:fetch', url);
  return { ok: r.ok, status: r.status, json: async () => r.body };
};

const runtime = createSponsorRuntime({ fetchImpl: fetchViaMain, getSettings: () => settings });

const videoIdFromUrl = () => {
  const u = new URL(location.href);
  if (u.pathname === '/watch') return u.searchParams.get('v');
  return null;
};
const getVideo = () => document.querySelector('#movie_player video');

let currentId = null;
let tweakedId = null;
async function syncVideo() {
  await settingsReady;
  const id = videoIdFromUrl();
  if (id === currentId) return;
  currentId = id;
  ui.hideSkipButton();
  ui.hideToast();
  document.querySelectorAll('.cleartube-markers').forEach((n) => n.remove());
  const segs = await runtime.onVideo(id);
  if (id === currentId) redrawMarkers(segs);
}

function redrawMarkers(segs = runtime.segments()) {
  let tries = 0;
  const attempt = () => {
    const v = getVideo();
    if (ui.drawMarkers(segs, v ? v.duration : NaN) || ++tries > 40 || !segs.length) return;
    setTimeout(attempt, 500);
  };
  attempt();
}

function onTime() {
  const v = getVideo();
  const p = document.getElementById('movie_player');
  if (!v || !settings || (p && p.classList.contains('ad-showing'))) return;
  if (videoIdFromUrl() !== currentId) { syncVideo(); return; }
  const r = runtime.tick(v.currentTime);
  if (r.type === 'skip') {
    const seg = r.segment;
    v.currentTime = seg.end;
    ui.showToast(seg, () => { runtime.undo(seg.uuid); v.currentTime = seg.start; });
  } else if (r.type === 'button') {
    const seg = r.segment;
    ui.showSkipButton(seg, () => { v.currentTime = seg.end; });
  } else {
    ui.hideSkipButton();
  }
}

// timeupdate fires ~4×/s; capture phase on document catches the player's <video>
// even after YouTube swaps the element.
document.addEventListener('timeupdate', (e) => { if (e.target && e.target.matches && e.target.matches('#movie_player video')) onTime(); }, true);
document.addEventListener('loadeddata', (e) => {
  if (!e.target || !e.target.matches || !e.target.matches('#movie_player video') || !settings) return;
  if (tweakedId === currentId) return;
  tweakedId = currentId;
  tweaks.applyPlayerTweaks(settings, webFrame);
}, true);
document.addEventListener('durationchange', (e) => { if (e.target && e.target.matches && e.target.matches('#movie_player video')) redrawMarkers(); }, true);
window.addEventListener('yt-navigate-finish', syncVideo);
window.addEventListener('DOMContentLoaded', () => {
  settingsReady.then(() => tweaks.applyCss(settings));
  syncVideo();
  const gear = setInterval(() => { if (ui.addGearButton(() => ipcRenderer.send('settings:open'))) clearInterval(gear); }, 500);
  startAdSkipper(() => !settings || settings.adblock);
});

module.exports = { onSettings: (fn) => listeners.push(fn), settingsReady, getSettings: () => settings };

// Read-only hook for the smoke test.
contextBridge.exposeInMainWorld('__cleartube', { segmentCount: () => runtime.segments().length });
