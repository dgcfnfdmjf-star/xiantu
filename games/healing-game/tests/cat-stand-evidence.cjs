'use strict';

// Local, synthetic chapter-two scene. No debug hooks or camera changes ship.
// Set CAT_STAND_SITE for a single baseline. Set CAT_STAND_BASELINE to compare
// it with the working site. CAT_STAND_KIND=orange selects just the master.
// See docs/cat-stand/N1.md and N4.md for reproducible commands.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const out = f.path.resolve(process.env.CAT_STAND_OUT || f.path.join(f.repo, 'output/playwright/cat-stand'));
const labels = ['0%', '25%', '50%', '75%', '静止'];
const angles = ['侧面', '前侧', '后侧', '正面'];
const kinds = {orange: '橘猫', calico: '三花猫', black: '小煤球', tabby: '狸花猫'};
const views = [-90, -43, -142, 0];
const frame = {width: 972, height: 648, span: 1.62, y: .45, z: -.11};
const root = process.env.CAT_STAND_SITE || f.site;
const base = process.env.CAT_STAND_BASELINE;
const selected = process.env.CAT_STAND_KIND;
if (selected) assert(f.kinds.includes(selected),'CAT_STAND_KIND must be one of '+f.kinds.join(', '));

function install({frame, views}) {
  Object.defineProperty(document, 'hidden', {configurable:true, value:true});
  document.dispatchEvent(new Event('visibilitychange'));
  const T = THREE, renderer = __catTestRenderer, scene = new T.Scene();
  __catTestScene.traverse(o => { if (o.isLight) scene.add(o.clone()); });
  renderer.setPixelRatio(1);
  renderer.setSize(frame.width, frame.height, false);
  renderer.setClearColor(0x000000, 0);
  const camera = new T.OrthographicCamera(-frame.span/2, frame.span/2, frame.span/3, -frame.span/3, .01, 8);
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  // The game canvas can be opaque. Read RGBA from a dedicated render target
  // so black fur passes exactly the same mask test as a light coat.
  const targetBuffer = new T.WebGLRenderTarget(frame.width, frame.height);
  const rgba = new Uint8Array(frame.width*frame.height*4);
  const pixels = ctx.createImageData(frame.width, frame.height);

  // The seated-source GLBs have no static stand. Estimate one by removing
  // the periodic terms of the 48-key loop. Align soles to their support height.
  function meanStand(k) {
    const accum = [], morph = [];
    k.catModel.traverse(b => {
      if (b.isBone) accum.push({b, p:new T.Vector3(), q:new T.Vector4(0,0,0,0), s:new T.Vector3(), floor: Infinity});
      if (b.morphTargetInfluences?.length) morph.push({b, sum:b.morphTargetInfluences.map(()=>0)});
    });
    for (let i=0; i<48; i++) {
      GardenCatMotion.seek(k, 1.25, 1, i/48, 1);
      for (const a of accum) {
        const {position, quaternion:q, scale} = a.b;
        a.p.add(position);
        a.s.add(scale);
        const v = new T.Vector4(q.x, q.y, q.z, q.w);
        a.q.addScaledVector(v, a.q.dot(v) < 0 ? -1 : 1);
        a.floor = Math.min(a.floor, position.y);
      }
      for (const a of morph) a.b.morphTargetInfluences.forEach((v,j)=>a.sum[j]+=v);
    }
    for (const {b,p,q,s,floor} of accum) {
      b.position.copy(p.divideScalar(48));
      b.scale.copy(s.divideScalar(48));
      b.quaternion.set(...q.normalize().toArray());
      if (/Paw/.test(b.name)) {
        b.position.y = floor;
        b.quaternion.identity();
      }
    }
    for (const {b,sum} of morph) sum.forEach((v,i)=>b.morphTargetInfluences[i]=v/48);
    GardenCatPose.blend(k.catPose, 1);
  }

  function geometry(k) {
    const shoulders = [], hips = [], pitch = {}, points = [], edges = [];
    const v = new T.Vector3();
    const body = /^(Body|Spine|Chest|Pelvis)$/;
    k.catModel.traverse(b => {
      if (!b.isBone) return;
      const p = v.setFromMatrixPosition(b.matrixWorld);
      if (/^FrontUpper/.test(b.name)) shoulders.push(p.z);
      if (/^RearUpper/.test(b.name)) hips.push(p.z);
    });
    for (const mesh of k.catPose.parts) {
      if (!mesh.visible || !/^Watercolor fur/.test(mesh.material.name)) continue;
      const {position, skinIndex} = mesh.geometry.attributes;
      const {bones, boneMatrices} = mesh.skeleton;
      mesh.skeleton.update();
      bones.forEach((b, i)=>{
        if (!body.test(b.name)) return;
        const r = new T.Matrix4().fromArray(boneMatrices,16*i);
        pitch[b.name] = Math.atan2(-r.elements[9], r.elements[10])*180/Math.PI;
      });
      // The standing master identifies its torso explicitly. Exclude
      // neck and leg rings even when the chest drives their anchors.
      const torso = mesh.userData.charts?.Torso;
      if (k.catPose.bones.Spine && !torso) throw Error('Standing coat has no torso chart');
      const verts = [];
      for (let i=0; i<position.count; i++) {
        if (torso ? i<torso[0] || i>=torso[0]+torso[1] : !body.test(bones[skinIndex.getX(i)].name)) continue;
        __catTestSkinVertex(mesh, i, v.fromBufferAttribute(position, i)).applyMatrix4(mesh.matrixWorld);
        const p = {z:v.z, y:v.y};
        verts[i] = p;
        points.push(p);
      }
      const ids = mesh.geometry.index.array;
      for (let i=0; i<ids.length; i++) {
        const a=verts[ids[i]], b=verts[ids[i%3===2 ? i-2 : i+1]];
        if (a && b) edges.push([a,b]);
      }
    }
    if (shoulders.length !== 2 || hips.length !== 2 || !points.length) throw Error('Missing trunk or leg landmarks');
    // Intersect every eligible triangle edge with the sagittal ruler's
    // verticals. The upper envelope is independent of UV duplicates.
    function top(z) {
      let y=-Infinity;
      for (const [a,b] of edges) {
        if ((a.z>z) === (b.z>z)) continue;
        y=Math.max(y,a.y+(b.y-a.y)*(z-a.z)/(b.z-a.z));
      }
      if (!Number.isFinite(y)) throw Error('Missing dorsal section at z='+z);
      return y;
    }
    const s=(shoulders[0]+shoulders[1])/2, h=(hips[0]+hips[1])/2;
    const H=top(s), hip=top(h), rump=Math.min(...points.map(p=>p.z)), L=s-rump;
    const profile=Array.from({length:101},(_,i)=>{
      const u=i/100, z=h+(s-h)*u, y=top(z);
      return {z,y,delta:y-(hip+(H-hip)*u)};
    });
    const apex=profile.reduce((a,b)=>Math.abs(a.delta)>Math.abs(b.delta) ? a : b);
    return {L,H,ratio:L/H,arch:apex.delta/H,angle:Math.atan2(H-hip,s-h)*180/Math.PI,
      pitch,withers:Math.max(...profile.slice(67).map(a=>a.y)),s,h,hip,rump,apex,profile};
  }

  let current;
  window.freezeCat = ({kind, phase}) => {
    const k = __kittens.list.find(a=>a.kind.id===kind && a.catPose);
    if (current !== k) {
      if (current) scene.remove(current.catModel);
      scene.add(k.catModel);
      current = k;
      k.state = 'idle';
      k.phase = k.curl = k.crouch = k.catLookYaw = k.catLookPitch = k.catBank = k.catInterest = 0;
    }
    GardenCatMotion.seek(k,1.25,phase==='seat' ? 0 : 1,typeof phase==='number'?phase:0,phase==='seat'?0:1);
    if (phase==='stand') {
      if (k.catPose.bones.Spine) {
        for (const skeleton of k.catSkeletons) skeleton.pose();
        const head=k.catPose.head;
        if (head.userData.stand) head.position.fromArray(head.userData.stand);
        GardenCatPose.blend(k.catPose,1);
      } else meanStand(k);
    }
    scene.updateMatrixWorld(true);
    if (phase!=='seat') return geometry(k);
  };
  // Inspect a complete stride on the actual game rig. At four evenly
  // spaced phases alone a two-beat wave can miss its maximum by 100%.
  window.gaitCycle = () => {
    const k=current, data=[], b=k.catPose.bones;
    for (let i=0;i<48;i++) {
      GardenCatMotion.seek(k,1.25,1,i/48,1);
      scene.updateMatrixWorld(true);
      const shoulder=(b.FrontUpperL.matrixWorld.elements[13]+b.FrontUpperR.matrixWorld.elements[13])/2;
      const hip=(b.RearUpperL.matrixWorld.elements[13]+b.RearUpperR.matrixWorld.elements[13])/2;
      const {pitch,arch,angle}=geometry(k);
      data.push({phase:i/48,shoulder,hip,pitch,arch,angle});
    }
    return data;
  };
  window.takeView = ({i,seat})=>{
    const theta=views[i]*Math.PI/180;
    const target=new T.Vector3(0,frame.y,seat?0:frame.z);
    camera.position.copy(target).add(new T.Vector3(3*Math.sin(theta),0,3*Math.cos(theta)));
    camera.lookAt(target);
    renderer.setRenderTarget(targetBuffer);
    renderer.render(scene,camera);
    renderer.readRenderTargetPixels(targetBuffer,0,0,frame.width,frame.height,rgba);
    renderer.setRenderTarget(null);
    const stride=frame.width*4;
    for (let r=0;r<frame.height;r++) pixels.data.set(rgba.subarray(r*stride,(r+1)*stride),(frame.height-1-r)*stride);
    ctx.putImageData(pixels,0,0);
    return canvas.toDataURL('image/png').split(',')[1];
  };
}

async function capture(browser, site, dest, coats, reference=false) {
  const s = await f.server({root:site, spawnSequence:[...f.kinds,...f.kinds]});
  const t = await f.fresh(browser,{mobile:false,randomSeed:638471});
  const p = t.page, report = {};
  f.fs.mkdirSync(dest,{recursive:true});
  try {
    p.setDefaultTimeout(150000);
    p.setDefaultNavigationTimeout(150000);
    await p.setViewportSize({width:640,height:480});
    console.log('Loading chapter two from',site);
    await f.start(t,s.url+'?level=2&mute=1');
    await p.waitForFunction(ids=>ids.every(id=>__kittens.list.some(k=>k.kind.id===id && k.catPose)),coats);
    await p.evaluate(install,{frame,views});
    for (const kind of coats) {
      console.log('Capturing',kind);
      const records=report[kind]=[];
      const phases=reference && kind!=='orange' ? ['seat'] : ['seat',0,.25,.5,.75,'stand'];
      for (const phase of phases) {
        if (phase==='stand' && base && !reference) {
          const curve=await p.evaluate(()=>gaitCycle());
          f.fs.writeFileSync(f.path.join(dest,kind+'-cycle.json'),JSON.stringify(curve,null,2)+'\n');
        }
        const data=await p.evaluate(args=>freezeCat(args),{kind,phase});
        if (data) records.push({phase,...data});
        for (let i=0;i<(phase==='stand' || reference && phase!=='seat' ? 1 : views.length);i++) {
          const png=await p.evaluate(args=>takeView(args),{i,seat:phase==='seat'});
          f.fs.writeFileSync(f.path.join(dest,kind+'-'+phase+'-'+i+'.png'),Buffer.from(png,'base64'));
        }
      }
      if (records.length) console.table(records.map(({phase,L,H,ratio,arch,angle,pitch})=>({kind,phase,L,H,ratio,arch,angle,...pitch})));
    }
    assert.deepEqual(t.errors,[]);
    assert.deepEqual(t.external,[]);
    f.fs.writeFileSync(f.path.join(dest,'measurements.json'),JSON.stringify(report,null,2)+'\n');
    return report;
  } finally { await t.context.close(); await s.close(); }
}

const read = (dir,kind,phase,i) => 'data:image/png;base64,' +
  f.fs.readFileSync(f.path.join(dir,kind+'-'+phase+'-'+i+'.png')).toString('base64');

async function ruler(browser, dest, records, source, kind, heading) {
  const p=await browser.newPage();
  const images=records.map(row=>read(source,kind,row.phase,0));
  const bytes=await p.evaluate(async ({records,images,frame,labels,heading})=>{
    const canvas=document.createElement('canvas'), c=canvas.getContext('2d');
    canvas.width=1620;
    canvas.height=1850;
    const ink='#212c42', mute='#535e70', teal='#046459', red='#b12e22';
    const text=(s,x,y,size,color=ink,bold=false)=>{
      c.fillStyle=color;
      c.font=(bold?'700 ':'400 ')+size+'px "Noto Sans CJK SC", sans-serif';
      c.fillText(s,x,y);
    };
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const line=(x,y,x2,y2,color,w=2,dash=[])=>{
      c.beginPath();c.setLineDash(dash);c.moveTo(x,y);c.lineTo(x2,y2);
      c.strokeStyle=color;c.lineWidth=w;c.stroke();c.setLineDash([]);
    };
    const dot=(x,y,color)=>{
      c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fillStyle=color;c.fill();
    };
    rect(0,0,canvas.width,canvas.height,'#f6f3ee');
    text(heading,55,75,46,ink,true);
    text('同尺度正交侧视　 /　沿 +Z 向右　 /　长度单位 m　 /　正倾角表示肩高于髋',58,127,25,mute);
    for (const [i,row] of records.entries()) {
      c.save();
      c.translate(55+i%2*770,161+Math.floor(i/2)*553);
      rect(0,0,743,530,'#fffcf7');
      const img=new Image();
      img.src=images[i];await img.decode();
      const w=700, h=w*frame.height/frame.width, k=w/frame.span;
      const X=z=>375+k*(z-frame.z), Y=y=>30+h/2-k*(y-frame.y);
      text(labels[i],25,48,30,ink,true);
      text('L/H  '+row.ratio.toFixed(3)+'      κ  '+row.arch.toFixed(3)+'      倾角  '+row.angle.toFixed(2)+'°',160,46,24,mute);
      for (let t=0;t<=9;t++) line(28,Y(.1*t),715,Y(.1*t),'#eae4dc',1.2);
      c.drawImage(img,25,30,w,h);
      const s=X(row.s), g=X(row.h), r=X(row.rump), a=X(row.apex.z);
      const hip=Y(row.hip), shoulder=Y(row.H), ground=Y(0);
      line(28,ground,715,ground,'#acaba6');
      line(s,shoulder,s,ground+35,teal,2,[5,4]);
      line(r,hip,r,ground+35,teal,2,[5,4]);
      line(r,ground+23,s,ground+23,teal,3);
      dot(r,ground+23,teal);dot(s,ground+23,teal);
      text('L  '+row.L.toFixed(3),(r+s)/2-46,ground+55,22,teal,true);
      line(s,shoulder,644,shoulder,teal,2,[5,4]);
      line(644,shoulder,644,ground,teal,3);
      dot(644,shoulder,teal);dot(644,ground,teal);
      text('H',658,ground-76,21,teal,true);
      text(row.H.toFixed(3),658,ground-40,22,teal,true);
      line(g,hip,s,shoulder,ink,3,[6,4]);
      for (let j=1;j<row.profile.length;j++) {
        const q=row.profile[j-1], b=row.profile[j];
        line(X(q.z),Y(q.y),X(b.z),Y(b.y),red,3.5);
      }
      dot(g,hip,ink);dot(s,shoulder,ink);
      line(a,Y(row.apex.y),a,Y(row.apex.y-row.apex.delta),red,4);
      dot(a,Y(row.apex.y),red);
      c.restore();
    }
    c.save();c.translate(825,1267);
    rect(0,0,743,530,'#e6eee9');
    text('怎样读标尺',42,69,33,ink,true);
    text('L　从臀部后缘到左右肩关节的中点',42,136,26,teal,true);
    text('H　从地面到肩关节正上方的躯干表面',42,187,26,teal,true);
    line(43,242,101,242,ink,3,[6,4]);
    text('肩、髋正上方两个背部点之间的连线',127,252,25,ink);
    line(43,297,101,297,red,4);
    text('剔除头与尾部后的躯干上轮廓',127,307,25,ink);
    text('κ 为背部偏离连线最远处的竖直距离除以 H。',42,380,25,mute);
    text('向上凸为正，向下凹为负。',42,423,25,mute);
    text('静止参考的构造方法见数据表。',42,482,25,mute);
    c.restore();
    return canvas.toDataURL('image/webp',.96).split(',')[1];
  },{records,images,frame,labels,heading});
  f.fs.writeFileSync(dest,Buffer.from(bytes,'base64'));
  await p.close();
}

// A cell contains a capture, or two captures for the seated outline audit.
// Compare at the original resolution without repositioning either mask.
async function sheet(browser, file, title, subtitle, columns, rows, cells) {
  const p=await browser.newPage();
  const {image, scores}=await p.evaluate(async ({title,subtitle,columns,rows,cells,frame})=>{
    const canvas=document.createElement('canvas'), c=canvas.getContext('2d');
    const dx=columns.length>2 ? 516 : 720, dy=dx*2/3;
    canvas.width=180+columns.length*dx;
    canvas.height=235+rows.length*dy;
    const label=(s,x,y,size,bold=false,color='#243549')=>{
      c.fillStyle=color;
      c.font=(bold?'700 ':'400 ')+size+'px "Noto Sans CJK SC", sans-serif';
      c.fillText(s,x,y);
    };
    c.fillStyle='#f6f3ee';
    c.fillRect(0,0,canvas.width,canvas.height);
    label(title,48,77,45,true);
    label(subtitle,49,128,26,false,'#505f69');
    columns.forEach((name,i)=>label(name,159+dx*i,188,30,true,'#176054'));
    const mask=document.createElement('canvas'), mc=mask.getContext('2d',{willReadFrequently:true});
    mask.width=frame.width;mask.height=frame.height;
    const scores=[];
    for (let j=0;j<rows.length;j++) {
      const y=209+dy*j;
      label(rows[j],34,y+dy/2,29,true);
      const row=[];
      for (let i=0;i<columns.length;i++) {
        const x=141+i*dx, [src,ref]=cells[j][i];
        const photo=new Image();
        photo.src=src;await photo.decode();
        c.fillStyle='#fffdf9';c.fillRect(x,y,dx-15,dy-10);
        c.drawImage(photo,x,y,dx-15,dy-10);
        if (!ref) continue;
        const old=new Image();
        old.src=ref;await old.decode();
        const rgba=img=>{
          mc.clearRect(0,0,mask.width,mask.height);
          mc.drawImage(img,0,0);
          return mc.getImageData(0,0,mask.width,mask.height);
        };
        const a=rgba(old).data, b=rgba(photo).data;
        const diff=mc.createImageData(mask.width,mask.height);
        let intersection=0,union=0;
        for (let k=3;k<a.length;k+=4) {
          const before=a[k]>=128, after=b[k]>=128;
          if (before&&after) intersection++;
          if (before||after) union++;
          if (before!==after) diff.data.set(before?[191,46,58,255]:[0,120,124,255],k-3);
        }
        if (!intersection) throw Error('Empty or disjoint silhouette');
        const IoU=intersection/union;
        mc.putImageData(diff,0,0);
        c.drawImage(mask,x,y,dx-15,dy-10);
        label((100*IoU).toFixed(2)+'%',x+16,y+38,24,true);
        row.push({intersection,union,IoU});
      }
      if (row.length) scores.push(row);
    }
    return {scores,image:canvas.toDataURL('image/webp',.95).split(',')[1]};
  },{title,subtitle,columns,rows,cells,frame});
  f.fs.writeFileSync(f.path.join(out,file+'.webp'),Buffer.from(image,'base64'));
  await p.close();
  return scores;
}

function audit(kind, records, masks, dir) {
  const cycle=JSON.parse(f.fs.readFileSync(f.path.join(dir,kind+'-cycle.json')));
  const stand=records[4];
  // Project onto two weight transfers per stride to estimate amplitude
  // and phase, independent of the clip's first frame and local origin.
  function wave(joint) {
    let x=0,y=0;
    for (const r of cycle) {
      const a=r.phase*Math.PI*4;
      x+=r[joint]*Math.cos(a); y+=r[joint]*Math.sin(a);
    }
    return {amplitude:2*Math.hypot(x,y)/cycle.length/stand.H,phase:Math.atan2(y,x)/(2*Math.PI)};
  }
  const shoulder=wave('shoulder'), hip=wave('hip');
  const maxPitch=Math.max(...cycle.flatMap(r=>Object.values(r.pitch).map(Math.abs)));
  const lag=(hip.phase-shoulder.phase+1)%1;
  return {kind,ratio:stand.ratio,standArch:stand.arch,shoulderBob:shoulder.amplitude,
    hipBob:hip.amplitude,lag,maxPitch,minimumIoU:Math.min(...masks.map(a=>a.IoU))};
}

async function compare(b,coats,old,dir,report) {
  if (coats.includes('orange')) {
    await ruler(b,f.path.join(out,'orange-ruler.webp'),report.orange,dir,'orange','橘猫　 /　站姿绑定后的背线');
    await sheet(b,'comparison','橘猫　 /　站姿与行走对照',
      '同尺度正交侧视　 /　原版静止参考为全周期均值，B 档静止图为无动画站姿',
      ['原版　685a8ea','B 档'],labels,report.orange.map(row=>[old,dir].map(src=>[read(src,'orange',row.phase,0)])));
  }
  for (const kind of coats) {
    const rows=report[kind].slice(0,4);
    await sheet(b,kind,kinds[kind]+'　 /　四个行走相位',
      '同一相位依次转动正交相机　 /　前进方向为 +Z　 /　四个视角共用相同尺度',
      angles,labels.slice(0,4),rows.map(r=>views.map((_,i)=>[read(dir,kind,r.phase,i)])));
  }
  const masks=await sheet(b,'seated','坐姿轮廓重合度　 /　IoU',
    '同一原点与尺度　 /　红色为仅原版覆盖的区域，蓝绿色为仅 B 档覆盖的区域',
    angles,coats.map(k=>kinds[k]),coats.map(kind=>views.map((_,i)=>[read(dir,kind,'seat',i),read(old,kind,'seat',i)])));
  const summary=coats.map((kind,i)=>audit(kind,report[kind],masks[i],dir));
  f.fs.writeFileSync(f.path.join(out,'audit.json'),JSON.stringify({summary,views,masks},null,2)+'\n');
  console.table(summary);
  for (const r of summary) {
    for (const row of report[r.kind].slice(0,4)) {
      assert(row.arch>=-.02 && row.arch<=.05,r.kind+' '+row.phase+' arch '+row.arch);
      assert(row.angle>=-3 && row.angle<=4,r.kind+' '+row.phase+' tilt '+row.angle);
    }
    assert(Math.abs(r.ratio-1.28)<.005,r.kind+' standing L/H '+r.ratio);
    assert(r.maxPitch<=2.001,r.kind+' spine pitch '+r.maxPitch);
    assert(Math.abs(r.shoulderBob-.025)<.0005 && Math.abs(r.hipBob-.025)<.0005,r.kind+' bob');
    assert(Math.abs(r.lag-.30)<.005,r.kind+' phase lag '+r.lag);
    assert(r.minimumIoU>=.95,r.kind+' seated IoU '+r.minimumIoU);
  }
}

async function main() {
  const b = await f.browser();
  try {
    if (!base) {
      const dest=f.path.join(out,'base');
      const records=(await capture(b,root,dest,['orange'])).orange;
      await ruler(b,f.path.join(out,'baseline.webp'),records,dest,'orange','橘猫　 /　原版行走与静止参考');
      return;
    }
    const coats=selected?[selected]:f.kinds;
    const old=f.path.join(out,'reference'), dir=f.path.join(out,'candidate');
    await capture(b,base,old,coats,true);
    const report=await capture(b,root,dir,coats);
    await compare(b,coats,old,dir,report);
  } finally { await b.close(); }
}

main().catch(err=>{console.error(err);process.exitCode=1;});
