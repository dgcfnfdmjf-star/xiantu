'use strict';
// Headless chapter-two evidence. Same camera for both versions. Use the
// shipping surface, skin, blink and shell shaders, with a neutral studio rig.
// All changes to lighting and framing live exclusively in this fixture.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');
const {measure,checkSurface} = require('./cat-gait-browser.cjs');
const {checkRimsAndPaws} = require('./cat-walk-browser.cjs');
const out = f.path.resolve(process.env.CAT_CUTE_OUT || f.path.join(f.repo,'output/playwright/cute/screens'));
f.fs.mkdirSync(out,{recursive:true});

function studio(kinds) {
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
  const T = THREE, scene = new T.Scene(), renderer = __catTestRenderer;
  const camera = new T.OrthographicCamera(-1,1,1,-1,.01,15);
  const cats = Object.fromEntries(kinds.map(kind => [kind,__kittens.list.find(k=>k.kind.id===kind && k.catPose)]));
  const backdrop = document.createElement('canvas');
  backdrop.width = 1024; backdrop.height = 768;
  const ctx = backdrop.getContext('2d');
  const wash = ctx.createRadialGradient(500,476,80,500,476,695);
  wash.addColorStop(0,'#53475c'); wash.addColorStop(1,'#201c2c');
  ctx.fillStyle = wash;
  ctx.fillRect(0,0,1024,768);
  scene.background = new T.CanvasTexture(backdrop);
  scene.add(new T.HemisphereLight(0xfff8f2,0xffdfed,.60));
  function light(color,power,x,y,z) {
    const sun = new T.DirectionalLight(color,power);
    sun.position.set(x,y,z);
    scene.add(sun);
  }
  light(0xffebe2,.82,-2,3,2);
  light(0xffd9c9,.61,2,2,-2);
  renderer.setPixelRatio(1);
  for (const k of Object.values(cats)) {
    k.state = 'idle';
    k.phase = k.curl = k.crouch = k.catLookYaw = k.catLookPitch = k.catBank = k.catInterest = 0;
    const base = k.catModel.parent;
    scene.add(base);
    base.scale.setScalar(1);
    base.position.set(0,0,0);
  }
  function pose(kind,phase) {
    Object.entries(cats).forEach(([id,k]) => {
      k.catModel.parent.visible = id === kind;
      if (id===kind) GardenCatMotion.seek(k,1.25,phase===null?0:1,phase||0,phase===null?0:1);
    });
  }
  function frame(angle,elevation,height,aspect,center) {
    const a = angle*Math.PI/180, e = elevation*Math.PI/180;
    camera.position.set(4*Math.cos(e)*Math.sin(a),center[1]+4*Math.sin(e),center[2]+4*Math.cos(e)*Math.cos(a));
    camera.lookAt(...center);
    camera.top = height/2; camera.right = height*aspect/2;
    camera.bottom = -camera.top; camera.left = -camera.right;
    camera.updateProjectionMatrix();
  }
  window.profileCoats = () => {
    const report = {};
    renderer.setSize(200,150,false);
    frame(19,11,1.14,4/3,[0,.42,0]);
    scene.background = null;
    for (const [kind,k] of Object.entries(cats)) {
      const draws = {}, {parts,blink} = k.catPose;
      if (!blink) throw Error(kind+' no active eye batch');
      pose(kind,null);
      for (const tier of ['high','mid','low']) {
        GardenCatFur.setTier(tier,{persist:false});
        renderer.render(scene,camera);
        draws[tier] = renderer.info.render.calls;
      }
      const mesh = parts[0], {position,catAnatomy} = mesh.geometry.attributes;
      let iris = 0;
      for (let i=0;i<position.count;i++) if (catAnatomy.getX(i)<0) iris++;
      // Observe an actual blink in the pixels, independent of the lid uniform.
      const gl = renderer.getContext();
      function read(lid) {
        GardenCatPose.blink(k.catPose,lid);
        renderer.render(scene,camera);
        const data = new Uint8Array(200*150*4);
        gl.readPixels(0,0,200,150,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return data;
      }
      const a = read(0),b = read(1),c = read(0);
      let changed=0, restored=true;
      for (let i=0;i<a.length;i+=4) {
        if (Math.abs(a[i]-b[i])>20) changed++;
        if (Math.abs(a[i]-c[i])>1) restored=false;
      }
      const torso = mesh.userData.charts.Torso;
      const {bones} = k.catPose, p = new T.Vector3();
      let peakArch = 0;
      for (let step=0;step<48;step++) {
        pose(kind,step/48);
        scene.updateMatrixWorld(true);
        mesh.skeleton.update();
        const rows = [];
        for (let i=torso[0]+1;i<torso[0]+torso[1]-1;i+=torso[2]) {
          let y = -Infinity, z;
          for (let j=i;j<i+torso[2];j++) {
            __catTestSkinVertex(mesh,j,p.fromBufferAttribute(position,j));
            if (p.y>y) { y=p.y; z=p.z; }
          }
          rows.push({y,z});
        }
        const nearest = z => rows.reduce((a,b)=>Math.abs(a.z-z)<Math.abs(b.z-z)?a:b);
        const hip=nearest(bones.Pelvis.position.z),shoulder=nearest(bones.Chest.position.z);
        for (const pt of rows.filter(r=>r.z>=hip.z && r.z<=shoulder.z)) {
          const chord = hip.y+(pt.z-hip.z)*(shoulder.y-hip.y)/(shoulder.z-hip.z);
          peakArch = Math.max(peakArch,Math.abs(pt.y-chord)/shoulder.y);
        }
      }
      report[kind]={draws,irisVertices:iris,blinkPixels:changed,restored,frames:48,peakArch};
    }
    scene.background = new T.CanvasTexture(backdrop);
    return report;
  };
  window.shoot = ({kind,phase=null,angle=0,elevation=6,tier='low',white=false}) => {
    const group = kind==='all';
    const w = group?1600:900, h = group?610:820;
    renderer.setSize(w,h,false);
    GardenCatFur.setTier(tier,{persist:false});
    if (group) {
      Object.values(cats).forEach((k,i)=>{
        k.catModel.parent.visible=true;
        k.catModel.parent.position.x=(i-1.5)*.70;
        GardenCatMotion.seek(k,1.25,0,0,0);
      });
    } else pose(kind,phase);
    const height = group?1.13:phase===null?1.03:1.29;
    frame(angle,elevation,height,w/h,[0,phase===null?.43:.398,phase===null?.04:-.038]);
    const originals = [];
    if (white) cats[kind].catModel.traverse(o=>{
      if (o.isMesh) {
        originals.push([o,o.material]);
        const m = o.material.clone();
        m.onBeforeCompile = o.material.onBeforeCompile;
        m.customProgramCacheKey = ()=>'kitten-clay';
        m.map = null; m.emissiveMap = null;
        m.color.setHex(0xeee6db);
        m.emissive.setHex(0);
        o.material = m;
      }
    });
    renderer.render(scene,camera);
    const image = renderer.domElement.toDataURL('image/webp',.96).split(',')[1];
    for (const [o,mat] of originals) {o.material.dispose();o.material=mat;}
    return image;
  };
}

async function capture(browser,root,baseline) {
  const server=await f.server({root,spawnSequence:[...f.kinds,...f.kinds]});
  const test=await f.fresh(browser,{mobile:true,randomSeed:638471});
  const {page}=test;
  const shaderErrors=[];
  page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text())) shaderErrors.push(m.text().slice(0,1800));});
  try {
    page.setDefaultTimeout(150000);
    page.setDefaultNavigationTimeout(150000);
    await page.addInitScript({content:'window.walkProbe = '+measure.toString()});
    await f.start(test,server.url+'?level=2&mute=1');
    await page.waitForFunction(kinds=>kinds.every(id=>__kittens.list.some(k=>k.kind.id===id && k.catPose)),f.kinds);
    if (!baseline) {
      await page.waitForTimeout(1200);
      await page.screenshot({path:f.path.join(out,'10-game.png')});
    }
    if (!baseline) {
      for (const id of f.kinds) {
        const r = await page.evaluate(checkRimsAndPaws,id);
        console.log(JSON.stringify(r));
        assert(r.tailClearance>.25 && r.tailRadius<=.71, id+' tail sweep');
        assert.deepEqual(Object.values(r.paws),Array(4).fill({toes:4,pads:5}));
        for (const sample of r.samples) {
          checkSurface(sample,id);
          assert(sample.maxSocket<=0);
        }
      }
    }
    await page.evaluate(studio,f.kinds);
    if (!baseline) {
      const report = await page.evaluate(()=>profileCoats());
      console.log(JSON.stringify(report,null,2));
      assert.deepEqual(shaderErrors,[]);
      for(const r of Object.values(report)) {
        assert.deepEqual(r.draws,{high:2,mid:2,low:1});
        assert(r.irisVertices>80 && r.blinkPixels>20 && r.restored);
        assert(r.peakArch>0 && r.peakArch<=.06);
      }
    }
    async function shot(name,kind,options={}) {
      const data=await page.evaluate(o=>shoot(o),{kind,...options});
      const bytes=Buffer.from(data,'base64');
      assert(bytes.length>3000);
      f.fs.writeFileSync(f.path.join(out,name+'.webp'),bytes);
      console.log(name,bytes.length);
    }
    await shot(baseline?'01-before':'02-tabby','tabby');
    await shot(baseline?'06-before-walk':'07-tabby-walk','tabby',{angle:-90,phase:.25,elevation:4});
    if (!baseline) {
      await shot('03-orange','orange',{angle:22});
      await shot('04-calico','calico',{angle:-16});
      await shot('05-black','black',{angle:10});
      await shot('08-rear','tabby',{angle:-139,phase:.75,elevation:18});
      await shot('M1-clay','orange',{angle:38,phase:.08,white:true});
      await shot('09-family','all',{tier:'mid'});
    }
    assert.deepEqual(shaderErrors,[]);
    assert.deepEqual(test.errors,[]);
    assert.deepEqual(test.external,[]);
  } finally { await test.context.close(); await server.close(); }
}

(async()=>{
  const browser=await f.browser();
  try {
    await capture(browser,f.site,false);
    if (process.env.CAT_CUTE_BASELINE) await capture(browser,process.env.CAT_CUTE_BASELINE,true);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
