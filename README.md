# ClearTube

YouTube for Windows and Linux with no ads and with SponsorBlock built in. ClearTube was inspired by the
Morphe patches for the Android YouTube app. It wraps the real youtube.com, so your Google
account, subscriptions, playlists and history all work as usual.

## What it does

- **YouTube and YouTube Music in one app.**
  - When ClearTube starts, it asks which one you want to open. Tick **Remember my choice**
    to skip the question next time; you can change it later in *Settings → Start with*.
  - **Ctrl+M** switches between the two, and both stay open: music keeps playing while
    you browse YouTube. Starting a YouTube video pauses the music.

- **No ads.** Video, banner and feed ads are blocked using the same filter lists as
  uBlock Origin and EasyList. If a video ad still slips through, it is muted,
  fast-forwarded and skipped automatically.
- **SponsorBlock.**
  - Sponsor reads, self-promotion, "like and subscribe" reminders and other segments are
    skipped for you, using community data from [SponsorBlock](https://sponsor.ajay.app).
  - Segments show as colored marks on the progress bar.
  - After each skip you'll see "Skipped Sponsor · Undo".
  - For each kind of segment you can choose: **Auto-skip**, **Show skip button**, or **Off**.
- **Made for listening.**
  - **Keeps playing in the background:** close the window while YouTube Music is playing
    and ClearTube keeps going from the system tray. Right-click the tray icon for
    Play/Pause, Next, Previous, Mini player and Quit.
  - **Media keys:** your keyboard's media keys (play/pause, next, previous) work even
    while ClearTube is in the background.
  - **Mini player:** **Ctrl+Shift+M**, or *Mini player* in the tray menu, opens a small
    always-on-top player with album art, a progress bar you can click to seek, and controls.
  - SponsorBlock works in YouTube Music too. It skips non-music sections in music videos,
    and you'll see the same marks and "Skipped · Undo" notices.
- **Settings panel.** Click the ⚙ next to the YouTube logo, or press **Ctrl+,**. It has:
  - ad blocking on/off
  - SponsorBlock on/off, with a choice for each segment type
  - hide Shorts, hide comments, hide end-screen cards
  - default video quality, and always open videos in theater mode

  Changes apply right away.
- **Keyboard and mouse.**
  - **Ctrl+M**: switch between YouTube and YouTube Music
  - **Ctrl+Shift+M**: mini player
  - **Alt+← / Alt+→**, or your mouse's side buttons: back / forward
  - **F5** or **Ctrl+R**: reload
  - **F11**: full screen
- Links to other websites open in your normal browser.

## Install

Download ClearTube from the [Releases page](../../releases/latest).

### Windows

Download one of these from the latest release:

- **`ClearTube-Setup-<version>.exe`**: installs for your Windows user only (no admin rights
  needed) and adds a Start menu shortcut, with an optional desktop shortcut. You can
  uninstall it from *Settings → Apps*.
- **`ClearTube-Portable-<version>.exe`**: runs without installing.

To update, download the newer Setup and run it; your settings and sign-in stay.

The app is not code-signed, so Windows SmartScreen will warn you the first time you open it.
Click **More info → Run anyway**.

Your sign-in and settings are kept in `%APPDATA%\ClearTube`, and they survive an
uninstall or reinstall.

### Arch Linux (Omarchy, EndeavourOS, Manjaro and others)

Add ClearTube's package source to pacman once, then install it. Paste this into a
terminal:

```bash
printf '\n[cleartube]\nSigLevel = Optional TrustAll\nServer = https://github.com/treytmd97-debug/cleartube/releases/download/repo\n' | sudo tee -a /etc/pacman.conf && sudo pacman -Syu cleartube
```

pacman pulls in anything it needs. Then start ClearTube from your app launcher
(Super+Space on Omarchy), or run `cleartube` in a terminal.

**Updates:** `omarchy update` (or `sudo pacman -Syu` on other Arch systems) installs new
ClearTube versions along with everything else. If you installed ClearTube earlier with
`pacman -U`, the setup above is all you need; the next update picks it up.

The packages aren't signed, which is what `SigLevel = Optional TrustAll` allows. Without
the setup, you can also download `cleartube-<version>-x86_64.pacman` from a release and
install it with `sudo pacman -U`.

To uninstall:

```bash
sudo pacman -R cleartube
```

You can then remove the `[cleartube]` lines from `/etc/pacman.conf`.

Your sign-in and settings are kept in `~/.config/cleartube` and survive an uninstall.

Notes for Linux:

- **Hyprland (Omarchy):** the mini player floats pinned in the bottom-right corner on
  every workspace, and the Settings window floats in the middle of the screen. You can
  drag either with Super + left mouse button.
- **Closing to the tray** while music plays needs a tray in your bar to show the icon.
  Omarchy's Waybar has one. Without a tray, the music still keeps playing; open ClearTube
  again from the launcher to bring the window back.
- **Media keys** work through the standard Linux media-player interface (MPRIS), which is
  what Omarchy's media keys and `playerctl` use.
- Running `cleartube` again while it's open (or picking it in the launcher) brings the
  window back from the tray.

## Troubleshooting

- **Google says "This browser or app may not be secure" when signing in:** make sure you
  have version 1.0.1 or later. Version 1.0.0 disguised itself as Chrome, and Google
  rejects that.
- **An ad got through:** the filter lists update each time you launch the app. Restart
  ClearTube to pick up the latest fixes.
- **No skips on a video:** nobody has submitted segments for it to SponsorBlock yet.

## Privacy

ClearTube sends no telemetry. Apart from normal YouTube traffic, it only:

- downloads the ad-blocking filter lists (from GitHub)
- asks SponsorBlock for segments using the first 4 characters of a hash of the video id,
  so SponsorBlock never learns which video you're watching

## Publishing a new version

1. Open the [Release workflow](../../actions/workflows/release.yml) in the Actions tab.
2. Click **Run workflow**, type the new version (three numbers, like `1.2.1`), and click
   the green **Run workflow** button.

GitHub then sets the version, tags it, builds Windows and Linux, and creates the release
with the downloads (about 10 minutes). It also updates the **Arch package source** release,
which Arch machines read for updates; that one isn't a download page. The repository must
be public for Arch updates to work.

## Development

```bash
npm install
npm start          # run the app
npm test           # unit tests
npm run smoke      # headless end-to-end check (Linux, needs xvfb)
npm run dist       # build the Windows portable .exe and the installer (needs makensis)
npx electron-builder --linux pacman   # build the Arch package (needs bsdtar)
```

Code layout:

- `src/main/`: window, session, ad blocker, settings storage
- `src/preload/`: runs inside YouTube and YouTube Music (SponsorBlock, ad-skip fallback,
  tweaks, ⚙ button, Music playback state)
- `src/start/`: the start screen
- `src/mini/`: the mini player
- `src/settings/`: the settings window
- `src/shared/sponsorblock.js`: SponsorBlock API and skip logic
