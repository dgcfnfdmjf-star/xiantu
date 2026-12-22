'use strict';
// Run against npm start or the unpacked game on a local HTTP port.
// One disposable character crosses all eight outdoor maps in the same document.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:' + (Number(process.env.PORT) || 8765);
const out = path.resolve(__dirname, '../output/playwright/hd2d-five/shots');
fs.mkdirSync(out, { recursive: true });

async function start(page, resume = false) {
  await page.goto(origin + '/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.waitForSelector('html.xiantu-v2762-ready');
  if (resume) {
    await page.getByRole('button', { name: '续行仙途', exact: true }).click();
    await page.locator('#storyPanel').getByText(/修行记录已恢复/).first().waitFor();
  } else {
    await page.locator('#playerName').fill('云舟');
    await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  }
  await page.evaluate((resume) => {
    if (!resume) {
      player.tutorial.skipped = true;
      player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
      player.firstJourneyV28687 = { step: 5 };
      player.level = 10; // Unlock all destinations using the game's own gates.
      player.hp = getMaxHp();
      player.mp = getMaxMp();
      player.gold = 731;
      player.inventory.push('小还丹');
      updateWorldHUD();
    }
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    updateWorldMonsters = () => {}; // Keep random battles out of the itinerary.
    FLAT_WORLD.monsters.length = 0;
  }, resume);
}

async function travel(page, region) {
  const label = await page.evaluate((id) => {
    showWorldTravelMenu();
    return '前往' + getRegionInfo(id).shortName;
  }, region);
  await page.locator('#choices').getByRole('button', { name: new RegExp(label) }).click();
  await page.waitForFunction((id) => currentRegion === id && wildSceneReadyV286898(), region);
}

const models = ['south', 'east', 'north', 'human_peaks', 'human_valleys'];
async function checkMap(page, region) {
  await page.waitForFunction((id) => {
    if (currentRegion !== id || !wildSceneReadyV286898()) return false;
    switch (id) {
      case 'south': return !!southHD2D?.canvas.isConnected;
      case 'east': return !!window.EastHD2D?.active;
      case 'north': return !!northView;
      case 'human_peaks': return !!peaksView?.atlas;
      case 'human_valleys': return !!baihuaView;
      default: return PERF_CONFIG.staticWorldReady;
    }
  }, region);
  const state = await page.evaluate(() => ({
    map: player.worldMapId,
    views: [!!southHD2D, !!window.EastHD2D?.busy, !!northView, !!peaksScene, !!baihuaView],
    layers: Array.from(document.querySelectorAll('#southHD2D,#northHD2D,#baihuaHD2D'), (c) => c.id),
    terrain: SCROLL_ART_V2831.wildScenes[currentRegion].src.split('/').pop(),
    minimap: document.querySelector('#minimapCanvas').width,
    points: FLAT_WORLD.pois.length
  }));
  assert.equal(state.map, region);
  assert.deepEqual(state.views, models.map((id) => id === region));
  const layer = { south: 'southHD2D', north: 'northHD2D', human_valleys: 'baihuaHD2D' }[region];
  assert.deepEqual(state.layers, layer ? [layer] : []);
  assert.ok(state.minimap > 0 && state.points > 0);
  if (!models.includes(region)) assert.ok(state.terrain.startsWith(region.replace('_', '-') + '-panorama'));
  console.log('PASS', JSON.stringify(state));
}

// Select a clear approach for each acceptance screenshot. Never move a real save.
async function photograph(page, id, landmark) {
  const at = await page.evaluate((landmark) => {
    resetWorldMovementV28686();
    const w = FLAT_WORLD;
    const poi = w.pois.find((p) => p.id === landmark);
    const door = wildSceneDoorV286898(poi) || poi;
    const approaches = { south: [266], east: [149, 163, 172] };
    const choices = approaches[currentRegion] || [215, 193, 167, 251, 145, 122];
    const distance = choices.find((d) => door.y + d < w.height - 30 &&
      w.colliders.every((c) => Math.hypot(c.x - door.x, c.y - door.y - d) >= c.radius + (w.player.r || 17)));
    if (!distance) throw Error('No clear approach to ' + landmark);
    Object.assign(w.player, { x: door.x, y: door.y + distance });
    revealExplorationV2828();
    ALIVE_V2893.snap = true;
    return [w.player.x, w.player.y];
  }, landmark);
  await page.waitForFunction(() => !ALIVE_V2893.snap);
  if (id === 'human_peaks') {
    await page.waitForFunction(() => {
      const p = peaksView?.pickWorld(.5, .68);
      return p && Math.hypot(p.x - FLAT_WORLD.player.x, p.y - FLAT_WORLD.player.y) < 42;
    });
  }
  // Allow the stationary texture pass and the original area notification to settle.
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(out, id + '.png') });
  console.log('SHOT', id, landmark, at);
}

async function newPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  page.setDefaultTimeout(90000);
  await page.addInitScript(() => localStorage.setItem('xiantu_gfx_quality_v2876', 'high'));
  await page.route('**/*', (r) => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  return page;
}

// Force the first two regions to request Three.js before the first response.
async function switchDuringLoad(browser) {
  const page = await newPage(browser);
  let release, count = 0;
  const hold = new Promise((resolve) => { release = resolve; });
  await page.route(origin + '/vendor/three-r128.min.js', async (route) => {
    count++;
    await hold;
    await route.continue();
  });
  try {
    const pending = page.waitForRequest(origin + '/vendor/three-r128.min.js');
    await start(page);
    await pending;
    await page.evaluate(() => travelToWorldMap('east'));
    await page.waitForFunction(() => currentRegion === 'east' && eastSceneLoading);
    release();
    await checkMap(page, 'east');
    assert.equal(count, 1);
    assert.equal(await page.evaluate(() => southPending === null && southHD2D === null), true);
    console.log('PASS travel during Three.js load, one response and no stale southern view');
  } finally {
    release();
    await page.context().close();
  }
}

async function run(browser) {
  const page = await newPage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const inventory = () => page.evaluate(() => [
    player.name, player.gold, player.inventory.slice(), Object.keys(player.tasks.active)
  ]);
  const shots = ['village', 'pets', 'sect', 'faction_qingluan', 'faction_nishang'];
  try {
    await start(page);
    const before = await inventory();
    for (const [i, region] of models.entries()) {
      if (i) await travel(page, region);
      await checkMap(page, region);
      await photograph(page, region, shots[i]);
      assert.deepEqual(await inventory(), before);
      assert.equal(await page.evaluate(() => saveGame(true) && loadGame().player.worldMapId), region);
    }
    for (const region of ['west', 'demon_domain', 'immortal_domain', 'south']) {
      await travel(page, region);
      await checkMap(page, region);
    }
    const three = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter((e) => e.name.endsWith('/vendor/three-r128.min.js')).length);
    assert.equal(three, 1);
    console.log('PASS main-thread Three.js requests', three);
    await start(page, true);
    await checkMap(page, 'south');
    assert.deepEqual(await inventory(), before);
    assert.deepEqual(errors, []);
    console.log('PASS reload, original tasks and bag', JSON.stringify(before));
  } catch (e) {
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    console.error('Page errors', errors);
    throw e;
  } finally {
    await page.context().close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader']
  });
  try {
    await switchDuringLoad(browser);
    await run(browser);
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
