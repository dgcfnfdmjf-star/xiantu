'use strict';
// Cold-entry and same-tab recovery with synthetic journeys. Only the game writes
// after the first navigation. Requests never leave this browser context.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const SITE = path.resolve(__dirname, '../site/healing-game');
const KEY = 'healingGarden.journey.v1';
const PARTS = ['frame', 'paper', 'ribbon'];
const interrupted = {v: 1, stage: 'post', items: PARTS, ms: 84632, letters: 3, done: true, cleared: false, clears: 0};

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--enable-unsafe-swiftshader']
  });
  const errors = [];
  async function open(spring, reduced = false, offline = false, query = '') {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true,
      reducedMotion: reduced ? 'reduce' : 'no-preference'});
    page.setDefaultTimeout(60000);
    page.on('pageerror', e => errors.push(e.message));
    const failed = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://127.0.0.1') return route.abort();
      if (offline && /^\/chunks\/(l7-cutscene|cats-runtime)\.js$/.test(url.pathname)) {
        failed.push(url.pathname);
        return route.abort();
      }
      return route.fulfill({path: path.join(SITE, url.pathname === '/' ? 'index.html' : url.pathname.slice(1))});
    });
    await page.addInitScript(({key, spring}) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key, JSON.stringify({spring, holo: {owned: [1, 2, 3, 4, 5, 6]}}));
    }, {key: KEY, spring});
    await page.goto('http://127.0.0.1/?level=7&mute=1' + query);
    await page.locator('#start').click();
    await page.waitForFunction(() => window.GardenJourney && GardenJourney.springActive());
    return {page, failed};
  }
  const run = page => page.evaluate(() => SpringChapter.debug().run);
  const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  async function takeAndStay(page) {
    const take = page.locator('#holoTake');
    await take.waitFor({state: 'visible'});
    assert.deepEqual(errors, [], 'the reveal must complete without interrupting the shared render loop');
    assert.equal(await take.textContent(), '收下');
    assert.equal(await page.locator('#springEnding').isVisible(), false);
    await take.click();
    await page.locator('#springEnding .jr-card').waitFor({state: 'visible'});
    await page.locator('#springStay').click();
    await page.locator('#springFinale').waitFor({state: 'visible'});
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).holo.owned.includes(7), KEY);
    const data = await saved(page);
    assert.deepEqual(data.holo.owned, [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(data.completed.filter(n => n === 7), [7]);
    assert.deepEqual([data.spring.stage, data.spring.done, data.spring.cleared, data.spring.clears], ['post', true, true, 1]);
    assert.deepEqual(data.spring.seen, PARTS.concat(['letter1', 'letter2', 'letter3']));
    assert.deepEqual(await run(page), data.spring);
  }
  try {
    // The old 1.1 s pickup celebration could leave three parts with no remaining target.
    const gather = (await open({stage: 'gather', items: PARTS})).page;
    assert.equal((await run(gather)).stage, 'mend');
    await gather.locator('#springSnap').click();
    await gather.locator('#springTie').waitFor({state: 'visible'});
    await gather.reload();
    await gather.locator('#start').click();
    await gather.locator('#springTie').click();
    assert.equal((await run(gather)).stage, 'launch');
    await gather.close();

    // Letter three was saved before the old delayed clear. Restore the earned
    // film/claim on entry, keep the original run time, never count rewatch.
    for (const reduced of [false, true]) {
      const {page} = await open(interrupted, reduced);
      if (!reduced) {
        await page.locator('#l7csSkip').click();
        await page.waitForTimeout(700);
        await page.locator('#l7csGo').click();
      }
      await page.locator('#holoTake').waitFor({state: 'visible'});
      assert.equal(await page.evaluate(() => __holoCards.owned(7)), false);
      await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).spring.cleared, KEY);
      const migrated = await saved(page);
      assert.equal(migrated.spring.clears, 1);
      assert.equal(migrated.spring.bestMs, interrupted.ms);
      assert.deepEqual(migrated.completed.filter(n => n === 7), [7]);
      assert(!migrated.holo.owned.includes(7));
      assert.equal(await page.evaluate(() => __holoCards.state().reduced), reduced);
      if (reduced) {
        assert.equal(await page.evaluate(() => __gardenChunks.isLoaded('l7-cutscene')), false);
        // Leave the reward unclaimed. A second reload must resume exactly this claim.
        await page.reload();
        await page.locator('#start').click();
      }
      await takeAndStay(page);
      assert.equal((await run(page)).bestMs, interrupted.ms);
      if (reduced) {
        await page.locator('#springFinale').click();
        await takeAndStay(page);
      }
      await page.reload();
      await page.locator('#start').click();
      await page.locator('#springFinale').waitFor({state: 'visible'});
      await page.waitForTimeout(750);
      assert.equal(await page.evaluate(() => __holoCards.playing() || __l7Cutscene.busy() || SpringChapter.debug().waiting), false);
      assert.equal((await run(page)).clears, 1);
      await page.close();
    }

    // Stage previews are a sandbox, even when an unrelated journey is present.
    const original = {stage:'gather',items:['ribbon'],ms:1943};
    const preview = (await open(original, false, false, '&l7stage=mend')).page;
    await preview.locator('#springSnap').click();
    await preview.locator('#springTie').click();
    assert.equal((await run(preview)).stage, 'launch');
    await preview.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await preview.waitForTimeout(350);
    assert.deepEqual((await saved(preview)).spring, original);
    assert.equal(await preview.evaluate(() => localStorage.getItem('healingGarden.kittens.v1')), null);
    await preview.close();

    // Explicit bypass must work without reduced motion. Simulate a full save
    // quota at the exact clear, then retry the same pending result through GardenSaves.
    const bypass = (await open({...interrupted, done:false, letters:2}, false, false, '&l7cutscene=0')).page;
    await bypass.evaluate(key => {
      const write = Storage.prototype.setItem;
      window.restoreStorage = () => { Storage.prototype.setItem = write; };
      Storage.prototype.setItem = function (k, v) {
        if (k === key) throw new DOMException('full', 'QuotaExceededError');
        return write.call(this, k, v);
      };
    }, KEY);
    await bypass.locator('#springGuide').click();
    await bypass.locator('#holoTake').waitFor({state:'visible'});
    assert.equal(await bypass.evaluate(() => __gardenChunks.isLoaded('l7-cutscene')), false);
    assert.equal(await bypass.evaluate(() => !!GardenSaves.message()), true);
    assert.equal((await saved(bypass)).spring.letters, 2);
    assert.equal((await run(bypass)).clears, 1);
    await bypass.evaluate(() => { restoreStorage(); GardenSaves.flush(); });
    await bypass.waitForFunction(() => !GardenSaves.message());
    await takeAndStay(bypass);
    await bypass.close();

    // No cat runtime, and both attempts at loading the film fail. The player
    // can still deliver the last letter and claim the card from the live island.
    const {page, failed} = await open({...interrupted, done: false, letters: 2}, false, true);
    assert.equal(await page.evaluate(() => SpringChapter.debug().blender), 0);
    await page.locator('#springGuide').click();
    await page.locator('#holoTake').waitFor({state: 'visible'});
    assert(failed.includes('/chunks/cats-runtime.js'));
    assert(failed.filter(p => p === '/chunks/l7-cutscene.js').length >= 2);
    const beforeClaim = await saved(page);
    assert.equal(beforeClaim.spring.clears, 1);
    assert(!beforeClaim.holo.owned.includes(7));
    await page.waitForFunction(() => __holoCards.faceSource(7) === 'live');
    await takeAndStay(page);
    assert.deepEqual(errors, []);
    console.log('l7-recovery-browser: ok');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
