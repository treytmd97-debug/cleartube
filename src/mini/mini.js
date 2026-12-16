const { formatTime, emptyStateText } = window.ctFormat;
const $ = (id) => document.getElementById(id);
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M6 19h4V5H6v14zm8-14v14h4V5h-4z';
let last = null;

function render(s) {
  last = s;
  const empty = emptyStateText(s);
  $('title').textContent = empty || s.title;
  $('artist').textContent = empty ? 'Play something in YouTube Music' : s.artist;
  $('art').style.backgroundImage = !empty && s.art ? `url("${s.art.replace(/"/g, '%22')}")` : '';
  for (const id of ['prev', 'playpause', 'next']) $(id).disabled = !!empty;
  const playing = !empty && s.playing;
  $('ppicon').setAttribute('d', playing ? PAUSE : PLAY);
  $('playpause').title = playing ? 'Pause' : 'Play';
  $('cur').textContent = formatTime(empty ? 0 : s.time);
  $('dur').textContent = formatTime(empty ? 0 : s.duration);
  $('fill').style.width = !empty && s.duration > 0 ? `${Math.min(100, (s.time / s.duration) * 100)}%` : '0';
}

window.mini.onState(render);
render(null);

$('playpause').addEventListener('click', () => window.mini.command('playpause'));
$('next').addEventListener('click', () => window.mini.command('next'));
$('prev').addEventListener('click', () => window.mini.command('prev'));
$('expand').addEventListener('click', () => window.mini.showMain());
$('close').addEventListener('click', () => window.mini.close());
$('bar').addEventListener('click', (e) => {
  if (!last || !last.duration) return;
  const r = e.currentTarget.getBoundingClientRect();
  window.mini.command({ seek: ((e.clientX - r.left) / r.width) * last.duration });
});
document.addEventListener('keydown', (e) => {
  if (e.key === ' ') { window.mini.command('playpause'); e.preventDefault(); }
  if (e.key === 'Escape') window.mini.close();
});
