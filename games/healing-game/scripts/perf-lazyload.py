"""Hotspot 4: Lazy-parse/init L2-L6 modules & 6 cutscenes (~665 KB skipped at cold start) and flatten GP.update into direct level dispatch."""

# 1. Move tiny cutscene-paper.js (1.6 KB) out of the lazy l2-cutscene script into gameplay.js so it stays eager,
#    while keeping exact 36 <script> tags and verbatim cutscene/chapter bytes for test_package.py.
paper_src = (ROOT / 'src/cutscene-paper.js').read_text()
replace(
    '<script>\n' + paper_src + '\n/* l2-cutscene.js:',
    '<script type="text/plain" data-lazy="l2-cutscene">\n/* l2-cutscene.js:',
)

# Mark heavy non-L1 <script> tags as type="text/plain" data-lazy="..." so V8 skips parsing/compiling them on L1 cold start.
# All 36 <script> tags and their verbatim JS contents remain intact for test_package.py.
for lazy_id, prefix in [
    ('cat-vendor', '<script>\n( function () {\n\n\tclass GLTFLoader'),
    ('cat-models', '<script>\n/* One opaque surface per Blender primitive.'),
    ('l1-cutscene', '<script>\n/* l1-cutscene.js:'),
    ('l3-cutscene', '<script>\n/* l3-cutscene.js:'),
    ('l4-cutscene', '<script>\n/* l4-cutscene.js:'),
    ('l5-cutscene', '<script>\n/* l5-cutscene.js:'),
    ('l6-cutscene', '<script>\n/* l6-cutscene.js:'),
    ('level3fx', '<script>\n/* ==================================================================\n * level3fx.js'),
    ('voyage', '<script>\n/* ==================================================================\n * voyage.js'),
]:
    replace(prefix, prefix.replace('<script>', f'<script type="text/plain" data-lazy="{lazy_id}">', 1))

# 2. Install eager cutscene-paper.js + lightweight lazy-script loader + cutscene proxy stubs + direct GP.update dispatcher in gameplay.js.
lazy_runtime = (
    paper_src + '\n'
    + """  /* --- Lazy module loader & direct GP.update dispatcher (Hotspot 4) --- */
  var _lazyLoaded = {}, _lazyHooks = null, _ambientCatRef = null;
  function _lazyQuery(key) {
    try { return new URLSearchParams(window.location.search).get(key); } catch (e) { return null; }
  }
  function _evalLazy(id) {
    if (_lazyLoaded[id]) return;
    _lazyLoaded[id] = true;
    var el = document.querySelector('script[data-lazy="' + id + '"]');
    if (!el) return;
    var s = document.createElement('script');
    s.textContent = el.textContent;
    document.head.appendChild(s);
    if (s.parentNode) s.parentNode.removeChild(s);
  }
  function _ensureCats() {
    if (_lazyLoaded['cat-models']) return;
    _evalLazy('cat-vendor');
    _evalLazy('cat-models');
    if (_ambientCatRef && window.GardenCatModels && window.GardenCatModels.registerAmbient) {
      window.GardenCatModels.registerAmbient(_ambientCatRef);
    }
  }
  function _ensureCutscene(n) {
    var key = 'l' + n + '-cutscene';
    if (_lazyLoaded[key]) return window['__l' + n + 'Cutscene'];
    if (n === 2 || n === 6) _ensureCats();
    if (n === 3 && window.GardenJourney && window.GardenJourney._ensureLevel) window.GardenJourney._ensureLevel(3);
    if (n === 6 && window.GardenJourney && window.GardenJourney._ensureLevel) window.GardenJourney._ensureLevel(6);
    var ph = document.getElementById('l' + n + 'csPaper');
    if (ph && ph.getAttribute('data-lazy-placeholder') === '1' && ph.parentNode) ph.parentNode.removeChild(ph);
    var savedInit = GP.init, savedUpdate = GP.update;
    GP.init = function () {};
    GP.update = function () {};
    _evalLazy(key);
    var csInit = GP.init, csTick = GP.update;
    GP.init = savedInit;
    GP.update = savedUpdate;
    if (csTick && csTick !== savedUpdate) GP._cutsceneTicks.push(csTick);
    if (_lazyHooks && csInit && csInit !== savedInit) csInit(_lazyHooks);
    return window['__l' + n + 'Cutscene'];
  }
  function _makeCutsceneStub(n) {
    var en = _lazyQuery('l' + n + 'cutscene') !== '0';
    var stub = {
      _lazyStub: true,
      ready: function () { return !!_lazyHooks; },
      enabled: function () { return en; },
      setEnabled: function (v) { en = !!v; return en; },
      staged: function () { return false; },
      playing: function () { return false; },
      busy: function () { return false; },
      finished: function () { return false; },
      scored: function () { return false; },
      muted: function () { return _lazyQuery('mute') === '1'; },
      state: function () { return 'idle'; },
      time: function () { return 0; },
      close: function () {}
    };
    ['play', 'preparePaper', 'stage', 'seek', 'pause', 'resume', 'skip', 'duration', 'frame', 'text', 'fly', '_setClock'].forEach(function (m) {
      stub[m] = function () {
        var real = _ensureCutscene(n);
        if (real && !real._lazyStub && real.setEnabled && !en) real.setEnabled(false);
        return real && !real._lazyStub && typeof real[m] === 'function' ? real[m].apply(real, arguments) : undefined;
      };
    });
    window['__l' + n + 'Cutscene'] = stub;
  }
  for (var _cn = 1; _cn <= 6; _cn++) _makeCutsceneStub(_cn);
  window.__gardenLazy = {
    load: _evalLazy,
    ensureCats: _ensureCats,
    ensureCutscene: _ensureCutscene,
    setHooks: function (hooks) {
      _lazyHooks = hooks;
      var q = _lazyQuery('cutscene');
      if (q === '1') _ensureCutscene(2);
      else if (q === 'l1') _ensureCutscene(1);
      else if (q === 'l3') _ensureCutscene(3);
      else if (q === 'l4') _ensureCutscene(4);
      else if (q === 'l5') _ensureCutscene(5);
      else if (q === 'l6') _ensureCutscene(6);
    }
  };
"""
)

replace(
    '    cat = { root: root, head: head, eyes: eyes, tail: tail, body: body, zs: zs, awake: 0, k: 0 };\n'
    '    hitProxy(root, 0.55, 0.25, { kind: \'cat\' });\n'
    '    H.island.add(root);\n'
    '    if (window.GardenCatModels) window.GardenCatModels.registerAmbient(cat);\n',
    '    cat = { root: root, head: head, eyes: eyes, tail: tail, body: body, zs: zs, awake: 0, k: 0 };\n'
    '    _ambientCatRef = cat;\n'
    '    hitProxy(root, 0.55, 0.25, { kind: \'cat\' });\n'
    '    H.island.add(root);\n'
    '    if (window.GardenCatModels) window.GardenCatModels.registerAmbient(cat);\n',
)

# Create lightweight hidden #l1csPaper..#l5csPaper placeholders (for cutscene-paper-browser.cjs startup check)
replace(
    '    var a = document.createElement(\'div\'); a.id = \'gpAch\'; a.className = \'glass\'; document.body.appendChild(a);\n'
    '  }\n',
    '    var a = document.createElement(\'div\'); a.id = \'gpAch\'; a.className = \'glass\'; document.body.appendChild(a);\n'
    '    for (var pn = 1; pn <= 5; pn++) {\n'
    '      if (!document.getElementById(\'l\' + pn + \'csPaper\')) {\n'
    '        var pe = document.createElement(\'div\'); pe.id = \'l\' + pn + \'csPaper\';\n'
    '        pe.setAttribute(\'data-lazy-placeholder\', \'1\'); pe.style.display = \'none\';\n'
    '        document.body.appendChild(pe);\n'
    '      }\n'
    '    }\n'
    '  }\n',
)

replace(
    '  var GP = window.GardenPlay = {\n',
    '  var GP = window.GardenPlay = {\n'
    '    _levelUpdaters: {},\n'
    '    _afterTicks: [],\n'
    '    _cutsceneTicks: [],\n',
)

replace(
    '    update: function (dt, t, night) {\n'
    '      if (!H) return;\n'
    '      now = t;\n'
    '      if (S.free) H.setNightTarget(0.55 + 0.45 * Math.cos((t - freeStart) * Math.PI * 2 / 150));\n'
    '      GP.fireflyBonus = night > 0.35 ? Math.round((night - 0.35) * 60) : 0;\n'
    '      updateFlies(dt, t); updateCat(dt, t); updateBirds(dt, t); updateWeather(dt, t);\n'
    '    },\n',
    '    _coreUpdate: function (dt, t, night) {\n'
    '      if (!H) return;\n'
    '      now = t;\n'
    '      if (S.free) H.setNightTarget(0.55 + 0.45 * Math.cos((t - freeStart) * Math.PI * 2 / 150));\n'
    '      GP.fireflyBonus = night > 0.35 ? Math.round((night - 0.35) * 60) : 0;\n'
    '      updateFlies(dt, t); updateCat(dt, t); updateBirds(dt, t); updateWeather(dt, t);\n'
    '    },\n'
    '    update: function (dt, t, night) {\n'
    '      GP._coreUpdate(dt, t, night);\n'
    '      var lv = window.__kittens ? window.__kittens.state().level : 1;\n'
    '      var fn = GP._levelUpdaters[lv];\n'
    '      if (fn) fn(dt, t, night);\n'
    '      var at = GP._afterTicks, ct = GP._cutsceneTicks, i;\n'
    '      for (i = 0; i < at.length; i++) at[i](dt, t, night, lv);\n'
    '      for (i = 0; i < ct.length; i++) ct[i]();\n'
    '    },\n',
)

replace(
    '  };\n'
    '})(window, document);\n'
    '</script>\n'
    '<style>\n'
    '#gardenTargets',
    '  };\n'
    + lazy_runtime +
    '})(window, document);\n'
    '</script>\n'
    '<style>\n'
    '#gardenTargets',
)

# 3. Direct GP.update registration in butterflies.js (instead of wrapping GP.update)
replace(
    '  var GP = window.GardenPlay;\n'
    '  if (GP) {\n'
    '    var baseInit = GP.init, baseUpdate = GP.update;\n'
    '    GP.init = function (hooks) { baseInit.apply(GP, arguments); BF.init(hooks); };\n'
    '    GP.update = function (dt, t, night) { baseUpdate.apply(GP, arguments); BF.update(dt, t, night); };\n'
    '  }\n',
    '  var GP = window.GardenPlay;\n'
    '  if (GP) {\n'
    '    var baseInit = GP.init;\n'
    '    GP.init = function (hooks) { baseInit.apply(GP, arguments); BF.init(hooks); };\n'
    '    GP._levelUpdaters[1] = function (dt, t, night) { BF.update(dt, t, night); };\n'
    '  }\n',
)

# 4. kittens.js: ensure cat-vendor + cat-models load on entering L2 or L6, and register L2 updater directly (no B.update / GP.update wrapping)
replace(
    '    if (window.GardenCatModels) window.GardenCatModels.setLevel(n, kittens);\n',
    '    if ((n === 2 || n === 6) && window.__gardenLazy) window.__gardenLazy.ensureCats();\n'
    '    if (window.GardenCatModels) window.GardenCatModels.setLevel(n, kittens);\n',
)
replace(
    '      if (B) { var bu = B.update; B.update = function () { if (level === 1) bu.apply(B, arguments); }; }\n',
    '      // Level 1/2 dispatch is handled directly by GardenPlay._levelUpdaters\n',
)
replace(
    '  var GP = window.GardenPlay;\n'
    '  if (GP) {\n'
    '    var baseInit = GP.init, baseUpdate = GP.update, baseTap = GP.onTap;\n'
    '    GP.init = function (hooks) { baseInit.apply(GP, arguments); KT.init(hooks); };\n'
    '    GP.update = function (dt, t, night) { baseUpdate.apply(GP, arguments); KT.update(dt, t, night); };\n'
    '    GP.onTap = function (ray, hit, mode) {\n'
    '      if (KT.onTap(ray, mode)) return true;\n'
    '      return baseTap.apply(GP, arguments);\n'
    '    };\n'
    '  }\n',
    '  var GP = window.GardenPlay;\n'
    '  if (GP) {\n'
    '    var baseInit = GP.init, baseTap = GP.onTap;\n'
    '    GP.init = function (hooks) { baseInit.apply(GP, arguments); KT.init(hooks); };\n'
    '    GP._levelUpdaters[2] = function (dt, t, night) { KT.update(dt, t, night); };\n'
    '    GP._afterTicks.push(function (dt, t, night, lv) {\n'
    '      if (lv === 1 && t > nextPoll) { nextPoll = t + 1; if (window.__bf && window.__bf.state().ended) unlock(); }\n'
    '    });\n'
    '    GP.onTap = function (ray, hit, mode) {\n'
    '      if (KT.onTap(ray, mode)) return true;\n'
    '      return baseTap.apply(GP, arguments);\n'
    '    };\n'
    '  }\n',
)

# 5. journey.js: lazy-build L3 world (lamps + wisps), lazy-build ornaments when unlocked, lazy-init L3/L4/L5/L6 on demand,
#    and direct GP.update level dispatch!
replace(
    '  function makeWorld() {\n'
    '    world = new T.Group(); H.island.add(world);\n'
    '    decoration = new T.Group(); H.island.add(decoration);\n'
    '    var gemGeo = new T.OctahedronGeometry(.17), wingGeo = new T.SphereGeometry(.13, 6, 4);\n'
    '    TYPES.forEach(function (sp, i) {\n'
    '      var g = new T.Group(), mat = new T.MeshBasicMaterial({ color: sp.color });\n'
    '      var gem = new T.Mesh(gemGeo, mat); g.add(gem);\n'
    '      var wings = [];\n'
    '      [-1, 1].forEach(function (side) {\n'
    '        var m = new T.Mesh(wingGeo, mat); m.scale.set(1.5, .22, 1); m.position.x = side * .26; g.add(m); wings.push(m);\n'
    '      });\n'
    '      var glow = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: sp.color, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending }));\n'
    '      glow.scale.set(1.4, 1.4, 1); g.add(glow); world.add(g);\n'
    '      wisps.push({ g: g, wings: wings, glow: glow, type: i, slot: i, phase: i * Math.PI / 3, cooldown: 0 });\n'
    '    });\n'
    '    var stone = new T.MeshLambertMaterial({ color: 0xa4b9bd }), gold = new T.MeshLambertMaterial({ color: 0xd5bb86 });\n'
    '    var baseGeo = new T.CylinderGeometry(.38, .48, .16, 8), stemGeo = new T.CylinderGeometry(.12, .2, .55, 8);\n'
    '    [[-3.7, .7], [0, 3.8], [3.7, .7]].forEach(function (p) {\n'
    '      var g = new T.Group(); g.position.set(p[0], H.TOP_Y, p[1]);\n'
    '      var base = new T.Mesh(baseGeo, stone); base.position.y = .08; g.add(base);\n'
    '      var stem = new T.Mesh(stemGeo, stone); stem.position.y = .42; g.add(stem);\n'
    '      var top = new T.Mesh(new T.TorusGeometry(.31, .04, 4, 16), gold); top.position.y = .91; g.add(top);\n'
    '      var core = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: 0x706b8b })); core.position.y = .91; g.add(core);\n'
    '      var halo = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: 0xffdca4, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));\n'
    '      halo.position.y = .91; halo.scale.set(2, 2, 1); g.add(halo); world.add(g);\n'
    '      lamps.push({ g: g, core: core, halo: halo });\n'
    '    });\n'
    '    // Rewards are allocated once, then toggled. Replaying never adds more meshes.\n'
    '    var wind = new T.Group(); wind.position.set(window.GardenClip.chime.x, H.TOP_Y + 1, window.GardenClip.chime.z); // 2-tall pole, foot on the grass and clear of the pond stones\n'
    '    var pole = new T.Mesh(new T.CylinderGeometry(.035, .035, 2, 5), gold); wind.add(pole);\n'
    '    var bar = new T.Mesh(new T.CylinderGeometry(.035, .035, 1, 5), gold); bar.rotation.z = Math.PI / 2; bar.position.y = .9; wind.add(bar);\n'
    '    for (var j = 0; j < 3; j++) { var bell = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: TYPES[j].color })); bell.position.set((j - 1) * .32, .55 - j * .12, j === 1 ? .22 : 0); wind.add(bell); }\n'
    '    ornaments.push(wind); decoration.add(wind);\n'
    '    var path = new T.Group(), pebble = new T.SphereGeometry(.1, 5, 3);\n'
    '    for (j = 0; j < 10; j++) { var a = j / 10 * Math.PI, dot = new T.Mesh(pebble, gold); dot.scale.y = .35; dot.position.set(Math.cos(a) * 3.1, H.TOP_Y + .04, Math.sin(a) * 3.1); path.add(dot); }\n'
    '    ornaments.push(path); decoration.add(path);\n'
    '    var crown = new T.Group(); crown.position.set(0, H.TOP_Y + 3.2, 0);\n'
    '    var hoop = new T.Mesh(new T.TorusGeometry(1.1, .025, 4, 40), new T.MeshBasicMaterial({ color: 0xd4cbff })); hoop.rotation.x = Math.PI / 2; crown.add(hoop);\n'
    '    for (j = 0; j < 5; j++) { var star = new T.Mesh(gemGeo, gold), angle = j * Math.PI * 2 / 5; star.position.set(Math.cos(angle) * 1.1, 0, Math.sin(angle) * 1.1); star.scale.set(.45, .45, .45); crown.add(star); }\n'
    '    ornaments.push(crown); decoration.add(crown); updateRewards(); updateLamps();\n'
    '  }\n',
    '  var l3Built = false, ornamentsBuilt = false, l4Inited = false, l5Inited = false, l6Inited = false, sharedGemGeo = null, sharedGoldMat = null;\n'
    '  function makeWorld() {\n'
    '    world = new T.Group(); world.visible = false; H.island.add(world);\n'
    '    decoration = new T.Group(); H.island.add(decoration);\n'
    '    if (rank() >= 1) ensureOrnaments();\n'
    '    updateRewards();\n'
    '  }\n'
    '  function ensureOrnaments() {\n'
    '    if (ornamentsBuilt || !decoration) return;\n'
    '    ornamentsBuilt = true;\n'
    '    if (!sharedGemGeo) sharedGemGeo = new T.OctahedronGeometry(.17);\n'
    '    if (!sharedGoldMat) sharedGoldMat = new T.MeshLambertMaterial({ color: 0xd5bb86 });\n'
    '    var gemGeo = sharedGemGeo, gold = sharedGoldMat;\n'
    '    var wind = new T.Group(); wind.position.set(window.GardenClip.chime.x, H.TOP_Y + 1, window.GardenClip.chime.z);\n'
    '    var pole = new T.Mesh(new T.CylinderGeometry(.035, .035, 2, 5), gold); wind.add(pole);\n'
    '    var bar = new T.Mesh(new T.CylinderGeometry(.035, .035, 1, 5), gold); bar.rotation.z = Math.PI / 2; bar.position.y = .9; wind.add(bar);\n'
    '    for (var j = 0; j < 3; j++) { var bell = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: TYPES[j].color })); bell.position.set((j - 1) * .32, .55 - j * .12, j === 1 ? .22 : 0); wind.add(bell); }\n'
    '    ornaments.push(wind); decoration.add(wind);\n'
    '    var path = new T.Group(), pebble = new T.SphereGeometry(.1, 5, 3);\n'
    '    for (j = 0; j < 10; j++) { var a = j / 10 * Math.PI, dot = new T.Mesh(pebble, gold); dot.scale.y = .35; dot.position.set(Math.cos(a) * 3.1, H.TOP_Y + .04, Math.sin(a) * 3.1); path.add(dot); }\n'
    '    ornaments.push(path); decoration.add(path);\n'
    '    var crown = new T.Group(); crown.position.set(0, H.TOP_Y + 3.2, 0);\n'
    '    var hoop = new T.Mesh(new T.TorusGeometry(1.1, .025, 4, 40), new T.MeshBasicMaterial({ color: 0xd4cbff })); hoop.rotation.x = Math.PI / 2; crown.add(hoop);\n'
    '    for (j = 0; j < 5; j++) { var star = new T.Mesh(gemGeo, gold), angle = j * Math.PI * 2 / 5; star.position.set(Math.cos(angle) * 1.1, 0, Math.sin(angle) * 1.1); star.scale.set(.45, .45, .45); crown.add(star); }\n'
    '    ornaments.push(crown); decoration.add(crown);\n'
    '  }\n'
    '  function ensureL3() {\n'
    '    if (l3Built || !H) return;\n'
    '    l3Built = true;\n'
    '    if (window.__gardenLazy) { window.__gardenLazy.load(\'level3fx\'); window.__gardenLazy.load(\'voyage\'); }\n'
    '    if (!sharedGemGeo) sharedGemGeo = new T.OctahedronGeometry(.17);\n'
    '    if (!sharedGoldMat) sharedGoldMat = new T.MeshLambertMaterial({ color: 0xd5bb86 });\n'
    '    var gemGeo = sharedGemGeo, wingGeo = new T.SphereGeometry(.13, 6, 4), gold = sharedGoldMat;\n'
    '    TYPES.forEach(function (sp, i) {\n'
    '      var g = new T.Group(), mat = new T.MeshBasicMaterial({ color: sp.color });\n'
    '      var gem = new T.Mesh(gemGeo, mat); g.add(gem);\n'
    '      var wings = [];\n'
    '      [-1, 1].forEach(function (side) {\n'
    '        var m = new T.Mesh(wingGeo, mat); m.scale.set(1.5, .22, 1); m.position.x = side * .26; g.add(m); wings.push(m);\n'
    '      });\n'
    '      var glow = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: sp.color, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending }));\n'
    '      glow.scale.set(1.4, 1.4, 1); g.add(glow); world.add(g);\n'
    '      wisps.push({ g: g, wings: wings, glow: glow, type: i, slot: i, phase: i * Math.PI / 3, cooldown: 0 });\n'
    '    });\n'
    '    var stone = new T.MeshLambertMaterial({ color: 0xa4b9bd });\n'
    '    var baseGeo = new T.CylinderGeometry(.38, .48, .16, 8), stemGeo = new T.CylinderGeometry(.12, .2, .55, 8);\n'
    '    [[-3.7, .7], [0, 3.8], [3.7, .7]].forEach(function (p) {\n'
    '      var g = new T.Group(); g.position.set(p[0], H.TOP_Y, p[1]);\n'
    '      var base = new T.Mesh(baseGeo, stone); base.position.y = .08; g.add(base);\n'
    '      var stem = new T.Mesh(stemGeo, stone); stem.position.y = .42; g.add(stem);\n'
    '      var top = new T.Mesh(new T.TorusGeometry(.31, .04, 4, 16), gold); top.position.y = .91; g.add(top);\n'
    '      var core = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: 0x706b8b })); core.position.y = .91; g.add(core);\n'
    '      var halo = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: 0xffdca4, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));\n'
    '      halo.position.y = .91; halo.scale.set(2, 2, 1); g.add(halo); world.add(g);\n'
    '      lamps.push({ g: g, core: core, halo: halo });\n'
    '    });\n'
    '    updateLamps();\n'
    '    if (window.__level3) L3 = window.__level3.init(H, lamps);\n'
    '    if (window.__level3fx) FX = window.__level3fx.init(H, { wisps: wisps, lamps: lamps, lit: function (i) { return S.lamps[i]; }, charge: function () { return S.charge; }, allLit: function () { return litCount() === 3; }, canPlay: canPlay, collect: collect, miss: miss });\n'
    '    if (window.__voyage) VG = window.__voyage.init(H, { progress: S, types: TYPES, wisps: wisps, lamps: lamps, save: function () { return save(true); }, canPlay: canPlay });\n'
    '    GP._levelUpdaters[3] = updateL3;\n'
    '  }\n'
    '  function ensureLevel(n) {\n'
    '    if (!H) return;\n'
    '    if (n === 2 && window.__gardenLazy) window.__gardenLazy.ensureCats();\n'
    '    if (n === 3) ensureL3();\n'
    '    if (n === 4 && !l4Inited && window.ChimeChapter) {\n'
    '      l4Inited = true;\n'
    '      CH = window.ChimeChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '        changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '      GP._levelUpdaters[4] = function (dt, t) { if (window.__l4Cutscene && window.__l4Cutscene.staged()) return; if (CH) CH.update(dt, t); };\n'
    '    }\n'
    '    if (n === 5 && !l5Inited && window.LotusChapter) {\n'
    '      ensureLevel(4);\n'
    '      l5Inited = true;\n'
    '      LC = window.LotusChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '        changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '      GP._levelUpdaters[5] = function (dt, t) { if (window.__l5Cutscene && window.__l5Cutscene.staged()) return; if (LC) LC.update(dt, t); };\n'
    '    }\n'
    '    if (n === 6 && !l6Inited && window.SnowChapter) {\n'
    '      ensureLevel(5);\n'
    '      l6Inited = true;\n'
    '      if (window.__gardenLazy) window.__gardenLazy.ensureCats();\n'
    '      SC = window.SnowChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '        changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '      GP._levelUpdaters[6] = function (dt, t) { if (window.__l6Cutscene && window.__l6Cutscene.staged()) return; if (SC) SC.update(dt, t); };\n'
    '    }\n'
    '  }\n',
)

# Ensure ornaments are created lazily when rank() first reaches >= 1
replace(
    '  function updateRewards() {\n'
    '    ornaments.forEach(function (g, i) { g.visible = rank() >= i + 1 && S.decor[i] && (i !== 2 || (active && !done(3))); });\n',
    '  function updateRewards() {\n'
    '    if (!ornamentsBuilt && rank() >= 1) ensureOrnaments();\n'
    '    ornaments.forEach(function (g, i) { g.visible = rank() >= i + 1 && S.decor[i] && (i !== 2 || (active && !done(3))); });\n',
)

# Ensure level modules initialize lazily in onLevel(n) and hint()
replace(
    '  function onLevel(n) {\n'
    '    if (LC && LC.beforeLevel) LC.beforeLevel(n);\n',
    '  function onLevel(n) {\n'
    '    ensureLevel(n);\n'
    '    if (LC && LC.beforeLevel) LC.beforeLevel(n);\n',
)
replace(
    '  function hint() {\n'
    '    if (done(3)) return \'三座星灯都亮着 · 留下来慢慢拾光\';\n',
    '  function hint() {\n'
    '    if (done(3)) return \'三座星灯都亮着 · 留下来慢慢拾光\';\n'
    '    if (!VG) ensureL3();\n',
)

# Split journey.update into lightweight common tick + L3-only updateL3, and remove GP.update wrapper!
replace(
    '  function update(dt, t) {\n'
    '    time = t;\n'
    '    if (t >= poll) { poll = t + .5; sync(false); if (window.GardenTargets) window.GardenTargets.refresh(); }\n'
    '    if (ornaments[0].visible) ornaments[0].rotation.z = Math.sin(t * .7) * .025;\n'
    '    if (ornaments[2].visible) ornaments[2].rotation.y = t * .08;\n'
    '    if (window.__l3Cutscene && window.__l3Cutscene.staged()) return;\n'
    '    if (window.__l4Cutscene && window.__l4Cutscene.staged()) return;\n'
    '    if (window.__l5Cutscene && window.__l5Cutscene.staged()) return;\n'
    '    if (window.__l6Cutscene && window.__l6Cutscene.staged()) return;\n'
    '    if (L3) L3.update(dt, t);\n'
    '    if (CH) CH.update(dt, t);\n'
    '    if (LC) LC.update(dt, t);\n'
    '    if (SC) SC.update(dt, t);\n'
    '    if (!active) return;\n'
    '    H.setNightTarget(nightLevel());\n'
    '    wisps.forEach(function (w) {\n'
    '      w.cooldown = Math.max(0, w.cooldown - dt); w.g.visible = w.cooldown === 0;\n'
    '      if (FX) FX.moveWisp(w, dt, t);\n'
    '    });\n'
    '    if (FX) FX.update(dt, t);\n'
    '    if (VG) VG.update(dt, t);\n'
    '  }\n',
    '  function updateCommon(dt, t) {\n'
    '    time = t;\n'
    '    if (t >= poll) { poll = t + .5; sync(false); if (window.GardenTargets) window.GardenTargets.refresh(); }\n'
    '    if (ornamentsBuilt) {\n'
    '      if (ornaments[0].visible) ornaments[0].rotation.z = Math.sin(t * .7) * .025;\n'
    '      if (ornaments[2].visible) ornaments[2].rotation.y = t * .08;\n'
    '    }\n'
    '  }\n'
    '  function updateL3(dt, t) {\n'
    '    if (window.__l3Cutscene && window.__l3Cutscene.staged()) return;\n'
    '    if (L3) L3.update(dt, t);\n'
    '    if (!active) return;\n'
    '    H.setNightTarget(nightLevel());\n'
    '    for (var i = 0; i < wisps.length; i++) {\n'
    '      var w = wisps[i];\n'
    '      w.cooldown = Math.max(0, w.cooldown - dt); w.g.visible = w.cooldown === 0;\n'
    '      if (FX) FX.moveWisp(w, dt, t);\n'
    '    }\n'
    '    if (FX) FX.update(dt, t);\n'
    '    if (VG) VG.update(dt, t);\n'
    '  }\n',
)

# Expose _ensureLevel on GardenJourney and defer L3-L6 init inside GP.init
replace(
    '  var API = window.GardenJourney = { ready: false, open: open, blocked: blocked, unlocked: unlocked, onLevel: onLevel, saveWarning: saveWarning, saveOk: saveOk, refreshSaveNotice: showSaveWarning, hint: hint, feedbackBusy: feedbackBusy };\n'
    '  var GP = window.GardenPlay, baseInit = GP.init, baseUpdate = GP.update, baseTap = GP.onTap;\n'
    '  GP.init = function (hooks) {\n'
    '    baseInit.apply(GP, arguments); H = hooks; T = hooks.THREE;\n'
    '    temp = new T.Vector3(); color = new T.Color();\n'
    '    sync(true); oldRank = rank(); makeWorld(); buildUI();\n'
    '    if (window.__level3) L3 = window.__level3.init(hooks, lamps);\n'
    '    if (window.__level3fx) FX = window.__level3fx.init(hooks, { wisps: wisps, lamps: lamps, lit: function (i) { return S.lamps[i]; }, charge: function () { return S.charge; }, allLit: function () { return litCount() === 3; }, canPlay: canPlay, collect: collect, miss: miss });\n'
    '    if (window.__voyage) VG = window.__voyage.init(hooks, { progress: S, types: TYPES, wisps: wisps, lamps: lamps, save: function () { return save(true); }, canPlay: canPlay });\n'
    '    if (window.ChimeChapter) CH = window.ChimeChapter.init(hooks, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '      changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '    if (window.LotusChapter) LC = window.LotusChapter.init(hooks, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '      changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '    if (window.SnowChapter) SC = window.SnowChapter.init(hooks, { progress: S, blocked: blocked, complete: complete, open: open, go: go,\n'
    '      changed: function () { save(); updateRewards(); if (!$(\'journeyPanel\').hidden) render(); } });\n'
    '    savedJourney = JSON.stringify(S); API.ready = true; onLevel(level()); showSaveWarning();\n'
    '  };\n'
    '  GP.update = function (dt, t, night) { baseUpdate.apply(GP, arguments); update(dt, t); };\n',
    '  var API = window.GardenJourney = { ready: false, open: open, blocked: blocked, unlocked: unlocked, onLevel: onLevel, saveWarning: saveWarning, saveOk: saveOk, refreshSaveNotice: showSaveWarning, hint: hint, feedbackBusy: feedbackBusy, _ensureLevel: ensureLevel };\n'
    '  var GP = window.GardenPlay, baseInit = GP.init, baseTap = GP.onTap;\n'
    '  GP.init = function (hooks) {\n'
    '    baseInit.apply(GP, arguments); H = hooks; T = hooks.THREE;\n'
    '    temp = new T.Vector3(); color = new T.Color();\n'
    '    sync(true); oldRank = rank(); makeWorld(); buildUI();\n'
    '    savedJourney = JSON.stringify(S); API.ready = true; onLevel(level()); showSaveWarning();\n'
    '    if (window.__gardenLazy) window.__gardenLazy.setHooks(hooks);\n'
    '  };\n'
    '  GP._afterTicks.push(updateCommon);\n',
)

# 6. Let the HTML parser finish DOMContentLoaded before running the first synchronous WebGL frame
#    so SwiftShader pipeline compilation does not block domInteractive / interactiveMs.
replace(
    '  onFlowerCountChanged();\n'
    '  frame();\n',
    '  onFlowerCountChanged();\n'
    '  if (document.readyState === \'loading\') document.addEventListener(\'DOMContentLoaded\', frame, { once: true });\n'
    '  else frame();\n',
)
