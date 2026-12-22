// Generated from games/hd2d-south/index.html by scripts/build-south-hd2d.cjs.
window.buildSouthScenery = function (THREE, renderer, art, mobile) {
'use strict';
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

// art/south-region-v2868101/layout.json. Each set of twelve road segments
// is a quadratic, stored here by its original control point in map pixels.
const scale = 20;
const width = 2030 / scale,
  depth = 1450 / scale;
function onMap(x, y) {
  return { x: x / scale - width / 2, z: y / scale - depth / 2 };
}
const hub = onMap(943, 812);
const spawn = onMap(783, 1015);
const sites = [
  ['青云村', 943, 522, 914, 667],
  ['百宝阁', 551, 696, 758.6, 714.8],
  ['仙市', 1334, 696, 1126.9, 714.9],
  ['洞府', 1566, 1117, 1225.9194129059406, 1022.8793631462258],
  ['姻缘亭', 1479, 290, 1165.6502214422762, 504.43394385643705],
  ['灵泉', 522, 1117, 702, 922.4],
  ['云游道人', 551, 290, 695.023906816205, 590.0318554177156],
  ['四方驿道', 943, 1233, 900.9, 1022.5]
].map(([name, x, y, cx, cy]) => {
  const site = onMap(x, y);
  const control = onMap(cx, cy);
  const path = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const at = (key) => sq(1 - t) * hub[key] + 2 * t * (1 - t) * control[key] + sq(t) * site[key];
    return { x: at('x'), z: at('z') };
  });
  return { name, ...site, path };
});
const [village, shop, market, home, romance, spring, mentor, gate] = sites;
const paths = sites.map((site) => site.path);
paths.push([spawn, spring.path[5]], [gate, { x: gate.x, z: 43 }]);

const scene = new THREE.Scene();
const sky = 0xdfe5cf;
scene.background = new THREE.Color(sky);
scene.fog = new THREE.Fog(sky, 18, 51);
const obstacles = [], bridges = [];
function initLight() {
  scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x96cede, 0.59));
  const sun = new THREE.DirectionalLight(0xffe9bc, 0.685);
  sun.position.set(-48, 65, 29);
  sun.castShadow = true;
  const shadow = sun.shadow;
  const size = min(renderer.capabilities.maxTextureSize, mobile ? 1024 : 2048);
  shadow.mapSize.set(size, size);
  Object.assign(shadow.camera, { left: -58, right: 58, top: 56, bottom: -56, near: 5, far: 166 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00022;
  shadow.normalBias = 0.037;
  scene.add(sun);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = mobile ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
  // Only static scenery casts into the sun atlas. The walker has a contact shadow.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
}
function barrier(x, z, rx, rz = rx) {
  obstacles.push({ x, z, rx, rz });
}
function disk(x, z, radius) {
  obstacles.push({ x, z, radius });
}
function riverX(z) {
  return 8 - 1.8 * cos(0.38 * z) + 0.4 * sin(0.22 * z);
}
function riverRadius(z) {
  return 1.85 + 0.21 * sin(z * 0.73) + 0.11 * sin(z * 1.37);
}
function locateBridges() {
  for (const site of [market, home, romance]) {
    for (let i = 1; i < site.path.length; i++) {
      const a = site.path[i - 1],
        b = site.path[i];
      if (a.x > riverX(a.z) || b.x < riverX(b.z)) continue;
      let lo = 0,
        hi = 1;
      for (let j = 0; j < 14; j++) {
        const t = (lo + hi) / 2;
        if (mix(a.x, b.x, t) < riverX(mix(a.z, b.z, t))) lo = t;
        else hi = t;
      }
      const x = mix(a.x, b.x, lo),
        z = mix(a.z, b.z, lo);
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      bridges.push({ x, z, ux: cos(angle), uz: sin(angle), half: site === romance ? 4.9 : 4.1 });
      break;
    }
  }
}
function deckCoords(bridge, x, z) {
  const dx = x - bridge.x,
    dz = z - bridge.z;
  return { along: dx * bridge.ux + dz * bridge.uz, across: dz * bridge.ux - dx * bridge.uz };
}
function hill(along, half) {
  return 0.86 * sq(cos((PI / 2) * clamp(along / half, -1, 1)));
}
function nearDeck(x, z, margin) {
  return bridges.some((b) => {
    const { along, across } = deckCoords(b, x, z);
    return abs(along) < b.half + margin && abs(across) < 1.7 + margin;
  });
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
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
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
function silk() {
  const c = paper(512, 256);
  fill(c, '#fff4d5');
  for (let x = 0; x < 512; x += 32) {
    const g = c.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, '#69291a55');
    g.addColorStop(0.28, '#69291a10');
    g.addColorStop(0.9, '#fff9d51f');
    g.addColorStop(1, '#69301933');
    c.fillStyle = g;
    c.fillRect(x, 0, 32, 256);
  }
  for (const y of [10, 16, 239, 245])
    stroke(c, '#84421d', 2, [
      [0, y],
      [512, y]
    ]);
  grain(c, 12);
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
  c.font = 'bold ' + (vertical ? 81 : 98) + 'px ' + getComputedStyle(document.body).fontFamily;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillStyle = '#ffdf92';
  [...name].forEach((glyph, i) => {
    const t = (i + 0.5) / name.length;
    c.fillText(glyph, vertical ? w / 2 : w * (0.06 + t * 0.88), vertical ? h * (0.06 + t * 0.88) : h * 0.52);
  });
  return material(c, false);
}
let plain, flat, tiles, wood, bricks, cliff, lime, windowPane, cloth;
function makePaints() {
  plain = material();
  flat = material(null, false);
  tiles = material(roofTiles());
  wood = material(timber());
  bricks = material(stonework());
  cliff = material(crag());
  lime = material(plaster());
  windowPane = material(lattice(), false);
  cloth = material(silk());
}

// Merge the fixed meshes by material. Split dense vegetation into cullable groves.
const batches = new Map();
let grove = 0;
function batch(mat, p) {
  const region = grove || 1 + floor((p[0] + 100) / 26) + 12 * floor((p[2] + 90) / 26);
  const key = mat.id + ':' + region;
  if (!batches.has(key)) batches.set(key, { mat, position: [], uv: [], color: [] });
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
    mesh.castShadow = g.mat !== flat && !g.mat.userData.noShadow;
    if (g.mat.alphaTest) {
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: g.mat.map,
        alphaTest: 0.45,
        side: THREE.DoubleSide
      });
    }
    if (g.mat !== water && !g.mat.userData.ground) g.mat.onBeforeCompile = sightline;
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
const glowCenters = [];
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
  glowCenters.push([x, y + 1.1 * r, z + 0.12, size * 1.65, 0xff6818]);
}
function lightStone(x, z, y = 0, small = false) {
  const h = small ? 0.48 : 0.95;
  box(x, y, z, 0.59, 0.15, 0.59, 0x9b9d88);
  box(x, y + 0.15, z, 0.31, h, 0.31, 0xbab6a3, bricks);
  box(x, y + h, z, 0.59, 0.14, 0.59, 0x767c70);
  box(x, y + h + 0.14, z, 0.4, 0.45, 0.4, 0xffc464, flat);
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
  glowCenters.push([x, y + h + 0.34, z + 0.17, 1.4, 0xffbd53]);
  disk(x, z, 0.34);
}
function addGlows() {
  const c = paper(128);
  wash(c, 64, 64, 64, 64, '#fff4be6b');
  wash(c, 64, 64, 38, 38, '#fffde262');
  const soft = texture(c);
  const g = new THREE.BufferGeometry();
  const pos = [],
    uv = [],
    colors = [];
  for (const [x, y, z, size, color] of glowCenters) {
    tint.set(color);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [u, v] = uvSquare[i];
      uv.push(u, v);
      pos.push(x + (u - 0.5) * size, y + (v - 0.5) * size, z - (v - 0.5) * size * 0.42);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(
    new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: soft,
        fog: false,
        transparent: true,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
  );
}

const gardenW = 112,
  gardenD = 86;
const pool = { x: spring.x - 2, z: spring.z + 4.27, rx: 5.3, rz: 3.8 };
const poolDistance = (x, z) => hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz);
let water;
function brook() {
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
  const bank = (z, side) => [riverX(z) + side * riverRadius(z), 0.027, z];
  for (let z = -53; z < 53; z += 0.25) {
    const z2 = z + 0.25;
    const uv = [
      [0, z2 / 6],
      [1, z2 / 6],
      [1, z / 6],
      [0, z / 6]
    ];
    quad(water, white, bank(z2, -1), bank(z2, 1), bank(z, 1), bank(z, -1), 1, 1, uv);
    for (const side of [-1, 1]) {
      const a = bank(z, side),
        b = bank(z2, side);
      quad(flat, 0xaee2c4, a, b, [b[0] - side * 0.11, 0.043, z2], [a[0] - side * 0.11, 0.043, z]);
      if (!nearDeck(a[0], z, 0.29)) rock(a[0] + side * 0.09, z, random(0.26, 0.65), random(0.18, 0.61));
    }
  }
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
  for (let i = -3; i <= 3; i++) rock(x + 1.05 * i, z - 3.35, 0.94, random(1.3, 3.3));
  for (let i = -5; i <= 5; i++) {
    const dx = x + i * 0.116;
    const ft = z - 2.09 + random(-0.09, 0.09);
    const col = pick([0x75c9cd, 0x95dfe1, 0xe3fff9]);
    quad(flat, col, [dx, 0.07, ft], [dx + 0.13, 0.07, ft], [dx + 0.13, 1.72, z - 2.63], [dx, 1.72, z - 2.63]);
    rock(dx, ft, 0.19, 0.14, 0xe2fcfc);
  }
}
function buildBridge(b) {
  function pt(d, y, a) {
    return [b.x + d * b.ux - a * b.uz, hill(d, b.half) + y, b.z + d * b.uz + a * b.ux];
  }
  const n = 18;
  for (let i = 0; i < n; i++) {
    const d = mix(-b.half, b.half, i / n),
      e = d + (2 * b.half) / n;
    for (let j = -2; j < 2; j++) {
      const a = j * 0.78;
      quad(
        lime,
        pick([0xb0ab98, 0xaaa590, 0xbdb6a2]),
        pt(d, 0.049, a),
        pt(e - 0.016, 0.049, a),
        pt(e - 0.016, 0.049, a + 0.77),
        pt(d, 0.049, a + 0.77)
      );
    }
    quad(plain, 0x7c7662, pt(d, 0.007, -1.56), pt(e, 0.007, -1.56), pt(e, 0.007, 1.56), pt(d, 0.007, 1.56));
    for (const side of [-1, 1]) {
      const a = side * 1.54;
      quad(bricks, 0xaaa899, pt(d, -0.55, a), pt(e, -0.55, a), pt(e, 0.05, a), pt(d, 0.05, a), 0.23, 0.3);
      for (const y of [0.29, 0.76]) beam(pt(d, y, a), pt(e, y, a), 0.072, red, plain, 6);
      if (i % 3 === 0 || i === n - 1) {
        const [x, y, z] = pt(i === n - 1 ? e : d, 0, a);
        box(x, y, z, 0.24, 0.88, 0.24, 0x993127);
        box(x, y + 0.88, z, 0.29, 0.07, 0.29, brass);
        if (i === 0 || i === n - 1) lantern(x, y + 0.96, z, 0.68);
      }
    }
  }
}

// A swept hip roof. Adjacent faces share the curved hip, while the outer
// fascia turns up at each of the four corners. Tile courses follow the pitch.
function roof(x, y, z, w, d, height, shade = white) {
  const ridge = max(0.04, w / 2 - d * 0.39);
  const lift = min(0.95, d * 0.132);
  const rows = 7;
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
function hall(x, z, w, d, name, upper = false) {
  const front = z + d / 2;
  const h = upper ? 3.86 : 3.35;
  const bays = w > 6 ? 5 : 3;
  const col = upper ? 0xa33220 : 0x703729;
  barrier(x, z, w / 2 + 0.23, d / 2 + 0.84);
  box(x, 0, z, w + 0.6, 0.49, d + 1.26, white, bricks);
  box(x, 0.49, z, w + 0.72, 0.1, d + 1.34, 0xb4b09f);
  steps(x, front + 0.65, w * 0.45);
  barrier(x, front + 1.04, w * 0.23, 0.48);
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
    roof(x, h, z, w + 2.36, d + 2.35, 1.52, 0x92b9c4);
    const balcony = h + 1.37;
    box(x, h, z, w - 1.42, 1.41, d - 1.46, 0x6b3026);
    box(x, balcony - 0.13, z, w + 0.02, 0.2, d + 0.83, 0x923e28);
    railing(x, balcony, z + d / 2 + 0.34, w);
    floorAt(balcony, balcony + 2.77, w - 1.16, d - 1.11, false);
    roof(x, balcony + 2.77, z, w + 1.42, d + 1.74, 2.05, 0x8bbfc9);
  } else roof(x, h, z, w + 2.16, d + 2.58, min(2.37, w * 0.31));
  if (name) {
    box(x, h - 1.01, front + 0.735, 2.48, 0.78, 0.16, 0x572d23);
    sign(x, h - 0.971, front + 0.821, 2.36, 0.7, plaque(name));
    for (const s of [-1, 1]) {
      box(x + s * w * 0.634, 0, front + 1.12, 0.1, 3.62, 0.095, pine);
      box(x + s * w * 0.634, 3.4, front + 1.12, 1.04, 0.095, 0.16, brass);
      sign(x + s * w * 0.634, 1.24, front + 1.183, 0.85, 2.17, plaque(upper ? '珍寶' : '青雲', true));
      disk(x + s * w * 0.634, front + 1.12, 0.17);
    }
  }
}
function villageHouses() {
  hall(village.x, village.z - 4.54, 8.8, 5.55, village.name);
  hall(-11.41, -16.81, 4.1, 3.65);
  hall(3.44, -16.86, 4.36, 3.74);
  hall(-5.65, -22.47, 5.63, 3.46);
  for (const s of [-1, 1]) {
    const x = village.x + s * 4.22,
      z = village.z + 1.55;
    box(x, 0, z, 3.83, 0.48, 0.47, white, bricks);
    box(x, 0.48, z, 3.81, 0.78, 0.34, 0xefe5ca, lime);
    box(x, 1.26, z, 4, 0.15, 0.67, slate, tiles);
    barrier(x, z, 1.99, 0.24);
    lightStone(village.x + s * 2.13, z + 0.36);
  }
}
function stall(x, z, tone) {
  barrier(x, z, 1.73, 1.04);
  box(x, 0, z, 3.48, 0.17, 2.14, 0x98592e, wood);
  box(x, 0.17, z + 0.48, 3.25, 0.81, 0.84, 0xb98252, wood);
  box(x, 0.93, z + 0.48, 3.34, 0.13, 0.99, 0x7e452b);
  for (const dir of [-1, 1]) {
    for (const f of [-1, 1]) post(x + dir * 1.6, 0, z + f * 0.78, 0.084, 2.8, 0x8d4a2a);
    beam([x + dir * 1.6, 2.21, z - 0.73], [x + dir * 1.6, 3.08, z + 0.07], 0.072, pine);
    lantern(x + dir * 1.57, 1.89, z + 0.97, 0.73);
  }
  for (let i = 0; i < 10; i++) {
    const a = x - 1.96 + i * 0.392,
      b = a + 0.392;
    const top = (p) => 3.36 + 0.18 * sq((p - x) / 2);
    for (const s of [-1, 1]) {
      const color = i % 3 === 1 ? 0xffefc9 : tone;
      const mid = z + s * 0.8,
        end = z + s * 1.45;
      quad(cloth, color, [a, top(a) - 0.64, mid], [b, top(b) - 0.64, mid], [b, top(b), z], [a, top(a), z]);
      quad(
        cloth,
        color,
        [a, top(a) - 0.75, end],
        [b, top(b) - 0.75, end],
        [b, top(b) - 0.64, mid],
        [a, top(a) - 0.64, mid]
      );
      quad(
        cloth,
        color,
        [a, top(a) - 1.1, end],
        [b, top(b) - 1.1, end],
        [b, top(b) - 0.75, end],
        [a, top(a) - 0.75, end]
      );
    }
  }
  for (let i = -1; i <= 1; i++) {
    const cx = x + i * 0.95;
    box(cx, 1.05, z + 0.52, 0.87, 0.12, 0.7, 0xd5a85f);
    const fruit = pick([0xe76631, 0xd1d65f, 0x83ad54, 0xdfaa47]);
    for (let j = 0; j < 8; j++) {
      lathe(
        cx + ((j % 4) - 1.5) * 0.19,
        1.15,
        z + 0.42 + floor(j / 4) * 0.21,
        [
          [0, 0.098],
          [0.12, 0.094],
          [0.19, 0]
        ],
        fruit,
        plain,
        5
      );
    }
  }
}
function bazaar() {
  const { x, z } = market;
  for (const side of [-1, 1]) {
    stall(x + side * 2.7, z - 3.06, side < 0 ? 0xeb6743 : 0x579894);
    stall(x + side * 3.04, z + 3.25, side < 0 ? 0xd69f43 : 0xb14239);
  }
  stall(x + 6.76, z + 0.26, 0xd88746);
  const line = [];
  for (let i = -6; i <= 6; i++) {
    const point = [x + i * 0.82, 3.39 + i * i * 0.032, z - 0.6];
    line.push(point);
    if (i % 2 !== 0) lantern(point[0], point[1] - 0.48, point[2], 0.81);
  }
  trim(line, 0.028, pine);
  for (const end of [line[0], line[12]]) {
    post(end[0], 0, end[2], 0.12, 4.76, 0x7e3c29);
    disk(end[0], end[2], 0.17);
  }
  sign(x, 2.64, z - 0.55, 1.7, 0.71, plaque(market.name));
}
function retreat() {
  const { x, z } = home;
  for (let j = 0; j < 14; j++) {
    const t = (j / 13 - 0.5) * PI;
    const px = x + 5.11 * sin(t),
      pz = z - 4.78 - 3.1 * cos(t);
    const r = random(1.38, 2.19);
    rock(px, pz, r, random(3.6, 7.1));
    disk(px, pz, r * 0.89);
  }
  hall(x, z - 5, 5.33, 3.5);
  const face = z - 2.41;
  box(x, 0.03, face, 6.7, 3.12, 1.52, 0xc0c0ab, bricks);
  barrier(x, face, 3.37, 0.79);
  box(x, 3.15, face, 7.21, 0.29, 1.98, 0x6e7972);
  roof(x, 3.49, face, 7.7, 2.82, 1.29);
  for (let i = 0; i < 24; i++) {
    const arch = (angle, r) => [x + sin(angle) * r, 1.41 + cos(angle) * r, face + 0.8];
    const a = (i * tau) / 24,
      b = a + 0.247;
    quad(
      plain,
      pick([0xe0ccb1, 0xb5b4a3, 0xcdcbb5]),
      arch(a, 1.34),
      arch(b, 1.34),
      arch(b, 1.63),
      arch(a, 1.63)
    );
    quad(wood, 0x873824, arch(a, 1.36), arch(b, 1.36), [x, 1.41, face + 0.8], [x, 1.41, face + 0.8]);
  }
  box(x, 0.08, face + 0.832, 0.056, 2.58, 0.07, brass);
  sign(x, 2.58, face + 0.92, 1.78, 0.66, plaque(home.name));
  for (const s of [-1, 1]) {
    lantern(x + s * 2.4, 2.33, face + 1, 0.87);
    lightStone(x + s * 2.3, z + 0.87);
  }
}
function pavilion() {
  const { x, z } = romance;
  // Open hexagon, with two uninterrupted aisles through the centre.
  lathe(
    x,
    0.002,
    z,
    [
      [0, 3.37],
      [0.07, 3.37],
      [0.075, 0]
    ],
    0xccc3a9,
    bricks,
    6,
    PI / 6
  );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * tau) / 6;
    const reach = (r, h) => [x + sin(a) * r, h, z + cos(a) * r];
    const [px, , pz] = reach(2.57, 0);
    post(px, 0, pz, 0.157, 3.55, red, plain);
    post(px, 0, pz, 0.229, 0.34, 0x968e7f, plain);
    post(px, 2.76, pz, 0.176, 0.15, brass, plain);
    disk(px, pz, 0.21);
    const [lx, , lz] = reach(3.16, 0);
    lantern(lx, 2.66, lz, 1.14);
    for (const s of [-1, 1]) {
      const corner = reach(3.28, s * 0.31 + 1.17);
      const far = [corner[0] + cos(a) * s * 0.62, corner[1] - 0.4, corner[2] - sin(a) * s * 0.62];
      quad(
        cloth,
        s < 0 ? 0xff927a : 0xec4250,
        [far[0] + 0.21, far[1], far[2]],
        far,
        [px, 3.46, pz],
        [px + 0.24, 3.46, pz]
      );
    }
    const next = a + tau / 6;
    beam([px, 3.16, pz], [x + sin(next) * 2.57, 3.16, z + cos(next) * 2.57], 0.124, red);
    for (let level = 0; level < 2; level++) {
      const radius = level ? 2.23 : 3.97,
        base = level ? 4.82 : 3.32;
      function point(t, u) {
        const vx = mix(sin(a), sin(next), u),
          vz = mix(cos(a), cos(next), u);
        const rise = (level ? 1.96 : 2.39) * (1 - t) ** 2 + 0.68 * sq(2 * u - 1) * t * t;
        return [x + radius * t * vx, base + rise, z + radius * t * vz];
      }
      for (let k = 0; k < 8; k++) {
        const f = k / 8,
          g = (k + 1) / 8;
        for (let j = 0; j < 6; j++) {
          const u = j / 6,
            v = (j + 1) / 6;
          quad(tiles, 0x96b5c1, point(g, u), point(g, v), point(f, v), point(f, u), 0.32, 0.23);
        }
        beam(point(f, 0), point(g, 0), 0.079, brass);
        beam(point(1, f), point(1, g), 0.093, lacquer);
      }
    }
  }
  lathe(
    x,
    6.66,
    z,
    [
      [0, 0.27],
      [0.27, 0.13],
      [0.45, 0.21],
      [0.88, 0]
    ],
    brass
  );
  sign(x, 2.34, z + 2.91, 1.71, 0.55, plaque(romance.name));
}
function archway() {
  const { x, z } = gate;
  for (const dx of [-4.18, -2, 2, 4.18]) {
    const tall = abs(dx) < 3;
    const y = tall ? 5.23 : 3.94;
    box(x + dx, 0, z, 0.84, 0.39, 1.14, white, bricks);
    box(x + dx, 0.39, z, 0.56, 0.97, 0.61, 0xc7b9a3);
    post(x + dx, 1.36, z, 0.232, y - 1.36, red, plain);
    for (const h of [1.39, y - 0.56, y - 0.36]) post(x + dx, h, z, 0.25, 0.096, brass, plain);
    brackets(x + dx, y, z);
    barrier(x + dx, z, 0.42, 0.57);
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
  roof(x, 5.21, z, 6.12, 3, 1.32);
  sign(x, 3.6, z + 0.96, 2.64, 0.86, plaque(gate.name));
}
function shrine() {
  const { x, z } = mentor;

  for (const s of [-1, 1]) {
    const px = x + s * 3.1,
      pz = z - 0.3;
    lightStone(px, pz);
    for (let i = 0; i < 3; i++) {
      const py = 2 + i * 0.58;
      lathe(
        px,
        py,
        pz,
        [
          [0, 0.19],
          [0.29, 0.19],
          [0.32, 0.74 - 0.12 * i],
          [0.55, 0.17],
          [0.6, 0]
        ],
        0x6a7b71
      );
    }
  }
}
function wayStone(x, z, name) {
  box(x, 0, z, 0.91, 0.23, 0.8, white, bricks);
  box(x, 0.23, z, 0.73, 1.93, 0.54, 0x808d7b, cliff);
  sign(x, 0.41, z + 0.276, 0.54, 1.56, plaque(name, true));
  box(x, 2.16, z, 0.87, 0.09, 0.72, 0xa5a08c);
  disk(x, z, 0.46);
}
function architecture() {
  villageHouses();
  hall(shop.x, shop.z - 4.61, 7.58, 5, shop.name, true);
  bazaar();
  retreat();
  pavilion();
  archway();
  shrine();
  wayStone(spring.x + 2.86, spring.z + 1.09, spring.name);
  wayStone(mentor.x + 2.12, mentor.z + 1.49, mentor.name);
  wayStone(spawn.x + 1.76, spawn.z - 1.14, '青雲道');
  for (const b of bridges) buildBridge(b);
  for (const path of sites.map((s) => s.path)) {
    for (const index of [4, 8]) {
      const a = path[index],
        b = path[index + 1];
      const t = Math.atan2(b.z - a.z, b.x - a.x);
      for (const side of [-1, 1]) {
        const x = a.x + side * sin(t) * 1.96,
          z = a.z - side * cos(t) * 1.96;
        if (closeToPath(x, z, 1.69) || nearDeck(x, z, 0.45) || abs(x - riverX(z)) < 2.28 || solid(x, z, 0.48))
          continue;
        lightStone(x, z, 0, index === 4);
      }
    }
  }
}

// Oil-paper parasols, pottery and tied split-rail fences frame the entrances.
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
function fence(path, from, to, side) {
  const stakes = [];
  for (let i = from; i <= to; i++) {
    const a = path[i],
      b = path[i + 1];
    const theta = Math.atan2(b.z - a.z, b.x - a.x);
    const x = a.x + sin(theta) * side * 2.14,
      z = a.z - cos(theta) * side * 2.14;
    if (closeToPath(x, z, 1.86) || solid(x, z, 0.23) || nearDeck(x, z, 0.62)) break;
    post(x, 0, z, 0.083, 1.05, 0xab7244, wood, 6);
    post(x, 0.89, z, 0.088, 0.075, 0x5a3b28, plain, 6);
    stakes.push([x, z]);
    disk(x, z, 0.1);
    if (stakes.length > 1) {
      const [u, v] = stakes.at(-2);
      const n = Math.ceil(hypot(u - x, v - z) / 0.35);
      for (let j = 1; j < n; j++) disk(mix(x, u, j / n), mix(z, v, j / n), 0.06);
    }
  }
  for (const y of [0.36, 0.76])
    trim(
      stakes.map(([x, z]) => [x, y, z]),
      0.062,
      0xb48253,
      wood,
      5
    );
}
function details() {
  parasol(market.x - 5.75, market.z + 2.65, 3.01, 0xc94632);
  parasol(market.x + 5.85, market.z + 2.01, 2.72, 0xf1b456);
  for (const site of [market, shop, village]) {
    const dx = site === market ? 5.7 : site === shop ? -3.12 : 3.1;
    const x = site.x + dx,
      z = site.z + (site === market ? 1.05 : 0.12);
    jar(x, z, 0.37, 0x366263);
    jar(x + 0.54, z + 0.29, 0.22, 0x976043);
    jar(x - 0.56, z + 0.31, 0.27, 0x586849);
  }
  fence(spring.path, 5, 8, 1);
  fence(mentor.path, 7, 10, -1);
  fence(shop.path, 5, 8, -1);
  fence(gate.path, 5, 9, 1);
  fence(home.path, 7, 9, -1);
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
function mountains() {
  for (let band = 0; band < 2; band++) {
    for (let i = 0; i < 90; i++) {
      const t = (i * tau) / 90;
      const r = random(3.7, 7.3);
      let x = (51 + band * 12) * Math.sign(sin(t)) * abs(sin(t)) ** 0.57 + random(-3, 3);
      const z = (40 + band * 11) * Math.sign(cos(t)) * abs(cos(t)) ** 0.63 + random(-2.1, 2.1);
      if (z > 29 && abs(x - gate.x) < r + 2.1) x = gate.x + (x > gate.x ? 1 : -1) * (r + 2.1);
      const h = z > 26 ? random(1.4, 3.6) : random(5.8, 14.6) + band * 6;
      rock(x, z, r, h, band ? 0x7c9999 : 0x899383);
      disk(x, z, r * 0.91);
    }
  }
}

function garden() {
  const ground = material(art.garden);
  ground.userData.noShadow = true;
  ground.userData.ground = true;
  const x = gardenW / 2,
    z = gardenD / 2;
  quad(ground, white, [-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]);
  box(0, -0.31, 0, 230, 0.29, 205, 0x657e5a);
}


function plant(mat, x, z, h, w, tilt = 0.16) {
  grove = 1 + floor((x + 90) / 21) + 12 * floor((z + 78) / 21);
  const a = w / 2;
  quad(mat.mat, white, [x - a, -0.025, z], [x + a, -0.025, z], [x + a, h, z - h * tilt], [x - a, h, z - h * tilt], 1, 1, mat.uv);
  grove = 0;
}

function groveAndMeadow() {
  const crowns = material(art.grove, false, true);
  const undergrowth = crowns.clone();
  undergrowth.userData.noShadow = true;
  const [a,b,c,pink,elm,d,e,f,g,h,grass] = Array.from({length:11},(_,i)=>{
    const u=i%4/4,v=(2-floor(i/4))/3;
    const uv=uvSquare.map(([s,t])=>[u+(4+s*504)/2048,v+(4+t*504)/1536]);
    return { mat:i<7?crowns:undergrowth, uv };
  });
  const pines=[a,b,c], bamboo=[d,e], bush=[f,g,h];
  seed = 3905536368;
  function tree(x, z, h, mat) {
    // Leave a clear sightline down the short path from the original spawn.
    if (abs(x - spawn.x) < 3.7 && z > spawn.z - 1 && z < spawn.z + 10) return;
    if (poolDistance(x, z) < 1.31 || (abs(x - pool.x) < 4.7 && z > pool.z && z < pool.z + 10)) return;
    // Lower the crowns next to the crossroads to frame both east bridges.
    if (hypot(x - hub.x, z - hub.z) < 9.1 && z > hub.z + 2) h = min(h, 3.36);
    const thin = bamboo.includes(mat);
    plant(mat, x, z, h, h * (thin ? 0.62 : 0.94));
    disk(x, z, thin ? 0.47 : 0.32);
    for (let i = 0; i < 4; i++) {
      const t = random(0, tau);
      const hh = random(0.55, 1.28);
      plant(pick(bush), x + 0.83 * cos(t), z + 0.74 * sin(t), hh, hh * 1.56);
    }
  }
  const accents = [
    [-10, -10.3, 6.8, pink],
    [2.65, -10.7, 6.2, pines[1]],
    [-14, -15.5, 6.3, elm],
    [-29, -4, 8.8, pink],
    [-17.58, -6.56, 6.1, pink],
    [-16.6, 2.66, 5.6, pines[2]],
    [-26.7, -22.8, 8.1, pines[1]],
    [-20, -25, 6.7, elm],
    [-30, 17.9, 7.4, pink],
    [17.94, -23.3, 7.5, pink],
    [26.8, -25.12, 7.3, pink],
    [28.29, -18.61, 6.45, pink],
    [20.1, -26.2, 5.3, pink],
    [22, 4.8, 6.3, elm],
    [10, -4.52, 5.52, pink],
    [31.36, 18.3, 6.1, elm],
    [20.56, 13.92, 6.9, pines[2]],
    [-9.4, 24.43, 6.8, pink],
    [1.69, 25, 7.03, pines[0]],
    [-17.32, 8.17, 6.22, pink],
    [-6.55, 16.72, 5.88, pines[0]],
    [-13.5, 2.96, 4.75, bamboo[0]],
    [-10.72, 3.02, 4.08, bamboo[1]]
  ];
  for (const [x, z, h, mat] of accents) if (!closeToPath(x, z, 1.85)) tree(x, z, h, mat);

  const clearings = [[163.79267786573277,750.6912595805206],[342.6605926536306,426.0538197127421],[1731.0956870513485,618.4748480066074],[282.6556705765685,890.9035869249625],[216.72921157056896,1126.9059110348605],[1243.9701443533274,339.14409758250423]].map(([x,y]) => onMap(x,y));
  function free(x, z, r) {
    if (clearings.some(p => hypot(p.x-x,p.z-z) < r+2.8)) return false;
    if (x > -38 && x < -21 && z > 7 && z < 11.8) return false;
    return (
      !closeToPath(x, z, 1.85 + r) &&
      !nearDeck(x, z, r) &&
      !sites.some((p) => hypot(p.x - x, p.z - z) < 4 + r) &&
      !solid(x, z, r) &&
      poolDistance(x, z) > 1.15 &&
      abs(x - riverX(z)) > riverRadius(z) + r &&
      hypot(x - spawn.x, z - spawn.z) > 2.55
    );
  }
  // Keep the fronts of the eight landmarks visible from their approaches.
  for (let i = 0; i < 1040; i++) {
    const x = random(-48, 48),
      z = random(-39, 37);
    if (!free(x, z, 1.21)) continue;
    if (sites.some((p) => abs(x - p.x) < 4.5 && z > p.z && z < p.z + 10)) continue;
    const outside = abs(x) > 31 || z < -27 || z > 26;
    const h = outside ? random(4.5, 9.3) : random(3.65, 6.47);
    const choice = random();
    if (choice < 0.31) {
      for (let k = 0; k < 3; k++)
        tree(x + random(-0.81, 0.81), z + random(-0.54, 0.54), h * random(0.73, 1.17), pick(bamboo));
    } else if (choice < 0.84) {
      tree(x, z, h, choice < 0.39 ? elm : choice < 0.425 ? pink : pick(pines));
    } else {
      const r = random(0.68, 1.65);
      rock(x, z, r, h * random(0.27, 0.61));
      disk(x, z, r * 0.93);
    }
  }
  for (let i = 0; i < 9100; i++) {
    const x = random(-48, 48),
      z = random(-36, 36);
    const tuft = i > 1600;
    if (
      hypot(x - hub.x, z - hub.z) < 4.35 ||
      closeToPath(x, z, tuft ? 1.68 : 2.34) ||
      abs(x - riverX(z)) < riverRadius(z) ||
      poolDistance(x, z) < 1.08 ||
      sites.some((s) => hypot(s.x - x, s.z - z) < 4.17)
    )
      continue;
    if (!tuft && abs(x - spawn.x) < 1.7 && abs(z - spawn.z) < 3) continue;
    if (!tuft && sites.some((p) => abs(x - p.x) < 2.7 && z > p.z && z < p.z + 7)) continue;
    if (tuft) {
      const h = random(0.19, 0.46);
      plant(grass, x, z, h, h * 1.74);
    } else {
      const h = random(0.52, 1.29);
      plant(pick(bush), x, z, h, h * 1.53);
      if (i % 4 === 0) rock(x - 0.5, z + 0.15, h * 0.43, h * 0.42);
    }
  }
}

// Carve a soft window only in scenery between the lens and the walker.
// The same screen-space threshold on every layer keeps dense groves readable.
const focus = { value: vec(0, 0, 0) };
function sightline(shader) {
  shader.uniforms.walker = focus;
  const varying = 'varying vec3 sight;\n';
  shader.vertexShader =
    'uniform vec3 walker;\n' +
    varying +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
    vec3 eye=(viewMatrix*vec4(walker,1.)).xyz;
    sight=vec3(mvPosition.xy*eye.z/mvPosition.z-eye.xy,mvPosition.z-eye.z);`
    );
  shader.fragmentShader =
    varying +
    shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
    if(sight.z>.12) {
      float radius=length(sight.xy*vec2(.87,.67));
      float grain=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(smoothstep(.87,1.3,radius)<grain) discard;
    }`
    );
}

function solid(x, z, pad) {
  for (const o of obstacles) {
    if (o.radius) {
      if (sq(x - o.x) + sq(z - o.z) < sq(o.radius + pad)) return true;
    } else if (abs(x - o.x) < o.rx + pad && abs(z - o.z) < o.rz + pad) return true;
  }
  return false;
}

  initLight();
  makePaints();
  seed = 20301450;
  locateBridges();
  brook();
  architecture();
  details();
  mountains();
  seed = 1015;
  groveAndMeadow();

  garden();
  finishScenery();
  addGlows();
  return {scene, focus, obstacles, bridges, pool, riverX, riverRadius, deckCoords, hill, onMap, scale, width, depth, paths};
};
