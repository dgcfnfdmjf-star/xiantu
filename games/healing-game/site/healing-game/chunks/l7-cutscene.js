;(function(){
  var __gp = window.GardenPlay, __si = __gp && __gp.init, __su = __gp && __gp.update;
  if (__gp) { __gp.init = function () {}; __gp.update = function () {}; }
  try {
if (!window.__l3Score || window.__l3Score._lazyStub) {

/* l3-cutscene-music.js: 「星灯摇篮曲」, the original score for the level-3 clear cutscene.
 * A night lullaby in F major, 6/8 (two rocking beats a bar, one bar = 2 s, 25 bars = 50 s), in the manner of a
 * hand-drawn film score: a solo felt-piano tune in a long-short cradle rhythm over a rocking left hand, warm
 * sustained strings under it, harp for the night air, and a soft celesta (its own small voice, see celesta()) for the lamps and
 * the star fireflies. No samples and no quoted melody; every note below was written for this scene.
 * Bars follow the picture: 0-10 s dusk (strings + a slow harp rock, the motif hinted), 10-20 s lamps (the tune,
 * piano alone, one bell note as each lamp warms), 20-32 s fireflies (the lift: harp eighths, the tune an octave
 * up, a rising run of sparkles as they are let go), 32-44 s boat (the tune again in octaves over the fullest
 * strings, peak at 40 s, then the dominant; the lower octave only on the two beats of the bar), 44-50 s title (the cadence lands on F as the title fades in).
 * Same engine and same playing rules as l1-cutscene-music.js (kept separate so that file stays byte-identical):
 * music-lush voices through a registered GardenAudio track, so the music switch, the volume slider and the
 * bus/reverb apply unchanged, and the level's own track (夜航) is handed back on stop().
 * Plain ES5. Exposes window.__l3Score. Never touches a save. */
(function (window) {
  'use strict';
  var GA = window.GardenAudio, K = GA && GA.kit, M = window.__music2, V = M && M.voices;
  if (!K || !V || !V.felt || !V.harp || !V.padTone || !M.register) return;

  var BAR = 2, STEPS = 6, SD = BAR / STEPS, BARS = 25, TOTAL = BARS * STEPS, LIFT_AT = 20, SWELL_AT = 32, SETTLE_AT = 44;
  var NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // "Bb4", "F#5", "A4"
  function midi(n) {
    var acc = n.charAt(1) === '#' ? 1 : n.charAt(1) === 'b' ? -1 : 0, oct = +n.charAt(acc ? 2 : 1);
    return 12 * (oct + 1) + NAMES[n.charAt(0)] + acc;
  }
  // "D5:4 B4:2" -> [[step, midi, steps]], "-" is a rest
  function line(text) {
    var out = [], at = 0, parts = text ? text.split(' ') : [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].split(':'), len = +p[1];
      if (p[0] !== '-') out.push([at, midi(p[0]), len]);
      at += len;
    }
    return out;
  }
  function notes(text) { return text.split(' ').map(midi); }

  /* ------------------------------ Score ----------------------------- */
  // kind: n = night air (slow harp rock over strings), r = rocking left hand, f = fireflies (harp eighths), c = coda
  var SCORE = [];
  function bar(kind, dyn, bass, chord, mel, extra) {
    SCORE.push({ kind: kind, dyn: dyn, bass: midi(bass), chord: notes(chord), mel: line(mel), harp: extra && extra.harp ? notes(extra.harp) : null, double: !!(extra && extra.double), strings: extra && extra.strings || 0 });
  }
  // 0-10 s: dusk. Strings hold, the harp rocks twice a bar, the piano tries the first three notes of the tune.
  bar('n', 0.8, 'F2', 'F3 C4 G4', '', { harp: 'F3 C4 G4 C4', strings: 0.045 });
  bar('n', 0.8, 'D3', 'F3 A3 E4', '-:3 A4:2 C5:1', { harp: 'D3 A3 F4 A3', strings: 0.048 });
  bar('n', 0.85, 'Bb2', 'F3 Bb3 D4', 'D5:6', { harp: 'Bb2 F3 D4 F3', strings: 0.05 });
  bar('n', 0.85, 'C3', 'G3 C4 E4', 'E5:3 G5:3', { harp: 'C3 G3 E4 G3', strings: 0.05 });
  bar('n', 0.9, 'C3', 'G3 C4 F4', '-:3 C5:2 G4:1', { harp: 'C3 G3 F4 G3', strings: 0.048 });
  // 10-20 s: the lamps warm one by one. The tune, solo piano, long-short like a cradle; strings slip in halfway.
  bar('r', 0.92, 'F2', 'C4 A3 F4', 'A4:2 C5:1 F5:3');
  bar('r', 0.92, 'D3', 'A3 F3 D4', 'E5:2 D5:1 A4:3');
  bar('r', 0.95, 'Bb2', 'F3 D4 Bb3', 'D5:2 F5:1 G5:2 F5:1', { strings: 0.036 });
  bar('r', 0.96, 'C3', 'G3 E4 C4', 'E5:3 C5:2 D5:1', { strings: 0.04 });
  bar('r', 0.94, 'C3', 'G3 Bb3 E4', 'C5:2 E5:1 G5:2 Bb5:1', { strings: 0.042 });
  // 20-32 s: the fireflies are let go and climb. Subdominant side, harp eighths rising, the tune an octave higher.
  bar('f', 1.02, 'Bb2', 'Bb3 D4 F4', 'A5:2 Bb5:1 D6:3', { harp: 'Bb3 F4 Bb4 D5 F5 Bb5', strings: 0.052 });
  bar('f', 1.03, 'C3', 'C4 E4 G4', 'E6:2 D6:1 C6:2 E6:1', { harp: 'C4 G4 C5 E5 G5 C6', strings: 0.054 });
  bar('f', 1.04, 'A2', 'A3 C4 E4', 'G6:3 E6:2 C6:1', { harp: 'A3 E4 A4 C5 E5 A5', strings: 0.054 });
  bar('f', 1.05, 'D3', 'A3 D4 F4', 'F6:2 E6:1 D6:3', { harp: 'D4 A4 D5 F5 A5 D6', strings: 0.056 });
  bar('f', 1.06, 'G2', 'G3 Bb3 D4', 'Bb5:2 D6:1 G6:2 F6:1', { harp: 'G3 D4 G4 Bb4 D5 G5', strings: 0.058 });
  bar('f', 1.08, 'C3', 'G3 C4 F4', 'F6:2 E6:1 D6:2 C6:1', { harp: 'C4 G4 C5 F5 G5 C6', strings: 0.06 });
  // 32-44 s: the paper boat sails. The tune comes home in octaves over the fullest strings, climbs to its top
  // note at 40 s on the subdominant, then leans on the dominant.
  bar('r', 1.1, 'F2', 'C4 A3 F4', 'A5:2 C6:1 F6:3', { strings: 0.064, double: true });
  bar('r', 1.12, 'D3', 'A3 F3 D4', 'E6:2 D6:1 A5:3', { strings: 0.066, double: true });
  bar('r', 1.14, 'Bb2', 'F3 D4 Bb3', 'D6:2 F6:1 G6:2 F6:1', { strings: 0.068, double: true });
  bar('r', 1.16, 'C3', 'G3 E4 C4', 'E6:3 G6:2 E6:1', { strings: 0.07, double: true });
  bar('r', 1.18, 'Bb2', 'F3 D4 Bb3', 'A6:3 G6:2 F6:1', { strings: 0.07, double: true });
  bar('r', 1, 'C3', 'G3 Bb3 E4', 'D6:2 C6:1 G5:3', { strings: 0.056 });
  // 44-50 s: the title. Home on F: the first bar of the tune as an echo, a plagal sigh with a harp roll, one last chord.
  bar('c', 0.62, 'F2', 'C4 A3 F4', 'A4:2 C5:1 F5:3', { strings: 0.044 });
  bar('c', 0.54, 'F2', 'Bb3 D4 F4', 'D5:2 Bb4:1 C5:3', { strings: 0.04, harp: 'F4 Bb4 D5 F5 Bb5 D6' });
  bar('c', 0.46, 'F2', 'C4 F4 A4', 'F5:6', { strings: 0.03 });
  /* Celesta notes, on the film clock rather than the bar grid: one bell as each lamp warms
   * (10.6 s, 2.7 s apart, each a third higher), a rising pentatonic run while the fireflies are released (20.6 s on),
   * a few late stars as they settle in the sky, and one last star over the final chord. */
  var SPARKS = [];
  notes('F5 A5 C6').forEach(function (m, i) { SPARKS.push({ at: 11.3 + i * 2.7, m: m, v: 0.07 }); });
  notes('C6 D6 F6 G6 A6 C7 D7 F7').forEach(function (m, i) { SPARKS.push({ at: 20.7 + i * 0.95, m: m, v: 0.05 - i * 0.002 }); });
  notes('A6 F7 C7').forEach(function (m, i) { SPARKS.push({ at: 28.9 + i * 1.15, m: m, v: 0.034 }); });
  SPARKS.push({ at: 48.9, m: midi('C7'), v: 0.03 });

  /* Celesta: the sparkle voice. Adapted from the game's own K.musicBox (a sine with a short upper-partial strike): a
   * celesta is steel bars over wooden resonators, so the tone is nearly all fundamental - a felt-soft 5 ms attack, a
   * warm octave partial from the box and one quick "tink" two octaves up; the music box's inharmonic 5.93x tine
   * shimmer is left out, and high notes ring shorter. Three sine oscillators a note, 16 notes in the whole film.
   * Without oscillators in the kit it falls back to the music box, then the harp. */
  function celesta(t, m, v, out) {
    if (!K.osc || !K.mtof) { (K.musicBox || V.harp)(t, m, v, out); return; }
    var f = K.mtof(m), len = Math.max(1.1, Math.min(2.6, 2.6 - (m - 72) * 0.045)), peak = v * 0.9;
    var g = K.gain(0, out), h = K.gain(0, out), k = K.gain(0, out);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(peak * 0.4, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    h.gain.setValueAtTime(0.0001, t);
    h.gain.linearRampToValueAtTime(peak * 0.2, t + 0.005);
    h.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.45);
    k.gain.setValueAtTime(peak * 0.26, t);
    k.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    K.osc('sine', f, t, t + len + 0.05, g, 0, [g]);
    K.osc('sine', f * 2, t, t + len * 0.45 + 0.05, h, 3, [h]);
    K.osc('sine', Math.min(f * 4.02, 15000), t, t + 0.2, k, 0, [k]);
  }

  /* ----------------------------- Playing ---------------------------- */
  var def, cur = null, gen = null, origin = null, active = false, free = false, held = false, prev = -1, played = 0, lastStep = -1;
  function scene() { return window.__l3Cutscene || null; }
  function output(p) {
    if (!gen) gen = K.gain(1, V.bus(p, 3600));
    return gen;
  }
  // Fade whatever is ringing (pads, tails, notes already queued) and start a fresh group.
  function duck(fade) {
    var ctx = GA.context(), g = gen;
    gen = null;
    if (!ctx || !g) return;
    var now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0.0001, now + fade);
    setTimeout(function () { g.disconnect(); }, (fade + 0.3) * 1000);
  }
  function strings(t, b, out) {
    if (!b.strings) return;
    // Short releases: each bar's chord overlaps the next by a beat, which keeps the voice count phone-safe.
    for (var i = 0; i < b.chord.length; i++) V.padTone('warm', t + i * 0.05, b.chord[i], b.strings, BAR, 0.7, 0.9, out);
    if (b.chord.length < 3) V.padTone('warm', t + 0.15, b.chord[1] + 12, b.strings * 0.55, BAR, 0.9, 0.9, out);
    V.padTone('warm', t, b.bass + 12, b.strings * 1.1, BAR, 0.6, 0.9, out);
  }
  function playStep(k, t, p) {
    var b = SCORE[Math.floor(k / STEPS)], s = k % STEPS, out = output(p), d = b.dyn, i;
    // Tune first: if the phone is busy the engine drops later voices, never the melody.
    for (i = 0; i < b.mel.length; i++) {
      if (b.mel[i][0] !== s) continue;
      var m = b.mel[i][1];
      V.felt(t + K.rnd(0, 0.012), m, (s === 0 ? 0.25 : s === 3 ? 0.225 : 0.2) * d, out);
      // The tune in octaves, the lower one soft and only on the two beats of the bar (long tails: keeps the phone's voice count down).
      if (b.double && s % 3 === 0) V.felt(t + 0.015, m - 12, 0.11 * d, out);
    }
    if (s === 0) strings(t, b, out);
    if (b.kind === 'r') {
      // Cradle rock: bass on the first beat, three chord notes swaying up and back, the second beat leaned on a little.
      if (s === 0) V.felt(t, b.bass + 12, 0.13 * d, out);
      if (s === 2) V.felt(t + K.rnd(0.004, 0.014), b.chord[0], 0.06 * d, out);
      if (s === 3) V.felt(t + 0.01, b.chord[1], 0.075 * d, out);
      if (s === 5 && !b.double) V.felt(t + K.rnd(0.004, 0.016), b.chord[2], 0.05 * d, out);
      if (b.double && s === 4) V.harp(t + K.rnd(0, 0.014), b.chord[2] + 12, 0.055 * d, out); // one harp note answers each bar
    } else if (b.kind === 'f') {
      if (s === 0) V.felt(t, b.bass + 12, 0.11 * d, out);
      V.harp(t + K.rnd(0, 0.014), b.harp[s], (s === 0 ? 0.095 : s === 3 ? 0.08 : 0.06) * d, out);
    } else if (b.kind === 'n') {
      if (s === 0) V.felt(t, b.bass + 12, 0.07 * d, out);
      if (s !== 1 && s !== 4) V.harp(t + K.rnd(0, 0.014), b.harp[s === 0 ? 0 : s === 2 ? 1 : s === 3 ? 2 : 3], (s === 0 ? 0.13 : s === 3 ? 0.11 : 0.085) * d, out);
    } else {
      if (s === 0) { V.felt(t, b.bass + 12, 0.1 * d, out); V.felt(t + 0.03, b.chord[0], 0.06 * d, out); V.felt(t + 0.06, b.chord[1], 0.055 * d, out); }
      if (b.harp && s === 1) for (i = 0; i < b.harp.length; i++) V.harp(t + i * 0.2, b.harp[i], (0.09 - i * 0.008) * d, out);
    }
    for (i = 0; i < SPARKS.length; i++) {
      var at = SPARKS[i].at - k * SD;
      if (at >= 0 && at < SD) celesta(t + at, SPARKS[i].m, SPARKS[i].v, out);
    }
    played++; lastStep = k;
  }
  def = { id: 'l3lullaby', name: '星灯摇篮曲', key: 65, bpm: 60 / SD / 4, swing: 0, delay: 0.1, level: 1.3, prog: [[0, 'maj']], mel: ['........'],
    play: function (t, s, barIndex, ch, sd, p) {
      var ctx = GA.context(), now = ctx.currentTime, cs = scene(), state = active && cs ? cs.state() : '';
      if (p !== cur) { cur = p; gen = null; origin = null; }
      if (state === 'paused') { if (!held) { held = true; duck(0.4); } return; }
      if (held) { held = false; origin = null; }
      if (state === 'playing' && !free) {
        // Follow the cutscene clock; a jump (seek, stalled tab) re-anchors instead of chasing.
        var want = cs.time();
        if (origin === null || Math.abs(now - origin - want) > 0.4) { duck(0.3); origin = now - want; }
      } else if (origin === null) origin = t;
      var k = Math.ceil((t - origin) / SD - 1e-6), at = origin + k * SD;
      if (k < 0 || (active && k >= TOTAL)) return;
      playStep(k % TOTAL, at, p);
    } };
  M.register(def);

  function indexOfCurrent() {
    var names = GA.trackNames(), name = GA.currentTrackName();
    for (var i = 0; i < names.length; i++) if (names[i] === name) return i;
    return -1;
  }
  window.__l3Score = {
    id: def.id, bars: BARS, barSeconds: BAR, duration: BARS * BAR, liftAt: LIFT_AT, swellAt: SWELL_AT, settleAt: SETTLE_AT,
    // Called from a user gesture (the tap that lights the third lamp or skips the finale, or the first tap of the preview).
    start: function () {
      var at = indexOfCurrent();
      if (!active) prev = at === def.index ? -1 : at;
      active = true; free = false; held = false; origin = null;
      duck(0.3);
      GA.setTrack(def.index, 1.2);
      GA.unlock(); GA.startMusic(); // no-op while the player's music switch is off
      return true;
    },
    // seek(): the next tick re-anchors on the cutscene clock.
    sync: function () { if (!active) return false; free = false; origin = null; duck(0.25); return true; },
    // skip(): let the running phrase fade, then play the last three bars so the title gets its cadence.
    settle: function () {
      var ctx = GA.context();
      if (!active || !ctx) return false;
      duck(1.4);
      free = true; origin = ctx.currentTime + 0.5 - SETTLE_AT;
      return true;
    },
    // Hand the level's own music back with a slow crossfade.
    stop: function () {
      if (!active) return false;
      active = false; free = false; held = false;
      if (prev >= 0 && indexOfCurrent() === def.index) GA.setTrack(prev, 3);
      prev = -1;
      return true;
    },
    state: function () {
      var ctx = GA.context();
      return { active: active, free: free, current: indexOfCurrent() === def.index, steps: played, lastStep: lastStep,
        position: ctx && origin !== null ? +(ctx.currentTime - origin).toFixed(2) : null, musicOn: GA.isMusicOn(), track: GA.currentTrackName() };
    },
    // Offline listening/tests: the score as plain data.
    score: function () { return SCORE.map(function (b) { return { kind: b.kind, dyn: b.dyn, strings: b.strings, bass: b.bass, chord: b.chord.slice(), double: b.double, mel: b.mel.map(function (n) { return n.slice(); }) }; }); },
    sparkleVoice: 'celesta', celesta: celesta,
    sparkles: function () { return SPARKS.map(function (g) { return { at: g.at, m: g.m, v: g.v }; }); }
  };
})(window);


}
/* l7-cutscene-music.js: 「春信圆舞曲」, the spring film's original 22-bar
 * D-major waltz (scripts/l7-music.py). Keep its accelerating 72–80 bpm
 * phrasing, piano melody and 26–34 s string lift on the shared island voices.
 * The scheduler reads absolute cue times so a seek never fires past bells. */
(function (window) {
  'use strict';
  var GA = window.GardenAudio, M = window.__music2, K = GA && GA.kit, V = M && M.voices;
  if (!K || !V || !V.felt || !V.padTone || !M.register) return;
  var FILM = 52, chords = {
    D: [38, 57, 62, 66, 69], Bm: [47, 59, 62, 66, 71],
    G: [43, 59, 62, 67, 71], A: [45, 57, 61, 64, 69]
  };
  // Chord, melody level, string level, then pairs of beat offset and pitch.
  var bars = [
    ['D', .72, .025, 0, 78, 2, 76], ['D', .74, .026, 0, 74],
    ['Bm', .78, .027, 0, 71, 1, 74, 2, 78], ['G', .82, .029, 0, 79, 2, 78],
    ['D', .85, .032, 0, 76, 2, 74], ['A', .87, .033, 0, 73, 1, 76, 2, 81],
    ['Bm', .89, .035, 0, 78, 2, 76], ['G', .91, .04, 0, 74],
    ['D', .95, .046, 0, 81, 2, 83], ['A', .98, .052, 0, 85],
    ['Bm', 1.01, .061, 0, 83, 1.5, 81], ['G', 1.08, .073, 0, 79, 1, 81, 2, 83],
    ['D', 1.1, .076, 0, 81, 2, 78], ['A', 1.12, .078, 0, 76, 1, 78, 2, 81],
    ['G', 1.07, .073, 0, 79, 2, 78], ['A', .99, .062, 0, 76],
    ['D', .94, .056, 0, 78, 2, 76], ['Bm', .89, .05, 0, 74, 1.5, 71],
    ['G', .79, .041, 0, 74, 2, 76], ['G', .68, .036, 0, 79],
    ['G', .6, .032, 0, 76, 2, 74], ['D', .55, .028, 0, 74]
  ];
  var events = [], score = [], total = 0;
  function note(at, voice, pitch, level, length) {
    events.push({ at: at, voice: voice, m: pitch, v: level, length: length || 0 });
  }
  bars.forEach(function (bar, i) {
    var beat = 60 / (72 + 8 * (i + 0.5) / bars.length), start = total;
    var c = chords[bar[0]], d = bar[1], strings = bar[2], mel = [], j;
    for (j = 3; j < bar.length; j += 2) {
      mel.push([bar[j], bar[j + 1]]);
      note(start + bar[j] * beat, 'felt', bar[j + 1], (j === 3 ? 0.235 : 0.19) * d);
    }
    note(start, 'felt', c[0] + 12, 0.13 * d);
    if (i < bars.length - 1) {
      note(start + beat, 'felt', c[1], 0.064 * d);
      note(start + beat + 0.013, 'felt', c[3], 0.058 * d);
      note(start + beat * 2, 'felt', c[2], 0.053 * d);
      note(start + beat * 2 + 0.015, 'felt', c[4], 0.047 * d);
    }
    // Sustain beneath the left hand, opening to three voices as the camera climbs.
    note(start, 'warm', c[1] - 12, strings, beat * 3.2);
    note(start + 0.06, 'warm', c[3], strings, beat * 3.2);
    if (i >= 8 && i <= 17) note(start + 0.12, 'warm', c[2], strings * 0.84, beat * 3.2);
    if (i >= 11 && i <= 17) note(start + beat * 1.5, 'harp', c[4] + 12, d * 0.074);
    score.push({ at: start, beat: beat, chord: bar[0], dyn: d, strings: strings, mel: mel });
    total += beat * 3;
  });

  var settleAt = score[20].at, bells = [
    [6, 93, 'star'], [11.2, 86, 'letter'], [13.6, 90, 'letter'], [16, 93, 'letter'],
    [44, 95, 'title'], [50.2, 98, 'cadence'], [50.75, 93, 'cadence']
  ];
  bells.forEach(function (b) { note(b[0], 'bell', b[1], b[2] === 'letter' ? 0.048 : 0.035); });
  events.sort(function (a, b) { return a.at - b.at; });
  var celesta = window.__l3Score && window.__l3Score.celesta;

  var active = false, free = false, held = false, previous = -1, player, group, origin = null, cursor = 0, played = 0;
  function current() { return GA.trackNames().indexOf(GA.currentTrackName()); }
  function fade(seconds) {
    var g = group;
    group = null;
    if (!g) return;
    var now = GA.context().currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + seconds);
    window.setTimeout(function () { g.disconnect(); }, (seconds + 0.25) * 1000);
  }
  function anchor(now, time) {
    origin = now - time;
    cursor = 0;
    while (cursor < events.length && events[cursor].at < time - 0.001) cursor++;
  }
  function voice(e, t, out) {
    if (e.voice === 'warm') V.padTone('warm', t, e.m, e.v, e.length, 0.84, 1.1, out);
    else if (e.voice === 'bell') (celesta || K.musicBox)(t, e.m, e.v, out);
    else V[e.voice](t, e.m, e.v, out);
  }
  // The engine requests a window every eighth of a second. The sequencer
  // places individual notes at their exact offsets within each window.
  var def = {
    id: 'l7springwaltz', name: '春信圆舞曲', key: 62, bpm: 120, swing: 0, delay: 0.1, level: 1.62,
    prog: [[0, 'maj']], mel: ['........'],
    play: function (t, s, bar, ch, sd, p) {
      if (p.until < Infinity) return;
      var now = GA.context().currentTime, cs = active && window.__l7Cutscene;
      if (p !== player) { player = p; group = null; if (!free) origin = null; }
      if (cs && !free) {
        if (cs.state() === 'paused') {
          if (!held) { held = true; fade(0.4); }
          return;
        }
        if (cs.state() !== 'playing') return;
        var want = cs.time();
        if (held || origin === null || Math.abs(now - origin - want) > 0.4) {
          fade(0.25);
          anchor(now, want < 0.15 ? 0 : want);
          held = false;
        }
      } else if (origin === null) anchor(t, 0);
      // A manually selected score loops like other tracks. Film playback
      // reaches the last chord once and stays quiet until Continue.
      if (!active && t >= origin + total) anchor(origin + total, 0);
      while (cursor < events.length && origin + events[cursor].at < t + sd) {
        var e = events[cursor++], at = origin + e.at;
        if (at < now - 0.1) continue;
        if (!group) group = K.gain(1, V.bus(p, 3600));
        voice(e, Math.max(now, at), group);
        played++;
      }
    }
  };
  M.register(def);

  window.__l7Score = {
    id: def.id, duration: FILM, bars: score.length, meter: 3, settleAt: settleAt,
    sparkleVoice: celesta ? 'celesta' : 'musicBox',
    score: function () { return JSON.parse(JSON.stringify(score)); },
    sparkles: function () { return bells.map(function (b) { return { at: b[0], m: b[1], kind: b[2] }; }); },
    start: function () {
      if (!active) previous = current();
      active = true; free = held = false; origin = null; played = 0;
      fade(0.3);
      GA.setTrack(def.index, 1.2);
      GA.unlock(); GA.startMusic();
      return true;
    },
    sync: function () {
      if (!active) return false;
      free = false; origin = null; fade(0.25);
      return true;
    },
    settle: function () {
      var ctx = GA.context();
      if (!active || !ctx || free) return false;
      fade(1.4);
      free = true; held = false;
      anchor(ctx.currentTime + 0.5, settleAt);
      return true;
    },
    stop: function () {
      if (!active) return false;
      fade(0.65);
      active = free = held = false; origin = null; player = null;
      if (previous >= 0 && current() === def.index) GA.setTrack(previous, 3);
      previous = -1;
      return true;
    },
    state: function () {
      var ctx = GA.context();
      return { active: active, free: free, current: current() === def.index, steps: played, lastStep: cursor - 1,
        position: ctx && origin !== null ? +(ctx.currentTime - origin).toFixed(2) : null,
        musicOn: GA.isMusicOn(), track: GA.currentTrackName() };
    }
  };
})(window);

/* l7-cutscene.js: 鸢鸢春信. The chapter lends the same island, cats, kite and reel.
 * Like the snow film, the stage and camera follow absolute film time. The sole
 * tick comes from GardenPlay, including when a paused shot needs reframing.
 * The caller handles the keepsake and the completion dialog after proceed(). */
(function (root) {
  'use strict';
  var DURATION = 52, CONTINUE_GUARD_MS = 600;
  var TITLE = '第七关 · 完成', SUBTITLE = '暮色浮岛', CONTINUE = '轻触继续', SKIP = '跳过';
  var BEATS = [
    { id: 'star', t0: 0, t1: 6, caption: '风，从傍晚的缝隙里吹来' },
    { id: 'letters', t0: 6, t1: 16, caption: '三封信，轻轻落回岛上' },
    { id: 'cats', t0: 16, t1: 26, caption: '小猫守着那根发光的线' },
    { id: 'thread', t0: 26, t1: 36, caption: '顺着线，听见春天的回信' },
    { id: 'island', t0: 36, t1: 44, caption: '蝴蝶也跟着飞起来了' },
    { id: 'title', t0: 44, t1: 52, caption: '' }
  ];
  var doc = root.document, H = null, T = null, el = null, st = null;
  var clock = function () { return root.performance ? root.performance.now() : Date.now(); };
  var state = 'idle', opts = {}, base = 0, anchor = 0, endedAt = 0, watched = 0, skipped = false;
  var enabled = query('l7cutscene') !== '0', muted = query('mute') === '1', scored = false, suspended = false;
  var soft = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1;
  function query(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(root.location ? root.location.search : '');
    return m ? m[1] : null;
  }
  function clamp(t, a, b) { return Math.max(a, Math.min(t, b)); }
  function ramp(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function ease(u) { return u * u * (3 - 2 * u); }
  function mix(a, b, u) { return a + (b - a) * u; }
  function beatAt(t) {
    for (var i = BEATS.length - 1; i > 0; i--) if (t >= BEATS[i].t0) return BEATS[i];
    return BEATS[0];
  }

  // Island-local metres. w and h are minimum half-extents in both orientations.
  // At 44s the star, string, kite and island share the centre 360 x 504 SAR crop.
  var CAM = [
    { t: 0, x: -0.8, y: 3.18, z: 1.1, th: 1.97, phi: 1.45, w: 2.1, h: 2.83 },
    { t: 6, x: 0.84, y: 5.85, z: 0, th: 1.69, phi: 1.63, w: 1.94, h: 2.43 },
    { t: 8, x: 0.38, y: 4.65, z: -0.3, th: 1.58, phi: 1.36, w: 2.4, h: 2.9 },
    { t: 11.2, x: -0.46, y: 1.86, z: -0.9, th: 1.4, phi: 1.13, w: 3.32, h: 2.83 },
    { t: 13.6, x: 1.2, y: 1.07, z: -1.05, th: 1.3, phi: 1.03, w: 2.66, h: 2.15 },
    { t: 16, x: 1.7, y: 0.8, z: -0.7, th: 1.26, phi: 1.09, w: 2.1, h: 1.85 },
    { t: 20, x: 0.1, y: 0.74, z: 2.15, th: 1.4, phi: 1.3, w: 1.78, h: 1.36 },
    { t: 25, x: -0.06, y: 0.81, z: 2.28, th: 1.77, phi: 1.38, w: 1.57, h: 1.22 },
    { t: 29, x: 0.0, y: 2.23, z: 1.74, th: 1.95, phi: 1.5, w: 1.87, h: 2.15 },
    { t: 34, x: 0.53, y: 4.82, z: 0.22, th: 1.85, phi: 1.55, w: 2.65, h: 3.35 },
    { t: 37, x: 0.75, y: 4.61, z: 0.02, th: 1.72, phi: 1.43, w: 3.2, h: 4.4 },
    { t: 44, x: 0, y: 1.1, z: 0, th: 1.51, phi: 1.19, w: 5.76, h: 8.56 },
    { t: 52, x: 0, y: 1.54, z: 0, th: 1.43, phi: 1.15, w: 6.1, h: 9.12 }
  ];
  var CAM_KEYS = ['x', 'y', 'z', 'th', 'phi', 'w', 'h'];
  // One continuous move: a cubic Hermite through the keys (C1, so the camera never stops and restarts at a key).
  function camSlope(i, key) {
    if (i <= 0 || i >= CAM.length - 1) return 0;
    var a = CAM[i - 1], b = CAM[i], c = CAM[i + 1], d0 = (b[key] - a[key]) / (b.t - a.t), d1 = (c[key] - b[key]) / (c.t - b.t);
    if (d0 * d1 <= 0) return 0;
    var m = (c[key] - a[key]) / (c.t - a.t), lim = 3 * Math.min(Math.abs(d0), Math.abs(d1));
    return Math.abs(m) > lim ? (m < 0 ? -lim : lim) : m;
  }
  function cameraAt(t) {
    var i = 0;
    while (i < CAM.length - 2 && t >= CAM[i + 1].t) i++;
    var a = CAM[i], b = CAM[i + 1], h = b.t - a.t, u = ramp(t, a.t, b.t), u2 = u * u, u3 = u2 * u, out = {};
    var h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2;
    for (var k = 0; k < CAM_KEYS.length; k++) {
      var key = CAM_KEYS[k];
      out[key] = h00 * a[key] + h10 * h * camSlope(i, key) + h01 * b[key] + h11 * h * camSlope(i + 1, key);
    }
    // a slow breathing sway, smaller under reduced motion
    out.th += soft * 0.012 * Math.sin(t * 0.21);
    return out;
  }
  var STAR = { x: 1.66, y: 6.44, z: -0.58 }, ARRIVE = [11.2, 13.6, 16];
  // Offsets from the branch and pond centres. Keep the envelopes and props together.
  function destinations(tree, pond) {
    return [
      { x: tree.x + 0.68, y: 1.65, z: tree.z + 0.75 },
      { x: pond.x - 0.29, y: 0.48, z: pond.z - 0.14 },
      { x: pond.x + 0.31, y: 0.54, z: pond.z + 0.2 }
    ];
  }
  function letterAt(t, i, to) {
    var at = ARRIVE[i], u = ramp(t, 6 + i * 0.98, at), q = ease(u), loft = Math.sin(Math.PI * u);
    return {
      x: mix(STAR.x, to.x, q) + loft * (i - 1 + 0.37 * Math.sin(7 * u + i)),
      y: mix(STAR.y, to.y, q) + loft * 0.18 * Math.sin(13 * u + i),
      z: mix(STAR.z, to.z, q) + loft * 0.6,
      roll: loft * (0.3 + 0.31 * Math.sin(11 * u + i)),
      size: 0.68 * ease(ramp(u, 0, 0.16)) * (1 - ease(ramp(u, 0.83, 1))),
      flare: ease(ramp(t, at - 0.22, at)) * (1 - ease(ramp(t, at, at + 1.25)))
    };
  }
  function frame(sec, targets) {
    var t = clamp(+sec || 0, 0, DURATION), b = beatAt(t), up = ease(ramp(t, 0, 6)), drift = ease(ramp(t, 6, 10));
    var k = { x: mix(-1.4, 0.72, up) + soft * 0.24 * Math.sin(t * 1.05) - 1.45 * drift,
      y: mix(2.5, 5.72, up) + soft * 0.14 * Math.sin(1.7 * t + 1) - 0.54 * drift,
      z: mix(1.48, 0.0, up) + soft * 0.19 * Math.sin(t * 0.88) };
    targets = targets || destinations({ x: -2.5, z: -1.7 }, { x: 2.3, z: -1.3 });
    return {
      t: t, beat: b.id, caption: b.caption, bars: ease(ramp(t, 0, 2.5)),
      captionAlpha: b.caption ? Math.min(ramp(t, b.t0 + 0.4, b.t0 + 1.55), 1 - ramp(t, b.t1 - 1.42, b.t1 - 0.22)) : 0,
      title: ease(ramp(t, 44, 47.5)), canContinue: t >= DURATION, night: ease(ramp(t, 2, 40)),
      camera: cameraAt(t), kite: k, star: { x: STAR.x, y: STAR.y, z: STAR.z },
      letters: targets.map(function (p, i) { return letterAt(t, i, p); }),
      butterflies: Array.from({ length: 8 }, function (_, i) {
        var u = ramp(t, 35.5 + i * 0.51, 44.5 + i * 0.64), a = 2.4 * i + t * 1.17;
        return { x: (i % 2 ? -1 : 1) * (1.08 + i * 0.31) + 0.51 * Math.cos(a),
          y: 0.8 + 4.8 * u + 0.22 * Math.sin(a * 1.6), z: 2.1 - 1.82 * u + Math.cos(a * 0.43),
          size: ease(ramp(u, 0, 0.19)) * (1 - ease(ramp(u, 0.76, 1))), flap: 0.68 + 0.59 * Math.sin(13 * t + i * 0.9) };
      })
    };
  }

  // One sky draw, using the snow film's watercolour noise and a warmer sunset.
  var NOISE_GLSL = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }' +
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    'float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }';
  function makeSky() {
    var sky = new T.Mesh(new T.SphereGeometry(110, 32, 20), new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vDir; uniform float uTime; uniform float uNight;' + NOISE_GLSL +
        'void main(){ vec3 d=normalize(vDir); float h=d.y; float az=atan(d.x,-d.z);' +
        ' vec2 p=vec2(az*2.1,h*5.1); float wash=fbm(p*0.75+3.7); float y=h+(wash-.5)*.13;' +
        ' vec3 top=mix(vec3(.33,.33,.62),vec3(.10,.12,.31),uNight);' +
        ' vec3 mid=mix(vec3(.86,.55,.69),vec3(.39,.32,.60),uNight);' +
        ' vec3 edge=mix(vec3(1.,.81,.62),vec3(.86,.48,.57),uNight);' +
        ' vec3 low=mix(vec3(.54,.45,.68),vec3(.20,.19,.41),uNight);' +
        ' vec3 col=mix(edge,mid,smoothstep(-.25,.04,y)); col=mix(col,top,smoothstep(-.04,.50,y));' +
        ' col=mix(col,low,1.-smoothstep(-.62,-.23,y)); col*=.935+.13*wash;' +
        // Gouache pinpricks, visible through the gaps between cloud banks.
        ' vec2 q=vec2(az,h)*51.; vec2 c=floor(q); float seed=hash(c);' +
        ' vec2 centre=vec2(hash(c+1.7),hash(c+3.6))*.74+.13;' +
        ' float star=(1.-smoothstep(.012,.096,length(fract(q)-centre)))*step(.77,seed);' +
        ' col+=star*vec3(1.,.91,.73)*(.45+.22*sin(seed*33.+uTime*1.65))*(.45+.55*uNight)*smoothstep(-.45,.035,h);' +
        // Large banks float past the horizon. Noise along the edge leaves a broken, sunlit rim.
        ' p+=vec2(uTime*.011,3.63); float density=fbm(p)+.13*(noise(p*4.1)-.5);' +
        ' float rim=.51+.11*smoothstep(.18,.52,h)-.03*(1.-smoothstep(-.55,-.15,h));' +
        ' float light=clamp(.52+5.8*(density-fbm(p+vec2(-.062,.1))),0.,1.);' +
        ' float mask=smoothstep(rim-.024,rim+.042,density);' +
        ' vec3 grey=mix(vec3(.74,.62,.78),vec3(.40,.36,.59),uNight);' +
        ' vec3 blush=mix(vec3(1.,.88,.75),vec3(.91,.68,.76),uNight);' +
        ' vec3 tint=mix(grey,blush,light)*(.91+.17*wash);' +
        ' tint=mix(tint,vec3(1.,.92,.80),light*(1.-smoothstep(rim,rim+.085,density))*.8);' +
        ' col=mix(col,tint,mask*(.50+.24*light));' +
        // A distant cloud sea, with uneven bands of sunset light below the floating island.
        ' if(h<-.28){ vec2 f=vec2(az*4.6-uTime*.012,h*14.);' +
        '  float bank=fbm(f+vec2(5.3,-2.4))+.12*noise(f*2.8);' +
        '  float sun=smoothstep(.52,.72,bank); float coast=smoothstep(.48,.56,bank);' +
        '  vec3 billow=mix(blush*.89,grey*.80,sun);' +
        '  col=mix(col,billow,.67*coast*(1.-smoothstep(-.62,-.29,h))); }' +
        ' col*=.976+.048*hash(floor(gl_FragCoord.xy*.5)); gl_FragColor=vec4(col,1.); }'
    }));
    sky.name = 'l7cs-sky'; sky.renderOrder = -10; sky.frustumCulled = false;
    H.scene.add(sky); return sky;
  }

  // Fresh toon copies preserve the chapter's warm tint and the original materials on leave.
  function paint() {
    var ramp4 = st.ramp = new T.DataTexture(new Uint8Array([104, 168, 222, 255]), 4, 1, T.LuminanceFormat);
    ramp4.minFilter = ramp4.magFilter = T.NearestFilter; ramp4.generateMipmaps = false; ramp4.needsUpdate = true;
    H.island.traverseVisible(function (o) {
      var m = o.material;
      if (!o.isMesh || o.isSkinnedMesh || !m || !m.isMeshLambertMaterial || m.transparent) return;
      if (!st.toons[m.uuid]) {
        st.toons[m.uuid] = new T.MeshToonMaterial({ color: m.color, map: m.map,
          gradientMap: ramp4, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, side: m.side,
          vertexColors: m.vertexColors, alphaTest: m.alphaTest, depthWrite: m.depthWrite, fog: m.fog });
        if (m.userData.flora) m.userData.flora(st.toons[m.uuid]);
      }
      st.painted.push([o, m]); o.material = st.toons[m.uuid];
    });
  }
  function part(parent, geo, color, x, y, z) {
    var o = new T.Mesh(geo, new T.MeshLambertMaterial({ color: color, side: T.DoubleSide }));
    o.position.set(x, y, z); parent.add(o); return o;
  }
  function halo(parent, color, size) {
    var sp = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: color, transparent: true,
      fog: false, blending: T.AdditiveBlending, depthWrite: false }));
    sp.scale.setScalar(size); parent.add(sp); return sp;
  }
  // Six little tubes swing under a branch. The bloom and folded boat share the island's real pond.
  function landmarks() {
    var p = st.targets[0], i, a;
    part(st.g, new T.BoxGeometry(1.06, 0.045, 0.05), 0x955d48, p.x, p.y, p.z);
    for (i = 0; i < 6; i++) {
      var arm = new T.Group(), h = 0.26 + i * 0.044;
      arm.position.set(p.x + (i - 2.5) * 0.174, p.y, p.z); st.g.add(arm);
      part(arm, new T.CylinderGeometry(0.008, 0.008, 0.17, 4), 0xf0cf8c, 0, -0.085, 0);
      part(arm, new T.CylinderGeometry(0.043, 0.056, h, 7), [0xffbd72, 0xfa9295, 0xa3e4de][i % 3], 0, -0.17 - h / 2, 0);
      st.bells.push(arm);
    }
    p = st.targets[1];
    var leaf = part(st.g, new T.CylinderGeometry(0.29, 0.27, 0.018, 12), 0x45968e, p.x, H.TOP_Y + 0.036, p.z);
    leaf.scale.z = 0.8;
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4;
      var petal = part(st.g, new T.SphereGeometry(1, 7, 5), i % 2 ? 0xf991ac : 0xffd1cd,
        p.x + Math.sin(a) * 0.106, p.y - 0.111, p.z + Math.cos(a) * 0.106);
      petal.scale.set(0.069, 0.05, 0.153); petal.rotation.order = 'YXZ'; petal.rotation.set(-0.55, a, 0);
    }
    part(st.g, new T.SphereGeometry(0.067, 8, 6), 0xffce61, p.x, p.y - 0.066, p.z);
    p = st.targets[2];
    var boat = st.boat = new T.Group(); st.g.add(boat);
    function fold(c, verts) {
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.computeVertexNormals();
      part(boat, g, c, 0, 0, 0);
    }
    [-1, 1].forEach(function (s) {
      fold(s < 0 ? 0xfac694 : 0xfff4d6, [-0.32,0.17,0, -0.15,0,0, 0.15,0,0, -0.32,0.17,0, 0.15,0,0, 0,0.13,0.11*s, 0.15,0,0, 0.32,0.17,0, 0,0.13,0.11*s]);
      fold(0xffdfa9, [-0.17,0.1,0, 0,0.32,0, 0,0.13,0.11*s, 0,0.32,0, 0.17,0.1,0, 0,0.13,0.11*s]);
    });
    boat.position.set(p.x, H.TOP_Y + 0.035, p.z); boat.rotation.y = -0.54;
  }

  // The wings hinge in 3D. Draw a single veined wing and mirror it around each body.
  function paperMap(wing) {
    var canvas = doc.createElement('canvas');
    canvas.width = 128; canvas.height = wing ? 128 : 84;
    var g = canvas.getContext('2d');
    if (wing) {
      g.beginPath(); g.moveTo(2,70); g.bezierCurveTo(22,12,116,-12,120,20);
      g.bezierCurveTo(123,57,89,70,84,74); g.bezierCurveTo(101,126,35,147,2,80);
      g.closePath(); g.fillStyle = '#fff7ce'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#62384a'; g.stroke();
      for (var j = 0; j < 4; j++) {
        g.beginPath(); g.moveTo(4,74); g.lineTo([91,109,79,75][j], [10,39,70,107][j]);
        g.lineWidth = 2; g.strokeStyle = '#bb6557'; g.stroke();
        g.beginPath(); g.arc(99 - j * 8,21 + j * 8,4,0,Math.PI*2); g.fillStyle = '#ffffff'; g.fill();
      }
    } else {
      g.fillStyle = '#ffedbf'; g.fillRect(1, 1, 126, 82);
      g.lineWidth = 3; g.strokeStyle = '#ba774b'; g.strokeRect(2, 2, 124, 80);
      g.beginPath(); g.moveTo(2,82); g.lineTo(64,28); g.lineTo(126,82); g.stroke();
      g.beginPath(); g.moveTo(2,2); g.lineTo(64,54); g.lineTo(126,2); g.closePath();
      g.fillStyle = '#fff7e9'; g.fill(); g.stroke();
      g.beginPath(); g.arc(64,50,11,0,2*Math.PI); g.fillStyle = '#d9615e'; g.fill();
      g.beginPath(); g.arc(64,50,6,0,2*Math.PI); g.strokeStyle = '#ffd88b'; g.lineWidth = 2; g.stroke();
    }
    var tex = new T.CanvasTexture(canvas); st.textures.push(tex); return tex;
  }
  function makeActors() {
    landmarks();
    var paper = paperMap(false), wing = paperMap(true), geo = new T.PlaneGeometry(1, 1);
    st.targets.forEach(function (p, i) {
      var letter = new T.Mesh(new T.PlaneGeometry(1, 0.66), new T.MeshBasicMaterial({ map: paper, side: T.DoubleSide }));
      letter.name = 'l7cs-letter-' + i; st.g.add(letter);
      var light = halo(st.g, [0xffb957, 0xff99b2, 0xffc979][i], 1.7);
      light.position.set(p.x, p.y, p.z + 0.09);
      st.letters.push({ mesh: letter, light: light, glow: halo(letter, 0xffcf7a, 2.6) });
    });
    st.startLight = halo(st.g, 0xffd384, 2.8);
    for (var i = 0; i < 8; i++) {
      var b = new T.Group(), hinges = [];
      b.name = 'l7cs-butterfly-' + i; st.g.add(b);
      var mat = new T.MeshBasicMaterial({ map: wing, color: [0xffa54e, 0xff8179, 0xffd974, 0xc8baff][i % 4],
        transparent: true, side: T.DoubleSide, alphaTest: 0.04, depthWrite: false });
      [-1, 1].forEach(function (sign) {
        var pivot = new T.Group(), side = new T.Mesh(geo, mat);
        side.scale.x = sign; side.position.x = 0.5 * sign;
        pivot.add(side); b.add(pivot); hinges.push(pivot);
      });
      st.butterflies.push({ root: b, hinges: hinges });
    }
    // One pooled draw for the lights climbing the string and the three responses.
    var points = new T.BufferGeometry();
    points.setAttribute('position', new T.BufferAttribute(new Float32Array(48 * 3), 3));
    st.sparks = new T.Points(points, new T.PointsMaterial({ size: 0.145, map: H.glowTex,
      color: 0xffdb91, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    st.sparks.frustumCulled = false; st.g.add(st.sparks);
  }

  // The stage borrows no gameplay materials after exit. Only the shared glow map survives.
  function hide(o) { if (o && o.visible) { o.visible = false; st.hidden.push(o); } }
  function enterStage() {
    if (st) return true;
    if (!H || !root.SpringChapter || !root.SpringChapter.stage) return false;
    var cam = H.camera, view = cam.view;
    st = { g: new T.Group(), targets: destinations(H.TREE, H.POND), hidden: [], painted: [], toons: {}, textures: [],
      letters: [], butterflies: [], bells: [], lights: [], v: new T.Vector3(), k: new T.Vector3(), s: new T.Vector3(),
      pos: cam.position.clone(), rotation: cam.quaternion.clone(), zoom: cam.zoom,
      view: view && view.enabled ? Object.assign({}, view) : null, fog: H.scene.fog && H.scene.fog.color.clone() };
    st.set = root.SpringChapter.stage(true);
    if (!st.set || !st.set.pose) { exitStage(); return false; }
    st.g.name = 'l7cs-stage'; H.island.add(st.g);
    H.scene.children.forEach(function (o) {
      var ud = o.userData;
      if (o.isHemisphereLight || o.isDirectionalLight) {
        st.lights.push({ object: o, color: o.color.clone(), ground: o.groundColor && o.groundColor.clone(), intensity: o.intensity });
      } else if (o.isPoints || o.isSprite ||
          (o.isMesh && o.geometry.parameters && o.geometry.parameters.radius === 120) ||
          (o.isGroup && ud && typeof ud.sp === 'number' && typeof ud.r === 'number')) hide(o);
    });
    if (root.GardenClip) hide(root.GardenClip.boat);
    st.sky = makeSky();
    makeActors(); paint(); doc.body.classList.add('l7cs-on');
    return true;
  }
  function exitStage() {
    if (!st) return;
    var cam = H.camera, v = st.view, discard = new Set(st.textures);
    st.painted.forEach(function (pair) { pair[0].material = pair[1]; });
    Object.keys(st.toons).forEach(function (key) { discard.add(st.toons[key]); });
    if (st.ramp) discard.add(st.ramp);
    [st.sky, st.g].forEach(function (o) {
      if (!o) return;
      if (o.parent) o.parent.remove(o);
      o.traverse(function (child) {
        if (child.geometry && !child.isSprite) discard.add(child.geometry);
        if (child.material) discard.add(child.material);
      });
    });
    discard.forEach(function (r) { r.dispose(); });
    st.hidden.forEach(function (o) { o.visible = true; });
    st.lights.forEach(function (s) {
      s.object.color.copy(s.color); s.object.intensity = s.intensity;
      if (s.ground) s.object.groundColor.copy(s.ground);
    });
    if (st.fog) H.scene.fog.color.copy(st.fog);
    cam.position.copy(st.pos); cam.quaternion.copy(st.rotation); cam.zoom = st.zoom;
    if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    st = null;
    doc.body.classList.remove('l7cs-on');
    root.SpringChapter.stage(false);
  }
  function pose(f) {
    var cam = H.camera, c = f.camera, t = f.t, aim = st.v, halfH = Math.tan(cam.fov * Math.PI / 360);
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    if (cam.zoom !== 1) { cam.zoom = 1; cam.updateProjectionMatrix(); }
    var r = Math.max(c.w / cam.aspect, c.h) / halfH;
    // Compute both ends in island space so the orbit rides the island's bob and roll.
    aim.set(c.x, c.y, c.z);
    cam.position.set(r * Math.sin(c.phi) * Math.cos(c.th), r * Math.cos(c.phi), r * Math.sin(c.phi) * Math.sin(c.th)).add(aim);
    H.island.localToWorld(cam.position); H.island.localToWorld(aim);
    cam.lookAt(aim); cam.updateMatrixWorld();
    st.sky.position.copy(cam.position);
    st.sky.material.uniforms.uTime.value = t;
    st.sky.material.uniforms.uNight.value = f.night;
    var tint = st.tint || (st.tint = new T.Color());
    if (st.fog) H.scene.fog.color.setHex(0xeaaeb4).lerp(tint.setHex(0x77619b), f.night);
    st.lights.forEach(function (s) {
      var light = s.object;
      if (s.ground) {
        light.color.setHex(0xffd9e8).lerp(tint.setHex(0xe1dcff), f.night);
        light.groundColor.setHex(0x916397).lerp(tint.setHex(0x644d92), f.night);
        light.intensity = 0.85;
      } else {
        light.color.setHex(0xffce91).lerp(tint.setHex(0xffb69a), f.night);
        light.intensity = 0.61;
      }
    });
    (root.__bf && root.__bf.butterflies || []).forEach(function (b) { hide(b.g); });
    st.k.copy(f.kite); st.s.copy(f.star);
    st.set.pose(t, st.k, st.s);
    st.startLight.position.copy(st.s);
    st.startLight.material.opacity = 0.04 + 0.35 * Math.exp(-Math.pow((t - 6) / 0.68, 2));
    st.boat.rotation.z = Math.sin(t * 1.65) * 0.06 * soft;
    st.bells.forEach(function (o, i) { o.rotation.z = Math.sin(2.5 * t + i * 0.45) * (0.08 + f.letters[0].flare * 0.18) * soft; });
    var pos = st.sparks.geometry.attributes.position;
    f.letters.forEach(function (p, i) {
      var l = st.letters[i], at = st.targets[i];
      l.mesh.visible = p.size > 0.001; l.mesh.position.copy(p); l.mesh.scale.setScalar(p.size);
      l.mesh.quaternion.copy(cam.quaternion); l.mesh.rotateZ(p.roll); l.mesh.rotateY(0.28 * Math.sin(t * 3 + i));
      l.glow.material.opacity = 0.39; l.light.material.opacity = 0.17 + p.flare * 0.77;
      for (var j = 0; j < 10; j++) {
        var u = ramp(t, ARRIVE[i] - 0.1, ARRIVE[i] + 1.48), a = 2.4 * j, rad = u * (0.45 + (j % 3) * 0.21);
        pos.setXYZ(i * 10 + j, at.x + Math.cos(a) * rad, u > 0 && u < 1 ? at.y + 0.95 * u - 0.4 * u * u : -120, at.z + Math.sin(a) * rad);
      }
    });
    var reel = st.set.reel.position;
    for (var i = 0; i < 18; i++) {
      var u = (i / 18 + t * 0.17) % 1, wrap = Math.sin(Math.PI * u), a = i + t * 2.5;
      pos.setXYZ(30 + i, mix(reel.x, f.kite.x, u) + 0.15 * Math.cos(a) * wrap,
        mix(reel.y, f.kite.y, u) - 0.28 * wrap, mix(reel.z, f.kite.z, u) + 0.11 * Math.sin(a) * wrap);
    }
    pos.needsUpdate = true;
    f.butterflies.forEach(function (p, i) {
      var b = st.butterflies[i];
      b.root.visible = p.size > 0.001; b.root.position.copy(p); b.root.scale.setScalar(p.size * (0.23 + 0.04 * (i % 3)));
      b.root.quaternion.copy(cam.quaternion); b.root.rotateZ(0.29 * Math.sin(i + t * 2.3));
      b.hinges[0].rotation.y = p.flap; b.hinges[1].rotation.y = -p.flap;
    });
  }
  /* ------------------------------- DOM ------------------------------- */
  var CSS = [
    '#l7cs{position:fixed;top:0;left:0;right:0;bottom:0;z-index:60;overflow:hidden;color:#fff;touch-action:none;',
    '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
    '#l7cs.hidden{display:none}',
    // A low-opacity wash in the rose and violet of the island at dusk.
    '#l7csVeil{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;',
    'background:linear-gradient(180deg,#563f85 0%,#ce809d 55%,#d2a082 100%)}',
    // The same paper grain and uneven edge as the snow film.
    '#l7csPaper{position:fixed;top:0;left:0;right:0;bottom:0;z-index:59;pointer-events:none;opacity:.68;mix-blend-mode:multiply;background-size:240px 240px}',
    '#l7csEdge{position:fixed;top:0;left:0;right:0;bottom:0;z-index:59;pointer-events:none;mix-blend-mode:multiply;',
    'background:radial-gradient(ellipse at 50% 44%,rgba(150,160,200,0) 52%,rgba(72,50,106,.39) 100%);box-shadow:inset 0 0 80px rgba(74,43,89,.28)}',
    '.l7cs-bar{position:absolute;left:0;right:0;height:7%;background:#18172f;pointer-events:none}',
    '#l7csTop{top:0;transform-origin:50% 0}#l7csBottom{bottom:0;transform-origin:50% 100%}',
    '#l7csCaption{position:absolute;left:5%;right:5%;bottom:14.5%;text-align:center;font-size:17px;line-height:1.7;letter-spacing:1.5px;white-space:nowrap;',
    'padding:14px 0 12px;color:#fffdf6;text-shadow:0 1px 2px rgba(16,20,48,.9),0 0 10px rgba(24,30,70,.8);pointer-events:none;',
    'background:radial-gradient(ellipse at 50% 50%,rgba(20,26,60,.5) 0%,rgba(20,26,60,.3) 45%,rgba(20,26,60,0) 72%)}',
    '#l7csSkip{position:absolute;top:12px;top:calc(12px + env(safe-area-inset-top));right:12px;right:calc(12px + env(safe-area-inset-right));',
    'min-width:64px;min-height:44px;padding:0 16px;border-radius:22px;font:inherit;font-size:14px;letter-spacing:3px;color:#fffaf0;cursor:pointer;',
    'background:rgba(62,74,124,.34);border:1px solid rgba(255,238,214,.5);box-shadow:0 4px 18px rgba(16,20,48,.3);',
    '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '#l7csSkip:active{background:rgba(100,112,164,.46)}',
    // Everything but the canvas and the cutscene steps aside, so the island reads as a film frame.
    'body.l7cs-on>:not(canvas):not(#l7cs):not(.l7cs-paint):not(#webglLostBanner){visibility:hidden!important}',
    '.l7cs-paint.hidden{display:none}',
    '#l7csEnd{position:absolute;left:0;right:0;top:17%;text-align:center;pointer-events:none}',
    '#l7csTitle{font-family:"Songti SC","Noto Serif CJK SC","Source Han Serif SC",STSong,serif;font-size:32px;font-weight:600;letter-spacing:8px;text-indent:8px;',
    'text-shadow:0 1px 3px rgba(16,20,48,.85),0 0 22px rgba(255,214,150,.6),0 2px 12px rgba(24,30,70,.7)}',
    '#l7csRule{width:132px;height:1px;margin:16px auto 0;background:linear-gradient(90deg,transparent,rgba(255,236,196,.9),transparent)}',
    '#l7csSub{margin-top:14px;font-size:17px;letter-spacing:14px;text-indent:14px;opacity:.96;text-shadow:0 1px 2px rgba(16,20,48,.85),0 1px 10px rgba(24,30,70,.7)}',
    '#l7csGo{position:absolute;left:50%;bottom:10%;transform:translateX(-50%);min-width:168px;min-height:44px;padding:0 26px;border-radius:24px;font:inherit;font-size:15px;letter-spacing:5px;color:#fffaf0;',
    'cursor:pointer;pointer-events:auto;background:rgba(48,58,108,.58);border:1px solid rgba(255,236,196,.66);text-shadow:0 1px 2px rgba(16,20,48,.8);',
    '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:l7csPulse 2.4s ease-in-out infinite}',
    '#l7csGo.hidden,#l7csSkip.hidden{display:none}',
    '@keyframes l7csPulse{0%,100%{opacity:.62}50%{opacity:1}}',
    '#l7csClock{position:absolute;left:12px;left:calc(12px + env(safe-area-inset-left));bottom:10px;bottom:calc(10px + env(safe-area-inset-bottom));',
    'font-size:11px;letter-spacing:1px;opacity:.55;pointer-events:none;font-variant-numeric:tabular-nums}',
    '#l7csClock.hidden{display:none}',
    '@media (orientation:landscape) and (max-height:480px){#l7csCaption{bottom:13%;font-size:14px}#l7csTitle{font-size:24px}',
    '#l7csEnd{top:12%}#l7csRule{margin-top:8px}#l7csSub{margin-top:8px;font-size:14px}#l7csGo{bottom:11%;left:auto;right:5%;transform:none}.l7cs-bar{height:9%}}',
    '@media (orientation:portrait) and (max-width:370px){#l7csTitle{font-size:29px;letter-spacing:7px;text-indent:7px}#l7csSub{margin-top:10px;font-size:16px}}',
    '@media (min-aspect-ratio: 3/2){#l7csEnd{top:37%;right:55%}}',
    '#l7cs button:focus-visible{outline:2px solid #ffda99;outline-offset:3px}',
    '@media (prefers-reduced-motion:reduce){#l7csGo{animation:none}}'
  ].join('');

  // Procedural paper (cold-pressed "tooth": fine speckle, fibres, faint brush streaks); drawn once, tiled by CSS.
  function paperTexture() {
    try {
      var c = doc.createElement('canvas'), S = 240, g, i, seed = 71;
      var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      c.width = c.height = S; g = c.getContext('2d');
      g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, S, S);
      for (i = 0; i < 2600; i++) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '90,98,130,' : '255,255,255,') + (0.05 + 0.1 * rnd()).toFixed(3) + ')'; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
      for (i = 0; i < 26; i++) {
        var x = rnd() * S, y = rnd() * S, a = rnd() * 6.283, l = 8 + rnd() * 22;
        g.strokeStyle = 'rgba(98,104,138,' + (0.06 + 0.08 * rnd()).toFixed(3) + ')'; g.lineWidth = 0.6 + rnd() * 0.5;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5 - 3, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      for (i = 0; i < 9; i++) { g.fillStyle = 'rgba(104,110,144,' + (0.012 + 0.016 * rnd()).toFixed(3) + ')'; g.fillRect(0, rnd() * S, S, 5 + rnd() * 16); }
      el.Paper.style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
    } catch (e) { el.Paper.style.display = 'none'; }
  }
  function stop(e) { if (e) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } }
  function build() {
    if (el || !doc || !doc.body) return;
    var placeholder = doc.querySelector('#l7csPaper[data-lazy-placeholder]');
    if (placeholder) placeholder.remove();
    var style = doc.createElement('style'); style.id = 'l7csStyle'; style.textContent = CSS;
    doc.head.appendChild(style);
    var box = doc.createElement('div'); box.id = 'l7cs'; box.className = 'hidden';
    box.setAttribute('aria-modal', 'true'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', TITLE);
    box.innerHTML = '<div id="l7csVeil"></div>' +
      '<div id="l7csTop" class="l7cs-bar"></div><div id="l7csBottom" class="l7cs-bar"></div>' +
      '<div id="l7csCaption"></div>' +
      '<div id="l7csEnd"><div id="l7csTitle">' + TITLE + '</div><div id="l7csRule"></div><div id="l7csSub">' + SUBTITLE + '</div></div>' +
      '<button id="l7csGo" class="hidden" type="button">' + CONTINUE + '</button>' +
      '<button id="l7csSkip" type="button" aria-label="跳过过场动画">' + SKIP + '</button>' +
      '<div id="l7csClock"></div>';
    doc.body.appendChild(box);
    el = { box: box };
    var layers = ['Edge', 'Paper'];
    for (var p = 0; p < layers.length; p++) { var layer = doc.createElement('div'); layer.id = 'l7cs' + layers[p]; layer.className = 'l7cs-paint hidden'; doc.body.insertBefore(layer, box); el[layers[p]] = layer; }
    var ids = ['Veil', 'Top', 'Bottom', 'Caption', 'End', 'Go', 'Skip', 'Clock'];
    for (var i = 0; i < ids.length; i++) el[ids[i]] = doc.getElementById('l7cs' + ids[i]);

    var showClock = query('csclock') === '1';
    if (!showClock) el.Clock.className = 'hidden';
    // The box is an input shield: nothing underneath is tappable while the cutscene is up.
    var kinds = ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'wheel'];
    for (i = 0; i < kinds.length; i++) box.addEventListener(kinds[i], function (e) { e.stopPropagation(); });
    box.addEventListener('click', function (e) { stop(e); proceed(); });
    el.Skip.addEventListener('click', function (e) { stop(e); skip(); });
    el.Go.addEventListener('click', function (e) { stop(e); proceed(); });

  }
  function preparePaper() {
    build();
    if (el && !el.Paper.style.backgroundImage && el.Paper.style.display !== 'none') paperTexture();
    return !!el;
  }
  function toggle(node, on) {
    if (node.classList.contains('hidden') === on) node.classList.toggle('hidden', !on);
    if (node.tagName === 'BUTTON') node.disabled = !on;
  }
  function draw() {
    var t = time();
    if (!el) return;
    var open = busy();
    toggle(el.box, open); toggle(el.Paper, open); toggle(el.Edge, open);
    if (!open) return;
    var f = frame(t, st.targets);
    pose(f);
    el.Veil.style.opacity = '0.046';
    el.Top.style.transform = el.Bottom.style.transform = 'scaleY(' + f.bars.toFixed(3) + ')';
    if (el.Caption.textContent !== f.caption) el.Caption.textContent = f.caption;
    el.Caption.style.opacity = f.captionAlpha.toFixed(3);
    el.End.style.opacity = f.title.toFixed(3);
    el.End.style.transform = 'translateY(' + ((1 - f.title) * 10 * soft).toFixed(1) + 'px)';
    toggle(el.Go, f.canContinue); toggle(el.Skip, !f.canContinue);
    if (el.Clock.className !== 'hidden') el.Clock.textContent = t.toFixed(1) + ' / 52 · ' + f.beat;
  }

  // The wall clock runs only while playing in a visible, drawable document.
  // Separate elapsed viewing time excludes jumps made by seek() or skip().
  function busy() { return state === 'playing' || state === 'paused' || state === 'ended'; }
  function reach() { state = 'ended'; base = DURATION; endedAt = clock(); }
  function time() {
    if (state === 'playing') {
      var now = clock(), dt = clamp((now - anchor) / 1000, 0, DURATION - base);
      anchor = now; base += dt; watched = Math.min(DURATION, watched + dt);
      if (base >= DURATION) reach();
    }
    return base;
  }
  function music(op) {
    var s = root.__l7Score;
    try { return !!(s && s[op] && s[op]()); } catch (e) { return false; }
  }
  function play(o) {
    if (busy()) return false;
    opts = o || {};
    muted = opts.muted !== undefined ? !!opts.muted : query('mute') === '1';
    suspended = skipped = false; watched = 0;
    if (doc) {
      try {
        preparePaper();
        if (!enterStage()) { opts = {}; return false; }
      } catch (e) { exitStage(); opts = {}; return false; }
    }
    base = clamp(+opts.from || 0, 0, DURATION); anchor = clock(); state = 'playing';
    try { draw(); } catch (e) { close(); return false; }
    scored = !muted && music('start');
    checkVisibility();
    return true;
  }
  function seek(t) {
    var wasClosed = !busy();
    if (wasClosed && !play({ muted: true })) return false;
    time();
    var wasPaused = wasClosed || state === 'paused';
    base = clamp(+t || 0, 0, DURATION); anchor = clock(); skipped = false;
    if (base >= DURATION) reach(); else state = wasPaused ? 'paused' : 'playing';
    if (scored) music('sync');
    draw();
    return clamp(+t || 0, 0, DURATION);
  }
  function skip() {
    time();
    if ((doc && (doc.hidden || root.__gardenContextLost)) || (state !== 'playing' && state !== 'paused')) return false;
    skipped = true; suspended = false; reach();
    if (scored) music('settle');
    draw(); return true;
  }
  function pause() {
    time();
    if (state !== 'playing') return false;
    state = 'paused'; draw(); return true;
  }
  function resume() {
    if (state !== 'paused' || (doc && (doc.hidden || root.__gardenContextLost))) return false;
    anchor = clock(); state = 'playing'; suspended = false; return true;
  }
  function checkVisibility() {
    if (!doc || !busy()) return;
    if (doc.hidden || root.__gardenContextLost) {
      if (state === 'playing') suspended = pause();
    } else if (suspended) resume();
  }
  function close() {
    if (!busy()) return false;
    time(); state = 'closed'; opts = {}; suspended = false;
    if (scored) { scored = false; music('stop'); }
    exitStage(); draw(); return true;
  }
  function proceed(force) {
    time();
    if (state !== 'ended' || (doc && (doc.hidden || root.__gardenContextLost))) return false;
    if (!force && clock() - endedAt < CONTINUE_GUARD_MS) return false;
    var cb = opts.onContinue, result = { watchedSec: watched, durationSec: DURATION, skipped: skipped };
    close();
    if (typeof cb === 'function') cb(result);
    return true;
  }
  function stage() {
    return { staged: !!st, sky: !!(st && st.sky), set: !!(st && st.set), reduced: soft < 1,
      toon: st ? st.painted.length : 0, letters: st ? st.letters.length : 0,
      kittens: st ? st.set.cats.length : 0, butterflies: st ? st.butterflies.length : 0 };
  }
  function probe() {
    if (!st) return null;
    function xyz(v) { return v.toArray().map(function (n) { return +n.toFixed(4); }); }
    return { camera: xyz(H.island.worldToLocal(H.camera.position.clone())), kite: xyz(st.k), star: xyz(st.s),
      letters: st.letters.map(function (l) { return xyz(l.mesh.position); }),
      cats: st.set.cats.map(function (c) { return xyz(c.root.position); }),
      butterflies: st.butterflies.map(function (b) { return xyz(b.root.position); }) };
  }
  var api = {
    play: play, seek: seek, skip: skip, close: close, time: time, proceed: proceed, pause: pause, resume: resume,
    duration: function () { return DURATION; }, playing: function () { time(); return state === 'playing'; },
    finished: function () { return time() >= DURATION; }, state: function () { time(); return state; },
    ready: function () { return !doc || !!H; }, busy: busy, staged: function () { return !!st; },
    stage: stage, probe: probe, preparePaper: preparePaper,
    beat: function () { return beatAt(time()).id; },
    beats: function () { return BEATS.map(function (b) { return Object.assign({}, b); }); },
    frame: function (t) { return frame(t === undefined ? time() : t); },
    camera: function (t) { return cameraAt(clamp(+t || 0, 0, DURATION)); },
    text: function () { return { title: TITLE, subtitle: SUBTITLE, cont: CONTINUE, skip: SKIP }; },
    muted: function () { return muted; }, scored: function () { return scored; },
    enabled: function () { return enabled; }, setEnabled: function (v) { enabled = !!v; return enabled; },
    _setClock: function (fn) { clock = fn; }
  };
  root.__l7Cutscene = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  function preview() {
    if (query('cutscene') !== 'l7') return;
    if (muted) { play({ source: 'preview', muted: true }); return; }
    var kinds = ['pointerdown', 'touchstart', 'keydown'];
    function first(e) {
      kinds.forEach(function (kind) { doc.removeEventListener(kind, first, true); });
      if (state === 'idle') { stop(e); play({ source: 'preview' }); }
    }
    kinds.forEach(function (kind) { doc.addEventListener(kind, first, true); });
  }
  // The lazy wrapper captures this pair and chains tick behind the active chapter.
  var GP = root.GardenPlay;
  if (GP && doc) {
    var gpInit = GP.init, gpUpdate = GP.update;
    GP.init = function (hooks) {
      gpInit.apply(GP, arguments); H = hooks; T = H.THREE;
      doc.addEventListener('visibilitychange', checkVisibility);
      var canvas = root.__l3Render && root.__l3Render.domElement;
      if (canvas) {
        canvas.addEventListener('webglcontextlost', checkVisibility);
        canvas.addEventListener('webglcontextrestored', checkVisibility);
      }
      preview();
    };
    GP.update = function () { gpUpdate.apply(GP, arguments); if (st) draw(); };
  }
})(typeof window !== 'undefined' ? window : globalThis);

  } finally {
    if (__gp) {
      window.__l7CsHooks = { init: __gp.init, tick: __gp.update };
      __gp.init = __si; __gp.update = __su;
    }
  }
})();
