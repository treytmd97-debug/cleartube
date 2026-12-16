// Preload for the YouTube window (isolated world). Wires SponsorBlock, the ad-skip
// fallback, the tweaks and the settings gear into youtube.com.
const { ipcRenderer, contextBridge, webFrame } = require('electron');
const { createSponsorRuntime } = require('./sponsor-runtime');
const ui = require('./ui');
const { startAdSkipper } = require('./adskip');
const { startSponsor } = require('./sponsor-controller');
const tweaks = require('./tweaks');

let settings = null;
const listeners = [];
const settingsReady = ipcRenderer.invoke('settings:get').then((s) => { settings = s; });
ipcRenderer.on('settings:changed', (_e, s) => {
  const sbChanged = !settings || JSON.stringify(settings.sponsorblock) !== JSON.stringify(s.sponsorblock);
  settings = s;
  tweaks.applyCss(s);
  if (sbChanged && sponsor.currentId()) sponsor.resync();
  listeners.forEach((fn) => fn(s));
});

const fetchViaMain = async (url) => {
  const r = await ipcRenderer.invoke('sponsorblock:fetch', url);
  return { ok: r.ok, status: r.status, json: async () => r.body };
};

const runtime = createSponsorRuntime({ fetchImpl: fetchViaMain, getSettings: () => settings });

const sponsor = startSponsor({ runtime, getSettings: () => settings, settingsReady });
let tweakedId = null;

document.addEventListener('loadeddata', (e) => {
  if (!sponsor.isMainVideo(e) || !settings) return;
  if (tweakedId === sponsor.currentId()) return;
  tweakedId = sponsor.currentId();
  tweaks.applyPlayerTweaks(settings, webFrame);
}, true);
// Tell main a video started, so YouTube Music pauses (ads included: they make sound too).
document.addEventListener('play', (e) => { if (sponsor.isMainVideo(e)) ipcRenderer.send('youtube:playing'); }, true);
window.addEventListener('DOMContentLoaded', () => {
  settingsReady.then(() => tweaks.applyCss(settings));
  const gear = setInterval(() => { if (ui.addGearButton(() => ipcRenderer.send('settings:open'))) clearInterval(gear); }, 500);
  startAdSkipper(() => !settings || settings.adblock);
});

module.exports = { onSettings: (fn) => listeners.push(fn), settingsReady, getSettings: () => settings };

// Read-only hook for the smoke test.
contextBridge.exposeInMainWorld('__cleartube', { segmentCount: () => runtime.segments().length });
