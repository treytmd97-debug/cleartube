// Headless end-to-end check: boots the real app against youtube.com.
// Run: npm run smoke   (CLEARTUBE_ADBLOCK_FAIL=1 to simulate offline filter lists)
const { app } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'ct-smoke-')));
app.commandLine.appendSwitch('no-sandbox');
const { createApp } = require('../src/main/app');

const checks = [];
const check = (name, ok, detail = '') => { checks.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn().catch(() => null); if (v) return v; await sleep(250); }
  return null;
}

const STAGES = (process.env.SMOKE_STAGES || 'start,base,sponsor,music,mpris,tray,mini,hypr,settings').split(',');

// YouTube serves a bot-check page to datacenter IPs for /watch, so player
// features are checked on a local stand-in page (test/fixtures/watch.html)
// with real SponsorBlock data for a real video id.
const http = require('node:http');
function serveFixture() {
  const dir = path.join(__dirname, '../test/fixtures');
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/watch') { res.setHeader('content-type', 'text/html'); return fs.createReadStream(path.join(dir, u.searchParams.get('music') ? 'music.html' : 'watch.html')).pipe(res); }
    if (u.pathname === '/art.png') { res.setHeader('content-type', 'image/png'); return fs.createReadStream(path.join(__dirname, '../build/icon.png')).pipe(res); }
    if (u.pathname === '/v.webm' || u.pathname === '/va.webm') {
      const file = path.join(dir, u.pathname.slice(1));
      const size = fs.statSync(file).size;
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
      if (m) {
        const start = +m[1]; const end = m[2] ? +m[2] : size - 1;
        res.writeHead(206, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': size });
      return fs.createReadStream(file).pipe(res);
    }
    res.statusCode = 404; res.end();
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));
}

process.on('unhandledRejection', (err) => { console.log('FAIL smoke crashed —', err && err.stack); console.log('SMOKE FAILED'); app.exit(1); });

app.whenReady().then(async () => {
  const ct = createApp();
  ct.store.set({ startWith: STAGES.includes('start') ? 'ask' : 'youtube' });
  const state = await ct.start();

  if (STAGES.includes('start')) {
    check('startScreenShownWhenAsk', state.active === 'start' && !!state.views.start);
    const sjs = (code) => state.views.start.webContents.executeJavaScript(code, true);
    await waitFor(() => sjs("!!document.querySelector('[data-site=youtube]')"), 5000);
    await sjs("document.querySelector('[data-site=youtube]').click()");
    await waitFor(async () => state.active === 'youtube' && state.views.youtube && !state.views.youtube.webContents.isLoading(), 20000);
    check('chooseWithoutRememberKeepsAsk', state.active === 'youtube' && ct.store.get().startWith === 'ask', `active=${state.active} startWith=${ct.store.get().startWith}`);
    const ytUrl = state.views.youtube.webContents.getURL();
    const ywc = state.views.youtube.webContents;
    ywc.focus();
    ywc.sendInputEvent({ type: 'keyDown', keyCode: 'M', modifiers: ['control'] });
    ywc.sendInputEvent({ type: 'keyUp', keyCode: 'M', modifiers: ['control'] });
    await waitFor(async () => state.active === 'music', 5000);
    check('ctrlMCreatesAndKeeps', state.active === 'music' && !!state.views.music && state.views.youtube.webContents.getURL() === ytUrl, `active=${state.active}`);
    await sjs("document.getElementById('remember').checked = true; document.querySelector('[data-site=music]').click()");
    await waitFor(async () => ct.store.get().startWith === 'music', 3000);
    check('rememberSetsStartWith', ct.store.get().startWith === 'music');
    ct.showView('youtube');
  }

  const wc = state.views.youtube.webContents;
  const js = (code) => wc.executeJavaScript(code, true);

  check('youtube loaded', /youtube\.com/.test(wc.getURL()), wc.getURL());
  const ua = await js('navigator.userAgent');
  // Google sign-in refuses a user agent that claims to be Chrome while the
  // browser's brand list says otherwise, so ClearTube sends Electron's own UA.
  check('UA is Electron default (needed for Google sign-in)', ua === wc.session.getUserAgent() && /Electron\//.test(ua), ua);

  if (process.env.CLEARTUBE_ADBLOCK_FAIL) {
    check('app runs without ad blocker', state.adblock.available === false);
  } else {
    check('ad blocker loaded', state.adblock.available === true);
    const before = state.blockedCount;
    await js("fetch('https://www.youtube.com/pagead/viewthroughconversion/1/').catch(()=>0)");
    await waitFor(async () => state.blockedCount > before, 5000);
    check('ad request blocked', state.blockedCount > before, `blocked=${state.blockedCount}`);
  }

  if (STAGES.includes('sponsor')) {
    // Real video id with a community sponsor segment at ~21.5s–72.8s.
    const vid = process.env.SMOKE_VIDEO || 'edkymo3w4Ms';
    const base = await serveFixture();
    ct.store.set({ theater: true });
    await wc.loadURL(`${base}/watch?v=${vid}`);
    const theater = await waitFor(() => js("document.querySelector('ytd-watch-flexy').hasAttribute('theater')"), 10000);
    check('theater mode applied on open', !!theater);
    const n = await waitFor(() => js('window.__cleartube && window.__cleartube.segmentCount()'), 20000);
    check('sponsorblock segments fetched', n > 0, `segments=${n}`);
    const markers = await waitFor(() => js("document.querySelectorAll('.cleartube-marker').length"), 15000);
    check('progress bar markers drawn', markers > 0, `markers=${markers}`);
    const gear = await waitFor(() => js("!!document.querySelector('.cleartube-gear')"), 5000);
    check('settings gear added to masthead', !!gear);
    await js("(async () => { const v = document.querySelector('#movie_player video'); await new Promise(r => v.readyState >= 1 ? r() : v.addEventListener('loadedmetadata', r, { once: true })); v.currentTime = 25; await v.play().catch(() => {}); })()");
    const after = await waitFor(() => js("(() => { const t = document.querySelector('#movie_player video').currentTime; return t > 70 ? t : 0; })()"), 10000);
    check('sponsor segment auto-skipped', after > 70, `currentTime=${after}`);
    const toast = await js("(document.querySelector('.cleartube-toast')||{}).textContent || ''");
    check('skip notice shown', /Skipped Sponsor/.test(toast), toast);
    await js("document.querySelector('.cleartube-undo').click()");
    await sleep(1500);
    const back = await js("document.querySelector('#movie_player video').currentTime");
    check('undo returns to segment and stays', back > 20 && back < 70, `currentTime=${back}`);

    // Fallback ad skipper: simulate YouTube's ad-showing state.
    await js("document.getElementById('movie_player').classList.add('ad-showing')");
    await sleep(800);
    const ad = await js("(() => { const v = document.querySelector('#movie_player video'); return { rate: v.playbackRate, muted: v.muted }; })()");
    check('ad fallback fast-forwards and mutes', ad.rate === 16 && ad.muted, JSON.stringify(ad));
    await js("document.getElementById('movie_player').classList.remove('ad-showing')");
    await sleep(800);
    const rate = await js("document.querySelector('#movie_player video').playbackRate");
    check('playback restored after ad', rate === 1, `rate=${rate}`);
  }

  if (STAGES.includes('music')) {
    const base = await serveFixture();
    const mv = ct.ensureSite('music');
    ct.showView('music');
    const mjs = (code) => mv.webContents.executeJavaScript(code, true);
    await mv.webContents.loadURL(`${base}/watch?v=edkymo3w4Ms&music=1`);
    const n = await waitFor(() => mjs('window.__cleartube && window.__cleartube.segmentCount()'), 20000);
    check('musicSegmentsFetched', n > 0, `segments=${n}`);
    const markers = await waitFor(() => mjs("document.querySelectorAll('#sliderContainer .cleartube-marker').length"), 15000);
    check('musicMarkersDrawn', markers > 0, `markers=${markers}`);
    check('musicGearAdded', !!(await waitFor(() => mjs("!!document.querySelector('ytmusic-nav-bar #left-content .cleartube-gear')"), 5000)));
    await mjs("(async () => { const v = document.querySelector('#movie_player video'); await new Promise(r => v.readyState >= 1 ? r() : v.addEventListener('loadedmetadata', r, { once: true })); v.currentTime = 25; await v.play().catch(() => {}); })()");
    const after = await waitFor(() => mjs("(() => { const t = document.querySelector('#movie_player video').currentTime; return t > 70 ? t : 0; })()"), 10000);
    check('musicAutoSkip', after > 70, `currentTime=${after}`);
    const toastPos = await mjs("(() => { const t = document.querySelector('.cleartube-toast'); return t ? getComputedStyle(t).position + ' ' + t.textContent : ''; })()");
    check('musicToastAbovePlayerBar', /^fixed Skipped Sponsor/.test(toastPos), toastPos);
    await mjs("document.querySelector('.cleartube-undo').click()");
    await sleep(1500);
    const back = await mjs("document.querySelector('#movie_player video').currentTime");
    check('musicUndoWorks', back > 20 && back < 70, `currentTime=${back}`);
    const st = await waitFor(async () => (state.music && state.music.title === 'Fixture Song' && state.music.playing) ? state.music : null, 5000);
    check('musicStateReported', !!st && st.artist === 'Fixture Artist' && /art\.png$/.test(st.art) && st.duration > 800, JSON.stringify(st));
    ct.sendMusicCommand('playpause');
    const paused = await waitFor(async () => state.music && state.music.playing === false, 5000);
    check('musicCommandPlaypause', !!paused);
    ct.sendMusicCommand('next');
    check('musicCommandNext', (await waitFor(() => mjs('window.__next || 0'), 3000)) === 1);
    ct.showView('youtube');
  }

  if (STAGES.includes('mpris') && process.platform === 'linux' && process.env.DBUS_SESSION_BUS_ADDRESS) {
    // Async on purpose: Chromium answers MPRIS calls on this process's main thread, so a
    // blocking call would time out waiting for itself.
    const { execFile } = require('node:child_process');
    const bus = (...args) => new Promise((resolve) => execFile('busctl', ['--user', ...args], { encoding: 'utf8' }, (err, out, errOut) => resolve(err ? 'ERR ' + String(errOut || err.message).trim() : out)));
    const base = await serveFixture();
    const mv = ct.ensureSite('music');
    ct.showView('music');
    const mjs = (code) => mv.webContents.executeJavaScript(code, true);
    await mv.webContents.loadURL(`${base}/watch?v=edkymo3w4Ms&music=1`);
    await waitFor(() => mjs("!!document.querySelector('#movie_player video')"), 10000);
    // v.webm has no sound track, and Chromium only offers media controls for audible media.
    await mjs("(async () => { const v = document.querySelector('#movie_player video'); v.src = '/va.webm'; v.muted = false; v.volume = 0.2; await v.play().catch(() => {}); })()");
    const name = await waitFor(async () => ((await bus('list', '--no-legend')).match(/org\.mpris\.MediaPlayer2\.\S+/) || [])[0], 10000);
    check('mprisNameOnBus', !!name, name || 'none');
    if (name) {
      const status = (await bus('get-property', name, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player', 'PlaybackStatus')).trim();
      check('mprisReportsPlaying', /Playing/.test(status), status || 'empty');
      await bus('call', name, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player', 'PlayPause');
      const paused = await waitFor(() => mjs("document.querySelector('#movie_player video').paused"), 5000);
      check('mprisPlayPausePauses', !!paused);
    }
    ct.showView('youtube');
  }

  if (STAGES.includes('tray')) {
    // Needs the music stage: YouTube Music fixture loaded and paused.
    if (!state.music.playing) ct.sendMusicCommand('playpause');
    await waitFor(async () => state.music.playing, 5000);
    const base = await serveFixture();
    await wc.loadURL(`${base}/watch?v=edkymo3w4Ms`);
    // Hover previews on YouTube's home page play muted: they must not pause the music.
    await js("(async () => { const v = document.querySelector('#movie_player video'); v.muted = true; await v.play().catch(() => {}); })()");
    await sleep(1500);
    check('mutedPreviewKeepsMusic', state.music.playing === true);
    await js("(async () => { const v = document.querySelector('#movie_player video'); v.pause(); v.muted = false; await v.play().catch(() => {}); })()");
    check('youtubePlayPausesMusic', !!(await waitFor(async () => state.music.playing === false, 5000)));
    // Unmuting a playing video counts as starting it.
    ct.sendMusicCommand('playpause');
    await waitFor(async () => state.music.playing, 5000);
    await js("(async () => { const v = document.querySelector('#movie_player video'); v.muted = true; await new Promise(r => setTimeout(r, 300)); v.muted = false; })()");
    check('unmutingVideoPausesMusic', !!(await waitFor(async () => state.music.playing === false, 5000)));
    await js("document.querySelector('#movie_player video').pause()");

    ct.sendMusicCommand('playpause');
    await waitFor(async () => state.music.playing, 5000);
    check('trayCreated', !!state.tray);
    state.win.close();
    await sleep(500);
    check('closeHidesToTray', !state.win.isDestroyed() && !state.win.isVisible());
    state.win.show();
    ct.sendMusicCommand('pause');
    await waitFor(async () => state.music.playing === false, 5000);
  }

  if (STAGES.includes('mini')) {
    // Needs the music stage: fixture song loaded.
    ct.events.emit('toggle-mini');
    const mini = await waitFor(async () => state.miniWin && !state.miniWin.webContents.isLoading() && state.miniWin, 5000);
    check('miniOpens', !!mini && mini.isAlwaysOnTop(), mini ? `bounds=${JSON.stringify(mini.getBounds())}` : '');
    const mjs = (code) => mini.webContents.executeJavaScript(code, true);
    const title = await waitFor(async () => { const t = await mjs("document.getElementById('title').textContent"); return t === 'Fixture Song' ? t : null; }, 5000);
    check('miniShowsTitle', title === 'Fixture Song', String(title));
    const before = state.music.playing;
    await mjs("document.getElementById('playpause').click()");
    const toggled = await waitFor(async () => state.music.playing !== before, 5000);
    check('miniPlayPauseReachesMusic', !!toggled, `before=${before} now=${state.music.playing}`);
    if (state.music.playing) ct.sendMusicCommand('pause');
    ct.events.emit('toggle-mini');
    check('miniToggleCloses', !!(await waitFor(async () => !state.miniWin || state.miniWin.isDestroyed(), 3000)));
  }

  if (STAGES.includes('hypr')) {
    // Pretend we're on Hyprland: a fake hyprctl records what ClearTube asks for.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-hypr-'));
    const log = path.join(dir, 'calls.log');
    fs.writeFileSync(path.join(dir, 'hyprctl'), `#!/bin/sh
echo "$*" >> "${log}"
case "$1" in
  clients) printf '[{"address":"0xfeed","pid":${process.pid},"title":"ClearTube mini player"},{"address":"0xbeef","pid":${process.pid},"title":"ClearTube Settings"}]' ;;
  monitors) printf '[{"id":0,"x":0,"y":0,"width":1920,"height":1080,"scale":1,"reserved":[0,30,0,0],"focused":true}]' ;;
  *) echo ok ;;
esac
`, { mode: 0o755 });
    process.env.PATH = `${dir}:${process.env.PATH}`;
    process.env.HYPRLAND_INSTANCE_SIGNATURE = 'smoke';
    if (state.miniWin && !state.miniWin.isDestroyed()) state.miniWin.close();
    ct.events.emit('toggle-mini');
    const calls = await waitFor(async () => { const t = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''; return /0xfeed/.test(t) && /pin/.test(t) ? t : null; }, 5000);
    check('hyprMiniFloatsPinsAndPlaces', !!calls && /setfloating address:0xfeed/.test(calls) && /movewindowpixel exact 1536 944,address:0xfeed/.test(calls) && /pin address:0xfeed/.test(calls), calls ? calls.split('\n').pop() || calls : 'no calls');
    ct.openSettings();
    const calls2 = await waitFor(async () => { const t = fs.readFileSync(log, 'utf8'); return /0xbeef/.test(t) ? t : null; }, 5000);
    check('hyprSettingsFloatsCentered', !!calls2 && /setfloating address:0xbeef/.test(calls2) && /movewindowpixel exact 700 235,address:0xbeef/.test(calls2));
    if (state.settingsWin && !state.settingsWin.isDestroyed()) {
      const sw = state.settingsWin;
      await new Promise((r) => { sw.once('closed', r); sw.close(); });
    }
    ct.events.emit('toggle-mini');
    delete process.env.HYPRLAND_INSTANCE_SIGNATURE;
  }

  if (STAGES.includes('settings')) {
    const sw = ct.openSettings();
    await new Promise((r) => sw.webContents.once('did-finish-load', r));
    await sw.webContents.executeJavaScript("window.cleartube.set({ hideShorts: true })");
    const css = await waitFor(() => js("(document.getElementById('cleartube-tweaks')||{}).textContent || ''"), 5000);
    check('settings change reaches YouTube page', /ytd-reel-shelf-renderer/.test(css || ''));
    const rows = await sw.webContents.executeJavaScript("document.querySelectorAll('[data-category]').length");
    check('settings lists all 8 categories', rows === 8, `rows=${rows}`);
    const sw2 = sw.webContents;
    ct.store.set({ startWith: 'music' });
    await sleep(300);
    await sw2.executeJavaScript("(() => { const s = document.querySelector('select[aria-label=\\'Start with\\']'); s.value = 'youtube'; s.dispatchEvent(new Event('change')); })()").catch(() => {});
    await waitFor(async () => ct.store.get().startWith === 'youtube', 3000);
    check('settingsHasStartWith', ct.store.get().startWith === 'youtube', `startWith=${ct.store.get().startWith}`);
    let reloaded = false;
    wc.once('did-start-loading', () => { reloaded = true; });
    ct.store.set({ adblock: false });
    await waitFor(async () => reloaded, 5000);
    check('adblockToggleReloadsPages', reloaded);
    ct.store.set({ adblock: true });
  }

  const ok = checks.every(Boolean);
  console.log(ok ? 'SMOKE OK' : 'SMOKE FAILED');
  app.exit(ok ? 0 : 1);
});
