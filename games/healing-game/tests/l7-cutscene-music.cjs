'use strict';
// The spring waltz keeps its original moving beat grid while the shared
// scheduler polls at a constant interval. Test the clock without WebGL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const film = require('../src/l7-cutscene.js');

const ctx = {currentTime: 0};
const scene = {t: 0, mode: 'playing', time() { return this.t; }, state() { return this.mode; }};
const tracks = [{name: '春风纸鸢'}], notes = [], fades = [];
let current = 0;
const log = voice => (t, m, v) => notes.push({voice, t, m, v});
const window = {
  __l7Cutscene: scene, __l3Score: {celesta: log('bell')}, setTimeout() {},
  GardenAudio: {
    context: () => ctx, isMusicOn: () => true, startMusic() {}, unlock() {},
    trackNames: () => tracks.map(t => t.name), currentTrackName: () => tracks[current].name,
    setTrack(index) { current = index; },
    kit: {gain: () => ({gain: {value: 1, cancelScheduledValues() {}, setValueAtTime() {},
      linearRampToValueAtTime(value, time) { fades.push([value, +(time - ctx.currentTime).toFixed(2)]); }}})}
  },
  __music2: {
    register(def) { def.index = tracks.length; tracks.push(def); },
    voices: {bus() {}, felt: log('felt'), harp: log('harp'), padTone: (kind, ...args) => log(kind)(...args)}
  }
};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/l7-cutscene-music.js'), 'utf8'), {window});
const score = window.__l7Score, def = tracks[1], player = {until: Infinity};
const bars = JSON.parse(JSON.stringify(score.score()));
const tick = (t, movie = t) => {
  ctx.currentTime = t; scene.t = movie;
  def.play(t + .08, 0, 0, null, 60 / def.bpm / 4, player);
};
assert.equal(score.meter, 3);
assert.equal(score.duration, film.duration());
assert.equal(bars.length, 22);
let t = 0;
for (const [i, bar] of bars.entries()) {
  assert(Math.abs(bar.at - t) < 1e-8);
  assert(Math.abs(bar.beat - 60 / (72 + 8 * (i + .5) / 22)) < 1e-8);
  assert(bar.mel.every(([beat, m]) => beat >= 0 && beat < 3 && [1, 2, 4, 6, 7, 9, 11].includes(m % 12)));
  t += bar.beat * 3;
}
assert(Math.abs(t - 52.15) < .01);
assert.deepEqual(bars[0].mel, [[0, 78], [2, 76]]);
assert.equal(bars.at(-1).chord, 'D');
assert.deepEqual(bars.at(-1).mel, [[0, 74]]);
const swell = bars.reduce((a, b) => a.strings > b.strings ? a : b);
assert(swell.at > 26 && swell.at < 34);
assert.equal(score.sparkleVoice, 'celesta');
const arrivals = score.sparkles().filter(cue => cue.kind === 'letter');
assert.equal(arrivals.length, 3);
arrivals.forEach((cue, i) => assert.equal(film.frame(cue.at).letters[i].flare, 1));
assert.equal(score.start(), true);
assert.equal(window.GardenAudio.currentTrackName(), '春信圆舞曲');
for (let i = 0; i < 52 * 8; i++) tick(i / 8);
assert.deepEqual(notes.filter(n => n.voice === 'bell').map(n => n.t), [6, 11.2, 13.6, 16, 44, 50.2, 50.75]);
assert(notes.some(n => n.voice === 'harp') && notes.some(n => n.voice === 'warm'));
assert(notes.every(n => n.v > 0 && n.v < .3 && n.t < 52));
for (const bar of bars) for (const [off, m] of bar.mel) {
  const time = bar.at + off * bar.beat;
  assert(notes.some(n => n.voice === 'felt' && n.m === m && Math.abs(n.t - time) < .001), 'missing tune at ' + time);
}
notes.length = 0;
score.sync(); tick(52, 13.5);
assert.deepEqual(notes.filter(n => n.voice === 'bell').map(n => n.m), [90], 'no backlog at seek');
scene.mode = 'paused'; tick(53, 13.6);
const held = score.state().steps;
tick(54, 13.6);
assert.equal(score.state().steps, held);
assert.deepEqual(fades.at(-1), [0, .4]);
scene.mode = 'playing'; tick(55, 13.6);
assert(Math.abs(score.state().position - 13.6) < .01);
notes.length = 0; scene.mode = 'ended';
assert(score.settle()); assert(!score.settle());
assert.deepEqual(fades.at(-1), [0, 1.4]);
for (let i = 0; i < 80; i++) tick(55 + i / 8, 52);
assert.deepEqual(notes.filter(n => n.voice === 'bell').map(n => n.m), [98, 93], 'skip only plays the coda');
assert(notes.every(n => n.t >= 55.5));
assert(score.stop()); assert(!score.stop());
assert.equal(window.GardenAudio.currentTrackName(), '春风纸鸢');
player.until = 68;
notes.length = 0; tick(66);
assert.equal(notes.length, 0, 'retired player schedules no new cues');

// With music muted the chapter's effects still use the common SFX bus.
const effects = [], sfx = {};
window.location = {search: ''};
Object.assign(window.GardenAudio, {
  sfxOut: () => sfx,
  melody: (degrees, gap) => effects.push(['melody', degrees.length, gap])
});
ctx.state = 'running';
window.GardenAudio.kit.brush = (time, gain, duration, pitch, out) => {
  assert.equal(out, sfx);
  effects.push(['brush', pitch]);
};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/l7-audio.js'), 'utf8'), {window});
const theme = tracks.at(-1);
assert.equal(theme.id, 'springkite');
assert.equal(theme.mel.length * 4 * 60 / theme.bpm, 60);
window.GardenAudio.isMusicOn = () => false;
for (const name of ['pickup', 'snap', 'tie', 'whoosh', 'flutter', 'ring', 'letter']) window.SpringAudio.play(name, 1);
assert.deepEqual(effects.map(e => e[1]), [2, 2, 3, 960, 540, 2, 4]);
window.GardenAudio.sfxOut = () => null;
window.SpringAudio.play('ring');
window.SpringAudio.play('flutter');
assert.equal(effects.length, 7, 'SFX-off blocks both notes and wind effects');
console.log('l7-cutscene-music: ok');
