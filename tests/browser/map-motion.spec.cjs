'use strict';
const {test, expect} = require('@playwright/test');

test('map atmosphere follows live motion preferences without allocating media queries per frame', async ({page}) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.locator('#playerName').fill('云影');
  await page.getByRole('button', {name:'开始修仙', exact:true}).click();
  await page.evaluate(async () => {
    closeWorldOverlay();
    tutorialState.active = false;
    closeTutorialBubble();
    localStorage.setItem('xiantu_map_fx_v2868104', 'low');
    await mapFxLoadV2868104();
  });
  const samples = [];
  for (const reducedMotion of ['no-preference', 'reduce', 'no-preference']) {
    await page.emulateMedia({reducedMotion});
    const result = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      function layer(t) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        s25CloudShadowsV2888(ctx, t, 0, canvas.width, 0, canvas.height);
        s25ForegroundV2888(ctx, t, canvas.width, canvas.height);
        return canvas.toDataURL();
      }
      let queries = 0;
      const native = window.matchMedia;
      const calm = scene25dCalmV2888;
      window.matchMedia = function(query) {
        if (query === '(prefers-reduced-motion: reduce)') queries++;
        return native.call(this, query);
      };
      try {
        const first = layer(1000);
        mapFxFrameV2868104(1000);
        const second = layer(5000);
        mapFxFrameV2868104(5000);
        const tier = XiantuMapFxV2868104.stats().tier;
        // Re-render at the same timestamps with the original live-query behavior.
        scene25dCalmV2888 = () => native.call(window, '(prefers-reduced-motion: reduce)').matches;
        const samePixels = first === layer(1000) && second === layer(5000);
        return {queries, pixelsMoved:first !== second, samePixels, tier};
      } finally {
        scene25dCalmV2888 = calm;
        window.matchMedia = native;
      }
    });
    const reduced = reducedMotion === 'reduce';
    expect(result.samePixels).toBe(true);
    expect(result.pixelsMoved).toBe(!reduced);
    expect(result.tier === 'off').toBe(reduced);
    samples.push(result.queries);
  }
  expect(samples, 'new reduced-motion MediaQueryLists for two warm frames, normal/reduced/normal').toEqual([0, 0, 0]);
});
