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
