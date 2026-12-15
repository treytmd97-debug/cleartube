const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { wrapScriptlet } = require('../src/main/adblock');

const scriptlet = (n) => `if (typeof scriptletGlobals === 'undefined') { var scriptletGlobals = {}; };class JSONPath { static n() { return ${n}; } }; scriptletGlobals.ran = (scriptletGlobals.ran || 0) + 1;`;

test('twoScriptletsWithSameClassBothRun', () => {
  const ctx = vm.createContext({});
  vm.runInContext(wrapScriptlet(scriptlet(1)), ctx);
  vm.runInContext(wrapScriptlet(scriptlet(2)), ctx);
  assert.strictEqual(vm.runInContext('scriptletGlobals.ran', ctx), 2);
});

test('unwrappedScriptletsCollide', () => {
  const ctx = vm.createContext({});
  vm.runInContext(scriptlet(1), ctx);
  assert.throws(() => vm.runInContext(scriptlet(2), ctx), /already been declared/);
});

test('otherScriptsUntouched', () => {
  assert.strictEqual(wrapScriptlet('document.title'), 'document.title');
});
