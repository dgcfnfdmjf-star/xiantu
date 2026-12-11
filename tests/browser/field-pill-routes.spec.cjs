const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
const herbId = 'explore_v2828_3';

async function openHerbRoute(page) {
  const drawer = page.locator('#worldExploreDrawer');
  if (!(await drawer.evaluate(el => el.open))) await drawer.locator('summary').tap();
  await drawer.getByRole('button', { name: /探索手册/ }).tap();
  const story = page.locator('#storyPanel');
  await story.getByRole('button', { name: '继续备药' }).tap();
  await story.getByRole('button', { name: '前往已发现的野生灵草' }).tap();
}

async function visitFork(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await page.locator('#playerName').fill('试药客');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  await page.evaluate(() => {
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.tutorial.skipped = true;
    player.tutorial.activeStep = null;
    player.tutorial.readPopups = ['training_reward', 'first_wild_contact'];
    player.tutorial.fieldPillPrep = 'active';
    player.firstJourneyV28687 = { step: 5 };
    player.hp = Math.floor(getMaxHp() * .4);
    player.materials = {};
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
  });
  await page.waitForFunction(() => wildSceneReadyV286898());
  await page.evaluate(id => {
    const field = FLAT_WORLD, hero = field.player;
    const patch = field.pois.find(p => p.id === id);
    // This player has previously seen the real herb patch. Reuse the same
    // foot of the hill and one stationary, contact-enabled bandit in both runs.
    Object.assign(hero, { x: patch.x, y: patch.y });
    revealExplorationV2828();
    Object.assign(hero, { x: 570, y: 920 });
    revealExplorationV2828();
    field._regionSpawnPending = 0;
    field.monsterSpawnTimer = 0;
    field.monsters = [{
      id: 'fork-bandit', regionId: 'south', x: 455, y: 910,
      radius: 18, speed: 0, dir: { x: 0, y: 0 }, dirTimer: 99,
      alive: true, inCombat: false, battleCooldown: 0,
      enemy: { ...createRegionEnemyTemplate(getRegionInfo('south'), '山贼'), _realmLevel: 0, _realmPhase: 0 }
    }];
    updateWorldHUD();
  }, herbId);
  await page.waitForFunction(() => FLAT_WORLD._drawItems?.some(item => item.id === 'fork-bandit'));
  await openHerbRoute(page);
}

// Sample native movement after the actual choice. Neither the planner nor the
// movement and encounter callbacks are replaced by this observer.
async function walk(page, button) {
  await button.evaluate(el => {
    const p = FLAT_WORLD.player, bandit = FLAT_WORLD.monsters.find(m => m.id === 'fork-bandit');
    let last = { x: p.x, y: p.y };
    window.forkTrace = { walked: 0, nearestBandit: Infinity, clearance: Infinity };
    const trace = window.forkTrace;
    function sample() {
      const nav = autoNavigationV2830;
      if (nav && !trace.plan) {
        trace.plan = [last, ...nav.route].map(({ x, y }) => ({ x, y }));
        trace.length = trace.plan.reduce((sum, q, i, points) => i
          ? sum + Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) : sum, 0);
      }
      trace.walked += Math.hypot(p.x - last.x, p.y - last.y);
      trace.nearestBandit = Math.min(trace.nearestBandit, Math.hypot(p.x - bandit.x, p.y - bandit.y));
      for (const c of FLAT_WORLD.colliders) {
        trace.clearance = Math.min(trace.clearance, Math.hypot(p.x - c.x, p.y - c.y) - c.radius - p.r);
      }
      last = { x: p.x, y: p.y };
      if (trace.plan && !nav) trace.end = last;
      else requestAnimationFrame(sample);
    }
    el.addEventListener('click', () => requestAnimationFrame(sample), { once: true });
  });
  await button.tap();
}

async function travelResult(page, testInfo) {
  await page.waitForFunction(() => !!window.forkTrace?.end);
  const trace = await page.evaluate(() => window.forkTrace);
  expect(trace.clearance).toBeGreaterThanOrEqual(-.1);
  await testInfo.attach('travel', { body: JSON.stringify(trace, null, 2), contentType: 'application/json' });
  return trace;
}

const shortcut = page => page.getByRole('button', { name: /穿近路/ });
const detour = page => page.getByRole('button', { name: /顺山道绕行/ });

test('the short herb trail naturally contacts the visible bandit and stops the journey', async ({ page }, testInfo) => {
  await visitFork(page);
  for (const choice of [shortcut(page), detour(page)]) {
    // Both alternatives must be tappable together in the opening landscape view.
    await expect.poll(() => choice.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath('p2-fork-landscape.png') });
  await walk(page, shortcut(page));
  await expect(page.locator('#taskBattlePromptV2868103')).toContainText('山贼挡在路前');
  const trace = await travelResult(page, testInfo);
  expect(trace.nearestBandit).toBeLessThan(60);
  expect(trace.walked).toBeLessThan(trace.length);
  expect(await page.evaluate(id => !!explorationV2828().claimed[id], herbId)).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('p2-short-encounter.png') });
});

test('the longer mountain trail reaches the same herb on foot and only pays out once', async ({ page }, testInfo) => {
  await visitFork(page);
  const shortLength = await page.evaluate(id => {
    let last = FLAT_WORLD.player, length = 0;
    for (const point of planNavigationV2830(FLAT_WORLD.pois.find(p => p.id === id))) {
      length += Math.hypot(last.x - point.x, last.y - point.y);
      last = point;
    }
    return length;
  }, herbId);
  await walk(page, detour(page));
  const trace = await travelResult(page, testInfo);
  expect(trace.length).toBeGreaterThan(shortLength);
  expect(trace.walked).toBeGreaterThan(shortLength);
  expect(trace.nearestBandit).toBeGreaterThanOrEqual(60);
  expect(await page.evaluate(() => FLAT_WORLD.nearby?.id)).toBe(herbId);
  await expect(page.locator('#taskBattlePromptV2868103')).toHaveCount(0);
  const interact = page.locator('#touchAction');
  await expect(interact).toHaveText('采集野生灵草');
  const beforeClaim = await page.evaluate(() => player.materials['灵草'] || 0);
  await interact.tap();
  const claim = page.getByRole('button', { name: /领取资源.*灵草/ });
  await claim.tap();
  await expect(page.locator('#storyPanel')).toContainText('奖励已领取');
  expect(await page.evaluate(id => [player.materials['灵草'], explorationV2828().claimed[id]], herbId))
    .toEqual([beforeClaim + 3, 'take']);
  await page.locator('#choices').getByRole('button', { name: '返回地图', exact: true }).tap();
  await expect(page.locator('#worldInteractText')).toHaveText('野生灵草 · 已采过');
  await page.screenshot({ path: testInfo.outputPath('p2-detour-harvest.png') });
  await interact.tap();
  await expect(claim).toHaveCount(0);
  expect(await page.evaluate(() => player.materials['灵草'])).toBe(beforeClaim + 3);
});

test('manual movement takes over a herb detour without collecting the destination', async ({ page }) => {
  await visitFork(page);
  await detour(page).tap();
  await page.waitForFunction(() => !!autoNavigationV2830);
  const joystick = await page.locator('#virtualJoystick').boundingBox();
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
    { x: joystick.x + joystick.width * .75, y: joystick.y + joystick.height * .5 }
  ] });
  await page.waitForFunction(() => !autoNavigationV2830 && !fieldHerbFocus());
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await page.evaluate(id => [player.tutorial.fieldPillPrep, !!explorationV2828().claimed[id]], herbId))
    .toEqual(['active', false]);
});

test('a different wandering monster can still intercept the mountain detour', async ({ page }) => {
  await visitFork(page);
  // A second monster is standing on the first bend. It does not obstruct the
  // shortcut, so the choice referred to the first bandit alone.
  await page.evaluate(() => {
    const first = FLAT_WORLD.monsters.find(m => m.id === 'fork-bandit');
    FLAT_WORLD.monsters.push({ ...first, id: 'fork-wolf', x: 550, y: 805, dir: { x: 0, y: 0 },
      enemy: { ...createRegionEnemyTemplate(getRegionInfo('south'), '野狼'), _realmLevel: 0, _realmPhase: 0 } });
  });
  await detour(page).tap();
  await expect(page.locator('#taskBattlePromptV2868103')).toContainText('野狼挡在路前');
  expect(await page.evaluate(() => !!autoNavigationV2830)).toBe(false);
});
