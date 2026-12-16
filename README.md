# ClearTube

YouTube for Windows with no ads and with SponsorBlock built in. ClearTube was inspired by the
Morphe patches for the Android YouTube app. It wraps the real youtube.com, so your Google
account, subscriptions, playlists and history all work as usual.

## What it does

- **No ads.** Video, banner and feed ads are blocked using the same filter lists as
  uBlock Origin and EasyList. If a video ad still slips through, it is muted,
  fast-forwarded and skipped automatically.
- **SponsorBlock.**
  - Sponsor reads, self-promotion, "like and subscribe" reminders and other segments are
    skipped for you, using community data from [SponsorBlock](https://sponsor.ajay.app).
  - Segments show as colored marks on the progress bar.
  - After each skip you'll see "Skipped Sponsor · Undo".
  - For each kind of segment you can choose: **Auto-skip**, **Show skip button**, or **Off**.
- **Settings panel.** Click the ⚙ next to the YouTube logo, or press **Ctrl+,**. It has:
  - ad blocking on/off
  - SponsorBlock on/off, with a choice for each segment type
  - hide Shorts, hide comments, hide end-screen cards
  - default video quality, and always open videos in theater mode

  Changes apply right away.
- **Keyboard and mouse.**
  - **Alt+← / Alt+→**, or your mouse's side buttons: back / forward
  - **F5** or **Ctrl+R**: reload
  - **F11**: full screen
- Links to other websites open in your normal browser.

## Install

Get the latest build from the [Actions tab](../../actions/workflows/build-windows.yml): open
the newest run with a green check, scroll down to **Artifacts**, and download
**ClearTube-windows**. It's a zip that holds both of these:

- **`ClearTube-Setup-1.0.0.exe`**: installs for your Windows user only (no admin rights
  needed) and adds a Start menu shortcut, with an optional desktop shortcut. You can
  uninstall it from *Settings → Apps*.
- **`ClearTube-Portable-1.0.0.exe`**: runs without installing.

The app is not code-signed, so Windows SmartScreen will warn you the first time you open it.
Click **More info → Run anyway**.

Your sign-in and settings are kept in `%APPDATA%\ClearTube`, and they survive an
uninstall or reinstall.

## Troubleshooting

- **Google says "This browser or app may not be secure" when signing in:** ClearTube
  presents itself as plain Chrome, which normally prevents this. If it happens anyway,
  try again after a minute, or sign in with a passkey or phone prompt.
- **An ad got through:** the filter lists update each time you launch the app. Restart
  ClearTube to pick up the latest fixes.
- **No skips on a video:** nobody has submitted segments for it to SponsorBlock yet.

## Privacy

ClearTube sends no telemetry. Apart from normal YouTube traffic, it only:

- downloads the ad-blocking filter lists (from GitHub)
- asks SponsorBlock for segments using the first 4 characters of a hash of the video id,
  so SponsorBlock never learns which video you're watching

## Development

```bash
npm install
npm start          # run the app
npm test           # unit tests
npm run smoke      # headless end-to-end check (Linux, needs xvfb)
npm run dist       # build the Windows portable .exe and the installer (needs makensis)
```

Code layout:

- `src/main/`: window, session, ad blocker, settings storage
- `src/preload/`: runs inside YouTube (SponsorBlock, ad-skip fallback, tweaks, ⚙ button)
- `src/settings/`: the settings window
- `src/shared/sponsorblock.js`: SponsorBlock API and skip logic
