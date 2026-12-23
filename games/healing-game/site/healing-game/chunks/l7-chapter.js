if (window.__gardenChunks) window.__gardenChunks.injectCss("l7-chapter", "/* Spring uses the same glass status, instruction dock and journey card as snow. */\nbody[data-garden-level=\"7\"] #modes,body[data-garden-level=\"7\"] #gpAch{display:none!important}\n#springHud[hidden],#springDock[hidden],#springEnding[hidden],#springActions button[hidden]{display:none!important}\n#springHud{display:flex;align-items:baseline;gap:8px;padding:8px 12px;border-radius:16px;color:#f4f1ff;line-height:1.3;white-space:nowrap;pointer-events:none;background:#413456a8}\n#springHud strong{font-weight:600;font-size:13px;color:#ffd99a}\n#springCount{font-size:12px;color:#ffedf2}\n#springDock{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);left:50%;transform:translateX(-50%);z-index:6;width:calc(100% - 28px);max-width:460px;padding:10px 12px;box-sizing:border-box;border-radius:20px;background:#22304ce0;color:#f4f1ff;text-align:center}\n#springPrompt{margin:0;font-size:13px;line-height:1.45;color:#ffe9c4}\n#springActions{display:flex;gap:8px;justify-content:center}\n#springActions button{flex:1;min-height:44px;margin-top:8px;padding:4px 6px;border-radius:12px;border:1px solid #ffe2b04d;background:#ffd59a24;color:#fff6e6;font:inherit;font-size:13px;cursor:pointer;touch-action:manipulation}\n#springActions button:active,#springActions button[aria-pressed=true]{background:#ffcca958;border-color:#ffdcab}\n#springActions button:focus-visible,#springEnding button:focus-visible{outline:2px solid #ffdf94;outline-offset:2px}\n#springEnding{position:fixed;inset:0;z-index:23;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;background:rgba(13,18,40,.8)}\n#springEnding .jr-card{text-align:center;background:linear-gradient(145deg,#594264,#242d4c);color:#fff9ec;box-shadow:0 18px 72px #050914bb}\n#springEnding h2{font-size:21px;letter-spacing:1px}\n#springEnding button{margin:6px 4px}\n@media(max-width:420px){#springHud{flex-direction:column;gap:3px;padding:7px 11px}#springHud strong{font-size:12px}#springCount{font-size:11px}}\n@media(orientation:landscape) and (max-height:500px){\n  #springDock{left:calc(10px + env(safe-area-inset-left,0px));transform:none;width:clamp(135px,24vw,210px);padding:9px}\n  #springActions{flex-wrap:wrap;gap:4px}#springActions button{min-width:44px;margin-top:4px}\n  #springPrompt{font-size:12px}\n}\n@media(prefers-reduced-motion:reduce){#springHud,#springDock,#springEnding *{animation:none!important;transition:none!important}}\n\nbody[data-garden-level=\"7\"] #toggles .glass{background-color:#403556a8;border-color:#fff5e559;color:#fff9ef}\nbody[data-garden-level=\"7\"] #toggles button.off{color:#e5dce6}\n@media(orientation:landscape) and (max-height:500px){\n  #springActions button{padding:4px 2px;font-size:12px}\n}\n");
(function (w) {
  var path = "l7/l7-kite.png";
  var art = w.__l7Data ? w.__l7Data.art : {kite: w.__assetUrl(path)};
  w.HGL7Art = art;
})(window);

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
 * The chapter projects this logical 390 × 460 plane into the safe sky above the reel.
 * Public API:  var r = HGL7Kite.create({w,h,anchorY});
 *   r.resize(w,h,anchorY)  r.reset()  r.launch(power)
 *   r.setGust(0..1) r.setWind(-1..1) r.setHold(bool) r.setSteer(-1..1)
 *   r.guide(target|null) r.setRings([{nx,ny,nr}]) r.setStar({nx,ny,nr}|null)
 *   r.onRing=function(i,ring){}  r.onStar=function(star){}
 *   r.update(frameDtSeconds)
 *   r.pickTarget() r.getState()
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
    this.gust = 0.5; this.windDir = 0;
    this.lenT = 0.2; this.lenCur = 0.2;
    this.launched = false; this.acc = 0; this.time = 0; this.glow = 0; this.dwell = 0;
    this.ringSpecs = []; this.rings = []; this.starSpec = null; this.star = null;
    this.onRing = null; this.onStar = null;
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
    this.target = null; this.aiming = false;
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

  KiteRope.prototype.setGust = function (g) { this.gust = clamp(g, 0, 1); };
  KiteRope.prototype.setWind = function (d) { this.windDir = clamp(d, -1, 1); };
  KiteRope.prototype.setHold = function (b) { this.holding = !!b; };
  KiteRope.prototype.setSteer = function (s) { this.steerIn = clamp(s, -1, 1); };
  KiteRope.prototype.guide = function (target) {
    this.target = target; this.aiming = !!target;
    this.setHold(false); this.setSteer(0);
  };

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
  KiteRope.prototype.pickTarget = function () {
    var i, best = null, bd = 1e12, r, dx, dy, d, S = this.segs;
    if (this.target && !this.target.hit && this.target.active !== false) return this.target;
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
    var k = this.k, dt2 = dt * dt, i, tgt = this.target, a = tgt ? 1 : 0;
    this.time += dt;

    // string length: hold = let out, release = slowly reel in; assist steers it toward the target
    if (this.launched) {
      if (tgt) {
        var tdx = tgt.x - this.ax, tdy = tgt.y - this.ay;
        var want = clamp((Math.sqrt(tdx * tdx + tdy * tdy) - this.minLen) / (this.maxLen - this.minLen), 0, 1);
        this.lenT = Math.min(1, want + .04);
      } else this.lenT = clamp(this.lenT + (this.holding ? LET_OUT : -REEL_IN) * dt, 0, 1);
    }
    this.lenCur += (this.lenT - this.lenCur) * Math.min(1, dt * 6);
    var rest = (this.minLen + this.lenCur * (this.maxLen - this.minLen)) / S;
    var tailRest = 11 * k;

    // steering (player input blended with assist)
    var sIn = this.steerIn;
    if (tgt) {
      var kang = Math.atan2(x[S] - this.ax, this.ay - y[S]);
      var tang = Math.atan2(tgt.x - this.ax, this.ay - tgt.y);
      sIn = clamp((tang - kang) * 3.2, -1, 1);
    }
    this.steer += (sIn - this.steer) * Math.min(1, dt * 7);

    // integrate (Verlet)
    x[0] = this.ax; y[0] = this.ay; px[0] = x[0]; py[0] = y[0];
    var g = this.gust, lift = this.launched ? LIFT * (0.35 + 0.65 * g) : 0;
    var kpx = x[S], kpy = y[S], maxd = 16 * k, axxForKite, axx, ayy, damp, vx, vy, vl, sc;
    for (i = 1; i < n; i++) {
      damp = DAMP_ROPE;
      if (i < S) { axx = this.windDir * 30 * g * k; ayy = GRAV_ROPE * k; }
      else if (i === S) {
        axxForKite = axx = this.windDir * DRAG_F * (0.2 + g) * k + this.steer * STEER_F * k;
        ayy = (GRAV_KITE - lift) * k; damp = DAMP_KITE;
      } else { axx = this.windDir * 60 * g * k; ayy = (GRAV_TAIL - lift * 0.1) * k; }
      vx = (x[i] - px[i]) * damp; vy = (y[i] - py[i]) * damp;
      vl = vx * vx + vy * vy;
      if (vl > maxd * maxd) { sc = maxd / Math.sqrt(vl); vx *= sc; vy *= sc; }
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx + axx * dt2; y[i] += vy + ayy * dt2;
    }

    // A deliberate target tap steadies the kite for one goal. Critical damping
    // keeps the same line/tail solver and swept collision path at any frame rate.
    if (tgt) {
      x[S] += (tgt.x - x[S]) * 34 * dt2 - (x[S] - kpx) * 11 * dt - axxForKite * dt2;
      y[S] += (tgt.y - y[S]) * 34 * dt2 - (y[S] - kpy) * 11 * dt - (GRAV_KITE - lift) * k * dt2;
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
    if (!this.launched || !this.aiming) return;
    var kx = x[S], ky = y[S], r, d;
    for (i = 0; i < this.rings.length; i++) {
      r = this.rings[i]; if (r.hit) continue;
      if (this.target && this.target !== r) continue;
      if (segDist(kpx, kpy, kx, ky, r.x, r.y) < r.r * (0.85 + 0.6 * a)) {
        r.hit = true; this.glow = 1;
        if (this.onRing) this.onRing(i, r);
        return;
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

  var layout = {w:390, h:460, anchorY:422};
  function targets(points, radius) {
    return points.map(function (p) { return {nx:p[0] / layout.w, ny:p[1] / layout.h, nr:radius}; });
  }
  layout.rings = targets([[84,302], [294,259], [141,192], [282,117], [104,68]], 39);
  layout.stars = targets([[190,88], [88,135], [285,112]], 41);
  global.HGL7Kite = { create: function (o) { return new KiteRope(o); }, layout:layout, DT:DT };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HGL7Kite;
})(typeof window !== 'undefined' ? window : globalThis);

/* The meadow belongs to the island. The film borrows the same reel, paper,
 * cat rigs and breeze. Only the flight plane is fitted to the visible sky. */
(function (window) {
  'use strict';
  window.SpringIsland = function (H, reduced) {
    var T = H.THREE, camera = H.camera, group = new T.Group(), tmp = new T.Vector3(), rotation = new T.Quaternion();
    var warm = new T.Color(0xffd48a), saved = [], hidden = [], baseZoom, fog = new T.Color(0xd8a8bc), catShade = null;
    group.name = 'spring-meadow'; group.visible = false; H.island.add(group);
    function mesh(parent, geo, material, x, y, z) {
      var m = new T.Mesh(geo, material);
      parent.add(m); m.position.set(x || 0, y || 0, z || 0); return m;
    }
    function lit(color, emissive) { return new T.MeshLambertMaterial({ color: color, emissive: emissive || 0 }); }
    function flat(color) { return new T.MeshBasicMaterial({ color: color }); }
    function halo(root, color, size, opacity) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: color, transparent: true, opacity: opacity,
        depthWrite: false, blending: T.AdditiveBlending }));
      root.add(s); s.scale.setScalar(size); return s;
    }
    function shadow(parent, size) {
      var m = mesh(parent, new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({
        color: 0x412d50, map: H.glowTex, transparent: true, opacity: .55, depthWrite: false }), 0, .012, 0);
      m.rotation.x = -Math.PI / 2; return m;
    }
    function face(obj) {
      group.getWorldQuaternion(rotation).invert().multiply(camera.quaternion);
      obj.quaternion.copy(rotation);
    }
    function project(obj) {
      obj.getWorldPosition(tmp).project(camera);
      return { x: (tmp.x + 1) * innerWidth / 2, y: (1 - tmp.y) * innerHeight / 2 };
    }
    function place(obj, x, y, depth, size) {
      // Join the 2D Verlet plane to the real world at the reel's camera depth.
      var scale = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / innerHeight;
      tmp.set(x * 2 / innerWidth - 1, 1 - y * 2 / innerHeight, .5).applyMatrix4(camera.projectionMatrixInverse);
      tmp.multiplyScalar(-depth / tmp.z).applyMatrix4(camera.matrixWorld);
      obj.position.copy(group.worldToLocal(tmp));
      if (size) { obj.scale.setScalar(size * scale); face(obj); }
    }
    function recolor(c, value) { saved.push([c, c.clone()]); c.setHex(value); }
    function show() {
      if (group.visible) return;
      group.visible = true; baseZoom = camera.zoom; window.GardenFlora.season('spring');
      var tints = { 0xa9dcb2: 0x82bb94, 0xe6b8a2: 0x996b83, 0xc6a0c0: 0x826491, 0x86c993: 0x588964,
        0xffc4d8: 0xff98af, 0xffd3e2: 0xffc8b4, 0xf7b6cf: 0xf691b5, 0xc4e8ff: 0x81c9df };
      function touch(obj) {
        var c = obj.material && obj.material.color;
        if (c && tints[c.getHex()]) recolor(c, tints[c.getHex()]);
      }
      H.island.children.forEach(function (obj) {
        if (obj.isMesh) touch(obj);
        if (obj.position.x === H.TREE.x && obj.position.z === H.TREE.z) obj.traverse(touch);
      });
      H.scene.children.forEach(function (light) {
        if (light.isHemisphereLight) { recolor(light.color, 0xffdfeb); recolor(light.groundColor, 0x896692); }
        if (light.isDirectionalLight) recolor(light.color, 0xffcca1);
      });
      H.flowers.forEach(function (f) {
        if (f.root && f.root.visible && Math.abs(f.root.position.x) < 1.6 && Math.abs(f.root.position.z - 2.2) < 1) {
          hidden.push(f.root); f.root.visible = false;
        }
      });
    }
    function restoreCamera() {
      camera.clearViewOffset(); camera.zoom = baseZoom; camera.updateProjectionMatrix();
    }
    function hide() {
      if (!group.visible) return;
      if (catShade) catShade.hide();
      cats.forEach(function (c) {
        c.lastTime = null; c.wasHelping = false; c.playCues = null; c.cueBase = null; c.cueCarry = null;
        if (c.owner) delete c.owner.catAction;
      });
      group.visible = false; restoreCamera();
      saved.forEach(function (p) { p[0].copy(p[1]); }); saved = []; window.GardenFlora.season('');
      hidden.forEach(function (o) { o.visible = true; }); hidden = [];
    }
    var wood = lit(0x9a5937, 0x391804), gold = lit(0xf3ad5a, 0x693411), coral = lit(0xf66568, 0x681024);
    var reel = new T.Group(); group.add(reel); reel.position.set(0, .65, 2.35);
    mesh(reel, new T.CylinderGeometry(.07, .085, .42, 8), wood, 0, -.2);
    mesh(reel, new T.CylinderGeometry(.12, .12, .32, 12), lit(0xffdda8, 0x5f3311)).rotation.z = Math.PI / 2;
    [-1, 1].forEach(function (s) { mesh(reel, new T.CylinderGeometry(.18, .18, .048, 12), coral, s * .16).rotation.z = Math.PI / 2; });
    var cats = ['orange', 'calico'].map(function (kind, i) {
      var root = new T.Group(), fallback = new T.Group(), cm = window.GardenCatModels;
      var c = { root: root, owner: null, kind: kind };
      root.name = 'spring-' + kind; root.position.set(i ? .9 : -.9, H.TOP_Y, 2.25);
      root.rotation.y = i ? -.48 : .48; group.add(root);
      root.add(fallback);
      var fur = lit(i ? 0xffead2 : 0xf39b52, 0x381f16);
      mesh(fallback, new T.SphereGeometry(.24, 10, 8), fur, 0, .27).scale.set(1, 1.2, 1.25);
      mesh(fallback, new T.SphereGeometry(.21, 10, 8), fur, 0, .55, .13);
      [-1, 1].forEach(function (s) {
        mesh(fallback, new T.ConeGeometry(.08, .19, 4), i && s < 0 ? wood : fur, s * .12, .77, .13).rotation.z = -s * .28;
        mesh(fallback, new T.SphereGeometry(.022, 6, 5), flat(0x442c36), s * .08, .56, .32);
      });
      mesh(fallback, new T.TorusGeometry(.18, .045, 6, 12, 3.3), fur, -.18, .19, -.13).rotation.z = 2.35;
      if (cm && cm.snowCat) cm.snowCat(kind, root, .98, i ? 3.6 : .6).then(function (owner) {
        if (owner) { c.owner = owner; fallback.visible = false; }
      });
      return c;
    });
    // A scatter of tiny daisies, batched into two draws. Keep the work area and pond clear.
    var blossoms = [], dummy = new T.Object3D(), seed = 371;
    function random() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    for (var j = 0; j < 82; j++) {
      var a = random() * 6.28, r = 1.6 + random() * 3.05, x = r * Math.cos(a), z = r * Math.sin(a);
      if (Math.hypot(x - H.POND.x, z - H.POND.z) < 1.2 || Math.abs(x) < 1.7 && z > 1 || !window.GardenClip.groundClear(x, z, .08)) continue;
      var tall = .08 + .15 * random();
      if (window.GardenFlora.open(x, z, .08)) blossoms.push([x, z, tall]); // none growing out of a boulder
    }
    var stems = new T.InstancedMesh(new T.CylinderGeometry(.014, .023, 1, 4), lit(0x47774c), blossoms.length);
    var petals = new T.InstancedMesh(new T.SphereGeometry(.06, 5, 3), lit(0xffffff, 0x41201c), blossoms.length * 5);
    blossoms.forEach(function (p, i) {
      dummy.position.set(p[0], H.TOP_Y + p[2] / 2, p[1]); dummy.scale.set(1, p[2], 1); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(1, .64, 1);
      for (var k = 0; k < 5; k++) {
        dummy.position.set(p[0] + .065 * Math.cos(k * 1.257), H.TOP_Y + p[2], p[1] + .065 * Math.sin(k * 1.257));
        dummy.updateMatrix(); petals.setMatrixAt(i * 5 + k, dummy.matrix);
        petals.setColorAt(i * 5 + k, new T.Color([0xff7d93, 0xffc34f, 0xffe8da][i % 3]));
      }
    });
    group.add(stems, petals);
    // Loose banks of painted cloud behind the garden, in the same space as the floaters.
    var cloudMap = document.createElement('canvas'); cloudMap.width = 384; cloudMap.height = 144;
    var wash = cloudMap.getContext('2d'), clouds = [];
    for (i = 0; i < 48; i++) {
      var cx = 45 + 288 * random(), cy = 85 - Math.sin((cx - 45) / 288 * Math.PI) * random() * 44;
      var radius = 17 + random() * 36, g = wash.createRadialGradient(cx, cy, 0, cx, cy, radius);
      g.addColorStop(0, 'rgba(255,249,232,.39)'); g.addColorStop(.6, 'rgba(255,229,217,.22)'); g.addColorStop(1, 'rgba(245,195,211,0)');
      wash.fillStyle = g; wash.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    var cloudTex = new T.CanvasTexture(cloudMap);
    for (i = 0; i < 10; i++) {
      var cloud = new T.Sprite(new T.SpriteMaterial({ map:cloudTex, transparent:true, opacity:i%2 ? .64 : .42, depthWrite:false }));
      cloud.scale.set(11 + i % 4, 4.2, 1); clouds.push(cloud); group.add(cloud);
    }
    function cloudBank(t) {
      var azimuth = Math.atan2(camera.position.x, camera.position.z);
      clouds.forEach(function (cloud, i) {
        var angle = i * Math.PI / 5 + .19 + t * .008;
        cloud.visible = Math.cos(angle - azimuth) < -.18;
        cloud.position.set(15 * Math.sin(angle), -5.3 + Math.sin(4.9 * i) * 5.8, 15 * Math.cos(angle));
      });
    }
    var seedGeo = new T.BufferGeometry(), positions = new Float32Array(60 * 3), offsets = [];
    for (var i = 0; i < 60; i++) offsets.push([random() * 16, random() * 9, random() * 8 - 4]);
    seedGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
    var seeds = new T.Points(seedGeo, new T.PointsMaterial({ color: 0xfff3c0, map: H.glowTex, size: .19,
      transparent: true, opacity: .88, depthWrite: false, blending: T.AdditiveBlending }));
    seeds.frustumCulled = false; group.add(seeds);
    // Sitting-only L7 choreography: gaze first, ears follow, single paw last.
    // Orange leads around the 16 s handoff with a tail-tip flick; calico relays at 21 s.
    var FILM_CUES = [
      [
        { kind: 'A1', startTime: 14.6, duration: 1.8, side: 1, seed: .6 },
        { kind: 'A5', startTime: 18.4, duration: 1.2, side: -1, seed: .6 },
        { kind: 'A2', startTime: 26.6, duration: 2.1, side: 1, seed: .6 }
      ],
      [
        { kind: 'A1', startTime: 19.5, duration: 1.45, side: -1, seed: 3.6 },
        { kind: 'A1', startTime: 26.5, duration: 1.6, side: -1, seed: 3.6 }
      ]
    ];
    function playCueAt(c, i, t, isHelping) {
      if (reduced || t <= 0) return null;
      if (isHelping && !c.wasHelping) {
        c.playCues = i === 0
          ? [{ kind: 'A1', startTime: t, duration: 1.4, side: 1, seed: .6 },
             { kind: 'A5', startTime: t + 1.6, duration: 1.2, side: -1, seed: .6 }]
          : [{ kind: 'A1', startTime: t, duration: 1.4, side: -1, seed: 3.6 }];
      }
      c.wasHelping = isHelping;
      if (c.playCues && t < c.playCues[c.playCues.length - 1].startTime + c.playCues[c.playCues.length - 1].duration) {
        return c.playCues;
      }
      var slot = Math.floor(t / 10), start = slot * 10 + 1.5;
      if (slot % 2 !== i) return null;
      if (i === 0) return [{ kind: slot % 4 === 0 ? 'A1' : 'A5', startTime: start, duration: slot % 4 === 0 ? 1.6 : 1.1, side: slot % 4 === 0 ? 1 : -1, seed: .6 }];
      return [{ kind: 'A1', startTime: start, duration: 1.5, side: -1, seed: 3.6 }];
    }
    function breeze(t, wind, helping, film) {
      // Both kittens follow the kite. Use their local right vector for
      // azimuth, so crossing behind them never flips a neck by 180 degrees.
      cats.forEach(function (c, i) {
        var o = c.owner;
        if (!o) return;
        var yaw = 0, pitch = 0, interest = 0;
        if (kite.visible && !reduced) {
          var d = tmp.copy(kite.position).sub(c.root.position), a = c.root.rotation.y;
          var side = d.x * Math.cos(a) - d.z * Math.sin(a), range = Math.hypot(d.x, d.z);
          yaw = .48 * Math.atan2(side, .4 + .6 * range);
          pitch = -Math.min(.4, Math.max(0, Math.atan2(d.y - .68, range) * .52));
          if (film) {
            // The hand-off is sampled from the score, including backward seeks.
            var start = 16 + i * 5, ease = T.MathUtils.smoothstep;
            interest = ease(t, start - .3, start + .3) * (1 - ease(t, start + 4.7, start + 5.3));
          } else interest = i === helping ? 1 : 0;
        }
        // Gameplay targets can change on every pointer event.
        var follow = film || c.lastTime == null || t < c.lastTime ? 1 : 1 - Math.exp(-9 * (t - c.lastTime));
        c.lastTime = film ? null : t;
        o.catLookYaw = T.MathUtils.lerp(o.catLookYaw || 0, yaw, follow);
        o.catLookPitch = T.MathUtils.lerp(o.catLookPitch || 0, pitch, follow);
        o.catInterest = T.MathUtils.lerp(o.catInterest || 0, interest, follow);
        var cues = film ? FILM_CUES[i] : playCueAt(c, i, t, i === helping);
        if (film) c.cueCarry = null;
        else {
          // Gameplay: when the cue list changes or ends mid-cue, retract the outgoing cue over .12 s
          // instead of snapping the pose in one frame.
          var prev = c.cueBase || null, same = prev === cues;
          if (!same && prev && cues && prev.length === cues.length) same = prev.every(function (a, j) { return a.kind === cues[j].kind && a.startTime === cues[j].startTime; });
          var carry = (c.cueCarry || []).filter(function (a) { return t < a.end; });
          if (!same) (prev || []).forEach(function (a) {
            var dur = a.duration === undefined ? 2 : a.duration;
            if (t >= a.startTime && t < a.startTime + dur) carry.push(Object.assign({}, a, { cut: t, end: t + .12 }));
          });
          c.cueCarry = carry.length ? carry : null;
          c.cueBase = cues;
          if (c.cueCarry) cues = c.cueCarry.concat(cues || []);
        }
        if (cues) o.catAction = cues;
        else delete o.catAction;
        o.state = 'idle';
        window.GardenCatMotion.step(o, false, 0, 0, t);
      });
      if (!catShade && window.GardenCatShade) catShade = window.GardenCatShade.create(group, 0x412d50, { tag: 'l7-play' });
      if (catShade) {
        catShade.begin();
        cats.forEach(function (c) { catShade.addCat(c.root, c.owner || c, H.TOP_Y, { scale: 0.92 }); });
        catShade.end();
      }
      seeds.visible = !reduced;
      if (reduced) return;
      for (var i = 0; i < offsets.length; i++) {
        var p = offsets[i];
        positions[3 * i] = (p[0] + 32 + wind * (1 + i % 3 * .23)) % 16 - 8;
        positions[3 * i + 1] = .45 + p[1] + .26 * Math.sin(i + t); positions[3 * i + 2] = p[2];
      }
      seedGeo.attributes.position.needsUpdate = true;
    }
    function bamboo() {
      var g = new T.Group();
      [[0, .56, .4, 0], [.4, 0, 0, -.56], [0, -.56, -.4, 0], [-.4, 0, 0, .56], [0, .56, 0, -.56], [-.4, 0, .4, 0]].forEach(function (v) {
        var dx = v[2] - v[0], dy = v[3] - v[1];
        mesh(g, new T.CylinderGeometry(.013, .013, Math.hypot(dx, dy), 6), wood, (v[0] + v[2]) / 2, (v[1] + v[3]) / 2).rotation.z = -Math.atan2(dx, dy);
      });
      return g;
    }
    var tex = new T.TextureLoader().load(window.HGL7Art.kite);
    var paper = new T.MeshBasicMaterial({ color: 0xffffff, map: tex, transparent: true, alphaTest: .05, side: T.DoubleSide });
    function sheet() {
      var g = new T.Group();
      // A bamboo silhouette remains if the paper texture is unavailable.
      var base = mesh(g, new T.PlaneGeometry(.67, .67), lit(0xffba8a, 0x81401a), 0, 0, -.012);
      base.rotation.z = Math.PI / 4; base.scale.setScalar(.81);
      mesh(g, new T.PlaneGeometry(1.08, 1.36), paper);
      return g;
    }
    function bow() {
      var g = new T.Group();
      [-1, 1].forEach(function (s) {
        var m = mesh(g, new T.TorusGeometry(.19, .06, 6, 16), coral, s * .21, .065);
        m.scale.set(1.22, .72, 1); m.rotation.z = .35 * s;
        mesh(g, new T.BoxGeometry(.125, .4, .04), coral, .12 * s, -.16).rotation.z = s * .52;
      });
      mesh(g, new T.SphereGeometry(.105, 8, 5), gold, 0, 0, .04); return g;
    }
    var parts = [bamboo(), sheet(), bow()].map(function (obj, i) {
      var stand = new T.Group(), point = [[-2.82, 1.16], [2.9, .98], [.15, -1.55]][i];
      group.add(stand); stand.position.set(point[0], H.TOP_Y, point[1]); stand.add(obj); obj.position.y = .84;
      var glow = halo(stand, 0xffc263, 2.12, .82); glow.position.y = .78;
      mesh(stand, new T.TorusGeometry(.43, .026, 6, 32), flat(0xffdb88), 0, .045).rotation.x = Math.PI / 2;
      shadow(stand, 1.24);
      return { root: stand, obj: obj, glow: glow };
    });
    var frame = bamboo(), leaf = sheet(), ribbon = bow(), kite = sheet();
    var knot = bow(); kite.add(knot); knot.scale.setScalar(.24); knot.position.set(0, -.50, .04);
    group.add(frame, leaf, ribbon, kite);
    var star = new T.Group(), shape = new T.Shape();
    for (i = 0; i < 8; i++) {
      var rad = i % 2 ? .19 : .53, sx = Math.sin(i * Math.PI / 4) * rad, sy = Math.cos(i * Math.PI / 4) * rad;
      if (i) shape.lineTo(sx, sy); else shape.moveTo(sx, sy);
    }
    shape.closePath(); mesh(star, new T.ShapeGeometry(shape), flat(0xfff3a5)); halo(star, 0xffb14a, 3.1, .82); group.add(star);
    var progress = mesh(star, new T.TorusGeometry(.67, .039, 6, 64), flat(0xffdf82));
    var rings = [];
    for (i = 0; i < 5; i++) {
      var ring = new T.Group(); group.add(ring);
      mesh(ring, new T.TorusGeometry(1.02, .105, 6, 48), flat(0xa45967));
      mesh(ring, new T.TorusGeometry(1, .07, 6, 48), flat(0xffedaf), 0, 0, .065);
      halo(ring, 0xffd38b, 3.65, .28);
      var bead = mesh(ring, new T.OctahedronGeometry(.17), flat(0xfff8d2), 0, 1, .08);
      halo(bead, 0xffd784, 1.45, .87); rings.push(ring);
    }
    var holder = {position:new T.Vector3()};
    var path = new T.BufferGeometry(), coords = new Float32Array(15 * 3);
    path.setAttribute('position', new T.BufferAttribute(coords, 3));
    var line = new T.Line(path, new T.LineBasicMaterial({color: 0xffecbb})); line.frustumCulled = false; group.add(line);
    var tail = [];
    for (i = 0; i < 6; i++) tail.push(mesh(group, new T.SphereGeometry(1, 6, 4), i % 2 ? gold : coral));
    function trail(at, size, t, angle) {
      kite.position.copy(at); kite.scale.setScalar(size); face(kite); kite.rotateZ(angle);
      for (var i = 0; i < tail.length; i++) {
        var seg = tail[i], u = (i + 1) / 6;
        seg.position.copy(at); seg.position.y -= size * (.51 + .72 * u);
        seg.position.x += size * (.15 * Math.sin(4 * u + t * 2.3) * u + angle * .55);
        seg.scale.set(.045 * size, .093 * size, .03 * size);
      }
    }
    function pose(t, pos, light) {
      clouds.forEach(function (c) { c.visible = false; });
      frame.visible = leaf.visible = ribbon.visible = progress.visible = false;
      parts.forEach(function (p) { p.root.visible = false; });
      rings.forEach(function (m) { m.visible = false; });
      kite.visible = line.visible = star.visible = true;
      tail.forEach(function (m) { m.visible = true; });
      star.position.copy(light); face(star); star.scale.setScalar(.86);
      trail(pos, 1.48, t, -.18 + Math.sin(t * 1.4) * .09);
      for (var i = 0; i < 15; i++) {
        var u = i / 14;
        tmp.copy(reel.position).lerp(pos, u); tmp.x += .22 * Math.sin(u * Math.PI) * Math.sin(.8 * t + u);
        tmp.y -= .46 * Math.sin(u * Math.PI); tmp.toArray(coords, 3 * i);
      }
      path.attributes.position.needsUpdate = true;
      breeze(t, t * .6, -1, true);
    }
    function burst(obj) {
      obj.getWorldPosition(tmp);
      for (var i = 0; i < (reduced ? 2 : 12); i++) {
        var a = i * Math.PI / 6;
        H.emitSpark(tmp.x, tmp.y, tmp.z, Math.sin(a) * .8, .6 + (i % 3) * .24, Math.cos(a) * .8, .85, .14, warm);
      }
    }
    function render(s, t, wind, rope, drag, dock, toggles) {
      var w = innerWidth, h = innerHeight, wide = w > h, flight = s.stage === 'soar' || s.stage === 'post';
      var mend = s.stage === 'mend', launch = s.stage === 'launch', gather = s.stage === 'gather';
      var bottom = wide && h < 500 ? h - 8 : dock.top - 10;
      var top = wide ? 14 : toggles.bottom + 12;
      var reelY = Math.min(bottom - (wide ? 60 : 88), h * (wide ? .73 : .74));
      var centerX = wide ? Math.min(w / 2, toggles.left - 168) : w / 2;
      var c = camera, scale = Math.min(w / 390, (reelY - top) / 426);
      c.zoom = baseZoom * (flight ? (wide ? .72 : .81) : 1);
      c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld();
      if (flight) {
        var a = project(reel);
        c.setViewOffset(w, h, a.x - centerX, a.y - reelY, w, h);
      }
      if (H.scene.fog) H.scene.fog.color.lerp(fog, .32);
      var depth = -reel.getWorldPosition(tmp).applyMatrix4(c.matrixWorldInverse).z;
      var near = depth * .72;
      parts.forEach(function (p, i) {
        p.root.visible = gather && s.items.indexOf(window.HGL7Rules.parts[i]) < 0;
        if (!p.root.visible) return;
        face(p.obj); p.obj.position.y = .87 + .07 * Math.sin(2 * t + i);
        p.glow.material.opacity = .65 + .18 * Math.sin(2.8 * t + i);
      });
      frame.visible = mend; leaf.visible = mend; ribbon.visible = mend && s.snapped;
      if (mend) {
        var size = Math.min(w * .30, h * .31, 142), y = wide ? h * .5 : Math.max(h * .49, top + size * .62);
        var fx = w / 2 - (s.snapped ? 0 : size * .64);
        place(frame, fx, y, near, size);
        place(leaf, drag ? drag.x : s.snapped ? fx : w / 2 + size * .64, drag ? drag.y : y, near * .98, size);
        if (s.snapped) place(ribbon, fx, y + size * .53, near * .96, size * .49);
      }
      kite.visible = launch || flight; line.visible = flight; star.visible = s.stage === 'post';
      tail.forEach(function (m) { m.visible = flight; });
      rings.forEach(function (m) { m.visible = false; });
      if (launch) {
        place(kite, w / 2, h * .44, near, Math.min(114, h * .22));
        kite.rotateZ(.16 * Math.sin(2 * t));
      }
      if (flight) {
        var xs = Math.max(.3, Math.min((wide ? (toggles.left - centerX - 24) * 2 : w) / 390, scale * 1.46));
        var ys = Math.max(.3, scale), px = function (x) { return centerX + (x - rope.ax) * xs; };
        var py = function (y) { return reelY + (y - rope.ay) * ys; };
        var target = rope.pickTarget(), k = rope.segs, unit = Math.max(.64, ys);
        rope.rings.forEach(function (p, i) {
          var m = rings[i]; m.visible = !p.hit;
          if (m.visible) {
            place(m, px(p.x), py(p.y), depth * .84, p.r * unit);
            m.children[1].material.color.setHex(target === p ? 0xffffd2 : 0xffc67f);
            m.children[2].material.opacity = target === p ? .52 : .19;
            m.children[3].visible = target === p;
          }
        });
        progress.visible = !s.done;
        if (star.visible) {
          var p = rope.star || {x:259, y:62, progress:0};
          place(star, px(p.x), py(p.y), depth * .83, 50 * unit);
          progress.geometry.setDrawRange(0, Math.floor(p.progress * 64) * 36);
        }
        for (var i = 0; i <= k; i++) {
          place(holder, px(rope.x[i]), py(rope.y[i]), depth * (1 - .22 * i / k));
          holder.position.toArray(coords, i * 3);
        }
        path.attributes.position.needsUpdate = true;
        place(kite, px(rope.x[k]), py(rope.y[k]), depth * .78, 78 * unit);
        kite.rotateZ(-rope.steer * .32 + .07 * Math.sin(2 * t));
        tail.forEach(function (m, i) {
          place(m, px(rope.x[k + i + 1]), py(rope.y[k + i + 1]) + 35 * unit, depth * .78);
          m.scale.set(.042, .083, .043).multiplyScalar(kite.scale.x);
        });
      }
      cloudBank(t); breeze(t, wind, rope.target ? (rope.target.x < rope.ax ? 0 : 1) : -1);
    }
    return {group: group, cats: cats, kite: kite, reel: reel, star: star, line: line, pose: pose,
      parts: parts, frame: frame, leaf: leaf, ribbon: ribbon, rings: rings, burst: burst, project: project,
      show: show, hide: hide, restoreCamera: restoreCamera, render: render};
  };
})(window);

/* 鸢鸢春信. GardenJourney owns the save and level changes. GardenPlay owns time,
 * camera input and rendering. A film borrows the meadow without starting a run. */
(function (window, document) {
  'use strict';
  var R = window.HGL7Rules, H, J, world, active = false, staged = false;
  var audio = window.SpringAudio || { play:function () {}, setWind:function () {} };
  var s, rope, pointer, keys = {}, reduced, preview, session = 0, waiting, elapsed, wind, phase, tries, queued;
  var dockRect, toggleRect, hideForFilm = [], resumeClaim;
  var layout = window.HGL7Kite.layout;
  function $(id) { return document.getElementById(id); }
  function blocked() { return !active || staged || !H.isStarted() || J.blocked() || document.hidden || window.__gardenContextLost; }
  function playing() { return !blocked() && !waiting && !s.done; }
  function flight() { return s.stage === 'soar' || s.stage === 'post'; }
  function gustReady() { return phase >= 1.9 && phase <= 3.1; }
  function interact(kind) {
    if (window.GardenTelemetry && !preview) window.GardenTelemetry.trackFirstInteraction(7, kind);
  }
  function measure() {
    if (!active) return;
    dockRect = $('springDock').getBoundingClientRect();
    toggleRect = $('toggles').getBoundingClientRect();
  }
  function hint() {
    if (waiting) return '三封春信都寄到了，听一听风里的回音。';
    if (s.done) return '风记得每一封信。';
    if (s.stage === 'gather') return '点一点草地上的亮光，和小猫找齐风筝的零件。';
    if (s.stage === 'mend') return s.snapped ? '在风筝下方，系上一束彩带。' : '把宣纸拖到竹骨架上，或轻点宣纸。';
    if (s.stage === 'launch') return queued ? '风筝准备好了，等下一阵春风。' : gustReady() ? '春风正好 · 现在向上划' : '按住，等风来时向上划。也可以等风起飞。';
    if (rope.target) return '小猫正帮你稳住线 · 拖动就能自己接手。';
    if (s.stage === 'soar') return '按住放线，松开收线。左右拖动，也可轻点光环。';
    return R.book[3 + s.letters].name + ' · 把风筝停在星光里，等光圈合上。';
  }
  function refreshPrompt() {
    var p = $('springPrompt'), text = hint();
    if (p.textContent !== text) p.textContent = text;
  }
  function button(id, label, fn) {
    var b = document.createElement('button');
    b.id = 'spring' + id; b.type = 'button'; b.textContent = label;
    b.onclick = function () { if (!blocked() && !waiting) { interact('spring_' + id); fn(); } };
    $('springActions').appendChild(b);
    return b;
  }
  function render() {
    var actions = $('springActions'), focused = actions.contains(document.activeElement);
    actions.replaceChildren();
    $('springCount').textContent = R.progressText(s);
    refreshPrompt();
    if (!waiting) {
      if (s.done) {
        button('Finale', '重看鸢鸢春信', function () { queueFilm(false); });
        button('Replay', '再放一次', function () { enter(R.merge(s, {})); save(); });
      } else if (s.stage === 'gather') {
        R.parts.forEach(function (id, i) {
          if (s.items.indexOf(id) < 0) button('Part' + i, i === 2 ? '彩带' : R.book[i].name, function () { pick(i); });
        });
      } else if (s.stage === 'mend') {
        if (s.snapped) button('Tie', '系上彩带', tie);
        else button('Snap', '贴好宣纸', snap);
      } else if (s.stage === 'launch') button('Launch', '等风起飞', function () { queued = true; refreshPrompt(); });
      else {
        button('Guide', s.stage === 'soar' ? '请小猫帮忙穿环' : '请小猫帮忙寄信', function () { guide(rope.pickTarget()); });
      }
    }
    measure();
    if (focused && actions.firstChild) actions.firstChild.focus({preventScroll:true});
  }
  function initUI() {
    var hud = document.createElement('div'); hud.id = 'springHud'; hud.className = 'glass'; hud.hidden = true;
    hud.innerHTML = '<strong>✉ 鸢鸢春信</strong><span id="springCount" role="status"></span>';
    $('topbar').prepend(hud);
    var dock = document.createElement('div'); dock.id = 'springDock'; dock.className = 'glass'; dock.hidden = true;
    dock.innerHTML = '<p id="springPrompt" role="status" aria-live="polite"></p><div id="springActions"></div>';
    document.body.appendChild(dock);
    var end = document.createElement('div'); end.id = 'springEnding'; end.hidden = true;
    end.setAttribute('aria-labelledby', 'springEndTitle');
    end.innerHTML = '<div class="jr-card"><div class="jr-eyebrow">CHAPTER 07 · COMPLETE</div>' +
      '<h2 id="springEndTitle">风记得每一封信。</h2><p>风铃轻响，莲花舒展，<br>纸船载着春天，回到了浮岛。</p>' +
      '<p class="jr-note">3 / 3 件零件 · 3 / 3 封春信</p>' +
      '<button id="springStay" class="jr-action">留下来，吹吹风</button>' +
      '<button id="springAlbum" class="jr-action">翻开闪卡卡册</button></div>';
    document.body.appendChild(end);
    $('springStay').onclick = function () { end.hidden = true; };
    $('springAlbum').onclick = function () { end.hidden = true; J.open('cards'); };
    end.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); end.hidden = true; } });
    if (window.ResizeObserver) { var observer = new ResizeObserver(measure); observer.observe(dock); observer.observe($('toggles')); }
  }
  function save() {
    if (preview) return;
    J.progress.spring = R.normalize(s);
    if (s.done) J.complete(7);
    J.changed();
  }
  function checkpoint() {
    if (active && !s.done && !preview && H.isStarted()) save();
  }
  function nextStar() {
    rope.setStar(layout.stars[s.letters]);
  }
  function enter(value) {
    cancel(); s = R.normalize(value); waiting = null; resumeClaim = false; queued = false; tries = 0; phase = 0;
    elapsed = s.ms / 1000; wind = 0;
    rope = window.HGL7Kite.create(layout);
    rope.onRing = hitRing; rope.onStar = send;
    if (flight()) {
      rope.launch(880);
      if (s.stage === 'soar') {
        rope.setRings(layout.rings);
        s.rings.forEach(function (i) { rope.rings[i].hit = true; });
      } else if (!s.done) nextStar();
      else rest();
    }
    render();
  }
  function transition(stage) { s.stage = stage; enter(s); save(); }
  function pick(i) {
    if (!playing() || s.stage !== 'gather' || s.items.indexOf(R.parts[i]) >= 0) return;
    audio.play('pickup', i); world.burst(world.parts[i].obj);
    s.items.push(R.parts[i]);
    if (s.items.length === 3) transition('mend');
    else { save(); render(); }
  }
  function snap() {
    if (!playing() || s.stage !== 'mend' || s.snapped) return;
    s.snapped = true; audio.play('snap'); world.burst(world.frame); save(); render();
  }
  function tie() {
    if (!playing() || s.stage !== 'mend' || !s.snapped) return;
    audio.play('tie'); world.burst(world.ribbon); transition('launch');
  }
  function launch() {
    if (!playing() || s.stage !== 'launch') return;
    if (gustReady() || ++tries >= 3) { audio.play('whoosh'); transition('soar'); }
    else { audio.play('flutter'); $('springPrompt').textContent = '风还很轻，等下一阵春风吧。'; }
  }
  function guide(target) {
    if (!playing() || !flight() || !target || target.hit || target.active === false) return;
    rope.guide(target); refreshPrompt();
  }
  function hitRing(i) {
    if (!playing() || s.stage !== 'soar' || s.rings.indexOf(i) >= 0) return;
    s.rings.push(i); audio.play('ring', i); world.burst(world.rings[i]);
    if (rope.target) rope.guide(null);
    if (s.rings.length === 5) {
      s.stage = 'post'; rope.setRings([]); rope.guide(null); nextStar();
    }
    save(); render();
  }
  function rest() {
    rope.setRings([]); rope.setStar(null); rope.guide(null);
    for (var i = 0; i < rope.n; i++) {
      var u = Math.min(i / rope.segs, 1);
      rope.x[i] = rope.ax - 68 * u + Math.sin(u * Math.PI) * 20 + Math.max(0, i - rope.segs) * 4;
      rope.y[i] = rope.ay - 298 * u + Math.max(0, i - rope.segs) * 9;
    }
  }
  function send() {
    if (!playing() || s.stage !== 'post') return;
    audio.play('letter', s.letters); world.burst(world.star); rope.guide(null);
    if (s.letters < 2) { s.letters++; nextStar(); save(); render(); return; }
    // No intermediate post/3 write. The book, clear and best time reach the
    // same GardenSaves transaction before any animation or asset wait.
    s = R.finish(s, {ms:s.ms}).state; rest(); save(); queueFilm(true);
  }
  function queueFilm(afterSave) {
    if (waiting) return;
    var token = session;
    var job = waiting = { ready:false, delay: afterSave && !reduced ? .85 : 0 };
    cancel(); render();
    function prepare() {
      if (session !== token || waiting !== job) return;
      if (reduced || !window.__l7Cutscene.enabled()) { job.ready = true; return; }
      window.__gardenLazy.ensureCutscene(7).then(function (film) {
        job.film = film && !film._lazyStub ? film : null; job.ready = true;
      }, function () { job.ready = true; });
    }
    if (afterSave) window.GardenSaves.afterWrite(prepare); else prepare();
  }
  function present() {
    var token = session, job = waiting;
    waiting = null; render();
    function reveal(stats) {
      if (!active || session !== token) return;
      function ending() {
        if (active && session === token) { $('springEnding').hidden = false; }
      }
      if (!preview && window.__holoCards && window.__holoCards.reveal(7, ending, stats || {watchedSec:0,durationSec:0,skipped:true})) return;
      ending();
    }
    if (job.film && job.film.play({source:'level7', onContinue:reveal}) !== false) return;
    reveal();
  }
  function distance(p, obj) { var q = world.project(obj); return Math.hypot(q.x - p.x, q.y - p.y); }
  function tap(ray) {
    if (!playing()) return;
    var pos = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 10).project(H.camera);
    var p = {x:(pos.x + 1) * innerWidth / 2, y:(1 - pos.y) * innerHeight / 2}, near = 45, best = -1;
    function test(obj, i) { var d = distance(p, obj); if (d < near) { best = i; near = d; } }
    interact('spring_tap');
    if (s.stage === 'gather') {
      world.parts.forEach(function (part, i) { if (part.root.visible) test(part.obj, i); });
      if (best >= 0) pick(best);
    } else if (s.stage === 'mend') {
      if (s.snapped && distance(p, world.ribbon) < 55) tie();
      else if (!s.snapped && distance(p, world.leaf) < 70) snap();
    } else if (s.stage === 'launch') { queued = true; refreshPrompt(); }
    else if (s.stage === 'soar') {
      world.rings.forEach(function (m, i) { if (m.visible) test(m, i); });
      if (best >= 0) guide(rope.rings[best]);
    } else if (distance(p, world.star) < 50) guide(rope.star);
  }
  function cancel() {
    pointer = null; keys = {};
    if (rope) { rope.setHold(false); rope.setSteer(0); }
  }
  function manual(hold, steer) {
    if (rope.target) { rope.guide(null); refreshPrompt(); }
    rope.aiming = true; rope.setHold(hold); rope.setSteer(steer); interact('spring_line');
  }
  function down(e) {
    if (!playing() || !e.isPrimary || e.button !== 0) { cancel(); return; }
    var p = {x:e.clientX, y:e.clientY};
    if (s.stage === 'mend' && (s.snapped || distance(p, world.leaf) > 75)) return;
    if (s.stage === 'gather') return;
    pointer = {id:e.pointerId, x:p.x, y:p.y, at:elapsed, stage:s.stage};
  }
  function move(e) {
    var p = pointer;
    if (!p || p.id !== e.pointerId || !playing() || p.stage !== s.stage) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 9) return;
    if (s.stage === 'mend') p.drag = {x:e.clientX, y:e.clientY};
    if (s.stage === 'launch' && !p.swiped && p.y - e.clientY > 56 && elapsed - p.at >= .25) {
      p.swiped = true; interact('spring_swipe'); launch();
    }
    if (flight()) manual(true, (e.clientX - p.x) / (innerWidth * .22));
  }
  function up(e) {
    var p = pointer;
    if (!p || p.id !== e.pointerId) return;
    cancel();
    if (playing() && p.drag && distance(p.drag, world.frame) <= 60) { interact('spring_drag'); snap(); }
  }
  function key(e) {
    // A held activation key may outlive its button as the dock or film advances.
    if (!e.target.closest) return;
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') &&
        e.target.closest('#springActions button,#l7cs button,#springEnding button,#holoTake')) {
      e.preventDefault(); return;
    }
    if (!playing() || !flight() || e.altKey || e.metaKey || e.ctrlKey || e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (!['ArrowLeft','ArrowRight','ArrowUp',' '].includes(e.key) || e.key === ' ' && e.target.closest('button')) return;
    e.preventDefault(); keys[e.key] = e.type === 'keydown';
    manual(!!(keys[' '] || keys.ArrowUp), (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0));
  }
  function resized() { cancel(); measure(); }
  function events(on) {
    var fn = on ? 'addEventListener' : 'removeEventListener', canvas = window.__l3Render.domElement;
    // The shared canvas already captures each pointer and owns pinch, wheel,
    // orbit and taps. Observe the same stream for the three drag gestures.
    canvas[fn]('pointerdown', down); canvas[fn]('pointermove', move); canvas[fn]('pointerup', up);
    canvas[fn]('pointercancel', cancel); canvas[fn]('lostpointercapture', cancel);
    window[fn]('blur', cancel); window[fn]('resize', resized); window[fn]('pagehide', checkpoint);
    document[fn]('keydown', key); document[fn]('keyup', key); document[fn]('visibilitychange', cancel);
    document[fn]('visibilitychange', checkpoint); canvas[fn]('webglcontextlost', cancel);
  }
  function update(dt) {
    if (!active || staged) return;
    H.setNightTarget(s.stage === 'post' ? .69 : flight() ? .54 : .35); H.setDeepNight(0);
    if (blocked()) { cancel(); dt = 0; }
    dt = Math.max(0, Math.min(dt, .05));
    if (dt && resumeClaim) { resumeClaim = false; queueFilm(false); }
    if (dt && waiting && waiting.ready && (waiting.delay -= dt) <= 0) { present(); return; }
    if (dt && !waiting) {
      elapsed += dt;
      if (!s.done) s.ms = Math.round(elapsed * 1000);
      var open = gustReady(); phase = (phase + dt) % 5;
      var gust = Math.pow(Math.sin(phase * Math.PI / 5), 4), dir = Math.cos(elapsed * .52);
      wind += dt * (.32 + 1.65 * gust) * dir; audio.setWind(gust);
      if (s.stage === 'launch') {
        if (open !== gustReady()) refreshPrompt();
        if (queued && gustReady()) launch();
      } else if (flight() && !s.done) {
        if (pointer && elapsed - pointer.at > .18 && !rope.holding) manual(true, 0);
        rope.setWind(dir); rope.setGust(.58 + .4 * gust); rope.update(dt);
      }
    }
    world.render(s, reduced ? 0 : elapsed, wind, rope, pointer && pointer.drag, dockRect, toggleRect);
  }
  function leave() {
    if (!active) return;
    checkpoint(); session++; waiting = null; active = false; events(false); cancel();
    if (staged) window.__l7Cutscene.close();
    world.hide(); audio.setWind(0); $('springDock').hidden = $('springHud').hidden = $('springEnding').hidden = true;
  }
  window.SpringChapter = {
    init:function (hooks, bridge) {
      H = hooks; J = bridge; reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      var stage = new URLSearchParams(location.search).get('l7stage');
      preview = R.stages.indexOf(stage) >= 0 ? stage : null;
      world = window.SpringIsland(H, reduced); initUI(); return this;
    },
    beforeLevel:function (n) { if (n !== 7) leave(); },
    onLevel:function (n) {
      if (n !== 7 || active) return;
      active = true; session++; world.show(); events(true); audio.setWind(0);
      $('toast').classList.remove('show');
      $('springDock').hidden = $('springHud').hidden = false;
      enter(preview ? {stage:preview} : J.progress.spring);
      resumeClaim = !preview && s.done && window.__holoCards && window.__holoCards.enabled() && !window.__holoCards.owned(7);
    },
    isActive:function () { return active; }, isModalOpen:function () { return !$('springEnding').hidden; },
    cameraBusy:function () { return active && (reduced || s.stage !== 'gather'); },
    update:update, tap:tap, hint:hint,
    stage:function (on) {
      staged = on; cancel();
      if (on) {
        if (!active) {
          H.island.children.forEach(function (o) {
            if (o.isGroup && o.visible && o !== world.group && o.position.x === 0 && o.position.z === 0) {
              hideForFilm.push(o); o.visible = false;
            }
          });
          world.show();
        }
        world.restoreCamera(); return world;
      }
      hideForFilm.forEach(function (o) { o.visible = true; }); hideForFilm = [];
      if (!active) world.hide(); else { measure(); render(); }
    },
    debug:function () {
      function xy(o) { var p = world.project(o); return {x:Math.round(p.x), y:Math.round(p.y)}; }
      return {active:active, staged:staged, visible:world.group.visible, blender:world.cats.filter(function (c) { return c.owner; }).length,
        run:s && R.normalize(s), waiting:!!waiting, assisting:!!(rope && rope.target), kite:rope && rope.getState(), holding:rope && rope.holding,
        parts:world.parts.map(function (p) { return xy(p.obj); }), frame:xy(world.frame), paper:xy(world.leaf), bow:xy(world.ribbon),
        rings:world.rings.map(xy), star:xy(world.star), reel:xy(world.reel)};
    }
  };
})(window, document);
