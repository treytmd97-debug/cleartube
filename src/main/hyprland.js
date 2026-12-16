// Hyprland (Omarchy) tiles every window and ignores an app's own "always on top" and
// position requests, so after showing the mini player or settings we ask Hyprland
// itself, through hyprctl, to float/pin/place the window. Uses dispatchers only:
// window-rule syntax has changed between Hyprland versions, dispatchers haven't.
const { execFile } = require('node:child_process');

function findClient(clients, { pid, title }) {
  if (!Array.isArray(clients)) return null;
  return clients.find((c) => c && c.pid === pid && c.title === title) || null;
}

function placementBatch(client, monitors, { width, height, margin = 24, corner = 'center', pin = false }) {
  const a = `address:${client.address}`;
  const cmds = [`dispatch setfloating ${a}`, `dispatch resizewindowpixel exact ${width} ${height},${a}`];
  const list = monitors || [];
  const m = list.find((x) => x.id === client.monitor) || list.find((x) => x.focused) || list[0];
  if (m) {
    // Monitor sizes are in pixels; window positions are in scaled (logical) units.
    const scale = m.scale || 1;
    const [rLeft = 0, rTop = 0, rRight = 0, rBottom = 0] = m.reserved || [];
    const w = m.width / scale;
    const h = m.height / scale;
    const x = corner === 'bottom-right' ? m.x + w - rRight - width - margin : m.x + rLeft + (w - rLeft - rRight - width) / 2;
    const y = corner === 'bottom-right' ? m.y + h - rBottom - height - margin : m.y + rTop + (h - rTop - rBottom - height) / 2;
    cmds.push(`dispatch movewindowpixel exact ${Math.round(x)} ${Math.round(y)},${a}`);
  }
  if (pin) cmds.push(`dispatch pin ${a}`);
  return cmds.join(';');
}

const hyprctl = (args) => new Promise((resolve, reject) => {
  execFile('hyprctl', args, { timeout: 2000 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
});

async function placeHyprlandWindow(win, opts, {
  exec = hyprctl, env = process.env, platform = process.platform, pid = process.pid, tries = 10, delayMs = 100,
} = {}) {
  if (platform !== 'linux' || !env.HYPRLAND_INSTANCE_SIGNATURE) return false;
  try {
    // Electron's windows belong to the main (browser) process, which is this one.
    const title = win.getTitle();
    for (let i = 0; i < tries; i += 1) {
      if (win.isDestroyed()) return false;
      const client = findClient(JSON.parse(await exec(['clients', '-j'])), { pid, title });
      if (client) {
        const monitors = JSON.parse(await exec(['monitors', '-j']));
        await exec(['--batch', placementBatch(client, monitors, opts)]);
        return true;
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  } catch (err) {
    console.warn('[ClearTube] hyprctl placement skipped:', err.message);
  }
  return false;
}

module.exports = { findClient, placementBatch, placeHyprlandWindow };
