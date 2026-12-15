/* =====================================================================
 * l7-host.js — glue between the L7 modules and the hg-l6 game shell.
 * (Added file; it was not on the original list but the music/sfx/film
 *  hand-off needs one home.)
 *
 *  - WebAudio engine for l7-bgm (loop), l7-wind (loop, gain follows gust),
 *    l7-clear (one-shot). Audio data comes from window.HGL7AudioData
 *    (scripts/l7-music.py --data-js). Context is created lazily and resumed
 *    on the first touch (QQ/iOS autoplay rule). Decoding uses atob, no fetch.
 *  - Synth SFX (no assets): pickup snap tie whoosh flutter ring letter chime.
 *  - enter(api) mounts the chapter; on completion it marks the save, plays the
 *    clear film, then the holographic card, then exits.
 *
 *  api = { root, save:{get,set}, muteHostMusic(bool), markCleared(summary), afterSave(cb),
 *          showCard(id, done), exit() }   (all optional; wired by scripts/l7-chapter-v97.py
 *          inside GardenJourney: save -> journey S.spring + save(), card -> __holoCards.reveal(7))
 *  The game's own audio graph is reused when it exists (GardenAudio.context(): one unlocked
 *  context on iOS/QQ), and the player's 音乐 / 音效 switches and ?mute=1 are respected.
 * ===================================================================== */
(function (global) {
  'use strict';

  var AC = global.AudioContext || global.webkitAudioContext;
  var ctx = null, master = null, wanted = null, src = {}, windG = null, bufs = {}, loading = {}, noiseBuf = null, apiRef = null;

  var MUTED = /[?&]mute=1(?:&|$)/.test(location.search);
  function GA() { return global.GardenAudio || null; }
  function musicOn() { var g = GA(); return !MUTED && (!g || !g.isMusicOn || g.isMusicOn()); }
  function sfxOn() { var g = GA(); return !MUTED && (!g || !g.isSfxOn || g.isSfxOn()); }
  function ensure() {
    if (ctx) return ctx;
    var g = GA(), shared = null;
    try { shared = g && g.context ? g.context() : null; } catch (e) { shared = null; }
    if (shared) ctx = shared;
    else {
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    return ctx;
  }
  function b64ToBuf(uri) {
    var bin = atob(uri.split(',')[1]), n = bin.length, u = new Uint8Array(n), i;
    for (i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function load(key, cb) {
    var d = global.HGL7AudioData;
    if (bufs[key]) { cb(bufs[key]); return; }
    if (!d || !d[key] || !ensure()) return;
    if (loading[key]) { loading[key].push(cb); return; }
    loading[key] = [cb];
    var done = function (b) { bufs[key] = b; var q = loading[key]; loading[key] = null; for (var i = 0; i < q.length; i++) q[i](b); };
    var fail = function () { loading[key] = null; };
    var srcVal = d[key];
    try {
      if (typeof srcVal === 'string' && srcVal.indexOf('data:') === 0) {
        ctx.decodeAudioData(b64ToBuf(srcVal), done, fail);
      } else if (typeof srcVal === 'string' && global.fetch) {
        global.fetch(srcVal).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.arrayBuffer();
        }).then(function (ab) {
          ctx.decodeAudioData(ab, done, fail);
        }).catch(fail);
      } else { fail(); }
    } catch (e) { fail(); }
  }
  function running() { return ctx && ctx.state === 'running'; }
  function resume(cb) {
    if (!ensure()) return;
    var check = function () { if (running() && cb) { var f = cb; cb = null; f(); } };
    try { var p = ctx.resume(); if (p && p.then) p.then(check, function () { }); } catch (e) { }
    check();
  }

  /* ---- music ---- */
  function fadeOut(key, tau) {
    var o = src[key]; if (!o) return; delete src[key];
    try { o.g.gain.setTargetAtTime(0, ctx.currentTime, tau || 0.4); } catch (e) { }
    setTimeout(function () { try { o.s.stop(); } catch (e) { } }, 2500);
    if (key === 'wind') windG = null;
  }
  function startLoop(key, vol, tau, loopSec) {
    if (src[key]) return;
    load(key, function (buf) {
      if (src[key] || !wanted || wanted === 'l7-clear') return;
      var s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(buf.duration, loopSec || buf.duration);
      g.gain.value = 0; s.connect(g); g.connect(master); s.start(0);
      g.gain.setTargetAtTime(vol, ctx.currentTime, tau);
      src[key] = { s: s, g: g };
      if (key === 'wind') windG = g;
    });
  }
  function startClear() {
    fadeOut('bgm', 0.5); fadeOut('wind', 0.5);
    if (src.clear) return;
    load('clear', function (buf) {
      if (wanted !== 'l7-clear' || src.clear) return;
      var s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; g.gain.value = 0.95; s.connect(g); g.connect(master); s.start(0);
      src.clear = { s: s, g: g };
    });
  }
  var meta = function () { return (global.HGL7AudioData && global.HGL7AudioData.meta) || {}; };

  var music = {
    play: function (name) {
      wanted = name; if (!musicOn() || !ensure()) return;
      resume(function () {
        if (wanted !== name) return;
        if (name === 'l7-clear') startClear();
        else {
          var m = meta();
          startLoop('bgm', 0.8, 0.8, m.bgm && m.bgm.loopSec);
          startLoop('wind', 0.03, 0.5, m.wind && m.wind.loopSec);
        }
      });
    },
    stop: function () {
      wanted = null; if (!ctx) return;
      fadeOut('bgm', 0.5); fadeOut('wind', 0.4); fadeOut('clear', 0.5);
    },
    setWind: function (g) {                                   // gust 0..1 -> wind-bed gain
      if (windG && ctx) { try { windG.gain.setTargetAtTime(0.03 + 0.42 * g * g, ctx.currentTime, 0.25); } catch (e) { } }
    }
  };

  /* ---- synth sfx ---- */
  function tone(f, t0, dur, type, gain) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + t0;
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(f0, f1, dur, gain) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noiseBuf; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  var CHIME = [1174.66, 1479.98, 1760.0];
  var SFX = {
    pickup: function () { tone(880, 0, 0.18, 'sine', 0.18); tone(1320, 0.08, 0.25, 'sine', 0.14); },
    snap: function () { tone(660, 0, 0.12, 'triangle', 0.2); tone(990, 0.05, 0.3, 'sine', 0.12); },
    tie: function () { tone(784, 0, 0.15, 'sine', 0.16); tone(1047, 0.1, 0.3, 'sine', 0.16); },
    whoosh: function () { noise(300, 2200, 0.9, 0.25); },
    flutter: function () { noise(200, 500, 0.25, 0.12); },
    ring: function () { tone(1174.66, 0, 0.9, 'sine', 0.18); tone(1760, 0, 0.6, 'sine', 0.08); },
    letter: function () { var f = [587.33, 739.99, 880, 1174.66], i; for (i = 0; i < 4; i++) tone(f[i], i * 0.09, 0.5, 'sine', 0.14); },
    chime: function (i) { var f = CHIME[(i || 0) % 3]; tone(f, 0, 1.8, 'sine', 0.2); tone(f * 2.76, 0, 0.8, 'sine', 0.05); }
  };
  var sfx = { play: function (name, i) { if (!sfxOn() || !running() || !SFX[name]) return; try { SFX[name](i); } catch (e) { } } };

  function unlock() {
    if (!ensure()) return;
    try { var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { }
    resume(function () { if (wanted) music.play(wanted); });
  }
  document.addEventListener('visibilitychange', function () {
    if (!ctx || (GA() && ctx === GA().context())) return;      // the shared context is suspended by the game itself
    try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch (e) { }
  });

  /* ---- the island's own music steps aside while level 7 plays ---- */
  var hostWrapped = false, hostQuiet = false;
  function quietHost(on) {
    var g = GA(); if (!g) return;
    if (!hostWrapped && g.startMusic && g.setMusic) {
      hostWrapped = true;
      var start0 = g.startMusic, set0 = g.setMusic;
      g.startMusic = function () { if (hostQuiet) return; return start0.apply(g, arguments); };
      g.setMusic = function (v) {
        var out = set0.apply(g, arguments);
        if (hostQuiet) { try { g.stopMusic(); } catch (e) { } if (v && wanted) music.play(wanted); else if (!v) { var w = wanted; music.stop(); wanted = w; } }
        return out;
      };
    }
    hostQuiet = !!on;
    try { if (on) g.stopMusic(); else if (g.isMusicOn && g.isMusicOn()) g.startMusic(); } catch (e) { }
  }

  /* ---- level flow ---- */
  /* ---- holo card face: the film's last wide shot, painted from the chapter art (360x504, like a film still) ---- */
  function paintFace() {
    try {
      var W = 360, H = 504, c = document.createElement('canvas'); c.width = W; c.height = H;
      var g = c.getContext('2d'), i, gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#2a2f6b'); gr.addColorStop(0.42, '#7b5aa6'); gr.addColorStop(0.74, '#f0a1a8'); gr.addColorStop(1, '#ffd7a8');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      var rnd = 7; function r() { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }
      g.fillStyle = 'rgba(255,250,232,.8)';
      for (i = 0; i < 40; i++) { var sx = r() * W, sy = r() * H * 0.45; g.beginPath(); g.arc(sx, sy, 0.6 + r() * 1.3, 0, 6.283); g.fill(); }
      var st = g.createRadialGradient(262, 78, 2, 262, 78, 60);                   // the first star
      st.addColorStop(0, 'rgba(255,251,232,1)'); st.addColorStop(0.25, 'rgba(255,236,180,.75)'); st.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = st; g.beginPath(); g.arc(262, 78, 60, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(255,246,227,.85)'; g.lineWidth = 1.6; g.beginPath();   // the string, from the meadow to the kite
      g.moveTo(178, 470); g.quadraticCurveTo(110, 360, 150, 262); g.stroke();
      var img = null; try { img = global.HGL7Art && global.HGL7Art._cache && global.HGL7Art._cache.kite ? global.HGL7Art._cache.kite : (global.HGL7Art && global.HGL7Art.image ? global.HGL7Art.image('kite') : null); } catch (e) { img = null; }
      if (img && img.complete && img.naturalWidth) g.drawImage(img, 92, 120, 120, 147);
      else { g.fillStyle = '#f6a58f'; g.beginPath(); g.moveTo(152, 130); g.lineTo(196, 190); g.lineTo(152, 262); g.lineTo(108, 190); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(70,90,60,.85)';                                         // long grass
      for (i = 0; i < 70; i++) { var gx = i * 5.4 - 6, gh = 18 + r() * 26; g.beginPath(); g.moveTo(gx, H); g.quadraticCurveTo(gx + 2, H - gh * 0.6, gx + (r() - 0.5) * 8, H - gh); g.lineTo(gx + 3, H); g.fill(); }
      g.fillStyle = 'rgba(247,182,196,.9)';                                       // petals
      for (i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * W, 160 + r() * 300, 4, 2.4, r() * 3, 0, 6.283); g.fill(); }
      return c.toDataURL('image/jpeg', 0.86);
    } catch (e) { return null; }
  }

  var phase = 'idle';                                    // idle | play | film | card
  function enter(a) {
    a = a || {}; apiRef = a; phase = 'play';
    if (global.HGL7Art && global.HGL7Art.image) { try { global.HGL7Art.image('kite'); } catch (e) { } }
    quietHost(true);
    if (a.muteHostMusic) { try { a.muteHostMusic(true); } catch (e) { } }
    var stage = (/[?&]l7stage=(\w+)/.exec(location.search) || [])[1];
    var host = {
      root: a.root, save: a.save, sfx: sfx, music: music, audio: { unlock: unlock },
      onComplete: function (summary) {
        if (apiRef !== a) return;
        if (a.markCleared) { try { a.markCleared(summary); } catch (e) { } }
        global.HGL7Spring.teardown();                                  // removes the layer, stops chapter music
        phase = 'film';
        // Like levels 1-6, the film starts once the completion save is committed (api.afterSave = GardenSaves.afterWrite).
        var go = function () { if (apiRef !== a) return; global.HGL7Cutscene.play({
          root: a.root, summary: summary, host: { music: music, sfx: sfx },
          onDone: function () {
            if (apiRef !== a) return;
            music.stop(); phase = 'card';
            var finish = function () { if (apiRef !== a) return; leave(); if (a.exit) a.exit(summary); };
            if (a.showCard) a.showCard(7, finish); else finish();
          }
        }); };
        if (a.afterSave) { try { a.afterSave(go); } catch (e) { go(); } } else go();
      }
    };
    global.HGL7Spring.start(host, stage ? { stage: stage } : {});
  }
  function leave() {
    try { if (global.HGL7Spring) global.HGL7Spring.teardown(); } catch (e) { }
    try { if (global.HGL7Cutscene) global.HGL7Cutscene.stop(); } catch (e) { }
    music.stop();
    var was = apiRef; apiRef = null; phase = 'idle';
    if (was) quietHost(false);
    if (was && was.muteHostMusic) { try { was.muteHostMusic(false); } catch (e) { } }
  }

  global.HGL7Host = {
    enter: enter, leave: leave, music: music, sfx: sfx, unlock: unlock, paintFace: paintFace,
    active: function () { return !!apiRef; },
    phase: function () { return phase; },
    // true while the clear film or the card hand-off is up (GardenJourney.blocked() treats it as a dialog)
    busy: function () { return !!apiRef && (phase === 'film' || phase === 'card'); },
    state: function () { return { phase: phase, active: !!apiRef, wanted: wanted, playing: Object.keys(src), decoded: Object.keys(bufs), hostQuiet: hostQuiet, ctx: ctx ? ctx.state : null }; }
  };
})(window);
