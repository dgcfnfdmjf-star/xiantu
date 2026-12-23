'use strict';

// Sample the shipped Seat morph, including the current raised tail.
// The browser regression independently checks the WebGL silhouette in both chapters.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ready } = require('../assets/cats/tests/decode-cat-glb.cjs');
const { readGLB } = require('../assets/cats/tests/cat-walk-assets.cjs');
const T = require('../assets/cats/vendor/three-r128/three.min.js');
const window = { THREE: T };
for (const name of ['cat-surface', 'cat-pose', 'cat-motion']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8'), { window });
}
const P = window.GardenCatPose;
const phases = [.3, 1.2, 2.4, 3.1, 4, 5.1, 5.9];

ready.then(() => {
  // The historical kitten-sculpt-v1 fixture curls the tail around the feet.
  // Use the exported chart endpoints so the tip can never snap to a nearby rib.
  const { gltf, accessor } = readGLB(fs.readFileSync(path.join(__dirname, '../assets/cats/orange-cat.glb')));
  const coat = gltf.nodes.find(n => n.extras?.charts?.Tail);
  const [tailStart, tailCount] = coat.extras.charts.Tail;
  const mesh = gltf.meshes[coat.mesh], part = mesh.primitives[0];
  const base = accessor(part.attributes.POSITION), seat = accessor(part.targets[mesh.extras.targetNames.indexOf('Seat')].POSITION);
  const fur = new T.Float32BufferAttribute(base.flatMap((p, i) => p.map((v, j) => v + seat[i][j])), 3);
  const joints = new T.Uint8BufferAttribute(accessor(part.attributes.JOINTS_0).flat(), 4);
  const bones = gltf.skins[coat.skin].joints.map(i => gltf.nodes[i]);
  const anatomy = P.weights(fur, joints, bones), vec = new T.Vector3();
  function nearest(x, y, z) {
    const target = new T.Vector3(x, y, z);
    let iBest = 0, distance = Infinity;
    for (let i = 0; i < fur.count; i++) {
      const d = vec.fromBufferAttribute(fur, i).distanceToSquared(target);
      if (d < distance) { iBest = i; distance = d; }
    }
    return iBest;
  }

  const head = new T.Bone(); head.position.set(0, .619, .080); head.updateMatrix();
  const pawBones = Object.fromEntries(['FrontPawL', 'FrontPawR', 'FrontLowerL', 'FrontLowerR'].map(n => [n, new T.Bone()]));
  const pose = { head, body: new T.Bone(), bones: pawBones, capturedHead: new T.Object3D(), inverseBindHead: head.matrix.clone().invert(),
    uMotion: { value: new T.Vector4() }, uEars: { value: new T.Vector2() }, uHeadMatrix: { value: new T.Matrix4() } };
  const markers = { left: nearest(-.094, .011, .178), right: nearest(.094, .011, .178),
    ribs: nearest(.17, .312, .02), back: nearest(0, .30, -.165), eye: nearest(-.095, .624, .24),
    tailRoot: tailStart, tailTip: tailStart + tailCount - 1 };
  const trail = Object.fromEntries(Object.keys(markers).map(name => [name, []]));
  const holdLengths = [];
  const resting = phases.map(phase => P.sample(0, phase));
  assert(new Set(resting.map(m => Math.sign(m.paw))).size === 2, 'different individuals lead with opposite forepaws');
  assert(resting.every(m => Math.abs(m.earL + m.earR) > .002), 'left and right ears have distinct inclinations');
  const phase = phases[0];
  let prior, ticks = 0;
  for (let i = 0; i < 40 * 45; i++) {
    const m = P.sample(i / 40, phase);
    if (prior !== m.tilt) {
      if (ticks > 20 && Math.abs(prior - resting[0].tilt) > .1) holdLengths.push(ticks / 40);
      prior = m.tilt; ticks = 0;
    }
    ticks++;
    head.quaternion.identity(); pose.body.scale.setScalar(1);
    Object.values(pawBones).forEach(b => b.position.set(0, 0, 0));
    P.seat(pose, m);
    for (const [name, index] of Object.entries(markers)) {
      const bind = new T.Vector3().fromBufferAttribute(fur, index);
      const posed = P.seatPoint(pose, bind.clone(), anatomy, index);
      if (name === 'eye') assert(posed.distanceTo(bind.clone().applyMatrix4(pose.uHeadMatrix.value)) < 1e-6,
        'fur beside the eye follows the same rigid head transform as the facial details');
      trail[name].push(posed.sub(bind));
    }
  }
  function range(name, axis) {
    const values = trail[name].map(p => p[axis]);
    return Math.max(...values) - Math.min(...values);
  }
  assert(holdLengths.length >= 3 && holdLengths.every(s => s >= 1 - 1/40 && s <= 2 + 1/40), 'head tilt holds for 1–2 s: ' + holdLengths);
  assert(range('ribs', 'x') > .009 && range('back', 'z') > .012, 'breathing expands the ribs and curves the back');
  const lead = trail.right[0].z - trail.left[0].z;
  assert(Math.abs(lead) > .008, 'one forepaw is ahead of the other in the seated surface');
  for (const paw of ['right', 'left']) assert(range(paw, 'y') < .001 && range(paw, 'z') < .001, 'planted ' + paw + ' paw stays put');
  assert(range('tailTip', 'x') > .03 && range('tailRoot', 'x') < range('tailTip', 'x') * .2, 'tail sways more toward the tip');
  console.log(JSON.stringify({ holdSeconds: holdLengths, ribsX: range('ribs','x'), backZ: range('back','z'), forepawLead: lead,
    seatedTailX: [range('tailRoot','x'), range('tailTip','x')], pawVerticalTravel: [range('left','y'), range('right','y')] }));
}).catch(e => { console.error(e); process.exitCode = 1; });

// Happy expressions should read as a brief blink into a closed smile.
// Check the shared expression clock directly, including the slower reopen.
for (const phase of phases) {
  for (const state of ['idle', 'hug']) {
    let half = 0, longest = 0, closed = 0;
    for (let frame = 0; frame < 120 * (state === 'idle' ? 30 : 1.25); frame++) {
      const t = frame / 120;
      const k = { phase, state, hugT:t };
      const lid = window.GardenCatMotion.expression(k, t, P.sample(t, phase), 0, false).lid;
      half = lid >= .45 && lid <= .78 ? half + 1 : 0;
      longest = Math.max(longest, half);
      if (lid >= .92) closed++;
    }
    assert(longest / 120 < .12 && closed > 24, state + ' settles with closed eyes at phase ' + phase);
  }
}
