"""Modelled grass, stone and trees for every playable chapter (src/flora.js).

Runs after the draw-call / matrix passes, whose exact-text hooks still match the V5 upload, and before the
chapter chunks are split out. The frozen V9.5 release HTML is never touched."""

# 1. The geometry module sits right before the main scene script.
_main_at = html.index("(function () {\n  'use strict';\n\n  /* ------------------------------------------------------------------\n   * Config / caps")
_main_tag = html.rindex('<script>', 0, _main_at)
html = html[:_main_tag] + '<script>\n' + (ROOT / 'src/flora.js').read_text() + '</script>\n' + html[_main_tag:]

# 2. Island body, orbiting islets, tree, pond stones, grass and boulders.
_body_start = html.index('  function hash3(x, y, z) {', _main_at)
_body_end = html.index('  // Clouds\n  var clouds = [];', _body_start)
html = html[:_body_start] + '''  // Modelled in flora.js. Material colours stay as they were: levels 6 and 7 tint the island by these exact hexes.
  var flora = window.GardenFlora, bodyGeo = flora.island();
  function painted(geo, color) { return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: color, vertexColors: true })); }
  var grassTop = painted(bodyGeo.turf, 0xa9dcb2);
  freezeStatic(grassTop, true); island.add(grassTop);
  var dirt = painted(bodyGeo.soil, 0xe6b8a2);
  freezeStatic(dirt, true); island.add(dirt);
  var rock = painted(bodyGeo.rock, 0xc6a0c0);
  freezeStatic(rock, true); island.add(rock);

  // Small floating islets orbiting (2 InstancedMeshes sharing island rock/grass materials)
  var floaters = [];
  var floaterGeo = flora.floater();
  var floaterConeInst = new THREE.InstancedMesh(floaterGeo.rock, rock.material, 3);
  var floaterCapInst = new THREE.InstancedMesh(floaterGeo.cap, grassTop.material, 3);
  floaterConeInst.frustumCulled = false; floaterCapInst.frustumCulled = false;
  freezeStatic(floaterConeInst, true); freezeStatic(floaterCapInst, true);
  scene.add(floaterConeInst); scene.add(floaterCapInst);
  for (var fi = 0; fi < 3; fi++) {
    var fr = new THREE.Group();
    fr.matrixAutoUpdate = false;
    var s = rand(0.5, 0.9); fr.scale.set(s, s, s);
    fr.userData = { a: fi * 2.1 + 0.5, r: rand(7, 8.5), y: rand(-2.5, 0.5), sp: 0.045 };
    scene.add(fr); floaters.push(fr);
  }

  // Blossom tree, pond, stones and grass
  var TREE = { x: -2.5, z: -1.7 }, POND = { x: 2.3, z: -1.3 };
  (function () {
    var leafMats = [0xffc4d8, 0xffd3e2, 0xf7b6cf].map(function (c) { return new THREE.MeshLambertMaterial({ color: c, emissive: 0x4a2034 }); });
    var garden = flora.garden({ TREE: TREE, POND: POND, TOP_Y: TOP_Y, IS_MOBILE: IS_MOBILE, glowTex: glowTex, leafMaterials: leafMats });
    garden.tree.children.forEach(function (m) { freezeStatic(m, true); });
    freezeStatic(garden.tree, false); island.add(garden.tree);
    var pond = new THREE.Mesh(new THREE.CircleGeometry(0.85, 64), new THREE.MeshBasicMaterial({ color: 0xc4e8ff, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, TOP_Y + 0.01, POND.z);
    freezeStatic(pond, false); island.add(pond);
    freezeStatic(garden.stones, false); island.add(garden.stones);
    freezeStatic(garden.grass, true); island.add(garden.grass);
    freezeStatic(garden.contact, true); island.add(garden.contact);
  })();

''' + html[_body_end:]
replace('    starUniforms.uTime.value = t;\n', '    starUniforms.uTime.value = t;\n    window.GardenFlora.tick(t);\n')

# 3. Level 2 bushes: one leafy mesh per bush instead of three spheres. The group per bush stays (the film sways it).
_bush = html.index('  function buildBushes() {')
_bush_end = html.index('  function mesh(geo, mat, parent, x, y, z) {', _bush)
html = html[:_bush] + '''  function buildBushes() {
    var at = [[-1.2, 2.7], [3.3, 1.5], [-3.6, 0.9], [0.7, -3.3], [1.9, 3.3], [-1.5, -0.1]], kit = window.GardenFlora.bushes();
    for (var i = 0; i < at.length; i++) {
      var b = new T.Group(), m = new T.Mesh(kit.shapes[i % 2], kit.material);
      m.rotation.y = i * 2.1; m.scale.y = 0.94 + 0.06 * (i % 3);
      b.add(m); b.position.set(at[i][0], H.TOP_Y, at[i][1]);
      group.add(b);
      bushSpots.push({ x: at[i][0], z: at[i][1] });
    }
    group.add(window.GardenFlora.contacts(at.map(function (p) { return [p[0], p[1], 0.86, 0.75]; }), H.TOP_Y + 0.006, H.glowTex));
  }
''' + html[_bush_end:]

# 4. Rounded path pebbles and stone chime stands.
replace('pebble = new T.SphereGeometry(.1, 5, 3);', 'pebble = new T.SphereGeometry(.1, 16, 8);')
replace('baseGeo = new T.CylinderGeometry(.38, .47, .12, 8);', 'baseGeo = window.GardenFlora.slab(.38, .47, .12, 5);')
