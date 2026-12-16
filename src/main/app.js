const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, Menu, net, screen } = require('electron');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const { createStore } = require('./settings');
const { setupAdblock, patchScriptletRunner } = require('./adblock');
const { visibleBounds } = require('./window-bounds');
const { SITES, initialView, otherSite, windowTitle } = require('./sites');
const { closeAction, createTray } = require('./tray');
const { placeHyprlandWindow } = require('./hyprland');

const SPONSORBLOCK_API = 'https://sponsor.ajay.app/api/skipSegments/';
const PARTITION = 'persist:cleartube';
const INTERNAL = [/(^|\.)youtube\.com$/, /(^|\.)youtube-nocookie\.com$/, /(^|\.)youtu\.be$/];
const SIGN_IN = [/(^|\.)google\.com$/, /(^|\.)gstatic\.com$/, /(^|\.)googleusercontent\.com$/];

const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const isInternal = (url) => INTERNAL.some((re) => re.test(hostOf(url)));
const isSignIn = (url) => SIGN_IN.some((re) => re.test(hostOf(url)));
const isHttp = (url) => /^https?:/i.test(url);

function createApp() {
  const store = createStore(path.join(app.getPath('userData'), 'settings.json'));
  const state = { win: null, miniWin: null, views: {}, active: null, settingsWin: null, adblock: null, blockedCount: 0, music: null, quitting: false };
  const events = new EventEmitter();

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
  // YouTube Music reports its player state; the tray and mini player use it.
  ipcMain.on('music:state', (e, s) => {
    const mv = state.views.music;
    if (!mv || e.sender !== mv.webContents || !s || typeof s !== 'object') return;
    state.music = s;
    events.emit('music-state', s);
  });
  function sendMusicCommand(cmd) {
    const mv = state.views.music;
    if (mv && !mv.webContents.isDestroyed()) mv.webContents.send('music:command', cmd);
  }
  ipcMain.on('music:command', (_e, cmd) => sendMusicCommand(cmd));
  // A YouTube video started: pause YouTube Music so the two don't play over each other.
  ipcMain.on('youtube:playing', (e) => {
    const yv = state.views.youtube;
    if (yv && e.sender === yv.webContents && state.music && state.music.playing) sendMusicCommand('pause');
  });

  function showMain() {
    const w = state.win;
    if (!w || w.isDestroyed()) return;
    if (w.isMinimized()) w.restore();
    w.show();
    w.focus();
  }

  function quit() {
    state.quitting = true;
    app.quit();
  }
  app.on('before-quit', () => { state.quitting = true; });

  // ---- Mini player ----
  const MINI = { width: 360, height: 112 };
  function toggleMini() {
    if (state.miniWin && !state.miniWin.isDestroyed()) { state.miniWin.close(); return null; }
    const saved = store.get().mini;
    const area = screen.getPrimaryDisplay().workArea;
    let x = area.x + area.width - MINI.width - 24;
    let y = area.y + area.height - MINI.height - 24;
    if (saved.x >= 0 && saved.y >= 0) {
      const b = visibleBounds({ ...MINI, x: saved.x, y: saved.y }, screen.getAllDisplays().map((d) => d.workArea));
      if (Number.isFinite(b.x)) { x = b.x; y = b.y; }
    }
    const w = new BrowserWindow({
      ...MINI, x, y, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
      alwaysOnTop: true, skipTaskbar: false, title: 'ClearTube mini player', backgroundColor: '#181818',
      icon: path.join(__dirname, '../../build/icon.png'),
      webPreferences: { preload: path.join(__dirname, '../mini/preload.js'), sandbox: true, contextIsolation: true },
    });
    w.setAlwaysOnTop(true, 'floating');
    w.once('ready-to-show', () => placeHyprlandWindow(w, { ...MINI, corner: 'bottom-right', pin: true }));
    w.loadFile(path.join(__dirname, '../mini/mini.html'));
    w.webContents.on('did-finish-load', () => { if (state.music) w.webContents.send('music:state', state.music); });
    w.webContents.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.control && input.shift && input.key.toLowerCase() === 'm') { e.preventDefault(); w.close(); }
    });
    let t;
    w.on('move', () => { clearTimeout(t); t = setTimeout(() => { if (!w.isDestroyed()) { const [mx, my] = w.getPosition(); store.set({ mini: { x: mx, y: my } }); } }, 400); });
    w.on('closed', () => { if (state.miniWin === w) state.miniWin = null; });
    state.miniWin = w;
    return w;
  }
  events.on('toggle-mini', toggleMini);
  events.on('music-state', (m) => { if (state.miniWin && !state.miniWin.isDestroyed()) state.miniWin.webContents.send('music:state', m); });
  ipcMain.on('mini:show-main', () => showMain());
  ipcMain.on('mini:close', () => { if (state.miniWin && !state.miniWin.isDestroyed()) state.miniWin.close(); });
  ipcMain.on('start:choose', (_e, { site, remember } = {}) => {
    if (!SITES[site]) return;
    if (remember) store.set({ startWith: site });
    showView(site);
  });
  let lastAdblock = store.get().adblock;
  store.onChange((s) => {
    if (state.adblock) state.adblock.setEnabled(s.adblock);
    // Scripts the blocker injected stay in an open page until it reloads, and
    // YouTube never reloads between videos, so apply the change by reloading.
    if (s.adblock !== lastAdblock) {
      lastAdblock = s.adblock;
      for (const site of Object.keys(SITES)) {
        const v = state.views[site];
        if (v && !v.webContents.isDestroyed()) v.webContents.reload();
      }
    }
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
    w.once('ready-to-show', () => placeHyprlandWindow(w, { width: 520, height: 640, corner: 'center' }));
    w.loadFile(path.join(__dirname, '../settings/settings.html'));
    w.webContents.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') w.close();
    });
    state.settingsWin = w;
    return w;
  }

  function handleShortcuts(wc, { site } = {}) {
    wc.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown') return;
      const k = input.key;
      const nav = wc.navigationHistory;
      if (input.alt && k === 'ArrowLeft' && site) { if (nav.canGoBack()) nav.goBack(); e.preventDefault(); }
      else if (input.alt && k === 'ArrowRight' && site) { if (nav.canGoForward()) nav.goForward(); e.preventDefault(); }
      else if ((k === 'F5' || (input.control && k.toLowerCase() === 'r')) && site) { wc.reload(); e.preventDefault(); }
      else if (input.control && k === ',') { openSettings(); e.preventDefault(); }
      else if (input.control && !input.shift && k.toLowerCase() === 'm') { switchSite(); e.preventDefault(); }
      else if (input.control && input.shift && k.toLowerCase() === 'm') { events.emit('toggle-mini'); e.preventDefault(); }
      else if (k === 'F11') { state.win.setFullScreen(!state.win.isFullScreen()); e.preventDefault(); }
    });
  }

  function guardNavigation(wc) {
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

  function layout() {
    if (!state.win || state.win.isDestroyed()) return;
    const [width, height] = state.win.getContentSize();
    for (const v of Object.values(state.views)) v.setBounds({ x: 0, y: 0, width, height });
  }

  function updateTitle() {
    const site = state.active;
    const v = state.views[site];
    if (!SITES[site] || !v) { state.win.setTitle('ClearTube'); return; }
    state.win.setTitle(windowTitle(site, v.webContents.getTitle()));
  }

  function createView(name) {
    let view;
    if (name === 'start') {
      view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, '../start/preload.js'), sandbox: true, contextIsolation: true } });
      view.webContents.loadFile(path.join(__dirname, '../start/start.html'));
      handleShortcuts(view.webContents);
    } else {
      view = new WebContentsView({
        webPreferences: {
          partition: PARTITION,
          preload: path.join(__dirname, `../preload/${name === 'music' ? 'music' : 'youtube'}.js`),
          contextIsolation: true,
          sandbox: false, // preload requires local modules
        },
      });
      const wc = view.webContents;
      handleShortcuts(wc, { site: name });
      guardNavigation(wc);
      wc.on('page-title-updated', () => { if (state.active === name) updateTitle(); });
      // Let the YouTube player's fullscreen button fill the screen.
      wc.on('enter-html-full-screen', () => state.win.setFullScreen(true));
      wc.on('leave-html-full-screen', () => state.win.setFullScreen(false));
      wc.loadURL(SITES[name].url).catch((err) => console.warn(`[ClearTube] ${name} load failed:`, err.message));
    }
    view.setBackgroundColor('#0f0f0f');
    view.setVisible(false);
    state.win.contentView.addChildView(view);
    state.views[name] = view;
    layout();
    return view;
  }

  const ensureView = (name) => state.views[name] || createView(name);
  const ensureSite = (site) => ensureView(site);

  function showView(name) {
    const view = ensureView(name);
    for (const [n, v] of Object.entries(state.views)) v.setVisible(n === name);
    state.active = name;
    updateTitle();
    if (state.win.isVisible()) view.webContents.focus();
    events.emit('active', name);
    return view;
  }

  function switchSite() { return showView(otherSite(state.active)); }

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
    // Keep Electron's own user agent. Disguising it as Chrome makes Google's
    // sign-in reject the app ("This browser or app may not be secure"), because
    // the browser's brand list still says Chromium, not Google Chrome.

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
    });
    state.win = win;
    trackBounds(win);
    win.on('resize', layout);
    win.on('enter-full-screen', layout);
    win.on('leave-full-screen', layout);
    // Mouse back/forward side buttons (Windows sends these as app-commands).
    win.on('app-command', (_e, cmd) => {
      const v = state.views[state.active];
      if (!v || !SITES[state.active]) return;
      const nav = v.webContents.navigationHistory;
      if (cmd === 'browser-backward' && nav.canGoBack()) nav.goBack();
      if (cmd === 'browser-forward' && nav.canGoForward()) nav.goForward();
    });
    win.on('close', (e) => {
      if (closeAction({ quitting: state.quitting, musicPlaying: !!(state.music && state.music.playing) }) === 'hide') {
        e.preventDefault();
        win.hide();
      } else if (!state.quitting) {
        // Quit outright so a mini player or settings window doesn't keep the app alive.
        state.quitting = true;
        app.quit();
      }
    });
    state.tray = createTray({
      iconPath: path.join(__dirname, '../../build/icon.png'),
      handlers: {
        playpause: () => sendMusicCommand('playpause'),
        next: () => sendMusicCommand('next'),
        prev: () => sendMusicCommand('prev'),
        show: showMain,
        mini: () => events.emit('toggle-mini'),
        quit,
      },
    });
    events.on('music-state', (m) => state.tray.update(m));
    win.on('focus', () => { const v = state.views[state.active]; if (v) v.webContents.focus(); });
    const first = showView(initialView(s));
    if (SITES[state.active]) {
      await new Promise((r) => { first.webContents.once('did-finish-load', r); first.webContents.once('did-fail-load', r); });
    }
    return state;
  }

  return { start, store, state, events, openSettings, showView, switchSite, ensureSite, sendMusicCommand, showMain, quit };
}

module.exports = { createApp, isInternal, isSignIn };
