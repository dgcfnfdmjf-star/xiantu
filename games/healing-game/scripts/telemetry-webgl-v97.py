"""V9.7 working-site telemetry (8 nodes) + WebGL webglcontextlost/restored recovery + fur quality UI.
Applied after l7-chapter-v97.py so the frozen V9.5 release HTML and cutscene_html are untouched."""

# 1. Inject src/telemetry.js and src/webgl-recovery.js right before GardenPlay (gameplay.js)
#    so every chapter, cutscene, holo-card, and renderer init can report immediately.
replace(
    "<script>/* gameplay.js",
    "<script>\n"
    + (ROOT / 'src/telemetry.js').read_text()
    + "\n"
    + (ROOT / 'src/webgl-recovery.js').read_text()
    + "\n</script>\n<script>/* gameplay.js",
)

# 2. Wire WebGL contextlost/contextrestored recovery and boot_ready telemetry in the main WebGL loop.
replace(
    "  var frameId = null;\n"
    "  function frame() {\n"
    "    frameId = null;\n"
    "    if (document.hidden) return;\n"
    "    var dt = Math.min(clock.getDelta(), 0.05);\n"
    "    update(dt);\n"
    "    if (window.__bfSyncBatch) window.__bfSyncBatch();\n"
    "    renderer.render(scene, camera);\n"
    "    frameId = requestAnimationFrame(frame);\n"
    "  }\n"
    "  document.addEventListener('visibilitychange', function () {\n"
    "    if (document.hidden) {\n"
    "      if (frameId !== null) cancelAnimationFrame(frameId);\n"
    "      frameId = null; pointers = {}; pCount = 0;\n"
    "    } else if (frameId === null) { clock.getDelta(); frame(); }\n"
    "  });",
    "  var frameId = null;\n"
    "  function pauseFrameLoop() {\n"
    "    if (frameId !== null) cancelAnimationFrame(frameId);\n"
    "    frameId = null; pointers = {}; pCount = 0;\n"
    "  }\n"
    "  function resumeFrameLoop() {\n"
    "    if (document.hidden || window.__gardenContextLost) return;\n"
    "    if (frameId === null) { clock.getDelta(); frame(); }\n"
    "  }\n"
    "  function frame() {\n"
    "    frameId = null;\n"
    "    if (document.hidden || window.__gardenContextLost) return;\n"
    "    var dt = Math.min(clock.getDelta(), 0.05);\n"
    "    update(dt);\n"
    "    if (window.__bfSyncBatch) window.__bfSyncBatch();\n"
    "    renderer.render(scene, camera);\n"
    "    frameId = requestAnimationFrame(frame);\n"
    "  }\n"
    "  document.addEventListener('visibilitychange', function () {\n"
    "    if (document.hidden) pauseFrameLoop();\n"
    "    else resumeFrameLoop();\n"
    "  });\n"
    "  if (window.GardenWebGLRecovery) {\n"
    "    window.GardenWebGLRecovery.attach(renderer, scene, camera, {\n"
    "      pauseLoop: pauseFrameLoop,\n"
    "      resumeLoop: resumeFrameLoop,\n"
    "      getDpr: function () { return DPR; },\n"
    "      flushSaves: function () { try { window.dispatchEvent(new Event('pagehide')); } catch (e) {} },\n"
    "      toast: toast\n"
    "    });\n"
    "  }\n"
    "  if (window.GardenTelemetry) {\n"
    "    var _furInit = window.GardenCatFur ? (window.GardenCatFur.init(renderer), window.GardenCatFur.state()) : null;\n"
    "    window.GardenTelemetry.track('boot_ready', {\n"
    "      initialLevel: window.__kittens ? window.__kittens.state().level : 1,\n"
    "      furTier: _furInit ? _furInit.tier : 'deferred',\n"
    "      dpr: DPR,\n"
    "      isMobile: IS_MOBILE\n"
    "    });\n"
    "  }",
)

# 3. Node 2: session_start when player taps #start.
replace(
    "    started = true;\n"
    "    $('start').classList.add('hidden');",
    "    started = true;\n"
    "    if (window.GardenTelemetry) {\n"
    "      var _lv0 = window.__kittens ? window.__kittens.state().level : 1;\n"
    "      var _ret = !!(window.__journey && window.__journey.state().progress.completed.length);\n"
    "      window.GardenTelemetry.track('session_start', { level: _lv0, returning: _ret });\n"
    "    }\n"
    "    $('start').classList.add('hidden');",
)

# 4. Node 3 (chapter_enter), Node 5 (chapter_complete), Node 8 (runtime_health: save_warning).
replace(
    "  function saveWarning(source) { failing[source || 'journey'] = true; showSaveWarning(); }",
    "  function saveWarning(source) { failing[source || 'journey'] = true; showSaveWarning(); if (window.GardenTelemetry) window.GardenTelemetry.track('runtime_health', { kind: 'save_warning', source: source || 'journey' }); }",
)
replace(
    "  function complete(n) { if (done(n)) return false; S.completed.push(n); return true; }",
    "  function complete(n) { if (done(n)) return false; S.completed.push(n); if (window.GardenTelemetry) window.GardenTelemetry.track('chapter_complete', { level: n, firstClear: true, completedCount: S.completed.length }); return true; }",
)
replace(
    "    document.body.setAttribute('data-garden-level', n);\n",
    "    document.body.setAttribute('data-garden-level', n);\n"
    "    if (window.GardenTelemetry) window.GardenTelemetry.track('chapter_enter', { level: n });\n",
)

# 5. Node 4 (first_interaction) across chapters L1-L7.
replace(
    "  GP.onTap = function (ray, hit, mode) {\n"
    "    if (LC && level() === 5) { LC.tap(ray); return true; }\n"
    "    if (SC && level() === 6) { SC.tap(ray); return true; }\n"
    "    if (CH && level() === 4 && CH.tap(ray)) return true;\n"
    "    if (tap(ray, mode)) return true;\n"
    "    var used = baseTap.apply(GP, arguments);\n"
    "    if (!used && FX && canPlay() && mode === 'net') { FX.ripple(ray); miss(); }\n"
    "    return used;\n"
    "  };",
    "  GP.onTap = function (ray, hit, mode) {\n"
    "    var _lv = level(), _gt = window.GardenTelemetry;\n"
    "    if (LC && _lv === 5) { LC.tap(ray); if (_gt) _gt.trackFirstInteraction(5, 'lotus_tap'); return true; }\n"
    "    if (SC && _lv === 6) { SC.tap(ray); if (_gt) _gt.trackFirstInteraction(6, 'snow_tap'); return true; }\n"
    "    if (CH && _lv === 4 && CH.tap(ray)) { if (_gt) _gt.trackFirstInteraction(4, 'chime_tap'); return true; }\n"
    "    if (tap(ray, mode)) { if (_gt) _gt.trackFirstInteraction(3, 'wisp_or_lamp'); return true; }\n"
    "    var used = baseTap.apply(GP, arguments);\n"
    "    if (used && _gt) _gt.trackFirstInteraction(_lv, _lv === 2 ? 'kitten_tap' : 'garden_tap');\n"
    "    if (!used && FX && canPlay() && mode === 'net') { FX.ripple(ray); miss(); }\n"
    "    return used;\n"
    "  };",
)
replace(
    "  function onCaught(b, x, y) {\n    var sp = b.sp, value = sp.rare ? 3 : 1, isNew = !S.caught[sp.id];",
    "  function onCaught(b, x, y) {\n    var sp = b.sp, value = sp.rare ? 3 : 1, isNew = !S.caught[sp.id];\n    if (window.GardenTelemetry) window.GardenTelemetry.trackFirstInteraction(1, 'butterfly_catch', { species: sp.id });",
)

# 6. Node 6 (cutscene_end): wrap cutscene play/skip in holo-card / cutscene lifecycle.
replace(
    "  function reveal(n, cont) { return play({ level: n, source: 'level' + n, onContinue: cont }); }",
    "  function reveal(n, cont) {\n"
    "    if (root.GardenTelemetry) {\n"
    "      var cs = root['__l' + n + 'Cutscene'];\n"
    "      var dur = cs && cs.duration ? cs.duration() : 0;\n"
    "      var wt = cs && cs.time ? Math.round(cs.time() * 10) / 10 : 0;\n"
    "      root.GardenTelemetry.track('cutscene_end', { level: n, watchedSec: wt, durationSec: dur, skipped: dur > 0 && wt < dur - 1 });\n"
    "    }\n"
    "    return play({ level: n, source: 'level' + n, onContinue: cont });\n"
    "  }",
)

# 7. Compact Shell Fur quality selector in Journal Growth tab (自动 / 高 / 中 / 低柔光)
replace(
    "      body += '<p class=\"jr-note\">老版本的花卉、蝴蝶与猫咪收藏会自动计入。所有奖励都来自游玩，无需付费或每日签到。</p>';\n",
    "      if (window.GardenCatFur) {\n"
    "        var _fs = window.GardenCatFur.state(), _fcur = _fs.mode === 'auto' ? 'auto' : _fs.tier;\n"
    "        var _fopts = [['auto', '自动(' + _fs.tier + ')'], ['high', '高(' + _fs.highLayers + '层)'], ['mid', '中(2层)'], ['low', '低(柔光)']];\n"
    "        body += '<div class=\"jr-reward\" style=\"flex-direction:column;align-items:stretch;gap:8px\"><div>猫咪毛发画质<br><small class=\"jr-note\">高 4-6 层 / 中 2 层 / 低 0 层柔光，自动按设备与帧率调节</small></div><div style=\"display:flex;gap:6px;flex-wrap:wrap\">' +\n"
    "          _fopts.map(function (o) { return '<button type=\"button\" data-jr-fur=\"' + o[0] + '\" style=\"flex:1;min-height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:' + (_fcur === o[0] ? 'rgba(255,214,148,.32)' : 'rgba(255,255,255,.08)') + ';color:#fff6e8;font-size:12px\">' + o[1] + '</button>'; }).join('') + '</div></div>';\n"
    "      }\n"
    "      body += '<p class=\"jr-note\">老版本的花卉、蝴蝶与猫咪收藏会自动计入。所有奖励都来自游玩，无需付费或每日签到。</p>';\n",
)
replace(
    "      var key = e.target.getAttribute('data-jr-tab'), n = e.target.getAttribute('data-jr-go');\n"
    "      if (key) { tab = key; render(); panel.querySelector('.jr-card').scrollTop = 0; }\n"
    "      if (n) go(+n);",
    "      var key = e.target.getAttribute('data-jr-tab'), n = e.target.getAttribute('data-jr-go'), fur = e.target.getAttribute('data-jr-fur');\n"
    "      if (key) { tab = key; render(); panel.querySelector('.jr-card').scrollTop = 0; }\n"
    "      if (n) go(+n);\n"
    "      if (fur && window.GardenCatFur) { window.GardenCatFur.setTier(fur); render(); }",
)
