# Launch chooser + YouTube Music — design

*2026-12-16. Approved in conversation: "all of that sounds right".*

## Intent
Make ClearTube the user's everyday music player as well as the video app: pick YouTube or
YouTube Music at launch, switch instantly, and give Music what a music app needs.

## Goals
- **Start screen.** Dark, with the ClearTube logo, two large buttons (YouTube, YouTube Music)
  and a "Remember my choice" checkbox. Ticking it sets the "Start with" setting.
- **"Start with" setting.** Ask every time / YouTube / YouTube Music. It lives in a new
  "General" section in Settings.
- **Ctrl+M** switches between YouTube and YouTube Music.
  - **Both stay open:** music keeps playing while you're on YouTube, and switching back
    returns you exactly where you were.
  - Starting a YouTube video pauses YouTube Music.
  - The window title shows which site you're on.
- **One ClearTube shortcut,** no extra Start menu entries. Already true; keep it so.
- **YouTube Music:**
  - SponsorBlock markers on the Music progress bar, and Skip/Undo popups placed above
    the player bar.
  - A ⚙ button next to the Music logo; Ctrl+, works there too.
  - **System tray.** Closing the window while Music is playing hides ClearTube to the tray
    and playback continues. Otherwise closing quits.
    - Tray menu: Play/Pause, Next, Previous, Show ClearTube, Mini player, Quit.
    - Clicking the tray icon shows the window.
  - **Media keys** (Play/Pause, Next, Previous) work while ClearTube isn't focused, and
    Windows' media popup shows the song.
  - **Mini player.** A small always-on-top window with album art, title and artist, a progress
    bar, ⏮ ⏯ ⏭ and a button back to the full window. Opened from the tray menu or with
    Ctrl+Shift+M.
- Ad blocking and the ad-skip fallback cover Music too (same session).

## Non-goals
Downloads, lyrics, Discord status, separate Music settings beyond SponsorBlock, Music
tweaks (hide Shorts etc. stay YouTube-only).

## Anti-goals
Music stopping when you switch to YouTube. Two shortcuts. Audio from both sites playing
over each other when you start a video.

## Approaches
1. **Both sites stay open side by side.** Chosen by the user (my pick).
2. One page swapped between the sites: simpler, but music stops on every switch.

## How (builder's calls)
- The main window holds three WebContentsViews: start, youtube and music. youtube and music
  are created on first use and then kept; switching shows one and hides the others.
- Each site has its own preload. `music.js` reuses the SponsorBlock runtime, the ad skipper
  and the gear button. Its UI is anchored to `ytmusic-player-bar`:
  - markers go in `#progress-bar #sliderContainer`
  - controls are `#play-pause-button`, `.next-button`, `.previous-button`
  - track info comes from `.title`, `.byline` and `img.image` in the player bar
  - the gear goes in `ytmusic-nav-bar #left-content`
- The Music preload reports `{title, artist, art, playing, time, duration}` to main. Main
  relays it to the mini player and uses `playing` for the close-to-tray decision.
- Commands flow mini player/tray → main → Music view: playpause, next, prev, seek.
- **Media keys:** Chromium's built-in hardware media-key and Windows media-overlay handling,
  fed by YouTube Music's own Media Session. No globalShortcut registrations, which would
  double-toggle. This must be verified on Windows.
- **Testing:** YouTube and YouTube Music send /watch pages to a bot check from datacenter
  IPs, so Music player features are smoke-tested on a fixture built from the real DOM
  captured on 2026-12-16.

## Risks
YouTube Music's page structure changes; media-key behaviour can only be confirmed on Windows.
