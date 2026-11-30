'use strict';
const {test, expect} = require('@playwright/test');

test('monster atlas clips match the immediate path at every row and pose', async ({page}) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  // Optional frozen file for a direct comparison across Git revisions.
  const referenceFile = process.env.XIANTU_ATLAS_REFERENCE;
  let servedReferenceFile = false;
  if (referenceFile) await page.route('**/xiantu-v2868124-duel-scene.js?reference', route => {
    servedReferenceFile = true;
    return route.fulfill({path: referenceFile, contentType: 'application/javascript'});
  });
  await page.goto('/game-v2762.html');
  await page.setContent('<!doctype html><body></body>');
  const result = await page.evaluate(async () => {
    // Two independent copies of the production scene, with the same images and presentation clock.
    async function renderer(nativePaths) {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const w = frame.contentWindow, doc = w.document;
      let pathLines = 0;
      if (nativePaths) {
        const lineTo = w.Path2D.prototype.lineTo;
        w.Path2D.prototype.lineTo = function (...args) { pathLines++; return lineTo.apply(this, args); };
      } else w.Path2D = undefined;
      let callback, now = 0;
      w.performance.now = () => now;
      w.requestAnimationFrame = fn => { callback = fn; return 1; };
      w.cancelAnimationFrame = () => { callback = null; };
      const script = doc.createElement('script');
      script.src = new URL('xiantu-v2868124-duel-scene.js' + (nativePaths ? '' : '?reference'), location.href);
      await new Promise((resolve, reject) => {
        script.onload = resolve; script.onerror = reject; doc.head.append(script);
      });
      const host = doc.createElement('div');
      // Fractional atlas transforms, including the reflected, smaller companion.
      host.style.width = '473px';
      doc.body.append(host);
      let scene, ctx, lineCount = 0, atlasDraws = 0;
      return {
        roster: w.XiantuDuel25D.roster.filter(p => p.key !== 'wolf'),
        open(actor) {
          now = 0;
          const data = {active: true, playerHp: 100, playerMax: 100, enemyHp: 100, enemyMax: 100,
            compact: true, pet: {name: actor.name}};
          scene = w.XiantuDuel25D.create(host, () => data, actor.key);
          ctx = scene.canvas.getContext('2d');
          const lineTo = ctx.lineTo.bind(ctx), drawImage = ctx.drawImage.bind(ctx);
          ctx.lineTo = (...args) => { lineCount++; return lineTo(...args); };
          ctx.drawImage = (image, ...args) => {
            if (/duel-(beasts|wings|fighters|bosses)-/.test(image.src)) atlasDraws++;
            return drawImage(image, ...args);
          };
        },
        get ready() { return scene.ready; },
        attack() { scene.act('enemy', 'sword'); scene.hit('enemy', 1, false, false, true); },
        draw(time) {
          now = time; lineCount = 0; atlasDraws = 0; pathLines = 0;
          callback(now);
          const {width, height} = scene.canvas;
          if (width !== Math.round(473 * Math.min(w.devicePixelRatio, 1.5))) throw Error('Unexpected canvas width ' + width);
          return {pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer), lineCount, atlasDraws, pathLines};
        },
        close() { scene.destroy(); }
      };
    }
    const [current, reference] = await Promise.all([renderer(true), renderer(false)]);
    const totals = {species: 0, frames: 0, pixels: 0, differing: 0, currentLines: 0, referenceLines: 0, atlasDraws: 0, warmPathLines: 0};
    for (const actor of current.roster) {
      current.open(actor); reference.open(actor);
      const deadline = performance.now() + 5000;
      while (!current.ready || !reference.ready) {
        if (performance.now() > deadline) throw Error('Atlas failed to load for ' + actor.key);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      for (const time of [100, 200, 260, 340, 500, 810]) {
        if (time === 260) { current.attack(); reference.attack(); }
        const a = current.draw(time), b = reference.draw(time);
        totals.currentLines += a.lineCount; totals.referenceLines += b.lineCount;
        totals.atlasDraws += a.atlasDraws;
        if (time >= 500) totals.warmPathLines += a.pathLines;
        for (let i = 0; i < a.pixels.length; i++) if (a.pixels[i] !== b.pixels[i]) totals.differing++;
        totals.pixels += a.pixels.length; totals.frames++;
      }
      current.close(); reference.close(); totals.species++;
    }
    return totals;
  });
  console.log('duel atlas clip comparison', JSON.stringify({...result, servedReferenceFile}));
  expect(servedReferenceFile).toBe(Boolean(referenceFile));
  expect(result.species).toBe(22);
  expect(result.differing).toBe(0);
  expect(result.warmPathLines).toBe(0);
  expect(result.atlasDraws).toBe(result.frames * 2);
  expect(result.referenceLines).toBeGreaterThan(result.frames * 500);
  // The hero's small mask and dynamic effects remain. Each atlas polygon used to emit hundreds of lineTo calls.
  expect(result.currentLines).toBeLessThan(result.frames * 40);
});
