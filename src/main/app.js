const { app, BrowserWindow, ipcMain, session, shell, Menu, net, screen } = require('electron');
const path = require('node:path');
const { createStore } = require('./settings');
const { setupAdblock, patchScriptletRunner } = require('./adblock');
const { visibleBounds } = require('./window-bounds');

const HOME = 'https://www.youtube.com/';
const SPONSORBLOCK_API = 'https://sponsor.ajay.app/api/skipSegments/';
const PARTITION = 'persist:cleartube';
const INTERNAL = [/(^|\.)youtube\.com$/, /(^|\.)youtube-nocookie\.com$/, /(^|\.)youtu\.be$/];
const SIGN_IN = [/(^|\.)google\.com$/, /(^|\.)gstatic\.com$/, /(^|\.)googleusercontent\.com$/];

const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const isInternal = (url) => INTERNAL.some((re) => re.test(hostOf(url)));
const isSignIn = (url) => SIGN_IN.some((re) => re.test(hostOf(url)));
const isHttp = (url) => /^https?:/i.test(url);

// Chrome's own UA for this Chromium build, minus the Electron and app tokens,
// so Google treats the window as a normal browser.
function chromeUserAgent(ua) {
  return ua.replace(/\s(Electron|cleartube|ClearTube)\/\S+/g, '');
}

function createApp() {
  const store = createStore(path.join(app.getPath('userData'), 'settings.json'));
  const state = { win: null, settingsWin: null, adblock: null, blockedCount: 0 };

  function broadcast(settings) {
    for (const wc of require('electron').webContents.getAllWebContents()) {
      if (!wc.isDestroyed()) wc.send('settings:changed', settings);
    }
  }

  ipcMain.handle('settings:get', () => store.get());
  ipcMain.handle('settings:set', (_e, patch) => store.set(patch));
  ipcMain.handle('settings:meta', () => {
    const { CATEGORIES, COLORS, LABELS } = require('../shared/sponsorblock');
    const { QUALITIES } = require('./settings');
    return { categories: CATEGORIES, colors: COLORS, labels: LABELS, qualities: QUALITIES, adblockAvailable: !!(state.adblock && state.adblock.available), version: require('../../package.json').version };
  });
  ipcMain.on('settings:open', () => openSettings());
  // SponsorBlock requests go through the main process so YouTube's page CSP/CORS
  // can't interfere. Only the skipSegments endpoint is allowed.
  ipcMain.handle('sponsorblock:fetch', async (_e, url) => {
    if (typeof url !== 'string' || !url.startsWith(SPONSORBLOCK_API)) return { ok: false, status: 400 };
    try {
      const res = await net.fetch(url, { signal: AbortSignal.timeout(5000) });
      return { ok: res.ok, status: res.status, body: res.ok ? await res.json() : null };
    } catch {
      return { ok: false, status: 0 };
    }
  });
  store.onChange((s) => {
    if (state.adblock) state.adblock.setEnabled(s.adblock);
    broadcast(s);
  });

  function openSettings() {
    if (state.settingsWin && !state.settingsWin.isDestroyed()) { state.settingsWin.focus(); return state.settingsWin; }
    const w = new BrowserWindow({
      parent: state.win, modal: false, width: 520, height: 640, resizable: true, minimizable: false,
      title: 'ClearTube Settings', backgroundColor: '#0f0f0f', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, '../settings/preload.js'), sandbox: true, contextIsolation: true },
    });
    w.setMenuBarVisibility(false);
    w.loadFile(path.join(__dirname, '../settings/settings.html'));
    w.webContents.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') w.close();
    });
    state.settingsWin = w;
    return w;
  }

  function handleShortcuts(win) {
    const nav = win.webContents.navigationHistory;
    win.webContents.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return;
      const k = input.key;
      if (input.alt && k === 'ArrowLeft') { if (nav.canGoBack()) nav.goBack(); e.preventDefault(); }
      else if (input.alt && k === 'ArrowRight') { if (nav.canGoForward()) nav.goForward(); e.preventDefault(); }
      else if (k === 'F5' || (input.control && k.toLowerCase() === 'r')) { win.webContents.reload(); e.preventDefault(); }
      else if (input.control && k === ',') { openSettings(); e.preventDefault(); }
      else if (k === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    });
    // Mouse back/forward side buttons (Windows sends these as app-commands).
    win.on('app-command', (_e, cmd) => {
      if (cmd === 'browser-backward' && nav.canGoBack()) nav.goBack();
      if (cmd === 'browser-forward' && nav.canGoForward()) nav.goForward();
    });
  }

  function guardNavigation(win) {
    const wc = win.webContents;
    wc.on('will-navigate', (e, url) => {
      if (!isHttp(url)) { e.preventDefault(); return; }
      if (!isInternal(url) && !isSignIn(url)) { e.preventDefault(); shell.openExternal(url); }
    });
    wc.setWindowOpenHandler(({ url }) => {
      if (isInternal(url)) { wc.loadURL(url); return { action: 'deny' }; }
      if (isSignIn(url)) return { action: 'allow' };
      if (isHttp(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
  }

  function trackBounds(win) {
    let t;
    const save = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
        const b = win.getNormalBounds();
        store.set({ window: { width: b.width, height: b.height, x: b.x, y: b.y, maximized: undefined } });
      }, 500);
    };
    win.on('resize', save);
    win.on('move', save);
  }

  async function start() {
    app.on('web-contents-created', (_e, wc) => patchScriptletRunner(wc));
    const ses = session.fromPartition(PARTITION);
    const ua = chromeUserAgent(ses.getUserAgent());
    ses.setUserAgent(ua);
    app.userAgentFallback = ua;

    const s = store.get();
    state.adblock = await setupAdblock(ses, app.getPath('userData'), s.adblock, {
      onBlocked: () => { state.blockedCount += 1; },
    });

    Menu.setApplicationMenu(null);
    const bounds = visibleBounds(s.window, screen.getAllDisplays().map((d) => d.workArea));
    const win = new BrowserWindow({
      ...bounds,
      minWidth: 480, minHeight: 360, title: 'ClearTube', backgroundColor: '#0f0f0f',
      icon: path.join(__dirname, '../../build/icon.png'),
      webPreferences: {
        partition: PARTITION,
        preload: path.join(__dirname, '../preload/youtube.js'),
        contextIsolation: true,
        sandbox: false, // preload requires local modules
      },
    });
    state.win = win;
    handleShortcuts(win);
    guardNavigation(win);
    trackBounds(win);
    win.on('page-title-updated', (e, title) => { e.preventDefault(); win.setTitle(title.replace(/ - YouTube$/, '') + ' — ClearTube'); });
    await win.loadURL(HOME).catch((err) => console.warn('[ClearTube] load failed:', err.message));
    return state;
  }

  return { start, store, state, openSettings };
}

module.exports = { createApp, chromeUserAgent, isInternal, isSignIn };
