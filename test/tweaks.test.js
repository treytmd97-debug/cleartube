const test = require('node:test');
const assert = require('node:assert');
const { buildTweakCss } = require('../src/preload/tweaks');
const { DEFAULTS } = require('../src/main/settings');

const s = (over) => ({ ...DEFAULTS, hideEndCards: false, ...over });

test('allOffEmptyCss', () => {
  assert.strictEqual(buildTweakCss(s({})).trim(), '');
});

test('hideShortsContainsReelShelf', () => {
  const css = buildTweakCss(s({ hideShorts: true }));
  assert.match(css, /ytd-reel-shelf-renderer/);
  assert.match(css, /ytd-rich-shelf-renderer\[is-shorts\]/);
  assert.match(css, /display:\s*none\s*!important/);
});

test('hideCommentsSelector', () => {
  const css = buildTweakCss(s({ hideComments: true }));
  assert.match(css, /#comments/);
  assert.doesNotMatch(css, /reel-shelf/);
});

test('hideEndCardsSelector', () => {
  assert.match(buildTweakCss(s({ hideEndCards: true })), /\.ytp-ce-element/);
});
