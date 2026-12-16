'use strict';

// Exercise the built snow routes and spring actors at fixed simulation times.
// The existing chapter suites separately cover wall-clock play, saves and framing.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const { measure } = require('./cat-gait-browser.cjs');

// The authored stride has four offset support intervals. Include bends in
// the same world-space measurement as straight travel, even on film seeks.
function checkPaws(samples, label) {
  const slip = [];
  let min = Infinity, cadence = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (!a.paws || !b.paws) continue;
    const distance = Math.hypot(b.x-a.x, b.z-a.z);
    if (distance < 1e-8) continue;
    cadence = Math.max(cadence, Math.abs(((b.phase-a.phase+1)%1)*b.stride-distance));
    for (const [name, paw] of Object.entries(b.paws)) {
      min = Math.min(min, paw.min);
      const offset = (name.startsWith('Rear') ? .25 : 0) + (name.endsWith('R') ? .5 : 0);
      const u = (a.phase+offset)%1, v = (b.phase+offset)%1;
      if (Math.min(u,v) <= .10 || Math.max(u,v) >= .50) continue;
      const old = a.paws[name].p;
      slip.push(60*Math.hypot(paw.p[0]-old[0], paw.p[2]-old[2]));
    }
  }
  const contact = f.summarize(slip);
  const peakSlip = Math.max(...slip);
  console.log(label, { contact, peakSlip, min, cadence });
  assert(contact.n > 100 && contact.p95 < .035, label + ' planted soles');
  assert(peakSlip < .035, label + ' no isolated skating during support');
  assert(min > -.003 && cadence < 1e-5, label + ' floor and cadence');
}

// Footprints alone cannot detect a wrist stretched by a tight bend.
// Inspect every moving or transitioning pose and sample seated gestures
// at 12 Hz. Only fully standing movement contributes to stance slip.
function checkStage(owner, tick, moving) {
  const stand = owner.catPose.stand.value;
  if (!stand && tick % 5) return null;
  const r = stageProbe(owner, true);
  for (const [name, gap] of Object.entries(r.joints)) {
    if (name.includes('Edge')) continue; // Raw edge length, not extension.
    const ok = name.includes('Embed') ? gap <= 0 : gap < .015;
    if (!ok) throw Error(owner.root.name + ' tick ' + tick + ' ' + name + ' ' + gap);
  }
  if (r.rimPairs < 1133 || r.chestPairs < 80 ||
      Math.max(r.chestGap, r.hindGap, r.tailGap, r.rimGap) >= 1e-6) {
    throw Error(owner.root.name + ' open seam at tick ' + tick);
  }
  return moving && stand === 1 ? r.paws : null;
}

function meadowFilm() {
  const cs = __l2Cutscene, actors = new Set(), tracks = {}, blend = GardenCatPose.blend;
  cs.pause();
  GardenCatPose.blend = function (pose, stand) {
    if (pose.owner.cutscene) actors.add(pose.owner);
    return blend.call(this, pose, stand);
  };
  try {
    for (let i = 8*60; i <= 46*60; i++) {
      cs.seek(i/60);
      GardenPlay.update(0, i/60, .4);
      for (const k of actors) {
        const {x,z} = k.root.position, act = k.catWalkAction;
        const paws = checkStage(k, i, k.moving);
        (tracks[k.kind.id + k.castIndex] ||= []).push({x,z,paws,
          phase:act.time/act.getClip().duration, stride:k.size*k.catWalkScale*k.catWalkStride});
      }
    }
    return tracks;
  } finally { GardenCatPose.blend = blend; }
}

function snowTracks(film) {
  const tracks = {}, cs = window.__l6Cutscene;
  const api = film ? GardenCatMotion : GardenCatModels, key = film ? 'seek' : 'snowWalk';
  const apply = api[key];
  // Project the actual skinned fur onto twelve horizontal axes. A positive
  // interval gap on any one axis separates every triangle of the two skins,
  // even where the ordinary axis-aligned boxes overlap at a corner.
  const axes = Array.from({length:12}, (_, i) => [Math.cos(i*Math.PI/12), Math.sin(i*Math.PI/12)]);
  const point = new THREE.Vector3(), seat = new THREE.Vector3(), matrix = new THREE.Matrix4();
  function footprint(owner) {
    owner.root.updateWorldMatrix(true, true);
    owner.catModel.updateMatrixWorld(true);
    const bounds = Array(2*axes.length).fill(-Infinity);
    owner.catModel.traverse(mesh => {
      if (!mesh.isSkinnedMesh || !mesh.visible || mesh.material.name !== 'Watercolor fur · runtime atlas') return;
      mesh.skeleton.update();
      matrix.copy(owner.gaitRoot.parent.matrixWorld).invert().multiply(mesh.matrixWorld);
      const {position, l2SeatPosition, catAnatomy} = mesh.geometry.attributes;
      const stand = owner.catPose.stand.value;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        __catTestSkinVertex(mesh, i, point);
        if (stand < 1) {
          seat.fromBufferAttribute(l2SeatPosition, i);
          GardenCatPose.seatPoint(owner.catPose, seat, catAnatomy, i);
          const weight = GardenCatPose.standAt ? GardenCatPose.standAt(stand, l2SeatPosition, catAnatomy, i) : stand;
          point.lerp(seat, 1-weight);
        }
        point.applyMatrix4(matrix);
        for (let a = 0; a < axes.length; a++) {
          const projection = point.x*axes[a][0] + point.z*axes[a][1];
          bounds[2*a] = Math.max(bounds[2*a], projection);
          bounds[2*a+1] = Math.max(bounds[2*a+1], -projection);
        }
      }
    });
    if (!bounds.every(Number.isFinite)) throw Error('Missing or invalid kitten skin');
    return bounds;
  }
  if (film) cs.pause();
  api[key] = function (owner, ...args) {
    const result = apply.call(this, owner, ...args);
    const root = film ? owner.root.parent : owner.root, id = root.name.split('-').at(-1);
    const action = owner.catWalkAction, {x, y, z} = root.position;
    owner.gaitRoot = root;
    const paws = checkStage(owner, tracks[id]?.length || 0, true);
    (tracks[id] ||= []).push({x, y, z, paws, skin:footprint(owner), yaw:root.rotation.y, lead:owner.catLookYaw,
      phase:action.time / action.getClip().duration, stride:owner.catWalkStride * owner.catWalkScale,
      stand:owner.catStand, interest:owner.catInterest});
    return result;
  };
  function tap(name) {
    const {island, camera} = GardenClip.world;
    const p = island.getObjectByName(name).getWorldPosition(new THREE.Vector3());
    p.y += .25;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(p.project(camera), camera);
    SnowChapter.tap(ray);
  }
  try {
    if (film) {
      for (let i = 19 * 60; i <= 33 * 60; i++) {
        cs.seek(i / 60);
        GardenPlay.update(0, i / 60, .4);
      }
    } else {
      for (let i = 0; i < 6; i++) tap('snow-lantern-' + i);
      for (let i = 0; i < 30; i++) SnowChapter.update(1 / 60, i / 60);
      for (const k of SnowChapter.debug().kittens) tap('snow-kitten-' + k.id);
      for (let i = 30; i < 18 * 60; i++) SnowChapter.update(1 / 60, i / 60);
    }
    const cabin = axes.flatMap(([x,z]) => {
      const center = -.5*x - 3.05*z, radius = .65*Math.abs(x) + .5*Math.abs(z);
      return [center+radius, -center+radius];
    });
    return {tracks, cabin};
  } finally { api[key] = apply; }
}

function checkRoutes({tracks, cabin}, label) {
  const gap = (a,b) => Math.max(...a.map((max,i) => -b[i^1] - max));
  let skinWall = Infinity, skinPair = Infinity;
  const angle = x => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))) * 180 / Math.PI;
  // Measure the centre against the actual 1.3 x 1 cabin footprint and
  // the other actors at the same tick, including cats already asleep.
  let wall = Infinity, pair = Infinity;
  for (const id of f.kinds) {
    const samples = tracks[id], errors = [];
    let still = 0, peak = 0, cadence = 0, speed = 0, delta = 0;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      skinWall = Math.min(skinWall, gap(b.skin, cabin));
      wall = Math.min(wall, Math.hypot(Math.max(0, Math.abs(b.x+.5)-.65), Math.max(0, Math.abs(b.z+3.05)-.5)));
      for (const other of f.kinds) if (other !== id) {
        const p = tracks[other][i];
        skinPair = Math.min(skinPair, gap(b.skin, p.skin));
        pair = Math.min(pair, Math.hypot(p.x-b.x, p.z-b.z));
      }
      const step = angle(b.yaw - a.yaw), d = Math.hypot(b.x - a.x, b.z - a.z);
      peak = Math.max(peak, step);
      delta = Math.max(delta, Math.abs(d * 60 - speed));
      speed = d * 60;
      if (d < 1e-8) { still += step; continue; }
      assert(Math.abs(b.y - .274) < 1e-6, id + ' stays on the stones');
      errors.push(angle(Math.atan2(b.x - a.x, b.z - a.z) - b.yaw));
      if (a.stand === 1 && b.stand === 1) {
        const advanced = (b.phase - a.phase + 1) % 1;
        cadence = Math.max(cadence, Math.abs(d - advanced * b.stride));
      }
    }
    checkPaws(samples, label + '/' + id);
    const heading = f.summarize(errors);
    console.log({label, id, still, peak, heading, delta, cadence});
    assert(heading.n > 120 && heading.p95 < 3, id + ' walks facing its route');
    assert(still < .01 && peak < 4, id + ' turns during steps and stays planted at rest');
    assert(delta < .07, id + ' accelerates and brakes gradually');
    assert(cadence < 1e-5, id + ' walk follows travelled distance');
    assert(samples.some(k => k.interest > .85 && !k.stand), id + ' notices the light before rising');
    assert(samples.some(k => k.stand === 1 && Math.abs(k.lead) > .2), id + ' looks into bends');
    assert.equal(samples.at(-1).stand, 0, id + ' settles after arriving');
  }
  console.log({label, wall, pair, skinWall, skinPair});
  assert(skinWall > 0 && skinPair > 0, label + ' leaves a separating plane between the moving coats and cabin');
  assert(wall > .16 && pair > .46, label + ' approaches leave room beside the wall and sleeping cats');
}

function springPoses() {
  const cs = __l7Cutscene, step = GardenCatMotion.step, poses = {};
  cs.pause();
  GardenCatMotion.step = function (o, ...args) {
    const result = step.call(this, o, ...args);
    poses[o.root.name] = {pitch:o.catPose.seatHead.rotation.x, yaw:o.catLookYaw, help:o.catInterest};
    return result;
  };
  try {
    return [18, 21, 24, 6, 21].map(t => { cs.seek(t); return {...poses}; });
  } finally { GardenCatMotion.step = step; }
}

(async () => {
  const server = await f.server(), browser = await f.browser();
  try {
    for (const scene of ['snow', 'l6', 'l7', 'l2']) {
      const test = await f.fresh(browser, {randomSeed:43, save:{level:6, total:20, ended:true},
        progress:{completed:[1,2,3,4,5], lamps:[true,true,true], chimes:{round:3},
          lotus:{light:[3,3,3,3,3,3]}, snow:{lit:[],home:[]}}});
      const {page} = test;
      await page.addInitScript({content:'window.stageProbe = ' + measure.toString()});
      await page.addInitScript({content:'window.checkStage = ' + checkStage.toString()});
      if (scene === 'l2') {
        await page.goto(server.url + '?cutscene=1&mute=1');
        await page.waitForFunction(() => window.__l2Cutscene?.stage().blender === 5);
        const tracks = await page.evaluate(meadowFilm);
        assert.equal(Object.keys(tracks).length, 5);
        for (const [id, samples] of Object.entries(tracks)) checkPaws(samples, 'meadow film/' + id);
      } else if (scene === 'snow') {
        await f.start(test, server.url + '?level=6&l6cutscene=0&holo=0&mute=1');
        await page.waitForFunction(() => window.SnowChapter?.debug().kittens.filter(k => k.model).length === 4);
        checkRoutes(await page.evaluate(snowTracks, false), scene);
      } else if (scene === 'l6') {
        await page.goto(server.url + '?cutscene=l6&mute=1');
        await page.waitForFunction(() => window.__l6Cutscene?.probe()?.kittens.filter(k => k.model).length === 4);
        checkRoutes(await page.evaluate(snowTracks, true), scene);
      } else {
        await page.goto(server.url + '?cutscene=l7&mute=1');
        await page.waitForFunction(() => window.__l7Cutscene?.staged() && SpringChapter.debug().blender === 2);
        const [left, shared, right, earlier, again] = await page.evaluate(springPoses);
        assert.deepEqual(again, shared, 'spring cues reproduce on a backward seek');
        for (const [name, helper] of [['spring-orange', left], ['spring-calico', right]]) {
          assert(helper[name].pitch < -.15 && helper[name].help > .95, name + ' looks up at the kite');
          assert(earlier[name].yaw - helper[name].yaw > .1, name + ' follows the flight');
          assert(Math.abs(shared[name].help - .5) < .01, name + ' fades between helpers');
        }
      }
      assert.deepEqual(test.errors, []);
      assert.deepEqual(test.external, []);
      await test.context.close();
    }
  } finally { await browser.close(); await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
