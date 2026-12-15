# ClearTube Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows Electron app that wraps youtube.com with ad blocking, SponsorBlock and a settings panel.

**Architecture:** The main process owns the window, the session (persistent partition, Chrome UA), the Ghostery ad blocker and the settings file. A preload script (contextIsolation on, sandbox off) runs in YouTube pages. It handles SponsorBlock, the ad-skip fallback and the tweaks. Code that needs YouTube's own JS objects (quality) is injected into the main world with `webFrame.executeJavaScript`. Settings flow from main to every renderer over IPC (`settings:get`, `settings:set`, broadcast `settings:changed`).

**Tech Stack:** Electron 45, electron-builder 26, @ghostery/adblocker-electron 2.x, node:test (no test framework dependency), plain JS (CommonJS) with no bundler.

**Spec:** `docs/superpowers/specs/2026-12-15-cleartube-design.md`

## Global Constraints
- No telemetry. The only outbound traffic is YouTube, the ad filter lists, and `https://sponsor.ajay.app/api/skipSegments/<4-hex sha256 prefix>`.
- The user agent is a plain desktop Chrome UA with no "Electron" or "ClearTube" token.
- Session partition `persist:cleartube`.
- Windows deliverables: an NSIS installer and a portable .exe, appId `app.cleartube.desktop`, productName `ClearTube`.
- Tests run with `npm test` → `node --test test/`.

## Review Focus
1. **Navigating between videos inside YouTube (no page reload):** segments must reset and refetch for the new video, and old markers must be removed. → Task 4 test `segmentsResetOnVideoChange`.
2. **SponsorBlock down, slow, or returning 404 (no segments):** the video plays normally with no errors shown. → Task 2 tests `fetch404ReturnsEmpty`, `fetchErrorReturnsEmpty`.
3. **User seeks backwards into a segment they undid:** it must not auto-skip again. → Task 2 test `undoneSegmentNotReskipped`.
4. **Corrupt or old settings file:** the app starts with defaults merged in and does not crash. → Task 1 tests `corruptFileGivesDefaults`, `missingKeysFilledFromDefaults`.
5. **Ad filter lists can't be downloaded on first launch (offline):** the app still opens YouTube, and the fallback ad-skipper still runs. → Task 3 smoke check with the adblock fetch failing.

---

### Task 1: Project scaffold + settings store

**Files:** Create `package.json`, `.gitignore`, `src/main/settings.js`, `test/settings.test.js`

**Interfaces — Produces:**
- `DEFAULTS` object:
  - `{ adblock: true, sponsorblock: { enabled: true, actions: { sponsor:'skip', selfpromo:'skip', interaction:'skip', intro:'button', outro:'button', preview:'off', music_offtopic:'skip', filler:'off' } }, hideShorts: false, hideComments: false, hideEndCards: true, defaultQuality: 'auto', theater: false, window: { width:1280, height:800 } }`
  - Actions are one of `'skip'|'button'|'off'`. `defaultQuality` is one of `auto|hd2160|hd1440|hd1080|hd720|large|medium`.
- `mergeSettings(defaults, saved) -> object`: deep merge. Unknown keys are dropped. Values of the wrong type fall back to the default.
- `createStore(filePath) -> { get(): object, set(patch: object): object, onChange(fn) }`: writes atomically (temp file + rename).

- [ ] Step 1: `npm init`. Install electron, electron-builder, @ghostery/adblocker-electron and cross-fetch. Scripts: `start: electron .`, `test: node --test test/`, `dist: electron-builder --win`. Run `git init`.
- [ ] Step 2: Write tests `missingKeysFilledFromDefaults`, `corruptFileGivesDefaults` (file contains `{not json`), `wrongTypeFallsBack` (`hideShorts: "yes"` → false), `setPersistsAndNotifies`. Run them and watch them fail.
- [ ] Step 3: Implement. Run the tests and see them pass. Commit.

### Task 2: SponsorBlock core (pure)

**Files:** Create `src/shared/sponsorblock.js`, `test/sponsorblock.test.js`

**Interfaces — Produces:**
- `CATEGORIES`: an array of the 8 category keys above, plus `COLORS` (the SponsorBlock defaults: sponsor `#00d400`, selfpromo `#ffff00`, interaction `#cc00ff`, intro `#00ffff`, outro `#0202ed`, preview `#008fd6`, music_offtopic `#ff9900`, filler `#7300FF`).
- `async hashPrefix(videoId) -> string`: the first 4 hex characters of the SHA-256, using `crypto.subtle`.
- `async fetchSegments(videoId, categories, fetchImpl) -> Array<{uuid, category, start, end}>`:
  - GET `/api/skipSegments/<prefix>?categories=<json>`.
  - Keep only entries with `videoID === videoId` and `actionType === 'skip'`.
  - A 404, network error or bad JSON returns `[]`. The request times out after 5 s.
- `decide(segments, time, actions, state) -> {type:'skip'|'button'|null, segment}`:
  - `state = { skipped:Set<uuid>, undone:Set<uuid> }`.
  - A segment matches when `start <= time < end - 0.3`.
  - `'skip'` is returned only if the segment's uuid is in neither set. The caller adds it to `skipped`.
  - A segment whose action is `'button'` returns `'button'`. One whose action is `'off'` is ignored.

- [ ] Step 1: Write tests:
  - `hashPrefixKnown`: `dQw4w9WgXcQ` → the same 4 characters as `sha256sum`.
  - `filtersOtherVideos`
  - `fetch404ReturnsEmpty`
  - `fetchErrorReturnsEmpty`
  - `decideSkipInside`
  - `decideNullOutside`
  - `alreadySkippedNotRepeated`
  - `undoneSegmentNotReskipped`
  - `offCategoryIgnored`
  - `buttonCategory`

  Run them and watch them fail.
- [ ] Step 2: Implement. Run the tests and see them pass. Commit.

### Task 3: Main window, session, ad blocking

**Files:** Create `src/main/main.js`, `src/main/adblock.js`, `src/main/window-state.js`, `scripts/smoke.js`

**Interfaces:**
- Consumes `createStore` (Task 1).
- Produces:
  - `setupAdblock(session, cacheDir, enabled) -> { setEnabled(bool) }`. It uses `ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {path, read, write})` and catches failures. When the lists fail to load, it logs and returns a no-op.
  - IPC handlers `settings:get`, `settings:set`, and broadcast `settings:changed`.

- [ ] Step 1: In `main.js`:
  - Create a single-instance BrowserWindow with partition `persist:cleartube`.
  - Set the UA to the Chrome UA that matches Electron's Chromium version, with the Electron token removed. Set it on the session and with `app.userAgentFallback`.
  - Use preload `src/preload/youtube.js`, and load `https://www.youtube.com/`.
  - Navigation that leaves `*.youtube.com` and `accounts.google.com` (and the other Google sign-in domains) opens with `shell.openExternal`.
  - Shortcuts: Alt+←/→ and the mouse back/forward buttons (the `app-command` event), F5 / Ctrl+R to reload, Ctrl+, opens settings (Task 6). Hide the menu bar.
  - Persist window bounds in the settings under `window`.
- [ ] Step 2: `scripts/smoke.js` runs under `xvfb-run electron scripts/smoke.js`. It:
  - boots the app with a temporary userData folder
  - waits for youtube.com `did-finish-load`
  - asserts the UA has no "Electron" token
  - asserts the blocker cancelled at least one request to a known ad or tracker URL, by loading `https://www.youtube.com/pagead/...` or checking the blocker's `request-blocked` event
  - prints `SMOKE OK`

  Also run it once with the adblock fetch forced to fail (env `CLEARTUBE_ADBLOCK_FAIL=1`). The page must still load.
- [ ] Step 3: Run both smoke runs and see `SMOKE OK`. Commit.

### Task 4: Preload — SponsorBlock runtime and UI, ad-skip fallback

**Files:** Create `src/preload/youtube.js`, `src/preload/sponsor-runtime.js`, `src/preload/adskip.js`, `src/preload/ui.css`, `test/sponsor-runtime.test.js`

**Interfaces:**
- Consumes `fetchSegments`, `decide`, `COLORS` (Task 2) and IPC `settings:get` / `settings:changed` (Task 3).
- Produces `createSponsorRuntime({fetchImpl, getSettings}) -> { onVideo(videoId), tick(time) -> action, undo(uuid), segments() }`. This is the DOM-free core, so it can be tested.

**What it does:**
- `youtube.js` listens to `yt-navigate-finish` and reads `v` from the URL. On `timeupdate` of `video.html5-main-video` it calls `tick`:
  - `skip` sets `currentTime = end` and shows a toast: "Skipped <Category> · Undo" for 4 s. Undo seeks to `start` and calls `undo`.
  - `button` shows a "Skip <Category>" pill, bottom-right over the player.
- Markers go in `.ytp-progress-bar`, as absolutely positioned divs `left = start/duration`, colored with `COLORS`.
- `adskip.js` watches `#movie_player.ad-showing`. While it is set: mute, set `playbackRate = 16`, and click `.ytp-skip-ad-button, .ytp-ad-skip-button-modern`. Restore mute and rate afterwards.

- [ ] Step 1: Write tests:
  - `segmentsResetOnVideoChange`: segments from video A are gone after `onVideo(B)`, and a late response for A is ignored.
  - `tickSkipsOnce`
  - `undoPreventsReskip`
  - `disabledReturnsNull`

  Run them and watch them fail.
- [ ] Step 2: Implement the runtime and the DOM glue. Run the tests and see them pass.
- [ ] Step 3: Extend the smoke test: open `https://www.youtube.com/watch?v=<id with known sponsor segment>` and assert that `fetchSegments` returned more than 0 segments. Video playback itself may be blocked by this machine's network, which is acceptable. Commit.

### Task 5: Tweaks

**Files:** Create `src/preload/tweaks.js`, `test/tweaks.test.js`

**Interfaces — Produces:**
- `buildTweakCss(settings) -> string`: pure. The selectors:
  - hideShorts: `ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], a[title="Shorts"], ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"]`
  - hideComments: `#comments, ytd-comments`
  - hideEndCards: `.ytp-ce-element, .ytp-endscreen-content`
- `applyTweaks(settings)`: replaces one `<style id="cleartube-tweaks">`.
  - On each watch page, if `defaultQuality !== 'auto'`, run `document.getElementById('movie_player').setPlaybackQualityRange(q)` through `webFrame.executeJavaScript`.
  - If `theater` is set and `ytd-watch-flexy` lacks `[theater]`, click `.ytp-size-button`.

- [ ] Step 1: Write tests `allOffEmptyCss`, `hideShortsContainsReelShelf`, `hideCommentsSelector`. Run them and watch them fail.
- [ ] Step 2: Implement it and wire it to `settings:changed` so changes apply live. Run the tests and see them pass. Commit.

### Task 6: Settings window

**Files:** Create `src/settings/settings.html`, `src/settings/settings.js`, `src/settings/preload.js`. Modify `src/main/main.js`.

**Interfaces:**
- Consumes IPC `settings:get` and `settings:set` (Task 3), plus `CATEGORIES`, `COLORS` and a `LABELS` map (Task 2; add `LABELS` there: Sponsor, Self-promotion, Interaction reminder, Intro, Outro, Preview/Recap, Non-music section, Filler).

**What it does:**
- The window is a 520×640 modal child of the main window, dark (#0f0f0f), sandboxed.
- The preload exposes `window.cleartube.{get,set}`.
- Sections:
  - **Ad blocking:** one toggle.
  - **SponsorBlock:** a master toggle, plus one row per category with a color dot and an Auto-skip / Show button / Off select.
  - **Interface:** toggles for Shorts, comments and end cards.
  - **Playback:** a quality select and a theater toggle.
- Each change calls `set` right away.
- Opened from Ctrl+, and from a gear button that the YouTube preload injects next to the YouTube logo (`#start` in the masthead), which sends `settings:open`.
- Main reacts to an adblock change by calling `setEnabled`.

- [ ] Step 1: Implement. Extend the smoke test: open the settings window, set `hideShorts=true` through IPC, and assert that the YouTube page now has `#cleartube-tweaks` containing `ytd-reel-shelf-renderer`. Run it. Commit.

### Task 7: Packaging + README

**Files:** Modify `package.json` (the `build` section). Create `build/icon.png` (512² generated) and `README.md`.

- [ ] Step 1: electron-builder `win.target: [nsis, portable]`, `nsis: { oneClick:false, allowToChangeInstallationDirectory:true }`, `artifactName: ClearTube-${version}-${arch}-${target}.${ext}`. If Wine is needed on Linux, install it from apt.
- [ ] Step 2: Run `npm run dist` and check that `dist/` contains `*-nsis.exe`-style setup and portable .exe files. Commit.
- [ ] Step 3: The README covers what the app does, how to install it, the SmartScreen "More info → Run anyway" note (the app is unsigned), and a troubleshooting note for sign-in.
