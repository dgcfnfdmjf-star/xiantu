// Northern palette and cutouts. Adapted from the project's southern ink brushes.
// Texture generation uses a private seed, independent from encounters and drops.
const { floor, max, min, abs, PI, sin, cos, sqrt } = Math;
const tau = PI * 2;
const clamp = (x, a, b) => max(a, min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
export function paper(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}
export function fill(c, color) {
  c.fillStyle = color;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
}
export function dot(c, x, y, rx, ry, color, tilt = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, tau);
  c.fill();
}
export function stroke(c, color, size, points) {
  c.beginPath();
  c.strokeStyle = color;
  c.lineWidth = size;
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.stroke();
}
export function wash(c, x, y, rx, ry, color) {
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

export function paints({ material, random, pick }) {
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

  function roofTiles() {
    const c = paper(512);
    fill(c, '#28405e');
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 8; i++) {
        const x = i * 64,
          y = j * 64;
        const g = c.createLinearGradient(x, 0, x + 64, 0);
        for (const [u, col] of [
          [0, '#f0f8ff'],
          [0.08, '#adcadf'],
          [0.16, '#506888'],
          [0.6, '#7b9bb6'],
          [0.83, '#bcd6e7'],
          [0.92, '#7a97b7'],
          [1, '#e6f6ff']
        ])
          g.addColorStop(u, col);
        c.fillStyle = g;
        c.fillRect(x, y, 64, 64);
        const shade = c.createLinearGradient(0, y, 0, y + 64);
        shade.addColorStop(0, '#213f6950');
        shade.addColorStop(0.25, '#101c2820');
        shade.addColorStop(0.9, '#ecf8dc15');
        shade.addColorStop(0.94, '#d9ead65a');
        shade.addColorStop(1, '#435c7e');
        c.fillStyle = shade;
        c.fillRect(x, y, 64, 64);
        c.fillStyle = pick(['#17324019', '#b7c7b613', '#32464730']);
        c.fillRect(x, y, 64, 64);
      }
    }
    // Snow lodges on the ridges, leaving little tongues of glazed blue tile.
    for (let i = 0; i < 360; i++) {
      const x = random(0, 512),
        y = random(0, 512);
      dot(c, x, y, random(5, 29), random(4, 14), '#f1f9ff62', -0.22);
    }
    grain(c, 8);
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
    fill(c, '#607892');
    for (let row = 0; row < 8; row++) {
      for (let i = -1; i < 4; i++) {
        const x = i * 128 + (row % 2) * 64,
          y = row * 64;
        c.fillStyle = pick(['#a1bace', '#9ab0cb', '#bed2df', '#849db7', '#98aec2']);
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
    fill(c, '#e3e2d6');
    for (let i = 0; i < 1200; i++)
      dot(c, random(0, 256), random(0, 256), random(0.3, 8), random(0.3, 12), '#5845310a');
    grain(c, 9);
    return c;
  }
  function lattice() {
    const c = paper(256, 384);
    const g = c.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, '#6e4931');
    g.addColorStop(0.34, '#ffecb5');
    g.addColorStop(0.72, '#ffb955');
    g.addColorStop(1, '#99532e');
    fill(c, g);
    c.strokeStyle = '#762e23';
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

  const signs = new Map();
  function plaque(name, vertical = false) {
    const key = name + vertical;
    if (signs.has(key)) return signs.get(key);
    const c = vertical ? paper(128, 384) : paper(512, 144);
    const w = c.canvas.width,
      h = c.canvas.height;
    fill(c, '#142438');
    c.strokeStyle = '#dfb971';
    c.lineWidth = 5;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 2;
    c.strokeRect(12, 12, w - 24, h - 24);
    c.font = 'bold ' + (vertical ? 81 : 98) + 'px ' + '"STKaiti","KaiTi","Noto Serif CJK SC",serif';
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillStyle = '#ffdf92';
    [...name].forEach((glyph, i) => {
      const t = (i + 0.5) / name.length;
      c.fillText(
        glyph,
        vertical ? w / 2 : w * (0.06 + t * 0.88),
        vertical ? h * (0.06 + t * 0.88) : h * 0.52
      );
    });
    const sign = material(c, false);
    signs.set(key, sign);
    return sign;
  }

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
  const pineInk = ['#0e2539', '#17334b', '#245268', '#407086', '#95bace', '#d0e6ed'];
  const cherryInk = ['#47182a', '#78263a', '#ad2b45', '#e14453', '#ff8a83', '#ffdbb2'];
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
      for (let j = 0; j < 15; j++) {
        const dx = random(-r, r),
          dy = random(-r * 0.69, r * 0.27);
        const col = colors[clamp(shade + floor(random(0.1, 2.4) - dy / r), 0, 5)];
        dot(
          c,
          xx + dx,
          yy + dy,
          random(1, r * 0.29),
          random(0.8, blossom ? 3.2 : 2.4),
          col,
          random(-1.2, 1.2)
        );
      }
    }
    for (let i = 0; i < 130; i++) {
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
      const u = clamp(xx, 1.35 * w, 640 - w * 1.35),
        v = max(yy, h * 1.42 + 8);
      leaves(c, u, v, w, h, ink);
      // Snow banks sit just above the dark needle clusters.
      for (let j = 0; j < (pineTree ? 44 : 12); j++) {
        const t = random(-0.92, 0.92),
          dx = u + w * t;
        const dy = v - h * sqrt(1 - t * t) + random(-0.08, 0.38) * h;
        const r = random(0.09, 0.29) * w;
        dot(c, dx, dy, r, r * 0.54, '#96b5d2', -0.1);
        dot(c, dx, dy - r * 0.22, r, r * 0.49, pick(['#d5e5f3', '#f6fcff', '#fffaf1']), -0.12);
      }
    }
    for (let j = 0; j < 4; j++) branch(c, 320, 665, 320 + random(-59, 53), 695, random(4, 10));
    return material(c, false, true);
  }

  function sprigs() {
    const c = paper(192, 128);
    for (let i = 0; i < 74; i++) {
      const x = random(15, 177),
        y = random(17, 104) + abs(x - 96) * 0.18;
      stroke(c, pick(['#37627a', '#87a9bf', '#34576b']), random(2, 4), [
        [96 + (x - 96) * 0.54, 128],
        [x, y]
      ]);
      dot(c, x, y, 4, 10, pick(['#5b99a8', '#72b3bd', '#caebef', '#8fd3e2']), 0.8 - x / 126);
      if (i % 5 === 0) dot(c, x, y - 6, 4, 5, pick(['#e54938', '#ffab75', '#ffe287']));
    }
    return material(c, false, true);
  }
  function springs() {
    const c = paper(512);
    fill(c, '#23859b');
    for (let i = 0; i < 550; i++)
      wash(
        c,
        random(0, 512),
        random(0, 512),
        random(8, 115),
        random(3, 52),
        pick(['#adeeda35', '#113e7548', '#70f2fa55'])
      );
    for (let i = 0; i < 500; i++) {
      const x = random(0, 512),
        y = random(0, 512),
        s = random(2, 27);
      stroke(c, '#e2ffff71', random(0.5, 2), [
        [x, y],
        [x + s, y + random(-3, 3)]
      ]);
    }
    grain(c, 6);
    return material(c, false);
  }
  function sigil(isGate) {
    const c = paper(512);
    c.translate(256, 256);
    const grad = c.createRadialGradient(0, 0, 0, 0, 0, 251);
    grad.addColorStop(0, isGate ? '#ffffff' : '#98bacb');
    grad.addColorStop(0.49, isGate ? '#6bdcff' : '#8cadcb');
    grad.addColorStop(0.9, isGate ? '#385f9c' : '#556883');
    grad.addColorStop(1, '#213450');
    dot(c, 0, 0, 250, 250, grad);
    c.strokeStyle = isGate ? '#c9ffff' : '#ffdfa1';
    for (const r of [24, 50, 112, 151, 172, 211, 222, 241]) {
      c.lineWidth = r === 211 ? 6 : 2;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.stroke();
    }
    for (let i = 0; i < 12; i++) {
      c.rotate(tau / 12);
      c.beginPath();
      c.moveTo(0, 31);
      c.bezierCurveTo(0, 76, 64, 84, 0, 151);
      c.bezierCurveTo(-64, 84, 0, 76, 0, 31);
      c.stroke();
      for (const s of [-1, 1])
        stroke(c, c.strokeStyle, 4, [
          [s * 6, 191],
          [s * 34, 191]
        ]);
      dot(c, 0, 160, 5, 5, '#fff7db');
    }
    return material(c, false, true);
  }
  const trees = [treeInk(pineInk), treeInk(pineInk), treeInk(cherryInk)];
  return {
    plain: material(),
    flat: material(null, false),
    tiles: material(roofTiles()),
    wood: material(timber()),
    bricks: material(stonework()),
    cliff: material(crag()),
    lime: material(plaster()),
    windowPane: material(lattice(), false),
    plaque,
    trees,
    flower: sprigs(),
    water: springs(),
    seal: sigil(false),
    portal: sigil(true)
  };
}
