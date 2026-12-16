# Releases and Arch updates — design

*2026-12-16. Approved in chat.*

## Why
Downloads live in the Actions tab today, which is not where people look and expires after
90 days. The user wants normal GitHub Releases, and wants `omarchy update` (pacman's system
update) to install new ClearTube versions on their Omarchy machine.

## Approaches
1. **A pacman package source hosted on GitHub Releases** (picked). pacman reads a tiny
   database plus the package file from a fixed release tagged `repo`. No extra accounts.
2. **AUR package** (`cleartube-bin`). Needs an AUR account and SSH key, public under the
   user's name. Not chosen.
3. **In-app auto-updater.** Electron's updater can't update a pacman-installed app. Not chosen.

Both 1 and 2 need public downloads, so the repo becomes public (the user agreed). The user
changes the visibility themselves.

## Design
- **Release button:** *Actions → Release → Run workflow*, with a version like `1.2.1`.
  - Refuses a malformed version, a version lower than the current one, or one whose tag
    already exists.
  - Sets the version in package.json, commits "Release X" to `main` (skipped if unchanged),
    tags `vX`.
  - Builds Windows and Linux with the existing build workflow (made reusable).
  - Creates release `vX` with the Setup .exe, the portable .exe and the .pacman file.
  - Updates release `repo` (a prerelease, never "Latest"): `cleartube.db`,
    `cleartube.files` and the newest .pacman; older .pacman files are removed from it.
- This session never runs the release workflow itself (it may not create releases); the
  user clicks the button.
- **Omarchy, once:** append to `/etc/pacman.conf`:
  ```
  [cleartube]
  SigLevel = Optional TrustAll
  Server = https://github.com/treytmd97-debug/cleartube/releases/download/repo
  ```
  Then `omarchy update` / `sudo pacman -Syu` upgrades ClearTube. Packages are unsigned
  (signing would need a GPG key kept as a repo secret: later, if wanted).
- **README:** install from the Releases page; the one-time Arch setup; how to publish.

## Left to the builder
Release notes wording; workflow job layout.
