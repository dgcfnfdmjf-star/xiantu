'use strict';

// Measure decoded binary data, independently of the authoring scripts and game.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const digest = data => createHash('sha256').update(data).digest('hex');
const furName = 'Watercolor fur · runtime atlas';

// Compare silhouettes in fixed model coordinates. Vertex correspondence is
// deliberately unnecessary: the old sculpt and the standing rig differ in topology.
function mask({positions, indices}, degrees) {
  const n = 512, radians = degrees * Math.PI/180;
  const c = Math.cos(radians), s = Math.sin(radians);
  const xy = positions.map(([x,y,z]) => [n*(.5+c*x-s*z), n*y]);
  const pixels = new Uint8Array(n*n);
  for (let i=0; i<indices.length; i+=3) {
    const [[ax,ay],[bx,by],[cx,cy]] = indices.slice(i,i+3).map(j => xy[j]);
    const area = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax,bx,cx))), x1 = Math.min(n, Math.ceil(Math.max(ax,bx,cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay,by,cy))), y1 = Math.min(n, Math.ceil(Math.max(ay,by,cy)));
    for (let y=y0; y<y1; y++) for (let x=x0; x<x1; x++) {
      const u = ((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/area;
      const v = ((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/area;
      if (u >= 0 && v >= 0 && u+v <= 1) pixels[y*n+x] = 1;
    }
  }
  return pixels;
}

function silhouetteIoU(before, after, angle) {
  const a = mask(before, angle), b = mask(after, angle);
  let union=0, intersection=0;
  for (let i=0; i<a.length; i++) {
    union += a[i] | b[i];
    intersection += a[i] & b[i];
  }
  return intersection/union;
}

// Sample the torso independently of the overlying tail, neck and leg volumes.
function profile({gltf, accessor}, p) {
  const bind = name => gltf.nodes.find(n => n.name === name).translation;
  const points = accessor(p.attributes.POSITION);
  const {charts} = gltf.nodes.find(node => node.extras?.charts).extras;
  function chart(name) {
    const [offset,count] = charts[name];
    assert(offset>=0 && count>0 && offset+count<=points.length, 'complete '+name+' chart');
    return points.slice(offset,offset+count);
  }
  const trunk = chart('Torso');
  const ring = z => trunk.filter(v => Math.abs(v[2]-z)<.0001);
  const top = pts => Math.max(...pts.map(v => v[1]));
  const shoulder = bind('FrontUpper.L')[2], hip = bind('RearUpper.L')[2];
  const chest = ring(shoulder), height = top(chest), croup = top(ring(hip));
  const ratio = (shoulder-Math.min(...trunk.map(v => v[2])))/height;
  const arch = (top(trunk.filter(v => v[2]>=hip && v[2]<=shoulder)) - height)/height;
  assert(Math.abs(ratio-1.28) < .001, 'static length / height '+ratio);
  assert(Math.abs(croup-height) < .001 && Math.abs(arch-.01) < .002,'neutral dorsal profile '+arch);
  const cy = (height+Math.min(...chest.map(v => v[1])))/2;
  const angle = ([x,y]) => Math.atan2(y-cy,x);
  chest.sort((a,b) => angle(a) - angle(b));
  const girth = chest.reduce((sum,[x,y],i) => sum+Math.hypot(x-chest.at(i-1)[0],y-chest.at(i-1)[1]),0);
  const leg = top(chart('Front.L'))-bind('FrontPaw.L')[1];
  return {height, ratio, arch, girth, leg};
}

function checkStand(asset, baseline, kind, irisHash) {
  const { gltf, accessor, bin } = asset;
  assert.equal(gltf.skins.length, 1, 'single shared rig');
  const bones = gltf.skins[0].joints.map(j => gltf.nodes[j].name);
  assert.equal(bones.length, 26, '26 joints');
  assert.equal(new Set(bones).size, bones.length, 'distinct joint names');
  function atlasHash(material) {
    const texture = material.pbrMetallicRoughness.baseColorTexture.index;
    const image = gltf.images[gltf.textures[texture].source];
    const view = gltf.bufferViews[image.bufferView], start = view.byteOffset || 0;
    return digest(bin.subarray(start, start+view.byteLength));
  }
  assert.equal(atlasHash(gltf.materials.find(m => m.name === 'Cat eyes · runtime')), irisHash,
    'preserve the approved iris texture');
  const surfaces = [];
  let fur;
  for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
    const material = gltf.materials[p.material].name;
    const count = gltf.accessors[p.attributes.POSITION].count;
    const indices = accessor(p.indices).flat();
    assert(indices.every(i => Number.isInteger(i) && i>=0 && i<count), 'valid mesh indices');
    surfaces.push({material, triangles: indices.length/3});
    if (material === furName) fur = {mesh, p, indices};
    if (p.attributes.JOINTS_0 === undefined) continue;
    assert.equal(p.attributes.JOINTS_1, undefined, 'at most four bones per vertex');
    assert.equal(gltf.accessors[p.attributes.WEIGHTS_0].type, 'VEC4');
    assert.deepEqual(mesh.weights, [0], 'bind surface is the standing pose');
    const seat = p.targets[mesh.extras.targetNames.indexOf('Seat')];
    assert.equal(gltf.accessors[seat.POSITION].count, count, 'Seat covers every vertex');
    assert.equal(gltf.accessors[seat.NORMAL].count, count, 'Seat covers every normal');
  }
  const triangles = surfaces.reduce((sum,s) => sum+s.triangles,0);
  assert(triangles > 0 && triangles <= 5500, kind+' triangle budget: '+triangles);
  assert.deepEqual(surfaces.map(s => s.material).sort(), baseline.map(s => s.material).sort(), 'four facial surfaces, details and main fur');
  const {mesh, p, indices} = fur;
  const target = p.targets[mesh.extras.targetNames.indexOf('Seat')];
  const delta = accessor(target.POSITION);
  const positions = accessor(p.attributes.POSITION).map((v,i) => v.map((x,j) => x+delta[i][j]));
  const approved = baseline.find(s => s.material === furName);
  const iou = [-90,-43,-142,0].map(angle => silhouetteIoU(approved, {positions,indices}, angle));
  const meanIoU = iou.reduce((sum,q) => sum+q,0)/iou.length;
  assert(iou.every(x => x >= .95), kind+' seated silhouette IoU: '+JSON.stringify({iou,meanIoU}));
  const atlas = atlasHash(gltf.materials[p.material]);
  return { triangles, surfaces, iou, meanIoU, atlas, profile: profile(asset,p), topology: digest(JSON.stringify({bones,indices})) };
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
  assert(total <= 1048576, 'four GLBs fit in 1 MiB: '+total);
  assert.equal(new Set(results.map(r => r.rest.topology)).size,1,'shared skeleton and fur topology');
  assert.equal(new Set(results.map(r => r.rest.atlas)).size,4,'distinct fur atlases');
  const shapes = Object.fromEntries(results.map(r => [r.kind,r.rest.profile]));
  for (const [kind,ratio] of [['orange',1.14],['black',.9],['tabby',1.04]]) {
    assert(Math.abs(shapes[kind].girth/shapes.calico.girth-ratio)<.002, kind+' shoulder girth relative to calico');
  }
  assert(Math.abs(shapes.black.leg/shapes.calico.leg-1.04)<.002, 'black foreleg length relative to calico');
  assert.equal(new Set(results.map(r => r.stride)).size,4,'distinct cadences at the same speed');
}
module.exports = {checkStand, checkStride, checkCollection};
