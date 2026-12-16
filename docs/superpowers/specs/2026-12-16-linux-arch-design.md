# Linux (Arch / Omarchy) build — design

*2026-12-16. Approved in conversation ("Build it"). Packaging choice delegated to Claude.*

## Intent
Run the same ClearTube on the user's Arch-based Omarchy machine (Hyprland, Waybar), with
everything the Windows build has, installed like a normal Arch app.

## Goals
- A pacman package `cleartube-<version>.pacman` built by the existing GitHub workflow and
  delivered in the same Artifacts download.
  - Install with `sudo pacman -U`, remove with `sudo pacman -R cleartube`.
  - It appears in Omarchy's launcher, and `cleartube` works from a terminal.
- Every feature works on Linux: start screen, Ctrl+M, ad blocking, SponsorBlock, close-to-tray
  (Waybar tray), media keys (MPRIS, which Omarchy's media keys drive through playerctl),
  mini player and settings.
- Under Hyprland (detected through `HYPRLAND_INSTANCE_SIGNATURE`):
  - the mini player floats, is pinned on every workspace, is sized 360×112 and sits in
    the bottom-right of the focused monitor
  - the Settings window floats and is centred
- The Windows build is unchanged.

## Non-goals
Flatpak, AppImage, AUR publishing, other distros (the package is Arch-only), auto-update.

## Approaches
1. **Native pacman package.** Chosen. It integrates with the launcher and pacman, and the
   tray, media keys and hyprctl all work unsandboxed.
2. Flatpak: the sandbox blocks the tray/MPRIS/hyprctl unless given permissions, and it
   would need Flathub publishing.
3. AppImage: needs fuse2 and doesn't integrate with the launcher.

## How (builder's calls)
- electron-builder `linux` target `pacman`, with an explicit `depends` list taken from the
  bundled Electron binary's shared libraries (electron-builder's defaults name packages
  Arch no longer ships).
- The desktop entry is `cleartube.desktop`, with `StartupWMClass=cleartube` matching the
  Wayland app id.
- Hyprland control goes through `hyprctl` dispatchers, which have been stable across
  versions: `setfloating`, `resizewindowpixel`, `movewindowpixel` and `pin`. (Centering is computed and done with `movewindowpixel`, because `centerwindow` acts on whichever window has focus.)
  The target window is found with `hyprctl clients -j` by pid and title. Window-rule syntax
  is avoided because it changed between Hyprland versions.
- **Testing:** unit tests for the Hyprland command builder; an end-to-end check with a fake
  `hyprctl` on PATH; an MPRIS check on a D-Bus session bus; package metadata and an install
  into a scratch root using Ubuntu's pacman.

## Risks
- Close-to-tray needs a tray in the bar. Without one, launching ClearTube again brings the
  window back (single instance).
- The exact Arch dependency names can't be checked against Arch's servers from here.
