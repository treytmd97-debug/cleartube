const test = require('node:test');
const assert = require('node:assert');
const { findClient, placementBatch, placeHyprlandWindow } = require('../src/main/hyprland');

const client = { address: '0xabc', pid: 42, title: 'ClearTube mini player' };
const mon = (o) => ({ id: 0, x: 0, y: 0, width: 1920, height: 1080, scale: 1, reserved: [0, 0, 0, 0], focused: true, ...o });

test('findsClientByPidAndTitle', () => {
  const clients = [{ address: '0x1', pid: 42, title: 'ClearTube' }, client, { address: '0x2', pid: 7, title: 'ClearTube mini player' }];
  assert.strictEqual(findClient(clients, { pid: 42, title: 'ClearTube mini player' }), client);
});

test('noMatchingClientGivesNull', () => {
  assert.strictEqual(findClient([], { pid: 42, title: 'x' }), null);
  assert.strictEqual(findClient(null, { pid: 42, title: 'x' }), null);
});

test('bottomRightRespectsScaleAndReserved', () => {
  const b = placementBatch(client, [mon({ width: 2560, height: 1440, scale: 1.5, reserved: [0, 30, 10, 20] })], { width: 360, height: 112, corner: 'bottom-right' });
  const x = Math.round(2560 / 1.5 - 10 - 360 - 24);
  const y = Math.round(1440 / 1.5 - 20 - 112 - 24);
  assert.match(b, new RegExp(`dispatch movewindowpixel exact ${x} ${y},address:0xabc`));
  assert.match(b, /^dispatch setfloating address:0xabc;/);
  assert.match(b, /dispatch resizewindowpixel exact 360 112,address:0xabc/);
});

test('usesFocusedMonitor', () => {
  const b = placementBatch(client, [mon({ focused: false }), mon({ id: 1, x: 1920, focused: true })], { width: 360, height: 112, corner: 'bottom-right' });
  assert.match(b, new RegExp(`movewindowpixel exact ${1920 + 1920 - 360 - 24} `));
});

test('centerMovesThisWindowWithinReservedArea', () => {
  // centerwindow acts on whichever window has focus, so center by address instead.
  const b = placementBatch(client, [mon({ reserved: [0, 30, 0, 0] })], { width: 520, height: 640, corner: 'center' });
  assert.match(b, new RegExp(`dispatch movewindowpixel exact ${(1920 - 520) / 2} ${30 + (1080 - 30 - 640) / 2},address:0xabc`));
  assert.doesNotMatch(b, /centerwindow/);
});

test('prefersTheWindowsOwnMonitor', () => {
  const b = placementBatch({ ...client, monitor: 0 }, [mon({ focused: false }), mon({ id: 1, x: 1920, focused: true })], { width: 520, height: 640, corner: 'center' });
  assert.match(b, new RegExp(`movewindowpixel exact ${(1920 - 520) / 2} `));
});

test('pinOnlyWhenAsked', () => {
  assert.doesNotMatch(placementBatch(client, [mon()], { width: 1, height: 1, corner: 'center' }), /pin/);
  assert.match(placementBatch(client, [mon()], { width: 1, height: 1, corner: 'center', pin: true }), /dispatch pin address:0xabc$/);
});

const fakeWin = { getTitle: () => 'ClearTube mini player', webContents: { getOSProcessId: () => 0 }, isDestroyed: () => false };

test('runnerSwallowsHyprctlFailure', async () => {
  const ok = await placeHyprlandWindow(fakeWin, { width: 1, height: 1, corner: 'center' }, {
    env: { HYPRLAND_INSTANCE_SIGNATURE: 'x' }, platform: 'linux', pid: 42, tries: 2, delayMs: 1,
    exec: async () => { throw new Error('hyprctl: not found'); },
  });
  assert.strictEqual(ok, false);
});

test('runnerPlacesWhenClientAppears', async () => {
  const calls = [];
  let n = 0;
  const exec = async (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'clients') return JSON.stringify(++n < 2 ? [] : [client]);
    if (args[0] === 'monitors') return JSON.stringify([mon()]);
    return 'ok';
  };
  const ok = await placeHyprlandWindow(fakeWin, { width: 360, height: 112, corner: 'bottom-right', pin: true }, {
    env: { HYPRLAND_INSTANCE_SIGNATURE: 'x' }, platform: 'linux', pid: 42, tries: 5, delayMs: 1, exec,
  });
  assert.strictEqual(ok, true);
  assert.ok(calls.some((c) => c.startsWith('--batch dispatch setfloating address:0xabc')), calls.join('\n'));
});

test('offHyprlandDoesNothing', async () => {
  let called = false;
  const exec = async () => { called = true; return '[]'; };
  assert.strictEqual(await placeHyprlandWindow(fakeWin, {}, { env: {}, platform: 'linux', exec }), false);
  assert.strictEqual(await placeHyprlandWindow(fakeWin, {}, { env: { HYPRLAND_INSTANCE_SIGNATURE: 'x' }, platform: 'win32', exec }), false);
  assert.strictEqual(called, false);
});
