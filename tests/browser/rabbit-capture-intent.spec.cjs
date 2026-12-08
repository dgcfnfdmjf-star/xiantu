const { test, expect } = require('@playwright/test');

const intent = '#cinemaCaptureIntent';
const capture = '#cinemaCaptureBtnV2756';

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
  await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  await page.evaluate(() => {
    player.tutorial.skipped = true;
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
  });
});

async function startRabbit(page, item = '灵兽绳', flags = {}, field = true) {
  await page.evaluate(({ item, flags, field }) => {
    player.inventory = item ? [item] : [];
    const enemy = { name: '灵纹野兔', hp: 500, maxHp: 500, atk: 2, def: 2, gold: 1, exp: 1, _realmLevel: 0, _realmPhase: 0, _regionId: 'south', ...flags };
    const monster = { id: 'wm_rabbit_test', regionId: enemy._regionId, enemy, x: FLAT_WORLD.player.x + 200, y: FLAT_WORLD.player.y, radius: 18, alive: true, inCombat: true, dir: { x: 0, y: 0 }, speed: 0, battleCooldown: 8 };
    if (field) FLAT_WORLD.monsters = [monster];
    startCombat(enemy, false, false, field ? monster : null);
    currentEnemy.hp = Math.floor(currentEnemy.maxHp / 4);
    updateCombatUI();
    updateCombatChoices();
  }, { item, flags, field });
}

test('eligible rabbit waits only on request, discards in-flight Jev, and resumes on player choice', async ({ page }) => {
  await page.evaluate(() => {
    window.actions = [];
    window.combat = (...args) => actions.push(args);
    window.choosePlayerJevV2846 = (pick, valid) => new Promise(resolve => {
      window.releasePick = () => { window.oldPickValid = valid(); resolve(pick); };
    });
  });
  await startRabbit(page);
  await page.waitForFunction(() => typeof window.releasePick === 'function');
  await page.locator(intent).click();
  await expect(page.locator(intent)).toHaveText('继续攻击');
  await expect(page.locator(capture)).toBeEnabled();
  // Releasing the old request even after returning to the original UI choice must never submit it.
  await page.locator(intent).click();
  await page.evaluate(() => { releasePick(); window.choosePlayerJevV2846 = pick => pick; });
  expect(await page.evaluate(() => [oldPickValid, actions.length])).toEqual([false, 0]);
  await expect.poll(() => page.evaluate(() => actions.length)).toBe(1);
  await page.locator(intent).click();
  await page.evaluate(() => updateCombatChoices());
  await page.waitForTimeout(2100);
  expect(await page.evaluate(() => [actions.length, player.inventory, player.pets.length])).toEqual([1, ['灵兽绳'], 0]);
  await page.locator('#cinemaSkipBtnV2756').click();
  await expect(page.locator(intent)).toBeHidden();
  await page.evaluate(() => setBattlePresentationV2756('cinema'));
  await expect(page.locator(intent)).toHaveText('本场想收服');
});

test('capture eligibility needs a usable item, the correct HP and the player turn', async ({ page }) => {
  await page.evaluate(() => {
    window.actions = 0;
    window.combat = () => actions++;
  });
  await startRabbit(page, null);
  await page.locator(intent).click();
  await expect(page.locator(intent)).toHaveText('取消留手');
  await expect(page.locator(capture)).toBeDisabled();
  const initialActions = await page.evaluate(() => { updateCombatChoices(); return actions; });
  await expect.poll(() => page.evaluate(() => actions)).toBe(initialActions + 1);
  await page.evaluate(() => {
    player.inventory.push('灵兽绳');
    currentEnemy.maxHp = 1000;
    currentEnemy.hp = 251;
    updateCombatChoices();
  });
  await expect.poll(() => page.evaluate(() => actions)).toBe(initialActions + 2);
  await page.evaluate(() => { currentEnemy.hp = 250; isPlayerTurn = false; updateCombatChoices(); });
  await expect(page.locator(intent)).toHaveText('取消留手');
  await expect(page.locator(capture)).toBeDisabled();
  await page.evaluate(() => { isPlayerTurn = true; updateCombatChoices(); });
  await expect(page.locator(intent)).toHaveText('继续攻击');
  await expect(page.locator(capture)).toBeEnabled();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator(capture).click();
  await expect(page.locator('#captureResultV29')).toContainText('收服成功', { timeout: 15000 });
  expect(await page.evaluate(() => [actions, player.inventory.length, player.pets.map(p => p.name)]))
    .toEqual([initialActions + 2, 0, ['灵纹野兔']]);
});

test('cancel the costly item and keep waiting, then a failed capture resumes the encounter', async ({ page }) => {
  await startRabbit(page, '御灵葫芦');
  await page.evaluate(() => { window.actions = 0; window.combat = () => actions++; });
  await page.locator(intent).click();
  const actionsAtHold = await page.evaluate(() => actions);
  await expect(page.locator(capture)).toHaveText('收服 · 御灵葫芦 ×1');
  await page.locator(capture).click();
  const dialog = page.locator('#xtDialogV2868114');
  await expect(dialog).toContainText('价值500灵石');
  await dialog.locator('[data-xt-dialog="cancel"]').click();
  await expect(page.locator(intent)).toHaveText('继续攻击');
  expect(await page.evaluate(() => [actions, player.inventory.length])).toEqual([actionsAtHold, 1]);
  await page.locator(capture).click();
  await page.evaluate(() => { Math.random = () => 0.99; });
  await dialog.locator('[data-xt-dialog="ok"]').click();
  await expect(page.locator('#captureProgressV29')).toBeVisible();
  await expect.poll(() => page.evaluate(() => actions), { timeout: 15000 }).toBe(actionsAtHold + 1);
  expect(await page.evaluate(() => [player.inventory.length, player.pets.length, gameState])).toEqual([0, 0, 'combat']);
  await expect(page.locator(intent)).toHaveText('本场想收服');
});

test('loading a save clears pending capture and only ordinary southern field rabbits offer the opt-in', async ({ page }) => {
  await page.evaluate(() => { player.inventory = ['灵兽绳']; saveGame(); });
  await startRabbit(page);
  await page.locator(intent).click();
  await page.evaluate(() => {
    document.getElementById('cinemaCaptureBtnV2756').click();
    loadAndStart();
    closeWorldOverlay();
  });
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => [player.inventory, player.pets.length, gameState])).toEqual([['灵兽绳'], 0, 'exploring']);
  await startRabbit(page, '灵兽绳', {}, false);
  await expect(page.locator(intent)).toBeHidden();
  for (const flags of [{ name: '碧水灵龟' }, { _regionId: 'east' }, { _isElite: true }, { _isTaskBattle: true }, {}]) {
    await page.evaluate(() => { resetRuntimeState(); });
    await startRabbit(page, '灵兽绳', flags);
    if (Object.keys(flags).length) await expect(page.locator(intent)).toBeHidden();
    else await expect(page.locator(intent)).toHaveText('本场想收服');
  }
});

test('holding asks again if the offered capture item changes before or during the wind-up', async ({ page }) => {
  await startRabbit(page);
  await page.locator(intent).click();
  await expect(page.locator(capture)).toHaveText('收服 · 灵兽绳 ×1');
  await page.evaluate(() => {
    window.captureCalls = 0;
    const original = window.attemptCapture;
    window.attemptCapture = (...args) => { captureCalls++; return original(...args); };
    player.inventory = ['御灵葫芦', '缚灵玉'];
    document.getElementById('cinemaCaptureBtnV2756').click();
  });
  await expect(page.locator(capture)).toHaveText('收服 · 缚灵玉 ×1');
  await page.evaluate(() => { player.inventory = ['御灵葫芦']; updateCombatChoices(); });
  await expect(page.locator(capture)).toHaveText('收服 · 御灵葫芦 ×1');
  await page.evaluate(() => {
    document.getElementById('cinemaCaptureBtnV2756').click();
    player.inventory = ['灵兽绳'];
  });
  await expect(page.locator(capture)).toHaveText('收服 · 灵兽绳 ×1');
  await expect(page.locator(capture)).toBeEnabled();
  expect(await page.evaluate(() => [captureCalls, player.inventory])).toEqual([0, ['灵兽绳']]);
  await page.locator('#cinemaPauseBtnV2756').click();
  await expect(page.locator(capture)).toBeDisabled();
  await expect(page.locator('#cinemaControlsV2756')).not.toHaveClass(/choosing-capture/);
  await page.locator('#cinemaPauseBtnV2756').click();
  await expect(page.locator(intent)).toHaveText('继续攻击');
  await page.evaluate(() => {
    Math.random = () => 0;
    const button = document.getElementById('cinemaCaptureBtnV2756');
    button.click();
    button.click();
  });
  await expect(page.locator('#captureResultV29')).toContainText('收服成功', { timeout: 15000 });
  expect(await page.evaluate(() => [captureCalls, player.inventory, player.pets.length])).toEqual([1, [], 1]);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test.describe(`capture decision at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

    test('touch choices are adjacent, large enough, and both health readouts stay in view', async ({ page }) => {
      await startRabbit(page);
      const controls = page.locator('#cinemaControlsV2756');
      await expect(controls).not.toHaveClass(/choosing-capture/);
      await page.locator(intent).tap();
      await expect(page.locator(capture)).toHaveText('收服 · 灵兽绳 ×1');
      const [first, second] = await Promise.all([page.locator(capture).boundingBox(), page.locator(intent).boundingBox()]);
      expect(second.y).toBe(first.y);
      const gap = second.x - first.x - first.width;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(12);
      await page.locator(capture).focus();
      await page.keyboard.press('Tab');
      await expect(page.locator(intent)).toBeFocused();
      for (const box of [first, second]) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator('#cinemaStatusV2756')).toBeInViewport({ ratio: 1 });
      const health = page.locator('#battleVitalsV286816 span').filter({ hasText: '气血' });
      await expect(health).toHaveCount(2);
      for (const bar of await health.all()) {
        await expect(bar).toBeInViewport({ ratio: 1 });
      }
      await page.locator(intent).tap();
      await expect(controls).not.toHaveClass(/choosing-capture/);
    });
  });
}
