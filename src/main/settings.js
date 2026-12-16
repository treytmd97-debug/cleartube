const fs = require('node:fs');
const path = require('node:path');

const ACTIONS = ['skip', 'button', 'off'];
const START_WITH = ['ask', 'youtube', 'music'];
const QUALITIES = ['auto', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium'];

const DEFAULTS = Object.freeze({
  startWith: 'ask',
  adblock: true,
  sponsorblock: {
    enabled: true,
    actions: {
      sponsor: 'skip', selfpromo: 'skip', interaction: 'skip', intro: 'button',
      outro: 'button', preview: 'off', music_offtopic: 'skip', filler: 'off',
    },
  },
  hideShorts: false,
  hideComments: false,
  hideEndCards: true,
  defaultQuality: 'auto',
  theater: false,
  window: { width: 1280, height: 800 },
  mini: { x: -1, y: -1 },
});

// Values that must come from a fixed list. Keyed by dotted path.
const ENUMS = { defaultQuality: QUALITIES, startWith: START_WITH };
for (const k of Object.keys(DEFAULTS.sponsorblock.actions)) ENUMS[`sponsorblock.actions.${k}`] = ACTIONS;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

function mergeSettings(defaults, saved, prefix = '') {
  const out = {};
  for (const [key, def] of Object.entries(defaults)) {
    const p = prefix ? `${prefix}.${key}` : key;
    const val = isObj(saved) ? saved[key] : undefined;
    if (isObj(def)) {
      out[key] = mergeSettings(def, isObj(val) ? val : {}, p);
    } else if (typeof val === typeof def && (!ENUMS[p] || ENUMS[p].includes(val))) {
      out[key] = val;
    } else {
      out[key] = clone(def);
    }
  }
  // Window bounds may also carry x/y; keep them if numeric.
  if (prefix === 'window' && isObj(saved)) {
    for (const k of ['x', 'y']) if (Number.isFinite(saved[k])) out[k] = saved[k];
  }
  return out;
}

function createStore(filePath) {
  let current;
  try {
    current = mergeSettings(DEFAULTS, JSON.parse(fs.readFileSync(filePath, 'utf8')));
  } catch {
    current = clone(DEFAULTS);
  }
  const listeners = [];
  return {
    get: () => clone(current),
    set(patch) {
      current = mergeSettings(DEFAULTS, deepAssign(clone(current), patch));
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(current, null, 2));
      fs.renameSync(tmp, filePath);
      for (const fn of listeners) fn(clone(current));
      return clone(current);
    },
    onChange: (fn) => listeners.push(fn),
  };
}

function deepAssign(target, patch) {
  if (!isObj(patch)) return target;
  for (const [k, v] of Object.entries(patch)) {
    target[k] = isObj(v) && isObj(target[k]) ? deepAssign(target[k], v) : v;
  }
  return target;
}

module.exports = { DEFAULTS, ACTIONS, QUALITIES, mergeSettings, createStore };
