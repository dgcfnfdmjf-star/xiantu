'use strict';

// Real L2 movement, including a mid-stride target change and the two gameplay taps.
// Run after scripts/build.py. CAT_GAIT_SITE can point at a preserved reference build.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const { measure, MAX_JOINT_GAP, MAX_SOCKET_EXPOSURE } = require('./cat-gait-browser.cjs');
const out = f.path.resolve(process.env.CAT_GAIT_OUTPUT || f.path.join(f.repo, 'output/playwright/cat-gestures'));
const coats = [...f.kinds, 'white', 'glow'];

function exercise(kind) {
  const k = __kittens.list.find(k => k.kind.id === kind);
  const rig = !!k.catModel, result = {};
  let tick = 0;
  // The procedural coats use four solid leg meshes. Sample the actual sole
  // instead of reporting the GLB's detached socket and rim metrics for them.
  function procedural() {
    const paws = {}, parent = k.root.parent.matrixWorld.clone().invert(), p = new THREE.Vector3();
    k.legs.forEach((leg, i) => {
      let min = Infinity;
      const pos = leg.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(leg.matrixWorld).applyMatrix4(parent);
        min = Math.min(min, p.y);
      }
      // Keep the same marker across frames: the centre of the sole ring.
      // Its lowest vertex can switch sides as the mesh rocks heel-to-toe.
      const foot = p.set(0, -.16, 0).applyMatrix4(leg.matrixWorld).applyMatrix4(parent).toArray();
      paws[(i < 2 ? 'Front' : 'Rear') + (i % 2 ? 'PawR' : 'PawL')] = {min: min - k.root.position.y, p: foot};
    });
    let tailFloor = Infinity;
    k.tail.traverse(mesh => {
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld).applyMatrix4(parent);
        tailFloor = Math.min(tailFloor, p.y - k.root.position.y + k.y);
      }
    });
    return { paws, tailFloor };
  }
  function record(label, frames, interval = 1) {
    const rows = result[label] = [];
    let yaw = k.yaw;
    for (let frame = 1; frame <= frames; frame++) {
      GardenPlay.update(1 / 60, ++tick / 60, .4);
      const yawDelta = k.root.rotation.y - yaw;
      yaw = k.root.rotation.y;
      if (frame % interval) continue;
      if (k.dead) throw Error('Actor removed too early in ' + label);
      k.root.updateWorldMatrix(true, true);
      const eye = rig && k.catPose.eyes.find(e => !e.shine);
      const action = k.catWalkAction;
      rows.push({
        frame, state:k.state, x:k.x, z:k.z, yaw, yawDelta, lift:k.y, moving:k.moving,
        volume:k.root.scale.x * k.root.scale.y * k.root.scale.z / (k.size * k.fade)**3,
        phase:rig ? action.time / action.getClip().duration : k.procPhase ?? null,
        stride:rig ? k.catWalkStride * k.catWalkScale * k.size : .32 * k.size,
        swept:rig ? 0 : .19 * k.size * Math.abs(yawDelta),
        stand:k.catStand ?? null, eye:rig ? eye.mesh.scale.y / eye.sy : k.eyes[0].scale.y,
        ...(rig ? window.measureKitten(kind, true) : procedural())
      });
    }
  }
  function tap() {
    const point = new THREE.Vector3();
    GardenCatModels.hitPoint(k, point);
    const ray = new THREE.Raycaster(point.add(new THREE.Vector3(0, 2, 0)), new THREE.Vector3(0, -1, 0));
    GardenPlay.onTap(ray, null, 'net');
  }
  // Park other kittens away from the corridor. Root travel, facing, phase,
  // collision resolution and every animation update remain gameplay-owned.
  __kittens.list.forEach((a, i) => {
    Object.assign(a, { state:'idle', timer:1000, moving:false, y:0, curl:0, crouch:0, fade:1,
      x:i % 2 ? -3.6 : 3.6, z:-3 + .4 * i });
    if (a.catModel) GardenCatMotion.reset(a);
  });
  Object.assign(k, { x:0, z:.8, tx:0, tz:2.9, yaw:0, phase:0, catWalkX:0, catWalkZ:.8, procX:0, procZ:.8, procPhase:0 });
  record('idle', 300, 5);
  k.state = 'roam'; k.yaw = 0;
  record('rise', 30);
  record('walk', 30);
  k.tx = 1.9; k.tz = .1;
  record('turn', 90);
  k.state = 'idle';
  record('sit', 42);
  // Reset the initial orientation and retarget from a seated 135-degree mismatch.
  Object.assign(k, { x:0, z:.8, tx:0, tz:2.9, yaw:-Math.PI*.75, procYaw:-Math.PI*.75, catWalkX:0, catWalkZ:.8, procX:0, procZ:.8, procPhase:0, state:'roam' });
  record('startTurn', 96);
  k.state = 'idle';
  record('rest', 42);
  // Use a short natural hop while the destination remains unobstructed.
  Object.assign(k, {state:'hop', hopT:0, hopSpeed:.45 / k.hopDur, tx:k.x, tz:k.z - .45});
  record('hop', 38);
  k.timer = 1000;
  Object.assign(k, { x:0, z:.8, yaw:0, catWalkX:0, catWalkZ:.8, procX:0, procZ:.8 });
  GardenPlay.update(0, tick / 60, .4);
  tap();
  if (k.state !== 'lure' || !k.yarn) throw Error('First tap missed ' + kind);
  // Control only the toss destination, retaining the game's own timer, arc,
  // updates, toy response and state transitions. Keep it on the open path.
  k.yarn.position.x = k.x; k.yarn.position.z = k.z + 1;
  k.tx = k.x; k.tz = k.z + .45;
  record('pounce', 150);
  if (k.state !== 'play') throw Error('No play after toss for ' + kind);
  record('play', 120);
  tap();
  if (k.state !== 'hug') throw Error('Second tap missed ' + kind);
  record('hug', 65);
  return result;
}

function summarize(rows) {
  const gaps = {}, sockets = {}, slip = [], turning = [], cadence = [], yaw = [], transverse = [];
  const sole = [], front = [], planted = [];
  for (const [i, row] of rows.entries()) {
    for (const [key, value] of Object.entries(row.joints || {})) {
      if (key.includes('Embed')) sockets[key] = Math.max(sockets[key] ?? -Infinity, value);
      else if (!key.includes('Edge')) gaps[key] = Math.max(gaps[key] ?? 0, value);
    }
    for (const [bone, paw] of Object.entries(row.paws)) {
      sole.push(paw.min + row.lift);
      if (bone.startsWith('Front')) front.push(paw.min);
    }
    const d = row.yawDelta;
    const step = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    yaw.push(step * 180 / Math.PI);
    const prev = rows[i - 1];
    if (!prev || !row.moving || !prev.moving) continue;
    const dx = row.x - prev.x, dz = row.z - prev.z;
    transverse.push(Math.abs(dx * Math.cos(row.yaw) - dz * Math.sin(row.yaw)) * 60);
    if (row.stand !== 1 || prev.stand !== 1) continue;
    // These arcs are wide enough to retain the Blender clip's full stride.
    // The procedural gait also advances with hip travel through every bend.
    cadence.push(Math.abs(((row.phase - prev.phase + 1) % 1) * row.stride - Math.hypot(dx, dz) - row.swept));
    for (const [name, paw] of Object.entries(row.paws)) {
      const offset = (name.startsWith('Rear') ? .25 : 0) + (name.endsWith('R') ? .5 : 0);
      const a = (prev.phase + offset) % 1, b = (row.phase + offset) % 1;
      if (Math.min(a, b) <= .10 || Math.max(a, b) >= .50) continue;
      planted.push(paw.min);
      const old = prev.paws[name].p;
      const speed = Math.hypot(paw.p[0] - old[0], paw.p[2] - old[2]) * 60;
      (step < .01 ? slip : turning).push(speed);
    }
  }
  return {
    samples: rows.length, standing: rows.filter(r => r.stand === 1).length,
    maxVolumeError:Math.max(...rows.map(r => Math.abs(r.volume - 1))),
    minTailHeight:rows[0].tailFloor == null ? null : Math.min(...rows.map(r => r.tailFloor)),
    maxInitialTravel:Math.max(0, ...rows.filter(r => r.stand < .3).map(r => Math.hypot(r.x - rows[0].x, r.z - rows[0].z))),
    hindPairs:rows[0].hindPairs ?? null, hindGap:rows[0].hindPairs ? Math.max(...rows.map(r => r.hindGap)) : null,
    tailPairs:rows[0].tailPairs ?? null, tailGap:rows[0].tailPairs ? Math.max(...rows.map(r => r.tailGap)) : null,
    chestPairs:rows[0].chestPairs ?? null, chestGap:rows[0].chestPairs ? Math.max(...rows.map(r => r.chestGap)) : null,
    rimPairs: rows[0].rimPairs ?? null, rimGap: rows[0].rimPairs ? Math.max(...rows.map(r => r.rimGap)) : null,
    maxJointGap: Object.keys(gaps).length ? Math.max(...Object.values(gaps)) : null,
    maxSocket: Object.keys(sockets).length ? Math.max(...Object.values(sockets)) : null,
    joints:gaps, sockets, minSoleHeight:Math.min(...sole), maxForepawLift:Math.max(...front),
    peakRootLift:Math.max(...rows.map(r => r.lift)), endRootLift:rows.at(-1).lift,
    minEyeOpen:Math.min(...rows.map(r => r.eye)), peakYawStepDeg:Math.max(...yaw),
    peakSideSpeed:transverse.length ? Math.max(...transverse) : null,
    cadenceError:cadence.length ? Math.max(...cadence) : null,
    maxPlantedHeight:planted.length ? Math.max(...planted) : null,
    slip:f.summarize(slip), curvedSlip:f.summarize(turning), allStanceSlip:f.summarize([...slip, ...turning])
  };
}

function check(kind, motions) {
  for (const [label, m] of Object.entries(motions)) {
    const id = kind + '/' + label;
    assert(m.minSoleHeight > -.003, id + ' sole ' + m.minSoleHeight);
    if (!f.kinds.includes(kind)) assert(m.minTailHeight > -.003, id + ' curled tail ' + m.minTailHeight);
    if (m.cadenceError !== null) assert(m.cadenceError < 1e-5, id + ' cadence ' + m.cadenceError);
    if (m.maxPlantedHeight !== null) assert(m.maxPlantedHeight < .008, id + ' floating contact ' + m.maxPlantedHeight);
    for (const contact of [m.slip, m.curvedSlip, m.allStanceSlip]) {
      if (contact.n) assert(contact.p95 < .035, id + ' planted slip ' + contact.p95);
    }
    if (!f.kinds.includes(kind)) continue;
    assert(m.rimPairs >= 1133 && m.rimGap < 1e-6, id + ' joined rim copies ' + m.rimGap);
    assert(m.hindPairs >= 120 && m.hindGap < 1e-6, id + ' hind seam ' + m.hindGap);
    assert(m.tailPairs >= 20 && m.tailGap < 1e-6, id + ' tail root ' + m.tailGap);
    assert(m.chestPairs >= 80 && m.chestGap < 1e-6, id + ' bib seam ' + m.chestGap);
    assert(Object.keys(m.joints).length >= 6 && m.maxJointGap < MAX_JOINT_GAP, id + ' joint ' + m.maxJointGap);
    if (m.standing) {
      assert(Object.keys(m.sockets).length === 4 && m.maxSocket <= MAX_SOCKET_EXPOSURE, id + ' socket ' + m.maxSocket);
    }
  }
  assert(motions.hug.peakRootLift > .15 && Math.abs(motions.hug.endRootLift) < 1e-7, kind + ' lifts and lands');
  assert(motions.hug.maxVolumeError < 1e-6, kind + ' pickup preserves volume');
  assert(motions.hop.peakRootLift > .15 && motions.hop.endRootLift === 0, kind + ' hop lands');
  assert(motions.hug.minEyeOpen < .2, kind + ' squints during hug');
  assert(Math.max(motions.pounce.maxForepawLift, motions.play.maxForepawLift) > .055, kind + ' visibly swats');
  assert(motions.turn.standing >= 60 && motions.turn.allStanceSlip.n > 50, kind + ' turns on foot');
  for (const label of ['turn', 'startTurn']) {
    const m = motions[label];
    assert(m.curvedSlip.n > 20, kind + ' enough curved contacts in ' + label);
    assert(m.peakYawStepDeg < 5 && m.peakSideSpeed < .035, kind + ' follows the turning arc in ' + label);
  }
  assert(motions.startTurn.maxInitialTravel < .015, kind + ' braces before starting');
}

(async () => {
  f.fs.mkdirSync(out, {recursive:true});
  const server = await f.server({ root:process.env.CAT_GAIT_SITE, spawnSequence:[...coats, 'black', 'tabby'] });
  const browser = await f.browser(), result = { hz:60, diagnosticOnly:process.env.CAT_GAIT_BASELINE === '1', cats:{} };
  try {
    const test = await f.fresh(browser, {mobile:false, randomSeed:638471});
    const {page} = test;
    await f.start(test, server.url);
    await page.waitForFunction(kinds => kinds.every(id => __kittens.list.some(k => k.kind.id === id && k.catModel)), f.kinds);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.addScriptTag({content:'window.measureKitten = ' + measure.toString()});
    for (const kind of process.env.CAT_GAIT_KIND ? [process.env.CAT_GAIT_KIND] : coats) {
      const rows = await page.evaluate(exercise, kind);
      const metrics = Object.fromEntries(Object.entries(rows).map(([name, frames]) => [name, summarize(frames)]));
      f.fs.writeFileSync(f.path.join(out, kind + '-samples.json'), JSON.stringify(rows));
      result.cats[kind] = metrics;
      f.fs.writeFileSync(f.path.join(out, 'report.json'), JSON.stringify(result, null, 2));
      console.log(JSON.stringify({kind, metrics}));
    }
    assert.deepEqual(test.errors, []); assert.deepEqual(test.external, []);
    if (!result.diagnosticOnly) for (const [kind, motions] of Object.entries(result.cats)) check(kind, motions);
    await test.context.close();
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
