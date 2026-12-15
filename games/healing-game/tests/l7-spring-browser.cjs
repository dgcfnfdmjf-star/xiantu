'use strict';
// Exercise the actual journey, scene, controls and reward handoff in a clean touch context.
// Every reload below uses the same tab. Only the first navigation injects the V9.6 save.
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/l7-spring-browser.cjs [shots dir]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(process.argv[2] || path.resolve(__dirname, '../../../output/playwright/l7-spring'));
const MIME = { '.js': 'application/javascript', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
const KEY = 'healingGarden.journey.v1';
const l6Done = () => ({
  'healingGarden.kittens.v1': { total: 20, ended: true, level: 6 },
  [KEY]: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3, found: ['sprout', 'dewbell', 'feather', 'breeze', 'cloudsong', 'home'] }, lotus: { light: [3, 3, 3, 3, 3, 3] },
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
    const page = await context.newPage(); page.setDefaultTimeout(45000);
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
  const st = page => page.evaluate(() => SpringChapter.debug().run);
  const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '-390x844.png') });
  const notice = page => page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
  const dbg = page => page.evaluate(() => SpringChapter.debug());
  const waitStage = (page, stage) => page.waitForFunction(stage => SpringChapter.debug().run.stage === stage, stage);
  const tap = (page, p) => page.touchscreen.tap(p.x, p.y);
  const enter = async (page, id) => { await page.locator('#spring' + id).focus(); await page.keyboard.press('Enter'); };
  const reload = async (page, stage) => {
    await page.reload(); await page.locator('#start').click(); await page.waitForSelector('#springDock');
    await waitStage(page, stage);
  };
  const guide = async page => {
    const n = await page.evaluate(() => { const s = SpringChapter.debug().run; return s.letters + s.rings.length; });
    await enter(page, 'Guide');
    await page.waitForFunction(n => {
      const s = SpringChapter.debug().run; return s.letters + s.rings.length === n + 1;
    }, n);
  };
  const t0 = Date.now(), log = m => console.log('[' + ((Date.now() - t0) / 1000).toFixed(1) + 's] ' + m);
  try {
    /* ---- P: old save, level 6 cleared -> 选关 07 -> play level 7 by input ---- */
    let { context, page } = await fresh(l6Done());
    await page.goto(base + '?l6cutscene=0');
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
    await page.waitForSelector('#springDock');
    assert.equal(await lv(page), 7);
    assert.equal((await st(page)).stage, 'gather');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('modes')).display), 'none', 'level 1-3 tools hide');
    // the top bar (音乐 / 选关) stays above the chapter layer
    const topOk = await page.evaluate(() => { const b = document.getElementById('kitLevelBtn'), r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; });
    assert.ok(topOk, '选关 stays tappable over level 7');
    await page.waitForTimeout(600);
    await shot(page, 'l7-1-gather');
    await page.waitForFunction(() => SpringChapter.debug().blender === 2);
    const xp0 = await page.evaluate(() => __journey.state().xp);
    const before = await page.evaluate(() => __journey.state().progress);
    assert.equal(await page.evaluate(() => GardenClip.world.island.getObjectByName('spring-meadow').parent === GardenClip.world.island), true);
    await page.locator('#gpBookBtn').tap();
    await page.waitForSelector('#journeyPanel:not([hidden])');
    assert.match(await page.locator('#journeyContent').innerText(), /春信手记/);
    assert.equal(await page.locator('[data-jr-tab="collection"]').getAttribute('aria-selected'), 'true');
    assert.equal(await page.evaluate(() => GardenFocus.isCurrent('journeyPanel') && springDock.inert), true);
    await page.locator('#journeyClose').tap();
    const zoom = () => page.evaluate(() => GardenClip.world.camera.position.length());
    const radius = await zoom(); await page.mouse.move(190, 400); await page.mouse.wheel(0, -180);
    await page.waitForFunction(r => GardenClip.world.camera.position.length() < r - .2, radius);
    await page.mouse.wheel(0, 220);
    log('real island and book');
    for (const i of [2, 0, 1]) await tap(page, (await dbg(page)).parts[i]);
    await waitStage(page, 'mend');
    assert.equal(await page.evaluate(() => __journey.state().xp), xp0 + 15);
    await reload(page, 'mend');
    // Rotate in the middle of repair, then cancel a real touch drag on top of the frame.
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(() => SpringChapter.debug().paper.y < 350);
    const {paper,frame} = await dbg(page);
    assert(paper.x > frame.x && frame.y > 50);
    const cdp = await context.newCDPSession(page);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints:p ? [p] : []});
    for (const end of ['touchCancel', 'touchEnd']) {
      await touch('touchStart', paper); await touch('touchMove', frame); await touch(end);
      assert.equal((await st(page)).snapped, end === 'touchEnd');
    }
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(() => SpringChapter.debug().frame.y > 350);
    await tap(page, (await dbg(page)).bow);
    await waitStage(page, 'launch'); await reload(page, 'launch');
    await enter(page, 'Launch'); await waitStage(page, 'soar');
    log('flight');
    for (const [width,height] of [[844,390],[1280,720],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(() => Math.abs(GardenClip.world.camera.aspect - innerWidth/innerHeight)<.01);
      await page.waitForTimeout(300);
      assert(await page.evaluate(() => SpringChapter.debug().rings.every(p => {
        const el = document.elementFromPoint(p.x, p.y);
        return el === __l3Render.domElement && p.y > 20 && p.x > 20 && p.x < innerWidth - 20;
      })), 'all ring centres accept input at ' + width);
    }
    assert.deepEqual((await st(page)).rings, [], 'idle flight grants nothing');
    await shot(page, 'l7-4-soar');
    await tap(page, (await dbg(page)).rings[3]);
    await page.waitForFunction(() => SpringChapter.debug().run.rings.includes(3));
    await reload(page, 'soar');
    assert.deepEqual((await st(page)).rings, [3]);
    await page.keyboard.down('ArrowUp');
    assert.equal((await dbg(page)).holding, true);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal((await dbg(page)).holding, false);
    await page.keyboard.up('ArrowUp');
    while ((await st(page)).stage === 'soar') await guide(page);
    await reload(page, 'post');
    assert.equal((await st(page)).rings.length,5);
    await guide(page); await guide(page);
    // A real panel must suspend all active-time state, even with assistance pending.
    await page.evaluate(() => { springGuide.click(); kitLevelBtn.click(); });
    await page.waitForSelector('#journeyPanel:not([hidden])');
    const paused = await dbg(page); assert.equal(paused.run.letters,2);
    await page.waitForTimeout(2200);
    assert.deepEqual((await dbg(page)).run, paused.run);
    assert.equal(await page.evaluate(() => __l7Cutscene.busy()),false);
    await page.locator('#journeyClose').click();
    await page.waitForFunction(() => SpringChapter.debug().run.done);
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).spring.cleared, KEY);
    const won = await saved(page);
    assert.equal(won.spring.clears,1); assert.equal(won.spring.seen.length,6);
    assert.deepEqual(won.completed,[1,2,3,4,5,6,7]); assert.deepEqual(won.holo.owned,[1,2,3,4,5,6]);
    for (const k of ['snow','lotus','chimes','lamps']) assert.deepEqual(won[k],before[k],k+' unchanged');
    assert.equal(await page.evaluate(() => __journey.state().xp),xp0 + 50);
    await page.waitForFunction(() => __l7Cutscene.staged() && GardenFocus.isCurrent('l7cs'));
    log('saved clear and automatic film');
    assert.equal(await page.locator('#springEnding').isVisible(),false);
    await page.evaluate(() => { __l7Cutscene.pause(); __l7Cutscene.seek(44); });
    await page.waitForFunction(() => __holoCards.faceSource(7) === 'film');
    await shot(page, 'l7-film-wide');
    await page.locator('#l7csSkip').click();
    await page.waitForTimeout(700); await page.locator('#l7csGo').click();
    await page.waitForFunction(() => GardenFocus.isCurrent('holoOv'));
    assert.equal(await page.locator('#holoOv .hc-title').textContent(),'暮色春信 · SAR');
    assert.equal(await page.locator('#springEnding').isVisible(),false);
    await page.locator('#holoTake').click();
    await page.waitForFunction(() => GardenFocus.isCurrent('springEnding'));
    assert.match(await page.locator('#springEnding .jr-card').innerText(),/风记得每一封信/);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id),'springAlbum');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-holo-card="7"]');
    assert.match(await page.locator('#journeyContent').innerText(),/7 \/ 7/);
    await page.locator('[data-holo-card="7"]').click();
    assert.equal(await page.evaluate(() => __holoCards.mode()),'view');
    await page.locator('#holoTake').click(); await page.locator('#journeyClose').click();
    await page.waitForTimeout(650);
    assert.equal((await st(page)).done,true);
    await reload(page,'post');
    await enter(page,'Finale'); await page.locator('#l7csSkip').click();
    await page.waitForTimeout(700); await page.locator('#l7csGo').click();
    await page.locator('#holoTake').click(); await page.locator('#springStay').click();
    assert.deepEqual((await saved(page)).spring,won.spring,'rewatch keeps original result');
    await enter(page,'Replay'); await waitStage(page,'gather');
    assert.equal((await st(page)).clears,1);
    assert.equal((await st(page)).seen.length,6);
    assert.deepEqual((await saved(page)).holo.owned,[1,2,3,4,5,6,7]);
    await page.locator('#kitLevelBtn').click();
    await page.locator('[data-jr-go="6"]').click();
    await page.waitForFunction(() => SnowChapter.isActive());
    assert.equal((await dbg(page)).visible,false);
    assert.equal(await page.evaluate(() => GardenAudio.isMusicOn()),true);
    await context.close();
    log('claim, album, rewatch, replay and return to 6');
    /* ---- F: fresh saves ---- */
    ({ context, page } = await fresh(null));
    await page.goto(base + '?level=7');
    await start(page);
    assert.equal(await lv(page), 7, '?level=7 boots level 7 on a fresh save');
    await page.waitForSelector('#springDock');
    await page.waitForTimeout(500);
    await shot(page, 'l7-11-fresh-direct');
    await context.close();
    ({ context, page } = await fresh(null));
    await page.goto(base);
    await start(page);
    assert.equal(await lv(page), 1, 'a fresh save opens on level 1');
    assert.equal(await page.evaluate(() => window.GardenJourney.unlocked(7)), false, 'level 7 is locked on a fresh save');
    assert.equal(await page.evaluate(() => !!window.SpringChapter?.isActive()), false);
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
    assert.equal(await page.evaluate(() => !!window.SpringChapter?.isActive()), false);
    await shot(page, 'l6-boot');
    await context.close();

    assert.deepEqual(errors, [], 'no page errors');
    console.log('l7-spring-browser: PASS (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
