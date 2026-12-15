// Interface and playback tweaks for youtube.com.
const HIDE = {
  hideShorts: [
    'ytd-reel-shelf-renderer', 'ytd-rich-shelf-renderer[is-shorts]', 'ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])',
    'a[title="Shorts"]', 'ytd-guide-entry-renderer:has(a[title="Shorts"])', 'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
    'grid-shelf-view-model:has(ytm-shorts-lockup-view-model)', 'ytd-video-renderer:has(a[href^="/shorts/"])',
    'ytd-rich-item-renderer:has(a[href^="/shorts/"])', 'yt-chip-cloud-chip-renderer:has([title="Shorts"])',
  ],
  hideComments: ['#comments', 'ytd-comments'],
  hideEndCards: ['.ytp-ce-element', '.ytp-endscreen-content', '.ytp-fullscreen-grid'],
};

function buildTweakCss(settings) {
  return Object.entries(HIDE)
    .filter(([key]) => settings[key])
    .map(([, sels]) => `${sels.join(',\n')} { display: none !important; }`)
    .join('\n');
}

function applyCss(settings) {
  let style = document.getElementById('cleartube-tweaks');
  if (!style) {
    style = document.createElement('style');
    style.id = 'cleartube-tweaks';
    (document.head || document.documentElement).appendChild(style);
  }
  style.textContent = buildTweakCss(settings);
}

// Runs once per watched video, after the player exists.
function applyPlayerTweaks(settings, webFrame) {
  if (settings.defaultQuality && settings.defaultQuality !== 'auto') {
    const q = JSON.stringify(settings.defaultQuality);
    // The player API lives in the page's own JS world.
    webFrame.executeJavaScript(`(() => { const p = document.getElementById('movie_player');
      if (p && p.setPlaybackQualityRange) { p.setPlaybackQualityRange(${q}, ${q}); if (p.setPlaybackQuality) p.setPlaybackQuality(${q}); } })()`).catch(() => {});
  }
  if (settings.theater) {
    const flexy = document.querySelector('ytd-watch-flexy');
    const btn = document.querySelector('#movie_player .ytp-size-button');
    if (flexy && btn && !flexy.hasAttribute('theater')) btn.click();
  }
}

module.exports = { buildTweakCss, applyCss, applyPlayerTweaks };
