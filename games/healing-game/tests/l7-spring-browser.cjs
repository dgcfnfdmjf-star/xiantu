'use strict';
// Level 7 「鸢鸢春信」 on the built V9.7 page, 390x844 phone viewport, real touch / mouse input, synthetic saves only.
//  P. old V9.6 save with level 6 cleared: 选关 row 07 is open, 前往 boots level 7 under the start screen; the whole chapter is
//     played by input (tap the three parts, drag the paper onto the frame, tap the ribbon, hold + swipe up three times,
//     then the kite flies the rings and the stars; the chapter's own assist steers it after 8 s, so no aiming is needed);
//     the clear is saved before the film, the film plays (seek), its end card -> 继续 -> holo card 7 「暮色春信」 (face painted
//     from the chapter art) -> 收下 -> the album shows 7 / 7 slots with card 7 owned; L1-L6 progress is untouched.
//  R. reload: level 7 still cleared, card 7 still owned, 选关 says 已完成, closing the album replays from 拾鸢.
//  F. a fresh save: ?level=7 boots level 7 for that page load (direct entry), without it the game opens on level 1 and
//     level 7 is locked; an old save with the level-6 kittens level reloads without the 猫咪存档 corrupt notice.
//  B. levels 1 and 6 still boot; no page errors anywhere.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/l7-spring-browser.cjs [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/l7-spring'));
const MIME = { '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
const KEY = 'healingGarden.journey.v1';
const l6Done = () => ({
  'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
  [KEY]: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 3] },
    snow: { lit: [0, 1, 2, 3, 4, 5], home: ['orange', 'calico', 'black', 'tabby'] }, holo: { owned: [1, 2, 3, 4, 5, 6] } }
});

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
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const fresh = async save => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.addInitScript(s => {
      if (sessionStorage.getItem('l7')) return; sessionStorage.setItem('l7', '1');
      if (!s) return;
      localStorage.setItem('hg_level2_unlocked', '1');
      for (const k in s) localStorage.setItem(k, JSON.stringify(s[k]));
    }, save || null);
    return { context, page };
  };
  const start = async page => { await page.locator('#start').click(); await page.waitForTimeout(1500); };
  const lv = page => page.evaluate(() => window.__journey.state().level);
  const saved = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  const st = page => page.evaluate(() => window.HGL7Spring.getState());
  const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '-390x844.png') });
  const notice = page => page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
  const center = (page, sel) => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  const waitStage = (page, s, ms) => page.waitForFunction(s => window.HGL7Spring.getState() && window.HGL7Spring.getState().stage === s, s, { timeout: ms || 15000 });
  const t0 = Date.now(), log = m => console.log('[' + ((Date.now() - t0) / 1000).toFixed(1) + 's] ' + m);
  try {
    /* ---- P: old save, level 6 cleared -> 选关 07 -> play level 7 by input ---- */
    let { context, page } = await fresh(l6Done());
    await page.goto(base + '?level=6&l6cutscene=0');
    await start(page);
    assert.equal(await lv(page), 6, 'old save opens on level 6');
    assert.ok(!/猫咪存档/.test(await notice(page)), 'a level-6 kittens save is no longer reported as corrupt');
    assert.equal(await page.evaluate(() => window.GardenJourney.unlocked(7)), true, 'level 7 unlocks after level 6');
    await page.evaluate(() => document.getElementById('kitLevelBtn').click());
    await page.waitForSelector('#journeyPanel:not([hidden])');
    const row = await page.evaluate(() => { const b = document.querySelector('[data-jr-go="7"]'); return b && { dis: b.disabled, h: b.closest('section').querySelector('h3').textContent, p: b.closest('section').textContent }; });
    assert.ok(row && !row.dis && row.h === '07 · 鸢鸢春信', '选关 row 07 is open: ' + JSON.stringify(row));
    await shot(page, 'l7-journey-row');
    await page.locator('[data-jr-go="7"]').click();
    await page.waitForSelector('.l7-layer', { timeout: 5000 });
    assert.equal(await lv(page), 7);
    assert.equal((await st(page)).stage, 'gather');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('modes')).display), 'none', 'level 1-3 tools hide');
    // the top bar (音乐 / 选关) stays above the chapter layer
    const topOk = await page.evaluate(() => { const b = document.getElementById('kitLevelBtn'), r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
    assert.ok(topOk, '选关 stays tappable over level 7');
    await page.waitForTimeout(600);
    await shot(page, 'l7-1-gather');
    log('gather');
    for (const id of ['frame', 'paper', 'ribbon']) {
      const p = await center(page, '.l7-item[data-id="' + id + '"]');
      await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(250);
    }
    assert.deepEqual((await saved(page)).spring.items.sort(), ['frame', 'paper', 'ribbon'], 'parts saved through the journey save');
    await waitStage(page, 'mend');
    await page.waitForTimeout(900);
    await shot(page, 'l7-2-mend');
    log('mend');
    const paper = await center(page, '.l7-paper'), frame = await center(page, '.l7-frame');
    await page.mouse.move(paper.x, paper.y); await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(paper.x + (frame.x - paper.x) * i / 12, paper.y + (frame.y - paper.y) * i / 12); await page.waitForTimeout(16); }
    await page.mouse.up();
    await page.waitForSelector('.l7-bow.ready', { timeout: 4000 });
    await page.waitForTimeout(300);
    const bow = await center(page, '.l7-bow');
    await page.touchscreen.tap(bow.x, bow.y);
    await waitStage(page, 'launch');
    await page.waitForTimeout(800);
    log('launch');
    for (let k = 0; k < 4 && (await st(page)).stage === 'launch'; k++) {
      await page.waitForTimeout(800);
      await page.mouse.move(195, 600); await page.mouse.down(); await page.waitForTimeout(400);
      if (k === 0) await shot(page, 'l7-3-launch-hold');
      for (let i = 1; i <= 6; i++) { await page.mouse.move(195, 600 - i * 20); await page.waitForTimeout(16); }
      await page.mouse.up();
      await page.waitForTimeout(1500);
    }
    await waitStage(page, 'soar', 8000);
    log('soar');
    await page.waitForTimeout(2500);
    await shot(page, 'l7-4-soar');
    await page.waitForFunction(() => window.HGL7Spring.getState().rings >= 2, null, { timeout: 60000 });
    await shot(page, 'l7-4b-soar-rings');
    log('rings 2');
    await waitStage(page, 'post', 120000);
    log('post');
    await page.waitForTimeout(1500);
    await shot(page, 'l7-5-post');
    await page.waitForFunction(() => window.HGL7Host.phase() === 'film', null, { timeout: 150000 });
    log('film');
    /* clear saved before the film (the film waits for the committed write, like levels 1-6) */
    await page.waitForFunction(() => window.HGL7Cutscene.busy(), null, { timeout: 5000 });
    const s1 = await saved(page);
    assert.ok(s1.spring && s1.spring.cleared, 'clear saved before the film: ' + JSON.stringify(s1).slice(0, 600) + ' live: ' + JSON.stringify(await page.evaluate(() => window.__journey.state().progress.spring)));
    assert.equal(s1.spring.cleared, true); assert.equal(s1.spring.done, true); assert.equal(s1.spring.clears, 1);
    assert.ok(s1.spring.bestMs > 0);
    assert.deepEqual(s1.snow.lit, [0, 1, 2, 3, 4, 5], 'level 6 progress untouched');
    assert.ok(s1.completed.includes(7), 'journey completed gains 7');
    assert.equal(await page.evaluate(() => window.GardenJourney.blocked()), true, 'the film counts as a dialog');
    await page.waitForTimeout(3000);
    await shot(page, 'l7-6-film-start');
    await page.evaluate(() => window.HGL7Cutscene.seek(20)); await page.waitForTimeout(700);
    await shot(page, 'l7-6b-film-kittens');
    await page.evaluate(() => window.HGL7Cutscene.seek(40)); await page.waitForTimeout(700);
    await shot(page, 'l7-6c-film-wide');
    await page.evaluate(() => window.HGL7Cutscene.seek(47)); await page.waitForTimeout(900);
    await shot(page, 'l7-6d-film-title');
    await page.evaluate(() => window.HGL7Cutscene.seek(51.5)); await page.waitForTimeout(1200);
    await shot(page, 'l7-7-film-card');
    const btn = await center(page, '.l7f-card-btn');
    await page.touchscreen.tap(btn.x, btn.y);
    await page.waitForSelector('#holoOv:not([hidden])', { timeout: 5000 });
    const hs = await page.evaluate(() => window.__holoCards.state());
    assert.equal(hs.level, 7); assert.equal(hs.mode, 'reveal'); assert.equal(hs.face, 'film', 'card 7 face painted from the chapter art');
    assert.equal(await page.evaluate(() => document.querySelector('#holoOv .hc-title').textContent), '暮色春信 · SAR');
    await page.waitForTimeout(1800);
    await shot(page, 'l7-8-holo-card');
    await page.locator('#holoTake').click();
    await page.waitForSelector('#journeyPanel:not([hidden])', { timeout: 5000 });
    await page.waitForTimeout(500);
    const album = await page.evaluate(() => ({ slots: document.querySelectorAll('#journeyContent [data-holo-card], #journeyContent .hc-slot').length, text: document.getElementById('journeyContent').textContent }));
    log('album ' + JSON.stringify(album.slots));
    assert.ok(/7\s*\/\s*7/.test(album.text), 'album says 7 / 7: ' + album.text.slice(0, 200));
    await shot(page, 'l7-9-album');
    const s2 = await saved(page);
    assert.deepEqual(s2.holo.owned, [1, 2, 3, 4, 5, 6, 7], 'card 7 joins the album once');
    assert.equal(await page.evaluate(() => window.HGL7Host.active()), false);
    await context.close();

    /* ---- R: reload keeps the clear; closing the album -> replay from 拾鸢 ---- */
    ({ context, page } = await fresh(Object.assign(l6Done(), { [KEY]: s2, 'healingGarden.kittens.v1': { total: 20, ended: true, level: 7 } })));
    await page.goto(base);
    await start(page);
    assert.equal(await lv(page), 7, 'remembered level 7 reopens without ?level=7');
    await page.waitForSelector('.l7-layer', { timeout: 5000 });
    assert.equal((await st(page)).stage, 'gather', 'a cleared chapter replays from 拾鸢');
    assert.ok(!/猫咪存档/.test(await notice(page)), 'a level-7 kittens save is valid');
    await page.evaluate(() => document.getElementById('kitLevelBtn').click());
    await page.waitForSelector('#journeyPanel:not([hidden])');
    const row2 = await page.evaluate(() => document.querySelector('[data-jr-go="7"]').closest('section').textContent);
    assert.ok(/已完成/.test(row2) && /3 \/ 3 封春信/.test(row2), '选关 row 07 cleared: ' + row2);
    await page.evaluate(() => document.querySelector('[data-jr-tab="collection"]').click());
    const coll = await page.evaluate(() => document.getElementById('journeyContent').textContent);
    assert.ok(/闪卡卡册 · 7 \/ 7/.test(coll) && /春信手记/.test(coll), '收藏: 7 / 7 and 春信手记: ' + coll.slice(0, 160));
    await shot(page, 'l7-10-collection');
    const s3 = await saved(page);
    assert.equal(s3.spring.cleared, true); assert.deepEqual(s3.holo.owned, [1, 2, 3, 4, 5, 6, 7]);
    // leave level 7 from 选关: the overlay goes away, level 6 comes back
    await page.evaluate(() => document.querySelector('[data-jr-tab="journey"]').click());
    await page.locator('[data-jr-go="6"]').click();
    await page.waitForTimeout(800);
    assert.equal(await lv(page), 6);
    assert.equal(await page.evaluate(() => !!document.querySelector('.l7-layer') || window.HGL7Host.active()), false, 'level 7 leaves cleanly');
    assert.equal(await page.evaluate(() => window.GardenAudio.isMusicOn()), true);
    await context.close();

    /* ---- F: fresh saves ---- */
    ({ context, page } = await fresh(null));
    await page.goto(base + '?level=7');
    await start(page);
    assert.equal(await lv(page), 7, '?level=7 boots level 7 on a fresh save');
    await page.waitForSelector('.l7-layer', { timeout: 5000 });
    await page.waitForTimeout(500);
    await shot(page, 'l7-11-fresh-direct');
    await context.close();
    ({ context, page } = await fresh(null));
    await page.goto(base);
    await start(page);
    assert.equal(await lv(page), 1, 'a fresh save opens on level 1');
    assert.equal(await page.evaluate(() => window.GardenJourney.unlocked(7)), false, 'level 7 is locked on a fresh save');
    assert.equal(await page.evaluate(() => !!document.querySelector('.l7-layer')), false);
    await page.evaluate(() => window.__kittens.setLevel(7)); await page.waitForTimeout(300);
    assert.equal(await lv(page), 1, 'setLevel(7) refuses while locked');
    await shot(page, 'l1-fresh');
    await context.close();

    /* ---- B: level 6 still boots and plays its own chapter ---- */
    ({ context, page } = await fresh(l6Done()));
    await page.goto(base + '?level=6');
    await start(page);
    assert.equal(await lv(page), 6);
    assert.equal(await page.evaluate(() => window.SnowChapter.isActive()), true, 'level 6 chapter active');
    assert.equal(await page.evaluate(() => !!document.querySelector('.l7-layer')), false);
    await shot(page, 'l6-boot');
    await context.close();

    assert.deepEqual(errors, [], 'no page errors');
    console.log('l7-spring-browser: PASS (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
