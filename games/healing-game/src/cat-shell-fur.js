/* cat-shell-fur.js — Lightweight 3-tier Shell Fur system for 暮色浮岛 V9.7 (Three.js r128, ES5).
 *
 * Three quality tiers (auto-selected by GPU/device + FPS auto-downgrade, or user override):
 *   - high: 4-6 shell layers (default 5) in 1 Draw Call via setDrawRange, lightweight vertex-lit Lambert shader
 *   - mid:  2 shell layers in 1 Draw Call + subtle soft rim
 *   - low:  0 shell layers (0 extra Draw Calls, 0 extra triangles) + base-mesh velvet soft-rim glow ("0层柔光")
 *
 * Key optimizations vs Stage-A prototype (cat-shell-prototype):
 *   - Replaces MeshStandardMaterial PBR + 3x triplanar sampling + per-pixel pow() with vertex-lit
 *     MeshLambertMaterial + single UV texture2D lookup + vertex-hoisted cutoff/AO/Fresnel curves.
 *   - Compact shared 128x128 seamless procedural fur-strand DataTexture (64 KB GPU memory total).
 *   - Shared BufferGeometry per coat template (WeakMap cache) and shared base skeleton + GardenCatPose
 *     dual-pose deformation (Seated / Idle / Curl / Stand-up / Walk stay locked vertex-for-vertex).
 *   - Attached as sibling of owner.catModel inside owner.catVisual's base group so catModel's base mesh
 *     hierarchy and paw bounds remain completely unchanged.
 */
(function (window, document) {
  'use strict';
  var T = window.THREE;
  var STORAGE_KEY = 'healingGarden.furQuality.v1';
  var MAX_LAYERS = 6;
  var DEFAULT_HIGH_LAYERS = 5; // within 4-6 layers

  var TIER_CFG = {
    high: { layers: DEFAULT_HIGH_LAYERS, furLength: 0.025, droop: 0.011, density: 13.5, rim: 0.34, softGlow: 0.0 },
    mid:  { layers: 2,                   furLength: 0.019, droop: 0.008, density: 12.0, rim: 0.28, softGlow: 0.24 },
    low:  { layers: 0,                   furLength: 0.0,   droop: 0.0,   density: 12.0, rim: 0.0,  softGlow: 1.0 }
  };

  var sharedFurTex = null;
  var shellGeoCache = new WeakMap();
  var maskCache = new WeakMap();
  var activeRigs = [];

  // Shared uniforms updated in O(1) when quality tier changes (zero shader recompile)
  var globalU = {
    uShellCount: { value: DEFAULT_HIGH_LAYERS },
    uFurLength: { value: TIER_CFG.high.furLength },
    uGravityDroop: { value: TIER_CFG.high.droop },
    uFurDensity: { value: TIER_CFG.high.density },
    uRimStrength: { value: TIER_CFG.high.rim },
    uLowSoftGlow: { value: TIER_CFG.high.softGlow }
  };

  var state = {
    mode: 'auto',          // 'auto' | 'manual'
    tier: 'mid',           // 'high' | 'mid' | 'low'
    highLayers: DEFAULT_HIGH_LAYERS,
    layers: 2,
    detectedTier: 'mid',
    detectReason: 'default',
    rendererName: '',
    autoDowngrades: 0,
    frameSamples: [],
    slowAccumSec: 0,
    avgFrameMs: 0,
    inited: false
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function queryParam(key) {
    try {
      var s = window.location && window.location.search ? String(window.location.search) : '';
      var m = new RegExp('[?&]' + key + '=([^&#]*)').exec(s);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }

  function readSavedPref() {
    try {
      var v = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
      return (v === 'auto' || v === 'high' || v === 'mid' || v === 'low') ? v : null;
    } catch (e) { return null; }
  }

  function writeSavedPref(v) {
    try {
      if (window.localStorage) window.localStorage.setItem(STORAGE_KEY, v);
    } catch (e) { /* private mode / quota: ignore */ }
  }

  /* ---- Deterministic 128x128 seamless procedural fur-strand DataTexture (64 KB) ---- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getFurTexture() {
    if (sharedFurTex) return sharedFurTex;
    var size = 128, rng = mulberry32(20261214);
    var data = new Uint8Array(size * size * 4);
    var hPrim = new Float32Array(size * size);
    var hFine = new Float32Array(size * size);
    var aoBuf = new Float32Array(size * size);

    function splat(gridN, rMin, rMax, aspectY, hPow, targetH, targetAO) {
      var cell = size / gridN;
      for (var gy = 0; gy < gridN; gy++) {
        for (var gx = 0; gx < gridN; gx++) {
          var cx = (gx + 0.12 + 0.76 * rng()) * cell;
          var cy = (gy + 0.12 + 0.76 * rng()) * cell;
          var rad = (rMin + (rMax - rMin) * rng()) * cell;
          var radY = rad * aspectY;
          var peak = 0.30 + 0.70 * Math.pow(rng(), hPow);
          var rX = Math.ceil(rad), rY = Math.ceil(radY);
          var ix0 = Math.floor(cx), iy0 = Math.floor(cy);
          for (var dy = -rY; dy <= rY; dy++) {
            var ndy = (iy0 + dy - cy) / radY, ndy2 = ndy * ndy;
            if (ndy2 >= 1) continue;
            var py = (iy0 + dy + size * 4) % size, row = py * size;
            for (var dx = -rX; dx <= rX; dx++) {
              var ndx = (ix0 + dx - cx) / rad, d2 = ndx * ndx + ndy2;
              if (d2 >= 1) continue;
              var profile = Math.pow(1 - Math.sqrt(d2), 0.72);
              var hv = peak * profile;
              var idx = row + ((ix0 + dx + size * 4) % size);
              if (hv > targetH[idx]) targetH[idx] = hv;
              if (targetAO) targetAO[idx] = Math.min(1, targetAO[idx] + profile * 0.45);
            }
          }
        }
      }
    }

    splat(22, 0.58, 0.92, 1.32, 0.65, hPrim, aoBuf);
    splat(34, 0.46, 0.78, 1.40, 0.80, hPrim, aoBuf);
    splat(52, 0.42, 0.74, 1.45, 0.72, hFine, null);

    for (var i = 0; i < size * size; i++) {
      var hp = clamp(hPrim[i], 0, 1);
      var hf = clamp(hFine[i], 0, 1);
      var ao = clamp(0.36 + 0.64 * Math.pow(Math.min(1, aoBuf[i]), 0.62), 0, 1);
      data[i * 4]     = Math.round(hp * 255);
      data[i * 4 + 1] = Math.round(hf * 255);
      data[i * 4 + 2] = Math.round(ao * 255);
      data[i * 4 + 3] = 255;
    }

    sharedFurTex = new T.DataTexture(data, size, size, T.RGBAFormat);
    sharedFurTex.wrapS = T.RepeatWrapping;
    sharedFurTex.wrapT = T.RepeatWrapping;
    sharedFurTex.magFilter = T.LinearFilter;
    sharedFurTex.minFilter = T.LinearMipmapLinearFilter;
    sharedFurTex.generateMipmaps = true;
    sharedFurTex.needsUpdate = true;
    return sharedFurTex;
  }

  /* ---- Anatomical fur-length mask (nose/eye surrounds/paw pads = 0, chest/cheeks/tail = long) ---- */
  function computeFurMask(geo) {
    var cached = maskCache.get(geo);
    if (cached) return cached;
    var standing = geo.getAttribute('position');
    var pos = geo.getAttribute('l2SeatPosition') || standing;
    var nrm = geo.getAttribute('l2SeatNormal') || geo.getAttribute('normal');
    var normal = new T.Vector3();
    var si = geo.getAttribute('skinIndex');
    var sw = geo.getAttribute('skinWeight');
    var anatomy = geo.getAttribute('catAnatomy');
    var count = pos.count;
    var maskArr = new Float32Array(count * 2); // (furLengthMask, ruffWeight)

    for (var i = 0; i < count; i++) {
      if (anatomy && anatomy.getX(i) < 0) continue; // smooth eyeballs
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Three r128's CPU readers return the raw signed shorts for GLB normals.
      // Use the direction cosine so the ear rim stays distinct from its lining.
      if (nrm) normal.fromBufferAttribute(nrm, i).normalize();
      var wHead = 0, wTail = 0, wTailOuter = 0, wPaw = 0;
      if (si && sw) {
        for (var k = 0; k < 4; k++) {
          var j = k === 0 ? si.getX(i) : k === 1 ? si.getY(i) : k === 2 ? si.getZ(i) : si.getW(i);
          var w = k === 0 ? sw.getX(i) : k === 1 ? sw.getY(i) : k === 2 ? sw.getZ(i) : sw.getW(i);
          if (j === 2) wHead += w;
          else if (j === 23) wTail += w;
          else if (j === 24 || j === 25) { wTail += w; wTailOuter += w; }
          else if (j === 9 || j === 14 || j === 17 || j === 22) wPaw += w;
        }
      }

      var mask = 0.66, ruff = 0.55;
      if (wHead > 0.2) {
        var cheek = smoothstep(0.105, 0.192, Math.abs(x)) * (1 - smoothstep(0.63, 0.735, y)) * smoothstep(0.47, 0.55, y);
        var backH = smoothstep(0.08, -0.04, z) * smoothstep(0.58, 0.68, y);
        var hLen = 0.40 + 0.48 * cheek + 0.18 * backH;
        mask = mask * (1 - wHead) + hLen * wHead;
        ruff = ruff * (1 - wHead) + (0.30 + 0.65 * cheek) * wHead;
      }
      if (y > 0.72) {
        var earT = smoothstep(0.72, 0.76, y);
        var innerEar = earT * smoothstep(0.30, 0.68, normal.z) * (1 - smoothstep(0.18, 0.225, Math.abs(x)));
        var earTip = smoothstep(0.82, 0.885, y);
        mask = (mask * (1 - earT) + (0.36 + 0.16 * earTip) * earT) * (1 - 0.78 * innerEar);
        ruff = ruff * (1 - earT) + (0.25 + 0.30 * earTip) * earT;
      }
      var chest = smoothstep(0.03, 0.11, z) * smoothstep(0.18, 0.30, y) * (1 - smoothstep(0.38, 0.47, y)) * (1 - smoothstep(0.09, 0.17, Math.abs(x)));
      var neck = smoothstep(0.345, 0.397, y) * (1 - smoothstep(0.435, 0.485, y));
      // Extend the local coat towards the bib and collar lengths. Both weights
      // vanish on the face, leaving its short forehead and pink inner ears bare.
      mask += Math.max((1 - mask) * chest, (0.88 - mask) * neck);
      ruff += (1 - ruff) * chest;
      if (wTail > 0.05) {
        var tLen = 0.84 + 0.16 * Math.min(1, wTailOuter);
        mask = mask * (1 - wTail) + tLen * wTail;
        ruff = ruff * (1 - wTail) + (0.85 + 0.15 * Math.min(1, wTailOuter)) * wTail;
      }
      if (wPaw > 0.15) {
        var pLen = 0.36 + 0.14 * smoothstep(0.04, 0.14, y);
        mask = mask * (1 - wPaw * 0.85) + pLen * (wPaw * 0.85);
        ruff = ruff * (1 - wPaw * 0.70) + 0.30 * (wPaw * 0.70);
      }

      // Exclusions: eyes, nose/mouth, paw soles
      var eL = Math.hypot((x + 0.095) / 1.12, y - 0.624, (z - 0.242) / 1.35);
      var eR = Math.hypot((x - 0.095) / 1.12, y - 0.624, (z - 0.242) / 1.35);
      mask *= smoothstep(0.064, 0.095, eL) * smoothstep(0.064, 0.095, eR);
      var nd = Math.hypot(x / 1.15, y - 0.548, z - 0.266);
      mask *= smoothstep(0.038, 0.072, nd);
      if (y < 0.048) {
        var soleY = smoothstep(0.014, 0.038, y);
        var downN = smoothstep(-0.25, -0.65, normal.y);
        mask *= (1 - (1 - soleY) * (0.55 + 0.45 * downN)) * smoothstep(0.010, 0.026, y);
      }
      // Rear soles face the camera in Seat. Use their standing height
      // to keep all twenty pads bare through the entire roll.
      if (wPaw > 0.95) mask *= smoothstep(0.015, 0.053, standing.getY(i));
      maskArr[i * 2] = clamp(mask, 0, 1);
      maskArr[i * 2 + 1] = clamp(ruff, 0, 1);
    }

    var attr = new T.BufferAttribute(maskArr, 2);
    maskCache.set(geo, attr);
    return attr;
  }

  /* ---- Build cached 1-Draw-Call multi-layer shell geometry (layers 1..6) ---- */
  function getShellGeometry(baseGeo) {
    var cached = shellGeoCache.get(baseGeo);
    if (cached) return cached;

    var furMask = computeFurMask(baseGeo);
    var pos = baseGeo.getAttribute('position');
    var nrm = baseGeo.getAttribute('normal');
    var uv = baseGeo.getAttribute('uv');
    var si = baseGeo.getAttribute('skinIndex');
    var sw = baseGeo.getAttribute('skinWeight');
    var seatPos = baseGeo.getAttribute('l2SeatPosition') || pos;
    var seatNrm = baseGeo.getAttribute('l2SeatNormal') || nrm;
    var anat = baseGeo.getAttribute('catAnatomy');
    var idx = baseGeo.index;
    if (!pos || !nrm || !uv || !si || !sw || !idx) return null;

    var srcMap = new Int32Array(pos.count);
    for (var m = 0; m < pos.count; m++) srcMap[m] = -1;
    var used = [], tris = [];
    for (var i = 0; i < idx.count; i += 3) {
      var a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      if (furMask.getX(a) < 0.02 && furMask.getX(b) < 0.02 && furMask.getX(c) < 0.02) continue;
      var t3 = [a, b, c];
      for (var k = 0; k < 3; k++) {
        var sv = t3[k];
        if (srcMap[sv] === -1) { srcMap[sv] = used.length; used.push(sv); }
        tris.push(srcMap[sv]);
      }
    }

    var vPerLayer = used.length, iPerLayer = tris.length;
    var totV = vPerLayer * MAX_LAYERS, totI = iPerLayer * MAX_LAYERS;
    var posA = new Float32Array(totV * 3), nrmA = new Float32Array(totV * 3);
    var spA = new Float32Array(totV * 3), snA = new Float32Array(totV * 3);
    var uvA = new Float32Array(totV * 2);
    var siA = new Uint16Array(totV * 4), swA = new Float32Array(totV * 4);
    var anA = anat ? new Float32Array(totV * 4) : null;
    var furA = new Float32Array(totV * 3); // (furMask, shellIndex 1..6, ruffWeight)
    var idxA = totV > 65535 ? new Uint32Array(totI) : new Uint16Array(totI);

    for (var layer = 0; layer < MAX_LAYERS; layer++) {
      var vOff = layer * vPerLayer, iOff = layer * iPerLayer, shNum = layer + 1.0;
      for (var lv = 0; lv < vPerLayer; lv++) {
        var s = used[lv], d = vOff + lv;
        posA[d * 3] = pos.getX(s); posA[d * 3 + 1] = pos.getY(s); posA[d * 3 + 2] = pos.getZ(s);
        nrmA[d * 3] = nrm.getX(s); nrmA[d * 3 + 1] = nrm.getY(s); nrmA[d * 3 + 2] = nrm.getZ(s);
        spA[d * 3] = seatPos.getX(s); spA[d * 3 + 1] = seatPos.getY(s); spA[d * 3 + 2] = seatPos.getZ(s);
        snA[d * 3] = seatNrm.getX(s); snA[d * 3 + 1] = seatNrm.getY(s); snA[d * 3 + 2] = seatNrm.getZ(s);
        uvA[d * 2] = uv.getX(s); uvA[d * 2 + 1] = uv.getY(s);
        siA[d * 4] = si.getX(s); siA[d * 4 + 1] = si.getY(s); siA[d * 4 + 2] = si.getZ(s); siA[d * 4 + 3] = si.getW(s);
        swA[d * 4] = sw.getX(s); swA[d * 4 + 1] = sw.getY(s); swA[d * 4 + 2] = sw.getZ(s); swA[d * 4 + 3] = sw.getW(s);
        if (anA) {
          anA[d * 4] = anat.getX(s); anA[d * 4 + 1] = anat.getY(s); anA[d * 4 + 2] = anat.getZ(s); anA[d * 4 + 3] = anat.getW(s);
        }
        furA[d * 3] = furMask.getX(s);
        furA[d * 3 + 1] = shNum;
        furA[d * 3 + 2] = furMask.getY(s);
      }
      for (var li = 0; li < iPerLayer; li++) idxA[iOff + li] = vOff + tris[li];
    }

    var g = new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(idxA, 1));
    g.setAttribute('position', new T.BufferAttribute(posA, 3));
    g.setAttribute('normal', new T.BufferAttribute(nrmA, 3));
    g.setAttribute('l2SeatPosition', new T.BufferAttribute(spA, 3));
    g.setAttribute('l2SeatNormal', new T.BufferAttribute(snA, 3));
    g.setAttribute('uv', new T.BufferAttribute(uvA, 2));
    g.setAttribute('skinIndex', new T.BufferAttribute(siA, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(swA, 4));
    if (anA) g.setAttribute('catAnatomy', new T.BufferAttribute(anA, 4));
    g.setAttribute('aShellFur', new T.BufferAttribute(furA, 3));

    var entry = { geometry: g, indicesPerLayer: iPerLayer, trianglesPerLayer: iPerLayer / 3 };
    shellGeoCache.set(baseGeo, entry);
    return entry;
  }

  /* ---- Lightweight vertex-lit Lambert Shell Fur material ---- */
  function createShellMaterial(baseMat, pose) {
    var furTex = getFurTexture();
    var mat = new T.MeshLambertMaterial({
      map: baseMat.map || null,
      color: baseMat.color ? baseMat.color.clone() : new T.Color(0xffffff),
      side: T.FrontSide,
      transparent: false,
      depthWrite: true,
      skinning: true
    });
    mat.name = 'CatShellFurLambert';
    mat.customProgramCacheKey = function () { return 'xiantu-cat-shell-lambert-v1'; };
    mat.onBeforeCompile = function (shader, renderer) {
      shader.uniforms.uFurTex = { value: furTex };
      shader.uniforms.uShellCount = globalU.uShellCount;
      shader.uniforms.uFurLength = globalU.uFurLength;
      shader.uniforms.uGravityDroop = globalU.uGravityDroop;
      shader.uniforms.uFurDensity = globalU.uFurDensity;
      shader.uniforms.uRimStrength = globalU.uRimStrength;
      shader.uniforms.catStand = pose.stand;
      shader.uniforms.catHead = pose.uHeadMatrix;
      shader.uniforms.catMotion = pose.uMotion;
      shader.uniforms.catEars = pose.uEars;
      shader.uniforms.catPaws = pose.uPaws;
      shader.uniforms.catTorso = pose.uTorso;

      var poseHeader = 'uniform float catStand;\nattribute vec3 l2SeatPosition;\nattribute vec3 l2SeatNormal;\n' +
        (window.GardenCatPose ? window.GardenCatPose.vertexShader : '');

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            poseHeader,
            'attribute vec3 aShellFur;',
            'uniform float uShellCount;',
            'uniform float uFurLength;',
            'uniform float uGravityDroop;',
            'uniform float uFurDensity;',
            'varying vec2 vFurUV;',
            'varying float vShellCutoff;',
            'varying float vShellShade;',
            'varying float vShellRim;',
            'varying float vShellValid;'
          ].join('\n')
        )
        .replace(
          '#include <skinnormal_vertex>',
          '#include <skinnormal_vertex>\nif (catStand < 1.) objectNormal = mix(catSeatNormal(l2SeatPosition, l2SeatNormal), objectNormal, catStandAt(l2SeatPosition));'
        )
        .replace(
          '#include <skinning_vertex>',
          '#include <skinning_vertex>\nif (catStand < 1.) transformed = mix(catSeatPoint(l2SeatPosition), transformed, catStandAt(l2SeatPosition));'
        )
        .replace(
          '#include <project_vertex>',
          [
            'vec4 shellWorldPos = modelMatrix * vec4( transformed, 1.0 );',
            '{',
            '  float h = aShellFur.y / max( uShellCount, 1.0 );',
            '  float effMask = aShellFur.x;',
            '  vec3 worldN = normalize( mat3( modelMatrix ) * normalize( objectNormal ) );',
            '  vec3 worldDown = vec3( 0.0, -1.0, 0.0 );',
            '  vec3 droopDir = worldDown - worldN * min( dot( worldDown, worldN ), 0.0 ) * 0.85;',
            '  float hCurve = pow( h, 0.88 );',
            '  float droopAmt = h * h * uGravityDroop * effMask * ( 0.45 + 0.55 * aShellFur.z );',
            '  shellWorldPos.xyz += worldN * ( hCurve * uFurLength * effMask ) + droopDir * droopAmt;',
            '  float edgeF = smoothstep( 0.02, 0.24, effMask );',
            '  vShellValid = effMask;',
            '  vShellCutoff = mix( 0.12, 0.82, pow( h, 0.80 ) ) + ( 1.0 - edgeF ) * 0.30 * h;',
            '  vShellShade = mix( 0.74, 1.12, pow( h, 0.65 ) );',
            '  vec3 viewDirW = normalize( cameraPosition - shellWorldPos.xyz );',
            '  float ndv = clamp( abs( dot( worldN, viewDirW ) ), 0.0, 1.0 );',
            '  vShellRim = pow( 1.0 - ndv, 2.2 ) * h * smoothstep( 0.08, 0.48, effMask );',
            '  vFurUV = uv * uFurDensity + vec2( 0.0, h * h * ( 0.08 + uGravityDroop * 3.2 ) );',
            '}',
            'vec4 mvPosition = viewMatrix * shellWorldPos;',
            'gl_Position = projectionMatrix * mvPosition;'
          ].join('\n')
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            'uniform sampler2D uFurTex;',
            'uniform float uRimStrength;',
            'varying vec2 vFurUV;',
            'varying float vShellCutoff;',
            'varying float vShellShade;',
            'varying float vShellRim;',
            'varying float vShellValid;'
          ].join('\n')
        )
        .replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            '{',
            '  if ( vShellValid < 0.02 ) discard;',
            '  vec4 strand = texture2D( uFurTex, vFurUV );',
            '  float strandH = strand.r * 0.72 + strand.g * 0.28;',
            '  if ( strandH < vShellCutoff ) discard;',
            '  diffuseColor.rgb *= vShellShade * mix( 0.90, 1.07, strand.b );',
            '}'
          ].join('\n')
        )
        .replace(
          'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
          [
            '{',
            '  vec3 rimTint = diffuseColor.rgb * 0.62 + vec3( 0.32, 0.24, 0.16 );',
            '  outgoingLight += rimTint * vShellRim * uRimStrength;',
            '}',
            'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
          ].join('\n')
        );

      if (renderer && renderer.outputEncoding === T.LinearEncoding) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>', 'gl_FragColor = LinearTosRGB( gl_FragColor );');
      }
    };
    return mat;
  }

  /* ---- Apply tier uniforms & update draw ranges across all active cat rigs ---- */
  function applyTier(tier, highLayersOpt) {
    if (tier !== 'high' && tier !== 'mid' && tier !== 'low') tier = 'mid';
    if (highLayersOpt !== undefined) state.highLayers = clamp(Math.round(highLayersOpt), 4, MAX_LAYERS);
    var cfg = TIER_CFG[tier];
    var layers = tier === 'high' ? state.highLayers : cfg.layers;
    state.tier = tier;
    state.layers = layers;
    globalU.uShellCount.value = Math.max(1, layers);
    globalU.uFurLength.value = cfg.furLength;
    globalU.uGravityDroop.value = cfg.droop;
    globalU.uFurDensity.value = cfg.density;
    globalU.uRimStrength.value = cfg.rim;
    globalU.uLowSoftGlow.value = cfg.softGlow;

    for (var i = activeRigs.length - 1; i >= 0; i--) {
      var rig = activeRigs[i];
      if (!rig || !rig.owner || !rig.owner.catModel || !rig.owner.catModel.parent) { activeRigs.splice(i, 1); continue; }
      syncRig(rig);
    }
  }

  function ensureRigMesh(rig) {
    if (rig.mesh) return true;
    if (!rig.owner || !rig.owner.catModel || !rig.owner.catModel.parent || !rig.baseMesh) return false;
    var entry = getShellGeometry(rig.baseMesh.geometry);
    if (!entry) return false;
    var shellGeo = new T.BufferGeometry();
    shellGeo.setIndex(entry.geometry.index);
    var attrs = entry.geometry.attributes;
    for (var name in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, name)) shellGeo.setAttribute(name, attrs[name]);
    }
    var shellMat = createShellMaterial(rig.baseMesh.material, rig.pose);
    var shellMesh = new T.SkinnedMesh(shellGeo, shellMat);
    shellMesh.name = 'CatShellFur';
    shellMesh.userData.isCatShellFur = true;
    shellMesh.bind(rig.baseMesh.skeleton, rig.baseMesh.bindMatrix);
    shellMesh.frustumCulled = false;
    // Sibling of owner.catModel inside owner.catVisual's base group -> identical transform,
    // while keeping owner.catModel's mesh list untouched for existing posture/gait checks.
    rig.owner.catModel.parent.add(shellMesh);
    rig.mesh = shellMesh;
    rig.material = shellMat;
    rig.geometry = shellGeo;
    rig.indicesPerLayer = entry.indicesPerLayer;
    rig.trianglesPerLayer = entry.trianglesPerLayer;
    return true;
  }

  function syncRig(rig) {
    var layers = state.layers;
    if (layers <= 0) {
      if (rig.mesh) {
        rig.mesh.visible = false;
        rig.geometry.setDrawRange(0, 0);
      }
    } else {
      if (!ensureRigMesh(rig)) return;
      rig.mesh.visible = rig.baseMesh.visible;
      rig.geometry.setDrawRange(0, layers * rig.indicesPerLayer);
    }
  }

  /* ---- Hardware & environment auto-tier detection ---- */
  function readRendererName(renderer) {
    try {
      var gl = renderer && renderer.getContext ? renderer.getContext() : null;
      if (!gl) {
        var r = window.__l3Render;
        gl = r && r.getContext ? r.getContext() : null;
      }
      if (!gl) return '';
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (e) { return ''; }
  }

  function detectTier(renderer) {
    var q = queryParam('fur');
    if (q) {
      var qLower = q.toLowerCase();
      if (qLower === 'low' || qLower === '0') return { mode: 'manual', tier: 'low', reason: 'query:' + q };
      if (qLower === 'mid' || qLower === '2') return { mode: 'manual', tier: 'mid', reason: 'query:' + q };
      if (qLower === 'high') return { mode: 'manual', tier: 'high', layers: DEFAULT_HIGH_LAYERS, reason: 'query:' + q };
      var qn = parseInt(qLower, 10);
      if (qn >= 4 && qn <= MAX_LAYERS) return { mode: 'manual', tier: 'high', layers: qn, reason: 'query:' + q };
    }

    var saved = readSavedPref();
    if (saved && saved !== 'auto') {
      return { mode: 'manual', tier: saved, reason: 'saved:' + saved };
    }

    var rName = readRendererName(renderer);
    state.rendererName = rName;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var mem = Number(navigator.deviceMemory || 0);
    var cores = Number(navigator.hardwareConcurrency || 0);
    var mobile = ('ontouchstart' in window) || Math.min(window.innerWidth || 999, window.innerHeight || 999) <= 520;

    if (reduced) return { mode: 'auto', tier: 'low', reason: 'reduced-motion' };
    if (/swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(rName)) {
      return { mode: 'auto', tier: 'low', reason: 'software-webgl' };
    }
    if ((mem > 0 && mem <= 2) || (cores > 0 && cores <= 2) || /mali-4|mali-t|adreno\s*\(tm\)\s*[34]|powervr\s*sgx/i.test(rName)) {
      return { mode: 'auto', tier: 'low', reason: 'low-end-device' };
    }
    if (mobile && ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4) || /adreno\s*\(tm\)\s*[56]|mali-g[567]/i.test(rName))) {
      return { mode: 'auto', tier: 'mid', reason: 'mobile-mid' };
    }
    if (mobile) {
      return { mode: 'auto', tier: 'mid', reason: 'mobile-default' };
    }
    return { mode: 'auto', tier: 'high', layers: DEFAULT_HIGH_LAYERS, reason: 'desktop-hw' };
  }

  function initTier(renderer) {
    if (state.inited && !renderer) return;
    state.inited = true;
    var d = detectTier(renderer);
    state.mode = d.mode;
    state.detectedTier = d.tier;
    state.detectReason = d.reason;
    applyTier(d.tier, d.layers);
  }

  /* ---- Runtime FPS adaptive auto-downgrade ---- */
  function sampleFrame(dt) {
    if (state.mode !== 'auto' || state.tier === 'low' || !activeRigs.length) {
      state.slowAccumSec = 0;
      return;
    }
    if (!isFinite(dt) || dt <= 0 || dt > 0.25) return;
    var ms = dt * 1000;
    state.frameSamples.push(ms);
    if (state.frameSamples.length > 30) state.frameSamples.shift();
    if (state.frameSamples.length < 15) return;
    var sum = 0;
    for (var i = 0; i < state.frameSamples.length; i++) sum += state.frameSamples[i];
    state.avgFrameMs = sum / state.frameSamples.length;
    var threshold = state.tier === 'high' ? 36 : 42; // <27.8 FPS high->mid, <23.8 FPS mid->low
    if (state.avgFrameMs > threshold) {
      state.slowAccumSec += dt;
      if (state.slowAccumSec >= 2.5) {
        var prev = state.tier;
        var next = prev === 'high' ? 'mid' : 'low';
        state.slowAccumSec = 0;
        state.frameSamples.length = 0;
        state.autoDowngrades++;
        applyTier(next);
        if (window.GardenTelemetry && window.GardenTelemetry.track) {
          window.GardenTelemetry.track('runtime_health', {
            kind: 'fur_tier_downgrade',
            from: prev,
            to: next,
            avgFrameMs: Math.round(state.avgFrameMs * 10) / 10
          });
        }
      }
    } else {
      state.slowAccumSec = Math.max(0, state.slowAccumSec - dt * 0.5);
    }
  }

  /* ---- Attach Shell Fur to a GardenCatSurface pose ---- */
  function findFurPart(parts) {
    var best = null, bestCount = 0;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || !p.isSkinnedMesh || !p.geometry || !p.geometry.index || !p.geometry.getAttribute('uv')) continue;
      var cnt = p.geometry.index.count;
      if (cnt > bestCount) { best = p; bestCount = cnt; }
    }
    return bestCount >= 6000 ? best : null;
  }

  function attachToPose(owner, pose) {
    if (!T || !owner || !pose || !pose.parts || !owner.catModel || !owner.catModel.parent) return null;
    if (!state.inited) initTier();
    var furPart = findFurPart(pose.parts);
    if (!furPart) return null;

    var rig = {
      owner: owner,
      pose: pose,
      baseMesh: furPart,
      mesh: null,
      material: null,
      geometry: null,
      indicesPerLayer: 0,
      trianglesPerLayer: 0
    };
    activeRigs.push(rig);
    syncRig(rig);
    return rig;
  }

  function detachRig(rig) {
    if (!rig) return;
    var idx = activeRigs.indexOf(rig);
    if (idx >= 0) activeRigs.splice(idx, 1);
    if (rig.mesh && rig.mesh.parent) rig.mesh.parent.remove(rig.mesh);
    if (rig.material) rig.material.dispose();
    if (rig.geometry) rig.geometry.dispose();
  }

  /* ---- Base material soft-rim glow patch for low-tier ("0层柔光", vertex-hoisted Fresnel) ---- */
  function patchBaseMaterial(shader, renderer, hasContacts) {
    shader.uniforms.uLowSoftGlow = globalU.uLowSoftGlow;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vCatSoftRim;'
      )
      .replace(
        '#include <project_vertex>',
        [
          '#include <project_vertex>',
          '{',
          '  vec3 softN = normalize( mat3( modelMatrix ) * normalize( objectNormal ) );',
          '  vec3 softW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
          '  float ndv = clamp( abs( dot( softN, normalize( cameraPosition - softW ) ) ), 0.0, 1.0 );',
          '  vCatSoftRim = pow( 1.0 - ndv, 2.2 ) * smoothstep( 0.03, 0.16, transformed.y );',
          '}'
        ].join('\n')
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uLowSoftGlow;\nvarying float vCatSoftRim;'
      )
      .replace(
        'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
        [
          'if ( uLowSoftGlow > 0.01 ) {',
          '  vec3 softTint = diffuseColor.rgb * 0.55 + vec3( 0.28, 0.22, 0.16 );',
          // A joint hidden by the neighbouring surface is not a silhouette.
          '  outgoingLight += softTint * ( vCatSoftRim * uLowSoftGlow * 0.42 )' + (hasContacts ? ' * (1. - contact)' : '') + ';',
          '}',
          'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
        ].join('\n')
      );
  }

  function onContextRestored() {
    if (sharedFurTex) sharedFurTex.needsUpdate = true;
    for (var i = 0; i < activeRigs.length; i++) {
      if (activeRigs[i].material) activeRigs[i].material.needsUpdate = true;
    }
  }

  function setTier(tier, opts) {
    opts = opts || {};
    if (tier === 'auto') {
      state.mode = 'auto';
      if (opts.persist !== false) writeSavedPref('auto');
      var d = detectTier();
      state.detectedTier = d.tier;
      state.detectReason = d.reason;
      applyTier(d.tier, d.layers);
      return state.tier;
    }
    if (tier !== 'high' && tier !== 'mid' && tier !== 'low') return state.tier;
    state.mode = opts.auto ? 'auto' : 'manual';
    if (opts.persist !== false && !opts.auto) writeSavedPref(tier);
    applyTier(tier, opts.layers);
    return state.tier;
  }

  function setLayers(n) {
    var clamped = clamp(Math.round(n), 0, MAX_LAYERS);
    state.mode = 'manual';
    if (clamped === 0) applyTier('low');
    else if (clamped <= 2) {
      applyTier('mid');
      state.layers = clamped;
      globalU.uShellCount.value = clamped;
      for (var i = 0; i < activeRigs.length; i++) syncRig(activeRigs[i]);
    } else {
      applyTier('high', clamp(clamped, 4, MAX_LAYERS));
    }
    return state.layers;
  }

  function getState() {
    var alive = 0, tris = 0;
    for (var i = 0; i < activeRigs.length; i++) {
      var r = activeRigs[i];
      if (r && r.owner && r.owner.catModel && r.owner.catModel.parent) {
        alive++;
        if (state.layers > 0 && r.mesh && r.mesh.visible) tris += Math.round(state.layers * r.trianglesPerLayer);
      }
    }
    return {
      mode: state.mode,
      tier: state.tier,
      layers: state.layers,
      highLayers: state.highLayers,
      softGlow: globalU.uLowSoftGlow.value,
      detectedTier: state.detectedTier,
      detectReason: state.detectReason,
      rendererName: state.rendererName,
      activeCats: alive,
      extraDrawCallsPerCat: state.layers > 0 ? 1 : 0,
      shellTrianglesTotal: tris,
      autoDowngrades: state.autoDowngrades,
      avgFrameMs: Math.round(state.avgFrameMs * 10) / 10
    };
  }

  window.GardenCatFur = {
    TIERS: ['high', 'mid', 'low'],
    MAX_LAYERS: MAX_LAYERS,
    init: initTier,
    detectTier: detectTier,
    attachToPose: attachToPose,
    detachRig: detachRig,
    patchBaseMaterial: patchBaseMaterial,
    sampleFrame: sampleFrame,
    onContextRestored: onContextRestored,
    setTier: setTier,
    setLayers: setLayers,
    getTier: function () { return state.tier; },
    getLayers: function () { return state.layers; },
    state: getState
  };
})(window, document);
