const test = require('node:test');
const assert = require('node:assert');
const { SITES, initialView, otherSite, windowTitle } = require('../src/main/sites');

test('sitesHaveUrls', () => {
  assert.strictEqual(SITES.youtube.url, 'https://www.youtube.com/');
  assert.strictEqual(SITES.music.url, 'https://music.youtube.com/');
});
test('initialViewAskShowsStart', () => assert.strictEqual(initialView({ startWith: 'ask' }), 'start'));
test('initialViewRemembered', () => {
  assert.strictEqual(initialView({ startWith: 'music' }), 'music');
  assert.strictEqual(initialView({ startWith: 'youtube' }), 'youtube');
});
test('otherSiteFlips', () => {
  assert.strictEqual(otherSite('youtube'), 'music');
  assert.strictEqual(otherSite('music'), 'youtube');
  assert.strictEqual(otherSite('start'), 'music');
});
test('windowTitleStripsSuffix', () => {
  assert.strictEqual(windowTitle('music', 'Song - YouTube Music'), 'Song — ClearTube Music');
  assert.strictEqual(windowTitle('youtube', 'Cats - YouTube'), 'Cats — ClearTube');
});
test('windowTitleEmpty', () => {
  assert.strictEqual(windowTitle('youtube', ''), 'ClearTube');
  assert.strictEqual(windowTitle('music', 'YouTube Music'), 'ClearTube Music');
});
