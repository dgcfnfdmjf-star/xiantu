'use strict';
// Keep toe-off and the last airborne frame in view, outside cat-gait's
// planted interval. Sample the displayed paw vertices, in island units/s.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const {measure} = require('./cat-gait-browser.cjs');

function turnAndStraighten({kind, hz, side}) {
  const dt = 1 / hz, k = __kittens.list.find(a => a.kind.id === kind);
  const stance = [], release = [], straight = [], flex = [0,0];
  const phase = (p, i) => (p + (i >= 2 ? .25 : 0) + (i % 2 ? .5 : 0)) % 1;
  const names = ['FrontPawL', 'FrontPawR', 'RearPawL', 'RearPawR'];
  let tick = 0;
  function reset(x, z) {
    __kittens.list.forEach((a, i) => {
      Object.assign(a, {state:'idle', timer:1000, moving:false, y:0, curl:0, crouch:0, fade:1,
        x:i%2 ? -3.6 : 3.6, z:-3+.4*i});
      GardenCatMotion.reset(a);
    });
    Object.assign(k, {x:0, z:.8, tx:x, tz:z, yaw:0, phase:0, state:'roam', catWalkX:0, catWalkZ:.8});
  }
  function frame() {
    GardenPlay.update(dt, ++tick*dt, .4);
    return {phase:k.catWalkAction.time/k.catWalkAction.getClip().duration,
      paws:footProbe(k,false,true), standing:k.catStand === 1};
  }
  function speed(a, b, i) {
    const p = a.paws[names[i]].p, q = b.paws[names[i]].p;
    return Math.hypot(q[0]-p[0], q[2]-p[2])*hz;
  }
  reset(0, 2.9);
  let a = frame();
  const onset = Math.round(4*hz/3);
  for (let j = 1; j < onset + 1.5*hz; j++) {
    if (j === onset) { k.tx = side*1.9; k.tz = .1; }
    const b = frame();
    if (j < onset && b.standing) {
      // Compare the articulated paw to this exact actor's sampled Walk key.
      for (const part of k.catMotion.bones) {
        const name = part.bone.name.replace('.', ''), index = names.indexOf(name);
        if (index < 0) continue;
        const pair = index >> 1;
        flex[pair] = Math.max(flex[pair],part.bone.quaternion.angleTo(part.walkQ));
      }
    }
    if (a.standing && b.standing) for (let i=0; i<4; i++) {
      const u = phase(a.phase,i), v = phase(b.phase,i);
      if (Math.min(u,v) > .1 && Math.max(u,v) < .5) stance.push(speed(a,b,i));
      if (v >= .5 && v <= .65) (j < onset ? straight : release).push(speed(a,b,i));
    }
    a = b;
  }

  // Retarget without warning while a paw has already aimed into the bend.
  // A one-frame reset is especially conspicuous at high refresh rates.
  reset(side*1.9, .1);
  let snap = null;
  for (let j=0; j<2*hz; j++) {
    const before = frame();
    if (!before.standing) continue;
    const feet = k.catMotion.path.feet;
    const i = feet.findIndex((foot, i) => {
      const u = phase(before.phase,i);
      return (u > .935 || u < .04) && Math.hypot(foot.dx,foot.dz) > .02;
    });
    if (i < 0) continue;
    k.tx = k.x + Math.sin(k.yaw)*3;
    k.tz = k.z + Math.cos(k.yaw)*3;
    snap = speed(before,frame(),i);
    break;
  }
  function peaks(values) {
    values.sort((a,b) => a-b);
    return {n:values.length, p99:values[Math.ceil(values.length*.99)-1], max:values.at(-1)};
  }
  return {kind, hz, side, flex, stance:peaks(stance), straight:peaks(straight), release:peaks(release), snap};
}

(async () => {
  const server = await f.server({root:process.env.CAT_GAIT_SITE, spawnSequence:[...f.kinds,...f.kinds]});
  const browser = await f.browser();
  try {
    const test = await f.fresh(browser,{mobile:false, randomSeed:638471}), {page} = test;
    await f.start(test,server.url);
    await page.waitForFunction(() => __kittens.list.every(k => k.catModel));
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.addScriptTag({content:'window.footProbe = ' + measure.toString()});
    const rows = [];
    for (const kind of f.kinds) for (const hz of [24,60,120]) for (const side of [1,-1]) {
      const result = await page.evaluate(turnAndStraighten,{kind,hz,side});
      console.log(JSON.stringify(result));
      rows.push(result);
    }
    for (const row of rows) {
      const msg = JSON.stringify(row);
      assert(row.flex.every(a => a > .07 && a < .16), 'straight swing flex ' + msg);
      assert(row.stance.n > 40 && row.stance.max < .035, 'support ' + msg);
      assert(row.straight.n > 5 && row.release.n > 12, 'toe-off coverage ' + msg);
      assert(row.release.p99 < 1 && row.release.max < 1.1, 'toe-off ' + msg);
      assert(row.snap !== null && row.snap < 1.1, 'abrupt straightening ' + msg);
    }
    assert.deepEqual(test.errors, []);
    assert.deepEqual(test.external, []);
    await test.context.close();
  } finally { await browser.close(); await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
