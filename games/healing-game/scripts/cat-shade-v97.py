"""Install dynamic cat contact shadows (src/cat-shade.js) into the working V9.7 build.

Applied after telemetry-webgl-v97.py and right before eng-stoploss-v97.py so:
  - The frozen V9.5 release HTML (release_html) and cutscene_html are NEVER touched.
  - src/cat-shade.js is injected into the same <script> block as cat-models.js so
    eng-stoploss-v97.py bundles it into chunks/cats-runtime.js (keeping the chunk count at 13).
  - L2 gameplay (8 active kittens, permanent ambient orange cat, and yarn balls) updates its
    single contact shadow batch safely only once cats-runtime has loaded."""

# 1. Bundle src/cat-shade.js inside the cat-models script tag (extracted into chunks/cats-runtime.js).
replace(
    '/* cat-models.js —',
    (ROOT / 'src/cat-shade.js').read_text() + '\n/* cat-models.js —',
)

# 2. Expose the resident ambient orange cat handle from gameplay.js so kittens.js can include it
#    in the single L2 contact shadow batch (+1 total draw call on L2).
replace(
    '    _ambientCatRef = cat;\n',
    '    _ambientCatRef = cat;\n    GP._ambientCat = cat;\n',
)

# 3. Wire the L2 gameplay contact shadow batch inside kittens.js (parented to L2 group, skipped
#    safely before cats-runtime loads, hidden on level switch or L2 cutscene stage).
replace(
    '  var nextPoll = 0;\n',
    '  var nextPoll = 0, catShade = null;\n'
    '  function syncCatShade() {\n'
    '    if (!group || !H) return;\n'
    '    if (!catShade && window.GardenCatShade) catShade = window.GardenCatShade.create(group, 0x2f3b52, { tag: \'l2-play\' });\n'
    '    if (!catShade) return;\n'
    '    catShade.begin();\n'
    '    for (var i = 0; i < kittens.length; i++) {\n'
    '      var k = kittens[i];\n'
    '      if (!k || k.dead) continue;\n'
    '      catShade.addCat(k.root, k, H.TOP_Y);\n'
    '      if (k.yarn) catShade.addYarn(k.yarn, H.TOP_Y);\n'
    '    }\n'
    '    for (var j = 0; j < yarns.length; j++) catShade.addYarn(yarns[j], H.TOP_Y);\n'
    '    var amb = window.GardenPlay && window.GardenPlay._ambientCat;\n'
    '    if (amb && amb.root && amb.root.visible) {\n'
    '      catShade.addCat(amb.root, amb, H.TOP_Y, amb.catVisual ? undefined : { scale: 0.95, yawOffset: Math.PI / 2 });\n'
    '    }\n'
    '    catShade.end();\n'
    '  }\n',
)
replace(
    '    group.visible = two;\n',
    '    group.visible = two;\n    if (!two && catShade) catShade.hide();\n',
)
replace(
    '      if (window.__l2Cutscene && window.__l2Cutscene.staged()) return;\n',
    '      if (window.__l2Cutscene && window.__l2Cutscene.staged()) { if (catShade) catShade.hide(); return; }\n',
)
replace(
    '      updateYarns(dt, t);\n      updateSleepers(t);\n',
    '      updateYarns(dt, t);\n      updateSleepers(t);\n      if (window.GardenCatShade) syncCatShade();\n',
)
