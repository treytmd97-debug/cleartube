// Fallback for video ads that get past the filter lists: mute, fast-forward,
// and press YouTube's own Skip button as soon as it exists.
const SKIP_SELECTORS = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button';

function startAdSkipper(isEnabled) {
  let inAd = false;
  let saved = null;
  setInterval(() => {
    const p = document.getElementById('movie_player');
    const v = p && p.querySelector('video');
    const showing = !!(p && v && p.classList.contains('ad-showing') && isEnabled());
    if (showing) {
      if (!inAd) { saved = { muted: v.muted, rate: v.playbackRate }; inAd = true; }
      v.muted = true;
      if (v.playbackRate !== 16) v.playbackRate = 16;
      if (Number.isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.2) v.currentTime = v.duration - 0.1;
      const btn = p.querySelector(SKIP_SELECTORS);
      if (btn) btn.click();
    } else if (inAd) {
      inAd = false;
      if (v && saved) { v.muted = saved.muted; v.playbackRate = saved.rate; }
      saved = null;
    }
  }, 250);
}

module.exports = { startAdSkipper };
