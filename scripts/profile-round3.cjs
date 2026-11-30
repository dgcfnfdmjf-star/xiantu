'use strict';

// Run the local game with npm start, then run this script. No probes ship with the game.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const out = process.argv[2] || 'output/playwright/perf-round3/run';
const origin = 'http://127.0.0.1:' + (process.env.PORT || 8765);
const write = (name, obj) => fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(obj) + '\n');
const round = n => Math.round(n * 1000) / 1000;
const scenes = ['standing', 'walking', 'desktop-walking', 'duel'];

function stats(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return { n: values.length, mean: round(values.reduce((a, b) => a + b, 0) / values.length),
    p50: round(sorted[Math.ceil(.5 * sorted.length) - 1]), p95: round(sorted[Math.ceil(.95 * sorted.length) - 1]) };
}

function installProbes(scene) {
  let samples, duelPaint = 0;
  const reset = () => {
    samples = { frames: [], render: [], update: [], mini: [], longTasks: [], travel: 0 };
  };
  reset();
  const observer = new PerformanceObserver(list => {
    for (const task of list.getEntries()) samples.longTasks.push([task.startTime, task.duration]);
  });
  observer.observe({ type: 'longtask' });
  // Count rendered frames (mobile and the duel have independent caps), not display RAFs.
  if (scene === 'duel') {
    const request = window.requestAnimationFrame.bind(window);
    const wrappers = new WeakMap();
    window.requestAnimationFrame = cb => {
      if (cb.name !== 'draw') return request(cb);
      if (!wrappers.has(cb)) wrappers.set(cb, t => {
        const count = duelPaint, start = performance.now();
        cb(t);
        if (count !== duelPaint) {
          samples.frames.push(t);
          samples.render.push(performance.now() - start);
        }
      });
      return request(wrappers.get(cb));
    };
  } else {
    for (const [fn, field] of [['drawFlatWorld', 'render'], ['updateFlatWorld', 'update'], ['drawWorldMinimap', 'mini']]) {
      const original = window[fn];
      window[fn] = function(t) {
        const p = FLAT_WORLD.player, x = p.x, y = p.y;
        if (field === 'update' && scene.endsWith('walking')) {
          // Turn at the two ends of the same 80-unit village path on every run.
          if (x <= 783) { FLAT_WORLD.keys.d = true; FLAT_WORLD.keys.a = false; }
          if (x >= 863) { FLAT_WORLD.keys.d = false; FLAT_WORLD.keys.a = true; }
        }
        const start = performance.now();
        const result = original.apply(this, arguments);
        samples[field].push(performance.now() - start);
        if (field === 'render') samples.frames.push(t);
        if (field === 'update') samples.travel += Math.hypot(p.x - x, p.y - y);
        return result;
      };
    }
  }

  const counts = {}, commands = {}, functions = {};
  window.perfRound = {
    reset,
    samples: () => samples,
    watchDuel() {
      const ctx = document.querySelector('#combatArena .duel25-canvas').getContext('2d');
      ctx.clearRect = function() {
        duelPaint++; return CanvasRenderingContext2D.prototype.clearRect.apply(this, arguments);
      };
    },
    // Install only AFTER timing and allocation/CPU sampling; counting every submission has overhead.
    countPaints() {
      const match = window.matchMedia;
      window.matchMedia = function(query) {
        commands['matchMedia ' + query] = (commands['matchMedia ' + query] || 0) + 1;
        return match.apply(this, arguments);
      };
      for (const name of ['lineTo', 'moveTo', 'clip']) {
        const proto = CanvasRenderingContext2D.prototype, original = proto[name];
        proto[name] = function() {
          commands[name] = (commands[name] || 0) + 1;
          return original.apply(this, arguments);
        };
      }
      for (const name of ['getMaxHp', 'monsterWalkStepClearV1', 'mapNpcWalkClearV1', 'resolvePlayerMotionV2896',
        'drawWildMaskV286898', 'poiTapBoxV2904', 's25JoinedWorldLightV286896', 'drawWorldLabelsV2836',
        'isWorldOverlayOpen', 's25ForegroundV2888', 's25CloudShadowsV2888']) {
        const original = window[name];
        if (typeof original !== 'function') continue;
        const metric = functions[name] = { calls: 0, totalMs: 0 };
        window[name] = function() {
          const start = performance.now(), result = original.apply(this, arguments);
          metric.calls++;
          metric.totalMs += performance.now() - start;
          return result;
        };
      }
      for (const name of ['clearRect', 'fillRect', 'strokeRect', 'fill', 'stroke', 'drawImage', 'fillText', 'strokeText', 'putImageData']) {
        const proto = CanvasRenderingContext2D.prototype, original = proto[name];
        proto[name] = function() {
          counts[name] = (counts[name] || 0) + 1;
          return original.apply(this, arguments);
        };
      }
    },
    counts, commands, functions,
    state() {
      const w = FLAT_WORLD, c = document.querySelector(scene === 'duel' ? '.duel25-canvas' : '#worldCanvas');
      return { region: currentRegion, gameState, player: [w.player.x, w.player.y], moving: !!w.moving,
        pois: w.pois.length, monsters: w.monsters.filter(m => m.alive).length, colliders: w.colliders.length,
        decor: w.decor.length, canvas: [c.width, c.height], dpr: devicePixelRatio, mobileCap: PERF_CONFIG.mobile,
        backdropDecoded: wildSceneReadyV286898(), weather: mapWeatherV2893(), phase: mapDayPhaseV2893() };
    }
  };
}

async function prepare(context, scene, existingPage) {
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await context.addInitScript(() => {
    let seed = 93214;
    window.resetProfileSeed = () => { seed = 93214; };
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  });
  const page = existingPage || await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(origin + '/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.locator('#playerName').fill('帧耗采样');
  await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  await page.evaluate(() => {
    closeWorldOverlay();
    player.tutorial.skipped = true;
    player.firstJourneyV28687 = { step: 5 };
    closeTutorialBubble();
    tutorialState.active = false;
    // Freeze the weather/lighting input for like-for-like submissions on different days.
    mapWeatherV2893 = () => 'mist';
    mapDayPhaseV2893 = () => 'day';
    updateWorldHUD();
  });
  await page.waitForFunction(() => wildSceneReadyV286898() && !isWorldOverlayOpen());
  await page.evaluate(() => {
    // Populate the normal two-monster south cap with the game's own spawner before sampling.
    FLAT_WORLD.monsters.length = 0;
    resetProfileSeed();
    for (let i = 0; i < 20 && FLAT_WORLD.monsters.length < 2; i++) spawnMonsters(2);
    if (FLAT_WORLD.monsters.length !== 2) throw new Error('south spawn fixture did not fill');
    FLAT_WORLD.monsters.forEach((m, i) => { m.id = 'wm_profile_' + i; });
  });
  await page.evaluate(installProbes, scene);
  if (scene === 'duel') {
    await page.evaluate(() => startCombat({ name: '妖虎', hp: 60, maxHp: 60, atk: 3, def: 1, gold: 1,
      exp: 1, _realmLevel: 0, _realmPhase: 0, _isTaskBattle: true }));
    await page.locator('#combatArena.duel25-active .duel25-canvas').waitFor();
    await page.evaluate(() => { toggleCinemaPauseV2756(); perfRound.watchDuel(); });
  }
  await page.waitForTimeout(3500);
  assert.deepEqual(errors, []);
  return { page, errors };
}

function allocationSites(root) {
  const weights = new Map();
  function visit(node) {
    if (node.selfSize) {
      const key = site(node.callFrame);
      weights.set(key, (weights.get(key) || 0) + node.selfSize);
    }
    node.children.forEach(visit);
  }
  visit(root);
  return [...weights.entries()].sort((a, b) => b[1] - a[1]);
}
function site(frame) {
  return (frame.functionName || '(anonymous)') + '@' + frame.url.split('/').pop().split('?')[0] + ':' + (frame.lineNumber + 1);
}

async function profile(browser, scene) {
  const desktop = scene === 'desktop-walking';
  const viewport = desktop ? { width: 1280, height: 720 } : { width: 390, height: 844 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1,
    isMobile: !desktop, hasTouch: !desktop, timezoneId: 'UTC' });
  try {
    const { page, errors } = await prepare(context, scene);
    const cdp = await context.newCDPSession(page);
    const sceneStart = await page.evaluate(() => perfRound.state());
    const windows = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => perfRound.reset());
      await page.waitForTimeout(2200);
      windows.push(await page.evaluate(() => perfRound.samples()));
    }
    write(scene + '-timings', windows);
    const deltas = windows.flatMap(w => w.frames.slice(1).map((t, i) => round(t - w.frames[i])));
    assert(deltas.length >= 45, scene + ' stopped rendering');
    const times = { fps: round(1000 * deltas.length / deltas.reduce((a, b) => a + b, 0)),
      intervalMs: stats(deltas), renderMs: stats(windows.flatMap(w => w.render)),
      updateMs: stats(windows.flatMap(w => w.update)), minimapMs: stats(windows.flatMap(w => w.mini)),
      longTasks: windows.flatMap(w => w.longTasks), travel: round(windows.reduce((sum, w) => sum + w.travel, 0)) };
    if (scene.endsWith('walking')) assert(times.travel > 1000, 'village walk failed to move');

    // Separate diagnostic window. Sampling transient objects avoids measuring only live heap growth.
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.evaluate(() => perfRound.reset());
    await cdp.send('Profiler.start');
    await page.waitForTimeout(2400);
    const { profile: cpu } = await cdp.send('Profiler.stop');
    const { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
    const diagnosticFrames = await page.evaluate(() => perfRound.samples().frames.length);
    write(scene + '-cpu', cpu); write(scene + '-heap', heap);
    const sites = allocationSites(heap.head);
    const cpuWeights = new Map();
    for (const { callFrame, hitCount } of cpu.nodes) {
      if (!hitCount || !callFrame.url.includes('/xiantu-')) continue;
      const key = site(callFrame);
      cpuWeights.set(key, (cpuWeights.get(key) || 0) + hitCount);
    }
    const cpuSites = [...cpuWeights].sort((a, b) => b[1] - a[1]).slice(0, 12);
    await page.evaluate(() => { perfRound.reset(); perfRound.countPaints(); });
    await page.waitForTimeout(2000);
    const paints = await page.evaluate(() => ({ calls: perfRound.counts, commands: perfRound.commands, functions: perfRound.functions, frames: perfRound.samples().frames.length }));
    const sceneEnd = await page.evaluate(() => perfRound.state());
    assert.equal(sceneEnd.gameState, scene === 'duel' ? 'combat' : 'exploring');
    assert.equal(sceneStart.region, sceneEnd.region);
    assert.equal(sceneStart.monsters, sceneEnd.monsters);
    assert(paints.frames > 10 && diagnosticFrames > 10);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(out, scene + '.png') });
    return { viewport, sceneStart, sceneEnd, ...times, paints, paintCallsPerFrame: round(Object.values(paints.calls)
      .reduce((sum, n) => sum + n, 0) / paints.frames), diagnosticFrames,
      sampledBytesPerFrame: round(sites.reduce((sum, row) => sum + row[1], 0) / diagnosticFrames),
      topAllocationsBytes: sites.slice(0, 12), cpuSamplesTotal: cpu.samples.length, topGameSelfCpuSamples: cpuSites };
  } finally { await context.close(); }
}

module.exports = { prepare, stats, allocationSites };

if (require.main === module) (async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const summary = { browser: browser.version(), headless: true, platform: process.platform + '-' + process.arch,
      cpu: os.cpus()[0]?.model, logicalCpusAvailable: os.availableParallelism(), seed: 93214, scenes: {} };
    for (const scene of (process.argv.length > 3 ? process.argv.slice(3) : scenes)) {
      assert(scenes.includes(scene));
      summary.scenes[scene] = await profile(browser, scene);
      write('summary', summary);
      console.log(scene, JSON.stringify(summary.scenes[scene]));
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
