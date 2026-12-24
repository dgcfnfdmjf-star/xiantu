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
    baihuaRequests = [],
    gardenRequests = [],
    actorRequests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const pathname = new URL(r.url()).pathname;
    if (pathname === '/hd2d/baihua.js') baihuaRequests.push(r.url());
    else if (pathname === '/hd2d/baihua-garden.js') gardenRequests.push(r.url());
    else if (pathname === '/hd2d/actors.js') actorRequests.push(r.url());
  });
  await boot(page);
  expect(baihuaRequests).toEqual([]);
  expect(gardenRequests).toEqual([]);
  await enter(page);
  await ready(page);
  expect(baihuaRequests).toHaveLength(1);
  expect(gardenRequests).toHaveLength(1);
  expect(actorRequests).toHaveLength(1);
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
  expect(baihuaRequests).toHaveLength(2);
  expect(gardenRequests).toHaveLength(2);
  expect(actorRequests).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('百花灵谷 · stone stele partially masks a tiger in high and low resolution and preserves sx', async ({
  page
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.addInitScript(() => localStorage.setItem('xiantu_gfx_quality_v2876', 'high'));
  await boot(page);
  await page.evaluate(() => {
    mapDayPhaseV2893 = () => 'day';
    mapWeatherV2893 = () => 'clear';
  });
  await enter(page);
  await ready(page);

  await page.evaluate(() => {
    resetWorldMovementV28686();
    Object.assign(FLAT_WORLD.player, { x: 1160, y: 1015 });
    const seen = explorationV2828().seen;
    const cols = Math.ceil(FLAT_WORLD.width / EXPLORATION_CELL_V2900);
    const rows = Math.ceil(FLAT_WORLD.height / EXPLORATION_CELL_V2900);
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) seen[x + ',' + y] = 1;
    const guide = FLAT_WORLD.pois.find((p) => p.id === 'human_valleys_guide');
    // Left wayStone ('紫霞庄') sits at (guide.x - 4.68 * 22, guide.y + 0.3 * 22).
    const steleX = guide.x - 4.68 * 22;
    const steleY = guide.y + 0.3 * 22;
    FLAT_WORLD.monsters = [
      {
        id: 'stele-tiger',
        regionId: 'human_valleys',
        x: steleX - 20,
        y: steleY - 34,
        alive: true,
        inCombat: false,
        radius: 18,
        dir: { x: 0, y: 0 },
        dirTimer: 5,
        battleCooldown: 0,
        enemy: { name: '妖兽', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
      },
      {
        id: 'hidden-bandit',
        regionId: 'human_valleys',
        x: guide.x - 36,
        y: guide.y - 120,
        alive: true,
        inCombat: false,
        radius: 18,
        dir: { x: 0, y: 0 },
        dirTimer: 5,
        battleCooldown: 0,
        enemy: { name: '山贼', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
      }
    ];
    const api = window.HD2DActors;
    const sample = (window.baihuaSample = { unmasked: false, byId: {}, current: false });
    window.HD2DActors = {
      ...api,
      begin(ctx, opts) {
        sample.frame = opts.frame;
        sample.sx = opts.sx;
        sample.current = false;
        return api.begin(ctx, sample.unmasked ? { ...opts, frame: null } : opts);
      },
      actor(kind, o, q) {
        const result = api.actor(kind, o, q);
        if (o.id) sample.byId[o.id] = { ...result, x: q.x, y: q.y };
        if (kind === 'hero' && sample.frame) {
          sample.hero = result.box;
          const m = sample.frame.vp;
          const [x, y, z] = q.scene;
          const depth = m[3] * x + m[7] * y + m[11] * z + m[15];
          sample.current = Math.abs(depth - q.depth) < 0.02 && Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) < 0.02;
        }
        return result;
      },
      end(opts) {
        return (sample.labels = api.end(opts));
      }
    };
  });

  await page.waitForFunction(() => baihuaSample.current && !!monsterWalkImageV1('tiger'));
  expect(await page.evaluate(() => {
    const b = baihuaSample.labels.find(b => b.poi.id === 'human_valleys_guide');
    const a = baihuaSample.hero;
    if (!b || (b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y)) return null;
    const c = document.getElementById('worldCanvas');
    return baihuaView.pick((b.x + b.w / 2) / c.clientWidth, (b.y + b.h / 2) / c.clientHeight)?.poi?.id;
  })).toBe('human_valleys_guide');
  await page.screenshot({ path: info.outputPath('baihua-stele-occlusion.png') });

  const highRes = await page.evaluate(() => {
    const c = document.getElementById('worldCanvas');
    const ctx = c.getContext('2d');
    const dpr = c._dpr || 1;
    const vw = c.width / dpr;
    const vh = c.height / dpr;
    const tiger = FLAT_WORLD.monsters[0];
    const box = baihuaSample.byId['stele-tiger'].box;
    const x0 = Math.max(0, Math.floor((box.x - 10) * dpr));
    const y0 = Math.max(0, Math.floor((box.y - 10) * dpr));
    const rw = Math.min(c.width - x0, Math.ceil((box.w + 20) * dpr));
    const rh = Math.min(c.height - y0, Math.ceil((box.h + 20) * dpr));
    const t = performance.now();
    function crop(alive, unmasked) {
      tiger.alive = alive;
      baihuaSample.unmasked = unmasked;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      baihuaView.draw(ctx, vw, vh, t);
      ctx.restore();
      return ctx.getImageData(x0, y0, rw, rh).data;
    }
    const empty = crop(false, false);
    const full = crop(true, true);
    const masked = crop(true, false);
    let clear = 0;
    let hidden = 0;
    for (let i = 3; i < full.length; i += 4) {
      if (full[i] - empty[i] < 180) continue;
      if (Math.abs(masked[i] - full[i]) < 16) clear++;
      else if (Math.abs(masked[i] - empty[i]) < 32) hidden++;
    }
    return {
      far: baihuaSample.frame.far,
      tigerVisible: baihuaSample.byId['stele-tiger'].visible,
      hiddenVisible: baihuaSample.byId['hidden-bandit'].visible,
      hiddenBox: baihuaSample.byId['hidden-bandit'].box,
      clear,
      hidden
    };
  });

  expect(highRes.far).toBe(56);
  expect(highRes.tigerVisible).toBeGreaterThan(0.04);
  expect(highRes.tigerVisible).toBeLessThan(0.95);
  expect(highRes.clear).toBeGreaterThan(200);
  expect(highRes.hidden).toBeGreaterThan(80);
  expect(highRes.hiddenVisible).toBeLessThan(0.04);
  expect(highRes.hiddenBox).toBeNull();

  // Exercise the maxEdge <= 512 low-resolution motion branch and verify it
  // still produces a depth frame (camera.far === 38) that masks the tiger.
  const lowRes = await page.evaluate(async () => {
    const c = document.getElementById('worldCanvas');
    const ctx = c.getContext('2d');
    const dpr = c._dpr || 1;
    const vw = c.width / dpr;
    const vh = c.height / dpr;
    let t = performance.now() + 200;
    for (let step = 0; step < 5; step++) {
      FLAT_WORLD.player.x += step % 2 === 0 ? 1 : -1;
      t += 120;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      baihuaView.draw(ctx, vw, vh, t);
      ctx.restore();
    }
    for (let wait = 0; wait < 40; wait++) {
      await new Promise((r) => requestAnimationFrame(r));
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      baihuaView.draw(ctx, vw, vh, t + 20);
      ctx.restore();
      if (baihuaSample.frame?.far === 38) break;
    }
    return {
      far: baihuaSample.frame?.far,
      tigerVisible: baihuaSample.byId['stele-tiger']?.visible
    };
  });

  expect(lowRes.far).toBe(38);
  expect(lowRes.tigerVisible).toBeGreaterThan(0.04);
  expect(lowRes.tigerVisible).toBeLessThan(0.95);

  // Verify horizontal aspect correction (sx = w / (h * aspect)) when the 2D
  // logical width (640) exceeds the portrait CSS width (390) and label picking
  // stays aligned in logical coordinates.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => Math.abs(baihuaHD2D.width / baihuaHD2D.height - innerWidth / innerHeight) < 0.01
  );
  const sxCheck = await page.evaluate(() => {
    const c = document.getElementById('worldCanvas');
    const ctx = c.getContext('2d');
    const oldW = c.width;
    const oldH = c.height;
    const oldDpr = c._dpr;
    c.width = 640;
    c.height = 844;
    c._dpr = 1;
    // Step slightly south so the guide nameplate is clear of the hero body.
    FLAT_WORLD.player.x = 1230;
    FLAT_WORLD.player.y = 1045;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 640, 844);
    baihuaView.draw(ctx, 640, 844, performance.now());
    ctx.restore();
    const label = baihuaSample.labels?.find((b) => b.poi?.id === 'human_valleys_guide');
    const picked = label ? baihuaView.pick((label.x + label.w / 2) / 640, (label.y + label.h / 2) / 844)?.poi?.id : null;
    c.width = oldW;
    c.height = oldH;
    c._dpr = oldDpr;
    return { sx: baihuaSample.sx, expectedSx: 640 / (844 * (c.clientWidth / c.clientHeight)), picked };
  });
  expect(sxCheck.sx).toBeCloseTo(sxCheck.expectedSx, 2);
  expect(sxCheck.sx).toBeGreaterThan(1.5);
  expect(sxCheck.picked).toBe('human_valleys_guide');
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
