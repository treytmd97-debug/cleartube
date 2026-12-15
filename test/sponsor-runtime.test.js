const test = require('node:test');
const assert = require('node:assert');
const { createSponsorRuntime } = require('../src/preload/sponsor-runtime');
const { hashPrefix } = require('../src/shared/sponsorblock');

const settings = (over = {}) => ({
  sponsorblock: { enabled: true, actions: { sponsor: 'skip', intro: 'button', selfpromo: 'off', interaction: 'off', outro: 'off', preview: 'off', music_offtopic: 'off', filler: 'off' }, ...over },
});
const body = (id, segs) => [{ videoID: id, segments: segs.map(([uuid, category, s, e]) => ({ UUID: uuid, category, actionType: 'skip', segment: [s, e] })) }];

// Fake API: maps hash prefix -> response, with optional per-video delay.
function fakeApi(map, delays = {}) {
  const calls = [];
  const byPrefix = {};
  const ready = Promise.all(Object.keys(map).map(async (id) => { byPrefix[await hashPrefix(id)] = id; }));
  const f = async (url) => {
    await ready;
    calls.push(url);
    const id = byPrefix[url.match(/skipSegments\/(\w+)/)[1]];
    if (delays[id]) await new Promise((r) => setTimeout(r, delays[id]));
    return { ok: true, json: async () => body(id, map[id]) };
  };
  f.calls = calls;
  return f;
}

test('segmentsResetOnVideoChange', async () => {
  const api = fakeApi({ AAAAAAAAAAA: [['a', 'sponsor', 10, 20]], BBBBBBBBBBB: [['b', 'sponsor', 50, 60]] }, { AAAAAAAAAAA: 30 });
  const rt = createSponsorRuntime({ fetchImpl: api, getSettings: () => settings() });
  const slowA = rt.onVideo('AAAAAAAAAAA');
  await rt.onVideo('BBBBBBBBBBB');
  await slowA; // A's late response must be ignored
  assert.deepStrictEqual(rt.segments().map((s) => s.uuid), ['b']);
});

test('onlyEnabledCategoriesRequested', async () => {
  const api = fakeApi({ AAAAAAAAAAA: [] });
  const rt = createSponsorRuntime({ fetchImpl: api, getSettings: () => settings() });
  await rt.onVideo('AAAAAAAAAAA');
  const cats = JSON.parse(decodeURIComponent(api.calls[0].split('categories=')[1]));
  assert.deepStrictEqual(cats.sort(), ['intro', 'sponsor']);
});

test('tickSkipsOnce', async () => {
  const rt = createSponsorRuntime({ fetchImpl: fakeApi({ AAAAAAAAAAA: [['a', 'sponsor', 10, 20]] }), getSettings: () => settings() });
  await rt.onVideo('AAAAAAAAAAA');
  assert.strictEqual(rt.tick(11).type, 'skip');
  assert.strictEqual(rt.tick(11.5).type, null);
});

test('undoPreventsReskip', async () => {
  const rt = createSponsorRuntime({ fetchImpl: fakeApi({ AAAAAAAAAAA: [['a', 'sponsor', 10, 20]] }), getSettings: () => settings() });
  await rt.onVideo('AAAAAAAAAAA');
  const r = rt.tick(11);
  rt.undo(r.segment.uuid);
  assert.strictEqual(rt.tick(10).type, null);
});

test('rewatchAfterNavigationSkipsAgain', async () => {
  const rt = createSponsorRuntime({ fetchImpl: fakeApi({ AAAAAAAAAAA: [['a', 'sponsor', 10, 20]] }), getSettings: () => settings() });
  await rt.onVideo('AAAAAAAAAAA');
  rt.tick(11);
  await rt.onVideo('AAAAAAAAAAA');
  assert.strictEqual(rt.tick(11).type, 'skip');
});

test('disabledReturnsNull', async () => {
  let s = settings();
  const rt = createSponsorRuntime({ fetchImpl: fakeApi({ AAAAAAAAAAA: [['a', 'sponsor', 10, 20]] }), getSettings: () => s });
  await rt.onVideo('AAAAAAAAAAA');
  s = settings({ enabled: false });
  assert.strictEqual(rt.tick(11).type, null);
});

test('buttonCategoryReturnsButton', async () => {
  const rt = createSponsorRuntime({ fetchImpl: fakeApi({ AAAAAAAAAAA: [['i', 'intro', 0, 30]] }), getSettings: () => settings() });
  await rt.onVideo('AAAAAAAAAAA');
  assert.strictEqual(rt.tick(5).type, 'button');
});
