'use strict';

// Measure decoded binary data, independently of the authoring scripts and game.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const digest = data => createHash('sha256').update(data).digest('hex');
const furName = 'Watercolor fur · runtime atlas';

// All proportions are measured on the decoded, quantized GLB. The head
// excludes ears, nose and whiskers. Hs is the withers above the pad plane.
function checkStand({gltf,accessor,bin},kind) {
  const bind = name => gltf.nodes.find(n => n.name === name).translation;
  assert.equal(gltf.skins.length,1);
  const bones = gltf.skins[0].joints.map(j => gltf.nodes[j].name);
  assert.deepEqual(bones,['Root','Body','Head','Spine','Chest','Pelvis','Neck',
    ...['.L','.R'].flatMap(s => ['FrontUpper','FrontLower','FrontPaw','RearUpper','Haunch','RearLower','RearAnkle','RearPaw'].map(b => b+s)),
    'TailRoot','TailMid','TailTip']);
  assert.deepEqual(gltf.nodes[0].children,gltf.skins[0].joints.slice(1));
  assert.equal(gltf.nodes.find(n => n.name === 'CatWalkRig').extras.catWalkForward,'+Z');
  assert.equal(gltf.images.length,1);
  assert.equal(gltf.textures.length,1);
  assert.equal(gltf.textures[0].extensions.EXT_texture_webp.source,0);
  assert.equal(gltf.images[0].mimeType,'image/webp');
  const view = gltf.bufferViews[gltf.images[0].bufferView];
  const data = bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.equal(data.toString('ascii',8,16),'WEBPVP8 ');
  assert.deepEqual([data.readUInt16LE(26),data.readUInt16LE(28)],[512,512]);
  const surfaces = [], topology = {bones}, parts = {};
  for (const node of gltf.nodes.filter(n => n.mesh !== undefined)) {
    const mesh = gltf.meshes[node.mesh];
    assert.equal(mesh.primitives.length,1);
    const p = mesh.primitives[0], material = gltf.materials[p.material];
    assert.equal(material.pbrMetallicRoughness.baseColorTexture.index,0);
    const pos = accessor(p.attributes.POSITION);
    const indices = accessor(p.indices).flat();
    const uv = accessor(p.attributes.TEXCOORD_0);
    assert(indices.every(i => Number.isInteger(i) && i>=0 && i<pos.length));
    assert(uv.length===pos.length && uv.flat().every(n=>n>=0 && n<=1));
    topology[material.name] = {indices,uv};
    surfaces.push({material:material.name,triangles:indices.length/3});
    if (material.name===furName) {
      assert.equal(node.skin,0);
      assert.equal(p.attributes.JOINTS_1,undefined);
      assert.equal(gltf.accessors[p.attributes.WEIGHTS_0].type,'VEC4');
      assert.deepEqual(mesh.weights,[0]);
      assert.deepEqual(mesh.extras.targetNames,['Seat']);
      const seat = p.targets[0];
      assert.equal(gltf.accessors[seat.NORMAL].count,pos.length);
      const delta = accessor(seat.POSITION);
      assert.equal(delta.length,pos.length);
      for (const y of [pos.map(v=>v[1]),pos.map((v,i)=>v[1]+delta[i][1])])
        assert(Math.abs(Math.min(...y)-.001)<.0001, 'original sole height');
    } else {
      assert.equal(material.name,'Cat eyes · runtime');
      assert(gltf.nodes.find(n=>n.name==='Head').children.includes(gltf.nodes.indexOf(node)));
    }
    for (const [k,[start,count]] of Object.entries({...node.extras.charts,...node.extras.features})) {
      parts[k] = pos.slice(start,start+count);
      assert.equal(parts[k].length,count);
    }
  }
  const triangles = surfaces.reduce((n,e)=>n+e.triangles,0);
  assert(triangles>=2400 && triangles<=3000 && surfaces.length===2,'model budget');
  const span = (points,axis) => Math.max(...points.map(v=>v[axis]))-Math.min(...points.map(v=>v[axis]));
  const ring = z => parts.Torso.filter(v => Math.abs(v[2]-z)<.0001);
  const shoulder = bind('FrontUpper.L')[2], hip = bind('RearUpper.L')[2];
  const top = pts => Math.max(...pts.map(v=>v[1]));
  const height = top(ring(shoulder)), girth = span(ring(shoulder),0);
  const length = shoulder-Math.min(...parts.Torso.map(v=>v[2]));
  const arch = (top(parts.Torso)-height)/height;
  const width = span(parts.Head,0), head = span(parts.Head,1), eye = span(parts['Eye.L'],1);
  const gap = Math.min(...parts['Eye.R'].map(v=>v[0])) - Math.max(...parts['Eye.L'].map(v=>v[0]));
  const ear = parts['Ear.L'], root = ear[0], tip = ear.at(-1);
  const profile = {height,ratio:length/height,arch,girth,belly:Math.min(...parts.Torso.map(v=>v[1]))/height,
    headWidth:width/height,headHeight:head/height,aspect:width/head,eye:eye/width,gap:gap/eye,
    nose:span(parts.Nose,0)/eye,ear:span(ear,1)/head,angle:Math.atan2(root[0]-tip[0],tip[1]-root[1])*180/Math.PI,
    cheek:span(parts.Head.filter(v=>Math.abs(v[1]-bind('Head')[1]+.38*head)<.0001),0)};
  // Kitten trunk (docs/cat-proportions): shoulder to rump 1.12 Hs instead of
  // 1.32, a deeper chest and belly, sturdy forelegs and a paw only slightly
  // wider than the wrist above it. Neck breadth is the widest collar ring.
  const level = (points,y) => { const near = points.reduce((a,v)=>Math.abs(v[1]-y)<Math.abs(a-y)?v[1]:a,Infinity);
    return points.filter(v=>Math.abs(v[1]-near)<.0001); };
  const forearm = span(level(parts['Front.L'],.124),0);
  const collar = Math.max(...[...new Set(parts.Neck.map(v=>v[1]))].map(y=>span(level(parts.Neck,y),0)));
  Object.assign(profile,{depth:span(parts.Torso,1)/height,forearm:forearm/height,
    paw:span(parts['FrontPaw.L'],0)/forearm,neck:collar/width});
  const target = {ratio:1.12,belly:.352,depth:.665,headWidth:.96,headHeight:.8,aspect:1.20,
    eye:.24,gap:.85,nose:.30,ear:.38*(kind==='black'?1.08:1)};
  for (const [key,value] of Object.entries(target)) assert(Math.abs(profile[key]-value)<.002,kind+' '+key+' '+profile[key]);
  // The slim 小煤球 keeps a slightly thinner forearm (.215 Hs) than the
  // other coats; every coat stays far from the old .174-.195 and 1.58-1.72.
  assert(profile.forearm>.20 && profile.paw<1.28 && profile.neck>.6, kind+' limb and neck proportions '+JSON.stringify(profile));
  assert(Math.abs(profile.angle-26)<.04);
  assert(Math.abs(arch)<.04 && Math.abs(top(ring(hip))-height)<.001);
  assert(Math.abs(span(parts['Eye.R'],0)-eye)<.0001 && Math.abs(span(parts['Eye.L'],0)-eye)<.0001);
  return {triangles,surfaces,profile,atlas:digest(data),topology:digest(JSON.stringify(topology))};
}

// The signed phase of the second harmonic measures the lag between the two
// vertical bobs per cycle, even when neither peak falls on a keyframe.
function checkStride({gltf,accessor}, stride, h) {
  const clip = gltf.animations[0];
  const tracks = new Map();
  for (const channel of clip.channels) {
    const sampler = clip.samplers[channel.sampler];
    const values = accessor(sampler.output), bone = gltf.nodes[channel.target.node].name;
    assert.equal(values.length,49, '48 samples and matching loop endpoint');
    assert(accessor(sampler.input).every(([t],i) => Math.abs(t-i/30)<1e-6), 'evenly spaced keys');
    tracks.set(bone+'/'+channel.target.path, values.slice(0,48));
  }
  const bind = name => gltf.nodes.find(n => n.name === name).translation;
  const bob = {};
  for (const side of ['L','R']) {
    const phases = ['Front','Rear'].map((leg,i) => {
      const name = leg+'Upper.'+side, y0 = bind(name)[1];
      assert(Math.abs(y0/h - (i ? .85 : .74)) < .001, name+' joint height');
      const frames = tracks.get(name+'/translation');
      const coef = trig => frames.reduce((sum,v,j) => sum+(v[1]-y0)*trig(j*Math.PI/12),0)/24;
      const x = coef(Math.cos), y = coef(Math.sin);
      bob[name] = Math.hypot(x,y)/h;
      assert(Math.abs(bob[name]-.025)<.0002, name+' bob amplitude');
      return Math.atan2(y,x)/(Math.PI*2);
    });
    bob['lag'+side] = (phases[1]-phases[0]+1)%1;
    assert(Math.abs(bob['lag'+side]-.30) < .001,'shoulder/hip bob phase');
  }
  let maxPitch = 0, maxSlip = 0;
  for (const name of ['Body','Spine','Chest','Pelvis']) {
    assert(gltf.nodes.some(n => n.name === name), name);
    for (const [x,y,z,w] of tracks.get(name+'/rotation')) {
      const pitch = Math.atan2(2*(w*x-y*z),1-2*(x*x+y*y));
      maxPitch = Math.max(maxPitch, Math.abs(pitch)*180/Math.PI);
    }
  }
  assert(maxPitch <= 2.0001,'individual spine pitch '+maxPitch);
  for (const [foot,offset] of [['FrontPaw.L',0],['RearPaw.L',12],['FrontPaw.R',24],['RearPaw.R',36]]) {
    const points = tracks.get(foot+'/translation');
    const sample = j => points[(48+j-offset)%48];
    assert(sample(38)[1]-sample(12)[1] > .02, foot+' swings above ground');
    // Every complete interval of the 60% support phase.
    for (let j=0; j<Math.floor(.60*48); j++) {
      const a = sample(j), b = sample(j+1);
      maxSlip = Math.max(maxSlip, Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]+stride/48));
    }
  }
  assert(maxSlip < 1e-6,'per-key ground drift '+maxSlip);
  return {maxPitch, maxSlip, bob};
}

function checkCollection(results) {
  const total = results.reduce((n,r) => n+r.bytes,0);
  assert.equal(results.length,4);
  assert(results.every(r => r.rest.gait), 'every coat uses the standing rig');
  assert(total <= 350000, 'four GLBs fit in 350 KB: '+total);
  assert.equal(new Set(results.map(r => r.rest.topology)).size,1,'shared skeleton and fur topology');
  assert.equal(new Set(results.map(r => r.rest.atlas)).size,4,'distinct fur atlases');
  const shapes = Object.fromEntries(results.map(r => [r.kind,r.rest.profile]));
  for (const [kind,ratio] of [['orange',1.16],['black',.89],['tabby',1.04]]) {
    assert(Math.abs(shapes[kind].girth/shapes.calico.girth-ratio)<.002, kind+' shoulder girth relative to calico');
  }
  assert(Math.abs(shapes.orange.cheek/shapes.calico.cheek-1.10)<.002, 'orange cheek breadth relative to calico');
  assert.equal(new Set(results.map(r => r.stride)).size,4,'distinct cadences at the same speed');
}
module.exports = {checkStand, checkStride, checkCollection};
