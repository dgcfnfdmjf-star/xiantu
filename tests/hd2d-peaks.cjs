// Run with npm start on localhost:8765, then node tests/hd2d-peaks.cjs.
// All player data belongs to an isolated browser context, never a live save.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const output = path.resolve(__dirname, '../output/playwright/peaks');
const origin = 'http://127.0.0.1:8765';
fs.mkdirSync(output, { recursive: true });

async function title(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.waitForSelector('html.xiantu-v2762-ready');
}

async function field(page) {
  await page.evaluate(() => {
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    // Isolate the visit from random combat. No changes to routes, speed,
    // collision constraints, interaction range, quest state or rewards.
    updateWorldMonsters = () => {};
    FLAT_WORLD.monsters = [];
  });
  await page.waitForFunction(() => !!peaksView?.atlas);
}

async function approach(page, id) {
  const name = await page.evaluate((id) => {
    clearInteriorV286886();
    closeWorldOverlay();
    resetWorldMovementV28686();
    const p = FLAT_WORLD.pois.find((o) => o.id === id);
    const hero = FLAT_WORLD.player;
    for (const d of [193, 166, 146, 232, 265]) {
      const y = p.y + d;
      if (
        y >= FLAT_WORLD.height - 25 ||
        FLAT_WORLD.colliders.some((c) => Math.hypot(c.x - p.x, c.y - y) < c.radius + (hero.r || 17))
      )
        continue;
      hero.x = p.x;
      hero.y = y;
      revealExplorationV2828();
      return p.name;
    }
    throw new Error('No clear approach for ' + id);
  }, id);
  // The projection at the player's feet must match this approach before
  // selecting a model. This excludes the previous asynchronously drawn shot.
  await page.waitForFunction(() => {
    if (!peaksView) return false;
    const p = peaksView.pickWorld(0.5, 0.68);
    return Math.hypot(p.x - FLAT_WORLD.player.x, p.y - FLAT_WORLD.player.y) < 42;
  });
  const hit = await page.waitForFunction((id) => {
    if (!peaksView) return false;
    for (let i = 32; i > 8; i--) {
      const u = 0.5,
        v = i / 60;
      if (peaksView.pickWorld(u, v).poi?.id === id) {
        const r = document.getElementById('worldCanvas').getBoundingClientRect();
        const x = r.left + u * r.width,
          y = r.top + v * r.height;
        if (document.elementFromPoint(x, y)?.id === 'worldCanvas') return { x, y };
      }
    }
    return false;
  }, id);
  const { x, y } = await hit.jsonValue();
  if (id === 'travel_gate') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForFunction(() => isWorldOverlayOpen() || !!interiorStateV286886(), null, { timeout: 12000 });
  const visit = await page.evaluate(() => ({
    id: interiorStateV286886()?.poi.id || FLAT_WORLD.nearby?.id,
    text: document.getElementById('storyPanel').innerText,
    inside: !!interiorStateV286886()
  }));
  assert.equal(visit.id, id, name);
  if (id.startsWith('faction_')) assert.ok(visit.text.includes(name));
  console.log('PASS', id, name);
  return visit;
}

async function run(browser) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: true
  });
  const errors = [],
    loads = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('hd2d-')) loads.push(r.url());
  });
  await page.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
  const shot = (name) => page.screenshot({ path: path.join(output, name + '.png') });
  await page.goto(origin + '/game-v2762.html');
  await title(page);
  await page.locator('#playerName').fill('青岚');
  await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  assert.equal(
    await page.evaluate(() => {
      tutorialState.active = false;
      closeTutorialBubble();
      closeWorldOverlay();
      player.tutorial.skipped = true;
      return applyWorldMapLayout('human_peaks', true);
    }),
    false
  );
  assert.deepEqual(loads, []);
  await page.evaluate(() => {
    player.level = 10;
    showWorldTravelMenu();
  });
  await page.getByRole('button', { name: /前往群宗仙山/ }).click();
  await field(page);
  await shot('desktop');
  assert.deepEqual(await page.evaluate(() => [currentRegion, FLAT_WORLD.player.x, FLAT_WORLD.player.y]), [
    'human_peaks',
    464,
    1537
  ]);

  await page.keyboard.down('d');
  await page.waitForFunction(() => FLAT_WORLD.player.x > 490);
  await page.keyboard.up('d');
  await page.evaluate(() => showScrollMapV2831());
  await page.waitForSelector('#scrollFieldV2831 canvas');
  await shot('map');
  const toggle = page.locator('#scrollMapV2831 [data-s25-toggle]');
  const atlas = page.locator('#scrollFieldV2831 .peaks-atlas');
  await toggle.click();
  await atlas.waitFor({ state: 'hidden' });
  await toggle.click();
  await atlas.waitFor({ state: 'visible' });
  await page.evaluate(() => {
    closeScrollMapV2837();
    showExplorationJournalV2829();
  });
  const survey = (key) => page.locator('[data-survey="' + key + '"]').click();
  await survey('accept');
  await approach(page, 'human_peaks_supply');
  await survey('record');
  const inventory = () => page.evaluate(() => player.inventory.filter((x) => x === '神行符').length);
  const before = await inventory();
  assert.equal(await page.evaluate(() => surveyStepV2868124()), 2);
  await page.reload();
  await title(page);
  await page.locator('#loadDialog').getByRole('button', { name: '续行仙途' }).click();
  await page.waitForFunction(() => document.getElementById('storyPanel').innerText.includes('修行记录已恢复'));
  await field(page);
  assert.deepEqual(
    await page.evaluate(() => [player.worldMapId, surveyStepV2868124(), markedExplorationV2829()?.id]),
    ['human_peaks', 2, 'human_peaks_guide']
  );
  await approach(page, 'human_peaks_guide');
  await survey('1');
  assert.equal(await inventory(), before);
  await survey('0');
  assert.equal(await inventory(), before + 1);
  assert.equal(await page.evaluate(() => surveyStepV2868124()), 3);
  console.log('PASS survey, save, reload and one reward');

  const halls = await page.evaluate(() =>
    FLAT_WORLD.pois.filter((p) => p.action === 'faction_gate_v2806').map((p) => p.id)
  );
  assert.equal(halls.length, 8);
  for (const id of halls) await approach(page, id);
  await approach(page, 'human_peaks_rest');
  assert.ok((await approach(page, 'human_peaks_supply')).inside);
  await page.evaluate(() => {
    clearInteriorV286886();
    closeWorldOverlay();
    Object.assign(FLAT_WORLD.player, getWorldMapConfig().spawn);
  });
  await page.waitForTimeout(2400);
  for (const [width, height] of [
    [390, 844],
    [844, 390]
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      ([w, h]) => {
        const canvas = document.getElementById('worldCanvas');
        return peaksView && canvas.width === w && canvas.height === h;
      },
      [width, height]
    );
    await shot(width > height ? 'phone-landscape' : 'phone-portrait');
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await approach(page, 'travel_gate');
  await page.getByRole('button', { name: /前往南域/ }).click();
  await page.waitForFunction(() => currentRegion === 'south' && !peaksView && !peaksScene);
  const count = loads.length;
  await page.evaluate(() => {
    for (const region of Object.keys(WORLD_MAP_CONFIGS))
      if (region !== 'human_peaks') applyWorldMapLayout(region, true);
    applyWorldMapLayout('south', true);
  });
  await page.waitForFunction(() => wildSceneReadyV286898());
  assert.equal(loads.length, count);
  assert.deepEqual(errors, []);
  console.log('PASS portal, teardown and other regions');

  await page.evaluate(() => {
    setScene25dV2888(false);
    applyWorldMapLayout('human_peaks', true);
  });
  await page.waitForFunction(() => currentRegion === 'human_peaks' && wildSceneReadyV286898());
  await page.keyboard.down('d');
  await page.waitForFunction(() => FLAT_WORLD.player.x > 485);
  await page.keyboard.up('d');
  assert.equal(await page.evaluate(() => !!peaksScene), false);
  assert.equal(loads.length, count);
  // Fail the worker without simulating an error in any other game resource.
  await page.route('**/hd2d-peaks-model.js', (r) => r.abort());
  await page.evaluate(() => setScene25dV2888(true));
  await page.waitForFunction(() => peaksUnavailable && !peaksView && !peaksScene);
  const x = await page.evaluate(() => FLAT_WORLD.player.x);
  await page.keyboard.down('d');
  await page.waitForFunction((before) => FLAT_WORLD.player.x > before + 20, x);
  await page.keyboard.up('d');
  assert.equal(loads.length, count + 1);
  assert.deepEqual(errors, []);
  console.log('PASS 2D mode and playable fallback after worker failure');
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    headless: true
  });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
