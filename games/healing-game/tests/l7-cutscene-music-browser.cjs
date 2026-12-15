'use strict';
// Exercise the same controls and audio graph as a player on a fresh page.
// Serve only the working build, entirely within Playwright's route handler.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const SITE = path.resolve(__dirname, '../site/healing-game');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
  });
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin !== 'http://127.0.0.1') return r.abort();
      const file = path.resolve(SITE, '.' + (u.pathname === '/' ? '/index.html' : u.pathname));
      if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) return r.fulfill({status: 404});
      if (/\/l7\/.*\.mp3$/.test(u.pathname)) errors.push('parallel music download ' + u.pathname);
      return r.fulfill({path: file});
    });
    await page.addInitScript(() => {
      // Watch the actual speaker feed. A second master gain connected directly
      // to destination would also be visible in this list, even if silent.
      const connect = AudioNode.prototype.connect;
      window.outputs = [];
      AudioNode.prototype.connect = function (dst) {
        if (dst instanceof AudioDestinationNode) {
          window.outputs.push(this.constructor.name);
          if (this instanceof DynamicsCompressorNode) {
            const analyser = this.context.createAnalyser();
            connect.call(this, analyser);
            const wave = new Float32Array(analyser.fftSize);
            window.peak = () => {
              analyser.getFloatTimeDomainData(wave);
              return wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
            };
          }
        }
        return connect.apply(this, arguments);
      };
    });
    await page.goto('http://127.0.0.1/?level=7');
    await page.waitForFunction(() => window.__music2 && __music2.level() === 7);
    assert.equal(await page.locator('#btnTrack').textContent(), '🎵 春风纸鸢');
    assert.equal(await page.evaluate(() => __music2.theme[7]), 'springkite');
    const slider = page.locator('#gpVol input');
    await slider.evaluate(input => { input.value = 0; input.dispatchEvent(new Event('input')); });
    await page.locator('#start').click();
    await page.waitForFunction(() => window.peak && __musicLush.live() > 0 && GardenAudio.context().currentTime > 1);
    assert.deepEqual(await page.evaluate(() => [peak(), GardenAudio.getVolumes().music]), [0, 0], 'slider zero silences the playing track');
    await slider.press('End');
    await page.waitForFunction(() => GardenAudio.getVolumes().music === 1 && peak() > .002);
    await slider.evaluate(input => { input.value = 60; input.dispatchEvent(new Event('input')); });
    await page.locator('#btnMusic').click();
    assert.deepEqual(await page.evaluate(() => [GardenAudio.isMusicOn(), !!GardenAudio.sfxOut()]), [false, true]);
    await page.locator('#btnMusic').click();
    await page.locator('#btnSfx').click();
    assert.deepEqual(await page.evaluate(() => [GardenAudio.isMusicOn(), GardenAudio.sfxOut()]), [true, null]);
    await page.locator('#btnSfx').click();
    await page.locator('#btnTrack').click();
    const manual = await page.evaluate(() => GardenAudio.currentTrackName());
    assert.notEqual(manual, '春风纸鸢');
    assert.equal(await page.locator('#btnTrack').textContent(), '🎵 ' + manual);

    await page.evaluate(async () => {
      await __gardenLazy.ensureCutscene(7);
      __l7Cutscene.play({source: 'level7', onContinue() { __holoCards.reveal(7); }});
    });
    await page.waitForFunction(() => __l7Cutscene.playing() && __l7Score.state().steps > 0);
    assert.deepEqual(await page.evaluate(() => [__l7Score.state().track, __l7Score.sparkleVoice]), ['春信圆舞曲', 'celesta']);
    await page.evaluate(() => __l7Cutscene.seek(27));
    await page.waitForFunction(() => Math.abs(__l7Score.state().position - __l7Cutscene.time()) < .5);
    await page.evaluate(() => __l7Cutscene.pause());
    await page.waitForTimeout(500);
    const held = await page.evaluate(() => __l7Score.state().steps);
    await page.waitForTimeout(1000);
    assert.equal(await page.evaluate(() => __l7Score.state().steps), held);
    await page.evaluate(() => __l7Cutscene.resume());
    await page.waitForFunction(n => __l7Score.state().steps > n, held);
    await page.evaluate(() => __l7Cutscene.skip());
    assert.equal(await page.evaluate(() => __l7Score.state().free), true);
    await page.waitForTimeout(700);
    const handoff = await page.evaluate(() => {
      __l7Cutscene.proceed();
      return [__l7Score.state().active, GardenAudio.currentTrackName(), __holoCards.state().cue, GardenAudio.getVolumes().music];
    });
    assert.deepEqual(handoff, [false, manual, true, .6 * .35], 'return to the chosen track, duck under SAR');
    await page.evaluate(() => __holoCards.take());
    assert.equal(await page.evaluate(() => GardenAudio.getVolumes().music), .6);
    const outputs = await page.evaluate(() => window.outputs);
    assert.equal(outputs.filter(n => n === 'DynamicsCompressorNode').length, 1);
    assert(outputs.every(n => n === 'DynamicsCompressorNode' || n === 'AudioBufferSourceNode'), 'only shared compressor + unlock buffer: ' + outputs);
    assert.deepEqual(errors, []);
    console.log('l7-cutscene-music-browser: ok');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
