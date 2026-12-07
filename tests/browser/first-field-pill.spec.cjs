const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
test.describe.configure({ timeout: 90000 }); // Each journey boots twice to exercise save restoration.

async function enterGame(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

async function woundedEncounter(page, { herbs = 0, pills = 0 } = {}) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await enterGame(page);
  await page.locator('#playerName').fill('试炉');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  await page.evaluate(({ herbs, pills }) => {
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.tutorial.activeStep = null;
    player.tutorial.readPopups = ['training_reward'];
    player.firstJourneyV28687 = { step: 4 };
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    player.materials = { '灵草': herbs };
    player.inventory = Array(pills).fill('小还丹');
    player.hp = Math.floor(getMaxHp() * .7);
    // Put a normal encounter beside an actual southern herb patch. Contact and
    // visibility then use the same code paths as walking the map.
    const patch = FLAT_WORLD.pois.find(p => p.region === 'south' && p.exploreTypeV2828 === 0);
    Object.assign(FLAT_WORLD.player, { x: patch.x, y: patch.y });
    revealExplorationV2828();
    FLAT_WORLD.monsters = [{
      id: 'field-pill-test', regionId: 'south', x: patch.x + 5, y: patch.y,
      radius: 18, speed: 0, dir: { x: 0, y: 0 }, dirTimer: 99,
      alive: true, inCombat: false, battleCooldown: 0,
      enemy: { ...createRegionEnemyTemplate(getRegionInfo('south'), '山贼'), _realmLevel: 0, _realmPhase: 0 }
    }];
    updateWorldMonsters(.016);
  }, { herbs, pills });
}

async function ingredientsAndPills(page) {
  return page.evaluate(() => ({
    herbs: player.materials['灵草'] || 0,
    pills: player.inventory.filter(name => name === '小还丹').length,
    attempts: player.alchemyCount, realm: player.level, region: currentRegion
  }));
}

async function brewOnce(page, roll) {
  const recipe = page.locator('#recipeList .recipe-item').filter({
    has: page.getByText('小还丹', { exact: true })
  });
  await expect(recipe).toContainText('90%');
  const button = recipe.getByRole('button', { name: '×1', exact: true });
  // Control only the roll in the click handler. Inventory, costs, results and
  // persistence are produced by the normal single-furnace button.
  await button.evaluate((el, roll) => {
    el.addEventListener('click', () => {
      const random = Math.random;
      Math.random = () => roll;
      setTimeout(() => { Math.random = random; }, 0);
    }, { capture: true, once: true });
  }, roll);
  await button.tap();
}

function fieldAction(page, action) {
  return page.locator(`[data-field-pill="${action}"]:visible`);
}

async function journal(page) {
  const drawer = page.locator('#worldExploreDrawer');
  if (!(await drawer.evaluate(el => el.open))) await drawer.locator('summary').tap();
  await drawer.locator('#explorationButtonV2829').tap();
}

async function reloadCharacter(page) {
  await page.reload();
  await enterGame(page);
  await page.locator('#loadDialog').getByRole('button', { name: '续行仙途' }).tap();
  // Dismiss the normal return briefing and enter the map.
  await expect(page.locator('#storyPanel')).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');
}

async function openFurnace(page) {
  await fieldAction(page, 'workshop').tap();
  await page.getByRole('button', { name: /前往炼丹/ }).tap();
  await expect(page.locator('#alchemyPanel')).toBeVisible();
}

test('a wounded beginner gathers discovered herbs, resumes the plan and personally brews a field pill', async ({ page }) => {
  await woundedEncounter(page, { pills: 1 });
  await expect(fieldAction(page, 'accept')).toBeVisible();
  // Avoiding does not enroll the player. The optional invitation remains in the journal.
  await page.getByRole('button', { name: '暂且避开', exact: true }).tap();
  await journal(page);
  await fieldAction(page, 'accept').tap();
  await fieldAction(page, 'herb').tap();
  await expect(page.locator('#worldInteractText')).toContainText('野生灵草');
  await page.locator('#touchAction').tap();
  await page.getByRole('button', { name: /领取资源.*灵草/ }).tap();
  await expect(fieldAction(page, 'open')).toBeVisible();
  expect(await ingredientsAndPills(page)).toEqual({ herbs: 3, pills: 1, attempts: 0, realm: 0, region: 'south' });

  await reloadCharacter(page);
  await journal(page);
  await fieldAction(page, 'open').tap();
  await openFurnace(page);
  await expect(fieldAction(page, 'return')).toHaveCount(0);
  await brewOnce(page, .01);
  await expect(page.locator('#alchemyResultV2868110')).toContainText('成丹 1 枚 · 失败 0 炉');
  await fieldAction(page, 'return').tap();
  await expect(page.locator('#alchemyPanel')).toBeHidden();
  expect(await ingredientsAndPills(page)).toEqual({ herbs: 1, pills: 2, attempts: 1, realm: 0, region: 'south' });
  await journal(page);
  await expect(page.locator('#storyPanel [data-field-pill]')).toHaveCount(0);
});

test('a failed single brew uses two herbs, can be put aside and resumed without a free pill', async ({ page }) => {
  await woundedEncounter(page, { herbs: 2 });
  await fieldAction(page, 'accept').tap();
  await openFurnace(page);
  await brewOnce(page, .99);
  await expect(page.locator('#alchemyResultV2868110')).toContainText('成丹 0 枚 · 失败 1 炉');
  await expect(fieldAction(page, 'return')).toHaveCount(0);
  expect(await ingredientsAndPills(page)).toEqual({ herbs: 0, pills: 0, attempts: 1, realm: 0, region: 'south' });

  await page.locator('#alchemyPanel').getByRole('button', { name: '返回地图', exact: true }).first().tap();
  await journal(page);
  await fieldAction(page, 'open').tap();
  await expect(fieldAction(page, 'shop')).toBeVisible();
  await fieldAction(page, 'pause').tap();
  await reloadCharacter(page);
  // A spent map with no available savings must never offer the same patch again.
  await page.evaluate(() => {
    player.gold = 0;
    const claimed = explorationV2828().claimed;
    for (const patch of FLAT_WORLD.pois.filter(p => p.exploreTypeV2828 === 0)) claimed[patch.id] = 'take';
  });
  await journal(page);
  await fieldAction(page, 'accept').tap();
  await expect(fieldAction(page, 'pause')).toBeVisible();
  await expect(fieldAction(page, 'herb')).toHaveCount(0);
  await expect(page.locator('#storyPanel')).toContainText('草点已采尽');
  await expect(page.locator('#storyPanel')).toContainText('你有 0 灵石');
  await expect(fieldAction(page, 'shop')).toBeVisible();
  expect(await ingredientsAndPills(page)).toEqual({ herbs: 0, pills: 0, attempts: 1, realm: 0, region: 'south' });

  // Loading another character invalidates the first character's pending action.
  const afterSwitch = await fieldAction(page, 'pause').evaluate(oldButton => {
    const replacement = createSaveDataV2768();
    replacement.player = { ...replacement.player, name: '另一个道号' };
    loadAndStart(replacement);
    oldButton.click();
    return [player.name, player.tutorial.fieldPillPrep, player.materials['灵草'] || 0];
  });
  expect(afterSwitch).toEqual(['另一个道号', 'active', 0]);
});
