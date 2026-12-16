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
replace("k.state = 'play'; k.timer = Infinity;", "k.state = 'play'; k.playT = 0; k.timer = Infinity;")
replace("      if (k.yarn) turnTo(k, Math.atan2(k.yarn.position.x - k.x, k.yarn.position.z - k.z), 6, dt);",
        "      k.playT = (k.playT || 0) + dt;\n      if (k.yarn) watchToy(k, dt);")
replace("    k.state = 'hug'; k.hugT = 0; k.moving = false;",
        "    k.hugFrom = k.y; k.state = 'hug'; k.hugT = 0; k.moving = false;")
kitten_block('      k.y = Math.sin(Math.min(k.hugT', '      if (k.hugT > 1.25)', '''      var pick = T.MathUtils.smoothstep(k.hugT, .16, .44);
      var lower = 1 - T.MathUtils.smoothstep(k.hugT, .54, .86);
      k.y = (k.hugFrom || 0)*(1-pick) + .258*pick*lower*(window.GardenCatMotion ? window.GardenCatMotion.strength : 1);
      if (k.hugT > 1) k.fade = 1 - T.MathUtils.smoothstep(k.hugT, 1, 1.25);
''')
# A deliberate brace before the first step is distinct from a blocked path.
replace('k.catStillTime = moving && k.catWalkActualSpeed < .015',
        'k.catStillTime = moving && !k.catStarting && k.catWalkActualSpeed < .015')
replace("      if (k.state === 'play') k.catVisual.position.y += (1 + Math.sin(t * 4 + k.phase)) * .004;\n", '')
