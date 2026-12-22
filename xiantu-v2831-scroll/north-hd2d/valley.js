import { paper, fill, dot, stroke, wash } from './paints.js';

// A single snowfield follows the original road network. Rock outcrops and the
// border beyond the playable rectangle are scenery, never new movement rules.
export function valley({
  layout,
  rooms,
  width,
  depth,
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
  textureSize
}) {
  const { PI, abs, min, max, sin, cos, hypot } = Math;
  const tau = 2 * PI,
    white = 0xffffff;
  const span = width + 22,
    extent = depth + 24;
  const size = min(textureSize, 3072);
  const c = paper(size, Math.floor((size * extent) / span));
  c.scale(size / span, c.canvas.height / extent);
  c.translate(span / 2, extent / 2);
  c.fillStyle = '#deedfa';
  c.fillRect(-span / 2, -extent / 2, span, extent);
  for (let i = 0; i < 3200; i++) {
    wash(
      c,
      random(-span / 2, span / 2),
      random(-extent / 2, extent / 2),
      random(0.5, 6.2),
      random(0.3, 3.2),
      pick(['#7399c55d', '#fffdfaab', '#92b6d038'])
    );
  }
  const roads = layout.roads.map(point),
    edges = [];
  const tile = paper(256);
  fill(tile, '#6f829b');
  for (let i = 0; i < 8; i++)
    for (let j = -1; j < 4; j++) {
      const u = 64 * j + (i % 2) * 32,
        v = i * 32;
      tile.beginPath();
      tile.roundRect(u + 1, v + 1, 62, 30, 3);
      tile.fillStyle = pick(['#a6bece', '#b2c7d5', '#bdcedc', '#92a9c0', '#afbece']);
      tile.fill();
      stroke(tile, '#e2efffbc', 1.6, [
        [u + 2, v + 24],
        [u + 2, v + 4],
        [u + 7, v + 2],
        [u + 60, v + 2]
      ]);
      for (let k = 0; k < 28; k++)
        dot(tile, u + random(0, 64), v + random(0, 32), random(0.5, 6), random(0.5, 4), '#324b6212');
    }
  const pattern = c.createPattern(tile.canvas, 'repeat');
  pattern.setTransform(new DOMMatrix().scale(0.016));
  // Nodes 85–108 are navigation shortcuts from a doorway to a junction.
  // Pave their perpendicular approaches to the nearest street instead.
  const streetNodes = 85;
  for (const [a, b] of layout.links) {
    if (a >= streetNodes || b >= streetNodes) continue;
    edges.push([roads[a], roads[b]]);
  }
  for (const { x, z } of rooms) {
    let best = null,
      nearest = 4.3;
    for (const [u, v] of edges) {
      const t = clampLine(x, z, u, v);
      const q = [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])];
      const dist = hypot(q[0] - x, q[1] - z);
      if (dist < nearest) {
        nearest = dist;
        best = q;
      }
    }
    if (best) edges.push([[x, z - 0.45], best]);
  }
  function clampLine(x, z, [a, b], [u, v]) {
    return min(1, max(0, ((x - a) * (u - a) + (z - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2 || 1)));
  }
  function nearPath(x, z, r) {
    return edges.some(([a, b]) => {
      const t = clampLine(x, z, a, b);
      return hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1])) < r;
    });
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [width, color] of [
    [3.79, '#829cba80'],
    [3.57, '#fafcff'],
    [3.28, '#637c99'],
    [3.13, pattern]
  ]) {
    c.beginPath();
    for (const [a, b] of edges) {
      c.moveTo(...a);
      c.lineTo(...b);
    }
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  for (const { x, z } of rooms) {
    dot(c, x, z, 1.79, 1.79, '#d9e1ef');
    dot(c, x, z, 1.62, 1.62, pattern);
    wash(c, x, z - 3.12, 5.33, 2.7, '#112341b3');
    wash(c, x, z - 1, 2.71, 1.97, '#ffbe6239');
  }
  for (let i = 0; i < 7600; i++) {
    const x = random(-width / 2, width / 2),
      z = random(-depth / 2, depth / 2);
    dot(c, x, z, random(0.035, 0.22), random(0.02, 0.16), '#f8fbff55');
    if (i % 9 === 0) wash(c, x, z, random(0.27, 1.24), random(0.19, 0.84), '#fbfdff84');
  }
  function rock(x, z, r, h, tone = 0x7089a5) {
    const n = h > 3 ? 9 : 6,
      a = random(0, tau),
      lean = random(-0.31, 0.31);
    const base = terrace(x, z) - 0.06;
    let ring;
    for (const [level, size] of [
      [-0.25, 1],
      [0.52, 0.9],
      [0.72, 0.73],
      [0.91, 0.53],
      [1, 0.18],
      [1.015, 0]
    ]) {
      const next = [];
      for (let i = 0; i < n; i++) {
        const t = a + (i * tau) / n,
          k = size * r * random(0.83, 1.13);
        next.push([
          x + sin(t) * k + lean * r * level,
          base + h * level * (size ? random(0.93, 1.035) : 1),
          z + 0.86 * cos(t) * k
        ]);
      }
      if (ring)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const snow = level >= 0.91 || (level === 0.72 && i % 3 === 0);
          quad(
            snow ? plain : cliff,
            snow ? pick([0xeaf5ff, 0xd0e2f4, 0xfaffff]) : tone,
            ring[i],
            ring[j],
            next[j],
            next[i],
            0.7,
            1
          );
        }
      ring = next;
    }
    if (h > 1) wash(c, x, z, 2 * r, 1.8 * r, '#17365898');
  }
  function plant(mat, x, z, h, w) {
    const y = terrace(x, z) - 0.06;
    quad(
      mat,
      white,
      [x - w / 2, y, z],
      [x + w / 2, y, z],
      [x + w / 2, y + h, z - h * 0.22],
      [x - w / 2, y + h, z - h * 0.22]
    );
    if (h > 1.25) wash(c, x, z, w * 0.45, w * 0.25, '#1b45659c');
  }
  function tree(x, z, h, kind = pick([0, 1, 0, 1, 2])) {
    plant(trees[kind], x, z, h, h * random(0.66, 0.97));
  }
  for (const [u, v, r] of layout.rocks) {
    const [x, z] = point([u, v]);
    if (r < 14) continue;
    if (abs(z - bz) < 4.33 && x < bx + 5 && x > bx - 18) continue;
    const size = (r * width) / layout.width;
    rock(x, z, size, size * 1.54);
    tree(x - 0.44 * size, z - 0.52 * size, random(3.15, 5.1));
  }
  // Distant glaciated ridges, closer torn silhouettes and a line of dwarf pines.
  for (let i = 0; i < 78; i++) {
    const x = random(-width * 0.88, width * 0.88),
      z = -depth / 2 - random(4, 23);
    const h = random(5.3, 19.8);
    rock(x, z, random(3.4, 6.8), h, 0x7893b7);
  }
  for (const s of [-1, 1]) {
    for (let z = -depth * 0.57; z < depth * 0.64; z += 1.47) {
      const x = s * (width / 2 + random(1, 6));
      rock(x, z, random(1.6, 4.1), random(3.4, 10));
      tree(x - s * 1.6, z, random(3.1, 6.4), 0);
    }
    for (let x = -width * 0.61; x < width * 0.61; x += 2.73) {
      const z = s * (depth / 2 + random(1.4, 5.4));
      if (s > 0 && abs(x - axis) < 6.5) continue;
      rock(x, z, random(1.44, 4.55), random(1.6, s < 0 ? 6.3 : 2.4));
      tree(x, z, random(2.45, s < 0 ? 6.64 : 3.43));
    }
  }
  // The smaller hall clusters leave the western ravine unbuilt.
  for (let i = 0; i < 105; i++) {
    const x = random(-width * 0.5, -width * 0.167),
      z = random(-depth * 0.5, depth * 0.47);
    if (nearPath(x, z, 2.28) || rooms.some((q) => hypot(q.x - x, q.z - z - 2.35) < 4.66)) continue;
    if (x < bx + 5 && x > bx - 18 && abs(z - bz) < 8.2) continue;
    if (i % 2 === 0) rock(x, z, random(0.72, 2.2), random(0.8, 3.35));
    tree(x, z, random(2.4, 6.8));
  }
  for (const { x, z, id } of rooms) {
    if (id === 'sect' || id === 'lx_stone_steps' || id === 'lx_spirit_spring' || id === 'lx_cliff_bridge')
      continue;
    for (const s of [-1, 1]) {
      const u = x + s * random(4.18, 4.87),
        v = z - random(1.3, 3.46);
      if (nearPath(u, v, 1.48)) continue;
      tree(u, v, random(2.87, 5.34));
      rock(u + 0.29, v + 0.2, random(0.47, 0.91), random(0.54, 0.95));
    }
  }
  for (let i = 0; i < 860; i++) {
    const x = random(-width * 0.5, width * 0.5),
      z = random(-depth * 0.5, depth * 0.5);
    if (nearPath(x, z, 1.73) || abs(x - axis) < 4) continue;
    if (i % 4 === 0) rock(x, z, random(0.13, 0.56), random(0.18, 0.67));
    else plant(flower, x, z, random(0.28, 0.78), random(0.62, 1.16));
  }
  // Guide lights and carved paving on the approach to the sect.
  for (const side of [-1, 1]) {
    for (const [z, kind] of [
      [0.29, 2],
      [4.4, 0],
      [8.2, 1],
      [12.6, 2],
      [17, 0],
      [22.3, 0],
      [28.8, 2]
    ]) {
      const x = axis + side * random(4.1, 5.3);
      tree(x, z, random(3.16, 4.64), kind);
      rock(x, z + 0.47, 0.72, 0.63);
      for (let i = 0; i < 5; i++)
        plant(flower, x + random(-0.6, 0.8), z + random(0.58, 1.25), random(0.38, 0.67), 0.78);
    }
    for (const z of [-1.82, 9.4, 21.29, 25.29]) {
      const x = axis + side * 3.35,
        y = terrace(x, z);
      lightStone(x, z, y);
      wash(c, x, z, 1.61, 1.52, '#ffbc54a8');
    }
  }
  for (const [x, z] of [
    point([470, 957]),
    point([800, 790]),
    point([800, 667]),
    point([319, 470]),
    point([800, 497])
  ]) {
    const r = 1.68,
      y = terrace(x, z) + 0.06;
    quad(seal, white, [x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r]);
  }
  const spring = rooms.find((r) => r.id === 'lx_spirit_spring');
  // Turquoise mineral basins, half frozen runnel under the bridge, white rime.
  const pool = water.clone();
  pool.userData.site = spring.id;
  // Short curved falls break into foam at the two rock shelves.
  const ice = paper(256);
  const flow = ice.createLinearGradient(0, 0, 0, 256);
  for (const [t, color] of [
    [0, '#f6fdff'],
    [0.15, '#97d6ea'],
    [0.67, '#4094b8'],
    [1, '#e3ffff']
  ])
    flow.addColorStop(t, color);
  fill(ice, flow);
  for (let i = 0; i < 205; i++) {
    const u = random(0, 256),
      v = random(-98, 225);
    stroke(ice, pick(['#ffffffaa', '#e6faff6e', '#1b799646']), random(0.72, 3.1), [
      [u, v],
      [u + random(-1.5, 1.5), v + random(38, 192)]
    ]);
    dot(ice, u, random(224, 256), random(2, 16), random(3, 12), '#f0ffff67');
  }
  const spill = material(ice, false);
  function waterfall(x, z, h, i) {
    const top = h + sin(i * 2.87) * 0.06;
    const lip = z + 0.085 * cos(i * 3.42);
    const edge = (u, t) => [x + u * (0.217 + 0.06 * t * t), top * (1 - t * t) + 0.074, lip + 0.66 * t];
    for (let j = 0; j < 5; j++) {
      const a = j / 5,
        b = a + 0.2,
        u = i / 9;
      quad(spill, white, edge(-1, b), edge(1, b), edge(1, a), edge(-1, a), 1, 1, [
        [u, 1 - b],
        [u + 0.12, 1 - b],
        [u + 0.12, 1 - a],
        [u, 1 - a]
      ]);
    }
    for (let j = 0; j < 6; j++) {
      const u = x + random(-0.33, 0.33),
        v = lip + random(0.62, 1.02),
        r = random(0.014, 0.088);
      const y = 0.089 + random(0, 0.19);
      quad(plain, 0xe0ffff, [u - r, y, v], [u, y - r, v], [u + r, y, v], [u, y + r, v]);
    }
    if (i % 3 === 0) glow([x, 0.3, lip + 0.68, 1.43, 0x8deeff]);
  }
  function basin(x, z, a, b, surface) {
    function edge(i, r) {
      const t = (i * tau) / 40;
      return [x + a * cos(t) * r, 0.038, z + b * sin(t) * r];
    }
    for (let i = 0; i < 40; i++) {
      const u = edge(i, 1),
        v = edge(i + 1, 1);
      const uv = (p) => [0.5 + (p[0] - x) / (2 * a), 0.5 - (p[2] - z) / (2 * b)];
      quad(surface, white, [x, 0.038, z], u, v, [x, 0.038, z], 1, 1, [[0.5, 0.5], uv(u), uv(v), [0.5, 0.5]]);
      if (i % 2 === 0 && abs(u[0] - bx) > 1.13) rock(u[0], u[2], random(0.24, 0.7), random(0.27, 0.8));
    }
  }
  basin(spring.x + 0.48, spring.z - 2.59, 4.15, 2.33, pool);
  for (const s of [-1, 1]) tree(spring.x + 4.34 * s, spring.z - 3.54, 4.32, s < 0 ? 0 : 2);
  for (let i = 0; i < 9; i++) {
    const x = spring.x + 0.84 + i * 0.37,
      z = spring.z - 4.54;
    rock(x, z - 0.5, 0.91, 2 + sin(i * 0.32));
    waterfall(x, z + 0.1, 1.68 + sin(i * 0.32), i);
  }
  for (let i = 0; i < 4; i++) {
    const x = spring.x + random(-2.5, 2.2),
      z = spring.z - 2.14 + random(-0.92, 0.8);
    glow([x, 0.48, z, 2.45, 0x43c6df]);
  }
  basin(bx, bz, 3.9, 4.52, water);
  for (let i = 0; i < 14; i++) {
    const x = bx - 2.5 + i * 0.36,
      z = bz - 4.43;
    const h = 1.55 + 0.38 * cos(i * 0.5);
    rock(x, z - 0.43, 0.81, h + 0.18);
    waterfall(x, z + 0.14, h, i);
    rock(x, z + 0.5, 0.26, 0.32);
  }
  // Fit terrain quads to the stair slope rather than bending flat screen pixels.
  const ground = material(c);
  ground.userData.noShadow = true;
  const vert = (x, z) => [x, terrace(x, z), z];
  const gridX = 110,
    gridZ = 106;
  for (let i = 0; i < gridX; i++)
    for (let j = 0; j < gridZ; j++) {
      const x = (i / gridX - 0.5) * span,
        z = (j / gridZ - 0.5) * extent;
      const u = x + span / gridX,
        v = z + extent / gridZ;
      const uv = (a, b) => [a / gridX, 1 - b / gridZ];
      quad(ground, white, vert(x, v), vert(u, v), vert(u, z), vert(x, z), 1, 1, [
        uv(i, j + 1),
        uv(i + 1, j + 1),
        uv(i + 1, j),
        uv(i, j)
      ]);
    }
}
