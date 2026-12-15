'use strict';

// Pure timeline, input guard, score handoff and playback accounting.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = require.resolve('../src/l7-cutscene.js');
const film = require(source);
const beats = film.beats();
assert.equal(film.duration(), 52);
assert.deepEqual(beats.map(b => [b.id, b.t0, b.t1]), [
  ['star', 0, 6], ['letters', 6, 16], ['cats', 16, 26],
  ['thread', 26, 36], ['island', 36, 44], ['title', 44, 52]
]);
assert.deepEqual(film.text(), {title: '第七关 · 完成', subtitle: '暮色浮岛', cont: '轻触继续', skip: '跳过'});
for (const b of beats) {
  assert(b.caption.length <= 14);
  assert.equal(film.frame(b.t0).captionAlpha, 0);
  if (b.caption) assert.equal(film.frame((b.t0 + b.t1) / 2).captionAlpha, 1);
}
const frames = [];
for (let i = 0; i <= 520; i++) {
  const f = film.frame(i / 10);
  assert.equal(f.canContinue, i === 520);
  assert(!/NaN|Infinity|null/.test(JSON.stringify(f)));
  if (i) {
    const prev = frames[i - 1].camera;
    for (const k in f.camera) {
      assert(Math.abs(f.camera[k] - prev[k]) < 0.16, 'camera jump at ' + f.t + ' in ' + k);
    }
    if (i > 260) assert(f.camera.w >= prev.w - 1e-10, 'the pullback is continuous');
  }
  frames.push(f);
}
for (const f of frames.reverse()) assert.deepEqual(film.frame(f.t), f, 'seek reproducible at ' + f.t);
for (const [i, at] of [11.2, 13.6, 16].entries()) {
  assert(film.frame(at - 1.5).letters[i].size > .4);
  assert.equal(film.frame(at).letters[i].flare, 1);
  assert.equal(film.frame(at + 1.5).letters[i].flare, 0);
}
assert.equal(film.frame(44).title, 0, 'SAR is framed before the title appears');
assert.equal(film.frame(48).title, 1);
assert(film.frame(42).butterflies.some(b => b.size > .9));
assert(film.frame(52).butterflies.every(b => b.size === 0));

let now = 0;
film._setClock(() => now);
const ends = [], cues = [];
globalThis.__l7Score = Object.fromEntries(['start', 'sync', 'settle', 'stop'].map(op => [op, () => cues.push(op)]));
const options = {source: 'level7', onContinue: s => ends.push(s)};
assert.equal(film.state(), 'idle');
assert(film.play(options));
assert(!film.play(options), 'no duplicate start');
assert(!film.proceed(true), 'even forced continue requires the end pose');
now += 3000;
assert.equal(film.time(), 3);
assert(film.pause());
now += 9000;
assert.equal(film.time(), 3, 'paused time excluded');
assert(film.resume());
assert.equal(film.seek(47), 47);
now += 1500;
assert(film.skip());
assert(!film.skip());
assert(!film.proceed());
now += 599;
assert(!film.proceed());
now++;
assert(film.proceed());
assert(!film.proceed(true));
assert.deepEqual(cues, ['start', 'sync', 'settle', 'stop']);
assert.deepEqual(ends, [{watchedSec: 4.5, durationSec: 52, skipped: true}]);
assert.equal(film.state(), 'closed');
assert(!film.busy());
assert(film.play({...options, muted: true}));
now += 53000;
assert.equal(film.state(), 'ended');
now += 650;
assert(film.proceed());
assert.deepEqual(ends[1], {watchedSec: 52, durationSec: 52, skipped: false});
assert.equal(cues.length, 4, 'muted film never touched music');
for (const at of [3, 20, 49]) {
  assert(film.play(options));
  now += at * 1000;
  assert(film.skip());
  now += 601;
  assert(film.proceed());
  assert.deepEqual(ends.at(-1), {watchedSec: at, durationSec: 52, skipped: true});
}
assert.equal(film.seek(28), 28);
assert.equal(film.state(), 'paused', 'closed seek poses a still');
assert(film.close());
assert.equal(ends.length, 5, 'close does not grant a keepsake');
delete globalThis.__l7Score;
const code = fs.readFileSync(source, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
assert(!/localStorage|sessionStorage|GardenSaves|requestAnimationFrame|setInterval|__holoCards/.test(code));
console.log('l7-cutscene: ok');
