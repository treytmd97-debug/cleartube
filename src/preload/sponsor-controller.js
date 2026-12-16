// Connects the SponsorBlock runtime to a page's <video>, progress bar and popups.
// Shared by the YouTube and YouTube Music preloads.
const ui = require('./ui');

const VIDEO = '#movie_player video';

function videoIdFromUrl() {
  const u = new URL(location.href);
  return u.pathname === '/watch' ? u.searchParams.get('v') : null;
}

function startSponsor({ runtime, getSettings, settingsReady, barSelector, popupHost }) {
  const getVideo = () => document.querySelector(VIDEO);
  const host = () => (popupHost ? popupHost() : undefined);
  let currentId = null;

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
      if (ui.drawMarkers(segs, v ? v.duration : NaN, barSelector) || ++tries > 40 || !segs.length) return;
      setTimeout(attempt, 500);
    };
    attempt();
  }

  function onTime() {
    const v = getVideo();
    const p = document.getElementById('movie_player');
    if (!v || !getSettings() || (p && p.classList.contains('ad-showing'))) return;
    if (videoIdFromUrl() !== currentId) { syncVideo(); return; }
    const r = runtime.tick(v.currentTime);
    if (r.type === 'skip') {
      const seg = r.segment;
      v.currentTime = seg.end;
      ui.showToast(seg, () => { runtime.undo(seg.uuid); v.currentTime = seg.start; }, host());
    } else if (r.type === 'button') {
      const seg = r.segment;
      ui.showSkipButton(seg, () => { v.currentTime = seg.end; }, host());
    } else {
      ui.hideSkipButton();
    }
  }

  const isMainVideo = (e) => e.target && e.target.matches && e.target.matches(VIDEO);
  // timeupdate fires ~4×/s; capture phase catches the player's <video> even after
  // the site swaps the element.
  document.addEventListener('timeupdate', (e) => { if (isMainVideo(e)) onTime(); }, true);
  document.addEventListener('durationchange', (e) => { if (isMainVideo(e)) redrawMarkers(); }, true);
  window.addEventListener('yt-navigate-finish', syncVideo);
  window.addEventListener('DOMContentLoaded', syncVideo);

  return { syncVideo, resync: () => { currentId = null; return syncVideo(); }, currentId: () => currentId, isMainVideo };
}

module.exports = { startSponsor, VIDEO };
