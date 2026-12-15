// DOM-free SponsorBlock state for the current video.
const { CATEGORIES, fetchSegments, decide } = require('../shared/sponsorblock');

function createSponsorRuntime({ fetchImpl, getSettings }) {
  let videoId = null;
  let segments = [];
  let state = { skipped: new Set(), undone: new Set() };

  const sb = () => getSettings().sponsorblock;

  async function onVideo(id) {
    videoId = id;
    segments = [];
    state = { skipped: new Set(), undone: new Set() };
    if (!id || !sb().enabled) return [];
    const wanted = CATEGORIES.filter((c) => (sb().actions[c] || 'off') !== 'off');
    const result = await fetchSegments(id, wanted, fetchImpl);
    if (videoId !== id) return segments; // user moved on; drop the late response
    segments = result.sort((a, b) => a.start - b.start);
    return segments;
  }

  function tick(time) {
    if (!sb().enabled) return { type: null, segment: null };
    const r = decide(segments, time, sb().actions, state);
    if (r.type === 'skip') state.skipped.add(r.segment.uuid);
    return r;
  }

  const undo = (uuid) => { state.undone.add(uuid); };

  return { onVideo, tick, undo, segments: () => segments.slice(), videoId: () => videoId };
}

module.exports = { createSponsorRuntime };
