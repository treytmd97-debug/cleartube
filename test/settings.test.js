const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DEFAULTS, mergeSettings, createStore } = require('../src/main/settings');

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-')), 'settings.json');

test('missingKeysFilledFromDefaults', () => {
  const s = mergeSettings(DEFAULTS, { hideShorts: true, sponsorblock: { actions: { intro: 'skip' } } });
  assert.strictEqual(s.hideShorts, true);
  assert.strictEqual(s.adblock, true);
  assert.strictEqual(s.sponsorblock.actions.intro, 'skip');
  assert.strictEqual(s.sponsorblock.actions.sponsor, 'skip');
  assert.strictEqual(s.sponsorblock.enabled, true);
});

test('unknownKeysDropped', () => {
  const s = mergeSettings(DEFAULTS, { bogus: 1 });
  assert.ok(!('bogus' in s));
});

test('wrongTypeFallsBack', () => {
  const s = mergeSettings(DEFAULTS, { hideShorts: 'yes', sponsorblock: 'nope' });
  assert.strictEqual(s.hideShorts, false);
  assert.deepStrictEqual(s.sponsorblock, DEFAULTS.sponsorblock);
});

test('invalidEnumFallsBack', () => {
  const s = mergeSettings(DEFAULTS, { defaultQuality: 'hd9000', sponsorblock: { actions: { sponsor: 'explode' } } });
  assert.strictEqual(s.defaultQuality, 'auto');
  assert.strictEqual(s.sponsorblock.actions.sponsor, 'skip');
});

test('corruptFileGivesDefaults', () => {
  const f = tmpFile();
  fs.writeFileSync(f, '{not json');
  assert.deepStrictEqual(createStore(f).get(), DEFAULTS);
});

test('setPersistsAndNotifies', () => {
  const f = tmpFile();
  const store = createStore(f);
  let seen = null;
  store.onChange((s) => { seen = s; });
  const out = store.set({ hideComments: true, sponsorblock: { actions: { filler: 'button' } } });
  assert.strictEqual(out.hideComments, true);
  assert.strictEqual(seen.sponsorblock.actions.filler, 'button');
  assert.strictEqual(seen.sponsorblock.actions.sponsor, 'skip');
  assert.strictEqual(createStore(f).get().hideComments, true);
});

test('startWithDefaultsToAsk', () => {
  assert.strictEqual(mergeSettings(DEFAULTS, {}).startWith, 'ask');
});

test('invalidStartWithFallsBack', () => {
  assert.strictEqual(mergeSettings(DEFAULTS, { startWith: 'tv' }).startWith, 'ask');
  assert.strictEqual(mergeSettings(DEFAULTS, { startWith: 'music' }).startWith, 'music');
});
