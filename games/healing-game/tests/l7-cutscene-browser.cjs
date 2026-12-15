'use strict';
// A cold muted preview must stage real actors, survive seeks and orientation
// changes, then give the world back without granting progress or a card.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const SITE = path.resolve(__dirname, '../site/healing-game');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
  });
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && /shader|webgl/i.test(m.text())) errors.push(m.text()); });
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin !== 'http://127.0.0.1') return r.abort();
      const file = path.resolve(SITE, '.' + (u.pathname === '/' ? '/index.html' : u.pathname));
      if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) return r.fulfill({status: 404});
      return r.fulfill({path: file});
    });
    await page.goto('http://127.0.0.1/?cutscene=l7&mute=1');
    await page.waitForFunction(() => window.__l7Cutscene?.staged() && document.activeElement.id === 'l7csSkip');
    await page.waitForFunction(() => SpringChapter.debug().blender === 2);
    const data = await page.evaluate(() => {
      const cs = __l7Cutscene;
      cs.pause();
      const parent = GardenClip.world.island;
      return {
        silent: cs.muted() && !cs.scored(), stage: cs.stage(),
        onIsland: ['spring-meadow', 'l7cs-stage'].every(name => parent.getObjectByName(name)?.parent === parent),
        paper: document.querySelector('#l7csPaper').style.backgroundImage.startsWith('url('),
        focused: GardenFocus.isCurrent('l7cs') && topbar.inert && !l7cs.inert,
        goHidden: l7csGo.disabled && !l7csGo.getClientRects().length && !cs.proceed(),
        inactive: !SpringChapter.isActive() && SpringChapter.debug().staged
      };
    });
    assert(data.silent && data.onIsland && data.paper && data.focused && data.goHidden && data.inactive, JSON.stringify(data));
    assert(data.stage.sky && data.stage.toon > 10 && data.stage.kittens === 2 && data.stage.letters === 3);
    // Same-tab visibility changes freeze the clock and preserve a user's manual pause.
    const visibility = await page.evaluate(async () => {
      const cs = __l7Cutscene;
      function hide(value) {
        Object.defineProperty(document, 'hidden', {configurable: true, value});
        document.dispatchEvent(new Event('visibilitychange'));
      }
      hide(true); hide(false);
      const manuallyPaused = cs.state();
      cs.resume(); hide(true);
      const at = cs.time(), blocked = !cs.skip();
      await new Promise(resolve => setTimeout(resolve, 160));
      const held = cs.time();
      hide(false); delete document.hidden;
      const resumed = cs.state();
      cs.pause();
      return [manuallyPaused, blocked, held === at, resumed];
    });
    assert.deepEqual(visibility, ['paused', true, true, 'playing']);
    // The shared recovery banner temporarily owns focus, even over a film.
    await page.evaluate(() => {
      window.lose = __l3Render.getContext().getExtension('WEBGL_lose_context');
      __l7Cutscene.resume();
      lose.loseContext();
    });
    await page.waitForFunction(() => GardenWebGLRecovery.isLost() && GardenFocus.isCurrent('webglLostBanner'));
    const frozen = await page.evaluate(() => [__l7Cutscene.time(), __l7Cutscene.state(), l7cs.inert]);
    assert.deepEqual(frozen.slice(1), ['paused', true]);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => __l7Cutscene.time()), frozen[0]);
    await page.evaluate(() => lose.restoreContext());
    await page.waitForFunction(() => !GardenWebGLRecovery.isLost() && GardenFocus.isCurrent('l7cs') &&
      !l7cs.inert && __l7Cutscene.playing());
    await page.evaluate(() => __l7Cutscene.pause());
    const pose = () => page.evaluate(() => {
      const cs = __l7Cutscene;
      cs.seek(12.3); const a = cs.probe();
      cs.seek(51); cs.seek(12.3);
      return [a, cs.probe(), l7csEnd.style.opacity, cs.state()];
    });
    const [first, second, title, state] = await pose();
    assert.deepEqual(first, second, 'returning to the same shot reproduces the camera and actors');
    assert.equal(title, '0');
    assert.equal(state, 'paused');
    for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
      await page.setViewportSize({width, height});
      await page.waitForFunction(() => Math.abs(GardenClip.world.camera.aspect - innerWidth / innerHeight) < 0.001);
      const points = await page.evaluate(() => {
        __l7Cutscene.seek(44);
        const {camera, island} = GardenClip.world, q = __l7Cutscene.probe();
        const cw = Math.min(innerWidth, innerHeight * 360 / 504) * .96, ch = cw * 504 / 360;
        const cy = Math.min(innerHeight - ch / 2, Math.max(ch / 2, innerHeight * .55));
        return [q.kite, q.star, ...q.cats, [0, -6.35, 0]].map(pos => {
          const p = island.localToWorld(new THREE.Vector3(...pos)).project(camera);
          const x = (1 + p.x) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
          return {x, y, inCard: Math.abs(x - innerWidth / 2) < cw / 2 && Math.abs(y - cy) < ch / 2};
        });
      });
      for (const p of points) assert(p.inCard && p.y > .09 * height && p.y < .91 * height, width + 'px frame ' + JSON.stringify(p));
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'l7csSkip');
    assert.deepEqual(await page.evaluate(() => { l7csSkip.click(); l7csGo.click(); return [__l7Cutscene.state(), __l7Cutscene.busy()]; }), ['ended', true]);
    await page.waitForFunction(() => document.activeElement.id === 'l7csGo');
    await page.waitForTimeout(620);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => __l7Cutscene.state() === 'closed' && GardenFocus.isCurrent('start'));
    const closed = await page.evaluate(() => {
      const {island, scene} = GardenClip.world;
      return {
        restored: !SpringChapter.debug().visible && !island.getObjectByName('l7cs-stage') && !scene.getObjectByName('l7cs-sky') &&
          !document.body.classList.contains('l7cs-on') && !__holoCards.playing(),
        saveKeys: Object.keys(localStorage).filter(k => /journey|holoFaces|kittens/.test(k))
      };
    });
    assert.deepEqual(closed, {restored: true, saveKeys: []});
    assert.deepEqual(errors, []);
    console.log('l7-cutscene-browser: ok');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
