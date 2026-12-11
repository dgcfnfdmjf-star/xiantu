const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

async function enterTitle(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

async function startWolf(page, startingHp) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await enterTitle(page);
  await page.locator('#playerName').fill('南山散修');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  await page.evaluate(hp => {
    player.tutorial.skipped = true;
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.tutorial.activeStep = null;
    player.tutorial.readPopups = ['training_reward', 'first_wild_contact'];
    player.firstJourneyV28687 = { step: 5 };
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    setBattlePresentationV2756('report');
    Math.random = () => .5;
    const enemy = { ...createRegionEnemyTemplate(getRegionInfo('south'), '野狼'), _realmLevel: 0, _realmPhase: 0, _regionId: 'south' };
    const wolf = {
      id: 'wm_south_review', enemy, regionId: 'south', x: FLAT_WORLD.player.x + 220, y: FLAT_WORLD.player.y,
      radius: 18, speed: 0, dir: { x: 0, y: 0 }, dirTimer: 99, alive: true, inCombat: true, battleCooldown: 8
    };
    FLAT_WORLD.monsters = [wolf];
    startCombat(enemy, false, false, wolf);
    // Hold damage rolls constant; each remaining HP fixture loses on a different real enemy turn.
    currentEnemy.atk = 30;
    player.hp = hp;
    player.gold = 120;
    updateCombatUI();
    updateCombatChoices();
  }, startingHp);
}

async function tapAttack(page, opening) {
  const choices = page.locator('#combatChoices');
  const button = opening
    ? choices.locator('.quick-skill-v286816').filter({ hasText: /^清风剑诀/ })
    : choices.getByRole('button', { name: /普攻/ });
  await button.tap();
  await page.waitForFunction(() => gameState !== 'combat' || isPlayerTurn);
}

async function screenshot(page, name) {
  if (!process.env.XIANTU_CAPTURE_WOLF_REVIEW) return;
  const dir = path.resolve(__dirname, '../../output/playwright/trail-followup');
  await fs.mkdir(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, 'P2-' + name + '.png') });
}

async function openSavedReview(page) {
  await page.reload();
  await enterTitle(page);
  await page.getByRole('button', { name: '续行仙途', exact: true }).tap();
  await expect(page.locator('#storyPanel')).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');
  await page.locator('#panelToggleBtn').tap();
  await page.locator('#characterPanel .character-utilities summary').tap();
  await page.getByRole('button', { name: '上一场战斗 · 回看' }).tap();
  const details = page.locator('.battle-review-v2878 details').filter({ has: page.locator('summary', { hasText: '详细战报' }) });
  if (!await details.evaluate(node => node.open)) await details.locator('summary').tap();
  return details;
}

for (const lethal of [true, false]) {
  test('defeat jumps to the actual ' + (lethal ? 'finishing' : 'earlier') + ' wolf pounce, then into supplies', async ({ page }) => {
    const orientation = lethal ? 'portrait' : 'landscape';
    if (!lethal) await page.setViewportSize({ width: 844, height: 390 });
    await startWolf(page, lethal ? 100 : 135);
    await tapAttack(page, true);
    await expect.poll(() => page.evaluate(() => monsterStateV2844()?.wolfIntent)).toBe('ready');
    const before = await page.evaluate(() => {
      // Sample HP before the ordinary defeat path restores one point.
      window.addEventListener('xiantu:combat-finishing', () => { window.hpAtWolfFinish = player.hp; }, { once: true });
      return player.hp;
    });
    await tapAttack(page, false);
    const after = await page.evaluate(() => window.hpAtWolfFinish ?? player.hp);
    if (lethal) expect(after).toBe(0);
    else {
      expect(after).toBeGreaterThan(0);
      await tapAttack(page, false);
    }
    const loss = before - after;
    expect(loss).toBeGreaterThan(0);
    const story = page.locator('#storyPanel');
    const jump = story.getByRole('button', { name: '回看这一扑' });
    await expect(jump).toBeVisible();
    await expect(story).toContainText('实际损失 ' + loss + ' 点气血');
    if (lethal) await expect(story).toContainText(/气血降至\s*0/);
    else await expect(story).toContainText('此后仍有交锋');
    await expect(story.getByRole('button', { name: '返回村庄' })).toBeVisible();
    await expect(story.getByRole('button', { name: '查看补给路线' })).toBeVisible();
    await screenshot(page, orientation + '-defeat');

    const expectedLine = '野狼扑击 · 气血减少 ' + loss + ' 点。';
    const original = await page.evaluate(() => ({ review: player.lastBattleReviewV2878, hp: player.hp, gold: player.gold }));
    expect(original.review.logs).toContain(expectedLine);
    expect([original.hp, original.gold]).toEqual([1, 96]);
    await jump.tap();
    const review = page.locator('.battle-review-v2878');
    const marked = review.locator('[data-wolf-pounce]');
    await expect(marked).toContainText(expectedLine);
    const rows = review.locator('details[open]').filter({ has: page.locator('[data-wolf-pounce]') }).locator('p');
    expect(await rows.count()).toBe(original.review.logs.length);
    await expect(rows.nth(original.review.logs.indexOf(expectedLine))).toHaveAttribute('data-wolf-pounce', '');
    await expect(marked).toBeFocused();
    await expect(marked).toBeInViewport({ ratio: 1 });
    expect(await marked.evaluate(node => node.closest('details')?.open)).toBe(true);
    await screenshot(page, orientation + '-review');
    await story.getByRole('button', { name: '查看补给路线' }).tap();
    await expect(story.getByRole('button', { name: '步行前往灵泉' })).toBeVisible();
    if (lethal) {
      const details = await openSavedReview(page);
      await expect(details.locator('[data-wolf-pounce]')).toContainText(expectedLine);
      expect(await page.evaluate(() => ({ review: player.lastBattleReviewV2878, hp: player.hp, gold: player.gold }))).toEqual(original);
    }
  });
}

test('dodging a telegraphed pounce creates no loss shortcut on a later defeat', async ({ page }) => {
  await startWolf(page, 100);
  await page.evaluate(() => { player.activeArtifact = { type: '遁光梭', level: 1 }; });
  await tapAttack(page, true);
  await expect.poll(() => page.evaluate(() => monsterStateV2844()?.wolfIntent)).toBe('ready');
  const hp = await page.evaluate(() => player.hp);
  // Make this one attack pass the artifact's real dodge roll.
  await page.evaluate(() => { Math.random = () => .01; });
  await tapAttack(page, false);
  await expect(page.locator('#combatLog')).toContainText('野狼扑空，本次未受伤');
  expect(await page.evaluate(() => player.hp)).toBe(hp);
  await page.evaluate(() => { Math.random = () => .5; });
  await tapAttack(page, false);
  const story = page.locator('#storyPanel');
  await expect(story.getByRole('button', { name: '查看补给路线' })).toBeVisible();
  await expect(story.getByRole('button', { name: '回看这一扑' })).toHaveCount(0);
  expect(await page.evaluate(() => player.lastBattleReviewV2878.wolfPounce)).toBeUndefined();
});

test('losing before a pounce offers supplies and legacy logs remain readable after reload', async ({ page }) => {
  await startWolf(page, 1);
  await tapAttack(page, true);
  const story = page.locator('#storyPanel');
  await expect(story.getByRole('button', { name: '返回村庄' })).toBeVisible();
  await expect(story.getByRole('button', { name: '回看这一扑' })).toHaveCount(0);
  await story.getByRole('button', { name: '查看补给路线' }).tap();
  await expect(story.getByRole('button', { name: '步行前往灵泉' })).toBeVisible();
  // Older saves can have the pounce's plain text but lack its typed event/row association.
  const oldLine = '野狼扑击 · 气血减少 8 点。';
  await page.evaluate(line => {
    player.lastBattleReviewV2878 = { kind: 'defeat', name: '野狼', hero: player.name, logs: [line], prose: [] };
    saveGame();
  }, oldLine);
  const details = await openSavedReview(page);
  await expect(details.getByText(oldLine, { exact: true })).toBeVisible();
  await expect(details.locator('[data-wolf-pounce]')).toHaveCount(0);
});
