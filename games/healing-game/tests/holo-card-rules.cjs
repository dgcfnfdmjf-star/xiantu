'use strict';
// Holo keepsake card rules (src/holo-card-data.js): data for all six cards, normalisation of garbage saves, grant once,
// replay never duplicates, a save round trip keeps the album, and the hook wiring in the working build only.
// node games/healing-game/tests/holo-card-rules.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/holo-card-data.js');

const want = [['蝴蝶来信', '001'], ['猫咪午后', '002'], ['星灯夜航', '003'], ['晨风铃谷', '004'], ['月汐莲湾', '005'], ['雪灯归林', '006']];
assert.equal(R.cards.length, 6);
const SRC = fs.readFileSync(path.join(__dirname, '../src/holo-card.js'), 'utf8');
for (const c of R.cards) assert.ok(SRC.includes('    ' + c.sound + ': {'), 'cue ' + c.sound + ' exists');
R.cards.forEach((c, i) => {
  assert.equal(c.n, i + 1); assert.equal(c.title, want[i][0]); assert.equal(c.no, want[i][1]); assert.equal(c.rarity, 'SAR');
  assert.equal(R.label(c), want[i][0] + ' · SAR');
  assert.equal(c.rim.length, 3); assert.equal(c.tint.length, 3); assert.ok(c.sound, 'per-level sound hook'); assert.ok(c.film === 'l' + c.n);
  assert.ok(c.rim.every(h => /^#[0-9a-f]{6}$/i.test(h)));
  // no magenta placeholder rims
  assert.ok(c.rim.every(h => !/^#ff00ff$/i.test(h)));
});
assert.deepEqual(R.cards.filter(c => c.live).map(c => c.n), [1, 2, 3, 6], 'levels 1-3 and 6 are hooked; 4-5 wait for their item');
assert.ok(R.card(6).faceAt > 30 && R.card(6).faceAt < 43.5, 'L6 face is a film frame before the title');
// Levels 1-3: a film frame from the heart of each film (before its title beat), their own rim palette, eyebrow,
// back mark and a tinted reveal cue; short single-line labels.
const titleAt = { 1: 43, 2: 50, 3: 43.5 };
for (const n of [1, 2, 3]) {
  const c = R.card(n);
  assert.ok(c.faceAt > 15 && c.faceAt + 3 < titleAt[n], 'L' + n + ' face frame inside the film, before the title');
  assert.ok(c.eyebrow && c.eyebrow.length <= 9 && c.mark, 'L' + n + ' eyebrow + back mark');
  assert.notEqual(c.sound, 'snowWaltz', 'L' + n + ' has its own tinted cue');
}
assert.equal(new Set(R.cards.filter(c => c.live).map(c => c.sound)).size, 4, 'four distinct cues');
assert.equal(new Set(R.cards.slice(0, 3).map(c => c.rim.join())).size, 3, 'three distinct rims');
// Levels 4-5 are not hooked yet (item 9).
assert.ok(!R.card(4).live && !R.card(5).live);
assert.equal(R.card(0), null); assert.equal(R.card(7), null); assert.equal(R.card('x'), null); assert.equal(R.card(2.5), null);

// Normalisation: an old save has no field; garbage becomes an empty album; good values survive, ordered, unique.
for (const bad of [undefined, null, 0, 1, 'x', [], [6], { owned: 'x' }, { owned: null }, { owned: {} }, true])
  assert.deepEqual(R.normalize(bad), { owned: [] }, JSON.stringify(bad));
assert.deepEqual(R.normalize({ owned: [6, 6, '6', 9, -1, 2.5, null, { n: 1 }, 3] }), { owned: [3, 6] });
assert.deepEqual(R.normalize({ owned: [6], extra: 1 }), { owned: [6] });

// Grant once; replay (a second reveal) never adds a duplicate.
const s = R.normalize(null);
assert.equal(R.owned(s, 6), false);
assert.equal(R.grant(s, 6), true); assert.equal(R.grant(s, 6), false); assert.equal(R.grant(s, '6'), false);
assert.deepEqual(s.owned, [6]); assert.equal(R.owned(s, 6), true);
assert.equal(R.grant(s, 7), false); assert.equal(R.grant(s, 0), false); assert.equal(R.grant(null, 6), false);
assert.equal(R.grant(s, 2), true); assert.deepEqual(s.owned, [2, 6]);

// Persist: a journey save round trip keeps the album; a level 1-5 save gains an empty one.
const journey = { completed: [1, 2, 3, 4, 5, 6], holo: s };
assert.deepEqual(R.normalize(JSON.parse(JSON.stringify(journey)).holo), { owned: [2, 6] });
assert.deepEqual(R.normalize(JSON.parse(JSON.stringify({ completed: [1, 2, 3] })).holo), { owned: [] });

// Hooks: in the working build after the level-6 hooks, never in the frozen V9.5 release.
const ROOT = path.resolve(__dirname, '..');
const build = fs.readFileSync(path.join(ROOT, 'scripts/build.py'), 'utf8');
const iRel = build.indexOf('release_html = html'), iPol = build.indexOf("scripts/l6-polish-v96.py"), iHolo = build.indexOf("scripts/holo-card-v96.py");
assert.ok(iRel > 0 && iPol > iRel && iHolo > iPol, 'holo hook runs after the release freeze and the level-6 polish');
const site = path.join(ROOT, 'site/healing-game/index.html'), base = path.join(ROOT, 'site/healing-game-v9.5-baseline/index.html');
if (fs.existsSync(site)) {
  const html = fs.readFileSync(site, 'utf8');
  assert.equal(html.split('root.__holoCards = {').length, 2, 'module once in the working site');
  assert.ok(html.includes('window.__holoCards.reveal(6,showEnding0)'), 'level-6 ending goes through the reveal');
  assert.ok(html.includes('holo: window.HoloRules.normalize(null)'), 'S.holo default');
  // Levels 1-3: one added line each, after that level's own card function and its cutscene hook.
  assert.ok(html.includes("var bfCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(1, bfCard)) return; bfCard(); };"), 'L1 card wrapped');
  assert.ok(html.includes("var kitCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(2, kitCard)) return; kitCard(); };"), 'L2 card wrapped');
  assert.ok(html.includes("var starCard0 = showEnding; showEnding = function () { if (window.__holoCards && window.__holoCards.reveal(3, starCard0)) return; starCard0(); }; // __holoCards\n  var starCard = showEnding;"), 'L3 card wrapped under the film');
  assert.ok(html.indexOf('window.__l1Cutscene.play({ source: \'level1\', onContinue: showCard })') > html.indexOf('var bfCard = showCard'), 'L1 film hands back the wrapped card');
  assert.ok(!/__holoCards\.reveal\((4|5)\b/.test(html), 'levels 4-5 not hooked yet');
}
if (fs.existsSync(base)) assert.ok(!fs.readFileSync(base, 'utf8').includes('__holoCards'), 'frozen V9.5 untouched');
console.log('holo-card-rules: PASS');
