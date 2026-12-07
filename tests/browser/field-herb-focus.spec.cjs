const { test, expect } = require('@playwright/test');

test.use({ hasTouch: true, isMobile: true });

async function openPlan(page) {
  const drawer = page.locator('#worldExploreDrawer');
  if (!(await drawer.evaluate(el => el.open))) await drawer.locator('summary').tap();
  await drawer.getByRole('button', { name: /探索手册/ }).tap();
  await page.locator('#storyPanel [data-field-pill="open"]').tap();
}

async function prepareSouth(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
  await page.locator('#playerName').fill('采药人');
  await page.getByRole('button', { name: '开始修仙', exact: true }).tap();
  return page.evaluate(() => {
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.tutorial.skipped = true;
    player.firstJourneyV28687 = { step: 5 };
    player.tutorial.fieldPillPrep = 'active';
    player.materials = {};
    closeTutorialBubble();
    closeWorldOverlay();
    // Both real southern herb patches are visible from this approach. Put one
    // stationary bandit beside the destination, outside the encounter radius.
    const patches = FLAT_WORLD.pois.filter(p => p.exploreTypeV2828 === 0);
    const patch = patches.reduce((a, b) => a.y > b.y ? a : b);
    Object.assign(FLAT_WORLD.player, { x: patch.x + 100, y: patch.y });
    revealExplorationV2828();
    FLAT_WORLD.monsters = [{
      id: 'herb-trail-bandit', regionId: 'south', x: patch.x - 40, y: patch.y - 36,
      dir: { x: 0, y: 0 }, dirTimer: 99, speed: 0, radius: 18,
      alive: true, inCombat: false, battleCooldown: 8,
      enemy: { ...createRegionEnemyTemplate(getRegionInfo('south'), '山贼'), _realmLevel: 0, _realmPhase: 0 }
    }];
    const draw = drawFieldHerb;
    window.herbPaintStates = new Set();
    const map = document.querySelector('#worldCanvas').getContext('2d');
    const fillText = map.fillText;
    map.fillText = function(value) {
      if (fieldHerbFocus() && value === '!') window.herbPaintStates.add('bandit warning');
      if (fieldHerbFocus() && value === '野生灵草') window.herbPaintStates.add('herb label');
      if (value === '已采过') window.herbPaintStates.add('harvested label');
      return fillText.apply(this, arguments);
    };
    drawFieldHerb = function(ctx, selected, claimed) {
      if (ctx.canvas.id === 'worldCanvas') {
        window.herbPaintStates.add(claimed ? 'cut' : selected ? 'focused' : 'wild');
      }
      return draw.apply(this, arguments);
    };
    return patch.id;
  });
}

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(`field pill navigation singles out a harvestable herb and leaves a cut stem at ${width}x${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const patchId = await prepareSouth(page);
    if (width > height) await page.evaluate(() => setMapAliveQualityV2893('off'));

    await openPlan(page);
    const travel = page.locator('#storyPanel [data-field-pill="herb"]');
    await travel.tap();
    await expect.poll(() => page.evaluate(() => fieldHerbFocus()?.id)).toBe(patchId);
    // Abandoning the route must release the visual selection even though the
    // expedition plan and the discovered herb itself still exist.
    await page.evaluate(() => stopNavigationV2830());
    expect(await page.evaluate(() => fieldHerbFocus())).toBeNull();

    await openPlan(page);
    await travel.tap();
    const interact = page.locator('#touchAction');
    await expect(interact).toHaveText('采集野生灵草');
    await expect(page.locator('#worldInteractText')).toContainText('采集野生灵草');
    await page.waitForFunction(id => !autoNavigationV2830 && FLAT_WORLD.nearby?.id === id, patchId);
    await page.waitForFunction(() => window.herbPaintStates.has('focused') && window.herbPaintStates.has('wild'));
    await page.waitForFunction(() => window.herbPaintStates.has('bandit warning') && window.herbPaintStates.has('herb label'));
    expect(await page.evaluate(() => FLAT_WORLD._drawItems.some(o => o.id === 'herb-trail-bandit'))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`herb-ready-${width}x${height}.png`) });

    // At the same overlapping position an elite must keep its full warning.
    const eliteText = await page.evaluate(() => {
      const bandit = FLAT_WORLD.monsters.find(o => o.id === 'herb-trail-bandit');
      const ctx = document.createElement('canvas').getContext('2d');
      const text = [];
      ctx.fillText = value => text.push(value);
      drawWorldMonster(ctx, { ...bandit, enemy: { ...bandit.enemy, _isElite: true } });
      return text;
    });
    expect(eliteText).toContain('★');
    expect(eliteText.some(value => value.includes('山贼'))).toBe(true);

    await interact.tap();
    const claim = page.getByRole('button', { name: /领取资源.*灵草/ });
    await claim.tap();
    await expect(page.locator('#storyPanel')).toContainText('奖励已领取');
    await expect(claim).toHaveCount(0);
    await page.locator('#choices').getByRole('button', { name: '返回地图', exact: true }).tap();
    await page.waitForFunction(() => window.herbPaintStates.has('cut') && window.herbPaintStates.has('harvested label'));
    await expect(interact).not.toHaveText('采集野生灵草');
    await expect(page.locator('#worldInteractText')).toHaveText('野生灵草 · 已采过');
    expect(await page.evaluate(id => [player.materials['灵草'], explorationV2828().claimed[id], fieldHerbFocus()], patchId))
      .toEqual([3, 'take', null]);
    await page.screenshot({ path: testInfo.outputPath(`herb-cut-${width}x${height}.png`) });
    await interact.tap();
    await expect(page.locator('#storyPanel')).toContainText('奖励已领取');
    await expect(claim).toHaveCount(0);
    expect(await page.evaluate(() => player.materials['灵草'])).toBe(3);
  });
}

test('loading a different character releases focus even with the same marked herb', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const patchId = await prepareSouth(page);
  await openPlan(page);
  await page.locator('#storyPanel [data-field-pill="herb"]').tap();
  await expect.poll(() => page.evaluate(() => fieldHerbFocus()?.id)).toBe(patchId);
  const restored = await page.evaluate(() => {
    const replacement = createSaveDataV2768();
    replacement.player.name = '云游人';
    loadAndStart(replacement);
    closeWorldOverlay();
    return [player.name, player.tutorial.fieldPillPrep, player.explorationV2828.marked?.id, fieldHerbFocus()];
  });
  expect(restored).toEqual(['云游人', 'active', patchId, null]);
});
