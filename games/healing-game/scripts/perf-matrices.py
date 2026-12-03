"""Hotspot 3: Cut per-frame updateMatrixWorld traversal by skipping hidden subtrees and disabling matrixAutoUpdate on static nodes."""

# 1. Mark static scene & island objects with matrixAutoUpdate = false (and _identityLocal where local matrix is identity),
#    and install a fast visible-only scene.updateMatrixWorld that skips hidden subtrees in O(1) while guaranteeing a
#    full forced refresh on the first frame any hidden subtree becomes visible.
replace(
    '  var hemi = new THREE.HemisphereLight(0xffdbe8, 0x7a6aa8, 0.95);\n'
    '  scene.add(hemi);\n'
    '  var sun = new THREE.DirectionalLight(0xffc9a0, 0.65);\n'
    '  sun.position.set(-6, 6, -3);\n'
    '  scene.add(sun);\n',
    '  function freezeStatic(o, identity) {\n'
    '    if (!o) return o;\n'
    '    o.updateMatrix();\n'
    '    o.matrixAutoUpdate = false;\n'
    '    if (identity) o._identityLocal = true;\n'
    '    return o;\n'
    '  }\n'
    '  function updateVisibleMatrices(obj, force) {\n'
    '    if (!obj.visible) { obj._wasVis = false; return; }\n'
    '    if (obj._wasVis === false) { obj._wasVis = true; force = true; }\n'
    '    if (obj.matrixAutoUpdate) obj.updateMatrix();\n'
    '    if (obj.matrixWorldNeedsUpdate || force) {\n'
    '      if (obj.parent === null) obj.matrixWorld.copy(obj.matrix);\n'
    '      else if (obj._identityLocal) obj.matrixWorld.copy(obj.parent.matrixWorld);\n'
    '      else obj.matrixWorld.multiplyMatrices(obj.parent.matrixWorld, obj.matrix);\n'
    '      obj.matrixWorldNeedsUpdate = false;\n'
    '      force = true;\n'
    '    }\n'
    '    if (obj.isSkinnedMesh) {\n'
    '      if (obj.bindMode === \'attached\') obj.bindMatrixInverse.copy(obj.matrixWorld).invert();\n'
    '      else if (obj.bindMode === \'detached\') obj.bindMatrixInverse.copy(obj.bindMatrix).invert();\n'
    '    } else if (obj.isCamera) {\n'
    '      obj.matrixWorldInverse.copy(obj.matrixWorld).invert();\n'
    '    }\n'
    '    var ch = obj.children;\n'
    '    for (var i = 0, l = ch.length; i < l; i++) updateVisibleMatrices(ch[i], force);\n'
    '  }\n'
    '  scene.matrixAutoUpdate = false;\n'
    '  scene.updateMatrixWorld = function (force) { updateVisibleMatrices(this, !!force); };\n'
    '  var hemi = new THREE.HemisphereLight(0xffdbe8, 0x7a6aa8, 0.95);\n'
    '  freezeStatic(hemi, false);\n'
    '  scene.add(hemi);\n'
    '  var sun = new THREE.DirectionalLight(0xffc9a0, 0.65);\n'
    '  sun.position.set(-6, 6, -3);\n'
    '  freezeStatic(sun, false);\n'
    '  scene.add(sun);\n',
)

# Freeze static sky children (stars, moon, moonCore)
replace(
    '    stars.frustumCulled = false;\n'
    '    stars.renderOrder = -9;\n'
    '    sky.add(stars);\n',
    '    stars.frustumCulled = false;\n'
    '    stars.renderOrder = -9;\n'
    '    freezeStatic(stars, true);\n'
    '    sky.add(stars);\n',
)
replace(
    '  moonCore.scale.set(0.32, 0.32, 1); moon.add(moonCore);\n'
    '  sky.add(moon);\n',
    '  moonCore.scale.set(0.32, 0.32, 1); freezeStatic(moonCore, false); moon.add(moonCore);\n'
    '  freezeStatic(moon, false); sky.add(moon);\n',
)

# Freeze static island meshes, tree, pond, stones, tufts, pebbles, floaters instanced meshes, and cloud instanced meshes
replace(
    '  var grassTop = flatLambert(new THREE.CylinderGeometry(5, 5, 0.5, 40, 1), 0xa9dcb2);\n'
    '  island.add(grassTop);\n'
    '  var dirt = flatLambert(new THREE.CylinderGeometry(5.04, 4.7, 0.7, 20, 1), 0xe6b8a2);\n'
    '  dirt.position.y = -0.6; island.add(dirt);\n'
    '  var rockGeo = new THREE.ConeGeometry(4.7, 5.4, 12, 4);\n'
    '  rockGeo.rotateX(Math.PI);\n'
    '  jitter(rockGeo, 0.7, 2.6);\n'
    '  var rock = flatLambert(rockGeo, 0xc6a0c0);\n'
    '  rock.position.y = -0.95 - 2.7; island.add(rock);\n',
    '  var grassTop = flatLambert(new THREE.CylinderGeometry(5, 5, 0.5, 40, 1), 0xa9dcb2);\n'
    '  freezeStatic(grassTop, true); island.add(grassTop);\n'
    '  var dirt = flatLambert(new THREE.CylinderGeometry(5.04, 4.7, 0.7, 20, 1), 0xe6b8a2);\n'
    '  dirt.position.y = -0.6; freezeStatic(dirt, false); island.add(dirt);\n'
    '  var rockGeo = new THREE.ConeGeometry(4.7, 5.4, 12, 4);\n'
    '  rockGeo.rotateX(Math.PI);\n'
    '  jitter(rockGeo, 0.7, 2.6);\n'
    '  var rock = flatLambert(rockGeo, 0xc6a0c0);\n'
    '  rock.position.y = -0.95 - 2.7; freezeStatic(rock, false); island.add(rock);\n',
)

replace(
    '  floaterConeInst.frustumCulled = false; floaterCapInst.frustumCulled = false;\n'
    '  scene.add(floaterConeInst); scene.add(floaterCapInst);\n',
    '  floaterConeInst.frustumCulled = false; floaterCapInst.frustumCulled = false;\n'
    '  freezeStatic(floaterConeInst, true); freezeStatic(floaterCapInst, true);\n'
    '  scene.add(floaterConeInst); scene.add(floaterCapInst);\n',
)

replace(
    '    var fr = new THREE.Group();\n'
    '    var s = rand(0.5, 0.9); fr.scale.set(s, s, s);\n',
    '    var fr = new THREE.Group();\n'
    '    fr.matrixAutoUpdate = false;\n'
    '    var s = rand(0.5, 0.9); fr.scale.set(s, s, s);\n',
)

replace(
    '    var trunk = flatLambert(new THREE.CylinderGeometry(0.12, 0.22, 1.6, 6), 0xa9846f);\n'
    '    trunk.position.y = 0.8; tree.add(trunk);\n',
    '    var trunk = flatLambert(new THREE.CylinderGeometry(0.12, 0.22, 1.6, 6), 0xa9846f);\n'
    '    trunk.position.y = 0.8; freezeStatic(trunk, false); tree.add(trunk);\n',
)
replace(
    '      b.rotation.set(rand(0, 3), rand(0, 3), 0);\n'
    '      tree.add(b);\n',
    '      b.rotation.set(rand(0, 3), rand(0, 3), 0);\n'
    '      freezeStatic(b, false); tree.add(b);\n',
)
replace(
    '    tree.position.set(TREE.x, TOP_Y, TREE.z);\n'
    '    island.add(tree);\n',
    '    tree.position.set(TREE.x, TOP_Y, TREE.z);\n'
    '    freezeStatic(tree, false); island.add(tree);\n',
)
replace(
    '    pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, TOP_Y + 0.01, POND.z);\n'
    '    island.add(pond);\n',
    '    pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, TOP_Y + 0.01, POND.z);\n'
    '    freezeStatic(pond, false); island.add(pond);\n',
)
replace(
    '    stoneInst.instanceMatrix.needsUpdate = true;\n'
    '    island.add(stoneInst);\n',
    '    stoneInst.instanceMatrix.needsUpdate = true;\n'
    '    freezeStatic(stoneInst, true); island.add(stoneInst);\n',
)
replace(
    '    island.add(tufts);\n',
    '    freezeStatic(tufts, true); island.add(tufts);\n',
)
replace(
    '    pebbleInst.instanceMatrix.needsUpdate = true;\n'
    '    island.add(pebbleInst);\n',
    '    pebbleInst.instanceMatrix.needsUpdate = true;\n'
    '    freezeStatic(pebbleInst, true); island.add(pebbleInst);\n',
)
replace(
    '      inst.instanceMatrix.needsUpdate = true;\n'
    '      c.add(inst);\n',
    '      inst.instanceMatrix.needsUpdate = true;\n'
    '      freezeStatic(inst, true); c.add(inst);\n',
)

# Freeze static identity world-space point clouds (ff, sp)
replace(
    '    o.points = new THREE.Points(g, pointMat);\n'
    '    o.points.frustumCulled = false;\n'
    '    scene.add(o.points);\n',
    '    o.points = new THREE.Points(g, pointMat);\n'
    '    o.points.frustumCulled = false;\n'
    '    freezeStatic(o.points, true);\n'
    '    scene.add(o.points);\n',
)

# Freeze static identity weather pools (petals, rain) and bird instanced meshes in gameplay.js
replace(
    '    petals = new T.InstancedMesh(pg, pm, PN); petals.frustumCulled = false; petals.count = 0;\n',
    '    petals = new T.InstancedMesh(pg, pm, PN); petals.frustumCulled = false; petals.count = 0;\n'
    '    petals.updateMatrix(); petals.matrixAutoUpdate = false; petals._identityLocal = true;\n',
)
replace(
    '    rain.frustumCulled = false; rain.visible = false; H.scene.add(rain);\n',
    '    rain.frustumCulled = false; rain.visible = false;\n'
    '    rain.updateMatrix(); rain.matrixAutoUpdate = false; rain._identityLocal = true; H.scene.add(rain);\n',
)
replace(
    '    H.island.add(birdBodyInst); H.island.add(birdBeakInst); H.island.add(birdWingInst);\n',
    '    birdBodyInst.updateMatrix(); birdBodyInst.matrixAutoUpdate = false; birdBodyInst._identityLocal = true;\n'
    '    birdBeakInst.updateMatrix(); birdBeakInst.matrixAutoUpdate = false; birdBeakInst._identityLocal = true;\n'
    '    birdWingInst.updateMatrix(); birdWingInst.matrixAutoUpdate = false; birdWingInst._identityLocal = true;\n'
    '    H.island.add(birdBodyInst); H.island.add(birdBeakInst); H.island.add(birdWingInst);\n',
)

# Butterflies: syncBatch already calls updateMatrix() on b.g, b.wl, b.wr; disable redundant matrixAutoUpdate on them
# and freeze static identity bodyInst & glowWingInst (wingInstFar/Near update their own position for depth split)
replace(
    '    bodyInst = new T.InstancedMesh(bodyHeadGeo, bodyMat, MAX_BATCH_BF);\n'
    '    bodyInst.frustumCulled = false; bodyInst.count = 0; bodyInst.visible = false;\n'
    '    H.scene.add(bodyInst);\n',
    '    bodyInst = new T.InstancedMesh(bodyHeadGeo, bodyMat, MAX_BATCH_BF);\n'
    '    bodyInst.frustumCulled = false; bodyInst.count = 0; bodyInst.visible = false;\n'
    '    bodyInst.updateMatrix(); bodyInst.matrixAutoUpdate = false; bodyInst._identityLocal = true;\n'
    '    H.scene.add(bodyInst);\n',
)
replace(
    '      glowWingInst = new T.InstancedMesh(gGeo, makeWingArrayMat(arrTex, 0.55, 0.0, true), MAX_BATCH_BF * 2);\n'
    '      glowWingInst.frustumCulled = false; glowWingInst.renderOrder = 2; glowWingInst.count = 0; glowWingInst.visible = false;\n'
    '      H.scene.add(glowWingInst);\n',
    '      glowWingInst = new T.InstancedMesh(gGeo, makeWingArrayMat(arrTex, 0.55, 0.0, true), MAX_BATCH_BF * 2);\n'
    '      glowWingInst.frustumCulled = false; glowWingInst.renderOrder = 2; glowWingInst.count = 0; glowWingInst.visible = false;\n'
    '      glowWingInst.updateMatrix(); glowWingInst.matrixAutoUpdate = false; glowWingInst._identityLocal = true;\n'
    '      H.scene.add(glowWingInst);\n',
)
replace(
    '    var g = new T.Group(), wl = new T.Group(), wr = new T.Group();\n'
    '    g.rotation.order = \'YXZ\';\n'
    '    wl.scale.x = -1; g.add(wl); g.add(wr);\n',
    '    var g = new T.Group(), wl = new T.Group(), wr = new T.Group();\n'
    '    g.rotation.order = \'YXZ\';\n'
    '    g.matrixAutoUpdate = false; wl.matrixAutoUpdate = false; wr.matrixAutoUpdate = false;\n'
    '    wl.scale.x = -1; g.add(wl); g.add(wr);\n',
)
# Ensure rare butterfly halo sprite gets updated matrixWorld when syncBatch updates b.g.matrix
replace(
    '      b.g.updateMatrix();\n'
    '      bodyInst.setMatrixAt(bi++, b.g.matrix);\n',
    '      b.g.updateMatrix();\n'
    '      if (b.halo) b.g.matrixWorldNeedsUpdate = true;\n'
    '      bodyInst.setMatrixAt(bi++, b.g.matrix);\n',
)
