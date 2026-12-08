"""Playable Level 2 kittens, after the V9.5 freeze and the shared rig hooks."""

# attachStage and snowCat have their own cast and choreography.
replace("    if (!active || !k || k.dead || k.catVisual || !COATS[k.kind.id]) return;",
        """    if (!active || !k || k.dead || k.catVisual) return;
    var kind = k.kind.id, templateKind = kind === 'white' || kind === 'glow' ? 'orange' : kind;
    if (!COATS[templateKind]) return;""")
replace("    load(k.kind.id).then(function (template) {\n", "    load(templateKind).then(function (template) {\n")
replace("        createVisual(k, template, KITTEN_HEIGHT, true);\n        k.inner.visible = false;",
        """        k.l2Kitten = true;
        createVisual(k, template, KITTEN_HEIGHT, true);
        if (!window.GardenCatPose.create(k)) throw new Error('Incomplete kitten rig');
        k.inner.visible = false;""")
replace("      } catch (e) { /* Keep the original, interactive cat if a malformed rig cannot clone. */ }",
        """      } catch (e) {
        if (k.catVisual) {
          window.GardenCatModels.remove(k);
          k.root.remove(k.catVisual);
          k.catVisual = k.catModel = null;
          delete k.catFootprint;
          delete k.catMotion;
        }
        delete k.l2Kitten;
        k.inner.visible = true;
      }""")
replace("      var breathe = Math.sin(t * (k.state === 'sleep' ? .9 : 1.5) + k.phase);",
        """      if (k.l2Kitten && k.catPose) {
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
