/* holo-card.js: reusable holographic keepsake cards (V9.6 working build). window.__holoCards.
 * After a level's clear cutscene (or its skip) the level's card flies in and flips, tilts and shines in real time,
 * a short reveal cue plays, and 收下 keeps it and hands back to the level's original completion card exactly once.
 * Look (after the owner's reference, recreated live, no GIF): CSS 3D card with rounded corners, a metallic conic bevel
 * rim that turns with the tilt, eight stacked edge slices for thickness, tilt from drag / gyro / a gentle idle sway.
 * One small 2D canvas does the per-pixel holo pass (a "shader" over a 120x168 analysis of the face): regional rainbow
 * on the dark sky, foil flash on the bright regions and the border, a Sobel micro-emboss lit from the tilt, and a
 * diagonal glass band; a second canvas draws 4-point sparkles anchored on the face's highlights that peak as the band
 * passes; front and back canvases carry a few drifting motes. No WebGL context is created.
 * Face = a still of that level's clear cutscene captured in-game: the shared renderer's frame is copied right after it
 * renders while the film is at the chosen time (for L6, 37.5 s: the lit lantern path and the cabin with the kittens
 * at its window), cropped to the card and kept in memory + localStorage (healingGarden.holoFaces.v1), never re-seeked.
 * Ownership lives in the journey save (S.holo, see holo-card-data.js) and is written through the journey save path. */
(function (root, doc) {
  'use strict';
  var R = root.HoloRules;
  if (!R || !doc) return;
  var FACE_KEY = 'healingGarden.holoFaces.v1', FW = 360, FH = 504, AW = 120, AH = 168;
  var hooks = null, store = R.normalize(null), faces = {}, faceSrc = {}, saveTimer = 0;
  var ov = null, el = {}, open = false, mode = '', cur = null, onDone = null, doneOnce = false, raf = 0, t0 = 0, last = 0, frameNo = 0;
  var reduced = false, enabled = true, muted = false, granted = false;
  var drag = null, tilt = { rx: 0, ry: 0, rz: 0 }, dragT = { x: 0, y: 0, w: 0 }, gyro = null, gyroOn = false, permAsked = false;
  var A = null, foilImg = null, foilCtx = null, sparkCtx = null, pb = null, pf = null, motes = [], anchors = [], pr = 1;
  var cue = null, want = null, wantCb = null;

  function query(name) { var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(root.location ? root.location.search : ''); return m ? decodeURIComponent(m[1]) : null; }
  enabled = query('holo') !== '0';
  muted = query('mute') === '1';
  try { reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { reduced = false; }

  /* ----------------------------- faces ------------------------------ */
  try {
    var kept = JSON.parse(root.localStorage.getItem(FACE_KEY) || 'null');
    if (kept && typeof kept === 'object') R.cards.forEach(function (c) {
      var f = kept[c.n];
      if (f && typeof f.url === 'string' && f.url.indexOf('data:image/') === 0 && f.url.length < 400000) { faces[c.n] = f.url; faceSrc[c.n] = f.src === 'film' && (c.n !== 7 || f.island) ? 'film' : 'live'; }
    });
  } catch (e) { /* no stored faces */ }
  function keepFaces() {
    try { var o = {}; Object.keys(faces).forEach(function (n) { o[n] = { url: faces[n], src: faceSrc[n], island: +n === 7 || undefined }; }); root.localStorage.setItem(FACE_KEY, JSON.stringify(o)); } catch (e) { /* memory only */ }
  }
  // Copy the card-shaped middle of the frame the shared renderer has just drawn (same task, so the buffer is intact).
  function grab(canvas) {
    var W = canvas.width, Hh = canvas.height; if (!W || !Hh) return null;
    var cw = Math.min(W, Hh * FW / FH) * 0.96, ch = cw * FH / FW, cy = Math.min(Hh - ch / 2, Math.max(ch / 2, Hh * 0.55));
    var c = doc.createElement('canvas'); c.width = FW; c.height = FH;
    var g = c.getContext('2d'); g.drawImage(canvas, (W - cw) / 2, cy - ch / 2, cw, ch, 0, 0, FW, FH);
    // A blank (all-black) read means the buffer was already presented: give up rather than keep a black face.
    var px = g.getImageData(0, 0, FW, FH).data, lit = 0;
    for (var i = 0; i < px.length; i += 4 * 97) lit += px[i] + px[i + 1] + px[i + 2];
    if (lit < 500) return null;
    try { return c.toDataURL('image/jpeg', 0.84); } catch (e) { return null; }
  }
  function setFace(n, url, src) {
    if (!url) return;
    if (faces[n] && faceSrc[n] === 'film' && src !== 'film') return;
    faces[n] = url; faceSrc[n] = src; keepFaces();
    if (open && cur && cur.n === n) loadFace();
  }
  function wrapRenderer() {
    var rr = root.__l3Render;
    if (!rr || rr.__holo) return;
    rr.__holo = true;
    var render0 = rr.render;
    rr.render = function () {
      var out = render0.apply(this, arguments);
      if (want) { var w = want, cb = wantCb; want = null; wantCb = null; var url = grab(this.domElement); if (url) setFace(w.n, url, w.src); if (cb) cb(); }
      return out;
    };
  }
  // Called once per game frame (after the film's own stage update): asks for a still when the film is on the frame.
  // Every hooked card (live) names its film (l1 -> window.__l1Cutscene); only the film that is on stage is watched.
  // A ?cutscene= preview is a film only: it never captures (and so never writes localStorage).
  var preview = !!query('cutscene') || /^(gather|mend|launch|soar|post)$/.test(query('l7stage'));
  function watch() {
    wrapRenderer();
    if (want || preview) return;
    for (var i = 0; i < R.cards.length; i++) {
      var c = R.cards[i], cs = c.live && c.film ? root['__' + c.film + 'Cutscene'] : null;
      if (!cs || !cs.staged || !cs.staged() || faceSrc[c.n] === 'film') continue;
      var t = cs.time();
      if ((t >= c.faceAt && t < c.faceAt + 3) || cs.state() === 'ended') { want = { n: c.n, src: 'film' }; return; }
    }
  }
  var GP = root.GardenPlay;
  if (GP) {
    var gpUpdate = GP.update;
    GP.update = function () { gpUpdate.apply(GP, arguments); try { watch(); } catch (e) { /* never stall the island */ } };
  }

  /* ------------------------------ save ------------------------------ */
  function state() { return hooks && hooks.progress && hooks.progress.holo ? hooks.progress.holo : store; }
  function flush() { saveTimer = 0; if (hooks && hooks.save) hooks.save(); }
  function grant(n) {
    var ok = R.grant(state(), n);
    if (ok && hooks) { if (saveTimer) clearTimeout(saveTimer); if (n === 7) flush(); else saveTimer = setTimeout(flush, 250); }
    return ok;
  }
  root.addEventListener && root.addEventListener('pagehide', function () { if (saveTimer) { clearTimeout(saveTimer); flush(); } });

  /* ------------------------------ sound ----------------------------- */
  // 「雪窗信笺」: a new four-bar phrase in Ab major, 3/4 (beat 0.42 s): the felt piano rises C-Eb-Ab, leans on G, turns
  // up to C6 over Db (IV add9) and settles on Ab; the level-3 celesta answers high. Not a quote of any level's tune.
  // Levels 1-5 each get a tinted four-bar phrase of their own (new material, same felt piano + celesta, no quotes):
  // 「晚霞来信」 F major, a rising sixth that floats down like a wing; 「午睡猫」 C major, lazy and low with a yawn
  // on the sixth; 「星灯归舟」 D minor turning to F, a lantern lifted up the fifth.
  var CUES = {
    duskLetter: {
      beat: 0.38,
      felt: [[0, 69, 0.16], [0.5, 72, 0.15], [1, 77, 0.2], [2, 76, 0.15], [2.5, 74, 0.14], [3, 72, 0.17], [4, 74, 0.15], [4.5, 77, 0.17], [5, 81, 0.2]],
      left: [[0, 41, 0.1], [0.05, 60, 0.05], [3, 46, 0.1], [3.05, 62, 0.05], [5, 41, 0.1], [5.05, 57, 0.06], [5.1, 60, 0.05]],
      bells: [[1, 89, 0.05], [3, 84, 0.04], [5, 93, 0.05], [5.5, 96, 0.03]]
    },
    kittenNap: {
      beat: 0.46,
      felt: [[0, 67, 0.16], [1, 72, 0.18], [1.5, 71, 0.12], [2, 69, 0.15], [3, 72, 0.16], [3.5, 76, 0.17], [4, 74, 0.14], [5, 72, 0.19]],
      left: [[0, 48, 0.1], [0.05, 55, 0.06], [2, 45, 0.1], [2.05, 52, 0.06], [3, 41, 0.1], [3.05, 57, 0.05], [5, 48, 0.1], [5.05, 64, 0.05]],
      bells: [[1, 84, 0.04], [3.5, 88, 0.04], [5, 91, 0.045], [5.5, 96, 0.03]]
    },
    starLantern: {
      beat: 0.42,
      felt: [[0, 62, 0.15], [0.5, 69, 0.16], [1, 74, 0.19], [2, 72, 0.15], [3, 69, 0.16], [3.5, 72, 0.15], [4, 77, 0.19], [5, 76, 0.15], [6, 74, 0.2]],
      left: [[0, 38, 0.1], [0.05, 57, 0.05], [3, 46, 0.1], [3.05, 53, 0.06], [6, 41, 0.1], [6.05, 57, 0.06], [6.1, 62, 0.05]],
      bells: [[1, 86, 0.05], [4, 89, 0.045], [6, 93, 0.05], [6.5, 98, 0.035]]
    },
    // 「晨铃早安」 G major, bright and airy: the piano climbs a sixth like a chime swinging up, the celesta rings back
    // a fifth above; 「莲湾月光」 Eb major, slow and rocking, a lotus-pink major seventh that settles on a held third.
    morningChime: {
      beat: 0.36,
      felt: [[0, 67, 0.15], [0.5, 71, 0.15], [1, 76, 0.19], [2, 74, 0.14], [2.5, 72, 0.14], [3, 74, 0.17], [4, 79, 0.18], [4.5, 78, 0.13], [5, 79, 0.2]],
      left: [[0, 43, 0.1], [0.05, 62, 0.05], [3, 48, 0.1], [3.05, 64, 0.05], [5, 43, 0.1], [5.05, 59, 0.06], [5.1, 62, 0.05]],
      bells: [[1, 88, 0.05], [2.5, 91, 0.04], [5, 95, 0.05], [5.5, 98, 0.035]]
    },
    moonLotus: {
      beat: 0.5,
      felt: [[0, 63, 0.15], [1, 70, 0.17], [1.5, 74, 0.15], [2, 72, 0.15], [3, 67, 0.16], [4, 65, 0.14], [4.5, 70, 0.15], [5, 67, 0.19]],
      left: [[0, 39, 0.1], [0.05, 58, 0.05], [2, 44, 0.1], [2.05, 60, 0.05], [4, 46, 0.1], [4.05, 62, 0.05], [5, 39, 0.1], [5.05, 55, 0.06]],
      bells: [[1, 86, 0.045], [2, 91, 0.04], [5, 94, 0.045], [5.5, 98, 0.03]]
    },
    // 「风筝春信」 D Lydian, 4/4 (the level-7 key): the piano lifts D-F#-A, leans on the bright G#, climbs to D6 like a
    // kite catching the gust and settles on A over D; the celesta twinkles the first star. New material.
    springKite: {
      beat: 0.4,
      felt: [[0, 62, 0.15], [0.5, 66, 0.15], [1, 69, 0.19], [2, 68, 0.14], [2.5, 69, 0.15], [3, 74, 0.2], [4, 73, 0.14], [4.5, 71, 0.14], [5, 69, 0.19]],
      left: [[0, 38, 0.1], [0.05, 57, 0.05], [2, 40, 0.1], [2.05, 59, 0.05], [3, 43, 0.1], [3.05, 62, 0.05], [5, 38, 0.1], [5.05, 54, 0.06], [5.1, 57, 0.05]],
      bells: [[1, 93, 0.045], [3, 90, 0.045], [5, 98, 0.05], [5.5, 93, 0.035]]
    },
    snowWaltz: {
      beat: 0.42,
      felt: [[0, 72, 0.17], [0.5, 75, 0.15], [1, 80, 0.21], [2.5, 79, 0.15], [3, 80, 0.17], [3.5, 82, 0.16], [4, 84, 0.2], [5.5, 82, 0.12], [6, 80, 0.19]],
      left: [[1, 56, 0.1], [1.04, 63, 0.06], [2, 72, 0.045], [4, 49, 0.1], [4.05, 65, 0.06], [5, 68, 0.045], [6, 44, 0.1], [6.05, 60, 0.06], [6.1, 63, 0.05]],
      bells: [[1, 87, 0.05], [4, 91, 0.045], [6, 92, 0.05], [6.5, 99, 0.035], [7, 96, 0.03]]
    }
  };
  function playCue(name) {
    stopCue(0.05);
    var GA = root.GardenAudio, K = GA && GA.kit, V = root.__music2 && root.__music2.voices;
    if (muted || !GA || !K || !V || !V.felt || !GA.context || !GA.sfxOut || !GA.isMusicOn || !GA.isMusicOn()) return false;
    var ctx = GA.context(), out = GA.sfxOut();
    if (!ctx || !out || ctx.state !== 'running') return false;
    var C = CUES[name] || CUES.snowWaltz, bus = K.gain(1, out), t = ctx.currentTime + 0.12, i;
    var bell = root.__l3Score && root.__l3Score.celesta ? root.__l3Score.celesta : (K.musicBox || null);
    try {
      for (i = 0; i < C.felt.length; i++) V.felt(t + C.felt[i][0] * C.beat, C.felt[i][1], C.felt[i][2], bus);
      for (i = 0; i < C.left.length; i++) V.felt(t + C.left[i][0] * C.beat, C.left[i][1], C.left[i][2], bus);
      if (bell) for (i = 0; i < C.bells.length; i++) bell(t + C.bells[i][0] * C.beat, C.bells[i][1], C.bells[i][2], bus);
    } catch (e) { /* the reveal never waits on sound */ }
    // Duck the island's music under the cue, then hand it back.
    var vol = GA.getVolumes ? GA.getVolumes().music : null;
    if (vol !== null && GA.setMusicVolume) { GA.setMusicVolume(vol * 0.35); }
    cue = { bus: bus, ctx: ctx, vol: vol, timer: setTimeout(function () { restoreMusic(); }, 3600) };
    return true;
  }
  function restoreMusic() {
    var GA = root.GardenAudio;
    if (cue && cue.vol !== null && GA && GA.setMusicVolume) { GA.setMusicVolume(cue.vol); cue.vol = null; }
  }
  function stopCue(fade) {
    if (!cue) return;
    var c = cue; cue = null;
    clearTimeout(c.timer);
    if (c.vol !== null && root.GardenAudio && root.GardenAudio.setMusicVolume) root.GardenAudio.setMusicVolume(c.vol);
    try { var now = c.ctx.currentTime; c.bus.gain.cancelScheduledValues(now); c.bus.gain.setValueAtTime(c.bus.gain.value, now); c.bus.gain.linearRampToValueAtTime(0.0001, now + fade); } catch (e) { /* closed */ }
    setTimeout(function () { try { c.bus.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.3) * 1000);
  }

  /* ------------------------------ DOM ------------------------------- */
  function size() {
    var vw = root.innerWidth || 390, vh = root.innerHeight || 844;
    var w = Math.min(vw * 0.76, 310, (vh - 250) * FW / FH);
    w = Math.max(150, Math.round(w));
    return { w: w, h: Math.round(w * FH / FW) };
  }
  function build() {
    if (ov) return;
    ov = doc.createElement('div'); ov.id = 'holoOv'; ov.hidden = true;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'holoHead');
    var slices = '';
    for (var i = 1; i <= 8; i++) slices += '<div class="hc-slice" style="transform:translateZ(' + (-i * 0.7).toFixed(1) + 'px)"></div>';
    ov.innerHTML = '<div class="hc-aura"></div><div class="hc-eyebrow" id="holoEyebrow"></div><div class="hc-head" id="holoHead"></div>' +
      '<div class="hc-stage"><div class="hc-shadow"></div><canvas class="hc-pb"></canvas><div class="hc-fly"><div class="hc-card">' + slices +
      '<div class="hc-back"></div><div class="hc-front"><div class="hc-win"><canvas class="hc-face"></canvas><canvas class="hc-foil"></canvas>' +
      '<canvas class="hc-spark"></canvas><div class="hc-sweep"></div><div class="hc-glare"></div><div class="hc-band"><div class="hc-title"></div></div>' +
      '<div class="hc-no"></div></div></div></div></div><canvas class="hc-pf"></canvas></div>' +
      '<div class="hc-note" id="holoNote"></div><button class="hc-take" id="holoTake" type="button"></button>';
    doc.body.appendChild(ov);
    ['Eyebrow', 'Head', 'Note', 'Take'].forEach(function (k) { el[k] = doc.getElementById('holo' + k); });
    ['stage', 'fly', 'card', 'back', 'front', 'face', 'foil', 'spark', 'title', 'no', 'pb', 'pf', 'shadow'].forEach(function (k) { el[k] = ov.querySelector('.hc-' + k); });
    el.Take.addEventListener('click', function (e) { e.stopPropagation(); take(); });
    // The overlay is an input shield: nothing underneath reacts while a card is up.
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(function (k) {
      ov.addEventListener(k, function (e) { e.stopPropagation(); });
    });
    ov.addEventListener('pointerdown', function (e) {
      if (e.target === el.Take) return;
      askGyro();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ry: dragT.x, rx: dragT.y };
      dragT.w = 1;
      try { ov.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    });
    ov.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      dragT.x = Math.max(-32, Math.min(32, drag.ry + (e.clientX - drag.x) * 0.28));
      dragT.y = Math.max(-24, Math.min(24, drag.rx - (e.clientY - drag.y) * 0.22));
    });
    function up(e) { if (drag && e.pointerId === drag.id) drag = null; }
    ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
    doc.addEventListener('keydown', function (e) { if (open && (e.key === 'Escape' && mode === 'view')) close(); });
    root.addEventListener('deviceorientation', function (e) {
      if (!open || e.beta === null || e.gamma === null || e.beta === undefined) return;
      gyro = { rx: Math.max(-14, Math.min(14, (e.beta - 45) * 0.35)), ry: Math.max(-20, Math.min(20, e.gamma * 0.5)) }; gyroOn = true;
    });
  }
  // iOS asks before it shares the gyro: only ever from the player's own touch, and never waited on.
  function askGyro() {
    if (permAsked) return; permAsked = true;
    try { var D = root.DeviceOrientationEvent; if (D && typeof D.requestPermission === 'function') D.requestPermission().then(function () {}, function () {}); } catch (e) { /* drag + idle are enough */ }
  }
  function canvasSize(c, w, h) { c.width = Math.round(w * pr); c.height = Math.round(h * pr); }
  function layout() {
    var s = size();
    pr = Math.min(1.5, root.devicePixelRatio || 1);
    ov.style.setProperty('--hc-w', s.w + 'px'); ov.style.setProperty('--hc-h', s.h + 'px');
    var inner = s.w * 0.928, innerH = s.h * 0.948;
    el.face.width = FW; el.face.height = FH;
    el.foil.width = AW; el.foil.height = AH;
    canvasSize(el.spark, inner, innerH);
    canvasSize(el.pb, s.w * 1.5, s.h * 1.36); canvasSize(el.pf, s.w * 1.5, s.h * 1.36);
    el.title.style.fontSize = Math.max(14, Math.min(18, s.w * 0.058)).toFixed(1) + 'px';
    return s;
  }
  function theme(c) {
    ov.style.setProperty('--hc-r1', c.rim[0]); ov.style.setProperty('--hc-r2', c.rim[1]); ov.style.setProperty('--hc-r3', c.rim[2]);
    ov.style.setProperty('--hc-glow', c.glow);
    el.title.innerHTML = c.title + ' · <b>' + c.rarity + '</b>';
    el.no.textContent = 'No.' + c.no;
    el.back.textContent = c.mark || '✦';
  }

  /* --------------------------- face analysis ------------------------ */
  function placeholder(g, c) {
    var gr = g.createLinearGradient(0, 0, FW, FH);
    gr.addColorStop(0, '#3c4f86'); gr.addColorStop(0.6, '#1f2a58'); gr.addColorStop(1, '#141c3c');
    g.fillStyle = gr; g.fillRect(0, 0, FW, FH);
    g.fillStyle = 'rgba(255,240,210,.85)'; g.font = '64px serif'; g.textAlign = 'center'; g.fillText(c.mark || '✦', FW / 2, FH * 0.48);
  }
  function loadFace() {
    var c = cur, g = el.face.getContext('2d');
    if (!faces[c.n]) { placeholder(g, c); analyse(); return; }
    var img = new root.Image();
    img.onload = function () { if (cur !== c) return; g.drawImage(img, 0, 0, FW, FH); analyse(); };
    img.onerror = function () { placeholder(g, c); analyse(); };
    img.src = faces[c.n];
  }
  // Masks for the holo pass at 120x168: luma, the bright/foil and dark/rainbow regions, border, Sobel gradient.
  function analyse() {
    var t = doc.createElement('canvas'); t.width = AW; t.height = AH;
    var g = t.getContext('2d'); g.drawImage(el.face, 0, 0, AW, AH);
    var d = g.getImageData(0, 0, AW, AH).data, N = AW * AH, L = new Float32Array(N), i, x, y;
    for (i = 0; i < N; i++) L[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    var bright = new Float32Array(N), dark = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N), border = new Float32Array(N);
    function sm(a, b, v) { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
    for (y = 0; y < AH; y++) for (x = 0; x < AW; x++) {
      i = y * AW + x;
      var xm = Math.max(0, x - 1), xp = Math.min(AW - 1, x + 1), ym = Math.max(0, y - 1), yp = Math.min(AH - 1, y + 1);
      var a = L[ym * AW + xm], b = L[ym * AW + x], c2 = L[ym * AW + xp], dd = L[y * AW + xm], f = L[y * AW + xp], gg = L[yp * AW + xm], h = L[yp * AW + x], k = L[yp * AW + xp];
      gx[i] = (c2 + 2 * f + k) - (a + 2 * dd + gg); gy[i] = (gg + 2 * h + k) - (a + 2 * b + c2);
      bright[i] = sm(0.55, 0.88, L[i]); dark[i] = 1 - sm(0.12, 0.42, L[i]);
      var e = Math.min(x, y, AW - 1 - x, AH - 1 - y); border[i] = 1 - sm(1, 6, e);
    }
    A = { L: L, bright: bright, dark: dark, gx: gx, gy: gy, border: border };
    foilCtx = el.foil.getContext('2d'); foilImg = foilCtx.createImageData(AW, AH);
    // Sparkle anchors: the brightest local highlights (lanterns, the window, the moon), kept apart.
    var cand = [];
    for (y = 6; y < AH - 22; y += 3) for (x = 6; x < AW - 6; x += 3) { i = y * AW + x; if (L[i] > 0.62) cand.push([L[i] + Math.random() * 0.02, x, y]); }
    cand.sort(function (p, q) { return q[0] - p[0]; });
    anchors = [];
    for (i = 0; i < cand.length && anchors.length < 8; i++) {
      var p = cand[i], far = anchors.every(function (q) { return Math.abs(q.x - p[1]) + Math.abs(q.y - p[2]) > 18; });
      if (far) anchors.push({ x: p[1] / AW, y: p[2] / AH, s: 0.7 + 0.6 * Math.random(), ph: Math.random() * 6.28 });
    }
    while (anchors.length < 5) anchors.push({ x: 0.15 + Math.random() * 0.7, y: 0.12 + Math.random() * 0.55, s: 0.6 + 0.5 * Math.random(), ph: Math.random() * 6.28 });
  }
  var HUE = (function () {
    var lut = new Uint8Array(256 * 3);
    for (var i = 0; i < 256; i++) {
      var h = i / 256 * 6, k = function (n) { var v = Math.abs(((h + n) % 6) - 3) - 1; return v < 0 ? 0 : v > 1 ? 1 : v; };
      lut[i * 3] = 255 * k(0); lut[i * 3 + 1] = 255 * k(4); lut[i * 3 + 2] = 255 * k(2);
    }
    return lut;
  })();
  // Per-card iridescence (idea from HammasT1/holo_card's palette foil, MIT: the band phase walks a small themed palette
  // instead of the whole spectrum): the card's three foil hues, smoothly cycled, mixed 60/40 with the plain rainbow so
  // every card still reads as holographic but each chapter keeps its own colour (sage/gold/sky for 4, pink/teal for 5).
  var LUTS = {};
  function lutFor(c) {
    if (LUTS[c.n]) return LUTS[c.n];
    var lut = new Uint8Array(256 * 3), hs = c.foil || [0, 120, 240], m = hs.length, i, j;
    function hsv(h, sat) { h = ((h % 360) + 360) % 360 / 60; return [0, 4, 2].map(function (n) { var v = Math.abs(((h + n) % 6) - 3) - 1; v = v < 0 ? 0 : v > 1 ? 1 : v; return 255 * (1 - sat + sat * v); }); }
    for (i = 0; i < 256; i++) {
      var x = i / 256 * m, k = Math.floor(x), f = x - k, sm = f * f * (3 - 2 * f);
      var a = hsv(hs[k % m], 0.72), b = hsv(hs[(k + 1) % m], 0.72);
      for (j = 0; j < 3; j++) lut[i * 3 + j] = Math.round((a[j] + (b[j] - a[j]) * sm) * 0.6 + HUE[i * 3 + j] * 0.4);
    }
    return (LUTS[c.n] = lut);
  }
  // The holo "shader": one pass over the 120x168 masks, screened over the face.
  function shade(time, lx, ly, sweep) {
    if (!A || !foilImg) return;
    var o = foilImg.data, N = AW * AH, tint = cur.tint, HUE = lutFor(cur), i, x, y, amp = reduced ? 0.6 : 1;
    var lnx = lx * 0.8 + 0.25, lny = ly * 0.8 - 0.5, shift = lx * 0.32 + ly * 0.22 + time * 0.025;
    for (y = 0; y < AH; y++) {
      var v = y / AH;
      for (x = 0; x < AW; x++) {
        i = y * AW + x;
        var u = x / AW, q = u * 0.62 + v * 0.38 - sweep, band = Math.exp(-q * q * 46);
        var hu = ((u * 0.9 + v * 0.7 + shift + A.L[i] * 0.35) * 256 * 1.6) & 255;
        var rain = (0.1 + 0.55 * A.dark[i] + 0.5 * A.border[i]) * (0.45 + 0.55 * band) * amp;
        var foil = (A.bright[i] * 0.55 + A.border[i] * 0.85) * (0.25 + 0.95 * band) * amp;
        var emb = A.gx[i] * lnx + A.gy[i] * lny; emb = emb > 0 ? emb * 210 : 0;
        var glass = band * 34;
        var r = HUE[hu * 3] * rain * 0.42 + tint[0] * foil * 0.5 + emb + glass;
        var g2 = HUE[hu * 3 + 1] * rain * 0.42 + tint[1] * foil * 0.5 + emb + glass;
        var b = HUE[hu * 3 + 2] * rain * 0.42 + tint[2] * foil * 0.5 + emb + glass;
        o[i * 4] = r > 255 ? 255 : r; o[i * 4 + 1] = g2 > 255 ? 255 : g2; o[i * 4 + 2] = b > 255 ? 255 : b; o[i * 4 + 3] = 255;
      }
    }
    foilCtx.putImageData(foilImg, 0, 0);
  }
  function star(g, x, y, r, a, col) {
    g.globalAlpha = a; g.fillStyle = col;
    g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r * 0.32, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r * 0.32, y); g.quadraticCurveTo(x, y, x, y - r); g.fill();
    g.beginPath(); g.moveTo(x - r * 0.75, y); g.quadraticCurveTo(x, y, x, y - r * 0.24); g.quadraticCurveTo(x, y, x + r * 0.75, y); g.quadraticCurveTo(x, y, x, y + r * 0.24); g.quadraticCurveTo(x, y, x - r * 0.75, y); g.fill();
    var gr = g.createRadialGradient(x, y, 0, x, y, r * 0.5); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.globalAlpha = a * 0.8; g.beginPath(); g.arc(x, y, r * 0.5, 0, 6.283); g.fill();
  }
  function sparkles(time, sweep) {
    var c = el.spark, g = sparkCtx || (sparkCtx = c.getContext('2d')), W = c.width, Hh = c.height;
    g.clearRect(0, 0, W, Hh);
    for (var i = 0; i < anchors.length; i++) {
      var s = anchors[i], q = s.x * 0.62 + s.y * 0.38 - sweep, peak = Math.exp(-q * q * 60);
      var a = Math.min(1, 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(time * 2.1 + s.ph)) + peak * 0.95);
      star(g, s.x * W, s.y * Hh, (7 + 9 * peak) * s.s * pr, a, '#fffaf0');
    }
    g.globalAlpha = 1;
  }
  function makeMotes() {
    motes = [];
    var n = reduced ? 10 : 34;
    for (var i = 0; i < n; i++) motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.9, v: 0.012 + Math.random() * 0.03, ph: Math.random() * 6.28, front: i % 3 === 0 });
  }
  function drawMotes(time, dt) {
    var gb = el.pb.getContext('2d'), gf = el.pf.getContext('2d'), W = el.pb.width, Hh = el.pb.height, tint = cur.tint;
    gb.clearRect(0, 0, W, Hh); gf.clearRect(0, 0, W, Hh);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i]; m.y -= m.v * dt; if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
      var g = m.front ? gf : gb, x = (m.x + 0.03 * Math.sin(time * 0.5 + m.ph)) * W, y = m.y * Hh, a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time * 1.7 + m.ph));
      if (!m.front && x > W * 0.17 && x < W * 0.83 && y > Hh * 0.13 && y < Hh * 0.87) a *= 0.3;
      g.globalAlpha = a; g.fillStyle = 'rgb(' + tint[0] + ',' + tint[1] + ',' + tint[2] + ')';
      g.beginPath(); g.arc(x, y, m.r * pr * (m.front ? 1.4 : 1), 0, 6.283); g.fill();
    }
    gb.globalAlpha = gf.globalAlpha = 1;
  }

  /* ------------------------------ loop ------------------------------ */
  function frame(now) {
    raf = 0;
    if (!open) return;
    var time = (now - t0) / 1000, dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016); last = now; frameNo++;
    var amp = reduced ? 0.3 : 1, w = 2 * Math.PI / 6.4;
    var idle = { ry: 17 * Math.sin(time * w) * amp, rx: 10 * Math.sin(time * w * 0.5 + 1.1) * Math.cos(time * w * 0.5) * amp, rz: 1.6 * Math.sin(time * w * 0.7) * amp };
    if (!drag) dragT.w = Math.max(0, dragT.w - dt * 0.6);
    var k = dragT.w, gx = gyroOn && gyro ? gyro.rx : 0, gy = gyroOn && gyro ? gyro.ry : 0;
    var aim = { ry: idle.ry * (1 - k) + dragT.x * k + gy, rx: idle.rx * (1 - k) + dragT.y * k + gx, rz: idle.rz * (1 - k) };
    var f = Math.min(1, dt * 7);
    tilt.rx += (aim.rx - tilt.rx) * f; tilt.ry += (aim.ry - tilt.ry) * f; tilt.rz += (aim.rz - tilt.rz) * f;
    var lift = reduced ? 0 : 6 * Math.sin(time * 1.3);
    el.card.style.transform = 'translate3d(0,' + lift.toFixed(2) + 'px,0) rotateX(' + tilt.rx.toFixed(2) + 'deg) rotateY(' + tilt.ry.toFixed(2) + 'deg) rotateZ(' + tilt.rz.toFixed(2) + 'deg)';
    el.shadow.style.transform = 'translateX(' + (-tilt.ry * 0.8).toFixed(1) + 'px) scaleX(' + (1 - Math.abs(tilt.ry) / 90).toFixed(3) + ')';
    var lx = tilt.ry / 20, ly = -tilt.rx / 12;
    var sweep = ((time * (reduced ? 0.06 : 0.16) + lx * 0.18 + ly * 0.1) % 1.6 + 1.6) % 1.6 - 0.3;
    var st = ov.style;
    st.setProperty('--hc-ang', (tilt.ry * 4 + tilt.rx * 3 + time * 8).toFixed(1) + 'deg');
    st.setProperty('--hc-px', (50 + tilt.ry * 2.2).toFixed(1) + '%'); st.setProperty('--hc-py', (35 - tilt.rx * 2.6).toFixed(1) + '%');
    st.setProperty('--hc-sw', ((sweep - 0.5) * 70).toFixed(1) + '%');
    // The per-pixel pass at half the display rate is plenty for a slow shimmer and keeps phones cool.
    if (frameNo % 2 === 0 || reduced) shade(time, lx, ly, sweep);
    sparkles(time, sweep);
    drawMotes(time, dt);
    raf = root.requestAnimationFrame(frame);
  }
  function start() { if (!raf) { last = 0; raf = root.requestAnimationFrame(frame); } }

  /* ------------------------------- API ------------------------------ */
  function show(n, how) {
    build();
    cur = R.card(n); mode = how; open = true; doneOnce = false;
    ov.dataset.card = cur.n;
    var s = layout(); theme(cur);
    el.Eyebrow.textContent = how === 'reveal' ? (cur.eyebrow || '浮岛纪念 · 闪卡') : '浮岛卡册';
    el.Head.textContent = how === 'reveal' ? '获得一张闪卡' : cur.title;
    el.Note.textContent = '拖动卡片，看看光';
    el.Take.textContent = how === 'reveal' ? '收下' : '放回';
    el.Take.setAttribute('aria-label', how === 'reveal' ? '收下闪卡' : '放回卡册');
    tilt = { rx: 0, ry: 0, rz: 0 }; dragT = { x: 0, y: 0, w: 0 }; drag = null; frameNo = 0;
    makeMotes(); loadFace();
    ov.className = how === 'reveal' && !reduced ? 'hc-in' : '';
    ov.hidden = false;
    t0 = root.performance ? root.performance.now() : Date.now();
    start();
    setTimeout(function () { if (open && el.Take) try { el.Take.focus({ preventScroll: true }); } catch (e) { el.Take.focus(); } }, reduced ? 0 : 900);
    return s;
  }
  function hide() {
    open = false; mode = ''; drag = null;
    if (raf) { root.cancelAnimationFrame(raf); raf = 0; }
    if (ov) { ov.hidden = true; ov.className = ''; }
    stopCue(0.4);
  }
  function take() {
    if (!open) return;
    if (mode !== 'reveal') { close(); return; }
    var firstClaim = cur ? grant(cur.n) : false;
    if (cur && root.GardenTelemetry && root.GardenTelemetry.track) {
      root.GardenTelemetry.track('holo_card_claim', {
        level: cur.n,
        firstClaim: firstClaim,
        ownedCount: state().owned.length,
        totalCards: R.count,
        faceSource: faceSrc[cur.n] || 'live'
      });
    }
    var cb = onDone; onDone = null;
    hide();
    if (!doneOnce && typeof cb === 'function') { doneOnce = true; cb(); }
  }
  // play({level, source, onContinue}): reveal the level's card; 收下 keeps it and calls onContinue exactly once.
  function play(o) {
    o = o || {};
    var c = R.card(o.level);
    if (!c || !enabled) return false;
    if (open) return mode === 'reveal' && cur === c; // a second call while this card is up is the same reveal
    onDone = typeof o.onContinue === 'function' ? o.onContinue : null;
    granted = false;
    show(c.n, 'reveal');
    // No still from the film yet (?l6cutscene=0, reduced motion): take one of the island as it is right now.
    if (!faces[c.n] || (c.n === 7 && faceSrc[7] !== 'film')) want = { n: c.n, src: 'live' };
    playCue(c.sound);
    return true;
  }
  // Hook helper for the level scripts: true if the reveal took over (cont then runs after 收下).
  function reveal(n, cont, stats) {
    if (root.GardenTelemetry && root.GardenTelemetry.track) {
      var cs = root['__l' + n + 'Cutscene'];
      var dur = cs && !cs._lazyStub && cs.duration ? cs.duration() : 0;
      var wt = cs && !cs._lazyStub && cs.time ? Math.round(cs.time() * 10) / 10 : 0;
      root.GardenTelemetry.track('cutscene_end', { level: n, watchedSec: stats ? stats.watchedSec : wt, durationSec: stats ? stats.durationSec : dur, skipped: stats ? stats.skipped : dur > 0 && wt < dur - 1 });
    }
    return play({ level: n, source: 'level' + n, onContinue: cont });
  }
  function close() {
    if (!open) return false;
    var cb = mode === 'reveal' ? onDone : null; onDone = null;
    if (mode === 'reveal' && cur) grant(cur.n);
    hide();
    if (cb && !doneOnce) { doneOnce = true; cb(); }
    return true;
  }
  function view(n) {
    var c = R.card(n);
    if (!c || !R.owned(state(), c.n) || open) return false;
    show(c.n, 'view');
    return true;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  // The 卡册 tab of 浮岛手账: six slots, owned cards open the viewer (never re-grant), the rest stay quiet silhouettes.
  function albumHTML() {
    var s = state(), n = s.owned.length, h = '<p class="jr-note">每一关的过场之后会得到一张闪卡 · 已收 ' + n + ' / ' + R.count + '</p><div class="hc-album">';
    R.cards.forEach(function (c) {
      var got = R.owned(s, c.n);
      if (got) h += '<button class="hc-slot owned" type="button" data-holo-card="' + c.n + '" style="--hc-r1:' + c.rim[0] + ';--hc-r2:' + c.rim[1] + '" aria-label="查看闪卡 ' + esc(c.title) + '">' +
        (faces[c.n] ? '<img alt="" src="' + faces[c.n] + '">' : '<i>' + esc(c.mark || '✦') + '</i>') + '<span>' + esc(c.title) + '<small>No.' + c.no + ' · ' + c.rarity + '</small></span></button>';
      else h += '<div class="hc-slot locked" aria-label="未获得 ' + esc(c.title) + '"><div class="hc-sil">' + esc(c.mark || '✧') + '</div><span>' + esc(c.title) + '<small>No.' + c.no + ' · 未获得</small></span></div>';
    });
    return h + '</div>';
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-holo-card]') : null;
    if (t) { e.stopPropagation(); view(+t.getAttribute('data-holo-card')); }
  }, true);

  root.__holoCards = {
    enabled: function () { return enabled; },
    setEnabled: function (v) { enabled = !!v; return enabled; },
    attach: function (h) { hooks = h || null; if (hooks && hooks.progress && !hooks.progress.holo) hooks.progress.holo = R.normalize(null); return this; },
    play: play, reveal: reveal, close: close, view: view, take: take,
    playing: function () { return open; },
    mode: function () { return mode; },
    owned: function (n) { return R.owned(state(), n); },
    grant: grant,
    faceReady: function (n) { return !!faces[n]; },
    // Optional external face provider for the keepsake viewer.
    setFace: function (n, url) { if (!R.card(n) || typeof url !== 'string' || url.indexOf('data:image/') !== 0) return false; setFace(+n, url, 'film'); return faceSrc[+n] === 'film'; },
    faceSource: function (n) { return faceSrc[n] || null; },
    openAlbum: function () { if (hooks && hooks.open) { hooks.open('cards'); return true; } return false; },
    albumHTML: albumHTML,
    cards: function () { return R.cards.map(function (c) { return { n: c.n, title: c.title, no: c.no, rarity: c.rarity, live: c.live, sound: c.sound }; }); },
    state: function () { return { open: open, mode: mode, level: cur ? cur.n : 0, tilt: { rx: +tilt.rx.toFixed(2), ry: +tilt.ry.toFixed(2), rz: +tilt.rz.toFixed(2) }, drag: dragT.w, owned: state().owned.slice(), sound: cur ? cur.sound : '', face: cur ? faceSrc[cur.n] || null : null, cue: !!cue, reduced: reduced, pr: pr, anchors: anchors.length }; }
  };
})(window, document);
