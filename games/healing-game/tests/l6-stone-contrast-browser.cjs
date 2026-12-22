'use strict';
// Regression check for L6 「雪灯归林」:
// 1. Stepping-stone contact rate (踏石接触率) >= 90% for ALL 4 cats (orange, calico, black, tabby)
//    across their entire walk from waiting spot to cabin home spot, with smooth groundY >= TOP.
// 2. Snow night-glow contrast (雪地夜光对比度): rich moonlit snow ground (not blown-out white),
//    all 4 cats clearly legible against surrounding snow, and unmistakable warm-vs-cool contrast
//    between lit lanterns/path and unlit moonlit snow.
// Run: node games/healing-game/tests/l6-stone-contrast-browser.cjs [outDir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/l6-stone-contrast'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const KEY = 'healingGarden.journey.v1';

function decodePng(buf) {
  let off = 8, w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  assert.equal(bitDepth, 8, '8-bit PNG expected');
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  assert.ok(bpp === 3 || bpp === 4, 'RGB/RGBA PNG expected');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const pixels = Buffer.alloc(w * h * 4);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (f === 1) v = (v + a) & 255;
      else if (f === 2) v = (v + b) & 255;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) v = (v + paeth(a, b, c)) & 255;
      cur[i] = v;
    }
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4, si = x * bpp;
      pixels[di] = cur[si]; pixels[di + 1] = cur[si + 1]; pixels[di + 2] = cur[si + 2];
      pixels[di + 3] = bpp === 4 ? cur[si + 3] : 255;
    }
    prev.set(cur);
  }
  return { w, h, pixels };
}

function lum(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

function regionStats(img, cx, cy, r) {
  let n = 0, sumL = 0, sumR = 0, sumG = 0, sumB = 0, maxL = 0, minL = 255;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(img.w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(img.h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
      const i = (y * img.w + x) * 4;
      const rv = img.pixels[i], gv = img.pixels[i + 1], bv = img.pixels[i + 2];
      const l = lum(rv, gv, bv);
      sumL += l; sumR += rv; sumG += gv; sumB += bv;
      if (l > maxL) maxL = l;
      if (l < minL) minL = l;
      n++;
    }
  }
  return n ? { n, meanL: sumL / n, meanR: sumR / n, meanG: sumG / n, meanB: sumB / n, maxL, minL } : null;
}

function catContrast(img, box) {
  const pad = 10;
  const bx0 = Math.max(0, Math.floor(box.minX)), bx1 = Math.min(img.w - 1, Math.ceil(box.maxX));
  const by0 = Math.max(0, Math.floor(box.minY)), by1 = Math.min(img.h - 1, Math.ceil(box.maxY));
  const rx0 = Math.max(0, bx0 - pad), rx1 = Math.min(img.w - 1, bx1 + pad);
  const ry0 = Math.max(0, by0 - pad), ry1 = Math.min(img.h - 1, by1 + pad);
  let bgSum = 0, bgN = 0;
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      if (x >= bx0 - 2 && x <= bx1 + 2 && y >= by0 - 2 && y <= by1 + 2) continue;
      const i = (y * img.w + x) * 4;
      bgSum += lum(img.pixels[i], img.pixels[i + 1], img.pixels[i + 2]);
      bgN++;
    }
  }
  const bgL = bgN ? bgSum / bgN : 128;
  let fgSum = 0, absDiff = 0, fgN = 0, maxDiff = 0;
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      const i = (y * img.w + x) * 4;
      const l = lum(img.pixels[i], img.pixels[i + 1], img.pixels[i + 2]);
      const d = Math.abs(l - bgL);
      fgSum += l; absDiff += d; if (d > maxDiff) maxDiff = d; fgN++;
    }
  }
  return { fgPx: fgN, meanFgLum: +(fgSum / Math.max(1, fgN)).toFixed(1), meanBgLum: +bgL.toFixed(1), meanAbsContrast: +(absDiff / Math.max(1, fgN)).toFixed(1), peakContrast: +maxDiff.toFixed(1) };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.resolve(SITE, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await context.addInitScript(saves => {
      if (sessionStorage.getItem('l6sc')) return;
      sessionStorage.setItem('l6sc', '1');
      localStorage.setItem('hg_level2_unlocked', '1');
      for (const k in saves) localStorage.setItem(k, JSON.stringify(saves[k]));
    }, {
      'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
      [KEY]: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 3] }, snow: { lit: [], home: [] } }
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.goto(url + '?level=6&l6cutscene=0&holo=0&mute=1');
    await page.locator('#start').click();
    await page.waitForFunction(() => window.SnowChapter && window.SnowChapter.debug().built && window.SnowChapter.debug().kittens.every(k => k.model), null, { timeout: 30000 });
    await page.waitForTimeout(800);

    // 1. Capture unlit snow baseline
    const unlitPng = await page.screenshot({ path: path.join(OUT, 'l6-unlit-390x844.png') });
    const unlitImg = decodePng(unlitPng);
    const unlitSnowPt = await page.evaluate(() => {
      const W = GardenClip.world, v = new THREE.Vector3(-2.6, 0.25, 1.4);
      W.island.localToWorld(v); v.project(W.camera);
      return { x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 };
    });
    const snowUnlitStats = regionStats(unlitImg, unlitSnowPt.x, unlitSnowPt.y, 16);

    // 2. Light all 6 lanterns in order
    for (let i = 0; i < 6; i++) {
      const pt = await page.evaluate(idx => {
        const W = GardenClip.world, o = W.island.getObjectByName('snow-lantern-' + idx), v = new THREE.Vector3();
        o.getWorldPosition(v); v.y += 0.25; v.project(W.camera);
        return { x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 };
      }, i);
      await page.touchscreen.tap(pt.x, pt.y);
      await page.waitForTimeout(180);
    }
    await page.waitForTimeout(1400);
    assert.equal(await page.evaluate(() => window.SnowChapter.debug().lit.every(Boolean)), true, 'all 6 lanterns lit');

    // 3. Measure all-lit snow night-glow contrast & per-cat contrast
    const litPng = await page.screenshot({ path: path.join(OUT, 'l6-all-lit-390x844.png') });
    const litImg = decodePng(litPng);
    const targets = await page.evaluate(() => {
      const W = GardenClip.world, T = THREE, D = window.SnowChapter.debug();
      const box2d = obj => {
        const b = new T.Box3().setFromObject(obj);
        let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        for (let dx of [b.min.x, b.max.x]) for (let dy of [b.min.y, b.max.y]) for (let dz of [b.min.z, b.max.z]) {
          const p = new T.Vector3(dx, dy, dz).project(W.camera);
          const sx = (p.x + 1) * innerWidth / 2, sy = (1 - p.y) * innerHeight / 2;
          if (sx < minX) minX = sx; if (sy < minY) minY = sy; if (sx > maxX) maxX = sx; if (sy > maxY) maxY = sy;
        }
        return { minX, minY, maxX, maxY };
      };
      const cats = D.kittens.map(k => {
        const root = W.island.getObjectByName('snow-kitten-' + k.id);
        const vis = root.getObjectByName('BlenderCatVisual') || root;
        return { id: k.id, box: box2d(vis) };
      });
      const lanterns = D.lanterns.map((_, i) => {
        const o = W.island.getObjectByName('snow-lantern-' + i), v = new T.Vector3();
        o.getWorldPosition(v); v.y += 0.2; v.project(W.camera);
        return { i, x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 };
      });
      const snowPt = new T.Vector3(-2.6, 0.25, 1.4); W.island.localToWorld(snowPt); snowPt.project(W.camera);
      return { cats, lanterns, snowPt: { x: (snowPt.x + 1) * innerWidth / 2, y: (1 - snowPt.y) * innerHeight / 2 }, stoneCount: D.stones.length };
    });

    const snowLitStats = regionStats(litImg, targets.snowPt.x, targets.snowPt.y, 16);
    const lanternPeaks = targets.lanterns.map(l => {
      const st = regionStats(litImg, l.x, l.y, 12);
      return { i: l.i, maxL: +st.maxL.toFixed(1), meanL: +st.meanL.toFixed(1), warmBias: +(st.meanR - st.meanB).toFixed(1) };
    });
    const catContrasts = {};
    for (const c of targets.cats) catContrasts[c.id] = catContrast(litImg, c.box);

    // 4. Walk all 4 cats home one by one, sampling stepping-stone contact every animation frame
    await page.evaluate(() => {
      window.__walkLog = {};
      const orig = window.SnowChapter.update;
      window.SnowChapter.update = function (dt, t) {
        orig.apply(this, arguments);
        const d = window.SnowChapter.debug();
        const stones = d.stones || [];
        for (const k of d.kittens) {
          if (!k.walking) continue;
          const entry = window.__walkLog[k.id] || (window.__walkLog[k.id] = { frames: 0, onStone: 0, minY: 99, maxY: -99 });
          entry.frames++;
          let hit = false;
          for (let i = 0; i < stones.length; i++) {
            const s = stones[i];
            if (Math.hypot(k.x - s[0], k.z - s[1]) <= s[2] + 0.04) { hit = true; break; }
          }
          if (hit) entry.onStone++;
          const root = GardenClip.world.island.getObjectByName('snow-kitten-' + k.id);
          if (root) {
            if (root.position.y < entry.minY) entry.minY = root.position.y;
            if (root.position.y > entry.maxY) entry.maxY = root.position.y;
          }
        }
      };
    });

    // Tap all 4 kittens in sequence (they walk simultaneously along the lit stepping stones!)
    for (const id of ['orange', 'calico', 'black', 'tabby']) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const st = await page.evaluate(cid => {
          const k = window.SnowChapter.debug().kittens.find(x => x.id === cid);
          if (!k || k.walking || !k.waiting) return { done: true };
          const W = GardenClip.world, o = W.island.getObjectByName('snow-kitten-' + cid), v = new THREE.Vector3();
          o.getWorldPosition(v); v.y += 0.25; v.project(W.camera);
          return { done: false, x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 };
        }, id);
        if (st.done) break;
        await page.touchscreen.tap(st.x, st.y);
        await page.waitForTimeout(250);
      }
    }
    await page.waitForFunction(() => {
      const ks = window.SnowChapter.debug().kittens;
      return ks.length === 4 && ks.every(k => !k.walking && !k.waiting);
    }, null, { timeout: 90000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, 'l6-all-home-390x844.png') });

    const walkMetrics = await page.evaluate(() => {
      const out = {};
      for (const [id, v] of Object.entries(window.__walkLog || {})) {
        out[id] = { frames: v.frames, onStone: v.onStone, stonePct: +(v.onStone * 100 / Math.max(1, v.frames)).toFixed(1), minY: +v.minY.toFixed(4), maxY: +v.maxY.toFixed(4) };
      }
      return out;
    });

    const report = {
      stoneCount: targets.stoneCount,
      snowUnlit: { meanL: +snowUnlitStats.meanL.toFixed(1), coolBias: +(snowUnlitStats.meanB - snowUnlitStats.meanR).toFixed(1) },
      snowLit: { meanL: +snowLitStats.meanL.toFixed(1), coolBias: +(snowLitStats.meanB - snowLitStats.meanR).toFixed(1) },
      lanternPeaks,
      catContrasts,
      walkMetrics
    };
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));

    // Assertions:
    assert.ok(report.snowLit.meanL <= 160 && report.snowLit.meanL >= 65, 'moonlit snow ground luminance in rich night range (65..160): ' + report.snowLit.meanL);
    assert.ok(report.snowLit.coolBias >= 15, 'snow night base has cool blue tint: ' + report.snowLit.coolBias);
    for (const lp of lanternPeaks) {
      assert.ok(lp.maxL - report.snowLit.meanL >= 55, `lantern ${lp.i} glow peak pops over night snow (${lp.maxL} vs ${report.snowLit.meanL})`);
    }
    for (const id of ['orange', 'calico', 'black', 'tabby']) {
      assert.ok(catContrasts[id].meanAbsContrast >= 26, `cat ${id} meanAbsContrast >= 26: ${catContrasts[id].meanAbsContrast}`);
      assert.ok(catContrasts[id].peakContrast >= 50, `cat ${id} peakContrast >= 50: ${catContrasts[id].peakContrast}`);
      assert.ok(walkMetrics[id] && walkMetrics[id].frames >= 30, `cat ${id} walked smoothly`);
      assert.ok(walkMetrics[id].stonePct >= 90, `cat ${id} stepping-stone contact >= 90%: ${walkMetrics[id].stonePct}%`);
      assert.ok(walkMetrics[id].minY >= 0.25, `cat ${id} never sinks below island TOP`);
    }
    assert.deepEqual(errors, [], 'no page errors');
    console.log('l6-stone-contrast-browser: PASS');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
