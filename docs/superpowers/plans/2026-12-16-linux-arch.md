# Linux (Arch / Omarchy) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship ClearTube as an Arch pacman package, with Hyprland-aware floating for the mini player and settings.

**Architecture:** New `src/main/hyprland.js` (a pure command builder plus a runner around `hyprctl`), called after the mini player and settings windows are shown. electron-builder gains a Linux pacman target, and the CI workflow gets a Linux job.

**Tech Stack:** Electron 45, electron-builder 26 (pacman target via fpm), hyprctl, node:test.

**Spec:** `docs/superpowers/specs/2026-12-16-linux-arch-design.md`

## Global Constraints
- The Windows build and its behaviour are unchanged. Hyprland code runs only when `HYPRLAND_INSTANCE_SIGNATURE` is set and `process.platform === 'linux'`.
- Package name `cleartube`, executable `cleartube`, version 1.2.0.

## Review Focus
1. **`hyprctl` missing, or failing, on a Hyprland session:** the window still opens with no crash. → Task 1 test `runnerSwallowsHyprctlFailure`.
2. **Window not yet in `hyprctl clients` when first queried:** retried a few times, then gives up quietly. → Task 1 test `noMatchingClientGivesNull`.
3. **Monitor scaled 1.5×, or with Waybar reserving space:** the mini player lands inside the visible area. → Task 1 test `bottomRightRespectsScaleAndReserved`.
4. **Fresh Arch install:** the package's dependencies resolve to real Arch package names. → Task 2 check against the ldd → package map.
5. **Two monitors:** the mini player goes on the focused one. → Task 1 test `usesFocusedMonitor`.

---

### Task 1: Hyprland window placement
**Files:** Create `src/main/hyprland.js`, `test/hyprland.test.js`. Modify `src/main/app.js`, `scripts/smoke.js`.

**Interfaces — Produces:**
- `findClient(clients, { pid, title }) -> client|null`: matches `client.pid === pid && client.title === title`.
- `placementBatch(client, monitors, { width, height, margin = 24, corner: 'bottom-right'|'center', pin }) -> string`: a `hyprctl --batch` argument.
  - `bottom-right`: x = `mon.x + mon.width/mon.scale - mon.reserved[2] - width - margin`, and y uses the same pattern with `reserved[3]`. `reserved` is `[left, top, right, bottom]`.
  - Commands, `;`-separated:
    - `dispatch setfloating address:<a>`
    - `dispatch resizewindowpixel exact <w> <h>,address:<a>`
    - `dispatch movewindowpixel exact <x> <y>,address:<a>`, or `dispatch centerwindow` for center (focus is on the new window)
    - `dispatch pin address:<a>` when `pin` is set
- `async placeHyprlandWindow(win, opts, { exec = execFile-promise, tries = 10, delayMs = 100 }) -> boolean`: no-op false off Hyprland.

- [ ] Tests:
  - `findsClientByPidAndTitle`
  - `noMatchingClientGivesNull`
  - `bottomRightRespectsScaleAndReserved` (monitor 2560×1440 at scale 1.5 with reserved `[0,30,0,0]` → x = 2560/1.5 − 360 − 24)
  - `usesFocusedMonitor`
  - `centerBatch`
  - `pinOnlyWhenAsked`
  - `runnerSwallowsHyprctlFailure`
  - `offHyprlandDoesNothing`

  Run → FAIL. Implement → PASS.
- [ ] Wire it in: the mini player calls it with `{bottom-right, pin:true}` on `ready-to-show`; settings uses `{center}`. Smoke stage `hypr` puts a fake `hyprctl` on PATH that records its arguments and answers `clients -j` / `monitors -j`, sets `HYPRLAND_INSTANCE_SIGNATURE`, opens the mini player, and asserts `setfloating`, `pin` and `movewindowpixel` were sent. Commit.

### Task 2: Pacman package + CI + README
**Files:** Modify `package.json` (build.linux, build.pacman, version 1.2.0), `.github/workflows/build-windows.yml` (rename to `build.yml`; add a Linux job), `README.md`.

- [ ] Get the shared libraries with `ldd node_modules/electron/dist/electron`, map each to its Arch package, and set `build.pacman.depends`.
- [ ] Run `npx electron-builder --linux pacman`, then `pacman -Qip dist/*.pacman` (Ubuntu pacman) to check the name, version, depends, the `/usr/bin/cleartube` symlink and the desktop file. Do a test install with `pacman -U --root <tmp> --dbpath <tmp>/db --nodeps --noscriptlet`, check the files, then launch `<tmp>/opt/ClearTube/cleartube` with `--version`-style smoke.
- [ ] Add a CI Linux job on ubuntu-latest: `npm ci`, `npm test`, `npx electron-builder --linux pacman --publish never`, then upload artifact `ClearTube-linux`.
- [ ] Add a README Linux section covering install/uninstall, the tray note and Hyprland behaviour. Push, and confirm both CI jobs are green.

### Task 3: Linux media keys + tray verification
- [ ] Smoke stage `mpris`, run when `DBUS_SESSION_BUS_ADDRESS` is set (launch with `dbus-run-session`): while the music fixture plays, an `org.mpris.MediaPlayer2.*` name appears on the bus, and `PlayPause` sent through dbus pauses it. If it doesn't, fix it (Electron feature flags), or record the limitation.
