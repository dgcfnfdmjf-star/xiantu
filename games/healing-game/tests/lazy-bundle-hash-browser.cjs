'use strict';
// End-to-end verification for:
//  ② Splitting the 3.5 MB single file into per-chapter lazy chunks with first-screen <= 2.5 MB.
//  ③ Appending ?v=<sha256-8> query hashes to cats/*.glb, audio (nightvoyage-bgm.mp3),
//     L7 images, and all lazy chunks.
// Run: node games/healing-game/tests/lazy-bundle-hash-browser.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png'
};

function sha8(rel) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(SITE, rel))).digest('hex').slice(0, 8);
}

(async () => {
  const served = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(u.pathname);
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.resolve(SITE, rel);
    if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    const buf = fs.readFileSync(file);
    served.push({ rel, search: u.search, v: u.searchParams.get('v'), bytes: buf.length });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
  });
  const errors = [], external = [];

  try {
    // 1. Fresh L1 cold start: verify first-screen <= 2.5 MB and ZERO non-L1 assets requested!
    let context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    let page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => {
      const h = new URL(r.request().url()).hostname;
      if (h === '127.0.0.1' || h === 'localhost') return r.continue();
      external.push(r.request().url());
      return r.abort();
    });
    await page.goto(baseUrl);
    await page.locator('#start').click();
    await page.waitForTimeout(1200);

    const l1Reqs = served.slice();
    const firstScreenBytes = l1Reqs.reduce((s, r) => s + r.bytes, 0);
    assert.ok(firstScreenBytes <= 2_500_000, `first screen must be <= 2.5 MB (got ${firstScreenBytes} bytes)`);
    assert.deepEqual(l1Reqs.map(r => r.rel), ['index.html'], 'L1 first screen loads ONLY index.html: ' + JSON.stringify(l1Reqs));
    await context.close();

    // 2. All-chapters unlocked save: step L1 -> L2 -> L3 -> L4 -> L5 -> L6 -> L7 and verify per-chapter lazy load + ?v=hash!
    served.length = 0;
    context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await context.addInitScript(() => {
      if (sessionStorage.getItem('lazyall')) return;
      sessionStorage.setItem('lazyall', '1');
      localStorage.setItem('hg_level2_unlocked', '1');
      localStorage.setItem('healingGarden.kittens.v1', JSON.stringify({ total: 20, ended: true, level: 1, caught: { orange: 4 }, companions: { orange: 1 } }));
      localStorage.setItem('healingGarden.journey.v1', JSON.stringify({
        completed: [1, 2, 3, 4, 5, 6],
        lamps: [true, true, true],
        chimes: { round: 3 },
        lotus: { light: [3, 3, 3, 3, 3, 3] },
        snow: { lit: [0, 1, 2, 3, 4, 5], home: ['orange', 'calico', 'black', 'tabby'] }
      }));
    });
    page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => {
      const h = new URL(r.request().url()).hostname;
      if (h === '127.0.0.1' || h === 'localhost') return r.continue();
      external.push(r.request().url());
      return r.abort();
    });
    await page.goto(baseUrl);
    await page.locator('#start').click();
    await page.waitForTimeout(800);
    assert.deepEqual(served.map(r => r.rel), ['index.html'], 'unlocked save starting on L1 still loads ONLY index.html');

    const chapterLog = {};
    async function enterAndWait(lv, waitFn) {
      const mark = served.length;
      await page.evaluate(n => window.__kittens.setLevel(n, false), lv);
      await page.waitForFunction(waitFn, null, { timeout: 25000 });
      await page.waitForTimeout(450);
      const delta = served.slice(mark);
      chapterLog['L' + lv] = delta.map(r => `${r.rel}${r.search}`);
      // Verify every single fetched asset carries the exact ?v=<sha8> hash!
      for (const r of delta) {
        assert.equal(r.v, sha8(r.rel), `expected ?v=${sha8(r.rel)} on ${r.rel}, got ${r.search}`);
      }
      return delta;
    }

    const d2 = await enterAndWait(2, () => window.GardenCatModels && window.__kittens.list.some(k => k.catModel));
    assert.ok(d2.some(r => r.rel === 'chunks/cats-runtime.js'), 'L2 lazy-loads chunks/cats-runtime.js');
    assert.ok(d2.some(r => /^cats\/.*-cat\.glb$/.test(r.rel)), 'L2 lazy-loads cats/*.glb with ?v=hash');

    const d3 = await enterAndWait(3, () => window.__voyage && window.__level3fx);
    assert.ok(d3.some(r => r.rel === 'chunks/l3-chapter.js'), 'L3 lazy-loads chunks/l3-chapter.js');
    await page.waitForFunction(() => true);
    await page.waitForTimeout(700);
    const mp3Req = served.find(r => r.rel === 'nightvoyage-bgm.mp3');
    assert.ok(mp3Req, 'L3 loads nightvoyage-bgm.mp3');
    assert.equal(mp3Req.v, sha8('nightvoyage-bgm.mp3'), 'nightvoyage-bgm.mp3 has exact ?v=hash');

    const d4 = await enterAndWait(4, () => window.ChimeChapter && !window.ChimeChapter._stub);
    assert.ok(d4.some(r => r.rel === 'chunks/l4-chapter.js'), 'L4 lazy-loads chunks/l4-chapter.js');

    const d5 = await enterAndWait(5, () => window.LotusChapter && !window.LotusChapter._stub);
    assert.ok(d5.some(r => r.rel === 'chunks/l5-chapter.js'), 'L5 lazy-loads chunks/l5-chapter.js');

    const d6 = await enterAndWait(6, () => window.SnowChapter && !window.SnowChapter._stub && window.SnowChapter.debug().built);
    assert.ok(d6.some(r => r.rel === 'chunks/l6-chapter.js'), 'L6 lazy-loads chunks/l6-chapter.js');

    const d7 = await enterAndWait(7, () => window.SpringChapter && SpringChapter.isActive() && document.querySelector('#springDock'));
    await page.waitForTimeout(600);
    assert.ok(!d7.some(r => r.rel === 'chunks/l7-cutscene.js'), 'gather does not load the film');
    await page.evaluate(() => window.__gardenLazy.ensureCutscene(7).then(f => f.ready()));
    const l7All = served.filter(r => r.rel.startsWith('l7/') || r.rel.startsWith('chunks/l7-'));
    assert.ok(l7All.some(r => r.rel === 'chunks/l7-cutscene.js'), 'L7 film loads on demand');
    assert.ok(l7All.some(r => r.rel === 'chunks/l7-chapter.js'), 'L7 lazy-loads chunks/l7-chapter.js');
    assert.ok(l7All.some(r => r.rel === 'l7/l7-kite.png'), 'L7 lazy-loads l7/l7-kite.png with ?v=hash');
    assert.ok(!l7All.some(r => r.rel.endsWith('.mp3')), 'spring synth needs no recording');
    for (const r of l7All) assert.equal(r.v, sha8(r.rel), `L7 asset hash mismatch for ${r.rel}`);

    assert.deepEqual(external, [], 'zero external requests');
    assert.deepEqual(errors, [], 'zero page/console errors: ' + errors.join('; '));

    console.log(JSON.stringify({
      firstScreenBytes,
      firstScreenMiB: +(firstScreenBytes / 1048576).toFixed(2),
      l1Requests: l1Reqs.map(r => r.rel),
      chapterLog,
      l7HashedAssets: l7All.map(r => `${r.rel}${r.search}`),
      nightvoyageAudio: `${mp3Req.rel}${mp3Req.search}`
    }, null, 2));
    console.log('lazy-bundle-hash-browser: PASS');
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
