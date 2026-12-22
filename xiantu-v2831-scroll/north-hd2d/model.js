// The snow pass uses the same Three r128 conventions as games/hd2d-south.
// Keep the reference standalone. Only the northern region imports this module.
import { paper, wash, paints } from './paints.js';
import { valley } from './valley.js';

export function buildNorth(THREE, renderer, scene, layout, pois, width, height, sightline) {
  const { sin, cos, PI, abs, max, min, floor } = Math;
  const tau = PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (n, lo, hi) => max(lo, min(hi, n));
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  let seed = 107044;
  function random(minimum = 0, maximum = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return mix(minimum, maximum, seed / 4294967296);
  }
  const pick = (list) => list[floor(random(0, list.length))];

  const unit = 25;
  const worldX = (x) => (x - width / 2) / unit,
    worldZ = (y) => (y - height / 2) / unit;
  const sx = width / layout.width,
    sy = height / layout.height;
  const point = ([x, y]) => [worldX(x * sx), worldZ(y * sy)];
  const rooms = Object.entries(layout.rooms).map(([id, room]) => {
    const [x, z] = point(room.door);
    const [left, top, right, bottom] = room.bounds;
    const body = layout.bodies.find(
      ([l, t, r, b]) =>
        (l + r) / 2 >= left && (l + r) / 2 <= right && (t + b) / 2 >= top && (t + b) / 2 <= bottom
    );
    return {
      id,
      x,
      z,
      name: pois.find((p) => p.id === id).name,
      body: body && [...point(body), ...point(body.slice(2))]
    };
  });
  const axis = rooms.find((r) => r.id === 'sect').x;
  const bridge = rooms.find((r) => r.id === 'lx_cliff_bridge');
  const bx = bridge.x - 1.9,
    bz = bridge.z - 2.1;
  const stairs = [
    [worldZ(848), worldZ(1068), 2.1],
    [worldZ(1120), worldZ(1368), 1.55]
  ];
  function terrace(x, z) {
    const outside = clamp((8 - abs(x - axis)) / 4, 0, 1) * clamp((z - worldZ(559)) / 4, 0, 1);
    let y = 0;
    for (const [top, bottom, rise] of stairs) y += clamp((bottom - z) / (bottom - top), 0, 1) * rise;
    return y * outside;
  }
  function floorAt(x, z) {
    const deck = 1 - ((x - bx) / 5) ** 2;
    const ramp = clamp((2.1 - abs(z - bz)) / 0.92, 0, 1);
    return terrace(x, z) + max(0, deck) * ramp * 1.15;
  }
  const batches = new Map(),
    pickable = [],
    groups = new Map();
  let site = '',
    base = 0;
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

  function texture(c) {
    const tex = new THREE.CanvasTexture(c.canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = min(2, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  const {
    plain,
    flat,
    tiles,
    wood,
    bricks,
    cliff,
    lime,
    windowPane,
    plaque,
    trees,
    flower,
    water,
    seal,
    portal
  } = paints({ material, random, pick });

  // Batch contiguous faces by material and landmark. Rays resolve the actual
  // eaves, posts and steps back to a game POI, never a 2D panorama rectangle.
  function batch(mat, p) {
    const block = site || floor(p[0] / 14) + ',' + floor(p[2] / 14);
    const key = mat.id + ':' + block;
    if (!batches.has(key)) batches.set(key, { mat, site, position: [], uv: [], color: [], indices: [] });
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
    const n = g.position.length / 3;
    for (const p of [a, b, c, d]) g.position.push(p[0], p[1] + base, p[2]);
    g.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    for (let i = 0; i < 4; i++) {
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
      geometry.setIndex(g.indices);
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
      if (g.site || g.mat.userData.site) {
        mesh.userData.site = g.site || g.mat.userData.site;
        geometry.computeBoundingBox();
        pickable.push(mesh);
      }
      if (g.site) {
        if (!groups.has(g.site)) groups.set(g.site, { box: new THREE.Box3(), meshes: [] });
        const group = groups.get(g.site);
        group.box.union(geometry.boundingBox);
        group.meshes.push(mesh);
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
    slate = 0x23344b;
  const glowCenters = [];
  function glow([x, y, ...rest]) {
    glowCenters.push([x, y + base, ...rest, site]);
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
      0xff4823,
      flat,
      10
    );
    for (const t of [0, 2.4]) post(x, y + (t - 0.14) * r, z, r * 0.72, r * 0.28, 0x713425, plain);
    for (const t of [0.36, 1.95]) post(x, y + t * r, z, r * 0.96, r * 0.07, brass, flat);
    post(x, y - 1.08 * r, z, r * 0.13, r, red, plain, 5);
    post(x, y - 1.18 * r, z, r * 0.21, 0.16 * r, brass, flat);
    glow([x, y + 1.1 * r, z + 0.12, size * 2.04, 0xff6818]);
  }
  function lightStone(x, z, y = 0, small = false) {
    const h = small ? 0.48 : 0.95;
    box(x, y, z, 0.59, 0.15, 0.59, 0x788aa1);
    box(x, y + 0.15, z, 0.31, h, 0.31, 0xe5f3ff, bricks);
    box(x, y + h, z, 0.59, 0.14, 0.59, 0x566579);
    box(x, y + h + 0.14, z, 0.4, 0.45, 0.4, 0xffcf72, flat);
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
    glow([x, y + h + 0.34, z + 0.17, 2.2, 0xffab43]);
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
    const mat = new THREE.MeshBasicMaterial({
      map: soft,
      transparent: true,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    // Additive light must fade to black rather than accumulating the fog colour.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        'gl_FragColor.a *= 1.0-smoothstep(22.0,39.0,fogDepth);'
      );
    };
    scene.add(new THREE.Mesh(g, mat));
    return g;
  }

  // Dark carved bargeboards, snow-capped hips and bells. The curves and
  // joinery are adapted from the southern pavilions.
  function roof(x, y, z, w, d, height, shade = white) {
    const ridge = max(0.04, w / 2 - d * 0.39);
    const lift = min(0.95, d * 0.132);
    const rows = 5;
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
      const count = front ? 12 : 6;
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
      trim(edge, 0.118, 0x1f344c);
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
      if (face === 1) {
        // The hanging tips catch the light just below the fascia.
        for (let i = 0; i < w * 2; i++) {
          const [px, py, pz] = point(random(-0.95, 0.95), 1, face);
          lathe(
            px,
            py - 0.22,
            pz,
            [
              [0, 0.046],
              [-random(0.09, 0.38), 0.006]
            ],
            0xc1e2fb,
            plain,
            4
          );
        }
      }
      if (front) {
        for (const u of [-1, 1]) {
          const hip = Array.from({ length: rows + 1 }, (_, i) => point(u, i / rows, face));
          const [a, b, c] = hip[rows];
          hip.push([a + 0.19 * u, b + 0.27, c + 0.17 * face], [a + 0.24 * u, b + 0.5, c + 0.22 * face]);
          trim(hip, 0.113, 0x243b57, plain, 8);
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
    trim(crest, 0.155, 0x152942);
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
        0x314963
      );
      post(a, b + 0.18, c, 0.09, 0.21, brass, plain);
    }
  }
  function steps(x, z, w) {
    for (let i = 0; i < 3; i++) box(x, 0.01, z + 0.81 - 0.32 * i, w, 0.16 * (i + 1), 0.35, 0xe1f2ff, bricks);
    for (const dx of [-1, 1]) {
      beam([x + (dx * w) / 2, 0.19, z + 0.99], [x + (dx * w) / 2, 0.58, z], 0.13, 0xa3c1db, plain, 6);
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
    const col = upper ? 0xa33220 : 0x712f29;

    box(x, 0, z, w + 0.6, 0.49, d + 1.26, white, bricks);
    box(x, 0.49, z, w + 0.72, 0.1, d + 1.34, 0xb4b09f);
    steps(x, front + 0.65, w * 0.45);
    function storey(y, top, span, depth, door) {
      const face = z + depth / 2;
      box(x, y, z, span, top - y, depth, upper ? 0xf7d9ab : 0xfff1d2, lime);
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
          glow([mid, y + 1.45, face + 0.16, 2.45, 0x87481a]);
          box(mid, y + 0.7, face + 0.047, span / bays - 0.13, 0.085, 0.18, col);
        }
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          box(x + (s * span) / 2, y, z + depth * (i / 3 - 0.5), 0.14, top - y, 0.125, col);
        }
        lantern(x + s * span * 0.398, top - 1.2, face + 0.72, 0.98);
      }
      box(x, top - 0.42, face + 0.62, span + 0.76, 0.31, 0.29, col);
      box(x, top - 0.39, face + 0.62, span + 0.78, 0.045, 0.31, brass);
    }
    storey(0.59, h, w, d, true);
    if (upper) {
      roof(x, h, z, w + 2.36, d + 2.35, 1.52, 0xddeaff);
      const balcony = h + 1.37;
      box(x, h, z, w - 1.42, 1.41, d - 1.46, 0x6b3026);
      box(x, balcony - 0.13, z, w + 0.02, 0.2, d + 0.83, 0x923e28);
      railing(x, balcony, z + d / 2 + 0.34, w);
      storey(balcony, balcony + 2.77, w - 1.16, d - 1.11, false);
      roof(x, balcony + 2.77, z, w + 1.42, d + 1.74, 2.05, 0xf1faff);
    } else roof(x, h, z, w + 2.16, d + 2.58, min(2.37, w * 0.31));
    if (name) {
      if (site !== 'lx_main_hall') {
        box(x, h - 1.13, front + 1.12, 2.74, 0.78, 0.16, 0x572d23);
        sign(x, h - 1.09, front + 1.21, 2.62, 0.7, plaque(name));
      }
      for (const s of [-1, 1]) {
        box(x + s * w * 0.634, 0, front + 1.12, 0.1, 3.62, 0.095, pine);
        box(x + s * w * 0.634, 3.4, front + 1.12, 1.04, 0.095, 0.16, brass);
        sign(x + s * w * 0.634, 1.24, front + 1.183, 0.85, 2.17, plaque(upper ? '凌霄' : '凝霜', true));
      }
    }
  }

  // Model-specific accents. All dimensions here are in local scene units.
  function ring(x, y, z, radius, tube, color, tilt = 0, angle = 0) {
    const points = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i * tau) / 32;
      const u = cos(a) * radius,
        v = sin(a) * radius;
      points.push([
        x + u * cos(angle) - v * sin(angle) * cos(tilt),
        y + v * sin(tilt),
        z + u * sin(angle) + v * cos(angle) * cos(tilt)
      ]);
    }
    trim(points, tube, color, plain, 5);
  }
  function medallion(x, z, r, y = 0.03) {
    quad(seal, white, [x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r]);
  }
  function portalArch(x, z, name, frozen) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const h = (frozen ? 4.7 : 3.35) - i * 0.54;
        const xx = x + s * (2.02 + i * 0.41);
        lathe(
          xx,
          0,
          z - 0.3 - i * 0.4,
          [
            [0, 0.69],
            [h * 0.72, 0.44],
            [h, 0.01]
          ],
          i % 2 ? 0x8ce9ed : 0x58b1d1,
          plain,
          6
        );
      }
      post(x + s * 1.85, 0, z, 0.34, 2.6, slate, plain);
      lightStone(x + s * 2.1, z + 1.2);
    }
    ring(x, 1.98, z, 1.97, 0.24, slate, PI / 2);
    ring(x, 1.98, z + 0.18, 1.93, 0.088, brass, PI / 2);
    sign(x, 0.22, z, 3.6, 3.6, portal);
    glow([x, 2, z + 0.4, 5.7, 0x49d6ff]);
    medallion(x, z + 1.2, 1.7);
    sign(x, 3.66, z + 0.34, 2.8, 0.72, plaque(name));
  }
  function gate(x, z, name, grand = false) {
    const w = grand ? 7.1 : 4.5;
    function arch(dx, y, span) {
      for (const s of [-1, 1]) {
        const xx = x + dx + (s * span) / 2;
        box(xx, 0, z, 0.83, 0.45, 0.85, 0xdceaff, bricks);
        post(xx, 0.4, z, 0.22, y - 0.4, red, wood);
        for (const v of [0.48, 0.76, y - 0.77]) post(xx, v, z, 0.25, 0.1, brass, plain);
        brackets(xx, y, z);
        lantern(xx - s * 0.49, y - 1.35, z + 0.45);
        lightStone(xx + s * 0.42, z + 1.05);
      }
      box(x + dx, y - 0.6, z, span + 0.83, 0.55, 0.58, 0x773328);
      box(x + dx, y - 0.5, z + 0.3, span + 0.9, 0.09, 0.06, brass);
      roof(x + dx, y, z, span + 2.35, 3.12, 1.56);
    }
    const h = grand ? 4.86 : 3.9;
    arch(0, h, w);
    if (grand) for (const s of [-1, 1]) arch(s * 5.14, 3.05, 2.24);
    sign(x, h - 1.2, z + 1.35, 3.14, 0.94, plaque(name));
    if (site === 'travel_gate') {
      ring(x, 1.85, z - 0.33, 1.76, 0.073, brass, PI / 2);
      sign(x, 0.14, z - 0.4, 3.45, 3.45, portal);
      glow([x, 1.77, z, 4.85, 0x55e0ff]);
    }
    medallion(x, z + 1.77, 1.56);
  }
  function terraceCourt(x, z, core) {
    const r = 3.55;
    lathe(
      x,
      0,
      z,
      [
        [0, r + 0.12],
        [0.25, r],
        [0.26, 0]
      ],
      0xb9d5e9,
      bricks,
      32
    );
    medallion(x, z, 3.38, 0.28);
    for (let i = 0; i < 11; i++) {
      const at = (a) => [x + r * sin(a), z + r * cos(a)],
        a = ((i + 1) * PI) / 6;
      const [xx, zz] = at(a);
      if (i < 10) {
        const [u, v] = at(a + PI / 6);
        for (const y of [0.35, 0.87]) beam([xx, y, zz], [u, y, v], 0.068, core ? slate : red);
      }
      const high = i % 2 === 1,
        h = high ? 2.9 : 1.2;
      box(xx, 0, zz, 0.23, h, 0.24, core ? slate : lacquer);
      box(xx, h, zz, 0.34, 0.086, 0.34, brass);
      if (high && core) {
        lathe(
          xx,
          h,
          zz,
          [
            [0, 0.25],
            [0.42, 0.18],
            [0.69, 0]
          ],
          0x9afaff,
          flat,
          6
        );
        glow([xx, h + 0.3, zz, 1.86, 0x48d9ff]);
      } else if (high) {
        sign(xx, h - 1.9, zz + 0.14, 0.69, 1.82, plaque('凌霄', true));
      }
    }
    if (core) {
      lathe(
        x,
        0.28,
        z,
        [
          [0, 0.84],
          [0.33, 0.65],
          [0.62, 0.02]
        ],
        slate
      );
      lathe(
        x,
        1,
        z,
        [
          [0, 0],
          [0.96, 0.56],
          [2.3, 0]
        ],
        0xb2fcff,
        flat,
        6
      );
      for (let i = 0; i < 3; i++) ring(x, 2.12, z, 1.26, 0.045, brass, PI * 0.31, (i * tau) / 3);
      glow([x, 2, z, 3.92, 0x8bf6ff]);
    }
  }
  function pavilion(x, z, name, small = false) {
    const span = small ? 1.8 : 2.25,
      h = 3.16;
    for (const s of [-1, 1])
      for (const f of [-1, 1]) {
        const xx = x + span * s,
          zz = z + f * 1.22;
        post(xx, 0, zz, 0.15, h, lacquer);
        post(xx, 0.04, zz, 0.24, 0.33, 0xb8d4e9, plain);
        brackets(xx, h, zz);
        if (f === 1) lantern(xx - s * 0.41, h - 0.98, zz + 0.21, 0.88);
      }
    box(x, h - 0.34, z + 1.21, 2 * span + 0.62, 0.39, 0.4, red);
    roof(x, h, z, span * 2 + 1.82, 4.45, 1.9);
    sign(x, h - 1.1, z + 2.1, 2.33, 0.76, plaque(name));
    medallion(x, z, 1.85);
  }
  function buildBridge(name) {
    for (let i = 0; i < 20; i++) {
      const a = bx - 5 + i * 0.5,
        b = a + 0.5,
        ya = floorAt(a, bz) + 0.03,
        yb = floorAt(b, bz) + 0.03;
      quad(
        bricks,
        0xfffcf6,
        [a, ya, bz + 1.29],
        [b, yb, bz + 1.29],
        [b, yb, bz - 1.29],
        [a, ya, bz - 1.29],
        0.24,
        1.05
      );
      for (const s of [-1, 1]) {
        const z = bz + 1.24 * s;
        quad(bricks, 0xc8e2ff, [a, 0, z], [b, 0, z], [b, yb, z], [a, ya, z]);
        beam([a, ya + 0.85, z], [b, yb + 0.85, z], 0.1, 0xb0c8de);
        beam([a, ya + 0.97, z], [b, yb + 0.97, z], 0.057, white);
        if (i % 2 === 0) {
          box(a, ya, z, 0.24, 1.14, 0.24, 0x7795b8);
          post(a, ya + 1.12, z, 0.18, 0.16, brass, plain);
          if (i === 2 || i === 18) lantern(a, ya + 1.31, z);
        }
      }
    }
    sign(bx, 0.57, bz + 1.34, 2.26, 0.61, plaque(name));
  }
  function stairway(index) {
    const [start, end, rise] = stairs[index],
      w = index === 0 ? 4.62 : 3.9;
    const level = terrace(axis, end);
    for (let i = 0; i < 16; i++) {
      const z = mix(end, start, (i + 0.5) / 16),
        y = level + (rise * (i + 1)) / 16;
      box(axis, y - 0.24, z, w, 0.27, (end - start) / 16 + 0.016, 0xe3efff, bricks);
      for (const s of [-1, 1]) {
        const x = axis + s * (w / 2 + 0.11);
        box(x, y - 0.21, z, 0.49, 0.57, (end - start) / 16 + 0.03, 0x94b3c7);
        if (i % 5 === 0) lightStone(x, z, y + 0.32, true);
      }
    }
    for (const s of [-1, 1]) {
      const x = axis + s * (w / 2 + 0.11);
      beam([x, level + 0.59, end], [x, level + 0.59 + rise, start], 0.24, 0xd4ebfb, plain, 8);
    }
  }
  function herbBeds(x, z) {
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const xx = x + s * 2.14,
          zz = z - i * 1.26;
        box(xx, 0, zz, 2.91, 0.39, 1.16, 0xaba198, bricks);
        box(xx, 0.4, zz, 2.73, 0.07, 1, 0x523733);
        for (let j = 0; j < 6; j++)
          sign(xx + j * 0.43 - 1.1, 0.44, zz, 0.8, random(0.58, 0.84), flower, i === 1 ? 0xffadca : white);
      }
    pavilion(x, z - 4.87, '外门药圃', true);
  }
  function furnace(x, z) {
    lathe(
      x,
      0,
      z,
      [
        [0, 0.75],
        [0.39, 0.48],
        [0.88, 0.81],
        [1.4, 0.63],
        [1.62, 0.71],
        [1.63, 0]
      ],
      0x4b515e,
      plain,
      12
    );
    for (const h of [0.64, 1.31, 1.6]) post(x, h, z, h < 1.5 ? 0.76 : 0.82, 0.083, brass, plain, 14);
    lathe(
      x,
      1.67,
      z,
      [
        [0, 0.57],
        [0.44, 0.33],
        [1, 0.02]
      ],
      0xffac4d,
      flat
    );
    glow([x, 1.94, z, 4.2, 0xff6211]);
  }

  for (const room of rooms) {
    const { id, name, body, x, z } = room;
    site = id;
    const cx = body ? (body[0] + body[2]) / 2 : x,
      cz = body ? (body[1] + body[3]) / 2 : z - 3.4;
    base = terrace(cx, cz);
    switch (id) {
      case 'sect':
      case 'lx_stone_steps':
        base = 0;
        stairway(id === 'sect' ? 0 : 1);
        break;
      case 'lx_gate':
      case 'travel_gate':
      case 'lx_back_forest':
      case 'lx_defense_wall':
        gate(x, z - (id === 'lx_gate' ? 1.58 : 2.82), name, id === 'lx_gate');
        break;
      case 'lx_arena':
      case 'lx_inner_arena':
      case 'lx_array_core':
        terraceCourt(x, z - 4.41, id === 'lx_array_core');
        break;
      case 'lx_ancestor_cave':
      case 'lx_mini_secret_realm':
      case 'lx_secret_realm_gate':
        portalArch(x, z - 2.75, name, id === 'lx_ancestor_cave');
        break;
      case 'lx_spirit_spring':
        pavilion(x - 2.51, z - 4.48, name, true);
        break;
      case 'lx_cliff_bridge':
        buildBridge(name);
        break;
      case 'lx_herb_garden':
        herbBeds(x, z - 1.36);
        break;
      case 'lx_insight_platform':
        pavilion(x, cz, name);
        break;
      case 'lx_night_corridor':
        pavilion(cx, cz, name, false);
        for (const s of [-1, 1]) railing(cx + 3.5 * s, 0, cz + 1.15, 2.4);
        break;
      case 'factions':
        for (const i of [-1, 0, 1]) {
          const h = i ? 2.82 : 4.31;
          const xx = cx + i * 1.66;
          box(xx, 0, cz, 1.54, h, 0.99, 0x537190, bricks);
          box(xx, h, cz, 1.68, 0.13, 1.09, white);
          sign(
            xx,
            0.51,
            cz + 0.51,
            0.94,
            h - 0.71,
            plaque(i < 0 ? '人界' : i > 0 ? '魔域' : '三界势力碑', true)
          );
        }
        medallion(x, cz + 1.7, 1.51);
        break;
      case 'lx_border_towers':
        box(cx, 0, cz, 2.63, 3.45, 2.48, white, bricks);
        base += 3.39;
        pavilion(cx, cz, name, true);
        break;
      default: {
        const grand = id === 'lx_main_hall',
          upper = grand || id === 'lx_library' || id === 'lx_forbidden_library' || id === 'lx_dormitory';
        const w = clamp(body[2] - body[0] - 0.54, 4.2, 10),
          d = clamp(body[3] - body[1], 1.91, 3.25);
        hall(cx, cz, w, d, name, upper);
        if (grand) {
          roof(cx, 3.61, cz + 1.72, 5.73, 3.85, 1.62);
          sign(cx, 2.45, cz + 3.54, 3.08, 0.81, plaque(name));
          for (const s of [-1, 1]) {
            const x = cx + s * 4.41;
            railing(x, 0.4, cz + 1.74, 1.67);
            post(x, 0.46, cz + 1.75, 0.091, 2.87, slate, plain);
            lantern(x, 2.54, cz + 1.75, 1.07);
          }
        }
        if (id === 'lx_night_platform')
          for (let i = 0; i < 3; i++) ring(cx, 5.99, cz, 1.55, 0.068, brass, PI * 0.34, (i * PI) / 3);
        if (['lx_night_yaolu', 'lx_forge_hall', 'lx_alchemy_hall'].includes(id))
          furnace(cx + w * 0.39, cz + d / 2 + 1.84);
        for (const s of [-1, 1]) lightStone(x + s * 1.69, z - 0.15, 0, true);
      }
    }
  }
  base = 0;
  site = '';
  valley({
    layout,
    rooms,
    width: width / unit,
    depth: height / unit,
    point,
    axis,
    bx,
    bz,
    terrace,
    quad,
    material,
    glow,
    lightStone,
    random,
    pick,
    plain,
    cliff,
    trees,
    flower,
    water,
    seal,
    textureSize: renderer.capabilities.maxTextureSize
  });
  finishScenery();
  const glows = addGlows();
  // A foreground building close to the camera can cover the entire player and
  // the next doorway. Cut away its complete silhouette, lights and hit surfaces
  // together. Retain low decks, stairs and the baked shadow at its footprint.
  function frame(x, z) {
    let changed = false;
    for (const [id, { box, meshes }] of groups) {
      const { min: a, max: b } = box;
      const behind = (a.z + b.z) * 0.5 - z;
      const hide =
        behind > 0.25 &&
        behind < 13 &&
        x > a.x - 1.35 &&
        x < b.x + 1.35 &&
        !['sect', 'lx_stone_steps', 'lx_cliff_bridge', 'lx_arena', 'lx_inner_arena'].includes(id);
      if (meshes[0].visible === hide) {
        for (const mesh of meshes) mesh.visible = !hide;
        changed = true;
      }
    }
    if (!changed) return;
    const channel = glows.attributes.color;
    glowCenters.forEach(([, , , , color, id], i) => {
      tint.set(groups.get(id)?.meshes[0].visible === false ? 0 : color);
      for (let j = 0; j < 6; j++) channel.setXYZ(i * 6 + j, tint.r, tint.g, tint.b);
    });
    channel.needsUpdate = true;
  }
  return { pickable, worldX, worldZ, unit, floorAt, frame };
}
