'use strict';
// Holographic keepsake cards for levels 1-3 (「蝴蝶来信 / 猫咪午后 / 星灯夜航 · SAR」) on the built page. Synthetic saves only.
//  F. per level: real clear -> the film runs through its face frame (an in-game still becomes the card face) -> 跳过 ->
//     轻触继续 -> that level's holo reveal (own rim, eyebrow, cue, one-line labels at 390) -> 收下 -> the original
//     #bfEnding / #kitEnding / #starEnding exactly once; level save unchanged by the card, XP unchanged, journey S.holo
//     gains n (written through the journey save). Replay: a second reveal re-shows the card, no duplicate, cont once.
//  O. per level: ?lNcutscene=0 (the old timer / straight card) still reveals the card first, then the card once.
//  R. reduced motion at 360x780 (level 1): still grants; labels fit one line at 360px.
//  A. album: an owned 1/2/3/6 save shows four faces, 4-5 locked silhouettes; the viewer never re-grants. 390x844 stills.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/holo-card-l1l3-browser.cjs [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/holo-card-l1l3'));
const MIME = { '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
const JKEY = 'healingGarden.journey.v1';
const LEVELS = {
  1: { cs: '__l1Cutscene', go: '#l1csGo', card: 'bfEnding', byClass: true, key: 'healingGarden.butterflies.v1', title: '蝴蝶来信',
    saves: { 'healingGarden.butterflies.v1': { total: 29, ended: false, caught: { pieris: 12, colias: 9, monarch: 8 } } } },
  2: { cs: '__l2Cutscene', go: '#l2csGo', card: 'kitEnding', byClass: true, key: 'healingGarden.kittens.v1', title: '猫咪午后',
    saves: { 'healingGarden.kittens.v1': { level: 2, total: 19, ended: false, caught: { orange: 3, calico: 2, black: 2, white: 1, tabby: 2 }, companions: {} }, [JKEY]: { completed: [1] } } },
  3: { cs: '__l3Cutscene', go: '#l3csGo', card: 'starEnding', byClass: false, key: JKEY, title: '星灯夜航',
    saves: { 'healingGarden.kittens.v1': { total: 20, ended: true, level: 3, caught: { orange: 20 } }, [JKEY]: { caught: { dew: 6, amber: 3, violet: 1 }, charge: 4, lamps: [true, true, false], completed: [1, 2], decor: [true, true, true] } } }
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
      if (sessionStorage.getItem('holo13')) return;
      sessionStorage.setItem('holo13', '1');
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
  // The real clears (the same calls a tap makes).
  const clear = {
    1: async page => {
      for (let tries = 0; tries < 60; tries++) {
        const ended = await page.evaluate(() => { for (const b of window.__bf.butterflies) { if (window.__bf.state().ended) break; const s = window.__bf.screenOf(b); if (s.front) window.__bf.catchAt(s.x, s.y); } return window.__bf.state().ended; });
        if (ended) return; await page.waitForTimeout(200);
      }
      throw Error('could not catch the 30th point');
    },
    2: async page => {
      for (let round = 0; round < 8; round++) {
        let t = null;
        for (let tries = 0; tries < 40 && !t; tries++) {
          t = await page.evaluate(() => __kittens.list.filter(k => !k.dead && k.state !== 'hug').map(k => __kittens.screenOf(k))
            .find(q => q.y > 280 && q.y < 660 && q.x > 12 && q.x < 378 && document.elementFromPoint(q.x, q.y)?.tagName === 'CANVAS'));
          if (!t) await page.waitForTimeout(200);
        }
        if (!t) throw Error('no visible kitten');
        await page.touchscreen.tap(t.x, t.y);
        const u = await page.evaluate(() => { const k = __kittens.list.find(k => k.state === 'lure' || k.state === 'play'); return k && __kittens.screenOf(k); });
        if (u) await page.touchscreen.tap(u.x, u.y);
        if ((await page.evaluate(() => __kittens.state().total)) >= 20) return;
        await page.waitForTimeout(400);
      }
      throw Error('could not hug the 20th kitten');
    },
    3: async page => {
      await page.locator('#starLamp2').click();
      await page.waitForTimeout(600);
      await page.locator('#starFinaleSkip').click();
    }
  };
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
  try {
    for (const n of [1, 2, 3]) {
      const L = LEVELS[n];
      /* ---- F: film -> face -> reveal -> 收下 -> original card once; replay ---- */
      let { context, page } = await fresh(L.saves);
      await page.goto(url + '?mute=1');
      await start(page, n);
      await watchCard(page, L);
      const jr0 = await journey(page);
      assert.ok(!jr0 || !jr0.holo || jr0.holo.owned.length === 0, 'no card before the clear');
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
      let s = await holo(page);
      assert.equal(s.level, n); assert.equal(s.face, 'film', 'face is a still of the film');
      assert.equal(s.sound, ['', 'duskLetter', 'kittenNap', 'starLantern'][n]);
      assert.equal(await page.locator('#holoOv .hc-title').innerText(), L.title + ' · SAR');
      assert.equal(await page.locator('#holoOv .hc-no').innerText(), 'No.00' + n);
      await page.waitForTimeout(1700);
      checkFits(await fits(page), 390);
      await page.screenshot({ path: path.join(OUT, 'holo-l' + n + '-390x844.png') });
      await page.locator('#holoTake').click();
      await page.waitForTimeout(600);
      assert.equal(await cardUp(page, L), true, 'original card follows 收下');
      assert.equal(await opens(page), 1, 'original card exactly once');
      assert.equal(await levelSave(page, L), save0, 'level save unchanged by the card');
      assert.equal(await page.evaluate(() => __journey.state().xp), xp0, 'the card gives no XP');
      assert.deepEqual((await journey(page)).holo.owned, [n], 'granted through the journey save');
      // Replay: a second reveal shows the card again; no duplicate; its continuation runs once.
      await page.evaluate(n => { window.__again = 0; window.__holoCards.reveal(n, () => window.__again++); }, n);
      await take(page, n);
      assert.equal(await page.evaluate(() => window.__again), 1);
      await page.waitForTimeout(500);
      assert.deepEqual((await journey(page)).holo.owned, [n], 'replay never duplicates');
      assert.equal(await opens(page), 1);
      report['F' + n] = { face: s.face, xp: xp0 };
      await context.close();

      /* ---- O: ?lNcutscene=0 still gives the card before the completion card ---- */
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
    }

    /* ---- R: reduced motion at 360x780 (level 1): still grants; one-line labels at 360 ---- */
    {
      const L = LEVELS[1];
      const { context, page } = await fresh(L.saves, { width: 360, height: 780 }, { reducedMotion: 'reduce' });
      await page.goto(url + '?mute=1');
      await start(page, 1);
      await watchCard(page, L);
      await clear[1](page);
      for (let i = 0; i < 40 && !(await page.evaluate(() => window.__holoCards.playing())); i++) {
        await page.evaluate(() => { const c = window.__l1Cutscene; if (c.state() === 'playing') c.skip(); if (c.state() === 'ended') c.proceed(true); });
        await page.waitForTimeout(250);
      }
      await page.waitForSelector('#holoOv:not([hidden])', { timeout: 9000 });
      const s = await holo(page);
      assert.equal(s.reduced, true); assert.equal(s.level, 1);
      checkFits(await fits(page), 360);
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, 'holo-l1-reduced-360x780.png') });
      await page.locator('#holoTake').click();
      await page.waitForTimeout(500);
      assert.equal(await opens(page), 1);
      assert.deepEqual((await journey(page)).holo.owned, [1], 'reduced motion still grants');
      await context.close();
    }

    /* ---- A: album with 1-3 + 6 owned, 4-5 locked; viewer never re-grants ---- */
    {
      const saves = { 'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
        [JKEY]: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 }, lotus: { light: [3, 3, 3, 3, 3, 3] }, holo: { owned: [1, 2, 3, 6] } } };
      const { context, page } = await fresh(saves);
      await page.goto(url + '?mute=1');
      await page.locator('#start').click(); await page.waitForTimeout(1200);
      assert.deepEqual(await page.evaluate(() => window.__journey.state().progress.holo.owned), [1, 2, 3, 6]);
      assert.equal(await page.evaluate(() => window.__holoCards.openAlbum()), true);
      await page.waitForTimeout(400);
      const slots = await page.evaluate(() => [...document.querySelectorAll('.hc-album .hc-slot')].map(e => (e.classList.contains('owned') ? 'own:' : 'lock:') + e.querySelector('span').firstChild.textContent));
      assert.deepEqual(slots, ['own:蝴蝶来信', 'own:猫咪午后', 'own:星灯夜航', 'lock:晨风铃谷', 'lock:月汐莲湾', 'own:雪灯归林', 'lock:暮色春信']);
      await page.screenshot({ path: path.join(OUT, 'album-l1l3-390x844.png') });
      for (const n of [1, 2, 3]) {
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
      assert.deepEqual(await page.evaluate(() => window.__journey.state().progress.holo.owned), [1, 2, 3, 6], 'viewer never re-grants');
      assert.equal(await page.locator('.hc-album .hc-slot.locked').count(), 3, 'levels 4-5 and 7 stay silhouettes');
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
