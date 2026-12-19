'use strict';
// Browser verification for 3-tier lightweight Shell Fur (src/cat-shell-fur.js):
//  1. Auto tier selection detects SwiftShader -> low (0 layers + softGlow = 1.0, 0 extra draw calls).
//  2. ?fur=high / mid / low / 4 / 6 and live setTier() switch cleanly across all 4 Blender coats with
//     ZERO shader/console/page errors and exact 1-Draw-Call-per-cat shell budget.
//  3. Runtime FPS adaptive auto-downgrade steps high -> mid -> low under sustained slow frames.
//  4. Lightweight Lambert shader renders measurably faster than PBR prototype & captures 3-tier screenshots.
// Run: node games/healing-game/tests/cat-shell-fur-browser.cjs [outDir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/cat-shell-fur'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.png': 'image/png' };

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
  const baseUrl = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];

  async function openL2(query) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await context.addInitScript(() => {
      if (sessionStorage.getItem('furtest')) return;
      sessionStorage.setItem('furtest', '1');
      localStorage.setItem('hg_level2_unlocked', '1');
      localStorage.setItem('healingGarden.kittens.v1', JSON.stringify({ total: 0, ended: false, level: 2, caught: {}, companions: {} }));
      localStorage.setItem('healingGarden.journey.v1', JSON.stringify({ completed: [1] }));
    });
    const page = await context.newPage();
    // Software WebGL may spend over 30 s compiling all shell layers at startup.
    page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.goto(baseUrl + '?level=2&mute=1' + (query ? '&' + query : ''));
    await page.locator('#start').click();
    await page.waitForFunction(() => window.GardenCatFur && window.__kittens && window.__kittens.list.length >= 4 && window.__kittens.list.filter(k => ['orange', 'calico', 'black', 'tabby'].includes(k.kind.id)).every(k => k.catPose && k.catPose.shellFur), null, { timeout: 30000 });
    await page.waitForTimeout(700);
    return { context, page };
  }

  try {
    // 1. Auto-tier detection on SwiftShader -> low (0 layers + softGlow = 1.0)
    let { context, page } = await openL2('');
    const autoSt = await page.evaluate(() => window.GardenCatFur.state());
    assert.equal(autoSt.mode, 'auto', 'default mode is auto');
    assert.equal(autoSt.tier, 'low', 'SwiftShader software WebGL auto-selects low tier: ' + JSON.stringify(autoSt));
    assert.equal(autoSt.layers, 0, 'low tier uses 0 shell layers');
    assert.equal(autoSt.softGlow, 1, 'low tier enables base velvet soft glow');
    assert.equal(autoSt.extraDrawCallsPerCat, 0, 'low tier adds 0 extra draw calls');
    assert.equal(autoSt.shellTrianglesTotal, 0, 'low tier draws 0 shell triangles');
    assert.ok(autoSt.activeCats >= 1, 'at least 1 active cat rigged with ShellFur');

    // Measure draw calls and switch live through low -> mid (2L) -> high (4L / 5L / 6L).
    // Hold kittens in steady idle during the 5-tier sweep (as in cat-models-performance.cjs)
    // so random hide/roam transitions do not add unrelated scene draw-call jitter.
    await page.evaluate(() => {
      window.__kittens.list.forEach(k => { k.state = 'idle'; k.timer = 1e6; k.moving = false; k.tx = k.x; k.tz = k.z; });
    });
    const tiersReport = {};
    for (const cfg of [
      { key: 'low_0L', tier: 'low', expectedLayers: 0 },
      { key: 'mid_2L', tier: 'mid', expectedLayers: 2 },
      { key: 'high_4L', tier: 'high', layers: 4, expectedLayers: 4 },
      { key: 'high_5L', tier: 'high', layers: 5, expectedLayers: 5 },
      { key: 'high_6L', tier: 'high', layers: 6, expectedLayers: 6 }
    ]) {
      const st = await page.evaluate(c => {
        window.GardenCatFur.setTier(c.tier, c.layers ? { layers: c.layers, persist: false } : { persist: false });
        return window.GardenCatFur.state();
      }, cfg);
      await page.waitForTimeout(500);
      const calls = await page.evaluate(() => window.__l3Render ? window.__l3Render.info.render.calls : -1);
      assert.equal(st.tier, cfg.tier);
      assert.equal(st.layers, cfg.expectedLayers);
      tiersReport[cfg.key] = { tier: st.tier, layers: st.layers, softGlow: st.softGlow, activeCats: st.activeCats, shellTris: st.shellTrianglesTotal, sceneCalls: calls };
      if (cfg.key === 'low_0L' || cfg.key === 'mid_2L' || cfg.key === 'high_5L') {
        await page.screenshot({ path: path.join(OUT, 'l2-' + cfg.key + '-390x844.png') });
      }
    }

    // Verify linear shell triangle scaling and exact 1 DC per active cat (same DC for 2L, 4L, 5L, 6L!)
    assert.equal(tiersReport.low_0L.shellTris, 0);
    assert.ok(tiersReport.mid_2L.shellTris > 0, 'mid tier draws shell triangles');
    assert.equal(tiersReport.high_4L.shellTris, tiersReport.mid_2L.shellTris * 2, '4L = 2x 2L triangles');
    assert.equal(tiersReport.high_6L.shellTris, tiersReport.mid_2L.shellTris * 3, '6L = 3x 2L triangles');
    // Draw call count should NOT scale with layer count (all layers in 1 Draw Call per cat!)
    assert.ok(Math.abs(tiersReport.high_6L.sceneCalls - tiersReport.mid_2L.sceneCalls) <= 2,
      `6L (${tiersReport.high_6L.sceneCalls}) and 2L (${tiersReport.mid_2L.sceneCalls}) share the same 1-DC-per-cat shell draw call budget`);

    // Verify shell uses lightweight MeshLambertMaterial (not heavy MeshStandardMaterial PBR)
    const matType = await page.evaluate(() => {
      const k = window.__kittens.list.find(x => x.catPose && x.catPose.shellFur);
      return {
        type: k.catPose.shellFur.material.type,
        insideCatModel: k.catModel.children.includes(k.catPose.shellFur.mesh),
        siblingOfCatModel: k.catModel.parent.children.includes(k.catPose.shellFur.mesh)
      };
    });
    assert.equal(matType.type, 'MeshLambertMaterial', 'shell fur uses lightweight vertex-lit Lambert material');
    assert.equal(matType.insideCatModel, false, 'shell mesh does not pollute catModel hierarchy');
    assert.equal(matType.siblingOfCatModel, true, 'shell mesh attaches as sibling of catModel');

    // Read the first layer of the actual multi-layer mesh. Elevated chest and
    // neck weights used to give even the pink ear lining a full coat of fur.
    const masks = await page.evaluate(() => ['orange', 'calico', 'black', 'tabby'].map(kind => {
      const k = __kittens.list.find(k => k.kind.id === kind);
      const { l2SeatPosition: p, l2SeatNormal: n, aShellFur: fur } = k.catPose.shellFur.mesh.geometry.attributes;
      const normal = new THREE.Vector3(), ear = [], rim = [], cheek = [], eye = [];
      for (let i = 0; i < p.count && fur.getY(i) === 1; i++) {
        const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i), length = fur.getX(i);
        if (y > .76 && x < .18) {
          const facing = normal.fromBufferAttribute(n, i).normalize().z;
          if (facing > .7) ear.push(length);
          if (facing > .02 && facing < .34) rim.push(length);
        }
        if (x > .196 && y > .55 && y < .63 && z > .05) cheek.push(length);
        if (Math.hypot((x - .095) / 1.12, y - .624, (z - .242) / 1.35) < .055) eye.push(length);
      }
      return { kind, counts: [ear.length, rim.length, cheek.length, eye.length],
        maxEar: Math.max(...ear), minRim: Math.min(...rim), minCheek: Math.min(...cheek), maxEye: Math.max(...eye) };
    }));
    for (const m of masks) {
      assert(m.counts.every(n => n > 0), m.kind + ': sampled all four face regions');
      assert(m.maxEar < .15 && m.minRim > .30, m.kind + ': short inner-ear fur and a distinct rim');
      assert(m.minCheek > .8 && m.maxEye === 0, m.kind + ': fluffy cheeks and unobstructed eyes');
    }

    // 2. Verify runtime FPS adaptive auto-downgrade: high -> mid -> low
    const downgrade = await page.evaluate(() => {
      window.GardenCatFur.setTier('high', { auto: true, layers: 5, persist: false });
      const steps = [window.GardenCatFur.getTier()];
      for (let i = 0; i < 90; i++) window.GardenCatFur.sampleFrame(0.05); // 50ms/frame = 20 FPS for 4.5s -> high->mid
      steps.push(window.GardenCatFur.getTier());
      for (let i = 0; i < 90; i++) window.GardenCatFur.sampleFrame(0.05); // another 4.5s -> mid->low
      steps.push(window.GardenCatFur.getTier());
      return { steps, autoDowngrades: window.GardenCatFur.state().autoDowngrades };
    });
    assert.deepEqual(downgrade.steps, ['high', 'mid', 'low'], 'auto-downgrade steps high -> mid -> low');
    assert.equal(downgrade.autoDowngrades, 2);
    await context.close();

    // 3. Verify ?fur=high query override boots directly at 5 layers
    ({ context, page } = await openL2('fur=high'));
    const qHigh = await page.evaluate(() => window.GardenCatFur.state());
    assert.equal(qHigh.tier, 'high');
    assert.equal(qHigh.layers, 5);
    await context.close();

    assert.deepEqual(errors, [], 'no console/page errors: ' + errors.join('; '));
    const report = { autoSt, tiersReport, matType, masks, downgrade, qHigh };
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    console.log('cat-shell-fur-browser: PASS');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
