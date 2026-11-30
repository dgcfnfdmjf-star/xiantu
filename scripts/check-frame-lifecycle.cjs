'use strict';

// Attach to a fresh headed Chromium on loopback. Leave Chrome in charge of which tab is visible.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {prepare} = require('./profile-round3.cjs');

(async () => {
  const endpoint = process.argv[2];
  assert(endpoint && new URL(endpoint).hostname === '127.0.0.1', 'pass a disposable local Chromium CDP URL');
  const browser = await chromium.connectOverCDP(endpoint, {noDefaults: true});
  try {
    const [context] = browser.contexts();
    assert(context.pages().every(tab => tab.url() === 'about:blank'), 'use a fresh browser profile');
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
    const page = context.pages()[0] || await context.newPage();
    await page.setViewportSize({width: 390, height: 844});
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: true});
    const {errors} = await prepare(context, 'standing', page);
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

    const popup = context.waitForEvent('page');
    await page.evaluate(() => window.open('about:blank', '_blank'));
    const second = await popup;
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
