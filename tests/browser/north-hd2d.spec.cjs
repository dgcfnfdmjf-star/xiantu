const { test, expect } = require('@playwright/test');

test.use({
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  viewport: { width: 844, height: 490 },
  actionTimeout: 11000,
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
    args: ['--enable-unsafe-swiftshader']
  }
});

async function boot(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

async function createPlayer(page) {
  await page.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()
  );
  await page.goto('/game-v2762.html');
  await boot(page);
  await page.locator('#playerName').fill('清霜');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  await page.evaluate(() => {
    closeWorldOverlay();
    player.tutorial.skipped = true;
    player.firstJourneyV28687 = { step: 5 };
    closeTutorialBubble();
    tutorialState.active = false;
    player.level = 10;
    player.hp = getMaxHp();
  });
  expect(
    await page.evaluate(() => [
      currentRegion,
      performance.getEntriesByType('resource').some((r) => r.name.includes('/north-hd2d/'))
    ])
  ).toEqual(['south', false]);
}

async function enterNorth(page) {
  await createPlayer(page);
  await page.evaluate(() => travelToWorldMap('north'));
  await page.waitForFunction(() => !!northView || northFailed);
  expect(await page.evaluate(() => northFailed)).toBe(false);
  await quietField(page);
}

async function quietField(page) {
  await page.evaluate(() => {
    FLAT_WORLD.monsters = [];
    FLAT_WORLD._regionSpawnPending = 0;
    FLAT_WORLD.monsterSpawnTimer = -500;
  });
}

// Position an isolated character on the approach. Use the real screen, pointer
// handler, pathfinder and arrival logic to open the site.
async function tapSite(page, id, offset, distance) {
  const target = await page.evaluate(
    ({ id, offset, distance }) => {
      const p = FLAT_WORLD.pois.find((o) => o.id === id);
      const door = wildSceneDoorV286898(p) || p;
      Object.assign(FLAT_WORLD.player, { x: door.x, y: door.y + distance });
      drawFlatWorld(performance.now(), 0);
      const q = northView.project(door, offset);
      const c = document.querySelector('#worldCanvas'),
        r = c.getBoundingClientRect();
      const x = r.left + (q.x * r.width) / c.clientWidth,
        y = r.top + (q.y * r.height) / c.clientHeight;
      return { x, y, hit: worldTapPointV2893(c, r, x, y)?.poi?.id };
    },
    { id, offset, distance }
  );
  expect(target.hit).toEqual(id);
  await page.touchscreen.tap(target.x, target.y);
}

test('north touch picks the elder, keeps his quest through reload and takes the road back south', async ({
  page
}) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enterNorth(page);
  await tapSite(page, 'elder_npc', 1.2, 65);
  await page.getByRole('button', { name: /接取支线.*外务补给/ }).tap();
  await expect.poll(() => page.evaluate(() => player.mapNpc.quests.elder?.status)).toBe('accepted');
  expect(await page.evaluate(() => saveGame(true))).toBeTruthy();
  await page.reload();
  await boot(page);
  await page.locator('#loadDialog').getByRole('button', { name: '续行仙途' }).tap();
  await expect(page.locator('#storyPanel')).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !!northView);
  await quietField(page);
  expect(await page.evaluate(() => [currentRegion, player.mapNpc.quests.elder.status])).toEqual([
    'north',
    'accepted'
  ]);
  await tapSite(page, 'travel_gate', 2.8, 115);
  await expect(page.locator('#worldTravelMenuV2880')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: /前往南域/ }).tap();
  await expect(page.locator('#northHD2D')).toHaveCount(0);
  expect(
    await page.evaluate(() => [currentRegion, player.worldMapId, player.mapNpc.quests.elder.status])
  ).toEqual(['south', 'south', 'accepted']);
  expect(errors).toEqual([]);
});

test('all 35 north doors and ground taps use the same projection as the scene', async ({ page }) => {
  test.slow();
  await enterNorth(page);
  const result = await page.evaluate(() => {
    const c = document.querySelector('#worldCanvas'),
      r = c.getBoundingClientRect();
    function tap(p) {
      const q = northView.project(p);
      return worldTapPointV2893(
        c,
        r,
        r.left + (q.x * r.width) / c.clientWidth,
        r.top + (q.y * r.height) / c.clientHeight
      );
    }
    const doors = FLAT_WORLD.pois.filter((o) => wildSceneDoorV286898(o)),
      misses = [];
    const state = JSON.stringify(player);
    for (const o of doors) {
      const door = wildSceneDoorV286898(o);
      Object.assign(FLAT_WORLD.player, { x: door.x, y: Math.min(door.y + 60, 1710) });
      drawFlatWorld(performance.now(), 0);
      const hit = tap(door);
      if (hit?.poi !== o) misses.push([o.id, hit?.poi?.id]);
    }
    const spring = FLAT_WORLD.pois.find((o) => o.id === 'lx_spirit_spring');
    const pool = wildSceneDoorV286898(spring);
    Object.assign(FLAT_WORLD.player, { x: pool.x, y: pool.y + 100 });
    drawFlatWorld(performance.now(), 0);
    const surface = tap({ x: pool.x + 18, y: pool.y - 61 });
    if (surface?.poi !== spring) misses.push(['spring surface', surface?.poi?.id]);
    Object.assign(FLAT_WORLD.player, { x: 758, y: 1537 });
    drawFlatWorld(performance.now(), 0);
    const ground = tap({ x: 800, y: 1537 });
    // Wait for these camera changes to reach the GPU before closing the page.
    // A valid ray alone would not catch a shader failure and a black canvas.
    const layer = document.querySelector('#northHD2D');
    const gl = layer.getContext('webgl2') || layer.getContext('webgl');
    const pixel = new Uint8Array(4);
    gl.readPixels(layer.width >> 1, layer.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return {
      count: doors.length,
      misses,
      ground,
      unchanged: state === JSON.stringify(player),
      painted: gl.getError() === gl.NO_ERROR && pixel.slice(0, 3).some(Boolean)
    };
  });
  expect(result.painted).toBe(true);
  expect(result.count).toBe(35);
  expect(result.misses).toEqual([]);
  expect(result.unchanged).toBe(true);
  expect(result.ground.poi).toBeNull();
  expect(result.ground.x).toBeCloseTo(800, 1);
  expect(result.ground.y).toBeCloseTo(1537, 1);
});

test('north safely releases and restores the panorama on view changes and WebGL loss', async ({ page }) => {
  test.slow();
  await enterNorth(page);
  const layer = page.locator('#northHD2D');
  await expect(layer).toHaveCount(1);
  const before = await page.evaluate(() => [FLAT_WORLD.player.x, FLAT_WORLD.player.y]);
  await page.evaluate(() => setScene25dV2888(false));
  await expect(layer).toHaveCount(0);
  await page.evaluate(() => setScene25dV2888(true));
  await expect(layer).toHaveCount(1);
  await layer.evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  await expect(layer).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      drawFlatWorld(performance.now(), 0);
      const c = document.querySelector('#worldCanvas'),
        r = c.getBoundingClientRect();
      const point = worldTapPointV2893(c, r, r.left + 20, r.top + 20);
      return [
        !!wildSceneReadyV286898(),
        !!northView,
        Number.isFinite(point.x),
        FLAT_WORLD.player.x,
        FLAT_WORLD.player.y,
        currentRegion
      ];
    })
  ).toEqual([true, false, true, ...before, 'north']);
  await page.evaluate(() => travelToWorldMap('south'));
  expect(await page.evaluate(() => currentRegion)).toBe('south');
});

test('north respects the secret gate and walks into the hall from a tap on its facade', async ({ page }) => {
  test.slow();
  await enterNorth(page);
  expect(await page.evaluate(() => canAccessBuilding('secret_realm_gate').allowed)).toBe(false);
  await tapSite(page, 'lx_secret_realm_gate', 2.9, 105);
  expect(await page.evaluate(() => [!!autoNavigationV2830, !!interiorV286886, isWorldOverlayOpen()])).toEqual(
    [false, false, false]
  );
  await tapSite(page, 'lx_main_hall', 2.7, 132);
  const hud = page.locator('#interiorHudV286886');
  await expect(hud).toContainText('凌霄大殿', { timeout: 15000 });
  expect(await page.evaluate(() => interiorV286886?.poi.id)).toBe('lx_main_hall');
  await hud.getByRole('button', { name: '走向出口' }).tap();
  await expect(hud).toHaveCount(0);
  await expect(page.locator('#northHD2D')).toHaveCount(1);
});

test('a late north module cannot mount or move a player after travel', async ({ page }) => {
  await createPlayer(page);
  let release;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/north-hd2d/view.js', async (route) => {
    await blocked;
    await route.continue();
  });
  const request = page.waitForRequest('**/north-hd2d/view.js');
  await page.evaluate(() => travelToWorldMap('north'));
  await request;
  const south = await page.evaluate(() => {
    travelToWorldMap('south');
    return [FLAT_WORLD.player.x, FLAT_WORLD.player.y];
  });
  release();
  await page.waitForFunction(() => !!northFactory && !northLoading);
  expect(
    await page.evaluate(() => {
      drawFlatWorld(performance.now(), 0);
      return [currentRegion, player.worldMapId, FLAT_WORLD.player.x, FLAT_WORLD.player.y, !!northView];
    })
  ).toEqual(['south', 'south', ...south, false]);
  await expect(page.locator('#northHD2D')).toHaveCount(0);
});

test('a long spring prompt clears the traveller and touch controls across rotation', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 667, height: 375 });
  await enterNorth(page);
  await page.evaluate(() => {
    const door = wildSceneDoorV286898(FLAT_WORLD.pois.find((o) => o.id === 'lx_spirit_spring'));
    Object.assign(FLAT_WORLD.player, { x: door.x, y: door.y + 85 });
  });
  await expect(page.locator('#worldInteract.show')).toContainText('北域灵泉');
  for (const [width, height] of [
    [667, 375],
    [390, 844],
    [844, 390]
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const layer = document.querySelector('#northHD2D');
            const box = document.querySelector('#worldInteract').getBoundingClientRect();
            const hero = northView.project(FLAT_WORLD.player);
            const controls = [
              document.querySelector('#touchAction'),
              document.querySelector('#virtualJoystick')
            ];
            const separated = controls.every((c) => {
              const r = c.getBoundingClientRect();
              return r.left >= box.right || r.right <= box.left || r.top >= box.bottom || r.bottom <= box.top;
            });
            return (
              layer.clientWidth === innerWidth &&
              Math.abs(hero.x - innerWidth / 2) < 1 &&
              box.top > hero.y &&
              separated
            );
          }),
        { timeout: 10000 }
      )
      .toBe(true);
  }
});
