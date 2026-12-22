/* ==================================================================
 * flora.js — the modelled grass, stone and trees of the floating island.
 * Pure geometry plus a little wind; no gameplay, no save data, no assets.
 *
 * Every mesh keeps its original material colour. Chapters 6 and 7 tint the
 * island by those exact colours, so all shading, moss and snow lives in the
 * vertex colours as a ratio of the material colour: season() rewrites the
 * ratios when a chapter changes the palette underneath them.
 * Shapes come from a seeded generator, so every visit sees the same garden.
 * Plain ES5. No external resources.
 * ================================================================== */
(function (window) {
  'use strict';
  var T = window.THREE, TAU = Math.PI * 2, season = '', painted = [], tufts = null, tuftsClear = 0;
  // Material colour and accent (moss, blade tip, stamen / settled snow) per season: '' = levels 1-5, snow = 6, spring = 7.
  var PALETTE = {
    turf: { '': [0xa9dcb2, 0xd9f0a8], snow: [0x637aa8, 0xb9c9e8], spring: [0x82bb94, 0xb4dc8e] },
    soil: { '': [0xe6b8a2, 0x8fce86], snow: [0x586694, 0xa9bbe0], spring: [0x996b83, 0x78a982] },
    rock: { '': [0xc6a0c0, 0x7cc47f], snow: [0x4b5885, 0xa3b5dc], spring: [0x826491, 0x5f9c68] },
    stone: { '': [0xd8cde6, 0x93d48c], snow: [0x8294bc, 0xdbe5f8], spring: [0xd8cde6, 0x7cc07e] },
    bark: { '': [0xa9846f, 0x9dbd8b], snow: [0x524548, 0xb4c4e4], spring: [0xa9846f, 0x8bb27d] },
    tuft: { '': [0x86c993, 0xa9da78], snow: [0x586d98, 0xb7c8e8], spring: [0x588964, 0x9ccb70] },
    leaf0: { '': [0xffc4d8, 0xfff3e4], snow: [0xa4b8dc, 0xecf2fd], spring: [0xff98af, 0xffe9d6] },
    leaf1: { '': [0xffd3e2, 0xfff6ea], snow: [0x98aed4, 0xe6eefc], spring: [0xffc8b4, 0xfff0dc] },
    leaf2: { '': [0xf7b6cf, 0xffeede], snow: [0x8ca3cc, 0xe2ebfa], spring: [0xf691b5, 0xffe2d4] }
  };

  /* ---------- Small maths kit ---------- */
  function random(seed) {
    return function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function cell(x, y, z) { // integer hash, identical on every device
    var h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ h >>> 13, 1103515245);
    return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1;
  }
  function noise(x, y, z) { // value noise, -1..1
    var i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    function row(b, c) { return lerp(cell(i, j + b, k + c), cell(i + 1, j + b, k + c), u); }
    return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w);
  }
  function fbm(x, y, z) { return .62 * noise(x, y, z) + .38 * noise(2.1 * x + 7, 2.1 * y + 3, 2.1 * z + 11); }

  /* ---------- Mesh builder: positions first, then normals, then shade ---------- */
  function Soup() { this.pos = []; this.nor = []; this.tone = []; this.moss = []; this.snow = []; this.idx = []; }
  Soup.prototype = {
    size: function () { return this.moss.length; },
    v: function (x, y, z, nx, ny, nz) {
      this.pos.push(x, y, z); this.nor.push(nx || 0, ny || 0, nz || 0); this.tone.push(1, 1, 1); this.moss.push(0); this.snow.push(0);
      return this.moss.length - 1;
    },
    t: function (a, b, c) { this.idx.push(a, b, c); },
    quad: function (a, b, c, d) { this.idx.push(a, b, c, a, c, d); },
    // A crisp facet with its own corners and one normal.
    facet: function (a, b, c) {
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
      if (l < 1e-9) return;
      x /= l; y /= l; z /= l;
      this.t(this.v(a[0], a[1], a[2], x, y, z), this.v(b[0], b[1], b[2], x, y, z), this.v(c[0], c[1], c[2], x, y, z));
    },
    // Area-weighted smooth normals for the faces added since `tri`.
    round: function (vert, tri) {
      var p = this.pos, n = this.nor, i, k;
      for (i = tri; i < this.idx.length; i += 3) {
        var a = this.idx[i] * 3, b = this.idx[i + 1] * 3, c = this.idx[i + 2] * 3;
        var ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        var x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (k = 0; k < 3; k++) { var o = [a, b, c][k]; n[o] += x; n[o + 1] += y; n[o + 2] += z; }
      }
      for (i = vert * 3; i < n.length; i += 3) { var l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    },
    // fn(x, y, z, nx, ny, nz) returns [tone, moss weight, snow weight]; a tone is a number or an rgb triple.
    shade: function (vert, fn) {
      var p = this.pos, n = this.nor;
      for (var i = vert; i < this.moss.length; i++) {
        var j = i * 3, r = fn(p[j], p[j + 1], p[j + 2], n[j], n[j + 1], n[j + 2]), c = r[0];
        this.set(i, c, r[1], r[2]);
      }
    },
    set: function (i, c, moss, snow) {
      var j = i * 3, rgb = typeof c === 'object';
      this.tone[j] = rgb ? c[0] : c; this.tone[j + 1] = rgb ? c[1] : c; this.tone[j + 2] = rgb ? c[2] : c;
      this.moss[i] = moss || 0; this.snow[i] = snow || 0;
    },
    geometry: function (palette) {
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.tone, 3));
      g.setIndex(this.idx);
      if (palette) {
        var entry = { color: g.attributes.color, palette: PALETTE[palette], tone: this.tone, moss: this.moss, snow: this.snow };
        painted.push(entry); paint(entry);
      }
      return g;
    }
  };
  function paint(e) {
    var pair = e.palette[season], base = new T.Color(pair[0]), accent = new T.Color(pair[1]), out = e.color.array, w = season === 'snow' ? e.snow : e.moss, glow = season === 'snow' ? 1.25 : 1; // snow holds the moonlight
    var r = accent.r / base.r, g = accent.g / base.g, b = accent.b / base.b;
    for (var i = 0; i < w.length; i++) {
      var j = i * 3, k = w[i], t0 = e.tone[j], t1 = e.tone[j + 1], t2 = e.tone[j + 2], lit = (.45 + .55 * (t0 + t1 + t2) / 3) * glow;
      out[j] = lerp(t0, r * lit, k); out[j + 1] = lerp(t1, g * lit, k); out[j + 2] = lerp(t2, b * lit, k);
    }
    e.color.needsUpdate = true;
  }

  /* ---------- Wind: one shared pair of uniforms, bent in the vertex shader ---------- */
  var time = { value: 0 }, wind = { value: 1 };
  try {
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)'), still = function () { wind.value = calm.matches ? 0 : 1; };
    still(); if (calm.addEventListener) calm.addEventListener('change', still);
  } catch (e) { /* no media queries: keep the breeze */ }
  var GUST = 'uniform float uFloraTime; uniform float uFloraWind;\n' +
    'float floraGust(vec2 p){ float a = p.x * .86 + p.y * .5; return uFloraWind * (.35 + .4 * sin(a * 1.3 - uFloraTime * 1.4) + .25 * sin(a * 2.9 + p.y - uFloraTime * 2.6)); }\n';
  var BEND = {
    // Blades bend from a fixed root; the gust is in island space, so every tuft leans the same way.
    grass: '#ifdef USE_INSTANCING\n float fk = floraGust(instanceMatrix[3].xz) * transformed.y * transformed.y;\n' +
      ' transformed += (vec4(.86 * fk, 0., .5 * fk, 0.) * instanceMatrix).xyz / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz) * 1.1;\n#endif\n',
    leaves: ' float fk = floraGust(position.xz) * smoothstep(.9, 2.8, position.y);\n transformed += vec3(.86, 0., .5) * fk * .035' +
      ' + normal * uFloraWind * .009 * sin(uFloraTime * 2.3 + dot(position, vec3(7., 5., 9.)));\n',
    still: ''
  };
  function sway(material, kind) {
    function hook(shader) {
      shader.uniforms.uFloraTime = time; shader.uniforms.uFloraWind = wind;
      shader.vertexShader = GUST + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND[kind])
        // Leaves and blades are sheets: both faces take the light of the clump they belong to.
        .replace('#include <lights_lambert_vertex>', '#include <lights_lambert_vertex>\n#ifdef DOUBLE_SIDED\n vLightBack = vLightFront; vIndirectBack = vIndirectFront;\n#endif\n');
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#undef DOUBLE_SIDED\n#include <normal_fragment_begin>');
    }
    function apply(m) { m.onBeforeCompile = hook; m.customProgramCacheKey = function () { return 'flora-' + kind; }; return m; }
    material.userData.flora = apply; // the films repaint with their own toon materials and carry the breeze across
    return apply(material);
  }
  function tinted(color, extra) {
    var o = { color: color, vertexColors: true };
    for (var k in extra) o[k] = extra[k];
    return new T.MeshLambertMaterial(o);
  }

  /* ---------- Stone ---------- */
  // A boulder is a sphere worn by noise and then split along a few flat planes. Its foot sits under the turf.
  function boulder(s, x, z, sx, sy, sz, seed, detail) {
    var rnd = random(seed * 7919 + 13), planes = [], i, k, from = s.size(), src = new T.IcosahedronGeometry(1, detail).attributes.position, tri = [];
    for (i = 0; i < 9; i++) {
      var a = rnd() * TAU, y = i < 2 ? .75 + .25 * rnd() : rnd() * 1.1 - .35, l = Math.sqrt(1 + y * y);
      planes.push([Math.cos(a) / l, y / l, Math.sin(a) / l, .6 + .26 * rnd()]);
    }
    var yaw = rnd() * TAU, cs = Math.cos(yaw), sn = Math.sin(yaw), lift = .42 * sy;
    for (i = 0; i < src.count; i++) {
      var px = src.getX(i), py = src.getY(i), pz = src.getZ(i), d = 1 + .2 * fbm(1.4 * px + seed, 1.4 * py, 1.4 * pz);
      px *= d; py *= d; pz *= d;
      for (k = 0; k < planes.length; k++) {
        var q = planes[k], over = px * q[0] + py * q[1] + pz * q[2] - q[3];
        if (over > 0) { px -= q[0] * over; py -= q[1] * over; pz -= q[2] * over; }
      }
      px *= sx; pz *= sz;
      tri.push([x + px * cs - pz * sn, py * sy + lift, z + px * sn + pz * cs]);
      if (tri.length === 3) { if (tri[0][1] > -.03 || tri[1][1] > -.03 || tri[2][1] > -.03) s.facet(tri[0], tri[1], tri[2]); tri = []; }
    }
    s.shade(from, function (x, y, z, nx, ny, nz) {
      var h = y / (sy * 1.2), band = .055 * Math.sin(y / sy * 9 + 3 * noise(3 * x, 0, 3 * z)), grain = .05 * cell(Math.round(nx * 40), Math.round(ny * 40), seed);
      var moss = smooth(.35, .8, ny + .5 * noise(4 * x + seed, 4 * y, 4 * z)) * smooth(.05, .45, h) * .85;
      return [(.68 + .34 * smooth(-.05, .55, h)) * (.93 + band + grain + .08 * ny), moss, smooth(.15, .6, ny + .22 * noise(5 * x, 5 * y, 5 * z))];
    });
  }
  // The underside: weathered strata that step in and out, split by buttresses, with moss or snow on the ledges.
  function crag(R, height, seg, rows, seed, top) {
    var s = new Soup(), grid = [], i, j, layers = [];
    for (i = 0; i <= 7; i++) layers.push(cell(i, seed, 5));
    for (j = 0; j <= rows; j++) {
      var v = j / rows, layer = v * 6 + .35, n = Math.floor(layer), f = layer - n, row = [];
      var step = lerp(layers[n], layers[Math.min(7, n + 1)], smooth(.72, 1, f));
      for (i = 0; i < seg; i++) {
        var a = i / seg * TAU, c = Math.cos(a), d = Math.sin(a), spur = noise(2.1 * c + seed, .7 * v, 2.1 * d), chip = noise(5.2 * c, 9 * v + seed, 5.2 * d);
        var r = R * Math.pow(1 - v, .88) * (1 + smooth(0, .12, v) * (.14 * step + .22 * spur + .1 * chip));
        var y = -height * v * (1 + (v < 1 ? .1 * spur * Math.sin(Math.PI * v) : 0)) + (j && j < rows ? .035 * height / rows * chip : 0);
        if (j === rows) r = 0;
        if (!j) r *= .965 + .035 * noise(3.1 * c, seed, 3.1 * d); // the shelf comes and goes under the soil
        r = Math.min(r, R * (1.005 - .16 * v)); // ledges never reach past the turf above them
        row.push([r * c + .07 * R * v * v, top + y, r * d - .05 * R * v * v]);
      }
      grid.push(row);
    }
    for (i = 0; i < seg; i++) { // a shelf closes the top, so the ledge under the soil is solid from above
      var O = grid[0][i], P = grid[0][(i + 1) % seg], Q = [O[0] * .88, top + .02, O[2] * .88], S = [P[0] * .88, top + .02, P[2] * .88];
      s.facet(Q, P, O); s.facet(Q, S, P);
    }
    for (j = 0; j < rows; j++) for (i = 0; i < seg; i++) {
      var A = grid[j][i], B = grid[j][(i + 1) % seg], C = grid[j + 1][(i + 1) % seg], D = grid[j + 1][i];
      if ((i + j) % 2) { s.facet(A, B, C); s.facet(A, C, D); } else { s.facet(A, B, D); s.facet(B, C, D); }
    }
    s.shade(0, function (x, y, z, nx, ny, nz) {
      var v = (top - y) / height, a = Math.atan2(z, x), layer = v * 6 + .35, f = layer - Math.floor(layer);
      var bed = 1 + .11 * cell(Math.floor(layer), seed, 9) - .16 * smooth(.62, .95, f), drip = noise(6 * Math.cos(a), 1, 6 * Math.sin(a));
      if (ny > .9 && v < .01) return [.5 + .06 * drip, .4 + .25 * drip, .5]; // the shelf lies in the shade of the turf
      var hue = .05 * noise(3 * Math.cos(a), 5 * v, 3 * Math.sin(a) + seed), tone = bed * (1.04 - .2 * v) * (.97 + .07 * cell(Math.round(nx * 30), Math.round(ny * 30), Math.round(nz * 30)));
      return [[tone * (1 + hue), tone, tone * (1 - hue)], Math.max(smooth(.13 + .1 * drip, .02, v) * .75, smooth(.02, .3, ny) * .8 * smooth(.8, .3, v)), Math.max(smooth(.09 + .05 * drip, .02, v) * .8, smooth(-.02, .22, ny))];
    });
    return s;
  }
  // Pedestal stones: a hand-dressed slab in place of a perfect drum. Same footprint and height as the drum.
  function slab(r0, r1, h, seed) {
    var s = new Soup(), n = 11, rings = [[r0 * .86, h / 2], [r0 * .98, h / 2 - h * .16], [r1 * .97, -h / 2 + h * .24], [r1, -h / 2]], pts = [], i, j;
    rings.forEach(function (g, k) {
      pts.push([]);
      for (i = 0; i < n; i++) { var a = (i + .22 * cell(i, seed, 3)) / n * TAU, r = g[0] * (.97 + .03 * cell(i, seed + (k > 1 ? 1 : 0), 7)); pts[k].push([Math.cos(a) * r, g[1], Math.sin(a) * r]); }
    });
    for (i = 0; i < n; i++) {
      var k = (i + 1) % n;
      s.facet([0, h / 2, 0], pts[0][k], pts[0][i]);
      for (j = 0; j < 3; j++) { s.facet(pts[j][i], pts[j][k], pts[j + 1][k]); s.facet(pts[j][i], pts[j + 1][k], pts[j + 1][i]); }
    }
    var g = s.geometry(); g.deleteAttribute('color'); // shares its material with the plain stem above it
    return g;
  }

  /* ---------- Turf, soil and grass ---------- */
  // A flat meadow (planting still hits y = top exactly) whose edge rolls over and hangs in uneven grassy scallops.
  function turf(s, R, top, drop, seg, radii, seed) {
    var rows = [], i, j, from = s.size(), centre = s.v(0, top, 0, 0, 1, 0);
    function ring(r, y, ny) {
      var row = [];
      for (i = 0; i < seg; i++) { var a = i / seg * TAU, q = typeof r === 'function' ? r(i, a) : r, h = typeof y === 'function' ? y(i, a) : y, l = Math.sqrt(1 - ny * ny); row.push(s.v(Math.cos(a) * q, h, Math.sin(a) * q, Math.cos(a) * l, ny, Math.sin(a) * l)); }
      rows.push(row);
    }
    function hang(i, a) { return top - drop * (.34 + .3 * (i % 2) + .36 * Math.abs(noise(2.6 * Math.cos(a) + seed, 0, 2.6 * Math.sin(a)))); }
    radii.forEach(function (r) { ring(r * R, top, 1); });
    ring(.994 * R, top - .05 * drop, .82);
    ring(function (i, a) { return R * (1.004 + .004 * noise(5 * Math.cos(a), seed, 5 * Math.sin(a))); }, top - .2 * drop, .3);
    var last = s.size(); ring(1.008 * R, hang, .12);
    ring(.965 * R, function (i, a) { return hang(i, a) + .12 * drop; }, -.9);
    for (i = 0; i < seg; i++) {
      var k = (i + 1) % seg; s.t(centre, rows[0][k], rows[0][i]);
      for (j = 0; j + 1 < rows.length; j++) s.quad(rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]);
    }
    s.shade(from, function (x, y, z, nx, ny) {
      var r = Math.sqrt(x * x + z * z) / R, m = fbm(.62 * x + 3 + seed, 0, .62 * z), fine = noise(1.1 * x, seed, 1.1 * z), t = .945 + .06 * m + .025 * fine;
      if (y < top - 1e-4) { var down = (top - y) / drop; return [[.92 - .36 * down, 1.04 - .3 * down, .86 - .34 * down], .25 * smooth(.5, 0, down), .8 * smooth(.7, .1, down)]; }
      t *= 1 - .05 * smooth(.75, 1, r);
      return [[t * (.97 + .07 * m), t, t * (.95 - .06 * m)], .3 * smooth(.1, .7, m), .25 * smooth(0, .6, m)];
    });
    for (i = last + seg; i < last + 2 * seg; i++) s.set(i, .42, 0, 0);
    return s;
  }
  // Packed soil: two uneven beds with roots of the turf shading the top and pebbles catching light.
  function soil(R0, R1, top, height, seg, seed) {
    var s = new Soup(), grid = [], i, j, rows = 4;
    for (j = 0; j <= rows; j++) {
      var v = j / rows, row = [];
      for (i = 0; i < seg; i++) { var a = i / seg * TAU, c = Math.cos(a), d = Math.sin(a), r = lerp(R0, R1, v) * (1 + (j ? .022 * noise(4 * c, 3 * v + seed, 4 * d) + .012 * cell(i, j, seed) : 0)); row.push([r * c, top - height * v + (j && j < rows ? .05 * cell(j, i, seed) : 0), r * d]); }
      grid.push(row);
    }
    for (j = 0; j < rows; j++) for (i = 0; i < seg; i++) {
      var k = (i + 1) % seg, A = grid[j][i], B = grid[j][k], C = grid[j + 1][k], D = grid[j + 1][i];
      if ((i + j) % 2) { s.facet(A, B, C); s.facet(A, C, D); } else { s.facet(A, B, D); s.facet(B, C, D); }
    }
    for (i = 0; i < seg; i++) { // the foot turns in and sinks into the rock shelf
      var E = grid[rows][i], F = grid[rows][(i + 1) % seg], G = [E[0] * .82, E[1] - .14, E[2] * .82], H = [F[0] * .82, F[1] - .14, F[2] * .82];
      s.facet(E, F, H); s.facet(E, H, G);
    }
    s.shade(0, function (x, y, z, nx, ny, nz) {
      var v = (top - y) / height, stone = cell(Math.round(9 * nx), Math.round(9 * nz), Math.round(4 * v)) > .72 ? .14 : 0;
      var t = lerp(.62, 1, smooth(.18, .55, v)) * (v > .6 ? .84 : 1) * (1 + .07 * noise(5 * x, 6 * y, 5 * z)) + stone;
      return [[t, t * (.96 + stone), t * (.93 + stone)], .5 * smooth(.38, .12, v), .45 * smooth(.38, .12, v)];
    });
    return s;
  }
  // One curved, tapering blade: five triangles from a wide root to a point.
  function blade(s, x, y, z, face, lean, height, width, twist, both) {
    var dx = Math.cos(face), dz = Math.sin(face), wx = -Math.sin(face + twist), wz = Math.cos(face + twist), t = [0, .38, .74, 1], w = [.34, 1, .66, 0], row = [], i;
    for (i = 0; i < 4; i++) {
      var out = lean * t[i] * t[i], up = height * (t[i] - .22 * lean / height * t[i] * t[i]), px = x + dx * out, pz = z + dz * out, hw = width * w[i] * .5, nl = .38, l = Math.sqrt(1 + nl * nl);
      var a = s.v(px - wx * hw, y + up, pz - wz * hw, dx * nl / l, 1 / l, dz * nl / l), b = i < 3 ? s.v(px + wx * hw, y + up, pz + wz * hw, dx * nl / l, 1 / l, dz * nl / l) : a;
      [a, b].forEach(function (q) { s.set(q, lerp(.46, .98, smooth(0, .8, t[i])), .85 * t[i] * t[i], .9 * t[i]); });
      row.push([a, b]);
    }
    for (i = 0; i < 3; i++) {
      s.t(row[i][0], row[i][1], row[i + 1][1]); if (i < 2) s.t(row[i][0], row[i + 1][1], row[i + 1][0]);
      if (both) { s.t(row[i][0], row[i + 1][1], row[i][1]); if (i < 2) s.t(row[i][0], row[i + 1][0], row[i + 1][1]); }
    }
  }
  function tuft(s, x, y, z, size, blades, seed, both) {
    var rnd = random(seed * 104729 + 7);
    for (var i = 0; i < blades; i++) {
      var a = i * 2.39996 + rnd() * .5, inner = i / blades, h = size * lerp(1, .58, inner) * (.85 + .3 * rnd()), r = size * .17 * Math.sqrt(inner);
      blade(s, x + Math.cos(a) * r, y - .01, z + Math.sin(a) * r, a, h * lerp(.22, .72, inner) * (.8 + .4 * rnd()), h, size * .19, (rnd() - .5) * 1.1, both);
    }
  }

  /* ---------- Trees ---------- */
  // A tapering limb swept along points [x, y, z, radius], its cross-section ridged like bark.
  function limb(s, pts, sides, ridge, seed) {
    var vert = s.size(), tri = s.idx.length, rows = [], n = [1, 0, 0], i, j;
    for (j = 0; j < pts.length; j++) {
      var p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      tx /= l; ty /= l; tz /= l;
      if (!j && Math.abs(tx) > .8) n = [0, 0, 1];
      var d = n[0] * tx + n[1] * ty + n[2] * tz; n = [n[0] - d * tx, n[1] - d * ty, n[2] - d * tz]; l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); n = [n[0] / l, n[1] / l, n[2] / l];
      var m = [ty * n[2] - tz * n[1], tz * n[0] - tx * n[2], tx * n[1] - ty * n[0]], row = [];
      for (i = 0; i < sides; i++) {
        var q = i / sides * TAU, r = p[3] * (1 + ridge * ((i % 2 ? -1 : 1) * .55 + .6 * cell(i, j >> 1, seed))), c = Math.cos(q) * r, e = Math.sin(q) * r;
        row.push(s.v(p[0] + n[0] * c + m[0] * e, p[1] + n[1] * c + m[1] * e, p[2] + n[2] * c + m[2] * e));
      }
      rows.push(row);
    }
    for (j = 0; j + 1 < rows.length; j++) for (i = 0; i < sides; i++) { var k = (i + 1) % sides; s.quad(rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]); }
    var end = pts[pts.length - 1], tip = s.v(end[0], end[1], end[2]); // close the end; most are hidden in leaves or turf
    for (i = 0; i < sides; i++) s.t(rows[rows.length - 1][i], rows[rows.length - 1][(i + 1) % sides], tip);
    s.round(vert, tri);
    for (j = 0; j < rows.length; j++) for (i = 0; i < sides; i++) { // odd sides are the grooves of the bark
      var o = rows[j][i], y = s.pos[o * 3 + 1], ny = s.nor[o * 3 + 1], nx = s.nor[o * 3], g = (i % 2 ? .76 : 1.05) * lerp(.7, 1.04, smooth(-.02, .55, y)) * lerp(1, .8, smooth(1, 1.5, y)) * (1 + .05 * cell(i, j, seed));
      s.set(o, [g, g * .985, g * .97], smooth(.1, .8, -nx * .6 + ny + .5 * noise(6 * s.pos[o * 3], 5 * y, seed)) * smooth(.75, .05, y) * .7, smooth(.25, .7, ny) * .95 + .35 * smooth(.2, .9, -nx) * smooth(.9, .1, y));
    }
  }
  function blossomTrunk() {
    var s = new Soup(), i;
    limb(s, [[0, -.06, 0, .27], [.01, .07, 0, .2], [.035, .25, .015, .155], [.06, .5, .02, .135], [.03, .78, -.01, .122], [-.04, 1.05, -.03, .115], [-.03, 1.32, -.02, .09], [.04, 1.75, -.05, .06], [.08, 2.2, -.08, .03]], 10, .13, 3);
    // Boughs leave the trunk below the canopy and carry one leaf mass each.
    limb(s, [[.03, .84, 0, .085], [.2, 1.05, .09, .07], [.42, 1.26, .2, .055], [.64, 1.55, .29, .03]], 6, .1, 5);
    limb(s, [[-.03, .98, -.02, .078], [-.22, 1.14, -.05, .062], [-.42, 1.34, -.1, .048], [-.6, 1.62, -.14, .026]], 6, .1, 7);
    limb(s, [[-.03, 1.12, -.02, .062], [-.05, 1.27, .17, .05], [-.07, 1.44, .34, .038], [-.06, 1.68, .46, .022]], 6, .1, 9);
    limb(s, [[.0, 1.1, -.03, .058], [.05, 1.26, -.22, .046], [.09, 1.5, -.42, .026]], 5, .1, 11);
    // Surface roots: they leave the flare, crest over the turf and dive under it.
    [[.25, .5], [1.35, .4], [2.3, .52], [3.55, .43], [4.5, .5], [5.5, .38]].forEach(function (r, k) {
      var a = r[0], b = a + (k % 2 ? .32 : -.28), L = r[1], c = Math.cos(a), d = Math.sin(a);
      limb(s, [[c * .1, .17, d * .1, .085], [c * .2, .07, d * .2, .066], [lerp(c, Math.cos(b), .45) * L * .74, .022, lerp(d, Math.sin(b), .45) * L * .74, .043], [Math.cos(b) * L, -.05, Math.sin(b) * L, .018]], 6, .08, 20 + k);
    });
    return s;
  }
  // Leaf masses: a shaded, lumpy heart wrapped in folded petals. Petal normals follow the mass, so it lights as a volume.
  function foliage(s, clumps, all, o) {
    var rnd = random(o.seed), lo = o.low, hi = o.high, mid = o.middle;
    function shade(x, y, z, nx, ny, nz, deep) {
      var t = lerp(.6, .99, smooth(lo, hi, y)) * lerp(.76, 1.02, smooth(-.7, .6, ny - .2 * nx - .1 * nz));
      return t * (deep ? .82 : 1);
    }
    function buried(x, y, z, own, pad) { return all.some(function (c) { return c !== own && Math.pow(x - c[0], 2) + Math.pow(y - c[1], 2) + Math.pow(z - c[2], 2) < Math.pow(c[3] * pad, 2); }); }
    clumps.forEach(function (c, id) {
      var src = new T.IcosahedronGeometry(1, o.detail).attributes.position, tri = [], hidden = 0, i, k, from = s.size();
      for (i = 0; i < src.count; i++) {
        var x = src.getX(i), y = src.getY(i), z = src.getZ(i), r = c[3] * (.87 + .15 * fbm(2.2 * x + 9 * id + o.seed, 2.2 * y, 2.2 * z)), p = [c[0] + x * r, c[1] + y * r * o.squash, c[2] + z * r, x, y, z];
        if (buried(p[0], p[1], p[2], c, .8) || p[1] < o.floor) hidden++;
        tri.push(p);
        if (tri.length === 3) {
          if (hidden < 3) { k = tri.map(function (q) { return s.v(q[0], Math.max(o.floor, q[1]), q[2], q[3], q[4], q[5]); }); s.t(k[0], k[1], k[2]); }
          tri = []; hidden = 0;
        }
      }
      // The heart is faceted in tone but smooth in light: soft masses, no billiard balls.
      for (i = from; i < s.size(); i++) {
        var j = i * 3, face = cell(Math.floor((i - from) / 3), id, o.seed) * .05;
        s.set(i, o.color(shade(s.pos[j], s.pos[j + 1], s.pos[j + 2], s.nor[j], s.nor[j + 1], s.nor[j + 2], true) + face, 0), 0, .8 * smooth(.1, .65, s.nor[j + 1]));
      }
      var count = Math.round(o.density * c[3] * c[3]);
      for (i = 0; i < count; i++) {
        var dy = 1 - 2 * (i + .5) / count, h = Math.sqrt(1 - dy * dy), a = i * 2.39996 + id, dx = Math.cos(a) * h, dz = Math.sin(a) * h;
        var rr = c[3] * (.86 + .15 * rnd()), px = c[0] + dx * rr, py = c[1] + dy * rr * o.squash, pz = c[2] + dz * rr, spin = rnd() * TAU, size = o.leaf * (.72 + .56 * rnd()), tilt = .2 + .6 * rnd(), pick = rnd();
        if (buried(px, py, pz, c, .93) || py < o.floor + .02) continue;
        // Tangent basis: u along the petal, v across it.
        var ax = Math.abs(dy) > .9 ? 1 : 0, ay = ax ? 0 : 1, ux = ay * dz, uy = -ax * dz, uz = ax * dy - ay * dx, ul = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= ul; uy /= ul; uz /= ul;
        var vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, cs = Math.cos(spin), sn = Math.sin(spin);
        var lx = ux * cs + vx * sn, ly = uy * cs + vy * sn, lz = uz * cs + vz * sn, wx = vx * cs - ux * sn, wy = vy * cs - uy * sn, wz = vz * cs - uz * sn;
        var mx = px - mid[0], my = py - mid[1], mz = pz - mid[2], ml = Math.sqrt(mx * mx + my * my + mz * mz) || 1, nx = dx * .65 + mx / ml * .35, ny = dy * .65 + my / ml * .35 + .12, nz = dz * .65 + mz / ml * .35, nl = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= nl; ny /= nl; nz /= nl;
        var q0 = s.v(px, py, pz, nx, ny, nz), side = size * .36, up = size * .55, rise = size * tilt;
        var q1 = s.v(px + lx * up + wx * side + dx * rise * .45, py + ly * up + wy * side + dy * rise * .45, pz + lz * up + wz * side + dz * rise * .45, nx, ny, nz);
        var q2 = s.v(px + lx * size + dx * rise, py + ly * size + dy * rise, pz + lz * size + dz * rise, nx, ny, nz);
        var q3 = s.v(px + lx * up - wx * side + dx * rise * .45, py + ly * up - wy * side + dy * rise * .45, pz + lz * up - wz * side + dz * rise * .45, nx, ny, nz);
        s.t(q0, q1, q2); s.t(q0, q2, q3);
        var t = shade(px, py, pz, nx, ny, nz) * (.94 + .12 * rnd()), snowy = smooth(.05, .55, ny) * .95, light = o.glint * smooth(.62, 1, pick) * smooth(-.2, .5, ny);
        s.set(q0, o.color(t * .84, pick), 0, snowy * .7); s.set(q1, o.color(t, pick), light * .5, snowy); s.set(q2, o.color(t * 1.02, pick), light, snowy); s.set(q3, o.color(t * .96, pick), light * .5, snowy);
      }
    });
    return s;
  }
  // The original four masses (same order, colours and 1.4 reach), each now built from smaller clumps.
  var CANOPY = [
    [0, [[0, 1.93, .02, .72], [-.08, 1.72, .56, .47], [.12, 1.74, -.6, .47], [.42, 2.06, -.36, .4]]],
    [1, [[.67, 1.7, .33, .55], [.88, 1.56, -.06, .32]]],
    [2, [[-.64, 1.72, -.18, .56], [-.78, 1.55, .26, .32], [-.5, 1.6, -.62, .34]]],
    [0, [[.1, 2.47, -.1, .58], [-.45, 2.25, .2, .52], [.48, 2.2, -.15, .46]]]
  ];
  function plain(t) { return [t, lerp(t * t, t, .72), lerp(t * t, t, .86)]; } // blossom shadows stay rosy, never grey
  function blossomTree(leafMaterials) {
    var all = [], tree = new T.Group();
    CANOPY.forEach(function (c) { all = all.concat(c[1]); });
    tree.add(new T.Mesh(blossomTrunk().geometry('bark'), tinted(0xa9846f)));
    leafMaterials.forEach(function (m) { m.vertexColors = true; m.side = T.DoubleSide; sway(m, 'leaves'); });
    CANOPY.forEach(function (c, i) {
      var s = foliage(new Soup(), c[1], all, { seed: 31 + i * 17, low: 1.15, high: 2.75, middle: [0, 1.75, 0], detail: 1, squash: .94, floor: -9, density: 540, leaf: .165, glint: .4, color: plain });
      tree.add(new T.Mesh(s.geometry('leaf' + c[0]), leafMaterials[c[0]]));
    });
    tree.name = 'flora-blossom';
    return tree;
  }
  // Level 2's hiding bushes: two shapes shared by six bushes, one draw each. Same .56 footprint.
  function bushes() {
    var greens = [[1, 1, 1], [1.2, 1.1, 1.15], [.84, .9, .98]], out = [];
    [[[0, .27, 0, .29], [.23, .19, .1, .24], [-.2, .2, .16, .23], [-.03, .19, -.24, .23]], [[-.06, .25, .04, .27], [.2, .24, -.1, .25], [.08, .17, .25, .2], [-.24, .17, -.13, .21]]].forEach(function (clumps, k) {
      function build(density, grow) {
        var set = clumps.map(function (c) { return [c[0], c[1], c[2], c[3] * grow]; });
        return foliage(new Soup(), set, set, { seed: 401 + k * 7, low: -.05, high: .5, middle: [0, .1, 0], detail: 1, squash: .92, floor: -.01, density: density, leaf: .11, glint: 0,
          color: function (t, pick) {
            if (pick > .955 && t > .8) return pick > .978 ? [2.3, 1.35, 1.95] : [2.25, 1.42, 1.9]; // a few small open flowers
            var g = greens[Math.floor(pick * 3) % 3]; return [t * g[0] * (.86 + .14 * t), t * g[1], t * g[2] * .94];
          } });
      }
      var g = build(1500, 1).geometry();
      g.userData.hull = build(0, 1.13).geometry(); // the film inks a silhouette round the mass, not round every leaf
      out.push(g);
    });
    return { shapes: out, material: sway(tinted(0x6fae6a, { emissive: 0x0c1a0c, side: T.DoubleSide }), 'still') };
  }
  // A snow pine: five drooping skirts of separate boughs, each bough carrying its own pillow of snow.
  function pine() {
    var s = new Soup(), rnd = random(97), dark = [.155, .31, .31], pale = [.86, .92, 1], bark = [.36, .24, .19], k, i, from;
    limb(s, [[0, -.05, 0, .16], [0, .06, 0, .1], [.01, .3, 0, .075], [0, .8, 0, .05], [0, 1.45, 0, .02]], 6, .1, 41);
    for (i = 0; i < s.size(); i++) s.set(i, bark.map(function (c) { return c * s.tone[i * 3]; }));
    for (k = 0; k < 5; k++) {
      var R = [.62, .53, .425, .31, .19][k], y = [.24, .5, .77, 1.04, 1.28][k], rise = [.3, .3, .29, .27, .34][k], n = [11, 10, 9, 8, 6][k], turn = k * .37, inner = [], middle = [], outer = [];
      for (i = 0; i < n * 2; i++) {
        var a = (i + .18 * (rnd() - .5)) / (n * 2) * TAU + turn, tip = i % 2 === 0, r = R * (tip ? .9 + .14 * rnd() : .66 + .08 * rnd()), c = Math.cos(a), d = Math.sin(a);
        inner.push([c * .035, y + rise, d * .035]);
        middle.push([c * R * .47, y + rise * (tip ? .5 : .4), d * R * .47]);
        outer.push([c * r, y - (tip ? .055 + .05 * rnd() : -.05), d * r]);
      }
      from = s.size();
      for (i = 0; i < n * 2; i++) {
        var j = (i + 1) % (n * 2);
        s.facet(inner[i], middle[j], middle[i]);
        s.facet(middle[i], middle[j], outer[j]); s.facet(middle[i], outer[j], outer[i]);
        s.facet([0, y + rise * .3, 0], outer[i], outer[j]); // shaded underside
      }
      s.shade(from, function (x, yy, z, nx, ny) {
        var e = Math.sqrt(x * x + z * z) / R, t = ny < 0 ? .5 : .74 + .5 * smooth(.35, 1.05, e) + .1 * cell(Math.round(nx * 20), k, 3), frost = ny > 0 ? .34 * smooth(.75, 1, e) : 0;
        return [[lerp(dark[0] * t, pale[0], frost), lerp(dark[1] * t, pale[1], frost), lerp(dark[2] * t, pale[2], frost)]];
      });
      from = s.size();
      for (i = 0; i < n * 2; i += 2) {
        if (rnd() < .12) continue;
        // Pillow: crest follows the bough, edges tuck back into it.
        var L = outer[i], M = middle[i], pre = middle[(i + n * 2 - 1) % (n * 2)], nex = middle[(i + 1) % (n * 2)], u = .58 + .24 * rnd(), lift = .04;
        var tipP = [lerp(M[0], L[0], u), lerp(M[1], L[1], u) + lift * .5, lerp(M[2], L[2], u)], crest = [M[0], M[1] + lift, M[2]], root = [lerp(M[0], inner[i][0], .75), lerp(M[1], inner[i][1], .75) + lift * .6, lerp(M[2], inner[i][2], .75)];
        var le = [lerp(M[0], pre[0], .95), lerp(M[1], pre[1], .95) + .004, lerp(M[2], pre[2], .95)], ri = [lerp(M[0], nex[0], .95), lerp(M[1], nex[1], .95) + .004, lerp(M[2], nex[2], .95)];
        s.facet(root, crest, le); s.facet(root, ri, crest); s.facet(crest, tipP, le); s.facet(crest, ri, tipP);
      }
      s.shade(from, function (x, yy, z, nx, ny) { var t = .84 + .16 * smooth(.2, .9, ny); return [[pale[0] * t, pale[1] * t, pale[2] * t]]; });
    }
    from = s.size(); // cap on the leader and a drift round the foot
    for (i = 0; i < 8; i++) {
      var p = i / 8 * TAU, q = (i + 1) / 8 * TAU;
      s.facet([0, 1.66, 0], [Math.cos(q) * .085, 1.46, Math.sin(q) * .085], [Math.cos(p) * .085, 1.46, Math.sin(p) * .085]);
      s.facet([0, .075, 0], [Math.cos(q) * .3, -.03, Math.sin(q) * .28], [Math.cos(p) * .3, -.03, Math.sin(p) * .28]);
    }
    s.shade(from, function (x, y) { return [y > 1 ? pale : pale.map(function (c) { return c * .6; })]; });
    return s.geometry();
  }

  /* ---------- Contact shade: soft dabs where things meet the ground, one draw ---------- */
  function contacts(list, y, map) {
    var pos = [], uv = [], col = [], idx = [], g = new T.BufferGeometry();
    list.forEach(function (c, i) { // [x, z, radius, strength]
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) { pos.push(c[0] + k[0] * c[2], y, c[1] + k[1] * c[2]); uv.push((k[0] + 1) / 2, (k[1] + 1) / 2); col.push(1, 1, 1, c[3]); });
      i *= 4; idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
    });
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x2f3b52, map: map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.name = 'flora-contact'; m.renderOrder = -1;
    return m;
  }

  /* ---------- Layout ---------- */
  // Rim boulders stand clear of every chapter's lamps, bushes, pines, chimes, kite parts and the snow path.
  var RIM = [ // x, z, half width, half height, half depth, seed, detail
    [-2.05, 3.95, 0.27, 0.25, 0.24, 100, 2], [-1.85, 4.20, 0.13, 0.11, 0.11, 101, 1], [-3.55, 2.16, 0.33, 0.29, 0.3, 102, 2],
    [-3.91, 1.89, 0.16, 0.15, 0.14, 103, 1], [-3.9, 2.3, 0.12, 0.11, 0.1, 104, 1], [-2.98, -2.91, 0.36, 0.29, 0.33, 105, 2],
    [-3.14, -3.3, 0.12, 0.1, 0.1, 106, 1], [-2.53, -2.86, 0.19, 0.19, 0.16, 107, 1], [2.73, -3.16, 0.31, 0.29, 0.24, 108, 2],
    [3.11, -3.29, 0.18, 0.15, 0.15, 109, 1], [2.58, -2.8, 0.11, 0.08, 0.09, 110, 1], [4.02, -1.66, 0.24, 0.23, 0.18, 111, 2],
    [4.14, -1.92, 0.09, 0.07, 0.07, 112, 1], [4.25, 1.4, 0.2, 0.19, 0.17, 113, 1], [4.08, 1.6, 0.08, 0.07, 0.07, 114, 1]
  ];
  var SNOW_PATH = [[.55, 4.35], [.15, 3.15], [-.25, 1.9], [.55, .7], [.1, -.6], [-.45, -1.75], [-.5, -2.6]];
  var CHIMES = [[-2.8, 1.2], [0, -2.9], [2.9, 1.2], [0, 2.8]]; // level 4 stands; no blades through their stones
  function offTrail(x, z) {
    for (var i = 0; i + 1 < SNOW_PATH.length; i++) {
      var a = SNOW_PATH[i], b = SNOW_PATH[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - a[0] - k * dx, z - a[1] - k * dz) < 1.05) return false;
    }
    return Math.hypot(x + .5, z + 3.05) > 1;
  }
  function meadow(o, stones) {
    var rnd = random(2027), want = o.IS_MOBILE ? 145 : 210, spots = [], guard = 0, i;
    while (spots.length < want && guard++ < 1200) {
      var r = Math.sqrt(rnd()) * 4.72, a = rnd() * TAU, cx = Math.cos(a) * r, cz = Math.sin(a) * r, n = 1 + Math.floor(rnd() * rnd() * 6), rich = noise(.8 * cx + 4, 2, .8 * cz);
      if (rich < -.35 && rnd() < .7) continue; // bare, sunny patches between the drifts
      for (i = 0; i < n && spots.length < want; i++) {
        var x = cx + (i ? (rnd() - .5) * .62 : 0), z = cz + (i ? (rnd() - .5) * .62 : 0), size = (i ? .62 : 1) * (.72 + .5 * rnd());
        if (Math.hypot(x, z) > 4.8 || Math.hypot(x - o.POND.x, z - o.POND.z) < 1.2 || Math.hypot(x - o.TREE.x, z - o.TREE.z) < .4 || Math.hypot(x, z - 2.35) < .3 || !window.GardenClip.groundClear(x, z, .06)) continue;
        if (CHIMES.some(function (q) { return Math.hypot(x - q[0], z - q[1]) < .5; })) continue;
        if (stones.some(function (q) { return Math.hypot(x - q[0], z - q[1]) < q[2] * .95; })) continue;
        spots.push([x, z, size, rnd() * TAU, rnd(), offTrail(x, z)]);
      }
    }
    spots.sort(function (p, q) { return q[5] - p[5]; });
    tuftsClear = spots.filter(function (p) { return p[5]; }).length;
    var s = new Soup(), dummy = new T.Object3D(), color = new T.Color();
    tuft(s, 0, 0, 0, .29, 7, 3);
    tufts = new T.InstancedMesh(s.geometry('tuft'), sway(tinted(0x86c993, { side: T.DoubleSide }), 'grass'), spots.length);
    spots.forEach(function (p, i) {
      dummy.position.set(p[0], o.TOP_Y, p[1]); dummy.rotation.set(0, p[3], 0); dummy.scale.set(p[2] * 1.08, p[2] * (.85 + .35 * p[4]), p[2] * 1.08); dummy.updateMatrix(); tufts.setMatrixAt(i, dummy.matrix);
      tufts.setColorAt(i, color.setRGB(.9 + .2 * p[4], .94 + .1 * p[4], 1.02 - .14 * p[4]));
    });
    tufts.name = 'flora-grass'; tufts.frustumCulled = false; trail();
    return tufts;
  }
  function trail() { if (tufts) tufts.count = season === 'snow' ? tuftsClear : tufts.instanceMatrix.count; } // no grass through the pressed snow

  window.GardenFlora = {
    slab: slab, pine: pine, bushes: bushes, contacts: contacts,
    // True where no rim boulder stands within pad of (x, z).
    open: function (x, z, pad) { return !RIM.some(function (q) { return Math.hypot(x - q[0], z - q[1]) < Math.max(q[2], q[4]) + pad; }); },
    // The island body. Same outline, depth and flat top as the cylinders and cone it replaces.
    island: function () {
      return {
        turf: turf(new Soup(), 5, .25, .5, 72, [.16, .31, .46, .6, .74, .87, .985], 1).geometry('turf'),
        soil: soil(4.985, 4.6, .12, .99, 44, 3).geometry('soil'),
        rock: crag(4.75, 5.45, 40, 17, 4, -.86).geometry('rock')
      };
    },
    floater: function () {
      var cap = turf(new Soup(), .72, .09, .3, 18, [.62, .95], 6);
      [[-.3, .2, .21], [.3, .26, .16], [.12, -.32, .24]].forEach(function (p, i) { tuft(cap, p[0], .09, p[1], p[2], 4, 50 + i, true); });
      return { cap: cap.geometry('turf'), rock: crag(.7, 1.4, 13, 6, 8, 0).geometry('rock') };
    },
    // Everything rooted in the meadow. Returns meshes in the order they join the island.
    garden: function (o) {
      var stones = [], s = new Soup(), rnd = random(733), k;
      for (k = 0; k < 11; k++) { // pond rim: big and small by turns, inside the old .76-1.14 band
        var a = (k + .3 * (rnd() - .5)) / 11 * TAU, w = k % 3 ? .125 + .04 * rnd() : .165 + .02 * rnd();
        stones.push([o.POND.x + Math.cos(a) * .955, o.POND.z + Math.sin(a) * .955, w, w * (.62 + .25 * rnd()), w * (.85 + .2 * rnd()), 60 + k, 1]);
        if (k % 2) stones.push([o.POND.x + Math.cos(a + .29) * 1.09, o.POND.z + Math.sin(a + .29) * 1.09, .06 + .025 * rnd(), .05, .07, 80 + k, 0]);
      }
      stones = stones.concat(RIM);
      stones.forEach(function (b) { boulder(s, b[0], b[1], b[2], b[3], b[4], b[5], b[6]); });
      var rocks = new T.Mesh(s.geometry('stone'), tinted(0xd8cde6)); rocks.position.y = o.TOP_Y; rocks.name = 'flora-stones';
      var tree = blossomTree(o.leafMaterials); tree.position.set(o.TREE.x, o.TOP_Y, o.TREE.z);
      var shade = stones.map(function (b) { return [b[0], b[1], Math.max(b[2], b[4]) * 2.1, .5]; });
      shade.push([o.TREE.x, o.TREE.z, 1.05, .6], [o.TREE.x + .25, o.TREE.z + .15, 2.1, .4]);
      return { tree: tree, stones: rocks, grass: meadow(o, stones), contact: contacts(shade, o.TOP_Y + .004, o.glowTex) };
    },
    season: function (name) {
      name = name || '';
      if (name === season) return;
      season = name; painted.forEach(paint); trail();
    },
    // Wraps where every term of the gust repeats, so a long visit never loses precision.
    tick: function (t) { time.value = t % (TAU * 10); },
    state: function () { return { season: season, wind: wind.value, time: time.value, tufts: tufts ? tufts.count : 0, painted: painted.length }; }
  };
})(window);
