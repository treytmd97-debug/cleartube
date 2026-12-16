const test = require('node:test');
const assert = require('node:assert');
const { formatTime, emptyStateText } = require('../src/mini/format');
const { DEFAULTS, mergeSettings } = require('../src/main/settings');

test('formatTimeMinutes', () => {
  assert.strictEqual(formatTime(65), '1:05');
  assert.strictEqual(formatTime(0), '0:00');
  assert.strictEqual(formatTime(59.9), '0:59');
});
test('formatTimeHours', () => assert.strictEqual(formatTime(3725), '1:02:05'));
test('formatTimeNaN', () => {
  assert.strictEqual(formatTime(NaN), '0:00');
  assert.strictEqual(formatTime(-3), '0:00');
});
test('emptyStateText', () => {
  assert.strictEqual(emptyStateText(null), 'Nothing playing');
  assert.strictEqual(emptyStateText({ title: '' }), 'Nothing playing');
  assert.strictEqual(emptyStateText({ title: 'Song' }), null);
});
test('miniPositionDefaultsAndSurvives', () => {
  assert.deepStrictEqual(mergeSettings(DEFAULTS, {}).mini, { x: -1, y: -1 });
  assert.deepStrictEqual(mergeSettings(DEFAULTS, { mini: { x: 100, y: 'a' } }).mini, { x: 100, y: -1 });
});
