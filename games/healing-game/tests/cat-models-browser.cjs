'use strict';

// Real chapter-two integration checks; no external services or real player saves.
// Run after python3 games/healing-game/scripts/build.py:
// node games/healing-game/tests/cat-models-browser.cjs
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const report = { checks: [], scenes: [] };
let browser;

// Observe the actor's local model hierarchy, including the bones and morphs
// actually driven by Walk. The moving gameplay root/camera and mixer clock are
// deliberately excluded: translating a frozen seated cat must not pass.
function installPoseProbe() {
  const graph = root => {
    const nodes = [];
    root.traverse(node => nodes.push({ id: node.uuid, values: [
      ...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray(),
      ...(node.morphTargetInfluences || [])
    ] }));
    return nodes;
  };
  window.__catPoseProbe = {
    graph,
    snapshot: () => __kittens.list.filter(k => k.catVisual && !k.dead && k.state !== 'hug')
      .flatMap(k => graph(k.catVisual)),
    changed: (before, after) => {
      const previous = new Map(before.map(node => [node.id, node.values]));
      return after.some(node => {
        const values = previous.get(node.id);
        return values && values.some((value, i) => Math.abs(value - node.values[i]) > .00001);
      });
    }
  };
}

async function ready(page, except) {
  await page.waitForFunction(except => window.GardenCatModels && window.__kittens.list.length &&
    __kittens.list.filter(k => ['orange', 'calico', 'black', 'tabby'].includes(k.kind.id) && k.kind.id !== except)
      .every(k => k.catModel && k.catVisual && !k.inner.visible), except, { timeout: 30000 });
}

async function choose(page, id, uuid) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = await page.evaluate(({ id, uuid }) => {
      const all = __kittens.list.filter(k => !k.dead && k.state !== 'hug' && k.fade >= .9)
        .map(k => ({ ...__kittens.screenOf(k), uuid: k.root.uuid, id: k.kind.id, state: k.state }));
      return all.filter(k => (!id || k.id === id) && (!uuid || k.uuid === uuid) && k.x > 22 && k.x < innerWidth - 22 && k.y > 230 && k.y < innerHeight - 140 &&
        document.elementFromPoint(k.x, k.y)?.tagName === 'CANVAS')
        .sort((a, b) => b.y - a.y)[0] || null;
    }, { id, uuid });
    if (candidate) return candidate;
    await page.waitForTimeout(150);
  }
  throw Error('No visible canvas target for ' + (id || 'any coat'));
}

async function tap(test, point) {
  if (test.mobile) await test.page.touchscreen.tap(point.x, point.y);
  else await test.page.mouse.click(point.x, point.y);
}

async function savedRun(page, total) {
  const saved = await page.waitForFunction(total => {
    const value = JSON.parse(localStorage.getItem('healingGarden.kittens.v1'));
    return value && value.total === total ? value : null;
  }, total);
  return saved.jsonValue();
}

async function twoTap(test, id, uuid) {
  const { page } = test, point = await choose(page, id, uuid);
  const before = await page.evaluate(() => __kittens.state().total);
  await tap(test, point);
  const first = await page.evaluate(uuid => {
    const k = __kittens.list.find(k => k.root.uuid === uuid);
    const hud = document.querySelector('#kitHud'), rect = hud.getBoundingClientRect();
    return { state: k?.state, yarn: !!k?.yarn, total: __kittens.state().total,
      actual: __kittens.list.filter(k => ['lure', 'play'].includes(k.state)).map(k => k.kind.id),
      bubble: !!document.getElementById('kitBubble'), guide: hud.querySelector('#kitGuide').textContent, name: k?.kind.name,
      topLeft: rect.width > 0 && rect.height > 0 && rect.x < innerWidth / 4 && rect.y < innerHeight / 4,
      count: hud.querySelector('#kitCount').innerText };
  }, point.uuid);
  assert.equal(first.total, before, 'first canvas tap only invites, without score');
  assert(['lure', 'play'].includes(first.state), 'projected model center selects intended kitten: ' + JSON.stringify({ point, first }));
  assert(first.yarn, 'first tap creates yarn');
  assert.equal(first.bubble, false, id + ' never creates a projected invitation');
  assert(first.topLeft && first.count.includes('陪伴 ' + before + ' / 20 点'), 'top-left companion counter stays visible');
  assert(first.guide.includes(first.name + '在玩毛线球，再点它抱抱'), 'live invitation names the selected kitten');
  const secondPoint = await page.evaluate(uuid => __kittens.screenOf(__kittens.list.find(k => k.root.uuid === uuid)), point.uuid);
  // No timing-window wait: the immediate next input must hug this same cat.
  await tap(test, secondPoint);
  const second = await page.evaluate(uuid => {
    const k = __kittens.list.find(k => k.root.uuid === uuid);
    return { state: k?.state, total: __kittens.state().total, value: k?.kind.value,
      count: document.getElementById('kitCount').textContent, guide: document.getElementById('kitGuide').textContent };
  }, point.uuid);
  assert.equal(second.state, 'hug', 'immediate second canvas tap hugs');
  assert.equal(second.total, before + second.value, 'hug grants exactly the original coat value');
  assert(second.count.includes('陪伴 ' + second.total + ' / 20 点') && !second.guide.includes('在玩毛线球'), 'hug updates the count and clears the invitation');
  second.save = await savedRun(page, second.total);
  return { point, first, secondPoint, second };
}

async function repeatTapNoScore(test, action) {
  await tap(test, action.secondPoint);
  assert.equal(await test.page.evaluate(() => __kittens.state().total), action.second.total, 'repeated tap cannot score the hugged actor twice');
  // A repeated tap can invite a different overlapping actor. Clear that invitation by
  // leaving/re-entering through the existing chapter lifecycle before the next case.
}

async function chapter(page, n) {
  await page.locator('#kitLevelBtn').click();
  await page.locator('[data-jr-go="' + n + '"]').click();
  await page.waitForFunction(n => __kittens.state().level === n, n);
}

async function clean(test) {
  assert.deepEqual(test.errors, [], 'no uncaught browser errors');
  assert.deepEqual(test.external, [], 'no external requests');
  assert.equal(await test.page.evaluate(() => localStorage.getItem('xiantu_save')), 'CAT_TEST_UNRELATED_SAVE', 'unrelated save retained');
  await test.context.close();
}

async function inspectBounds(page) {
  return page.evaluate(() => __kittens.list.filter(k => k.catModel).map(k => {
    const rootInverse = new THREE.Matrix4().copy(k.root.matrixWorld).invert();
    const point = new THREE.Vector3(), seat = new THREE.Vector3(), min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    k.root.updateMatrixWorld(true);
    rootInverse.copy(k.root.matrixWorld).invert();
    const meshes = [];
    k.catModel.traverseVisible(node => {
      if (!node.isMesh) return;
      meshes.push({ geometry: node.geometry.uuid, material: node.material.uuid });
      const position = node.geometry.attributes.position;
      if (node.isSkinnedMesh) node.skeleton.update();
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        if (node.isSkinnedMesh) __catTestSkinVertex(node, i, point);
        if (node.l2stand && node.l2stand.value < 1) {
          const attrs = node.geometry.attributes;
          seat.fromBufferAttribute(attrs.l2SeatPosition, i);
          GardenCatPose.seatPoint(k.catPose, seat, attrs.catAnatomy, i);
          point.lerp(seat, 1 - GardenCatPose.standAt(node.l2stand.value, attrs.l2SeatPosition, attrs.catAnatomy, i));
        }
        point.applyMatrix4(node.matrixWorld).applyMatrix4(rootInverse);
        min.min(point); max.max(point);
      }
    });
    return { kind: k.kind.id, stand: k.catStand ?? Number(k.catWalkActive), min: min.toArray(), max: max.toArray(), size: k.size, rootY: k.root.position.y, jumpY: k.y, footprint: k.catFootprint, meshes };
  }));
}

async function basicAndCache(server, mobile) {
  console.log('Checking ' + (mobile ? 'phone' : 'desktop') + ' models and cache');
  const test = await f.fresh(browser, { mobile, save: { level: 1, total: 0, ended: false, caught: {}, companions: {} } });
  const { page } = test;
  await f.start(test, server.url);
  await page.evaluate(installPoseProbe);
  assert.equal(test.requests.filter(url => /-cat\.glb$/.test(url)).length, 0, 'chapter one does not download cat models');
  await chapter(page, 2);
  await ready(page);
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => __kittens.list.length), mobile ? 6 : 8, 'original live cat population');
  assert.deepEqual([...new Set(test.requests.filter(url => /-cat\.glb$/.test(url)).map(url => url.split('/').at(-1)))].sort(), f.kinds.map(k => k + '-cat.glb').sort(), 'all four and only four model assets requested');
  for (const kind of f.kinds) assert.equal(test.requests.filter(url => url.endsWith('/' + kind + '-cat.glb')).length, 1, 'single cold request per kind, including ambient orange');
  const bounds = await inspectBounds(page);
  for (const cat of bounds) {
    assert(cat.min[1] >= -.002, 'model geometry stays above floor: ' + cat.kind);
    // The standing silhouette is lower. Check the corresponding lower bound throughout the blend.
    assert(cat.max[1] >= (.65 - .15 * cat.stand) && cat.max[1] <= .75, 'normalized seated/walking height: ' + JSON.stringify(cat));
    assert(cat.rootY >= .25 - .001 && cat.footprint > .1 && cat.footprint < 1.2, 'finite footprint and original ground plane');
  }
  assert(await page.evaluate(() => __catTestAmbient.catModel && !__catTestAmbient.body.visible && __catTestAmbient.root.visible), 'ambient orange replaced in chapter two');
  assert(await page.evaluate(() => {
    const orange = __kittens.list.find(k => k.kind.id === 'orange'), a = [], b = [];
    orange.catModel.traverse(n => { if (n.isMesh) a.push(n); });
    __catTestAmbient.catModel.traverse(n => { if (n.isMesh) b.push(n); });
    // The animated face is parented to the interpolated head; match primitives by name.
    a.sort((l, r) => l.name.localeCompare(r.name)); b.sort((l, r) => l.name.localeCompare(r.name));
    return a.length > 0 && a.length === b.length && a.every((node, i) => node !== b[i] && node.geometry.index === b[i].geometry.index && node.geometry.attributes.uv === b[i].geometry.attributes.uv && node.geometry.attributes.skinWeight === b[i].geometry.attributes.skinWeight && node.material.map === b[i].material.map && node.material.color.equals(b[i].material.color));
  }), 'ambient and interactive orange clone the graph and share cached indices/UVs/weights/materials across seated and walking surfaces');
  const image = f.path.join(f.output, mobile ? 'phone-390x844.png' : 'desktop-1200x900.png');
  await page.screenshot({ path: image });
  const actions = [];
  for (const kind of mobile ? f.kinds : ['orange']) {
    assert(await page.evaluate(kind => __kittens.list.some(k => k.kind.id === kind && k.catModel), kind), 'tested input target uses its loaded GLB');
    const action = await twoTap(test, kind);
    actions.push(action); await repeatTapNoScore(test, action);
    if (mobile && kind !== f.kinds.at(-1)) { await chapter(page, 1); await chapter(page, 2); await ready(page); }
  }
  console.log('  exact two-tap interaction passed');
  await page.waitForTimeout(1400);
  await page.waitForFunction(() => __kittens.list.some(k => k.catVisual && k.state !== 'hug'));
  const posedBefore = await page.evaluate(() => __catPoseProbe.snapshot());
  // Poll rendered frames so matching phases of a loop cannot masquerade as a frozen model.
  const [scene, motion] = await Promise.all([
    f.scene(page),
    page.waitForFunction(before => __catPoseProbe.changed(before, __catPoseProbe.snapshot()), posedBefore,
      { polling: 'raf', timeout: 8000 })
  ]);
  await motion.dispose();
  for (const cat of await inspectBounds(page)) assert(cat.min[1] >= -.002 && cat.rootY >= .249, 'animated model remains above the ground plane');
  scene.intervals = f.summarize(scene.frames.map(x => x.interval));
  scene.drawDurations = f.summarize(scene.frames.map(x => x.draw));
  report.scenes.push({ mobile, bounds, actions, scene, image });

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const frozen = await page.evaluate(() => ({ draws: __catTestDraws, actors: __kittens.list.map(k => ({ id: k.root.uuid, root: k.root.matrix.toArray(), model: k.catVisual?.matrix.toArray(), state: k.state, timer: k.timer })) }));
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => ({ draws: __catTestDraws, actors: __kittens.list.map(k => ({ id: k.root.uuid, root: k.root.matrix.toArray(), model: k.catVisual?.matrix.toArray(), state: k.state, timer: k.timer })) })), frozen, 'background freezes draws, actual model transforms and behavior timers');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  assert(await page.evaluate(n => __catTestDraws > n, frozen.draws), 'foreground resumes renderer');
  console.log('  hidden/resume freeze passed');

  const requests = test.requests.filter(url => /-cat\.glb$/.test(url)).length;
  for (let i = 0; i < 3; i++) {
    await chapter(page, 1);
    assert(await page.evaluate(() => !__catTestAmbient.root.visible && __kittens.list.every(k => !k.root.parent.visible)), 'chapter exit hides all cat models');
    await chapter(page, 2);
    await ready(page);
  }
  assert.equal(test.requests.filter(url => /-cat\.glb$/.test(url)).length, requests, 'three re-entries reuse cached model assets');
  const shared = await page.evaluate(() => {
    const kinds = {};
    __kittens.list.filter(k => k.catModel).forEach(k => { (kinds[k.kind.id] ||= []).push(k.catModel); });
    return Object.values(kinds).every(cats => cats.slice(1).every(cat => {
      const a = [], b = [];
      cats[0].traverse(n => { if (n.isMesh) a.push(n); }); cat.traverse(n => { if (n.isMesh) b.push(n); });
      return a.length === b.length && a.every((n, i) => n.geometry.index === b[i].geometry.index && n.geometry.attributes.uv === b[i].geometry.attributes.uv && n.geometry.attributes.skinWeight === b[i].geometry.attributes.skinWeight && n.material.map === b[i].material.map && n.material.color.equals(b[i].material.color) && n !== b[i]);
    }));
  });
  assert(shared, 'cloned actors share template index/UV/weight/material resources across the two precomputed surfaces');
  await clean(test);
  console.log('  three cache reentries passed');
  report.checks.push((mobile ? 'phone' : 'desktop') + ': lazy four-coat load, normalized floor bounds, immediate two-tap input, hidden freeze, repeated chapter cache reuse');
}

async function motionObserverAndIsolation() {
  console.log('Checking skeletal motion observation and real GLB instance isolation');
  const server = await f.server({ spawnSequence: ['orange', 'orange', 'calico', 'black', 'tabby', 'white'] });
  const test = await f.fresh(browser, { randomSeed: 638471, save: { level: 1, total: 0, ended: false, caught: {}, companions: {} } });
  const { page } = test;
  try {
    await f.start(test, server.url);
    await page.evaluate(installPoseProbe);
    // Capture the actual prepared, cached GLBs before entering chapter two.
    // Instrument the fixture only; the shipped loader/clone/mixer code is used.
    await page.evaluate(() => window.__gardenLazy && window.__gardenLazy.ensureCats());
    await page.evaluate(() => {
      const load = THREE.GLTFLoader.prototype.load;
      window.__catPoseTemplates = {};
      THREE.GLTFLoader.prototype.load = function (url, onLoad, onProgress, onError) {
        return load.call(this, url, function (gltf) {
          const result = onLoad.apply(this, arguments);
          __catPoseTemplates[url] = gltf.scene;
          return result;
        }, onProgress, onError);
      };
    });
    await chapter(page, 2); await ready(page);
    const result = await page.evaluate(() => {
      // Pause automatic updates, then advance one real actor's pose at a time.
      // Other actors, including a same-coat sibling and ambient cat, stay still.
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      const probe = __catPoseProbe, cats = __kittens.list.filter(k => k.catModel);
      cats.forEach(k => {
        k.state = 'idle'; k.moving = false; k.crouch = k.curl = 0;
        for (let i = 0; i < 10; i++) GardenCatModels.pose(k, 0, .05);
      });
      const templates = Object.values(__catPoseTemplates);
      const cached = JSON.stringify(templates.map(probe.graph));
      const cachedNodes = new Set(templates.flatMap(root => probe.graph(root).map(node => node.id)));
      const rows = [];
      for (const kind of ['orange', 'calico', 'black', 'tabby']) {
        const k = cats.find(cat => cat.kind.id === kind);
        const peers = cats.filter(cat => cat !== k).concat(__catTestAmbient);
        const peersBefore = JSON.stringify(peers.map(cat => probe.graph(cat.catVisual)));
        const rest = probe.graph(k.catModel), ownNodes = new Set(rest.map(node => node.id));
        const foreignNodes = new Set(peers.flatMap(cat => probe.graph(cat.catModel).map(node => node.id)));
        const privateBones = k.catSkeletons.length > 0 && k.catSkeletons.every(s => s.bones.length > 0 && s.bones.every(b => ownNodes.has(b.uuid) && !foreignNodes.has(b.uuid) && !cachedNodes.has(b.uuid)));
        let time = 0;
        const step = () => {
          time += .05; k.x += .55 * .05; k.root.position.x = k.x;
          GardenCatModels.pose(k, time, .05);
        };
        k.state = 'roam'; k.moving = true; k.catWalkX = k.x; k.catWalkZ = k.z;
        for (let i = 0; i < 10; i++) step(); // sample the fully standing Walk
        // Clip-driven feet exclude independent eye/ear timing and idle surface uniforms.
        const foot = k.catModel.getObjectByName('FrontPawL');
        const before = probe.graph(foot), outer = [k.catVisual.scale.y, k.catVisual.position.y];
        // Negative control: a translating actor with a frozen mixer is not an
        // animated model, even while gameplay coordinates continue to change.
        const update = k.catMixer.update, xBefore = k.root.position.x, timeBefore = k.catWalkAction.time;
        k.catMixer.update = function () {};
        try { step(); k.catMixer.time += .1; k.catWalkAction.time += .1; } finally { k.catMixer.update = update; }
        const frozenChanged = probe.changed(before, probe.graph(foot));
        const rootMoved = k.root.position.x !== xBefore, clockMoved = k.catWalkAction.time !== timeBefore;
        for (let i = 0; i < 5; i++) step();
        const walkChanged = probe.changed(before, probe.graph(foot));
        const outerUnchanged = outer[0] === k.catVisual.scale.y && outer[1] === k.catVisual.position.y;
        const peersUnchanged = peersBefore === JSON.stringify(peers.map(cat => probe.graph(cat.catVisual)));
        k.state = 'idle'; k.moving = false;
        for (let i = 0; i < 10; i++) GardenCatModels.pose(k, 0, .05);
        const restored = JSON.stringify(rest) === JSON.stringify(probe.graph(k.catModel));
        const idle = probe.graph(k.catModel);
        GardenCatModels.pose(k, .8, .05);
        rows.push({ kind, privateBones, rootMoved, clockMoved, frozenChanged, walkChanged, outerUnchanged, peersUnchanged, restored,
          idleChanged: probe.changed(idle, probe.graph(k.catModel)), planted: k.catVisual.scale.y === 1 && k.catVisual.position.y === 0, cachedUnchanged: cached === JSON.stringify(templates.map(probe.graph)) });
      }
      return { templates: templates.length, orangeInstances: cats.filter(k => k.kind.id === 'orange').length, l1: __l1Cutscene.state(), rows };
    });
    assert.equal(result.templates, 4, 'inspect the four actual cached GLBs');
    assert.equal(result.orangeInstances, 2, 'same-coat sibling is present');
    assert.equal(result.l1, 'idle', 'L1 cutscene has not played during this chapter-two test');
    for (const row of result.rows) {
      const label = row.kind + ': ' + JSON.stringify(row);
      assert(row.outerUnchanged && row.walkChanged, 'Walk is visible despite the unchanged outer group: ' + label);
      assert(row.rootMoved && row.clockMoved && !row.frozenChanged, 'translation and advancing clocks cannot pass a frozen pose: ' + label);
      assert(row.privateBones && row.peersUnchanged && row.cachedUnchanged, 'only the selected clone is posed: ' + label);
      assert(row.restored && row.idleChanged && row.planted, 'same-time seated pose returns and moves independently of the planted outer group: ' + label);
    }
    report.motionIsolation = result;
    report.checks.push('four real GLBs: skeletal motion, frozen-mixer negative control, private bones, immutable cached templates and same-coat siblings');
    await clean(test);
  } finally { await test.context.close(); await server.close(); }
}

async function rulesAndFallback() {
  console.log('Checking failed GLB fallback and exact cap/goal/save rules');
  const server = await f.server({ spawnSequence: ['black', 'black', 'orange', 'calico', 'white', 'tabby'] });
  const caught = { orange: 100, calico: 100, black: 100, white: 100, tabby: 100, glow: 100 };
  const test = await f.fresh(browser, { randomSeed: 129771998, save: { level: 2, total: 18, ended: false, caught, companions: { black: 3 } } });
  await test.context.route('**/black-cat.glb*', route => route.abort('failed'));
  try {
    await f.start(test, server.url); await ready(test.page, 'black'); await test.page.waitForTimeout(1000);
    assert(await test.page.evaluate(() => __kittens.list.filter(k => k.kind.id === 'black').every(k => !k.catModel && k.inner.visible)), 'failed GLB keeps original interactive cat');
    // Keep the cap fixture visible and stationary. The close black pair reproduces
    // the old helper's third-tap bug: after the first hugs, that ray can hit the second.
    const pair = await test.page.evaluate(() => {
      const positions = [[0, 2], [0, 1.35], [-3, 1.6], [-.5, -2.2], [2.8, 1.3], [-1.4, -3.2]];
      __kittens.list.forEach((k, i) => {
        k.x = positions[i][0]; k.z = positions[i][1]; k.y = 0;
        k.tx = k.x; k.tz = k.z; k.state = 'idle'; k.timer = 1000; k.fade = 1;
      });
      const black = __kittens.list.filter(k => k.kind.id === 'black');
      window.__catTestFifth = black[1];
      return black.map(k => k.root.uuid);
    });
    assert.equal(pair.length, 2, 'cap fixture has two distinct black actors');
    await test.page.waitForFunction(() => __kittens.list.every(k => Math.hypot(k.x - k.root.position.x, k.z - k.root.position.z) < .001));
    const fourth = await twoTap(test, 'black', pair[0]);
    assert.equal(fourth.second.total, 19, 'fourth companion earns its original point');
    assert.equal(fourth.second.save.caught.black, 101, 'legacy lifetime collection is additive');
    assert.equal(fourth.second.save.companions.black, 4, 'fourth companion reaches cap');
    assert(await test.page.evaluate(() => !__catTestFifth.dead && __catTestFifth.state === 'idle'), 'reserved fifth actor remains available after exactly two taps');
    const fifth = await choose(test.page, 'black', pair[1]); await tap(test, fifth);
    assert.notEqual(fifth.uuid, fourth.point.uuid, 'fifth cap check targets the other black actor');
    assert.equal(await test.page.evaluate(() => __catTestFifth.state), 'hug', 'explicit fifth tap reaches the capped actor');
    assert.equal(await test.page.evaluate(() => __kittens.state().total), 19, 'fifth same-coat interaction cannot score');
    assert.match(await test.page.locator('#toast').textContent(), /4次|休息/, 'cap has visible feedback');
    await chapter(test.page, 1); await chapter(test.page, 2);
    const last = await twoTap(test, 'white');
    await repeatTapNoScore(test, last);
    assert.equal(last.second.total, 20, 'unchanged twenty-point goal');
    assert(await test.page.evaluate(() => __kittens.state().ended), 'goal completion persisted');
    await test.page.waitForFunction(() => GardenJourney.unlocked(3));
    // The film hands off to the chapter's keepsake, then to the original replay screen.
    await test.page.waitForFunction(() => __l2Cutscene.playing(), null, { timeout: 20000 });
    await test.page.waitForFunction(() => __l2Cutscene.staged());
    assert.equal(await test.page.evaluate(() => __catTestAmbient.root.visible), false, 'decorative orange is hidden while the seven cutscene cats own the island');
    assert(await test.page.evaluate(() => document.getElementById('kitEnding').classList.contains('hidden')), 'card waits behind the cutscene');
    assert.equal(await test.page.evaluate(() => __l2Cutscene.skip() && __l2Cutscene.finished() && __l2Cutscene.state()), 'ended', 'skip lands on the end title');
    assert(await test.page.evaluate(() => document.getElementById('kitEnding').classList.contains('hidden')), 'end title still needs its own tap');
    await test.page.waitForTimeout(700);
    await test.page.locator('#l2csGo').tap();
    const keepsake = test.page.locator('#holoOv');
    await keepsake.waitFor({ state: 'visible' });
    assert.equal(await keepsake.locator('.hc-title').innerText(), '猫咪午后 · SAR');
    assert(await test.page.evaluate(() => document.getElementById('kitEnding').classList.contains('hidden')), 'replay waits for the keepsake');
    await keepsake.getByRole('button', { name: '收下闪卡' }).tap();
    assert.deepEqual(await test.page.evaluate(() => __holoCards.state().owned), [2], 'claim adds the chapter-two keepsake to the album');
    await test.page.waitForFunction(() => !document.getElementById('kitEnding').classList.contains('hidden'), null, { timeout: 20000 });
    assert(await test.page.evaluate(() => __catTestAmbient.root.visible), 'chapter-two decorative orange returns when the cutscene closes');
    // Gathering has a seven-second in-game deadline. At 50 ms maximum
    // simulation per frame, software WebGL can take much longer on the wall.
    const start = await test.page.evaluate(() => __catTestClock());
    const sleep = await test.page.waitForFunction(start => {
      const elapsed = __catTestClock() - start;
      if (elapsed > 7.05) throw Error('Kitten gathering exceeded seven seconds plus one frame');
      return __kittens.list.some(k => k.state === 'sleep') && { elapsed };
    }, start, { timeout: 90000 });
    console.log('  sleeping kitten after %s seconds of play', (await sleep.jsonValue()).elapsed.toFixed(2));
    for (const cat of await inspectBounds(test.page)) assert(cat.min[1] >= -.002 && cat.rootY >= .249, 'gather/sleep finale model remains above the ground plane');
    await test.page.locator('#kitAgain').click();
    const replay = await savedRun(test.page, 0);
    assert.equal(replay.total, 0, 'explicit replay resets run points');
    assert.deepEqual(replay.companions, {}, 'explicit replay resets per-coat cap');
    assert.deepEqual(replay.caught, last.second.save.caught, 'replay preserves all six lifetime coats');
    await test.page.waitForFunction(() => JSON.parse(localStorage.getItem('healingGarden.journey.v1'))?.holo?.owned.includes(2));
    report.rules = { fourth, fifth, last, replay };
    await clean(test);
    report.checks.push('failed GLB playable fallback; fourth/fifth same-coat cap; legacy six-coat saves; goal20/chapter3 unlock; film → 猫咪午后 → replay with saved card 2');
  } finally { await test.context.close(); await server.close(); }
}

async function rareValues() {
  console.log('Checking the procedural coats and their original values');
  const server = await f.server({ spawnSequence: ['glow', 'white', 'orange', 'calico', 'black', 'tabby'] });
  const test = await f.fresh(browser, { save: { level: 2, total: 0, ended: false, caught: { glow: 70, white: 50 }, companions: {} } });
  try {
    await f.start(test, server.url);
    // Both unrotated sole bounds need a seated cat. Give the two scripted
    // spawns a shared rest period instead of relying on random idle windows
    // to overlap. The normal pose transition still has to reach catStand=0.
    await test.page.waitForFunction(() => ['white', 'glow'].every(id => __kittens.list.some(k => k.kind.id === id)));
    await test.page.evaluate(() => {
      for (const k of __kittens.list) if (k.kind.id === 'white' || k.kind.id === 'glow') {
        Object.assign(k, { state: 'idle', timer: 5, moving: false, y: 0 });
      }
    });
    const resting = await test.page.waitForFunction(() => {
      const cats = ['white', 'glow'].map(id => __kittens.list.find(cat => cat.kind.id === id));
      if (!cats.every(k => k && k.state === 'idle' && !k.moving && k.catStand === 0)) return false;
      return cats.map(k => {
        const other = __l2Stage.build(k.kind), eye = k.eyes[0];
        const tex = eye.material.map.image.getContext('2d');
        const color = (x, y) => Array.from(tex.getImageData(x, y, 1, 1).data);
        const glow = k.halo && k.halo.material.map.image;
        const alpha = y => glow.getContext('2d').getImageData(glow.width / 2, y, 1, 1).data[3];
        const soles = k.legs.map(leg => {
          leg.geometry.computeBoundingBox();
          return leg.position.y + leg.geometry.boundingBox.min.y;
        });
        return {
          procedural: !k.catModel && k.inner.visible,
          shared: eye.geometry === other.eyes[0].geometry && eye.material === other.eyes[0].material &&
            k.legs[0].geometry === other.legs[0].geometry,
          independent: eye !== other.eyes[0] && k.ears.length === 2 && k.ears[0] !== other.ears[0],
          glint: color(22, 22), pupil: color(32, 32), ring: color(32, 57), soles,
          halo: k.halo && k.halo.position.z < 0 && k.halo.material.depthTest && !k.halo.material.depthWrite,
          haloFade: glow && [alpha(glow.height / 2), alpha(glow.height * (.5 + k.halo.position.y / 1.7))]
        };
      });
    });
    const coats = await resting.jsonValue();
    await resting.dispose();
    await ready(test.page); await test.page.waitForTimeout(1000);
    for (const c of coats) {
      assert(c.procedural && c.shared && c.independent, 'visible procedural actors share resources and keep separate blink and ear pivots');
      assert(c.glint[0] > 235 && c.pupil[0] < 65 && c.ring[2] > c.pupil[2] + 60, 'catchlight and cool iris surround a dark pupil');
      assert(c.soles.length === 4 && c.soles.every(y => Math.abs(y) < 1e-6), 'all four rest soles reach the ground');
    }
    assert(coats[0].ring[1] > coats[1].ring[1] && coats[1].ring[0] > coats[0].ring[0], 'blue and purple rings remain distinct');
    assert(!coats[0].halo && coats[1].halo, 'only Starlight has a depth-tested halo behind its face');
    assert(coats[1].haloFade[0] > 220 && coats[1].haloFade[1] === 0, 'halo fades to transparent before reaching the grass at full pulse');
    const glow = await twoTap(test, 'glow');
    await repeatTapNoScore(test, glow);
    assert.equal(glow.second.total, 3, 'rare glow still gives three points');
    await chapter(test.page, 1); await chapter(test.page, 2);
    const white = await twoTap(test, 'white');
    await repeatTapNoScore(test, white);
    assert.equal(white.second.total, 4, 'white still gives one point');
    assert.equal(white.second.save.caught.glow, 71); assert.equal(white.second.save.caught.white, 51);
    report.rare = { glow, white };
    await clean(test); report.checks.push('white +1 and rare glow +3 with legacy counts retained');
  } finally { await test.context.close(); await server.close(); }
}

async function lateResponses(server) {
  console.log('Checking late async response cleanup and cache reentry');
  const test = await f.fresh(browser, { save: { level: 1, total: 0, ended: false, caught: {}, companions: {} } });
  let release;
  const gate = new Promise(resolve => { release = resolve; }), held = [], finished = [];
  await test.context.route('**/*-cat.glb*', async route => {
    held.push(route.request().url()); await gate;
    await route.continue(); finished.push(route.request().url());
  });
  try {
    await f.start(test, server.url);
    await test.page.evaluate(() => window.__gardenLazy && window.__gardenLazy.ensureCats());
    await test.page.evaluate(() => {
      window.__catTestDecodeComplete = [];
      const load = THREE.GLTFLoader.prototype.load;
      THREE.GLTFLoader.prototype.load = function (url, onLoad, onProgress, onError) {
        return load.call(this, url, function (gltf) {
          const value = onLoad.apply(this, arguments);
          Promise.resolve().then(() => __catTestDecodeComplete.push(url));
          return value;
        }, onProgress, onError);
      };
    });
    await chapter(test.page, 2);
    for (let i = 0; i < 100 && held.length < 4; i++) await test.page.waitForTimeout(20);
    assert.equal(held.length, 4, 'four cold loads held in flight');
    await chapter(test.page, 1);
    release();
    await test.page.waitForFunction(() => __catTestDecodeComplete.length === 4, null, { timeout: 30000 });
    assert(await test.page.evaluate(() => __kittens.list.every(k => !k.catModel) && !__catTestAmbient.catModel), 'stale async completion after exit attaches no model');
    await chapter(test.page, 2); await ready(test.page);
    assert.equal(held.length, 4, 'reentry reuses completed in-flight cache');
    const victim = await test.page.evaluate(() => {
      const k = __kittens.list.find(k => k.catModel); window.__catTestRemoved = k;
      k.state = 'hug'; k.hugT = 1.3; return k.root.uuid;
    });
    await test.page.waitForFunction(uuid => !__kittens.list.some(k => k.root.uuid === uuid), victim);
    assert(await test.page.evaluate(() => __catTestRemoved.dead && !__catTestRemoved.root.parent), 'removed actor and its model graph leave scene');
    await clean(test); report.checks.push('delayed model responses after chapter exit do not attach; reentry cache; removed actor detaches');
  } finally { release(); await test.context.close(); }
}

(async () => {
  const server = await f.server(); browser = await f.browser();
  try {
    report.browser = await browser.version();
    await basicAndCache(server, false); await basicAndCache(server, true);
    await motionObserverAndIsolation();
    await rulesAndFallback(); await rareValues(); await lateResponses(server);
    f.fs.writeFileSync(f.path.join(f.output, 'browser-results.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ checks: report.checks, scenes: report.scenes.map(s => ({ mobile: s.mobile, count: s.scene.count, render: s.scene.render, renderer: s.scene.renderer })), report: f.path.join(f.output, 'browser-results.json') }, null, 2));
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
