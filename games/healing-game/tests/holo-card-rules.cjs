'use strict';
// Holo keepsake card rules (src/holo-card-data.js): data for all seven cards (7 「暮色春信」 since V9.7), normalisation of garbage saves, grant once,
// replay never duplicates, a save round trip keeps the album, and the hook wiring in the working build only.
// node games/healing-game/tests/holo-card-rules.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/holo-card-data.js');

const want = [['蝴蝶来信', '001'], ['猫咪午后', '002'], ['星灯夜航', '003'], ['晨风铃谷', '004'], ['月汐莲湾', '005'], ['雪灯归林', '006'], ['暮色春信', '007']];
assert.equal(R.cards.length, 7);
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
assert.deepEqual(R.cards.filter(c => c.live).map(c => c.n), [1, 2, 3, 4, 5, 6, 7], 'all seven levels are hooked');
assert.ok(R.card(6).faceAt > 30 && R.card(6).faceAt < 43.5, 'L6 face is a film frame before the title');
// Levels 1-3: a film frame from the heart of each film (before its title beat), their own rim palette, eyebrow,
// back mark and a tinted reveal cue; short single-line labels.
const titleAt = { 1: 43, 2: 50, 3: 43.5, 4: 43.5, 5: 43.5 };
for (const n of [1, 2, 3, 4, 5]) {
  const c = R.card(n);
  assert.ok(c.faceAt > 15 && c.faceAt + 3 < titleAt[n], 'L' + n + ' face frame inside the film, before the title');
  assert.ok(c.eyebrow && c.eyebrow.length <= 9 && c.mark, 'L' + n + ' eyebrow + back mark');
  assert.notEqual(c.sound, 'snowWaltz', 'L' + n + ' has its own tinted cue');
}
assert.equal(new Set(R.cards.map(c => c.sound)).size, 7, 'seven distinct cues');
assert.equal(new Set(R.cards.map(c => c.rim.join())).size, 7, 'seven distinct rims');
assert.equal(new Set(R.cards.map(c => c.foil.join())).size, 7, 'seven distinct foil palettes');
assert.equal(new Set(R.cards.map(c => c.mark)).size, 7, 'seven distinct back marks');
assert.equal(new Set(R.cards.map(c => c.eyebrow)).size, 7, 'seven distinct eyebrows');
// Theme tints: L4 morning sage + pale gold + sky blue; L5 moonlight silver + lotus pink + teal.
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
{ const [a, b, c] = R.card(4).rim.map(hx); assert.ok(a[0] > 230 && a[1] > 240, 'L4 pale'); assert.ok(b[0] > b[2] + 60, 'L4 gold'); assert.ok(c[2] > c[0] + 40, 'L4 sky blue'); }
{ const [a, b, c] = R.card(5).rim.map(hx); assert.ok(a.every(v => v > 235), 'L5 silver'); assert.ok(b[0] > b[1] + 40 && b[2] > b[1], 'L5 lotus pink'); assert.ok(c[1] > c[0] + 60 && c[2] > c[0] + 60, 'L5 teal'); }
assert.equal(R.card(0), null); assert.equal(R.card(8), null);
assert.ok(R.card(7).eyebrow.length <= 9 && R.card(7).mark && R.card(7).sound === 'springKite', 'L7 eyebrow, mark and its own cue'); assert.equal(R.card('x'), null); assert.equal(R.card(2.5), null);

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
assert.equal(R.grant(s, 8), false); assert.equal(R.grant(s, 0), false); assert.equal(R.grant(null, 6), false);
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
  const chunk = (name) => {
    const p = path.join(ROOT, 'site/healing-game/chunks', name + '.js');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };
  const indexHtml = fs.readFileSync(site, 'utf8');
  const html = indexHtml + '\n' + ['l4-chapter', 'l5-chapter', 'l6-chapter'].map(chunk).join('\n');
  assert.equal(indexHtml.split('root.__holoCards = {').length, 2, 'module once in the working site');
  assert.ok(html.includes('window.__holoCards.reveal(6,showEnding0)'), 'level-6 ending goes through the reveal');
  assert.ok(html.includes('holo: window.HoloRules.normalize(null)'), 'S.holo default');
  // Levels 1-3: one added line each, after that level's own card function and its cutscene hook.
  assert.ok(html.includes("var bfCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(1, bfCard)) return; bfCard(); };"), 'L1 card wrapped');
  assert.ok(html.includes("var kitCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(2, kitCard)) return; kitCard(); };"), 'L2 card wrapped');
  assert.ok(html.includes("var starCard0 = showEnding; showEnding = function () { if (window.__holoCards && window.__holoCards.reveal(3, starCard0)) return; starCard0(); }; // __holoCards\n  var starCard = showEnding;"), 'L3 card wrapped under the film');
  assert.ok(html.indexOf('window.__l1Cutscene.play({ source: \'level1\', onContinue: showCard })') > html.indexOf('var bfCard = showCard'), 'L1 film hands back the wrapped card');
  // Levels 4-5: one added line each, after the level's own showEnding (L5 also after its film's startFinale wrap).
  assert.ok(html.includes("var chimeCard0 = showEnding; showEnding = function () { if (!active) return; if (window.__holoCards && window.__holoCards.reveal(4, chimeCard0)) return; chimeCard0(); }; // __holoCards"), 'L4 card wrapped');
  assert.ok(html.includes("l5Finale();}; // for __l5Cutscene\n  var lotusCard0=showEnding;showEnding=function(){if(window.__holoCards&&window.__holoCards.reveal(5,lotusCard0))return;lotusCard0();}; // __holoCards"), 'L5 card wrapped under the film');
  for (const n of [1, 2, 3, 4, 5]) assert.equal(html.split('__holoCards.reveal(' + n + ',').length, 2, 'L' + n + ' revealed from exactly one hook');
}
if (fs.existsSync(base)) assert.ok(!fs.readFileSync(base, 'utf8').includes('__holoCards'), 'frozen V9.5 untouched');
console.log('holo-card-rules: PASS');
