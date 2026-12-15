'use strict';
// Use only digital steering and line length for a full flight. The controller
// reads the simulated position at 10 Hz and never writes a pose or a hit.
const assert = require('node:assert/strict');
const {create, layout, DT} = require('../src/l7-kite-rope.js');
for (const fps of [20, 30, 60]) {
  const rope = create(layout);
  const hits = [];
  let t = 0;
  function tick() {
    t += 1 / fps;
    rope.setGust(.58 + .4 * Math.sin(t % 5 * Math.PI / 5) ** 4);
    rope.setWind(Math.cos(t * .52));
    rope.update(1 / fps);
  }
  rope.onRing = i => hits.push(i);
  rope.onStar = () => hits.push('letter');
  rope.launch(880);
  rope.setRings(layout.rings);
  for (let i = 0; i < fps * 20; i++) tick();
  assert.deepEqual(hits, [], 'idle flight grants nothing');
  for (let i = 0; i < 8; i++) {
    if (i === 5) rope.setRings([]);
    if (i >= 5) rope.setStar(layout.stars[i - 5]);
    const target = i < 5 ? rope.rings[i] : rope.star;
    const length = Math.hypot(target.x - rope.ax, target.y - rope.ay);
    rope.aiming = true;
    for (let n = 0; n < fps * 15 && !target.hit && target.active !== false; n++) {
      if (n % (fps / 10) === 0) {
        const x = rope.getState().x, vx = (x - rope.px[rope.segs]) / DT;
        const dx = target.x - (x + vx * .35);
        rope.setSteer(dx > 10 ? 1 : dx < -10 ? -1 : 0);
        rope.setHold(rope.lenT < (length - rope.minLen - 8) / (rope.maxLen - rope.minLen));
      }
      tick();
    }
    assert.equal(hits.length, i + 1, 'reachable target ' + i + ' at ' + fps + ' fps');
    assert.equal(rope.target, null, 'flight used no guide');
  }
  assert.deepEqual(hits, [0, 1, 2, 3, 4, 'letter', 'letter', 'letter']);
}
// Tapping a far ring must not collect unrelated rings en route, or turn on
// automatic play for the rest of the chapter.
const assisted = create(layout);
const selected = [];
assisted.setRings(layout.rings);
assisted.launch(880);
assisted.onRing = i => { selected.push(i); assisted.guide(null); };
assisted.guide(assisted.rings[4]);
for (let i = 0; i < 1800; i++) assisted.update(DT);
assert.deepEqual(selected, [4]);
assisted.setRings([]);
assisted.setStar(layout.stars[0]);
assisted.guide(assisted.star);
for (let i = 0; i < 41; i++) assisted.update(DT);
assert.equal(assisted.star.active, true, 'a letter requires at least 0.7 seconds in the light');
for (let i = 0; i < 180; i++) assisted.update(DT);
assert.equal(assisted.star.active, false);
console.log('l7-kite-rope: PASS (manual 20/30/60 fps, one-target help and dwell)');
