const test = require('node:test');
const assert = require('node:assert');
const { checkVersion } = require('../scripts/check-version');

test('rejectsMalformedVersions', () => {
  for (const v of ['1.2', 'v1.2.1', '1.2.1-beta', '', ' 1.2.1']) {
    const r = checkVersion(v, '1.2.0');
    assert.strictEqual(r.ok, false, v);
    assert.match(r.message, /like 1\.2\.1/);
  }
});

test('rejectsLowerVersion', () => {
  const r = checkVersion('1.1.9', '1.2.0');
  assert.strictEqual(r.ok, false);
  assert.match(r.message, /lower/);
});

test('allowsSameVersion', () => {
  assert.strictEqual(checkVersion('1.2.0', '1.2.0').ok, true);
});

test('comparesNumerically', () => {
  assert.strictEqual(checkVersion('1.10.0', '1.9.0').ok, true);
  assert.strictEqual(checkVersion('2.0.0', '1.99.99').ok, true);
});
