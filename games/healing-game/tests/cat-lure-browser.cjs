'use strict';

// Use the actual L2 tap and update handlers. The test controls only the
// incoming heading, landing spot and expiry of the normally infinite wait.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');

function chase() {
  Object.defineProperty(document, 'hidden', { configurable:true, value:true });
  document.dispatchEvent(new Event('visibilitychange'));
  let clock = 0;
  const tick = dt => GardenPlay.update(dt, clock += dt, .4);
  const park = () => __kittens.list.forEach((k, i) => {
    Object.assign(k, { state:'idle', timer:1000, moving:false, y:0, curl:0, crouch:0, fade:1,
      x:i % 2 ? -3.6 : 3.6, z:-3 + .4 * i });
    if (k.catModel) GardenCatMotion.reset(k);
  });
  function tap(k) {
    const hit = new THREE.Vector3();
    GardenCatModels.hitPoint(k, hit);
    hit.y += 2;
    GardenPlay.onTap(new THREE.Raycaster(hit, new THREE.Vector3(0,-1,0)), null, 'net');
  }
  const cases = [];
  for (const hz of [24,60,120]) {
    for (const [yaw, distance, blocked] of [[0,1],[Math.PI,.72],[Math.PI/2,.72],[-Math.PI,1.1],[0,null],[0,1,true]]) {
      park();
      const k = __kittens.list.find(cat => cat.kind.id === 'black');
      Object.assign(k, { x:0, z:.5, yaw, catWalkX:0, catWalkZ:.5 });
      tick(0);
      const free = GardenClip.kittenFree;
      if (!distance) GardenClip.kittenFree = () => false;
      try { tap(k); } finally { GardenClip.kittenFree = free; }
      if (!k.yarn || k.state !== 'lure') throw Error('First tap missed');
      const ball = k.yarn.position;
      if (distance) {
        ball.x = k.x; ball.z = k.z + distance;
        k.tx = k.x; k.tz = ball.z - .55;
      }
      const gap = () => Math.hypot(ball.x-k.x, ball.z-k.z);
      const tossed = gap();
      const settle = GardenClip.settleKitten;
      if (blocked) GardenClip.settleKitten = function (actor, ...args) {
        settle(actor, ...args);
        if (actor === k) actor.z = Math.min(actor.z, .7);
      };
      let frames = 0, maxYawStep = 0;
      while (k.state === 'lure' && frames < hz*5) {
        const last = k.yaw;
        tick(1/hz);
        maxYawStep = Math.max(maxYawStep, Math.abs(k.yaw-last));
        frames++;
      }
      GardenClip.settleKitten = settle;
      if (k.state !== 'play') throw Error('Missed play after approaching the yarn');
      const guide = document.querySelector('#kitHud #kitGuide');
      if (document.getElementById('kitBubble') || !guide.textContent.includes(k.kind.name + '在玩毛线球')) {
        throw Error('An active invitation belongs in the companion panel');
      }
      const onArrival = gap();
      let maxFacingError = 0, lift = 0, compression = 0, extension = 0;
      for (let i = 0; i < 2*hz; i++) {
        const angle = Math.atan2(ball.x-k.x, ball.z-k.z) - k.yaw;
        maxFacingError = Math.max(maxFacingError, Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))));
        lift = Math.max(lift, Math.abs(k.y));
        compression = Math.max(compression, 1-k.root.scale.y/k.size);
        extension = Math.max(extension, k.root.scale.y/k.size-1);
        tick(1/hz);
      }
      k.y = .07; k.timer = 0;
      tick(1/hz);
      tick(0); // Next HUD refresh after the invitation expires.
      if (guide.textContent.includes('在玩毛线球')) throw Error('Stale companion invitation after play');
      cases.push({ hz, yaw, distance, blocked, tossed, onArrival, gap:gap(), seconds:frames/hz, maxYawStep, maxFacingError,
        lift, compression, extension, cleanExit:k.state === 'idle' && !k.y && !k.yarn && !k.moving });
    }
  }

  // Inspect the actual tube and cap in body coordinates. An upside-down
  // seated hook would sweep out to the side, then poke above an ear.
  const tails = [];
  for (const id of ['white','glow']) {
    park();
    const k = __kittens.list.find(cat => cat.kind.id === id);
    Object.assign(k, {x:0, z:.8, yaw:0, procX:0, procZ:.8, procYaw:0, tx:0, tz:2.9, state:'roam'});
    const point = new THREE.Vector3(), inv = new THREE.Matrix4(), last = new THREE.Vector3();
    let maxWidth = 0, maxTipStep = 0, maxHeight = 0, front = -Infinity, standing = 0;
    for (let i = 0; i < 150; i++) {
      if (i === 105) k.state = 'idle';
      tick(1/60);
      k.root.updateWorldMatrix(true, true);
      inv.copy(k.body.matrixWorld).invert();
      if (k.catStand === 1) standing++;
      k.tail.traverse(m => {
        const pos = m.geometry.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          point.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
          maxWidth = Math.max(maxWidth, Math.abs(point.x));
          maxHeight = Math.max(maxHeight, point.y);
          if (k.catStand === 1) front = Math.max(front, point.z);
        }
      });
      k.tail.children[0].getWorldPosition(point).applyMatrix4(inv);
      if (i) maxTipStep = Math.max(maxTipStep, point.distanceTo(last));
      last.copy(point);
    }
    tails.push({id, standing, maxWidth, maxHeight, maxTipStep, front, wrappedZ:last.z});
  }
  park();
  const capped = __kittens.list.find(k => k.kind.id === 'calico');
  Object.assign(capped, {x:0, z:.5});
  tick(0);
  Object.assign(capped, {moving:true, y:.09, hugFrom:.14});
  tap(capped);
  const cleanCap = capped.state === 'hug' && capped.hugT === .9 &&
    !capped.hugFrom && !capped.y && !capped.moving && __kittens.state().total === 4;
  let disposed = 0;
  for (const id of ['white','glow']) {
    const k = __kittens.list.find(cat => cat.kind.id === id);
    k.tail.geometry.addEventListener('dispose', () => disposed++);
  }
  __kittens.setLevel(1);
  return {cases, tails, cleanCap, disposed};
}

(async () => {
  const server = await f.server({ spawnSequence:[...f.kinds,'white','glow','black','orange'] });
  const browser = await f.browser();
  try {
    const test = await f.fresh(browser, {mobile:false, randomSeed:638471,
      save:{level:2, total:4, ended:false, caught:{calico:4}, companions:{calico:4}}});
    await f.start(test, server.url);
    await test.page.waitForFunction(ids => ids.every(id => __kittens.list.some(k => k.kind.id === id && k.catModel)), f.kinds);
    const result = await test.page.evaluate(chase);
    console.log(JSON.stringify(result,null,2));
    for (const c of result.cases) {
      assert(c.tossed >= .55 && c.gap >= .5 && c.gap < .61, 'yarn within reach and clear of the body');
      if (c.blocked) assert(c.onArrival > .75, 'the ball rolled the remaining distance after a blocked approach');
      assert(c.maxFacingError < Math.PI/12, 'face the yarn during both swats');
      assert(c.maxYawStep*c.hz <= 2.151, 'no final snap into place');
      assert(c.seconds <= (c.distance === 1 ? 1.1 : 3), 'responsive approach');
      assert(c.lift === 0 && c.compression > .05 && c.extension > .03, 'push up from planted haunches');
      assert(c.cleanExit, 'expired play releases the toy and returns to ground');
    }
    for (const t of result.tails) {
      assert(t.standing > 60 && t.front < -.2 && t.wrappedZ > .11, 'unfurl behind the rump, then wrap again');
      assert(t.maxWidth < .4 && t.maxHeight < .31 && t.maxTipStep < .08, 'no tail whip across the face');
    }
    assert(result.cleanCap, 'the companion cap releases the cat without a stale pickup or reward');
    assert.equal(result.disposed, 2, 'release both animated tail buffers on leaving the meadow');
    assert.deepEqual(test.errors, []); assert.deepEqual(test.external, []);
    await test.context.close();
  } finally { await browser.close(); await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
