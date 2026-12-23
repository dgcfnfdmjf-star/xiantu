'use strict';

// Use the shipped chapter, poses, ray tests and save session. Only the
// clock, spawn order and incoming AI rolls are controlled by this fixture.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const { measure } = require('./cat-gait-browser.cjs');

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

function standingCurves() {
  const A = GardenCatActions, check = (ok, what) => { if (!ok) throw Error(what); };
  const kinds = ['B1','B2','B3','B4','B5','B6'];
  for (const kind of kinds) for (const side of [-1,1]) {
    const cue = Object.freeze({kind,side,seed:.53,startTime:3,duration:2});
    const at = i => A.evalAction(kind,3,2,side,.53,3+i/100);
    const frames = Array.from({length:201}, (_,i) => at(i));
    check(frames.some(g => Object.values(g).some(v => Math.abs(v) > .1)), kind+' empty');
    for (let i=200; i>=0; i--) {
      const g = at(i), soft = A.evalAction(kind,3,2,side,.53,3+i/100,{reduced:true});
      check(JSON.stringify(g) === JSON.stringify(frames[i]), kind+' changed on rewind');
      if (i<200) check(JSON.stringify(A.sampleAt(cue,3+i/100)) === JSON.stringify(g), kind+' timeline');
      for (const [key,val] of Object.entries(g)) {
        const expected = kind === 'B2' || kind === 'B3' ? 0 : .3*val;
        check(Number.isFinite(val) && Math.abs(soft[key]-expected)<1e-9, kind+' reduced '+key);
        if (!i || i===200) check(Math.abs(val)<1e-9, kind+' endpoint '+key);
      }
      check(!(g.left && g.right),kind+' double lift');
    }
    if (kind==='B2') {
      const onset = ['roll','neck','chest','spine','pelvis','tailTip'].map(key=>frames.findIndex(g=>Math.abs(g[key])>.001));
      check(onset.every((v,i)=>v>=0 && (!i || v>onset[i-1])), 'shake wave '+onset);
    }
  }
  for (const [coat,id] of [['tabby','B3'],['calico','B4'],['black','B5']])
    check(A.weight(coat,id)===2*A.weight('orange',id), coat+' '+id+' weight');
  const actor = {kind:{id:'tabby'},state:'idle',timer:2,phase:.38,fade:0};
  let tabby=0, ordinary=0;
  for (let i=0;i<2000;i++) for (const id of ['tabby','orange']) {
    A.reset(); actor.kind.id=id;
    if (A.idleHopShare(actor,i+.15,1).kind==='B3') id==='tabby' ? tabby++ : ordinary++;
  }
  check(Math.abs(tabby/ordinary-2)<.15, 'pounce preference '+tabby+'/'+ordinary);
  const timeline = [{kind:'A1',startTime:0,side:-1},{kind:'B1',startTime:2,side:1,startled:false}];
  const first=A.sampleAt(timeline,.22);
  check(!A.sampleAt(timeline,1.8) && A.sampleAt(timeline,2.4).fold===0 &&
    JSON.stringify(first)===JSON.stringify(A.sampleAt(timeline,.22)),'chapter timeline seek');
  A.reset();
  return {samples:kinds.length*2*201,tabby,ordinary};
}

// Compare the same skinned triangles with and without the ear uniforms.
// No camera motion, head motion or change in animation time between masks.
function earPixels() {
  const T=THREE, r=__catTestRenderer, scene=GardenClip.world.scene, size=224;
  const k=__kittens.list.find(c=>c.kind.id==='orange');
  const target=new T.WebGLRenderTarget(size,size), previous=r.getRenderTarget();
  const clear=r.getClearColor(new T.Color()), alpha=r.getClearAlpha(), bg=scene.background;
  const camera=new T.OrthographicCamera(-.32,.32,.32,-.32,.1,5);
  const check=(ok,what)=>{if(!ok) throw Error(what);};
  const pose=k.catPose;
  function mask(mesh) {
    const pixels=new Uint8Array(4*size*size), layers=mesh.layers.mask;
    try {
      mesh.layers.enable(31);
      r.clear(); r.render(scene,camera);
      r.readRenderTargetPixels(target,0,0,size,size,pixels);
    } finally { mesh.layers.mask=layers; }
    return pixels;
  }
  try {
    GardenCatFur.setTier('mid',{persist:false});
    k.fade=1; k.root.scale.setScalar(1.3);
    k.catAction={kind:'B1',side:-1,startTime:0,duration:1,startled:true};
    GardenCatMotion.seek(k,.39,1,.27,1);
    const base=pose.parts[0], shell=pose.shellFur.mesh;
    check(shell.skeleton===base.skeleton && pose.uEarFold.value>.6,'missing standing ear pose');
    base.updateWorldMatrix(true,true);
    camera.position.set(0,.67,2); camera.lookAt(0,.67,0); camera.updateMatrix();
    camera.matrix.premultiply(base.matrixWorld); camera.matrixAutoUpdate=false; camera.layers.set(31);
    scene.background=null; r.setClearColor(0,0); r.setRenderTarget(target);
    const turn=pose.uEars.value.clone(), fold=pose.uEarFold.value;
    return [base,shell].map(mesh=>{
      const bent=mask(mesh);
      pose.uEars.value.set(0,0); pose.uEarFold.value=0;
      const straight=mask(mesh);
      pose.uEars.value.copy(turn); pose.uEarFold.value=fold;
      let changed=0;
      for(let i=3;i<bent.length;i+=4) if(Math.abs(bent[i]-straight[i])>127) changed++;
      check(changed>15,mesh.name+' stationary ear silhouette '+changed);
      return changed;
    });
  } finally {
    delete k.catAction;
    r.setRenderTarget(previous); r.setClearColor(clear,alpha); scene.background=bg;
    target.dispose(); GardenCatFur.setTier('low',{persist:false});
    GardenCatMotion.reset(k);
  }
}

function standingActions(reduced) {
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
  const A=GardenCatActions, M=GardenCatMotion, cats=__kittens.list;
  const k=cats.find(c=>c.kind.id==='orange'), other=cats.find(c=>c.kind.id==='black');
  const check=(ok,what)=>{if(!ok) throw Error(what);};
  const stats={}, strength=reduced ? .3 : 1;
  let now=50;
  const tick=(dt=0)=>GardenPlay.update(dt,now+=dt,.4);
  function park() {
    A.reset();
    cats.forEach((c,i)=>{
      const x=c===k ? 0 : i%2 ? -3.6 : 3.6, z=c===k ? .8 : -3+.4*i;
      Object.assign(c,{x,z,tx:x,tz:z,y:0,yaw:0,moving:false,state:'idle',timer:100,fade:1,
        crouch:0,curl:0,catWalkX:x,catWalkZ:z,procX:x,procZ:z,procRise:0,sparkT:1000});
      if(c.catModel) M.reset(c);
    });
    tick();
  }
  function snapshot(c) {
    const p=c.catPose;
    return [...Object.values(p.bones).flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray(),...b.scale.toArray()]),
      ...p.uEars.value.toArray(),p.uEarFold.value];
  }
  const delta=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
  const paws=c=>window.actionSoles(c,false,true);
  park();
  for (const c of cats.filter(c=>c.catModel).slice(0,4)) {
    const seek=(t,w=1,phase=.25)=>{M.seek(c,t,w,phase,strength);return snapshot(c);};
    const rest=seek(0,0), walk=seek(4,1,.33), base=seek(1.41);
    const supports=paws(c);
    const b=c.catPose.bones, trunk=['Spine','Chest','Pelvis','Neck','Head','TailTip'];
    const plain=trunk.map(name=>[...b[name].quaternion.toArray(),...b[name].position.toArray()]);
    c.catAction=Object.freeze({kind:reduced?'B1':'B2',startTime:1,duration:1,side:-1,seed:.42});
    const active=seek(1.41);
    check(delta(active,base)>.02,'no standing action on '+c.kind.id);
    check(JSON.stringify(paws(c))===JSON.stringify(supports),'ear or shake displaced a paw '+c.kind.id);
    if (!reduced) trunk.forEach((name,i)=>{
      const bone=b[name];
      check(delta([...bone.quaternion.toArray(),...bone.position.toArray()],plain[i])>.001,'missing shake '+name);
    });
    for(let i=0;i<600;i++) seek(1.41);
    check(delta(snapshot(c),active)<1e-6,'paused drift '+c.kind.id);
    for(let i=0;i<600;i++) seek(1+i/600,i%12?1:.45,(i/95)%1);
    const error=Math.max(delta(seek(4,1,.33),walk),delta(seek(0,0),rest),delta(seek(1.41),active));
    check(error<1e-6,'clip/seat rewind drift '+error);
    stats[c.kind.id]=error;
    delete c.catAction;
    M.reset(c);
  }

  // A landing turns a walking observer's near ear before pinning both.
  park();
  k.state='roam'; k.tz=3;
  for(let i=0;i<30;i++) tick(1/60);
  check(k.catStand===1 && k.moving,'not walking');
  __garden.lantern();
  check(A.actionOf(k)?.kind==='B1' && !A.actionOf(k).startled, 'standing lantern cue');
  A.reset();
  A.cue('A1',now,k.x-1,k.z,true);
  const ears=A.actionOf(k);
  check(ears?.kind==='B1' && ears.side===-1,'standing landing observer');
  tick(.1);
  const idleEar=GardenCatPose.sample(now,k.phase).earL;
  check(k.catPose.uEars.value.x > (idleEar+.4)*strength,'near ear turn');
  for(let i=0;i<22;i++)tick(1/60);
  check(k.catPose.uEarFold.value>.6*strength,'airplane ears');
  A.interrupt(k,now); tick(.06);
  check(Math.abs(k.catPose.uEarFold.value-.36*strength)<1e-7,'ear retraction');
  tick(.07); check(!A.sample(k,now) && !k.catPose.uEarFold.value,'ear release');
  A.reset(); GardenPlay.debug.weather('clear'); GardenPlay.debug.weather('rain');
  if(reduced) check(!A.actionOf(k),'standing rain in reduced mode');
  else {
    check(A.actionOf(k)?.kind==='B2','standing rain');
    tick(.33);
    check(Math.abs(k.catPose.bones.Spine.quaternion.z)>.01,'rain spine');
  }
  GardenPlay.debug.weather('clear');

  // Hold phase still while changing only the drive. The pads and mixer
  // must retain their exact original samples through a change of carriage.
  A.reset(); k.moving=true; k.catDrive=.55;
  M.seek(k,10,1,.37,strength);
  const pose=k.catPose, head=pose.head.position.clone(), tip=pose.tailTip.position.clone();
  const chest=pose.bones.Chest.quaternion.clone(), feet=paws(k), time=k.catWalkAction.time;
  k.catDrive=1.1; M.seek(k,10,1,.37,strength);
  check(pose.head.position.y<head.y-.01*strength && pose.head.position.z>head.z+.01*strength &&
    pose.tailTip.position.y>tip.y && pose.bones.Chest.quaternion.angleTo(chest)>.03*strength,'trot posture');
  check(k.catWalkAction.time===time && JSON.stringify(paws(k))===JSON.stringify(feet),'trot altered walk');
  park();
  check(!A.schedule(k,now,'B4'), 'sniff without a decorative blossom');
  if(reduced) {
    check(!A.schedule(k,now,'B3'),'reduced pounce');
    Object.assign(k,{x:-.35,z:3.28,yaw:-2.14,size:1.3});
    const flower=A.schedule(k,now,'B4');
    tick(.38*flower.duration);
    check(Math.abs(k.catStand-.3)<1e-6,'reduced rise');
    park();
    return stats;
  }

  const start=now, pounce=A.schedule(k,start,'B3',1);
  check(pounce && k.state==='idle','pounce reservation');
  let peak=0, minHip=0, maxHip=0;
  for(let i=0;i<=90;i++) {
    now=start+i/60; tick();
    peak=Math.max(peak,k.root.position.y-.25);
    const hip=pose.bones.Pelvis.position.x;
    minHip=Math.min(minHip,hip); maxHip=Math.max(maxHip,hip);
    if(i===0 || i===90 || i===30 || i===68) {
      const feet=paws(k);
      check(Math.abs(k.root.position.y-.25)<1e-7 && Math.min(feet.FrontPawL.min,feet.FrontPawR.min)<.004,'pounce support '+i);
      if(i===30 || i===68) check(Object.values(feet).every(p=>Math.abs(p.min)<.004),'four planted paws '+i);
    }
  }
  check(maxHip-minHip>.045 && peak>.07 && peak<.15,'low pounce '+peak);
  Object.assign(k,{state:'hop',hopT:0,tx:k.x,tz:k.z+.45});
  let jump=0;
  for(let i=0;i<36;i++){tick(1/60); jump=Math.max(jump,k.y);}
  check(jump>.15 && jump>peak && k.y===0,'normal jump '+jump);
  Object.assign(stats,{jump,peak});

  park();
  // Plant in clear grass away from both test corridors. The first two
  // draws are the existing angle and squared radius of plantRandom().
  const random=Math.random, placement=[0,.64];
  try {
    Math.random=()=>placement.length ? placement.shift() : random();
    check(__garden.plantRandom(),'plant before sniff');
  } finally { Math.random=random; }
  A.reset();
  const planted=GardenClip.world.flowers.at(-1).root.position;
  Object.assign(k,{x:planted.x,z:planted.z-.6,yaw:0});
  check(!A.schedule(k,now,'B4'),'player flower mistaken for decoration');
  Object.assign(k,{x:-.35,z:3.28,yaw:-2.14,size:1.3});
  const flower=A.schedule(k,now,'B4');
  check(flower && __kittens.blossoms.some(p=>p.bush===flower.target.bush),'missing real decorative target');
  const roots=GardenClip.world.flowers.map(f=>f.root.position.clone());
  tick(.38*flower.duration);
  check(k.catStand===1 && pose.head.position.y<.51 && pose.head.rotation.x>.4,'sniff');
  tick(.29*flower.duration);
  const swat=paws(k);
  check(Math.max(swat.FrontPawL.min,swat.FrontPawR.min)>.08 &&
    Math.min(swat.FrontPawL.min,swat.FrontPawR.min)<.004 && Math.abs(flower.target.bush.rotation.z)>.01,'petal bat');
  const pad=pose.bones[flower.side<0?'FrontPawL':'FrontPawR'].position;
  check(Math.hypot(pad.x,pad.y-flower.target.y,pad.z-flower.target.z)<.11,'missed petal');
  tick(.34*flower.duration);
  check(!flower.target.bush.rotation.z && roots.every((p,i)=>p.equals(GardenClip.world.flowers[i].root.position)),'flower moved');

  // Use the fur's exported nose tip, not the head joint or a model origin.
  function nose(c) {
    c.root.updateWorldMatrix(true,true);
    const mesh=c.catPose.parts[0], attr=mesh.geometry.attributes.position;
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const [start,n]=mesh.userData.features.Nose;
    let index=start;
    for(let i=start+1;i<start+n;i++) if(attr.getZ(i)>attr.getZ(index)) index=i;
    return __catTestSkinVertex(mesh,index,new THREE.Vector3().fromBufferAttribute(attr,index)).applyMatrix4(mesh.matrixWorld);
  }
  park();
  // These phases leave both individual cooldowns over by 19.4 seconds.
  now=116; k.phase=other.phase=0;
  Object.assign(other,{x:0,z:2.08,yaw:Math.PI-.1,size:1.28});
  other.state='roam';
  check(!A.schedule(k,now,'B5',1,{partner:other}),'moving partner');
  other.state='idle';
  const pair=A.interact(k,now);
  check(pair?.kind==='B5' && pair.partner===other && A.actionOf(other)===pair &&
    !A.schedule(cats[1],now,'A1'),'pair reservation on arrival');
  const origins=[k,other].map(c=>[c.x,c.z]);
  let maxStep=0, gap=Infinity;
  for(let i=0;i<110;i++) {
    tick(1/60);
    for(const [j,c] of [k,other].entries()) maxStep=Math.max(maxStep,Math.hypot(c.x-origins[j][0],c.z-origins[j][1]));
    if(i+1===Math.round(pair.duration*30)) gap=nose(k).distanceTo(nose(other));
  }
  check(maxStep<.0002 && gap<.005,'nose gap '+gap+' or displacement '+maxStep);
  // Intervening gestures remove the consecutive-repeat veto. Both cats
  // will have completed their own cooldowns before the pair can meet again.
  for (const c of [k,other]) {
    const a=A.schedule(c,pair.nextAt+(c===other?1.1:0),'A5');
    check(a && a.nextAt<pair.startTime+19.99,'intervening action');
  }
  check(!A.schedule(other,pair.startTime+19.99,'B5',1,{partner:k}),'pair cooldown');
  const again=A.schedule(other,pair.startTime+20,'B5',1,{partner:k});
  check(again,'reverse pair');
  A.interrupt(k,again.startTime+.8);
  check(!A.sample(k,again.startTime+.94) && !A.sample(other,again.startTime+.94),'partner interruption');
  for(const cat of [k,...cats.filter(c=>c.kind.id==='white'||c.kind.id==='glow')]) {
    park();
    Object.assign(cat,{x:0,z:.8,yaw:0,crouch:0,curl:0});
    if(cat!==k) Object.assign(k,{x:-2,z:1});
    const a=A.schedule(cat,now,'B3',-1);
    tick(.64*a.duration);
    check(cat.catStand===1 && cat.root.position.y>.33 && (cat.catModel || cat.head.position.z>.18),'pounce '+cat.kind.id);
    A.interrupt(cat,now);
    cat.state='roam';cat.tx=0;cat.tz=3;
    tick(1/60);
    check(cat.catDrive===0 && cat.z===.8,'visual rise accelerated first step '+cat.kind.id);
    if(cat===k) continue;
    A.reset();
    for(let i=0;i<30;i++)tick(1/60);
    check(A.schedule(cat,now,'B1',1),'procedural B1');
    tick(.45);
    check(cat.ears.every(ear=>ear.rotation.x<-.6),'procedural ears');
  }
  park();
  return {...stats,maxStep,gap};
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
  const phase=k.phase;
  let pounces=0;
  for(let i=0;i<32;i++) {
    k.phase=i/8;
    const r=choose(.58);
    check(r.draws===3 && r.state==='idle','pounce changed AI draws');
    if(r.kind==='B3') pounces++;
  }
  k.phase=phase;
  check(reduced ? !pounces : pounces>0 && pounces<32,'pounce share '+pounces);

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
          console.log(await page.evaluate(standingCurves));
        }
        await page.addScriptTag({content:'window.actionSoles='+measure.toString()});
        console.log({reduced,standing:await page.evaluate(standingActions,reduced)});
        if (!reduced) console.log({earPixels:await page.evaluate(earPixels)});
        console.log({reduced,...await page.evaluate(exercise,reduced)});
        assert.deepEqual(test.errors, []);
        assert.deepEqual(test.external, []);
      } finally { await test.context.close(); }
    }
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
