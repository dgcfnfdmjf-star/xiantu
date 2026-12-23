'use strict';
// Run npm start first. Use a disposable character, block external services,
// and hold random encounters during navigation to keep the route reproducible.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:8765';
const out = 'output/playwright/east';
fs.mkdirSync(out, { recursive: true });

async function boot(page, resume = false) {
  await page.goto(origin + '/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  if (resume) {
    await page.getByRole('button', { name: '续行仙途', exact: true }).click();
    await page
      .locator('#storyPanel')
      .getByText(/修行记录已恢复/)
      .first()
      .waitFor();
  } else {
    await page.locator('#playerName').fill('竹隐');
    await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  }
  await page.evaluate((resume) => {
    mapDayPhaseV2893 = () => 'day';
    mapWeatherV2893 = () => 'clear';
    if (!resume) {
      player.tutorial.skipped = true;
      player.firstJourneyV28687 = { step: 5 };
    }
    closeTutorialBubble();
    tutorialState.active = false;
    closeWorldOverlay();
    updateWorldMonsters = () => {};
  }, resume);
}

async function enter(page) {
  assert.equal(await page.evaluate(() => currentRegion), 'south');
  await page.evaluate(() => {
    player.level = 3;
    player.hp = getMaxHp();
    showWorldTravelMenu();
  });
  await page
    .locator('#choices')
    .getByRole('button', { name: /前往东域/ })
    .click();
  await page.waitForFunction(() => currentRegion === 'east' && wildSceneReadyV286898());
}

async function journey(page, requests) {
  await boot(page);
  assert.equal(requests.length, 0);
  await enter(page);
  const active = () => page.waitForFunction(() => window.EastHD2D?.active, null, { timeout: 45000 });
  const shot = (tag) => page.screenshot({ path: out + '/' + tag + '.png' });
  const survey = (step) => page.locator('[data-survey="' + step + '"]').click();
  const status = () =>
    page.evaluate(() => [
      currentRegion,
      player.worldMapId,
      surveyStepV2868124(),
      player.inventory.filter((s) => s === '神行符').length,
      Object.keys(explorationV2828().claimed)
    ]);
  await active();
  assert.equal(requests.length, 1);
  const start = await status();
  assert.equal(start[2], 0);
  const paths = await page.evaluate(() => {
    const pois = FLAT_WORLD.pois;
    const starts = [getWorldMapConfig().spawn, ...pois.map(wildSceneDoorV286898).filter(Boolean)];
    let count = 0;
    for (const at of starts)
      for (const poi of pois) {
        const path = planNavigationV2830(poi, at);
        if (!path?.length) throw Error('Unreachable ' + poi.id);
        let last = at;
        for (const next of path) {
          if (
            FLAT_WORLD.colliders.some((c) => worldDistanceSegmentV2827(c.x, c.y, last, next) < c.radius + 17 - 1e-5)
          )
            throw Error('Collision on route to ' + poi.id);
          last = next;
        }
        if (Math.hypot(last.x - poi.x, last.y - poi.y) >= poi.r + 62) throw Error('Outside interaction range');
        count++;
      }
    return count;
  });
  assert.equal(paths, 55);
  await shot('spawn');
  console.log('PASS 55 routes, spawn, lazy loading');

  const ground = await page.evaluate(() => {
    const canvas = document.getElementById('worldCanvas');
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width * 0.59);
    const y = Math.round(rect.top + rect.height * 0.695);
    const point = worldTapPointV2893(canvas, rect, x, y);
    if (point.poi || point.x < FLAT_WORLD.player.x + 20) throw Error('Expected clear ground to the right');
    return { x, y, point };
  });
  await page.mouse.click(ground.x, ground.y);
  await page.waitForFunction(
    // Ground taps stop within the actor's footprint. POI navigation uses a separate threshold.
    (p) => {
      const actor = FLAT_WORLD.player;
      return !FLAT_WORLD.target && Math.hypot(actor.x - p.x, actor.y - p.y) < actor.r + 4;
    },
    ground.point,
    { timeout: 10000 }
  );
  console.log('PASS projected ground click and arrival');

  // Stage an approach, then use the real pointer gesture, route, interaction
  // radius and location panel. No simulated click on an invisible DOM target.
  async function visit(id, touch = false) {
    await page.evaluate((id) => {
      closeWorldOverlay();
      resetWorldMovementV28686();
      const poi = FLAT_WORLD.pois.find((p) => p.id === id);
      const door = wildSceneDoorV286898(poi);
      Object.assign(FLAT_WORLD.player, { x: door.x, y: door.y + 193 });
    }, id);
    const findHit = () => page.waitForFunction((id) => {
      if (!window.EastHD2D?.active) return false;
      const canvas = document.getElementById('worldCanvas'),
        rect = canvas.getBoundingClientRect();
      for (const v of [0.32, 0.38, 0.25, 0.42, 0.2]) {
        const x = rect.left + rect.width / 2,
          y = rect.top + rect.height * v;
        if (document.elementFromPoint(x, y) === canvas && worldTapPointV2893(canvas, rect, x, y).poi?.id === id)
          return { x, y };
      }
      return false;
    }, id);
    // Rotation and the full-detail pass can both move a previously valid tap.
    await findHit();
    await page.waitForTimeout(1600);
    await shot(id);
    const { x, y } = await (await findHit()).jsonValue();
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.locator('#storyPanel:not(.hidden)').waitFor({ timeout: 15000 });
    assert.equal(await page.evaluate(() => FLAT_WORLD.nearby?.id), id);
  }
  await page.evaluate(() => showExplorationJournalV2829());
  await survey('accept');
  await visit('pets');
  await survey('record');
  assert.deepEqual(await status(), ['east', 'east', 2, start[3], start[4]]);
  await boot(page, true);
  await active();
  assert.deepEqual(await status(), ['east', 'east', 2, start[3], start[4]]);
  assert.equal(await page.evaluate(() => markedExplorationV2829()?.id), 'forest');
  console.log('PASS cave click, survey clue, save, reload, forest mark');
  await visit('forest');
  await survey('0');
  assert.equal((await status())[2], 2);
  await survey('1');
  const completed = ['east', 'east', 3, start[3] + 1, start[4]];
  assert.deepEqual(await status(), completed);
  await shot('survey');
  await visit('secret');
  assert.match(await page.locator('#storyPanel').innerText(), /没有万宗秘境资格/);
  console.log('PASS forest click, wrong and correct answers, single reward, restricted portal');
  await page.setViewportSize({ width: 844, height: 390 });
  await visit('travel_gate', true);
  await page
    .locator('#choices')
    .getByRole('button', { name: /前往南域/ })
    .click();
  await page.waitForFunction(() => currentRegion === 'south' && !window.EastHD2D.active);
  assert.equal(await page.locator('#worldInteract.east-hd2d').count(), 0);
  assert.equal(await page.evaluate(() => player.worldMapId), 'south');
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await active();
  assert.deepEqual(await status(), completed);
  assert.equal(requests.length, 2); // One fetch per document, not per entry.
  assert.equal(await page.evaluate(() => loadGame().player.worldMapId), 'east');
  console.log('PASS touch gate, south/east round trip, saved region and no duplicate reward');
}

async function fallback(page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /webgl/.test(type) ? null : get.call(this, type, ...args);
    };
  });
  await boot(page);
  await enter(page);
  await page.waitForFunction(() => window.EastHD2D && PERF_CONFIG.staticWorldReady);
  assert.equal(
    await page.evaluate(() => {
      const gate = FLAT_WORLD.pois.find((p) => p.id === 'travel_gate');
      return !EastHD2D.active && !!planNavigationV2830(gate)?.length && saveGame();
    }),
    true
  );
  console.log('PASS unavailable WebGL retains the playable painted map');
}

async function observeEastContext(page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      const ctx = get.apply(this, arguments);
      if (type === 'webgl2' && options?.preserveDrawingBuffer) window.eastContext = ctx;
      return ctx;
    };
  });
}

async function mountain(page) {
  await observeEastContext(page);
  await page.addInitScript(() => localStorage.setItem('xiantu_gfx_quality_v2876', 'high'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await enter(page);
  await page.waitForFunction(() => window.EastHD2D?.active, null, { timeout: 45000 });
  await page.evaluate(() => {
    resetWorldMovementV28686();
    updateMapNpcWalkV1 = () => {};
    resetMapNpcWalkV1();
    Object.assign(FLAT_WORLD.player, { x: 509, y: 362 });
    revealExplorationV2828();
    FLAT_WORLD.monsters = [{
      id: 'cliff-tiger', regionId: 'east', x: 545, y: 340, alive: true, radius: 18,
      dir: { x: 0, y: 0 }, dirTimer: 5, battleCooldown: 0,
      enemy: { name: '灵兽', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
    }];
    const api = window.HD2DActors;
    const sample = {};
    window.eastSample = sample;
    window.HD2DActors = {
      ...api,
      begin(ctx, options) {
        sample.frame = options.frame;
        api.begin(ctx, sample.full ? { ...options, frame: null } : options);
      },
      actor(kind, o, q) {
        const result = api.actor(kind, o, q);
        if (kind === 'hero') {
          const f = sample.frame;
          // The settled 40-degree lens has no overscan. Check both camera axes.
          const [x, y, z] = q.scene, m = f?.vp;
          sample.ready = f?.p5 > 2.7 && Math.abs(m[0] * x + m[12]) < .01 &&
            Math.abs(m[7] * y + m[11] * z + m[15] - q.depth) < .01;
        }
        sample[kind] = result;
        return result;
      },
      end(options) {
        sample.labels = api.end(options);
        return sample.labels;
      }
    };
  });
  await page.waitForFunction(() => eastSample.ready && !!monsterWalkImageV1('tiger'));
  const pixels = await page.evaluate(() => {
    const c = document.querySelector('#worldCanvas'), ctx = c.getContext('2d');
    const tiger = FLAT_WORLD.monsters[0], t = performance.now();
    const box = eastSample.monster.box, d = c.width / c.clientWidth;
    const w = Math.round(box.w * d), h = Math.round(box.h * d);
    function crop(alive, full) {
      tiger.alive = alive;
      eastSample.full = full;
      drawFlatWorld(t, 0);
      return ctx.getImageData(Math.round(box.x * d), Math.round(box.y * d), w, h).data;
    }
    // East includes its cached colour photo in worldCanvas. Compare RGB at
    // identical times, excluding any texels indistinguishable from the rock.
    const empty = crop(false, false), full = crop(true, true), masked = crop(true, false);
    function diff(a, b, i) {
      return Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    }
    let clear = 0, hidden = 0, hiddenRow = -1, reopens = 0;
    for (let i = 0; i < full.length; i += 4) {
      if (diff(full, empty, i) < 45) continue;
      const left = (i >> 2) % w < w / 2;
      const shown = diff(masked, full, i), covered = diff(masked, empty, i);
      if (left && shown < 8) clear++;
      if (!left && covered < 8) hidden++;
      // The cliff covers the right side. Ignore blended edge pixels and count
      // returns to clear tiger pixels after rock on the same scanline.
      const row = Math.floor((i >> 2) / w);
      if (covered < 12) hiddenRow = row;
      if (shown < 12 && hiddenRow === row) {
        reopens++;
        hiddenRow = -1;
      }
    }
    const hit = b => b && EastHD2D.pick((b.x + b.w / 2) / c.clientWidth, (b.y + b.h / 2) / c.clientHeight)?.poi?.id;
    const npc = eastSample.npc.box;
    const name = eastSample.labels.find(b => b.poi.id === 'beast_npc' && b.y >= npc.y + npc.h);
    return { visible: eastSample.monster.visible, clear, hidden, reopens, height: h, body: hit(npc), name: hit(name) };
  });
  assert.ok(pixels.visible > .2 && pixels.visible < .8 && pixels.clear > 200 && pixels.hidden > 200, JSON.stringify(pixels));
  assert.ok(pixels.reopens < pixels.height * .15, 'fragmented cliff edge: ' + JSON.stringify(pixels));
  assert.deepEqual([pixels.body, pixels.name], ['beast_npc', 'beast_npc']);
  await page.screenshot({ path: out + '/mountain.png' });
  console.log('PASS mountain clips the tiger, child body and name agree', pixels);

  // Hold only the colour fence while the earlier depth transfer can finish.
  // Moving one step must keep the displayed pair until the next delivery.
  const pair = await page.evaluate(async () => {
    const gl = window.eastContext, before = eastSample.frame;
    const fence = gl.fenceSync, wait = gl.clientWaitSync;
    let last, polls = 0, blocked = false;
    gl.fenceSync = function (...args) {
      last = fence.apply(this, args);
      return last;
    };
    gl.clientWaitSync = function (sync, flags, timeout) {
      if (timeout !== 0) blocked = true;
      if (sync !== last) return wait.call(this, sync, flags, timeout);
      polls++;
      return gl.TIMEOUT_EXPIRED;
    };
    try {
      FLAT_WORLD.player.x += 20;
      drawFlatWorld(performance.now(), 0);
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      drawFlatWorld(performance.now(), 0);
      return { same: before === eastSample.frame, id: before.id, polls, blocked };
    } finally {
      gl.fenceSync = fence;
      gl.clientWaitSync = wait;
    }
  });
  assert.ok(pair.same && pair.polls > 0 && !pair.blocked, JSON.stringify(pair));
  await page.waitForFunction(id => eastSample.ready && eastSample.frame.id > id, pair.id);
  console.log('PASS zero-wait fence keeps the displayed depth until the next photo', pair);
}

async function lifecycle(page, requests) {
  await observeEastContext(page);
  await boot(page);
  await enter(page);
  const active = () => page.waitForFunction(() => window.EastHD2D?.active, null, { timeout: 45000 });
  const painted = () =>
    page.waitForFunction(() => !EastHD2D.busy && !EastHD2D.active && PERF_CONFIG.staticWorldReady);
  const state = () =>
    page.evaluate(() => [
      currentRegion,
      player.worldMapId,
      FLAT_WORLD.player.x,
      FLAT_WORLD.player.y,
      surveyStepV2868124()
    ]);
  await active();
  const start = await state();
  assert.equal(
    await page.evaluate(() => {
      const canvas = window.eastContext.canvas;
      const width = canvas.width,
        height = canvas.height;
      for (let i = 0; i < 3; i++) {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        if (FLAT_WORLD.raf != null || mapIdleTimerV2865 != null) return false;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        const loop = FLAT_WORLD.raf;
        resumeVisualsV2767();
        if (loop == null || loop !== FLAT_WORLD.raf || mapIdleTimerV2865 != null) return false;
      }
      return canvas === window.eastContext.canvas && width === canvas.width && height === canvas.height;
    }),
    true
  );
  await page.evaluate(() => setScene25dV2888(false));
  await painted();
  assert.equal(
    await page.evaluate(() => {
      const ok = setGraphicsQualityV2903('low');
      setScene25dV2888(true);
      closeWorldOverlay();
      return ok;
    }),
    true
  );
  await painted();
  assert.equal(
    await page.evaluate(() => {
      const ok = setGraphicsQualityV2903('high');
      closeWorldOverlay();
      return ok;
    }),
    true
  );
  await active();
  assert.equal(requests.length, 1);
  assert.deepEqual(await state(), start);
  await page.evaluate(() => window.eastContext.getExtension('WEBGL_lose_context').loseContext());
  await painted();
  assert.deepEqual(await state(), start);
  assert.equal(await page.evaluate(() => saveGame() && loadGame().player.worldMapId), 'east');
  console.log('PASS pause and resume, relief and graphics settings, context loss and save');
}

async function missingScript(page) {
  let failed = false;
  await page.route('**/hd2d-east.js', (route) => {
    failed = true;
    return route.abort();
  });
  await boot(page);
  await enter(page);
  await page.waitForFunction(() => eastSceneFailed && PERF_CONFIG.staticWorldReady);
  assert.ok(failed);
  assert.equal(await page.evaluate(() => !window.EastHD2D && saveGame() && loadGame().player.worldMapId), 'east');
  await page.evaluate(() => showWorldTravelMenu());
  await page
    .locator('#choices')
    .getByRole('button', { name: /前往南域/ })
    .click();
  await page.waitForFunction(() => currentRegion === 'south' && player.worldMapId === 'south');
  console.log('PASS missing renderer script, painted map, save and return to south');
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader']
  });
  try {
    for (const probe of [journey, mountain, lifecycle, fallback, missingScript]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
      const errors = [],
        requests = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/hd2d-east.js')) requests.push(url.pathname);
        return url.origin === origin ? route.continue() : route.abort();
      });
      try {
        await probe(page, requests);
        assert.deepEqual(errors, []);
      } catch (err) {
        console.error(errors, await page.evaluate(() => document.body.innerText.slice(0, 360)));
        await page.screenshot({ path: out + '/failure.png' });
        throw err;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
