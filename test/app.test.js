const test = require('node:test');
const assert = require('node:assert');
const { chromeUserAgent, isInternal, isSignIn } = require('../src/main/app');

test('chromeUserAgentStripsElectronAndAppTokens', () => {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) cleartube/1.0.0 Chrome/140.0.0.0 Electron/45.7.0 Safari/537.36';
  assert.strictEqual(chromeUserAgent(ua), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36');
});

test('youtubeLinksStayInApp', () => {
  assert.ok(isInternal('https://www.youtube.com/watch?v=x'));
  assert.ok(isInternal('https://m.youtube.com/'));
  assert.ok(isInternal('https://youtu.be/x'));
  assert.ok(!isInternal('https://evil-youtube.com/'));
  assert.ok(!isInternal('https://example.com/?u=youtube.com'));
});

test('googleSignInAllowed', () => {
  assert.ok(isSignIn('https://accounts.google.com/ServiceLogin'));
  assert.ok(!isSignIn('https://notgoogle.com/'));
});
