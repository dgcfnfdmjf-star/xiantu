/* =====================================================================
 * l7-kite-rope.js  —  Dusk Floating Island, Level 7 (鸢鸢春信)
 * Verlet rope (14 segments, 3 relaxation passes, fixed 1/60 s substeps)
 * + kite forces + steering input + ring / star hit tests.
 *
 * RULE 1 research note
 *  - heaxjs (github.com/coderosh/heaxjs, MIT): general Verlet engine; far
 *    heavier than needed, not used.
 *  - guerrillacontra/html5-es6-physics-rope and a shshaw rope gist: looked at
 *    for structure only (license not confirmed on the pages), NO code copied.
 *  - Re-derived from T. Jakobsen, "Advanced Character Physics" (GDC 2001):
 *    x' = x + (x - xprev)*damp + a*dt^2, then relax distance constraints.
 *    The idea of keeping drawing separate from the solver is credited to the
 *    guerrillacontra project.
 *
 * Performance: fixed DT = 1/60. At 60 fps = 1 substep/frame, at 30 fps = 2.
 * Max 5 substeps per frame (spiral-of-death guard).
 *
 * Coordinates are LOGICAL CSS pixels of the L7 layer (origin top-left).
 * Public API:  var r = HGL7Kite.create({w,h,anchorY});
 *   r.resize(w,h,anchorY)  r.reset()  r.launch(power)  r.hop(power)
 *   r.setGust(0..1) r.setWind(-1..1) r.setHold(bool) r.setSteer(-1..1)
 *   r.setAssist(0..1) r.setRings([{nx,ny,nr}]) r.setStar({nx,ny,nr}|null)
 *   r.onRing=function(i,ring){}  r.onStar=function(star){}
 *   r.update(frameDtSeconds) r.draw(ctx) r.attachInput(el) -> detach fn
 *   r.getRings() r.getStar() r.getState() r.setSprite(img)
 * ===================================================================== */
(function (global) {
  'use strict';

  var DT = 1 / 60, MAX_STEPS = 5, SEGS = 14, TAIL = 6, ITER = 3;
  // V9.7 tuning: the string must be much lighter than the kite's lift (14 segments x GRAV_ROPE vs the kite's net lift
  // over its heavier PBD weight); at 170 the kite could never lift its own string and hovered ~100 px over the meadow.
  var LIFT = 1300, GRAV_KITE = 520, GRAV_ROPE = 30, GRAV_TAIL = 60;
  var STEER_F = 620, DRAG_F = 160;
  var LET_OUT = 0.20, REEL_IN = 0.10;      // fraction of string range per second
  var DAMP_ROPE = 0.994, DAMP_KITE = 0.985, KITE_W = 0.45;
  var DWELL = 0.7;                         // seconds the kite must stay on the star

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function segDist(ax, ay, bx, by, cx, cy) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = 0;
    if (l2 > 1e-9) { t = ((cx - ax) * dx + (cy - ay) * dy) / l2; t = t < 0 ? 0 : (t > 1 ? 1 : t); }
    var qx = ax + dx * t - cx, qy = ay + dy * t - cy;
    return Math.sqrt(qx * qx + qy * qy);
  }

  function KiteRope(o) {
    o = o || {};
    this.segs = SEGS; this.tailN = TAIL; this.n = SEGS + 1 + TAIL;
    var n = this.n;
    this.x = new Float64Array(n); this.y = new Float64Array(n);
    this.px = new Float64Array(n); this.py = new Float64Array(n);
    this.w = o.w || 390; this.h = o.h || 844;
    this.ax = 0; this.ay = 0; this.k = 1; this.groundY = 0; this.minLen = 100; this.maxLen = 500;
    this.holding = false; this.steerIn = 0; this.steer = 0;
    this.gust = 0.5; this.windDir = 0; this.assist = 0;
    this.lenT = 0.2; this.lenCur = 0.2;
    this.launched = false; this.acc = 0; this.time = 0; this.glow = 0; this.dwell = 0;
    this.ringSpecs = []; this.rings = []; this.starSpec = null; this.star = null;
    this.onRing = null; this.onStar = null; this.sprite = null;
    this.resize(this.w, this.h, o.anchorY);
    this.reset();
  }

  KiteRope.prototype.resize = function (w, h, anchorY) {
    var oax = this.ax, oay = this.ay, wasLaunched = this.launched, i;
    this.w = w; this.h = h;
    this.k = clamp(Math.min(w / 390, h / 800), 0.6, 1.5);
    this.ax = w * 0.5;
    this.ay = (anchorY != null) ? anchorY : h * 0.9;
    this.groundY = this.ay + 6 * this.k;
    this.minLen = 0.30 * this.ay;
    this.maxLen = Math.max(this.minLen + 60, this.ay - 0.08 * h);
    if (wasLaunched && oax) {                 // keep the flying rope attached after a resize
      var dx = this.ax - oax, dy = this.ay - oay;
      for (i = 0; i < this.n; i++) { this.x[i] += dx; this.y[i] += dy; this.px[i] += dx; this.py[i] += dy; }
    }
    this._layoutAll();
  };

  KiteRope.prototype.reset = function () {
    var S = this.segs, n = this.n, i, f;
    this.launched = false; this.lenT = this.lenCur = 0.2;
    this.holding = false; this.steer = this.steerIn = 0; this.dwell = 0; this.acc = 0; this.glow = 0;
    for (i = 0; i < n; i++) {                 // rope + kite lying on the meadow
      f = i <= S ? i / S : 1 + (i - S) / this.tailN;
      this.x[i] = this.ax + f * 70 * this.k;
      this.y[i] = this.groundY - (i > 0 ? 2 : 0);
      this.px[i] = this.x[i]; this.py[i] = this.y[i];
    }
    for (i = 0; i < this.rings.length; i++) this.rings[i].hit = false;
  };

  KiteRope.prototype.launch = function (power) {
    var i, v = (power || 950) * this.k * DT;
    this.launched = true; this.lenT = this.lenCur = 0.28;
    for (i = 1; i < this.n; i++) this.py[i] = this.y[i] + v * (0.5 + 0.5 * Math.min(1, i / this.segs));
  };

  KiteRope.prototype.hop = function (power) {  // failed launch: kite flops up a little
    var v = (power || 240) * this.k * DT, i;
    for (i = this.segs - 1; i < this.n; i++) this.py[i] = this.y[i] + v;
  };

  KiteRope.prototype.setGust = function (g) { this.gust = clamp(g, 0, 1); };
  KiteRope.prototype.setWind = function (d) { this.windDir = clamp(d, -1, 1); };
  KiteRope.prototype.setHold = function (b) { this.holding = !!b; };
  KiteRope.prototype.setSteer = function (s) { this.steerIn = clamp(s, -1, 1); };
  KiteRope.prototype.setAssist = function (a) { this.assist = clamp(a, 0, 1); };
  KiteRope.prototype.setSprite = function (img) { this.sprite = img || null; };

  /* ---- rings / star (normalized screen coords, clamped into reachable annulus) ---- */
  KiteRope.prototype._layoutOne = function (s) {
    var x = s.nx * this.w, y = s.ny * this.h;
    var dx = x - this.ax, dy = y - this.ay, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var lo = this.minLen * 1.04, hi = this.maxLen * 0.96;
    if (d > hi) { x = this.ax + dx / d * hi; y = this.ay + dy / d * hi; }
    else if (d < lo) { x = this.ax + dx / d * lo; y = this.ay + dy / d * lo; }
    return { x: x, y: y, r: (s.nr || 34) * this.k };
  };
  KiteRope.prototype._layoutAll = function () {
    var i, p;
    for (i = 0; i < this.ringSpecs.length; i++) {
      p = this._layoutOne(this.ringSpecs[i]);
      if (!this.rings[i]) this.rings[i] = { hit: false };
      this.rings[i].x = p.x; this.rings[i].y = p.y; this.rings[i].r = p.r;
    }
    if (this.starSpec) {
      p = this._layoutOne(this.starSpec);
      if (!this.star) this.star = { active: true, progress: 0 };
      this.star.x = p.x; this.star.y = p.y; this.star.r = p.r;
    }
  };
  KiteRope.prototype.setRings = function (list) {
    this.ringSpecs = list || []; this.rings = []; this._layoutAll();
  };
  KiteRope.prototype.setStar = function (spec) {
    this.starSpec = spec || null; this.star = null; this.dwell = 0;
    if (spec) { this._layoutAll(); this.star.active = true; this.star.progress = 0; }
  };
  KiteRope.prototype.getRings = function () { return this.rings; };
  KiteRope.prototype.getStar = function () { return this.star; };

  KiteRope.prototype._pickTarget = function () {
    var i, best = null, bd = 1e12, r, dx, dy, d, S = this.segs;
    if (this.star && this.star.active) return this.star;
    for (i = 0; i < this.rings.length; i++) {
      r = this.rings[i]; if (r.hit) continue;
      dx = r.x - this.x[S]; dy = r.y - this.y[S]; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  };

  /* ---- solver ---- */
  KiteRope.prototype._con = function (i, j, rest, wi, wj) {
    var x = this.x, y = this.y, dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy;
    if (d2 <= rest * rest) return;                 // one-sided: a rope may go slack
    var d = Math.sqrt(d2), diff = (d - rest) / d, ws = wi + wj;
    if (ws === 0) return;
    var si = wi / ws, sj = wj / ws;
    x[i] += dx * diff * si; y[i] += dy * diff * si;
    x[j] -= dx * diff * sj; y[j] -= dy * diff * sj;
  };

  KiteRope.prototype._step = function (dt) {
    var n = this.n, S = this.segs, x = this.x, y = this.y, px = this.px, py = this.py;
    var k = this.k, dt2 = dt * dt, i, a = this.assist, tgt = this._pickTarget();
    this.time += dt;

    // string length: hold = let out, release = slowly reel in; assist steers it toward the target
    if (this.launched) {
      this.lenT = clamp(this.lenT + (this.holding ? LET_OUT : -REEL_IN) * dt, 0, 1);
      if (a > 0.02 && tgt) {
        var tdx = tgt.x - this.ax, tdy = tgt.y - this.ay;
        var want = clamp((Math.sqrt(tdx * tdx + tdy * tdy) - this.minLen) / (this.maxLen - this.minLen), 0, 1);
        this.lenT += (want - this.lenT) * clamp(a * 1.6 * dt, 0, 1);
      }
    }
    this.lenCur += (this.lenT - this.lenCur) * Math.min(1, dt * 6);
    var rest = (this.minLen + this.lenCur * (this.maxLen - this.minLen)) / S;
    var tailRest = 11 * k;

    // steering (player input blended with assist)
    var sIn = this.steerIn;
    if (a > 0.02 && tgt) {
      var kang = Math.atan2(x[S] - this.ax, this.ay - y[S]);
      var tang = Math.atan2(tgt.x - this.ax, this.ay - tgt.y);
      sIn = sIn * (1 - a) + clamp((tang - kang) * 3.2, -1, 1) * a;
    }
    this.steer += (sIn - this.steer) * Math.min(1, dt * 7);

    // integrate (Verlet)
    x[0] = this.ax; y[0] = this.ay; px[0] = x[0]; py[0] = y[0];
    var g = this.gust, lift = this.launched ? LIFT * (0.35 + 0.65 * g) : 0;
    var kpx = x[S], kpy = y[S], maxd = 16 * k, axx, ayy, damp, vx, vy, vl, sc;
    for (i = 1; i < n; i++) {
      damp = DAMP_ROPE;
      if (i < S) { axx = this.windDir * 30 * g * k; ayy = GRAV_ROPE * k; }
      else if (i === S) {
        axx = this.windDir * DRAG_F * (0.2 + g) * k + this.steer * STEER_F * k;
        ayy = (GRAV_KITE - lift) * k; damp = DAMP_KITE;
      } else { axx = this.windDir * 60 * g * k; ayy = (GRAV_TAIL - lift * 0.1) * k; }
      vx = (x[i] - px[i]) * damp; vy = (y[i] - py[i]) * damp;
      vl = vx * vx + vy * vy;
      if (vl > maxd * maxd) { sc = maxd / Math.sqrt(vl); vx *= sc; vy *= sc; }
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx + axx * dt2; y[i] += vy + ayy * dt2;
    }

    // ground + kite bounds
    for (i = 1; i < n; i++) {
      if (y[i] > this.groundY) { y[i] = this.groundY; px[i] = x[i] - (x[i] - px[i]) * 0.5; py[i] = y[i]; }
    }
    if (x[S] < 0.04 * this.w) { x[S] = 0.04 * this.w; px[S] = x[S]; }
    else if (x[S] > 0.96 * this.w) { x[S] = 0.96 * this.w; px[S] = x[S]; }
    if (y[S] < 0.05 * this.h) { y[S] = 0.05 * this.h; py[S] = y[S]; }

    // relaxation: 3 passes
    for (var it = 0; it < ITER; it++) {
      x[0] = this.ax; y[0] = this.ay;
      for (i = 0; i < S; i++) this._con(i, i + 1, rest, i === 0 ? 0 : 1, (i + 1 === S) ? KITE_W : 1);
      for (i = S; i < n - 1; i++) this._con(i, i + 1, tailRest, i === S ? KITE_W : 1, 1);
    }

    // hit tests (swept segment so a fast kite cannot tunnel through a ring)
    if (!this.launched) return;
    var kx = x[S], ky = y[S], r, d;
    for (i = 0; i < this.rings.length; i++) {
      r = this.rings[i]; if (r.hit) continue;
      if (segDist(kpx, kpy, kx, ky, r.x, r.y) < r.r * (0.85 + 0.6 * a)) {
        r.hit = true; this.glow = 1;
        if (this.onRing) this.onRing(i, r);
      }
    }
    if (this.star && this.star.active) {
      var s = this.star;
      d = segDist(kpx, kpy, kx, ky, s.x, s.y);
      if (d < s.r * (0.9 + 0.5 * a)) { this.dwell += dt; this.glow = Math.max(this.glow, 0.6); }
      else this.dwell = Math.max(0, this.dwell - dt * 1.5);
      s.progress = clamp(this.dwell / DWELL, 0, 1);
      if (this.dwell >= DWELL) { s.active = false; this.dwell = 0; this.glow = 1; if (this.onStar) this.onStar(s); }
    }
  };

  KiteRope.prototype.update = function (frameDt) {
    this.acc += Math.min(frameDt, 0.1);
    var steps = 0;
    while (this.acc >= DT && steps < MAX_STEPS) { this._step(DT); this.acc -= DT; steps++; }
    if (steps === MAX_STEPS) this.acc = 0;
    if (this.glow > 0) this.glow = Math.max(0, this.glow - frameDt * 1.6);
  };

  KiteRope.prototype.getState = function () {
    var S = this.segs, dx = this.x[S] - this.ax, dy = this.ay - this.y[S];
    return {
      x: this.x[S], y: this.y[S], launched: this.launched, steer: this.steer,
      lenFrac: this.lenCur, angDeg: Math.atan2(dx, dy) * 180 / Math.PI,
      dist: Math.sqrt(dx * dx + dy * dy)
    };
  };

  /* ---- drawing (procedural; uses sprite if provided) ---- */
  KiteRope.prototype.draw = function (ctx) {
    var S = this.segs, n = this.n, x = this.x, y = this.y, k = this.k, i, mx, my;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // tail ribbon
    ctx.beginPath(); ctx.moveTo(x[S], y[S]);
    for (i = S + 1; i < n - 1; i++) {
      mx = (x[i] + x[i + 1]) / 2; my = (y[i] + y[i + 1]) / 2; ctx.quadraticCurveTo(x[i], y[i], mx, my);
    }
    ctx.lineTo(x[n - 1], y[n - 1]);
    ctx.strokeStyle = 'rgba(236,112,111,0.92)'; ctx.lineWidth = 3.2 * k; ctx.stroke();
    ctx.fillStyle = 'rgba(255,238,205,0.95)';
    for (i = S + 2; i < n; i += 2) { ctx.beginPath(); ctx.arc(x[i], y[i], 2.6 * k, 0, 6.2832); ctx.fill(); }

    // string
    ctx.beginPath(); ctx.moveTo(x[0], y[0]);
    for (i = 1; i < S; i++) {
      mx = (x[i] + x[i + 1]) / 2; my = (y[i] + y[i + 1]) / 2; ctx.quadraticCurveTo(x[i], y[i], mx, my);
    }
    ctx.lineTo(x[S], y[S]);
    ctx.strokeStyle = 'rgba(255,244,214,0.95)'; ctx.lineWidth = Math.max(1.4, 1.8 * k);
    if (this.glow > 0.02) { ctx.shadowColor = 'rgba(255,220,140,' + (0.9 * this.glow).toFixed(2) + ')'; ctx.shadowBlur = 10 * k; }
    ctx.stroke(); ctx.shadowBlur = 0;

    // kite body
    var dx = x[S] - x[S - 1], dy = y[S] - y[S - 1];
    var ang = Math.atan2(dx, -dy) * 0.85 + this.steer * 0.22 + Math.sin(this.time * 8) * 0.035 * this.gust;
    var s = 34 * k;
    ctx.translate(x[S], y[S]); ctx.rotate(ang);
    if (this.sprite && this.sprite.complete && this.sprite.naturalWidth) {
      ctx.drawImage(this.sprite, -s * 1.1, -s * 1.35, s * 2.2, s * 2.7);
    } else {
      var gr = ctx.createLinearGradient(0, -1.25 * s, 0, s);
      gr.addColorStop(0, '#f6a58f'); gr.addColorStop(0.55, '#f7d49a'); gr.addColorStop(1, '#f0b97a');
      ctx.beginPath();
      ctx.moveTo(0, -1.25 * s); ctx.lineTo(0.78 * s, -0.1 * s); ctx.lineTo(0, s); ctx.lineTo(-0.78 * s, -0.1 * s); ctx.closePath();
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.6 * k; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -1.25 * s); ctx.lineTo(0, s); ctx.moveTo(-0.78 * s, -0.1 * s); ctx.lineTo(0.78 * s, -0.1 * s);
      ctx.strokeStyle = 'rgba(138,90,43,0.75)'; ctx.lineWidth = 1.2 * k; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.55 * s, 2.2 * k, 0, 6.2832); ctx.fillStyle = '#fff3d6'; ctx.fill();
    }
    ctx.restore();
  };

  /* ---- input: touch first, mouse as desktop fallback. Hold = let out string, drag = steer ---- */
  KiteRope.prototype.attachInput = function (el) {
    var self = this, id = null, startX = 0, lastTouch = 0, mouse = false;
    function dxToSteer(cx) {
      var d = (cx - startX) / (self.w * 0.22);
      return Math.abs(d) < 0.05 ? 0 : clamp(d, -1, 1);
    }
    function find(list) { for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]; return null; }
    function ts(e) {
      if (id !== null) return;
      var t = e.changedTouches[0]; id = t.identifier; startX = t.clientX; lastTouch = Date.now();
      self.setHold(true); self.setSteer(0); if (e.cancelable) e.preventDefault();
    }
    function tm(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      self.setSteer(dxToSteer(t.clientX)); if (e.cancelable) e.preventDefault();
    }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; self.setHold(false); self.setSteer(0);
    }
    function md(e) { if (Date.now() - lastTouch < 700) return; mouse = true; startX = e.clientX; self.setHold(true); self.setSteer(0); }
    function mm(e) { if (mouse) self.setSteer(dxToSteer(e.clientX)); }
    function mu() { if (mouse) { mouse = false; self.setHold(false); self.setSteer(0); } }
    var po = { passive: false };
    el.style.touchAction = 'none';
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchmove', tm, po);
    el.addEventListener('touchend', te, po); el.addEventListener('touchcancel', te, po);
    el.addEventListener('mousedown', md); window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
    return function () {
      el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchmove', tm, po);
      el.removeEventListener('touchend', te, po); el.removeEventListener('touchcancel', te, po);
      el.removeEventListener('mousedown', md); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu);
      self.setHold(false); self.setSteer(0);
    };
  };

  global.HGL7Kite = { create: function (o) { return new KiteRope(o); }, KiteRope: KiteRope, DT: DT };
})(window);
