'use strict';
// Item 9: holographic keepsake cards for levels 4-5 (「晨风铃谷 / 月汐莲湾 · SAR」) on the built page + the full 6-card album.
//  F. per level: real clear -> the film runs through its face frame (an in-game still becomes the card face) -> 跳过 ->
//     轻触继续 -> that level's holo reveal (own rim, eyebrow, cue, one-line labels at 390) -> 收下 -> the original
//     #bfEnding / #kitEnding / #starEnding exactly once; level save unchanged by the card, XP unchanged, journey S.holo
//     gains n (written through the journey save). Replay: a second reveal re-shows the card, no duplicate, cont once.
//  O. per level: ?lNcutscene=0 (the old timer / straight card) still reveals the card first, then the card once.
//  R. reduced motion at 360x780 (level 1): still grants; labels fit one line at 360px.
//  A. album: an owned 1/2/3/6 save shows four faces, 4-5 locked silhouettes; the viewer never re-grants. 390x844 stills.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/holo-card-l4l5-browser.cjs [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/holo-card-l4l5'));
const MIME = { '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
const JKEY = 'healingGarden.journey.v1';
const LEVELS = {
  4: { cs: '__l4Cutscene', go: '#l4csGo', card: 'chimeEnding', byClass: false, key: JKEY, title: '晨风铃谷', sound: 'morningChime',
    saves: { 'healingGarden.kittens.v1': { total: 20, ended: true, level: 4, caught: { orange: 20 } }, [JKEY]: { caught: { dew: 2, peach: 2, amber: 2, moon: 2, violet: 2, tide: 2 }, lamps: [true, true, true], completed: [1, 2, 3], decor: [false, true, false], chimes: { round: 2, step: 3, found: [] } } } },
  5: { cs: '__l5Cutscene', go: '#l5csGo', card: 'lotusEnding', byClass: false, key: JKEY, title: '月汐莲湾', sound: 'moonLotus',
    saves: { 'healingGarden.kittens.v1': { total: 20, ended: true, level: 5 }, [JKEY]: { completed: [1, 2, 3, 4], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 2] } } } }
};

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
  const errors = [], report = {};
  const fresh = async (saves, viewport, extra) => {
    const context = await browser.newContext(Object.assign({ viewport: viewport || { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, extra || {}));
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.addInitScript(s => {
      if (sessionStorage.getItem('holo45')) return;
      sessionStorage.setItem('holo45', '1');
      localStorage.setItem('hg_level2_unlocked', '1');
      for (const k in s) localStorage.setItem(k, JSON.stringify(s[k]));
    }, saves);
    return { context, page };
  };
  // Count how often the level's original completion card opens.
  const watchCard = (page, L) => page.evaluate(([id, byClass]) => {
    window.__cardOpens = 0; const el = document.getElementById(id), up = () => byClass ? !el.classList.contains('hidden') : !el.hidden; let was = up();
    new MutationObserver(() => { const u = up(); if (u && !was) window.__cardOpens++; was = u; }).observe(el, { attributes: true });
  }, [L.card, L.byClass]);
  const cardUp = (page, L) => page.evaluate(([id, byClass]) => { const el = document.getElementById(id); return byClass ? !el.classList.contains('hidden') : !el.hidden; }, [L.card, L.byClass]);
  const opens = page => page.evaluate(() => new Promise(r => setTimeout(() => r(window.__cardOpens), 50)));
  const holo = page => page.evaluate(() => window.__holoCards.state());
  const journey = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), JKEY);
  const levelSave = (page, L) => page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k) || 'null'); if (d) delete d.holo; return JSON.stringify(d); }, L.key);
  const fits = page => page.evaluate(() => ['holoEyebrow', 'holoHead', 'holoNote', 'holoTake'].map(id => document.getElementById(id)).concat([...document.querySelectorAll('#holoOv .hc-title, #holoOv .hc-no')]).map(e => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { t: e.textContent, h: r.height, lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, l: r.left, r: r.right, sw: e.scrollWidth, cw: e.clientWidth }; }));
  const checkFits = (list, W) => { for (const f of list) { assert.ok(f.l >= 0 && f.r <= W && f.sw <= f.cw + 1, 'fits ' + W + 'px: ' + JSON.stringify(f)); assert.ok(f.h < f.lh * 1.6 + 30, 'one line: ' + JSON.stringify(f)); } };
  const clear = { 4: page => page.locator('#chimeKey5').click(), 5: page => page.locator('#lotusNote1').click() };
  const start = async (page, n) => {
    await page.locator('#start').click(); await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__journey.state().level), n, 'on level ' + n);
  };
  const take = async (page, n) => {
    await page.waitForSelector('#holoOv:not([hidden])', { timeout: 9000 });
    const s = await holo(page);
    assert.equal(s.level, n); assert.equal(s.mode, 'reveal');
    await page.locator('#holoTake').click();
    assert.equal(await page.evaluate(() => window.__holoCards.playing()), false);
  };
  const faces = {};
  try {
    for (const n of [4, 5]) {
      const L = LEVELS[n];
      /* ---- F: film -> face -> reveal -> 收下 -> original card once; replay ---- */
      let { context, page } = await fresh(L.saves);
      await page.goto(url + '?mute=1');
      await start(page, n);
      await watchCard(page, L);
      await clear[n](page);
      await page.waitForFunction(cs => window[cs].staged() && window[cs].playing(), L.cs, { timeout: 15000 });
      const faceAt = await page.evaluate(n => HoloRules.card(n).faceAt, n);
      await page.evaluate(([cs, t]) => window[cs].seek(t), [L.cs, faceAt - 0.6]);
      await page.waitForFunction(n => window.__holoCards.faceSource(n) === 'film', n, { timeout: 15000 });
      await page.evaluate(cs => window[cs].skip(), L.cs);
      await page.waitForTimeout(800);
      assert.equal(await page.evaluate(() => window.__holoCards.playing()), false, 'no card before 轻触继续');
      const save0 = await levelSave(page, L), xp0 = await page.evaluate(() => __journey.state().xp);
      await page.locator(L.go).tap();
      await page.waitForSelector('#holoOv:not([hidden])', { timeout: 5000 });
      assert.equal(await cardUp(page, L), false, 'original card waits for the holo card');
      assert.equal(await page.evaluate(() => window.GardenJourney.blocked()), true, 'the card counts as an open dialog');
      let s = await holo(page);
      assert.equal(s.level, n); assert.equal(s.face, 'film', 'face is a still of the film');
      assert.equal(s.sound, L.sound);
      assert.equal(await page.locator('#holoOv .hc-title').innerText(), L.title + ' · SAR');
      assert.equal(await page.locator('#holoOv .hc-no').innerText(), 'No.00' + n);
      const rim = await page.evaluate(() => getComputedStyle(document.getElementById('holoOv')).getPropertyValue('--hc-r3').trim());
      assert.equal(rim, await page.evaluate(n => HoloRules.card(n).rim[2], n), 'level rim applied');
      // One renderer: the card never makes a WebGL context; its particle/sparkle canvases stay at pixel ratio <= 1.5.
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('#holoOv canvas')].filter(c => !c.getContext('2d')).length), 0, 'every card canvas is 2D (no second WebGL context)');
      const gl = await page.evaluate(() => [...document.querySelectorAll('#holoOv .hc-pb, #holoOv .hc-pf, #holoOv .hc-spark')].map(c => ({ w: c.width, cw: c.offsetWidth })));
      for (const c of gl) assert.ok(c.cw === 0 || c.w <= c.cw * 1.5 + 2, 'canvas pixel ratio <= 1.5: ' + JSON.stringify(c));
      await page.waitForTimeout(1700);
      checkFits(await fits(page), 390);
      const take0 = await page.locator('#holoTake').boundingBox();
      assert.ok(take0.height >= 44 && take0.width >= 120, '收下 is a big thumb target: ' + JSON.stringify(take0));
      await page.screenshot({ path: path.join(OUT, 'holo-l' + n + '-390x844.png') });
      // Drag tilt.
      const box = await page.locator('#holoOv .hc-card, #holoOv .hc-front').first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.2, { steps: 6 }); await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT, 'holo-l' + n + '-drag-390x844.png') });
      await page.mouse.up();
      faces[n] = await page.evaluate(n => { const k = JSON.parse(localStorage.getItem('healingGarden.holoFaces.v1') || '{}'); return k[n] || null; }, n);
      await page.locator('#holoTake').click();
      await page.waitForTimeout(600);
      assert.equal(await cardUp(page, L), true, 'original card follows 收下');
      assert.equal(await opens(page), 1, 'original card exactly once');
      assert.equal(await levelSave(page, L), save0, 'level save unchanged by the card');
      assert.equal(await page.evaluate(() => __journey.state().xp), xp0, 'the card gives no XP');
      assert.deepEqual((await journey(page)).holo.owned, [n], 'granted through the journey save');
      // Shader stopped when hidden: no frames run while the overlay is closed.
      assert.equal(await page.evaluate(() => window.__holoCards.playing()), false);
      // Replay: a second reveal shows the card again; no duplicate; its continuation runs once.
      await page.evaluate(n => { window.__again = 0; window.__holoCards.reveal(n, () => window.__again++); }, n);
      await take(page, n);
      assert.equal(await page.evaluate(() => window.__again), 1);
      await page.waitForTimeout(500);
      assert.deepEqual((await journey(page)).holo.owned, [n], 'replay never duplicates');
      assert.equal(await opens(page), 1);
      report['F' + n] = { face: s.face, xp: xp0, take: take0 };
      await context.close();

      /* ---- O: ?lNcutscene=0 (the old short finale -> its timer) still gives the card first ---- */
      ({ context, page } = await fresh(L.saves));
      await page.goto(url + '?mute=1&l' + n + 'cutscene=0');
      await start(page, n);
      await watchCard(page, L);
      await clear[n](page);
      await page.waitForSelector('#holoOv:not([hidden])', { timeout: 12000 });
      assert.equal(await cardUp(page, L), false);
      assert.equal(await page.evaluate(cs => window[cs].state(), L.cs), 'idle', 'no film');
      await take(page, n);
      await page.waitForTimeout(400);
      assert.equal(await cardUp(page, L), true); assert.equal(await opens(page), 1);
      await page.waitForTimeout(400);
      assert.deepEqual((await journey(page)).holo.owned, [n]);
      await context.close();

      /* ---- R: reduced motion at 360x780: card first, still grants; one-line labels at 360 ---- */
      ({ context, page } = await fresh(L.saves, { width: 360, height: 780 }, { reducedMotion: 'reduce' }));
      await page.goto(url + '?mute=1');
      await start(page, n);
      await watchCard(page, L);
      await clear[n](page);
      await page.waitForSelector('#holoOv:not([hidden])', { timeout: 9000 });
      s = await holo(page);
      assert.equal(s.reduced, true); assert.equal(s.level, n);
      assert.equal(await cardUp(page, L), false);
      checkFits(await fits(page), 360);
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, 'holo-l' + n + '-reduced-360x780.png') });
      await page.locator('#holoTake').click();
      await page.waitForTimeout(500);
      assert.equal(await opens(page), 1);
      assert.deepEqual((await journey(page)).holo.owned, [n], 'reduced motion still grants');
      await context.close();
    }

    /* ---- A: the full album: all six owned (faces of 4-5 seeded from the runs above), at 390x844 and 360x780 ---- */
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 780 }]) {
      const saves = { 'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
        [JKEY]: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 3] }, holo: { owned: [6, 5, 4, 3, 2, 1, 1, 9] } },
        'healingGarden.holoFaces.v1': faces };
      const { context, page } = await fresh(saves, vp);
      await page.goto(url + '?mute=1');
      await page.locator('#start').click(); await page.waitForTimeout(1200);
      assert.deepEqual(await page.evaluate(() => window.__journey.state().progress.holo.owned), [1, 2, 3, 4, 5, 6], 'normalised, all six');
      assert.equal(await page.evaluate(() => window.__holoCards.openAlbum()), true);
      await page.waitForTimeout(400);
      const slots = await page.evaluate(() => [...document.querySelectorAll('.hc-album .hc-slot')].map(e => (e.classList.contains('owned') ? 'own:' : 'lock:') + e.querySelector('span').firstChild.textContent));
      assert.deepEqual(slots, ['own:蝴蝶来信', 'own:猫咪午后', 'own:星灯夜航', 'own:晨风铃谷', 'own:月汐莲湾', 'own:雪灯归林', 'lock:暮色春信']);
      // Seven slots (card 7 is still locked here) fit the screen width, titles on one line.
      const geo = await page.evaluate(() => [...document.querySelectorAll('.hc-album .hc-slot')].map(e => { const r = e.getBoundingClientRect(), sp = e.querySelector('span'); return { l: r.left, r: r.right, w: r.width, sw: sp.scrollWidth, cw: sp.clientWidth }; }));
      for (const g of geo) assert.ok(g.l >= 0 && g.r <= vp.width && g.w >= 70 && g.sw <= g.cw + 1, 'album slot fits ' + vp.width + ': ' + JSON.stringify(g));
      assert.equal(await page.locator('.hc-album .hc-slot.owned img').count(), Object.values(faces).filter(Boolean).length, 'seeded faces show');
      await page.screenshot({ path: path.join(OUT, 'album-all-' + vp.width + 'x' + vp.height + '.png') });
      if (vp.width === 390) for (const n of [4, 5]) {
        await page.locator('[data-holo-card="' + n + '"]').click();
        await page.waitForSelector('#holoOv:not([hidden])');
        const s = await holo(page);
        assert.equal(s.mode, 'view'); assert.equal(s.level, n);
        assert.equal(await page.locator('#holoTake').innerText(), '放回');
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(OUT, 'album-view-l' + n + '-390x844.png') });
        await page.locator('#holoTake').click();
        await page.waitForTimeout(200);
      }
      assert.deepEqual(await page.evaluate(() => window.__journey.state().progress.holo.owned), [1, 2, 3, 4, 5, 6], 'viewer never re-grants');
      await context.close();
    }
    assert.deepEqual(errors, [], 'no page errors');
    console.log(JSON.stringify({ pass: true, report, shots: OUT }));
  } catch (e) {
    console.error(e); console.error(JSON.stringify({ errors })); process.exitCode = 1;
  } finally {
    await browser.close(); server.close();
  }
})();
