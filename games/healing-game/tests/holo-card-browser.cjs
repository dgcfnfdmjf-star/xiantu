'use strict';
// Holographic keepsake card, level 6 (「雪灯归林 · SAR」) on the built page. Synthetic saves only (one kitten from done).
//  F. real clear, film plays through its face frame -> end card -> 轻触继续 -> holo reveal (film still as the face, tilt by
//     drag, shader running) -> 收下 -> #snowEnding exactly once, same save + S.holo.owned [6]; album (卡册 tab and the
//     收藏 entry): 7 slots (card 7 since V9.7), 1 owned, viewer opens without re-granting; 重看 -> skip -> reveal again, no duplicate, no XP.
//  O. ?l6cutscene=0: old 7 s finale -> 跳过 -> reveal -> 收下 -> #snowEnding once.
//  R. reduced motion at 360x780: reveal at once (no fly-in), still grants; one-line labels at 360px; album at 360x780.
//  G. garbage S.holo in an old save normalises to an empty album; the rest of the save loads unchanged.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/holo-card-browser.cjs [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/holo-card'));
const MIME = { '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
const KEY = 'healingGarden.journey.v1';
const saves = extra => ({
  'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
  [KEY]: Object.assign({ completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 3] }, snow: { lit: [0, 1, 2, 3, 4, 5], home: ['orange', 'calico', 'black'] } }, extra || {})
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
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const fresh = async (viewport, extra, save) => {
    const context = await browser.newContext(Object.assign({ viewport: viewport || { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, extra || {}));
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.addInitScript(s => {
      if (sessionStorage.getItem('holo')) return;
      sessionStorage.setItem('holo', '1');
      localStorage.setItem('hg_level2_unlocked', '1');
      for (const k in s) localStorage.setItem(k, JSON.stringify(s[k]));
    }, save || saves());
    return { context, page };
  };
  const clear = async page => {
    await page.locator('#start').click(); await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__journey.state().level), 6);
    await page.evaluate(() => { window.__cardOpens = 0; const end = document.getElementById('snowEnding'); let was = end.hidden;
      new MutationObserver(() => { if (was && !end.hidden) window.__cardOpens++; was = end.hidden; }).observe(end, { attributes: true, attributeFilter: ['hidden'] }); });
    const p = await page.evaluate(() => { const W = GardenClip.world, v = new THREE.Vector3(); W.island.getObjectByName('snow-kitten-tabby').getWorldPosition(v); v.y += .25; v.project(W.camera);
      return { x: (v.x + 1) * innerWidth / 2, y: (1 - v.y) * innerHeight / 2 }; });
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForFunction(() => !window.SnowChapter.debug().kittens.some(k => k.walking), null, { timeout: 30000 });
    await page.waitForTimeout(300);
  };
  const cardShown = page => page.evaluate(() => !document.getElementById('snowEnding').hidden);
  const opens = page => page.evaluate(() => new Promise(r => setTimeout(() => r(window.__cardOpens), 50)));
  const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  const holo = page => page.evaluate(() => window.__holoCards.state());
  const waitHolo = page => page.waitForSelector('#holoOv:not([hidden])', { timeout: 5000 });
  const fits = page => page.evaluate(() => ['holoEyebrow', 'holoHead', 'holoNote', 'holoTake'].map(id => document.getElementById(id)).concat([...document.querySelectorAll('#holoOv .hc-title, #holoOv .hc-no')]).map(e => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { t: e.textContent, h: r.height, lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, l: r.left, r: r.right, sw: e.scrollWidth, cw: e.clientWidth }; }));
  const checkFits = (list, W) => { for (const f of list) { assert.ok(f.l >= 0 && f.r <= W && f.sw <= f.cw + 1, 'fits ' + W + 'px: ' + JSON.stringify(f)); assert.ok(f.h < f.lh * 1.6 + 30, 'one line: ' + JSON.stringify(f)); } };
  try {
    /* ---- F: the film, its face, reveal, 收下, album, 重看 ---- */
    let { context, page } = await fresh();
    await page.goto(url + '?mute=1');
    await clear(page);
    const save0 = await saved(page), xp0 = await page.evaluate(() => __journey.state().xp);
    assert.ok(save0.completed.includes(6), 'clear saved before the film'); assert.deepEqual(save0.holo, { owned: [] }, 'old save gains an empty album');
    await page.waitForFunction(() => window.__l6Cutscene.staged(), null, { timeout: 8000 });
    await page.evaluate(() => window.__l6Cutscene.seek(36.6)); // let the film run through its face frame (37.5 s)
    await page.waitForFunction(() => window.__holoCards.faceSource(6) === 'film', null, { timeout: 15000 });
    await page.evaluate(() => window.__l6Cutscene.skip()); await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.__holoCards.playing()), false, 'no card during the film');
    await page.locator('#l6csGo').click();
    await waitHolo(page);
    assert.equal(await cardShown(page), false, 'holo before #snowEnding'); assert.equal(await opens(page), 0);
    assert.equal(await page.evaluate(() => window.GardenJourney.blocked()), true, 'reveal counts as an open dialog');
    await page.waitForTimeout(1500);
    let st = await holo(page);
    assert.equal(st.mode, 'reveal'); assert.equal(st.level, 6); assert.equal(st.face, 'film'); assert.ok(st.pr <= 1.5); assert.ok(st.anchors >= 5);
    assert.deepEqual(st.owned, [], 'not granted before 收下');
    const face = await page.evaluate(() => { const c = document.querySelector('#holoOv .hc-face'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0, warm = 0;
      for (let i = 0; i < d.length; i += 4 * 53) { s += d[i] + d[i + 1] + d[i + 2]; n++; if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 140) warm++; } return { mean: s / n / 3, warm }; });
    assert.ok(face.mean > 25 && face.warm > 0, 'the face is a lit film still (lantern/window amber present): ' + JSON.stringify(face));
    const foil = await page.evaluate(() => { const c = document.querySelector('#holoOv .hc-foil'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; });
    assert.ok(foil > 3, 'holo shader pass is drawing: ' + foil);
    const box = await page.locator('#holoOv .hc-stage').boundingBox();
    assert.ok(box.width >= 250 && box.height >= 350, 'card readable on a phone: ' + JSON.stringify(box));
    checkFits(await fits(page), 390);
    await page.screenshot({ path: path.join(OUT, 'holo-l6-390x844.png') });
    // Tilt by dragging: the card follows the finger.
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 90, cy - 20, { steps: 6 }); await page.waitForTimeout(500);
    st = await holo(page); assert.ok(st.drag > 0.9 && st.tilt.ry > 15, 'drag tilts right: ' + JSON.stringify(st.tilt));
    await page.mouse.move(cx - 90, cy + 20, { steps: 8 }); await page.waitForTimeout(500);
    st = await holo(page); assert.ok(st.tilt.ry < -15, 'drag tilts left: ' + JSON.stringify(st.tilt));
    await page.screenshot({ path: path.join(OUT, 'holo-l6-drag-390x844.png') });
    await page.mouse.up();
    assert.equal(await holo(page).then(s => s.open), true, 'a drag does not take the card');
    await page.locator('#holoTake').click();
    assert.equal(await cardShown(page), true); assert.equal(await opens(page), 1, '#snowEnding exactly once');
    await page.waitForTimeout(500);
    let save1 = await saved(page);
    assert.deepEqual(save1.holo, { owned: [6] }, 'card saved through the journey save');
    assert.deepEqual(save1.completed, save0.completed); assert.deepEqual(save1.snow, save0.snow); assert.equal(await page.evaluate(() => __journey.state().xp), xp0, 'same xp');
    await page.locator('#snowStay').click(); await page.waitForTimeout(300);
    // Album from the menu: 卡册 tab, and the entry at the top of 收藏 (where 📖 雪灯 lands).
    await page.evaluate(() => window.GardenJourney.open('collection')); await page.waitForTimeout(300);
    assert.match(await page.textContent('#journeyPanel .jr-holo-entry'), /闪卡卡册 · 1 \/ 7/);
    await page.locator('#journeyPanel .jr-holo-entry').click(); await page.waitForTimeout(300);
    const slots = await page.evaluate(() => [...document.querySelectorAll('#journeyPanel .hc-slot')].map(s => ({ owned: s.classList.contains('owned'), text: s.textContent, img: !!s.querySelector('img') })));
    assert.equal(slots.length, 7); assert.deepEqual(slots.map(s => s.owned), [false, false, false, false, false, true, false]);
    assert.ok(slots[5].img && /雪灯归林/.test(slots[5].text)); assert.ok(/蝴蝶来信/.test(slots[0].text) && /未获得/.test(slots[0].text));
    await page.screenshot({ path: path.join(OUT, 'album-390x844.png') });
    await page.locator('#journeyPanel .hc-slot.owned').click(); await waitHolo(page); await page.waitForTimeout(900);
    st = await holo(page); assert.equal(st.mode, 'view'); assert.equal(await page.textContent('#holoTake'), '放回');
    await page.screenshot({ path: path.join(OUT, 'album-view-390x844.png') });
    await page.locator('#holoTake').click(); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__holoCards.playing()), false);
    assert.equal(await page.isVisible('#journeyPanel'), true, 'back in the album');
    assert.deepEqual((await saved(page)).holo, { owned: [6] }, 'viewing never re-grants');
    await page.locator('#journeyClose').click(); await page.waitForTimeout(300);
    // 重看: the film again, skip, reveal again, no duplicate, no xp.
    await page.locator('#snowFinale').click(); await page.waitForTimeout(500);
    await page.locator('#l6csSkip').click(); await page.waitForTimeout(700); await page.locator('#l6csGo').click();
    await waitHolo(page); assert.equal(await cardShown(page), false);
    await page.locator('#holoTake').click();
    assert.equal(await opens(page), 2); await page.waitForTimeout(400);
    save1 = await saved(page); assert.deepEqual(save1.holo, { owned: [6] }, 'replay never duplicates');
    assert.equal(await page.evaluate(() => __journey.state().xp), xp0);
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    await context.close();

    /* ---- O: ?l6cutscene=0 ---- */
    ({ context, page } = await fresh());
    await page.goto(url + '?l6cutscene=0&mute=1');
    await clear(page);
    await page.locator('#snowSkip').click();
    await waitHolo(page); assert.equal(await cardShown(page), false);
    await page.waitForTimeout(600);
    assert.equal((await holo(page)).face, 'live', 'no film: an in-game still of the island');
    await page.locator('#holoTake').click();
    assert.equal(await cardShown(page), true); assert.equal(await opens(page), 1);
    await page.waitForTimeout(400); assert.deepEqual((await saved(page)).holo, { owned: [6] });
    await context.close();

    /* ---- R: reduced motion at 360x780 ---- */
    ({ context, page } = await fresh({ width: 360, height: 780 }, { reducedMotion: 'reduce' }));
    await page.goto(url + '?mute=1');
    await clear(page);
    await waitHolo(page);
    st = await holo(page); assert.equal(st.reduced, true); assert.equal(await page.evaluate(() => document.getElementById('holoOv').className), '', 'no fly-in');
    await page.waitForTimeout(800);
    checkFits(await fits(page), 360);
    await page.screenshot({ path: path.join(OUT, 'holo-l6-360x780.png') });
    await page.locator('#holoTake').click();
    assert.equal(await cardShown(page), true); await page.waitForTimeout(400);
    assert.deepEqual((await saved(page)).holo, { owned: [6] }, 'reduced motion still grants');
    await page.locator('#snowStay').click();
    await page.evaluate(() => window.GardenJourney.open('cards')); await page.waitForTimeout(300);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#journeyPanel [data-jr-tab]')].filter(b => b.getAttribute('role') === 'tab').map(b => ({ t: b.textContent, sw: b.scrollWidth, cw: b.clientWidth })));
    assert.ok(tabs.some(t => t.t === '卡册') && tabs.every(t => t.sw <= t.cw + 1), 'tabs fit at 360px: ' + JSON.stringify(tabs));
    const slotFit = await page.evaluate(() => [...document.querySelectorAll('#journeyPanel .hc-slot span')].map(s => ({ sw: s.scrollWidth, cw: s.clientWidth })));
    assert.ok(slotFit.every(s => s.sw <= s.cw + 1), 'slot labels fit at 360px');
    await page.screenshot({ path: path.join(OUT, 'album-360x780.png') });
    await context.close();

    /* ---- G: garbage field ---- */
    ({ context, page } = await fresh(null, null, saves({ holo: 'garbage{', snow: { lit: [0, 1, 2, 3, 4, 5], home: ['orange', 'calico', 'black', 'tabby'] }, completed: [1, 2, 3, 4, 5, 6] })));
    await page.goto(url + '?mute=1'); await page.locator('#start').click(); await page.waitForTimeout(1200);
    const g = await page.evaluate(() => __journey.state().progress);
    assert.deepEqual(g.holo, { owned: [] }); assert.ok(g.completed.includes(6)); assert.equal(g.snow.home.length, 4);
    assert.equal(await page.evaluate(() => window.__holoCards.view(6)), false, 'an unowned card cannot be opened');
    await context.close();

    assert.deepEqual(errors, [], 'no page errors');
    console.log('holo-card-browser: PASS');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
