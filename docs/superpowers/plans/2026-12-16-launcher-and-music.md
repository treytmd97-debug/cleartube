# Launch chooser + YouTube Music Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a start screen, a "Start with" setting, Ctrl+M switching between YouTube and YouTube Music (both kept open), and YouTube Music support: SponsorBlock, settings gear, tray, media keys and a mini player.

**Architecture:** The main `BrowserWindow` becomes a frame holding three `WebContentsView`s (start, youtube, music), and only one is visible at a time. The youtube and music views are created on first use and then kept. The music view gets its own preload, which reuses the SponsorBlock runtime, ad skipper and UI helpers, and reports player state to main over IPC. Main relays that state to the tray and the mini player, and routes their commands back to the music view.

**Tech Stack:** Electron 45 (WebContentsView, Tray), node:test, existing modules.

**Spec:** `docs/superpowers/specs/2026-12-16-launcher-and-music-design.md`

## Global Constraints
- One shortcut only (installer unchanged).
- YouTube and YouTube Music share the session `persist:cleartube`.
- Settings key `startWith` takes one of `'ask' | 'youtube' | 'music'`. Default `'ask'`.
- Shortcuts:
  - Ctrl+M switches site.
  - Ctrl+Shift+M toggles the mini player.
  - Ctrl+, opens settings and works in every view.
- No globalShortcut registrations for media keys. Chromium's own media-key handling plus YouTube Music's Media Session cover them.
- Version 1.1.0.

## Review Focus
1. **Pressing Ctrl+M before the other site was ever opened:** it gets created and shown, and the first site keeps its state. → Task 2 smoke `ctrlMCreatesAndKeeps`.
2. **Closing the window while Music is paused or not open:** the app quits; it must not linger invisibly in the tray. → Task 4 unit test `closeQuitsWhenNotPlaying`.
3. **Music tracks without segments, or song pages without a video id (home or library):** no markers, no errors, and the mini player shows "Nothing playing". → Task 3 smoke + Task 5 unit test `emptyStateText`.
4. **"Remember my choice" unticked:** `startWith` stays `ask`, and the start screen shows again next launch. → Task 2 smoke `chooseWithoutRememberKeepsAsk`.
5. **Starting a YouTube video while Music plays:** Music pauses, and nothing happens when Music is already paused. → Task 4 smoke `youtubePlayPausesMusic`.

---

### Task 1: Site helpers + `startWith` setting
**Files:** Create `src/main/sites.js`, `test/sites.test.js`. Modify `src/main/settings.js`, `test/settings.test.js`.

**Interfaces — Produces:**
- `SITES = { youtube: { url:'https://www.youtube.com/', name:'YouTube' }, music: { url:'https://music.youtube.com/', name:'YouTube Music' } }`
- `initialView(settings) -> 'start'|'youtube'|'music'`
- `otherSite(site) -> 'youtube'|'music'`. Anything other than `'music'` maps to `'music'`.
- `windowTitle(site, pageTitle) -> string`. Strips a trailing " - YouTube" or " - YouTube Music" and returns `"<title> — ClearTube"` for youtube, or `"<title> — ClearTube Music"` for music. An empty page title gives the bare suffix name.
- In settings, `DEFAULTS.startWith = 'ask'`, enum-validated.

- [ ] Tests:
  - `startWithDefaultsToAsk`
  - `invalidStartWithFallsBack` (`'tv'` → `'ask'`)
  - `initialViewAskShowsStart`
  - `initialViewRemembered`
  - `otherSiteFlips`
  - `windowTitleStripsSuffix` (`'Song - YouTube Music'`, music → `'Song — ClearTube Music'`)
  - `windowTitleEmpty` (`''`, youtube → `'ClearTube'`)

  Run → FAIL.
- [ ] Implement, run → PASS, commit.

### Task 2: Views, start screen, Ctrl+M
**Files:** Create `src/start/start.html`, `src/start/start.js`, `src/start/preload.js`. Modify `src/main/app.js`, `scripts/smoke.js`.

**Interfaces:**
- Consumes Task 1.
- Produces:
  - `state.views: { start?, youtube?, music? }` (WebContentsView) and `state.active: 'start'|'youtube'|'music'`
  - `showView(name)`, `switchSite()`, and `ensureSite(site) -> WebContentsView`
  - IPC `start:choose` `{site, remember}`. When `remember` is set it stores `startWith = site`; either way it shows the site.
  - `state.win` remains the frame BrowserWindow. Its own webContents is unused (blank, #0f0f0f).

**Behavior:**
- Views fill the window's content bounds and follow its `resize` event.
- Existing per-webContents behaviour (shortcuts, navigation guard, title) moves to a `wireSiteView(view, site)` helper.
- The youtube view keeps `src/preload/youtube.js`. The music view uses `src/preload/music.js`, an empty stub in this task.
- The start screen is a sandboxed local page: logo (build/icon.png copied to `src/start/icon.png`), title "ClearTube", buttons "YouTube" and "YouTube Music", checkbox "Remember my choice" and a hint "Change this later in Settings → Start with". Arrow keys and Enter work.

- [ ] Smoke first. Make the existing stages call `ct.store.set({startWith:'youtube'})` before `start()`, and replace `state.win.webContents` with `state.views.youtube.webContents`. Add stage `start`:
  - `startScreenShownWhenAsk`
  - `chooseWithoutRememberKeepsAsk` (click YouTube unticked → youtube view visible, `startWith` still `'ask'`)
  - `ctrlMCreatesAndKeeps` (send Ctrl+M → music view exists and is active; youtube webContents URL unchanged)
  - `rememberSetsStartWith`

  Run → FAIL.
- [ ] Implement, run all smoke stages → `SMOKE OK`, commit.

### Task 3: YouTube Music preload — SponsorBlock, gear, ad skip, state reporting
**Files:** Create `src/preload/music.js`, `test/fixtures/music.html`. Modify `src/preload/ui.js`, `src/main/app.js`, `scripts/smoke.js`.

**Interfaces:**
- Consumes `createSponsorRuntime` and `startAdSkipper`.
- `ui.js` gains:
  - `drawMarkers(segments, duration, barSelector = '#movie_player .ytp-progress-bar')`
  - `showToast` / `showSkipButton` taking an optional `host` element (default `#movie_player`), plus a `cleartube-music` CSS variant for the music player
  - `addGearButton(onClick, anchorSelector = 'ytd-masthead #start')`
- Music specifics:
  - markers go in `ytmusic-player-bar #progress-bar #sliderContainer`
  - the toast and Skip button are fixed above the player bar (`bottom: 88px`), on `document.body`
  - the gear goes in `ytmusic-nav-bar #left-content`
- Produces:
  - IPC `music:state` (renderer→main, at most 1×/s, plus immediately on change): `{ title, artist, art, playing, time, duration }`
  - Main stores it in `state.music` and emits `ct.events.emit('music-state', s)`
  - IPC `music:command` (main→music renderer) taking `'playpause'|'next'|'prev'|'pause'|{seek:number}`. It clicks `#play-pause-button`, `.next-button` or `.previous-button`, or sets the video's `currentTime`. `'pause'` acts only if the video is playing.
- Track info: title from `ytmusic-player-bar .title`, artist from `.byline` (the first part, before `•`), art from `ytmusic-player-bar img.image`'s `src`.

- [ ] The fixture copies the captured DOM: `ytmusic-nav-bar > #left-content`, then `ytmusic-player > #movie_player > video.html5-main-video[src=/v.webm]`, then `ytmusic-player-bar` holding `tp-yt-paper-slider#progress-bar > #sliderContainer`, `.title`, `.byline`, `img.image`, `#play-pause-button`, `.next-button` and `.previous-button`. The play button toggles the video.
- [ ] Smoke stage `music` (the fixture is loaded into the music view at `/watch?v=edkymo3w4Ms`):
  - `musicSegmentsFetched`
  - `musicMarkersDrawn`
  - `musicGearAdded`
  - `musicAutoSkip` (time 25 → >70)
  - `musicUndoWorks`
  - `musicStateReported` (title from fixture, playing true)
  - `musicCommandPlaypause` (playing becomes false)

  Run → FAIL.
- [ ] Implement, run → `SMOKE OK`, commit.

### Task 4: Tray, close-to-tray, auto-pause
**Files:** Create `src/main/tray.js`, `test/tray.test.js`. Modify `src/main/app.js`, `src/preload/youtube.js`, `scripts/smoke.js`.

**Interfaces — Produces:**
- `closeAction({ quitting, musicPlaying }) -> 'hide'|'quit'`. Hide only when `!quitting && musicPlaying`.
- `buildTrayMenuTemplate(musicState, handlers) -> MenuItemConstructorOptions[]` with labels:
  - "Play" or "Pause" (whichever applies), "Next", "Previous"
  - a separator, then "Show ClearTube", "Mini player"
  - a separator, then "Quit"

  The playback items are disabled when there is no music state.
- A tray is created at startup with tooltip `ClearTube`, or `"<title> — <artist>"` while playing. Clicking it shows the window. Its menu is rebuilt on `music-state`.
- The YouTube preload sends `youtube:playing` on the main video's `play` event, and main sends `'pause'` to the music view.

- [ ] Tests:
  - `closeHidesWhenMusicPlaying`
  - `closeQuitsWhenNotPlaying`
  - `closeQuitsWhenQuitting`
  - `menuShowsPauseWhilePlaying`
  - `menuDisablesPlaybackWithoutMusic`

  Smoke: `youtubePlayPausesMusic` and `closeHidesToTray` (window hidden, not destroyed).

  Run → FAIL.
- [ ] Implement, run → PASS / `SMOKE OK`, commit.

### Task 5: Mini player
**Files:** Create `src/mini/mini.html`, `src/mini/mini.js`, `src/mini/preload.js`, `src/mini/format.js`, `test/mini.test.js`. Modify `src/main/app.js`, `scripts/smoke.js`.

**Interfaces — Produces:**
- `formatTime(sec) -> 'm:ss'` (`'h:mm:ss'` from an hour; `'0:00'` for NaN)
- `emptyStateText(state) -> string|null` (`'Nothing playing'` when there is no state or no title)
- `toggleMiniPlayer()`:
  - a frameless window, 360×112, `alwaysOnTop`, `#181818`, draggable
  - its preload exposes `mini.onState(fn)`, `mini.command(c)` and `mini.showMain()`
  - main pushes `music:state` to it
- Layout: art 80×80 on the left; title and artist; a progress bar you can click to seek; ⏮ ⏯ ⏭; ⤢ to open the main window; × to close the mini player.
- The window remembers its position in settings under `mini: {x, y}`. That means a new settings key: `DEFAULTS.mini = { x: -1, y: -1 }`, where -1 means default to the bottom-right of the primary work area.

- [ ] Tests:
  - `formatTimeMinutes` (`65` → `'1:05'`)
  - `formatTimeHours` (`3725` → `'1:02:05'`)
  - `formatTimeNaN`
  - `emptyStateText`

  Smoke: `miniShowsTitle` and `miniPlayPauseReachesMusic`.

  Run → FAIL.
- [ ] Implement, run → PASS, commit.

### Task 6: Settings "Start with", README, release
**Files:** Modify `src/settings/settings.js`, `README.md`, `package.json` (version 1.1.0), `scripts/smoke.js`.

- [ ] Add a General section at the top of Settings with a "Start with" select (Ask every time / YouTube / YouTube Music). Smoke `settingsHasStartWith`.
- [ ] The README covers the start screen, Ctrl+M, Ctrl+Shift+M, the tray and media keys.
- [ ] Run `npm test` and the full smoke, push, and confirm the GitHub Windows build is green.
