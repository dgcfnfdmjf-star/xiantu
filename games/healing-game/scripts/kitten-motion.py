"""Install the current L2 movement and gesture layer after the frozen V9.5 build."""

def kitten_block(start, end, source):
    first = html.index(start, html.index('<script>/* kittens.js'))
    last = html.index(end, first)
    replace(html[first:last], source)

kitten_block('  function turnTo(k, yaw, rate, dt)', '  /* ---- Lure and hug',
             (ROOT / 'src/kitten-movement.js').read_text())
kitten_block('    // Pose: everything below is derived', '    if (k.halo) {',
             (ROOT / 'src/kitten-pose.js').read_text())
replace('k.hopDur = 0.45;', 'k.hopDur = .58;')
kitten_block('        k.y = Math.sin(u * Math.PI) * 0.3;', "      }\n    } else if (s === 'lure')",
             '        springHop(k, dt);\n')
replace('    if (!freeSpot(x, z)) { x = k.x; z = k.z; }', '''    if (!freeSpot(x, z)) {
      a = nearbyToss(k);
      x = k.x + .6*Math.cos(a); z = k.z + .6*Math.sin(a);
    }''')
replace("if (stepTo(k, 1.1, dt) || k.timer <= 0) { k.state = 'play'; k.timer = Infinity; }",
        "if (stepTo(k, 1.1, dt)) beginPlay(k);")
replace("      if (k.yarn) turnTo(k, Math.atan2(k.yarn.position.x - k.x, k.yarn.position.z - k.z), 6, dt);",
        "      playWithYarn(k, dt);")
replace("    k.state = 'hug'; k.hugT = 0; k.moving = false;",
        "    k.hugFrom = k.y; k.state = 'hug'; k.hugT = 0; k.moving = false;")
replace("if (k.timer <= 0) { dropYarn(k); k.state = 'idle'; k.timer = 1; }",
        "if (k.timer <= 0) finishPlay(k);")
replace("if (k.state === 'lure' || k.state === 'play') { dropYarn(k); k.state = 'idle'; k.timer = 1; }",
        "if (k.state === 'lure' || k.state === 'play') finishPlay(k); if (!two) releaseTail(k);")
for notice in ('已陪玩4次，换一种毛色认识新朋友吧', '已陪玩4次，休息一下，别的朋友会来'):
    replace("k.state = 'hug'; k.hugT = .9; H.toast(k.kind.name + '" + notice,
            "restCoat(k); H.toast(k.kind.name + '" + notice)
kitten_block('      k.y = Math.sin(Math.min(k.hugT', '      if (k.hugT > 1.25)', '''      var pick = T.MathUtils.smoothstep(k.hugT, .16, .44);
      var lower = 1 - T.MathUtils.smoothstep(k.hugT, .54, .86);
      k.y = (k.hugFrom || 0)*(1-pick) + .258*pick*lower*(window.GardenCatMotion ? window.GardenCatMotion.strength : 1);
      if (k.hugT > 1) k.fade = 1 - T.MathUtils.smoothstep(k.hugT, 1, 1.25);
''')
# A deliberate brace before the first step is distinct from a blocked path.
replace('k.catStillTime = moving && k.catWalkActualSpeed < .015',
        'k.catStillTime = moving && !k.catStarting && k.catWalkActualSpeed < .015')
replace("      if (k.state === 'play') k.catVisual.position.y += (1 + Math.sin(t * 4 + k.phase)) * .004;\n", '')
# Keep shared source meshes resident, but retire each moving procedural tube.
replace('    group.remove(k.root);', '''    releaseTail(k);
    group.remove(k.root);''')
