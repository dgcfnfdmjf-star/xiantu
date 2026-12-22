const { test, expect } = require('@playwright/test');

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

async function visitSouth(page) {
  await require('./south-panorama.cjs')(page);
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await page.locator('#playerName').fill('行舟');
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

// Coordinates in this test refer to the visible shoes on the original 1484×1060 painting.
// The character renderer anchors its shoes 17 world units below the actor origin.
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

async function holdKey(page, key) {
  await page.keyboard.down(key);
  // Apply continuous real input across several rendered frames, including at the wall.
  await page.evaluate(() => new Promise(resolve => {
    const stop = performance.now() + 450;
    function frame(now) { if (now >= stop) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }));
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
  test(`Qingyun bank blocks the reported wall on foot and by touch at ${width}×${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await visitSouth(page);
    await placeFeet(page, 787, 260);
    await holdKey(page, 'ArrowDown');
    const atWall = await feet(page);
    expect(atWall.y).toBeGreaterThan(260);
    expect(atWall.y).toBeLessThan(282);
    await page.screenshot({ path: testInfo.outputPath(`bank-after-${width}x${height}.png`) });

    await tapPainting(page, 787, 309);
    expect(await page.evaluate(() => autoNavigationV2830?.poi?.id || null)).not.toBe('village');
    expect(await page.evaluate(() => FLAT_WORLD.target)).toBeNull();
    expect((await feet(page)).y).toBeLessThan(282);
    // The actual village gate in this same panorama still opens on touch.
    await placeFeet(page, 716, 409);
    await tapPainting(page, 711, 386);
    await expect(page.locator('#storyPanel')).toHaveClass(/village-v286897/);
  });
}

for (const reverse of [true, false]) {
  test(`the stairs and waterwheel bridge are walkable ${reverse ? 'westbound' : 'eastbound'}`, async ({ page }, testInfo) => {
    await page.setViewportSize(reverse ? { width: 844, height: 390 } : { width: 390, height: 844 });
    await visitSouth(page);

    // Approach the same stretch from its opposite bank. The old map allowed
    // walking directly from this grass into the blue channel at (835,332).
    await placeFeet(page, 835, 356);
    await tapPainting(page, 835, 332);
    expect(await page.evaluate(() => [FLAT_WORLD.target, autoNavigationV2830])).toEqual([null, null]);
    await holdKey(page, 'ArrowUp');
    const atWater = await feet(page);
    // Input may slide along this sloping shore between (820,348) and (880,325).
    const shoreY = 348 + (atWater.x - 820) * (325 - 348) / (880 - 820);
    expect(atWater.y).toBeGreaterThanOrEqual(shoreY);
    expect(atWater.y).toBeLessThan(356);

    await placeFeet(page, 717, 343);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => (FLAT_WORLD.player.y + 17) * 1060 / FLAT_WORLD.height < 291);
    await page.keyboard.up('ArrowUp');
    expect(Math.abs((await feet(page)).x - 717)).toBeLessThan(14);

    // Start on one landing and tap the walkable paving across the river.
    // Sample the real path so reaching the endpoint via the river would fail too.
    await placeFeet(page, ...(reverse ? [948, 302] : [884, 274]));
    await tapPainting(page, 910, 286); // The vertical arch face below the paving.
    expect(await page.evaluate(() => [FLAT_WORLD.target, autoNavigationV2830])).toEqual([null, null]);
    await page.evaluate(() => {
      window.bankBridgeTrail = [];
      function frame() {
        const p = FLAT_WORLD.player;
        window.bankBridgeTrail.push([p.x * 1484 / FLAT_WORLD.width, (p.y + 17) * 1060 / FLAT_WORLD.height]);
        if (window.bankBridgeTrail.length < 360) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await tapPainting(page, ...(reverse ? [884, 274] : [948, 302]));
    await page.waitForFunction(westbound => {
      const x = FLAT_WORLD.player.x * 1484 / FLAT_WORLD.width;
      return westbound ? x < 897 : x > 934;
    }, reverse, { timeout: 7000 });
    const trail = await page.evaluate(() => window.bankBridgeTrail);
    const atCrown = trail.filter(([x]) => x >= 900 && x <= 912);
    expect(atCrown.length).toBeGreaterThan(0);
    for (const [, y] of atCrown) {
      expect(y).toBeGreaterThanOrEqual(270);
      expect(y).toBeLessThanOrEqual(280);
    }
    await page.screenshot({ path: testInfo.outputPath(`bridge-landing-${reverse ? 'west' : 'east'}.png`) });
  });
}
