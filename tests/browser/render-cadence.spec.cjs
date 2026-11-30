'use strict';

const {test, expect} = require('@playwright/test');

test.beforeEach(async ({page}) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.locator('#playerName').waitFor();
});

test('mobile map keeps its 30 FPS budget between display refreshes', async ({page}) => {
  await page.locator('#playerName').fill('帧率回归');
  await page.getByRole('button', {name: '开始修仙', exact: true}).click();
  const runs = await page.evaluate(() => {
    closeWorldOverlay();
    player.tutorial.skipped = true;
    closeTutorialBubble();
    tutorialState.active = false;
    PERF_CONFIG.mobile = true;
    let frames = 0, seconds = 0;
    drawFlatWorld = () => { frames++; };
    updateFlatWorld = dt => { seconds += dt; };
    const sample = hz => {
      pauseVisualsV2767();
      resumeVisualsV2767();
      const start = FLAT_WORLD.lastTime;
      const tick = t => {
        cancelAnimationFrame(FLAT_WORLD.raf);
        flatWorldLoop(t);
      };
      tick(start);
      frames = seconds = 0;
      for (let i = 1; i <= hz * 4; i++) tick(start + i * 1000 / hz);
      const steady = {hz, frames, seconds};
      // One long foreground stall draws once and drops its accumulated frame debt.
      tick(start + 9000);
      tick(start + 9005);
      return {...steady, afterStall: frames - steady.frames};
    };
    return [50, 60, 75, 90, 120, 144, 20].map(sample);
  });
  console.log('map draws in four seconds', JSON.stringify(runs));
  for (const run of runs) {
    expect(run.frames, run.hz + ' Hz').toBe(4 * Math.min(30, run.hz));
    expect(run.seconds).toBeCloseTo(4, 6);
    expect(run.afterStall).toBe(1);
  }
});

test('duel draws 15 idle and 30 active frames per second across refresh rates', async ({page}) => {
  await page.evaluate(() => new Promise(resolve => loadBattlePresentationV2868124(resolve)));
  const runs = await page.evaluate(async () => {
    const host = document.createElement('div');
    host.style.width = '340px';
    document.body.append(host);
    // Capture only the duel callback. Timers and asset decoding continue in the browser.
    let callback, frames, time = 1000;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => {
      if (fn.name !== 'draw') return request(fn);
      callback = fn;
      return 123456;
    };
    const realNow = performance.now.bind(performance);
    performance.now = () => time;
    const data = {active: true, compact: true, playerHp: 100, enemyHp: 100, enemyMax: 100};
    const runs = [];
    try {
      for (const hz of [50, 60, 75, 90, 120, 144, 20]) {
        const scene = XiantuDuel25D.create(host, () => data, 'tiger');
        try {
          const deadline = realNow() + 5000;
          while (!scene.ready) {
            if (realNow() > deadline) throw Error('duel artwork did not load');
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          const ctx = scene.canvas.getContext('2d'), clear = ctx.clearRect.bind(ctx);
          ctx.clearRect = (...args) => { frames++; return clear(...args); };
          const sample = (active, seconds) => {
            frames = 0;
            const start = time;
            for (let i = 1; i <= hz * seconds; i++) {
              time = start + i * 1000 / hz;
              if (active && (i - 1) % Math.ceil(hz * .6) === 0) scene.act('player', 'sword');
              callback(time);
            }
            return frames;
          };
          const idle = sample(false, 4), active = sample(true, 4);
          sample(false, 4); // drain the last attack and its tail before measuring idle again
          const idleAgain = sample(false, 4);
          const before = frames;
          time += 5000; callback(time);
          time += 5; callback(time);
          runs.push({hz, idle, active, idleAgain, afterStall: frames - before});
        } finally { scene.destroy(); }
      }
    } finally {
      performance.now = realNow;
      window.requestAnimationFrame = request;
      host.remove();
    }
    return runs;
  });
  console.log('duel draws in four seconds', JSON.stringify(runs));
  for (const run of runs) {
    expect(run.idle, run.hz + ' Hz idle').toBe(60);
    expect(run.active, run.hz + ' Hz active').toBe(4 * Math.min(30, run.hz));
    expect(run.idleAgain, run.hz + ' Hz after attacks').toBe(60);
    expect(run.afterStall).toBe(1);
  }
});
