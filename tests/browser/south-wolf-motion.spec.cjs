const {test, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

// Observe the illustrated wolf frame and its foot anchor on the real Canvas. Capture
// the game layers at that draw, independently of the browser's screenshot latency.
function recordWolf() {
  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  const clearRect = CanvasRenderingContext2D.prototype.clearRect, stroke = CanvasRenderingContext2D.prototype.stroke;
  const tellPainted = new WeakSet();
  let tellSince;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    tellPainted.delete(this);
    return clearRect.apply(this,args);
  };
  CanvasRenderingContext2D.prototype.stroke = function (...args) {
    if (this.strokeStyle === '#ffe5b7' && this.canvas.classList.contains('duel25-canvas')) tellPainted.add(this);
    return stroke.apply(this,args);
  };
  window.wolfSamples = {};
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    const result = drawImage.call(this, image, ...args);
    if (!this.canvas.classList.contains('duel25-canvas') || !image.src?.includes('duel-ink-poses') ||
        args.length !== 8 || args[1] !== 560 || typeof monsterStateV2844 !== 'function') return result;
    const state = monsterStateV2844();
    if (!state?.wolfIntent) return result;
    const frame = args[0] === 502 ? 1 : args[0] === 970 ? 2 : -1;
    const matrix = this.getTransform(), x = matrix.e * 720 / this.canvas.width;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stage;
    if (state.wolfIntent === 'ready' && frame === 1 && Math.abs(x - 493) < .5 && tellPainted.has(this)) {
      tellSince ??= performance.now();
      // Let the preceding attack's 850ms damage number expire before capturing the held pose.
      if (performance.now()-tellSince>900) stage='crouch';
    }
    if (state.wolfPounce === 'parried' && frame === 2 && matrix.b > .01 && x > 432) stage = 'parried';
    if (state.wolfPounce === 'struck' && frame === 2 && x < (reduced ? 400 : 350) && matrix.b === 0) stage = 'struck';
    if (!stage || window.wolfSamples[stage]) return result;
    const sample = {frame, x, rotation: Math.atan2(matrix.b, matrix.a)};
    window.wolfSamples[stage] = sample;
    if (window.captureWolfImages) queueMicrotask(() => {
      const bg = this.canvas.parentNode.querySelector('.duel25-backdrop');
      const copy = document.createElement('canvas');
      copy.width = this.canvas.width; copy.height = this.canvas.height;
      const ctx = copy.getContext('2d');
      ctx.drawImage(bg, 0, 0, copy.width, copy.height); ctx.drawImage(this.canvas, 0, 0);
      sample.png = copy.toDataURL('image/png').split(',')[1];
    });
    return result;
  };
}

async function startWolf(page, reduced, failure) {
  await page.setViewportSize({width: 390, height: 844});
  await page.emulateMedia({reducedMotion: reduced ? 'reduce' : 'no-preference'});
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  if (failure) {
    await page.route(request => request.pathname.endsWith(failure), route => route.abort());
    await page.route('**/duel-stills/*.webp', route => route.abort());
  } else await page.addInitScript(recordWolf);
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.getByRole('button', {name: '开始修仙', exact: true}).click();
  await page.evaluate(capture => {
    window.captureWolfImages = capture;
    player.tutorial.skipped = true;
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    tutorialState.active = false;
    closeTutorialBubble(); closeWorldOverlay();
    setBattlePresentationV2756('report');
    const enemy = {...createRegionEnemyTemplate(getRegionInfo('south'), '野狼'), _realmLevel:0, _realmPhase:0, _regionId:'south'};
    startCombat(enemy, false, false, {id:'wm_wolf_motion',regionId:'south',enemy});
    // Keep the same ordinary wolf alive for both choices and fix critical-hit rolls.
    currentEnemy.hp = currentEnemy.maxHp = 2000; currentEnemy.atk=30;
    player.hp=getMaxHp(); player.mp=getMaxMp(); Math.random=()=>.5;
    updateCombatUI(); updateCombatChoices();
  }, !!process.env.XIANTU_CAPTURE_WOLF);
}

for (const [response, reduced] of [['parried', false], ['struck', false], ['parried', true], ['struck', true]]) {
  test(`south wolf physically ${response}, reduced motion ${reduced}`, async ({page}) => {
    await startWolf(page,reduced);
    await expect(page.locator('#combatArena')).toHaveClass(/duel25-active/);
    const choices = page.locator('#combatChoices');
    await choices.locator('.quick-skill-v286816').filter({hasText:/^清风剑诀/}).click();
    await expect.poll(() => page.evaluate(() => !!wolfSamples.crouch)).toBe(true);
    const hpBefore = await page.evaluate(() => player.hp);
    if (response === 'parried') await choices.locator('.quick-skill-v286816').filter({hasText:/^御剑术/}).click();
    else await choices.getByRole('button', {name:/普攻/}).click();
    await expect.poll(() => page.evaluate(key => !!wolfSamples[key], response)).toBe(true);
    const result = await page.evaluate(() => ({hp:player.hp, text:monsterStateV2844().wolfResult, samples:wolfSamples}));
    expect(result.hp).toBeLessThan(hpBefore);
    expect(result.text).toContain(response === 'parried' ? '御剑回锋挡下' : '野狼扑击 · 气血减少');
    if (process.env.XIANTU_CAPTURE_WOLF) {
      const dir = path.resolve(__dirname, '../../output/playwright/south-visuals');
      fs.mkdirSync(dir,{recursive:true});
      for (const key of ['crouch',response])
        fs.writeFileSync(path.join(dir,`wolf-${key}-${reduced?'reduced':'motion'}.png`),Buffer.from(result.samples[key].png,'base64'));
    }
  });
}

for (const [response,failure] of [['struck','xiantu-v2868124-duel-scene.js'],['parried','duel-ink-poses-v28689.webp']]) {
  test(`south wolf still shows its response when ${failure} fails`, async ({page}) => {
    await startWolf(page,true,failure);
    const poster=page.locator('#duel25WolfStill'), wolf=poster.locator('.duel25-wolf-actor');
    const choices=page.locator('#combatChoices');
    await expect(poster).toBeVisible();
    expect(await page.evaluate(() => {
      const before=document.getElementById('duel25WolfStill');
      startCombat(currentEnemy,false,false,currentMonsterRef);
      return before===document.getElementById('duel25WolfStill');
    })).toBe(true);
    await choices.locator('.quick-skill-v286816').filter({hasText:/^清风剑诀/}).click();
    await expect(poster).toHaveAttribute('data-pose','ready');
    await expect(wolf).toBeVisible();
    await expect(wolf).toHaveCSS('background-image',/data:image\/webp/);
    const dir=path.resolve(__dirname,'../../output/playwright/south-visuals');
    if (process.env.XIANTU_CAPTURE_WOLF) {
      fs.mkdirSync(dir,{recursive:true});
      await poster.screenshot({path:path.join(dir,'wolf-fallback-ready.png')});
    }
    if(response==='parried') await choices.locator('.quick-skill-v286816').filter({hasText:/^御剑术/}).click();
    else await choices.getByRole('button',{name:/普攻/}).click();
    await expect(poster).toHaveAttribute('data-pose',response);
    await expect(wolf).toHaveCSS('background-position','0px 100%');
    await expect(page.locator('#combatArena')).not.toHaveClass(/duel25-active/);
    if (process.env.XIANTU_CAPTURE_WOLF) await poster.screenshot({path:path.join(dir,`wolf-fallback-${response}.png`)});
  });
}
