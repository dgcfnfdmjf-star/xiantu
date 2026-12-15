"""Spring journey integration. Only the working build, after the frozen release and holo hooks.
eng-stoploss-v97.py emits the lazy gameplay and film modules directly from src/."""
# Version: the visible title and the version meta (the meta still said 9.5.0 from build.py's first line).
replace('<title>暮色浮岛 · 雪灯归林 V9.6</title>\n<meta name="garden-version" content="9.5.0">',
        '<title>暮色浮岛 · 鸢鸢春信 V9.7</title>\n<meta name="garden-version" content="9.7.0">')

# Register the light synth theme before the initial level is restored.
replace("6: 'snowlantern' }", "6: 'snowlantern', 7: 'springkite' }")
replace(MAIN6, '<script>\n' + (ROOT / 'src/l7-audio.js').read_text() + '\n</script>\n' + MAIN6)
replace("#l5cs,#holoOv';", "#l5cs,#l7cs,#springEnding,body.l7cs-on #webglLostBanner,body[data-garden-level=\"7\"] #webglLostBanner,#holoOv';")
replace("level() === 6) { e.stopImmediatePropagation(); open('collection');",
        "level() === 6 || level() === 7) { e.stopImmediatePropagation(); open('collection');")
replace("S.snow.home.length) * 5", "S.snow.home.length + S.spring.seen.length) * 5")
replace("每发现一个新物种 +5", "每项新收藏 +5")
replace("function feedbackBusy() { return time", "function feedbackBusy() { return level() === 7 || time")
replace("!(window.LotusChapter && window.LotusChapter.cameraBusy())) cam.tTh",
        "!(window.LotusChapter && window.LotusChapter.cameraBusy()) && !(window.SpringChapter && window.SpringChapter.cameraBusy())) cam.tTh")
replace("    url.searchParams.delete('cutscene');", "    url.searchParams.delete('cutscene');\n    url.searchParams.delete('l7stage');")
# Debug links must never overwrite the real journey or the remembered level.
replace("    function write(key, json) {", """    function write(key, json) {
      if (/[?&](cutscene=l7|l7stage=(gather|mend|launch|soar|post))(&|$)/.test(root.location.search)) return;""")

# kittens.js: the remembered level, the setLevel whitelist and gate, labels, toast, and the boot-time restore.
replace("    S.level = d.level === 6 ? 6 : d.level === 5 ? 5 :",
        "    S.level = d.level === 7 ? 7 : d.level === 6 ? 6 : d.level === 5 ? 5 :")
replace("if (endingUp || (n !== 1 && n !== 2 && n !== 3 && n !== 4 && n !== 5 && n !== 6)) return;",
        "if (endingUp || (n !== 1 && n !== 2 && n !== 3 && n !== 4 && n !== 5 && n !== 6 && n !== 7)) return;")
replace("    if (n === 6 && (!window.GardenJourney || !window.GardenJourney.unlocked(6))) return;\n",
        "    if (n === 7 && (!window.GardenJourney || !window.GardenJourney.unlocked(7))) return;\n"
        "    if (n === 6 && (!window.GardenJourney || !window.GardenJourney.unlocked(6))) return;\n")
replace("nb.innerHTML = n === 6 ? '❄<span>点灯</span>'", "nb.innerHTML = n === 7 ? '✉<span>春信</span>' : n === 6 ? '❄<span>点灯</span>'")
replace("bk.textContent = n === 6 ? '📖 雪灯'", "bk.textContent = n === 7 ? '📖 春信' : n === 6 ? '📖 雪灯'")
replace("if (announce) H.toast(n === 6 ? window.SnowChapter.hint() :",
        "if (announce && n !== 7) H.toast(n === 6 ? window.SnowChapter.hint() :")
replace("setLevel(want === 6 && window.GardenJourney && window.GardenJourney.unlocked(6) ? 6 :",
        "setLevel(want === 7 && window.GardenJourney && window.GardenJourney.unlocked(7) ? 7 : want === 6 && window.GardenJourney && window.GardenJourney.unlocked(6) ? 6 :")

# journey.js: the save field, completion derived on load (like 4-6), the gate, dialogs, level switch, 选关 and 收藏.
replace("snow: window.SnowRules.normalize(null), holo: window.HoloRules.normalize(null) };",
        "snow: window.SnowRules.normalize(null), holo: window.HoloRules.normalize(null), spring: window.HGL7Rules.normalize(null) };")
replace("    S.holo = window.HoloRules.normalize(d.holo);\n",
        "    S.holo = window.HoloRules.normalize(d.holo);\n    S.spring = window.HGL7Rules.normalize(d.spring);\n    recoverSpring = !!(d.spring && S.spring.done && !d.spring.cleared);\n")
replace("  var savedJourney = null,", "  var recoverSpring = false, savedJourney = null,")
replace("    savedJourney = JSON.stringify(S); API.ready = true;", """    API.ready = true;
    if (recoverSpring) save(); else savedJourney = JSON.stringify(S);""")
replace("    if (window.SnowRules.finished(S.snow)) S.completed.push(6);\n",
        "    if (window.SnowRules.finished(S.snow)) S.completed.push(6);\n    if (window.HGL7Rules.finished(S.spring)) S.completed.push(7);\n")
replace("    if (n === 6) return done(5);\n",
        "    if (n === 6) return done(5);\n    if (n === 7) return done(6) || L7_DIRECT;\n")
replace("    if (window.__holoCards && window.__holoCards.playing()) return true;\n",
        "    if (window.__holoCards && window.__holoCards.playing()) return true;\n"
        "    if ((SP && SP.isModalOpen()) || (window.__l7Cutscene && window.__l7Cutscene.busy())) return true;\n")
replace("    if ((n === 4 || n === 5 || n === 6) && H.resetMode) H.resetMode();\n",
        "    if ((n === 4 || n === 5 || n === 6 || n === 7) && H.resetMode) H.resetMode();\n")
replace("    if (SC) SC.onLevel(n);\n    if (active) H.setNightTarget(nightLevel());",
        "    if (SC) SC.onLevel(n);\n    if (SP) SP.onLevel(n);\n    if (active) H.setNightTarget(nightLevel());")
replace("window.SnowRules.progressText(S.snow)]\n      ];",
        "window.SnowRules.progressText(S.snow)],\n"
        "        ['鸢鸢春信', '和小猫补好风筝，乘着春风，把三封信寄给第一颗星。', window.HGL7Rules.progressText(S.spring)]\n      ];")
replace("V9.6 · 雪灯归林</p>", "V9.7 · 鸢鸢春信</p>")
replace("' / 6</button>';", "' / ' + window.HoloRules.count + '</button>';")
replace("        ['雪灯手记', window.SnowRules.kittens, S.snow.home, '❄'],\n",
        "        ['春信手记', window.HGL7Rules.book, S.spring.seen, '✉'],\n"
        "        ['雪灯手记', window.SnowRules.kittens, S.snow.home, '❄'],\n")
replace("(book[0] === '雪灯手记' ? '雪灯归林中等你回家' :",
        "(book[0] === '春信手记' ? '鸢鸢春信中等你发现' : book[0] === '雪灯手记' ? '雪灯归林中等你回家' :")
replace("    if (SC && SC.beforeLevel) SC.beforeLevel(n);", """    if (SC && SC.beforeLevel) SC.beforeLevel(n);
    if (SP) SP.beforeLevel(n);
    var retry = $('springRetry'); if (retry && n !== 7) retry.remove();""")
replace("  function go(n) {", """  var SP = null, L7_DIRECT = /[?&]level=7(?:&|$)/.test(window.location.search);
  function go(n) {""")
replace("hint: hint, feedbackBusy: feedbackBusy, _ensureLevel: ensureLevel };",
        "hint: hint, feedbackBusy: feedbackBusy, _ensureLevel: ensureLevel, springActive: function () { return !!SP && SP.isActive(); } };")
# From the level-6 card, a gentle way on to level 7 (same pattern as the level-5 card's way on to level 6).
replace("le.querySelector('.jr-card').appendChild(nb);}\n",
        "le.querySelector('.jr-card').appendChild(nb);}\n"
        "    var se=$('snowEnding');if(se&&window.HGL7Rules&&!$('springFromSnow')){var sb=document.createElement('button');sb.id='springFromSnow';sb.className='jr-action';sb.textContent='第七关：鸢鸢春信';sb.onclick=function(){$('snowStay').click();J.go(7);};se.querySelector('.jr-card').appendChild(sb);}\n")
