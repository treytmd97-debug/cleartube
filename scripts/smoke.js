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

const STAGES = (process.env.SMOKE_STAGES || 'base').split(',');

app.whenReady().then(async () => {
  const ct = createApp();
  const state = await ct.start();
  const wc = state.win.webContents;
  const js = (code) => wc.executeJavaScript(code, true);

  check('youtube loaded', /youtube\.com/.test(wc.getURL()), wc.getURL());
  const ua = await js('navigator.userAgent');
  check('UA has no Electron token', !/Electron|cleartube/i.test(ua), ua);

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
    // A video with long-standing community sponsor segments.
    const vid = process.env.SMOKE_VIDEO || 'oHg5SJYRHA0';
    await wc.loadURL(`https://www.youtube.com/watch?v=${vid}`).catch(() => {});
    const n = await waitFor(() => js('window.__cleartube && window.__cleartube.segmentCount()'), 20000);
    check('sponsorblock segments fetched', n > 0, `segments=${n}`);
    const markers = await waitFor(() => js("document.querySelectorAll('.cleartube-marker').length"), 15000);
    check('progress bar markers drawn', markers > 0, `markers=${markers}`);
  }

  if (STAGES.includes('settings')) {
    const sw = ct.openSettings();
    await new Promise((r) => sw.webContents.once('did-finish-load', r));
    await sw.webContents.executeJavaScript("window.cleartube.set({ hideShorts: true })");
    const css = await waitFor(() => js("(document.getElementById('cleartube-tweaks')||{}).textContent || ''"), 5000);
    check('settings change reaches YouTube page', /ytd-reel-shelf-renderer/.test(css || ''));
    const rows = await sw.webContents.executeJavaScript("document.querySelectorAll('[data-category]').length");
    check('settings lists all 8 categories', rows === 8, `rows=${rows}`);
  }

  const ok = checks.every(Boolean);
  console.log(ok ? 'SMOKE OK' : 'SMOKE FAILED');
  app.exit(ok ? 0 : 1);
});
