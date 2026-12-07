"""Level 7 「鸢鸢春信」 (V9.7 working build only). Applied last in build.py, after the holo keepsake cards, with the
strict replace() of build.py (each old string occurs exactly once). The V9.5 release HTML is never touched.

Chapter code (plain ES5 globals, written for a 2D DOM overlay over the island):
  src/l7-rules.js         save rules for the journey field S.spring (node-testable)
  src/l7-kite-rope.js     kite + string physics, rings, stars
  src/l7-spring-chapter.js 拾鸢 -> 补鸢 -> 起鸢 -> 乘风 -> 寄信 state machine (HGL7Spring)
  src/l7-cutscene.js      52 s clear film + its end card (HGL7Cutscene)
  src/l7-host.js          audio (pre-rendered MP3 loops on the game's AudioContext), sfx, film -> card hand-off (HGL7Host)
  src/l7.css              chapter + film styles, and the in-game layering
Assets (assets/l7, generated once by scripts/l7-art.py and scripts/l7-music.py, embedded here as data URIs):
  l7-*.png -> window.HGL7Art (only the kite sprite is drawn today), l7-{bgm,wind,clear}.mp3 -> window.HGL7AudioData.

Game wiring: level 7 unlocks when level 6 is cleared (or for this page load with ?level=7), 选关 row 07, the 收藏 tab
gains 春信手记, the album counts HoloRules.count (7), card 7 「暮色春信」 is revealed after the film, the clear is
kept in S.spring (old saves keep everything; an old save without spring is simply level 7 not yet played)."""
import base64 as _b64
import json as _json

_L7 = ROOT / 'assets/l7'
def _uri(name, mime):
    return 'data:' + mime + ';base64,' + _b64.b64encode((_L7 / name).read_bytes()).decode()
_art = {n[3:-4].replace('-', '_'): _uri(n, 'image/png') for n in sorted(p.name for p in _L7.glob('l7-*.png'))}
_audio = {'meta': _json.loads((_L7 / 'l7-audio-meta.json').read_text())}
for _k in ('bgm', 'wind', 'clear'):
    _audio[_k] = _uri('l7-' + _k + '.mp3', 'audio/mpeg')
_data_js = ('window.HGL7Art=' + _json.dumps(_art) + ';\n'
            'window.HGL7Art.image=function(n){var i=new Image();i.src=window.HGL7Art[n];return i;};\n'
            'window.HGL7AudioData=' + _json.dumps(_audio) + ';\n')

# Version: the visible title and the version meta (the meta still said 9.5.0 from build.py's first line).
replace('<title>暮色浮岛 · 雪灯归林 V9.6</title>\n<meta name="garden-version" content="9.5.0">',
        '<title>暮色浮岛 · 鸢鸢春信 V9.7</title>\n<meta name="garden-version" content="9.7.0">')

# Chapter styles, data and modules: one <style> and one <script>, beside the holo cards, before kittens.js and journey.js.
replace('<script>/* kittens.js',
        '<style>\n' + (ROOT / 'src/l7.css').read_text() + '\n</style>\n<script>\n/* level 7 「鸢鸢春信」 (l7-chapter-v97.py) */\n'
        + _data_js
        + '\n'.join((ROOT / 'src' / f).read_text() for f in ('l7-rules.js', 'l7-kite-rope.js', 'l7-cutscene.js', 'l7-spring-chapter.js', 'l7-host.js'))
        + '\n</script>\n<script>/* kittens.js')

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
        "if (announce) H.toast(n === 7 ? window.GardenJourney.springHint() : n === 6 ? window.SnowChapter.hint() :")
replace("setLevel(want === 6 && window.GardenJourney && window.GardenJourney.unlocked(6) ? 6 :",
        "setLevel(want === 7 && window.GardenJourney && window.GardenJourney.unlocked(7) ? 7 : want === 6 && window.GardenJourney && window.GardenJourney.unlocked(6) ? 6 :")
replace("toast(lv === 6 ? '欢迎来到雪灯归林 ❄ 小屋亮着灯' :",
        "toast(lv === 7 ? '欢迎来到鸢鸢春信 ✉ 春风正好，去放风筝吧' : lv === 6 ? '欢迎来到雪灯归林 ❄ 小屋亮着灯' :")

# journey.js: the save field, completion derived on load (like 4-6), the gate, dialogs, level switch, 选关 and 收藏.
replace("snow: window.SnowRules.normalize(null), holo: window.HoloRules.normalize(null) };",
        "snow: window.SnowRules.normalize(null), holo: window.HoloRules.normalize(null), spring: window.HGL7Rules.normalize(null) };")
replace("    S.holo = window.HoloRules.normalize(d.holo);\n",
        "    S.holo = window.HoloRules.normalize(d.holo);\n    S.spring = window.HGL7Rules.normalize(d.spring);\n")
replace("    if (window.SnowRules.finished(S.snow)) S.completed.push(6);\n",
        "    if (window.SnowRules.finished(S.snow)) S.completed.push(6);\n    if (window.HGL7Rules.finished(S.spring)) S.completed.push(7);\n")
replace("    if (n === 6) return done(5);\n",
        "    if (n === 6) return done(5);\n    if (n === 7) return done(6) || L7_DIRECT;\n")
replace("    if (window.__holoCards && window.__holoCards.playing()) return true;\n",
        "    if (window.__holoCards && window.__holoCards.playing()) return true;\n"
        "    if (window.HGL7Host && window.HGL7Host.busy()) return true;\n")
replace("    if ((n === 4 || n === 5 || n === 6) && H.resetMode) H.resetMode();\n",
        "    if ((n === 4 || n === 5 || n === 6 || n === 7) && H.resetMode) H.resetMode();\n")
replace("    if (SC) SC.onLevel(n);\n    if (active) H.setNightTarget(nightLevel());",
        "    if (SC) SC.onLevel(n);\n    springLevel(n);\n    if (active) H.setNightTarget(nightLevel());")
replace("window.SnowRules.progressText(S.snow)]\n      ];",
        "window.SnowRules.progressText(S.snow)],\n"
        "        ['鸢鸢春信', '春分的暮色里，帮小猫找回风筝的零件、补好风筝，等一阵大风放它上天，穿过光环，把三封春信寄给天边第一颗星。', window.HGL7Rules.progressText(S.spring)]\n      ];")
replace("V9.6 · 雪灯归林</p>", "V9.7 · 鸢鸢春信</p>")
replace("' / 6</button>';", "' / ' + window.HoloRules.count + '</button>';")
replace("        ['雪灯手记', window.SnowRules.kittens, S.snow.home, '❄'],\n",
        "        ['春信手记', window.HGL7Rules.book, S.spring.seen, '✉'],\n"
        "        ['雪灯手记', window.SnowRules.kittens, S.snow.home, '❄'],\n")
replace("(book[0] === '雪灯手记' ? '雪灯归林中等你回家' :",
        "(book[0] === '春信手记' ? '鸢鸢春信中等你发现' : book[0] === '雪灯手记' ? '雪灯归林中等你回家' :")
# The level-7 glue lives inside GardenJourney (S, save, complete, open are private there).
replace("  function go(n) {\n",
        r"""  /* ---- level 7 「鸢鸢春信」: the chapter overlay runs while the island is on level 7 and the game has started ---- */
  var L7_DIRECT = /[?&]level=7(?:&|$)/.test(window.location.search), springOn = false, springRest = false;
  function springHint() { return S.spring.cleared ? '✉ 春风又起，再放一次风筝吧' : '✉ 点一点发光的东西，帮小猫找回风筝的零件'; }
  function springApi() {
    return {
      root: document.body,
      save: {
        get: function () { return S.spring.done ? null : S.spring; },
        set: function (k, run) { S.spring = window.HGL7Rules.merge(S.spring, run); save(); }
      },
      markCleared: function (summary) {
        var r = window.HGL7Rules.finish(S.spring, summary);
        S.spring = r.state; complete(7); save(); updateRewards();
        if (window.__holoCards && window.__holoCards.setFace && window.__holoCards.faceSource(7) !== 'film') window.__holoCards.setFace(7, window.HGL7Host.paintFace());
      },
      afterSave: function (cb) { if (window.GardenSaves && window.GardenSaves.afterWrite) window.GardenSaves.afterWrite(cb); else cb(); },
      showCard: function (n, done) { if (window.__holoCards && window.__holoCards.reveal(7, done)) return; done(); },
      exit: function () { springOn = false; springRest = true; open('cards'); }
    };
  }
  function springLevel(n) {
    if (!window.HGL7Host || !window.HGL7Spring) return;
    if (n !== 7) { springRest = false; if (springOn) { springOn = false; window.HGL7Host.leave(); } return; }
    if (springOn || !H || !H.isStarted() || !API.ready) return;
    if (springRest && (!$('journeyPanel').hidden || blocked())) return;   // after a clear: back to the island once the album closes
    springOn = true; springRest = false;
    window.HGL7Host.enter(springApi());
  }
  setInterval(function () { if (API && API.ready && level() === 7 && !springOn) springLevel(7); }, 400);
  function go(n) {
""")
replace("hint: hint, feedbackBusy: feedbackBusy, _ensureLevel: ensureLevel };",
        "hint: hint, feedbackBusy: feedbackBusy, _ensureLevel: ensureLevel, springHint: springHint, springActive: function () { return springOn; } };")
# (go(7) adds no toast: the chapter shows its own first hint. The mode strip hides through l7.css.)
# From the level-6 card, a gentle way on to level 7 (same pattern as the level-5 card's way on to level 6).
replace("le.querySelector('.jr-card').appendChild(nb);}\n",
        "le.querySelector('.jr-card').appendChild(nb);}\n"
        "    var se=$('snowEnding');if(se&&window.HGL7Spring){var sb=document.createElement('button');sb.id='springFromSnow';sb.className='jr-action';sb.textContent='第七关：鸢鸢春信';sb.onclick=function(){$('snowStay').click();J.go(7);};se.querySelector('.jr-card').appendChild(sb);}\n")
