'use strict';
const { test, expect } = require('@playwright/test');

// Exercise the shipped classic loader and its compact core with a fresh local save.
test.use({
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
    args: ['--enable-unsafe-swiftshader']
  }
});
test.setTimeout(90000);
async function boot(page, resume = false) {
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
  if (resume) await page.evaluate(() => loadAndStart());
  else {
    await page.locator('#playerName').fill('花间行者');
    await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  }
  await page.evaluate((fresh) => {
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    if (fresh) player.level = 4;
    // Isolate the itinerary from random encounters. Leave navigation, collision,
    // access checks, interaction, rewards and the save session in the live game.
    updateWorldMonsters = () => {};
    FLAT_WORLD.monsters.length = 0;
  }, !resume);
}
async function enter(page) {
  await page.evaluate(() => showWorldTravelMenu());
  await page
    .locator('#storyPanel')
    .getByRole('button', { name: /前往百花灵谷/ })
    .click();
  await page.waitForFunction(() => currentRegion === 'human_valleys' && wildSceneReadyV286898());
}
async function ready(page) {
  await expect(page.locator('#baihuaHD2D')).toBeVisible({ timeout: 20000 });
  expect(await page.evaluate(() => !!baihuaView && !baihuaFailed)).toBe(true);
}
async function visit(page, id) {
  // Position the test walker outside the entry radius. Use a real canvas click,
  // then leave movement and entry to the main game's update loop.
  const result = await page.evaluate((id) => {
    closeWorldOverlay();
    resetWorldMovementV28686();
    const poi = FLAT_WORLD.pois.find((p) => p.id === id);
    Object.assign(FLAT_WORLD.player, { x: poi.x, y: poi.y + 158 });
    updateFlatWorld(0);
    drawFlatWorld();
    const canvas = document.getElementById('worldCanvas'),
      rect = canvas.getBoundingClientRect();
    const x = rect.left + rect.width * 0.5;
    for (const v of [0.33, 0.4, 0.28, 0.46, 0.25, 0.49]) {
      const y = rect.top + rect.height * v;
      if (worldTapPointV2893(canvas, rect, x, y).poi === poi) return { x, y, outside: !surveyNearV2868124(poi) };
    }
    return {};
  }, id);
  expect(result.outside, id).toBe(true);
  await page.mouse.click(result.x, result.y);
  await page.waitForFunction(
    (id) => interiorV286886?.poi.id === id || (FLAT_WORLD.nearby?.id === id && isWorldOverlayOpen()),
    id,
    { timeout: 20000 }
  );
}
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()
  );
});

test('花谷药泉 · projected clicks, mid-survey reload, one reward and return gate', async ({ page }) => {
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/hd2d/')) requests.push(r.url());
  });
  await boot(page);
  expect(requests).toEqual([]);
  await enter(page);
  await ready(page);
  expect(
    await page.evaluate(() => [currentRegion, FLAT_WORLD.player.x, FLAT_WORLD.player.y, FLAT_WORLD.pois.length])
  ).toEqual(['human_valleys', 464, 1537, 18]);
  await page.evaluate(() => showExplorationJournalV2829());
  await page.locator('[data-survey="accept"]').click();
  await visit(page, 'human_valleys_rest');
  await page.locator('[data-survey="record"]').click();
  await expect(page.locator('#fieldSurveyV2868124')).toContainText('淡紫色');
  await boot(page, true);
  await ready(page);
  const state = () =>
    page.evaluate(() => [
      currentRegion,
      surveyStepV2868124(),
      surveyStopV2868124()?.id || null,
      player.inventory.filter((v) => v === '神行符').length
    ]);
  const before = await state();
  expect(before.slice(0, 3)).toEqual(['human_valleys', 2, 'human_valleys_supply']);
  await visit(page, 'human_valleys_supply');
  await page.locator('[data-survey="0"]').click();
  expect(await state()).toEqual(before);
  await page.locator('[data-survey="1"]').click();
  await expect(page.locator('#fieldSurveyV2868124')).toContainText('已结案');
  expect(await state()).toEqual(['human_valleys', 3, null, before[3] + 1]);
  await visit(page, 'travel_gate');
  await page
    .locator('#storyPanel')
    .getByRole('button', { name: /前往南域/ })
    .click();
  await expect(page.locator('#baihuaHD2D')).toHaveCount(0);
  expect(await page.evaluate(() => [currentRegion, player.worldMapId, !!baihuaView])).toEqual([
    'south',
    'south',
    false
  ]);
  await enter(page);
  await ready(page);
  expect(await state()).toEqual(['human_valleys', 3, null, before[3] + 1]);
  expect(requests).toHaveLength(4);
  expect(errors).toEqual([]);
});

test('百花灵谷 · phone rotation, projected ground, all original doors, lost context fallback', async ({
  page
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await enter(page);
  await ready(page);
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [390, 844]
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      () => Math.abs(baihuaHD2D.width / baihuaHD2D.height - innerWidth / innerHeight) < 0.01
    );
    const result = await page.evaluate(() => {
      const c = document.getElementById('worldCanvas'),
        r = c.getBoundingClientRect();
      const point = worldTapPointV2893(
        c,
        r,
        r.left + r.width * 0.5,
        r.top + r.height * (innerWidth < innerHeight ? 0.649 : 0.694)
      );
      const rooms = Object.keys(wildSceneV286898().rooms);
      return {
        delta: Math.hypot(point.x - FLAT_WORLD.player.x, point.y - FLAT_WORLD.player.y),
        count: document.querySelectorAll('#baihuaHD2D').length,
        reachable: rooms.filter((id) => {
          const p = FLAT_WORLD.pois.find((p) => p.id === id),
            route = planNavigationV2830(p);
          return route?.length && Math.hypot(route.at(-1).x - p.x, route.at(-1).y - p.y) < 1;
        }).length
      };
    });
    expect(result.delta).toBeLessThan(12);
    expect(result.count).toBe(1);
    expect(result.reachable).toBe(12);
  }
  await page.evaluate(() =>
    document.getElementById('baihuaHD2D').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
  );
  await expect(page.locator('#baihuaHD2D')).toHaveCount(0);
  expect(
    await page.evaluate(() => [
      currentRegion,
      wildSceneReadyV286898(),
      !!planNavigationV2830(FLAT_WORLD.pois[0])?.length
    ])
  ).toEqual(['human_valleys', true, true]);
  expect(errors).toEqual([]);
});

test('百花灵谷 · late renderer never attaches to a different region', async ({ page }) => {
  await boot(page);
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/hd2d/baihua.js*', async (r) => {
    await pending;
    await r.continue();
  });
  await enter(page);
  await page.waitForFunction(() => baihuaLoading);
  await page.evaluate(() => travelToWorldMap('south'));
  release();
  await page.waitForFunction(() => !baihuaLoading);
  expect(
    await page.evaluate(() => [currentRegion, !!baihuaView, !!document.querySelector('#baihuaHD2D')])
  ).toEqual(['south', false, false]);
  await page.evaluate(() => {
    PERF_CONFIG.graphicsQuality = 'low';
  });
  await enter(page);
  expect(await page.evaluate(() => [!!baihuaView, wildSceneReadyV286898()])).toEqual([false, true]);
});

test('百花灵谷 · every model routes to the original sect, shop, spring, guide or gate', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  await enter(page);
  await ready(page);
  const sites = await page.evaluate(() =>
    FLAT_WORLD.pois.filter((p) => wildSceneRoomV286898(p)).map(({ id, name }) => ({ id, name }))
  );
  expect(sites).toHaveLength(12);
  for (const site of sites) {
    await visit(page, site.id);
    if (site.id === 'human_valleys_supply') {
      await expect(page.locator('#interiorHudV286886')).toContainText('驿站补给');
      await page.getByRole('button', { name: '走向出口' }).click();
      await expect(page.locator('#interiorHudV286886')).toHaveCount(0);
    } else {
      const title =
        { human_valleys_rest: '灵泉调息', human_valleys_guide: '山门路引', travel_gate: '三界行路' }[site.id] ||
        site.name;
      await expect(page.locator('#storyText')).toContainText(title);
    }
    expect(await page.evaluate(() => !!baihuaView)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('百花灵谷 · a missing model script falls back once and a later visit recovers', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  let requests = 0;
  await page.route('**/hd2d/baihua-garden.js*', (route) => (++requests === 1 ? route.abort() : route.continue()));
  await enter(page);
  await page.waitForFunction(() => baihuaFailed && !baihuaLoading);
  const initial = await page.evaluate(() => {
    const gate = FLAT_WORLD.pois.find((p) => p.id === 'travel_gate');
    const door = wildSceneDoorV286898(gate);
    for (let i = 0; i < 4; i++) drawFlatWorld();
    return [!!baihuaView, tappedPoiV2904(door.x, door.y)?.id, !!planNavigationV2830(gate)?.length];
  });
  expect(initial).toEqual([false, 'travel_gate', true]);
  expect(requests).toBe(1);
  await page.evaluate(() => travelToWorldMap('south'));
  await enter(page);
  await ready(page);
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});
