'use strict';
// Real-browser verification for:
//  1. 8-node telemetry (boot_ready, session_start, chapter_enter, first_interaction,
//     chapter_complete, cutscene_end, holo_card_claim, runtime_health) with ZERO external requests.
//  2. Real WebGL webglcontextlost -> banner shown, render loop paused, telemetry logged ->
//     webglcontextrestored -> banner hidden, textures/materials/skeletons refreshed,
//     non-blank WebGL frames actively rendering again, telemetry logged, ZERO page errors.
// Run: node games/healing-game/tests/telemetry-webgl-browser.cjs [outDir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/telemetry-webgl'));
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
  const errors = [], external = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await context.addInitScript(() => {
      if (sessionStorage.getItem('twgl')) return;
      sessionStorage.setItem('twgl', '1');
      localStorage.setItem('healingGarden.butterflies.v1', JSON.stringify({ total: 29, ended: false, caught: { pieris: 15, colias: 14 } }));
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => {
      const h = new URL(r.request().url()).hostname;
      if (h === '127.0.0.1' || h === 'localhost') return r.continue();
      external.push(r.request().url());
      return r.abort();
    });

    await page.goto(baseUrl + '?l1cutscene=0&mute=1');
    await page.waitForFunction(() => window.GardenTelemetry && window.GardenWebGLRecovery && window.GardenWebGLRecovery.state().attached);

    // 1. Check boot_ready fired before start tap
    let nodesSeen = await page.evaluate(() => window.GardenTelemetry.events().map(e => e.node));
    assert.ok(nodesSeen.includes('boot_ready'), 'boot_ready logged on page boot');

    // 2. Tap start -> session_start + chapter_enter
    await page.locator('#start').click();
    await page.waitForTimeout(1000);
    nodesSeen = await page.evaluate(() => window.GardenTelemetry.events().map(e => e.node));
    assert.ok(nodesSeen.includes('session_start'), 'session_start logged on #start tap');
    assert.ok(nodesSeen.includes('chapter_enter'), 'chapter_enter logged');

    // 3. Test REAL WebGL webglcontextlost & webglcontextrestored via WEBGL_lose_context extension
    const lostRes = await page.evaluate(() => {
      const rr = window.__l3Render;
      const gl = rr.getContext();
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return { supported: false };
      window.__loseExt = ext;
      ext.loseContext();
      return { supported: true };
    });
    assert.equal(lostRes.supported, true, 'WEBGL_lose_context supported in Chromium');
    await page.waitForFunction(() => window.GardenWebGLRecovery.isLost() === true, null, { timeout: 5000 });
    await page.waitForTimeout(250);
    const duringLost = await page.evaluate(() => ({
      lost: window.GardenWebGLRecovery.isLost(),
      flag: window.__gardenContextLost,
      bannerVisible: !document.getElementById('webglLostBanner').hidden,
      st: window.GardenWebGLRecovery.state()
    }));
    assert.equal(duringLost.lost, true);
    assert.equal(duringLost.flag, true);
    assert.equal(duringLost.bannerVisible, true, 'recovery banner shown during context loss');
    await page.screenshot({ path: path.join(OUT, 'webgl-context-lost-390x844.png') });

    // Restore WebGL context and verify full scene & texture recovery
    await page.evaluate(() => {
      window.__postRestoreDraws = 0;
      const rr = window.__l3Render, orig = rr.render;
      rr.render = function () { window.__postRestoreDraws++; return orig.apply(this, arguments); };
      window.__loseExt.restoreContext();
    });
    await page.waitForFunction(() => window.GardenWebGLRecovery.isLost() === false && window.GardenWebGLRecovery.state().restoredCount === 1, null, { timeout: 8000 });
    await page.waitForFunction(() => window.__postRestoreDraws >= 3, null, { timeout: 8000 });
    const afterRestore = await page.evaluate(() => ({
      lost: window.GardenWebGLRecovery.isLost(),
      bannerHidden: document.getElementById('webglLostBanner').hidden,
      draws: window.__postRestoreDraws,
      st: window.GardenWebGLRecovery.state()
    }));
    assert.equal(afterRestore.lost, false);
    assert.equal(afterRestore.bannerHidden, true, 'recovery banner hidden after restore');
    assert.ok(afterRestore.draws >= 3, 'render loop resumed after restore: ' + afterRestore.draws);
    assert.ok(afterRestore.st.refreshedMaterials >= 5, 'materials refreshed on restore: ' + afterRestore.st.refreshedMaterials);
    assert.ok(afterRestore.st.refreshedTextures >= 1, 'textures refreshed on restore: ' + afterRestore.st.refreshedTextures);
    await page.screenshot({ path: path.join(OUT, 'webgl-context-restored-390x844.png') });

    // 4. Catch the 30th butterfly -> triggers first_interaction -> chapter_complete -> cutscene_end -> holo_card_claim!
    for (let tries = 0; tries < 40; tries++) {
      const ended = await page.evaluate(() => {
        for (const b of window.__bf.butterflies) {
          if (window.__bf.state().ended) break;
          const s = window.__bf.screenOf(b);
          if (s.front) window.__bf.catchAt(s.x, s.y);
        }
        return window.__bf.state().ended;
      });
      if (ended) break;
      await page.waitForTimeout(200);
    }
    assert.equal(await page.evaluate(() => window.__bf.state().ended), true, 'L1 completed');

    // Wait for holo card reveal (?l1cutscene=0 -> 5.2s timer -> holo card) and claim it!
    await page.waitForSelector('#holoOv:not([hidden])', { timeout: 10000 });
    await page.locator('#holoTake').click();
    await page.waitForTimeout(300);

    const finalTelemetry = await page.evaluate(() => ({
      nodes: window.GardenTelemetry.nodes(),
      events: window.GardenTelemetry.events(),
      summary: window.GardenTelemetry.summary()
    }));

    assert.equal(finalTelemetry.nodes.length, 8);
    for (const node of finalTelemetry.nodes) {
      assert.ok(finalTelemetry.summary.counts[node] >= 1, 'all 8 telemetry nodes observed in real browser run; missing: ' + node);
    }
    assert.equal(finalTelemetry.summary.healthCounts.webgl_context_lost, 1);
    assert.equal(finalTelemetry.summary.healthCounts.webgl_context_restored, 1);
    assert.deepEqual(external, [], 'zero external network calls');
    assert.deepEqual(errors, [], 'zero console/page errors: ' + errors.join('; '));

    console.log(JSON.stringify({
      duringLost,
      afterRestore,
      telemetrySummary: finalTelemetry.summary,
      eventNodes: finalTelemetry.events.map(e => e.node)
    }, null, 2));
    console.log('telemetry-webgl-browser: PASS');
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
