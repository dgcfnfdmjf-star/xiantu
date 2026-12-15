'use strict';
// Level 7 save rules (src/l7-rules.js) and the wiring in the built V9.7 working site.
// node games/healing-game/tests/l7-rules.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/l7-rules.js');

const fresh = R.normalize(null);
assert.deepEqual(fresh, { v: 1, stage: 'gather', items: [], snapped:false, rings:[], letters: 0, ms: 0, done: false, cleared: false, clears: 0, bestMs: 0, seen: [] });
for (const bad of [undefined, 0, 'x', [], true, { stage: 'nope', items: 'x', letters: 99, ms: -5, cleared: 'yes' }])
  assert.equal(R.finished(R.normalize(bad)), false, JSON.stringify(bad));
assert.deepEqual(R.normalize({ items: ['ribbon', 'frame', 'frame', 'kite'], letters: 9 }).items, ['frame', 'ribbon']);
assert.deepEqual(R.normalize({ letters: 9, rings: [2], snapped: true }), fresh,
  'malformed future milestones cannot award spring discoveries');
assert.equal(R.normalize({stage:'post', letters:9}).done, false);
assert.equal(R.normalize({stage:'soar',rings:[0,1,2,3],letters:3}).letters,0);
// a chapter write keeps the permanent fields and adds what was found to the book
let s = R.merge(fresh, { v: 1, stage: 'mend', items: ['frame', 'paper', 'ribbon'], letters: 0, ms: 4000, done: false });
assert.equal(s.stage, 'mend'); assert.deepEqual(s.seen, ['frame', 'paper', 'ribbon']); assert.equal(s.cleared, false);
s = R.merge(s, { stage: 'post', items: ['frame', 'paper', 'ribbon'], letters: 2, ms: 60000 });
assert.deepEqual(s.seen, ['frame', 'paper', 'ribbon', 'letter1', 'letter2']);
// the clear
let r = R.finish(s, { ms: 95000, letters: 3, total: 3 });
assert.equal(r.first, true); s = r.state;
assert.equal(s.cleared, true); assert.equal(s.done, true); assert.equal(s.clears, 1); assert.equal(s.bestMs, 95000); assert.equal(s.seen.length, 6);
assert.equal(R.finished(s), true);
assert.match(R.progressText(s), /^3 \/ 3 封春信$/);
// replay: the chapter starts again from 拾鸢 and writes a fresh run; the clear, book and best time stay
s = R.merge(s, { v: 1, stage: 'gather', items: [], snapped:false, rings:[], letters: 0, ms: 0, done: false });
assert.equal(R.finished(s), true); assert.equal(s.done, false); assert.equal(s.seen.length, 6); assert.equal(s.bestMs, 95000);
r = R.finish(s, { ms: 80000 }); assert.equal(r.first, false); assert.equal(r.state.clears, 2); assert.equal(r.state.bestMs, 80000);
r = R.finish(r.state, { ms: 120000 }); assert.equal(r.state.bestMs, 80000, 'best time only improves');
assert.equal(r.state.clears, 2, 'repeated finish cannot count twice');
assert.equal(R.normalize({stage:'gather',items:R.parts}).stage, 'mend');
assert.equal(R.normalize({stage:'mend',snapped:true}).snapped,true);
assert.deepEqual(R.normalize({stage:'soar',rings:[4,0,0,2,-1,5,'3']}).rings, [0,2,4]);
assert.equal(R.normalize({stage:'soar',rings:[4,1,2,0,3]}).stage, 'post');
for(const done of [false,true]){
  const recovered=R.normalize({stage:'post',letters:3,done,ms:84632});
  assert.equal(recovered.clears,1); assert.equal(recovered.bestMs,84632);
  assert.deepEqual(R.finish(recovered,{ms:2}).state,recovered);
  assert.deepEqual(recovered.seen,R.book.map(b=>b.id));
}
// a JSON round trip (the journey save) keeps everything
assert.deepEqual(R.normalize(JSON.parse(JSON.stringify(r.state))), r.state);
assert.equal(R.book.length, 6); assert.deepEqual(R.parts, ['frame', 'paper', 'ribbon']);

// wiring in the working build only
const ROOT = path.resolve(__dirname, '..');
const build = fs.readFileSync(path.join(ROOT, 'scripts/build.py'), 'utf8');
assert.ok(build.indexOf("scripts/l7-chapter-v97.py") > build.indexOf("scripts/holo-card-v96.py"), 'level 7 after the holo cards');
const site = path.join(ROOT, 'site/healing-game/index.html'), base = path.join(ROOT, 'site/healing-game-v9.5-baseline/index.html');
if (fs.existsSync(site)) {
  const html = fs.readFileSync(site, 'utf8');
  const l7Chunk = fs.readFileSync(path.join(ROOT, 'site/healing-game/chunks/l7-chapter.js'), 'utf8');
  assert.ok(html.includes('<title>暮色浮岛 · 鸢鸢春信 V9.7</title>') && html.includes('content="9.7.0"'), 'V9.7 title + meta');
  assert.ok(html.includes('V9.7 · 鸢鸢春信</p>'), '选关 footer');
  assert.equal(html.split('root.HGL7Rules = api').length, 2, 'root.HGL7Rules = api once in index.html');
  for (const g of ['w.HGL7Art = art', 'global.HGL7Kite =', 'window.SpringChapter ='])
    assert.equal(l7Chunk.split(g).length, 2, g + ' once in chunks/l7-chapter.js');
  assert.doesNotMatch(l7Chunk, /requestAnimationFrame|setInterval|[.]l7-layer|new AudioContext/);
  assert.ok(html.includes('GP._levelUpdaters[7]'));
  assert.ok(html.includes('n !== 6 && n !== 7)) return;'), 'setLevel whitelist');
  assert.ok(html.includes('    if (n === 7) return done(6) || L7_DIRECT;\n'), 'unlocks after level 6');
  assert.ok(html.includes("spring: window.HGL7Rules.normalize(null) };") && html.includes('if (window.HGL7Rules.finished(S.spring)) S.completed.push(7);'), 'save field + completion on load');
  assert.ok(html.includes("' / ' + window.HoloRules.count + '</button>'"), 'album count follows the cards');
  assert.ok(!/(?:src|href)=["']https?:/i.test(l7Chunk), 'no external references in level 7 chunk');
}
if (fs.existsSync(base)) assert.ok(!fs.readFileSync(base, 'utf8').includes('HGL7'), 'frozen V9.5 untouched');
console.log('l7-rules: PASS');
