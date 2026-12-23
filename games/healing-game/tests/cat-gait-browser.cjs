'use strict';
// Ground contact and joint continuity are measured from the visible, skinned
// vertices in the real chapter-two scene. Diagnostic stepping uses the
// unchanged GardenPlay.update; it never substitutes root movement or samples
// an isolated mock animation.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const out = f.path.resolve(process.env.CAT_GAIT_OUTPUT || f.path.join(f.repo, 'output/playwright/cat-gait'));
f.fs.mkdirSync(out, {recursive:true});
const kinds = process.env.CAT_GAIT_KIND ? [process.env.CAT_GAIT_KIND] : f.kinds;
const evidenceOnly = process.env.CAT_GAIT_BASELINE === '1';
const captureFrames = process.env.CAT_GAIT_FRAMES === '1';
// Maximum allowed joint separation / socket protrusion / edge tear in glTF
// model units (cat seated height = 0.879). Pre-#110 models exceed 0.064 at the
// front shoulder, 0.036 at the hip, 0.022 at the wrist, and 0.081 at the tail
// root; #110 models still exceed 0.024 at the front shoulder, 0.023 at the
// wrist, and 0.058 at the tail root.
const MAX_JOINT_GAP = 0.015;
// Both ends of all four limbs and the tail root must extend into another
// closed surface. A positive signed distance means a detached joint.
const MAX_SOCKET_EXPOSURE = 0.0;

function measure(kind, gestures = false, pawsOnly = false) {
  const k = typeof kind === 'string' ? __kittens.list.find(k=>k.kind.id===kind && k.catModel) : kind;
  const frame = k.gaitRoot || k.root;
  k.root.updateWorldMatrix(true,true);
  // SkinnedMesh updates the inverse bind in updateMatrixWorld, even when
  // diagnostic stepping runs between displayed frames.
  k.catModel.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(frame.parent.matrixWorld).invert();
  const modelInverse = new THREE.Matrix4().copy(k.catModel.matrixWorld).invert();
  const point = new THREE.Vector3(), seated = new THREE.Vector3();
  if (!k.gaitMarkers) {
    k.gaitMarkers = {};
    for (const node of k.catPose.parts) {
      if (!node.visible) continue;
      const {position, skinWeight, skinIndex} = node.geometry.attributes;
      for (const index of new Set(node.geometry.index.array)) {
        for (const get of ['getX','getY','getZ','getW']) {
          const bone = node.skeleton.bones[skinIndex[get](index)].name;
          if (skinWeight[get](index) > .98 && /^(Front|Rear)Paw[.]?[LR]$/.test(bone)) {
            (k.gaitMarkers[bone] ||= []).push({node, index, y:position.getY(index)});
            break;
          }
        }
      }
    }
    if (Object.keys(k.gaitMarkers).length !== 4) throw Error('Missing one of the four paw surfaces');
    for (const points of Object.values(k.gaitMarkers)) {
      if (points.length < 8) throw Error('Insufficient paw landmarks');
      points.sort((a,b) => a.y - b.y);
      // A stable set for slip, including the actual pads. Test the whole
      // underside for clearance as different toes lead through toe-off.
      points.length = Math.max(8, points.filter(p => p.y < .015).length);
    }
  }
  k.catModel.traverse(n=>{if(n.isSkinnedMesh)n.skeleton.update();});
  const standAt = (t, attrs, i) => GardenCatPose.standAt
    ? GardenCatPose.standAt(t, attrs.l2SeatPosition, attrs.catAnatomy, i) : t;
  const paws={};
  for(const [name,markers] of Object.entries(k.gaitMarkers)) {
    const sum=new THREE.Vector3();let min=Infinity;
    for(const [i,m] of markers.entries()) {
      point.fromBufferAttribute(m.node.geometry.attributes.position,m.index);
      __catTestSkinVertex(m.node,m.index,point);
      if (m.node.l2stand && m.node.l2stand.value < 1) {
        const attrs = m.node.geometry.attributes;
        seated.fromBufferAttribute(attrs.l2SeatPosition, m.index);
        GardenCatPose.seatPoint(k.catPose, seated, attrs.catAnatomy, m.index);
        point.lerp(seated, 1 - standAt(m.node.l2stand.value, attrs, m.index));
      }
      point.applyMatrix4(m.node.matrixWorld).applyMatrix4(inverse);
      if (i < 8) sum.add(point);
      min=Math.min(min,point.y-frame.position.y);
    }
    paws[name]={p:sum.divideScalar(8).toArray(),min,vertices:markers.length};
  }
  if (pawsOnly) return paws;
  // Inspect the actual indexed triangles. Each closed tube has a pole,
  // rings with one duplicate UV column, then the other pole. Weld only
  // those known UV copies, keeping them as pairs for every posed sample.
  if (!k.jointRig) {
    const fur = k.catPose.parts.find(n => n.material.name === 'Watercolor fur · runtime atlas');
    const {position, l2SeatPosition:rest, normal, l2SeatNormal} = fur.geometry.attributes;
    const index = fur.geometry.index.array, charts = fur.userData.charts;
    const shells = ['Torso','Neck','Tail','Front.L','Front.R','Rear.L','Rear.R',
      'FrontPaw.L','FrontPaw.R','RearPaw.L','RearPaw.R'];
    const parts = {}, pairs = [], bands = {}, elbows = [];
    const distance = (attr, a, b) => point.fromBufferAttribute(attr,a).distanceTo(seated.fromBufferAttribute(attr,b));
    const bend = (attr, a, b, c) => Math.hypot(...['getX','getY','getZ'].map(get =>
      attr[get](b) - (attr[get](a)+attr[get](c))*.5));
    let pairedEdges = 0, normalGap = 0;
    for (const name of shells) {
      const [start, count, width] = charts[name];
      const rings = (count-2)/width, last = start+count-1, tris = [], edges = new Map();
      if (!Number.isInteger(rings) || rings < 2 || width < 4 || last >= position.count)
        throw Error('Invalid ring chart: ' + name);
      const ring = i => Math.ceil((i-start)/width); // 1-based. Poles are 0 and rings+1.
      const weld = i => (i-start) % width === 0 && i !== start ? i-width+1 : i;
      const has = i => start <= i && i <= last;
      for (let i = start+1; i < last; i += width) {
        const j = i+width-1;
        pairs.push([i,j]);
        for (const attr of [normal, l2SeatNormal]) {
          point.fromBufferAttribute(attr,i).normalize();
          seated.fromBufferAttribute(attr,j).normalize();
          normalGap = Math.max(normalGap,point.distanceTo(seated));
        }
      }
      for (let t = 0; t < index.length; t+=3) {
        const tri = [index[t], index[t+1], index[t+2]];
        if (!tri.some(has)) continue;
        if (!tri.every(has)) throw Error('Triangle crossing the boundary of ' + name);
        tris.push(...tri);
        for (let j = 0; j < 3; j++) {
          const a = weld(tri[j]), b = weld(tri[(j+1)%3]);
          if (a === b) throw Error('Degenerate edge: ' + name);
          const key = Math.min(a,b)*position.count + Math.max(a,b);
          const edge = edges.get(key);
          if (!edge) edges.set(key, {a,b,paired:false});
          else if (edge.paired || edge.a !== b) throw Error('Non-manifold edge: ' + name);
          else edge.paired = true;
        }
      }
      if (edges.size !== 3*rings*(width-1) || [...edges.values()].some(e => !e.paired))
        throw Error('Open or missing surface: ' + name);
      pairedEdges += edges.size;
      parts[name] = {start, last, tris};
      if (!/^(Front|Rear)\./.test(name)) continue;
      const side = name.at(-1), front = name.startsWith('Front');
      // Cover every limb edge. Split the bands midway between the layers
      // at shoulder/elbow/wrist (3/7/12) and hip/knee/hock (3/8/13).
      if (rings < (front ? 13 : 14)) throw Error('Missing joint support ring: ' + name);
      for (const {a,b} of edges.values()) {
        const layer = (ring(a)+ring(b))*.5;
        const region = front ? (layer < 5 ? 'arm' : layer < 9.5 ? 'elbow' : 'wrist')
          : (layer < 5.5 ? 'thigh' : layer < 10.5 ? 'knee' : 'hock');
        // Keep the cycle spread measurement on the two longitudinal
        // spans of each three-ring hind joint. Circumferential edges
        // and diagonals contribute to the all-edge extension check.
        const span = Math.abs(a-b) === width &&
          (Math.abs(layer-8) === .5 || Math.abs(layer-13) === .5);
        (bands[region+side] ||= []).push([a,b,distance(rest,a,b),distance(position,a,b),span]);
      }
      if (front) for (let j=0; j<width-1; j++) {
        const b = start+1+6*width+j, a = b-width, c = b+width;
        elbows.push([a,b,c,bend(rest,a,b,c),bend(position,a,b,c)]);
      }
    }
    k.jointRig = {fur, parts, bands, pairs, elbows, normalGap, pairedEdges};
  }
  // Skin the actual coat, including the closed leg roots and sole rings.
  const skinMeshToModel = node => {
    const pos = node.geometry.attributes.position, attrs = node.geometry.attributes;
    const outArr = new Float32Array(pos.count * 3);
    const hasSeat = node.l2stand && node.l2stand.value < 1 && attrs.l2SeatPosition;
    const standVal = hasSeat ? node.l2stand.value : 1;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i);
      __catTestSkinVertex(node, i, point);
      if (hasSeat) {
        seated.fromBufferAttribute(attrs.l2SeatPosition, i);
        GardenCatPose.seatPoint(k.catPose, seated, attrs.catAnatomy, i);
        point.lerp(seated, 1 - standAt(standVal, attrs, i));
      }
      point.applyMatrix4(node.matrixWorld).applyMatrix4(modelInverse);
      outArr[i*3] = point.x; outArr[i*3+1] = point.y; outArr[i*3+2] = point.z;
    }
    return outArr;
  };
  const jr = k.jointRig;
  const furP = skinMeshToModel(jr.fur);
  const stand = k.catPose.stand.value;
  const distance = (a,b) => Math.hypot(furP[3*a]-furP[3*b],furP[3*a+1]-furP[3*b+1],furP[3*a+2]-furP[3*b+2]);
  let seamGap = 0;
  for (const [a,b] of jr.pairs) seamGap = Math.max(seamGap, distance(a,b));
  // Elbows now have three continuous rings. Detect a raised spike
  // relative to the authored curvature in each bind, along every column.
  let elbowDeviation = 0;
  for (const [a,b,c,rest,walk] of jr.elbows) {
    const mid = i => furP[3*b+i] - (furP[3*a+i]+furP[3*c+i])*.5;
    elbowDeviation = Math.max(elbowDeviation, Math.hypot(mid(0),mid(1),mid(2)) - (rest + stand*(walk-rest)));
  }

  // Build flat triangle buffers and AABBs for signed-distance queries.
  const buildSurface = g => {
    const ft = jr.parts[g].tris;
    const nTri = ft.length / 3;
    const v = new Float32Array(nTri * 9), bb = new Float32Array(nTri * 6);
    let mMinX = Infinity, mMinY = Infinity, mMinZ = Infinity, mMaxX = -Infinity, mMaxY = -Infinity, mMaxZ = -Infinity;
    let ti = 0;
    const pushTris = (idxs, arr) => {
      for (let i = 0; i < idxs.length; i += 3) {
        const i0 = idxs[i]*3, i1 = idxs[i+1]*3, i2 = idxs[i+2]*3;
        const x0=arr[i0],y0=arr[i0+1],z0=arr[i0+2], x1=arr[i1],y1=arr[i1+1],z1=arr[i1+2], x2=arr[i2],y2=arr[i2+1],z2=arr[i2+2];
        const o = ti * 9;
        v[o]=x0;v[o+1]=y0;v[o+2]=z0; v[o+3]=x1;v[o+4]=y1;v[o+5]=z1; v[o+6]=x2;v[o+7]=y2;v[o+8]=z2;
        const bx0=Math.min(x0,x1,x2), bx1=Math.max(x0,x1,x2);
        const by0=Math.min(y0,y1,y2), by1=Math.max(y0,y1,y2);
        const bz0=Math.min(z0,z1,z2), bz1=Math.max(z0,z1,z2);
        const bo = ti * 6;
        bb[bo]=bx0;bb[bo+1]=bx1;bb[bo+2]=by0;bb[bo+3]=by1;bb[bo+4]=bz0;bb[bo+5]=bz1;
        if (bx0<mMinX)mMinX=bx0; if (bx1>mMaxX)mMaxX=bx1;
        if (by0<mMinY)mMinY=by0; if (by1>mMaxY)mMaxY=by1;
        if (bz0<mMinZ)mMinZ=bz0; if (bz1>mMaxZ)mMaxZ=bz1;
        ti++;
      }
    };
    pushTris(ft, furP);
    return { nTri, v, bb, box: [mMinX, mMaxX, mMinY, mMaxY, mMinZ, mMaxZ] };
  };
  const RAYS = [[1, .371, .127], [-.213, 1, .419], [.317, -.229, 1]].map(d => {
    const l = Math.hypot(d[0], d[1], d[2]); return [d[0]/l, d[1]/l, d[2]/l];
  });
  const pointDistTriSq = (px,py,pz, x0,y0,z0, x1,y1,z1, x2,y2,z2) => {
    const abx=x1-x0,aby=y1-y0,abz=z1-z0, acx=x2-x0,acy=y2-y0,acz=z2-z0;
    const apx=px-x0,apy=py-y0,apz=pz-z0;
    const d1=abx*apx+aby*apy+abz*apz, d2=acx*apx+acy*apy+acz*apz;
    if (d1<=0 && d2<=0) return apx*apx+apy*apy+apz*apz;
    const bpx=px-x1,bpy=py-y1,bpz=pz-z1;
    const d3=abx*bpx+aby*bpy+abz*bpz, d4=acx*bpx+acy*bpy+acz*bpz;
    if (d3>=0 && d4<=d3) return bpx*bpx+bpy*bpy+bpz*bpz;
    const vc=d1*d4-d3*d2;
    if (vc<=0 && d1>=0 && d3<=0) { const vv=d1/(d1-d3); const dx=px-(x0+vv*abx),dy=py-(y0+vv*aby),dz=pz-(z0+vv*abz); return dx*dx+dy*dy+dz*dz; }
    const cpx=px-x2,cpy=py-y2,cpz=pz-z2;
    const d5=abx*cpx+aby*cpy+abz*cpz, d6=acx*cpx+acy*cpy+acz*cpz;
    if (d6>=0 && d5<=d6) return cpx*cpx+cpy*cpy+cpz*cpz;
    const vb=d5*d2-d1*d6;
    if (vb<=0 && d2>=0 && d6<=0) { const ww=d2/(d2-d6); const dx=px-(x0+ww*acx),dy=py-(y0+ww*acy),dz=pz-(z0+ww*acz); return dx*dx+dy*dy+dz*dz; }
    const va=d3*d6-d5*d4;
    if (va<=0 && (d4-d3)>=0 && (d5-d6)>=0) { const ww=(d4-d3)/((d4-d3)+(d5-d6)); const dx=px-(x1+ww*(x2-x1)),dy=py-(y1+ww*(y2-y1)),dz=pz-(z1+ww*(z2-z1)); return dx*dx+dy*dy+dz*dz; }
    const den=1/(va+vb+vc), vv=vb*den, ww=vc*den;
    const dx=px-(x0+abx*vv+acx*ww), dy=py-(y0+aby*vv+acy*ww), dz=pz-(z0+abz*vv+acz*ww);
    return dx*dx+dy*dy+dz*dz;
  };
  const signedDistToSurface = (px, py, pz, surf) => {
    const { nTri, v, bb, box } = surf;
    let bestSq = Infinity;
    for (let t = 0; t < nTri; t++) {
      const bo = t * 6;
      const dx = px < bb[bo] ? bb[bo]-px : (px > bb[bo+1] ? px-bb[bo+1] : 0);
      const dy = py < bb[bo+2] ? bb[bo+2]-py : (py > bb[bo+3] ? py-bb[bo+3] : 0);
      const dz = pz < bb[bo+4] ? bb[bo+4]-pz : (pz > bb[bo+5] ? pz-bb[bo+5] : 0);
      if (dx*dx + dy*dy + dz*dz >= bestSq) continue;
      const o = t * 9;
      const sq = pointDistTriSq(px,py,pz, v[o],v[o+1],v[o+2], v[o+3],v[o+4],v[o+5], v[o+6],v[o+7],v[o+8]);
      if (sq < bestSq) bestSq = sq;
    }
    let inside = false;
    if (px >= box[0]-1e-6 && px <= box[1]+1e-6 && py >= box[2]-1e-6 && py <= box[3]+1e-6 && pz >= box[4]-1e-6 && pz <= box[5]+1e-6) {
      let votes = 0;
      for (let r = 0; r < 3; r++) {
        const dx = RAYS[r][0], dy = RAYS[r][1], dz = RAYS[r][2];
        let hits = 0;
        for (let t = 0; t < nTri; t++) {
          const bo = t * 6;
          if ((dx > 0 && bb[bo+1] < px) || (dx < 0 && bb[bo] > px)) continue;
          if ((dy > 0 && bb[bo+3] < py) || (dy < 0 && bb[bo+2] > py)) continue;
          if ((dz > 0 && bb[bo+5] < pz) || (dz < 0 && bb[bo+4] > pz)) continue;
          const o = t * 9;
          const x0=v[o],y0=v[o+1],z0=v[o+2];
          const e1x=v[o+3]-x0,e1y=v[o+4]-y0,e1z=v[o+5]-z0;
          const e2x=v[o+6]-x0,e2y=v[o+7]-y0,e2z=v[o+8]-z0;
          const hx=dy*e2z-dz*e2y, hy=dz*e2x-dx*e2z, hz=dx*e2y-dy*e2x;
          const a=e1x*hx+e1y*hy+e1z*hz;
          if (a > -1e-10 && a < 1e-10) continue;
          const inv=1/a, sx=px-x0, sy=py-y0, sz=pz-z0;
          const uu=inv*(sx*hx+sy*hy+sz*hz);
          if (uu < 0 || uu > 1) continue;
          const qx=sy*e1z-sz*e1y, qy=sz*e1x-sx*e1z, qz=sx*e1y-sy*e1x;
          const vv=inv*(dx*qx+dy*qy+dz*qz);
          if (vv < 0 || uu+vv > 1) continue;
          const tt=inv*(e2x*qx+e2y*qy+e2z*qz);
          if (tt > 1e-7) hits++;
        }
        if (hits & 1) votes++;
      }
      inside = votes >= 2;
    }
    return (inside ? -1 : 1) * Math.sqrt(bestSq);
  };

  const body = buildSurface('Torso'), joints = {};
  // The two fan centres are inside the torso and paw respectively.
  // Use the actual skinned positions, also during the transition to sit.
  const socket = (name, vertex, target) => {
    const p = 3*vertex;
    const d = signedDistToSurface(furP[p], furP[p+1], furP[p+2], target);
    if (!Number.isFinite(d)) throw Error('Invalid socket sample: ' + name);
    joints[name+'Embed'] = d;
    joints[name] = Math.max(0,d);
  };
  socket('tailRoot', jr.parts.Tail.start, body);
  for (const side of ['L','R']) {
    const fore = jr.parts['Front.'+side], hind = jr.parts['Rear.'+side];
    socket('shoulder'+side, fore.start, body);
    socket('hip'+side, hind.start, body);
    socket('frontFoot'+side, fore.last, buildSurface('FrontPaw.'+side));
    socket('ankle'+side, hind.last, buildSurface('RearPaw.'+side));
  }
  for (const [name, edges] of Object.entries(jr.bands)) {
    let longest = -Infinity, extra = 0;
    for (const [a,b,rest,walk,span] of edges) {
      const d = distance(a,b);
      if (span) longest = Math.max(longest,d);
      extra = Math.max(extra,d - (rest + stand*(walk-rest)));
    }
    joints[name] = extra;
    if (/^(knee|hock)/.test(name)) {
      if (!(longest > 0)) throw Error('Missing longitudinal edges: ' + name);
      joints[name.slice(0,-1)+'Edge'+name.at(-1)] = longest;
    }
  }
  const surface = {closed:Object.keys(jr.parts).length, pairedEdges:jr.pairedEdges, seamCopies:jr.pairs.length,
    seamGap, normalGap:jr.normalGap, elbowSamples:jr.elbows.length, elbowDeviation};
  if (gestures) return { paws, joints, surface };
  return {kind,surface,x:k.x,z:k.z,yaw:k.yaw,phase:k.catWalkAction.time/k.catWalkAction.getClip().duration,
    stand:k.catStand ?? (k.catWalkActive ? 1 : 0),active:k.catWalkActive,moving:k.moving,speed:k.catWalkSpeed,actual:k.catWalkActualSpeed,
    hz:k.catWalkAction.getEffectiveTimeScale()/k.catWalkAction.getClip().duration,
    stride:k.catWalkStride*k.catWalkScale*k.size,paws,joints};
}
// Also serialized into the chapter and transition probes by Playwright.
function checkSurface(surface, label) {
  if (surface.closed !== 11 || !surface.pairedEdges || !surface.seamCopies ||
      !(surface.seamGap < 1e-6) || !(surface.normalGap < 1e-6) ||
      !surface.elbowSamples || !(surface.elbowDeviation < .005))
    throw Error(label + ' open seam or elbow spike ' + JSON.stringify(surface));
}

module.exports = { measure, checkSurface, MAX_JOINT_GAP, MAX_SOCKET_EXPOSURE };
if (require.main === module) (async()=>{
  const server=await f.server({root:process.env.CAT_GAIT_SITE,spawnSequence:[...f.kinds,...f.kinds]});
  const browser=await f.browser();const result={diagnosticOnly:evidenceOnly,jointThreshold:MAX_JOINT_GAP,cats:[]};
  try {
    const test=await f.fresh(browser,{mobile:false,randomSeed:638471}),page=test.page;
    try {
      await f.start(test,server.url);
      await page.waitForFunction(()=>__kittens.list.every(k=>k.catModel));
      await page.waitForTimeout(1500); // actual, live chapter-two movement first
      await page.screenshot({path:f.path.join(out,'live-game.png')});
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
        window.gaitRenderer=__catTestRenderer.render;
        window.gaitRender=kind=>{
          const k=__kittens.list.find(k=>k.kind.id===kind),parent=k.root.parent;
          const center=parent.localToWorld(new THREE.Vector3(k.x,.65,k.z));
          const camera=__catTestCamera;
          camera.position.copy(parent.localToWorld(new THREE.Vector3(k.x+2.2,1.25,k.z+.65)));
          camera.lookAt(center);camera.updateMatrixWorld(true);
          __catTestScene.updateMatrixWorld(true);gaitRenderer.call(__catTestRenderer,__catTestScene,camera);
        };
      });
      const paired = names => names.flatMap(name => [name+'L', name+'R']);
      const sockets = ['tailRoot', ...paired(['shoulder', 'hip', 'frontFoot', 'ankle'])];
      const GAP_KEYS = [...sockets, ...paired(['arm', 'elbow', 'wrist', 'thigh', 'knee', 'hock'])];
      for(const kind of kinds) {
        if(captureFrames) f.fs.mkdirSync(f.path.join(out,kind+'-frames'),{recursive:true});
        await page.evaluate(kind=>{
          __kittens.list.forEach((k,i)=>{
            k.state='idle';k.timer=1000;k.fade=1;k.y=0;k.crouch=k.curl=0;
            k.x=k.tx=i%2?-3.6:3.6;k.z=k.tz=-3+i*.4;
            k.moving=false;GardenCatMotion.reset(k);GardenCatModels.pose(k,0,0);
          });
          const k=__kittens.list.find(k=>k.kind.id===kind);k.x=0;k.z=.8;k.tx=0;k.tz=2.9;k.yaw=0;k.phase=0;
          k.catWalkX=k.x;k.catWalkZ=k.z;k.state='roam';k.timer=1000;
          GardenPlay.update(0,0,.4);
          gaitRender(kind);
        },kind);
        const rows=[await page.evaluate(measure,kind)];let nextShot=0;
        let worstGapSeen = -1;
        for(let frame=1;frame<=120;frame++) {
          await page.evaluate(({kind,frame})=>{GardenPlay.update(1/60,frame/60,.4);gaitRender(kind);},{kind,frame});
          const row=await page.evaluate(measure,kind);rows.push(row);
          if(captureFrames && frame%3===0) await page.screenshot({path:f.path.join(out,kind+'-frames',String(frame/3).padStart(3,'0')+'.png')});
          if(row.stand === 1 && nextShot<4 && row.phase>=nextShot/4 && row.phase<(nextShot+1)/4) {
            await page.screenshot({path:f.path.join(out,kind+'-walk-'+String(nextShot*25).padStart(2,'0')+'.png')});nextShot++;
          }
          if(row.stand === 1 && row.joints) {
            const frameMax = Math.max(...GAP_KEYS.map(k => row.joints[k]));
            if(frameMax > worstGapSeen) {
              worstGapSeen = frameMax;
              await page.screenshot({path:f.path.join(out,kind+'-worst-joint.png')});
            }
          }
        }
        const slip=[],clearance=[],hz=[],cadence=[];
        const jointMax={}, jointWorstPhase={}, socketMaxEmbed={};
        const surface = {...rows[0].surface};
        for (const row of rows) {
          for (const key of ['normalGap','seamGap','elbowDeviation'])
            surface[key] = Math.max(surface[key], row.surface[key]);
        }
        for (const key of sockets) socketMaxEmbed[key] = Math.max(...rows.map(r => r.joints[key+'Embed']));
        const edgeSeries={kneeEdgeL:[],kneeEdgeR:[],hockEdgeL:[],hockEdgeR:[]};
        for(const gk of GAP_KEYS){jointMax[gk]=0;jointWorstPhase[gk]=0;}
        for(let i=1;i<rows.length;i++) {
          const a=rows[i-1],b=rows[i];if(!a.moving || !b.moving)continue;
          const advance=(b.phase-a.phase+1)%1, traveled=Math.hypot(b.x-a.x,b.z-a.z);
          // The first positive stand sample initializes Walk at the seated paw's phase.
          if (a.stand > 0) cadence.push(Math.abs(advance*b.stride-traveled));
          hz.push(b.hz);
          if(b.stand === 1 && b.joints) {
            for(const gk of GAP_KEYS) {
              const val = b.joints[gk];
              if (!Number.isFinite(val)) throw Error('Missing joint: ' + gk);
              if(val > jointMax[gk]) { jointMax[gk] = val; jointWorstPhase[gk] = b.phase; }
            }
            for(const ek of Object.keys(edgeSeries)) {
              if (!Number.isFinite(b.joints[ek])) throw Error('Missing edge: ' + ek);
              edgeSeries[ek].push(b.joints[ek]);
            }
          }
          for(const [bone,paw] of Object.entries(b.paws)) {
            clearance.push(paw.min);
            const offset=(bone.startsWith('Rear')?.25:0)+(bone.endsWith('R')?.5:0);
            const p=(a.phase+offset)%1,q=(b.phase+offset)%1;
            // The feet move into their authored stance while the cat stands.
            // Measure planted slip during the complete gait. Ground clearance
            // above is checked on the rendered vertices throughout the rise.
            if(a.stand === 1 && b.stand === 1 && p>.10 && q>.10 && p<.50 && q<.50 && Math.abs(b.yaw-a.yaw)<.01) {
              const old=a.paws[bone].p;slip.push(Math.hypot(paw.p[0]-old[0],paw.p[2]-old[2])*60);
            }
          }
        }
        const hindEdgeSpan = {};
        for(const [ek, vals] of Object.entries(edgeSeries)) {
          assert(vals.length, kind + ': no standing edge samples for ' + ek);
          const sorted = [...vals].sort((x,y)=>x-y);
          const med = sorted[Math.floor(sorted.length/2)];
          hindEdgeSpan[ek] = { median: med, max: sorted.at(-1), excessOverMedian: sorted.at(-1) - med };
        }
        const maxJointGap = Math.max(...GAP_KEYS.map(gk => jointMax[gk]));
        const worstJoint = GAP_KEYS.reduce((best, gk) => jointMax[gk] > jointMax[best] ? gk : best, GAP_KEYS[0]);
        const metrics={kind,surface,samples:rows.length,contactSamples:slip.length,slip:f.summarize(slip),maxSlip:Math.max(...slip),
          minSoleHeight:Math.min(...clearance),maxSoleHeight:Math.max(...clearance),cadenceError:Math.max(...cadence),hz:f.summarize(hz),
          maxJointGap,worstJoint,worstJointPhase:jointWorstPhase[worstJoint],joints:jointMax,jointWorstPhase,socketMaxEmbed,hindEdgeSpan,screenshots:nextShot};
        if(!evidenceOnly) {
          checkSurface(surface, kind);
          assert.equal(Object.keys(rows[0].paws).length,4,kind+': measure all four actual paw surfaces');
          assert(slip.length>100,kind+': enough real planted-paw samples');
          assert(metrics.slip.p95<.035,kind+': planted paws do not skate '+JSON.stringify(metrics));
          assert(metrics.minSoleHeight>-.003,kind+': toes do not pass through the ground');
          assert(metrics.maxSoleHeight>.025 && metrics.maxSoleHeight<.060,kind+': gentle but visible swing clearance');
          assert(metrics.cadenceError<1e-5,kind+': steps stay synchronized with actual root travel');
          assert.equal(nextShot,4,kind+': all four gait phases captured');
          assert(metrics.maxJointGap < MAX_JOINT_GAP,
            `${kind}: joint gap ${metrics.worstJoint}=${metrics.maxJointGap.toFixed(4)} at phase=${metrics.worstJointPhase.toFixed(3)} exceeds ${MAX_JOINT_GAP} model units (${JSON.stringify(jointMax)})`);
          for(const [sk, sd] of Object.entries(socketMaxEmbed)) {
            assert(sd <= MAX_SOCKET_EXPOSURE, `${kind}: socket ${sk} exposed (${sd.toFixed(4)} > ${MAX_SOCKET_EXPOSURE})`);
          }
          for(const [ek, span] of Object.entries(hindEdgeSpan)) {
            assert(span.excessOverMedian < MAX_JOINT_GAP, `${kind}: hind joint ${ek} stretch ${span.excessOverMedian.toFixed(4)} exceeds ${MAX_JOINT_GAP}`);
          }
        }
        f.fs.writeFileSync(f.path.join(out,kind+'-samples.json'),JSON.stringify(rows));result.cats.push(metrics);
      }
      assert.deepEqual(test.errors,[]);assert.deepEqual(test.external,[]);
    } finally {await test.context.close();}
    f.fs.writeFileSync(f.path.join(out,'report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
  } finally {await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
