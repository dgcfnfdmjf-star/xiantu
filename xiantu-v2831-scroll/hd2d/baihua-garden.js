/* Watercolour, joinery, roof, lamp and foliage primitives adapted from
 * games/hd2d-south. Here the existing 百花灵谷 road graph is the ground plan.
 * Geometry is local to one visit. Nothing here writes to a player or a POI. */
window.buildBaihuaGarden = function (THREE, renderer, scene, map, world, scale, sightline, small) {
  'use strict';
  const { sin, cos, hypot, PI, abs, max, min, floor, sqrt } = Math;
  const tau = PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (n, lo, hi) => max(lo, min(hi, n));
  const sq = (n) => n * n;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);

  let seed = 51308;
  function random(minimum = 0, maximum = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return mix(minimum, maximum, seed / 4294967296);
  }
  const pick = (list) => list[floor(random(0, list.length))];

  const width = world.width / scale,
    depth = world.height / scale;
  const gardenW = width + 10,
    gardenD = depth + 12;
  const fromPixel = ([x, y]) => ({ x: (x / map.width - 0.5) * width, z: (y / map.height - 0.5) * depth });
  const roads = map.roads.map(fromPixel);
  const paths = map.links.map(([a, b]) => [roads[a], roads[b]]);
  const sites = Object.entries(map.rooms).map(([id, room]) => ({
    id,
    name: world.pois.find((p) => p.id === id).name,
    ...fromPixel(room.door)
  }));
  const byId = Object.fromEntries(sites.map((p) => [p.id, p]));
  const { human_valleys_rest: spring, human_valleys_guide: hub, travel_gate: gate } = byId;
  const spawn = roads[3];
  const pool = { x: spring.x, z: spring.z - 3.75, rx: 5.2, rz: 3.04 };
  const poolDistance = (x, z) => hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz);
  const obstacles = []; // Contact shadows and planting exclusions only
  const bridges = [];
  function initLight() {
    scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x96cede, 0.59));
    const sun = new THREE.DirectionalLight(0xffe9bc, 0.685);
    sun.position.set(-48, 65, 29);
    sun.castShadow = true;
    const shadow = sun.shadow;
    const size = min(renderer.capabilities.maxTextureSize, small ? 1024 : 2048);
    shadow.mapSize.set(size, size);
    Object.assign(shadow.camera, { left: -58, right: 58, top: 56, bottom: -56, near: 5, far: 166 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.00022;
    shadow.normalBias = 0.037;
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    return -19.3 - 5.8 * sin(0.093 * (z - 12));
  }
  function riverRadius(z) {
    return 1.69 + 0.21 * sin(z * 0.73) + 0.11 * sin(z * 1.37);
  }

  // Find the crossing of each undirected road with the meandering stream.
  function locateBridges() {
    for (const [a, b] of paths) {
      const bank = (t) => mix(a.x, b.x, t) - riverX(mix(a.z, b.z, t));
      if (bank(0) < 0 === bank(1) < 0) continue;
      let lo = 0,
        hi = 1;
      for (let j = 0; j < 14; j++) {
        const t = (lo + hi) / 2;
        if (bank(t) < 0 === bank(0) < 0) lo = t;
        else hi = t;
      }
      const x = mix(a.x, b.x, lo),
        z = mix(a.z, b.z, lo);
      if (bridges.some((b) => hypot(x - b.x, z - b.z) < 5)) continue;
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      bridges.push({ x, z, ux: cos(angle), uz: sin(angle), half: 3.95 });
    }
  }
  function heightAt(x, z) {
    for (const b of bridges) {
      const { along, across } = deckCoords(b, x, z);
      if (abs(along) <= b.half && abs(across) <= 1.6) return hill(along, b.half) + 0.05;
    }
    return 0;
  }
  function deckCoords(bridge, x, z) {
    const dx = x - bridge.x,
      dz = z - bridge.z;
    return { along: dx * bridge.ux + dz * bridge.uz, across: dz * bridge.ux - dx * bridge.uz };
  }
  function hill(along, half) {
    return 0.68 * sq(cos((PI / 2) * clamp(along / half, -1, 1)));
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
    const c = vertical ? paper(80, 240) : paper(320, 90);
    const w = c.canvas.width,
      h = c.canvas.height;
    fill(c, '#102724');
    c.strokeStyle = '#dfb971';
    c.lineWidth = 5;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 2;
    c.strokeRect(12, 12, w - 24, h - 24);
    c.font =
      'bold ' + (vertical ? 52 : min(61, 269 / name.length)) + 'px STKaiti, KaiTi, "Noto Serif CJK SC", serif';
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
  let grove = 0,
    landmark = null;
  function batch(mat, p) {
    const region = grove || 1 + floor((p[0] + 100) / 26) + 12 * floor((p[2] + 90) / 26);
    const key = mat.id + ':' + (landmark || region);
    if (!batches.has(key)) batches.set(key, { mat, landmark, position: [], uv: [], color: [], index: [] });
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
    const k = g.position.length / 3;
    g.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    g.position.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) {
      g.uv.push(uv[i][0] * u, uv[i][1] * v);
      g.color.push(tint.r, tint.g, tint.b);
    }
  }
  function finishScenery() {
    for (const g of batches.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(g.index);
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(g.color, 3));
      if (g.mat.isMeshLambertMaterial) geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, g.mat);
      mesh.userData.poi = g.landmark;
      mesh.castShadow = g.mat !== flat && !g.mat.userData.noShadow;
      if (g.mat.alphaTest) {
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: g.mat.map,
          alphaTest: 0.45,
          side: THREE.DoubleSide
        });
      }
      g.mat.onBeforeCompile = sightline;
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
  const glowCenters = new Map();
  function glow(...point) {
    if (!glowCenters.has(landmark)) glowCenters.set(landmark, []);
    glowCenters.get(landmark).push(point);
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
    glow(x, y + h + 0.34, z + 0.17, 1.4, 0xffbd53);
    disk(x, z, 0.34);
  }
  function addGlows() {
    const c = paper(128);
    wash(c, 64, 64, 64, 64, '#fff4be6b');
    wash(c, 64, 64, 38, 38, '#fffde262');
    const glowMaterial = new THREE.MeshBasicMaterial({
      map: texture(c),
      transparent: true,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (const [id, points] of glowCenters) {
      const g = new THREE.BufferGeometry(),
        pos = [],
        uv = [],
        colors = [];
      for (const [x, y, z, size, color] of points) {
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
      const mesh = new THREE.Mesh(g, glowMaterial);
      mesh.userData.poi = id;
      scene.add(mesh);
    }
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
    c.fillStyle = pick(['#c7bba1', '#cdc4ac', '#d4c7ae', '#c7bfa7', '#beb9a5', '#c6bca4', '#bdb7a6', '#d1c5a9']);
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
        const next = j === stones - 1 ? radius : -radius + (2 * radius * (j + 1)) / stones + random(-0.15, 0.15);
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
  function crest(c, at = hub, size = 1) {
    c.save();
    c.translate(at.x, at.z);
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
    const res = min(small ? 18 : 28, floor(renderer.capabilities.maxTextureSize / gardenW));
    const c = paper(gardenW * res, gardenD * res);
    fill(c, '#83a372');
    c.scale(res, res);
    c.translate(gardenW / 2, gardenD / 2);
    for (let i = 0; i < 3000; i++) {
      const x = random(-56, 56),
        z = random(-43, 43),
        r = random(0.25, 5);
      wash(c, x, z, r * 1.3, r, pick(['#c7c669a1', '#2a6451ab', '#8ec68daa', '#b0977194', '#2c594bb0']));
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
      const r = 1.32;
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
    for (const path of paths) pave(c, path, 1.32);
    for (const site of sites) {
      if (site !== spring && site !== hub) courtyard(c, site.x, site.z, 2.6);
    }
    courtyard(c, hub.x, hub.z, 4.06);
    courtyard(c, spawn.x, spawn.z, 2.78);
    crest(c, spawn, 0.67);
    crest(c);
    for (let j = 0; j < 1500; j++) {
      const z = random(-43, 43);
      wash(c, riverX(z) + random(-1.8, 1.8), z, random(0.45, 1.7), random(0.4, 1.4), '#374d3d85');
    }
    // Soft root / foundation shadows stay continuous across the stone and grass.
    for (const o of obstacles) {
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
    grain(c, 10);
    const ground = material(c);
    ground.userData.noShadow = true;

    const x = gardenW / 2,
      z = gardenD / 2;
    quad(ground, white, [-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]);
    quad(flat, 0x657e5a, [-115, -0.28, 103], [115, -0.28, 103], [115, -0.28, -103], [-115, -0.28, -103]);
  }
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
        if (random() < 0.4 && !nearDeck(a[0], z, 0.29))
          rock(a[0] + side * 0.09, z, random(0.26, 0.65), random(0.18, 0.61));
      }
    }
    landmark = spring.id;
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
    // Three shelves of rock break up the falls into fine ribbons and foam.
    const mist = paper(256, 384);
    for (let i = 0; i < 480; i++) {
      const x = random(0, 256),
        y = random(-120, 380);
      stroke(mist, pick(['#cffff980', '#8fdcdab0', '#fefffab0', '#a1d4dfba']), random(1, 5), [
        [x, y],
        [x + random(-4, 4), y + random(68, 175)]
      ]);
    }
    const falls = material(mist, false, true);
    for (let i = -1; i <= 1; i++) {
      const cx = x + i * 0.95,
        h = i === 0 ? 2.57 : 1.52;
      rock(cx, z - 3.19, 1.21, h + 0.12);
      quad(
        falls,
        white,
        [cx - 0.64, 0.06, z - 1.51],
        [cx + 0.64, 0.06, z - 1.51],
        [cx + 0.32, h, z - 2.63],
        [cx - 0.32, h, z - 2.63]
      );
      for (let j = 0; j < 15; j++) {
        const u = cx + random(-0.57, 0.57),
          v = z - 1.58 + random(-0.08, 0.32);
        lathe(
          u,
          0.052,
          v,
          [
            [0, random(0.09, 0.24)],
            [random(0.04, 0.15), 0]
          ],
          pick([0xd1ffeb, 0x9adeda, 0xffffff]),
          flat,
          6
        );
      }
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
      const count = front ? 14 : 8;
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
  function hall(x, z, w, d, name, upper = false, col = 0x75362a, glaze = white) {
    const front = z + d / 2;
    const h = upper ? 3.86 : 3.35;
    const bays = w > 6 ? 5 : 3;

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
      roof(x, h, z, w + 2.36, d + 2.35, 1.52, glaze);
      const balcony = h + 1.37;
      box(x, h, z, w - 1.42, 1.41, d - 1.46, 0x6b3026);
      box(x, balcony - 0.13, z, w + 0.02, 0.2, d + 0.83, 0x923e28);
      railing(x, balcony, z + d / 2 + 0.34, w);
      floorAt(balcony, balcony + 2.77, w - 1.16, d - 1.11, false);
      roof(x, balcony + 2.77, z, w + 1.42, d + 1.74, 2.05, glaze);
    } else roof(x, h, z, w + 2.16, d + 2.58, min(2.37, w * 0.31), glaze);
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
  function wayStone(x, z, name) {
    box(x, 0, z, 0.91, 0.23, 0.8, white, bricks);
    box(x, 0.23, z, 0.73, 1.93, 0.54, 0x808d7b, cliff);
    sign(x, 0.41, z + 0.276, 0.54, 1.56, plaque(name, true));
    box(x, 2.16, z, 0.87, 0.09, 0.72, 0xa5a08c);
    disk(x, z, 0.46);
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
  const elmInk = ['#253b29', '#344e32', '#51723a', '#80963e', '#a5af4f', '#e0c965'];
  function leaves(c, x, y, w, h, colors) {
    const blossom = colors === cherryInk;
    for (let i = 0; i < 44; i++) {
      const a = random(0, tau),
        d = sqrt(random());
      const xx = x + cos(a) * d * w,
        yy = y + sin(a) * h * d;
      const r = random(0.13, 0.28) * w;
      const shade = clamp(floor(1.8 - (yy - y) / h + random(-0.7, 0.7)), 0, 3);
      dot(c, xx, yy, r, r * 0.58, colors[shade], random(-0.4, 0.4));
      for (let j = 0; j < 38; j++) {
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
  function shrubInk(flowers) {
    const c = paper(256, 176);
    leaves(c, 126, 98, 94, 49, elmInk);
    for (let i = 0; i < 280; i++) {
      const x = random(19, 235),
        y = random(114, 165);
      const h = random(12, 56);
      stroke(c, pick(elmInk), random(1, 3), [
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
    quad(mat, white, [x - a, -0.025, z], [x + a, -0.025, z], [x + a, h, z - h * tilt], [x - a, h, z - h * tilt]);
    grove = 0;
  }

  // A moon gate is made of masonry voussoirs. The opening stays clear between
  // the same pairs of rocks that guard 星月洞 and 盘玉洞 on the navigation map.
  function grotto(site, jade) {
    const { x, z } = site;
    const stone = jade ? 0x8db5a0 : 0x9298bd;
    for (let i = -4; i <= 4; i++) {
      const r = abs(i);
      rock(x + i * 1.04, z - 4.5, 1.68, 6.1 - r * 0.63 + random(-0.55, 0.48), stone);
      if (r >= 3) rock(x + i * 1.15, z - 1.6, 1.42, 4.7 - r * 0.35, stone);
    }
    const cap = (a, r, d) => [x + r * cos(a), 1.1 + r * sin(a), z + d];
    for (let i = 0; i < 28; i++) {
      const a = (PI * i) / 28,
        b = a + PI / 28;
      quad(bricks, stone, cap(a, 2.42, -0.7), cap(a, 3.29, -0.7), cap(b, 3.29, -0.7), cap(b, 2.42, -0.7));
      quad(cliff, stone, cap(a, 2.42, -0.7), cap(b, 2.42, -0.7), cap(b, 2.42, -2.6), cap(a, 2.42, -2.6));
      quad(cliff, stone, cap(a, 3.29, -0.7), cap(b, 3.29, -0.7), cap(b, 3.29, -2.6), cap(a, 3.29, -2.6));
      for (const r of [2.46, 3.15]) beam(cap(a, r, -0.66), cap(b, r, -0.66), 0.055, brass);
      if (i % 2 === 0) beam(cap(a, 2.55, -0.68), cap(a, 3.04, -0.68), 0.025, pine);
    }
    for (const side of [-1, 1]) {
      box(x + side * 2.87, 0, z - 1.61, 0.91, 1.15, 1.85, stone, bricks);
      lightStone(x + side * 2.9, z + 0.24);
      lantern(x + side * 2.31, 1.74, z - 0.41, 0.82);
    }
    const c = paper(256);
    fill(c, '#101d2a');
    wash(c, 128, 224, 150, 190, jade ? '#6affdcab' : '#aeb4ffb0');
    for (let i = 0; i < 60; i++) dot(c, random(18, 238), random(20, 240), 1.1, 1.1, '#fff3bb');
    dot(c, 128, 118, 31, 31, '#fffbdc');
    dot(c, jade ? 128 : 140, jade ? 118 : 109, jade ? 19 : 30, jade ? 19 : 30, '#284b59');
    sign(x, 0, z - 2.76, 4.83, 3.48, material(c, false));
    sign(x, 3.72, z - 0.47, 2.62, 0.79, plaque(site.name));
    barrier(x, z - 3.2, 5.1, 2.95);
  }

  // Wind bells, hanging racemes and silk panels give each court a different silhouette.
  function racemes() {
    const c = paper(512, 256);
    for (let i = 0; i < 76; i++) {
      const x = random(4, 508),
        h = random(42, 204) + 32 * sin(x * 0.08);
      stroke(c, '#547345', 1.6, [
        [x, 0],
        [x, h]
      ]);
      for (let j = 0; j < 22; j++) {
        const t = j / 22,
          w = (1 - t) * 8 + 1;
        dot(
          c,
          x + random(-w, w),
          h * t,
          w * 0.62 + 1,
          w * 0.95 + 1,
          pick(['#72488c', '#b97ad2', '#bd92d9', '#e1b2ea', '#ffe0ff']),
          random(-1, 1)
        );
      }
    }
    for (let i = 0; i < 400; i++) dot(c, random(0, 512), random(0, 31), 6, 3, pick(pineInk), random(-1, 1));
    return material(c, false, true);
  }
  function canopy(x, z, name, tone, width = 5.4) {
    for (const dir of [-1, 1]) {
      const px = x + dir * (width / 2 - 0.59);
      box(px, 0, z, 0.65, 0.46, 0.7, white, bricks);
      post(px, 0.46, z, 0.19, 3.19, tone, wood);
      for (const h of [0.5, 2.75, 3.1]) post(px, h, z, 0.22, 0.09, brass, plain);
      brackets(px, 3.6, z);
      lantern(px + dir * 0.37, 2.28, z + 0.37);
    }
    box(x, 3.12, z, width, 0.36, 0.49, tone, wood);
    roof(x, 3.56, z, width + 1.75, 3.45, 1.46, 0xc0bdd3);
    sign(x, 2.51, z + 0.42, 2.5, 0.78, plaque(name));
    barrier(x, z, width / 2, 0.56);
  }
  function villa(drape) {
    const { x, z, name } = byId.faction_zixia;
    for (const dir of [-1, 1]) {
      const cx = x + dir * 5.16;
      hall(cx, z - 3.45, 5.08, 2.28, null, false, 0x693553, 0xcbabcd);
      sign(cx, 1.61, z - 1.08, 6.55, 1.76, drape);
      box(cx, 0, z - 0.69, 5.3, 0.43, 0.51, white, bricks);
      railing(cx, 0.36, z - 0.7, 4.72);
      lightStone(x + dir * 3.67, z + 0.54);
    }
    canopy(x, z - 3.76, name, 0x843257, 5.55);
    for (const s of [-1, 1]) sign(x + s * 2.36, 2.08, z - 2.07, 2.57, 1.55, drape);
  }
  function lotus(x, z, size, level = 0.06) {
    const angle = random(0, tau);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 7; i++) {
        const t = angle + (tau * (i + row * 0.5)) / 7;
        const pt = (r, h, d) => [
          x + size * (sin(t) * r + cos(t) * d),
          level + size * h,
          z + size * (cos(t) * r - sin(t) * d)
        ];
        quad(
          flat,
          row ? 0xffe1db : 0xf17b9b,
          pt(0, 0, 0),
          pt(0.36, 0.24, 0.19),
          pt(0.68 - 0.32 * row, 0.49 + row * 0.27, 0),
          pt(0.36, 0.24, -0.19)
        );
      }
    }
    post(x, level, z, size * 0.13, size * 0.52, brass, flat);
  }
  function courts() {
    const drape = racemes();
    for (const site of sites) {
      const { x, z, id, name } = site;
      landmark = id;
      switch (id) {
        case 'travel_gate':
          archway();
          break;
        case 'faction_zixia':
          villa(drape);
          break;
        case 'faction_xingyue':
        case 'faction_panyu':
          grotto(site, id === 'faction_panyu');
          break;
        case 'human_valleys_rest':
          for (let i = 0; i < 16; i++) {
            const t = (i * tau) / 16;
            lotus(pool.x + cos(t) * random(2.1, 4), pool.z + sin(t) * random(0.9, 2.2), random(0.31, 0.56));
          }
          wayStone(x - 3.95, z - 0.12, '花谷药泉');
          lightStone(x + 3.73, z - 0.07);
          break;
        case 'human_valleys_supply':
          hall(x, z - 4.03, 7.3, 3.06, name, false, 0x7f3428, 0xa6c3b8);
          for (const dir of [-1, 1]) {
            parasol(x + dir * 3.5, z - 0.18, 2.66, dir > 0 ? 0xf29352 : 0xd84f4d);
            box(x + dir * 3.39, 0, z + 0.42, 2.48, 0.68, 0.81, 0x834735, wood);
            sign(x + dir * 3.39, 0.09, z + 0.84, 2.46, 0.57, cloth, 0xcc5942);
            for (let n = 0; n < 4; n++)
              jar(x + dir * (2.5 + n * 0.56), z + 1.05, random(0.19, 0.29), n % 2 ? 0x76ada0 : 0xba7347);
          }
          break;
        case 'human_valleys_guide':
          hall(x, z - 4.17, 9.82, 3.87, name, false, 0x81342d, 0xa1cfc6);
          for (const dir of [-1, 1]) {
            wayStone(x + dir * 4.68, z + 0.3, dir === 1 ? '莲华宗' : '紫霞庄');
            const cx = x + dir * 7.5;
            box(cx, 0, z - 3.28, 4.1, 2.34, 0.49, white, lime);
            roof(cx, 2.38, z - 3.28, 4.36, 1.55, 0.57);
            sign(cx, 1.22, z - 2.43, 4.21, 1.21, drape);
          }
          break;
        case 'faction_jinbi':
          hall(x, z - 4.14, 10.4, 3.48, name, true, 0xae4226, 0xffcc78);
          for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) lightStone(x + dir * 3.39, z + i * 1.9);
          break;
        case 'faction_nishang':
          hall(x, z - 4.37, 8.6, 3.92, name, false, 0x973750, 0xf1bad6);
          for (const dir of [-1, 1]) {
            parasol(x + dir * 3.96, z, 2.91, 0xee8fa4);
            sign(x + dir * 3.51, 0.69, z - 1.52, 1.13, 2.43, cloth, 0xeb8eab);
          }
          break;
        case 'faction_lianhua':
          hall(x, z - 5.04, 9.23, 4.25, name, false, 0x80354b, 0xcba6be);
          for (const dir of [-1, 1]) {
            const px = x + dir * 3.9;
            lathe(
              px,
              0,
              z,
              [
                [0, 1.1],
                [0.7, 1.51],
                [0.82, 1.52],
                [0.76, 1.37]
              ],
              0xbbb6a2,
              bricks,
              16
            );
            post(px, 0.71, z, 1.36, 0.06, 0x419e91, plain, 16);
            for (let i = 0; i < 6; i++) lotus(px + sin((i * tau) / 6), z + cos((i * tau) / 6), 0.54, 0.79);
          }
          break;
        case 'faction_caifeng':
          hall(x, z - 6.21, 9.85, 4.19, name, true, 0xbb3022, 0xe49b6c);
          canopy(x, z - 1.09, '丹凤朝阳', red);
          for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) lantern(x + dir * 4.86, 1.1 + i * 0.77, z - 2.4);
          break;
        case 'faction_cuizhu':
          hall(x, z - 4.29, 8.68, 3.69, name, false, 0x265748, 0x89c9ab);
          for (const dir of [-1, 1]) {
            const cx = x + dir * 5.88;
            box(cx, 0, z - 1.85, 3.75, 1.71, 0.38, 0xf2e7ce, lime);
            roof(cx, 1.69, z - 1.85, 3.95, 1.19, 0.46, 0xb5dcc4);
            lightStone(x + dir * 2.21, z - 0.32);
          }
          break;
      }
    }
    landmark = null;
  }

  function meadows() {
    const violet = ['#40234d', '#774375', '#985197', '#c481ce', '#e3b2eb', '#ffdcfe'];
    const peach = ['#622339', '#a3364d', '#e65f79', '#ff9697', '#ffbdbc', '#fff0d9'];
    const trees = [treeInk(pineInk), treeInk(cherryInk), treeInk(peach), treeInk(violet), treeInk(elmInk)];
    const bamboo = bambooInk(),
      grass = fronds();
    const borders = [
      ['#ffd7df', '#ff89a8', '#fff5c5'],
      ['#fff7d6', '#f6d168', '#ffecbf'],
      ['#b79cff', '#eacbff', '#ffa8dd'],
      ['#ff7f71', '#ffab85', '#ffeed7']
    ].map(shrubInk);
    function tree(mat, x, z, h) {
      plant(mat, x, z, h, h * (mat === bamboo ? 0.61 : 0.98));
      disk(x, z, 0.19 * h);
    }
    for (const s of [-1, 1]) {
      const villa = byId.faction_zixia,
        bambooHall = byId.faction_cuizhu;
      tree(trees[3], villa.x + s * 6.69, villa.z + 0.17, 5.96);
      tree(trees[2], spawn.x + s * 4.67, spawn.z - 4.86, 5.13);
      tree(trees[1], hub.x + s * 6.88, hub.z + 0.38, 6.37);
      tree(trees[3], spring.x + s * 5.31, spring.z - 2.68, 5.53);
      for (let i = 0; i < 7; i++)
        tree(bamboo, bambooHall.x + s * random(5.48, 8.29), bambooHall.z + random(-6, 1), random(4.7, 7.44));
      for (const n of [5, 11, 12, 21, 26, 31, 43, 49, 55, 59]) {
        const p = roads[n];
        if (!closeToPath(p.x + s * 2.11, p.z, 1.53) && abs(p.x + s * 2.11 - riverX(p.z)) > 2.1)
          lightStone(p.x + s * 2.11, p.z);
      }
      lightStone(spawn.x + s * 2.54, spawn.z - 2.2);
    }
    // Outer limestone ridges hide the plane boundary from the low walking camera.
    for (let i = 0; i < 146; i++) {
      const side = i % 2 ? 1 : -1;
      const x = i < 96 ? random(-65, 65) : side * random(55, 63);
      const z = i < 96 ? -random(45, 62) : random(-44, 44);
      rock(x, z, random(2.6, 6), random(6, 20), pick([0x7e9693, 0x98aca1, 0xb0bbb0]));
      tree(trees[0], x, z + 3.6, random(5, 8));
    }
    const plots = obstacles.slice();
    for (let i = 0; i < 780; i++) {
      const x = random(-55, 55),
        z = random(-43, 40);
      if (closeToPath(x, z, 3.25) || abs(x - riverX(z)) < 2.38 || poolDistance(x, z) < 1.28) continue;
      if (sites.some((p) => abs(p.x - x) < 6.2 && z > p.z - 7 && z < p.z + 18)) continue;
      if (abs(x - spawn.x) < 5 && abs(z - spawn.z) < 12) continue;
      if (plots.some((p) => abs(p.x - x) < (p.rx || p.radius) + 1 && abs(p.z - z) < (p.rz || p.radius) + 1))
        continue;
      const h = random(3.7, 7.18);
      if (random() < 0.22) {
        for (let k = -1; k <= 1; k++) tree(bamboo, x + k * 0.79, z + random(-0.68, 0.68), h * random(0.7, 1));
      } else tree(pick([trees[0], trees[0], trees[1], trees[2], trees[3], trees[4]]), x, z, h);
    }
    // A clear ribbon of stone between the flowering borders.
    for (const [a, b] of paths) {
      const d = hypot(b.x - a.x, b.z - a.z);
      for (let j = 0.3; j < d; j += 0.78) {
        const dir = random() < 0.5 ? -1 : 1;
        const x = mix(a.x, b.x, j / d) + ((b.z - a.z) * dir * 2.3) / d;
        const z = mix(a.z, b.z, j / d) - ((b.x - a.x) * dir * 2.3) / d;
        if (closeToPath(x, z, 1.96) || abs(x - riverX(z)) < 1.95 || poolDistance(x, z) < 1.08) continue;
        if (
          sites.some((p) => hypot(p.x - x, p.z - z) < (p === hub ? 4.4 : 2.9)) ||
          hypot(spawn.x - x, spawn.z - z) < 3
        )
          continue;
        const h = random(0.55, 0.99);
        plant(borders[floor(5 + sin(x * 0.48) + cos(z * 0.73) + sin((x - z) * 0.31)) % 4], x, z, h, h * 1.65);
      }
    }
    for (const [px, py, r] of map.rocks) {
      const { x, z } = fromPixel([px, py]);
      if (closeToPath(x, z, 1.58) || poolDistance(x, z) < 1.16 || abs(x - riverX(z)) < 2) continue;
      const radius = (r * width) / map.width;
      rock(x, z, radius, random(0.55, 1.63) * radius);
      disk(x, z, radius);
    }
    // Continuous ribbons of colour, with low wild flowers on the verge.
    for (let i = 0; i < (small ? 7800 : 12800); i++) {
      const x = random(-53, 53),
        z = random(-40, 40),
        flower = i % 3 === 0;
      if (closeToPath(x, z, flower ? 1.97 : 1.61) || abs(x - riverX(z)) < 1.86 || poolDistance(x, z) < 1.03)
        continue;
      if (sites.some((p) => hypot(p.x - x, p.z - z) < (p === hub ? 4.35 : 2.93))) continue;
      if (flower) {
        const h = random(0.46, 1.13),
          band = floor(5 + sin(x * 0.48) + cos(z * 0.73) + sin((x - z) * 0.31)) % 4;
        plant(borders[band], x, z, h, h * 1.65);
      } else {
        const h = random(0.2, 0.53);
        plant(grass, x, z, h, h * 1.6);
      }
    }
  }

  initLight();
  makePaints();
  locateBridges();
  brook();
  landmark = null;
  for (const bridge of bridges) buildBridge(bridge);
  courts();
  meadows();
  garden();
  finishScenery();
  addGlows();
  return { heightAt, byId };
};
