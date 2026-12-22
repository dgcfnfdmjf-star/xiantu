'use strict';

// Use the shipped chapter, poses, ray tests and save session. Only the
// clock, spawn order and incoming AI rolls are controlled by this fixture.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');

function curves() {
  const A = GardenCatActions;
  const check = (ok, what) => { if (!ok) throw Error(what); };
  const durations = {A1:1.9, A2:2.1, A3:3.2, A4:2, A5:1, A6:5.5, A7:.6};
  let samples = 0;
  for (const [kind, duration] of Object.entries(durations)) for (const side of [-1,1]) {
    const at = (u, reduced = false) => A.evalAction(kind, 7, duration, side, 2.7, 7+duration*u, {reduced});
    const frames = Array.from({length:201}, (_,i) => at(i/200));
    check(frames.some(g => Object.values(g).some(v => Math.abs(v) > .1)), kind + ' did not move');
    for (let i = 200; i >= 0; i--) {
      const g = at(i/200), small = at(i/200, true);
      check(JSON.stringify(g) === JSON.stringify(frames[i]), kind + ' seek changed pose');
      for (const [key,v] of Object.entries(g)) {
        check(Number.isFinite(v) && Math.abs(small[key] - (kind === 'A7' ? 0 : .3*v)) < 1e-10, kind + '/' + key);
        if (i === 0 || i === 200) check(Math.abs(v) < 1e-10, kind + ' endpoint ' + key);
      }
      check(!(g.left && g.right), kind + ' lifted both paws');
      samples++;
    }
    if (kind === 'A1') check(Math.abs(at(.09)[side < 0 ? 'earL' : 'earR']) > .3 &&
      at(.09).yaw === 0 && Math.abs(at(.4).yaw) > .2 && at(.65).lid > .9, 'ear, gaze, blink order');
    if (kind === 'A2') check(at(.5).stretch > .95 && at(.5).lid > .95 && at(.6).tailTip > .5, 'stretch');
    if (kind === 'A3') check(at(.40).pitch > at(.54).pitch + .2 && at(.67).pitch > at(.54).pitch + .2, 'two dips');
    if (kind === 'A4') {
      const beats = [];
      for (let i = 0; i <= 4000; i++) {
        const {left, right} = at(i/4000);
        check(left === 0 || right === 0, 'knead support at ' + i);
        const foot = left ? -1 : right ? 1 : 0;
        if (foot && beats.at(-1) !== foot) beats.push(foot);
      }
      check(beats.length === 4 && beats[0] === side, 'alternating knead ' + beats);
    }
    if (kind === 'A5') check(at(.5).lid > .9 && Math.abs(at(.5).roll) > .2, 'cheek rub');
    if (kind === 'A6') check(at(.5).pitch > .3 && frames.some(g => Math.abs(g.breath) > 1), 'nap breathing');
  }
  return samples;
}

function scheduling() {
  const A = GardenCatActions, check = (ok, what) => { if (!ok) throw Error(what); };
  const preferences = {orange:['A2','A4','A6'], calico:['A3','A1','sniff'],
    black:['A1','A5','nose-boop'], tabby:['pounce','A7','ball-tap']};
  const kinds = ['A1','A2','A3','A4','A5','A6','A7'], ratios = {};
  const actor = id => ({kind:{id}, state:'hide', arrived:true, timer:7, phase:2.78});
  for (const [coat, preferred] of Object.entries(preferences)) {
    const k = actor(coat), counts = Object.fromEntries(kinds.map(id => [id,0]));
    let alternating = 0;
    for (const id of [...kinds,'sniff','nose-boop','pounce','ball-tap'])
      check(A.weight(coat,id) === (preferred.includes(id) ? 2 : 1), coat + ' weight ' + id);
    // Check the actual picker too, with all seven clips eligible and no history.
    for (let i = 0; i < 7000; i++) {
      A.reset();
      counts[A.schedule(k,i+.125).kind]++;
      if (A.alternateTaps(k,i+.125)) alternating++;
    }
    const mean = list => list.reduce((n,id) => n+counts[id],0) / list.length;
    ratios[coat] = mean(kinds.filter(id => preferred.includes(id))) / mean(kinds.filter(id => !preferred.includes(id)));
    check(Math.abs(ratios[coat]-2) < .2, coat + ' selection ratio ' + ratios[coat]);
    check(Math.abs(alternating/(7000-alternating) - (coat === 'tabby' ? 2 : 1)) < .15, coat + ' ball taps');
  }
  A.reset();
  const k = actor('orange'), other = actor('tabby');
  k.state = 'idle';
  check(!A.schedule(k,0,'A3') && !A.schedule(k,0,'A6'), 'long action in idle');
  k.state = 'hide'; k.timer = 3.99;
  check(!A.schedule(k,0,'A6'), 'short nap');
  k.timer = 3.19;
  check(!A.schedule(k,0,'A3'), 'short groom');
  k.timer = 4;
  const nap = A.schedule(k,0,'A6');
  check(nap.duration === 4 && !A.schedule(other,4,'A4'), 'wake reservation');
  A.reset();
  k.state = 'idle';
  let last, min = Infinity, max = 0;
  for (let i = 0; i < 160; i++) {
    const t = i*15, a = A.schedule(k,t);
    check(a && a.kind !== last && a.duration <= k.timer, 'repeat, overlap or window overrun');
    const cd = a.nextAt-t;
    check(cd >= 8 && cd <= 14 && !A.schedule(k,a.nextAt-.001), 'cooldown ' + cd);
    check(!A.schedule(k,a.nextAt,a.kind), 'explicit repeated action');
    check(!A.schedule(other,t+.05), 'second simultaneous cat');
    min = Math.min(min,cd); max = Math.max(max,cd); last = a.kind;
  }
  check(min < 8.5 && max > 13.5, 'cooldown variation');
  A.reset();
  k.catStand = 1;
  const knead = A.schedule(k,0,'A4');
  check(knead.startTime >= .49 && !A.sample(k,.4), 'wait for Walk support');
  const resident = {};
  A.pet(resident,.8,true);
  for (let t = .8; t < 1.3; t += .001)
    check(!(A.sample(k,t) && A.sample(resident,t)), 'pet overlapped the outgoing action');
  check(!A.sample(k,.95) && A.sample(resident,.95), 'handoff to resident');
  A.reset();
  return {ratios,min,max};
}

async function exercise(reduced) {
  Object.defineProperty(document, 'hidden', {configurable:true, value:true});
  document.dispatchEvent(new Event('visibilitychange'));
  const A = GardenCatActions, cats = __kittens.list, resident = GardenPlay._ambientCat;
  const check = (ok, what) => { if (!ok) throw Error(what); };
  const k = cats.find(c => c.kind.id === 'orange'), canvas = __catTestRenderer.domElement;
  const strength = reduced ? .3 : 1;
  check(GardenCatMotion.strength === strength, 'media setting');
  let now = 2;
  function tick(dt = 0) { GardenPlay.update(dt, now += dt, .4); }
  function park() {
    A.reset();
    cats.forEach((cat,i) => {
      const x = cat === k ? 0 : i%2 ? -3.6 : 3.6, z = cat === k ? .8 : -3+.4*i;
      Object.assign(cat, {x,z,tx:x,tz:z,catWalkX:x,catWalkZ:z,procX:x,procZ:z,procRise:0,
        state:'idle', timer:1000, yaw:0, y:0, crouch:0, curl:0, fade:1, moving:false, arrived:false, sparkT:1000});
      if (cat.catModel) GardenCatMotion.reset(cat);
    });
    tick();
  }
  function pointer(type, p) {
    canvas.dispatchEvent(new PointerEvent(type, {pointerId:17, clientX:p.x, clientY:p.y, bubbles:true}));
  }
  function pet(cat) {
    cat.root.parent.updateWorldMatrix(true,true);
    const p = cat === resident ? GardenPlay.debug.screen('cat') : __kittens.screenOf(cat);
    pointer('pointerdown',p); pointer('pointerup',p);
  }
  function live() { return [...cats,resident].filter(cat => A.sample(cat,now)); }
  function one(kind) {
    const active = live();
    check(active.length === 1 && A.actionOf(active[0]).kind === kind, 'expected one ' + kind);
    return active[0];
  }
  park();
  GardenPlay.debug.weather('clear');
  for (let i = 0; i < 60; i++) tick(1/60);
  check(cats.every(c => !A.actionOf(c)), 'direct idle should never schedule');

  // Exercise the actual chooseNext thresholds, including both boundaries.
  function choose(roll) {
    park();
    const random = Math.random;
    let draws = 0;
    k.timer = 0;
    try {
      Math.random = () => ++draws === 1 ? roll : .53;
      GardenPlay._levelUpdaters[2](0,now,.4);
    } finally { Math.random = random; }
    return {state:k.state, draws, kind:A.actionOf(k)?.kind};
  }
  check(choose(.519999).draws === 2, 'old idle draw count');
  const rolls = Array.from({length:14}, (_,i) => (52.5+i)/100);
  check(rolls.map(choose).filter(r => r.state === 'hop').length === (reduced ? 0 : 6), 'G11 hop share');
  for (const roll of [.52,.579999,.58,.659999]) {
    const r = choose(roll), hop = !reduced && roll < .58;
    check(r.draws === 3 && r.state === (hop ? 'hop' : 'idle') && !!r.kind !== hop, 'G11 ' + JSON.stringify(r));
  }
  check(choose(.66).state === 'roam', 'upper end of converted hop share');

  // Measure the applied pose against the same time without the overlay.
  // A source-only curve test cannot detect an unplugged leg, ear or eyelid.
  const peaks = {A1:.09,A2:.5,A3:.4,A4:.15,A5:.5,A6:.5,A7:.30};
  const changes = {};
  for (const cat of [k,...cats.filter(c => ['white','glow'].includes(c.kind.id))]) {
    const rig = !!cat.catPose;
    const read = () => rig ? {
      ear:cat.catPose.uEars.value.x, leg:cat.catPose.uPaws.value.x,
      head:cat.catPose.seatHead.quaternion.toArray(), chest:cat.catPose.uTorso.value.x
    } : {
      ear:cat.ears[0].rotation.z, leg:-cat.legs[0].rotation.x,
      head:cat.head.quaternion.toArray(), chest:cat.body.position.y
    };
    for (const [kind,u] of Object.entries(peaks)) {
      park();
      Object.assign(cat,{state:'hide',arrived:true,timer:5});
      const a = A.schedule(cat,now,kind,-1);
      if (kind === 'A7' && reduced) { check(!a, 'shake in reduced motion'); continue; }
      check(a && a.kind === kind, 'schedule ' + kind);
      now += u*a.duration;
      tick();
      const posed = read();
      A.reset(); tick();
      const base = read(), diff = kind === 'A1' ? Math.abs(posed.ear-base.ear) :
        kind === 'A3' || kind === 'A4' ? posed.leg-base.leg :
        kind === 'A2' ? Math.abs(posed.chest-base.chest) :
        Math.hypot(...posed.head.map((v,i) => v-base.head[i]));
      check(diff > .01*strength, cat.kind.id + ' missing pose ' + kind);
      if (kind === 'A1') check(Math.abs(diff - .39*strength) < 1e-8, 'ear amplitude');
      if (kind === 'A4') check(Math.abs(diff - (rig ? .38 : .475)*strength) < 1e-8, 'paw amplitude');
      changes[cat.kind.id + '/' + kind] = diff;
    }
    park();
    const knead = A.schedule(cat,now,'A4',-1);
    for (let i = 0; i <= 480; i++) {
      now = knead.startTime+i/240;
      GardenPlay._levelUpdaters[2](0,now,.4);
      const [l,r] = rig ? cat.catPose.uPaws.value.toArray() : cat.legs.map(leg => -leg.rotation.x);
      check(l === 0 || r === 0, cat.kind.id + ' lifted both rendered paws at ' + i);
    }
  }
  park();
  GardenPlay.debug.weather('rain');
  if (reduced) {
    check(!live().length, 'rain shake in reduced motion');
    return {changes};
  }
  one('A7');
  GardenPlay.debug.weather('clear');
  park();
  check(__garden.plantRandom(), 'plant failed');
  one('A1');
  A.reset(); __garden.lantern(); one('A1');

  // Enter a real hide window. Only the arrival edge schedules the nap,
  // then chooseNext must deliver the entire wake stretch before departure.
  park();
  for (let i = 0; i < 100; i++) {
    A.reset();
    Object.assign(k,{state:'hide',arrived:false,timer:4.25,tx:k.x,tz:k.z,phase:i/10});
    tick();
    if (A.actionOf(k)?.kind === 'A6') break;
  }
  one('A6');
  const nap = A.actionOf(k);
  check(nap.duration === 4.25, 'nap window');
  for (let i = 0; i < 256; i++) tick(1/60);
  check(one('A2') === k && k.state === 'idle' && k.timer > 2, 'wake stretch');
  for (let i = 0; i < 60; i++) tick(1/60);
  check(k.catPose.uTorso.value.x > .03, 'wake pose');

  // The actual resident hit proxy must start a complete, sustained stretch.
  park(); resident.awake = resident.k = 0; tick();
  const before = GardenSaves.read('healingGarden.v3')?.catPets || 0;
  pet(resident);
  check(one('A2') === resident && A.actionOf(resident).duration === 2.1, 'resident tap');
  const chest = [];
  for (let i = 1; i <= 127; i++) {
    tick(1/60);
    chest.push(resident.catPose.uTorso.value.x);
    if (i === 60) check(resident.catPose.blink.value.x > .9 && resident.catPose.uPaws.value.w > .07, 'eyes and tail');
  }
  check(chest[29] > .015 && chest[59] > .035 && chest[99] > .015 && chest[121] > 0 &&
    chest[126] === 0 && !A.sample(resident,now), 'stretch did not run for 2.1s');
  pet(resident); one('A4');
  for (let i = 0; i < 18; i++) tick(1/60);
  const paws = resident.catPose.uPaws.value;
  check(Math.max(paws.x,paws.y) > .3 && !Math.min(paws.x,paws.y), 'resident knead');
  pet(resident);
  check(A.actionOf(resident).kind === 'A5', 'repeat pet');
  for (let i = 0; i < 37; i++) tick(1/60);
  check(resident.catPose.blink.value.x > .9 && !paws.x && !paws.y, 'resident rub');
  check(GardenSaves.read('healingGarden.v3').catPets === before+3, 'pet count');

  // A drag retracts the paw without a tap. Then interrupt a groom by
  // inviting the kitten, wait for the yarn to land, and hug it exactly once.
  park();
  A.schedule(k,now,'A4',-1); tick(.3);
  k.root.parent.updateWorldMatrix(true,true);
  const p = __kittens.screenOf(k);
  pointer('pointerdown',p);
  pointer('pointermove',{x:p.x+30,y:p.y});
  pointer('pointerup',{x:p.x+30,y:p.y});
  check(A.actionOf(k).cut === now && k.state === 'idle', 'drag interruption');
  tick(.15);
  check(!A.sample(k,now) && k.catPose.uPaws.value.x === 0 && !k.yarn, 'drag release');
  park();
  Object.assign(k,{state:'hide',arrived:true,timer:5});
  A.schedule(k,now,'A3',-1); tick(1.3);
  const lift = k.catPose.uPaws.value.x;
  check(lift > 1, 'groom not raised');
  pet(k);
  check(k.state === 'lure' && A.actionOf(k).cut === now && __kittens.state().total === 0, 'invite');
  tick(.06);
  check(Math.abs(k.catPose.uPaws.value.x/lift - .5) < .02, 'smooth release');
  tick(.09);
  check(!A.sample(k,now) && !k.catPose.uPaws.value.x && !live().length, 'late release');
  for (let i = 0; i < 25; i++) tick(1/60);
  check(one('A1') !== k && k.yarn.age >= .55, 'yarn landing observer');
  pet(k);
  check(k.state === 'hug' && !k.yarn, 'hug');
  await new Promise(resolve => GardenSaves.afterWrite(resolve));
  const save = JSON.parse(localStorage.getItem('healingGarden.kittens.v1'));
  check(save.total === k.kind.value && save.caught.orange === 1 && save.companions.orange === 1, 'reward or count');
  check(Object.keys(save).sort().join() === 'caught,companions,ended,level,total' &&
    localStorage.getItem('xiantu_save') === 'CAT_TEST_UNRELATED_SAVE', 'save isolation');
  return {changes, reward:save.total, residentPeak:Math.max(...chest)};
}

(async () => {
  const source = f.fs.readFileSync(f.path.join(__dirname,'../src/cat-actions.js'),'utf8');
  assert.doesNotMatch(source, /Math\s*\.\s*random\s*\(/);
  assert(f.fs.readFileSync(f.path.join(f.site,'chunks/cats-runtime.js'),'utf8').includes(source), 'rebuild cats-runtime');
  const server = await f.server({spawnSequence:[...f.kinds,'white','glow','black','tabby']});
  const browser = await f.browser();
  try {
    for (const reduced of [false,true]) {
      const test = await f.fresh(browser,{mobile:false,randomSeed:638471});
      try {
        const {page} = test;
        page.setDefaultTimeout(60000);
        await page.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'});
        await f.start(test,server.url+'?level=2&mute=1&fur=low');
        await page.waitForFunction(() => window.GardenCatActions && GardenPlay._ambientCat?.catPose &&
          __kittens.list.length === 8 && __kittens.list.filter(c => c.catPose).length === 6);
        if (!reduced) {
          assert.equal(await page.evaluate(curves), 7*2*201);
          console.log(await page.evaluate(scheduling));
        }
        console.log({reduced,...await page.evaluate(exercise,reduced)});
        assert.deepEqual(test.errors, []);
        assert.deepEqual(test.external, []);
      } finally { await test.context.close(); }
    }
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
