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
    mapDayPhaseV2893 = () => 'day';
    mapWeatherV2893 = () => 'clear';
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
    resetWorldMovementV28686();
    Object.assign(FLAT_WORLD.player, { x: 1160, y: 1015 });
    const seen = explorationV2828().seen;
    const cols = Math.ceil(FLAT_WORLD.width / EXPLORATION_CELL_V2900);
    const rows = Math.ceil(FLAT_WORLD.height / EXPLORATION_CELL_V2900);
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) seen[x + ',' + y] = 1;
    const guide = FLAT_WORLD.pois.find((p) => p.id === 'human_peaks_guide');
    const scale = FLAT_WORLD.width / 80;
    const hubX = guide.x / scale - 40;
    const hubZ = guide.y / scale - 30;
    const lanternX = (hubX - 3.65 + 40) * scale;
    const lanternY = (hubZ + 2.6 + 30) * scale;
    FLAT_WORLD.monsters = [
      {
        id: 'lantern-tiger',
        regionId: 'human_peaks',
        x: lanternX - 10,
        y: lanternY - 36,
        alive: true,
        inCombat: false,
        radius: 18,
        dir: { x: 0, y: 0 },
        dirTimer: 5,
        battleCooldown: 0,
        enemy: { name: '妖兽', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
      },
      {
        id: 'behind-hall',
        regionId: 'human_peaks',
        x: guide.x - 105,
        y: guide.y - 95,
        alive: true,
        inCombat: false,
        radius: 18,
        dir: { x: 0, y: 0 },
        dirTimer: 5,
        battleCooldown: 0,
        enemy: { name: '山贼', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
      }
    ];
    const api = (window.__origHD2DActors = window.HD2DActors);
    const sample = (window.__peaksSample = { unmasked: false, byId: {}, current: false });
    window.HD2DActors = {
      ...api,
      begin(ctx, opts) {
        sample.frame = opts.frame;
        sample.current = false;
        return api.begin(ctx, sample.unmasked ? { ...opts, frame: null } : opts);
      },
      actor(kind, o, q) {
        const r = api.actor(kind, o, q);
        if (o.id) sample.byId[o.id] = { ...r, x: q.x, y: q.y };
        if (kind === 'hero' && sample.frame) {
          sample.hero = r.box;
          const m = sample.frame.vp;
          const [x, y, z] = q.scene;
          const depth = m[3] * x + m[7] * y + m[11] * z + m[15];
          sample.current =
            Math.abs(depth - q.depth) < 0.05 && Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) < 0.05;
        }
        return r;
      },
      end(opts) {
        return (sample.labels = api.end(opts));
      }
    };
  });
  await page.waitForFunction(
    () => window.__peaksSample?.current && (!!monsterWalkImageV1('tiger') || !!scrollMonsterTileV2853('tiger'))
  );
  await shot('lantern-occlusion');
  const occ = await page.evaluate(() => {
    const s = window.__peaksSample;
    const c = document.getElementById('worldCanvas');
    const ctx = c.getContext('2d');
    const dpr = c._dpr || 1;
    const vw = c.width / dpr;
    const vh = c.height / dpr;
    const tiger = FLAT_WORLD.monsters[0];
    const box = s.byId['lantern-tiger'].box;
    const x0 = Math.max(0, Math.floor((box.x - 8) * dpr));
    const y0 = Math.max(0, Math.floor((box.y - 8) * dpr));
    const rw = Math.min(c.width - x0, Math.ceil((box.w + 16) * dpr));
    const rh = Math.min(c.height - y0, Math.ceil((box.h + 16) * dpr));
    const t = performance.now();
    function crop(alive, unmasked) {
      tiger.alive = alive;
      s.unmasked = unmasked;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      peaksView.draw(ctx, vw, vh, t, 0);
      ctx.restore();
      return ctx.getImageData(x0, y0, rw, rh).data;
    }
    const empty = crop(false, false);
    const full = crop(true, true);
    const masked = crop(true, false);
    let clear = 0;
    let hidden = 0;
    for (let i = 0; i < full.length; i += 4) {
      const diffFull =
        Math.abs(full[i] - empty[i]) + Math.abs(full[i + 1] - empty[i + 1]) + Math.abs(full[i + 2] - empty[i + 2]);
      if (diffFull < 60) continue;
      const diffMaskedToFull =
        Math.abs(masked[i] - full[i]) + Math.abs(masked[i + 1] - full[i + 1]) + Math.abs(masked[i + 2] - full[i + 2]);
      const diffMaskedToEmpty =
        Math.abs(masked[i] - empty[i]) +
        Math.abs(masked[i + 1] - empty[i + 1]) +
        Math.abs(masked[i + 2] - empty[i + 2]);
      if (diffMaskedToFull < 24) clear++;
      else if (diffMaskedToEmpty < 24) hidden++;
    }
    let bNonZero = 0;
    for (let i = 2; i < s.frame.px.length; i += 4) if (s.frame.px[i] > 0) bNonZero++;
    FLAT_WORLD.monsters = [];
    return {
      bNonZero,
      tigerVisible: s.byId['lantern-tiger'].visible,
      behindVisible: s.byId['behind-hall'].visible,
      behindBox: s.byId['behind-hall'].box,
      clear,
      hidden
    };
  });
  assert.ok(occ.bNonZero > 1000, '16-bit depth B channel active: ' + occ.bNonZero);
  assert.ok(occ.tigerVisible > 0.04 && occ.tigerVisible < 0.95, 'tiger partially occluded: ' + occ.tigerVisible);
  assert.ok(occ.clear > 200, 'exposed tiger pixels clear: ' + occ.clear);
  assert.ok(occ.hidden > 60, 'lantern-occluded tiger pixels hidden: ' + occ.hidden);
  assert.ok(occ.behindVisible < 0.04 && occ.behindBox === null, 'no .36 ghost behind hall: ' + JSON.stringify(occ));
  console.log('PASS 16-bit depth, lantern partial occlusion and no roof ghost', JSON.stringify(occ));

  for (const [id, x, y] of [['human_peaks_guide', 1160, 1015], ['faction_qingluan', 1015, 480]]) {
    await page.evaluate(([x, y]) => {
      Object.assign(FLAT_WORLD.player, { x, y });
      window.__peaksSample.current = false;
    }, [x, y]);
    await page.waitForFunction(() => window.__peaksSample.current);
    const hit = await page.evaluate(id => {
      const { labels, hero: a } = window.__peaksSample;
      const b = labels.find(b => b.poi.id === id);
      if (!b || (b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y)) return null;
      const c = document.getElementById('worldCanvas');
      return peaksView.pickWorld((b.x + b.w / 2) / c.clientWidth, (b.y + b.h / 2) / c.clientHeight)?.poi?.id;
    }, id);
    assert.equal(hit, id);
    console.log('PASS nameplate clears hero and selects', id);
  }

  // Both steles are behind foliage. Only the one in interaction range
  // should be fully visible and have a dashed ring at its projected feet.
  await page.evaluate(() => {
    Object.assign(FLAT_WORLD.player, { x: 1227, y: 570 });
    window.__peaksSample.current = false;
  });
  await page.waitForFunction(() => window.__peaksSample.current && FLAT_WORLD.nearby?.id === 'explore_v2828_2');
  const steles = await page.evaluate(() => {
    const sample = window.__peaksSample;
    const ctx = document.getElementById('worldCanvas').getContext('2d');
    const stroke = ctx.stroke, rings = [];
    ctx.stroke = function (...args) {
      if (this.getLineDash().join() === '8,8') {
        const { e, f } = this.getTransform();
        rings.push([e, f]);
      }
      return stroke.apply(this, args);
    };
    try {
      sample.byId = {};
      drawFlatWorld(performance.now(), 0);
    } finally {
      ctx.stroke = stroke;
    }
    return ['explore_v2828_2', 'explore_v2828_5'].map(id => {
      const { visible, x, y } = sample.byId[id];
      return { visible, rings: rings.filter(([a, b]) => Math.hypot(a - x, b - y) < 1).length };
    });
  });
  assert.deepEqual(steles[0], { visible: 1, rings: 1 });
  assert.ok(steles[1].visible > 0 && steles[1].visible < 1 && steles[1].rings === 0, JSON.stringify(steles));
  console.log('PASS nearby stele and ground ring, distant stele still occluded', steles);

  await page.evaluate(() => {
    window.HD2DActors = window.__origHD2DActors;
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
