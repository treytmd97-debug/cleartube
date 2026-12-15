// Saved window bounds, made safe for the current monitors: a position is kept only
// if the window's title bar would land on a connected screen, and the size never
// exceeds the largest work area.
function visibleBounds(saved, workAreas) {
  const maxW = Math.max(...workAreas.map((a) => a.width));
  const maxH = Math.max(...workAreas.map((a) => a.height));
  const out = { width: Math.min(saved.width, maxW), height: Math.min(saved.height, maxH) };
  if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    // A 100×30 strip at the top centre of the window is what the user grabs to move it.
    const gx = saved.x + out.width / 2;
    const gy = saved.y + 15;
    const onScreen = workAreas.some((a) => gx >= a.x && gx < a.x + a.width && gy >= a.y && gy < a.y + a.height);
    if (onScreen) { out.x = saved.x; out.y = saved.y; }
  }
  return out;
}

module.exports = { visibleBounds };
