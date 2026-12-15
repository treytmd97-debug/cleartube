const test = require('node:test');
const assert = require('node:assert');
const { visibleBounds } = require('../src/main/window-bounds');

const primary = { x: 0, y: 0, width: 1920, height: 1040 };

test('keepsPositionOnVisibleScreen', () => {
  assert.deepStrictEqual(visibleBounds({ width: 1280, height: 800, x: 100, y: 50 }, [primary]), { width: 1280, height: 800, x: 100, y: 50 });
});

test('dropsPositionFromDisconnectedMonitor', () => {
  assert.deepStrictEqual(visibleBounds({ width: 1280, height: 800, x: 2500, y: 100 }, [primary]), { width: 1280, height: 800 });
});

test('shrinksWindowLargerThanScreen', () => {
  const small = { x: 0, y: 0, width: 1366, height: 728 };
  assert.deepStrictEqual(visibleBounds({ width: 2560, height: 1400 }, [small]), { width: 1366, height: 728 });
});

test('keepsPositionOnSecondMonitor', () => {
  const second = { x: 1920, y: 0, width: 2560, height: 1400 };
  assert.deepStrictEqual(visibleBounds({ width: 1280, height: 800, x: 2500, y: 100 }, [primary, second]), { width: 1280, height: 800, x: 2500, y: 100 });
});
