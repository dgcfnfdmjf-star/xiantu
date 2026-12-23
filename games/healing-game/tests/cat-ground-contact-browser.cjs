'use strict';

// Run against the built site, with the same skinning and sole landmarks as
// cat-gait-browser. All distances are in the island's local coordinates.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const { measure } = require('./cat-gait-browser.cjs');
const seed = 638471;

function simulate(seed) {
  Object.defineProperty(document, 'hidden', { configurable:true, value:true });
  document.dispatchEvent(new Event('visibilitychange'));
  const cats = __kittens.list, rim = GardenFlora.rim, previous = new Map();
  if (cats.length !== 8 || rim.length !== 15) throw Error('Incomplete meadow');
  const result = { seed, cats:cats.length, seconds:150, hz:60, slides:0, largeSteps:0,
    maxStep:0, minPair:Infinity, rimSeconds:0, pondRockSeconds:0, walkingFrames:0 };
  const dt = 1/result.hz;
  // Asset timing can leave a cat mid-stride, shift the glow spark RNG draw,
  // or change the camera-relative hiding spots. Start on clear grass each run.
  const starts = [[-3.4,-.32],[-2,1.55],[-.2,2.25],[2.55,.58],[3.8,-.33],[.2,-1.95],[-1.22,-2.8],[.2,.1]];
  const {camera, island} = GardenClip.world, view = camera.position.clone();
  camera.position.copy(island.localToWorld(new THREE.Vector3(0,8,14)));
  window.GardenCatActions?.reset();
  // The first step allocates the moving tail meshes (Three UUIDs use random).
  // Warm those buffers before seeding, even if the models loaded immediately.
  for (const k of cats) Object.assign(k, {state:'roam',timer:1,tx:k.x+1,tz:k.z});
  GardenPlay._levelUpdaters[2](dt, 100-dt, .25);
  for (const [i,k] of cats.entries()) {
    const [x,z] = starts[i], yaw = 2.4*i;
    Object.assign(k, { x,z,y:0,tx:x,tz:z,yaw,phase:.78*i, size:(1.2+.025*i)*(k.kind.rare ? 1.1 : 1),
      state:'idle',timer:.5+.25*i,fade:1,moving:false,arrived:false,crouch:0,curl:0,hopT:0,sparkT:0,
      catWalkX:x,catWalkZ:z,catDrive:0,catStand:0,catStarting:false,catBank:0,catLookYaw:0,catLookPitch:0,
      procX:x,procZ:z,procYaw:yaw,procRise:0,procPhase:0,procBend:0 });
    if (k.catModel) GardenCatMotion.reset(k);
  }
  // Start the AI clock and random stream after asynchronous model loading.
  // Only the chapter updater consumes this stream, independent of weather and rendering.
  const random = Math.random;
  let state = seed;
  Math.random = () => ((state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296);
  for (let j = 1; j <= result.seconds*result.hz; j++) {
    GardenPlay._levelUpdaters[2](dt, 100 + j*dt, .25);
    for (const k of cats) {
      if (k.fade < 1 || k.state === 'hug') continue;
      const {x,z} = k.root.position, last = previous.get(k);
      const seated = !k.moving && k.catStand === 0 && k.state !== 'hop';
      if (k.moving) result.walkingFrames++;
      let sliding = false;
      if (last && k.state !== 'hop') {
        const step = Math.hypot(x-last.x, z-last.z);
        result.maxStep = Math.max(result.maxStep, step);
        if (step > .05) result.largeSteps++;
        // Count a continuous slide once, filtering sub-pixel numerical noise.
        sliding = seated && last.seated && step > .0002;
        if (sliding && !last.sliding) result.slides++;
      }
      previous.set(k, {x,z,seated,sliding});
      if (rim.some(r => Math.hypot(x-r[0], z-r[1]) < Math.max(r[2],r[4]))) result.rimSeconds += dt;
      if (Math.hypot(x-2.3, z+1.3) < 1.14 + .25) result.pondRockSeconds += dt;
      for (const other of cats) if (other !== k && other.fade === 1)
        result.minPair = Math.min(result.minPair, Math.hypot(k.x-other.x,k.z-other.z));
    }
  }
  Math.random = random;
  camera.position.copy(view);
  window.GardenCatActions?.reset();
  return result;
}

// The ball's two torus wraps have a common outer radius. Measure to the
// nearest point on the drawn paw triangles, not to a joint or the actor root.
function gapToYarn(k) {
  const point = new THREE.Vector3(), triangle = new THREE.Triangle(), ball = k.yarn.position;
  const inverse = k.root.parent.matrixWorld.clone().invert();
  const wrap = k.yarn.children[1].geometry.parameters;
  let gap = Infinity;
  for (const node of k.catPose.parts) {
    const a = node.geometry.attributes, ids = node.geometry.index.array, paw = [];
    const matrix = inverse.clone().multiply(node.matrixWorld);
    for (let i = 0; i < a.position.count; i++) {
      if (!node.skeleton.bones[a.skinIndex.getX(i)].name.startsWith('FrontPaw')) continue;
      const p = new THREE.Vector3().fromBufferAttribute(a.l2SeatPosition, i);
      GardenCatPose.seatPoint(k.catPose, p, a.catAnatomy, i);
      paw[i] = p.applyMatrix4(matrix);
    }
    for (let i = 0; i < ids.length; i += 3) {
      const a = paw[ids[i]], b = paw[ids[i+1]], c = paw[ids[i+2]];
      if (!a || !b || !c) continue;
      triangle.set(a,b,c).closestPointToPoint(ball, point);
      gap = Math.min(gap, point.distanceTo(ball) - wrap.radius - wrap.tube);
    }
  }
  return gap;
}

function actions(kinds) {
  let clock = 0;
  const dt = 1/60, tick = (step = dt) => GardenPlay.update(step, clock += step, .4);
  const cats = __kittens.list;
  function prepare(kind, phase, size) {
    const k = cats.find(a => a.kind.id === kind);
    for (const [i,a] of cats.entries()) {
      Object.assign(a, { state:'idle', timer:1000, y:0, yaw:0, moving:false, crouch:0, curl:0, fade:1,
        x:i%2 ? -3.6 : 3.6, z:-3 + .4*i, procRise:0, procPhase:0 });
      if (a.catModel) GardenCatMotion.reset(a);
    }
    Object.assign(k, { x:0, z:.8, tx:0, tz:2.9, phase, size, catWalkX:0, catWalkZ:.8, procX:0, procZ:.8, procYaw:0 });
    return k;
  }
  const rises = [], taps = [], curls = [];
  for (const kind of kinds) {
    for (const phase of [0, 1.2, 3.1]) {
      const k = prepare(kind, phase, 1.3);
      k.state = 'roam';
      tick(0); // Sample the seated endpoints before the first positive Walk step.
      const slip = {FrontPawL:0, FrontPawR:0};
      let prev = soles(k,false,true);
      for (let i = 0; i < 40 && k.catStand < 1; i++) {
        tick();
        const paws = soles(k,false,true);
        for (const name in slip) {
          const a = prev[name], b = paws[name];
          if (a.min < .008 && b.min < .008) slip[name] += Math.hypot(a.p[0]-b.p[0],a.p[2]-b.p[2]);
        }
        prev = paws;
      }
      if (k.catStand !== 1) throw Error(kind + ' failed to stand');
      rises.push({ kind, phase, ...slip });
    }

    for (const size of [1.2,1.3,1.4]) {
      const k = prepare(kind, 0, size), hit = new THREE.Vector3();
      tick(0);
      k.root.parent.updateWorldMatrix(true,true);
      GardenCatModels.hitPoint(k,hit);
      hit.y += 2;
      GardenPlay.onTap(new THREE.Raycaster(hit,new THREE.Vector3(0,-1,0)), null, 'net');
      if (!k.yarn || k.state !== 'lure') throw Error('Missed first tap on ' + kind);
      const ball = k.yarn;
      // A straight toss on open grass. The game owns the approach, roll and swats.
      ball.position.x = k.x; ball.position.z = k.z+1;
      for (let i = 0; i < 180 && k.state === 'lure'; i++) tick();
      if (k.state !== 'play') throw Error(kind + ' did not reach play');
      const row = {kind, size, airborne:0, pawHeight:0, gaps:[Infinity,Infinity], impulseGaps:[], coast:0, preTap:0};
      let speed = 0;
      for (let j = 0; j < 207; j++) {
        const angle = ball.rotation.x;
        tick();
        const paws = soles(k,false,true);
        const low = Math.min(paws.FrontPawL.min, paws.FrontPawR.min) + k.y;
        if (low > .004) row.airborne++;
        row.pawHeight = Math.max(row.pawHeight, paws.FrontPawL.min, paws.FrontPawR.min);
        const next = Math.abs(ball.rotation.x-angle)/dt;
        if (k.playT < .7) row.preTap = Math.max(row.preTap,next);
        if (k.playT > 3) row.coast = Math.max(row.coast,next);
        if (next > speed + 1) row.impulseGaps.push(gapToYarn(k));
        speed = next;
        if (k.playT > .71 && k.playT < 1.91) {
          if (k.catStand !== 0) throw Error('Expected a seated swat');
          const swat = k.playT < 1.3 ? 0 : 1;
          row.gaps[swat] = Math.min(row.gaps[swat], gapToYarn(k));
        }
      }
      row.distance = Math.hypot(k.x-ball.position.x, k.z-ball.position.z);
      taps.push(row);
      k.timer = 0; tick(); // Release the actual invitation before tapping the next cat.
    }
  }

  for (const kind of ['white','glow']) {
    const k = prepare(kind, 0, 1.3), p = new THREE.Vector3();
    const lows = [];
    k.state = 'sleep';
    for (let i = 0; i <= 100; i++) {
      k.curl = i/100;
      tick(0);
      k.root.updateWorldMatrix(true,true);
      const inv = k.root.parent.matrixWorld.clone().invert();
      let low = Infinity;
      k.inner.traverseVisible(m => {
        if (!m.isMesh) return;
        const a = m.geometry.attributes.position;
        for (let j = 0; j < a.count; j++) {
          p.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
          low = Math.min(low,p.y-.25);
        }
      });
      lows.push(low);
    }
    curls.push({kind, samples:lows.length, min:Math.min(...lows), max:Math.max(...lows)});
  }
  return { rises, taps, curls };
}

function sleep() {
  const cs = __l2Cutscene, cast = cs.stage().cast, lows = {glb:[], white:[], glow:[]};
  cs.pause();
  for (let i = 0; i < 40; i++) {
    const t = 50 + i/4;
    cs.seek(t);
    GardenPlay.update(0,t,.4);
    for (const [index,c] of cs.bounds().entries()) {
      if (c.visible && c.n > 0) lows[c.blender ? 'glb' : cast[index]].push(c.lo);
    }
  }
  return Object.entries(lows).map(([kind,values]) => ({
    kind, samples:values.length, min:Math.min(...values), max:Math.max(...values)
  }));
}

// PR2 batches RGBA quads outside the cat hierarchy. Inspect the drawn
// geometry directly, so this does not depend on a shadow debug API.
function shade(level) {
  const scene = __catTestScene, camera = __catTestCamera, renderer = __catTestRenderer;
  const cats = new Set(), blend = GardenCatPose.blend;
  const match = level === 6 ? /^snow-kitten-/ : /^spring-(orange|calico)$/;
  GardenCatPose.blend = function (pose, stand) {
    const k = pose.owner;
    if (level === 2 ? __kittens.list.includes(k) : match.test(k.root.name)) cats.add(k);
    return blend(pose,stand);
  };
  try {
    GardenPlay.update(1/60, __catTestClock()+1/60, .25);
  } finally { GardenCatPose.blend = blend; }
  const draw = () => {
    renderer.render(scene,camera);
    return renderer.info.render.calls;
  };
  const actual = draw(), batches = [], quads = [], old = [];
  scene.traverseVisible(m => {
    if (!m.isMesh || m.name === 'flora-contact') return;
    const {position,color} = m.geometry.attributes;
    if (level !== 2 && match.test(m.parent.name) && m.geometry.type === 'PlaneGeometry') old.push(m);
    if (color?.itemSize !== 4 || m.renderOrder !== -1) return;
    batches.push(m);
    const {index,drawRange} = m.geometry;
    const end = Math.min(index?.count ?? position.count, drawRange.start+drawRange.count);
    for (let i = drawRange.start; i+5 < end; i += 6) {
      const box = new THREE.Box3(), v = new THREE.Vector3();
      let alpha = 0;
      for (let j = i; j < i+6; j++) {
        const n = index ? index.getX(j) : j;
        box.expandByPoint(v.fromBufferAttribute(position,n));
        alpha = Math.max(alpha,color.getW(n));
      }
      if (alpha > 0) quads.push(box.getCenter(v).applyMatrix4(m.matrixWorld));
    }
  });
  if (!quads.length || !cats.size) throw Error('Missing L' + level + ' cat shadows or paw landmarks');
  const offsets = [];
  for (const k of cats) {
    if (k.y > .004) continue;
    const inverse = k.root.parent.matrixWorld.clone().invert();
    for (const [name,paw] of Object.entries(soles(k,false,true))) {
      if (!name.startsWith('Front') || paw.min > .004) continue;
      offsets.push(Math.min(...quads.map(q => {
        const p = q.clone().applyMatrix4(inverse);
        return Math.hypot(p.x-paw.p[0],p.z-paw.p[2]);
      })));
    }
  }
  // Replay the same view with the old L6/L7 planes to account for frustum
  // culling. Any accidentally retained planes count against the new budget.
  const legacy = [];
  for (const m of [...batches,...old]) m.visible = false;
  if (level !== 2) for (const k of cats) {
    const size = level === 6 ? .46 : 1.25;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size,size), new THREE.MeshBasicMaterial({transparent:true}));
    m.position.y = level === 6 ? .006 : .012;
    m.rotation.x = -Math.PI/2;
    k.root.add(m);
    legacy.push(m);
  }
  const baseline = draw();
  for (const m of legacy) { m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
  for (const m of [...batches,...old]) m.visible = true;
  return { level, paws:offsets.length, maxOffset:Math.max(...offsets), actual, baseline, delta:actual-baseline };
}

(async () => {
  const browser = await f.browser();
  const server = await f.server({spawnSequence:[...f.kinds,'white','glow','orange','calico']});
  const report = { shade:null };
  async function scene(query, inspect) {
    // L6 checks the completed lotus chapter even on a direct level URL.
    const progress = query.startsWith('level=6') ? { completed:[1,2,3], lamps:[true,true,true],
      chimes:{round:3}, lotus:{light:[3,3,3,3,3,3]}, snow:{lit:[],home:[]} } : undefined;
    const t = await f.fresh(browser, { mobile:false, randomSeed:seed, progress });
    const {page} = t;
    page.setDefaultTimeout(60000);
    try {
      await page.addInitScript({content:'window.soles = ' + measure.toString() + '; window.gapToYarn = ' + gapToYarn.toString()});
      const url = server.url + '?' + query + '&mute=1&fur=low';
      if (query.startsWith('cutscene')) await page.goto(url);
      else await f.start(t,url);
      await inspect(page);
      assert.deepEqual(t.errors, []);
      assert.deepEqual(t.external, []);
    } finally { await t.context.close(); }
  }

  try {
    await scene('level=2', async page => {
      await page.waitForFunction(() => window.GardenCatMotion && __kittens.list.length === 8 &&
        __kittens.list.filter(k => k.catPose).length === 6);
      report.meadow = await page.evaluate(simulate,seed);
      if (await page.evaluate(() => !!window.GardenCatShade)) report.shade = [await page.evaluate(shade,2)];
      Object.assign(report,await page.evaluate(actions,f.kinds));
    });
    await scene('cutscene=1', async page => {
      await page.waitForFunction(() => window.__l2Cutscene?.stage().blender === 5);
      report.sleep = await page.evaluate(sleep);
    });
    if (report.shade) for (const level of [6,7]) {
      await scene('level=' + level + '&l6cutscene=0&holo=0', async page => {
        await page.waitForFunction(l => l === 6 ? window.SnowChapter?.debug().kittens.filter(k => k.model).length === 4
          : window.SpringChapter?.debug().blender === 2, level);
        report.shade.push(await page.evaluate(shade,level));
      });
    }
    console.log(JSON.stringify(report, (key,value) => typeof value === 'number' ? +value.toFixed(8) : value, 2));
    const m = report.meadow;
    assert(m.walkingFrames > 0 && m.slides <= 6 && m.largeSteps <= 20, 'meadow motion');
    assert(m.minPair >= .55, 'minimum cat separation ' + m.minPair);
    assert.equal(m.rimSeconds,0,'cat centre inside a rim boulder');
    assert.equal(m.pondRockSeconds,0,'cat inside the pond rocks');
    for (const r of report.rises)
      assert(Math.max(r.FrontPawL,r.FrontPawR) <= .045, 'planted paw slid on rising ' + JSON.stringify(r));
    for (const t of report.taps) {
      const id = t.kind + ' at size ' + t.size;
      assert(t.airborne === 0 && t.pawHeight > .1, 'grounded swat ' + id);
      assert(Math.abs(t.distance-.51) < 1e-6 && Math.max(...t.gaps) <= .015, 'both swats contact yarn ' + id);
      assert(t.impulseGaps.length === 2 && Math.max(...t.impulseGaps) <= .015 &&
        t.preTap < 1e-6 && t.coast < .001, 'two contact impulses and decay ' + id);
    }
    for (const s of report.sleep)
      assert.equal(s.samples, s.kind === 'glb' ? 5*40 : 40, 'sleeping cast coverage ' + s.kind);
    for (const s of [...report.sleep,...report.curls])
      assert(s.min >= -.003 && s.max <= .004, 'sleep clearance ' + JSON.stringify(s));
    for (const s of report.shade || []) {
      assert(s.paws > 0 && s.maxOffset <= .015, 'shadow offset in L' + s.level);
      assert(s.delta <= (s.level === 2 ? 1 : 0), 'shadow draw budget in L' + s.level);
    }
  } finally { await browser.close(); await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
