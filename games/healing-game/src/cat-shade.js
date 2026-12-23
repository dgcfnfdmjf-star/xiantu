/* cat-shade.js — Dynamic single-draw-call contact shadows for cats and yarn balls (Three.js r128, ES5).
 *
 * Each chapter / cutscene owns one batched RGBA-vertex-color quad mesh attached to its island ground
 * group (never under a cat root, so raycasting, bounding boxes and bounds() probes stay untouched).
 * Capacity: 12 cats (up to 5 quads each: 1 body + 4 paws, or 1 body + 2 front paws + 1 merged hip
 * when seated) + 12 yarn balls (1 quad each) = 72 quads / 144 triangles max.
 */
(function (window, document) {
  'use strict';

  var T = window.THREE;
  var MAX_QUADS = 72;
  var Y_BIAS = 0.0035;
  var REF_HEIGHT = 0.708 * 1.3;
  var PAW_ORDER = ['FrontPawL', 'FrontPawR', 'RearPawL', 'RearPawR'];

  var plateauTex = null;
  var pawCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var byTag = {};

  // Reusable scratch objects (zero per-frame allocations)
  var matCat = null, vecA = null, vecB = null, vecRest = null, chain = [];

  function ensureScratch() {
    if (!matCat && T) {
      matCat = new T.Matrix4();
      vecA = new T.Vector3();
      vecB = new T.Vector3();
      vecRest = new T.Vector3();
    }
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(lo, hi, x) {
    var u = clamp((x - lo) / (hi - lo), 0, 1);
    return u * u * (3 - 2 * u);
  }
  function pawFade(lift) {
    if (lift <= 0.002) return 1;
    if (lift >= 0.025) return 0;
    return 1 - smooth(0.002, 0.025, lift);
  }
  function sampleGroundY(groundY, x, z) {
    return typeof groundY === 'function' ? groundY(x, z) : groundY;
  }

  /* ---- Dedicated 64x64 flat-top radial gradient texture (never reuse glowTex) ---- */
  function getTexture() {
    if (plateauTex) return plateauTex;
    var cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    var g = cv.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0.0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    gr.addColorStop(0.60, 'rgba(255,255,255,0.50)');
    gr.addColorStop(0.82, 'rgba(255,255,255,0.13)');
    gr.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    plateauTex = new T.CanvasTexture(cv);
    return plateauTex;
  }

  /* ---- Cache the 4 paw sole centroids once per GLB template geometry ---- */
  function getPawData(pose) {
    if (!pose || !pose.parts || !pose.parts.length) return null;
    var part = null, i;
    for (i = 0; i < pose.parts.length; i++) {
      var p = pose.parts[i];
      if (p && p.isSkinnedMesh && p.geometry && p.geometry.attributes &&
          p.geometry.attributes.l2SeatPosition && p.geometry.attributes.skinIndex && p.skeleton) {
        part = p;
        break;
      }
    }
    if (!part) return null;
    if (pawCache) {
      var cached = pawCache.get(part.geometry);
      if (cached) return cached;
    }

    var geo = part.geometry, pos = geo.attributes.position, seat = geo.attributes.l2SeatPosition;
    var si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index;
    var bones = part.skeleton.bones, invs = part.skeleton.boneInverses;
    var buckets = { FrontPawL: [], FrontPawR: [], RearPawL: [], RearPawR: [] };
    var boneIdx = {};
    for (i = 0; i < bones.length; i++) {
      var bKey = bones[i].name.replace(/[^a-zA-Z]/g, '');
      if (buckets[bKey]) boneIdx[bKey] = i;
    }

    var seen = new Uint8Array(pos.count);
    var total = idx ? idx.count : pos.count;
    for (i = 0; i < total; i++) {
      var v = idx ? idx.getX(i) : i;
      if (seen[v]) continue;
      seen[v] = 1;
      for (var c = 0; c < 4; c++) {
        var w = c === 0 ? sw.getX(v) : c === 1 ? sw.getY(v) : c === 2 ? sw.getZ(v) : sw.getW(v);
        if (w <= 0.98) continue;
        var bi = c === 0 ? si.getX(v) : c === 1 ? si.getY(v) : c === 2 ? si.getZ(v) : si.getW(v);
        var bk = bones[bi] && bones[bi].name.replace(/[^a-zA-Z]/g, '');
        if (buckets[bk]) {
          buckets[bk].push({ v: v, y: pos.getY(v) });
          break;
        }
      }
    }

    ensureScratch();
    var result = [];
    for (i = 0; i < PAW_ORDER.length; i++) {
      var name = PAW_ORDER[i], list = buckets[name];
      if (!list.length || boneIdx[name] === undefined) return null;
      list.sort(function (a, b) { return a.y - b.y; });
      var take = Math.min(8, list.length);
      var sx = 0, sy = 0, sz = 0, px = 0, py = 0, pz = 0;
      for (var j = 0; j < take; j++) {
        var vi = list[j].v;
        sx += seat.getX(vi); sy += seat.getY(vi); sz += seat.getZ(vi);
        px += pos.getX(vi); py += pos.getY(vi); pz += pos.getZ(vi);
      }
      sx /= take; sy /= take; sz /= take;
      px /= take; py /= take; pz /= take;
      vecA.set(px, py, pz).applyMatrix4(invs[boneIdx[name]]);
      var lead = (2 * smooth(-0.06, 0.115, sz) - 1) * (1 - smooth(0.25, 0.42, sy));
      result.push({
        name: name,
        front: i < 2,
        side: i % 2 === 0 ? -1 : 1,
        sx: sx, sy: sy, sz: sz,
        restY: py,
        bx: vecA.x, by: vecA.y, bz: vecA.z,
        lead: lead
      });
    }
    if (pawCache) pawCache.set(part.geometry, result);
    return result;
  }

  /* ---- Compose local matrix from leaf node up to rootObj (island space) ---- */
  function composeToRoot(leaf, rootObj, outMat) {
    chain.length = 0;
    var cur = leaf;
    while (cur) {
      chain.push(cur);
      if (cur === rootObj) break;
      cur = cur.parent;
    }
    outMat.identity();
    for (var i = chain.length - 1; i >= 0; i--) {
      chain[i].updateMatrix();
      outMat.multiply(chain[i].matrix);
    }
  }

  /* ---- Evaluate one GLB paw sole in island space, matching GardenCatPose + skinning ---- */
  function evalGlbPaw(paw, pose, stand, mat, out) {
    var rx = paw.sx, ry = paw.sy, rz = paw.sz;
    if (stand < 1 && paw.front) {
      var uPaws = pose.uPaws && pose.uPaws.value;
      var uMotion = pose.uMotion && pose.uMotion.value;
      var swing = uPaws ? (paw.side < 0 ? uPaws.x : uPaws.y) : 0;
      if (swing > 0) {
        var dy = ry - 0.174, dz = rz - 0.115, sn = Math.sin(swing), cs = Math.cos(swing);
        ry = 0.174 + cs * dy + sn * (dz + 0.016);
        rz = 0.115 - sn * dy + cs * dz;
      }
      rz += (uPaws ? uPaws.z : 0) + Math.max(0, paw.side * (uMotion ? uMotion.y : 0));
    }
    if (stand > 0) {
      var bone = pose.bones && pose.bones[paw.name];
      if (bone) {
        vecB.set(paw.bx * bone.scale.x, paw.by * bone.scale.y, paw.bz * bone.scale.z)
          .applyQuaternion(bone.quaternion)
          .add(bone.position);
      } else {
        vecB.set(rx, ry, rz);
      }
    }
    if (stand <= 0) {
      out.set(rx, ry, rz);
    } else if (stand >= 1) {
      out.copy(vecB);
    } else {
      var w = stand + 0.52 * stand * (1 - stand) * paw.lead;
      out.set(rx + (vecB.x - rx) * w, ry + (vecB.y - ry) * w, rz + (vecB.z - rz) * w);
    }
    out.applyMatrix4(mat);
    return out;
  }

  function create(parent, color, opts) {
    if (!T || !parent) return null;
    ensureScratch();
    opts = opts || {};

    var pos = new Float32Array(MAX_QUADS * 4 * 3);
    var uv = new Float32Array(MAX_QUADS * 4 * 2);
    var col = new Float32Array(MAX_QUADS * 4 * 4);
    var idx = new Uint16Array(MAX_QUADS * 6);

    for (var q = 0; q < MAX_QUADS; q++) {
      var uo = q * 8;
      uv[uo]     = 0; uv[uo + 1] = 0;
      uv[uo + 2] = 1; uv[uo + 3] = 0;
      uv[uo + 4] = 1; uv[uo + 5] = 1;
      uv[uo + 6] = 0; uv[uo + 7] = 1;

      var co = q * 16;
      for (var v = 0; v < 4; v++) {
        col[co + v * 4]     = 1;
        col[co + v * 4 + 1] = 1;
        col[co + v * 4 + 2] = 1;
        col[co + v * 4 + 3] = 0;
      }

      var io = q * 6, vo = q * 4;
      idx[io]     = vo;
      idx[io + 1] = vo + 2;
      idx[io + 2] = vo + 1;
      idx[io + 3] = vo;
      idx[io + 4] = vo + 3;
      idx[io + 5] = vo + 2;
    }

    var geo = new T.BufferGeometry();
    var posAttr = new T.BufferAttribute(pos, 3);
    var uvAttr = new T.BufferAttribute(uv, 2);
    var colAttr = new T.BufferAttribute(col, 4);
    if (T.DynamicDrawUsage !== undefined) {
      if (posAttr.setUsage) posAttr.setUsage(T.DynamicDrawUsage);
      if (colAttr.setUsage) colAttr.setUsage(T.DynamicDrawUsage);
    }
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setAttribute('color', colAttr);
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);

    var mat = new T.MeshBasicMaterial({
      color: color !== undefined ? color : 0x2f3b52,
      map: getTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    var mesh = new T.Mesh(geo, mat);
    mesh.name = opts.name || 'cat-contact-shade';
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);

    var count = 0;

    function pushQuad(x, y, z, yaw, hw, hl, alpha) {
      if (count >= MAX_QUADS || alpha <= 0.004 || hw <= 0 || hl <= 0) return;
      var cs = Math.cos(yaw), sn = Math.sin(yaw);
      var po = count * 12, co = count * 16;

      // (-1, -1)
      pos[po]     = x - hw * cs - hl * sn; pos[po + 1]  = y; pos[po + 2]  = z + hw * sn - hl * cs;
      // (+1, -1)
      pos[po + 3] = x + hw * cs - hl * sn; pos[po + 4]  = y; pos[po + 5]  = z - hw * sn - hl * cs;
      // (+1, +1)
      pos[po + 6] = x + hw * cs + hl * sn; pos[po + 7]  = y; pos[po + 8]  = z - hw * sn + hl * cs;
      // (-1, +1)
      pos[po + 9] = x - hw * cs + hl * sn; pos[po + 10] = y; pos[po + 11] = z + hw * sn + hl * cs;

      col[co + 3] = alpha;
      col[co + 7] = alpha;
      col[co + 11] = alpha;
      col[co + 15] = alpha;
      count++;
    }

    function begin() {
      count = 0;
    }

    function end() {
      geo.setDrawRange(0, count * 6);
      mesh.visible = count > 0;
      if (count > 0) {
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      }
    }

    function hide() {
      count = 0;
      geo.setDrawRange(0, 0);
      mesh.visible = false;
    }

    function addCat(rootObj, owner, groundY, catOpts) {
      if (!rootObj || !rootObj.visible) return;
      if (owner && owner.dead) return;
      catOpts = catOpts || {};

      var fadeAlpha = catOpts.fade !== undefined ? clamp(catOpts.fade, 0, 1)
        : (owner && owner.fade !== undefined ? clamp(owner.fade, 0, 1) : 1);
      if (fadeAlpha <= 0.01) return;

      var rx = rootObj.position.x, rz = rootObj.position.z;
      var gy = sampleGroundY(groundY, rx, rz);
      var airY = catOpts.airY !== undefined ? Math.max(0, catOpts.airY)
        : (owner && typeof owner.y === 'number' ? Math.max(0, owner.y)
          : Math.max(0, rootObj.position.y - gy));
      var air = clamp(airY / 0.25, 0, 1);
      var airSpread = 1 + 0.15 * air;
      var airFade = 1 - 0.70 * air;

      var pose = owner && owner.catPose;
      var pawData = pose ? getPawData(pose) : null;

      if (pose && pawData && owner.catModel) {
        composeToRoot(owner.catModel, rootObj, matCat);
        var stand = pose.stand ? clamp(pose.stand.value, 0, 1) : clamp(owner.catStand || 0, 0, 1);
        var yaw = Math.atan2(matCat.elements[8], matCat.elements[10]);
        var s = owner.catHeight ? (owner.catHeight * (rootObj.scale.x || 1)) / REF_HEIGHT
          : (catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || owner.size || 1) / 1.3);

        // 1. Body contact shadow
        vecA.set(0.02 * (1 - stand), 0, 0.02).applyMatrix4(matCat);
        var bgy = sampleGroundY(groundY, vecA.x, vecA.z);
        pushQuad(
          vecA.x, bgy + Y_BIAS, vecA.z, yaw,
          (0.43 - 0.09 * stand) * s * airSpread,
          (0.42 + 0.14 * stand) * s * airSpread,
          (0.52 - 0.06 * stand) * airFade * fadeAlpha
        );

        // Rest vertical offset of sole centroid relative to rootObj.position.y
        vecRest.set(0, pawData[0].restY, 0).applyMatrix4(matCat);
        var restOffset = vecRest.y - rootObj.position.y;

        // 2. Front paws (always tracked accurately, fade out when lifted > 0.025)
        for (var p = 0; p < 2; p++) {
          evalGlbPaw(pawData[p], pose, stand, matCat, vecA);
          var pgy = sampleGroundY(groundY, vecA.x, vecA.z);
          var lift = Math.max(0, (vecA.y - pgy) - restOffset);
          var pf = pawFade(lift);
          if (pf > 0.01) {
            pushQuad(vecA.x, pgy + Y_BIAS, vecA.z, yaw, 0.085 * s, 0.10 * s, 0.55 * pf * fadeAlpha);
          }
        }

        // 3. Rear: merged hip shadow when sitting, or two individual rear paw shadows when standing
        if (stand < 0.55) {
          var hipFade = 1 - smooth(0.05, 0.55, stand);
          vecA.set(0.01, 0, -0.05).applyMatrix4(matCat);
          var hgy = sampleGroundY(groundY, vecA.x, vecA.z);
          pushQuad(vecA.x, hgy + Y_BIAS, vecA.z, yaw, 0.20 * s * airSpread, 0.24 * s * airSpread, 0.33 * hipFade * airFade * fadeAlpha);
        } else {
          for (var rp = 2; rp < 4; rp++) {
            evalGlbPaw(pawData[rp], pose, stand, matCat, vecA);
            var rgy = sampleGroundY(groundY, vecA.x, vecA.z);
            var rlift = Math.max(0, (vecA.y - rgy) - restOffset);
            var rpf = pawFade(rlift);
            if (rpf > 0.01) {
              pushQuad(vecA.x, rgy + Y_BIAS, vecA.z, yaw, 0.085 * s, 0.10 * s, 0.55 * rpf * fadeAlpha);
            }
          }
        }
        return;
      }

      // Procedural kittens (white / glow) with articulated legs
      if (owner && owner.legs && owner.legs.length === 4 && owner.inner) {
        composeToRoot(owner.inner, rootObj, matCat);
        var pStand = clamp(owner.catStand || 0, 0, 1);
        var pYaw = rootObj.rotation.y;
        var ps = catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || owner.size || 1) / 1.3;
        var spread = airSpread * (1 + .22 * clamp(owner.curl || 0, 0, 1));
        pushQuad(
          rx, gy + Y_BIAS, rz, pYaw,
          (0.43 - 0.09 * pStand) * ps * spread,
          (0.42 + 0.14 * pStand) * ps * spread,
          (0.52 - 0.06 * pStand) * airFade * fadeAlpha
        );
        for (var li = 0; li < 4; li++) {
          var leg = owner.legs[li];
          leg.updateMatrix();
          vecA.set(0, -0.16, 0).applyMatrix4(leg.matrix).applyMatrix4(matCat);
          var lgy = sampleGroundY(groundY, vecA.x, vecA.z);
          var llift = Math.max(0, vecA.y - lgy);
          var lpf = pawFade(llift);
          if (lpf > 0.01) {
            pushQuad(vecA.x, lgy + Y_BIAS, vecA.z, pYaw, 0.085 * ps, 0.10 * ps, 0.55 * lpf * fadeAlpha);
          }
        }
        return;
      }

      // Lightweight fallback / pre-GLB stand-in (single body contact shadow)
      var fYaw = rootObj.rotation.y + (catOpts.yawOffset || 0);
      var fs = catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || (owner && owner.size) || 1) / 1.3;
      pushQuad(rx, gy + Y_BIAS, rz, fYaw, 0.43 * fs * airSpread, 0.42 * fs * airSpread, 0.52 * airFade * fadeAlpha);
    }

    function addYarn(yarnObj, groundY) {
      if (!yarnObj || !yarnObj.visible) return;
      var sc = yarnObj.scale ? yarnObj.scale.x : 1;
      if (sc <= 0.02) return;
      var yx = yarnObj.position.x, yz = yarnObj.position.z;
      var gy = sampleGroundY(groundY, yx, yz);
      var lift = Math.max(0, yarnObj.position.y - (gy + 0.11 * sc));
      var air = clamp(lift / 1.3, 0, 1);
      var r = 0.15 * sc * (1 + 0.35 * air);
      var alpha = 0.44 * sc * (1 - 0.72 * air);
      pushQuad(yx, gy + Y_BIAS, yz, 0, r, r, alpha);
    }

    function dispose() {
      if (opts.tag && byTag[opts.tag] === inst) delete byTag[opts.tag];
      if (mesh.parent) mesh.parent.remove(mesh);
      geo.dispose();
      mat.dispose();
    }

    var inst = {
      mesh: mesh,
      begin: begin,
      end: end,
      hide: hide,
      addCat: addCat,
      addYarn: addYarn,
      dispose: dispose,
      count: function () { return count; }
    };
    if (opts.tag) byTag[opts.tag] = inst;
    return inst;
  }

  function hideTag(tag) {
    if (tag && byTag[tag]) byTag[tag].hide();
  }

  function hideAll() {
    for (var k in byTag) {
      if (Object.prototype.hasOwnProperty.call(byTag, k) && byTag[k]) byTag[k].hide();
    }
  }

  window.GardenCatShade = {
    create: create,
    hide: hideTag,
    hideAll: hideAll,
    MAX_QUADS: MAX_QUADS,
    Y_BIAS: Y_BIAS
  };
})(window, document);
