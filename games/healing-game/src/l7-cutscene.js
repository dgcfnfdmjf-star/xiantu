/* =====================================================================
 * l7-cutscene.js — Level 7 clear film (52 s) + completion card
 *
 * SCRIPT FORMAT (confirm): I do not have the earlier levels' cutscene runner,
 * so this file carries its own tiny runner. The script is data plus beat
 * functions:
 *   SCRIPT.camera   [{t,u,s}]  keyframes, smoothstep-interpolated
 *                   u = 0 (ground view) .. 1 (star view), s = zoom
 *   SCRIPT.captions [{a,b,t}]  subtitle lines (seconds)
 *   beats           [{id,from,to,enter(),update(p),leave()}]  (built in makeBeats)
 * If your shared runner differs, only the camera/captions tables and
 * makeBeats() need adapting. The world builder and the card are independent.
 *
 * Entry:  HGL7Cutscene.play({ root, summary:{ms,letters,total}, host, onDone })
 *   host (optional, confirm): { music:{play(name),stop()}, sfx:{play(name,i)} }
 *   Music cue: "l7-clear". SFX cue: "chime" with index 0..2.
 *
 * Beat sheet:
 *   0-6    kite reaches the star           26-36  camera climbs the string
 *   6-16   letters fall: L4 chimes,        36-44  wide shot, L1 butterflies rise
 *          L5 lotus, L3 paper boats        44-52  title bleeds in, fade, card
 *   16-26  kittens in long grass hold the glowing string
 *
 * World: 200% viewport wide, 300% tall. Authored x is viewport-%
 * (0..100 = screen), y is world-% (0 = top / star, 100 = ground).
 * ===================================================================== */
(function (global) {
  'use strict';

  var D = document, W = window, T_END = 52;
  var nowMs = (W.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function mk(tag, cls, parent, html) {
    var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e); return e;
  }
  function wl(x) { return ((x + 50) / 2).toFixed(3); }         // viewport-% -> world-% (world is 200% wide)
  function place(el, x, y) { el.style.left = wl(x) + '%'; el.style.top = y.toFixed(3) + '%'; }

  var STAR = { x: 60, y: 7 }, ANCHOR = { x: 50, y: 93.6 };
  var LAND = { chimes: { x: 20, y: 73 }, lotus: { x: 50, y: 79 }, boats: { x: 79, y: 81 } };

  var CAMERA = [
    { t: 0, u: 1, s: 1.06 }, { t: 6, u: 1, s: 1 }, { t: 7.5, u: 1, s: 1 }, { t: 11, u: 0.2, s: 1 },
    { t: 16, u: 0.2, s: 1 }, { t: 18, u: 0, s: 1 }, { t: 25, u: 0, s: 1.06 }, { t: 26, u: 0, s: 1.06 },
    { t: 36, u: 1, s: 1 }, { t: 40, u: 0.25, s: 0.56 }, { t: 44, u: 0.25, s: 0.56 }, { t: 52, u: 0.25, s: 0.53 }
  ];
  var CAPTIONS = [
    { a: 1, b: 5.2, t: '风，从傍晚的缝隙里吹来。' },
    { a: 8, b: 15.5, t: '信像花瓣一样，落在每一个记得它的地方。' },
    { a: 17, b: 25, t: '小猫们攥着发光的线，不肯松手。' },
    { a: 28, b: 35, t: '顺着线往上，就是春天写信的地方。' },
    { a: 38, b: 43.5, t: '蝴蝶也跟着升起来了。' }
  ];

  var SVG = {
    kite: '<svg viewBox="0 0 64 78"><defs><linearGradient id="l7fk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6a58f"/><stop offset=".55" stop-color="#f7d49a"/><stop offset="1" stop-color="#f0b97a"/></linearGradient></defs><path d="M32 2 L60 32 L32 76 L4 32Z" fill="url(#l7fk)" stroke="#8a5a2b" stroke-width="2" stroke-linejoin="round"/><path d="M32 2V76M4 32H60" stroke="#8a5a2b" stroke-width="1.5" opacity=".7"/></svg>',
    kitten: '<svg viewBox="0 0 64 56"><path d="M10 22 L16 4 L26 14 Q32 12 38 14 L48 4 L54 22 Q60 34 50 46 Q32 56 14 46 Q4 34 10 22Z" fill="#f1d6a8" stroke="#8a6a44" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="28" r="2.4" fill="#4a3a2a"/><circle cx="40" cy="28" r="2.4" fill="#4a3a2a"/><path d="M29 34 L32 37 L35 34" fill="none" stroke="#4a3a2a" stroke-width="2" stroke-linecap="round"/></svg>',
    chimes: '<svg viewBox="0 0 80 110"><path d="M6 8h68" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/><g stroke="#cfe8f0" stroke-width="6" stroke-linecap="round"><path d="M16 12v50"/><path d="M28 12v72"/><path d="M40 12v58"/><path d="M52 12v84"/><path d="M64 12v44"/></g></svg>',
    lotus: '<svg viewBox="0 0 160 80"><ellipse cx="80" cy="56" rx="76" ry="20" fill="#6fb3c4" opacity=".75"/><ellipse cx="38" cy="54" rx="22" ry="7" fill="#79b887"/><ellipse cx="124" cy="60" rx="20" ry="6" fill="#79b887"/><g class="l7f-bloomg"><path d="M80 52C66 40 66 26 80 16C94 26 94 40 80 52Z" fill="#f7b6c4"/><path d="M80 52C60 48 54 34 60 26C72 28 80 38 80 52Z" fill="#f2a0b4"/><path d="M80 52C100 48 106 34 100 26C88 28 80 38 80 52Z" fill="#f2a0b4"/></g></svg>',
    boats: '<svg viewBox="0 0 160 60"><ellipse cx="80" cy="46" rx="76" ry="12" fill="#6fb3c4" opacity=".7"/><g class="l7f-boat"><path d="M20 38L52 38L46 48L26 48Z" fill="#fff3da" stroke="#d9b27a"/><path d="M36 38V18L50 38Z" fill="#fff9ec" stroke="#d9b27a"/></g><g class="l7f-boat" transform="translate(54,5)"><path d="M20 38L52 38L46 48L26 48Z" fill="#ffe9d2" stroke="#d9b27a"/><path d="M36 38V20L50 38Z" fill="#fff9ec" stroke="#d9b27a"/></g><g class="l7f-boat" transform="translate(96,-3)"><path d="M10 38L40 38L35 47L15 47Z" fill="#fff3da" stroke="#d9b27a"/><path d="M25 38V22L38 38Z" fill="#fff9ec" stroke="#d9b27a"/></g></svg>',
    butterfly: '<svg viewBox="0 0 26 22"><g class="l7f-wing"><ellipse cx="7" cy="8" rx="7" ry="6" fill="#f6a35a"/><ellipse cx="8" cy="16" rx="5" ry="4" fill="#f3d27a"/></g><g class="l7f-wing r"><ellipse cx="19" cy="8" rx="7" ry="6" fill="#f6a35a"/><ellipse cx="18" cy="16" rx="5" ry="4" fill="#f3d27a"/></g><path d="M13 4v14" stroke="#4a3a2a" stroke-width="1.6"/></svg>',
    letter: '<svg viewBox="0 0 26 20"><rect x="1" y="1" width="24" height="18" rx="2.5" fill="#fff6e3" stroke="#e0b98a"/><path d="M2 3l11 8 11-8" fill="none" stroke="#e58b8b" stroke-width="1.6"/></svg>'
  };

  var S = null;

  function bez(s, p0, c, p2) { var q = 1 - s; return q * q * p0 + 2 * q * s * c + s * s * p2; }

  function build(opts) {
    var root = mk('div', 'l7f', opts.root || D.body), i;
    var world = mk('div', 'l7f-world', root);
    mk('div', 'l7f-sky', world);
    for (i = 0; i < 34; i++) {
      var d = mk('i', 'l7f-dot', world), sz = 1 + Math.random() * 2;
      d.style.left = wl(-45 + Math.random() * 190) + '%'; d.style.top = (Math.random() * 52).toFixed(1) + '%';
      d.style.width = d.style.height = sz.toFixed(1) + 'px'; d.style.animationDelay = (-Math.random() * 3).toFixed(1) + 's';
    }
    mk('div', 'l7f-hill', world);
    var lm = {
      chimes: mk('div', 'l7f-lm l7f-chimes', world, SVG.chimes),
      lotus: mk('div', 'l7f-lm l7f-lotus', world, SVG.lotus),
      boats: mk('div', 'l7f-lm l7f-boats', world, SVG.boats)
    };
    place(lm.chimes, LAND.chimes.x, LAND.chimes.y - 4); place(lm.lotus, LAND.lotus.x, LAND.lotus.y); place(lm.boats, LAND.boats.x, LAND.boats.y);

    var str = mk('svg', 'l7f-string', world); // placeholder replaced below (SVG namespace needs innerHTML on wrapper)
    world.removeChild(str);
    var wrap = mk('div', 'l7f-stringwrap', world,
      '<svg class="l7f-string" viewBox="-50 0 200 100" preserveAspectRatio="none"><path class="glow" d=""/><path class="core" d=""/></svg>');
    var paths = wrap.getElementsByTagName('path');

    var motes = [];
    for (i = 0; i < 12; i++) { motes.push({ el: mk('i', 'l7f-mote', world), ph: Math.random(), sp: 0.05 + Math.random() * 0.05 }); }

    var star = mk('div', 'l7f-star', world); place(star, STAR.x, STAR.y);
    var kite = mk('div', 'l7f-kite', world, SVG.kite);
    var kitA = mk('div', 'l7f-kitten a', world, SVG.kitten), kitB = mk('div', 'l7f-kitten b', world, SVG.kitten);
    place(kitA, 45, 95); place(kitB, 55.5, 95.8);

    var grass = '', gx, gh;                                    // long grass in front of the kittens
    for (i = 0; i < 90; i++) {
      gx = i * 2.25 - 20 + Math.random() * 1.5; gh = 6 + Math.random() * 9;
      grass += '<path class="' + (i % 3 ? 'a' : 'b') + '" d="M' + gx.toFixed(1) + ' 20Q' + (gx + (Math.random() - 0.5) * 2).toFixed(1) + ' ' + (20 - gh * 0.6).toFixed(1) + ' ' + (gx + (Math.random() - 0.5) * 3.5).toFixed(1) + ' ' + (20 - gh).toFixed(1) + '"/>';
    }
    mk('div', 'l7f-grass', world, '<svg viewBox="-50 0 200 20" preserveAspectRatio="none">' + grass + '</svg>');

    var bfs = [];
    for (i = 0; i < 8; i++) { var b = mk('div', 'l7f-bf', world, SVG.butterfly); bfs.push({ el: b, x0: 8 + Math.random() * 36 }); place(b, bfs[i].x0, 84); }

    var cap = mk('div', 'l7f-cap', root);
    var title = mk('div', 'l7f-title', root,
      '<div class="eyebrow">第七章 · 春分暮色 / CHAPTER VII · SPRING DUSK</div><div class="main">暮色春信</div><div class="flavor">把春天写在风上，寄给天边第一颗星。</div>');
    var fade = mk('div', 'l7f-fade', root);
    var skip = mk('button', 'l7f-skip', root, '跳过'); skip.type = 'button';
    var sum = opts.summary || {}, secs = Math.round((sum.ms || 0) / 1000);
    var tm = (secs >= 3600 ? Math.floor(secs / 3600) + ':' : '') + ('0' + Math.floor((secs % 3600) / 60)).slice(-2) + ':' + ('0' + (secs % 60)).slice(-2);
    var card = mk('div', 'l7f-card', root,
      '<div class="l7f-card-quote">风记得每一封信。</div>' +
      '<div class="l7f-card-stats"><div><b>' + tm + '</b><span>游玩时间</span></div><div><b>' + (sum.letters != null ? sum.letters : 3) + '/' + (sum.total || 3) + '</b><span>寄出的信</span></div></div>' +
      '<div class="l7f-card-end">第七章 完</div>');
    var btn = mk('button', 'l7f-card-btn', card, '继续'); btn.type = 'button';

    return { root: root, world: world, lm: lm, paths: paths, motes: motes, star: star, kite: kite, kit: { a: kitA, b: kitB },
             bfs: bfs, cap: cap, title: title, fade: fade, skip: skip, card: card, btn: btn };
  }

  function onTap(el, fn) {
    var last = 0, po = { passive: false };
    function te(e) { last = Date.now(); fn(); if (e.cancelable) e.preventDefault(); }
    function ck() { if (Date.now() - last < 700) return; fn(); }
    el.addEventListener('touchend', te, po); el.addEventListener('click', ck);
    return function () { el.removeEventListener('touchend', te, po); el.removeEventListener('click', ck); };
  }

  function makeBeats(R) {
    function letterBeat(i, from, dur, target, land) {
      return {
        id: 'letter' + i, from: from, to: from + dur,
        enter: function () { R.letters[i] = mk('div', 'l7f-letter', R.world, SVG.letter); },
        update: function (p) {
          var e = R.letters[i]; if (!e) return;
          var x = lerp(STAR.x, target.x, p) + Math.sin(p * 10 + i * 1.7) * 3.5 * (1 - p * 0.6);
          var y = lerp(STAR.y + 1, target.y - 3, Math.pow(p, 1.35));
          place(e, x, y);
          e.style.opacity = clamp(p * 6, 0, 1) * (p > 0.92 ? (1 - p) * 12.5 : 1);
          e.style.transform = 'translate(-50%,-50%) rotate(' + (Math.sin(p * 9 + i) * 40).toFixed(1) + 'deg)';
        },
        leave: function () { land(); R.sfx('chime', i); if (R.letters[i] && R.letters[i].parentNode) R.letters[i].parentNode.removeChild(R.letters[i]); R.letters[i] = null; }
      };
    }
    return [
      { id: 'kite-to-star', from: 0, to: 6,
        update: function (p) { var e = sm(p); R.kx = lerp(24, STAR.x, e) + Math.sin(p * 3.2) * 5 * (1 - p); R.ky = lerp(34, STAR.y + 3, e) + Math.sin(p * 6) * 1.2 * (1 - p); R.glow = 0.5; },
        leave: function () { R.star.classList.add('flash'); R.sfx('chime', 0); } },
      letterBeat(0, 7.8, 3.4, LAND.chimes, function () { R.lm.chimes.classList.add('ring'); }),
      letterBeat(1, 10.2, 3.4, LAND.lotus, function () { R.lm.lotus.classList.add('bloom'); }),
      letterBeat(2, 12.6, 3.4, LAND.boats, function () { R.lm.boats.classList.add('sail'); }),
      { id: 'kittens-hold', from: 16, to: 26,
        enter: function () { R.kit.a.classList.add('hold'); R.kit.b.classList.add('hold'); },
        update: function (p) { R.glow = 0.6 + 0.4 * sm(p); } },
      { id: 'climb', from: 26, to: 36, update: function (p) { R.glow = 1; } },
      { id: 'wide', from: 36, to: 44,
        update: function () {
          var i, b, q;
          for (i = 0; i < R.bfs.length; i++) {
            b = R.bfs[i]; q = clamp((R.T - 36 - i * 0.45) / 6.5, 0, 1);
            place(b.el, b.x0 + Math.sin(R.T * 2 + i * 1.7) * 2.6 + q * 10, 84 - q * 40 + Math.sin(R.T * 3 + i) * 0.6);
            b.el.style.opacity = (sm(q * 5) * (1 - sm((q - 0.85) / 0.15))).toFixed(2);
          }
        } },
      { id: 'title', from: 44, to: 52,
        update: function () {
          var q = sm((R.T - 44) / 5);
          R.title.style.opacity = q.toFixed(3);
          R.title.style.setProperty('--b', ((1 - q) * 16).toFixed(1) + 'px');
          R.title.style.filter = 'blur(' + ((1 - q) * 16).toFixed(1) + 'px)';
          R.title.style.webkitFilter = R.title.style.filter;
          R.fade.style.opacity = sm((R.T - 49) / 3).toFixed(3);
        } }
    ];
  }

  function step() {
    var R = S, T = R.T, K = CAMERA, i, c = K[K.length - 1];
    // camera
    if (T <= K[0].t) c = K[0];
    else for (i = 0; i < K.length - 1; i++) {
      if (T < K[i + 1].t) { var p = sm((T - K[i].t) / (K[i + 1].t - K[i].t)); c = { u: lerp(K[i].u, K[i + 1].u, p), s: lerp(K[i].s, K[i + 1].s, p) }; break; }
    }
    var cy = 66.667 * (1 - c.u) + 16.667;
    R.world.style.transformOrigin = '50% ' + cy.toFixed(2) + '%';
    R.world.style.transform = 'translate3d(0,' + (66.667 * c.u).toFixed(3) + '%,0) scale(' + c.s.toFixed(4) + ')';
    // beats
    var b;
    for (i = 0; i < R.beats.length; i++) {
      b = R.beats[i];
      if (T >= b.from && !b._in) { b._in = true; if (b.enter) b.enter(); }
      if (b._in && !b._out) {
        if (T < b.to) { if (b.update) b.update((T - b.from) / (b.to - b.from)); }
        else { b._out = true; if (b.update) b.update(1); if (b.leave) b.leave(); }
      }
    }
    // kite hover after arrival
    if (T > 6) { R.kx = STAR.x + Math.sin(T * 1.1) * 1.6; R.ky = STAR.y + 3 + Math.sin(T * 1.7) * 0.5; }
    place(R.kite, R.kx, R.ky);
    R.kite.style.transform = 'translate(-50%,-50%) rotate(' + (Math.sin(T * 1.3) * 7 + (R.kx - STAR.x) * 0.4).toFixed(1) + 'deg)';
    // string
    var cx = (ANCHOR.x + R.kx) / 2 + Math.sin(T * 0.8) * 2.2, cyy = (ANCHOR.y + R.ky) / 2 + 5;
    var dd = 'M' + ANCHOR.x + ' ' + ANCHOR.y + 'Q' + cx.toFixed(2) + ' ' + cyy.toFixed(2) + ' ' + R.kx.toFixed(2) + ' ' + R.ky.toFixed(2);
    R.paths[0].setAttribute('d', dd); R.paths[1].setAttribute('d', dd);
    R.paths[0].style.opacity = (0.25 + 0.6 * R.glow).toFixed(2);
    // motes drifting up the string
    var vis = clamp((T - 16) / 3, 0, 1) * clamp((37 - T) / 2, 0, 1), m, s;
    for (i = 0; i < R.motes.length; i++) {
      m = R.motes[i]; s = (m.ph + (T - 16) * m.sp) % 1; if (s < 0) s += 1;
      place(m.el, bez(s, ANCHOR.x, cx, R.kx), bez(s, ANCHOR.y, cyy, R.ky));
      m.el.style.opacity = (Math.sin(s * 3.1416) * vis).toFixed(2);
    }
    // captions
    var txt = '';
    for (i = 0; i < CAPTIONS.length; i++) if (T >= CAPTIONS[i].a && T <= CAPTIONS[i].b) txt = CAPTIONS[i].t;
    if (txt) { if (R.cap._t !== txt) { R.cap._t = txt; R.cap.textContent = txt; } R.cap.classList.add('show'); }
    else R.cap.classList.remove('show');
    if (T > 2.5) R.skip.classList.add('show');
    if (T >= 50.5) R.card.classList.add('show');
  }

  function tick(ts) {
    if (!S) return;
    S.raf = requestAnimationFrame(tick);
    var now = ts || nowMs(), dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
    if (D.hidden) return;
    S.T += dt; if (S.T >= T_END) S.T = T_END;
    step();
    if (S.T >= T_END) { cancelAnimationFrame(S.raf); S.raf = 0; }
  }

  function play(opts) {
    stop(); opts = opts || {};
    var R = build(opts), host = opts.host || {};
    R.T = 0; R.kx = 24; R.ky = 34; R.glow = 0.4; R.letters = []; R.opts = opts; R.cleanup = [];
    R.sfx = function (n, i) { try { if (host.sfx && host.sfx.play) host.sfx.play(n, i); } catch (e) { } };
    R.beats = makeBeats(R); S = R;
    try { if (host.music && host.music.play) host.music.play('l7-clear'); } catch (e) { }
    R.cleanup.push(onTap(R.skip, function () { if (S) { S.T = T_END; step(); if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } } }));
    R.cleanup.push(onTap(R.btn, function () { var o = S && S.opts; stop(); if (o && o.onDone) o.onDone(); }));
    R.last = nowMs(); step(); R.raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (!S) return;
    var R = S; S = null;
    if (R.raf) cancelAnimationFrame(R.raf);
    R.cleanup.forEach(function (f) { try { f(); } catch (e) { } });
    if (R.root && R.root.parentNode) R.root.parentNode.removeChild(R.root);
  }

  global.HGL7Cutscene = {
    play: play, stop: stop, SCRIPT: { duration: T_END, camera: CAMERA, captions: CAPTIONS },
    busy: function () { return !!S; },
    time: function () { return S ? S.T : -1; },
    // Test / debug hook: jump the film to t seconds (clamped); the card shows from 50.5 s.
    seek: function (t) { if (!S) return false; S.T = clamp(+t || 0, 0, T_END); step(); return true; }
  };
})(window);
