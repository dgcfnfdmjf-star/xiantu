"""Hotspot 5: Partial/active-range bufferSubData uploads for particles & dynamic instances, disable sync shader error stalls + precompile, and smooth WebAudio scheduler ticks."""

# 1. Disable synchronous gl.getProgramInfoLog / getShaderInfoLog stalls in production WebGLRenderer
#    and precompile initial scene programs on DOMContentLoaded (after domInteractive).
replace(
    '  renderer.setPixelRatio(DPR);\n'
    '  window.__l3Render = renderer; // for __l3Cutscene\n',
    '  renderer.debug.checkShaderErrors = false;\n'
    '  renderer.setPixelRatio(DPR);\n'
    '  window.__l3Render = renderer; // for __l3Cutscene\n',
)

# 2. Fireflies (ff) & Sparkles (sp): only upload attributes that actually changed, and restrict
#    upload & drawRange to the active particle range (eliminating static aColor/aSize re-uploads).
replace(
    '    o.flush = function () {\n'
    '      g.attributes.position.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;\n'
    '      g.attributes.aSize.needsUpdate = true; g.attributes.aColor.needsUpdate = true;\n'
    '    };\n',
    '    o.flush = function (count, dirtySize, dirtyColor) {\n'
    '      var nUp = count !== undefined ? count : n;\n'
    '      if (nUp <= 0) return;\n'
    '      var ap = g.attributes.position, aa = g.attributes.aAlpha;\n'
    '      ap.updateRange.offset = 0; ap.updateRange.count = nUp * 3; ap.needsUpdate = true;\n'
    '      aa.updateRange.offset = 0; aa.updateRange.count = nUp; aa.needsUpdate = true;\n'
    '      if (dirtySize) { var as = g.attributes.aSize; as.updateRange.offset = 0; as.updateRange.count = nUp; as.needsUpdate = true; }\n'
    '      if (dirtyColor) { var ac = g.attributes.aColor; ac.updateRange.offset = 0; ac.updateRange.count = nUp * 3; ac.needsUpdate = true; }\n'
    '    };\n',
)

# Track sparkle color dirty bounds inside emitSpark()
replace(
    '  var spCursor = 0;\n'
    '  function emitSpark(x, y, z, vx, vy, vz, life, size, col) {\n'
    '    var i = spCursor; spCursor = (spCursor + 1) % MAX_SPARKS;\n'
    '    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;\n'
    '    spVel[i * 3] = vx; spVel[i * 3 + 1] = vy; spVel[i * 3 + 2] = vz;\n'
    '    spLife[i] = life; spMax[i] = life; spBase[i] = size;\n'
    '    sp.color[i * 3] = col.r; sp.color[i * 3 + 1] = col.g; sp.color[i * 3 + 2] = col.b;\n'
    '  }\n',
    '  var spCursor = 0, spColMin = 1e9, spColMax = -1, spPrevHi = 0;\n'
    '  function emitSpark(x, y, z, vx, vy, vz, life, size, col) {\n'
    '    var i = spCursor; spCursor = (spCursor + 1) % MAX_SPARKS;\n'
    '    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;\n'
    '    spVel[i * 3] = vx; spVel[i * 3 + 1] = vy; spVel[i * 3 + 2] = vz;\n'
    '    spLife[i] = life; spMax[i] = life; spBase[i] = size;\n'
    '    sp.color[i * 3] = col.r; sp.color[i * 3 + 1] = col.g; sp.color[i * 3 + 2] = col.b;\n'
    '    if (i < spColMin) spColMin = i;\n'
    '    if (i > spColMax) spColMax = i;\n'
    '  }\n',
)

# Fireflies: only update & upload active/fading fireflies (position + aAlpha only; aSize/aColor are static!)
replace(
    '    for (i = 0; i < MAX_FIREFLIES; i++) {\n'
    '      var d = ffData[i];\n'
    '      d.on += ((i < active ? 1 : 0) - d.on) * Math.min(1, dt * 0.5);\n'
    '      var th = d.th + d.w * t;\n'
    '      var nx = Math.cos(th) * d.r + Math.sin(t * d.a1 + d.p1) * 0.45;\n'
    '      var ny = d.y + iy + Math.sin(t * d.a2 + d.p2) * 0.35;\n'
    '      var nz = Math.sin(th) * d.r + Math.cos(t * d.a3 + d.p3) * 0.45;\n'
    '      var ak = clamp(attract.k * 1.4 - d.delay, 0, 1);\n'
    '      if (ak > 0) {\n'
    '        var oa = t * d.orbitW + d.p1;\n'
    '        nx = lerp(nx, attract.p.x + Math.cos(oa) * d.orbit, ak);\n'
    '        ny = lerp(ny, attract.p.y + Math.sin(t * d.a2 * 2 + d.p2) * 0.3 * d.orbit, ak);\n'
    '        nz = lerp(nz, attract.p.z + Math.sin(oa) * d.orbit, ak);\n'
    '      }\n'
    '      ff.pos[i * 3] = nx; ff.pos[i * 3 + 1] = ny; ff.pos[i * 3 + 2] = nz;\n'
    '      var bl = 0.5 + 0.5 * Math.sin(t * d.blink + d.p3);\n'
    '      ff.alpha[i] = d.on * (0.25 + 0.75 * bl * bl * bl) * (0.75 + nightMix * 0.35);\n'
    '    }\n'
    '    ff.flush();\n',
    '    var ffCount = 0;\n'
    '    for (i = 0; i < MAX_FIREFLIES; i++) {\n'
    '      var d = ffData[i], tgt = i < active ? 1 : 0;\n'
    '      if (tgt === 0 && d.on <= 1e-4) { ff.alpha[i] = 0; continue; }\n'
    '      d.on += (tgt - d.on) * Math.min(1, dt * 0.5);\n'
    '      if (tgt === 0 && d.on <= 1e-4) { d.on = 0; ff.alpha[i] = 0; continue; }\n'
    '      var th = d.th + d.w * t;\n'
    '      var nx = Math.cos(th) * d.r + Math.sin(t * d.a1 + d.p1) * 0.45;\n'
    '      var ny = d.y + iy + Math.sin(t * d.a2 + d.p2) * 0.35;\n'
    '      var nz = Math.sin(th) * d.r + Math.cos(t * d.a3 + d.p3) * 0.45;\n'
    '      var ak = clamp(attract.k * 1.4 - d.delay, 0, 1);\n'
    '      if (ak > 0) {\n'
    '        var oa = t * d.orbitW + d.p1;\n'
    '        nx = lerp(nx, attract.p.x + Math.cos(oa) * d.orbit, ak);\n'
    '        ny = lerp(ny, attract.p.y + Math.sin(t * d.a2 * 2 + d.p2) * 0.3 * d.orbit, ak);\n'
    '        nz = lerp(nz, attract.p.z + Math.sin(oa) * d.orbit, ak);\n'
    '      }\n'
    '      ff.pos[i * 3] = nx; ff.pos[i * 3 + 1] = ny; ff.pos[i * 3 + 2] = nz;\n'
    '      var bl = 0.5 + 0.5 * Math.sin(t * d.blink + d.p3);\n'
    '      ff.alpha[i] = d.on * (0.25 + 0.75 * bl * bl * bl) * (0.75 + nightMix * 0.35);\n'
    '      ffCount = i + 1;\n'
    '    }\n'
    '    ff.geo.setDrawRange(0, ffCount);\n'
    '    ff.points.visible = ffCount > 0;\n'
    '    if (ffCount > 0) ff.flush(ffCount, false, false);\n',
)

# Sparkles: upload only live dirty range [spMin..spMax], upload aColor only when emitSpark wrote new sparks
replace(
    '    // Sparkles\n'
    '    var spAlive = 0;\n'
    '    for (i = 0; i < MAX_SPARKS; i++) {\n'
    '      if (spLife[i] <= 0) { sp.alpha[i] = 0; continue; }\n'
    '      spAlive++;\n'
    '      spLife[i] -= dt;\n'
    '      var j = i * 3;\n'
    '      spVel[j + 1] -= dt * 0.35;\n'
    '      spVel[j] *= 0.985; spVel[j + 2] *= 0.985;\n'
    '      sp.pos[j] += spVel[j] * dt; sp.pos[j + 1] += spVel[j + 1] * dt; sp.pos[j + 2] += spVel[j + 2] * dt;\n'
    '      if (sp.pos[j + 1] < iy + TOP_Y + 0.03 && sp.pos[j] * sp.pos[j] + sp.pos[j + 2] * sp.pos[j + 2] < 25) { sp.pos[j + 1] = iy + TOP_Y + 0.03; spVel[j + 1] = 0; }\n'
    '      var lf = Math.max(0, spLife[i] / spMax[i]);\n'
    '      sp.alpha[i] = lf * (0.7 + 0.3 * Math.sin(t * 20 + i));\n'
    '      sp.size[i] = spBase[i] * (0.5 + lf * 0.7);\n'
    '    }\n'
    '    sp.points.visible = spAlive > 0;\n'
    '    if (spAlive > 0) sp.flush();\n',
    '    // Sparkles (partial dirty-range upload + drawRange)\n'
    '    var spAlive = 0, spDirtyMin = MAX_SPARKS, spDirtyMax = -1;\n'
    '    for (i = 0; i < MAX_SPARKS; i++) {\n'
    '      if (spLife[i] <= 0) {\n'
    '        if (sp.alpha[i] !== 0) { sp.alpha[i] = 0; if (i < spDirtyMin) spDirtyMin = i; if (i > spDirtyMax) spDirtyMax = i; }\n'
    '        continue;\n'
    '      }\n'
    '      spAlive++;\n'
    '      if (i < spDirtyMin) spDirtyMin = i; if (i > spDirtyMax) spDirtyMax = i;\n'
    '      spLife[i] -= dt;\n'
    '      var j = i * 3;\n'
    '      spVel[j + 1] -= dt * 0.35;\n'
    '      spVel[j] *= 0.985; spVel[j + 2] *= 0.985;\n'
    '      sp.pos[j] += spVel[j] * dt; sp.pos[j + 1] += spVel[j + 1] * dt; sp.pos[j + 2] += spVel[j + 2] * dt;\n'
    '      if (sp.pos[j + 1] < iy + TOP_Y + 0.03 && sp.pos[j] * sp.pos[j] + sp.pos[j + 2] * sp.pos[j + 2] < 25) { sp.pos[j + 1] = iy + TOP_Y + 0.03; spVel[j + 1] = 0; }\n'
    '      var lf = Math.max(0, spLife[i] / spMax[i]);\n'
    '      sp.alpha[i] = lf * (0.7 + 0.3 * Math.sin(t * 20 + i));\n'
    '      sp.size[i] = spBase[i] * (0.5 + lf * 0.7);\n'
    '    }\n'
    '    var spHi = spAlive > 0 ? spDirtyMax + 1 : 0;\n'
    '    sp.geo.setDrawRange(0, spHi);\n'
    '    sp.points.visible = spAlive > 0;\n'
    '    if (spAlive > 0 && spDirtyMax >= spDirtyMin) {\n'
    '      var spSpan = spDirtyMax - spDirtyMin + 1;\n'
    '      var spP = sp.geo.attributes.position, spA = sp.geo.attributes.aAlpha, spS = sp.geo.attributes.aSize;\n'
    '      spP.updateRange.offset = spDirtyMin * 3; spP.updateRange.count = spSpan * 3; spP.needsUpdate = true;\n'
    '      spA.updateRange.offset = spDirtyMin; spA.updateRange.count = spSpan; spA.needsUpdate = true;\n'
    '      spS.updateRange.offset = spDirtyMin; spS.updateRange.count = spSpan; spS.needsUpdate = true;\n'
    '      if (spColMax >= spColMin) {\n'
    '        var spC = sp.geo.attributes.aColor;\n'
    '        spC.updateRange.offset = spColMin * 3; spC.updateRange.count = (spColMax - spColMin + 1) * 3; spC.needsUpdate = true;\n'
    '        spColMin = 1e9; spColMax = -1;\n'
    '      }\n'
    '    }\n',
)

# 3. Restrict updateRange on dynamic InstancedMesh uploads (petals, floaters, butterflies)
#    and skip unchanged bird body/beak + unchanged butterfly aSlice bufferSubData uploads!
replace(
    '    if (n) petals.instanceMatrix.needsUpdate = true;\n',
    '    if (n) { petals.instanceMatrix.updateRange.offset = 0; petals.instanceMatrix.updateRange.count = n * 16; petals.instanceMatrix.needsUpdate = true; }\n',
)

replace(
    '    if (flVis > 0) { floaterConeInst.instanceMatrix.needsUpdate = true; floaterCapInst.instanceMatrix.needsUpdate = true; }\n',
    '    if (flVis > 0) {\n'
    '      floaterConeInst.instanceMatrix.updateRange.offset = 0; floaterConeInst.instanceMatrix.updateRange.count = flVis * 16; floaterConeInst.instanceMatrix.needsUpdate = true;\n'
    '      floaterCapInst.instanceMatrix.updateRange.offset = 0; floaterCapInst.instanceMatrix.updateRange.count = flVis * 16; floaterCapInst.instanceMatrix.needsUpdate = true;\n'
    '    }\n',
)

# Birds: skip uploading static birdBodyInst & birdBeakInst when perched and not hopping (-2 bufferSubData/frame!)
replace(
    '      if (birdBodyInst) {\n'
    '        d.g.updateMatrix();\n'
    '        birdBodyInst.setMatrixAt(i, d.g.matrix);\n'
    '        birdBeakInst.setMatrixAt(i, d.g.matrix);\n'
    '        d.wl.updateMatrix(); birdM.multiplyMatrices(d.g.matrix, d.wl.matrix); birdWingInst.setMatrixAt(i * 2, birdM);\n'
    '        d.wr.updateMatrix(); birdM.multiplyMatrices(d.g.matrix, d.wr.matrix); birdWingInst.setMatrixAt(i * 2 + 1, birdM);\n'
    '      }\n'
    '    }\n'
    '    if (birdBodyInst) {\n'
    '      var vis = birds.length > 0 && birds[0].g.visible;\n'
    '      birdBodyInst.visible = birdBeakInst.visible = birdWingInst.visible = vis;\n'
    '      if (vis) {\n'
    '        birdBodyInst.instanceMatrix.needsUpdate = true;\n'
    '        birdBeakInst.instanceMatrix.needsUpdate = true;\n'
    '        birdWingInst.instanceMatrix.needsUpdate = true;\n'
    '      }\n'
    '    }\n',
    '      if (birdBodyInst) {\n'
    '        var moved = !birdSynced || flying || d.hop > 0 || d._wasHop;\n'
    '        d._wasHop = d.hop > 0;\n'
    '        if (moved) {\n'
    '          d.g.updateMatrix();\n'
    '          birdBodyInst.setMatrixAt(i, d.g.matrix);\n'
    '          birdBeakInst.setMatrixAt(i, d.g.matrix);\n'
    '          birdBodyDirty = true;\n'
    '        }\n'
    '        d.wl.updateMatrix(); birdM.multiplyMatrices(d.g.matrix, d.wl.matrix); birdWingInst.setMatrixAt(i * 2, birdM);\n'
    '        d.wr.updateMatrix(); birdM.multiplyMatrices(d.g.matrix, d.wr.matrix); birdWingInst.setMatrixAt(i * 2 + 1, birdM);\n'
    '      }\n'
    '    }\n'
    '    if (birdBodyInst) {\n'
    '      var vis = birds.length > 0 && birds[0].g.visible;\n'
    '      birdBodyInst.visible = birdBeakInst.visible = birdWingInst.visible = vis;\n'
    '      if (vis) {\n'
    '        if (birdBodyDirty) {\n'
    '          birdSynced = true;\n'
    '          birdBodyInst.instanceMatrix.needsUpdate = true;\n'
    '          birdBeakInst.instanceMatrix.needsUpdate = true;\n'
    '        }\n'
    '        birdWingInst.instanceMatrix.needsUpdate = true;\n'
    '      }\n'
    '    }\n',
)
replace(
    '    var flying = t < birdsFly, left = birdsFly - t;\n',
    '    var flying = t < birdsFly, left = birdsFly - t, birdBodyDirty = false;\n',
)

# Butterflies: set updateRange on instanceMatrix & only upload aSlice buffers when slice order actually changes (-2 to -3 bufferSubData/frame!)
replace(
    '    bodyInst.count = bi; bodyInst.visible = bi > 0;\n'
    '    if (bi > 0) bodyInst.instanceMatrix.needsUpdate = true;\n',
    '    bodyInst.count = bi; bodyInst.visible = bi > 0;\n'
    '    if (bi > 0) { bodyInst.instanceMatrix.updateRange.offset = 0; bodyInst.instanceMatrix.updateRange.count = bi * 16; bodyInst.instanceMatrix.needsUpdate = true; }\n',
)
replace(
    '      var wfSl = wingFarSlice.array, wnSl = wingNearSlice.array, gSl = glowSliceAttr.array;\n'
    '      for (i = 0; i < sortedBfs.length; i++) {\n'
    '        b = sortedBfs[i];\n'
    '        var sl = spIndex[b.sp.id] || 0, isFar = b._camD2 > camD2Origin;\n'
    '        b.wl.updateMatrix(); tmpM.multiplyMatrices(b.g.matrix, b.wl.matrix);\n'
    '        if (isFar) { wingInstFar.setMatrixAt(wfi, tmpM); wfSl[wfi++] = sl; }\n'
    '        else { wingInstNear.setMatrixAt(wni, tmpM); wnSl[wni++] = sl; }\n'
    '        if (b.sp.rare) { glowWingInst.setMatrixAt(gi, tmpM); gSl[gi++] = sl; }\n'
    '        b.wr.updateMatrix(); tmpM.multiplyMatrices(b.g.matrix, b.wr.matrix);\n'
    '        if (isFar) { wingInstFar.setMatrixAt(wfi, tmpM); wfSl[wfi++] = sl; }\n'
    '        else { wingInstNear.setMatrixAt(wni, tmpM); wnSl[wni++] = sl; }\n'
    '        if (b.sp.rare) { glowWingInst.setMatrixAt(gi, tmpM); gSl[gi++] = sl; }\n'
    '      }\n'
    '      wingInstFar.count = wfi; wingInstFar.visible = wfi > 0;\n'
    '      if (wfi > 0) { wingInstFar.instanceMatrix.needsUpdate = true; wingFarSlice.needsUpdate = true; }\n'
    '      wingInstNear.count = wni; wingInstNear.visible = wni > 0;\n'
    '      if (wni > 0) { wingInstNear.instanceMatrix.needsUpdate = true; wingNearSlice.needsUpdate = true; }\n'
    '      glowWingInst.count = gi; glowWingInst.visible = gi > 0;\n'
    '      if (gi > 0) { glowWingInst.instanceMatrix.needsUpdate = true; glowSliceAttr.needsUpdate = true; }\n',
    '      var wfSl = wingFarSlice.array, wnSl = wingNearSlice.array, gSl = glowSliceAttr.array;\n'
    '      var wfSlDirty = false, wnSlDirty = false, gSlDirty = false;\n'
    '      for (i = 0; i < sortedBfs.length; i++) {\n'
    '        b = sortedBfs[i];\n'
    '        var sl = spIndex[b.sp.id] || 0, isFar = b._camD2 > camD2Origin;\n'
    '        b.wl.updateMatrix(); tmpM.multiplyMatrices(b.g.matrix, b.wl.matrix);\n'
    '        if (isFar) { wingInstFar.setMatrixAt(wfi, tmpM); if (wfSl[wfi] !== sl) { wfSl[wfi] = sl; wfSlDirty = true; } wfi++; }\n'
    '        else { wingInstNear.setMatrixAt(wni, tmpM); if (wnSl[wni] !== sl) { wnSl[wni] = sl; wnSlDirty = true; } wni++; }\n'
    '        if (b.sp.rare) { glowWingInst.setMatrixAt(gi, tmpM); if (gSl[gi] !== sl) { gSl[gi] = sl; gSlDirty = true; } gi++; }\n'
    '        b.wr.updateMatrix(); tmpM.multiplyMatrices(b.g.matrix, b.wr.matrix);\n'
    '        if (isFar) { wingInstFar.setMatrixAt(wfi, tmpM); if (wfSl[wfi] !== sl) { wfSl[wfi] = sl; wfSlDirty = true; } wfi++; }\n'
    '        else { wingInstNear.setMatrixAt(wni, tmpM); if (wnSl[wni] !== sl) { wnSl[wni] = sl; wnSlDirty = true; } wni++; }\n'
    '        if (b.sp.rare) { glowWingInst.setMatrixAt(gi, tmpM); if (gSl[gi] !== sl) { gSl[gi] = sl; gSlDirty = true; } gi++; }\n'
    '      }\n'
    '      if (wfi !== wingInstFar._prevCount) { wingInstFar._prevCount = wfi; wfSlDirty = true; }\n'
    '      if (wni !== wingInstNear._prevCount) { wingInstNear._prevCount = wni; wnSlDirty = true; }\n'
    '      if (gi !== glowWingInst._prevCount) { glowWingInst._prevCount = gi; gSlDirty = true; }\n'
    '      wingInstFar.count = wfi; wingInstFar.visible = wfi > 0;\n'
    '      if (wfi > 0) {\n'
    '        wingInstFar.instanceMatrix.updateRange.offset = 0; wingInstFar.instanceMatrix.updateRange.count = wfi * 16; wingInstFar.instanceMatrix.needsUpdate = true;\n'
    '        if (wfSlDirty) { wingFarSlice.updateRange.offset = 0; wingFarSlice.updateRange.count = wfi; wingFarSlice.needsUpdate = true; }\n'
    '      }\n'
    '      wingInstNear.count = wni; wingInstNear.visible = wni > 0;\n'
    '      if (wni > 0) {\n'
    '        wingInstNear.instanceMatrix.updateRange.offset = 0; wingInstNear.instanceMatrix.updateRange.count = wni * 16; wingInstNear.instanceMatrix.needsUpdate = true;\n'
    '        if (wnSlDirty) { wingNearSlice.updateRange.offset = 0; wingNearSlice.updateRange.count = wni; wingNearSlice.needsUpdate = true; }\n'
    '      }\n'
    '      glowWingInst.count = gi; glowWingInst.visible = gi > 0;\n'
    '      if (gi > 0) {\n'
    '        glowWingInst.instanceMatrix.updateRange.offset = 0; glowWingInst.instanceMatrix.updateRange.count = gi * 16; glowWingInst.instanceMatrix.needsUpdate = true;\n'
    '        if (gSlDirty) { glowSliceAttr.updateRange.offset = 0; glowSliceAttr.updateRange.count = gi; glowSliceAttr.needsUpdate = true; }\n'
    '      }\n',
)

# 4. Precompile common shaders once before the first frame (after DOMContentLoaded when deferred by perf-lazyload)
_deferred_frame = (
    '  if (document.readyState === \'loading\') document.addEventListener(\'DOMContentLoaded\', frame, { once: true });\n'
    '  else frame();\n'
)
if _deferred_frame in html:
    replace(
        _deferred_frame,
        '  function bootRender() {\n'
        '    try { renderer.compile(scene, camera); } catch (e) {}\n'
        '    frame();\n'
        '  }\n'
        '  if (document.readyState === \'loading\') document.addEventListener(\'DOMContentLoaded\', bootRender, { once: true });\n'
        '  else bootRender();\n',
    )
else:
    replace(
        '  onFlowerCountChanged();\n'
        '  frame();\n',
        '  onFlowerCountChanged();\n'
        '  try { renderer.compile(scene, camera); } catch (e) {}\n'
        '  frame();\n',
    )

# 5. Smooth WebAudio look-ahead scheduler: reduce timer wakeup frequency (25ms -> 45ms, still well under 150ms lookahead)
#    and cap real-time scheduling burst to 2 steps/tick so slow frames never cause a 50ms audio node creation spike.
replace(
    '  var timer = null, stopTimer = null, LOOKAHEAD = 0.15, TICK = 25;\n',
    '  var timer = null, stopTimer = null, LOOKAHEAD = 0.15, TICK = 45;\n',
)
replace(
    '      while (p.next < horizon && p.next < p.until) {\n'
    '        var s = p.step % 16, bar = Math.floor(p.step / 16);\n',
    '      var stepBudget = ctx.startRendering ? 64 : 2;\n'
    '      while (stepBudget-- > 0 && p.next < horizon && p.next < p.until) {\n'
    '        var s = p.step % 16, bar = Math.floor(p.step / 16);\n',
)
