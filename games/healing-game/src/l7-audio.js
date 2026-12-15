/* 「春风纸鸢」. The 16-bar D Lydian loop from l7-music.py, arranged for the
 * island's felt piano, harp and voices. GardenAudio owns the clock, fades,
 * switches and mixer. Only a gust value passes from the chapter to the track. */
(function (window) {
  'use strict';
  var GA = window.GardenAudio, M = window.__music2, K = GA && GA.kit, V = M && M.voices;
  if (!K || !V || !M.register) return;

  var muted = /[?&]mute=1(?:&|$)/.test(window.location.search), gust = 0, noise = null;
  var bass = [38, 38, 47, 49, 38, 38, 42, 40]; // Dmaj7, E/D, Bm7, A/C#, Dmaj7, E/D, F#m7, E
  var voice = [74, 76, 74, 73, 74, 76, 73, 71, 74, 76, 74, 73, 78, 76, 73, 71];

  // Overlap a finite breath per bar. On a track change there is no looping
  // source, extra clock or asynchronous download left to cancel.
  function breeze(t, s, bar, out, p) {
    var ctx = GA.context();
    if (!p.wind) p.wind = K.gain(0, out);
    p.wind.gain.setTargetAtTime(0.013 + 0.12 * gust * gust, t, 0.22);
    if (s) return;
    if (!noise) {
      noise = ctx.createBuffer(2, 44100, 22050);
      for (var c = 0; c < 2; c++) {
        var d = noise.getChannelData(c);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
    }
    var src = ctx.createBufferSource(), gain = K.gain(0, p.wind);
    var band = K.filt('bandpass', 560, 0.85, gain), low = K.filt('lowpass', 1350, 0.5, band);
    src.buffer = noise;
    src.loop = true;
    src.connect(low);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.7);
    gain.gain.setValueAtTime(1, t + bar);
    gain.gain.linearRampToValueAtTime(0, t + bar + 0.7);
    src.onended = function () { src.disconnect(); low.disconnect(); band.disconnect(); gain.disconnect(); };
    src.start(t, K.rnd(0, 1.9));
    src.stop(t + bar + 0.75);
  }

  M.register({
    id: 'springkite', name: '春风纸鸢', key: 62, bpm: 64, swing: 0, delay: 0.14, level: 1.6,
    prog: [[0, 'maj7'], [2, 'maj'], [9, 'm7'], [7, 'maj'], [0, 'maj7'], [2, 'maj'], [4, 'm7'], [2, 'maj']],
    mel: ['3---2---', '..4-5---', '6---3---', '2-------', '3-5---7-', '6---4---', '5---3-2-', '2-------',
          '3---5-8-', '9---6---', '5-3---1-', '2---5---', '7-8---5-', '6---4-2-', '3---2---', '2-------'],
    play: function (t, s, bar, ch, sd, p) {
      if (muted || p.until < Infinity) return;
      var out = V.bus(p, 2700), b = bar % 16, dur = sd * 16, n = ch.notes;
      breeze(t, s, dur, out, p);
      if (s === 0) {
        V.padTone('warm', t, bass[b % 8], 0.078, dur, 1.1, 1.8, out);
        for (var i = 0; i < 3; i++) V.padTone('warm', t + 0.08 * i, n[i] + 12, 0.054, dur, 1.6, 1.8, out);
        if (b >= 4) V.choir(t + 0.14, [voice[b]], b < 8 ? 0.022 : 0.035, dur - 0.3, 1.3, 1.6, out, b < 8 ? 'oo' : 'ah');
      }
      var mn = K.melNote(this, bar, s, sd);
      if (mn) {
        var m = mn.m + (mn.m === 67 ? 1 : 0); // raised fourth, G sharp
        if (p.loop % 3 === 1 && b < 8) V.harp(t, m + 12, 0.17, out);
        else V.felt(t, m + 12, b < 4 ? 0.155 : 0.19, out);
      } else if (s === 10 || (b >= 8 && (s === 2 || s === 6))) {
        V.harp(t, n[s === 10 ? 2 : s === 2 ? 0 : 1] + 12, 0.078, out);
      }
    }
  });

  // The box and piano follow the key of any track chosen with 切换曲目.
  var phrases = { pickup: [0, 2], snap: [1, 3], tie: [2, 3, 5], letter: [0, 2, 3, 5] };
  window.SpringAudio = {
    setWind: function (g) { gust = Math.min(1, Math.abs(+g || 0)); },
    play: function (name, index) {
      var out = !muted && GA.sfxOut(), ctx = GA.context(), i = index || 0;
      if (!out || !ctx || ctx.state !== 'running') return;
      if (name === 'whoosh') K.brush(ctx.currentTime, 0.12, 0.94, 960, out, 'lowpass');
      else if (name === 'flutter') K.brush(ctx.currentTime, 0.055, 0.3, 540, out);
      else if (name === 'ring') GA.melody([i % 5, i % 5 + 2], 0.09, false);
      else if (phrases[name]) GA.melody(phrases[name], 0.115, name !== 'pickup');
    }
  };
})(window);
