/* 群宗仙山 · Max. The masonry, roof sweeps, paper textures, brush foliage and
 * lens are adapted from games/hd2d-south. Only the renderer lives here.
 * Positions, exploration, routes, time and input belong to the main game. */
'use strict';
importScripts('./vendor/three-r128.min.js');
function createModel({ layout, pois, scale, compact }) {
  const canvas = new OffscreenCanvas(1, 1);
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: false });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde9dc);
  scene.fog = new THREE.Fog(0xe0eee0, 19.5, 45);
  const camera = new THREE.PerspectiveCamera(36, 1, 9, 57);
  const footprints = [],
    compounds = [];
  let landmark = null;

  // 20 original map units per metre. The ground and every sprite share one
  // transform, even when the main game scales its world or the phone rotates.

  function toScene(p) {
    return { x: p.x / scale - 40, z: p.y / scale - 30 };
  }
  function fromArt([x, y]) {
    return { x: (x * 80) / layout.width - 40, z: (y * 60) / layout.height - 30 };
  }
  const spawn = toScene(layout.spawn);
  const sites = pois
    .filter((p) => layout.rooms[p.id])
    .map((p) => ({
      id: p.id,
      name: p.name,
      ...toScene(p)
    }));
  const byId = Object.fromEntries(sites.map((s) => [s.id, s]));
  const hub = byId.human_peaks_guide,
    spring = byId.human_peaks_rest;
  const pool = { x: spring.x + 0.3, z: spring.z - 2.48, rx: 3.82, rz: 1.95 };
  const gardenW = 96,
    gardenD = 76;
  const nodes = layout.roads.map(fromArt);
  const paths = layout.links.map(([a, b]) => [nodes[a], nodes[b]]);

  const { sin, cos, hypot, PI, abs, max, min, floor, sqrt } = Math;
  const tau = PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (n, lo, hi) => max(lo, min(hi, n));
  const sq = (n) => n * n;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  let seed = 8121;
  function random(minimum = 0, maximum = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return mix(minimum, maximum, seed / 4294967296);
  }
  const pick = (list) => list[floor(random(0, list.length))];
  function initLight() {
    scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x9acada, 0.63));
    const sun = new THREE.DirectionalLight(0xffe9bc, 0.685);
    sun.position.set(-48, 65, 29);
    sun.castShadow = true;
    const shadow = sun.shadow;
    const size = min(renderer.capabilities.maxTextureSize, compact ? 1024 : 2048);
    shadow.mapSize.set(size, size);
    Object.assign(shadow.camera, { left: -58, right: 58, top: 56, bottom: -56, near: 5, far: 166 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = compact ? -0.00048 : -0.00022;
    shadow.normalBias = compact ? 0.071 : 0.037;
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Only static scenery casts into the sun atlas. The walker has a contact shadow.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }
  function foundation(x, z, rx, rz = rx) {
    footprints.push({ x, z, rx, rz });
  }
  function disk(x, z, radius) {
    footprints.push({ x, z, radius });
  }
  function closeToPath(x, z, margin) {
    for (const path of paths) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i];
        const dx = b.x - a.x,
          dz = b.z - a.z;
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
        if (sq(x - a.x - dx * t) + sq(z - a.z - dz * t) < sq(margin)) return true;
      }
    }
    return false;
  }

  // Watercolour washes and relief are drawn once, at native texture resolution.
  function paper(w, h = w) {
    const canvas = new OffscreenCanvas(w, h);
    return canvas.getContext('2d', { willReadFrequently: true });
  }
  function fill(c, color) {
    c.fillStyle = color;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }
  function dot(c, x, y, rx, ry, color, tilt = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, 0, tau);
    c.fill();
  }
  function stroke(c, color, size, points) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = size;
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.stroke();
  }
  function wash(c, x, y, rx, ry, color) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function grain(c, strength) {
    const { width, height } = c.canvas;
    const pixels = c.getImageData(0, 0, width, height);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const delta = random(-strength, strength);
      data[i] += delta;
      data[i + 1] += delta;
      data[i + 2] += delta;
    }
    c.putImageData(pixels, 0, 0);
  }
  function texture(c) {
    const tex = new THREE.CanvasTexture(c.canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = min(2, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  function material(c, lit = true, mask = false) {
    const Surface = lit ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial;
    const mat = new Surface({ vertexColors: true, side: THREE.DoubleSide, alphaTest: mask ? 0.42 : 0 });
    if (c) mat.map = texture(c);
    if (mask) {
      mat.map.wrapT = mat.map.wrapS = THREE.ClampToEdgeWrapping;
      mat.map.anisotropy = 1;
    }
    return mat;
  }
  function roofTiles() {
    const c = paper(512);
    fill(c, '#233636');
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 8; i++) {
        const x = i * 64,
          y = j * 64;
        const g = c.createLinearGradient(x, 0, x + 64, 0);
        for (const [u, col] of [
          [0, '#749192'],
          [0.08, '#31464b'],
          [0.16, '#1c3038'],
          [0.6, '#486069'],
          [0.83, '#65848a'],
          [0.92, '#283941'],
          [1, '#a2b2ac']
        ])
          g.addColorStop(u, col);
        c.fillStyle = g;
        c.fillRect(x, y, 64, 64);
        const shade = c.createLinearGradient(0, y, 0, y + 64);
        shade.addColorStop(0, '#101c28b0');
        shade.addColorStop(0.25, '#101c2820');
        shade.addColorStop(0.9, '#ecf8dc15');
        shade.addColorStop(0.94, '#d9ead65a');
        shade.addColorStop(1, '#0a1822');
        c.fillStyle = shade;
        c.fillRect(x, y, 64, 64);
        c.fillStyle = pick(['#17324019', '#b7c7b613', '#32464730']);
        c.fillRect(x, y, 64, 64);
      }
    }
    grain(c, 11);
    return c;
  }
  function timber() {
    const c = paper(256, 512);
    fill(c, '#b99271');
    for (let i = 0; i < 390; i++) {
      const x = random(0, 256),
        y = random(-180, 500),
        s = random(3, 13);
      const line = [];
      for (let j = 0; j < 28; j++) line.push([x + sin((y + j * 7) / 53) * 2 + sin(j / s) * 1.7, y + j * 7]);
      stroke(c, pick(['#4a231931', '#ffedc230', '#40252336']), random(0.4, 2.4), line);
    }
    for (let j = 0; j < 4; j++) {
      const x = random(0, 256),
        y = random(0, 512);
      for (let r = 6; r > 0; r--) dot(c, x, y, r, r * 2.7, r % 2 ? '#613a2845' : '#f6ce8821');
    }
    grain(c, 8);
    return c;
  }
  function stonework() {
    const c = paper(512);
    fill(c, '#515653');
    for (let row = 0; row < 8; row++) {
      for (let i = -1; i < 4; i++) {
        const x = i * 128 + (row % 2) * 64,
          y = row * 64;
        c.fillStyle = pick(['#b7b3a3', '#aaa999', '#bcb9a7', '#959b8d', '#999d90']);
        c.beginPath();
        c.moveTo(x + 3, y + 6);
        c.lineTo(x + 9, y + 1);
        c.lineTo(x + 119, y + 1);
        c.lineTo(x + 126, y + 8);
        c.lineTo(x + 126, y + 58);
        c.lineTo(x + 119, y + 62);
        c.lineTo(x + 3, y + 62);
        c.fill();
        stroke(c, '#fff6d396', 2, [
          [x + 4, y + 15],
          [x + 6, y + 5],
          [x + 118, y + 3]
        ]);
        stroke(c, '#3b454459', 3, [
          [x + 5, y + 60],
          [x + 120, y + 60],
          [x + 125, y + 52]
        ]);
        for (let n = 0; n < 22; n++)
          dot(c, x + random(0, 128), y + random(1, 63), random(1, 13), random(1, 6), '#39393f17');
      }
    }
    grain(c, 17);
    return c;
  }
  function crag() {
    const c = paper(256, 512);
    fill(c, '#a8a99d');
    for (let i = 0; i < 190; i++) {
      const x = random(0, 256),
        y = random(-60, 512);
      const shade = pick(['#152b323d', '#f8f3cb55', '#46524652', '#cfccb944']);
      stroke(c, shade, random(1, 9), [
        [x, y],
        [x + 7, y + 20],
        [x - 3, y + 48],
        [x, y + random(57, 165)]
      ]);
    }
    for (let i = 0; i < 300; i++)
      dot(c, random(0, 256), random(0, 512), random(0.4, 7), random(0.4, 5), '#14383225');
    grain(c, 16);
    return c;
  }
  function plaster() {
    const c = paper(256);
    fill(c, '#f7edd4');
    for (let i = 0; i < 1200; i++)
      dot(c, random(0, 256), random(0, 256), random(0.3, 8), random(0.3, 12), '#5845310a');
    grain(c, 9);
    return c;
  }
  function lattice() {
    const c = paper(256, 384);
    const g = c.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, '#6e4931');
    g.addColorStop(0.34, '#ffd183');
    g.addColorStop(0.72, '#f5bd68');
    g.addColorStop(1, '#99532e');
    fill(c, g);
    c.strokeStyle = '#4e2620';
    c.lineWidth = 9;
    c.strokeRect(3, 3, 250, 378);
    for (let y = 0; y < 384; y += 96) {
      for (let x = 0; x < 256; x += 64) {
        c.lineWidth = 5;
        c.strokeRect(x, y, 64, 96);
        c.strokeRect(x + 11, y + 11, 42, 74);
        c.fillStyle = '#723527';
        c.fillRect(x + 19, y + 39, 26, 18);
        c.fillStyle = '#ffce75';
        c.fillRect(x + 23, y + 43, 18, 10);
      }
    }
    grain(c, 9);
    return c;
  }
  function plaque(name, vertical = false) {
    const c = vertical ? paper(128, 384) : paper(512, 144);
    const w = c.canvas.width,
      h = c.canvas.height;
    fill(c, '#102724');
    c.strokeStyle = '#dfb971';
    c.lineWidth = 5;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 2;
    c.strokeRect(12, 12, w - 24, h - 24);
    c.font = 'bold ' + (vertical ? 81 : 98) + 'px ' + '"Noto Serif CJK SC", "Songti SC", serif';
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillStyle = '#ffdf92';
    [...name].forEach((glyph, i) => {
      const t = (i + 0.5) / name.length;
      c.fillText(glyph, vertical ? w / 2 : w * (0.06 + t * 0.88), vertical ? h * (0.06 + t * 0.88) : h * 0.52);
    });
    return material(c, false);
  }
  let plain, flat, tiles, wood, bricks, cliff, lime, windowPane;
  function makePaints() {
    plain = material();
    flat = material(null, false);
    tiles = material(roofTiles());
    wood = material(timber());
    bricks = material(stonework());
    cliff = material(crag());
    lime = material(plaster());
    windowPane = material(lattice(), false);
  }

  // Merge the fixed meshes by material. Split dense vegetation into cullable groves.
  const batches = new Map();
  let grove = 0;
  function batch(mat, p) {
    const region = grove || 1 + floor((p[0] + 100) / 26) + 12 * floor((p[2] + 90) / 26);
    const key = mat.id + ':' + (landmark || region);
    if (!batches.has(key)) batches.set(key, { mat, landmark, position: [], uv: [], color: [] });
    return batches.get(key);
  }
  const white = 0xffffff;
  const uvSquare = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1]
  ];
  const tint = new THREE.Color();
  function quad(mat, color, a, b, c, d, u = 1, v = 1, uv = uvSquare) {
    const g = batch(mat, a);
    tint.set(color);
    g.position.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      g.uv.push(uv[i][0] * u, uv[i][1] * v);
      g.color.push(tint.r, tint.g, tint.b);
    }
  }
  function finishScenery() {
    for (const g of batches.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(g.color, 3));
      if (g.mat.isMeshLambertMaterial) geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, g.mat);
      if (g.landmark) {
        compounds.push(mesh);
        mesh.userData.z = byId[g.landmark].z;
        const index = sites.findIndex((site) => site.id === g.landmark) + 1;
        geometry.setAttribute(
          'site',
          new THREE.BufferAttribute(new Uint8Array(g.position.length / 3).fill(index), 1, true)
        );
      }
      mesh.castShadow = g.mat !== halo && g.mat !== flat && !g.mat.userData.noShadow;
      if (g.mat.alphaTest) {
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: g.mat.map,
          alphaTest: 0.45,
          side: THREE.DoubleSide
        });
      }
      if (g.mat !== halo) g.mat.onBeforeCompile = sightline;
      g.mat.defaultAttributeValues = { site: [0] };
      mesh.receiveShadow = !g.mat.isMeshBasicMaterial;
      scene.add(mesh);
    }
    batches.clear();
  }
  function box(x, y, z, w, h, d, color, mat = plain) {
    const l = x - w / 2,
      r = x + w / 2,
      n = z - d / 2,
      s = z + d / 2,
      t = y + h;
    const a = [l, y, s],
      b = [r, y, s],
      c = [r, y, n],
      e = [l, y, n];
    const A = [l, t, s],
      B = [r, t, s],
      C = [r, t, n],
      E = [l, t, n];
    const tilesWide = mat === bricks ? 2.7 : 4;
    const u = w / tilesWide,
      v = h / tilesWide,
      side = d / tilesWide;
    quad(mat, color, a, b, B, A, u, v);
    quad(mat, color, b, c, C, B, side, v);
    quad(mat, color, c, e, E, C, u, v);
    quad(mat, color, e, a, A, E, side, v);
    quad(mat, color, A, B, C, E, u, side);
    if (y > 0.1) quad(mat, color, e, c, b, a, u, side);
  }
  function sign(x, y, z, w, h, mat, col = white) {
    quad(mat, col, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]);
  }
  function lathe(x, y, z, profile, col, mat = plain, sides = 8, start = 0) {
    for (let i = 0; i < sides; i++) {
      const a = start + (tau * i) / sides,
        b = a + tau / sides;
      const pt = ([dy, r], angle) => [x + sin(angle) * r, y + dy, z + cos(angle) * r];
      for (let j = 1; j < profile.length; j++) {
        const low = profile[j - 1],
          high = profile[j];
        quad(mat, col, pt(low, a), pt(low, b), pt(high, b), pt(high, a), 0.33, 1);
      }
    }
  }
  function post(x, y, z, r, h, col, mat = wood, sides = 8) {
    lathe(
      x,
      y,
      z,
      [
        [0, r],
        [h, r],
        [h, 0]
      ],
      col,
      mat,
      sides
    );
  }
  function beam(a, b, r, col, mat = plain, sides = 5) {
    const start = vec(...a),
      end = vec(...b);
    const axis = end.clone().sub(start).normalize();
    const across = vec(0, 1, 0);
    if (abs(axis.y) > 0.99) across.set(1, 0, 0);
    across.cross(axis).normalize();
    const up = axis.clone().cross(across);
    function offset(i) {
      const angle = (tau * i) / sides;
      return across
        .clone()
        .multiplyScalar(cos(angle) * r)
        .addScaledVector(up, sin(angle) * r);
    }
    let last = offset(0);
    for (let i = 1; i <= sides; i++) {
      const next = offset(i);
      const at = (p, o) => [p.x + o.x, p.y + o.y, p.z + o.z];
      quad(mat, col, at(start, last), at(start, next), at(end, next), at(end, last));
      last = next;
    }
  }
  function trim(points, r, col, mat = plain, sides = 5) {
    for (let i = 1; i < points.length; i++) beam(points[i - 1], points[i], r, col, mat, sides);
  }
  const brass = 0xf4bb5e,
    red = 0xc44232,
    lacquer = 0x914331,
    pine = 0x453b33,
    slate = 0x344c55;
  // Batch halos with the source compound so hiding a roof also hides its lights.
  const halo = makeHalo();
  function glow(x, y, z, size, color) {
    const half = size * 0.5;
    const a = [x - half, y - half, z + half * 0.42],
      b = [x + half, y - half, z + half * 0.42];
    const c = [x + half, y + half, z - half * 0.42],
      d = [x - half, y + half, z - half * 0.42];
    quad(halo, color, a, b, c, d);
  }
  function lantern(x, y, z, size = 1) {
    const r = size * 0.23;
    lathe(
      x,
      y,
      z,
      [
        [0, 0.6 * r],
        [0.6 * r, r],
        [1.8 * r, r],
        [2.4 * r, 0.6 * r]
      ],
      0xff5730,
      flat,
      10
    );
    for (const t of [0, 2.4]) post(x, y + (t - 0.14) * r, z, r * 0.72, r * 0.28, 0x713425, plain);
    for (const t of [0.36, 1.95]) post(x, y + t * r, z, r * 0.96, r * 0.07, brass, flat);
    post(x, y - 1.08 * r, z, r * 0.13, r, red, plain, 5);
    post(x, y - 1.18 * r, z, r * 0.21, 0.16 * r, brass, flat);
    glow(x, y + 1.1 * r, z + 0.12, size * 1.65, 0xff6818);
  }
  function lightStone(x, z, y = 0, small = false) {
    const h = small ? 0.48 : 0.95;
    box(x, y, z, 0.59, 0.15, 0.59, 0x9b9d88);
    box(x, y + 0.15, z, 0.31, h, 0.31, 0xbab6a3, bricks);
    box(x, y + h, z, 0.59, 0.14, 0.59, 0x767c70);
    box(x, y + h + 0.14, z, 0.4, 0.45, 0.4, 0xffdf81, flat);
    for (const a of [-0.22, 0.22])
      for (const b of [-0.22, 0.22]) {
        box(x + a, y + h + 0.12, z + b, 0.065, 0.52, 0.065, pine);
      }
    lathe(
      x,
      y + h + 0.59,
      z,
      [
        [0, 0.56],
        [0.09, 0.54],
        [0.31, 0.19],
        [0.36, 0]
      ],
      slate,
      plain,
      4,
      PI / 4
    );
    post(x, y + h + 0.9, z, 0.082, 0.16, 0xd5ab68, plain);
    glow(x, y + h + 0.34, z + 0.17, 1.4, 0xffbd53);
    disk(x, z, 0.34);
  }
  function makeHalo() {
    const c = paper(128);
    wash(c, 64, 64, 64, 64, '#fff4be6b');
    wash(c, 64, 64, 38, 38, '#fffde262');
    return new THREE.MeshBasicMaterial({
      map: texture(c),
      fog: false,
      transparent: true,
      vertexColors: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      depthWrite: false
    });
  }

  function pavingStone(c, x, z, w, d) {
    const e = random(0.033, 0.093);
    c.beginPath();
    c.moveTo(x + e, z);
    c.lineTo(x + w - 0.1, z);
    c.lineTo(x + w - 0.017, z + e);
    c.lineTo(x + w - 0.023, z + d - 0.094);
    c.lineTo(x + w - 0.083, z + d - 0.029);
    c.lineTo(x + e, z + d - 0.024);
    c.lineTo(x + 0.014, z + d - 0.08);
    c.lineTo(x + 0.014, z + e * 0.7);
    c.closePath();
    c.fillStyle = pick([
      '#c7bba1',
      '#cdc4ac',
      '#d4c7ae',
      '#c7bfa7',
      '#beb9a5',
      '#c6bca4',
      '#bdb7a6',
      '#d1c5a9'
    ]);
    c.fill();
    stroke(c, '#fff6d28a', 0.036, [
      [x + 0.03, z + d - 0.105],
      [x + 0.03, z + 0.06],
      [x + w - 0.09, z + 0.024]
    ]);
    stroke(c, '#695c506b', 0.03, [
      [x + 0.12, z + d - 0.04],
      [x + w - 0.06, z + d - 0.04],
      [x + w - 0.03, z + 0.11]
    ]);
    for (let i = 0; i < 6; i++)
      dot(
        c,
        x + random(0.06, w - 0.06),
        z + random(0.03, d - 0.03),
        random(0.025, 0.13),
        random(0.02, 0.07),
        '#564d3b1a'
      );
    if (random() < 0.14)
      stroke(c, '#59584954', 0.018, [
        [x + w * 0.29, z],
        [x + w * 0.35, z + d * 0.4],
        [x + w * 0.28, z + d * 0.68]
      ]);
  }
  function pave(c, path, radius) {
    const line = new THREE.CurvePath();
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      line.add(new THREE.LineCurve(new THREE.Vector2(a.x, a.z), new THREE.Vector2(b.x, b.z)));
    }
    const n = Math.ceil(line.getLength() / 0.56);
    let last = line.getPoint(0);
    for (let i = 1; i <= n; i++) {
      const end = line.getPoint(i / n);
      const length = last.distanceTo(end);
      c.save();
      c.translate(last.x, last.y);
      c.rotate(Math.atan2(last.x - end.x, end.y - last.y));
      const stones = radius > 1 ? 3 + (i % 2) : 2;
      let x = -radius;
      for (let j = 0; j < stones; j++) {
        const next =
          j === stones - 1 ? radius : -radius + (2 * radius * (j + 1)) / stones + random(-0.15, 0.15);
        pavingStone(c, x, 0, next - x, length + 0.012);
        x = next;
      }
      for (const side of [-1, 1]) {
        const edge = side * radius;
        if (random() < 0.86) pavingStone(c, edge + (side < 0 ? -0.24 : 0.01), 0, 0.24, length);
        for (let j = 0; j < 8; j++)
          dot(
            c,
            edge + side * random(0.15, 0.65),
            random(0, length),
            random(0.02, 0.075),
            random(0.02, 0.08),
            pick(['#a7a182', '#696d4e', '#d6c9a5'])
          );
      }
      c.restore();
      last = end;
    }
  }
  function courtyard(c, x, z, r) {
    c.save();
    c.beginPath();
    c.arc(x, z, r, 0, tau);
    c.clip();
    c.fillStyle = '#7c7361';
    c.fillRect(x - r, z - r, 2 * r, 2 * r);
    for (let i = 0; i < r * 4; i++) {
      for (let j = -1; j < r * 2; j++) pavingStone(c, x - r + j + (i % 2) * 0.5, z - r + i * 0.5, 1, 0.5);
    }
    c.restore();
    c.beginPath();
    c.arc(x, z, r, 0, tau);
    c.strokeStyle = '#9d977f';
    c.lineWidth = 0.13;
    c.stroke();
  }
  function crest(c, site, size) {
    c.save();
    c.translate(site.x, site.z);
    c.scale(size, size);
    c.strokeStyle = '#676550';
    for (const r of [3.86, 3.68, 3.13, 3, 1.82, 1.7, 0.69]) {
      c.lineWidth = r === 3.68 ? 0.1 : 0.046;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.stroke();
    }
    c.lineWidth = 0.05;
    for (let j = 0; j < 16; j++) {
      c.rotate(PI / 8);
      c.beginPath();
      c.moveTo(0, 1.82);
      c.bezierCurveTo(-0.53, 2.27, -0.2, 2.68, 0, 2.92);
      c.bezierCurveTo(0.2, 2.68, 0.53, 2.27, 0, 1.82);
      c.fillStyle = j % 2 ? '#e3c38080' : '#82846860';
      c.fill();
      c.stroke();
      stroke(c, '#84795e', 0.04, [
        [-0.42, 3.27],
        [0, 3.57],
        [0.42, 3.27]
      ]);
      stroke(c, '#6b715f', 0.065, [
        [0, 0.74],
        [0.22, 1.2],
        [0, 1.68]
      ]);
    }
    c.restore();
  }
  function garden() {
    const res = compact ? 16 : 32;
    const c = paper(gardenW * res, gardenD * res);
    fill(c, '#718e5a');
    c.scale(res, res);
    c.translate(gardenW / 2, gardenD / 2);
    for (let i = 0; i < 3000; i++) {
      const x = random(-56, 56),
        z = random(-43, 43),
        r = random(0.25, 5);
      wash(c, x, z, r * 1.3, r, pick(['#bebb6891', '#2a6451ab', '#b7bb65aa', '#89a45894', '#2c594bba']));
    }
    for (let i = 0; i < 33000; i++) {
      const x = random(-55, 55),
        z = random(-42, 42);
      dot(
        c,
        x,
        z,
        random(0.01, 0.18),
        random(0.02, 0.12),
        pick(['#203a2e26', '#ebe36f36', '#dae86736']),
        random(-1, 1)
      );
    }
    for (const path of paths) {
      const r = 1.16;
      for (const [extra, color] of [
        [1.25, '#6b673c42'],
        [0.8, '#afa0697d'],
        [0.4, '#ac9964'],
        [0, '#827966']
      ]) {
        c.lineJoin = 'round';
        c.lineCap = 'round';
        stroke(
          c,
          color,
          2 * r + extra,
          path.map((p) => [p.x, p.z])
        );
      }
    }
    for (const path of paths) pave(c, path, 1.16);
    for (const site of sites) {
      if (site !== spring) courtyard(c, site.x, site.z, site === hub ? 4.08 : 2.36);
    }
    courtyard(c, spawn.x, spawn.z, 2.96);
    crest(c, hub, 1);
    crest(c, spawn, 0.72);
    // Soft root / foundation shadows stay continuous across the stone and grass.
    for (const o of footprints) {
      const rx = o.radius || o.rx,
        rz = o.radius || o.rz;
      wash(c, o.x, o.z, rx + 0.92, rz + 0.7, '#142a26ce');
    }
    for (let i = 0; i < 9200; i++) {
      const x = random(-50, 50),
        z = random(-36, 36);
      dot(
        c,
        x,
        z,
        random(0.02, 0.08),
        random(0.016, 0.047),
        pick(['#ffd67888', '#e9ebe0a4', '#3347336b']),
        random(-1, 1)
      );
    }
    const ground = material(c);
    ground.userData.noShadow = true;
    ground.userData.ground = true;
    const x = gardenW / 2,
      z = gardenD / 2;
    quad(ground, white, [-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]);
    box(0, -0.31, 0, 230, 0.29, 205, 0x657e5a);
  }

  let water;
  function lotusPool() {
    const c = paper(512);
    fill(c, '#318f91');
    for (let i = 0; i < 170; i++) {
      wash(
        c,
        random(0, 512),
        random(0, 512),
        random(12, 98),
        random(15, 98),
        pick(['#77c4b564', '#17455064', '#a5d6b943'])
      );
    }
    for (let i = 0; i < 890; i++) {
      const x = random(0, 512),
        y = random(0, 512);
      stroke(c, pick(['#effff579', '#effff549', '#21495554']), random(1, 3), [
        [x, y],
        [x + random(3, 37), y + random(-2, 2)]
      ]);
    }
    water = material(c);
    water.userData.noShadow = true;
    const { x, z, rx, rz } = pool;
    const edge = (t) => [x + rx * sin(t), 0.034, z + rz * cos(t)];
    for (let i = 0; i < 88; i++) {
      const t = (i * tau) / 88;
      const a = edge(t),
        b = edge(t + tau / 88);
      const uv = (p) => [p[0] / 6, p[2] / 6];
      quad(water, 0xd6fffd, a, b, [x, 0.034, z], [x, 0.034, z], 1, 1, [
        uv(a),
        uv(b),
        uv([x, 0, z]),
        uv([x, 0, z])
      ]);
      if (i % 2 === 0) rock(a[0], a[2], random(0.36, 0.78), random(0.26, 0.7));
    }
    for (let i = 0; i < 50; i++) {
      const t = random(0, tau),
        d = random(0.46, 0.88);
      const lx = x + sin(t) * rx * d,
        lz = z + cos(t) * rz * d;
      lathe(
        lx,
        0.054,
        lz,
        [
          [0, 0.18],
          [0.02, 0]
        ],
        pick([0x6ca75c, 0x5f9b7c, 0x9ab451]),
        plain,
        7
      );
      if (i % 6 === 0)
        lathe(
          lx,
          0.068,
          lz,
          [
            [0, 0.04],
            [0.15, 0.102],
            [0.23, 0]
          ],
          0xffafbc,
          flat,
          7
        );
    }
    for (let i = -3; i <= 3; i++) rock(x + 1.05 * i, z - 2.26, 0.94, random(1.3, 3.3));
    for (let i = -5; i <= 5; i++) {
      const dx = x + i * 0.116;
      const ft = z - 1.49 + random(-0.09, 0.09);
      const col = pick([0x75c9cd, 0x95dfe1, 0xe3fff9]);
      quad(flat, col, [dx, 0.07, ft], [dx + 0.13, 0.07, ft], [dx + 0.13, 1.72, z - 2.05], [dx, 1.72, z - 2.05]);
      rock(dx, ft, 0.19, 0.14, 0xe2fcfc);
    }
  }
  // A swept hip roof. Adjacent faces share the curved hip, while the outer
  // fascia turns up at each of the four corners. Tile courses follow the pitch.
  function roof(x, y, z, w, d, height, shade = white) {
    const ridge = max(0.04, w / 2 - d * 0.39);
    const lift = min(0.95, d * 0.132);
    const rows = 6;
    function point(u, v, face) {
      const half = mix(ridge, w / 2, v);
      const side = abs(face) === 2;
      const xx = side ? Math.sign(face) * half : u * half;
      const zz = ((v * d) / 2) * (side ? u : face);
      const flare = side ? 1 : abs(u) ** 4;
      const yy = height * (1 - v) ** 1.78 + lift * flare * (0.31 + 0.69 * v * v);
      return [x + xx, y + yy, z + zz];
    }
    for (const face of [1, -1, 2, -2]) {
      const front = abs(face) === 1;
      const count = front ? 18 : 12;
      function row(j) {
        return Array.from({ length: count + 1 }, (_, i) => point((2 * i) / count - 1, j / rows, face));
      }
      function coords(p, v) {
        return [(front ? p[0] : p[2]) / 1.68, ((1 - v) * d) / 3.65];
      }
      let upper = row(0);
      for (let j = 1; j <= rows; j++) {
        const lower = row(j);
        for (let k = 0; k < count; k++) {
          const a = lower[k],
            b = lower[k + 1],
            c = upper[k + 1],
            e = upper[k];
          const t = j / rows,
            s = (j - 1) / rows;
          quad(tiles, shade, a, b, c, e, 1, 1, [coords(a, t), coords(b, t), coords(c, s), coords(e, s)]);
        }
        upper = lower;
      }
      const edge = upper;
      trim(edge, 0.118, 0x243a40);
      trim(
        edge.map(([a, b, c]) => [a, b - 0.13, c]),
        0.057,
        brass
      );
      trim(
        edge.map(([a, b, c]) => [a, b - 0.235, c]),
        0.094,
        lacquer
      );
      if (front) {
        for (const u of [-1, 1]) {
          const hip = Array.from({ length: rows + 1 }, (_, i) => point(u, i / rows, face));
          const [a, b, c] = hip[rows];
          hip.push([a + 0.19 * u, b + 0.27, c + 0.17 * face], [a + 0.24 * u, b + 0.5, c + 0.22 * face]);
          trim(hip, 0.113, 0x2d4242, plain, 8);
          trim(
            hip.map(([px, py, pz]) => [px, py + 0.11, pz]),
            0.038,
            brass
          );
          if (w >= 6) {
            post(a, b - 0.62, c, 0.025, 0.49, brass, plain, 4);
            lathe(
              a,
              b - 0.82,
              c,
              [
                [0, 0.14],
                [0.2, 0.07],
                [0.24, 0]
              ],
              brass
            );
          }
        }
      }
      // Dark under-eaves, visible between the carved corbels.
      for (let k = 0; k < count; k++) {
        const a = edge[k],
          b = edge[k + 1];
        const inner = (p) => [mix(x, p[0], 0.67), y - 0.22, mix(z, p[2], 0.67)];
        const lower = (p) => [p[0], p[1] - 0.2, p[2]];
        quad(wood, 0x6c3527, lower(a), lower(b), inner(b), inner(a));
      }
    }
    const crest = Array.from({ length: 15 }, (_, i) => point(i / 7 - 1, 0, 1));
    trim(crest, 0.155, 0x32474b);
    trim(
      crest.map(([a, b, c]) => [a, b + 0.15, c]),
      0.046,
      brass
    );
    for (const u of [-1, 1]) {
      const [a, b, c] = point(u, 0, 1);
      trim(
        [
          [a - u * 0.14, b + 0.14, c],
          [a + u * 0.14, b + 0.15, c],
          [a + u * 0.29, b + 0.52, c],
          [a + u * 0.42, b + 0.61, c]
        ],
        0.102,
        0x415456
      );
      post(a, b + 0.18, c, 0.09, 0.21, brass, plain);
    }
  }
  function steps(x, z, w) {
    for (let i = 0; i < 3; i++) box(x, 0.01, z + 0.81 - 0.32 * i, w, 0.16 * (i + 1), 0.35, 0xccc7b6, bricks);
    for (const dx of [-1, 1]) {
      beam([x + (dx * w) / 2, 0.19, z + 0.99], [x + (dx * w) / 2, 0.58, z], 0.13, 0x999a8d, plain, 6);
    }
  }
  function railing(x, y, z, w) {
    const count = Math.ceil(w / 0.84);
    box(x, y + 0.66, z, w, 0.12, 0.15, red);
    box(x, y + 0.14, z, w, 0.09, 0.12, lacquer);
    for (let i = 0; i <= count; i++) {
      const xx = x + w * (i / count - 0.5);
      box(xx, y, z, 0.105, 0.84, 0.105, red);
      box(xx, y + 0.84, z, 0.13, 0.07, 0.13, brass);
      if (i < count) box(xx + w / count / 2, y + 0.18, z, 0.06, 0.48, 0.06, lacquer);
    }
  }
  function brackets(x, y, z) {
    box(x, y - 0.36, z, 0.58, 0.15, 0.38, 0x883225);
    box(x, y - 0.22, z, 0.32, 0.15, 0.78, 0x45716c);
    box(x, y - 0.11, z, 0.89, 0.12, 0.39, 0x993929);
    box(x, y - 0.19, z + 0.425, 0.17, 0.12, 0.09, brass);
  }
  function hall(x, z, w, d, name, { upper = false, tile = white, timber = 0x783b2f } = {}) {
    const front = z + d / 2;
    const h = upper ? 3.86 : 3.35;
    const bays = w > 6 ? 5 : 3;
    const col = timber;
    foundation(x, z, w / 2 + 0.23, d / 2 + 0.84);
    box(x, 0, z, w + 0.6, 0.49, d + 1.26, white, bricks);
    box(x, 0.49, z, w + 0.72, 0.1, d + 1.34, 0xb4b09f);
    steps(x, front + 0.65, w * 0.45);
    foundation(x, front + 1.04, w * 0.23, 0.48);
    function floorAt(y, top, span, depth, door) {
      const face = z + depth / 2;
      box(x, y, z, span, top - y, depth, upper ? 0xeab880 : 0xfffbea, lime);
      for (const t of [y, y + 0.59, top - 0.42, top - 0.16]) {
        box(x, t, z, span + 0.16, 0.13, depth + 0.16, col);
      }
      for (let i = 0; i <= bays; i++) {
        const xx = x + span * (i / bays - 0.5);
        box(xx, y, face + 0.065, 0.132, top - y, 0.157, col);
        post(xx, y, face + 0.62, 0.127, top - y, col, plain);
        post(xx, y, face + 0.62, 0.163, 0.21, 0x7e7e73, plain);
        post(xx, top - 0.59, face + 0.62, 0.14, 0.08, brass, plain);
        brackets(xx, top, face + 0.62);
        if (i === bays) continue;
        const mid = xx + (0.5 * span) / bays;
        if (door && i === (bays - 1) / 2) {
          box(mid, y, face + 0.056, span / bays - 0.13, 2.28, 0.13, 0x874737, wood);
          box(mid, y, face + 0.137, 0.048, 2.28, 0.06, pine);
          for (const dir of [-1, 1]) {
            box(mid + dir * 0.102, y + 1.01, face + 0.16, 0.079, 0.13, 0.035, brass);
            sign(
              mid + ((dir * span) / bays) * 0.231,
              y + 1.33,
              face + 0.142,
              (span / bays) * 0.37,
              0.68,
              windowPane
            );
          }
        } else {
          sign(mid, y + 0.74, face + 0.018, span / bays - 0.21, top - y - 1.35, windowPane);
          box(mid, y + 0.7, face + 0.047, span / bays - 0.13, 0.085, 0.18, col);
        }
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          box(x + (s * span) / 2, y, z + depth * (i / 3 - 0.5), 0.14, top - y, 0.125, col);
        }
        lantern(x + s * span * 0.398, top - 1.2, face + 0.72, 0.91);
      }
      box(x, top - 0.42, face + 0.62, span + 0.76, 0.31, 0.29, col);
      box(x, top - 0.39, face + 0.62, span + 0.78, 0.045, 0.31, brass);
    }
    floorAt(0.59, h, w, d, true);
    if (upper) {
      roof(x, h, z, w + 2.36, d + 2.35, 1.52, tile);
      const balcony = h + 1.37;
      box(x, h, z, w - 1.42, 1.41, d - 1.46, 0x6b3026);
      box(x, balcony - 0.13, z, w + 0.02, 0.2, d + 0.83, 0x923e28);
      railing(x, balcony, z + d / 2 + 0.34, w);
      floorAt(balcony, balcony + 2.77, w - 1.16, d - 1.11, false);
      roof(x, balcony + 2.77, z, w + 1.42, d + 1.74, 2.05, tile);
    } else roof(x, h, z, w + 2.16, d + 2.58, min(2.37, w * 0.31), tile);
    if (name) {
      box(x, h - 1.01, front + 0.735, 2.48, 0.78, 0.16, 0x572d23);
      sign(x, h - 0.971, front + 0.821, 2.36, 0.7, plaque(name));
      for (const s of [-1, 1]) {
        box(x + s * w * 0.634, 0, front + 1.12, 0.1, 3.62, 0.095, pine);
        box(x + s * w * 0.634, 3.4, front + 1.12, 1.04, 0.095, 0.16, brass);
        sign(x + s * w * 0.634, 1.24, front + 1.183, 0.85, 2.17, plaque(name.slice(0, 2), true));
        disk(x + s * w * 0.634, front + 1.12, 0.17);
      }
    }
  }
  function archway({ x, z, name }, shade = white) {
    for (const dx of [-4.18, -2, 2, 4.18]) {
      const tall = abs(dx) < 3;
      const y = tall ? 5.23 : 3.94;
      box(x + dx, 0, z, 0.84, 0.39, 1.14, white, bricks);
      box(x + dx, 0.39, z, 0.56, 0.97, 0.61, 0xc7b9a3);
      post(x + dx, 1.36, z, 0.232, y - 1.36, red, plain);
      for (const h of [1.39, y - 0.56, y - 0.36]) post(x + dx, h, z, 0.25, 0.096, brass, plain);
      brackets(x + dx, y, z);
      foundation(x + dx, z, 0.42, 0.57);
    }
    for (const side of [-1, 1]) {
      const xx = x + 3.12 * side;
      box(xx, 2.78, z, 2.44, 0.32, 0.32, lacquer);
      box(xx, 3.43, z, 2.64, 0.41, 0.55, lacquer);
      roof(xx, 3.95, z, 3.68, 2.34, 1.02);
      lantern(xx, 2, z + 0.26, 1.19);
    }
    box(x, 3.3, z, 4.76, 0.32, 0.46, lacquer);
    box(x, 4.17, z, 5.04, 0.64, 0.52, 0x316965);
    box(x, 4.81, z, 5.72, 0.33, 0.56, lacquer);
    box(x, 4.53, z, 5.39, 0.068, 0.65, brass);
    for (const side of [-1, 1]) {
      lantern(x + side * 1.57, 2.35, z + 0.03, 1.27);
      lightStone(x + side * 2.13, z + 2.14);
    }
    roof(x, 5.21, z, 6.12, 3, 1.32, shade);
    sign(x, 3.6, z + 0.96, 2.64, 0.86, plaque(name));
  }
  function parasol(x, z, h, color) {
    disk(x, z, 0.21);
    post(x, 0, z, 0.065, h + 0.2, pine);
    post(x, h + 0.12, z, 0.096, 0.17, brass, plain);
    function point(angle, r) {
      return [x + r * sin(angle), h - 0.16 * r - 0.16 * r * r, z + r * cos(angle)];
    }
    for (let i = 0; i < 20; i++) {
      const a = (tau * i) / 20,
        b = (tau * (i + 1)) / 20;
      for (const [r, R] of [
        [0, 0.76],
        [0.76, 1.04],
        [1.04, 1.1],
        [1.1, 1.32]
      ]) {
        quad(plain, r === 1.04 ? 0xffdb83 : color, point(a, r), point(b, r), point(b, R), point(a, R));
        beam(point(a, r), point(a, R), 0.013, 0x945035, plain, 3);
      }
      if (i % 2 === 0) {
        const [u, v, w] = point(a, 1.31);
        post(u, v - 0.31, w, 0.023, 0.31, brass, plain, 4);
        post(u, v - 0.45, w, 0.038, 0.17, red, plain, 5);
      }
    }
  }
  function jar(x, z, r, tone) {
    lathe(
      x,
      0,
      z,
      [
        [0, r * 0.68],
        [r * 0.32, r * 0.86],
        [1.4 * r, r],
        [r * 1.89, 0.52 * r],
        [2 * r, 0.54 * r],
        [r * 2.15, 0.6 * r],
        [r * 2.17, 0]
      ],
      tone,
      plain,
      10
    );
    post(x, r * 2.18, z, r * 0.61, r * 0.11, 0x532d27, plain);
    post(x, r * 1.27, z, r * 1.03, r * 0.17, brass, plain);
    disk(x, z, r);
  }
  function rock(x, z, r, h, color = 0xa5ac99) {
    const n = h > 2 ? 10 : 6,
      base = random(0, tau),
      lean = random(-0.31, 0.31);
    let ring = [];
    for (const [level, size] of [
      [-0.06, 1],
      [0.48, 0.91],
      [0.87, 0.65],
      [1, 0.27],
      [1.01, 0]
    ]) {
      const next = [];
      for (let i = 0; i < n; i++) {
        const a = base + (i * tau) / n,
          width = size * r * random(0.83, 1.15);
        next.push([
          x + sin(a) * width + level * lean * r,
          h * level * random(0.945, 1.04),
          z + cos(a) * width * 0.86
        ]);
      }
      if (ring.length) {
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const top = level === 1.01;
          const shade = top && h > 0.42 ? 0x829455 : color;
          quad(cliff, shade, ring[i], ring[j], next[j], next[i], 0.53, 0.64);
        }
      }
      ring = next;
    }
  }
  // Painted cutout foliage. Branches taper into layered daubs, with a lit edge
  // on top and sparse detached leaf marks around the silhouette.
  function branch(c, x, y, xx, yy, w) {
    const bend = (xx - x) * 0.16;
    const twist = sin(x * 34 + y) * w;
    const knotX = mix(x, xx, 0.7) + twist * 0.4;
    const knotY = mix(y, yy, 0.7) + twist * 0.43;
    const line = [
      [x, y],
      [(x + xx) * 0.5 + bend, (y + yy) * 0.5 + w * 0.22],
      [knotX, knotY],
      [xx, yy]
    ];
    c.lineJoin = 'round';
    c.lineCap = 'round';
    stroke(c, '#292d28', w, line);
    stroke(c, '#68513e', w * 0.69, line);
    stroke(
      c,
      '#bb9467',
      w * 0.12,
      line.map(([u, v]) => [u - 0.25 * w, v])
    );
    stroke(
      c,
      '#423931',
      w * 0.085,
      line.map(([u, v]) => [u + 0.11 * w, v - w * 0.14])
    );
  }
  const pineInk = ['#112e2b', '#12382f', '#235040', '#3b6745', '#74934f', '#a4ad60'];
  const cherryInk = ['#662e37', '#924049', '#bf5760', '#e68285', '#ffb7a6', '#ffded1'];
  const ginkgoInk = ['#663e29', '#a45524', '#c77624', '#eb9d32', '#ffc64a', '#ffea94'];
  function leaves(c, x, y, w, h, colors) {
    const blossom = colors === cherryInk;
    for (let i = 0; i < 44; i++) {
      const a = random(0, tau),
        d = sqrt(random());
      const xx = x + cos(a) * d * w,
        yy = y + sin(a) * h * d;
      const r = random(0.14, 0.29) * w;
      const shade = clamp(floor(1.8 - (yy - y) / h + random(-0.7, 0.7)), 0, 3);
      dot(c, xx, yy, r, r * 0.58, colors[shade], random(-0.4, 0.4));
      for (let j = 0; j < 28; j++) {
        const dx = random(-r, r),
          dy = random(-r * 0.69, r * 0.27);
        const col = colors[clamp(shade + floor(random(0.1, 2.4) - dy / r), 0, 5)];
        dot(c, xx + dx, yy + dy, random(1, r * 0.29), random(0.8, blossom ? 3.2 : 2.4), col, random(-1.2, 1.2));
      }
    }
    for (let i = 0; i < 250; i++) {
      const a = random(0, tau),
        d = random(0.54, 1.18);
      const shade = clamp(floor(random(1, 5) - sin(a)), 0, 5);
      dot(
        c,
        x + cos(a) * d * w,
        y + sin(a) * d * h,
        random(1, 6),
        random(0.8, 3),
        colors[shade],
        random(-1.1, 1.1)
      );
    }
  }
  function treeInk(ink) {
    const c = paper(640, 704);
    const pineTree = ink === pineInk;
    const lean = random(-43, 43),
      sign = random() < 0.5 ? -1 : 1;
    const crowns = [];
    let x = 320,
      y = 698;
    for (let i = 0; i < 9; i++) {
      const t = (i + 1) / 9;
      const xx = 320 + sin(t * 7) * 41 * sign + t * lean,
        yy = 692 - 575 * t;
      const w = 36 * (1 - t) + 4;
      branch(c, x, y, xx, yy, w);
      if (i >= 2) {
        const side = (i % 2 ? 1 : -1) * sign;
        const endX = 320 + side * random(147, 193) * (1.6 - t);
        const endY = yy - random(2, 53);
        const mx = mix(xx, endX, 0.62),
          my = mix(yy, endY, 0.5) + random(-14, 28);
        branch(c, xx, yy, mx, my, w * 0.54);
        branch(c, mx, my, endX, endY, w * 0.33);
        crowns.push([endX, endY, random(70, 93), pineTree ? random(27, 43) : random(53, 79)]);
        for (let k = 0; k < 3; k++) {
          const bx = mx + random(-55, 49),
            by = my - random(24, 81);
          branch(c, mx, my, bx, by, w * 0.23);
          crowns.push([bx, by, random(37, 69), pineTree ? random(19, 32) : random(36, 61)]);
        }
      }
      x = xx;
      y = yy;
    }
    crowns.push([x, 93, 98, 51]);
    for (const [xx, yy, w, h] of crowns) {
      leaves(c, clamp(xx, 1.36 * w, 640 - w * 1.36), max(yy, h * 1.4 + 8), w, h, ink);
    }
    for (let j = 0; j < 4; j++) branch(c, 320, 665, 320 + random(-59, 53), 695, random(4, 10));
    return material(c, false, true);
  }
  function bambooInk() {
    const c = paper(448, 704);
    for (let i = 0; i < 11; i++) {
      const base = 224 + random(-83, 83),
        bend = random(-79, 79);
      const top = random(57, 262),
        w = random(3.4, 7.8);
      const point = (t) => [base + bend * t * t, 694 - t * (694 - top)];
      for (let j = 0; j < 12; j++) {
        const [x, y] = point((j + 1) / 12);
        stroke(c, '#31482a', w + 1, [point(j / 12), [x, y]]);
        stroke(c, '#91a449', w * 0.49, [point(j / 12), [x, y]]);
        stroke(c, '#293d24', 2.6, [
          [x - w * 0.73, y],
          [x + w * 0.73, y]
        ]);
        if (j < 4 || random() < 0.22) continue;
        const s = random() < 0.5 ? -1 : 1,
          l = random(21, 64);
        stroke(c, '#3c552a', 1.9, [
          [x, y],
          [x + s * l, y - 34]
        ]);
        for (let k = 0; k < 14; k++) {
          const t = random(0.35, 1);
          const xx = x + s * l * t,
            yy = y - 34 * t;
          const angle = random(-1.46, 1.09),
            r = random(9, 25);
          const a = s * cos(angle) * r,
            b = sin(angle) * r;
          const col = pick(['#294829', '#44672c', '#648431', '#819935', '#aaba49', '#b1c34e']);
          c.beginPath();
          c.moveTo(xx, yy);
          c.quadraticCurveTo(xx + a - b * 0.43, yy + b + a * 0.43, xx + a * 2, yy + b * 2);
          c.quadraticCurveTo(xx + a - b * 0.02, yy + b + a * 0.02, xx, yy);
          c.fillStyle = col;
          c.fill();
        }
      }
    }
    return material(c, false, true);
  }
  const meadowInk = ['#1a4436', '#2b5339', '#4e7437', '#6c943f', '#9eae57', '#c2c76b'];
  function shrubInk(flowers) {
    const c = paper(256, 176);
    leaves(c, 126, 98, 94, 49, meadowInk);
    for (let i = 0; i < 280; i++) {
      const x = random(19, 235),
        y = random(114, 165);
      const h = random(12, 56);
      stroke(c, pick(meadowInk), random(1, 3), [
        [x, y],
        [x + random(-26, 26), y - h]
      ]);
    }
    if (flowers) {
      for (let i = 0; i < 90; i++) {
        const x = random(31, 226),
          y = random(28, 128);
        dot(c, x, y, random(1.2, 5.3), random(1.4, 4.1), pick(flowers));
      }
    }
    const mat = material(c, false, true);
    mat.userData.noShadow = true;
    return mat;
  }
  function fronds() {
    const c = paper(144, 112);
    for (let j = 0; j < 66; j++) {
      const x = random(27, 117);
      const dx = (x - 72) * 0.47 + random(-9, 9),
        dy = random(31, 98) * (1 - 0.013 * abs(x - 72));
      c.fillStyle = pick(['#49632d', '#5a793a', '#749348', '#98ab51', '#afba52', '#d4ce75']);
      c.beginPath();
      c.moveTo(x, 104 - (j % 9));
      c.quadraticCurveTo(x + dx * 0.69, 103 - dy * 0.91, x + dx, 109 - dy);
      c.lineTo(x + 5, 105 - (j % 9));
      c.fill();
    }
    const mat = material(c, false, true);
    mat.userData.noShadow = true;
    return mat;
  }
  function plant(mat, x, z, h, w, tilt = 0.16) {
    grove = 1 + floor((x + 90) / 21) + 12 * floor((z + 78) / 21);
    const a = w / 2;
    quad(
      mat,
      white,
      [x - a, -0.025, z],
      [x + a, -0.025, z],
      [x + a, h, z - h * tilt],
      [x - a, h, z - h * tilt]
    );
    grove = 0;
  }
  // Carve a soft window only in scenery between the lens and the walker.
  // The same screen-space threshold on every layer keeps dense groves readable.
  const focus = { value: vec(0, 0, 0) };
  function sightline(shader) {
    shader.uniforms.walker = focus;
    const varying = 'varying vec3 sight; varying float poi;\n';
    shader.vertexShader =
      'uniform vec3 walker; attribute float site;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    poi=site; vec3 eye=(viewMatrix*vec4(walker,1.)).xyz;
    sight=vec3(mvPosition.xy*eye.z/mvPosition.z-eye.xy,mvPosition.z-eye.z);`
      );
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
    if(sight.z>.12) {
      float radius=length(sight.xy*vec2(.87,.67));
      float grain=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(smoothstep(1.02,1.64,radius)<grain || smoothstep(8.,8.5,sight.z)>grain) discard;
    }`
        )
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=poi;');
  }
  const film = new THREE.Scene();
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  let negative, grade;
  function lens() {
    const mip = renderer.capabilities.isWebGL2;
    negative = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      generateMipmaps: mip
    });
    grade = new THREE.ShaderMaterial({
      uniforms: {
        picture: { value: negative.texture },
        atlas: { value: 0 },
        depthTex: { value: depth },
        inv: { value: inverse },
        visible: { value: null },
        extent: { value: new THREE.Vector2() },
        pixel: { value: new THREE.Vector2() }
      },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 st;
      void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
      fragmentShader: `
      uniform sampler2D picture, depthTex, visible;
      uniform mat4 inv;
      uniform vec2 extent;
      uniform vec2 pixel;
      uniform float atlas;
      varying vec2 st;
      void main(){
        // A narrow focus band through the traveller, a lighter wash at the edges.
        vec2 uv=st;
        vec2 edge=abs(2.*uv-1.)*mix(1.22,1.,atlas);
        float distanceToRim=max(edge.x,edge.y);
        float bokeh=mix(1.95*smoothstep(.62,1.04,edge.y),1.05*smoothstep(.84,1.,distanceToRim),atlas);
        vec2 offset=pixel*(.36+.45*bokeh);
        vec3 ink=texture2D(picture,uv,bokeh).rgb*.44;
        ink+=texture2D(picture,uv+offset,bokeh).rgb*.14;
        ink+=texture2D(picture,uv-offset,bokeh).rgb*.14;
        ink+=texture2D(picture,uv+vec2(offset.x,-offset.y),bokeh).rgb*.14;
        ink+=texture2D(picture,uv+vec2(-offset.x,offset.y),bokeh).rgb*.14;
        vec3 bloom=texture2D(picture,uv,4.).rgb;
        ink+=max(bloom-.54,0.)*.21;
        ink=(ink-.44)*1.076+.43;
        ink+=vec3(.02,.052,.071)*(1.-smoothstep(.12,.6,ink.g));
        if(atlas<.5) {
          vec4 world=inv*vec4(uv*2.-1.,texture2D(depthTex,uv).x*2.-1.,1.);
          vec2 pos=world.xz/world.w+vec2(40.,30.);
          float unseen=1.-texture2D(visible,pos/extent).r;
          ink=mix(ink,vec3(.83,.89,.84),.68*unseen);
        }
        float vignette=dot(edge,edge);
        vec3 gold=vec3(1.,.81,.48);
        ink+=gold*max(.0,.76-length(vec2(uv.x-.26,uv.y-1.15)))*.16;
        ink*=1.-.123*vignette;
        float mist=atlas*smoothstep(.61,1.18,length(edge*vec2(1.05,.8)));
        ink=mix(ink,vec3(.86,.91,.84),mist*.29);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
        gl_FragColor=vec4(ink+.018*grain,1.);
      }
    `
    });
    film.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade));
  }

  // Each front stair or gap opens onto an existing door. Widths and setbacks
  // follow the stone foundations in human_peaks, not the old painted roof bounds.
  function spire(x, z, levels, roofTint, frame) {
    const base = 2.15;
    foundation(x, z, base * 0.61, base * 0.61);
    box(x, 0, z, 2.82, 0.53, 2.82, white, bricks);
    for (let i = 0; i < levels; i++) {
      const y = 0.53 + i * 1.64,
        w = base - 0.19 * i;
      box(x, y, z, w, 1.29, w, 0xffefca, lime);
      box(x, y, z, w + 0.23, 0.22, w + 0.23, frame);
      for (const s of [-1, 1]) {
        for (const k of [-1, 1]) post(x + (s * w) / 2, y, z + (k * w) / 2, 0.105, 1.36, frame, plain);
        box(x, y + 0.84, z + (s * w) / 2, w, 0.48, 0.074, frame);
      }
      sign(x, y + 0.4, z + w / 2 + 0.05, w * 0.69, 0.73, windowPane);
      roof(x, y + 1.29, z, w + 1.29, w + 1.29, 1.11, roofTint);
    }
    const top = 1.19 + levels * 1.64;
    lathe(
      x,
      top,
      z,
      [
        [0, 0.12],
        [0.18, 0.32],
        [0.45, 0.12],
        [0.56, 0.22],
        [1.18, 0]
      ],
      brass
    );
  }

  // A bronze armillary over the stargazers' gate, with intersecting meridians.
  function armillary(x, y, z, r) {
    for (const tilt of [0, 1.11, -1.11]) {
      const pts = Array.from({ length: 33 }, (_, i) => {
        const a = (tau * i) / 32;
        return [x + r * cos(a), y + r * sin(a) * cos(tilt), z + r * sin(a) * sin(tilt)];
      });
      trim(pts, 0.052, brass);
    }
    beam([x - 0.71 * r, y - 1.08 * r, z], [x + 0.71 * r, y + 1.08 * r, z], 0.046, brass);
    lathe(
      x,
      y - 0.35,
      z,
      [
        [0, 0],
        [0.16, 0.3],
        [0.39, 0.37],
        [0.59, 0.26],
        [0.7, 0]
      ],
      0xffce73,
      flat,
      12
    );
    glow(x, y, z, 0.98, 0xffba4a);
  }

  function sword(x, z, h) {
    box(x, 0, z, 0.87, 0.38, 0.89, white, bricks);
    const edge = [x, 0.4, z],
      point = [x, h, z],
      spine = [x, h - 0.64, z + 0.16];
    for (const s of [-1, 1]) {
      const offset = x + s * 0.37;
      const shoulder = [offset, h - 0.74, z];
      quad(plain, s < 0 ? 0xdff6ed : 0x78a0b3, edge, [offset, 0.4, z], shoulder, spine);
      quad(plain, white, shoulder, point, spine, spine);
    }
    box(x, 0.79, z, 1.29, 0.15, 0.45, brass);
    box(x, 1.07, z, 0.53, 0.56, 0.47, 0x495260);
    box(x, 1.32, z, 0.64, 0.08, 0.52, brass);
  }

  function sects() {
    // Width, front setback, glazed tile tint and column lacquer vary by lineage.
    const halls = [
      ['zhandian', 7.8, 2.75, 0xc4a599, 0x922f25, true],
      ['qingluan', 10.1, 1.79, 0x6edace, 0x235866, true],
      ['leiyin', 7, 1.91, 0xe7ca84, 0x8c3c22],
      ['qinglian', 9.1, 3.04, 0x88ead6, 0x307066],
      ['xuehun', 8.2, 2.26, 0xd6ecff, 0x45597b],
      ['biyun', 8.3, 3.05, 0x88c782, 0x4b5342],
      ['liuli', 9.45, 2.36, 0x7cc6fc, 0x384e72]
    ];
    for (const [id, w, offset, tile, timber, upper] of halls) {
      const site = byId['faction_' + id],
        { x, z, name } = site;
      landmark = site.id;
      const d = upper ? 2.72 : 2.24,
        front = z - offset;
      hall(x, front - d / 2, w, d, name, { upper, tile, timber });
      for (const side of [-1, 1]) {
        const xx = x + side * (w / 2 + 1.36);
        if (id === 'zhandian') sword(xx, front + 1.16, 5.08);
        if (id === 'leiyin') spire(xx, front - 1, 3, tile, timber);
        if (id === 'qingluan') {
          hall(xx, front - 1.6, 2.94, 2.23, null, { tile, timber });
          lantern(xx, 2.15, front + 0.83, 1.16);
        }
        if (id === 'liuli') {
          spire(xx, front - 0.2, 2, tile, timber);
          armillary(x + side * 3.1, 1.53, front + 1.41, 0.78);
        }
        if (id === 'qinglian') {
          // Open stone lotus lamps flank the green eaves.
          const lx = x + side * 3.7;
          post(lx, 0, z - 0.85, 0.26, 1.02, 0xdbdecf, bricks);
          for (let i = 0; i < 10; i++) {
            const a = (tau * i) / 10;
            lathe(
              lx + 0.32 * cos(a),
              0.94,
              z - 0.85 + 0.32 * sin(a),
              [
                [0, 0.09],
                [0.4, 0.21],
                [0.76, 0]
              ],
              i % 2 ? 0xffbcb2 : 0xffdebf,
              plain,
              6
            );
          }
          lantern(lx, 1.18, z - 0.85, 0.9);
        }
        if (id === 'xuehun') {
          for (let k = 0; k < 5; k++) {
            const dx = xx + side * random(-0.58, 0.63),
              dz = front + random(-1.8, 0.3);
            lathe(
              dx,
              0,
              dz,
              [
                [0, 0.41],
                [1.4, 0.31],
                [random(2.1, 4.25), 0]
              ],
              k % 2 ? 0x9dddeb : 0xc6ecff,
              plain,
              5
            );
          }
        }
        if (id === 'biyun') {
          parasol(xx, front + 0.21, 2.44, 0x47786f);
          for (let j = 0; j < 3; j++) jar(xx + side * j * 0.68, front + 1, random(0.25, 0.45), 0x38756b);
        }
        lightStone(x + side * 2.49, z + 0.97, 0, true);
      }
    }
    const star = byId.faction_ziwei;
    landmark = star.id;
    archway({ ...star, z: star.z - 1.1 }, 0xd59ce4);
    armillary(star.x, 7.83, star.z - 1.14, 1.26);
    for (const side of [-1, 1]) spire(star.x + side * 4.87, star.z - 3.7, 4, 0xb195d8, 0x6b4164);
  }

  function stations() {
    const supply = byId.human_peaks_supply;
    landmark = supply.id;
    hall(supply.x - 0.46, supply.z - 3.14, 5.26, 2.6, supply.name);
    for (const s of [-1, 1]) {
      const x = supply.x + s * 4.31;
      parasol(x, supply.z - 0.92, 2.4, s === 1 ? 0xdb5938 : 0xe19738);
      box(x, 0, supply.z - 0.94, 2.34, 0.76, 0.89, 0x89392a, wood);
      for (let i = 0; i < 4; i++)
        jar(x + (i - 2) * 0.62, supply.z - 0.04, 0.25 + 0.04 * i, i % 2 ? 0x486978 : 0xac6036);
    }
    landmark = spring.id;
    lotusPool();
    const x = pool.x + 3.18;
    box(x, 0, spring.z - 0.37, 0.98, 1.92, 0.48, white, bricks);
    sign(x, 0.22, spring.z - 0.12, 0.69, 1.59, plaque('靈泉', true));

    landmark = hub.id;
    const z = hub.z - 0.73;
    for (const side of [-1, 1]) {
      const xx = hub.x + side * 3.74;
      box(xx, 0, z, 3.83, 0.57, 2.22, white, bricks);
      box(xx, 0.57, z, 3.53, 2.57, 1.4, 0xffedd3, lime);
      for (const u of [-1, 0, 1]) post(xx + u * 1.6, 0.57, z + 0.8, 0.124, 2.66, red, plain);
      for (const u of [-1, 1]) sign(xx + u * 0.82, 1.02, z + 0.73, 1.27, 1.57, windowPane);
      roof(xx, 3.08, z, 5.47, 3.5, 1.26, 0x94caba);
      lantern(xx, 2.06, z + 1.12);
      lightStone(hub.x + side * 3.65, hub.z + 2.6);
    }
    archway({ ...hub, z }, 0x78aba3);
    armillary(hub.x, 7.66, z, 1.04);
    const gate = byId.travel_gate;
    landmark = gate.id;
    archway({ ...gate, z: gate.z - 0.45 }, 0x80c5ba);
    // Guide rings, with a clear passage through the two central columns.
    for (const r of [1.48, 1.67]) {
      const pts = Array.from({ length: 33 }, (_, i) => [
        gate.x + r * cos((i * tau) / 32),
        1.5 + r * sin((i * tau) / 32),
        gate.z - 0.54
      ]);
      trim(pts, 0.034, 0x8bfde9, flat);
    }
    landmark = null;
  }
  function peaks() {
    // Deep silhouettes beyond the playable square and a nearer broken ridge.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 32; i++) {
        const d = random(5, 12),
          h = random(8, 19);
        rock(random(-49, 49), side * (side > 0 ? 46 + d : 30 + d), d * 0.79, h, 0x889ca0);
        rock(side * (40 + d), random(-31, 31), d * 0.82, h, 0x7e9394);
      }
    }
    for (const point of layout.rocks) {
      const { x, z } = fromArt(point),
        r = (point[2] * 80) / layout.width;
      if (r < 0.68 || hypot(x - pool.x, z - pool.z) < 4.35) continue;
      const height = r * (r > 1.6 ? 2.7 : 1.26);
      rock(x, z, r, height);
      disk(x, z, r);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.71;
        rock(x + r * 0.77 * cos(a), z + r * 0.73 * sin(a), r * 0.54, height * random(0.21, 0.83));
      }
    }
    // Lights alternate along the longer stretches of paved road.
    for (let i = 0; i < paths.length; i++) {
      const [a, b] = paths[i],
        dx = b.x - a.x,
        dz = b.z - a.z,
        d = hypot(dx, dz);
      if (d < 3.35) continue;
      const s = i % 2 ? 1 : -1,
        x = (a.x + b.x) * 0.5 - (s * dz * 1.64) / d,
        z = (a.z + b.z) * 0.5 + (s * dx * 1.64) / d;
      if (!closeToPath(x, z, 1.26) && sites.every((p) => hypot(p.x - x, p.z - z) > 3.36))
        lightStone(x, z, 0, true);
    }
  }

  function groveAndMeadow() {
    const pines = [treeInk(pineInk), treeInk(pineInk)];
    const gold = treeInk(ginkgoInk),
      blossom = treeInk(cherryInk),
      bamboo = bambooInk();
    const shrubs = [shrubInk(), shrubInk(['#ffd7bb', '#f1867e', '#ffd5c0']), shrubInk(['#fff7d6', '#f6d168'])];
    const grass = fronds();
    function tree(x, z, h, mat) {
      plant(mat, x, z, h, h * (mat === bamboo ? 0.57 : 0.94));
      disk(x, z, 0.54);
      for (let i = 0; i < 3; i++) {
        const a = random(0, tau),
          size = random(0.47, 1.09);
        plant(pick(shrubs), x + 0.79 * cos(a), z + 0.64 * sin(a), size, size * 1.56);
      }
    }
    for (const p of sites) {
      const mat =
        p.id === 'faction_biyun'
          ? bamboo
          : [
                'faction_qingluan',
                'faction_qinglian',
                'faction_liuli',
                'human_peaks_rest',
                'travel_gate'
              ].includes(p.id)
            ? blossom
            : gold;
      for (const dir of [-1, 1]) {
        if (p.id === 'travel_gate' && dir === 1) continue;
        const dx = dir * (p === spring ? 4.93 : 7.25);
        tree(p.x + dx, p.z - 1.94, random(4.45, 6.46), mat);
        tree(p.x + dx + dir * 1.58, p.z - 3.75, random(4.8, 8.13), pick(pines));
      }
    }
    const protectedPoints = [spawn, ...pois.filter((p) => p.action === 'explore_v2828').map(toScene)];
    for (let i = 0; i < 850; i++) {
      const x = random(-44, 44),
        z = random(-35, 34);
      if (closeToPath(x, z, 2.05) || protectedPoints.some((p) => hypot(x - p.x, z - p.z) < 3.1)) continue;
      if (abs(x - spawn.x) < 5.4 && z > spawn.z - 14 && z < spawn.z + 11) continue;
      if (sites.some((p) => abs(p.x - x) < 5.4 && z > p.z - 5 && z < p.z + 11)) continue;
      if (
        footprints.some(
          (p) => abs(x - p.x) < (p.rx || p.radius) + 0.9 && abs(z - p.z) < (p.rz || p.radius) + 0.86
        )
      )
        continue;
      const edge = abs(x) > 36 || abs(z) > 29;
      const type = pick([...pines, ...pines, gold, bamboo, bamboo, blossom]);
      const height = edge ? random(5, 9) : random(3.14, 5.07);
      tree(x, z, height, type);
    }
    for (let i = 0; i < (compact ? 3900 : 7300); i++) {
      const x = random(-42, 42),
        z = random(-32, 32),
        large = i % 6 === 0;
      if (
        hypot(x - spawn.x, z - spawn.z) < 3.18 ||
        closeToPath(x, z, large ? 1.97 : 1.43) ||
        sites.some((p) => hypot(p.x - x, p.z - z) < (p === hub ? 4.2 : 2.7)) ||
        hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz) < 1.1
      )
        continue;
      const height = large ? random(0.48, 1.13) : random(0.17, 0.45);
      plant(large ? pick(shrubs) : grass, x, z, height, height * 1.62);
    }
  }

  // Keep picking in the same projection as the cached frame. Each opaque
  // fragment stores its site number in unused alpha. Downsample that channel
  // and depth instead of keeping triangle soup or a second renderer on the UI thread.
  const probe = new THREE.Scene();
  const hits = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const inverse = new THREE.Matrix4();
  const projection = new THREE.Matrix4();
  const probeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      colorTex: { value: null },
      depthTex: { value: depth },
      resolution: { value: new THREE.Vector2() }
    },
    vertexShader: 'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `
    uniform sampler2D colorTex,depthTex;
    uniform vec2 resolution;
    varying vec2 st;
    void main(){
      vec2 center=(floor(st*resolution)+.5)/resolution;
      float id=texture2D(colorTex,center,-12.).a;
      float d=texture2D(depthTex,st).x;
      float distance=nearPlane*farPlane/(farPlane-d*(farPlane-nearPlane));
      float v=floor(clamp(distance/farPlane,0.,1.)*65535.+.5);
      gl_FragColor=vec4(id,floor(v/256.)/255.,mod(v,256.)/255.,1.);
    }`,
    defines: { nearPlane: camera.near.toFixed(2), farPlane: camera.far.toFixed(2) },
    depthTest: false,
    depthWrite: false
  });

  function prepare() {
    lens();
    initLight();
    makePaints();
    seed = 150728;
    sects();
    stations();
    peaks();
    seed = 5016;
    groveAndMeadow();
    seed = 3178;
    garden();
    finishScenery();
    probe.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), probeMaterial));
    negative.depthTexture = depth;
    probeMaterial.uniforms.colorTex.value = negative.texture;
  }

  function photograph({ x, y, w, h, fast, slow, seen, cell, atlas }) {
    const { x: cx, z } = toScene({ x, y });
    const margin = atlas ? 1 : 1.22;
    const movingPixels = slow ? 250000 : 440000;
    const size = fast ? movingPixels : compact ? 820000 : 2180000;
    const ratio = min(1.45, sqrt(size / (w * h)), renderer.capabilities.maxTextureSize / max(w, h));
    const W = Math.round(w * ratio),
      H = Math.round(h * ratio);
    if (canvas.width !== W || canvas.height !== H) {
      renderer.setSize(W, H, false);
      negative.setSize(W, H);
      grade.uniforms.pixel.value.set(1 / W, 1 / H);
      probeMaterial.uniforms.resolution.value.set(W, H);
    }
    const aspect = w / h;
    const rise = aspect < 1 ? 2 : 0;
    camera.aspect = aspect;
    camera.fov = 36 + clamp((1 - aspect) * 17, 0, 10);
    camera.zoom = 1 / margin;
    camera.position.set(cx, 12.12 + rise, z + 19.1);
    camera.lookAt(cx, 0, z - 6.4);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    focus.value.set(cx, 1.13, z);
    const view = atlas ? bird : camera;
    scene.fog = atlas ? null : fog;
    grade.uniforms.atlas.value = atlas ? 1 : 0;
    if (atlas) focus.value.y = 200;
    projection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    inverse.copy(projection).invert();
    if (seen) {
      const cols = Math.ceil((80 * scale) / cell),
        rows = Math.ceil((60 * scale) / cell);
      const mask = new Uint8Array(cols * rows);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) mask[j * cols + i] = seen[i + ',' + j] ? 255 : 0;
      if (!visibility) {
        visibility = new THREE.DataTexture(mask, cols, rows, THREE.RedFormat);
        visibility.minFilter = visibility.magFilter = THREE.LinearFilter;
        grade.uniforms.visible.value = visibility;
        grade.uniforms.extent.value.set((cols * cell) / scale, (rows * cell) / scale);
      }
      visibility.image.data = mask;
      visibility.needsUpdate = true;
    }
    // A door more than a metre behind the walker puts its own roof between
    // the camera and the next stop, especially on the path to the spring.
    for (const group of compounds) {
      group.visible = atlas || group.userData.z < z + 1;
    }
    renderer.setRenderTarget(negative);
    renderer.render(scene, view);
    const pw = Math.ceil(W / 4),
      ph = Math.ceil(H / 4);
    const pixels = new Uint8Array(pw * ph * 4);
    if (!atlas) {
      hits.setSize(pw, ph);
      renderer.setRenderTarget(hits);
      renderer.render(probe, screenCamera);
      renderer.readRenderTargetPixels(hits, 0, 0, pw, ph, pixels);
    }
    renderer.setRenderTarget(null);
    renderer.render(film, screenCamera);
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    const image = canvas.transferToImageBitmap();
    self.postMessage(
      { image, x, y, w, h, margin, fast, pw, ph, pixels, matrix: projection.toArray(), far: camera.far, atlas },
      [image, pixels.buffer]
    );
  }
  const fog = scene.fog;
  const bird = new THREE.OrthographicCamera(-40, 40, 30 * 0.9, -30 * 0.9, 0.1, 190);
  bird.position.set(0, 90, Math.sqrt(10000 - 90 * 90));
  bird.lookAt(0, 0, 0);
  bird.updateMatrixWorld();
  let visibility;
  prepare();
  return photograph;
}

let renderFrame;
self.onmessage = ({ data }) => {
  try {
    if (data.layout) renderFrame = createModel(data);
    renderFrame(data);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
