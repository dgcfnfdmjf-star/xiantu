// 在仓库根目录执行。--asset-only 不需要浏览器和 HTTP 服务。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const data = fs.readFileSync(path.join(__dirname, 'qinghe.glb'));
assert.equal(data.toString('ascii', 0, 4), 'glTF');
assert.equal(data.readUInt32LE(4), 2);
assert.equal(data.readUInt32LE(8), data.length);
assert.equal(data.toString('ascii', 16, 20), 'JSON');
const end = 20 + data.readUInt32LE(12);
const gltf = JSON.parse(data.toString('utf8', 20, end));
assert.equal(data.toString('ascii', end + 4, end + 8), 'BIN\0');
assert.equal(end + 8 + data.readUInt32LE(end), data.length);
assert.ok(!gltf.buffers[0].uri && gltf.images[0].bufferView != null);
assert.ok(!gltf.extensionsRequired?.length);
const skin = gltf.skins[0];
const primitive = gltf.meshes[0].primitives[0];
const count = key => gltf.accessors[primitive.attributes[key]].count;
assert.ok(gltf.nodes.some(node => node.mesh === 0 && node.skin === 0));
assert.equal(gltf.accessors[skin.inverseBindMatrices].count, skin.joints.length);
for (const field of ['JOINTS_0', 'WEIGHTS_0', 'TEXCOORD_0']) assert.equal(count(field), count('POSITION'));
console.log(`GLB v2 bytes=${data.length} vertices=${count('POSITION')} triangles=${gltf.accessors[primitive.indices].count / 3}`);
console.log(`skins=${gltf.skins.length} joints=${skin.joints.length} JOINTS_0+WEIGHTS_0 texture=${gltf.images[0].mimeType}`);
const durations = {Idle: 2.5, Wave: 2};
for (const [name, length] of Object.entries(durations)) {
  const clip = gltf.animations.find(a => a.name === name);
  assert.ok(clip.channels.some(c => skin.joints.includes(c.target.node) && c.target.path === 'rotation'));
  for (const sampler of clip.samplers) {
    const time = gltf.accessors[sampler.input];
    assert.equal(time.min[0], 0);
    assert.equal(time.max[0], length);
  }
  console.log(`${name} duration=${length.toFixed(2)}s channels=${clip.channels.length}`);
}

async function browserTest() {
  const browser = await require('playwright').chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--enable-unsafe-swiftshader']
  });
  const dir = path.resolve(__dirname, '../../output/playwright/character-model');
  fs.mkdirSync(dir, {recursive: true});
  const origin = 'http://127.0.0.1:8799';
  const errors = [];
  try {
    const page = await browser.newPage({viewport: {width: 1366, height: 840}});
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    const response = page.waitForResponse(origin + '/examples/character-model/qinghe.glb');
    await page.goto(origin + '/examples/character-model/');
    const glb = await response;
    assert.equal(glb.status(), 200);
    assert.ok(data.equals(await glb.body()), 'HTTP 返回的 GLB 与本地文件不一致');
    const info = await page.evaluate(async () => {
      const {skin, renderer} = await viewer;
      const {skinIndex, skinWeight} = skin.geometry.attributes;
      let mixed = 0;
      for (let i = 0; i < skinWeight.count; i++) {
        const weights = new THREE.Vector4().fromBufferAttribute(skinWeight, i).toArray();
        const indices = new THREE.Vector4().fromBufferAttribute(skinIndex, i).toArray();
        if (weights.some(w => w < 0) || Math.abs(weights.reduce((a, b) => a + b) - 1) > .00001 ||
            indices.some(j => !skin.skeleton.bones[j])) throw Error('权重或关节索引错误 ' + i);
        if (weights.filter(w => w > 0).length > 1) mixed++;
      }
      return [THREE.REVISION, skin.isSkinnedMesh, skin.skeleton.bones.length, mixed,
              skin.material.map.image.width, renderer.getContext().isContextLost()];
    });
    assert.deepEqual(info, ['128', true, 16, 64, 512, false]);
    console.log(`Chromium ${browser.version()} HTTP=${glb.status()} THREE=r${info[0]} SkinnedMesh=true bones=${info[2]} blended=${info[3]}`);

    // 用 Hand_L 权重为 1 的同一顶点采样。先看自动播放，再暂停定位两帧。
    const sample = () => page.evaluate(async () => {
      const {skin, mixer, action} = await viewer;
      const {skinIndex, skinWeight} = skin.geometry.attributes;
      const hand = skin.skeleton.bones.findIndex(b => b.name === 'Hand_L');
      let i = 0;
      while (i < skinIndex.count && (skinIndex.getX(i) !== hand || skinWeight.getX(i) !== 1)) i++;
      if (i === skinIndex.count) throw Error('未找到手掌顶点');
      const clip = action.getClip();
      let loopDelta = 0;
      for (const track of clip.tracks) {
        const stride = track.getValueSize();
        for (let k = 0; k < stride; k++) {
          const values = track.values;
          loopDelta = Math.max(loopDelta, Math.abs(values[k] - values[values.length - stride + k]));
        }
      }
      return {name: clip.name, duration: clip.duration, loopDelta, time: mixer.time, t: action.time,
        matrix: skin.skeleton.bones[hand].matrixWorld.toArray(),
        point: skin.boneTransform(i, new THREE.Vector3()).toArray()};
    });
    const seek = async fraction => {
      await page.locator('input').fill(String(fraction));
      await page.waitForFunction(async value => {
        const {action} = await viewer;
        return Math.abs(action.time / action.getClip().duration - value) < .0001;
      }, fraction);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      return sample();
    };
    for (const name of ['Wave', 'Idle']) {
      if (name === 'Idle') {
        await page.click('[data-clip="Idle"]');
        await page.click('#play');
      }
      const start = await sample();
      assert.equal(start.name, name);
      assert.equal(start.duration, durations[name]);
      assert.equal(start.loopDelta, 0);
      await page.waitForFunction(async t => (await viewer).mixer.time > t + .33, start.time);
      const live = await sample();
      assert.notEqual(live.t, start.t);
      assert.notDeepEqual(live.matrix, start.matrix);
      assert.notDeepEqual(live.point, start.point);
      await page.click('#play');
      const a = await seek(0);
      const firstImage = await page.locator('canvas').screenshot();
      const b = await seek(.5);
      const middleImage = await page.locator('canvas').screenshot();
      assert.ok(!firstImage.equals(middleImage), 'WebGL 画面没有发生变化');
      const distance = Math.hypot(...b.point.map((v, i) => v - a.point[i]));
      assert.ok(distance > (name === 'Wave' ? .5 : .005));
      await page.screenshot({path: path.join(dir, name + '.png')});
      assert.deepEqual(await sample(), b, '暂停后模型仍在动');
      console.log(`${name} live=mixer+bone+vertex pixels=changed pause=stable loopDelta=${start.loopDelta} hand(0->50%)=${distance.toFixed(4)}m`);
    }
    await page.setViewportSize({width: 390, height: 844});
    await page.click('#bones');
    await page.waitForFunction(async () => (await viewer).helper.visible && document.querySelector('canvas').width === 390);
    await page.screenshot({path: path.join(dir, 'mobile-rig.png')});
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight));
    assert.deepEqual(errors, []);
    console.log('PASS 1366x840 + 390x844 skeleton=visible consoleErrors=0 pageErrors=0');
  } finally {
    await browser.close();
  }
}

if (!process.argv.includes('--asset-only')) {
  browserTest().catch(error => { console.error(error); process.exitCode = 1; });
}
