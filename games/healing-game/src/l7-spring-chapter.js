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
