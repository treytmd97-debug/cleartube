// The two sites ClearTube can show, and small helpers around them.
const SITES = {
  youtube: { url: 'https://www.youtube.com/', name: 'YouTube', app: 'ClearTube' },
  music: { url: 'https://music.youtube.com/', name: 'YouTube Music', app: 'ClearTube Music' },
};

const initialView = (settings) => (SITES[settings.startWith] ? settings.startWith : 'start');

const otherSite = (site) => (site === 'music' ? 'youtube' : 'music');

function windowTitle(site, pageTitle) {
  const app = (SITES[site] || SITES.youtube).app;
  const t = String(pageTitle || '').replace(/\s*-?\s*YouTube( Music)?$/, '').trim();
  return t ? `${t} — ${app}` : app;
}

module.exports = { SITES, initialView, otherSite, windowTitle };
