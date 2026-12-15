const fs = require('node:fs/promises');
const path = require('node:path');

// Sets up Ghostery's ad blocker on a session. Never throws: if the filter lists
// can't be loaded (offline, first launch), YouTube still opens and the in-page
// ad skipper still runs.
const SCRIPTLET_PREFIX = "if (typeof scriptletGlobals === 'undefined')";

// Ghostery runs each uBlock scriptlet as its own top-level script. Several of them
// declare the same class (e.g. JSONPath), so the second one throws and YouTube's
// ad-stripping scriptlets never run. Wrapping each in a block scopes class/const/let
// to that scriptlet while `var scriptletGlobals` stays shared.
function wrapScriptlet(code) {
  return typeof code === 'string' && code.startsWith(SCRIPTLET_PREFIX) ? `{\n${code}\n}` : code;
}

// Applies wrapScriptlet to every executeJavaScript call on this webContents and
// keeps failures out of the unhandled-rejection log.
function patchScriptletRunner(wc) {
  const run = wc.executeJavaScript.bind(wc);
  wc.executeJavaScript = (code, ...rest) => {
    const wrapped = wrapScriptlet(code);
    const p = run(wrapped, ...rest);
    if (wrapped !== code) p.catch((err) => console.warn('[ClearTube] scriptlet failed:', err.message));
    return p;
  };
}

async function setupAdblock(session, cacheDir, enabled, { onBlocked } = {}) {
  let blocker = null;
  try {
    if (process.env.CLEARTUBE_ADBLOCK_FAIL) throw new Error('forced failure (CLEARTUBE_ADBLOCK_FAIL)');
    const { ElectronBlocker } = require('@ghostery/adblocker-electron');
    const fetch = require('cross-fetch');
    blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
      path: path.join(cacheDir, 'adblock-engine.bin'),
      read: fs.readFile,
      write: async (p, data) => { await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, data); },
    });
    if (onBlocked) blocker.on('request-blocked', onBlocked);
  } catch (err) {
    console.warn('[ClearTube] ad blocker unavailable:', err.message);
    return { available: false, setEnabled() {} };
  }
  let on = false;
  const setEnabled = (want) => {
    if (want && !on) blocker.enableBlockingInSession(session);
    if (!want && on) blocker.disableBlockingInSession(session);
    on = !!want;
  };
  setEnabled(enabled);
  return { available: true, setEnabled };
}

module.exports = { setupAdblock, wrapScriptlet, patchScriptletRunner };
