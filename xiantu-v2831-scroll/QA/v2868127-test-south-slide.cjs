'use strict';
// V28.68.127 P0-3: South mountain hitbox shrink + concave V-notch tangent sliding anti-stuck verification.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=process.env.XIANTU_TEST_ROOT||path.resolve(__dirname,'..'),f=require('./v2858-dom-fixture.cjs')(root);
const run=s=>f.run(s);
for(const n of JSON.parse(fs.readFileSync(root+'/game-v2762.html','utf8').match(/var files=(\[[^;]+\]);/)[1]))f.load(n);

run("resetRuntimeState();player=createDefaultPlayer();currentRegion='south';applyWorldMapLayout('south',true);SCROLL_ART_V2831.wildScenes=SCROLL_ART_V2831.wildScenes||{};SCROLL_ART_V2831.wildScenes.south={naturalWidth:1484,naturalHeight:1060,complete:true};rebuildWorldColliders();");

// 1. Verify shrunk South mountain hitboxes free significant walkable space and clear Road[11] (820,610).
const areaStats=JSON.parse(run(`JSON.stringify((()=>{
 const s=WILD_SCENES_V286898.south,scaleX=FLAT_WORLD.width/s.width,scaleY=FLAT_WORLD.height/s.height,rActor=17;
 let blocked=0,total=0;
 for(let py=30;py<=1030;py+=10)for(let px=30;px<=1450;px+=10){
  total++;const wx=px*scaleX,wy=py*scaleY;
  if(FLAT_WORLD.colliders.some(c=>Math.hypot(wx-c.x,wy-c.y)<c.radius+rActor))blocked++;
 }
 const r11=wildSceneWorldV286898(820,610);
 const road11Clear=!FLAT_WORLD.colliders.some(c=>Math.hypot(r11.x-c.x,r11.y-c.y)<c.radius+rActor+4);
 return {blockedPct:+(blocked/total*100).toFixed(2),road11Clear};
})())`));
a(areaStats.blockedPct<38,`South blocked canvas shrunk well below old 44.3% (now ${areaStats.blockedPct}%)`);
a.equal(areaStats.road11Clear,true,'Road[11] (820,610) is clear of center_east_main collider');

// 2. Verify previously snagging South multi-rock V-notches now glide smoothly without getting stuck or penetrating.
const probes=[
 {name:'east_waterfall_notch',feet:[1205,353],dir:[0.95,0.30]},
 {name:'market_south_peak_notch',feet:[1063,645],dir:[0.30,-0.95]},
 {name:'center_east_upper_funnel',feet:[835,415],dir:[0.22,0.97]},
 {name:'center_east_main_notch',feet:[890,575],dir:[-0.78,-0.62]},
 {name:'cave_ridge_notch',feet:[1190,765],dir:[0.25,-0.97]},
 {name:'north_wall_notch',feet:[280,145],dir:[0.42,-0.91]},
 {name:'west_cliff_notch',feet:[100,815],dir:[-0.85,-0.52]}
];
const probeResults=JSON.parse(run(`JSON.stringify((()=>{
 const rActor=17,step=250*(1/30);
 const probes=${JSON.stringify(probes)};
 return probes.map(p=>{
  const start=wildSceneWorldV286898(p.feet[0],p.feet[1]);
  let x=start.x,y=start.y-rActor;
  if(FLAT_WORLD.colliders.some(c=>Math.hypot(x-c.x,y-c.y)<c.radius+rActor)){
   const safe=wildSceneSafePointV286898(x,y,rActor);if(safe){x=safe.x;y=safe.y;}
  }
  const startX=x,startY=y;
  const len=Math.hypot(p.dir[0],p.dir[1])||1,ux=p.dir[0]/len,uy=p.dir[1]/len;
  let stuckFrames=0,maxConsecStuck=0,curStuck=0,totalMoved=0,penetrated=false;
  for(let i=0;i<72;i++){
   const next=resolvePlayerMotionV2896(x,y,x+ux*step,y+uy*step,rActor);
   const d=Math.hypot(next.x-x,next.y-y);
   totalMoved+=d;
   if(d<0.2){stuckFrames++;curStuck++;if(curStuck>maxConsecStuck)maxConsecStuck=curStuck;}else curStuck=0;
   x=next.x;y=next.y;
   if(FLAT_WORLD.colliders.some(c=>Math.hypot(x-c.x,y-c.y)<c.radius+rActor-1e-4))penetrated=true;
  }
  const netMoved=+Math.hypot(x-startX,y-startY).toFixed(1);
  return {name:p.name,stuckFrames,maxConsecStuck,totalMoved:+totalMoved.toFixed(1),netMoved,penetrated};
 });
})())`));
for(const r of probeResults){
 a.equal(r.penetrated,false,`${r.name}: zero penetration`);
 a(r.totalMoved>60,`${r.name}: glides cleanly out of notch (moved ${r.totalMoved}u)`);
 a(r.netMoved>60,`${r.name}: makes real net progress without ping-pong (net ${r.netMoved}u)`);
 a(r.maxConsecStuck<12,`${r.name}: no sustained stuck freeze (maxConsecStuck=${r.maxConsecStuck})`);
}

// 3. Synthetic concave V-notch glides out obliquely, while exact single-circle head-on stays locked.
const synth=JSON.parse(run(`JSON.stringify((()=>{
 const saved=FLAT_WORLD.colliders;
 FLAT_WORLD.colliders=[{x:300,y:300,radius:26},{x:344,y:308,radius:26}];
 let x=316,y=248,moved=0,pen=false;
 for(let i=0;i<40;i++){
  const n=resolvePlayerMotionV2896(x,y,x+2.2,y+7.5,17);
  moved+=Math.hypot(n.x-x,n.y-y);x=n.x;y=n.y;
  if(FLAT_WORLD.colliders.some(c=>Math.hypot(x-c.x,y-c.y)<c.radius+17-1e-4))pen=true;
 }
 FLAT_WORLD.colliders=[{x:300,y:300,radius:20}];
 const headOn=resolvePlayerMotionV2896(250,300,340,300,17);
 FLAT_WORLD.colliders=saved;
 return {moved:+moved.toFixed(1),pen,headOn};
})())`));
a.equal(synth.pen,false,'synthetic V-notch zero penetration');
a(synth.moved>120,`synthetic asymmetric V-notch glides out smoothly (moved ${synth.moved}u)`);
a.equal(synth.headOn.y,300,'exact single-circle head-on keeps zero lateral drift');
a(synth.headOn.x<=263.01,'exact single-circle head-on stops at boundary');
console.log(`PASS v2868127 south colliders & tangent slide: blocked area ${areaStats.blockedPct}%, Road[11] clear, all ${probeResults.length} V-notch probes glide cleanly`);
