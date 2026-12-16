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
  if (corner === 'bottom-right') {
    const m = (monitors || []).find((x) => x.focused) || (monitors || [])[0];
    if (m) {
      const scale = m.scale || 1;
      const [, , rRight = 0, rBottom = 0] = m.reserved || [];
      const x = Math.round(m.x + m.width / scale - rRight - width - margin);
      const y = Math.round(m.y + m.height / scale - rBottom - height - margin);
      cmds.push(`dispatch movewindowpixel exact ${x} ${y},${a}`);
    }
  } else {
    cmds.push('dispatch centerwindow');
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
