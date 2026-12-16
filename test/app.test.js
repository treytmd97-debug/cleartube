const test = require('node:test');
const assert = require('node:assert');
const { isInternal, isSignIn } = require('../src/main/app');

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
