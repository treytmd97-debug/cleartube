// SponsorBlock logic shared by the YouTube preload and tests. No DOM, no Electron.
const API = 'https://sponsor.ajay.app/api/skipSegments/';
const TIMEOUT_MS = 5000;
const END_MARGIN = 0.3; // seconds before a segment's end where we stop acting on it

const CATEGORIES = ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'music_offtopic', 'filler'];

const COLORS = {
  sponsor: '#00d400', selfpromo: '#ffff00', interaction: '#cc00ff', intro: '#00ffff',
  outro: '#0202ed', preview: '#008fd6', music_offtopic: '#ff9900', filler: '#7300FF',
};

const LABELS = {
  sponsor: 'Sponsor', selfpromo: 'Self-promotion', interaction: 'Interaction reminder',
  intro: 'Intro', outro: 'Outro', preview: 'Preview/Recap', music_offtopic: 'Non-music section',
  filler: 'Filler',
};

async function hashPrefix(videoId) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(videoId));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 4);
}

async function fetchSegments(videoId, categories, fetchImpl = globalThis.fetch) {
  if (!videoId || !categories.length) return [];
  try {
    const url = `${API}${await hashPrefix(videoId)}?categories=${encodeURIComponent(JSON.stringify(categories))}`;
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
    const res = await fetchImpl(url, { signal });
    if (!res || !res.ok) return [];
    const body = await res.json();
    const entry = Array.isArray(body) ? body.find((e) => e && e.videoID === videoId) : null;
    if (!entry || !Array.isArray(entry.segments)) return [];
    return entry.segments
      .filter((s) => s.actionType === 'skip' && Array.isArray(s.segment) && s.segment[1] > s.segment[0])
      .map((s) => {
        const seg = { uuid: s.UUID, category: s.category, start: s.segment[0], end: s.segment[1] };
        if (s.videoDuration > 0) seg.videoDuration = s.videoDuration; // lets markers draw before the video loads
        return seg;
      });
  } catch {
    return [];
  }
}

function decide(segments, time, actions, state) {
  for (const segment of segments) {
    if (time < segment.start || time >= segment.end - END_MARGIN) continue;
    const action = actions[segment.category] || 'off';
    if (action === 'skip' && !state.skipped.has(segment.uuid) && !state.undone.has(segment.uuid)) {
      return { type: 'skip', segment };
    }
    if (action === 'button') return { type: 'button', segment };
  }
  return { type: null, segment: null };
}

module.exports = { CATEGORIES, COLORS, LABELS, hashPrefix, fetchSegments, decide };
