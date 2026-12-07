"""Holographic keepsake cards (V9.6 working build only), applied after the V9.5 release HTML is frozen and after the
level-6, audit, codex-ui and perf hooks (last in build.py). Uses the strict replace() of build.py (each old string occurs exactly once).
Shared system: src/holo-card-data.js (six cards + save rules), src/holo-card.js/.css (reveal, viewer, album).
Wired for all six levels (1-3 and 6 in items 7-8, 4-5 in item 9)."""

# Journey save: S.holo (owned card numbers) with safe defaults; an old save simply gains an empty album.
replace("lotus: window.LotusRules.normalize(null), snow: window.SnowRules.normalize(null) };",
        "lotus: window.LotusRules.normalize(null), snow: window.SnowRules.normalize(null), holo: window.HoloRules.normalize(null) };")
replace("    S.snow = window.SnowRules.normalize(d.snow);\n",
        "    S.snow = window.SnowRules.normalize(d.snow);\n    S.holo = window.HoloRules.normalize(d.holo);\n")
# The card module writes through the journey save (its own grant is debounced; pagehide flushes S as before).
# (Runs after audit-saves / perf-lazyload, so the anchor is their rewritten ready line.)
replace("    savedJourney = JSON.stringify(S); API.ready = true; onLevel(level()); showSaveWarning();\n",
        "    if (window.__holoCards) window.__holoCards.attach({ progress: S, save: function () { save(); if (!$('journeyPanel').hidden) render(); }, open: open });\n"
        "    savedJourney = JSON.stringify(S); API.ready = true; onLevel(level()); showSaveWarning();\n")
# While a card is up it counts as an open dialog.
replace("    if (window.__l6Cutscene && window.__l6Cutscene.busy()) return true;\n",
        "    if (window.__l6Cutscene && window.__l6Cutscene.busy()) return true;\n"
        "    if (window.__holoCards && window.__holoCards.playing()) return true;\n")
# 浮岛手账 gains a 卡册 tab (the album), and the 收藏 tab (also where 📖 雪灯 lands) opens with a clear entry to it.
replace('<button role="tab" data-jr-tab="collection">收藏</button>',
        '<button role="tab" data-jr-tab="collection">收藏</button><button role="tab" data-jr-tab="cards">卡册</button>')
replace("    } else if (tab === 'collection') {\n      var books = [\n",
        "    } else if (tab === 'cards') {\n"
        "      body = window.__holoCards ? window.__holoCards.albumHTML() : '';\n"
        "    } else if (tab === 'collection') {\n"
        "      if (window.__holoCards) body = '<button class=\"jr-holo-entry\" type=\"button\" data-jr-tab=\"cards\">✦ 闪卡卡册 · ' + S.holo.owned.length + ' / 6</button>';\n"
        "      var books = [\n")
# Level 6: every path to the 雪灯归林 completion card (the film's end / 跳过 / 轻触继续, ?l6cutscene=0's 7 s finale and its
# 跳过, reduced motion, 重看) first reveals the card; 收下 then runs the original showEnding exactly once.
replace("  function showEnding(){finale=0;elapsed=FIN;render();lastFocus=document.activeElement;$('snowEnding').hidden=false;$('snowStay').focus();}\n",
        "  function showEnding(){finale=0;elapsed=FIN;render();if(window.__holoCards&&window.__holoCards.reveal(6,showEnding0))return;showEnding0();}\n"
        "  function showEnding0(){finale=0;elapsed=FIN;render();lastFocus=document.activeElement;$('snowEnding').hidden=false;$('snowStay').focus();}\n")
# The focus manager (audit-focus) makes every body child except the front-most registered panel inert. The card
# overlay (z-index 200, shown over a film or an ending) joins its panel list, otherwise 收下 / 放回 would be inert.
replace("'#journeyPanel,#starEnding,#chimeEnding,#lotusEnding,#l1cs,#l2cs,#l3cs,#l4cs,#l5cs';",
        "'#journeyPanel,#starEnding,#chimeEnding,#lotusEnding,#l1cs,#l2cs,#l3cs,#l4cs,#l5cs,#holoOv';")
# Styles, the card data/rules and the module load beside the other cutscenes, before kittens.js and before journey.js
# reads window.HoloRules (it chains GardenPlay.update after the films).
replace('<script>/* kittens.js',
        '<style>\n' + (ROOT / 'src/holo-card.css').read_text() + '\n</style>\n<script>\n' + (ROOT / 'src/holo-card-data.js').read_text() + '\n' + (ROOT / 'src/holo-card.js').read_text() + '\n</script>\n<script>/* kittens.js')

# Levels 1-3: each hook is ONE added line naming __holoCards right after that level's existing completion-card function
# (no released or cutscene line is edited). The film's onContinue (end / 跳过 / 轻触继续) and the ?lNcutscene=0 /
# reduced-motion timers all call that function, so every path reveals the level's card first and 收下 then shows the
# original #bfEnding / #kitEnding / #starEnding exactly once. A replayed clear re-shows the reveal; granting is idempotent.
replace("    var showCard = function () { $('bfEnding').classList.remove('hidden'); };\n",
        "    var showCard = function () { $('bfEnding').classList.remove('hidden'); };\n"
        "    var bfCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(1, bfCard)) return; bfCard(); }; // __holoCards\n")
replace("    var showCard = function () { $('kitEnding').classList.remove('hidden'); };\n",
        "    var showCard = function () { $('kitEnding').classList.remove('hidden'); };\n"
        "    var kitCard = showCard; showCard = function () { if (window.__holoCards && window.__holoCards.reveal(2, kitCard)) return; kitCard(); }; // __holoCards\n")
# Level 3: wrapped between the original showEnding and the cutscene's wrapper, so the film plays first, then the card.
replace("  function showEnding() { setModal('starEnding', true); }\n  var starCard = showEnding;",
        "  function showEnding() { setModal('starEnding', true); }\n"
        "  var starCard0 = showEnding; showEnding = function () { if (window.__holoCards && window.__holoCards.reveal(3, starCard0)) return; starCard0(); }; // __holoCards\n"
        "  var starCard = showEnding;")

# Level 4: one added line right after the chime chapter's showEnding. The film's onContinue (end / 跳过 / 轻触继续,
# l4-cutscene-v96.py passes showEnding by name, so it reads the wrapped binding at call time), ?l4cutscene=0's 3.2 s
# finale and its 跳过演出 (bound when the dock is built, after this line ran), and reduced motion all reveal the card
# first; 收下 then runs the original showEnding (#chimeEnding) exactly once.
replace("    lastFocus = document.activeElement; $('chimeEnding').hidden = false; $('chimeStay').focus(); render();\n  }\n",
        "    lastFocus = document.activeElement; $('chimeEnding').hidden = false; $('chimeStay').focus(); render();\n  }\n"
        "  var chimeCard0 = showEnding; showEnding = function () { if (!active) return; if (window.__holoCards && window.__holoCards.reveal(4, chimeCard0)) return; chimeCard0(); }; // __holoCards\n")
# Level 5: one added line after the l5 cutscene's startFinale wrap. The film's onContinue:showEnding, ?l5cutscene=0's
# 7 s finale / #lotusSkip, reduced motion and 「重看月汐归航」 all reach the wrapped showEnding; 收下 opens #lotusEnding once.
# (audit-saves wraps that play() in GardenSaves.afterWrite, so anchor on the line's unchanged tail.)
replace("l5Finale();}; // for __l5Cutscene\n",
        "l5Finale();}; // for __l5Cutscene\n"
        "  var lotusCard0=showEnding;showEnding=function(){if(window.__holoCards&&window.__holoCards.reveal(5,lotusCard0))return;lotusCard0();}; // __holoCards\n")
