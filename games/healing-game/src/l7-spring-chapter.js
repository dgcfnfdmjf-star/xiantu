/* =====================================================================
 * l7-spring-chapter.js — Level 7 「鸢鸢春信」 objective state machine
 * 拾鸢 (gather) -> 补鸢 (mend) -> 起鸢 (launch) -> 乘风 (soar) -> 寄信 (post)
 *
 * Load order in the inlined build:  l7-kite-rope.js, l7-spring-chapter.js,
 * l7-cutscene.js. Pure ES5 globals, no modules, no network.
 *
 * ASSUMED HOST API (all optional, all marked (confirm); missing = no-op):
 *   HGL7Spring.start(host, opts)  with host = {
 *     root:      DOM element to mount into            (the game passes document.body; fallback #app/body)
 *     save:      {get(key), set(key,val)}             (confirm; fallback localStorage "hg.l7")
 *     sfx:       {play(name)}  names: pickup snap tie whoosh flutter ring letter
 *     music:     {play(name), stop(), setWind(0..1)}  (confirm; "l7-bgm")
 *     audio:     {unlock()}                           (confirm; first-touch unlock)
 *     hud:       {setObjective(i,total,text), setCount(text), hint(text,ms)}
 *                (confirm; if absent the chapter draws its own .l7-hud)
 *     onComplete(summary) -> host marks L7 cleared, unlocks card, plays film
 *                (confirm; fallback HGL7Cutscene.play({root,summary,onDone}))
 *   }
 *   opts: { stage: 'gather'|'mend'|'launch'|'soar'|'post' }  (debug / ?l7stage=)
 *   HGL7Spring.teardown(), HGL7Spring.getState()
 *
 * CSS CLASS NAMES THIS FILE EMITS (l7.css must style them):
 *   body.l7-active  .l7-layer  .l7-canvas  .l7-ambient .l7-petal
 *   .l7-hud .l7-hud-title .l7-hud-steps(i.on/.done) .l7-hud-obj .l7-hud-count
 *   .l7-hint(.show)  .l7-windcue(.on)  .l7-hold(.on)
 *   .l7-meadow  .l7-item(.got) .l7-item-tag  .l7-glow  .l7-spark  .l7-burst
 *   .l7-kitten(.k1 .k2 .bob .hold)
 *   .l7-mend .l7-frame .l7-paper(.nudge .snapped .glide) .l7-bow(.ready .tied)
 *   .l7-bloom  .l7-ring(.next .hit)  .l7-star(.dim .on)  .l7-letter  .out
 * ===================================================================== */
(function (global) {
  'use strict';

  var D = document, W = window;
  var STAGES = ['gather', 'mend', 'launch', 'soar', 'post'];
  var STAGE_OBJ = {
    gather: '拾鸢 · 找回风筝的三样零件',
    mend: '补鸢 · 把风筝补好',
    launch: '起鸢 · 等风来',
    soar: '乘风 · 穿过光环',
    post: '寄信 · 飞向第一颗星'
  };
  var LETTER_NAMES = ['写给风铃的信', '写给莲花的信', '写给纸船的信'];

  var SVG_FRAME = '<svg viewBox="0 0 48 48"><path d="M24 4 L42 22 L24 44 L6 22Z M24 4V44 M6 22H42" fill="none" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SVG_PAPER = '<svg viewBox="0 0 48 48"><path d="M24 4 L42 22 L24 44 L6 22Z" fill="#fbe5bf" stroke="#d9b27a" stroke-width="2" stroke-linejoin="round"/><path d="M16 22h16M24 14v16" stroke="#e58b8b" stroke-width="2" stroke-linecap="round"/></svg>';
  var SVG_RIBBON = '<svg viewBox="0 0 48 48"><path d="M5 30c8-14 12 14 20 0s12 6 18-8" fill="none" stroke="#e8706f" stroke-width="5" stroke-linecap="round"/></svg>';
  var SVG_KITTEN = '<svg viewBox="0 0 64 56"><path d="M10 22 L16 4 L26 14 Q32 12 38 14 L48 4 L54 22 Q60 34 50 46 Q32 56 14 46 Q4 34 10 22Z" fill="#f1d6a8" stroke="#8a6a44" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="28" r="2.4" fill="#4a3a2a"/><circle cx="40" cy="28" r="2.4" fill="#4a3a2a"/><path d="M29 34 L32 37 L35 34" fill="none" stroke="#4a3a2a" stroke-width="2" stroke-linecap="round"/></svg>';

  var ITEMS = [
    { id: 'frame', label: '竹骨架', x: 0.22, y: 0.66, svg: SVG_FRAME },
    { id: 'paper', label: '宣纸', x: 0.70, y: 0.74, svg: SVG_PAPER },
    { id: 'ribbon', label: '尾巴彩带', x: 0.46, y: 0.58, svg: SVG_RIBBON }
  ];
  var RINGS = [
    { nx: 0.32, ny: 0.62, nr: 36 }, { nx: 0.68, ny: 0.50, nr: 34 }, { nx: 0.38, ny: 0.36, nr: 32 },
    { nx: 0.70, ny: 0.26, nr: 32 }, { nx: 0.34, ny: 0.18, nr: 30 }
  ];
  var STARS = [{ nx: 0.50, ny: 0.11, nr: 40 }, { nx: 0.30, ny: 0.15, nr: 40 }, { nx: 0.70, ny: 0.14, nr: 40 }];

  /* gust cycle (seconds): calm -> swell -> peak -> fall. Swipe window = 1.2 s around the peak */
  var GUST = { period: 5.0, rise: 1.4, peak: 2.5, fall: 3.8, winA: 1.9, winB: 3.1 };

  var nowMs = (W.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function gustAt(t) {
    var p = t % GUST.period;
    if (p < GUST.rise || p >= GUST.fall) return 0.15;
    if (p < GUST.peak) return 0.15 + 0.85 * sm((p - GUST.rise) / (GUST.peak - GUST.rise));
    return 0.15 + 0.85 * (1 - sm((p - GUST.peak) / (GUST.fall - GUST.peak)));
  }
  function windOpen(t) { var p = t % GUST.period; return p >= GUST.winA && p <= GUST.winB; }
  function mk(tag, cls, parent, html) {
    var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e); return e;
  }

  var G = null;                                   // active session
  var kiteImg = null;                             // shared kite sprite <img>

  /* ---------------- host adapter ---------------- */
  function adapt(host) {
    host = host || {};
    function call(obj, fn, a, b) { try { if (obj && typeof obj[fn] === 'function') return obj[fn](a, b); } catch (e) { } }
    var ls = {
      get: function (k) { try { return JSON.parse(W.localStorage.getItem('hg.' + k)); } catch (e) { return null; } },
      set: function (k, v) { try { W.localStorage.setItem('hg.' + k, JSON.stringify(v)); } catch (e) { } }
    };
    var store = (host.save && typeof host.save.get === 'function' && typeof host.save.set === 'function') ? host.save : ls;
    return {
      root: host.root || D.getElementById('app') || D.body,
      sfx: function (n) { call(host.sfx, 'play', n); },
      music: function (c, a) { call(host.music, c, a); },
      unlock: function () { call(host.audio, 'unlock'); },
      load: function () { try { return store.get('l7'); } catch (e) { return null; } },
      store: function (v) { try { store.set('l7', v); } catch (e) { } },
      hud: (host.hud && typeof host.hud.setObjective === 'function') ? host.hud : null,
      finish: function (summary) {
        if (typeof host.onComplete === 'function') { host.onComplete(summary); return; }
        if (global.HGL7Cutscene && global.HGL7Cutscene.play) global.HGL7Cutscene.play({ root: G ? G.layer : D.body, summary: summary });
      }
    };
  }

  /* ---------------- input helpers (touch first, mouse fallback) ---------------- */
  function bindTap(el, fn) {
    var id = null, sx = 0, sy = 0, lastTouch = 0, po = { passive: false };
    function find(l) { for (var i = 0; i < l.length; i++) if (l[i].identifier === id) return l[i]; return null; }
    function ts(e) { var t = e.changedTouches[0]; id = t.identifier; sx = t.clientX; sy = t.clientY; }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; lastTouch = Date.now();
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (dx * dx + dy * dy < 400) fn(e);
      if (e.cancelable) e.preventDefault();
    }
    function ck(e) { if (Date.now() - lastTouch < 700) return; fn(e); }
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchend', te, po);
    el.addEventListener('click', ck);
    return function () { el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchend', te, po); el.removeEventListener('click', ck); };
  }

  function bindDrag(el, cb) {
    var id = null, lastTouch = 0, md = false, po = { passive: false };
    function find(l) { for (var i = 0; i < l.length; i++) if (l[i].identifier === id) return l[i]; return null; }
    function ts(e) {
      if (id !== null) return; var t = e.changedTouches[0]; id = t.identifier; lastTouch = Date.now();
      if (cb.down) cb.down(t.clientX, t.clientY, e); if (e.cancelable) e.preventDefault(); e.stopPropagation();
    }
    function tm(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      if (cb.move) cb.move(t.clientX, t.clientY, e); if (e.cancelable) e.preventDefault();
    }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; if (cb.up) cb.up(t.clientX, t.clientY, e);
    }
    function mdn(e) { if (Date.now() - lastTouch < 700) return; md = true; if (cb.down) cb.down(e.clientX, e.clientY, e); }
    function mmv(e) { if (md && cb.move) cb.move(e.clientX, e.clientY, e); }
    function mup(e) { if (md) { md = false; if (cb.up) cb.up(e.clientX, e.clientY, e); } }
    el.style.touchAction = 'none';
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchmove', tm, po);
    el.addEventListener('touchend', te, po); el.addEventListener('touchcancel', te, po);
    el.addEventListener('mousedown', mdn); W.addEventListener('mousemove', mmv); W.addEventListener('mouseup', mup);
    return function () {
      el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchmove', tm, po);
      el.removeEventListener('touchend', te, po); el.removeEventListener('touchcancel', te, po);
      el.removeEventListener('mousedown', mdn); W.removeEventListener('mousemove', mmv); W.removeEventListener('mouseup', mup);
    };
  }

  function loc(cx, cy) { return { x: cx - G.rect.left, y: cy - G.rect.top }; }
  function later(fn, ms) {
    var g0 = G, id = setTimeout(function () { if (G && G === g0) fn(); }, ms);
    G.timers.push(id); return id;
  }
  function track(fn) { G.clean.push(fn); }
  function rmLater(el, ms) {
    if (!el) return; el.classList.add('out');
    var id = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 500);
    if (G) G.timers.push(id);
  }

  /* ---------------- HUD ---------------- */
  function buildHud() {
    G.cue = mk('div', 'l7-windcue', G.layer, '风起');
    G.holdRing = mk('div', 'l7-hold', G.layer);
    G.hintEl = mk('div', 'l7-hint', G.layer);
    if (!G.H.hud) {
      var h = mk('div', 'l7-hud', G.layer);
      mk('div', 'l7-hud-title', h, '鸢鸢春信');
      G.stepsEl = mk('div', 'l7-hud-steps', h, '<i></i><i></i><i></i><i></i><i></i>');
      G.objEl = mk('div', 'l7-hud-obj', h);
      G.countEl = mk('div', 'l7-hud-count', h);
    }
  }
  function hudStep(idx, text) {
    if (G.H.hud) { G.H.hud.setObjective(idx + 1, STAGES.length, text); return; }
    var is = G.stepsEl.children, i;
    for (i = 0; i < is.length; i++) { is[i].className = i < idx ? 'done' : (i === idx ? 'on' : ''); }
    G.objEl.textContent = text; G.countEl.textContent = '';
  }
  function hudCount(text) {
    if (G.H.hud) { if (G.H.hud.setCount) G.H.hud.setCount(text); return; }
    G.countEl.textContent = text;
  }
  function hint(text, ms) {
    if (G.H.hud && G.H.hud.hint) { G.H.hud.hint(text, ms || 3200); return; }
    G.hintEl.textContent = text; G.hintEl.classList.add('show');
    clearTimeout(G.hintTimer);
    G.hintTimer = setTimeout(function () { if (G && G.hintEl) G.hintEl.classList.remove('show'); }, ms || 3200);
  }

  /* ---------------- particles & effects ---------------- */
  function sparkle(x, y) {
    var e = mk('div', 'l7-spark', G.layer); e.style.left = x + 'px'; e.style.top = y + 'px';
    var id = setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 900); G.timers.push(id);
  }
  function burst(x, y, n) {
    for (var i = 0; i < n; i++) {
      var e = mk('div', 'l7-burst', G.layer), a = Math.random() * 6.283, d = 40 + Math.random() * 70;
      e.style.left = x + 'px'; e.style.top = y + 'px';
      e.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
      e.style.setProperty('--dy', Math.round(Math.sin(a) * d - 30) + 'px');
      e.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
      (function (el) { var id = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1400); G.timers.push(id); })(e);
    }
  }
  function initSeeds() {
    G.seeds = [];
    for (var i = 0; i < 26; i++) G.seeds.push({ x: Math.random() * G.w, y: G.h * (0.18 + Math.random() * 0.66), ph: Math.random() * 6.28, s: 0.7 + Math.random() * 0.8, v: 0.6 + Math.random() * 0.8 });
  }
  function updateSeeds(dt, g) {
    var k = G.k, sp = (26 + 360 * g) * k, s, i;
    for (i = 0; i < G.seeds.length; i++) {
      s = G.seeds[i]; s.ph += dt * (1.5 + g * 3);
      s.x += sp * s.v * dt; s.y += Math.sin(s.ph) * 14 * k * dt * s.v - (6 + 30 * g) * k * dt * 0.4;
      if (s.x > G.w + 24 || s.y < -10) { s.x = -24; s.y = G.h * (0.2 + Math.random() * 0.65); }
    }
  }
  function drawSeeds(ctx, alpha) {
    var k = G.k, i, j, s, r, a;
    ctx.strokeStyle = 'rgba(255,252,240,' + alpha + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 0; i < G.seeds.length; i++) {
      s = G.seeds[i]; r = 8 * k * s.s;
      ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y + r * 0.9);       // stalk
      for (j = 0; j < 5; j++) { a = -1.5708 - 0.9 + j * 0.45; ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
    }
    ctx.stroke();
  }

  /* ---------------- session ---------------- */
  function start(host, opts) {
    opts = opts || {};
    if (G) teardown();
    var H = adapt(host);
    G = {
      H: H, timers: [], clean: [], stage: null, t: 0, ms: 0, last: 0, items: {}, letters: 0, ringsHit: 0,
      tries: 0, done: false, lastTouch: 0, lastIdle: 0, idleN: 0, seeds: [], dpr: 1, w: 390, h: 844, k: 1,
      raf: 0, cueOn: false, windT0: 0, lastProgress: 0, assist: 0, windMusicAt: 0, detachInput: null,
      ringEls: [], stageEls: [], rope: null, hintTimer: 0, rect: { left: 0, top: 0 }, swiped: false,
      holdStart: 0, hy: 0, mendState: 0
    };
    D.body.classList.add('l7-active');
    G.layer = mk('div', 'l7-layer', H.root);
    G.canvas = mk('canvas', 'l7-canvas', G.layer); G.ctx = G.canvas.getContext('2d');
    var amb = mk('div', 'l7-ambient', G.layer), i;
    for (i = 0; i < 10; i++) {
      var p = mk('i', 'l7-petal', amb);
      p.style.left = Math.round(Math.random() * 100) + '%';
      p.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
      p.style.animationDuration = (11 + Math.random() * 7).toFixed(1) + 's';
    }
    G.kit1 = mk('div', 'l7-kitten k1', G.layer, SVG_KITTEN);
    G.kit2 = mk('div', 'l7-kitten k2', G.layer, SVG_KITTEN);
    buildHud();
    measure();

    // generic idle tracking + first-touch audio unlock (capture: never blocks children)
    var touchSeen = function () { if (G) { G.lastTouch = G.t; if (!G.unlocked) { G.unlocked = true; G.H.unlock(); } } };
    G.layer.addEventListener('touchstart', touchSeen, true);
    G.layer.addEventListener('mousedown', touchSeen, true);
    track(function () { G.layer.removeEventListener('touchstart', touchSeen, true); G.layer.removeEventListener('mousedown', touchSeen, true); });
    var rz = function () { clearTimeout(G.rzT); G.rzT = setTimeout(onResize, 200); };
    W.addEventListener('resize', rz); W.addEventListener('orientationchange', rz);
    track(function () { W.removeEventListener('resize', rz); W.removeEventListener('orientationchange', rz); });
    var vis = function () { if (D.hidden && G) persist(); };
    D.addEventListener('visibilitychange', vis);
    track(function () { D.removeEventListener('visibilitychange', vis); });

    initSeeds();
    var saved = H.load(), first = 'gather';
    if (saved && !saved.done) {
      G.ms = saved.ms || 0; G.letters = saved.letters || 0;
      var arr = saved.items || [], j; for (j = 0; j < arr.length; j++) G.items[arr[j]] = true;
      if (STAGES.indexOf(saved.stage) >= 0) first = saved.stage;
    }
    if (opts.stage && STAGES.indexOf(opts.stage) >= 0) first = opts.stage;
    H.music('play', 'l7-bgm');
    G.last = nowMs();
    enterStage(first);
    G.raf = requestAnimationFrame(loop);
  }

  function teardown() {
    if (!G) return;
    var g = G; G = null;
    cancelAnimationFrame(g.raf);
    g.timers.forEach(clearTimeout); clearTimeout(g.hintTimer); clearTimeout(g.rzT);
    if (g.detachInput) g.detachInput();
    g.clean.forEach(function (f) { try { f(); } catch (e) { } });
    try { g.H.music('stop'); } catch (e) { }
    if (g.layer && g.layer.parentNode) g.layer.parentNode.removeChild(g.layer);
    D.body.classList.remove('l7-active');
  }

  function measure() {
    var r = G.layer.getBoundingClientRect();
    G.rect = r; G.w = r.width || W.innerWidth; G.h = r.height || W.innerHeight;
    G.dpr = Math.min(W.devicePixelRatio || 1, 1.5);               // cap for phone GPUs
    G.canvas.width = Math.round(G.w * G.dpr); G.canvas.height = Math.round(G.h * G.dpr);
    G.ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    G.k = clamp(Math.min(G.w / 390, G.h / 800), 0.6, 1.5);
    G.anchorY = Math.min(G.h * 0.9, G.h - 72);
  }
  function onResize() {
    if (!G) return; measure();
    if (G.rope) { G.rope.resize(G.w, G.h, G.anchorY); layoutRingEls(); }
    placeKittensAtAnchor();
  }

  function persist() {
    if (!G) return;
    G.H.store({ v: 1, stage: G.stage, items: Object.keys(G.items), letters: G.letters, ms: Math.round(G.ms), done: !!G.done });
  }

  /* ---------------- stage control ---------------- */
  function enterStage(name) {
    leaveStage();
    G.stage = name; G.lastIdle = G.t; G.lastTouch = G.t; G.idleN = 0;
    hudStep(STAGES.indexOf(name), STAGE_OBJ[name]);
    persist();
    if (name === 'gather') enterGather();
    else if (name === 'mend') enterMend();
    else if (name === 'launch') enterLaunch();
    else if (name === 'soar') enterSoar();
    else enterPost();
  }
  function leaveStage() {
    if (G.detachInput) { G.detachInput(); G.detachInput = null; }
    G.stageClean && G.stageClean.forEach(function (f) { try { f(); } catch (e) { } });
    G.stageClean = [];
    G.stageEls.forEach(function (e) { rmLater(e, 500); });
    G.stageEls = [];
    G.cue.classList.remove('on'); G.cueOn = false;
  }
  function stageTrack(fn) { (G.stageClean = G.stageClean || []).push(fn); }

  function ensureRope() {
    if (G.rope) return;
    G.rope = global.HGL7Kite.create({ w: G.w, h: G.h, anchorY: G.anchorY });
    G.rope.onRing = onRing; G.rope.onStar = onStar;
    // Painted kite sprite (scripts/l7-art.py -> HGL7Art.kite), decoded once per page; procedural kite until it loads.
    if (global.HGL7Art && global.HGL7Art.image) {
      try { if (!kiteImg) kiteImg = global.HGL7Art.image('kite'); G.rope.setSprite(kiteImg); } catch (e) { }
    }
  }
  function placeKittensAtAnchor() {
    if (!G || !G.kit1) return;
    var ax = G.w / 2, ay = G.anchorY;
    G.kit1.style.left = (ax - 62 * G.k) + 'px'; G.kit1.style.top = (ay - 6 * G.k) + 'px';
    G.kit2.style.left = (ax + 34 * G.k) + 'px'; G.kit2.style.top = (ay - 2 * G.k) + 'px';
  }
  function kittensHold() {
    G.kit1.className = 'l7-kitten k1 hold'; G.kit2.className = 'l7-kitten k2 hold';
    G.kit1.style.display = ''; G.kit2.style.display = '';
    placeKittensAtAnchor();
  }

  /* ---- 1. 拾鸢 ---- */
  function enterGather() {
    var box = mk('div', 'l7-meadow', G.layer); G.stageEls.push(box);
    G.kit1.className = 'l7-kitten k1'; G.kit2.style.display = 'none';
    G.kit1.style.left = '50%'; G.kit1.style.top = '82%';
    ITEMS.forEach(function (it) {
      if (G.items[it.id]) return;
      var b = mk('button', 'l7-item l7-glow', box, it.svg + '<span class="l7-item-tag">' + it.label + '</span>');
      b.type = 'button'; b.style.left = (it.x * 100) + '%'; b.style.top = (it.y * 100) + '%';
      b.setAttribute('aria-label', it.label); b.setAttribute('data-id', it.id);
      track(bindTap(b, function () { pick(it, b); }));
    });
    hudCount(Object.keys(G.items).length + '/3');
    hint('点一点发光的东西，帮小猫找回风筝的零件', 4200);
  }
  function pick(it, b) {
    if (!G || G.stage !== 'gather' || b._got) return; b._got = true;
    G.items[it.id] = true; b.classList.add('got');
    if (global.GardenTelemetry && global.GardenTelemetry.trackFirstInteraction) global.GardenTelemetry.trackFirstInteraction(7, 'l7_part_' + it.id);
    G.H.sfx('pickup'); sparkle(it.x * G.w, it.y * G.h);
    var n = Object.keys(G.items).length; hudCount(n + '/3'); persist();
    G.kit1.classList.remove('bob');
    if (n >= 3) { hint('三样都找到啦！', 1800); later(function () { enterStage('mend'); }, 1100); }
  }
  function idleGather() {
    var best = null, bd = 1e12, kx = parseFloat(G.kit1.style.left) / 100, ky = parseFloat(G.kit1.style.top) / 100;
    ITEMS.forEach(function (it) {
      if (G.items[it.id]) return;
      var d = (it.x - kx) * (it.x - kx) + (it.y - ky) * (it.y - ky);
      if (d < bd) { bd = d; best = it; }
    });
    if (!best) return;
    G.kit1.style.left = (best.x * 100 - 9) + '%'; G.kit1.style.top = (best.y * 100 + 4) + '%';
    G.kit1.classList.add('bob'); hint('小猫在那边发现了什么……', 3000);
  }

  /* ---- 2. 补鸢 ---- */
  function enterMend() {
    var box = mk('div', 'l7-mend', G.layer); G.stageEls.push(box);
    G.kit1.className = 'l7-kitten k1'; G.kit1.style.left = '14%'; G.kit1.style.top = '84%';
    var frame = mk('div', 'l7-frame', box, SVG_FRAME);
    var paper = mk('div', 'l7-paper l7-glow', box, SVG_PAPER);
    var bow = mk('button', 'l7-bow', box, SVG_RIBBON); bow.type = 'button'; bow.setAttribute('aria-label', '系彩带');
    G.mend = { box: box, frame: frame, paper: paper, bow: bow, px: G.w * 0.26, py: G.h * 0.72, ox: 0, oy: 0, snapped: false, tied: false };
    setPaper(G.mend.px, G.mend.py);
    G.detachInput = bindDrag(paper, {
      down: function (cx, cy) { var p = loc(cx, cy); G.mend.ox = G.mend.px - p.x; G.mend.oy = G.mend.py - p.y; paper.classList.remove('nudge', 'glide'); paper.classList.add('drag'); },
      move: function (cx, cy) { if (G.mend.snapped) return; var p = loc(cx, cy); setPaper(p.x + G.mend.ox, p.y + G.mend.oy); },
      up: function () {
        paper.classList.remove('drag'); if (G.mend.snapped) return;
        var c = frameCenter(); var dx = G.mend.px - c.x, dy = G.mend.py - c.y;
        if (dx * dx + dy * dy <= 60 * 60) snapPaper();           // snap within ~60 px
      }
    });
    stageTrack(bindTap(bow, function () { tieRibbon(); }));
    hint('把宣纸拖到竹骨上', 4200);
  }
  function setPaper(x, y) { G.mend.px = x; G.mend.py = y; G.mend.paper.style.left = x + 'px'; G.mend.paper.style.top = y + 'px'; }
  function frameCenter() { var r = G.mend.frame.getBoundingClientRect(); return loc(r.left + r.width / 2, r.top + r.height / 2); }
  function snapPaper() {
    if (G.mend.snapped) return; G.mend.snapped = true;
    var c = frameCenter(); setPaper(c.x, c.y);
    G.mend.paper.classList.add('snapped');
    var bl = mk('div', 'l7-bloom', G.layer); bl.style.left = c.x + 'px'; bl.style.top = c.y + 'px';
    var id = setTimeout(function () { if (bl.parentNode) bl.parentNode.removeChild(bl); }, 1400); G.timers.push(id);
    G.H.sfx('snap');
    var fr = G.mend.frame.getBoundingClientRect(), tp = loc(fr.left + fr.width / 2, fr.bottom);
    G.mend.bow.style.left = tp.x + 'px'; G.mend.bow.style.top = (tp.y + 18 * G.k) + 'px';
    G.mend.bow.classList.add('ready');
    hint('点一点风筝尾巴，系上彩带', 4200); G.lastIdle = G.t;
  }
  function tieRibbon() {
    if (!G.mend || !G.mend.snapped || G.mend.tied) return; G.mend.tied = true;
    G.mend.bow.classList.add('tied'); G.H.sfx('tie');
    var c = frameCenter(); burst(c.x, c.y, 10);
    hint('风筝补好啦！', 1800);
    later(function () { enterStage('launch'); }, 1100);
  }
  function idleMend() {
    if (!G.mend) return;
    if (!G.mend.snapped) {
      if (G.idleN < 2) { G.mend.paper.classList.add('nudge'); hint('试试把宣纸拖到竹骨上', 3000); }
      else { G.mend.paper.classList.add('glide'); var c = frameCenter(); setPaper(c.x, c.y); later(snapPaper, 700); }   // assist
    } else if (!G.mend.tied) {
      G.mend.bow.classList.add('nudge'); hint('点一点尾巴，系上彩带', 3000);
      if (G.idleN >= 3) tieRibbon();                                                                                  // assist
    }
  }

  /* ---- 3. 起鸢 ---- */
  function enterLaunch() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY); G.rope.reset();
    G.tries = 0; G.windT0 = G.t / 1000; G.holdStart = 0; G.swiped = false; G.launchedOk = false;
    kittensHold(); hudCount('');
    G.detachInput = bindDrag(G.layer, {
      down: function (cx, cy) {
        G.holdStart = G.t; G.hy = cy; G.swiped = false;
        var p = loc(cx, cy); G.holdRing.style.left = p.x + 'px'; G.holdRing.style.top = p.y + 'px'; G.holdRing.classList.add('on');
      },
      move: function (cx, cy) {
        var p = loc(cx, cy); G.holdRing.style.left = p.x + 'px'; G.holdRing.style.top = p.y + 'px';
        if (G.swiped || G.launchedOk || !G.holdStart) return;
        if (G.hy - cy > 56) {
          G.swiped = true;
          if (G.t - G.holdStart < 250) hint('先按住，再向上划哦', 2400); else attemptLaunch();
        }
      },
      up: function () { G.holdRing.classList.remove('on'); G.holdStart = 0; }
    });
    hint('按住屏幕，等风来；蒲公英飞得最快时向上一划', 5200);
  }
  function attemptLaunch() {
    G.tries++;
    var ok = windOpen(G.t / 1000 - G.windT0) || G.tries >= 3;      // 3rd try always succeeds
    if (ok) {
      G.launchedOk = true; G.rope.setGust(0.7); G.rope.setWind(0.3); G.rope.launch(980);
      G.H.sfx('whoosh'); burst(G.w * 0.5, G.anchorY - 40 * G.k, 14); hint('风筝飞起来了！', 2000);
      G.holdRing.classList.remove('on');
      later(function () { enterStage('soar'); }, 1200);
    } else {
      G.H.sfx('flutter'); G.rope.hop(240);
      hint(G.tries === 1 ? '风还没到最大呢，看看蒲公英种子～' : '再等一阵风，最大时再向上划', 2600);
    }
  }
  function idleLaunch() { hint('按住屏幕，等风来；风最大时向上一划', 3600); }

  /* ---- 4. 乘风 ---- */
  function enterSoar() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY);
    if (!G.rope.launched) { G.rope.reset(); G.rope.launch(980); }
    G.rope.setStar(null);
    kittensHold();
    G.rope.setRings(RINGS); G.ringsHit = 0; buildRingEls(); buildStarEl(false);
    G.detachInput = G.rope.attachInput(G.layer);
    G.lastProgress = G.t; G.assist = 0;
    hudCount('光环 0/' + RINGS.length);
    hint('左右拖动控制方向，按住可以放线', 4600);
  }
  function buildRingEls() {
    clearRingEls();
    G.rope.getRings().forEach(function (r, i) {
      var e = mk('div', 'l7-ring' + (i === 0 ? ' next' : ''), G.layer);
      G.ringEls.push(e);
    });
    layoutRingEls();
  }
  function layoutRingEls() {
    if (!G.rope) return;
    var rs = G.rope.getRings(), i, e, r;
    for (i = 0; i < G.ringEls.length && i < rs.length; i++) {
      e = G.ringEls[i]; r = rs[i];
      e.style.left = r.x + 'px'; e.style.top = r.y + 'px'; e.style.width = (r.r * 2) + 'px'; e.style.height = (r.r * 2) + 'px';
    }
    var st = G.rope.getStar();
    if (st && G.starEl) { G.starEl.style.left = st.x + 'px'; G.starEl.style.top = st.y + 'px'; G.starEl.style.width = (st.r * 1.7) + 'px'; G.starEl.style.height = (st.r * 1.7) + 'px'; }
  }
  function clearRingEls() { G.ringEls.forEach(function (e) { rmLater(e, 600); }); G.ringEls = []; }
  function buildStarEl(on) {
    if (!G.starEl) G.starEl = mk('div', 'l7-star', G.layer, '<b></b>');
    G.starEl.className = 'l7-star ' + (on ? 'on' : 'dim');
    if (!on) { G.starEl.style.left = (G.w * 0.5) + 'px'; G.starEl.style.top = (G.h * 0.09) + 'px'; G.starEl.style.width = (64 * G.k) + 'px'; G.starEl.style.height = (64 * G.k) + 'px'; }
  }
  function onRing(i) {
    if (!G || G.stage !== 'soar') return;
    var e = G.ringEls[i]; if (e) { e.classList.remove('next'); e.classList.add('hit'); }
    G.ringsHit++; G.H.sfx('ring'); G.lastProgress = G.t; G.assist = 0;
    var rs = G.rope.getRings(), j; for (j = 0; j < rs.length; j++) if (!rs[j].hit) { if (G.ringEls[j]) G.ringEls[j].classList.add('next'); break; }
    hudCount('光环 ' + G.ringsHit + '/' + RINGS.length); persist();
    if (G.ringsHit >= RINGS.length) { hint('太棒了，星星亮起来了！', 2200); later(function () { enterStage('post'); }, 1000); }
  }

  /* ---- 5. 寄信 ---- */
  function enterPost() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY);
    if (!G.rope.launched) { G.rope.reset(); G.rope.launch(980); }
    G.rope.setRings([]); clearRingEls(); kittensHold();
    G.rope.setStar(STARS[Math.min(G.letters, 2)]); buildStarEl(true); layoutRingEls();
    G.detachInput = G.rope.attachInput(G.layer);
    G.lastProgress = G.t; G.assist = 0;
    hudCount('信 ' + G.letters + '/3');
    hint('把信带给最亮的那颗星 · ' + LETTER_NAMES[Math.min(G.letters, 2)], 4600);
  }
  function onStar(star) {
    if (!G || G.stage !== 'post') return;
    G.letters++; G.lastProgress = G.t; G.assist = 0; G.H.sfx('letter');
    hudCount('信 ' + G.letters + '/3'); persist();
    var l = mk('div', 'l7-letter', G.layer, '<span>' + LETTER_NAMES[G.letters - 1] + '</span>');
    l.style.left = star.x + 'px'; l.style.top = star.y + 'px';
    var id = setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, 2200); G.timers.push(id);
    burst(star.x, star.y, 12);
    if (G.letters >= 3) { finish(); return; }
    G.starEl.className = 'l7-star dim';
    hint('第 ' + G.letters + ' 封信寄出去了', 2200);
    later(function () { G.rope.setStar(STARS[G.letters]); G.starEl.className = 'l7-star on'; layoutRingEls(); hint(LETTER_NAMES[G.letters], 3000); }, 1500);
  }
  function finish() {
    if (G.done) return; G.done = true;
    var summary = { ms: Math.round(G.ms), letters: 3, total: 3 };
    persist(); G.H.sfx('letter');
    hint('风记得每一封信。', 3400);
    later(function () { G.H.finish(summary); }, 1900);
  }

  /* ---------------- frame loop ---------------- */
  function idleFire() {
    if (G.stage === 'gather') idleGather();
    else if (G.stage === 'mend') idleMend();
    else if (G.stage === 'launch') idleLaunch();
    else hint(G.stage === 'soar' ? '左右拖动控制方向，按住可以放线' : '把风筝飞到最亮的星星上', 3200);
  }

  function loop(ts) {
    if (!G) return;
    G.raf = requestAnimationFrame(loop);
    var now = ts || nowMs(), dt = Math.min(0.1, (now - G.last) / 1000); G.last = now;
    if (D.hidden) return;
    G.t += dt * 1000; G.ms += dt * 1000;
    update(dt); draw();
    if (!G.done && G.t - G.lastTouch > 10000 && G.t - G.lastIdle > 10000) { G.lastIdle = G.t; G.idleN++; idleFire(); }
  }

  function update(dt) {
    var t = G.t / 1000, g, rope = G.rope;
    if (G.stage === 'launch') {
      g = gustAt(t - G.windT0); updateSeeds(dt, g);
      var open = windOpen(t - G.windT0) && !G.launchedOk;
      if (open !== G.cueOn) { G.cueOn = open; G.cue.classList.toggle('on', open); }
      if (rope) { rope.setGust(G.launchedOk ? 0.7 : 0.15); rope.update(dt); }
      musicWind(g);
    } else if (G.stage === 'soar' || G.stage === 'post') {
      g = 0.62 + 0.22 * Math.sin(t * 0.9) + 0.08 * Math.sin(t * 2.3);
      rope.setGust(g); rope.setWind(0.45 * Math.sin(t * 0.37));
      var since = G.t - G.lastProgress, a = since > 8000 ? clamp((since - 8000) / 4000, 0, 1) : 0;   // assist after 8 s w/o progress
      if (a > 0 && G.assist === 0) hint('小猫轻轻托了风筝一把', 2600);
      G.assist = a; rope.setAssist(a); rope.update(dt);
      updateSeeds(dt, g); musicWind(g);
      var st = rope.getStar();
      if (G.stage === 'post' && st && G.starEl) G.starEl.style.setProperty('--p', st.progress.toFixed(2));
    }
  }
  function musicWind(g) { if (G.t - G.windMusicAt > 120) { G.windMusicAt = G.t; G.H.music('setWind', g); } }

  function draw() {
    var ctx = G.ctx; ctx.clearRect(0, 0, G.w, G.h);
    if (G.stage === 'launch' || G.stage === 'soar' || G.stage === 'post') {
      drawSeeds(ctx, G.stage === 'launch' ? 0.9 : 0.45);
      if (G.rope) G.rope.draw(ctx);
    }
  }

  global.HGL7Spring = {
    start: start,
    teardown: teardown,
    getState: function () { return G ? { stage: G.stage, ms: Math.round(G.ms), letters: G.letters, rings: G.ringsHit, items: Object.keys(G.items), assist: +G.assist.toFixed(2), kite: G.rope ? G.rope.getState() : null } : null; }
  };
})(window);
