# ClearTube

ClearTube is a desktop app for YouTube and YouTube Music on Windows and Linux, with ad
blocking and SponsorBlock built in. It runs the real youtube.com, so your Google account,
subscriptions, playlists and watch history work as usual.

It was inspired by the Morphe patches for the Android YouTube app.

## Features

### YouTube and YouTube Music in one app

- On launch, choose YouTube or YouTube Music. Select **Remember my choice** to skip this
  step; the default can be changed later in *Settings → Start with*.
- **Ctrl+M** switches between the two. Both stay open, so music keeps playing while you
  browse YouTube, and starting a YouTube video pauses the music.

### Ad blocking

Video, banner and feed ads are blocked with the same filter lists as uBlock Origin and
EasyList. Any video ad that still gets through is muted and skipped automatically.

### SponsorBlock

- Sponsor segments, self-promotion, subscription reminders and other segment types are
  skipped using community data from [SponsorBlock](https://sponsor.ajay.app).
- Segments are marked on the progress bar, and each skip shows a notice with an **Undo**
  option.
- Each segment type can be set to **Auto-skip**, **Show skip button** or **Off**.
- In YouTube Music, non-music sections of music videos are skipped the same way.

### Background listening

- **System tray:** closing the window while YouTube Music is playing keeps ClearTube
  running in the tray. The tray menu offers Play/Pause, Next, Previous, Mini player and
  Quit.
- **Media keys:** keyboard play/pause, next and previous keys work while ClearTube is in
  the background.
- **Mini player:** a compact, always-on-top player with album art, a seekable progress bar
  and playback controls. Open it with **Ctrl+Shift+M** or from the tray menu.

### Settings

Open settings with the ⚙ button next to the YouTube logo, or with **Ctrl+,**. Changes take
effect immediately.

- Ad blocking on or off
- SponsorBlock on or off, with an action for each segment type
- Hide Shorts, comments and end-screen cards
- Default video quality
- Always open videos in theater mode

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl+M | Switch between YouTube and YouTube Music |
| Ctrl+Shift+M | Open or close the mini player |
| Ctrl+, | Open settings |
| Alt+← / Alt+→ (or mouse side buttons) | Back / forward |
| F5 or Ctrl+R | Reload |
| F11 | Full screen |

Links to other websites open in your default browser.

## Installation

Downloads are on the [Releases page](../../releases/latest).

### Windows

- **`ClearTube-Setup-<version>.exe`** installs ClearTube for the current user (no
  administrator rights needed) and adds a Start menu shortcut. Run a newer Setup to
  update. ClearTube can be uninstalled from *Settings → Apps*.
- **`ClearTube-Portable-<version>.exe`** runs without installation.

The app is not code-signed, so Windows SmartScreen shows a warning the first time it runs.
Select **More info → Run anyway** to continue.

Settings and sign-in data are stored in `%APPDATA%\ClearTube` and are kept across updates
and reinstalls.

### Arch Linux

ClearTube provides a pacman repository, so it updates with the rest of the system. Add
the following to `/etc/pacman.conf`:

```ini
[cleartube]
SigLevel = Optional TrustAll
Server = https://github.com/treytmd97-debug/cleartube/releases/download/repo
```

Then install it:

```bash
sudo pacman -Syu cleartube
```

New versions are installed by regular system updates (`sudo pacman -Syu`). The packages
are not signed, which the `SigLevel` line allows.

Alternatively, download `cleartube-<version>-x86_64.pacman` from a release and install it
with `sudo pacman -U`. Packages installed this way do not update automatically.

To uninstall:

```bash
sudo pacman -R cleartube
```

Settings and sign-in data are stored in `~/.config/cleartube`.

#### Linux notes

- Closing to the tray requires a system tray (StatusNotifierItem) in your panel or bar.
  Without one, music keeps playing after the window closes; launch ClearTube again to
  bring the window back.
- Media keys work through MPRIS, the standard Linux media player interface used by
  desktop environments and `playerctl`.
- On Hyprland, the mini player is floated and pinned to the bottom-right corner, and the
  settings window is floated and centered.

## Troubleshooting

- **An ad got through:** filter lists are refreshed each time ClearTube starts. Restart
  the app to load the latest updates.
- **A video has no skips:** no SponsorBlock segments have been submitted for that video
  yet.
- **Google sign-in is rejected:** make sure you are running the latest version.

## Privacy

ClearTube collects no telemetry. Apart from normal YouTube traffic, it only:

- downloads ad-blocking filter lists from GitHub
- queries SponsorBlock using the first four characters of a hash of the video ID, so
  SponsorBlock cannot tell which video is being watched

## Building from source

Requires Node.js 22.

```bash
npm install
npm start                             # run the app
npm test                              # unit tests
npm run smoke                         # headless end-to-end tests (Linux, needs xvfb)
npm run dist                          # Windows installer and portable .exe (needs makensis)
npx electron-builder --linux pacman   # Arch package (needs bsdtar)
```

### Project structure

| Path | Contents |
| --- | --- |
| `src/main/` | Main process: windows, session, ad blocker, settings storage, tray |
| `src/preload/` | Scripts that run inside YouTube and YouTube Music: SponsorBlock, ad-skip fallback, page tweaks, playback state |
| `src/start/` | Start screen |
| `src/mini/` | Mini player |
| `src/settings/` | Settings window |
| `src/shared/sponsorblock.js` | SponsorBlock API client and skip logic |

## Disclaimer

ClearTube is an independent project and is not affiliated with, endorsed by or sponsored
by Google or YouTube. YouTube and YouTube Music are trademarks of Google LLC.
