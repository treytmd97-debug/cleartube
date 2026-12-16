// Shared by the mini player page (as a plain <script>) and the unit tests (as a module).
(function (root) {
  function formatTime(sec) {
    const t = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = String(t % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
  }
  const emptyStateText = (state) => (state && state.title ? null : 'Nothing playing');
  const api = { formatTime, emptyStateText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ctFormat = api;
})(this);
