const test = require('node:test');
const assert = require('node:assert');
const { closeAction, buildTrayMenuTemplate, trayTooltip } = require('../src/main/tray');

const noop = () => {};
const handlers = { playpause: noop, next: noop, prev: noop, show: noop, mini: noop, quit: noop };
const labels = (t) => t.filter((i) => i.type !== 'separator').map((i) => i.label);

test('closeHidesWhenMusicPlaying', () => assert.strictEqual(closeAction({ quitting: false, musicPlaying: true }), 'hide'));
test('closeQuitsWhenNotPlaying', () => assert.strictEqual(closeAction({ quitting: false, musicPlaying: false }), 'quit'));
test('closeQuitsWhenQuitting', () => assert.strictEqual(closeAction({ quitting: true, musicPlaying: true }), 'quit'));

test('menuShowsPauseWhilePlaying', () => {
  const t = buildTrayMenuTemplate({ title: 'A', artist: 'B', playing: true }, handlers);
  assert.deepStrictEqual(labels(t), ['Pause', 'Next', 'Previous', 'Show ClearTube', 'Mini player', 'Quit']);
  assert.ok(t.find((i) => i.label === 'Pause').enabled);
});

test('menuShowsPlayWhenPaused', () => {
  assert.strictEqual(labels(buildTrayMenuTemplate({ title: 'A', playing: false }, handlers))[0], 'Play');
});

test('menuDisablesPlaybackWithoutMusic', () => {
  const t = buildTrayMenuTemplate(null, handlers);
  for (const l of ['Play', 'Next', 'Previous']) assert.strictEqual(t.find((i) => i.label === l).enabled, false, l);
  assert.notStrictEqual(t.find((i) => i.label === 'Quit').enabled, false);
});

test('menuItemsCallHandlers', () => {
  let called = '';
  const h = { ...handlers, next: () => { called = 'next'; } };
  buildTrayMenuTemplate({ title: 'A', playing: true }, h).find((i) => i.label === 'Next').click();
  assert.strictEqual(called, 'next');
});

test('trayTooltip', () => {
  assert.strictEqual(trayTooltip(null), 'ClearTube');
  assert.strictEqual(trayTooltip({ title: 'Song', artist: 'Band', playing: true }), 'Song — Band');
  assert.strictEqual(trayTooltip({ title: 'Song', artist: '', playing: false }), 'ClearTube');
});
