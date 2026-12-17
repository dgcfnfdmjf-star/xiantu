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
// Minimum embedding depth (negative signed distance) for detached hind-shin
// endpoints inside Haunch/Body (proximal ring 0) and RearPaw (distal ring 6).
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
  const normBone = name => (name || '').replace(/[^a-zA-Z]/g, '');
  const boneGroup = bn => {
    if (bn === 'Body' || bn === 'Head') return 'Body';
    if (bn.startsWith('Front') && bn.endsWith('L')) return 'FrontL';
    if (bn.startsWith('Front') && bn.endsWith('R')) return 'FrontR';
    if (bn.startsWith('Tail')) return 'Tail';
    return bn;
  };
  const partOf = (node, i) => {
    const w = node.geometry.attributes.skinWeight, j = node.geometry.attributes.skinIndex;
    const vals = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)];
    const idxs = [j.getX(i), j.getY(i), j.getZ(i), j.getW(i)];
    let limb = null, limbW = 0, best = -1, bestBone = 'Body';
    for (let s = 0; s < 4; s++) {
      if (vals[s] <= 1e-5) continue;
      const bn = normBone(node.skeleton.bones[idxs[s]]?.name);
      if (vals[s] > best) { best = vals[s]; bestBone = bn; }
      const g = boneGroup(bn);
      if (g !== 'Body' && vals[s] > limbW) { limbW = vals[s]; limb = g; }
    }
    return limb || boneGroup(bestBone);
  };
  if (!k.gaitMarkers) {
    k.gaitMarkers = {};
    k.catModel.traverse(n=>{
      if (!n.isSkinnedMesh || n.material.name !== 'Watercolor fur · runtime atlas') return;
      const p=n.geometry.attributes.position,w=n.geometry.attributes.skinWeight,j=n.geometry.attributes.skinIndex;
      for(let i=0;i<p.count;i++) {
        for(const get of ['getX','getY','getZ','getW']) {
          const bone=n.skeleton.bones[j[get](i)]?.name;
          if(w[get](i)>.98 && /^(Front|Rear)Paw[.]?[LR]$/.test(bone)) {
            (k.gaitMarkers[bone] ||= []).push({node:n,index:i,y:p.getY(i)}); break;
          }
        }
      }
    });
    for(const bone of Object.keys(k.gaitMarkers)) k.gaitMarkers[bone]=k.gaitMarkers[bone].sort((a,b)=>a.y-b.y).slice(0,8);
  }
  if (!k.jointRig) {
    let fur = null, cap = null, shin = null;
    k.catModel.traverse(n => {
      if (!n.isSkinnedMesh) return;
      const mn = n.material?.name || '';
      if (mn === 'Watercolor fur · runtime atlas') fur = n;
      else if (mn === 'Anatomical closures • transferred fur') cap = n;
      else if (mn === 'Hidden hind shins • approved coat') shin = n;
    });
    const furPos = fur.geometry.attributes.l2SeatPosition || fur.geometry.attributes.position;
    const furIdx = fur.geometry.index.array;
    const furPart = Array.from({length: furPos.count}, (_, i) => partOf(fur, i));
    const capPart = cap ? Array.from({length: cap.geometry.attributes.position.count}, (_, i) => partOf(cap, i)) : [];
    const capIdx = cap ? cap.geometry.index.array : [];
    const grpTris = {}, capTris = {};
    for (let t = 0; t < furIdx.length; t += 3) {
      const g = furPart[furIdx[t]];
      (grpTris[g] ||= []).push(furIdx[t], furIdx[t + 1], furIdx[t + 2]);
    }
    for (let t = 0; t < capIdx.length; t += 3) {
      const g = capPart[capIdx[t]];
      (capTris[g] ||= []).push(capIdx[t], capIdx[t + 1], capIdx[t + 2]);
    }
    const largestBoundaryLoop = g => {
      const tris = grpTris[g] || [], keys = new Map(), vidW = new Map(), ecnt = new Map();
      for (let i = 0; i < tris.length; i++) {
        const v = tris[i];
        if (vidW.has(v)) continue;
        const key = `${Math.round(furPos.getX(v)*2000)},${Math.round(furPos.getY(v)*2000)},${Math.round(furPos.getZ(v)*2000)}`;
        if (!keys.has(key)) keys.set(key, v);
        vidW.set(v, keys.get(key));
      }
      for (let i = 0; i < tris.length; i += 3) {
        const a = vidW.get(tris[i]), b = vidW.get(tris[i + 1]), c = vidW.get(tris[i + 2]);
        for (const [u, v] of [[a, b], [b, c], [c, a]]) {
          const ek = u < v ? `${u},${v}` : `${v},${u}`;
          ecnt.set(ek, (ecnt.get(ek) || 0) + 1);
        }
      }
      const adj = new Map();
      for (const [ek, cnt] of ecnt) {
        if (cnt !== 1) continue;
        const [u, v] = ek.split(',').map(Number);
        if (!adj.has(u)) adj.set(u, []);
        if (!adj.has(v)) adj.set(v, []);
        adj.get(u).push(v); adj.get(v).push(u);
      }
      const seen = new Set(); let best = [];
      for (const u of adj.keys()) {
        if (seen.has(u)) continue;
        const stack = [u], loop = []; seen.add(u);
        while (stack.length) {
          const cur = stack.pop(); loop.push(cur);
          for (const nb of adj.get(cur)) if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
        }
        if (loop.length > best.length) best = loop;
      }
      return best;
    };
    // Sample the same shoulder and elbow bands after the Hermite chest compression.
    const shoulder = {}, hip = {};
    for (const s of ['L', 'R']) {
      const loop0 = largestBoundaryLoop('Front' + s).filter(v => furPos.getY(v) >= 0.256);
      const set = new Set(loop0);
      for (let i = 0; i < furPos.count; i++) {
        if (furPart[i] === 'Front' + s && furPos.getY(i) >= 0.276) set.add(i);
      }
      shoulder[s] = [...set];
      hip[s] = largestBoundaryLoop('Haunch' + s);
    }
    const tailRoot = largestBoundaryLoop('Tail');
    const edgeSets = { upperArmL: [], upperArmR: [], elbowL: [], elbowR: [], wristL: [], wristR: [] };
    const seenEdge = new Set();
    for (let t = 0; t < furIdx.length; t += 3) {
      const vs = [furIdx[t], furIdx[t + 1], furIdx[t + 2]];
      for (const [a, b] of [[vs[0], vs[1]], [vs[1], vs[2]], [vs[2], vs[0]]]) {
        const pa = furPart[a];
        if (pa !== furPart[b] || (pa !== 'FrontL' && pa !== 'FrontR')) continue;
        const ek = a < b ? `${a},${b}` : `${b},${a}`;
        if (seenEdge.has(ek)) continue;
        seenEdge.add(ek);
        const midY = 0.5 * (furPos.getY(a) + furPos.getY(b));
        const restLen = Math.hypot(furPos.getX(a)-furPos.getX(b), furPos.getY(a)-furPos.getY(b), furPos.getZ(a)-furPos.getZ(b));
        const s = pa.endsWith('L') ? 'L' : 'R';
        if (midY > .224 && midY <= .30) {
          // The separate Walk collar is longer than the fused bib even
          // before skinning. Use each bind's own lengths at that endpoint.
          const p = fur.geometry.attributes.position;
          const walkLen = Math.hypot(p.getX(a)-p.getX(b), p.getY(a)-p.getY(b), p.getZ(a)-p.getZ(b));
          edgeSets['upperArm' + s].push([a, b, restLen, walkLen]);
        } else if (midY >= 0.145 && midY <= 0.224) edgeSets['elbow' + s].push([a, b, restLen]);
        else if (midY >= 0.06 && midY < 0.145) edgeSets['wrist' + s].push([a, b, restLen]);
      }
    }
    // Determine L/R halves of HindShins (56 verts per side = 7 rings x 8 verts)
    const shinPos = shin ? (shin.geometry.attributes.l2SeatPosition || shin.geometry.attributes.position) : null;
    const shinSide = { L: 0, R: 1 };
    if (shinPos && shinPos.count === 112) {
      let mx = 0; for (let i = 0; i < 56; i++) mx += shinPos.getX(i);
      if (mx > 0) { shinSide.L = 1; shinSide.R = 0; }
    }
    for (const s of ['L', 'R']) {
      if (!shoulder[s].length || !hip[s].length || !tailRoot.length || !edgeSets['elbow'+s].length || !edgeSets['wrist'+s].length) throw Error('Missing anatomical landmarks: '+s);
    }
    k.jointRig = { fur, cap, shin, grpTris, capTris, shoulder, hip, tailRoot, edgeSets, shinSide };
    if (gestures && !pawsOnly) {
      // Match physical rim copies by their shared Walk bind, never proximity
      // in the presented frame. A detached cap must remain detectable.
      const keys = new Map(), pairs = [];
      for (const mesh of [fur, cap]) {
        const { position, skinIndex } = mesh.geometry.attributes;
        for (const v of new Set(mesh.geometry.index.array)) {
          const name = mesh.skeleton.bones[skinIndex.getX(v)].name;
          if (!/^(Body|Haunch|RearPaw|Front|Tail)/.test(name)) continue;
          const key = [name, position.getX(v), position.getY(v), position.getZ(v)].join(',');
          if (mesh === fur) keys.set(key, v);
          else if (keys.has(key)) pairs.push([keys.get(key), v]);
        }
      }
      k.jointRig.pairs = pairs;
      // Independent of the closure caps: the bib and forelegs are a single
      // surface in the seated sculpt, but are separate pieces in the Walk.
      const chest = new Map(), seam = [];
      const bindKey = v => [furPos.getX(v), furPos.getY(v), furPos.getZ(v)].join(',');
      for (const v of new Set(furIdx)) if (furPart[v] === 'Body') chest.set(bindKey(v), v);
      for (const v of new Set(furIdx)) {
        if (!furPart[v].startsWith('Front')) continue;
        const bib = chest.get(bindKey(v));
        if (bib !== undefined) seam.push([v, bib]);
      }
      const hip = new Map(), hind = [], tail = [];
      for (const v of new Set(furIdx)) if (furPart[v].startsWith('Haunch')) hip.set(bindKey(v), v);
      for (const v of new Set(furIdx)) {
        const match = hip.get(bindKey(v));
        if (match === undefined) continue;
        if (furPart[v] === 'Tail') tail.push([v, match]);
        if (furPart[v] === 'Body' || furPart[v].startsWith('RearPaw')) hind.push([v, match]);
      }
      Object.assign(k.jointRig, {seam, hind, tail});
    }
  }
  k.catModel.traverse(n=>{if(n.isSkinnedMesh)n.skeleton.update();});
  const standAt = (t, attrs, i) => GardenCatPose.standAt
    ? GardenCatPose.standAt(t, attrs.l2SeatPosition, attrs.catAnatomy, i) : t;
  const paws={};
  for(const [name,markers] of Object.entries(k.gaitMarkers)) {
    const sum=new THREE.Vector3();let min=Infinity;
    for(const m of markers) {
      point.fromBufferAttribute(m.node.geometry.attributes.position,m.index);
      __catTestSkinVertex(m.node,m.index,point);
      if (m.node.l2stand && m.node.l2stand.value < 1) {
        const attrs = m.node.geometry.attributes;
        seated.fromBufferAttribute(attrs.l2SeatPosition, m.index);
        GardenCatPose.seatPoint(k.catPose, seated, attrs.catAnatomy, m.index);
        point.lerp(seated, 1 - standAt(m.node.l2stand.value, attrs, m.index));
      }
      point.applyMatrix4(m.node.matrixWorld).applyMatrix4(inverse);
      sum.add(point);min=Math.min(min,point.y-frame.position.y);
    }
    paws[name]={p:sum.divideScalar(markers.length).toArray(),min,vertices:markers.length};
  }
  if (pawsOnly) return paws;
  // Skin all vertices of Fur, Closures, and HindShins into catModel space (glTF model units)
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
  const capP = jr.cap ? skinMeshToModel(jr.cap) : null;
  const shinP = jr.shin ? skinMeshToModel(jr.shin) : null;

  let rimGap = 0, chestGap = 0, hindGap = 0, tailGap = 0;
  if (gestures) {
    for (const [f, c] of jr.pairs) {
      rimGap = Math.max(rimGap, Math.hypot(furP[3*f]-capP[3*c], furP[3*f+1]-capP[3*c+1], furP[3*f+2]-capP[3*c+2]));
    }
    const attrs = jr.fur.geometry.attributes, t = k.catPose.stand.value;
    if (t < 1) {
      // At rest this is the distance on the drawn skin. During a blend
      // isolate the seated contribution: the two Walk sides separate
      // intentionally and are joined by the individually tested caps.
      const seatVertex = (i, p) => {
        p.fromBufferAttribute(attrs.l2SeatPosition, i);
        GardenCatPose.seatPoint(k.catPose, p, attrs.catAnatomy, i);
        const w = standAt(t, attrs, i);
        return p.multiplyScalar(1 - w);
      };
      function seamGap(pairs) {
        let gap = 0;
        for (const [a, b] of pairs) gap = Math.max(gap, seatVertex(a, point).distanceTo(seatVertex(b, seated)));
        return gap;
      }
      chestGap = seamGap(jr.seam);
      hindGap = seamGap(jr.hind);
      tailGap = seamGap(jr.tail);
    }
  }

  // Build flat triangle buffer + AABBs for a closed part (Fur + Closure cap)
  const buildSurface = g => {
    const ft = jr.grpTris[g] || [], ct = jr.capTris[g] || [];
    const nTri = (ft.length + ct.length) / 3;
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
    if (capP) pushTris(ct, capP);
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

  // The signed-distance surfaces exist in the fully extended bind.
  // On the fused sculpt test actual shoulder, elbow and wrist edges.
  const extended = k.catPose.stand.value === 1;
  const bodySurf = extended && buildSurface('Body');
  const joints = {};
  const maxOutside = (verts, arr, surf) => {
    let m = -Infinity;
    for (const vi of verts) {
      const sd = signedDistToSurface(arr[vi*3], arr[vi*3+1], arr[vi*3+2], surf);
      if (sd > m) m = sd;
    }
    return m;
  };
  const maxEdgeStretch = edges => {
    let m = 0;
    for (const [a, b, rest, walk] of edges) {
      const l0 = walk === undefined ? rest : rest + k.catPose.stand.value * (walk - rest);
      const l = Math.hypot(furP[a*3]-furP[b*3], furP[a*3+1]-furP[b*3+1], furP[a*3+2]-furP[b*3+2]);
      if (l - l0 > m) m = l - l0;
    }
    return m;
  };
  for (const s of ['L', 'R']) {
    joints['elbow' + s] = maxEdgeStretch(jr.edgeSets['elbow' + s]);
    joints['wrist' + s] = maxEdgeStretch(jr.edgeSets['wrist' + s]);
    if (!extended) {
      joints['shoulder' + s] = maxEdgeStretch(jr.edgeSets['upperArm' + s]);
      continue;
    }
    joints['shoulder' + s] = Math.max(0, maxOutside(jr.shoulder[s], furP, bodySurf));
    const hipSd = maxOutside(jr.hip[s], furP, bodySurf);
    joints['hip' + s] = Math.max(0, hipSd);
    if (shinP) {
      const si = jr.shinSide[s];
      const haSurf = buildSurface('Haunch' + s);
      const rpSurf = buildSurface('RearPaw' + s);
      let r0Max = -Infinity;
      for (let i = 0; i < 8; i++) {
        const vi = si * 56 + i;
        const sdH = signedDistToSurface(shinP[vi*3], shinP[vi*3+1], shinP[vi*3+2], haSurf);
        const sdB = signedDistToSurface(shinP[vi*3], shinP[vi*3+1], shinP[vi*3+2], bodySurf);
        const sdU = Math.min(sdH, sdB);
        if (sdU > r0Max) r0Max = sdU;
      }
      joints['thigh' + s] = Math.max(0, r0Max);
      joints['thighEmbed' + s] = r0Max;
      let r6Max = -Infinity;
      for (let i = 0; i < 8; i++) {
        const vi = si * 56 + 48 + i;
        const sdP = signedDistToSurface(shinP[vi*3], shinP[vi*3+1], shinP[vi*3+2], rpSurf);
        if (sdP > r6Max) r6Max = sdP;
      }
      joints['ankle' + s] = Math.max(0, r6Max);
      joints['ankleEmbed' + s] = r6Max;
      // Hind knee (rings 1-2-3) & hock (rings 3-4-5) longitudinal edge lengths
      const ringEdgeMax = rings => {
        let mx = 0;
        for (const r of rings) for (let c = 0; c < 8; c++) {
          const a = (si*56 + r*8 + c)*3, b = (si*56 + (r+1)*8 + c)*3;
          const d = Math.hypot(shinP[a]-shinP[b], shinP[a+1]-shinP[b+1], shinP[a+2]-shinP[b+2]);
          if (d > mx) mx = d;
        }
        return mx;
      };
      joints['kneeEdge' + s] = ringEdgeMax([1, 2]);
      joints['hockEdge' + s] = ringEdgeMax([3, 4]);
    }
  }
  if (extended) joints.tailRoot = Math.max(0, maxOutside(jr.tailRoot, furP, bodySurf));

  if (gestures) return { paws, rimGap, rimPairs: jr.pairs.length, chestGap, chestPairs: jr.seam.length,
    hindGap, hindPairs: jr.hind.length, tailGap, tailPairs: jr.tail.length, joints };
  return {kind,x:k.x,z:k.z,yaw:k.yaw,phase:k.catWalkAction.time/k.catWalkAction.getClip().duration,
    stand:k.catStand ?? (k.catWalkActive ? 1 : 0),active:k.catWalkActive,moving:k.moving,speed:k.catWalkSpeed,actual:k.catWalkActualSpeed,
    hz:k.catWalkAction.getEffectiveTimeScale()/k.catWalkAction.getClip().duration,
    stride:k.catWalkStride*k.catWalkScale*k.size,paws,joints};
}
module.exports = { measure, MAX_JOINT_GAP, MAX_SOCKET_EXPOSURE };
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
      const GAP_KEYS = ['shoulderL','shoulderR','elbowL','elbowR','wristL','wristR','hipL','hipR','thighL','thighR','ankleL','ankleR','tailRoot'];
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
            const frameMax = Math.max(...GAP_KEYS.map(k => row.joints[k] ?? 0));
            if(frameMax > worstGapSeen) {
              worstGapSeen = frameMax;
              await page.screenshot({path:f.path.join(out,kind+'-worst-joint.png')});
            }
          }
        }
        const slip=[],clearance=[],hz=[],cadence=[];
        const jointMax={}, jointWorstPhase={}, socketMaxEmbed={thighL:-Infinity,thighR:-Infinity,ankleL:-Infinity,ankleR:-Infinity};
        const edgeSeries={kneeEdgeL:[],kneeEdgeR:[],hockEdgeL:[],hockEdgeR:[]};
        for(const gk of GAP_KEYS){jointMax[gk]=0;jointWorstPhase[gk]=0;}
        for(let i=1;i<rows.length;i++) {
          const a=rows[i-1],b=rows[i];if(!a.moving || !b.moving)continue;
          const advance=(b.phase-a.phase+1)%1, traveled=Math.hypot(b.x-a.x,b.z-a.z);
          cadence.push(Math.abs(advance*b.stride-traveled));hz.push(b.hz);
          if(b.stand === 1 && b.joints) {
            for(const gk of GAP_KEYS) {
              const val = b.joints[gk] ?? 0;
              if(val > jointMax[gk]) { jointMax[gk] = val; jointWorstPhase[gk] = b.phase; }
            }
            for(const ek of Object.keys(socketMaxEmbed)) {
              const v = b.joints[ek.replace(/(L|R)$/, 'Embed$1')];
              if(Number.isFinite(v) && v > socketMaxEmbed[ek]) socketMaxEmbed[ek] = v;
            }
            for(const ek of Object.keys(edgeSeries)) {
              if(Number.isFinite(b.joints[ek])) edgeSeries[ek].push(b.joints[ek]);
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
          if(!vals.length) continue;
          const sorted = [...vals].sort((x,y)=>x-y);
          const med = sorted[Math.floor(sorted.length/2)];
          hindEdgeSpan[ek] = { median: med, max: sorted.at(-1), excessOverMedian: sorted.at(-1) - med };
        }
        const maxJointGap = Math.max(...GAP_KEYS.map(gk => jointMax[gk]));
        const worstJoint = GAP_KEYS.reduce((best, gk) => jointMax[gk] > jointMax[best] ? gk : best, GAP_KEYS[0]);
        const metrics={kind,samples:rows.length,contactSamples:slip.length,slip:f.summarize(slip),maxSlip:Math.max(...slip),
          minSoleHeight:Math.min(...clearance),maxSoleHeight:Math.max(...clearance),cadenceError:Math.max(...cadence),hz:f.summarize(hz),
          maxJointGap,worstJoint,worstJointPhase:jointWorstPhase[worstJoint],joints:jointMax,jointWorstPhase,socketMaxEmbed,hindEdgeSpan,screenshots:nextShot};
        if(!evidenceOnly) {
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
            assert(sd <= MAX_SOCKET_EXPOSURE, `${kind}: hind shin socket ${sk} exposed (${sd.toFixed(4)} > ${MAX_SOCKET_EXPOSURE})`);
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
