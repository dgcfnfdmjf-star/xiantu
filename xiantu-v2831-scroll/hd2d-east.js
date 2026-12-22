// 东域 · 灵兽森林. Local Three r128, loaded only on the east walking map.
// Mesh batching, ink foliage, tiled eaves, stonework and the sightline shader
// are adapted from this project's games/hd2d-south. No separate game or input loop.
(function () {
  'use strict';
  function createValley(THREE, renderer, maxProfile) {
    const { sin, cos, hypot, PI, abs, max, min, floor, sqrt } = Math;
    const tau = PI * 2;
    const mix = (a, b, t) => a + (b - a) * t;
    const clamp = (n, lo, hi) => max(lo, min(hi, n));
    const sq = (n) => n * n;
    const vec = (x, y, z) => new THREE.Vector3(x, y, z);
    let seed = 71029;
    function random(minimum = 0, maximum = 1) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return mix(minimum, maximum, seed / 4294967296);
    }
    const pick = (list) => list[floor(random(0, list.length))];
    // Use the east painting's road graph and doors. All distances in the model
    // are in metres. Game positions, including the moving NPC, stay in map pixels.
    const scene = new THREE.Scene();
    const sky = 0xd5e9d7;
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.Fog(sky, 19, 48);
    const scale = 20;
    const w = FLAT_WORLD.width / scale,
      d = FLAT_WORLD.height / scale;
    const position = (p) => ({ x: p.x / scale - w / 2, z: p.y / scale - d / 2 });
    const world = (x, z) => ({ x: (x + w / 2) * scale, y: (z + d / 2) * scale });
    const layout = wildSceneV286898();
    const fromArt = ([x, y]) => position(wildSceneWorldV286898(x, y));
    const roads = layout.roads.map(fromArt);
    const paths = layout.links.map(([a, b]) => [roads[a], roads[b]]);
    const [pets, crossing, , hub, , , forest, , , secret, , , exit] = roads;
    const spawn = position(getWorldMapConfig().spawn);
    const gate = { x: exit.x, z: exit.z - 3.8, name: '归途界门' };
    const child = position({
      x: getWorldMapConfig().poiPositions.beast_npc[0],
      y: getWorldMapConfig().poiPositions.beast_npc[1]
    });
    const stones = layout.rocks.map(fromArt);
    const glades = FLAT_WORLD.pois.filter((p) => p.action === 'explore_v2828').map(position);
    paths.push([spawn, roads[11]], [spawn, exit], [pets, child], [exit, { x: exit.x, z: 39 }]);
    const shadows = [];
    function shade(x, z, radius) {
      shadows.push({ x, z, radius });
    }
    const bridge = {
      ...crossing,
      half: 4.15,
      ux: Math.cos(0.65),
      uz: Math.sin(0.65)
    };
    function elevation(x, z) {
      const dx = x - bridge.x,
        dz = z - bridge.z;
      const along = dx * bridge.ux + dz * bridge.uz;
      const across = abs(dx * bridge.uz - dz * bridge.ux);
      if (abs(along) <= bridge.half && across < 1.6) return hill(along, bridge.half) + 0.05;
      const r = hypot(x - secret.x, z - secret.z + 4.65);
      return clamp((5.3 - r) * 0.32, 0, 0.68);
    }

    function initLight() {
      scene.add(new THREE.HemisphereLight(0xd7faff, 0x6fd9cb, 0.58));
      const sun = new THREE.DirectionalLight(0xffe9bc, 0.77);
      sun.position.set(-46, 73, 27);
      sun.castShadow = true;
      const shadow = sun.shadow;
      const size = min(renderer.capabilities.maxTextureSize, maxProfile.shadow);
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
      const sign = material(c, false);
      if (!vertical) signs.push(sign);
      return sign;
    }
    const signs = [];
    let plain, flat, tiles, wood, bricks, cliff, lime;
    function makePaints() {
      plain = material();
      flat = material(null, false);
      tiles = material(roofTiles());
      wood = material(timber());
      bricks = material(stonework());
      cliff = material(crag());
      lime = material(plaster());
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
        if (!g.mat.userData.ground) g.mat.onBeforeCompile = sightline;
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
      shade(x, z, 0.34);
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
    function crest(c) {
      c.save();
      c.translate(hub.x, hub.z);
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
    function hill(along, half) {
      return 0.86 * sq(cos((PI / 2) * clamp(along / half, -1, 1)));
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
    function brackets(x, y, z) {
      box(x, y - 0.36, z, 0.58, 0.15, 0.38, 0x883225);
      box(x, y - 0.22, z, 0.32, 0.15, 0.78, 0x45716c);
      box(x, y - 0.11, z, 0.89, 0.12, 0.39, 0x993929);
      box(x, y - 0.19, z + 0.425, 0.17, 0.12, 0.09, brass);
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
        shade(x + dx, z, 0.6);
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
            const shade = top && h > 0.42 ? 0x65956b : color;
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
    const pineInk = ['#092d35', '#103d3c', '#135349', '#258060', '#76af69', '#c6da87'];
    const cherryInk = ['#662e37', '#924049', '#bf5760', '#e68285', '#ffb7a6', '#ffded1'];
    const elmInk = ['#143b37', '#255442', '#3a7350', '#73a456', '#a7c95f', '#e6da81'];
    // A few painted tufts per palette are enough to build all the crowns.
    const tufts = new Map();
    function leaves(c, x, y, w, h, colors) {
      if (!tufts.has(colors)) {
        const swatches = [];
        for (let i = 0; i < 3; i++) {
          const tuft = paper(288, 216);
          paintTuft(tuft, 144, 108, 96, 65, colors);
          swatches.push(tuft.canvas);
        }
        tufts.set(colors, swatches);
      }
      c.save();
      c.translate(x, y);
      c.scale(random() < 0.5 ? -1 : 1, 1);
      c.rotate(random(-0.12, 0.12));
      c.drawImage(pick(tufts.get(colors)), -w * 1.5, -h * 1.66, 3 * w, h * 3.32);
      c.restore();
    }
    function paintTuft(c, x, y, w, h, colors) {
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
        if (sight.z>9.) discard;
        if(sight.z>.02) {
          float radius=length(sight.xy*vec2(.87,.67));
          float grain=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(smoothstep(1.08,1.94,radius)<grain) discard;
        }`
        );
    }
    // Tapered sweeps for roots, curled tails and tusks. The section follows
    // the centreline so curved silhouettes stay solid from either side.
    function sweep(points, radii, color, mat = plain, sides = 9) {
      const line = new THREE.CatmullRomCurve3(points.map((p) => vec(...p)));
      const n = (points.length - 1) * 3;
      const { normals, binormals } = line.computeFrenetFrames(n, false);
      const centers = line.getSpacedPoints(n);
      let prev;
      for (let i = 0; i <= n; i++) {
        const j = min(floor(i / 3), points.length - 2);
        const r = mix(radii[j], radii[j + 1], i / 3 - j);
        const row = [];
        for (let k = 0; k <= sides; k++) {
          const a = (k * tau) / sides;
          row.push(
            centers[i]
              .clone()
              .addScaledVector(normals[i], cos(a) * r)
              .addScaledVector(binormals[i], sin(a) * r)
              .toArray()
          );
          if (i && k) quad(mat, color, prev[k - 1], prev[k], row[k], row[k - 1], 0.28, 0.38);
        }
        prev = row;
      }
    }

    // Paired white spirit foxes, with a vermilion bib, gilt bell and flame tips.
    function fox(x, z, side, y = 0) {
      const fur = 0xffedc2,
        cinnabar = 0xe64423;
      const shape = (pairs, radii, color = fur, sides = 8) =>
        sweep(
          pairs.map(([u, v, depth]) => [x + u * side, y + v, z + depth]),
          radii,
          color,
          plain,
          sides
        );
      lathe(
        x,
        y,
        z,
        [
          [0, 0.92],
          [0.16, 0.92],
          [0.24, 0.78],
          [0.47, 0.78],
          [0.55, 0.89],
          [0.65, 0.89],
          [0.65, 0]
        ],
        0xb3bbac,
        bricks,
        8,
        PI / 8
      );
      lathe(
        x,
        y + 0.65,
        z,
        [
          [0, 0.44],
          [0.24, 0.46],
          [0.67, 0.32],
          [1.01, 0.27],
          [1.2, 0.23]
        ],
        fur,
        plain,
        12
      );
      for (const s of [-1, 1]) {
        shape(
          [
            [0.22 * s, 0.69, 0.32],
            [0.18 * s, 0.8, 0.28],
            [0.2 * s, 1.38, 0.2]
          ],
          [0.125, 0.092, 0.115]
        );
        shape(
          [
            [0.22 * s, 2.19, 0.03],
            [0.32 * s, 2.48, 0.02],
            [0.41 * s, 2.76, -0.08]
          ],
          [0.205, 0.106, 0.003]
        );
        shape(
          [
            [0.24 * s, 2.21, 0.165],
            [0.34 * s, 2.49, 0.119],
            [0.395 * s, 2.68, -0.02]
          ],
          [0.086, 0.039, 0],
          cinnabar
        );
        shape(
          [
            [0.36 * s, 2.08, 0.15],
            [0.57 * s, 2.15, 0.07]
          ],
          [0.129, 0]
        );
        shape(
          [
            [0.1 * s, 2.015, 0.415],
            [0.205 * s, 2.034, 0.382],
            [0.3 * s, 2.1, 0.302]
          ],
          [0.012, 0.034, 0.004],
          0x241622
        );
      }
      lathe(
        x,
        y,
        z,
        [
          [1.68, 0.19],
          [1.86, 0.362],
          [2.08, 0.432],
          [2.27, 0.362],
          [2.36, 0.18],
          [2.37, 0]
        ],
        fur,
        plain,
        14
      );
      shape(
        [
          [0, 1.98, 0.29],
          [0, 1.94, 0.45],
          [0, 1.96, 0.6]
        ],
        [0.19, 0.14, 0.04]
      );
      shape(
        [
          [0, 1.96, 0.59],
          [0, 1.98, 0.643]
        ],
        [0.062, 0.03],
        0x2b2527
      );
      shape(
        [
          [0, 2.08, 0.43],
          [0, 2.18, 0.405],
          [0, 2.29, 0.348]
        ],
        [0, 0.053, 0],
        cinnabar
      );
      lathe(
        x,
        y,
        z,
        [
          [1.24, 0.32],
          [1.55, 0.396],
          [1.72, 0.36],
          [1.765, 0.284]
        ],
        cinnabar
      );
      post(x, y + 1.34, z + 0.39, 0.103, 0.14, brass);
      shape(
        [
          [0, 0.86, -0.25],
          [0.68, 1, -0.36],
          [1, 1.6, -0.49],
          [0.8, 2.12, -0.59],
          [0.84, 2.42, -0.55]
        ],
        [0.14, 0.34, 0.26, 0.22, 0]
      );
      shape(
        [
          [0.94, 1.64, -0.49],
          [0.81, 2.04, -0.52],
          [0.85, 2.47, -0.54]
        ],
        [0.28, 0.262, 0.002],
        0xfaac5e
      );
      shade(x, z, 1);
    }

    function rope(x, y, z, span, drop, color) {
      const at = (u) => [x + u * span, y + drop * (u * u - 1), z];
      trim(
        Array.from({ length: 19 }, (_, i) => at(i / 9 - 1)),
        0.041,
        color,
        plain,
        4
      );
      for (let i = -4; i <= 4; i++) {
        const [px, py] = at(i * 0.2);
        if (i % 2) lantern(px, py - 0.75, z, 1.03);
        else {
          const len = i ? 0.46 : 0.69;
          box(px, py - len, z, 0.14, len, 0.04, 0xffcb73);
          box(px, py - len + 0.08, z + 0.024, 0.13, 0.045, 0.03, red);
        }
      }
    }

    function valleyMouth() {
      const { x, z: front } = pets,
        z = front - 4.5;
      // A moss-covered cave with two carved ivory ribs, flanked by a spring.
      const c = paper(512);
      const g = c.createRadialGradient(256, 470, 20, 256, 360, 291);
      g.addColorStop(0, '#66d7b9');
      g.addColorStop(0.41, '#205f61');
      g.addColorStop(0.9, '#0b2028');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(256, 405, 248, 397, 0, 0, tau);
      c.fill();
      for (let i = 0; i < 95; i++) dot(c, random(110, 402), random(170, 490), 1.8, 2.6, '#c7fff188');
      sign(x, 0.01, z - 0.48, 5.9, 5.1, material(c, false, true));
      for (let i = -5; i <= 5; i++) {
        const dx = i * 1.14;
        const r = random(1.47, 2.55);
        rock(x + dx, z - 2.65 - random(0, 0.85), r, 8.25 - abs(i) * 0.87 + random(-0.72, 0.85), 0x87a896);
      }
      for (const s of [-1, 1]) {
        rock(x + s * 3.91, z - 0.44, 1.82, 4.48, 0x9caa91);
        rock(x + s * 4.8, z + 0.67, 1.56, 2.59, 0xb3bb97);
        sweep(
          [
            [x + s * 2.8, -0.08, z + 0.48],
            [x + s * 2.57, 1.29, z + 0.44],
            [x + s * 1.91, 2.8, z + 0.2],
            [x + s * 0.35, 4.6, z - 0.15]
          ],
          [0.5, 0.39, 0.23, 0.01],
          0xffecb2
        );
        for (let i = 0; i < 3; i++)
          post(x + s * (2.73 - 0.028 * i), 0.28 + i * 0.15, z + 0.457, 0.505 - 0.015 * i, 0.071, brass);
        fox(x + s * 3.53, z + 2.87, s);
        lightStone(x + s * 2.8, front + 1.58);
      }
      rope(x, 4.77, z + 0.43, 3.7, 0.59, 0xd4b470);
      sign(x, 4.18, z + 0.72, 2.68, 0.87, plaque('灵兽谷'));
      glowCenters.push([x, 1.4, z, 4.2, 0x1c977f]);
    }

    // Twin guardian trees join above the trail. Their canopy is painted in
    // hanging clusters over a solid twisting trunk, roots and secondary limbs.
    function spiritGrove() {
      const x = forest.x,
        z = forest.z - 4.48;
      const crown = paper(768, 416);
      for (let i = 0; i < 39; i++) {
        const u = random(99, 669);
        leaves(
          crown,
          u,
          205 + sin(u * 0.013) * 24 + random(-82, 80),
          random(51, 100),
          random(35, 70),
          i % 3 ? pineInk : elmInk
        );
      }
      const mat = material(crown, false, true);
      const vines = paper(384, 416);
      for (let i = 0; i < 34; i++) {
        const u = random(24, 352),
          v = random(84, 387);
        stroke(vines, '#4a683b', 2, [
          [u, 0],
          [u - 9, v * 0.52],
          [u + 3, v]
        ]);
        for (let j = 0; j < v; j += 7)
          dot(
            vines,
            u - 7 + sin(j) * 8,
            j,
            4,
            9,
            pick(['#889f3d', '#d9d278', '#6b9c43', '#9ec45c']),
            sin(j) * 0.89
          );
        if (i % 3 === 0) dot(vines, u + 2, v + 4, 5, 9, '#f58f54');
      }
      const willow = material(vines, false, true);
      for (const s of [-1, 1]) {
        const a = x + 3.72 * s;
        const branch = (path, radii) =>
          sweep(
            path.map(([dx, h, dz]) => [a + dx * s, h, z + dz]),
            radii,
            0x92755a,
            wood
          );
        branch(
          [
            [0, -0.18, 0],
            [0.33, 2.46, -0.07],
            [-0.6, 4.68, 0.39],
            [-2.68, 6.3, 0],
            [-4.44, 6.87, -1.2]
          ],
          [1.56, 1.09, 0.75, 0.53, 0.08]
        );
        branch(
          [
            [0, 3.4, 0.03],
            [1.4, 5.56, 0],
            [3.53, 6.18, 0.66],
            [5.1, 7.6, 0.83]
          ],
          [0.84, 0.64, 0.31, 0.08]
        );
        branch(
          [
            [-0.63, 4.64, 0.14],
            [-1.07, 6.93, 0.82],
            [0.06, 8.77, -0.6]
          ],
          [0.7, 0.52, 0.12]
        );
        for (let i = 0; i < 9; i++) {
          const t = (i * tau) / 9;
          branch(
            [
              [0, 2.1, 0.01],
              [cos(t) * 1.21, 0.77, sin(t) * 1.01],
              [cos(t) * 1.98, 0.27, sin(t) * 2.01],
              [cos(t) * 2.84, -0.1, sin(t) * 3.17]
            ],
            [0.47, 0.48, 0.31, 0.09]
          );
        }
        for (let i = 0; i < 3; i++)
          post(a + 0.25 * s, 1.72 + i * 0.2, z, 1.19, 0.11, i === 1 ? brass : red, plain, 14);
        for (const [dx, dy, dz, r] of [
          [-0.34, 6.3, -1, 9.5],
          [-2.67, 5.55, 0.68, 6.4],
          [3.61, 4.93, 0.95, 7.5],
          [1.25, 4.25, -0.26, 5.1]
        ]) {
          sign(a + dx * s, dy, z + dz, r, r * 0.55, mat);
          sign(a + dx * s, dy - 2.06, z + dz + 0.02, 3.6, 3.66, willow);
        }
        lightStone(x + s * 2.33, z + 2.68);
        lightStone(x + s * 2.17, z + 6.18, 0, true);
      }
      rope(x, 5.02, z + 1, 3.63, 0.88, 0xcf9b48);
      sign(x, 4.28, z + 1.23, 3.02, 0.94, plaque('迷雾森林'));
      glowCenters.push([x, 2.22, z - 1, 6.24, 0x39ac94]);
    }

    function rift() {
      const x = secret.x,
        z = secret.z - 4.65;
      const c = paper(640);
      const g = c.createRadialGradient(320, 320, 10, 320, 320, 320);
      for (const [p, hue] of [
        [0, '#dbffef'],
        [0.26, '#2dc9ec'],
        [0.57, '#515cda'],
        [0.88, '#ac76fa'],
        [1, '#3edbee']
      ])
        g.addColorStop(p, hue);
      c.fillStyle = g;
      c.beginPath();
      c.arc(320, 320, 319, 0, tau);
      c.fill();
      for (let i = 0; i < 320; i++) {
        const a = random(0, tau),
          r = random(5, 307);
        dot(c, 320 + r * cos(a), 320 + r * sin(a), 2, 1, '#f7fffe9c');
      }
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 42; i++) {
          const offset = random(-0.27, 0.27) + (j * PI) / 2;
          const points = [];
          for (let k = 0; k < 58; k++) {
            const r = k * 5.42,
              a = offset + k * 0.072;
            points.push([320 + r * cos(a), 320 + r * sin(a)]);
          }
          stroke(c, pick(['#e3fffe43', '#a0fff647', '#6559ee23', '#a58cf83d']), random(1, 9), points);
        }
      }
      const base = 3.75;
      for (let i = 0; i < 6; i++)
        post(x, i * 0.115, z, 5.3 - i * 0.405, 0.116, i % 2 ? 0xd3d4bf : 0x909e93, bricks, 48);
      sign(x, base - 2.8, z, 5.6, 5.6, material(c, false, true));
      const at = (r, a, dz) => [x + cos(a) * r, base + sin(a) * r, z + dz];
      for (let i = 0; i < 32; i++) {
        const a = (i * tau) / 32,
          b = a + tau / 32 - 0.009;
        for (const [r, R, dz, shade, mat] of [
          [2.68, 2.76, 0.28, 0x86ffff, flat],
          [2.76, 3.21, 0.23, 0xcaddd0, cliff],
          [3.21, 3.28, 0.25, brass, plain]
        ]) {
          quad(mat, shade, at(r, a, dz), at(R, a, dz), at(R, b, dz), at(r, b, dz));
        }
        quad(bricks, 0xbac8b9, at(3.28, a, -0.25), at(3.28, b, -0.25), at(3.28, b, 0.25), at(3.28, a, 0.25));
        if (i % 4 === 0) {
          const [px, py] = at(3.01, a, 0.26);
          box(px - 0.01, py - 0.28, z, 0.47, 0.56, 0.68, 0x30516a);
          box(px, py - 0.14, z + 0.35, 0.16, 0.28, 0.06, 0x97ffff, flat);
          glowCenters.push([px, py, z + 0.4, 1.22, 0x5fdaff]);
        }
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const xx = x + s * (3.52 + i * 0.81),
            zz = z - 1.5 + i * 1.53,
            y = 2.36 - 0.68 * i;
          const h = 3.7 - i * 0.55;
          lathe(
            xx,
            y,
            zz,
            [
              [0, 0.02],
              [0.4, 0.47],
              [h - 0.47, 0.47],
              [h, 0.03]
            ],
            0x57707d,
            cliff,
            5
          );
          for (const dy of [0.38, h - 0.5]) post(xx, y + dy, zz, 0.49, 0.1, brass, plain, 5);
          sign(xx, y + h * 0.31, zz + 0.49, 0.59, 1.36, plaque(['玄', '灵', '阵'][i], true));
          glowCenters.push([xx, y + 0.12, zz, 1.7, 0x85d2ff]);
        }
        lightStone(x + 2.64 * s, z + 4.28);
      }
      sign(x, 6.42, z + 0.44, 3.02, 0.92, plaque('万宗秘境'));
      glowCenters.push([x, base, z + 0.26, 5.5, 0x4373c2]);
    }

    // Pebble shallows cross the wood at grade. Only the arched causeway and
    // the dais lift the boots. Neither changes the existing walkable surface.
    const pools = [
      [-31.6, 13.42, 6.75, 3.46],
      [-6.52, -4.75, 5.13, 3.64],
      [32.13, 4.47, 5.41, 3.37],
      [-17.61, -14.14, 5.3, 3.73]
    ];
    const stream = [
      [-5.3, -6.1],
      [-11.7, -6.12],
      [-15.1, -6.85],
      [-18.95, -2.74],
      [-22.1, 1.52],
      [-27.73, 4.51],
      [-27.9, 8.44],
      [-29.7, 12.3],
      [-32.8, 13.9],
      [-39.6, 15.5],
      [-48, 19],
      [-57, 15]
    ].map(([x, z]) => ({ x, z }));
    function wet(x, z, margin) {
      if (pools.some(([a, b, rx, rz]) => sq((x - a) / (rx + margin)) + sq((z - b) / (rz + margin)) < 1))
        return true;
      for (let i = 1; i < stream.length; i++) {
        const a = stream[i - 1],
          dx = stream[i].x - a.x,
          dz = stream[i].z - a.z;
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
        if (sq(x - a.x - t * dx) + sq(z - a.z - t * dz) < sq(margin + 1.8)) return true;
      }
      return false;
    }
    function watercourse(c) {
      c.save();
      c.lineCap = c.lineJoin = 'round';
      for (const [edge, hue] of [
        [0.74, '#526b47'],
        [0.52, '#847e61'],
        [0.33, '#c4b98c'],
        [0.12, '#90cbad'],
        [0, '#3faaa5'],
        [-0.39, '#168e94'],
        [-0.8, '#24727c']
      ]) {
        stroke(
          c,
          hue,
          3.56 + edge * 2,
          stream.map((p) => [p.x, p.z])
        );
        for (const [x, z, rx, rz] of pools) dot(c, x, z, rx + edge, rz + edge, hue);
      }
      for (let i = 0; i < 4100; i++) {
        const [x, z] = i % 3 ? pools[i % pools.length] : [random(-49, -8), random(-8, 18)];
        const xx = x + random(-7, 7),
          zz = z + random(-4, 4);
        if (!wet(xx, zz, -0.08)) continue;
        const r = random(0.035, 0.47);
        dot(
          c,
          xx,
          zz,
          r * 1.5,
          r * 0.32,
          pick(['#63ddd962', '#cab76046', '#0d515750', '#e9fff783']),
          random(-0.17, 0.17)
        );
        if (i % 6 === 0)
          stroke(c, '#b8fdf4aa', 0.028, [
            [xx - r, zz + 0.01],
            [xx, zz],
            [xx + r, zz - 0.04]
          ]);
      }
      c.restore();
    }
    function* ground() {
      const res = maxProfile.texels;
      const c = paper(gardenW * res, gardenD * res);
      fill(c, '#6e9653');
      c.scale(res, res);
      c.translate(gardenW / 2, gardenD / 2);
      for (let i = 0; i < 1700; i++) {
        const x = random(-56, 56),
          z = random(-43, 43),
          r = random(0.33, 5);
        wash(c, x, z, r * 1.24, r, pick(['#9ebc75a4', '#174e4bd4', '#bacb6a9b', '#425c28b8', '#194d46ae']));
      }
      yield;
      for (let i = 0; i < 13000; i++) {
        dot(
          c,
          random(-55, 55),
          random(-42, 42),
          random(0.02, 0.19),
          random(0.02, 0.13),
          pick(['#16352640', '#dce07051', '#ecca8449']),
          random(-1.1, 1.1)
        );
      }
      yield;
      // Frost on the north-facing edge, as on the survey map.
      const snow = c.createLinearGradient(0, -38, 0, -29);
      snow.addColorStop(0, '#c8e4d7ed');
      snow.addColorStop(1, '#c8e4d700');
      c.fillStyle = snow;
      c.fillRect(-56, -43, 112, 14);
      for (const path of paths) {
        const r = path.includes(child) ? 0.87 : 1.54;
        const pts = path.map((p) => [p.x, p.z]);
        c.lineCap = 'round';
        for (const [extra, col] of [
          [1.67, '#63644246'],
          [0.99, '#a69262b2'],
          [0.43, '#bfae78'],
          [0, '#6f7160']
        ])
          stroke(c, col, 2 * r + extra, pts);
        pave(c, path, r);
        yield;
      }
      for (const q of [pets, forest, exit, secret]) courtyard(c, q.x, q.z, 3.36);
      courtyard(c, spawn.x, spawn.z, 1.92);
      courtyard(c, hub.x, hub.z, 4.2);
      crest(c);
      yield;
      watercourse(c);
      yield;
      for (const { x, z, radius: r } of shadows) wash(c, x, z, r + 0.88, r + 0.6, '#082923da');
      for (let i = 0; i < 7100; i++) {
        if (i % 1400 === 0) yield;
        dot(
          c,
          random(-51, 51),
          random(-36, 36),
          random(0.021, 0.08),
          random(0.015, 0.046),
          pick(['#ffdb708f', '#f1fbe995', '#1e523562']),
          random(-1, 1)
        );
      }
      // Scattered apricot leaves along the old stones.
      for (const p of roads)
        for (let i = 0; i < 58; i++) {
          dot(
            c,
            p.x + random(-3.2, 3.2),
            p.z + random(-2.3, 2.3),
            random(0.034, 0.104),
            0.034,
            pick(['#ffcc64', '#ef9465', '#ffedb4']),
            random(-2, 2)
          );
        }
      // Tile a small, seeded grain sample instead of reading back a 10 MP texture.
      const grainTile = paper(128);
      fill(grainTile, '#818181');
      grain(grainTile, 110);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 0.08;
      fill(c, c.createPattern(grainTile.canvas, 'repeat'));
      const grass = material(c);
      grass.userData.noShadow = grass.userData.ground = true;
      const x = gardenW / 2,
        z = gardenD / 2;
      quad(grass, white, [-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]);
      box(0, -0.5, 0, 210, 0.48, 190, 0x456b53);
    }

    function cascade(x, z, h, wide) {
      // A veil of staggered ribbons bends out from a ledge into a second,
      // shorter fall. The spray is painted into the translucent edges.
      for (let i = -3; i <= 3; i++) {
        const a = x + i * wide * 0.53;
        rock(a, z - 1.9, random(1.37, 2.21), h * (i === 0 ? 0.94 : random(0.62, 1.29)), 0x8fae9c);
        shade(a, z - 1.65, 1.6);
      }
      const c = paper(192, 384);
      const g = c.createLinearGradient(0, 0, 0, 384);
      for (const [p, col] of [
        [0, '#9ffff3'],
        [0.12, '#dbfffc'],
        [0.7, '#82dee8'],
        [1, '#ffffff']
      ])
        g.addColorStop(p, col);
      fill(c, g);
      for (let j = 0; j < 173; j++) {
        const u = random(0, 191),
          v = random(-74, 342);
        stroke(c, pick(['#edffffc9', '#7ed0ddbb', '#44afccb2']), random(1, 7), [
          [u, v],
          [u + random(-4, 4), v + random(30, 173)]
        ]);
      }
      const fall = material(c, false);
      const ribbon = (a, b, y, drop, r) => {
        const coords = (t, u) => [a + r * u * (1 + 0.18 * t), y - drop * t * t, b + t * 0.93];
        for (let i = 0; i < 10; i++) {
          const t = i / 10,
            n = t + 0.1;
          quad(fall, white, coords(n, -1), coords(n, 1), coords(t, 1), coords(t, -1), 1, 1, [
            [0, 1 - n],
            [1, 1 - n],
            [1, 1 - t],
            [0, 1 - t]
          ]);
        }
      };
      ribbon(x, z - 0.59, h, h * 0.59, wide * 0.34);
      rock(x, z + 0.19, wide * 0.85, h * 0.43, 0x829c95);
      ribbon(x - 0.2, z + wide * 0.59, h * 0.45, h * 0.45, wide * 0.51);
      for (let i = 0; i < 65; i++) {
        const px = x + random(-0.75, 0.75) * wide,
          pz = z + wide * 0.59 + random(0.57, 1.71),
          r = random(0.06, 0.41);
        lathe(
          px,
          0.02,
          pz,
          [
            [0, r],
            [r * 0.28, r * 0.9],
            [r * 0.44, 0]
          ],
          pick([0xc6fffb, 0x8fdcd5, 0xffffef]),
          flat,
          6
        );
      }
      glowCenters.push([x, 0.46, z + 2.7, wide * 1.72, 0x87faff]);
    }
    function uplands() {
      for (let i = 0; i < stones.length; i++) {
        const p = stones[i],
          r = (layout.rocks[i][2] * w) / layout.width;
        shade(p.x, p.z, r);
        if (i === 2 || i === 3) continue; // waterfall crowns
        rock(p.x, p.z, r, i === 5 ? 2.36 : random(4.5, 7.3), 0x91b2a0);
        for (let j = 0; j < 7; j++) {
          const t = (tau * j) / 7;
          rock(p.x + cos(t) * r, p.z + sin(t) * r, random(0.68, 1.34), random(0.7, 2.8), 0x9cab98);
        }
      }
      for (let i = 0; i < 148; i++) {
        const side = i % 2 ? 1 : -1;
        const x = i % 4 < 2 ? side * random(53, 62) : random(-63, 63);
        const z = i % 4 < 2 ? random(-39, 36) : -random(39, 53);
        rock(x, z, random(2.1, 5), random(5.86, 18.04), z < -33 ? 0xb4cfc4 : 0x84ac9e);
      }
      cascade(-32.35, 10.17, 5.74, 2.59);
      cascade(-5.07, -7.55, 8.76, 2.58);
      cascade(32.07, 0.42, 9.35, 3.13);
      cascade(-16.96, -17.11, 6.6, 2.17);
      buildBridge(bridge);
      for (const [x, z, rx, rz] of pools) {
        for (let i = 0; i < 53; i++) {
          const a = random(0, tau),
            px = x + cos(a) * rx,
            pz = z + sin(a) * rz;
          if (closeToPath(px, pz, 2.2)) continue;
          const r = random(0.072, 0.58);
          rock(px, pz, r, r * random(0.41, 1.35), pick([0xb2be94, 0x879788, 0x86a69b]));
        }
      }
    }
    function roadside() {
      archway();
      // A small roadside shrine marks the first fork out of the safe meadow.
      const x = spawn.x + 4.65,
        z = spawn.z - 5.3;
      box(x, 0, z, 1.29, 0.3, 1.11, 0xb6b19e, bricks);
      post(x, 0.3, z, 0.17, 3.03, 0x986242);
      for (let i = 0; i < 2; i++) {
        const y = 1.65 + i * 0.67,
          dx = i ? -0.33 : 0.33;
        box(x + dx, y, z + 0.1, 2.23, 0.63, 0.23, 0xa55026, wood);
        sign(x + dx, y + 0.04, z + 0.224, 2.16, 0.56, plaque(i ? '灵兽谷' : '迷雾森林'));
      }
      roof(x, 3.42, z, 3.17, 1.39, 0.46);
      lantern(x - 1.31, 1.58, z + 0.17, 0.86);
      fox(spawn.x - 2.42, spawn.z - 2.67, -1);
      for (const [x, z] of [
        [-23.86, -3.53],
        [-14.14, -1.81],
        [-10.02, 0.79],
        [-11.8, 5.46],
        [-7.73, 9.69],
        [-7.54, 3.2],
        [-0.07, 8.84],
        [0.1, 1.35],
        [6.54, -3.86],
        [10.14, -0.63],
        [6.8, 14.48],
        [11.16, 11.26],
        [18, 19.23],
        [21.34, 14.56],
        [-19.82, 11.27],
        [-16.08, 14.22],
        [-20.49, 20.54],
        [-24.39, 22.64],
        [-29.74, 24.8],
        [-29.9, -18.8],
        [-25, -23.1]
      ])
        lightStone(x, z);
    }
    function* undergrowth() {
      const conifers = [treeInk(pineInk), treeInk(pineInk)];
      yield;
      const copper = treeInk(cherryInk),
        elm = treeInk(elmInk),
        reed = bambooInk();
      yield;
      const glacial = treeInk(['#09323d', '#215464', '#38787e', '#76b6b3', '#aed6ce', '#eefff4']);
      const bushes = [
        shrubInk(),
        shrubInk(['#ffa35a', '#eb7865', '#fff4a4']),
        shrubInk(['#dac8ff', '#ba97e1', '#f3daf5'])
      ];
      const grass = fronds();
      const clear = (x, z, r) =>
        !wet(x, z, r * 0.34) &&
        !closeToPath(x, z, r + 1.68) &&
        !glades.some((p) => hypot(p.x - x, p.z - z) < r + 1.76) &&
        ![pets, forest, secret, gate, child, hub].some((p) => hypot(p.x - x, p.z - z) < r + 4.6);
      const tree = (x, z, h, m) => {
        plant(m, x, z, h, h * (m === reed ? 0.62 : 0.96));
        shade(x, z, h * 0.136);
        for (let i = 0; i < 3; i++)
          plant(pick(bushes), x + random(-1, 1), z + random(-0.36, 1.12), random(0.51, 1.32), 1.79);
      };
      for (const [x, z, h, m] of [
        [-35.75, 13, 8.7, copper],
        [-24.74, 9.02, 5.8, conifers[1]],
        [-20.3, 15.66, 8.4, elm],
        [-35.76, 20.78, 5.16, reed],
        [-19.84, 21.23, 7.39, copper],
        [-38.76, 21.3, 7.64, conifers[0]],
        [-30.6, -8.1, 7.4, copper],
        [-19.17, -10.47, 7, conifers[0]],
        [-31.8, -18.1, 6.9, elm],
        [-30, -24, 8.6, copper],
        [-24.6, -25.7, 9, conifers[0]],
        [-13.2, -4.57, 6.56, elm],
        [-9, -1.67, 5.46, copper],
        [0.51, -5.51, 8.65, conifers[1]],
        [4.18, 1.3, 6, reed],
        [8.5, -10.36, 7.09, copper],
        [21.25, -10.63, 7.89, conifers[1]],
        [21.73, -8.05, 9.55, elm],
        [25.26, 11.3, 6.66, copper],
        [35.08, 12.63, 7.81, conifers[0]],
        [36.4, 15.78, 6.7, reed]
      ])
        tree(x, z, h, m);
      yield;
      const forestCenters = [];
      for (let i = 0; i < 2200; i++) {
        const x = random(-54, 54),
          z = random(-41, 39);
        if (!clear(x, z, 1.26) || forestCenters.some((p) => sq(x - p.x) + sq(z - p.z) < 8.5)) continue;
        // Do not put a foreground crown across a path, doorway or collectible.
        if (
          [spawn, hub, pets, forest, child, secret, exit, ...glades].some(
            (p) => abs(p.x - x) < (glades.includes(p) ? 4.2 : 9.45) && z > p.z - 2.65 && z < p.z + 18.8
          )
        )
          continue;
        if (closeToPath(x, z - 4, 3.67) || closeToPath(x, z - 9, 3.47) || closeToPath(x, z - 13, 3.36)) continue;
        if ((z > 25 && x < -12) || (abs(x + 28) < 6 && z > 10) || (abs(x - 30) < 7.75 && z > 6)) continue;
        forestCenters.push({ x, z });
        tree(x, z, random(4.57, 9.7), z < -30 ? glacial : pick([...conifers, ...conifers, reed, elm, elm, copper]));
      }
      for (let i = 0; i < 7100; i++) {
        if (i % 1400 === 0) yield;
        const x = random(-52, 52),
          z = random(-37, 37);
        if (
          wet(x, z, 0.1) ||
          closeToPath(x, z, 1.72) ||
          [hub, secret, exit, pets, forest].some((p) => hypot(x - p.x, z - p.z) < 3.65)
        )
          continue;
        if (i % 11 === 0 && clear(x, z, 0.26)) {
          const r = random(0.18, 0.79);
          rock(x, z, r, r * random(0.66, 1.74), 0x9cad99);
          shade(x, z, r);
        } else if (i % 4 === 0) {
          const h = random(0.36, 1.24);
          plant(pick(bushes), x, z, h, h * 1.62);
          shade(x, z, h * 0.51);
        } else plant(grass, x, z, random(0.25, 0.65), random(0.47, 1.39));
      }
    }

    // A fixed north-facing lens keeps keyboard, joystick and map directions aligned.
    const camera = new THREE.PerspectiveCamera(40, 1, 8.5, 47);
    const film = new THREE.Scene();
    const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const cache = document.createElement('canvas');
    const print = cache.getContext('2d', { alpha: false });
    const negative = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true
    });
    const cell = EXPLORATION_CELL_V2900 / scale;
    const cols = Math.ceil(w / cell),
      rows = Math.ceil(d / cell);
    const visible = new Uint8Array(cols * rows);
    const fog = new THREE.DataTexture(visible, cols, rows, THREE.RedFormat);
    fog.minFilter = fog.magFilter = THREE.LinearFilter;
    const grade = new THREE.ShaderMaterial({
      uniforms: {
        image: { value: negative.texture },
        visibility: { value: fog },
        pixel: { value: new THREE.Vector2() },
        extent: { value: new THREE.Vector2(cols * cell, rows * cell) },
        eye: { value: new THREE.Vector3() },
        lens: { value: new THREE.Vector4() }
      },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
        varying vec2 st;
        void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader: `
        uniform sampler2D image, visibility;
        uniform vec2 pixel, extent;
        uniform vec3 eye;
        uniform vec4 lens;
        varying vec2 st;
        void main(){
          vec2 edge=abs(2.*st-1.);
          float blur=1.92*smoothstep(.60,1.07,edge.y);
          vec2 dx=pixel*(.29+.48*blur);
          vec3 ink=texture2D(image,st,blur).rgb*.48;
          ink+=texture2D(image,st+dx,blur).rgb*.13;
          ink+=texture2D(image,st-dx,blur).rgb*.13;
          ink+=texture2D(image,st+vec2(dx.x,-dx.y),blur).rgb*.13;
          ink+=texture2D(image,st+vec2(-dx.x,dx.y),blur).rgb*.13;
          ink+=max(texture2D(image,st,4.).rgb-.54,0.)*.23;
          ink=(ink-.41)*1.075+.407;
          ink+=vec3(.016,.056,.084)*(1.-smoothstep(.05,.53,ink.g));
          // Sample the existing exploration grid at the ground intercept. The
          // transition is feathered, while live actors use the exact seen flag.
          vec2 slope=(st-vec2(.5))*lens.xy;
          float depth=eye.y/max(.03,lens.z-slope.y*lens.w);
          vec2 field=eye.xz+vec2(slope.x,-lens.w-slope.y*lens.z)*depth;
          float veil=1.-texture2D(visibility,field/extent).r;
          ink=mix(ink,vec3(.78,.89,.82),veil*.5);
          ink+=vec3(1.,.77,.4)*max(.0,.75-distance(st,vec2(.26,1.13)))*.18;
          ink*=1.-.135*dot(edge,edge);
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
          gl_FragColor=vec4(ink+.016*grain,1.);
        }
      `
    });
    film.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade));

    // In flight is at most one background. Main-thread actors, ground picking
    // and the minimap always use the camera belonging to the *displayed* frame.
    const gl = renderer.getContext();
    const down = 8.94 / hypot(8.94, 19.25),
      forward = 19.25 / hypot(8.94, 19.25);
    let width,
      height,
      focal,
      eye,
      offsetX = 0,
      offsetY = 0;
    let pending,
      frame,
      previous,
      movedAt = -Infinity,
      motionEdge = maxProfile.edge;
    function project(x, z, y = 0) {
      const dx = x - eye.x,
        dz = eye.z - z,
        dy = eye.y - y;
      const depth = dz * forward + dy * down;
      const k = focal / max(0.05, depth);
      return {
        x: width / 2 + offsetX + dx * k,
        y: height / 2 + offsetY + (dy * forward - dz * down) * k,
        k,
        depth
      };
    }
    function groundPoint(u, v) {
      const sx = ((u - 0.5) * width - offsetX) / focal,
        sy = ((v - 0.5) * height - offsetY) / focal;
      const slope = down + sy * forward;
      if (slope <= 0.004) return { x: NaN, y: NaN };
      let x,
        z,
        y = 0;
      // Intersect the same two relief surfaces used to place boots on the bridge
      // and stairs, without creating or raycasting a second collision mesh.
      for (let i = 0; i < 8; i++) {
        const depth = (eye.y - y) / slope;
        x = eye.x + sx * depth;
        z = eye.z - (forward - sy * down) * depth;
        const h = elevation(x, z);
        if (abs(h - y) < 0.001) break;
        y = h;
      }
      return world(x, z);
    }
    function outline(ctx, mx, my) {
      ctx.beginPath();
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ]) {
        const p = groundPoint(u, v);
        ctx.lineTo(mx(p.x), my(p.y));
      }
      ctx.closePath();
      ctx.stroke();
    }
    function expose(x, z, vw, vh, dpr, moving) {
      // Leave a little space around the moving camera for sub-frame tracking.
      const pad = moving ? 1.32 : 1,
        edge = moving ? motionEdge : maxProfile.edge;
      const ratio = min(dpr * pad, edge / max(vw, vh), sqrt(maxProfile.pixels / (vw * vh)));
      const rw = max(1, Math.round(vw * ratio)),
        rh = max(1, Math.round(vh * ratio));
      if (negative.width !== rw || negative.height !== rh) {
        renderer.setSize(rw, rh, false);
        negative.setSize(rw, rh);
        grade.uniforms.pixel.value.set(1 / rw, 1 / rh);
      }
      const aspect = vw / vh;
      const fov = aspect < 0.78 ? 47 : aspect > 1.95 ? 37 : 40;
      const f = (0.5 * vh) / Math.tan((fov * PI) / 360);
      camera.aspect = aspect;
      camera.fov = (360 * Math.atan((vh * pad) / (2 * f))) / PI;
      const rise = elevation(x, z);
      const lift = rise * 0.56;
      camera.position.set(x, 10.6 + lift, z + 16.2);
      camera.lookAt(x, 1.66 + lift, z - 3.05);
      camera.updateProjectionMatrix();

      focus.value.set(x, 1.2 + rise, z);
      grade.uniforms.eye.value.copy(camera.position).add(vec(w / 2, 0, d / 2));
      grade.uniforms.lens.value.set((vw * pad) / f, (vh * pad) / f, down, forward);
      const seen = explorationV2828().seen;
      let changed = false;
      for (let i = 0; i < visible.length; i++) {
        const value = seen[(i % cols) + ',' + floor(i / cols)] ? 255 : 0;
        if (visible[i] !== value) {
          visible[i] = value;
          changed = true;
        }
      }
      if (changed || !fog.version) fog.needsUpdate = true;
      renderer.setRenderTarget(negative);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(film, screenCamera);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) throw Error('WebGL fence unavailable');
      gl.flush();
      pending = {
        x,
        z,
        vw,
        vh,
        dpr,
        rw,
        rh,
        pad,
        f,
        origin: camera.position.clone(),
        fence,
        started: performance.now()
      };
    }
    function develop() {
      if (!pending) return;
      const status = gl.clientWaitSync(pending.fence, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) return;
      if (status === gl.WAIT_FAILED) throw Error('WebGL frame unavailable');
      gl.deleteSync(pending.fence);
      frame = pending;
      pending = null;
      const { rw, rh, vw, vh, f, origin } = frame;
      if (cache.width !== rw || cache.height !== rh) {
        cache.width = rw;
        cache.height = rh;
      }
      print.drawImage(renderer.domElement, 0, 0);
      width = vw;
      height = vh;
      focal = f;
      eye = origin;
      const ms = performance.now() - frame.started;
      if (ms > 250) motionEdge = min(512, motionEdge);
      else if (ms > 75) motionEdge = min(896, motionEdge);
      else if (ms < 35 && frame.pad > 1) motionEdge = min(motionEdge + 128, maxProfile.edge);
    }
    function photograph(p, vw, vh, dpr, t) {
      const { x, z } = position(p);
      const labels = player.mapBuildingLabelsV211 !== false;
      develop();
      if (previous && (x !== previous.x || z !== previous.z)) movedAt = t;
      previous = { x, z };
      const moving = t - movedAt < 145;
      if (
        !pending &&
        (!frame ||
          x !== frame.x ||
          z !== frame.z ||
          vw !== width ||
          vh !== height ||
          dpr !== frame.dpr ||
          frame.labels !== labels ||
          (!moving && frame.pad > 1))
      ) {
        for (const sign of signs) sign.visible = labels;
        expose(x, z, vw, vh, dpr, moving);
        pending.labels = labels;
      }
      if (!frame) return false;
      offsetX = offsetY = 0;
      const q = foot(p),
        margin = (frame.pad - 1) / 2;
      offsetX = clamp(width * 0.5 - q.x, -margin * width, margin * width);
      offsetY = clamp(height * 0.704 - q.y, -margin * height, margin * height);
      return (
        q.depth > 5 &&
        q.depth < 40 &&
        q.x + offsetX >= 0 &&
        q.x + offsetX <= width &&
        q.y + offsetY >= 0 &&
        q.y + offsetY <= height
      );
    }

    // The 3D pass is cached independently of moving sprites. Keep the original
    // actor atlas, facing/stride state, sword flight, enemy bars and pickup glyphs.
    const sites = [
      ['pets', pets, 4.5, 4.21, 5.36],
      ['forest', forest, 4.48, 4.27, 5.5],
      ['secret', secret, 4.65, 3.35, 7.38],
      ['travel_gate', exit, 3.8, 4.46, 6.76]
    ];
    const hitAreas = [];
    function pickAt(u, v) {
      const x = u * width,
        y = v * height;
      for (let i = hitAreas.length - 1; i >= 0; i--) {
        const { left, right, top, bottom, poi } = hitAreas[i];
        if (x >= left && x <= right && y >= top && y <= bottom && FLAT_WORLD.pois.includes(poi)) {
          return { x: poi.x, y: poi.y, poi };
        }
      }
      return { ...groundPoint(u, v), poi: null };
    }
    function foot(p) {
      const { x, z } = position(p);
      return project(x, z, elevation(x, z));
    }
    function guide(ctx, t) {
      const route = worldRouteDisplayV2881();
      const target = route?.end || (FLAT_WORLD.target && FLAT_WORLD.tapTargetFx);
      if (!target) return;
      ctx.save();
      if (route) {
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.setLineDash([8, 6]);
        if (!mapAliveCalmV2893()) ctx.lineDashOffset = -((t * 0.018) % 14);
        ctx.beginPath();
        let a = route.start;
        const start = foot(a);
        let inFront = start.depth >= 2;
        if (inFront) ctx.moveTo(start.x, start.y);
        for (let i = route.index; i < route.points.length; i++) {
          const b = route.points[i],
            n = Math.ceil(hypot(b.x - a.x, b.y - a.y) / 16);
          for (let j = 1; j <= n; j++) {
            const q = foot({ x: mix(a.x, b.x, j / n), y: mix(a.y, b.y, j / n) });
            if (q.depth >= 2) {
              if (inFront) ctx.lineTo(q.x, q.y);
              else ctx.moveTo(q.x, q.y);
            }
            inFront = q.depth >= 2;
          }
          a = b;
        }
        ctx.strokeStyle = '#382f27bb';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = '#ffe08c';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const end = foot(target);
      if (end.depth > 3) {
        const r = clamp(end.k * 0.54, 9, 35);
        ctx.setLineDash([]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffe08c';
        ctx.beginPath();
        ctx.ellipse(end.x, end.y, r, r * 0.47, 0, 0, tau);
        ctx.stroke();
      }
      ctx.restore();
    }
    function actors(ctx, dt, t) {
      hitAreas.length = 0;
      const p = FLAT_WORLD.player;
      const list = [p],
        facades = [];
      for (const [id, site, back, half, tall] of sites) {
        const poi = FLAT_WORLD.pois.find((o) => o.id === id);
        if (!poi) continue;
        const base = project(site.x, site.z - back);
        const head = project(site.x, site.z - back, tall);
        const door = foot(wildSceneDoorV286898(poi) || poi);
        if (base.depth < 5 || base.depth > 43) continue;
        const r = half * base.k;
        const facade = {
          poi,
          left: base.x - r,
          right: base.x + r,
          top: head.y,
          bottom: base.y + 4,
          depth: base.depth
        };
        hitAreas.push(facade);
        if (id !== 'travel_gate') facades.push(facade);
        const a = clamp(door.k * 1.36, 22, 93);
        hitAreas.push({
          poi,
          left: door.x - a,
          right: door.x + a,
          top: door.y - a * 0.56,
          bottom: door.y + a * 0.42
        });
        if (FLAT_WORLD.nearby === poi || markedExplorationV2829() === poi) {
          ctx.beginPath();
          ctx.ellipse(door.x, door.y, a, a * 0.41, 0, 0, tau);
          ctx.fillStyle = '#f7cd6825';
          ctx.fill();
          ctx.strokeStyle = '#f8dc83bc';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      const war = WAR_MAP_V2840.scene;
      const bounds = { minX: 0, maxX: FLAT_WORLD.width, minY: 0, maxY: FLAT_WORLD.height };
      // A campaign may place its command post on this map. Its state, clock,
      // formation and orders continue to belong to the existing war module.
      function warLayer(draw) {
        const q = foot(war.site);
        if (q.depth < 4 || q.depth > 44) return;
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.scale(q.k / scale, (q.k / scale) * 0.57);
        ctx.translate(-war.site.x, -war.site.y);
        draw(ctx, bounds);
        ctx.restore();
      }
      if (war?.local) {
        appendWarUnitsV2840(list, dt, bounds);
        warLayer(drawWarGroundV2840);
      }
      for (const o of FLAT_WORLD.pois) {
        if (
          o.id === 'beast_npc' ||
          o.action === 'war_map_v2840' ||
          (o.action === 'explore_v2828' && exploredPointV2828(o.x, o.y))
        )
          list.push(o);
      }
      for (const o of FLAT_WORLD.monsters) if (o.alive && !o.inCombat && exploredPointV2828(o.x, o.y)) list.push(o);
      list.sort((a, b) => a.y - b.y);
      const hero = foot(p);
      const { x, z } = position(p);
      if (!swordFlightV2896 && wet(x, z, 0) && elevation(x, z) === 0) {
        // A ford is still traversable. Keep the contact ring off the bridge.
        const moving = FLAT_WORLD.moving && !mapAliveCalmV2893() && mapAliveQualityV2893() !== 'off';
        const phase = moving ? (t % 740) / 740 : 0;
        const radius = (0.54 + phase * 0.56) * hero.k;
        ctx.save();
        ctx.strokeStyle = '#d1fffa';
        ctx.lineWidth = 1.7;
        ctx.globalAlpha = 0.67 * (1 - phase);
        ctx.beginPath();
        ctx.ellipse(hero.x, hero.y, radius, radius * 0.43, 0, 0, tau);
        ctx.stroke();
        ctx.restore();
      }
      for (const o of list) {
        const q = foot(o),
          post = o.action === 'war_map_v2840',
          npc = o.id === 'beast_npc',
          pickup = o.action === 'explore_v2828';
        if (
          q.depth <= 4 ||
          q.depth >= 43 ||
          q.y < 0 ||
          q.y > height + 4 * q.k ||
          q.x < -2 * q.k ||
          q.x > width + 2 * q.k
        )
          continue;
        if (
          o !== p &&
          q.depth > hero.depth + 6 &&
          facades.some(
            (b) => b.depth < q.depth - 1 && q.x > b.left && q.x < b.right && q.y > b.top && q.y < b.bottom
          )
        )
          continue;
        const size = q.k * (npc ? 0.022 : pickup ? 0.021 : 0.0275);
        if (post || npc || pickup) {
          const half = max(20, size * (npc || post ? 31 : 23));
          hitAreas.push({
            poi: o,
            left: q.x - half,
            right: q.x + half,
            top: q.y - max(38, size * (npc || post ? 120 : 51)),
            bottom: q.y + 12
          });
        }
        ctx.save();
        try {
          ctx.translate(q.x, q.y);
          ctx.scale(size, size);
          if (o !== p) {
            ctx.globalAlpha = clamp((44 - q.depth) / 12, 0.18, 1);
            if (o.y > p.y && abs(q.x - hero.x) < 1.16 * hero.k && q.y - hero.y < 2.1 * q.k) ctx.globalAlpha *= 0.43;
          }
          if (o._warUnitV2840 || post) {
            ctx.translate(-o.x, -o.y);
            if (post) drawWarPostV2840(ctx, o);
            else drawWarUnitV2840(ctx, o);
          } else if (npc || pickup) {
            ctx.translate(0, npc ? -24 : -17);
            if (npc) drawMapNpcPresenceV286889(ctx, o, true);
            else drawExplorationPresenceV286889(ctx, o);
          } else {
            ctx.translate(-o.x, -o.y - (o === p ? 17 : 18));
            if (o === p) drawWorldPlayer(ctx, p);
            else drawWorldMonster(ctx, o);
          }
        } finally {
          ctx.restore();
        }
        if (
          (npc || pickup) &&
          ensureMapLabelStateV211() &&
          (npc || o === fieldHerbFocus() || o === FLAT_WORLD.nearby)
        ) {
          const y = q.y + 11;
          ctx.font = 'bold 13px "Noto Serif CJK SC",serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const r = ctx.measureText(o.name).width * 0.5 + 11;
          roundedRectPathV211(ctx, q.x - r, y, r * 2, 24, 5);
          ctx.fillStyle = '#142d2bed';
          ctx.fill();
          ctx.strokeStyle = '#d2b774';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#ffeab8';
          ctx.fillText(o.name, q.x, y + 12);
          hitAreas.push({ poi: o, left: q.x - r, right: q.x + r, top: y, bottom: y + 24 });
        }
      }
      if (war?.local) warLayer(drawWarEffectsV2840);
    }
    function fireflies(ctx, t) {
      if (mapFxPreferenceV2868104() === 'off' || mapFxReducedV2868104() || mapAliveQualityV2893() === 'off') return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const time = t * 0.001;
      for (let i = 0; i < 63; i++) {
        const x = width * (0.5 + 0.49 * sin(i * 81.1 + time * 0.026)),
          y = height * (0.44 + 0.42 * cos(i * 19.27 + time * 0.11));
        const r = 1.52 + 0.74 * cos(i + time);
        ctx.globalAlpha = 0.27 + 0.24 * sin(i * 41 + time * 1.5);
        dot(ctx, x, y, r * 3, r * 3, '#ffda5447');
        dot(ctx, x, y, r, r, '#ffe671');
      }
      for (const [x, z, ry] of [
        [-32.7, 12.7, 0.7],
        [-5.07, -5.2, 0.86],
        [32.07, 3.1, 0.9],
        [-16.96, -14.7, 0.71]
      ]) {
        const q = project(x, z);
        if (q.depth < 4 || q.depth > 35 || q.x < -120 || q.x > width + 120) continue;
        for (let i = 0; i < 29; i++) {
          const v = (time * 1.23 + i * 0.3819) % 1;
          const a = project(x + sin(i * 87) * 1.43, z + v * 0.73, ry * sin(v * PI) * (0.35 + (0.5 + 0.5 * cos(i))));
          ctx.globalAlpha = 0.52 * (1 - v);
          dot(ctx, a.x, a.y, a.k * 0.042, a.k * 0.056, '#bcf6ff');
        }
      }
      const q = project(secret.x, secret.z - 4.65, 3.75);
      if (q.depth > 5 && q.depth < 38) {
        for (let i = 0; i < 60; i++) {
          const v = (i / 60 + 0.17 * time) % 1,
            angle = 10 * v + 2.096 * i + time * 0.44;
          const a = project(secret.x + 2.59 * v * cos(angle), secret.z - 4.18, 3.75 + 2.59 * v * sin(angle));
          ctx.globalAlpha = sin(PI * v) * 0.76;
          dot(ctx, a.x, a.y, a.k * 0.043, a.k * 0.043, '#c7fbff');
        }
      }
      ctx.restore();
    }

    function* prepare() {
      makePaints();
      yield;
      uplands();
      yield;
      roadside();
      yield;
      valleyMouth();
      yield;
      spiritGrove();
      yield;
      rift();
      yield;
      yield* undergrowth();
      tufts.clear();
      yield* ground();
      initLight();
      finishScenery();
      addGlows();
      shadows.length = glowCenters.length = 0;
    }
    let build = prepare();
    function draw(ctx, t, vw, vh, dt) {
      // Amortize construction over game frames, keeping the old terrain usable.
      if (build) {
        const start = performance.now();
        do {
          if (build.next().done) {
            build = null;
            break;
          }
        } while (performance.now() - start < 7);
        return false;
      }
      const cw = ctx.canvas.clientWidth || vw,
        ch = ctx.canvas.clientHeight || vh;
      if (!photograph(FLAT_WORLD.player, cw, ch, ctx.canvas._dpr || 1, t)) return false;
      ctx.save();
      try {
        ctx.scale(vw / width, vh / height);
        const margin = (frame.pad - 1) / 2;
        ctx.drawImage(
          cache,
          offsetX - width * margin,
          offsetY - height * margin,
          width * frame.pad,
          height * frame.pad
        );
        guide(ctx, t);
        actors(ctx, dt, t);
        fireflies(ctx, t);
      } finally {
        ctx.restore();
      }
      return true;
    }
    function dispose() {
      if (pending) gl.deleteSync(pending.fence);
      const mats = new Set();
      for (const group of [scene, film])
        group.traverse((node) => {
          node.geometry?.dispose();
          node.shadow?.map?.dispose();
          if (node.material) mats.add(node.material);
          if (node.customDepthMaterial) mats.add(node.customDepthMaterial);
        });
      for (const mat of mats) {
        mat.map?.dispose();
        mat.dispose();
      }
      fog.dispose();
      negative.dispose();
      cache.width = cache.height = 1;
    }
    return { draw, dispose, pick: pickAt, outline };
  }
  // Max is a bounded east-only render budget. Use the existing power saver
  // and relief switches, without introducing a new preference or save field.
  const maxProfile = { shadow: 2048, texels: 32, edge: 1920, pixels: 1920 * 1080 };
  const mobileProfile = { shadow: 1024, texels: 18, edge: 1280, pixels: 960 * 720 };
  let renderer,
    valley,
    lowEnd,
    unavailable = false;
  function setActive(active) {
    if (active === api.active) return;
    api.active = active;
    document.getElementById('worldInteract')?.classList.toggle('east-hd2d', active);
  }
  function leave() {
    setActive(false);
    valley?.dispose();
    valley = null;
    if (renderer) {
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      renderer = null;
    }
  }
  const api = {
    active: false,
    get busy() {
      return !!valley;
    },
    leave,
    draw(ctx, t, vw, vh, dt) {
      if (unavailable) return false;
      if (renderer && lowEnd !== PERF_CONFIG.lowEnd) leave();
      if (!renderer) {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
        if (!gl) {
          unavailable = true;
          return false;
        }
        canvas.addEventListener('webglcontextlost', () => {
          if (renderer?.domElement !== canvas) return;
          unavailable = true;
          leave();
        });
        renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: false });
        lowEnd = PERF_CONFIG.lowEnd;
        const profile = lowEnd || renderer.capabilities.maxTextureSize < 4096 ? mobileProfile : maxProfile;
        valley = createValley(THREE, renderer, profile);
      }
      setActive(valley.draw(ctx, t, vw, vh, dt));
      return api.active;
    },
    pick(u, v) {
      return valley.pick(u, v);
    },
    outline(ctx, mx, my) {
      valley.outline(ctx, mx, my);
    }
  };
  window.EastHD2D = api;
})();
