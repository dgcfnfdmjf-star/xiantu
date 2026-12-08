'use strict';

const {test, expect} = require('@playwright/test');
const path = require('node:path');
const {createHash} = require('node:crypto');

// The original Git blob is a test fixture so shallow and offline checkouts use the same oracle.
const reference = process.env.XIANTU_DUEL_REFERENCE || path.join(__dirname, '../fixtures/duel-scene-efa62c40.js');
const stages = [
  {name: 'desktop duel', viewport: {width: 1280, height: 720}, dpr: 1, quality: 'rich', enemy: '妖虎'},
  {name: 'portrait duel', viewport: {width: 390, height: 844}, dpr: 2, quality: 'light', enemy: '血魔老祖'},
  {name: 'landscape preview with reduced motion', viewport: {width: 844, height: 390},
    dpr: 2, quality: 'rich', enemy: '野狼', preview: true, reduced: true}
];

// Run only the duel's pending animation callback on the test clock. The browser continues
// loading images, performing layout and compositing the production canvases normally.
function openReplay({enemy, preview}) {
  const api = window.XiantuDuel25D;
  const create = api.create, raf = window.requestAnimationFrame.bind(window);
  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  const painted = new Set();
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    if (image.src && this.canvas.matches('.duel25-backdrop, .duel25-canvas')) {
      painted.add(new URL(image.src).pathname.split('/').pop());
    }
    return drawImage.call(this, image, ...args);
  };
  window.replayImages = () => [...painted];
  const realNow = performance.now.bind(performance);
  let time = 1000, inDuel = false, callback, duel, foe, draws = 0;
  const run = fn => {
    inDuel = true;
    try { return fn(); } finally { inDuel = false; }
  };
  performance.now = () => inDuel ? time : realNow();
  window.requestAnimationFrame = fn => {
    if (!inDuel) return raf(fn);
    callback = fn;
    return -1;
  };
  api.create = (...args) => {
    duel = run(() => create(...args));
    const ctx = duel.canvas.getContext('2d'), clear = ctx.clearRect.bind(ctx);
    ctx.clearRect = (...rect) => { draws++; return clear(...rect); };
    return duel;
  };

  if (preview) {
    document.getElementById('enemySelect').value = 'wolf';
    selectEnemy();
    state.pet = {name: '野狼'};
  } else {
    player.tutorial.skipped = true;
    closeTutorialBubble();
    tutorialState.active = false;
    closeWorldOverlay();
    player.activePet = {name: '野狼', speciesV286818: '野狼', type: '灵狐', level: 1};
    foe = {name: enemy, hp: 500, maxHp: 500, atk: 3, def: 1, gold: 1, exp: 1,
      _realmLevel: 0, _realmPhase: 0, _isTaskBattle: true};
    startCombat(foe);
    toggleCinemaPauseV2756();
  }

  const ink = window.InkSkillFxV2854;
  ink.profile('炎爆术', 'fire');
  ink.profile('炎阳护盾', 'fire');
  ink.heart.prepare();
  window.replayReady = () => duel.ready && ink.fireBatch.ready('炎爆术') &&
    ink.elementBatch.ready('炎阳护盾') && ink.heart.ready();
  window.replayFrame = ([stamp, event]) => run(() => {
    switch (event) {
      case 'attack':
        duel.act('player', 'sword');
        duel.hit('enemy', 47, false, true);
        break;
      case 'pet and counter':
        duel.hit('enemy', 9, false, false, true);
        duel.act('enemy', 'sword');
        duel.hit('player', 15);
        break;
      case 'spell and statuses':
        if (preview) {
          Object.assign(state, {burnTurns: 2, burnDamage: 7, guardElement: 'fire', guardPool: 31, guardTurns: 2});
        } else {
          Object.assign(foe, {burnTurns: 2, burnStacks: 7});
          applyElementGuardV286818(SKILLS.find(skill => skill.name === '炎阳护盾'));
        }
        duel.act('player', 'fire', '炎爆术');
        duel.hit('enemy', 33);
        break;
      case 'heal':
        duel.hit('player', 12, true);
        break;
      case 'defeat':
        if (preview) state.enemyHp = 0; else foe.hp = 0;
        break;
    }
    time = stamp;
    const next = callback, previousDraws = draws;
    callback = null;
    next(time);
    if (!callback || draws !== previousDraws + 1) throw Error('Missing duel draw at ' + stamp);
  });
}

const timeline = [[1100], [1180, 'attack'], [1270], [1350, 'pet and counter'], [1550], [1790],
  [1990], [2380], [2470, 'spell and statuses'], [2640], [2790], [2930, 'heal'], [3190],
  [3450], [3640, 'defeat'], [3840], [4140]];

async function capture(browser, options, baseline, origin) {
  const context = await browser.newContext({viewport: options.viewport, deviceScaleFactor: options.dpr,
    hasTouch: options.dpr > 1, reducedMotion: options.reduced ? 'reduce' : 'no-preference'});
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let loads = 0;
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/xiantu-v2868124-duel-scene.js') {
        loads++;
        if (baseline) return route.fulfill({path: reference, contentType: 'application/javascript'});
      }
      return route.continue();
    });
    await page.addInitScript(quality => {
      localStorage.setItem('xiantu_skill_fx_v2854', quality);
      let seed = 93214;
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    }, options.quality);
    if (options.preview) {
      await page.goto(origin + '/battle-25d-preview.html');
    } else {
      await page.goto(origin + '/game-v2762.html');
      await page.locator('#introSkipChoiceV2898').check();
      await page.locator('#xiantuSafeBootButton').click();
      await page.locator('#playerName').fill('逐帧试剑');
      await page.getByRole('button', {name: '开始修仙', exact: true}).click();
      await page.evaluate(() => new Promise(resolve => loadBattlePresentationV2868124(() => resolve())));
      // Pixel comparisons step a frozen clock. Decode the same atlas and scenery before installing it,
      // so the asynchronous image-load event cannot schedule the first frame on the live browser clock.
      await page.evaluate(async name => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const scene = XiantuDuel25D.create(host, () => ({active: true, playerHp: 1, enemyHp: 1}), scrollMonsterKeyV2853(name));
        try {
          const backdrop = new Image();
          backdrop.src = './scroll-landscape-v2831.webp';
          await backdrop.decode();
          while (!scene.ready) await new Promise(resolve => setTimeout(resolve, 20));
        } finally { scene.destroy(); host.remove(); }
      }, options.enemy);
    }
    await page.evaluate(openReplay, options);
    await page.waitForFunction(() => replayReady());
    // The actors and landscape load independently. The first sampled frame includes the decoded backdrop.
    await page.evaluate(async () => {
      const image = new Image();
      image.src = './scroll-landscape-v2831.webp';
      await Promise.all([image.decode(), document.fonts.ready]);
    });
    const stage = page.locator(options.preview ? '#stage .duel25-stage' : '#combatArena .duel25-stage');
    const frames = [];
    for (const step of timeline) {
      await page.evaluate(step => replayFrame(step), step);
      frames.push(await stage.screenshot());
    }
    const images = await page.evaluate(() => replayImages());
    expect(images).toEqual(expect.arrayContaining(['scroll-landscape-v2831.webp', 'duel-ink-poses-v28689.webp',
      'flame_burst_impact.png', 'solar_aegis_body.png']));
    expect(images.includes('flame_burst_body.png')).toBe(!options.reduced);
    expect(loads).toBe(1);
    expect(errors).toEqual([]);
    return frames;
  } finally { await context.close(); }
}

async function compareScreenshots(page, before, after) {
  // Identical PNGs necessarily contain identical pixels. Read the width and height from IHDR
  // without re-decoding and transporting two copies of every frame on slow CI machines.
  if (before.equals(after)) return {pixels: before.readUInt32BE(16) * before.readUInt32BE(20), different: 0};
  return page.evaluate(async encoded => {
    async function decode(base64) {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
      const {width, height} = image;
      const ctx = new OffscreenCanvas(width, height).getContext('2d');
      ctx.drawImage(image, 0, 0);
      image.close();
      return {width, height, pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer)};
    }
    const [a, b] = await Promise.all(encoded.map(decode));
    if (a.width !== b.width || a.height !== b.height) throw Error('Duel stage dimensions changed');
    let different = 0;
    for (let i = 0; i < a.pixels.length; i++) if (a.pixels[i] !== b.pixels[i]) different++;
    return {pixels: a.pixels.length, different};
  }, [before.toString('base64'), after.toString('base64')]);
}

for (const options of stages) {
  test('illustrated duel layers match the original pixels in ' + options.name, async ({browser, page, baseURL}, info) => {
    test.setTimeout(90000);
    const before = await capture(browser, options, true, baseURL);
    const after = await capture(browser, options, false, baseURL);
    let pixels = 0;
    for (const [index, frame] of before.entries()) {
      const {pixels: count, different} = await compareScreenshots(page, frame, after[index]);
      if (different) {
        await info.attach('before', {body: frame, contentType: 'image/png'});
        await info.attach('after', {body: after[index], contentType: 'image/png'});
      }
      expect(different, options.name + ' at ' + timeline[index][0] + ' ms').toBe(0);
      pixels += count;
    }
    expect(new Set(before.map(frame => createHash('sha256').update(frame).digest('hex'))).size).toBeGreaterThan(10);
    console.log(options.name, JSON.stringify({frames: before.length, pixels, different: 0}));
  });
}
