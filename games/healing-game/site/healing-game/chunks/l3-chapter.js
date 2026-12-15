
/* ==================================================================
 * level3fx.js — touch and light for level 3 (星灯夜航).
 * - Every caught 星萤 sends a spark along a curve to the next unlit lamp,
 *   which brightens in 4 stages and breathes once it is full.
 * - 星萤 orbit and fade back in; lamps fade on; empty taps ripple.
 * - Swipes gather 星萤, pedestals are tappable, lamps carry number labels
 *   matching the HUD buttons. Mobile layout and level 3 wording live here.
 * Loaded after journey.js, which calls in through window.__level3fx.
 * Plain ES5. No external resources.
 * ================================================================== */
(function (window, document) {
  'use strict';
  var GA = window.GardenAudio, K = GA && GA.kit;
  var SPARK_TIME = 0.8, FADE_IN = 0.9, WISP_HIT_PX = 44, LAMP_HIT_PX = 36, SWIPE_PX = 9, STEP_PX = 14, CATCHABLE_FADE = 0.3;
  var CORE_Y = 0.91, RING_R = 0.31, LABEL_Y = 1.62, READY_Y = 2.45, STAGES = 4;
  var INK = ['#ffb3cd', '#a9efd8', '#89d7ff'];
  var H, T, J, group, sparks = [], lampFx = [], active = false, inflight = 0;
  var temp, temp2, scr, dimCol, warmCol, dustCol, originalCard = null;

  /* ---------------------------- Layout ----------------------------- */
  function addStyle() {
    var st = document.createElement('style');
    st.textContent = [
      // Toast sits just above the mode bar, clear of the toggle column and its 旅程手账 button
      '#toast{top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 112px)}',
      '#starSaveWarning{bottom:calc(env(safe-area-inset-bottom,0px) + 214px)}',
      '#starHud{width:172px}',
      '#starHud strong{display:block;white-space:nowrap}',
      '#starHint{font-size:13px;line-height:1.5}',
      '#starLampButtons button{min-height:44px;color:var(--ink);border-color:var(--ink)}',
      '#starLamp0{--ink:' + INK[0] + '}#starLamp1{--ink:' + INK[1] + '}#starLamp2{--ink:' + INK[2] + '}',
      '#starLampButtons button.lit{color:var(--ink);border-color:var(--ink)}',
      '#starLampButtons button.ready{animation:l3Breathe 2.6s ease-in-out infinite}',
      '@keyframes l3Breathe{0%,100%{box-shadow:0 0 2px var(--ink)}50%{box-shadow:0 0 14px var(--ink)}}',
      '.l3-ripple{position:fixed;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;pointer-events:none;z-index:4;',
      'border:1.5px solid rgba(255,240,214,.75);box-shadow:0 0 12px rgba(255,226,170,.35);animation:l3Ripple 1s ease-out forwards}',
      '@keyframes l3Ripple{from{transform:scale(.2);opacity:.85}to{transform:scale(1);opacity:0}}',
      '@media (prefers-reduced-motion:reduce){#starLampButtons button.ready{animation:none;box-shadow:0 0 10px var(--ink)}}'
    ].join('\n');
    document.body.appendChild(st); // after journey's stylesheet in the body, which sets the same rules
  }
  var LV3_ITEMS = ['✦ 只接当前灯偏爱的两种颜色，每只 +1；其他颜色不加分也不扣分', '🕯 每集满 4 点，轻点任一未亮星灯或上方编号；点亮三盏就完成', '当前灯是编号最小的未亮灯；任务卡写明偏爱色，灯旁色点也可对照', '🌷 种花 · 🏮 许愿 · ✨ 唤萤 · 📖 星萤', '👆 双指旋转 / 缩放视角 · 没有时间限制'];
  var CARDS = {
    5: { p: '月色落在一湾静水里，六朵莲花在等光。<br>找回月露、倒影和光路，陪一叶小舟归航。<br>不用赶路，也不用担心做错。', items: ['☾ 六朵月莲，各有一种温柔的小目标', '接月露、转月镜、引光与合奏；没有限时', '📖 六朵月莲会收入收藏手账', '完成后可留下来，听听月色'] },
    4: { p: '星灯歇下，晨风带来了六枚风铃。<br>听一遍，再按编号奏回三段旋律，<br>把早安送给醒来的小岛。', items: ['♪ 先听旋律，再点风铃或底部编号', '📖 可查看乐谱，静音也有编号提示', '✧ 三段旋律与六枚音符可存档续玩', '没有限时，错音可以慢慢重来'] },
    2: { p: '小猫们在花丛里等你，<br>丢个毛线球，再轻轻抱抱它们，<br>收集 20 点，就能去往星灯湾。',
      items: ['🐱 轻点小猫丢毛线球，再点一下抱抱它', '✨ 稀有的小猫值更多点数', '🌷 种花 · 🏮 放灯 · 📖 猫谱', '👆 双指旋转 / 缩放视角'] },
    3: { p: '夜色落在云海上，三座星灯还在沉睡。<br>先按当前灯的偏爱色收集 4 点星光，<br>再轻点发亮的灯，把三盏依次点亮。', items: LV3_ITEMS },
    done: { p: '三座星灯都亮着，云海有了归途。<br>星萤还在岛上慢慢飞，<br>留下来，陪它们看一会儿夜色吧。',
      items: ['✦ 轻点或划过星萤，把它们记进图鉴', LV3_ITEMS[3], LV3_ITEMS[4]] }
  };
  function startCard(level) {
    var card = document.querySelector('#start .card'), p = card && card.querySelector('p'), ul = card && card.querySelector('ul');
    if (!p || !ul) return;
    if (!originalCard) originalCard = { p: p.innerHTML, ul: ul.innerHTML };
    var copy = level === 3 && J.allLit() ? CARDS.done : CARDS[level];
    p.innerHTML = copy ? copy.p : originalCard.p;
    if (level === 3 && !J.allLit() && window.__voyage.wishHint) p.innerHTML += '<br>' + window.__voyage.wishHint();
    ul.innerHTML = copy ? '<li>' + copy.items.join('</li><li>') + '</li>' : originalCard.ul;
  }
  // 放灯 and 萤火 name other things in level 3, where the lamps and 星萤 are the story
  function modeLabels(on) {
    var lantern = document.querySelector('#modes button[data-mode="lantern"] span'), firefly = document.querySelector('#modes button[data-mode="firefly"] span');
    if (lantern) lantern.textContent = on ? '许愿' : '放灯';
    if (firefly) firefly.textContent = on ? '唤萤' : '萤火';
  }
  function term(msg) {
    return window.__kittens && window.__kittens.state().level === 3 ? String(msg).replace(/萤火虫/g, '星萤') : msg;
  }

  /* ---------------------------- Hit tests -------------------------- */
  function toScreen(v) { // false when v is behind the camera
    v.project(H.camera);
    scr.x = (v.x + 1) * window.innerWidth / 2; scr.y = (1 - v.y) * window.innerHeight / 2;
    return v.z < 1;
  }
  function screenOf(ray) {
    temp.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 10);
    toScreen(temp);
    return { x: scr.x, y: scr.y };
  }
  function catchableWisp(w) { return w.g.visible && !w.cooldown && w.fade >= CATCHABLE_FADE; }
  function wispAt(x, y) {
    var best = null, distance = WISP_HIT_PX;
    J.wisps.forEach(function (w) {
      if (!catchableWisp(w)) return;
      w.g.getWorldPosition(temp);
      if (!toScreen(temp)) return;
      var d = Math.hypot(scr.x - x, scr.y - y);
      if (d < distance) { distance = d; best = w; }
    });
    return best;
  }
  // Distance to the on-screen line from pedestal foot to number label, so the whole lamp answers at any zoom or angle
  function lampAt(x, y) {
    var best = -1, distance = LAMP_HIT_PX;
    J.lamps.forEach(function (l, i) {
      l.g.getWorldPosition(temp);
      if (!toScreen(temp)) return;
      var ax = scr.x, ay = scr.y;
      var ready = !J.lit(i) && J.charge() >= STAGES;
      temp.set(0, ready ? READY_Y : LABEL_Y, 0); l.g.localToWorld(temp);
      if (!toScreen(temp)) return;
      var bx = scr.x - ax, by = scr.y - ay, len = bx * bx + by * by;
      var u = len ? Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / len)) : 0;
      var d = Math.hypot(ax + bx * u - x, ay + by * u - y);
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  }

  /* ---------------------------- Sound ------------------------------ */
  function note(m, v, delay) {
    var out = K && GA.sfxOut();
    if (out) K.musicBox(GA.context().currentTime + 0.01 + (delay || 0), m, v, out);
  }
  function arriveSound(stage) {
    note(GA.pent(stage + 3), 0.03);
    if (stage === STAGES) note(GA.pent(stage + 5), 0.035, 0.16);
  }

  /* ---------------------------- Ripple ----------------------------- */
  function ripple(ray) {
    var p = screenOf(ray), el = document.createElement('div');
    el.className = 'l3-ripple'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1100);
    if (GA && GA.pent) note(GA.pent(Math.floor(Math.random() * 3) - 3), 0.018);
  }

  /* ---------------------------- Sparks ----------------------------- */
  function nextLamp() { for (var i = 0; i < 3; i++) if (!J.lit(i)) return i; return -1; }
  function lampLocal(i, out) { var p = J.lamps[i].g.position; return out.set(p.x, p.y + CORE_Y, p.z); }
  function sendLight(worldPos, hex, wispType) {
    var s = null, target = nextLamp();
    for (var n = 0; n < sparks.length && !s; n++) if (!sparks[n].on) s = sparks[n];
    if (!s) return;
    // In free play the light still travels, just to a lamp already lit
    s.lamp = target >= 0 ? target : (window.__voyage ? window.__voyage.lampOf(wispType) : wispType % 3);
    s.counted = target >= 0;
    if (s.counted) inflight++;
    H.island.worldToLocal(s.from.copy(worldPos));
    lampLocal(s.lamp, s.to);
    // Lift the middle of the path and push it sideways, so each flight arcs differently
    var side = Math.random() < 0.5 ? -1 : 1, dx = s.to.x - s.from.x, dz = s.to.z - s.from.z, len = Math.hypot(dx, dz) || 1;
    s.ctrl.copy(s.from).add(s.to).multiplyScalar(0.5);
    s.ctrl.x += -dz / len * side * 0.9; s.ctrl.z += dx / len * side * 0.9; s.ctrl.y += 1.2 + Math.random() * 0.5;
    s.on = true; s.time = 0; s.dust = 0;
    s.col.setHex(hex); s.sprite.material.color.setHex(hex); s.sprite.visible = true;
  }
  function land(s) {
    s.on = false; s.sprite.visible = false;
    if (s.counted) { inflight = Math.max(0, inflight - 1); arriveSound(shownCharge()); }
    lampFx[s.lamp].pulse = 1;
    H.island.localToWorld(temp.copy(s.to));
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * Math.PI * 2;
      H.emitSpark(temp.x, temp.y, temp.z, Math.cos(a) * 0.35, 0.2 + Math.random() * 0.3, Math.sin(a) * 0.35, 0.8, 0.07, s.col);
    }
  }
  function updateSparks(dt) {
    sparks.forEach(function (s) {
      if (!s.on) return;
      s.time += dt;
      var u = Math.min(1, s.time / SPARK_TIME);
      if (u === 1) { land(s); return; }
      var e = u * u * (3 - 2 * u), m = 1 - e, p = s.sprite.position;
      p.set(0, 0, 0).addScaledVector(s.from, m * m).addScaledVector(s.ctrl, 2 * m * e).addScaledVector(s.to, e * e);
      s.sprite.material.opacity = Math.min(1, u * 8);
      var size = 0.55 + Math.sin(u * Math.PI) * 0.25; s.sprite.scale.set(size, size, 1);
      s.dust -= dt;
      if (s.dust <= 0) {
        s.dust = 0.05;
        H.island.localToWorld(temp.copy(p));
        H.emitSpark(temp.x, temp.y, temp.z, 0, -0.05, 0, 0.55, 0.06, s.col);
      }
    });
  }
  function clearSparks() {
    sparks.forEach(function (s) { s.on = false; s.sprite.visible = false; });
    inflight = 0;
  }
  // Starlight that has reached its lamp; the save counts a catch at once, the lamp when the spark lands
  function shownCharge() { return Math.max(0, J.charge() - inflight); }

  /* ----------------------------- Lamps ----------------------------- */
  function makeLabel(i) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(32,30,58,.78)'; g.beginPath(); g.arc(32, 32, 27, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK[i]; g.lineWidth = 4; g.stroke();
    g.fillStyle = INK[i]; g.font = '600 36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), 32, 34);
    var label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    label.position.y = LABEL_Y; label.scale.set(0.64, 0.64, 1); label.renderOrder = 5;
    return label;
  }
  function makeReadyLabel() {
    var c = document.createElement('canvas'); c.width = 192; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(51,38,34,.94)'; g.fillRect(2, 2, 188, 60);
    g.strokeStyle = '#ffe6aa'; g.lineWidth = 3; g.strokeRect(3, 3, 186, 58);
    g.fillStyle = '#fff5d8'; g.font = '600 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('点我点亮', 96, 33);
    var label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    label.position.y = READY_Y; label.scale.set(2.1, 0.7, 1); label.renderOrder = 6; label.visible = false;
    return label;
  }
  function buildLamps() {
    J.lamps.forEach(function (l, i) {
      var fx = { on: 0, fill: 0, breath: 0, pulse: 0, pips: [], label: makeLabel(i), readyLabel: makeReadyLabel() };
      l.g.add(fx.label); l.g.add(fx.readyLabel);
      for (var k = 0; k < STAGES; k++) {
        var pip = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: new T.Color(INK[i]), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
        var a = Math.PI / 2 - k / STAGES * Math.PI * 2; // clockwise from the top of the ring
        pip.position.set(Math.cos(a) * RING_R, CORE_Y + Math.sin(a) * RING_R, 0); pip.scale.set(0.26, 0.26, 1);
        l.g.add(pip); fx.pips.push(pip);
      }
      lampFx.push(fx);
    });
    settleLamps();
  }
  function fillGoal(i, next) { return i === next ? shownCharge() / STAGES : 0; }
  function settleLamps() {
    var next = nextLamp();
    lampFx.forEach(function (fx, i) { fx.on = J.lit(i) ? 1 : 0; fx.fill = fillGoal(i, next); });
    updateLamps(0, 0);
  }
  function updateLamps(dt, t) {
    var next = nextLamp(), allLit = next < 0;
    lampFx.forEach(function (fx, i) {
      var l = J.lamps[i], lit = J.lit(i), goal = fillGoal(i, next), ready = !lit && J.charge() >= STAGES;
      fx.on += ((lit ? 1 : 0) - fx.on) * Math.min(1, dt * 2.2);
      fx.fill += (goal - fx.fill) * Math.min(1, dt * 5);
      fx.breath += ((ready ? 1 : 0) - fx.breath) * Math.min(1, dt * 3);
      fx.pulse = Math.max(0, fx.pulse - dt * 1.8);
      var wave = fx.breath * (0.5 + 0.5 * Math.sin(t * 1.8)), mix = ready ? 1 : Math.max(fx.on, fx.fill * 0.8 + wave * 0.2);
      l.core.material.color.copy(dimCol).lerp(warmCol, mix);
      var coreSize = ready ? 1.65 + wave * 0.25 : 1;
      l.core.scale.set(coreSize, coreSize, coreSize);
      var opacity = ready ? 0.78 + wave * 0.22 : 0.1 + fx.fill * 0.4;
      l.halo.material.opacity = Math.min(1, opacity + (0.8 - opacity) * fx.on + fx.pulse * 0.25);
      // Once every lamp is lit level3plus.js sets the halo's size each frame, so only scale on top of it
      if (!allLit) { var size = ready ? 3.3 + wave * 0.7 : 2 + fx.fill * 0.3; l.halo.scale.set(size, size, 1); }
      l.halo.scale.multiplyScalar(1 + fx.pulse * 0.22);
      fx.pips.forEach(function (pip, k) { pip.material.opacity = Math.max(0, Math.min(1, fx.fill * STAGES - k)) * (1 - fx.on) * 0.95; });
      fx.label.material.opacity = 0.95 - fx.on * 0.35;
      fx.readyLabel.visible = ready;
      fx.readyLabel.material.opacity = 0.9 + wave * 0.1;
    });
  }

  /* ---------------------------- 星萤 ------------------------------- */
  function prepareWisps() {
    J.wisps.forEach(function (w) {
      w.fade = 1;
      w.wings[0].material.transparent = true; // gem and wings share this material
      w.wings[0].material.needsUpdate = true;
      // Enlarge the visible glow independently; solid wings keep their existing collision clearance.
      w.glow.scale.set(2.23, 2.23, 1);
    });
  }
  function moveWisp(w, dt, t) {
    var dir = w.slot % 2 ? -1 : 1; // slot, not type: voyage.js may change a wisp's species mid-flight
    // A full orbit whose radius breathes, plus a small loop on top so no two paths look alike
    var flight = t * 0.55;
    var a = w.phase + dir * flight * (0.2 + w.slot * 0.018) + Math.sin(flight * 0.43 + w.phase) * 0.35;
    var r = 2.35 + Math.sin(flight * 0.31 + w.phase * 2) * 0.85;
    w.g.position.set(Math.cos(a) * r + Math.cos(flight * 1.2 + w.phase) * 0.22, H.TOP_Y + 1.55 + Math.sin(flight * 0.9 + w.phase) * 0.38, Math.sin(a) * r + Math.sin(flight * 1.05 + w.phase) * 0.22);
    window.GardenClip.settleWisp(w, J.wisps);
    w.g.rotation.y = t * 0.7;
    w.wings[0].rotation.z = Math.sin(t * 8) * 0.4; w.wings[1].rotation.z = -w.wings[0].rotation.z;
    if (w.cooldown > 0) { w.fade = 0; return; }
    w.fade = Math.min(1, w.fade + dt / FADE_IN);
    var e = w.fade * w.fade * (3 - 2 * w.fade), size = 0.35 + 0.65 * e;
    w.g.scale.set(size, size, size);
    w.wings[0].material.opacity = e;
    w.glow.material.opacity = (0.82 + Math.sin(t * 1.8 + w.phase) * 0.13) * e;
  }

  /* ---------------------------- Swipes ----------------------------- */
  function dust(x, y) {
    temp.set(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5).unproject(H.camera);
    temp.sub(H.camera.position).normalize();
    temp2.copy(H.camera.position).addScaledVector(temp, H.camera.position.length() * 0.8);
    H.emitSpark(temp2.x, temp2.y, temp2.z, 0, 0.08, 0, 0.5, 0.05, dustCol);
  }
  function bindSwipes() {
    var cvs = document.querySelector('canvas:not(#bfTrail)'), downs = {}, stroke = null;
    if (!cvs) return;
    cvs.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      downs[e.pointerId] = true;
      if (Object.keys(downs).length > 1) { stroke = null; return; } // pinch / two-finger rotate
      if (J.canPlay()) stroke = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, steps: 0, caught: false };
    });
    cvs.addEventListener('pointermove', function (e) {
      if (!stroke || stroke.id !== e.pointerId || e.buttons === 2 || !J.canPlay()) return;
      var dx = e.clientX - stroke.x, dy = e.clientY - stroke.y, len = Math.hypot(dx, dy);
      if (!stroke.moved && len <= SWIPE_PX) return; // still a tap as far as index.html is concerned
      stroke.moved = true;
      var steps = Math.min(80, Math.max(1, Math.ceil(len / STEP_PX)));
      for (var i = 1; i <= steps; i++) {
        var x = stroke.x + dx * i / steps, y = stroke.y + dy * i / steps, w = wispAt(x, y);
        if (w && J.collect(w)) stroke.caught = true;
        if (++stroke.steps % 2 === 0) dust(x, y);
      }
      stroke.x = e.clientX; stroke.y = e.clientY;
    });
    function up(e) {
      delete downs[e.pointerId];
      if (e.type === 'pointerup' && stroke && stroke.id === e.pointerId && stroke.moved && !stroke.caught && J.canPlay() && J.miss) J.miss();
      if (stroke && stroke.id === e.pointerId) stroke = null;
    }
    cvs.addEventListener('pointerup', up);
    cvs.addEventListener('pointercancel', up);
    cvs.addEventListener('lostpointercapture', up);
    window.addEventListener('blur', function () { downs = {}; stroke = null; });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { downs = {}; stroke = null; } });
  }

  window.__level3fx = {
    // journey: { wisps, lamps, lit(i), charge(), allLit(), canPlay(), collect(w) }
    init: function (hooks, journey) {
      H = hooks; T = hooks.THREE; J = journey;
      temp = new T.Vector3(); temp2 = new T.Vector3(); scr = { x: 0, y: 0 };
      dimCol = new T.Color(0x706b8b); warmCol = new T.Color(0xffdf9a); dustCol = new T.Color(0xfff0cc);
      // Lives beside journey.js's world group, whose child count the regression tests read
      group = new T.Group(); group.visible = false; H.island.add(group);
      (window.__l3Hide = window.__l3Hide || []).push(group); // for __l3Cutscene
      for (var i = 0; i < 8; i++) {
        var sprite = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
        sprite.visible = false; group.add(sprite);
        sparks.push({ sprite: sprite, on: false, time: 0, dust: 0, lamp: 0, counted: false, from: new T.Vector3(), ctrl: new T.Vector3(), to: new T.Vector3(), col: new T.Color() });
      }
      addStyle(); prepareWisps(); buildLamps(); bindSwipes();
      return this;
    },
    catchableWisp: catchableWisp, screenOf: screenOf, wispAt: wispAt, lampAt: lampAt, moveWisp: moveWisp, sendLight: sendLight, ripple: ripple, term: term,
    // The lamp spends all the starlight in flight too, so those sparks arrive as a flourish only
    onLamp: function (i) {
      sparks.forEach(function (s) { s.counted = false; });
      inflight = 0; lampFx[i].pulse = 1;
    },
    onLevel: function (isActive, level, started) {
      active = isActive; group.visible = active;
      modeLabels(active);
      if (!started) startCard(level);
      clearSparks();
      if (active) settleLamps();
    },
    update: function (dt, t) {
      if (!active) return;
      updateSparks(dt);
      updateLamps(dt, t);
    },
    // Read-only inspection for regression tests
    state: function () { return { wispFade: J.wisps.map(function (w) { return w.fade; }), inflight: inflight, shown: shownCharge(), sparks: sparks.filter(function (s) { return s.on; }).length, lamps: lampFx.map(function (f) { return { on: f.on, fill: f.fill, breath: f.breath }; }) }; }
  };
})(window, document);



/* ==================================================================
 * voyage.js — lamp wishes and the night voyage for level 3 (星灯夜航).
 * - The first unlit lamp accepts its two preferred 星萤. Other colours
 *   answer with a gentle flash, without changing score or collection.
 * - A paper boat drifts between lit lamps and loops them in the finale.
 * - Each accepted catch adds a star (cap 60); free play accepts all colours.
 * Loaded after journey.js, which calls in through window.__voyage.
 * Plain ES5. No external resources.
 * ================================================================== */
(function (window, document) {
  'use strict';
  var GA = window.GardenAudio, K = GA && GA.kit;
  var STAR_CAP = 60, FLY_TIME = 1.1, LAND_TIME = 0.8, DRIFT_SPEED = 0.5, LOOP_TIME = 6, HOVER_Y = 0.62, FLOWER_CLEAR = 1.05;
  // Lamp index -> species index in TYPES: warm, clear, dreaming. Together they cover all six.
  var WISHES = [[1, 2], [0, 3], [4, 5]];
  var MEMORY = {
    lamp0: '一号灯亮了，暖暖的，像谁家窗口留着的晚饭香。',
    lamp1: '二号灯亮了，清清的光落在云上，像一场刚停的雨。',
    lamp2: '三号灯亮了，云海深处有人翻了个身，继续做好梦。',
    voyage: '纸船绕着三盏灯走了一圈，把今晚收进了船舱。',
    dew: '露珠萤停在指尖，说早晨还会再来。',
    peach: '桃霞萤把晚霞分了你一小片，不用还。',
    amber: '琥珀萤落在掌心，暖得像一杯刚好入口的茶。',
    moon: '月白萤飞过时，月亮的倒影轻轻晃了晃。',
    violet: '紫梦萤说，那个梦还没醒，你可以慢慢来。',
    tide: '潮蓝萤带来很远的回声，像有人轻轻说：到了。'
  };
  var H, T, J, S, TYPES, active = false, clock = 0;
  var boat, body, puffs = [], route = null, routeKey = '', u = 0, heading = 0, appear = 0, wake = 0, announce = 0, loop = null;
  var lift = 0;
  var offset, p, tan, wp, tint, cream;
  var sky, skyGeo, skyUni, shown = 0, flights = [], flightGroup, landings = [], dots = [];

  function hex(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }
  function short(sp) { return sp.name.replace('萤', ''); }
  function litCount() { return S.lamps.filter(Boolean).length; }
  function allLit() { return litCount() === 3; }
  function nextLamp() { return S.lamps.indexOf(false); }
  function accepts(type) { var next = nextLamp(); return next < 0 || WISHES[next].indexOf(type) >= 0; }
  function wishHint() {
    var next = nextLamp();
    return next < 0 ? '三座星灯都亮着，所有颜色都可收入图鉴' : '当前 ' + (next + 1) + ' 号灯偏爱' + WISHES[next].map(function (type) { return TYPES[type].name; }).join('、');
  }
  function emitRing(pos, col, count, speed, size) {
    for (var i = 0; i < count; i++) {
      var a = i / count * Math.PI * 2;
      H.emitSpark(pos.x, pos.y, pos.z, Math.cos(a) * speed, 0.3 + Math.random() * 0.6, Math.sin(a) * speed, 1.4, size, col);
    }
  }

  /* -------------------------- Dealing species ---------------------- */
  // Lamps never reset, so "this run" and "this save" are the same thing; old saves resume where they were
  function unseen() {
    var list = [];
    TYPES.forEach(function (sp, i) { if (!S.caught[sp.id]) list.push(i); });
    return list;
  }
  function leastPresent(list, w) {
    var best = [], low = Infinity;
    list.forEach(function (type) {
      var n = J.wisps.filter(function (o) { return o !== w && o.type === type; }).length;
      if (n < low) { low = n; best = []; }
      if (n === low) best.push(type);
    });
    return best[Math.floor(Math.random() * best.length)];
  }
  // What a wisp comes back as: someone not met yet, else whoever the next lamp is waiting for, else whoever is rarest
  function deal(w) {
    var missing = unseen(), next = nextLamp(), all = TYPES.map(function (sp, i) { return i; });
    function absent(type) { return !J.wisps.some(function (o) { return o !== w && o.type === type; }); }
    var fresh = missing.filter(absent), wish = next >= 0 ? WISHES[next].filter(absent) : [];
    return leastPresent(fresh.length ? fresh : (wish.length ? wish : all), w);
  }
  // Keep both currently accepted colours available, even in an old partial save
  // or after lighting lamps out of order. Never replace them just to fill the journal.
  function balance() {
    var next = nextLamp();
    if (next < 0) return;
    WISHES[next].forEach(function (type) {
      if (J.wisps.some(function (w) { return w.type === type; })) return;
      var candidates = J.wisps.filter(function (w) { return !accepts(w.type); });
      if (!candidates.length) candidates = J.wisps.filter(function (w) { return J.wisps.filter(function (other) { return other.type === w.type; }).length > 1; });
      var w = candidates[0];
      if (!w) return;
      w.type = type; tint.setHex(TYPES[type].color);
      // Matching uses the visible colour immediately, not a delayed colour crossfade.
      w.wings[0].material.color.copy(tint); w.glow.material.color.copy(tint);
      if (w.cooldown === 0) { w.g.getWorldPosition(wp); emitRing(wp, tint, 5, 0.2, 0.06); }
    });
  }
  function tintWisps(dt, snap) {
    J.wisps.forEach(function (w) {
      var mat = w.wings[0].material, glow = w.glow.material, k = snap || w.cooldown > 0 ? 1 : Math.min(1, dt * 3);
      tint.setHex(TYPES[w.type].color);
      mat.color.lerp(tint, k); glow.color.lerp(tint, k);
    });
  }

  /* ----------------------------- Wishes ---------------------------- */
  function harmony(lit) {
    var out = K && GA.sfxOut();
    if (!out) return;
    var t = GA.context().currentTime + 0.32;
    K.musicBox(t, GA.pent(lit + 4), 0.05, out);
    K.musicBox(t + 0.09, GA.pent(lit + 6), 0.045, out);
  }
  function makeWishSign(i) {
    var c = document.createElement('canvas'); c.width = 96; c.height = 48;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(32,30,58,.72)'; g.beginPath(); g.arc(24, 24, 22, Math.PI / 2, Math.PI * 1.5); g.arc(72, 24, 22, -Math.PI / 2, Math.PI / 2); g.fill();
    WISHES[i].forEach(function (type, k) {
      g.fillStyle = hex(TYPES[type].color); g.beginPath(); g.arc(28 + k * 40, 24, 14, 0, Math.PI * 2); g.fill();
    });
    var sign = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, fog: false }));
    sign.position.y = 1.98; sign.scale.set(0.5, 0.25, 1); sign.renderOrder = 5;
    return sign;
  }
  function renderHud() {
    var next = nextLamp(), row = document.getElementById('vgWish');
    [0, 1, 2].forEach(function (n) {
      var b = document.getElementById('starLamp' + n), html = '<span class="vg-dots">';
      WISHES[n].forEach(function (type) { html += '<i style="background:' + hex(TYPES[type].color) + '"></i>'; });
      b.insertAdjacentHTML('beforeend', html + '</span>');
      b.classList.toggle('current', n === next && S.charge < 4);
      if (n === next && S.charge < 4) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', b.getAttribute('aria-label') + (n === next ? '，当前收集目标' : '') + '，偏爱' + TYPES[WISHES[n][0]].name + '和' + TYPES[WISHES[n][1]].name);
    });
    row.hidden = next < 0;
    if (next < 0) return;
    row.innerHTML = S.charge >= 4 ? '星光已满 · 任一未亮灯可点亮' : '当前 ' + (next + 1) + ' 号灯 · 只收偏爱色<br>' + WISHES[next].map(function (type) { return '<i style="background:' + hex(TYPES[type].color) + '"></i>' + short(TYPES[type]); }).join('');
  }

  /* ----------------------------- Stars ----------------------------- */
  function buildSky() {
    var pos = new Float32Array(STAR_CAP * 3), col = new Float32Array(STAR_CAP * 3), sz = new Float32Array(STAR_CAP), ph = new Float32Array(STAR_CAP), idx = new Float32Array(STAR_CAP), c = new T.Color();
    for (var i = 0; i < STAR_CAP; i++) {
      // A low-discrepancy sequence: the seats are fixed, and any number of stars looks evenly scattered
      var r = Math.sqrt((i * 0.7549 + 0.3) % 1), a = i * 2.39996;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = (i * 0.5698 + 0.2) % 1; pos[i * 3 + 2] = Math.sin(a) * r;
      c.setHex(TYPES[i % 6].color).lerp(cream, 0.35);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sz[i] = 3.4 + (i * 0.381 % 1) * 2.4; ph[i] = i * 1.7; idx[i] = i;
    }
    skyGeo = new T.BufferGeometry();
    skyGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
    skyGeo.setAttribute('aColor', new T.BufferAttribute(col, 3));
    skyGeo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
    skyGeo.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
    skyGeo.setAttribute('aIndex', new T.BufferAttribute(idx, 1));
    skyUni = { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) }, uNew: { value: -1 }, uFlash: { value: 0 } };
    sky = new T.Points(skyGeo, new T.ShaderMaterial({
      uniforms: skyUni, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: 'attribute vec3 aColor; attribute float aSize; attribute float aPhase; attribute float aIndex; uniform float uTime; uniform float uPR; uniform float uNew; uniform float uFlash; varying vec3 vC; varying float vA;' +
        'void main(){ float f = step(abs(aIndex - uNew), 0.5) * uFlash; vC = aColor; vA = min(1.0, 0.62 + 0.38 * sin(uTime * 1.1 + aPhase) + f);' +
        ' gl_PointSize = aSize * uPR * (1.0 + f * 2.4); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC, a * a * vA); }'
    }));
    sky.frustumCulled = false; sky.visible = false;
    H.scene.add(sky);
    flightGroup = new T.Group(); flightGroup.visible = false; H.scene.add(flightGroup);
    for (i = 0; i < 6; i++) {
      var sprite = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      sprite.visible = false; sprite.scale.set(0.34, 0.34, 1); flightGroup.add(sprite);
      flights.push({ sprite: sprite, on: false, time: 0, from: new T.Vector3(), to: new T.Vector3() });
    }
  }
  // At the default camera the real horizon sits above the screen, so the stars hang over the island instead
  // and this fits them into the upper part of the view at any zoom, tilt and screen shape
  function fitSky() {
    var c = H.camera, D = Math.hypot(c.position.x, c.position.z), v = Math.tan(c.fov * Math.PI / 360), center = Math.atan2(c.position.y - 0.4, D);
    function yAt(f) { return c.position.y - D * Math.tan(center - Math.atan(f * v)); }
    var low = yAt(0.42), rho = D * v * c.aspect * 0.95;
    sky.position.y = low; sky.scale.set(rho, yAt(0.9) - low, rho);
  }
  function launchStar(from, color) {
    var f = null;
    for (var n = 0; n < flights.length && !f; n++) if (!flights[n].on) f = flights[n];
    if (!f) { shown = S.stars; return; } // the pool is busy: the star just appears
    fitSky(); sky.updateMatrixWorld();
    f.index = S.stars - 1; f.on = true; f.time = 0; f.from.copy(from);
    f.to.fromBufferAttribute(skyGeo.attributes.position, f.index); sky.localToWorld(f.to);
    f.sprite.material.color.setHex(color); f.sprite.visible = true;
  }
  function updateStars(dt, t) {
    fitSky();
    skyUni.uTime.value = t;
    skyUni.uFlash.value = Math.max(0, skyUni.uFlash.value - dt * 0.9);
    flights.forEach(function (f) {
      if (!f.on) return;
      f.time += dt;
      var e = Math.min(1, f.time / FLY_TIME); e = e * e * (3 - 2 * e);
      f.sprite.position.copy(f.from).lerp(f.to, e);
      f.sprite.position.y += Math.sin(e * Math.PI) * 0.8;
      f.sprite.material.opacity = 1 - e * 0.3;
      if (e === 1) { f.on = false; f.sprite.visible = false; shown = Math.max(shown, f.index + 1); skyUni.uNew.value = f.index; skyUni.uFlash.value = 1; }
    });
    skyGeo.setDrawRange(0, shown);
  }

  /* ----------------------------- Boat ------------------------------ */
  function buildBoat() {
    var L = 0.66, W = 0.32, B = [L, 0.2, 0], S2 = [-L, 0.2, 0], KF = [0.26, -0.12, 0], KB = [-0.26, -0.12, 0], A = [0, 0.05, W], C = [0, 0.05, -W], F = [0.24, 0.05, 0], G = [-0.24, 0.05, 0], P = [0, 0.44, 0];
    // Each face gets one shade, which is what makes it read as folded paper. Unlit so it glows at night.
    var faces = [
      [B, A, KF, 0xfff4dd], [A, KB, KF, 0xf4e6c9], [S2, KB, A, 0xfff4dd], [B, KF, C, 0xe6d6b6], [C, KF, KB, 0xdccaa8], [S2, C, KB, 0xe6d6b6],
      [B, F, A, 0xfffaf0], [B, C, F, 0xeadbbd], [S2, A, G, 0xfffaf0], [S2, G, C, 0xeadbbd],
      [P, A, F, 0xffffff], [P, G, A, 0xf8ecd4], [P, F, C, 0xeee0c4], [P, C, G, 0xe2d2b2]
    ], pos = [], col = [], c = new T.Color();
    faces.forEach(function (f) {
      c.setHex(f[3]);
      for (var i = 0; i < 3; i++) { pos.push(f[i][0], f[i][1], f[i][2]); col.push(c.r, c.g, c.b); }
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    boat = new T.Group(); boat.visible = false; H.island.add(boat);
    window.GardenClip.boat = boat;
    body = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));
    boat.add(body);
    function glow(x, y, size, color, opacity) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: color, transparent: true, opacity: opacity, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      s.position.set(x, y, 0); s.scale.set(size, size, 1); s.userData.opacity = opacity; boat.add(s);
      return s;
    }
    glow(0, 0.22, 1.9, 0xffd9a0, 0.5); glow(0, 0.48, 0.3, 0xfff4cc, 1);
    // A small cloud carries it across the grass: the sea itself is out of frame on a phone
    [[-0.34, 0.8], [0.3, 0.72], [0, 1.05]].forEach(function (d) { puffs.push(glow(d[0], -0.2, d[1], 0xfff3ea, 0.3)); });
  }
  function around(i, list, radius) {
    var l = J.lamps[i].g.position, a0 = Math.atan2(l.z, l.x), steps = list === null ? 5 : 3;
    var out = list || [];
    for (var k = 0; k < steps; k++) {
      var a = list === null ? a0 - k / 5 * Math.PI * 2 : a0 + (1 - k) * 1.2;
      out.push(new T.Vector3(l.x + Math.cos(a) * radius, H.TOP_Y + HOVER_Y, l.z + Math.sin(a) * radius));
    }
    return out;
  }
  function makeRoute() {
    var lit = [0, 1, 2].filter(function (i) { return S.lamps[i]; }), pts;
    if (lit.length === 1) pts = around(lit[0], null, 1.05);
    else if (lit.length === 2) {
      var a = J.lamps[lit[0]].g.position, b = J.lamps[lit[1]].g.position, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, len = Math.hypot(mx, mz) || 1;
      pts = around(lit[0], [], 1);
      pts.push(new T.Vector3(mx + mx / len * 1.1, H.TOP_Y + HOVER_Y, mz + mz / len * 1.1));
      around(lit[1], pts, 1);
      pts.push(new T.Vector3(mx - mx / len * 1.1, H.TOP_Y + HOVER_Y, mz - mz / len * 1.1));
    } else {
      pts = around(0, [], 1); around(1, pts, 1); around(2, pts, 1);
      pts.push(new T.Vector3(0, H.TOP_Y + HOVER_Y, -0.3));
    }
    return new T.CatmullRomCurve3(pts, true, 'centripetal');
  }
  // A new route starts at its nearest point; offset fades out so the boat never jumps
  function setRoute(keepPlace) {
    var key = S.lamps.join();
    if (key === routeKey || !litCount()) return;
    routeKey = key;
    var hadBoat = keepPlace && route;
    if (hadBoat) offset.copy(p);
    route = makeRoute();
    var best = 0, dist = Infinity;
    if (hadBoat) for (var i = 0; i < 64; i++) {
      route.getPointAt(i / 64, tan);
      var d = tan.distanceToSquared(p);
      if (d < dist) { dist = d; best = i / 64; }
    }
    u = best;
    if (hadBoat) offset.sub(route.getPointAt(u, tan)); else offset.set(0, 0, 0);
  }
  function updateBoat(dt, t) {
    if (!route) return;
    if (loop) {
      loop.time = Math.min(LOOP_TIME, loop.time + dt);
      var x = loop.time / LOOP_TIME;
      u = (loop.start + 0.12 * x + 0.88 * x * x * (3 - 2 * x)) % 1; // leaves and rejoins at about drift speed
      if (x === 1) loop = null;
    } else u = (u + DRIFT_SPEED * dt / route.getLength()) % 1;
    appear = Math.min(1, appear + dt / 1.4);
    offset.multiplyScalar(Math.max(0, 1 - dt * 1.2));
    route.getPointAt(u, p); route.getTangentAt(u, tan);
    p.add(offset);
    // Rise over flower heads (tallest about TOP_Y + 1.08) so the keel, at -0.12 with up to -0.105 of bob and tilt, never cuts them
    var wantLift = 0;
    H.flowers.forEach(function (f) {
      var fp = f.root.position, d = Math.hypot(fp.x - p.x, fp.z - p.z);
      if (d < FLOWER_CLEAR) wantLift = Math.max(wantLift, Math.min(1, (FLOWER_CLEAR - d) / 0.25));
    });
    lift += (wantLift * (1.08 + 0.225 - HOVER_Y) - lift) * Math.min(1, dt * (loop ? 14 : 4));
    boat.position.copy(p); boat.position.y += lift + Math.sin(t * 1.3) * 0.055 + Math.sin(t * 0.7) * 0.03;
    // Shortest way round, so it swings gently instead of spinning
    var want = Math.atan2(-tan.z, tan.x), turn = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
    heading += turn * Math.min(1, dt * 2.5);
    boat.rotation.y = heading;
    body.rotation.x = Math.sin(t * 1.1) * 0.07; body.rotation.z = Math.sin(t * 0.8 + 1) * 0.05;
    var e = appear * appear * (3 - 2 * appear); boat.scale.set(e, e, e);
    puffs.forEach(function (s, i) {
      var size = (i === 2 ? 1.05 : 0.76) + Math.sin(t * 0.9 + i * 2) * 0.08;
      s.scale.set(size, size * 0.62, 1);
    });
    wake -= dt;
    if (wake <= 0 && e > 0.5) {
      wake = loop ? 0.07 : 0.3;
      boat.getWorldPosition(wp);
      H.emitSpark(wp.x, wp.y - 0.05, wp.z, 0, 0.06, 0, loop ? 1 : 1.4, 0.07, cream);
    }
  }

  /* ---------------------------- Journal ---------------------------- */
  function remember(id) {
    if (S.memories.indexOf(id) >= 0) return false;
    S.memories.push(id); return true;
  }
  // Old saves have the catches and lamps but none of these fields, so they are worked out from what is there
  function reconcile() {
    var before = JSON.stringify([S.stars, S.memories]), total = 0;
    S.memories = S.memories.filter(function (id, i, list) { return Object.prototype.hasOwnProperty.call(MEMORY, id) && list.indexOf(id) === i; });
    S.lamps.forEach(function (on, i) { if (on) remember('lamp' + i); });
    if (allLit()) remember('voyage');
    TYPES.forEach(function (sp) { total += S.caught[sp.id] || 0; if (S.caught[sp.id]) remember(sp.id); });
    S.stars = Math.max(S.stars, Math.min(STAR_CAP, total));
    return before !== JSON.stringify([S.stars, S.memories]);
  }
  function journal() {
    var html = '<section class="jr-row vg-log"><h3>夜航记事</h3><p>' + (S.stars ? '天上多了 ' + S.stars + ' 颗星' + (S.stars >= STAR_CAP ? '，夜空已经满满当当了' : '，都是你接住的光') : '接住一只星萤，天上就多一颗星') + (S.joys ? ' · 灯心欢喜 ' + S.joys + ' 次' : '') + '</p><div class="vg-counts">';
    TYPES.forEach(function (sp) {
      var n = S.caught[sp.id] || 0;
      html += '<div class="vg-count' + (n ? '' : ' locked') + '"><i style="background:' + hex(sp.color) + '"></i>' + (n ? sp.name + '<b>' + n + '</b>' : '尚未遇见') + '</div>';
    });
    html += '</div>';
    var lines = S.memories.filter(function (id) { return MEMORY[id]; });
    html += lines.length ? '<ul class="vg-memories"><li>' + lines.map(function (id) { return MEMORY[id]; }).join('</li><li>') + '</li></ul>' : '<p class="jr-note">这里还是空白的。第一只星萤，会写下第一句话。</p>';
    return html + '</section>';
  }
  function addUI() {
    var st = document.createElement('style');
    st.textContent = [
      '#vgWish{font-size:12px;line-height:1.5;color:#e0d9e8;margin-bottom:6px}',
      '#vgWish[hidden]{display:none}',
      '#starLampButtons button.current{outline:2px solid var(--ink);outline-offset:2px}',
      '#vgWish i,.vg-dots i,.vg-count i{display:inline-block;width:8px;height:8px;border-radius:50%;box-shadow:0 0 5px currentColor}',
      '#vgWish i{margin:0 2px 0 4px}',
      '.vg-dots{display:flex;justify-content:center;gap:4px;margin-top:3px;pointer-events:none}',
      '.vg-counts{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 12px;font-size:13px;color:#e0d9e8}',
      '.vg-count{display:flex;align-items:center;gap:6px}.vg-count b{margin-left:auto;font-weight:500;color:#ffe2a4}.vg-count.locked{opacity:.55}',
      '.vg-memories{margin:12px 0 0;padding:0;list-style:none;font-size:13px;line-height:1.7;color:#d1ccdd}',
      '.vg-memories li{padding:5px 0;border-top:1px solid #ffffff12}'
    ].join('\n');
    document.body.appendChild(st);
    var row = document.createElement('div'); row.id = 'vgWish';
    var buttons = document.getElementById('starLampButtons');
    buttons.parentNode.insertBefore(row, buttons);
  }

  window.__voyage = {
    // journey: { progress, types, wisps, lamps, save(), canPlay() }
    init: function (hooks, journey) {
      H = hooks; T = hooks.THREE; J = journey; S = journey.progress; TYPES = journey.types;
      offset = new T.Vector3(); p = new T.Vector3(); tan = new T.Vector3(); wp = new T.Vector3(); tint = new T.Color(); cream = new T.Color(0xfff0d0);
      addUI(); buildSky(); buildBoat();
      J.lamps.forEach(function (l, i) {
        var sign = makeWishSign(i); l.g.add(sign);
        dots.push({ sign: sign, pulse: 0 });
      });
      if (reconcile()) J.save();
      shown = S.stars;
      balance(); tintWisps(0, true);
      return this;
    },
    // After the species sound and spark, which read w.type. Returns true when the next lamp was waiting for it.
    onCatch: function (w, pos) {
      var type = w.type, next = nextLamp(), wish = next >= 0 && WISHES[next].indexOf(type) >= 0;
      remember(TYPES[type].id);
      if (S.stars < STAR_CAP) { S.stars++; launchStar(pos, TYPES[type].color); }
      if (wish) {
        S.joys = Math.min(99999, S.joys + 1);
        tint.setHex(TYPES[type].color);
        emitRing(pos, tint, 22, 1.05, 0.2);
        harmony(litCount());
        landings.push({ time: LAND_TIME, lamp: next, hex: TYPES[type].color });
      }
      w.type = deal(w);
      balance();
      return wish;
    },
    onLamp: function (index) {
      var first = !route;
      remember('lamp' + index);
      setRoute(true);
      if (first) { appear = 0; heading = 0; announce = 3; boat.visible = active; }
      if (allLit()) {
        remember('voyage');
        loop = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { time: 0, start: u };
      }
      balance();
    },
    onLevel: function (isActive) {
      active = isActive; loop = null; landings = []; announce = 0;
      sky.visible = flightGroup.visible = active;
      flights.forEach(function (f) { f.on = false; f.sprite.visible = false; });
      shown = S.stars; skyUni.uFlash.value = 0; skyGeo.setDrawRange(0, shown);
      if (active) { setRoute(false); if (route) { appear = 1; offset.set(0, 0, 0); } tintWisps(0, true); }
      boat.visible = active && !!route;
    },
    update: function (dt, t) {
      if (!active) return;
      clock = t;
      tintWisps(dt, false);
      updateStars(dt, t);
      updateBoat(dt, t);
      for (var i = landings.length - 1; i >= 0; i--) {
        landings[i].time -= dt;
        if (landings[i].time > 0) continue;
        J.lamps[landings[i].lamp].core.getWorldPosition(wp);
        tint.setHex(landings[i].hex);
        emitRing(wp, tint, 12, 0.6, 0.12);
        dots[landings[i].lamp].pulse = 1;
        landings.splice(i, 1);
      }
      dots.forEach(function (d) {
        d.pulse = Math.max(0, d.pulse - dt * 1.5);
        var s = 1 + d.pulse * 0.5; d.sign.scale.set(0.5 * s, 0.25 * s, 1);
      });
      if (announce > 0) {
        announce -= dt;
        if (announce <= 0) {
          if (J.canPlay() && !(window.GardenJourney && window.GardenJourney.feedbackBusy())) H.toast('一只小纸船，从云里漂了出来', 2800);
          else announce = 0.1; // Wait for action feedback and dialogs; onLevel cancels a pending announcement.
        }
      }
    },
    renderHud: renderHud,
    accepts: accepts,
    wishHint: wishHint,
    onMismatch: function (w, pos) {
      tint.setHex(TYPES[w.type].color); emitRing(pos, tint, 8, 0.35, 0.11);
      var next = nextLamp(); if (next >= 0) dots[next].pulse = 0.7;
    },
    journal: journal,
    lampOf: function (type) { for (var i = 0; i < 3; i++) if (WISHES[i].indexOf(type) >= 0) return i; return type % 3; },
    wishes: WISHES,
    // Read-only inspection for regression tests
    state: function () {
      return { stars: S.stars, shown: shown, boat: boat.visible, looping: !!loop, u: u, appear: appear, route: route ? route.points.length : 0, skyVisible: sky.visible, flights: flights.filter(function (f) { return f.on; }).length,
        pos: boat.position.toArray(), clock: clock, currentLamp: nextLamp(), preferred: nextLamp() < 0 ? [] : WISHES[nextLamp()].slice() };
    },
    // Where a star seat lands on screen, to check they stay in view
    starScreen: function (i) {
      var v = new T.Vector3().fromBufferAttribute(skyGeo.attributes.position, i); sky.updateMatrixWorld(); sky.localToWorld(v); v.project(H.camera);
      return { x: v.x, y: v.y };
    },
    routeSample: function () { var out = [], v = new T.Vector3(); for (var i = 0; i < 200; i++) { route.getPointAt(i / 200, v); out.push([v.x, v.z]); } return out; }
  };
})(window, document);

