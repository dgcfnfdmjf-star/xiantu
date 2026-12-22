const { test, expect } = require('@playwright/test');

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

async function visitSouth(page) {
  await require('./south-panorama.cjs')(page);
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await page.locator('#playerName').fill('观山');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  await page.evaluate(() => {
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.tutorial.skipped = true;
    player.firstJourneyV28687 = { step: 5 };
    closeTutorialBubble();
    closeWorldOverlay();
    player.controlMode = 'touch';
    FLAT_WORLD.monsters = [];
  });
  await page.waitForFunction(() => wildSceneReadyV286898());
  await expect(page.locator('#southHD2D')).toHaveCount(0);
}

async function placeFeet(page, x, y) {
  await page.evaluate(([x, y]) => {
    resetWorldMovementV28686();
    const point = wildSceneWorldV286898(x, y);
    Object.assign(FLAT_WORLD.player, { x: point.x, y: point.y - 17 });
    revealExplorationV2828();
    ALIVE_V2893.snap = true;
  }, [x, y]);
  await page.waitForFunction(() => !ALIVE_V2893.snap);
}

async function feet(page) {
  return page.evaluate(() => ({
    x: FLAT_WORLD.player.x * 1484 / FLAT_WORLD.width,
    y: (FLAT_WORLD.player.y + 17) * 1060 / FLAT_WORLD.height
  }));
}

async function holdKey(page, key, ms = 500) {
  await page.keyboard.down(key);
  await page.evaluate(duration => new Promise(resolve => {
    const stop = performance.now() + duration;
    function frame(now) { if (now >= stop) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }), ms);
  await page.keyboard.up(key);
  await page.waitForFunction(() => !FLAT_WORLD.moving);
}

async function tapPainting(page, x, y) {
  const canvas = page.locator('#worldCanvas');
  const position = await canvas.evaluate((el, [x, y]) => {
    const p = wildSceneWorldV286898(x, y);
    const c = FLAT_WORLD._camDrawV2893, r = el.getBoundingClientRect(), dpr = el._dpr || 1;
    return { x: (p.x - c.x) * dpr * r.width / el.width, y: (p.y - c.y) * dpr * r.height / el.height };
  }, [x, y]);
  await canvas.tap({ position });
}

for (const [width, height] of [[844, 390], [390, 844]]) {
  test(`reported eastern waterfall mountain blocks walking and touch taps at ${width}×${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await visitSouth(page);

    // Start on the curved stone road directly west of the reported screenshot rock (1313, 353).
    await placeFeet(page, 1205, 353);
    await holdKey(page, 'ArrowRight', 550);
    const blocked = await feet(page);
    expect(blocked.x).toBeGreaterThan(1205);
    expect(blocked.x).toBeLessThan(1278); // P0-3 shrunk hitbox: measured stop 1270.77, still blocked west of rock (1313,353)
    await page.screenshot({ path: testInfo.outputPath(`south-mountain-${width}x${height}.png`) });

    // Tapping three points on the waterfall mountain massif must never generate a route.
    for (const [rx, ry] of [[1313, 353], [1310, 298], [1375, 425]]) {
      await tapPainting(page, rx, ry);
      expect(await page.evaluate(() => [FLAT_WORLD.target, autoNavigationV2830])).toEqual([null, null]);
    }
    expect((await feet(page)).x).toBeLessThan(1278);
  });
}

test('freestanding south mountain blocks all four cardinal directions and occludes actors behind its peak', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await visitSouth(page);

  // Approach freestanding market-south peak (1072, 610) from all 4 cardinal directions.
  // Trace the painted rock base polygon so sliding around the rounded mountain shoulder is allowed while standing on rock fails.
  const marketPeakFoot = [[1026, 612], [1046, 586], [1072, 580], [1098, 586], [1118, 612], [1108, 636], [1036, 636]];
  const approaches = [
    { dir: 'north', start: [1072, 550], key: 'ArrowDown' },
    { dir: 'south', start: [1072, 672], key: 'ArrowUp' },
    { dir: 'west', start: [995, 610], key: 'ArrowRight' },
    { dir: 'east', start: [1152, 610], key: 'ArrowLeft' }
  ];
  for (const { dir, start, key } of approaches) {
    await placeFeet(page, start[0], start[1]);
    await holdKey(page, key, 500);
    const pos = await feet(page);
    const inside = await page.evaluate(([poly, x, y]) => paintedTapShapeContainsV2904(poly, x, y), [marketPeakFoot, pos.x, pos.y]);
    expect(inside, `walk from ${dir} ended at ${pos.x.toFixed(1)},${pos.y.toFixed(1)}`).toBe(false);
  }

  // Verify real-pixel 2.5D occlusion at identical position, camera and timestamp:
  // 1) Behind the peak at feet (1072, 574): lower body inside peak matches bare rock (diff 0),
  //    whereas without occluders the player sprite would visibly paint over the peak (>40),
  //    and upper torso above the peak crest still visibly peeks over the ridge (>35).
  // 2) In front of the mountain foot at feet (1072, 646): lower body covers the rock foot (>35)
  //    and is not occluded by the peak (diff 0 vs unoccluded).
  await placeFeet(page, 1072, 574);
  const occlusion = await page.evaluate(() => {
    const c = document.getElementById('worldCanvas'), ctx = c.getContext('2d');
    const dpr = c._dpr || 1, p = FLAT_WORLD.player, scene = wildSceneV286898();
    const rgbDiff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const snapPx = (wx, wy) => {
      const cam = FLAT_WORLD._camDrawV2893;
      const sx = Math.round((wx - cam.x) * dpr), sy = Math.round((wy - cam.y) * dpr);
      return [...ctx.getImageData(sx, sy, 1, 1).data.slice(0, 3)];
    };
    const origOcc = scene.occluders, origCache = scene._occCache, origPlayer = window.drawWorldPlayer;
    const render = (withOcc, withPlayer) => {
      scene.occluders = withOcc ? origOcc : [];
      scene._occCache = withOcc ? origCache : null;
      scene._occCacheKey = withOcc ? `${FLAT_WORLD.width}x${FLAT_WORLD.height}` : '';
      window.drawWorldPlayer = withPlayer ? origPlayer : () => {};
      ALIVE_V2893.snap = true;
      drawFlatWorld(1000, 1 / 60);
    };
    try {
      const lowerPt = [p.x, p.y + 8], upperPt = [p.x, p.y - 36];
      render(true, true);
      const behindLower = snapPx(...lowerPt), behindUpper = snapPx(...upperPt);
      render(false, true);
      const flatLower = snapPx(...lowerPt);
      render(true, false);
      const bareLower = snapPx(...lowerPt), bareUpper = snapPx(...upperPt);

      const front = wildSceneWorldV286898(1072, 646);
      const savedPos = { x: p.x, y: p.y };
      p.x = front.x; p.y = front.y - 17;
      const frontPt = [p.x, p.y + 5];
      render(true, true);
      const frontWithOcc = snapPx(...frontPt);
      render(false, true);
      const frontFlat = snapPx(...frontPt);
      render(true, false);
      const frontBare = snapPx(...frontPt);

      p.x = savedPos.x; p.y = savedPos.y;
      render(true, true);
      return {
        hasOccluders: origOcc.length > 0,
        behindLowerVsBare: rgbDiff(behindLower, bareLower),
        flatLowerVsBare: rgbDiff(flatLower, bareLower),
        behindUpperVsBare: rgbDiff(behindUpper, bareUpper),
        frontVsBare: rgbDiff(frontWithOcc, frontBare),
        frontVsFlat: rgbDiff(frontWithOcc, frontFlat)
      };
    } finally {
      scene.occluders = origOcc; scene._occCache = origCache; scene._occCacheKey = '';
      window.drawWorldPlayer = origPlayer;
    }
  });
  expect(occlusion.hasOccluders).toBe(true);
  expect(occlusion.behindLowerVsBare).toBe(0);
  expect(occlusion.flatLowerVsBare).toBeGreaterThan(35);
  expect(occlusion.behindUpperVsBare).toBeGreaterThan(35);
  expect(occlusion.frontVsBare).toBeGreaterThan(35);
  expect(occlusion.frontVsFlat).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('south-25d-behind-peak.png') });

  await placeFeet(page, 1072, 646);
  await page.evaluate(() => drawFlatWorld(performance.now(), 1 / 60));
  await page.screenshot({ path: testInfo.outputPath('south-25d-front-foot.png') });
});
