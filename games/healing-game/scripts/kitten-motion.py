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

# The V9.5 copy of clipping.js stays byte-identical. Only the working site
# knows about the meadow stones, or receives dt for the two resolution passes.
replace('POND_R = 1.3, EDGE_R', 'POND_R = 1.47, EDGE_R')
replace('POND_R + 0.1) return false;', 'POND_R + .03) return false;')
replace('    kittenFree: function (x, z, flowers) {', '''    kittenFree: function (x, z, flowers) {
      if (!window.GardenFlora.open(x, z, .35)) return false;''')
replace('  function resolve(k) {', '  function resolve(k, dt) {')
replace('resolve(kittens[i]); // idle ones get nudged too', 'resolve(kittens[i], dt);')
replace('window.GardenClip.settleKitten(k, kittens, H.flowers);',
        'window.GardenClip.settleKitten(k, kittens, H.flowers, dt);')
replace('  function pushSphere(p, cx, cy, cz, r, share) {', '''  // Keep the entire Walk footprint reserved, but close a new overlap gradually.
  function nudge(k, x, z, radius, share, cap) {
    var dx = k.x-x, dz = k.z-z, d = Math.sqrt(dx*dx + dz*dz);
    if (d >= radius) return;
    var step = Math.min(cap, (radius-d)*share);
    if (d < 1e-4) { k.x += step; return; }
    k.x += dx/d*step; k.z += dz/d*step;
  }
  function pushSphere(p, cx, cy, cz, r, share) {''')
settle_start = html.index('    settleKitten: function (k, kittens, flowers) {')
settle_end = html.index('    // World space: butterflies', settle_start)
replace(html[settle_start:settle_end], '''    settleKitten: function (k, kittens, flowers, dt) {
      var x = k.x, z = k.z, cap = 1.2 * (dt === undefined ? 1/60 : dt); // .02 per pass at 60 Hz
      var i, p, radius = k.catFootprint || .31, pinned = k.state === 'play' || k.state === 'sleep';
      var moving = k.moving || k.state === 'hop', rim = window.GardenFlora.rim;
      var body = k.catRestRadius ? k.catRestRadius*k.catWalkScale*k.size : .31;
      for (i = 0; i < rim.length; i++) {
        p = rim[i];
        nudge(k, p[0], p[1], Math.max(p[2], p[4]) + .8*body, 1, cap);
      }
      for (i = 0; i < flowers.length; i++) {
        p = flowers[i].root.position;
        nudge(k, p.x, p.z, FLOWER_R + (k.catFootprint || .2), 1, cap);
      }
      if (chime.on) nudge(k, chime.x, chime.z, k.catFootprint ? radius + .05 : .35, 1, cap);
      nudge(k, CAT.x, CAT.z, CAT_R + (k.catFootprint || .30), 1, cap);
      for (i = 0; i < BUSHES.length; i++) nudge(k, BUSHES[i][0], BUSHES[i][1], BUSH_R + (k.catFootprint || .3), 1, cap);

      // Resolve cats last so scenery can't push a walker onto a seated cat.
      for (i = 0; !pinned && i < kittens.length; i++) {
        p = kittens[i];
        if (p === k || p.dead) continue;
        if (p.yarn) nudge(k, p.yarn.position.x, p.yarn.position.z, radius + .14, 1, cap);
        if (p.state === 'hug') continue;
        var fixed = p.state === 'play' || p.state === 'sleep', otherMoving = p.moving || p.state === 'hop';
        if (!fixed && !moving && otherMoving) continue;
        // Leave braking room even for a pair of small procedural kittens.
        var separation = Math.max(.68, radius + (p.catFootprint || .31));
        nudge(k, p.x, p.z, separation, fixed || moving !== otherMoving ? 1 : .5, cap);
      }
      // Several simultaneous contacts share one displacement budget.
      var dx = k.x-x, dz = k.z-z, d = Math.sqrt(dx*dx + dz*dz);
      if (d > cap) { k.x = x + dx/d*cap; k.z = z + dz/d*cap; }

      // A squeeze can consume the whole budget. Keep the torso clear of
      // solid props even while the larger Walk footprint eases apart.
      for (i = 0; i < flowers.length; i++) {
        p = flowers[i].root.position;
        pushCircle(k, p.x, p.z, FLOWER_R + .5*body);
      }
      for (i = 0; i < BUSHES.length; i++) pushCircle(k, BUSHES[i][0], BUSHES[i][1], BUSH_R + .8*body);
      pushCircle(k, CAT.x, CAT.z, CAT_R + .8*body);
    },
''')

# Use the advancing paw angle from this frame's pose, including lightweight
# cats. A held paw gives one impulse, then the yarn coasts to a stop.
replace("    y.rotation.x += dt * (k.state === 'play' ? 4 * Math.max(0, Math.sin(t * 7 + k.phase)) : 3 * (1 - u));",
        """    var paws = k.catPose && k.catPose.uPaws && k.catPose.uPaws.value;
    var swing = paws ? Math.max(paws.x, paws.y) : -Math.min(k.legs[0].rotation.x, k.legs[1].rotation.x)/1.25;
    var touch = k.state === 'play' && u === 1 && swing >= .55 &&
      Math.hypot(y.position.x-k.x, y.position.z-k.z) <= .54 && Math.abs(bearing(k, y.position.x, y.position.z)) < .16;
    if (touch && !y.touched) y.spin = 6;
    y.touched = touch;
    y.spin = (y.spin || 0) * Math.exp(-7*dt);
    y.rotation.x += dt * (y.spin + 3*(1-u));""")
