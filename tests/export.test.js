// Unit test for debug.js export hardening
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const ctx = vm.createContext({
  window: {},
  document: {
    getElementById: () => ({ addEventListener: () => {} }),
    querySelectorAll: () => []
  },
  navigator: { clipboard: { writeText: async () => {} } },
  chrome: { runtime: { sendMessage: () => {} } },
  performance: { now: () => 0 },
  URL
});

vm.runInContext(fs.readFileSync('extension/popup/debug.js', 'utf8'), ctx);
const { sanitizeExportEvents } = ctx.window.SentinelXDebugExport;

const input = [
  {
    id: 'secret-id-drop-me',
    type: 'suspicious_request',
    risk: 'high',
    reason: 'Outbound fetch',
    evidence: 'A'.repeat(250),
    location: 'https://u:p@x.test/a?token=abc#frag',
    extraField: 'must-be-dropped'
  }
];

const out = sanitizeExportEvents(input);
assert.strictEqual(out.length, 1);
assert.strictEqual(out[0].location, 'https://x.test/a');
assert.strictEqual(out[0].evidence.length, 200);
assert.deepStrictEqual(Object.keys(out[0]).sort(), ['evidence', 'location', 'reason', 'risk', 'type']);
console.log('export.test.js: PASS (location stripped to', out[0].location + ', evidence len =', out[0].evidence.length + ')');
