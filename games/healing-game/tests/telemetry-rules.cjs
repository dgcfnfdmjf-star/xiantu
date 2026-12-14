'use strict';
// Unit tests for 8-node telemetry (src/telemetry.js): whitelist, dedup, summary, persistence, export.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../src/telemetry.js'), 'utf8');

function createHarness(initialStorage) {
  const store = new Map(Object.entries(initialStorage || {}));
  const listeners = {};
  const ctx = {
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    isFinite,
    performance: { now: () => 1234 },
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    document: { hidden: false, addEventListener: () => {} }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(src, ctx, { filename: 'telemetry.js' });
  return { api: ctx.GardenTelemetry, store, listeners };
}

const h = createHarness();
const nodes = Array.from(h.api.nodes());
assert.equal(nodes.length, 8, 'exactly 8 telemetry nodes');
assert.deepEqual(nodes, [
  'boot_ready',
  'session_start',
  'chapter_enter',
  'first_interaction',
  'chapter_complete',
  'cutscene_end',
  'holo_card_claim',
  'runtime_health'
]);

assert.equal(h.api.track('unknown_event', { x: 1 }), false, 'rejects non-whitelisted event');
assert.equal(h.api.track('boot_ready', { initialLevel: 1, furTier: 'low' }), true);
assert.equal(h.api.track('boot_ready', { initialLevel: 1 }), false, 'boot_ready deduplicated once per load');
assert.equal(h.api.track('session_start', { level: 1, returning: false }), true);
assert.equal(h.api.track('session_start', { level: 1 }), false, 'session_start deduplicated once per load');
assert.equal(h.api.track('chapter_enter', { level: 1 }), true);
assert.equal(h.api.trackFirstInteraction(1, 'butterfly_catch'), true);
assert.equal(h.api.trackFirstInteraction(1, 'butterfly_catch'), false, 'first_interaction deduplicated per chapter');
assert.equal(h.api.track('chapter_complete', { level: 1, firstClear: true }), true);
assert.equal(h.api.track('cutscene_end', { level: 1, skipped: false, watchedSec: 50, durationSec: 50 }), true);
assert.equal(h.api.track('holo_card_claim', { level: 1, ownedCount: 1, totalCards: 7 }), true);
assert.equal(h.api.track('runtime_health', { kind: 'webgl_context_lost', level: 1 }), true);
assert.equal(h.api.track('runtime_health', { kind: 'webgl_context_restored', level: 1, downtimeMs: 250 }), true);

const sum = JSON.parse(JSON.stringify(h.api.summary()));
assert.equal(sum.sessions, 1);
assert.deepEqual(sum.chaptersEntered, [1]);
assert.deepEqual(sum.chaptersCompleted, [1]);
assert.deepEqual(sum.cardsClaimed, [1]);
assert.equal(sum.healthCounts.webgl_context_lost, 1);
assert.equal(sum.healthCounts.webgl_context_restored, 1);
for (const n of nodes) assert.ok(sum.counts[n] >= 1, 'node counted: ' + n);

// Persistence round-trip under healingGarden.telemetry.v1
const persisted = h.store.get('healingGarden.telemetry.v1');
assert.ok(persisted && persisted.includes('webgl_context_restored'), 'summary persisted under healingGarden.telemetry.v1');
const h2 = createHarness({ 'healingGarden.telemetry.v1': persisted });
assert.deepEqual(Array.from(h2.api.summary().chaptersCompleted), [1]);
assert.equal(h2.api.summary().healthCounts.webgl_context_lost, 1);

// Clear resets storage cleanly
h.api.clear();
assert.equal(h.store.has('healingGarden.telemetry.v1'), false);
assert.equal(h.api.events().length, 0);

console.log('telemetry-rules: PASS (8 nodes verified)');
