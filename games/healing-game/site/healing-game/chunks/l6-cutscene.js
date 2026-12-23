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

/* l6-cutscene-music.js: 「雪窗归途」, the original score for the level-6 clear cutscene 「雪灯归林」.
 * A slow snowy-night waltz in Ab major, 3/4, one beat = 0.5 s (120 bpm, felt in one: a bar is 1.5 s), so the film is
 * 34 bars (51 s, the last a held chord under the end of the picture). The film's cues sit on this grid (l6-cutscene.js):
 * each snow lantern lights on a barline (10.5, 12 ... 18 s: bars 7-12), the kittens set off on barlines (21-25.5 s,
 * bars 14-17) and arrive on beats (24, 26, 28, 30 s), the window starts to swell on a beat (22 s), the title on a
 * barline (43.5 s, bar 29). The 80 bpm grid of the picture is the same clock: one bar here = two of its beats.
 * In the manner of a hand-drawn film score: a felt-piano tune over a gentle waltz left hand and warm sustained
 * strings, and the celesta for the falling snow, the lanterns, the kittens coming home and the window. No samples and
 * no quoted melody; every note was written for this scene, and it shares no phrase with the level-1..5 scores (the
 * unit test checks).
 * Form: 0-10.5 s snow (low strings, a few piano notes, single snowflake bells), 10.5-21 s the lanterns (A: the tune
 * over the waltz, one celesta bell per lantern on its barline), 21-31.5 s the cabin (A': the tune climbs, strings swell
 * with the window, a bell for each kitten home), 31.5-43.5 s the whole island (B: the tune in octaves over flowing
 * eighths, top note F6 at 39 s, then the dominant), 43.5 s on the title (the first bar as an echo, IV with its major
 * seventh, home on a held Ab).
 * Sparkle voice: the level-3 score's celesta() (window.__l3Score.celesta), reused as is; without it the game's music
 * box. The harp is not used in this score at all.
 * Same engine and playing rules as l5-cutscene-music.js (kept separate so that file stays byte-identical): music-lush
 * voices through a registered GardenAudio track, so the music switch, the volume slider and the bus/reverb apply
 * unchanged, and the level's own track (雪灯摇篮) is handed back on stop().
 * Plain ES5. Exposes window.__l6Score. Never touches a save. */
(function (window) {
  'use strict';
  var GA = window.GardenAudio, K = GA && GA.kit, M = window.__music2, V = M && M.voices;
  if (!K || !V || !V.felt || !V.padTone || !M.register) return;

  var BEAT = 0.5, STEPS = 6, SD = BEAT / 2, BAR = 3 * BEAT, BARS = 34, TOTAL = BARS * STEPS, FILM = 50;
  var LANTERN_AT = 7 * BAR, CABIN_AT = 14 * BAR, ISLAND_AT = 21 * BAR, SETTLE_AT = 29 * BAR;
  var NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // "Ab4", "F#5", "C5"
  function midi(n) {
    var acc = n.charAt(1) === '#' ? 1 : n.charAt(1) === 'b' ? -1 : 0, oct = +n.charAt(acc ? 2 : 1);
    return 12 * (oct + 1) + NAMES[n.charAt(0)] + acc;
  }
  // "Eb5:3 F5:1" -> [[step, midi, steps]] in eighths, "-" is a rest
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
  // kind: p = falling snow (strings, a bare left hand), w = waltz left hand (bass, chord, chord), f = flowing eighths, c = coda
  var SCORE = [];
  function bar(kind, dyn, bass, chord, mel, strings, double) {
    SCORE.push({ kind: kind, dyn: dyn, bass: midi(bass), chord: notes(chord), mel: line(mel), strings: strings || 0, double: !!double, roll: false });
  }
  // 0-10.5 s: snow falls on the island. Low strings; the piano tries a few notes between the snowflakes.
  bar('p', 0.7, 'Ab2', 'Eb3 Ab3 C4', '', 0.036);
  bar('p', 0.72, 'Db2', 'F3 Ab3 Db4', '-:2 Eb5:2 F5:2', 0.038);
  bar('p', 0.74, 'Ab2', 'Eb3 Ab3 C4', 'Eb5:6', 0.04);
  bar('p', 0.76, 'F2', 'F3 Ab3 C4', '-:2 Ab4:2 C5:2', 0.04);
  bar('p', 0.78, 'Db2', 'F3 Ab3 Db4', 'Db5:4 C5:2', 0.042);
  bar('p', 0.8, 'Eb2', 'G3 Bb3 Eb4', 'Bb4:6', 0.044);
  bar('p', 0.8, 'Eb2', 'G3 Bb3 Db4', '', 0.044);
  // 10.5-21 s: the lanterns light, one on every barline. A: the tune leaps up and walks home down the scale.
  bar('w', 0.88, 'Ab2', 'Eb3 Ab3 C4', 'Eb5:3 F5:1 Ab5:2', 0.03);
  bar('w', 0.9, 'F2', 'F3 Ab3 C4', 'C6:4 Bb5:1 Ab5:1', 0.032);
  bar('w', 0.9, 'Db2', 'F3 Ab3 Db4', 'F5:3 Eb5:1 Db5:2', 0.034);
  bar('w', 0.92, 'Eb2', 'G3 Bb3 Eb4', 'Eb5:4 -:2', 0.036);
  bar('w', 0.93, 'C2', 'G3 C4 Eb4', 'Eb5:3 F5:1 G5:2', 0.038);
  bar('w', 0.94, 'Db2', 'F3 Ab3 Db4', 'F5:2 Ab5:2 Db6:2', 0.04);
  bar('w', 0.96, 'Eb2', 'G3 Bb3 Db4', 'Bb5:4 Ab5:1 G5:1', 0.042);
  // 21-31.5 s: the cabin. A': the tune climbs higher as the kittens come home; the strings swell with the window.
  bar('w', 0.98, 'Ab2', 'Eb3 Ab3 C4', 'Eb5:3 F5:1 Ab5:2', 0.044);
  bar('w', 1.0, 'F2', 'F3 Ab3 C4', 'C6:4 Bb5:1 Ab5:1', 0.048);
  bar('w', 1.02, 'Db2', 'F3 Ab3 Db4', 'Db6:3 C6:1 Bb5:2', 0.052);
  bar('w', 1.03, 'C2', 'Eb3 Ab3 C4', 'Ab5:4 -:2', 0.056);
  bar('w', 1.04, 'Bb1', 'F3 Bb3 Db4', 'Db5:3 Eb5:1 F5:2', 0.06);
  bar('w', 1.05, 'Eb2', 'G3 Bb3 Eb4', 'Bb5:2 Ab5:2 G5:2', 0.06);
  bar('w', 1.06, 'Ab2', 'Eb3 Ab3 C4', 'Ab5:6', 0.06);
  // 31.5-43.5 s: the whole island asleep in the snow. B: the tune in octaves over flowing eighths, the top note at 39 s.
  bar('f', 1.08, 'Db2', 'F3 Ab3 Db4', 'Ab5:2 Db6:2 C6:2', 0.062, true);
  bar('f', 1.09, 'Eb2', 'G3 Bb3 Eb4', 'Bb5:4 G5:2', 0.064, true);
  bar('f', 1.1, 'C2', 'G3 C4 Eb4', 'C6:3 Bb5:1 Ab5:2', 0.066, true);
  bar('f', 1.11, 'F2', 'F3 Ab3 C4', 'Ab5:4 F5:2', 0.066, true);
  bar('f', 1.14, 'Db2', 'F3 Ab3 Db4', 'Db6:2 Eb6:2 F6:2', 0.07, true);
  bar('f', 1.12, 'Eb2', 'Ab3 C4 Eb4', 'Eb6:2 C6:2 Ab5:2', 0.068, true);
  bar('f', 1.0, 'Eb2', 'G3 Bb3 Db4', 'Bb5:3 Ab5:1 G5:2', 0.058);
  bar('f', 0.9, 'Eb2', 'G3 Bb3 Db4', 'Eb5:6', 0.05);
  // 43.5 s on: the title. The tune's first bar as an echo, IV with C on top (its major seventh), then home on Ab.
  bar('c', 0.62, 'Ab2', 'Eb3 Ab3 C4', 'Eb5:3 F5:1 Ab5:2', 0.044);
  bar('c', 0.58, 'Db2', 'F3 Ab3 Db4', 'C6:4 Bb5:2', 0.04);
  bar('c', 0.54, 'Ab2', 'Eb3 Ab3 C4', 'Ab5:6', 0.036);
  bar('c', 0.5, 'Db2', 'F3 Ab3 C4', '', 0.032);
  bar('c', 0.46, 'Ab2', 'Eb3 Ab3 C4', 'Ab4:6', 0.03);

  /* Celesta notes on the film clock, each one a thing the picture shows (the unit test compares them with
   * l6-cutscene.js): six snowflake bells while the snow settles in, one bell per lantern on its barline (Ab pentatonic,
   * low to high along the path), a soft roll when the window starts to swell, one bell for each kitten arriving home,
   * and one last note under the title. All on the eighth-note grid (rolls start on a beat, 0.12 s apart). */
  var LANTERN_T = 10.5, LANTERN_STEP = 1.5, LANT_PITCH = [80, 82, 84, 87, 89, 92];
  var SNOW = [[1.5, 92], [3.25, 87], [4.5, 89], [6.25, 84], [7.5, 87], [9.25, 80]];
  var ARRIVE = [24, 26, 28, 30], HOME_PITCH = [84, 87, 89, 92], WINDOW_T = 22, WINDOW_ROLL = [80, 84, 87, 92], SPARKS = [];
  (function () {
    var i;
    function ring(at, c, m, v, kind) { SPARKS.push({ at: +at.toFixed(3), c: c, m: m, v: v, kind: kind }); }
    for (i = 0; i < SNOW.length; i++) ring(SNOW[i][0], i, SNOW[i][1], 0.028, 'snow');
    for (i = 0; i < 6; i++) ring(LANTERN_T + i * LANTERN_STEP, i, LANT_PITCH[i], 0.06, 'lantern');
    for (i = 0; i < WINDOW_ROLL.length; i++) ring(WINDOW_T + i * 0.12, i, WINDOW_ROLL[i], 0.036 - i * 0.002, 'window');
    for (i = 0; i < ARRIVE.length; i++) ring(ARRIVE[i], i, HOME_PITCH[i], 0.05, 'home');
    ring(SETTLE_AT, 0, 92, 0.032, 'title');
    SPARKS.sort(function (a, b) { return a.at - b.at || a.c - b.c; });
    SCORE[Math.floor(WINDOW_T / BAR)].roll = true;
  })();
  var shared = window.__l3Score && window.__l3Score.celesta;
  function sparkle(t, m, v, out) {
    if (shared) shared(t, m, v, out);
    else if (K.musicBox) K.musicBox(t, m, v, out);
  }

  /* ----------------------------- Playing ---------------------------- */
  var def, cur = null, gen = null, origin = null, active = false, free = false, held = false, prev = -1, played = 0, lastStep = -1;
  function scene() { return window.__l6Cutscene || null; }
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
    // Two string voices a bar (the bass an octave up and the chord's top), each ringing into the next bar: with a
    // 1.5 s waltz bar this keeps the pad count the same as the 3 s bars of the level-5 score.
    V.padTone('warm', t, b.bass + 12, b.strings * 1.1, BAR * 1.6, 0.6, 0.9, out);
    V.padTone('warm', t + 0.05, b.chord[2], b.strings, BAR * 1.6, 0.7, 0.9, out);
  }
  function playStep(k, t, p) {
    var b = SCORE[Math.floor(k / STEPS)], s = k % STEPS, out = output(p), d = b.dyn, i;
    // Tune first: if the phone is busy the engine drops later voices, never the melody.
    for (i = 0; i < b.mel.length; i++) {
      if (b.mel[i][0] !== s) continue;
      var m = b.mel[i][1];
      V.felt(t + K.rnd(0, 0.012), m, (s === 0 ? 0.23 : s % 2 === 0 ? 0.2 : 0.175) * d, out);
      // The tune in octaves, the lower one soft and only on the downbeat.
      if (b.double && s === 0) V.felt(t + 0.015, m - 12, 0.1 * d, out);
    }
    if (s === 0) strings(t, b, out);
    if (b.kind === 'w') {
      // Waltz: bass on one, the upper two chord notes on two and three (softer on three).
      if (s === 0) V.felt(t, b.bass + 12, 0.12 * d, out);
      // Where the window's celesta roll sounds (bar 14) the left hand lifts after the bass, so the bells have the air.
      else if ((s === 2 || s === 4) && !b.roll) {
        V.felt(t + K.rnd(0.004, 0.012), b.chord[1], (s === 2 ? 0.055 : 0.045) * d, out);
        V.felt(t + K.rnd(0.008, 0.016), b.chord[2], (s === 2 ? 0.05 : 0.04) * d, out);
      }
    } else if (b.kind === 'f') {
      // Flowing eighths: bass, then the chord up through the first two beats; beat three is left to the tune.
      if (s === 0) V.felt(t, b.bass + 12, 0.12 * d, out);
      else if (s < 4) V.felt(t + K.rnd(0.003, 0.012), b.chord[s - 1], (s === 2 ? 0.062 : 0.05) * d, out);
    } else if (b.kind === 'p') {
      if (s === 0) V.felt(t, b.bass + 12, 0.08 * d, out);
      if (s === 4) V.felt(t + 0.01, b.chord[1], 0.045 * d, out);
    } else if (s === 0) {
      V.felt(t, b.bass + 12, 0.1 * d, out); V.felt(t + 0.03, b.chord[0], 0.06 * d, out); V.felt(t + 0.06, b.chord[1], 0.055 * d, out);
    }
    for (i = 0; i < SPARKS.length; i++) {
      var at = SPARKS[i].at - k * SD;
      if (at >= -1e-6 && at < SD - 1e-6) sparkle(t + Math.max(0, at), SPARKS[i].m, SPARKS[i].v, out);
    }
    played++; lastStep = k;
  }
  def = { id: 'l6snowwaltz', name: '雪窗归途', key: 56, bpm: 60 / SD / 4, swing: 0, delay: 0.1, level: 1.3, prog: [[0, 'maj']], mel: ['........'],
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
      // After a skip only the title bars sound: an engine tick inside the 0.5 s lead-in must not play the bar before.
      if (free && k < Math.round(SETTLE_AT / SD)) return;
      playStep(k % TOTAL, at, p);
    } };
  M.register(def);

  function indexOfCurrent() {
    var names = GA.trackNames(), name = GA.currentTrackName();
    for (var i = 0; i < names.length; i++) if (names[i] === name) return i;
    return -1;
  }
  window.__l6Score = {
    id: def.id, bars: BARS, meter: 3, barSeconds: BAR, beatSeconds: BEAT, stepSeconds: SD, duration: FILM,
    lanternAt: LANTERN_AT, cabinAt: CABIN_AT, islandAt: ISLAND_AT, settleAt: SETTLE_AT,
    // Called from a user gesture (the last kitten home, 「重看雪灯归林」, or the first tap of the preview).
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
    // skip(): let the running phrase fade, then play the title bars (the echo, the last bell, the held Ab).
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
    score: function () { return SCORE.map(function (b) { return { kind: b.kind, dyn: b.dyn, strings: b.strings, bass: b.bass, chord: b.chord.slice(), double: b.double, roll: b.roll, mel: b.mel.map(function (n) { return n.slice(); }) }; }); },
    // 'celesta' = the level-3 score's celesta() voice; 'musicBox' only if that score is missing. Never the harp.
    sparkleVoice: shared ? 'celesta' : 'musicBox', celesta: sparkle,
    sparkles: function () { return SPARKS.map(function (g) { return { at: g.at, c: g.c, m: g.m, v: g.v, kind: g.kind }; }); }
  };
})(window);



/* l6-cutscene.js: level-6 clear cutscene 「雪灯归林」 (a snowy night on the same floating island: the lit lantern path
 * winds to the little cabin, the camera pulls slowly back until the whole snowy island floats in the night).
 * A seekable 50s timeline shown when the last kitten is home, before the #snowEnding card; it replaces the short 7s
 * finale. Every visual is a pure function of the timeline second, so seek(t) reproduces any frame.
 * Storyboard: docs/l6-cutscene-storyboard.md.
 * Same architecture as l5-cutscene.js: a pure model (camera, sky, moon, snowfall, lantern light, window warmth as
 * numbers), a three.js stage that poses display-only actors on the live island (H.island) from that model, reusing the
 * snow chapter's own set (SnowChapter.stage: tinted island, pines, path, cabin), and a DOM layer (bars, captions,
 * title). This file never reads or writes a save; the caller's onContinue decides what happens afterwards.
 * Item 3: stage, world, camera, captions, title, trigger. Item 4: actors on an 80 bpm beat grid (lantern ignition
 * flare + sparks, the four Blender kittens walking the last stretch home and curling up under the window, window
 * swell per arrival, chimney smoke, flakes that catch the lamplight, returning fireflies and paper sky lanterns), all
 * pure functions of t; particles fade out before they reach the moon. Item 5: the score 「雪窗归途」 (l6-cutscene-music.js). */
(function (root) {
  'use strict';
  var DURATION = 50;
  // Clock times are seconds from play(); beats are contiguous and end at DURATION.
  var BEATS = [
    { id: 'snow', t0: 0, t1: 10, caption: '雪轻轻落在浮岛上' },
    { id: 'lanterns', t0: 10, t1: 21, caption: '小路边的雪灯亮了' },
    { id: 'cabin', t0: 21, t1: 32, caption: '小木屋的窗，暖暖的' },
    { id: 'island', t0: 32, t1: 43.5, caption: '整座岛都睡在雪里' },
    { id: 'title', t0: 43.5, t1: 50, caption: '' }
  ];
  var TITLE_AT = 43.5, TITLE_FADE = 3, CONTINUE_GUARD_MS = 600;
  var TITLE = '第六关 · 完成', SUBTITLE = '暮色浮岛', CONTINUE = '轻触继续', SKIP = '跳过';

  var doc = root.document || null;
  var clock = function () {
    return root.performance && root.performance.now ? root.performance.now() : Date.now();
  };
  // idle -> playing <-> paused -> ended -> closed
  var state = 'idle', base = 0, anchor = 0, done = false, endedAt = 0;
  var opts = {}, enabled = true, muted = false, scored = false, ready = !doc;
  var el = null, raf = 0, ticker = 0, showClock = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ramp(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function ease(u) { return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function query(name) {
    var s = root.location && root.location.search ? String(root.location.search) : '';
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(s);
    return m ? m[1] : null;
  }

  function reach() { state = 'ended'; base = DURATION; done = true; endedAt = clock(); }
  function time() {
    if (state !== 'playing') return base;
    var t = base + (clock() - anchor) / 1000;
    if (t >= DURATION) { reach(); return DURATION; }
    return t < 0 ? 0 : t;
  }
  function beatAt(t) {
    for (var i = BEATS.length - 1; i > 0; i--) if (t >= BEATS[i].t0) return BEATS[i];
    return BEATS[0];
  }

  /* ------------------------------ Model ------------------------------
   * Island-local metres; y is height above the grass (TOP_Y). Nothing here keeps state between calls. */
  var soft = 1; // 0.3 under prefers-reduced-motion: same story, smaller movement
  // Night: a blue snowy dusk deepening to a clear starry night; warmth gathers round the lanterns and the cabin.
  function skyAt(t) { return { night: ease(ramp(t, 0, 14)), warm: ease(ramp(t, 12, 34)), stars: ease(ramp(t, 1, 10)), glow: ease(ramp(t, 0.5, 8)) }; }
  // The moon hangs high behind the cabin, a little left, so it sits in frame above the island in the wide shots.
  function moonAt(t) { return { x: -0.3, y: 0.42 + 0.03 * ease(ramp(t, 0, 48)), z: -0.86 }; }
  // Snowfall: heavier at first, then thinning to a few slow flakes for the title (the shader reads these numbers).
  function snowAt(t) { return { amount: 1 - 0.45 * ease(ramp(t, 34, 48)), speed: 0.42 - 0.1 * ease(ramp(t, 30, 48)), drift: 0.3 * soft }; }
  /* The lantern path: the six lanterns are found lit one by one from the front of the island to the cabin door in the
   * second beat (the ignition flourish itself is item 4: here each simply warms on its cue), then they stay lit. */
  var LANTERNS = 6, LANT_T = 10.5, LANT_STEP = 1.5;
  function lanternAt(i, t, out) {
    out = out || {};
    var on = LANT_T + i * LANT_STEP;
    out.lit = ease(ramp(t, on, on + 1.2));
    out.glow = out.lit * (0.86 + 0.14 * Math.sin(t * 1.7 + i * 1.3) * soft);
    // larger halos in the wide shots, so each lamp reads as a warm dot on a 390-wide phone
    out.size = (0.9 + 0.35 * out.lit) * (1 + 0.9 * ease(ramp(t, 32, 46)));
    out.on = on;
    out.flare = flareAt(t - on);
    return out;
  }
  // How far along the path (0..1) the warm light has spread: it follows the lanterns as they light.
  function pathAt(t) { return { reach: ease(ramp(t, LANT_T, LANT_T + LANTERNS * LANT_STEP + 1)), glow: ease(ramp(t, LANT_T, LANT_T + 3)) }; }
  /* Beat grid: 80 bpm, one beat = 0.75 s. Lanterns light every two beats from beat 14 (10.5 s); the kittens set off
   * every two beats from beat 28 (21 s). The score (l6-cutscene-music.js) is a 3/4 waltz at 120 bpm: one bar = 1.5 s =
   * two of these beats, so every lantern and every departure lands on a barline; arrivals and the title sit on its beats. */
  var BPM = 80, BEAT = 60 / BPM, SCORE_BPM = 120, METER = 3;
  // Ignition flourish: the halo flares and settles, a few sparks rise and fade (age = seconds since the lantern's cue).
  function flareAt(age) { return age < 0 ? 0 : Math.exp(-age * 2.6) * ease(ramp(age, 0, 0.12)); }
  var SPARKS = 6;
  function sparkAt(i, k, t, out) {
    out = out || {};
    var age = t - (LANT_T + i * LANT_STEP) - k * 0.07, life = 1.5, u = age / life, a = (k * 2.39996 + i * 0.7) % 6.283;
    out.a = u > 0 && u < 1 ? Math.sin(Math.PI * Math.min(1, u * 3)) * (1 - u) * 1.4 : 0; out.a = clamp(out.a, 0, 1);
    u = clamp(u, 0, 1);
    out.x = Math.cos(a) * (0.08 + 0.22 * u); out.z = Math.sin(a) * (0.08 + 0.22 * u) * 0.6 + 0.12; out.y = 0.25 + 0.75 * u - 0.25 * u * u;
    out.s = 0.7 + 0.3 * Math.sin(k * 1.7 + i);
    return out;
  }
  /* The four kittens (the gameplay coats, same Blender models) walk the last stretch of the lit path home in file
   * and curl up together under the cabin window. route u = 0..1 along their own walk (the stage maps it onto the path). */
  var KITS = ['orange', 'calico', 'black', 'tabby'], KIT_T = 21, KIT_STEP = 2 * BEAT * 1, KIT_U0 = [0.85, 0.78, 0.70, 0.62];
  // each walk is a whole number of score beats (0.5 s at 120 bpm), so the kittens arrive on the score's beat grid: 24, 26, 28, 30 s
  function kitDur(i) { return 3 + 0.5 * i; }
  function kittenAt(i, t, out) {
    out = out || {};
    var s = KIT_T + i * KIT_STEP, d = kitDur(i), u = ramp(t, s, s + d);
    // Normalised score time. The shared snow path integrates speed and distance.
    out.id = KITS[i]; out.start = s; out.arrive = s + d;
    out.u = u; out.walking = t > s && t < s + d;
    out.home = t >= s + d;
    out.curl = ease(ramp(t, s + d + 0.52, s + d + 1.8));
    out.breath = Math.sin(t * 1.6 + i * 1.9) * 0.5 + 0.5;
    out.look = ease(ramp(t, s - 1.2, s - .44)); // turns its head up the path just before it goes
    return out;
  }
  function homeCount(t) { var n = 0; for (var i = 0; i < KITS.length; i++) n += ease(ramp(t, KIT_T + i * KIT_STEP + kitDur(i) - 0.4, KIT_T + i * KIT_STEP + kitDur(i) + 0.8)); return n; }
  // The cabin window: always warm; it swells in the cabin beat, a step brighter as each kitten arrives under it.
  var SWELL_T0 = 22, SWELL_T1 = 28; // on the score's beats (bar 14 beat 3 .. bar 18 beat 3)
  function cabinAt(t) {
    var n = homeCount(t), sw = ease(ramp(t, SWELL_T0, SWELL_T1));
    return { window: clamp(0.6 + 0.15 * sw + 0.0625 * n, 0, 1), home: n, flicker: 0.04 * Math.sin(t * 2.3) * Math.sin(t * 0.7 + 1.0) * soft,
      halo: (1.3 + 0.35 * sw + 0.15 * n) * (1 + 0.8 * ease(ramp(t, 32, 46))), pool: 0.25 + 0.1 * sw + 0.06 * n };
  }
  /* Chimney smoke: a slow curl of soft puffs, each a pure function of t (age = fract(t * rate + j / N)); it leans
   * away from the moon (to +x) as it rises, the way the Coffee-Smoke shader leans with height (wind * h^3). */
  var SMOKE = 9;
  function smokeAt(j, t, out) {
    out = out || {};
    var age = (t * 0.075 + j / SMOKE) % 1, h = age * 2.1;
    out.x = 0.55 * Math.pow(age, 1.8) * 2 + 0.07 * Math.sin(t * 0.5 + j * 2.1) * soft * age;
    out.y = h; out.z = 0.05 * Math.sin(j * 1.3);
    out.s = 0.22 + 0.75 * age;
    out.a = 0.62 * ease(ramp(age, 0, 0.08)) * (1 - ease(ramp(age, 0.45, 1))) * ease(ramp(t, 0, 1.5));
    out.warm = 1 - ease(ramp(age, 0, 0.18));
    return out;
  }
  /* Lights from earlier chapters return softly in the wide shots: a few fireflies (the moon bay) drift round the island
   * and three paper sky lanterns rise beyond its right edge, away from the moon. */
  var FLIES = 14, SKYL = 3;
  function flyAt(j, t, out) {
    out = out || {};
    var seed = j * 2.39996, r = 2.4 + 1.8 * ((j * 0.618) % 1), a0 = seed % 6.283, w = (j % 2 ? 1 : -1) * (0.05 + 0.02 * (j % 3));
    var a = a0 + w * t;
    out.x = Math.cos(a) * r; out.z = Math.sin(a) * r * 0.9 + 0.4; out.y = 0.6 + 0.9 * ((j * 0.37) % 1) + 0.25 * Math.sin(t * 0.6 + seed) * soft;
    out.a = ease(ramp(t, 33 + (j % 5) * 0.6, 36 + (j % 5) * 0.6)) * (0.55 + 0.45 * Math.sin(t * (1.1 + 0.2 * (j % 4)) + seed * 3));
    out.s = 0.7 + 0.3 * ((j * 0.53) % 1);
    return out;
  }
  function skyLanternAt(j, t, out) {
    out = out || {};
    var s = 34 + j * 2.25, u = ramp(t, s, s + 16);
    out.x = 4.6 + 1.2 * j + 0.15 * Math.sin(t * 0.4 + j) * soft; out.z = 1.4 - 1.6 * j; out.y = -1.2 + 5.2 * u;
    out.a = ease(ramp(t, s, s + 2)) * 0.95; out.s = 0.55 - 0.08 * j;
    return out;
  }
  /* Camera keys: look-at point, azimuth th, polar phi, half-width w that must stay in frame, and lift = how far above
   * the look-at the frame centre sits (in half-screens). th = PI/2 looks from the island's front (+z) towards the cabin.
   * Low over the snow at the front of the path, along the lanterns as they light, close on the cabin window, then
   * one slow continuous pull-back and rise until the whole snowy island floats in the night for the title. */
  var CAM = [
    { t: 0, x: 0.5, y: 0.5, z: 3.0, th: 1.78, phi: 1.3, w: 2.6, lift: 0.1 },
    { t: 10, x: 0.2, y: 0.5, z: 1.2, th: 1.68, phi: 1.26, w: 3.0, lift: 0.1 },
    { t: 16, x: 0.0, y: 0.5, z: -0.4, th: 1.6, phi: 1.24, w: 3.0, lift: 0.1 },
    { t: 21, x: -0.4, y: 0.65, z: -2.3, th: 1.52, phi: 1.26, w: 2.3, lift: 0.08 },
    { t: 27, x: -0.45, y: 0.7, z: -2.5, th: 1.48, phi: 1.24, w: 2.1, lift: 0.08 },
    { t: 32, x: -0.3, y: 0.6, z: -1.6, th: 1.5, phi: 1.2, w: 3.4, lift: 0.1 },
    { t: 38, x: 0.0, y: 0.1, z: -0.4, th: 1.55, phi: 1.14, w: 5.4, lift: 0.16 },
    { t: 44, x: 0.0, y: -0.3, z: 0.0, th: 1.6, phi: 1.1, w: 6.6, lift: 0.22 },
    { t: 50, x: 0.0, y: -0.4, z: 0.0, th: 1.64, phi: 1.08, w: 7.4, lift: 0.24 }
  ];
  var CAM_KEYS = ['x', 'y', 'z', 'th', 'phi', 'w', 'lift'];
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
  function listAt(fn, n, t) { var out = []; for (var j = 0; j < n; j++) out.push(fn(j, t, {})); return out; }
  // Everything the renderer needs, derived from t alone.
  function frame(t, lite) {
    var b = beatAt(t), local = t - b.t0, len = b.t1 - b.t0, sk = skyAt(t);
    return {
      t: t, beat: b.id, caption: b.caption,
      captionAlpha: b.caption ? Math.min(ramp(local, 0.4, 1.8), 1 - ramp(local, len - 1.4, len - 0.2)) : 0,
      look: 'painterly-snowy-night', sky: sk, moon: moonAt(t), snow: snowAt(t), path: pathAt(t), cabin: cabinAt(t),
      veil: 0.1 - 0.04 * sk.warm,
      bars: ease(ramp(t, 0, 2.5)),
      title: ease(ramp(t, TITLE_AT, TITLE_AT + TITLE_FADE)),
      canContinue: t >= DURATION,
      lanterns: lite ? null : listAt(lanternAt, LANTERNS, t),
      kittens: lite ? null : listAt(kittenAt, KITS.length, t),
      smoke: lite ? null : listAt(smokeAt, SMOKE, t),
      flies: lite ? null : listAt(flyAt, FLIES, t),
      skyLanterns: lite ? null : listAt(skyLanternAt, SKYL, t),
      camera: cameraAt(t)
    };
  }

  /* ------------------------------ Stage ------------------------------
   * Display-only actors on the live island. The snow chapter's set (tinted island, pines, path, cabin) is borrowed
   * through SnowChapter.stage(); its gameplay lanterns, kittens, sky wash and clouds are hidden while the
   * film owns the island (journey.js checks staged() and freezes the chapters); nothing here feeds back into saves. */
  var H = null, T = null, st = null, staged = false, kept = null;
  var PAL = {
    dusk: { top: 0x26305e, mid: 0x4a5a92, hor: 0x9aa8cc, low: 0x34406e, lit: 0xdfe6f6, shade: 0x6a76a6, key: 0xb4c2ec, keyI: 0.5, hemiA: 0xb6c6ec, hemiB: 0x4a5688, hemiI: 0.72, fog: 0x56679a },
    night: { top: 0x0f1636, mid: 0x26346a, hor: 0x5e6c9e, low: 0x1a2350, lit: 0xd6dff2, shade: 0x46507e, key: 0xc8d4f6, keyI: 0.5, hemiA: 0xa8b8e6, hemiB: 0x323c6e, hemiI: 0.66, fog: 0x34406e }
  };
  var MAX_PR = 1.5, WARM = 0xffc46a;
  var ramp4 = null, toons = {}, painted = [], tmpB = null;
  function sprite(map, color, additive) {
    var m = new T.SpriteMaterial({ map: map, color: color, transparent: true, opacity: 0, depthWrite: false, fog: false });
    if (additive) m.blending = T.AdditiveBlending;
    return new T.Sprite(m);
  }
  function part(geo, mat, parent, x, y, z) { var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
  // Flat gouache shading: the island's Lambert materials are swapped for a 4-step toon ramp while staged.
  function toonFor(m) {
    var out = toons[m.uuid];
    if (out) return out;
    out = new T.MeshToonMaterial({ color: m.color, map: m.map, gradientMap: ramp4, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, side: m.side, vertexColors: m.vertexColors, alphaTest: m.alphaTest, depthWrite: m.depthWrite, fog: m.fog });
    if (m.userData.flora) m.userData.flora(out); // leaves and blades keep their breeze
    toons[m.uuid] = out;
    return out;
  }
  function paint() {
    H.island.traverse(function (o) {
      if (!o.isMesh || o.isSkinnedMesh || o.l6cs || !o.material || o.material.length !== undefined || !o.material.isMeshLambertMaterial) return;
      o.l6cs = true; painted.push([o, o.material]); o.material = toonFor(o.material);
    });
  }
  function unpaint() {
    for (var i = 0; i < painted.length; i++) { painted[i][0].material = painted[i][1]; painted[i][0].l6cs = false; }
    // The snow tint changes the Lambert colours between visits: the toon copies are rebuilt on the next entry.
    painted = []; for (var k in toons) if (toons[k].dispose) toons[k].dispose(); toons = {};
  }
  var NOISE_GLSL = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }' +
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    'float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }';
  /* Particles never cross the moon disc: uMoon = (ndc x, ndc y, guard radius in ndc-y units, viewport height px); a
   * point fades to nothing before its own disc reaches the guard ring round the moon. */
  var MOON_GLSL = 'uniform vec4 uMoon; uniform float uAspect;' +
    'float moonFade(vec4 cp, float ps){ if (cp.w <= 0.0) return 1.0; vec2 n = cp.xy / cp.w; float dm = length((n - uMoon.xy) * vec2(uAspect, 1.0)); float r = uMoon.z + ps / uMoon.w;' +
    ' return smoothstep(r, r * 1.35 + 0.02, dm); }';
  // Additive glow points (sparks, fireflies): positions/alpha/size written from the pure model each frame.
  function glowPoints(n, color, name) {
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aAlpha', new T.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('aSize', new T.BufferAttribute(new Float32Array(n), 1));
    var u = { uColor: { value: new T.Color(color) }, uScale: { value: 600 }, uMoon: st.moonU, uAspect: st.aspectU };
    var pts = new T.Points(geo, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: 'attribute float aAlpha; attribute float aSize; uniform float uScale; varying float vA;' + MOON_GLSL +
        'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;' +
        ' gl_PointSize = clamp(aSize * uScale / max(-mv.z, 0.5), 2.0, 40.0); vA = aAlpha * moonFade(gl_Position, gl_PointSize); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float core = smoothstep(0.18, 0.0, d); float halo = smoothstep(0.5, 0.0, d);' +
        ' gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.98, 0.9), core) * (halo * 0.7 + core), 1.0) * vA; }' }));
    pts.name = name; pts.frustumCulled = false; pts.renderOrder = 4; pts.userData.u = u;
    return pts;
  }
  // Soft painterly smoke puff: a few overlapping washes, drawn once.
  function smokeTex() {
    var c = doc.createElement('canvas'), S = 96, g, i, seed = 23; c.width = c.height = S; g = c.getContext('2d');
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (i = 0; i < 7; i++) {
      var x = S / 2 + (rnd() - 0.5) * S * 0.32, y = S / 2 + (rnd() - 0.5) * S * 0.26, r = S * (0.2 + 0.14 * rnd()), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    }
    return new T.CanvasTexture(c);
  }
  // A small paper sky lantern (warm paper, darker rims), as the earlier chapters' lights.
  function paperLanternTex() {
    var c = doc.createElement('canvas'); c.width = 48; c.height = 64; var g = c.getContext('2d'), gr = g.createLinearGradient(0, 8, 0, 58);
    gr.addColorStop(0, '#ffe2a6'); gr.addColorStop(0.6, '#ffb45c'); gr.addColorStop(1, '#e8823e');
    g.fillStyle = gr; g.beginPath(); g.moveTo(10, 8); g.quadraticCurveTo(24, 2, 38, 8); g.quadraticCurveTo(46, 34, 36, 56); g.lineTo(12, 56); g.quadraticCurveTo(2, 34, 10, 8); g.fill();
    g.strokeStyle = 'rgba(150,72,40,.55)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = 'rgba(255,250,224,.75)'; g.beginPath(); g.ellipse(24, 48, 6, 4, 0, 0, 6.283); g.fill();
    return new T.CanvasTexture(c);
  }
  // Soft round glow (the game's glowTex when present).
  function glowTex() {
    if (H.glowTex) return H.glowTex;
    var c = doc.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }
  function buildStage() {
    if (st || !H || !T) return !!st;
    var g = new T.Group(), i;
    g.visible = false; g.name = 'l6cs-stage'; H.island.add(g);
    st = { g: g, v: new T.Vector3(), lanterns: [], tick: 0, pathCols: null };
    tmpB = new T.Color();
    ramp4 = new T.DataTexture(new Uint8Array([104, 168, 222, 255]), 4, 1, T.LuminanceFormat);
    ramp4.minFilter = ramp4.magFilter = T.NearestFilter; ramp4.generateMipmaps = false; ramp4.needsUpdate = true;
    /* Watercolour winter night in one shader: a washed blue gradient, hashed stars that twinkle (never on the moon), a
     * pale silver moon with a soft halo, big soft cumulus across the middle of the sky lit on the moon's side, and below
     * the horizon a sea of cloud banks the island floats over (no water: the island hangs in the night). */
    st.skyU = { uTime: { value: 0 }, uStars: { value: 0 }, uWarm: { value: 0 }, uGlow: { value: 0 }, uMoon: { value: new T.Vector3() } };
    var names = ['Top', 'Mid', 'Hor', 'Low', 'Lit', 'Shade'];
    for (i = 0; i < names.length; i++) st.skyU['u' + names[i]] = { value: new T.Color() };
    st.sky = new T.Mesh(new T.SphereGeometry(110, 32, 20), new T.ShaderMaterial({ uniforms: st.skyU, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uLow; uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uMoon;' +
        'uniform float uTime; uniform float uStars; uniform float uWarm; uniform float uGlow; varying vec3 vDir;' + NOISE_GLSL +
        'void main(){ vec3 d = normalize(vDir); float h = d.y; float wash = fbm(d.xz * 2.2 + d.y * 3.0 + 7.1); float hh = h + (wash - 0.5) * 0.16;' +
        ' vec3 col = mix(uHor, uMid, smoothstep(-0.05, 0.2, hh)); col = mix(col, uTop, smoothstep(0.16, 0.7, hh));' +
        ' col *= 0.93 + 0.14 * wash;' +
        ' float sm = max(dot(d, uMoon), 0.0); col = mix(col, vec3(0.78, 0.84, 0.98), pow(sm, 8.0) * 0.22);' +
        // stars: small soft dabs of white gouache, one per hashed cell
        ' float starL = 0.0; vec3 starC = vec3(1.0);' +
        ' if (h > -0.02 && uStars > 0.0) { vec2 sp = d.xz / (abs(h) + 0.42) * 15.0; vec2 c = floor(sp); float r = hash(c);' +
        '  if (r > 0.7) { vec2 o = (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.6; float dist = length(fract(sp) - 0.5 - o); float sz = 0.035 + 0.06 * hash(c + 1.3);' +
        '   starL = smoothstep(sz, 0.0, dist) * (0.62 + 0.38 * sin(uTime * (1.0 + 3.0 * r) + r * 40.0)) * uStars * smoothstep(-0.02, 0.16, h) * (1.0 - smoothstep(0.985, 0.996, sm));' +
        '   starC = mix(vec3(1.0, 0.95, 0.86), vec3(0.84, 0.9, 1.0), hash(c + 9.2)); } }' +
        // big soft mid-sky cumulus: a projected fbm field with a wet edge, lit on the moon's side, parting round the moon
        ' float cmask = 0.0;' +
        ' if (h > -0.02 && h < 0.92) { vec2 drift = vec2(uTime * 0.01, 0.0); vec2 cp = d.xz / (h + 0.34) * 0.85 + drift; vec2 mp = uMoon.xz / (uMoon.y + 0.34) * 0.85 + drift;' +
        '  float den = fbm(cp * 1.1 + vec2(2.2, 6.3)) + 0.2 * (noise(cp * 4.1 + 3.0) - 0.5);' +
        '  float thr = 0.47 + 0.4 * smoothstep(0.985, 0.997, sm) + 0.1 * smoothstep(0.55, 0.88, h) + 0.06 * smoothstep(0.08, 0.0, h);' +
        '  vec2 ld = normalize(mp - cp + vec2(1e-4)); float dl = fbm((cp + ld * 0.1) * 1.1 + vec2(2.2, 6.3)); float lit = clamp((den - dl) * 5.0 + 0.5, 0.0, 1.0);' +
        '  float m = smoothstep(thr, thr + 0.02 + 0.05 * noise(cp * 2.0 + 5.0), den); float edge = 1.0 - smoothstep(thr, thr + 0.1, den);' +
        '  vec3 cb = mix(uShade * 0.95, uLit * 0.82, lit * 0.7 + 0.1 * smoothstep(0.6, 0.8, den)) * (0.93 + 0.14 * wash);' +
        '  cb = mix(cb, uShade * 0.72, smoothstep(thr + 0.04, thr + 0.008, den) * (1.0 - lit) * 0.6);' +
        '  cb = mix(cb, vec3(0.94, 0.96, 1.0), edge * lit * (0.4 + 0.45 * pow(sm, 6.0)));' +
        '  cmask = m * 0.88 * (1.0 - smoothstep(0.9935, 0.998, sm)); col = mix(col, cb, cmask); starL *= 1.0 - cmask; }' +
        // the moon: a pale silver disc with faint grey seas and a soft blurred edge, inside a two-layer halo
        ' col = mix(col, vec3(0.86, 0.9, 1.0), clamp(pow(sm, 60.0) * 0.3 + pow(sm, 600.0) * 0.4, 0.0, 0.8) * (0.6 + 0.4 * uGlow));' +
        ' float disc = smoothstep(0.99842, 0.99895, sm + (wash - 0.5) * 0.0003);' +
        ' float seas = smoothstep(0.45, 0.72, noise(d.xy * 52.0 + 3.0)) * 0.45;' +
        ' vec3 moonPaint = mix(vec3(0.98, 0.98, 0.94), vec3(0.8, 0.83, 0.9), seas);' +
        ' col = mix(col + starC * starL * (1.0 - disc), moonPaint, disc);' +
        // below the horizon: a sea of soft cloud banks in three flat tones, rims silvered on the moon's side
        ' if (hh < 0.06) { float az = atan(d.x, -d.z) + uTime * 0.003; vec2 p = vec2(az * 2.2, h * 6.0);' +
        '  float banks = fbm(vec2(az * 1.6, h * 9.0 + 2.0)) ; float lift = -0.05 - 0.1 * banks + 0.04 * noise(vec2(az * 6.0, 1.0));' +
        '  float e = lift - h + (fbm(p * 2.4 + 4.0) - 0.5) * 0.12; float mask = smoothstep(-0.01, 0.03, e);' +
        '  float l2 = clamp(1.0 - e * 4.0, 0.0, 1.0) * 3.0; l2 = floor(l2) / 3.0;' +
        '  vec3 cl = mix(uLow, uShade * 1.05, 0.35 + 0.5 * l2) * (0.95 + 0.1 * wash);' +
        '  cl = mix(cl, uLit, (1.0 - smoothstep(0.0, 0.05, e)) * (0.25 + 0.35 * pow(max(dot(normalize(d.xz), normalize(uMoon.xz)), 0.0), 3.0)));' +
        '  col = mix(col, mix(uLow, cl, mask), smoothstep(0.06, -0.02, hh));' +
        '  if (h < -0.08) { vec2 sp2 = d.xz / (-h + 0.05) * 0.5 + vec2(uTime * 0.006, 0.0); float sd = fbm(sp2 * 1.3 + 9.0); float sth = 0.5 - 0.06 * smoothstep(-0.1, -0.6, h);' +
        '   float sm2 = smoothstep(sth, sth + 0.06, sd) * smoothstep(-0.08, -0.2, h); float sl = clamp((sd - fbm((sp2 + vec2(0.06, -0.04)) * 1.3 + 9.0)) * 6.0 + 0.5, 0.0, 1.0);' +
        '   vec3 sc = mix(uShade * 0.9, uLit * 0.78, 0.25 + 0.5 * sl) * (0.94 + 0.12 * wash); sc = mix(sc, uLit * 0.92, (1.0 - smoothstep(sth, sth + 0.1, sd)) * sl * 0.5);' +
        '   col = mix(col, sc, sm2 * 0.85); } }' +
        ' col *= 0.975 + 0.05 * hash(floor(gl_FragCoord.xy * 0.5)); gl_FragColor = vec4(col, 1.0); }' }));
    st.sky.name = 'l6cs-sky'; st.sky.renderOrder = -10; st.sky.frustumCulled = false; st.sky.visible = false; H.scene.add(st.sky);
    /* Falling snow: one Points draw call. Each flake's position is a pure function of the film time (wrapped fall,
     * slow side sway) so seek(t) shows the same flakes; positions are seeded once with a fixed LCG. A near and a far
     * layer by size: larger soft flakes close to the lens read as the painterly foreground snow. */
    var count = H.IS_MOBILE ? 420 : 700, pos = new Float32Array(count * 3), aS = new Float32Array(count), aP = new Float32Array(count), seed = 61;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (i = 0; i < count; i++) {
      var rr = Math.sqrt(rnd()) * 11, aa = rnd() * 6.283;
      pos[i * 3] = Math.cos(aa) * rr; pos[i * 3 + 1] = rnd() * 14; pos[i * 3 + 2] = Math.sin(aa) * rr;
      aS[i] = rnd() < 0.15 ? 0.11 + rnd() * 0.06 : 0.05 + rnd() * 0.05; aP[i] = rnd() * 6.283;
    }
    var sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('aSize', new T.BufferAttribute(aS, 1)); sg.setAttribute('aPhase', new T.BufferAttribute(aP, 1));
    st.lampV = []; for (i = 0; i < 7; i++) st.lampV.push(new T.Vector4(0, -99, 0, 0));
    st.moonU = { value: new T.Vector4(0, 9, 0, 800) }; st.aspectU = { value: 1 };
    st.snowU = { uTime: { value: 0 }, uScale: { value: 600 }, uSpeed: { value: 0.42 }, uDrift: { value: 0.3 }, uAmount: { value: 1 }, uLamp: { value: st.lampV }, uMoon: st.moonU, uAspect: st.aspectU };
    st.snow = new T.Points(sg, new T.ShaderMaterial({ uniforms: st.snowU, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uScale; uniform float uSpeed; uniform float uDrift; uniform float uAmount; uniform vec4 uLamp[7]; varying float vA; varying float vWarm;' + MOON_GLSL +
        'void main(){ vec3 p = position; float sp = uSpeed * (0.8 + fract(aPhase * 7.3) * 0.5); p.y = mod(p.y - uTime * sp, 14.0) - 2.5;' +
        ' p.x += sin(uTime * 0.45 + aPhase) * uDrift * 1.2; p.z += cos(uTime * 0.37 + aPhase * 1.7) * uDrift; vec4 mv = modelViewMatrix * vec4(p, 1.0);' +
        ' gl_PointSize = clamp(aSize * uScale / max(-mv.z, 0.5), 1.5, 26.0); gl_Position = projectionMatrix * mv;' +
        ' vA = smoothstep(-2.5, -1.2, p.y) * smoothstep(11.5, 9.5, p.y) * step(fract(aPhase * 3.17), uAmount);' +
        // flakes that drift through a lantern's or the window's light catch it: warm, a touch larger and brighter
        ' float w = 0.0; for (int k = 0; k < 7; k++) { vec3 q = p - uLamp[k].xyz; w += uLamp[k].w * smoothstep(1.1, 0.15, length(q * vec3(1.0, 0.8, 1.0))); }' +
        ' vWarm = clamp(w, 0.0, 1.0); gl_PointSize *= 1.0 + 0.35 * vWarm; vA *= moonFade(gl_Position, gl_PointSize); }',
      fragmentShader: 'varying float vA; varying float vWarm; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d);' +
        ' vec3 c = mix(vec3(0.94, 0.96, 1.0), vec3(1.0, 0.8, 0.5), vWarm * 0.85); gl_FragColor = vec4(c, a * (0.9 + 0.1 * vWarm) * vA); }' }));
    st.snow.name = 'l6cs-snow'; st.snow.frustumCulled = false; g.add(st.snow);
    st.tex = glowTex();
    // Ignition sparks (6 per lantern) and the returning fireflies: one Points draw call each.
    st.sparks = glowPoints(LANTERNS * SPARKS, 0xffc46a, 'l6cs-sparks'); g.add(st.sparks);
    st.flies = glowPoints(FLIES, 0xe8f08a, 'l6cs-fireflies'); g.add(st.flies);
    // Chimney smoke puffs (sprites in normal blending: pale blue-grey, warm where they leave the chimney).
    var stex = smokeTex(); st.smoke = [];
    for (i = 0; i < SMOKE; i++) { var sp = sprite(stex, 0xd4dbee, false); sp.name = 'l6cs-smoke-' + i; sp.renderOrder = 2; g.add(sp); st.smoke.push(sp); }
    // Three paper sky lanterns with a warm halo each.
    var ltex = paperLanternTex(); st.skyL = [];
    for (i = 0; i < SKYL; i++) {
      var body = sprite(ltex, 0xffffff, false), lh = sprite(st.tex, 0xffb050, true); body.name = 'l6cs-skylantern-' + i;
      g.add(lh); g.add(body); st.skyL.push({ body: body, halo: lh });
    }
    // The window's light pooled on the snow where the kittens curl up.
    st.pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: st.tex, color: 0xffa040, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    st.pool.rotation.x = -Math.PI / 2; st.pool.name = 'l6cs-window-pool'; st.pool.renderOrder = -2; g.add(st.pool);
    st.kits = [];
    return true;
  }
  /* The four kittens: the gameplay cats' Blender models through GardenCatModels.snowCat (same coats, same Walk clip),
   * with a painterly stand-in in the same colour until the model is ready. Routes use the chapter’s
   * rounded path: the last stretch from each kitten's waiting spot to the door, then under the
   * window. Home spots are offsets from the cabin (the window is at +0.28 on the cabin's front face). */
  var KIT_COL = { orange: 0xf2a65a, calico: 0xe8c9a0, black: 0x4a4658, tabby: 0xb98a5e };
  var KIT_HOME = [[0.15, 0.88], [-1.06, 0.96], [-0.43, 0.94], [-0.48, 1.50]], KIT_D1 = [0.92, 0.84, 0.85, 0.80], KIT_H = 0.62;
  // Approach offsets relative to the fixed sleep spots. The later arrivals
  // need room to pass the first two kittens before they cross the porch.
  var KIT_APPROACH = [
    { entry: [-.35, .24], bend: [-.24, -.06], lead: .09, yaw: 1.10 },
    { entry: [.46, -.15], bend: [.322, -.19], lead: .16, yaw: -.32 },
    { entry: [.06, .27], bend: [.11, .06], lead: .04, yaw: -1.40 },
    { entry: [.36, -.02], bend: [.22, -.02], lead: .11, yaw: -.99 }
  ];
  function standIn(parent, color) {
    var g = new T.Group(), m = new T.MeshLambertMaterial({ color: color }), ink = new T.MeshBasicMaterial({ color: 0x2a2230 });
    var sph = new T.SphereGeometry(1, 12, 8), cone = new T.ConeGeometry(0.05, 0.09, 6);
    var body = part(sph, m, g, 0, 0.15, -0.03); body.scale.set(0.15, 0.14, 0.2);
    var head = part(sph, m, g, 0, 0.36, 0.08); head.scale.set(0.12, 0.11, 0.11);
    part(cone, m, g, -0.065, 0.47, 0.08); part(cone, m, g, 0.065, 0.47, 0.08);
    var tail = part(sph, m, g, 0.12, 0.06, -0.14); tail.scale.set(0.05, 0.04, 0.14); tail.rotation.y = -0.8;
    part(sph, ink, g, -0.04, 0.38, 0.185).scale.setScalar(0.015); part(sph, ink, g, 0.04, 0.38, 0.185).scale.setScalar(0.015);
    g.scale.setScalar(KIT_H / 0.52); parent.add(g); return g;
  }
  function buildKittens(set) {
    if (st.kits.length || !set || !set.path || !set.cabinAt) return;
    var n = 240, pts = [], cum = [0], j;
    for (j = 0; j <= n; j++) { var q = set.path(j / n); pts.push([q[0], q[1]]); if (j) cum.push(cum[j - 1] + Math.hypot(q[0] - pts[j - 1][0], q[1] - pts[j - 1][1])); }
    var total = cum[n], top = set.top, CM = root.GardenCatModels, lants = set.lanterns || [];
    function at(d) { var k = 1; while (k < n && cum[k] < d) k++; var f = clamp((d - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]), 0, 1); return [lerp(pts[k - 1][0], pts[k][0], f), lerp(pts[k - 1][1], pts[k][1], f)]; }
    function minLanternDist(p) { var best = 9, li; for (li = 0; li < lants.length; li++) { var lp = lants[li].position, dd = Math.hypot(p[0] - lp.x, p[1] - lp.z); if (dd < best) best = dd; } return best; }
    KITS.forEach(function (id, i) {
      var home = [set.cabinAt.x + KIT_HOME[i][0], set.cabinAt.z + KIT_HOME[i][1]], d0 = KIT_U0[i] * total, d1 = KIT_D1[i] * total;
      // waiting spot beside the path on the stepping-stone top with lantern clearance
      var a = at(d0), b = at(lerp(d0, d1, 1 / 18)), dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1;
      var pPos = [a[0] - dz / dl * 0.08, a[1] + dx / dl * 0.08], pNeg = [a[0] + dz / dl * 0.08, a[1] - dx / dl * 0.08];
      var pref = i % 2 ? pPos : pNeg, alt = i % 2 ? pNeg : pPos;
      var start = minLanternDist(pref) >= 0.72 || minLanternDist(pref) >= minLanternDist(alt) ? pref : alt;
      // Leave the waiting spot on a diagonal instead of stepping directly
      // sideways onto the centreline and then having to turn 90 degrees.
      var route = [start, at(lerp(d0, d1, 1 / 3)), at(lerp(d0, d1, 2 / 3)), at(d1)];
      // Fan out on the apron. The last tangent of each route leaves
      // space for the full tail beside the wall and already sleeping cats.
      var turn = KIT_APPROACH[i];
      route.push([home[0] + turn.entry[0], home[1] + turn.entry[1]],
        [home[0] + turn.bend[0], home[1] + turn.bend[1]],
        [home[0] - turn.lead * Math.sin(turn.yaw), home[1] - turn.lead * Math.cos(turn.yaw)], home);
      var r = new T.Group(); r.name = 'l6cs-kitten-' + id; r.position.set(route[0][0], set.groundY ? set.groundY(route[0][0], route[0][1]) : top, route[0][1]); st.g.add(r);
      var inner = new T.Group(); r.add(inner);
      var path = set.walkPath(route);
      function sideOf(px, pz, yaw, tx, tz) { return ((tx - px) * Math.cos(yaw) - (tz - pz) * Math.sin(yaw)) < 0 ? -1 : 1; }
      var startYaw = path.at(0).yaw, winX = set.cabinAt.x + 0.28, winZ = set.cabinAt.z + 0.5;
      var nearL = lants[Math.min(lants.length - 1, [5, 4, 4, 3][i])];
      var lSide = nearL ? sideOf(start[0], start[1], startYaw, nearL.position.x, nearL.position.z) : 1;
      var cSide = sideOf(start[0], start[1], startYaw, winX, winZ);
      var wSide = sideOf(home[0], home[1], turn.yaw, winX, winZ);
      // Pure per-cat choreography timeline (灯亮听声 -> 回望小屋 -> 到家甩头/踩奶 -> 打盹).
      var cues;
      if (id === 'orange') cues = [
        { kind: 'A1', startTime: 18.0, duration: 1.7, side: lSide, seed: 0.4 },
        { kind: 'A4', startTime: 24.55, duration: 2.0, side: 1, seed: 0.2 },
        { kind: 'A6', startTime: 26.8, duration: 28, side: 1, seed: 0.2 }
      ];
      else if (id === 'calico') cues = [
        { kind: 'A7', startTime: 18.2, duration: 0.6, side: lSide, seed: 1.3 },
        { kind: 'A1', startTime: 18.9, duration: 2.0, side: cSide, seed: 1.3 },
        { kind: 'B1', startTime: 23.2, duration: 1.25, side: cSide, seed: 1.4, startled: false },
        { kind: 'A7', startTime: 26.55, duration: 0.6, side: 1, seed: 1.1 },
        { kind: 'A1', startTime: 27.25, duration: 1.6, side: wSide, seed: 1.1 },
        { kind: 'A6', startTime: 29.0, duration: 26, side: -1, seed: 1.1 }
      ];
      else if (id === 'black') cues = [
        { kind: 'A1', startTime: 16.7, duration: 1.8, side: lSide, seed: 2.1 },
        { kind: 'A1', startTime: 20.2, duration: 2.2, side: cSide, seed: 2.2 },
        { kind: 'B1', startTime: 25.0, duration: 1.25, side: cSide, seed: 2.4, startled: false },
        { kind: 'A1', startTime: 28.55, duration: 1.5, side: wSide, seed: 2.3 },
        { kind: 'A6', startTime: 30.2, duration: 25, side: -1, seed: 2.3 }
      ];
      else cues = [
        { kind: 'A1', startTime: 18.2, duration: 1.8, side: lSide, seed: 3.4 },
        { kind: 'B2', startTime: 28.6, duration: 1.1, side: -1, seed: 3.3 },
        { kind: 'A7', startTime: 30.55, duration: 0.6, side: -1, seed: 3.1 },
        { kind: 'A6', startTime: 31.3, duration: 24, side: 1, seed: 3.1 }
      ];
      var K = { id: id, i: i, root: r, inner: inner, path: path, cues: cues, lookSide: Math.sign(path.at(.7).yaw - path.at(0).yaw),
        owner: null, stand: standIn(inner, KIT_COL[id]) };
      st.kits.push(K);
      // The longer standing cats pass side by side on the cabin apron.
      if (CM && CM.snowCat) CM.snowCat(id, inner, .56, i * 2.39996).then(function (o) { if (o) { K.owner = o; o.catAction = K.cues; K.stand.visible = false; } }).catch(function () { /* keep the stand-in */ });
    });
  }
  // Sample by absolute score time. The head looks into the bend ahead of
  // the shoulders. Neither the waiting pose nor the sleep pose pivots.
  function poseKitten(K, k, top, t) {
    var clock = k.u * K.path.duration, p = K.path.at(clock), r = K.root, o = K.owner;
    r.position.set(p.x, st.set.groundY ? st.set.groundY(p.x, p.z) : top, p.z);
    r.rotation.y = p.yaw;
    // curled up: softly settled without squashing the head; GardenCatPose handles the sleeping head nod and shut eyes
    var curl = k.curl, br = o ? 1 : 1 + 0.018 * k.breath * soft;
    K.inner.scale.set(1 + 0.03 * curl, (1 - 0.05 * curl) * br, 1 + 0.03 * curl);
    if (o && root.GardenCatMotion) {
      o.catAction = soft < 1 ? K.cues.filter(function (a) { return a.kind !== 'A6'; }) : K.cues;
      var activeCue = root.GardenCatActions && root.GardenCatActions.sampleAt(o.catAction, t, { reduced: soft < 1 });
      o.curl = activeCue ? 0 : curl;
      var stride = o.catWalkStride * o.catWalkScale;
      var stand = ease(ramp(t, k.start - .44, k.start + .04)) * (1 - ease(ramp(t, k.arrive, k.arrive + .5)));
      var look = k.look * (1 - ease(ramp(t, k.start, k.start + .4)));
      var lead = clamp(K.path.at(clock + .2).yaw - p.yaw, -.38, .38);
      o.catBank = 1.8 * lead;
      var homeLook = ease(ramp(t, k.arrive - .38, k.arrive + .15));
      o.catLookYaw = lerp(lead, .3 * K.lookSide, look) - .44 * homeLook * Math.sin(KIT_APPROACH[K.i].yaw);
      o.catLookPitch = -.16 * look;
      o.catInterest = look;
      o.catSettling = k.home;
      o.catRoute = p;
      root.GardenCatMotion.seek(o, t, stand, K.i * .23 + p.d / stride, soft);
    }
  }
  /* The film's own lanterns, at the gameplay lanterns' spots (copied on entry): a snow-lantern body (base + dome),
   * a warm window that lerps from cold to amber, and a halo sprite sized for the wide shots. */
  function buildLanterns(spots) {
    if (st.lanterns.length || !spots || !spots.length) return;
    var white = new T.MeshLambertMaterial({ color: 0xf4f7fd, emissive: 0x1c2440 }), dome = new T.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      base = root.GardenFlora.slab(0.24, 0.27, 0.12, 6), hole = new T.CircleGeometry(0.075, 10);
    for (var i = 0; i < spots.length && i < LANTERNS; i++) {
      var L = new T.Group(); L.position.copy(spots[i].position); L.rotation.copy(spots[i].rotation); L.scale.copy(spots[i].scale); st.g.add(L);
      part(base, white, L, 0, 0.06, 0); part(dome, white, L, 0, 0.12, 0);
      var hm = new T.MeshBasicMaterial({ color: 0x3a2a30 }), h = part(hole, hm, L, 0, 0.2, 0.17); h.rotation.x = -0.25;
      // amber washes in normal blending (additive light turns white over the pale snow), plus a small additive core
      var halo = sprite(st.tex, 0xffa63c, false); halo.position.set(0, 0.2, 0.2); L.add(halo);
      var core = sprite(st.tex, WARM, true); core.position.set(0, 0.2, 0.22); L.add(core);
      var pool = sprite(st.tex, 0xff9a36, false); pool.position.set(0, 0.03, 0); pool.renderOrder = -2; L.add(pool); // the light pooled on the snow
      st.lanterns.push({ g: L, hole: hm, halo: halo, core: core, pool: pool });
    }
  }
  function hide(o) { if (o && o.visible) { o.visible = false; if (kept.hidden.indexOf(o) < 0) kept.hidden.push(o); } }
  function mix2(key, sk, out) { out.setHex(PAL.dusk[key]).multiplyScalar(1 - sk.night); tmpB.setHex(PAL.night[key]).multiplyScalar(sk.night); return out.add(tmpB); }
  function mixS(a, b, sk) { return a * (1 - sk.night) + b * sk.night; }
  function enterStage() {
    if (staged || !buildStage()) return;
    var cam = H.camera, i, ch, ud;
    for (i = 0; i < H.scene.children.length; i++) {
      ch = H.scene.children[i];
      if (ch.isHemisphereLight) st.hemi = ch; else if (ch.isDirectionalLight && !st.sun) st.sun = ch;
    }
    kept = { hidden: [], sun: st.sun ? st.sun.color.getHex() : 0, sunI: st.sun ? st.sun.intensity : 0, hemi: st.hemi ? [st.hemi.color.getHex(), st.hemi.groundColor.getHex(), st.hemi.intensity] : null,
      fog: H.scene.fog ? H.scene.fog.color.getHex() : 0, pr: 0, zoom: cam.zoom, view: cam.view && cam.view.enabled ? JSON.parse(JSON.stringify(cam.view)) : null, patch: null };
    if (kept.view) cam.clearViewOffset();
    if (cam.zoom !== 1) { cam.zoom = 1; cam.updateProjectionMatrix(); }
    var rr = root.__l3Render;
    try { if (rr && rr.getPixelRatio && rr.getPixelRatio() > MAX_PR) { kept.pr = rr.getPixelRatio(); rr.setPixelRatio(MAX_PR); } } catch (e) { kept.pr = 0; }
    // The snow chapter's set: tinted island, pines, path and cabin (on any level; given back on close).
    var SCh = root.SnowChapter, set = null;
    try { set = SCh && SCh.stage ? SCh.stage(true) : null; } catch (e) { set = null; }
    st.set = set;
    /* Off the set while the film runs (all come back on close): the game's sky dome, star points, sun/moon sprites,
     * orbiting islets and cloud puffs, the gameplay groups other chapters registered, and from the snow set its
     * gameplay lanterns, kittens, falling snow (game clock) and the sky wash. */
    for (i = 0; i < H.scene.children.length; i++) {
      ch = H.scene.children[i]; ud = ch.userData;
      if (ch === st.sky) continue;
      if (ch.isPoints || ch.isSprite) hide(ch);
      else if (ch.isMesh && ch.geometry && ch.geometry.parameters && (ch.geometry.parameters.radius === 120 || ch.name === 'snow-sky-wash')) hide(ch);
      else if (ch.isGroup && ud && typeof ud.sp === 'number' && typeof ud.r === 'number' && typeof ud.a === 'number') hide(ch);
    }
    var extra = (root.__l6Hide || []).concat(root.__l5Hide || [], root.__l4Hide || [], root.__l3Hide || [], root.__l3Stage && root.__l3Stage.groups ? root.__l3Stage.groups() : []);
    for (i = 0; i < extra.length; i++) hide(extra[i]);
    if (root.GardenClip && root.GardenClip.boat) hide(root.GardenClip.boat);
    if (set) {
      buildLanterns(set.lanterns);
      buildKittens(set);
      for (i = 0; i < set.lanterns.length; i++) hide(set.lanterns[i]);
      for (i = 0; i < set.cats.length; i++) hide(set.cats[i]);
      hide(set.snow); hide(set.dome); if (set.cabinPool) hide(set.cabinPool);
      for (i = 0; i < set.clouds.length; i++) hide(set.clouds[i]);
      // the path's lamplight colour is the film's while staged; the gameplay colours come back on close
      if (set.patch && set.patch.instanceColor) { kept.patch = set.patch.instanceColor.array.slice(); st.patchN = set.patch.count; }
    }
    st.sky.visible = true; st.g.visible = true; st.tick = 0; paint();
    if (root.GardenCatShade) root.GardenCatShade.hide('l6-play');
    if (doc.body) doc.body.classList.add('l6cs-on');
    staged = true;
  }
  function exitStage() {
    if (!staged) return;
    for (var i = 0; i < kept.hidden.length; i++) kept.hidden[i].visible = true;
    for (i = 0; i < st.kits.length; i++) if (st.kits[i].owner) delete st.kits[i].owner.catAction;
    st.g.visible = false; st.sky.visible = false;
    if (st.shade) st.shade.hide();
    unpaint();
    if (st.set && st.set.patch && kept.patch) { st.set.patch.instanceColor.array.set(kept.patch); st.set.patch.instanceColor.needsUpdate = true; }
    if (st.sun) { st.sun.color.setHex(kept.sun); st.sun.intensity = kept.sunI; }
    if (st.hemi) { st.hemi.color.setHex(kept.hemi[0]); st.hemi.groundColor.setHex(kept.hemi[1]); st.hemi.intensity = kept.hemi[2]; }
    if (H.scene.fog) H.scene.fog.color.setHex(kept.fog);
    try { if (root.SnowChapter && root.SnowChapter.stage) root.SnowChapter.stage(false); } catch (e) { /* keep closing */ }
    st.set = null;
    var cam = H.camera, v = kept.view;
    try {
      if (v) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
      if (cam.zoom !== kept.zoom) { cam.zoom = kept.zoom; cam.updateProjectionMatrix(); }
    } catch (e) { /* keep closing */ }
    try { if (kept.pr && root.__l3Render) root.__l3Render.setPixelRatio(kept.pr); } catch (e) { /* keep closing */ }
    if (doc.body) doc.body.classList.remove('l6cs-on');
    staged = false; kept = null;
    try { if (H.refresh) H.refresh(); } catch (e) { /* keep closing */ }
  }
  function applyStage(t) {
    var f = frame(t), sk = f.sky, u = st.skyU, i, cam = H.camera, top = H.TOP_Y;
    if (H.setNightTarget) H.setNightTarget(0.9);
    if (H.setDeepNight) H.setDeepNight(0);
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    if (cam.zoom !== 1) { cam.zoom = 1; cam.updateProjectionMatrix(); }
    var wild = root.__bf && root.__bf.butterflies ? root.__bf.butterflies : [];
    for (i = 0; i < wild.length; i++) if (wild[i].g) hide(wild[i].g);
    // Camera: overrides the gameplay orbit for this frame only; the game takes it back when we stop.
    var c = f.camera, halfH = Math.tan(cam.fov * Math.PI / 360), halfW = halfH * cam.aspect;
    (st.md || (st.md = new T.Vector3())).set(f.moon.x, f.moon.y, f.moon.z).normalize();
    var r = Math.max(c.w / halfW, c.w * 0.9 / halfH), v3 = st.v;
    v3.set(c.x, top + c.y + c.lift * r * halfH, c.z); H.island.localToWorld(v3);
    cam.position.set(v3.x + r * Math.sin(c.phi) * Math.cos(c.th), v3.y + r * Math.cos(c.phi), v3.z + r * Math.sin(c.phi) * Math.sin(c.th));
    cam.lookAt(v3);
    // Lanterns: cold -> amber window, halo and a pool of light on the snow; sized up for the wide shots.
    for (i = 0; i < st.lanterns.length; i++) {
      var L = st.lanterns[i], lp = f.lanterns[i];
      L.hole.color.setHex(0x3a2a30).lerp(tmpB.setHex(0xffc566), lp.lit);
      L.halo.material.opacity = clamp(0.1 + 0.75 * lp.glow + 0.25 * lp.flare, 0, 1); L.halo.scale.setScalar(0.55 * lp.size * (1 + 0.9 * lp.flare));
      L.core.material.opacity = clamp(0.55 * lp.glow + 0.4 * lp.flare, 0, 1); L.core.scale.setScalar(0.28 * lp.size * (1 + 1.2 * lp.flare));
      L.pool.material.opacity = 0.42 * lp.glow; L.pool.scale.set(1.1 * lp.size, 1.1 * lp.size, 1);
    }
    // The path's pressed-snow patches warm from the front edge towards the cabin as the lanterns light.
    var set = st.set;
    if (set && set.patch && set.patch.instanceColor) {
      var n = st.patchN, reach = f.path.reach * 1.05, pu = set.patchU;
      for (i = 0; i < n; i++) {
        var uVal = pu && pu[i] !== undefined ? pu[i] : i / Math.max(1, n - 1);
        var w = clamp((reach - uVal) / 0.08 + 1, 0, 1) * f.path.glow;
        tmpB.setHex(0x5d729c).lerp(st.warmC || (st.warmC = new T.Color(0xffc76a)), w); set.patch.setColorAt(i, tmpB);
      }
      set.patch.instanceColor.needsUpdate = true;
    }
    // The cabin window: warm from the start, swelling in the cabin beat (item 4 animates it further).
    if (set && set.windowGlow) { set.windowGlow.material.opacity = clamp(0.4 + 0.5 * f.cabin.window + f.cabin.flicker, 0, 1); set.windowGlow.scale.setScalar(f.cabin.halo); }
    applyActors(f, t, cam, halfH, top);
    // Snowfall.
    var su = st.snowU, pr = Math.min(MAX_PR, root.devicePixelRatio || 1);
    su.uTime.value = t; su.uSpeed.value = f.snow.speed; su.uDrift.value = f.snow.drift; su.uAmount.value = f.snow.amount;
    su.uScale.value = (st.canvas ? st.canvas.height : root.innerHeight * pr) / (2 * halfH);
    // Look: sky palette, moon, lights and fog.
    var md = st.md || (st.md = new T.Vector3());
    md.set(f.moon.x, f.moon.y, f.moon.z).normalize();
    mix2('top', sk, u.uTop.value); mix2('mid', sk, u.uMid.value); mix2('hor', sk, u.uHor.value); mix2('low', sk, u.uLow.value);
    mix2('lit', sk, u.uLit.value); mix2('shade', sk, u.uShade.value);
    u.uTime.value = t; u.uStars.value = sk.stars; u.uWarm.value = sk.warm; u.uGlow.value = sk.glow; u.uMoon.value.copy(md);
    st.sky.position.copy(cam.position);
    if (H.scene.fog) mix2('fog', sk, H.scene.fog.color);
    if (st.sun) { mix2('key', sk, st.sun.color); st.sun.intensity = mixS(PAL.dusk.keyI, PAL.night.keyI, sk); }
    if (st.hemi) { mix2('hemiA', sk, st.hemi.color); mix2('hemiB', sk, st.hemi.groundColor); st.hemi.intensity = mixS(PAL.dusk.hemiI, PAL.night.hemiI, sk); }
    if (!st.canvas) st.canvas = doc.querySelector('canvas');
    if (++st.tick % 30 === 1) paint(); // anything planted or loaded since the last pass
  }
  // Screen-space moon guard for the sprite actors (the Points do the same in their shader).
  function moonGuard(cam, halfH) {
    var md = st.md, v = st.mv || (st.mv = new T.Vector3());
    v.copy(md).multiplyScalar(50).add(cam.position).project(cam);
    var r = Math.tan(0.075) / halfH, vh = st.canvas ? st.canvas.clientHeight || root.innerHeight : root.innerHeight;
    if (v.z > 1 || v.z < -1) { st.moonU.value.set(0, 9, 0, vh); return; }
    st.moonU.value.set(v.x, v.y, r, vh); st.aspectU.value = cam.aspect;
  }
  var wpos = null;
  function spriteFade(o, alpha, cam, halfH) {
    // returns alpha faded so the sprite's own disc never reaches the guard ring round the moon
    if (alpha <= 0.002) return 0;
    o.updateMatrixWorld(); o.getWorldPosition(wpos);
    var dist = wpos.distanceTo(cam.position); wpos.project(cam);
    var m = st.moonU.value, sr = Math.max(o.scale.x, o.scale.y) * 0.5 * (o.parent ? o.parent.matrixWorld.getMaxScaleOnAxis() : 1) / (Math.max(dist, 0.01) * halfH);
    var dm = Math.hypot((wpos.x - m.x) * cam.aspect, wpos.y - m.y), rr = m.z + sr, a = alpha * (m.z ? (dm <= rr ? 0 : ease(clamp((dm - rr) / (rr * 0.35 + 0.02), 0, 1))) : 1);
    if (a > 0.02 && m.z) st.moonGap = Math.min(st.moonGap, dm - rr);
    return a;
  }
  var tmpS = {};
  function applyActors(f, t, cam, halfH, top) {
    var i, k, set = st.set, cab = set && set.cabinAt;
    wpos = wpos || new T.Vector3();
    if (!st.md) return;
    moonGuard(cam, halfH); st.moonGap = 9;
    // lamplight the flakes catch: the lit lanterns and the window
    for (i = 0; i < 7; i++) {
      if (i < st.lanterns.length) { var Lp = st.lanterns[i].g.position; st.lampV[i].set(Lp.x, Lp.y + 0.3, Lp.z, f.lanterns[i].lit * 0.9); }
      else if (i === 6 && cab) st.lampV[i].set(cab.x + 0.28, top + 0.5, cab.z + 0.75, 0.6 + 0.4 * f.cabin.window);
      else st.lampV[i].w = 0;
    }
    // ignition sparks
    var sp = st.sparks.geometry.attributes, sc = (st.canvas ? st.canvas.height : root.innerHeight) / (2 * halfH);
    st.sparks.userData.u.uScale.value = st.flies.userData.u.uScale.value = sc;
    for (i = 0; i < st.lanterns.length; i++) {
      var LP = st.lanterns[i].g.position, ls = st.lanterns[i].g.scale.x;
      for (k = 0; k < SPARKS; k++) {
        var j = i * SPARKS + k; sparkAt(i, k, t, tmpS);
        sp.position.setXYZ(j, LP.x + tmpS.x * ls, LP.y + tmpS.y * ls, LP.z + tmpS.z * ls); sp.aAlpha.setX(j, tmpS.a); sp.aSize.setX(j, 0.07 * tmpS.s);
      }
    }
    sp.position.needsUpdate = sp.aAlpha.needsUpdate = sp.aSize.needsUpdate = true;
    // fireflies
    var fa = st.flies.geometry.attributes;
    for (i = 0; i < FLIES; i++) { var fl = f.flies[i]; fa.position.setXYZ(i, fl.x, top + fl.y, fl.z); fa.aAlpha.setX(i, fl.a); fa.aSize.setX(i, 0.16 * fl.s); }
    fa.position.needsUpdate = fa.aAlpha.needsUpdate = fa.aSize.needsUpdate = true;
    // chimney smoke (chimney top: cabin-local (.35, 1.48, -.15))
    for (i = 0; i < st.smoke.length; i++) {
      var sm = f.smoke[i], S = st.smoke[i];
      if (!cab) { S.visible = false; continue; }
      S.visible = true; S.position.set(cab.x + 0.35 + sm.x, top + 1.5 + sm.y, cab.z - 0.15 + sm.z); S.scale.set(sm.s * 1.15, sm.s, 1);
      S.material.color.setHex(0xd4dbee).lerp(tmpB.setHex(0xffd9a8), sm.warm * 0.6);
      S.material.opacity = spriteFade(S, sm.a, cam, halfH);
    }
    // sky lanterns from earlier chapters
    for (i = 0; i < st.skyL.length; i++) {
      var sl = f.skyLanterns[i], B = st.skyL[i];
      B.body.position.set(sl.x, top + sl.y, sl.z); B.body.scale.set(sl.s * 0.75, sl.s, 1);
      B.halo.position.copy(B.body.position); B.halo.scale.setScalar(sl.s * 2.6);
      var la = spriteFade(B.halo, sl.a, cam, halfH); B.body.material.opacity = la; B.halo.material.opacity = la * 0.55;
    }
    // the window's light on the snow, and the kittens curled up in it
    if (cab) { st.pool.position.set(cab.x - 0.25, top + 0.03, cab.z + 1.05); st.pool.scale.set(2.4, 1.5, 1); st.pool.material.opacity = f.cabin.pool; }
    for (i = 0; i < st.kits.length; i++) poseKitten(st.kits[i], f.kittens[i], top, t);
    if (!st.shade && root.GardenCatShade) st.shade = root.GardenCatShade.create(st.g, 0x101836, { tag: 'l6-cutscene' });
    if (st.shade) {
      var gy = set && set.groundY ? set.groundY : top;
      st.shade.begin();
      for (i = 0; i < st.kits.length; i++) st.shade.addCat(st.kits[i].root, st.kits[i].owner || st.kits[i], gy, { scale: 0.56 });
      st.shade.end();
    }
  }
  function isOpen() { return state === 'playing' || state === 'paused' || state === 'ended'; }
  function stageTick() {
    if (!isOpen()) { exitStage(); return; }
    var t = time();
    enterStage();
    if (staged) applyStage(t);
  }
  // Chain onto gameplay.js the way the other modules do: the hooks arrive once, then one call per frame.
  var GP = root.GardenPlay;
  if (GP && doc) {
    var gpInit = GP.init, gpUpdate = GP.update;
    GP.init = function (hooks) { gpInit.apply(GP, arguments); H = hooks; T = hooks.THREE; };
    GP.update = function () { gpUpdate.apply(GP, arguments); if (H) stageTick(); };
  }
  try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) soft = 0.3; } catch (e) { soft = 1; }

  /* ------------------------------- DOM ------------------------------- */
  var CSS = [
    '#l6cs{position:fixed;top:0;left:0;right:0;bottom:0;z-index:60;overflow:hidden;color:#fff;touch-action:none;',
    '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
    '#l6cs.hidden{display:none}',
    // The veil washes the live island with a cold night colour; warm only near the bottom (the lamplit snow).
    '#l6csVeil{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;',
    'background:linear-gradient(180deg,#141c48 0%,#3c4c88 55%,#b49a84 100%)}',
    // Paper grain and a cool uneven edge: the frame reads as winter watercolour on cold-pressed paper.
    '#l6csPaper{position:fixed;top:0;left:0;right:0;bottom:0;z-index:59;pointer-events:none;opacity:.68;mix-blend-mode:multiply;background-size:240px 240px}',
    '#l6csEdge{position:fixed;top:0;left:0;right:0;bottom:0;z-index:59;pointer-events:none;mix-blend-mode:multiply;',
    'background:radial-gradient(ellipse at 50% 44%,rgba(150,160,200,0) 52%,rgba(52,62,112,.45) 100%);box-shadow:inset 0 0 80px rgba(30,38,84,.4)}',
    '.l6cs-bar{position:absolute;left:0;right:0;height:7%;background:#10162c;pointer-events:none}',
    '#l6csTop{top:0;transform-origin:50% 0}#l6csBottom{bottom:0;transform-origin:50% 100%}',
    '#l6csCaption{position:absolute;left:5%;right:5%;bottom:14.5%;text-align:center;font-size:17px;line-height:1.7;letter-spacing:1.5px;white-space:nowrap;',
    'padding:14px 0 12px;color:#fffdf6;text-shadow:0 1px 2px rgba(16,20,48,.9),0 0 10px rgba(24,30,70,.8);pointer-events:none;',
    'background:radial-gradient(ellipse at 50% 50%,rgba(20,26,60,.5) 0%,rgba(20,26,60,.3) 45%,rgba(20,26,60,0) 72%)}',
    '#l6csSkip{position:absolute;top:12px;top:calc(12px + env(safe-area-inset-top));right:12px;right:calc(12px + env(safe-area-inset-right));',
    'min-width:64px;min-height:44px;padding:0 16px;border-radius:22px;font:inherit;font-size:14px;letter-spacing:3px;color:#fffaf0;cursor:pointer;',
    'background:rgba(62,74,124,.34);border:1px solid rgba(255,238,214,.5);box-shadow:0 4px 18px rgba(16,20,48,.3);',
    '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    '#l6csSkip:active{background:rgba(100,112,164,.46)}',
    // Everything but the canvas and the cutscene steps aside, so the island reads as a film frame.
    'body.l6cs-on>:not(canvas):not(#l6cs):not(.l6cs-paint){visibility:hidden!important}',
    '.l6cs-paint.hidden{display:none}',
    '#l6csEnd{position:absolute;left:0;right:0;top:17%;text-align:center;pointer-events:none}',
    '#l6csTitle{font-family:"Songti SC","Noto Serif CJK SC","Source Han Serif SC",STSong,serif;font-size:32px;font-weight:600;letter-spacing:8px;text-indent:8px;',
    'text-shadow:0 1px 3px rgba(16,20,48,.85),0 0 22px rgba(255,214,150,.6),0 2px 12px rgba(24,30,70,.7)}',
    '#l6csRule{width:132px;height:1px;margin:16px auto 0;background:linear-gradient(90deg,transparent,rgba(255,236,196,.9),transparent)}',
    '#l6csSub{margin-top:14px;font-size:17px;letter-spacing:14px;text-indent:14px;opacity:.96;text-shadow:0 1px 2px rgba(16,20,48,.85),0 1px 10px rgba(24,30,70,.7)}',
    '#l6csGo{position:absolute;left:50%;bottom:10%;transform:translateX(-50%);min-width:168px;min-height:44px;padding:0 26px;border-radius:24px;font:inherit;font-size:15px;letter-spacing:5px;color:#fffaf0;',
    'cursor:pointer;pointer-events:auto;background:rgba(48,58,108,.58);border:1px solid rgba(255,236,196,.66);text-shadow:0 1px 2px rgba(16,20,48,.8);',
    '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:l6csPulse 2.4s ease-in-out infinite}',
    '#l6csGo.hidden,#l6csSkip.hidden{display:none}',
    '@keyframes l6csPulse{0%,100%{opacity:.62}50%{opacity:1}}',
    '#l6csClock{position:absolute;left:12px;left:calc(12px + env(safe-area-inset-left));bottom:10px;bottom:calc(10px + env(safe-area-inset-bottom));',
    'font-size:11px;letter-spacing:1px;opacity:.55;pointer-events:none;font-variant-numeric:tabular-nums}',
    '#l6csClock.hidden{display:none}',
    '@media (orientation:landscape) and (max-height:480px){#l6csCaption{bottom:13%;font-size:14px}#l6csTitle{font-size:24px}',
    '#l6csEnd{top:12%}#l6csRule{margin-top:8px}#l6csSub{margin-top:8px;font-size:14px}#l6csGo{bottom:11%;left:auto;right:5%;transform:none}.l6cs-bar{height:9%}}',
    '@media (orientation:portrait) and (max-width:370px){#l6csTitle{font-size:29px;letter-spacing:7px;text-indent:7px}#l6csSub{margin-top:10px;font-size:16px}}',
    '@media (prefers-reduced-motion:reduce){#l6csGo{animation:none}}'
  ].join('');

  // Procedural paper (cold-pressed "tooth": fine speckle, fibres, faint brush streaks); drawn once, tiled by CSS.
  function paperTexture() {
    try {
      var c = doc.createElement('canvas'), S = 240, g, i, seed = 37;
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
    var style = doc.createElement('style'); style.id = 'l6csStyle'; style.textContent = CSS;
    doc.head.appendChild(style);
    var box = doc.createElement('div'); box.id = 'l6cs'; box.className = 'hidden';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', TITLE);
    box.innerHTML = '<div id="l6csVeil"></div>' +
      '<div id="l6csTop" class="l6cs-bar"></div><div id="l6csBottom" class="l6cs-bar"></div>' +
      '<div id="l6csCaption"></div>' +
      '<div id="l6csEnd"><div id="l6csTitle">' + TITLE + '</div><div id="l6csRule"></div><div id="l6csSub">' + SUBTITLE + '</div></div>' +
      '<button id="l6csGo" class="hidden" type="button">' + CONTINUE + '</button>' +
      '<button id="l6csSkip" type="button" aria-label="跳过过场动画">' + SKIP + '</button>' +
      '<div id="l6csClock"></div>';
    doc.body.appendChild(box);
    el = { box: box };
    var layers = ['Edge', 'Paper'];
    for (var p = 0; p < layers.length; p++) { var layer = doc.createElement('div'); layer.id = 'l6cs' + layers[p]; layer.className = 'l6cs-paint hidden'; doc.body.insertBefore(layer, box); el[layers[p]] = layer; }
    var ids = ['Veil', 'Top', 'Bottom', 'Caption', 'End', 'Go', 'Skip', 'Clock'];
    for (var i = 0; i < ids.length; i++) el[ids[i]] = doc.getElementById('l6cs' + ids[i]);
    paperTexture();
    showClock = query('csclock') === '1';
    if (!showClock) el.Clock.className = 'hidden';
    // The box is an input shield: nothing underneath is tappable while the cutscene is up.
    var kinds = ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'wheel'];
    for (i = 0; i < kinds.length; i++) box.addEventListener(kinds[i], function (e) { e.stopPropagation(); });
    box.addEventListener('click', function (e) { stop(e); proceed(); });
    el.Skip.addEventListener('click', function (e) { stop(e); skip(); });
    el.Go.addEventListener('click', function (e) { stop(e); proceed(); });
    ready = true;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function render() {
    var t = time();
    if (!el) return;
    var open = isOpen();
    el.box.className = open ? '' : 'hidden';
    el.Paper.className = el.Edge.className = open ? 'l6cs-paint' : 'l6cs-paint hidden';
    if (!open) return;
    var f = frame(t, true);
    el.Veil.style.opacity = f.veil.toFixed(3);
    el.Top.style.transform = el.Bottom.style.transform = 'scaleY(' + f.bars.toFixed(3) + ')';
    if (el.Caption.textContent !== f.caption) el.Caption.textContent = f.caption;
    el.Caption.style.opacity = f.captionAlpha.toFixed(3);
    el.End.style.opacity = f.title.toFixed(3);
    el.End.style.transform = 'translateY(' + ((1 - f.title) * 10).toFixed(1) + 'px)';
    el.Go.className = f.canContinue ? '' : 'hidden';
    el.Skip.className = f.canContinue ? 'hidden' : '';
    var s = Math.floor(t);
    if (showClock) el.Clock.textContent = two(Math.floor(s / 60)) + ':' + two(s % 60) + ' / ' + two(Math.floor(DURATION / 60)) + ':' + two(DURATION % 60) + ' · ' + f.beat;
  }
  function loop() {
    raf = 0;
    render();
    if (state === 'playing' && root.requestAnimationFrame) raf = root.requestAnimationFrame(loop);
  }
  function run() {
    render();
    if (!doc) return;
    if (!raf && root.requestAnimationFrame) raf = root.requestAnimationFrame(loop);
    // Background tabs throttle rAF; the timer still lands the end card on time.
    if (!ticker && root.setInterval) ticker = root.setInterval(function () {
      render();
      if (state !== 'playing') { root.clearInterval(ticker); ticker = 0; }
    }, 250);
  }

  /* ------------------------------- API ------------------------------- */
  // The score lives in l6-cutscene-music.js (window.__l6Score); muted runs never start it.
  function score() { return root.__l6Score || null; }
  function play(o) {
    opts = o || {};
    if (opts.muted !== undefined) muted = !!opts.muted;
    scored = !muted && !!score() && !!score().start();
    build();
    base = clamp(+opts.from || 0, 0, DURATION); anchor = clock(); done = false; state = 'playing';
    run();
    return true;
  }
  function seek(t) {
    t = clamp(+t || 0, 0, DURATION);
    build();
    var running = state === 'playing' || state === 'ended';
    base = t; anchor = clock();
    if (t >= DURATION) reach();
    else state = running ? 'playing' : 'paused'; // seeking a closed cutscene shows a still frame
    if (scored && score().sync) score().sync();
    run();
    return t;
  }
  function skip() {
    if (state !== 'playing' && state !== 'paused') return false;
    reach();
    if (scored && score().settle) score().settle();
    render();
    return true;
  }
  function pause() { if (state !== 'playing') return false; base = time(); if (state === 'playing') state = 'paused'; render(); return true; }
  function resume() { if (state !== 'paused') return false; anchor = clock(); state = 'playing'; run(); return true; }
  function close() {
    if (state === 'idle' || state === 'closed') return false;
    state = 'closed'; opts = {};
    if (scored) { scored = false; if (score().stop) score().stop(); }
    if (doc) exitStage();
    render();
    return true;
  }
  // Tap-to-continue: only from the end card, and not from the same tap that skipped.
  function proceed(force) {
    if (state !== 'ended') return false;
    if (!force && clock() - endedAt < CONTINUE_GUARD_MS) return false;
    var cb = opts.onContinue;
    close();
    if (typeof cb === 'function') cb();
    return true;
  }

  var api = {
    play: play, skip: skip, seek: seek, time: time,
    duration: function () { return DURATION; },
    playing: function () { time(); return state === 'playing'; },
    finished: function () { time(); return done; },
    ready: function () { return ready; },
    // True from play() until close(): journey.js treats the film like an open dialog (no gameplay input).
    busy: function () { time(); return isOpen(); },
    // True while the stage owns the island: journey.js freezes the gameplay chapters for that time.
    staged: function () { return staged; },
    stage: function () {
      return { staged: staged, reduced: soft < 1, toon: painted.length, set: !!(st && st.set), lanterns: st ? st.lanterns.length : 0,
        snow: st ? st.snow.geometry.attributes.position.count : 0, sky: !!(st && st.sky.visible), hidden: kept ? kept.hidden.length : 0,
        camera: H ? H.camera.position.toArray().map(function (v) { return +v.toFixed(3); }) : null };
    },
    pause: pause, resume: resume, close: close, proceed: proceed,
    state: function () { time(); return state; },
    beat: function () { return beatAt(time()).id; },
    beats: function () { return BEATS.map(function (b) { return { id: b.id, t0: b.t0, t1: b.t1, caption: b.caption }; }); },
    frame: function (t) { return frame(t === undefined ? time() : clamp(+t || 0, 0, DURATION)); },
    text: function () { return { title: TITLE, subtitle: SUBTITLE, cont: CONTINUE, skip: SKIP }; },
    layout: function () { return { kittens: KITS.slice(), kittenT: KIT_T, kittenStep: KIT_STEP, flies: FLIES, skyLanterns: SKYL, smoke: SMOKE, lanterns: LANTERNS, lanternT: LANT_T, lanternStep: LANT_STEP, cam: CAM.map(function (k) { return k.t; }), titleAt: TITLE_AT,
      arrive: KITS.map(function (k, i) { return KIT_T + i * KIT_STEP + kitDur(i); }), swell: [SWELL_T0, SWELL_T1] }; },
    lantern: function (i, t) { return lanternAt(clamp(i | 0, 0, LANTERNS - 1), +t || 0, {}); },
    kitten: function (i, t) { return kittenAt(clamp(i | 0, 0, KITS.length - 1), +t || 0, {}); },
    spark: function (i, k, t) { return sparkAt(i | 0, k | 0, +t || 0, {}); },
    smoke: function (j, t) { return smokeAt(j | 0, +t || 0, {}); },
    grid: function () { return { bpm: BPM, beat: BEAT, scoreBpm: SCORE_BPM, scoreBeat: 60 / SCORE_BPM, meter: METER, bar: METER * 60 / SCORE_BPM }; },
    camera: function (t) { return cameraAt(clamp(+t || 0, 0, DURATION)); },
    // What is actually on stage this frame: for the seek/determinism checks.
    probe: function () {
      if (!st || !staged) return null;
      // the camera in island coordinates (the island itself bobs on the game clock; the film rides on it)
      return { camera: H.island.worldToLocal(H.camera.position.clone()).toArray().map(function (v) { return +v.toFixed(4); }), snowTime: st.snowU.uTime.value, lanterns: st.lanterns.map(function (L) { return [L.halo.material.opacity, L.hole.color.getHex()]; }),
        window: st.set && st.set.windowGlow ? st.set.windowGlow.material.opacity : null,
        kittens: st.kits.map(function (K) { return { id: K.id, model: !!K.owner, x: +K.root.position.x.toFixed(4), z: +K.root.position.z.toFixed(4), yaw: +K.root.rotation.y.toFixed(4),
          walk: K.owner && K.owner.catWalkAction && K.owner.catWalkActive ? +K.owner.catWalkAction.time.toFixed(4) : -1 }; }),
        smoke: st.smoke.map(function (S) { return +S.material.opacity.toFixed(4); }), moonGap: st.moonGap,
        sparks: Array.prototype.slice.call(st.sparks.geometry.attributes.aAlpha.array).map(function (v) { return +v.toFixed(4); }) };
    },
    // Screen boxes (CSS px) of the actors this frame, for readability checks: kittens, lanterns, cabin window, moon.
    actors: function () {
      if (!st || !staged) return null;
      var cam = H.camera, v = new T.Vector3(), W = root.innerWidth, Hh = root.innerHeight;
      function box(o, dy) {
        var b = new T.Box3().setFromObject(o), pts = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        if (b.isEmpty()) { o.getWorldPosition(v); b.setFromCenterAndSize(v, new T.Vector3(0.1, dy || 0.1, 0.1)); }
        for (var q = 0; q < 8; q++) { v.set(q & 1 ? b.max.x : b.min.x, q & 2 ? b.max.y : b.min.y, q & 4 ? b.max.z : b.min.z).project(cam);
          var x = (v.x + 1) * W / 2, y = (1 - v.y) * Hh / 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        return { x: +x0.toFixed(1), y: +y0.toFixed(1), w: +(x1 - x0).toFixed(1), h: +(y1 - y0).toFixed(1), cx: +((x0 + x1) / 2).toFixed(1), cy: +((y0 + y1) / 2).toFixed(1) };
      }
      var m = st.moonU.value;
      return { kittens: st.kits.map(function (K) { var b = box(K.inner); b.id = K.id; b.visible = K.root.visible; return b; }),
        lanterns: st.lanterns.map(function (L) { var b = box(L.g); b.halo = +L.halo.material.opacity.toFixed(3); return b; }),
        window: st.set && st.set.windowGlow ? box(st.set.windowGlow) : null,
        moon: { x: (m.x + 1) * W / 2, y: (1 - m.y) * Hh / 2, r: m.z * Hh / 2 },
        calls: root.__l3Render && root.__l3Render.info ? root.__l3Render.info.render.calls : -1 };
    },
    muted: function () { return muted; },
    scored: function () { return scored; },
    // In-game hook switch; session-only, never saved. On by default, ?l6cutscene=0 keeps the old 7s finale and card.
    enabled: function () { return enabled; },
    setEnabled: function (v) { enabled = !!v; return enabled; },
    _setClock: function (fn) { clock = fn; }
  };
  root.__l6Cutscene = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  enabled = query('l6cutscene') !== '0';
  muted = query('mute') === '1';
  if (!doc) return;
  function boot() {
    build();
    if (query('cutscene') !== 'l6') return;
    // Standalone preview: muted starts at once (headless capture), otherwise on the first gesture.
    if (muted) { play({ source: 'preview', muted: true }); return; }
    var kinds = ['pointerdown', 'touchstart', 'keydown'];
    function first() {
      for (var i = 0; i < kinds.length; i++) doc.removeEventListener(kinds[i], first, true);
      if (state === 'idle') play({ source: 'preview' });
    }
    for (var i = 0; i < kinds.length; i++) doc.addEventListener(kinds[i], first, true);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);


  } finally {
    if (__gp) {
      window.__l6CsHooks = { init: __gp.init, tick: __gp.update };
      __gp.init = __si; __gp.update = __su;
    }
  }
})();
