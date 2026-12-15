# ClearTube — design

*2026-12-15. A Windows desktop app inspired by the Morphe (Android) YouTube patches.*

## Intent
The user wants YouTube on their Windows PC without ads and with SponsorBlock, in an
app of their own rather than a browser tab, and with a settings panel for tweaks.
Success: they sign in, watch videos with no ads, and sponsor segments skip on their own.

## Goals
- Wraps the real youtube.com, with Google sign-in that stays signed in between launches.
- **No ads:** network and cosmetic ad blocking. If a video ad still gets through, it is
  muted, sped up and skipped automatically.
- **SponsorBlock:** fetches segments from the public SponsorBlock API, using only a
  hash prefix of the video ID for privacy.
  - Each category gets its own action: auto-skip, show a "Skip" button, or off.
    Categories: sponsor, self-promo, interaction reminder, intro, outro, preview,
    off-topic music, filler.
  - Segments are drawn as colored marks on the progress bar.
  - A short "Skipped sponsor · Undo" notice appears after each skip.
- **Settings panel** (toolbar gear button or Ctrl+,): ad blocking on/off; SponsorBlock
  on/off with the per-category actions; hide Shorts; hide comments; hide end-screen
  cards; default video quality; open videos in theater mode. Changes apply right away.
- Windows niceties: Back/Forward/Reload (Alt+←/→, F5, mouse back buttons), and a window
  that remembers its size and position. External links open in the default browser.
- Delivered as a Windows installer (.exe) plus a portable build.

## Non-goals (v1)
Downloads, mini-player, background play or tray, auto-update, multiple accounts.
They can come later.

## Anti-goals
- Anything that stops Google sign-in from working.
- Any telemetry. Nothing leaves the PC except normal YouTube traffic, ad-list updates
  and SponsorBlock hash-prefix lookups.

## Approaches considered
1. **Electron app wrapping youtube.com.** Chosen by the user. Keeps the user's account,
   uses a maintained ad-blocking engine, and can be tested on Linux before release.
2. C# + WebView2: a tiny installer, but it can't be run in the build environment and
   ad blocking would be hand-rolled.
3. Its own player with no account: loses subscriptions and breaks often.

## How (builder's calls, stated)
- Electron (current stable) with electron-builder: NSIS installer plus a portable .exe.
- Ad blocking: `@ghostery/adblocker-electron` with its prebuilt ads and tracking lists,
  cached in userData, with cosmetic filters and scriptlets enabled. A small in-page script
  is the fallback for any video ad that still plays.
- SponsorBlock and the tweaks: a preload/content script injected into youtube.com. It
  reacts to YouTube's in-page navigation (`yt-navigate-finish`).
- Settings: a JSON file in userData. The settings window talks to the main process over IPC.
- User agent: a plain Chrome UA without "Electron", so Google sign-in is accepted.
- The session uses a persistent partition, so the login survives restarts.

## Risks
- Google may block sign-in in embedded browsers. The Chrome UA usually avoids this;
  it must be verified.
- YouTube changes break ad blocking now and then. Filter-list updates cover most of it.
- The app can only be launched on Windows by the user (or once their PC is connected).
  Here it is tested on Linux.

## Testing
- Unit tests for segment and skip logic, and for settings defaults and merging.
- Launch the app headless on Linux to check that YouTube loads, ad requests are blocked,
  and SponsorBlock segments are fetched and skipped on a known video.

## Left to the builder
File layout, the look of the settings window, and toolbar styling (dark, matching YouTube).
