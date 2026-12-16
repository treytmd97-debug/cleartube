const QUALITY_NAMES = { auto: 'Auto', hd2160: '2160p (4K)', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p' };
const START_NAMES = { ask: 'Ask every time', youtube: 'YouTube', music: 'YouTube Music' };
const ACTION_NAMES = { skip: 'Auto-skip', button: 'Show skip button', off: 'Off' };

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.filter((k) => k != null));
  return e;
};

const toggle = (checked, onchange, label) => {
  const input = h('input', { type: 'checkbox', 'aria-label': label, onchange: () => onchange(input.checked) });
  input.checked = checked;
  return h('label', { class: 'switch' }, input, h('span'));
};

const select = (value, options, onchange, label, disabled) => {
  const s = h('select', { 'aria-label': label, onchange: () => onchange(s.value), disabled });
  for (const [v, name] of Object.entries(options)) s.append(h('option', { value: v }, name));
  s.value = value;
  return s;
};

const row = (label, control, { hint, dot, attrs = {}, off } = {}) =>
  h('div', { class: `row${off ? ' off' : ''}`, ...attrs },
    h('div', { class: 'label' }, dot ? h('span', { class: 'dot', style: `background:${dot}` }) : null,
      h('div', {}, h('div', {}, label), hint ? h('div', { class: 'hint' }, hint) : null)),
    control);

let meta;
async function render(s) {
  const set = (patch) => window.cleartube.set(patch);
  const app = document.getElementById('app');
  const sb = s.sponsorblock;

  const qualities = Object.fromEntries(meta.qualities.map((q) => [q, QUALITY_NAMES[q] || q]));

  app.replaceChildren(
    h('section', {},
      h('h2', {}, 'General'),
      row('Start with', select(s.startWith, START_NAMES, (v) => set({ startWith: v }), 'Start with'), { hint: 'Ctrl+M switches between YouTube and YouTube Music' }),
    ),
    h('section', {},
      h('h2', {}, 'Ad blocking'),
      row('Block ads', toggle(s.adblock, (v) => set({ adblock: v }), 'Block ads'), { hint: 'Removes video, banner and feed ads' }),
      meta.adblockAvailable ? null : h('div', { class: 'warn' }, 'Filter lists could not be downloaded yet. Ads in videos are still skipped; full blocking starts after the next launch with internet.'),
    ),
    h('section', {},
      h('h2', {}, 'SponsorBlock'),
      row('Enable SponsorBlock', toggle(sb.enabled, (v) => set({ sponsorblock: { enabled: v } }), 'Enable SponsorBlock'), { hint: 'Community-submitted segments' }),
      ...meta.categories.map((c) => row(meta.labels[c],
        select(sb.actions[c], ACTION_NAMES, (v) => set({ sponsorblock: { actions: { [c]: v } } }), meta.labels[c], !sb.enabled),
        { dot: meta.colors[c], attrs: { 'data-category': c }, off: !sb.enabled })),
    ),
    h('section', {},
      h('h2', {}, 'Interface'),
      row('Hide Shorts', toggle(s.hideShorts, (v) => set({ hideShorts: v }), 'Hide Shorts')),
      row('Hide comments', toggle(s.hideComments, (v) => set({ hideComments: v }), 'Hide comments')),
      row('Hide end-screen cards', toggle(s.hideEndCards, (v) => set({ hideEndCards: v }), 'Hide end-screen cards'), { hint: 'The video tiles that cover the last seconds' }),
    ),
    h('section', {},
      h('h2', {}, 'Playback'),
      row('Default quality', select(s.defaultQuality, qualities, (v) => set({ defaultQuality: v }), 'Default quality'), { hint: 'Falls back to the best available' }),
      row('Open videos in theater mode', toggle(s.theater, (v) => set({ theater: v }), 'Open videos in theater mode')),
    ),
  );
}

(async () => {
  meta = await window.cleartube.meta();
  document.getElementById('ver').textContent = `v${meta.version}`;
  render(await window.cleartube.get());
  window.cleartube.onChange((s) => {
    const focused = document.activeElement && document.activeElement.getAttribute('aria-label');
    render(s).then(() => { if (focused) { const el = document.querySelector(`[aria-label="${CSS.escape(focused)}"]`); if (el) el.focus(); } });
  });
})();
