'use strict';

// A headed Chromium window is required for real tab visibility changes (use xvfb-run in CI).
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {prepare} = require('./profile-round3.cjs');

(async () => {
  const browser = await chromium.launch({headless: false,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844},
      isMobile: true, hasTouch: true, deviceScaleFactor: 1, timezoneId: 'UTC'});
    await context.addInitScript(() => {
      const request = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
      const pending = new Set(); let peak = 0;
      window.requestAnimationFrame = fn => {
        if (fn.name !== 'flatWorldLoop') return request(fn);
        const id = request(t => { pending.delete(id); fn(t); });
        pending.add(id); peak = Math.max(peak, pending.size);
        return id;
      };
      window.cancelAnimationFrame = id => { pending.delete(id); return cancel(id); };
      window.mapRafPeak = () => peak;
    });
    const {page, errors} = await prepare(context, 'standing');
    const reset = () => page.evaluate(() => perfRound.reset());
    const read = () => page.evaluate(() => {
      const size = id => { const c = document.getElementById(id); return [c.width, c.height]; };
      return {draws: perfRound.samples().frames.length, visible: document.visibilityState, peakRafs: mapRafPeak(),
        hasIdleTimer: mapIdleTimerV2865 !== null, map: size('worldCanvas'), mini: size('minimapCanvas')};
    });
    const menus = [], sizes = [], tabs = [];
    for (let i = 0; i < 3; i++) {
      await page.locator('#panelToggleBtn').click();
      await page.waitForTimeout(330); await reset(); await page.waitForTimeout(420);
      const paused = await read();
      await page.evaluate(() => closeWorldOverlay()); await reset(); await page.waitForTimeout(450);
      const resumed = await read();
      menus.push({paused, resumed});
      assert.equal(paused.draws, 0); assert(resumed.draws > 0);
      assert.equal(resumed.peakRafs, 1); assert.equal(resumed.hasIdleTimer, false);
    }
    for (const [width, height] of [[390, 844], [844, 390], [390, 844], [844, 390], [390, 844]]) {
      await page.setViewportSize({width, height}); await page.waitForTimeout(300);
      sizes.push(await read());
    }
    assert.notDeepEqual(sizes[0].map, sizes[1].map);
    for (let i = 2; i < sizes.length; i++) assert.deepEqual(sizes[i].map, sizes[i - 2].map);
    assert(sizes.every(s => s.mini[0] === 180 && s.mini[1] === 180));

    const second = await context.newPage();
    for (let i = 0; i < 3; i++) {
      await page.bringToFront(); await page.waitForTimeout(180);
      await second.bringToFront();
      await page.waitForFunction(() => document.hidden, null, {polling: 100});
      await reset(); await second.waitForTimeout(450);
      const paused = await read();
      await page.bringToFront();
      await page.waitForFunction(() => !document.hidden && perfRound.samples().frames.length > 2);
      const resumed = await read();
      tabs.push({paused, resumed});
      assert.equal(paused.draws, 0); assert.equal(resumed.peakRafs, 1);
      assert.equal(resumed.hasIdleTimer, false);
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({browser: browser.version(), menus, sizes, tabs}));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
