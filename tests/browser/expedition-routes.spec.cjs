const { test, expect } = require('@playwright/test');

const epoch = Date.parse('2026-03-12T23:30:00Z');
const minute = 60000;
const story = page => page.locator('#storyPanel');
const button = (page, name) => story(page).getByRole('button', { name });
const routeCard = (page, key) => story(page).locator(`[data-trip-route="${key}"]`);
const routes = [
  { key: 'wolf', name: '狼谷旧道', gold: 20, herbs: 3 },
  { key: 'bandit', name: '山道巡行', gold: 40, herbs: 2 },
  { key: 'ghost', name: '幽林巡行', gold: 60, herbs: 1 }
];
const dispatch = (page, route) => routeCard(page, route.key).getByRole('button', { name: `派遣 · ${route.name}` });
const refresh = page => button(page, '刷新游历进度');
const claim = page => button(page, '领取并结束本趟');

test.describe.configure({ timeout: 90000 });
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

async function title(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

async function newCharacter(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date(epoch));
  await page.goto('/game-v2762.html');
  await title(page);
  await page.locator('#playerName').fill('问津');
  for (const name of ['开始修仙', /握紧木牌/, /踏上仙途/, '略过新手引路']) {
    await page.getByRole('button', { name }).tap();
  }
  await page.locator('#xtDialogV2868114 [data-xt-dialog="ok"]').tap();
  // Model an eligible adventurer one realm above the recorded species wins.
  await page.evaluate(() => {
    player.level = 1;
    player.expeditionV286821 = { wins: { wolf: 0, bandit: 0, ghost: 0 }, active: null };
  });
}

async function enterTrips(page) {
  // Place the temporary adventurer outside the home door. Tap into the building,
  // walk to the cushion, and open its regular menu through the touch control.
  await page.evaluate(() => {
    const home = FLAT_WORLD.pois.find(poi => poi.id === 'home');
    FLAT_WORLD.monsters = [];
    Object.assign(FLAT_WORLD.player, { x: home.x + 37, y: home.y + home.r + 43 });
  });
  await expect(page.locator('#worldInteractText')).toContainText('洞府');
  await page.locator('#touchAction').tap();
  await expect(page.locator('#interiorHudV286886')).toContainText('洞府 · 室内');
  // The fallback floor and painted room project the cushion differently. Pick it
  // on the rendered painting, after the asynchronous image load changes the view.
  await page.waitForFunction(() => interiorV286886?.view?.painted);
  const canvas = page.locator('#worldCanvas');
  const target = await canvas.evaluate(el => {
    const { view, stations } = interiorV286886;
    const station = stations.find(station => station.id === 'service');
    const point = projectInteriorV286892(station.x, station.y);
    return { x: (view.x + point.x * view.scale) * el.clientWidth / view.vw,
      y: (view.y + point.y * view.scale) * el.clientHeight / view.vh };
  });
  await canvas.tap({ position: target });
  await expect(page.locator('#interiorHintV286886')).toContainText('洞府蒲团');
  await page.locator('#touchAction').tap();
  await button(page, /游历派遣与流派羁绊/).tap();
  await expect(story(page)).toContainText('游历派遣');
}

async function wallet(page) {
  return page.evaluate(() => [player.gold, Number(player.materials?.灵草 || 0)]);
}

async function resume(page) {
  await page.reload();
  await title(page);
  await page.locator('#loadDialog').getByRole('button', { name: '续行仙途' }).tap();
  await expect(story(page)).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');
}

const setElapsed = (page, minutes) => page.clock.setFixedTime(new Date(epoch + minutes * minute));

function quoted(gold, herbs) {
  return new RegExp(`(?:^|\\D)${gold}\\s*灵石、\\s*${herbs}\\s*灵草`);
}

async function receive(page, gold, herbs) {
  const before = await wallet(page);
  const after = [before[0] + gold, before[1] + herbs];
  const stale = await claim(page).elementHandle();
  await claim(page).tap();
  await stale.evaluate(node => node.click());
  expect(await wallet(page)).toEqual(after);
  await expect(claim(page)).toHaveCount(0);
  return after;
}

test('each route pays the hourly reward quoted at the cushion and on return', async ({ page }, testInfo) => {
  await newCharacter(page);
  await enterTrips(page);
  let elapsed = 0;
  for (const route of routes) {
    const card = routeCard(page, route.key);
    await expect(card).toContainText(quoted(route.gold, route.herbs));
    await expect(card).toContainText(quoted(8 * route.gold, 8 * route.herbs));
    if (!elapsed) await page.screenshot({ path: testInfo.outputPath('P3-routes-portrait.png') });
    await dispatch(page, route).tap();
    elapsed += 60;
    await setElapsed(page, elapsed);
    await refresh(page).tap();
    await button(page, /归来简报/).tap();
    await expect(story(page)).toContainText(`待领${route.gold}灵石、${route.herbs}灵草`);
    await button(page, '查看游历').tap();
    await receive(page, route.gold, route.herbs);
  }
});

test('the first complete ten-minute leg can be claimed and eight hours caps the reward', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await newCharacter(page);
  await enterTrips(page);
  const [wolf, , ghost] = routes;
  for (const route of routes) {
    const card = routeCard(page, route.key);
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // All three choices should be touchable together before scrolling.
    await expect.poll(() => dispatch(page, route).evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.height >= 44 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath('P3-routes-landscape.png') });
  await dispatch(page, wolf).tap();
  await setElapsed(page, 10 - 1 / 60);
  await refresh(page).tap();
  await expect(claim(page)).toBeDisabled();
  await setElapsed(page, 10);
  await refresh(page).tap();
  await expect(claim(page)).toBeEnabled();
  await receive(page, 3, 0);
  await dispatch(page, ghost).tap();
  await setElapsed(page, 10 + 480);
  await refresh(page).tap();
  await button(page, /归来简报/).tap();
  await expect(story(page)).toContainText('已累计480/480分钟 · 待领480灵石、8灵草');
  await expect(page.getByText(/^游历归来：/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('P3-eight-hours-landscape.png') });
  await button(page, '查看游历').tap();
  await setElapsed(page, 10 + 610);
  await refresh(page).tap();
  await receive(page, 480, 8);
});

test('a saved legacy journey pays its original rate once and renews at the displayed new rate', async ({ page }) => {
  await newCharacter(page);
  const before = await wallet(page);
  expect(await page.evaluate(started => {
    player.expeditionV286821.active = { key: 'bandit', started, level: 0 };
    return saveGame();
  }, epoch)).toBe(true);
  await setElapsed(page, 60);
  await resume(page);
  await enterTrips(page);
  const card = routeCard(page, 'bandit');
  await expect(card).toContainText(/出发时的收益/);
  await expect(card).toContainText(quoted(12, 1));
  await button(page, /归来简报/).tap();
  await expect(story(page)).toContainText('待领12灵石、1灵草');
  await expect(story(page)).toContainText(/续派后每小时\s*40\s*灵石、2\s*灵草/);
  const renew = button(page, '领取并沿原路线续派');
  const stale = await renew.elementHandle();
  await renew.tap();
  await stale.evaluate(node => node.click());
  expect(await wallet(page)).toEqual([before[0] + 12, before[1] + 1]);
  await expect(renew).toBeDisabled();
  await setElapsed(page, 120);
  await resume(page);
  await enterTrips(page);
  await expect(card).toContainText(quoted(40, 2));
  const after = await receive(page, 40, 2);
  await resume(page);
  await enterTrips(page);
  await expect(claim(page)).toHaveCount(0);
  expect(await wallet(page)).toEqual(after);
});

test('saves predating expeditions do not unlock routes or create a claim on load', async ({ page }) => {
  await newCharacter(page);
  const before = await wallet(page);
  expect(await page.evaluate(() => {
    delete player.expeditionV286821;
    return saveGame();
  })).toBe(true);
  await resume(page);
  await enterTrips(page);
  for (const route of routes) await expect(dispatch(page, route)).toBeDisabled();
  await expect(claim(page)).toHaveCount(0);
  expect(await wallet(page)).toEqual(before);
});
