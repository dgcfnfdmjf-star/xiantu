'use strict';

// Run against the local game server. Only the two changed scripts are served from Git for A.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {setTimeout: sleep} = require('node:timers/promises');
const {gzipSync} = require('node:zlib');
const {chromium} = require('playwright');
const {prepare, stats, allocationSites} = require('./profile-round3.cjs');

const [out, refresh, baseRef, ...selected] = process.argv.slice(2);
const scenes = ['standing', 'walking', 'desktop-walking', 'duel', 'duel-active'];
assert(out && baseRef && (refresh === 'native' || Number(refresh) > 0),
  'Usage: node scripts/profile-frame-pacing.cjs OUTPUT native|HZ BASE_REF [SCENE ...]');
assert(selected.every(scene => scenes.includes(scene)), 'unknown scene');
const base = execFileSync('git', ['rev-parse', '--verify', baseRef + '^{commit}'], {encoding: 'utf8'}).trim();
const baseline = ['xiantu-v2762-core.js', 'xiantu-v2868124-duel-scene.js'].map(name => ({
  name, body: execFileSync('git', ['show', base + ':xiantu-v2831-scroll/' + name], {maxBuffer: 8 << 20})
}));
const dpr = Number(process.env.XIANTU_PROFILE_DPR || 1);
const cpuRate = Number(process.env.XIANTU_PROFILE_CPU || 1);
const trace = process.env.XIANTU_PROFILE_TRACE === '1';
const write = (dir, name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value) + '\n');

async function openPage(browser, context) {
  if (refresh === 'native') return {page: await context.newPage(), stop: async () => {}};
  // Headless shell's real compositor accepts BeginFrames through CDP. Pace them to wall
  // time; skip a missed deadline rather than replaying queued refreshes in a burst.
  const root = await browser.newBrowserCDPSession();
  const {browserContextIds} = await root.send('Target.getBrowserContexts');
  assert.equal(browserContextIds.length, 1);
  const ready = context.waitForEvent('page');
  await root.send('Target.createTarget', {url: 'about:blank', browserContextId: browserContextIds[0],
    enableBeginFrameControl: true});
  await root.detach();
  const page = await ready, cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const {metrics} = await cdp.send('Performance.getMetrics');
  const clock = metrics.find(m => m.name === 'Timestamp').value * 1000;
  const interval = 1000 / Number(refresh), start = performance.now();
  let stopped = false;
  const pump = (async () => {
    for (let next = 1; !stopped; next++) {
      await sleep(Math.max(0, start + next * interval - performance.now()));
      if (stopped) break;
      next = Math.max(next, Math.floor((performance.now() - start) / interval));
      await cdp.send('HeadlessExperimental.beginFrame', {frameTimeTicks: clock + next * interval, interval});
    }
  })();
  return {page, stop: async () => { stopped = true; await pump; }};
}

function cadence(frames) {
  assert(frames.length > 1, 'scene stopped drawing');
  const intervals = frames.slice(1).map((v, i) => v - frames[i]);
  return {fps: 1000 * intervals.length / (frames.at(-1) - frames[0]), intervalMs: stats(intervals)};
}

async function measure(browser, tag, version, index) {
  const desktop = tag === 'desktop-walking', duel = tag.startsWith('duel');
  const viewport = desktop ? {width: 1280, height: 720} : {width: 390, height: 844};
  const dir = path.join(out, tag, index + '-' + version);
  fs.mkdirSync(dir, {recursive: true});
  const context = await browser.newContext({viewport, deviceScaleFactor: dpr, isMobile: !desktop,
    hasTouch: !desktop, timezoneId: 'UTC'});
  try {
    const {page, stop} = await openPage(browser, context);
    try {
      const served = [];
      if (version === 'base') for (const {name, body} of baseline) {
        const pattern = name === 'xiantu-v2762-core.js' ? '**/*xiantu-v2762-core.js?*' : '**/' + name + '*';
        await page.route(pattern, route => {
          served.push(name);
          return route.fulfill({body, contentType: 'application/javascript'});
        });
      }
      const {errors} = await prepare(context, duel ? 'duel' : tag, page);
      if (version === 'base') assert.equal(new Set(served).size, duel ? 2 : 1);
      const cdp = await context.newCDPSession(page);
      if (cpuRate !== 1) await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpuRate});
      await page.evaluate(active => {
        if (active) {
          let side = 0;
          const attack = () => playAttackAnimation(side++ % 2 ? 'enemy' : 'player');
          attack();
          setInterval(attack, 610);
        }
        window.profileRefreshes = [];
        function tick(t) { profileRefreshes.push(t); requestAnimationFrame(tick); }
        requestAnimationFrame(tick);
      }, tag === 'duel-active');
      await page.waitForTimeout(cpuRate === 1 ? 650 : 6500);
      const state = () => page.evaluate(() => ({game: perfRound.state(), fx: XiantuMapFxV2868104.stats()}));
      const start = await state();
      const startMs = await page.evaluate(() => { perfRound.reset(); profileRefreshes.length = 0; return performance.now(); });
      await page.waitForTimeout(4200);
      const timing = await page.evaluate(() => ({endMs: performance.now(), samples: perfRound.samples(), refreshes: profileRefreshes}));
      write(dir, 'timings.json', {...timing, startMs});
      const samples = timing.samples;
      if (tag.endsWith('walking')) assert(samples.travel > 800);
      const end = await state();
      assert.equal(end.game.gameState, duel ? 'combat' : 'exploring');
      assert.equal(end.game.region, start.game.region);
      assert.equal(end.game.monsters, start.game.monsters);
      assert.equal(end.fx.tier, start.fx.tier, 'adaptive quality changed during timing window');

      // Separate window: transient V8 allocations, including objects collected meanwhile.
      await cdp.send('HeapProfiler.startSampling', {samplingInterval: 4096,
        includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true});
      await page.evaluate(() => perfRound.reset());
      await page.waitForTimeout(2200);
      const {profile} = await cdp.send('HeapProfiler.stopSampling');
      const allocationFrames = await page.evaluate(() => perfRound.samples().frames.length);
      assert(allocationFrames > 10);
      const bytes = allocationSites(profile.head).reduce((sum, [, weight]) => sum + weight, 0);
      write(dir, 'heap.json', {allocationFrames, profile});
      if (index <= 2) await page.screenshot({path: path.join(dir, 'scene.png')});
      if (trace && index <= 2) {
        const events = [];
        cdp.on('Tracing.dataCollected', data => events.push(...data.value));
        const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
        await cdp.send('Tracing.start', {categories: 'toplevel,blink,cc,gpu,viz,devtools.timeline,v8'});
        await page.waitForTimeout(2500);
        await cdp.send('Tracing.end'); await done;
        fs.writeFileSync(path.join(dir, 'trace.json.gz'), gzipSync(JSON.stringify({traceEvents: events})));
      }
      assert.deepEqual(errors, []);
      const result = {tag, version, index, base, browser: browser.version(), viewport, dpr, cpuRate, refresh,
        start, end, draws: cadence(samples.frames), display: cadence(timing.refreshes),
        wallFps: samples.frames.length * 1000 / (timing.endMs - startMs), renderMs: stats(samples.render),
        updateMs: stats(samples.update), minimapMs: stats(samples.mini), travel: samples.travel,
        longTasks: samples.longTasks, allocationFrames, bytes, sampledBytesPerFrame: bytes / allocationFrames};
      write(dir, 'summary.json', result);
      console.log(JSON.stringify({tag, version, index, refresh, fps: result.draws.fps,
        p95: result.draws.intervalMs.p95, wallFps: result.wallFps, display: result.display.fps,
        sampledBytesPerFrame: result.sampledBytesPerFrame}));
    } finally { await stop(); }
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: refresh === 'native' ? [] : ['--run-all-compositor-stages-before-draw']});
  try {
    for (const scene of selected.length ? selected : scenes) {
      const order = ['base', 'candidate', 'candidate', 'base'];
      for (const [index, version] of order.entries()) await measure(browser, scene, version, index + 1);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
