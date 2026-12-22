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
    // Area-weighted smooth normals for the faces added since `tri`.
    round: function (vert, tri) {
      var p = this.pos, n = this.nor, i, k;
      for (i = tri; i < this.idx.length; i += 3) {
        var a = this.idx[i] * 3, b = this.idx[i + 1] * 3, c = this.idx[i + 2] * 3;
        var ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        var x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (k = 0; k < 3; k++) { var o = this.idx[i + k] * 3; n[o] += x; n[o + 1] += y; n[o + 2] += z; }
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
      ' + vec3(.7, .2, .4) * uFloraWind * .009 * sin(uFloraTime * 2.3 + dot(position, vec3(7., 5., 9.)));\n',
    still: ''
  };
  function sway(material, kind) {
    function hook(shader) {
      shader.uniforms.uFloraTime = time; shader.uniforms.uFloraWind = wind;
      shader.vertexShader = GUST + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND[kind])
        // Petals and blades are sheets: both faces take light from the same side.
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

  // Sweep closed rings, sharing both the wrap seam and the optional poles.
  // From top to bottom, at(row, cos, sin, angle) gives a point on the profile.
  function loft(s, sides, rows, at, top, bottom) {
    var vert = s.size(), tri = s.idx.length, last;
    for (var j = 0; j <= rows; j++) {
      var count = (!j && top || j === rows && bottom) ? 1 : sides, ring = [];
      for (var i = 0; i < count; i++) {
        var a = TAU * i / sides, p = at(j, Math.cos(a), Math.sin(a), a);
        ring.push(s.v(p[0], p[1], p[2]));
      }
      if (last) {
        for (i = 0; i < sides; i++) {
          var k = (i + 1) % sides;
          if (last.length === 1) s.t(last[0], ring[k], ring[i]);
          else if (count === 1) s.t(last[i], last[k], ring[0]);
          else s.quad(last[i], last[k], ring[k], ring[i]);
        }
      }
      last = ring;
    }
    s.round(vert, tri);
  }

  /* ---------- Stone ---------- */
  // Water-worn stones: a broad crown, asymmetrical shoulders and a buried foot.
  // Sample the wear and the moss in space so neither picks out individual faces.
  function boulder(s, x, z, sx, sy, sz, seed, detail) {
    var from = s.size(), yaw = seed * 2.39996, cs = Math.cos(yaw), sn = Math.sin(yaw), rows = 5 + detail * 3;
    loft(s, 12 + detail * 7, rows, function (j, c, d) {
      var angle = j / rows * 2.25, px = c * Math.sin(angle), pz = d * Math.sin(angle), h = Math.cos(angle);
      var wear = 1 + .105 * fbm(1.5 * px + seed, 1.5 * h, 1.5 * pz);
      var u = sx * (px * wear + .09 * h), v = sz * pz * wear;
      return [x + u * cs - v * sn, sy * (.38 + h * (1 - .16 * h * h) * wear + .085 * px), z + u * sn + v * cs];
    }, true, false);
    s.shade(from, function (x, y, z, nx, ny) {
      var h = y / sy, vein = noise(4 * x + seed, 2 * y, 4 * z);
      var band = .04 * Math.sin(8 * h + 3 * vein), tone = lerp(.64, 1, smooth(-.12, .85, h)) + band + .03 * vein;
      var moss = smooth(.32, .9, ny + .55 * vein) * smooth(.2, .9, h);
      return [tone, .74 * moss, smooth(.08, .65, ny + .2 * vein)];
    });
  }
  // Continuous strata taper into a single tip. Two upper rings tuck the
  // shoulder under the soil, with the shallow shelf facing the sky.
  function crag(R, height, seg, rows, seed, top) {
    var s = new Soup();
    loft(s, seg, rows + 2, function (j, c, d) {
      var v = Math.max(0, j - 2) / rows, ridge = noise(2.1 * c + seed, v, 2.1 * d);
      var rim = .968 + .028 * noise(3.1 * c, seed, 3.1 * d);
      if (j < 2) {
        var lip = R * rim * (j ? .965 : .86);
        return [lip * c, top + .02, lip * d];
      }
      var bed = Math.sin(31 * v + .8 * ridge), wear = noise(4 * c, 5 * v + seed, 4 * d);
      var r = R * Math.pow(1 - v, .84) * (rim + smooth(0, .23, v) * (.044 * bed + .145 * ridge + .058 * wear));
      var y = top - height * v * (1 + .12 * ridge * Math.sin(Math.PI * v));
      return [r * c + .07 * R * v * v, y, r * d - .05 * R * v * v];
    }, false, true);
    s.shade(0, function (x, y, z, nx, ny) {
      var v = (top - y) / height, vein = noise(x, y, z + seed), drip = noise(1.5 * x, seed, 1.5 * z);
      var tone = (.95 - .16 * v + .06 * Math.sin(31 * v + vein) + .055 * vein) * lerp(.56, 1, smooth(0, .14, v));
      var moss = smooth(.15 + .08 * drip, .02, v);
      return [[tone * (1 + .05 * vein), tone, tone * (1 - .04 * vein)], .65 * moss, Math.max(.8 * moss, smooth(-.02, .32, ny))];
    });
    return s;
  }
  // A flat seat and a rounded bevel, all within the old pedestal's footprint.
  function slab(r0, r1, h, seed) {
    var s = new Soup(), rings = [[0, .5], [r0 * .83, .5], [r0 * .95, .46], [r0, .33], [r1 * .99, -.24], [r1, -.39], [r1 * .96, -.5]];
    loft(s, 24, rings.length - 1, function (j, c, d) {
      var r = rings[j][0] * (.984 + .016 * noise(2 * c, seed, 2 * d));
      return [c * r, h * rings[j][1], d * r];
    }, true, false);
    var g = s.geometry(); g.deleteAttribute('color'); // shares its material with the plain stem above it
    return g;
  }

  /* ---------- Turf, soil and grass ---------- */
  // The planting area stays exactly level. Outside it the lip rolls over,
  // then curls back underneath in a continuous wave rather than a sawtooth.
  function turf(s, R, top, drop, seg, radii, seed) {
    var from = s.size(), waves = R > 1 ? 15 : 5;
    loft(s, seg, radii.length + 6, function (j, c, d, a) {
      if (!j) return [0, top, 0];
      if (j <= radii.length) return [R * radii[j - 1] * c, top, R * radii[j - 1] * d];
      var ripple = noise(3 * c + seed, 0, 3 * d), hang = .64 + .15 * ripple + .095 * Math.sin(waves * a + 2 * ripple);
      var edge = j - radii.length - 1;
      var radius = R * [ .995, 1.004, 1.008, 1.006, .996, .965 ][edge];
      var depth = [ .04, .16, .32, hang - .08, hang, hang - .08 ][edge];
      return [radius * c, top - depth * drop, radius * d];
    }, true, false);
    s.shade(from, function (x, y, z) {
      var r = Math.sqrt(x * x + z * z) / R, m = fbm(.62 * x + 3 + seed, 0, .62 * z), fine = noise(1.1 * x, seed, 1.1 * z), t = .945 + .06 * m + .025 * fine;
      if (y < top - 1e-4) { var down = (top - y) / drop; return [[.92 - .36 * down, 1.04 - .3 * down, .86 - .34 * down], .25 * smooth(.5, 0, down), .8 * smooth(.7, .1, down)]; }
      t *= 1 - .05 * smooth(.75, 1, r);
      return [[t * (.97 + .07 * m), t, t * (.95 - .06 * m)], .3 * smooth(.1, .7, m), .25 * smooth(0, .6, m)];
    });
    for (var i = s.size() - seg; i < s.size(); i++) s.set(i, .42, 0, 0);
    return s;
  }
  function soil(R0, R1, top, height, seg, seed) {
    var s = new Soup(), rows = 7;
    loft(s, seg, rows + 2, function (j, c, d) {
      var v = Math.min(1, j / rows), m = noise(4 * c, 2 * v + seed, 4 * d);
      var r = lerp(R0, R1, v) * (1 + .018 * v * m), y = top - height * v;
      if (j > rows) { r *= j === rows + 1 ? .96 : .82; y -= j === rows + 1 ? .09 : .14; }
      return [r * c, y, r * d];
    }, false, false);
    s.shade(0, function (x, y, z) {
      var v = (top - y) / height, t = lerp(.62, .97, smooth(.14, .54, v)) * lerp(1, .68, smooth(.62, 1.1, v));
      t += .05 * noise(2 * x, 3 * y, 2 * z);
      return [[t, t * .96, t * .93], .5 * smooth(.38, .12, v), .45 * smooth(.38, .12, v)];
    });
    return s;
  }
  // A curved ribbon with a convex midrib, a slight twist towards the tip
  // and soft upward-facing normals so backlit blades stay readable.
  function blade(s, x, y, z, face, lean, height, width, twist, both) {
    var dx = Math.cos(face), dz = Math.sin(face), start = s.idx.length, last, steps = 5;
    for (var i = 0; i <= steps; i++) {
      var u = i / steps, out = lean * u * u, up = height * u - .22 * out, a = face + twist * u;
      var wx = -Math.sin(a), wz = Math.cos(a), hw = width * .5 * Math.sqrt(1 - u) * (.54 + .92 * Math.sin(Math.PI * u));
      var row = [], tip = i === steps;
      for (var k = tip ? 0 : -1; k <= (tip ? 0 : 1); k++) {
        var across = k * hw, bend = out - (k ? 0 : hw * .32);
        var tilt = .62 - .54 * u, nx = dx * tilt + wx * k * .38, nz = dz * tilt + wz * k * .38, l = Math.sqrt(1 + nx * nx + nz * nz);
        var p = s.v(x + dx * bend + wx * across, y + up, z + dz * bend + wz * across, nx / l, 1 / l, nz / l);
        s.set(p, lerp(.44, .95, smooth(0, .86, u)) * (k ? .96 : 1.03), .68 * u * u, .9 * u);
        row.push(p);
      }
      if (last) for (k = 0; k < 2; k++) {
        if (tip) s.t(last[k], last[k + 1], row[0]);
        else s.quad(last[k], last[k + 1], row[k + 1], row[k]);
      }
      last = row;
    }
    // The little orbiting islands share the single-sided turf material.
    if (both) for (var end = s.idx.length; start < end; start += 3) s.t(s.idx[start], s.idx[start + 2], s.idx[start + 1]);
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
  function limb(s, controls, sides, ridge, seed) {
    // Insert the Catmull-Rom midpoints of the centreline and taper together.
    var pts = [];
    controls.forEach(function (p, j) {
      pts.push(p);
      if (j === controls.length - 1) return;
      var a = controls[Math.max(0, j - 1)], b = controls[j + 1], c = controls[Math.min(j + 2, controls.length - 1)];
      pts.push(p.map(function (value, k) { return (9 * (value + b[k]) - a[k] - c[k]) / 16; }));
    });
    var vert = s.size(), tri = s.idx.length, rows = [], n = [1, 0, 0], i, j;
    for (j = 0; j < pts.length; j++) {
      var p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      tx /= l; ty /= l; tz /= l;
      if (!j && Math.abs(tx) > .8) n = [0, 0, 1];
      var d = n[0] * tx + n[1] * ty + n[2] * tz; n = [n[0] - d * tx, n[1] - d * ty, n[2] - d * tz]; l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); n = [n[0] / l, n[1] / l, n[2] / l];
      var m = [ty * n[2] - tz * n[1], tz * n[0] - tx * n[2], tx * n[1] - ty * n[0]], row = [];
      for (i = 0; i < sides; i++) {
        var q = i / sides * TAU, r = p[3] * (1 + ridge * (.26 * Math.sin(4 * q + seed + j * .14) + .18 * Math.sin(3 * q - j * .1))), c = Math.cos(q) * r, e = Math.sin(q) * r;
        row.push(s.v(p[0] + n[0] * c + m[0] * e, p[1] + n[1] * c + m[1] * e, p[2] + n[2] * c + m[2] * e));
      }
      rows.push(row);
    }
    for (j = 0; j + 1 < rows.length; j++) for (i = 0; i < sides; i++) { var k = (i + 1) % sides; s.quad(rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]); }
    var end = pts[pts.length - 1], tip = s.v(end[0], end[1], end[2]); // close the end; most are hidden in leaves or turf
    for (i = 0; i < sides; i++) s.t(rows[rows.length - 1][i], rows[rows.length - 1][(i + 1) % sides], tip);
    s.round(vert, tri);
    for (j = 0; j < rows.length; j++) for (i = 0; i < sides; i++) { // soft grooves run along the limb
      var o = rows[j][i], y = s.pos[o * 3 + 1], ny = s.nor[o * 3 + 1], nx = s.nor[o * 3], g = (.93 + .06 * Math.sin(i * TAU / sides * 4 + seed + j * .14)) * lerp(.7, 1.04, smooth(-.02, .55, y)) * lerp(1, .8, smooth(1, 1.5, y));
      s.set(o, [g, g * .985, g * .97], smooth(.1, .8, -nx * .6 + ny + .5 * noise(6 * s.pos[o * 3], 5 * y, seed)) * smooth(.75, .05, y) * .7, smooth(.25, .7, ny) * .95 + .35 * smooth(.2, .9, -nx) * smooth(.9, .1, y));
    }
  }
  function blossomTrunk() {
    var s = new Soup(), i;
    limb(s, [[0, -.06, 0, .27], [.01, .07, 0, .2], [.035, .25, .015, .155], [.06, .5, .02, .135], [.03, .78, -.01, .122], [-.04, 1.05, -.03, .115], [-.03, 1.32, -.02, .09], [.04, 1.75, -.05, .06], [.08, 2.2, -.08, .03]], 24, .13, 3);
    // Boughs leave the trunk below the canopy and carry one leaf mass each.
    limb(s, [[.03, .84, 0, .085], [.2, 1.05, .09, .07], [.42, 1.26, .2, .055], [.64, 1.55, .29, .03]], 14, .1, 5);
    limb(s, [[-.03, .98, -.02, .078], [-.22, 1.14, -.05, .062], [-.42, 1.34, -.1, .048], [-.6, 1.62, -.14, .026]], 14, .1, 7);
    limb(s, [[-.03, 1.12, -.02, .062], [-.05, 1.27, .17, .05], [-.07, 1.44, .34, .038], [-.06, 1.68, .46, .022]], 14, .1, 9);
    limb(s, [[.0, 1.1, -.03, .058], [.05, 1.26, -.22, .046], [.09, 1.5, -.42, .026]], 12, .1, 11);
    // Surface roots: they leave the flare, crest over the turf and dive under it.
    [[.25, .5], [1.35, .4], [2.3, .52], [3.55, .43], [4.5, .5], [5.5, .38]].forEach(function (r, k) {
      var a = r[0], b = a + (k % 2 ? .32 : -.28), L = r[1], c = Math.cos(a), d = Math.sin(a);
      limb(s, [[c * .1, .17, d * .1, .085], [c * .2, .07, d * .2, .066], [lerp(c, Math.cos(b), .45) * L * .74, .022, lerp(d, Math.sin(b), .45) * L * .74, .043], [Math.cos(b) * L, -.05, Math.sin(b) * L, .018]], 10, .08, 20 + k);
    });
    return s;
  }
  // Small five-petal blossoms lie on the rounded tufts. One shared fan
  // gives the petals a shallow cup; a second, raised disc catches the light.
  function flower(s, x, y, z, nx, ny, nz, size, spin, bush) {
    var n = new T.Vector3(nx, ny, nz).normalize(), u = new T.Vector3(0, 1, 0);
    if (Math.abs(n.y) > .95) u.set(1, 0, 0);
    u.cross(n).normalize();
    var v = new T.Vector3().crossVectors(n, u);
    function vertex(a, radius, lift, color, snow) {
      var c = size * radius * Math.cos(a), d = size * radius * Math.sin(a), h = size * lift;
      var p = s.v(x + c * u.x + d * v.x + h * n.x, y + c * u.y + d * v.y + h * n.y,
                  z + c * u.z + d * v.z + h * n.z, n.x, n.y, n.z);
      s.set(p, color, 0, snow);
      return p;
    }
    var petal = bush ? [2.15, 1.42, 1.97] : [1.02, 1.18, 1.12], gold = bush ? [2.24, 1.04, .51] : [1.02, .74, .41];
    var base = vertex(0, 0, .03, bush ? [1.9, 1.05, 1.52] : [.93, .63, .67], .96);
    for (var i = 0; i < 30; i++) {
      var a = TAU * i / 30, edge = Math.sqrt(.5 + .5 * Math.cos(5 * a));
      vertex(spin + a, .39 + .61 * edge, .04 + .11 * edge, petal, .98);
      s.t(base, base + 1 + i, base + 1 + (i + 1) % 30);
    }
    base = vertex(0, 0, .21, gold, .85);
    for (i = 0; i < 8; i++) {
      vertex(TAU * i / 8, .23, .10, gold, .93);
      s.t(base, base + 1 + i, base + 1 + (i + 1) % 8);
    }
  }

  // Model each clump as one continuous surface. A Fibonacci distribution
  // of soft bumps shapes the silhouette without seams between leaf tufts.
  function foliage(s, clumps, all, o) {
    var rnd = random(o.seed), bush = o.bush;
    clumps.forEach(function (c, id) {
      var seed = o.seed + 9 * id, from = s.size(), lobes = [];
      var rows = o.hull ? 6 : bush ? 11 : Math.round(10 + 10 * c[3]), sides = rows * 2;
      var count = Math.round((bush ? 155 : 56) * c[3] * c[3]);
      for (var i = 0; i < count; i++) {
        var y = 1 - 2 * (i + .5) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996 + id;
        lobes.push({ x: Math.cos(a) * r, y: y, z: Math.sin(a) * r, size: .12 + .105 * rnd(), nearest: -1 });
      }
      loft(s, sides, rows, function (j, cos, sin) {
        var h = Math.cos(j * Math.PI / rows), r = Math.sin(j * Math.PI / rows), x = r * cos, z = r * sin;
        var w = .895 + .087 * fbm(1.75 * x + seed, 1.75 * h, 1.75 * z);
        for (var k = 0; k < lobes.length; k++) {
          var b = lobes[k], dot = x * b.x + h * b.y + z * b.z, weight = 1 - (1 - dot) * count / 2.65;
          if (weight > 0) w += b.size * weight * weight;
          if (dot > b.nearest) { b.nearest = dot; b.vertex = s.size(); }
        }
        w *= c[3];
        // Sink the foot of a bush slightly below the grass.
        return [c[0] + x * w, c[1] + h * w * o.squash - (bush ? .035 : 0), c[2] + z * w];
      }, true, true);
      s.shade(from, function (x, y, z, nx, ny, nz) {
        var h = smooth(o.low, o.high, y), light = smooth(-.86, .72, ny - .2 * nx - .1 * nz);
        var tint = noise(5 * x, 5 * y, 5 * z + seed), t = lerp(.57, .90, h) * lerp(.79, 1.02, light) * (1 + .08 * tint);
        var snow = smooth(-.1, .77, ny + .18 * tint);
        return [bush ? [t * (.98 + .16 * tint), t, t * .88] : plain(t), .1 * light * h, snow];
      });
      if (o.hull) return;
      // Anchor to the actual peak vertex and its normal, even on a wind-blown branch.
      lobes.forEach(function (b) {
        var p = b.vertex * 3, x = s.pos[p], y = s.pos[p + 1], z = s.pos[p + 2];
        if (b.y < -.66 || y < .08 || rnd() > (bush ? .34 : .8)) return;
        if (all.some(function (q) { return q !== c && Math.hypot(x - q[0], y - q[1], z - q[2]) < q[3]; })) return;
        var size = Math.min(c[3], .56) * (.10 + .075 * rnd());
        if (o.blossoms) o.blossoms.push({ x:x, y:y, z:z });
        flower(s, x, y, z, s.nor[p], s.nor[p + 1], s.nor[p + 2], size, rnd() * TAU, bush);
      });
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
      var s = foliage(new Soup(), c[1], all, { seed: 31 + i * 17, low: 1.15, high: 2.75, squash: .94 });
      tree.add(new T.Mesh(s.geometry('leaf' + c[0]), leafMaterials[c[0]]));
    });
    tree.name = 'flora-blossom';
    return tree;
  }
  // Level 2's hiding bushes: two shapes shared by six bushes, one draw each. Same .56 footprint.
  function bushes() {
    var out = [];
    [[[0, .27, 0, .29], [.23, .19, .1, .24], [-.2, .2, .16, .23], [-.03, .19, -.24, .23]], [[-.06, .25, .04, .27], [.2, .24, -.1, .25], [.08, .17, .25, .2], [-.24, .17, -.13, .21]]].forEach(function (clumps, k) {
      var blossoms = [];
      function build(hull) {
        var set = clumps.map(function (c) { return [c[0], c[1], c[2], c[3] * (hull ? 1.13 : 1)]; });
        return foliage(new Soup(), set, set, { seed: 401 + k * 7, low: -.05, high: .5, squash: .92, bush: true, hull: hull, blossoms:blossoms }).geometry();
      }
      var g = build(false);
      g.userData.blossoms = blossoms;
      g.userData.hull = build(true); // only the silhouette needs ink in the film
      out.push(g);
    });
    return { shapes: out, material: sway(tinted(0x6fae6a, { emissive: 0x0c1a0c, side: T.DoubleSide }), 'still') };
  }
  // Smooth, scalloped boughs. The snow follows each branch and rounds
  // over its edge, leaving a dark band of needles underneath.
  function pine() {
    var s = new Soup(), dark = [.155, .31, .31], pale = [.86, .92, 1], bark = [.36, .24, .19];
    limb(s, [[0, -.05, 0, .16], [0, .06, 0, .1], [.01, .3, 0, .075], [0, .8, 0, .05], [0, 1.45, 0, .02]], 12, .1, 41);
    for (var i = 0; i < s.size(); i++) s.set(i, bark.map(function (c) { return c * s.tone[i * 3]; }));
    [.62, .53, .425, .31, .19].forEach(function (R, k) {
      var from = s.size(), y = [.24, .5, .77, 1.04, 1.28][k], rise = k === 4 ? .38 : .34;
      var n = 8 - k, profile = [[0, 1], [.21, .94], [.53, .57], [.78, .31], [.92, .18], [1, .01], [.94, -.12], [.65, -.06], [0, .22]];
      loft(s, n * 6, profile.length - 1, function (j, c, d, a) {
        var wave = .5 + .5 * Math.cos(n * a + k * 4), e = profile[j][0], tip = e * e * wave;
        var r = R * (e * .88 + .12 * tip);
        return [r * c, y + rise * profile[j][1] - .095 * tip, r * d];
      }, true, true);
      s.shade(from, function (x, yy, z, nx, ny) {
        var t = .64 + .4 * smooth(-.65, .6, ny);
        var frost = smooth(.05, .68, ny + .16 * noise(5 * x, k, 5 * z) + .65 * smooth(1.32, 1.55, yy));
        return [[t * lerp(dark[0], pale[0], frost), t * lerp(dark[1], pale[1], frost), t * lerp(dark[2], pale[2], frost)]];
      });
    });
    var from = s.size();
    loft(s, 20, 4, function (j, c, d) {
      var a = j * .42;
      return [.3 * Math.sin(a) * c, .11 * Math.cos(a) - .03, .28 * Math.sin(a) * d];
    }, true, false);
    s.shade(from, function () { return [[.54, .58, .65]]; });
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
    rim: Object.freeze(RIM.map(Object.freeze)),
    // True where no rim boulder stands within pad of (x, z).
    open: function (x, z, pad) { return !RIM.some(function (q) { return Math.hypot(x - q[0], z - q[1]) < Math.max(q[2], q[4]) + pad; }); },
    // The island body. Same outline, depth and flat top as the cylinders and cone it replaces.
    island: function () {
      return {
        turf: turf(new Soup(), 5, .25, .5, 144, [.16, .31, .46, .6, .74, .87, .985], 1).geometry('turf'),
        soil: soil(4.985, 4.6, .12, .99, 112, 3).geometry('soil'),
        rock: crag(4.75, 5.45, 112, 26, 4, -.86).geometry('rock')
      };
    },
    floater: function () {
      var cap = turf(new Soup(), .72, .09, .3, 32, [.62, .95], 6);
      [[-.3, .2, .21], [.3, .26, .16], [.12, -.32, .24]].forEach(function (p, i) { tuft(cap, p[0], .09, p[1], p[2], 4, 50 + i, true); });
      return { cap: cap.geometry('turf'), rock: crag(.7, 1.4, 32, 10, 8, 0).geometry('rock') };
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
