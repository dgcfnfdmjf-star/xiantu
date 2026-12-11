const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs/promises');

const villageOffer = page => page.getByRole('button', { name: /替采药人断后/ });
const leave = page => page.getByRole('button', { name: '收剑离开', exact: true });
const pursue = page => page.getByRole('button', { name: '留下追狼', exact: true });
const skill = (page, name) => page.locator('#combatChoices .quick-skill-v286816').filter({ hasText: new RegExp(`^\\s*${name}`) });

test.use({ actionTimeout: 12000, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

async function title(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

async function newCharacter(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/game-v2762.html');
  await title(page);
  await page.locator('#playerName').fill('青苓');
  for (const name of ['开始修仙', /握紧木牌/, /踏上仙途/, '略过新手引路']) {
    await page.getByRole('button', { name }).tap();
  }
  await page.locator('#xtDialogV2868114 [data-xt-dialog="ok"]').tap();
}

async function enterVillage(page) {
  // Put this isolated character at the southern village doorway. The next frame and
  // the touch interaction both use the normal nearest-site and entrance checks.
  await page.evaluate(() => {
    FLAT_WORLD.monsters = [];
    const village = FLAT_WORLD.pois.find(poi => poi.id === 'village');
    Object.assign(FLAT_WORLD.player, { x: village.x + 37, y: village.y + village.r + 43 });
  });
  await expect(page.locator('#worldInteractText')).toContainText('青云村');
  await page.locator('#touchAction').tap();
  await expect(page.locator('#storyPanel')).toHaveClass(/village-v286897/);
}

async function takeEscort(page, equipOpener = false) {
  await villageOffer(page).tap();
  if (equipOpener) {
    await page.getByRole('button', { name: '配置兵刃招式' }).tap();
    const overlay = page.locator('#skillLoadoutOverlayV212');
    await overlay.locator('.skill-reserve-card-v213').filter({ hasText: '清风剑诀' }).tap();
    await expect(overlay.locator('.skill-equipped-slots-v213')).toContainText('清风剑诀');
    await overlay.getByRole('button', { name: '关闭', exact: true }).tap();
  }
  await page.evaluate(() => { Math.random = () => .5; });
  await page.getByRole('button', { name: '应下断后' }).tap();
  await expect(skill(page, '清风剑诀')).toBeVisible();
}

async function raiseSword(page) {
  await skill(page, '清风剑诀').tap();
  await expect(page.locator('#battleReadoutV2856')).toContainText('野狼伏身蓄扑');
  return page.evaluate(() => ({ hp: player.hp, mp: player.mp }));
}

async function wallet(page) {
  return page.evaluate(() => ({
    kills: achievementProgress.monstersKilled, gold: player.gold, exp: player.exp,
    materials: player.materials, inventory: player.inventory
  }));
}

async function photograph(page, name) {
  if (!process.env.XIANTU_CAPTURE_ESCORT) return;
  const dir = path.resolve(__dirname, '../../output/playwright/field-journey');
  await fs.mkdir(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `P1-${name}.png`) });
}

async function reloadCharacter(page) {
  await page.reload();
  await title(page);
  await page.locator('#loadDialog').getByRole('button', { name: '续行仙途' }).tap();
  await expect(page.locator('#storyPanel')).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');
}

for (const ending of ['leave', 'pursue']) {
  test(`village escort holds the real parry decision and settles ${ending} once`, async ({ page }) => {
    test.setTimeout(90000); // Includes three title/map loads in the leave branch.
    if (ending === 'pursue') await page.setViewportSize({ width: 844, height: 390 });
    await newCharacter(page);
    if (ending === 'leave') {
      // A persisted character without the new optional field can discover the village request.
      await page.evaluate(() => {
        delete player.tutorial.herbalistEscort;
        ensureSkillLoadoutV212(player).sword = ['御剑术'];
        player.skillLoadoutInitializedV212 = true;
        saveGame();
      });
      await reloadCharacter(page);
    }
    await enterVillage(page);
    const startWallet = await wallet(page);
    await takeEscort(page, ending === 'leave');
    const before = await raiseSword(page);
    if (ending === 'leave' && process.env.XIANTU_CAPTURE_ESCORT) {
      const arena = page.locator('#combatArena');
      await expect(arena).toHaveClass(/duel25-active/);
      await arena.scrollIntoViewIfNeeded();
      await photograph(page, 'wolf-tell');
    }
    await skill(page, '御剑术').tap();
    await expect(leave(page)).toBeVisible();
    await expect(pursue(page)).toBeVisible();
    const held = await page.evaluate(() => ({ hp: player.hp, mp: player.mp, enemy: currentEnemy.hp, result: monsterStateV2844().wolfResult }));
    expect(held.result).toMatch(/御剑回锋挡下 \d+ 点/);
    expect(held.hp).toBeLessThan(before.hp);
    // The original automatic presentation would issue another move on this interval.
    await page.waitForTimeout(1700);
    expect(await page.evaluate(() => [player.hp, player.mp, currentEnemy.hp])).toEqual([held.hp, held.mp, held.enemy]);
    expect(await wallet(page)).toEqual(startWallet);
    await photograph(page, ending === 'leave' ? 'safe-portrait' : 'safe-landscape');
    if (process.env.XIANTU_CAPTURE_ESCORT) console.log('Escort outcome', ending, before, held);
    const button = ending === 'leave' ? leave(page) : pursue(page);
    const stale = await button.elementHandle();
    await button.tap();
    await stale.evaluate(el => el.click());
    await expect(leave(page)).toHaveCount(0);
    expect(await wallet(page)).toEqual(startWallet);
    if (ending === 'pursue') {
      const hp = await page.evaluate(() => currentEnemy.hp);
      expect(hp).toBe(held.enemy);
      await page.locator('#combatChoices').getByRole('button', { name: /普攻/ }).tap();
      await expect.poll(() => page.evaluate(() => currentEnemy?.hp)).toBeLessThan(hp);
      await reloadCharacter(page);
      expect(await page.evaluate(() => [player.tutorial.herbalistEscort, player.hp, player.mp])).toEqual(['safe', held.hp, held.mp]);
    } else {
      await expect.poll(() => page.evaluate(() => gameState)).toBe('exploring');
      await reloadCharacter(page);
      await enterVillage(page);
      await expect(villageOffer(page)).toHaveCount(0);
      expect(await wallet(page)).toEqual(startWallet);
    }
  });
}

for (const miss of ['shield', 'dodge']) {
  test(`the ${miss} response cannot complete the herbalist escort`, async ({ page }) => {
    await newCharacter(page);
    await enterVillage(page);
    await takeEscort(page);
    await raiseSword(page);
    await page.evaluate(miss => {
      if (miss === 'shield') {
        applyGuardV2785({ name: '玄罡剑盾', guardRatio: .5 });
      } else {
        player.activeArtifact = { type: '遁光梭', level: 1 };
        Math.random = () => .02;
      }
    }, miss);
    await skill(page, '御剑术').tap();
    await expect.poll(() => page.evaluate(() => monsterStateV2844()?.wolfResult || '')).toContain(miss === 'shield' ? '玄罡剑盾挡下' : '野狼扑空');
    await expect(leave(page)).toHaveCount(0);
    expect(await page.evaluate(() => player.tutorial.herbalistEscort)).not.toBe('safe');
  });
}

test('declining leaves an ordinary southern wolf encounter independent of the escort', async ({ page }) => {
  await newCharacter(page);
  await enterVillage(page);
  const initial = await wallet(page);
  await villageOffer(page).tap();
  await page.getByRole('button', { name: '暂不接手' }).tap();
  expect(await wallet(page)).toEqual(initial);
  await page.evaluate(() => {
    closeWorldOverlay();
    setBattlePresentationV2756('report');
    const enemy = { ...createRegionEnemyTemplate(getRegionInfo('south'), '野狼'), _realmLevel: 0, _realmPhase: 0, _regionId: 'south' };
    Math.random = () => .5;
    startCombat(enemy, false, false, { id: 'wm_unrelated', regionId: 'south', enemy });
  });
  await raiseSword(page);
  await skill(page, '御剑术').tap();
  await expect.poll(() => page.evaluate(() => monsterStateV2844()?.wolfPounce)).toBe('parried');
  await expect(leave(page)).toHaveCount(0);
  await expect(pursue(page)).toHaveCount(0);
  expect(await page.evaluate(() => player.tutorial.herbalistEscort)).not.toBe('safe');
});

test('choosing pursuit gives the normal field loot rolls once and preserves unrelated map monsters', async ({ page }) => {
  await newCharacter(page);
  await enterVillage(page);
  const initial = await wallet(page);
  await takeEscort(page);
  await raiseSword(page);
  await skill(page, '御剑术').tap();
  await pursue(page).tap();
  expect(await wallet(page)).toEqual(initial);
  await page.evaluate(() => {
    // Observe the existing drop handlers. The real basic attack below supplies the finishing hit.
    const bonus = window.rollWorldMonsterBonusGold, equipment = window.rollWorldMonsterEquipmentDrop;
    const other = { id: 'wm_other_herbalist_test', regionId: 'south', alive: true, inCombat: false,
      x: 100, y: 100, radius: 18, speed: 0, dir: { x: 0, y: 0 }, dirTimer: 999, battleCooldown: 999,
      enemy: createRegionEnemyTemplate(getRegionInfo('south'), '山贼') };
    FLAT_WORLD.monsters.push(other);
    const rolls = window.escortPursuitRolls = { bonus: 0, equipment: 0 };
    window.rollWorldMonsterBonusGold = function (...args) { rolls.bonus++; return bonus.apply(this, args); };
    window.rollWorldMonsterEquipmentDrop = function (...args) { rolls.equipment++; return equipment.apply(this, args); };
    currentEnemy.hp = 1;
  });
  await page.locator('#combatChoices').getByRole('button', { name: /普攻/ }).tap();
  await expect.poll(() => page.evaluate(() => achievementProgress.monstersKilled)).toBe(initial.kills + 1);
  await expect.poll(() => page.evaluate(() => gameState)).toBe('exploring');
  expect(await page.evaluate(() => ({ drops: window.escortPursuitRolls,
    otherAlive: FLAT_WORLD.monsters.some(m => m.id === 'wm_other_herbalist_test' && m.alive),
    escort: player.tutorial.herbalistEscort
  }))).toEqual({ drops: { bonus: 1, equipment: 1 }, otherAlive: true, escort: 'safe' });
  expect((await wallet(page)).gold).toBeGreaterThan(initial.gold);
});
