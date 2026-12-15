const test = require('node:test');
const assert = require('node:assert');
const { CATEGORIES, COLORS, LABELS, hashPrefix, fetchSegments, decide } = require('../src/shared/sponsorblock');

const ACTIONS = { sponsor: 'skip', intro: 'button', preview: 'off', selfpromo: 'skip' };
const seg = (uuid, category, start, end) => ({ uuid, category, start, end });
const fresh = () => ({ skipped: new Set(), undone: new Set() });

const okFetch = (body) => async (url) => ({ ok: true, status: 200, json: async () => body, url });

test('categoriesHaveColorsAndLabels', () => {
  assert.strictEqual(CATEGORIES.length, 8);
  for (const c of CATEGORIES) { assert.ok(COLORS[c]); assert.ok(LABELS[c]); }
});

test('hashPrefixKnown', async () => {
  assert.strictEqual(await hashPrefix('dQw4w9WgXcQ'), '5f6b');
});

test('fetchUsesPrefixUrlAndFiltersOtherVideos', async () => {
  let called;
  const body = [
    { videoID: 'other', segments: [{ category: 'sponsor', actionType: 'skip', segment: [1, 2], UUID: 'x' }] },
    { videoID: 'dQw4w9WgXcQ', segments: [
      { category: 'sponsor', actionType: 'skip', segment: [10, 20], UUID: 'a' },
      { category: 'sponsor', actionType: 'mute', segment: [30, 40], UUID: 'b' },
    ] },
  ];
  const f = async (url) => { called = url; return okFetch(body)(url); };
  const out = await fetchSegments('dQw4w9WgXcQ', ['sponsor'], f);
  assert.match(called, /^https:\/\/sponsor\.ajay\.app\/api\/skipSegments\/5f6b\?categories=/);
  assert.ok(!called.includes('dQw4w9WgXcQ'), 'video id must not be sent in full');
  assert.deepStrictEqual(out, [seg('a', 'sponsor', 10, 20)]);
});

test('fetch404ReturnsEmpty', async () => {
  const out = await fetchSegments('abc', ['sponsor'], async () => ({ ok: false, status: 404 }));
  assert.deepStrictEqual(out, []);
});

test('fetchErrorReturnsEmpty', async () => {
  const out = await fetchSegments('abc', ['sponsor'], async () => { throw new Error('offline'); });
  assert.deepStrictEqual(out, []);
});

test('fetchEmptyCategoriesSkipsRequest', async () => {
  let n = 0;
  const out = await fetchSegments('abc', [], async () => { n++; });
  assert.deepStrictEqual(out, []);
  assert.strictEqual(n, 0);
});

test('decideSkipInside', () => {
  const r = decide([seg('a', 'sponsor', 10, 20)], 12, ACTIONS, fresh());
  assert.strictEqual(r.type, 'skip');
  assert.strictEqual(r.segment.uuid, 'a');
});

test('decideNullOutside', () => {
  assert.strictEqual(decide([seg('a', 'sponsor', 10, 20)], 5, ACTIONS, fresh()).type, null);
  assert.strictEqual(decide([seg('a', 'sponsor', 10, 20)], 19.9, ACTIONS, fresh()).type, null);
});

test('alreadySkippedNotRepeated', () => {
  const st = fresh(); st.skipped.add('a');
  assert.strictEqual(decide([seg('a', 'sponsor', 10, 20)], 12, ACTIONS, st).type, null);
});

test('undoneSegmentNotReskipped', () => {
  const st = fresh(); st.undone.add('a');
  assert.strictEqual(decide([seg('a', 'sponsor', 10, 20)], 12, ACTIONS, st).type, null);
});

test('offCategoryIgnored', () => {
  assert.strictEqual(decide([seg('p', 'preview', 0, 30)], 5, ACTIONS, fresh()).type, null);
});

test('buttonCategory', () => {
  const r = decide([seg('i', 'intro', 0, 30)], 5, ACTIONS, fresh());
  assert.strictEqual(r.type, 'button');
});
