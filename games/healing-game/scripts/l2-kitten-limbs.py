"""Level 2 kitten surfaces, after the V9.5 freeze and the shared rig hooks."""

# attachStage and snowCat have their own cast and choreography.
replace("  function attach(k) {", """  function createKittenVisual(owner, template, height, kind, animate) {
    owner.l2Coat = kind;
    try {
      createVisual(owner, template, height, animate);
      if (!window.GardenCatPose.create(owner)) throw new Error('Incomplete kitten rig');
    } catch (e) {
      if (owner.catVisual) {
        window.GardenCatModels.remove(owner);
        owner.root.remove(owner.catVisual);
        owner.catVisual = owner.catModel = null;
        delete owner.catFootprint;
        delete owner.catMotion;
      }
      delete owner.l2Coat;
      throw e;
    }
  }

  function attach(k) {""")
replace("    if (!active || !k || k.dead || k.catVisual || !COATS[k.kind.id]) return;",
        """    if (!active || !k || k.dead || k.catVisual) return;
    var kind = k.kind.id, templateKind = kind === 'white' || kind === 'glow' ? 'orange' : kind;
    if (!COATS[templateKind]) return;""")
replace("    load(k.kind.id).then(function (template) {\n", "    load(templateKind).then(function (template) {\n")
replace("      updateFootprint(k, 1);\n    },",
        """      updateFootprint(k, 1);
      if (k.l2Coat && dt > 0) k.catGroundStep = true;
    },""")
replace("        createVisual(k, template, KITTEN_HEIGHT, true);\n        k.inner.visible = false;",
        "        createKittenVisual(k, template, KITTEN_HEIGHT, kind, true);\n        k.inner.visible = false;")
replace("try { createVisual(cat, template, AMBIENT_HEIGHT, false); }",
        "try { createKittenVisual(cat, template, AMBIENT_HEIGHT, 'orange', false); }")
replace("      cat.catVisual.scale.y = 1 + Math.sin(t * 1.6)",
        """      window.GardenCatPose.blink(cat.catPose, 1 - cat.k + cat.k * (Math.sin(t * .9) > .97 ? .8 : 0));
      cat.catVisual.scale.y = 1 + Math.sin(t * 1.6)""")
replace("      z.s.position.set(0.45 + p * 0.15, 0.5 + p * 0.55, Math.sin(p * 6) * 0.08);",
        """      if (cat.catVisual) {
        z.s.position.set(.12 + p * .16, cat.catHeight * cat.catVisual.scale.y + .12 + p * .38, Math.sin(p * 6) * .08);
      } else z.s.position.set(0.45 + p * 0.15, 0.5 + p * 0.55, Math.sin(p * 6) * 0.08);""")
replace("      var breathe = Math.sin(t * (k.state === 'sleep' ? .9 : 1.5) + k.phase);",
        """      if (k.l2Coat && k.catPose) {
        window.GardenCatPose.bodyScale(k);
        return true;
      }
      var breathe = Math.sin(t * (k.state === 'sleep' ? .9 : 1.5) + k.phase);""")
import base64
kitten_skin = (ROOT / 'src/kitten-skin.js').read_text().replace('__KITTEN_SKIN__',
    base64.b64encode((ROOT / 'assets/cats/kitten-skin.bin').read_bytes()).decode('ascii'))
replace('/* cat-models.js —', kitten_skin + '\n' + (ROOT / 'src/cat-coats.js').read_text() + '\n/* cat-models.js —')

# Only actors spawned by the game get the softer halo. The film shares
# buildKitten and its cached SpriteMaterial, so give gameplay its own material.
replace("    k.kind = kd;\n", """    k.kind = kd;
    if (k.halo) {
      if (!kittenHalo) {
        kittenHalo = k.halo.material.clone();
        kittenHalo.opacity = .18; kittenHalo.depthTest = true;
      }
      k.halo.material = kittenHalo; k.halo.position.y = .36;
    }
""")
replace("  function spawnKitten(kind, state) {", "  var kittenHalo = null;\n  function spawnKitten(kind, state) {")
halo_start = html.index("    if (k.halo) {\n      var hs = 1.5")
halo_end = html.index("\n  }\n  var sparkCol", halo_start)
halo = html[halo_start:halo_end]
replace(halo, "")
pose_hook = "    if (window.GardenCatModels && window.GardenCatModels.pose(k, t, dt)) return;"
replace(pose_hook, halo.replace("1.5 + Math.sin(t * 2 + k.phase) * 0.2", "1.16 + Math.sin(t * 2 + k.phase) * .09") + "\n" + pose_hook)

replace("k.state = 'play'; k.timer = Infinity;", "k.state = 'play'; k.playT = 0; k.timer = Infinity;")
replace("      if (k.yarn) turnTo(k,", "      k.playT += dt;\n      if (k.yarn) turnTo(k,")
replace("k.hopT = 0; k.hopDur = 0.45;", "k.playT = 0; k.hopT = 0; k.hopDur = 0.45;")
replace(" * (s === 'hug' ? 1 + 0.14 * Math.sin(k.hugT * 12) * Math.max(0, 1 - k.hugT) : 1)",
        " * (s === 'hug' && !k.catVisual ? 1 + 0.14 * Math.sin(k.hugT * 12) * Math.max(0, 1 - k.hugT) : 1)")
