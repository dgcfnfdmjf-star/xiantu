'use strict';
// The single self-contained HTML (scripts/single-file.py) opened straight from disk (file://, like a phone file manager):
// no request other than the page itself, the Blender cats come from the embedded models on level 2, level 7 boots with
// ?level=7, and there are no page errors. Run after build.py + single-file.py:
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/single-file-browser.cjs [file] [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const FILE = path.resolve(process.argv[2] || path.resolve(__dirname, '../site/healing-game-single/index.html'));
const OUT = path.resolve(process.argv[3] || path.resolve(__dirname, '../../../output/playwright/single-file'));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  assert.ok(fs.statSync(FILE).size <= 24 * 1024 * 1024, 'single file <= 24 MB');
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const errors = [], requests = [];
  const open = async (query, save) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('request', r => { const u = r.url(); if (!u.startsWith('data:') && !u.startsWith('blob:') && u.split('?')[0] !== pathToFileURL(FILE).href) requests.push(u); });
    if (save) await page.addInitScript(s => { if (sessionStorage.getItem('sf')) return; sessionStorage.setItem('sf', '1'); for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, save);
    await page.goto(pathToFileURL(FILE).href + query);
    await page.locator('#start').click(); await page.waitForTimeout(2500);
    return { context, page };
  };
  try {
    let { context, page } = await open('');
    assert.equal(await page.evaluate(() => window.__journey.state().level), 1, 'fresh: level 1');
    await page.screenshot({ path: path.join(OUT, 'single-l1-390x844.png') });
    await context.close();
    ({ context, page } = await open('?level=2', { hg_level2_unlocked: '1', 'healingGarden.kittens.v1': { total: 3, level: 2 } }));
    assert.equal(await page.evaluate(() => window.__journey.state().level), 2);
    await page.waitForFunction(() => window.__kittens.list.some(k => k.catModel || k.catVisual), null, { timeout: 20000 });
    await page.screenshot({ path: path.join(OUT, 'single-l2-cats-390x844.png') });
    await context.close();
    ({ context, page } = await open('?level=7'));
    assert.equal(await page.evaluate(() => window.__journey.state().level), 7, '?level=7 boots level 7');
    await page.waitForSelector('.l7-layer');
    await page.screenshot({ path: path.join(OUT, 'single-l7-390x844.png') });
    await context.close();
    assert.deepEqual(requests, [], 'nothing loaded beside the page');
    assert.deepEqual(errors, [], 'no page errors');
    console.log('single-file-browser: PASS (' + fs.statSync(FILE).size + ' bytes)');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
