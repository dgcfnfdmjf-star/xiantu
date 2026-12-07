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
  await expect(page.locator('#captureResultV29')).toContainText('收服成功');
  expect(await page.evaluate(() => [actions, player.inventory.length, player.pets.map(p => p.name)]))
    .toEqual([initialActions + 2, 0, ['灵纹野兔']]);
});

test('cancel the costly item and keep waiting, then a failed capture resumes the encounter', async ({ page }) => {
  await startRabbit(page, '御灵葫芦');
  await page.evaluate(() => { window.actions = 0; window.combat = () => actions++; });
  await page.locator(intent).click();
  const actionsAtHold = await page.evaluate(() => actions);
  await page.locator(capture).click();
  const dialog = page.locator('#xtDialogV2868114');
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
  for (const flags of [{ _regionId: 'east' }, { _isElite: true }, { _isTaskBattle: true }, {}]) {
    await page.evaluate(() => { resetRuntimeState(); });
    await startRabbit(page, '灵兽绳', flags);
    if (Object.keys(flags).length) await expect(page.locator(intent)).toBeHidden();
    else await expect(page.locator(intent)).toHaveText('本场想收服');
  }
});
