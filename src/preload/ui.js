// In-player UI: progress-bar markers, "Skipped" toast with Undo, and the Skip button.
const { COLORS, LABELS } = require('../shared/sponsorblock');

const CSS = `
.cleartube-markers{position:absolute;inset:0;pointer-events:none;z-index:40}
.cleartube-marker{position:absolute;top:0;bottom:0;min-width:2px;opacity:.85}
.cleartube-toast,.cleartube-skip{position:absolute;bottom:72px;z-index:70;font:500 14px Roboto,Arial,sans-serif;
  color:#fff;background:rgba(28,28,28,.92);border-radius:18px;padding:8px 14px;display:flex;gap:10px;align-items:center;
  box-shadow:0 2px 8px rgba(0,0,0,.4);transition:opacity .2s}
.cleartube-toast{left:14px}
.cleartube-fixed{position:fixed !important;bottom:88px !important;z-index:9999 !important}
.cleartube-skip{right:14px;cursor:pointer;border:1px solid rgba(255,255,255,.25)}
.cleartube-skip:hover{background:rgba(60,60,60,.95)}
.cleartube-dot{width:10px;height:10px;border-radius:50%;flex:none}
.cleartube-undo{color:#3ea6ff;cursor:pointer;font-weight:600;background:none;border:0;font:inherit;padding:0}
.cleartube-gear{background:none;border:0;color:var(--yt-spec-text-primary,#fff);cursor:pointer;width:40px;height:40px;
  border-radius:50%;display:flex;align-items:center;justify-content:center;margin-left:8px}
.cleartube-gear:hover{background:var(--yt-spec-badge-chip-background,rgba(255,255,255,.1))}
.cleartube-gear svg{width:22px;height:22px;fill:currentColor}
`;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function ensureStyle() {
  if (document.getElementById('cleartube-ui-style')) return;
  const s = el('style');
  s.id = 'cleartube-ui-style';
  s.textContent = CSS;
  (document.head || document.documentElement).appendChild(s);
}

const player = () => document.getElementById('movie_player');

const YT_BAR = '#movie_player .ytp-progress-bar';

function drawMarkers(segments, duration, barSelector = YT_BAR) {
  document.querySelectorAll('.cleartube-markers').forEach((n) => n.remove());
  const bar = document.querySelector(barSelector);
  if (!bar || !segments.length) return false;
  const total = Number.isFinite(duration) && duration > 0 ? duration : Math.max(0, ...segments.map((s) => s.videoDuration || 0));
  if (!total) return false;
  ensureStyle();
  const wrap = el('div', 'cleartube-markers');
  for (const s of segments) {
    const m = el('div', 'cleartube-marker');
    m.style.left = `${(s.start / total) * 100}%`;
    m.style.width = `${((s.end - s.start) / total) * 100}%`;
    m.style.background = COLORS[s.category] || '#fff';
    m.title = LABELS[s.category] || s.category;
    wrap.appendChild(m);
  }
  bar.appendChild(wrap);
  return true;
}

let toastTimer;
// host: the element the popup sits in. Without one it goes in the YouTube player;
// with document.body (YouTube Music) it floats above the player bar.
function popupHost(host) { return host || player(); }

function showToast(segment, onUndo, host) {
  const p = popupHost(host);
  if (!p) return;
  ensureStyle();
  hideToast();
  const t = el('div', `cleartube-toast${host === document.body ? ' cleartube-fixed' : ''}`);
  const dot = el('span', 'cleartube-dot');
  dot.style.background = COLORS[segment.category] || '#fff';
  const undo = el('button', 'cleartube-undo', 'Undo');
  undo.addEventListener('click', (e) => { e.stopPropagation(); hideToast(); onUndo(); });
  t.append(dot, el('span', null, `Skipped ${LABELS[segment.category] || segment.category}`), el('span', null, '·'), undo);
  p.appendChild(t);
  toastTimer = setTimeout(hideToast, 4000);
}
function hideToast() {
  clearTimeout(toastTimer);
  document.querySelectorAll('.cleartube-toast').forEach((n) => n.remove());
}

let buttonFor = null;
function showSkipButton(segment, onSkip, host) {
  if (buttonFor === segment.uuid) return;
  hideSkipButton();
  const p = popupHost(host);
  if (!p) return;
  ensureStyle();
  const b = el('button', `cleartube-skip${host === document.body ? ' cleartube-fixed' : ''}`);
  const dot = el('span', 'cleartube-dot');
  dot.style.background = COLORS[segment.category] || '#fff';
  b.append(dot, el('span', null, `Skip ${LABELS[segment.category] || segment.category} ▸`));
  b.addEventListener('click', (e) => { e.stopPropagation(); hideSkipButton(); onSkip(); });
  p.appendChild(b);
  buttonFor = segment.uuid;
}
function hideSkipButton() {
  buttonFor = null;
  document.querySelectorAll('.cleartube-skip').forEach((n) => n.remove());
}

function addGearButton(onClick, anchorSelector = 'ytd-masthead #start') {
  if (document.querySelector('.cleartube-gear')) return true;
  const start = document.querySelector(anchorSelector);
  if (!start) return false;
  ensureStyle();
  const b = el('button', 'cleartube-gear');
  b.title = 'ClearTube settings (Ctrl+,)';
  b.setAttribute('aria-label', 'ClearTube settings');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M19.14 12.94a7.07 7.07 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7 7 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54a7 7 0 0 0-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.66 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.07 7.07 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.38 1.05.7 1.63.94l.36 2.54a.5.5 0 0 0 .5.42h3.84a.5.5 0 0 0 .5-.42l.36-2.54a7 7 0 0 0 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z');
  svg.appendChild(path);
  b.appendChild(svg);
  b.addEventListener('click', onClick);
  start.appendChild(b);
  return true;
}

module.exports = { drawMarkers, showToast, hideToast, showSkipButton, hideSkipButton, addGearButton };
