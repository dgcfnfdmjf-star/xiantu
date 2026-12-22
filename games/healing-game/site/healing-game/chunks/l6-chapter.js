if (window.__gardenChunks) window.__gardenChunks.injectCss("l6-chapter", "\n/* Chapter 6 \u300c\u96ea\u706f\u5f52\u6797\u300d: the shared island's controls stay; the level-1..3 tool modes are hidden like chapters 4/5. */\nbody[data-garden-level=\"6\"] #modes,body[data-garden-level=\"6\"] #gpAch{display:none}\n#snowHud{display:flex;align-items:baseline;gap:8px;padding:8px 12px;border-radius:16px;color:#f4f1ff;font-size:13px;line-height:1.3;white-space:nowrap;pointer-events:none}\n#snowHud[hidden]{display:none}\n#snowHud strong{font-size:13px;color:#ffd99a;font-weight:600}\n#snowCount{font-size:12px;color:#dfe8ff}\n@media(max-width:400px){#snowHud{gap:6px;padding:7px 9px}#snowHud strong{font-size:12px}#snowCount{font-size:11px}}\n@media(max-width:370px){#snowHud{gap:5px;padding:6px 8px}#snowHud strong{font-size:11.5px}#snowCount{font-size:10.5px}}\n#snowDock{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);left:50%;transform:translateX(-50%);z-index:6;width:calc(100% - 28px);max-width:460px;padding:10px 12px;box-sizing:border-box;border-radius:20px;background:#22304ce0;color:#f4f1ff;text-align:center;pointer-events:none}\n#snowDock[hidden],#snowEnding[hidden],#snowDock button[hidden]{display:none!important}\n#snowPrompt{margin:0;font-size:13px;line-height:1.45;color:#ffe9c4}\n#snowButtons{display:flex;gap:8px;pointer-events:auto}#snowButtons:empty{display:none}\n#snowButtons button{flex:1;min-height:44px;margin-top:8px;border-radius:12px;border:1px solid #ffe2b04d;background:#ffd59a24;color:#fff6e6;font-size:13px}\n#snowEnding{position:fixed;inset:0;z-index:23;display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;background:rgba(13,18,40,.84)}\n#snowEnding .jr-card{text-align:center;background:linear-gradient(145deg,#3d4c74,#1f2944);border-color:#c9d2ec;color:#fff9ec;box-shadow:0 18px 72px #050914bb}\n#snowEnding h2{white-space:nowrap;font-size:21px;letter-spacing:1px}\n#snowEnding button{margin:6px 4px}\n@media(max-width:380px){#snowEnding h2{font-size:19px;letter-spacing:0}}\n\n");

/* Chapter 6 「雪灯归林」: a snowy winter night on the SAME floating island (H.island, H.camera, frame loop).
 * Everything new lives in one group parented to H.island and is shown only while level 6 is active; the
 * island's own materials, lights and fog are tinted on entry and put back exactly on leaving.
 * Play: tap the next (pulsing) snow lantern to light it; once the lanterns up to a lost kitten are lit, tap the kitten
 * and it walks the lit path home to the cabin (the existing Blender cats and their Walk clip). No timer, no fail. */
(function(window,document){
  'use strict';
  var R=window.SnowRules,GA=window.GardenAudio,M=window.__music2,K=GA&&GA.kit,V=M&&M.voices;
  // 「雪灯摇篮」: an original, slow E-major winter lullaby. Soft piano over a felt pad, a music-box glint on
  // the off-beats like snow catching lamplight. No phrase is shared with the other themes.
  if(K&&V)M.register({id:'snowlantern',name:'雪灯摇篮',key:64,bpm:56,swing:0,delay:.3,level:1.2,
    prog:[[0,'add9'],[9,'m7'],[5,'maj9'],[7,'sus'],[0,'maj9'],[4,'m7'],[5,'add9'],[7,'sus'],
      [9,'m9'],[5,'maj9'],[0,'six'],[7,'sus'],[5,'add9'],[2,'m7'],[7,'sus'],[0,'add9']],
    mel:['5---3---','2-3-1---','6---5-4-','5-------','3-4-5---','7---6---','6-5-4-3-','2-------',
      '1---3-6-','5---4---','3-2-3-5-','2-------','4---6-5-','3---2---','2-1-2---','1-------'],
    play:function(t,s,bar,ch,sd,p){
      var out=V.bus(p,1800),n=ch.notes;
      if(s===0){K.pad(t,n.slice(0,4),sd*16,.026,out,'sine',640);K.bass(t,ch.bass,.06,sd*14,out);}
      // Second half of each loop: a slow falling harp figure, like snow settling (never on melody onsets).
      if(bar>=8&&(s===2||s===6)&&!K.melNote(this,bar,s,sd)){var hn=n[(s===2?3:1)%n.length]+12;if(V.harp)V.harp(t,hn,.045,out);else V.guitar(t,hn,.025,sd*3,out);}
      if(s===4||s===12)V.guitar(t,n[(bar+s/4)%n.length]+12,.03,sd*4,out);
      var mn=K.melNote(this,bar,s,sd);
      if(mn)V.softPiano(t,mn.m,.07,mn.dur,out);
      if(s===10&&bar%2===1)K.musicBox(t,n[2]+24,.016,out);
    }
  });
  var H,T,J,group=null,snow=null,snowU=null,dome=null,lanterns=[],cabin=null,windowGlow=null,cabinPool=null,cloudSprites=[];
  var active=false,staging=false,saved=null,hiddenFlowers=[],hemi=null,sun=null,temp=null,fogColor=null;
  var patch=null,patchU=[],pathStones=[],STONE_H=.024,litU=0,cats=[],catShade=null,homeSpots=[],sparks=[],practice=null,finale=0,elapsed=0,pendingFinale=false,reduced=false,lastFocus=null,warm=null,cool=null,FIN=7,clockT=0;
  var TOP=.25,PATH=[[.55,4.35],[.15,3.15],[-.25,1.9],[.55,.7],[.1,-.6],[-.45,-1.75],[-.5,-2.3]];
  var CABIN={x:-.5,z:-3.05},PINES=[[-2.05,-3.85,1],[1.85,-4.0,.9],[4.1,-.55,.95],[-4.2,-.55,.9],[-3.0,3.25,.85],[3.25,2.95,.8]];
  // Island colours in snow (original V5 hex -> deep moonlit winter night hex for crisp cat & lantern contrast). Anything not listed keeps its colour.
  var WINTER={0xa9dcb2:0x637aa8,0xe6b8a2:0x586694,0xc6a0c0:0x4b5885,0xc4e8ff:0x5c80b4,0xd8cde6:0x8294bc,0x86c993:0x586d98,
    0xffc4d8:0xa4b8dc,0xffd3e2:0x98aed4,0xf7b6cf:0x8ca3cc,0xa9846f:0x524548,0xffeaf2:0x9cb4da};
  var EMISSIVE={0x4a2034:0x161f38,0x403048:0x18213d};
  function $(id){return document.getElementById(id);}
  function progress(){return practice||J.progress.snow;}
  function hint(){var s=progress();return R.finished(s)?'❄ 雪灯都亮了 · 小猫们都在小屋里':R.next(s)>=0?'❄ 轻点发光的那盏雪灯，把小路点亮':'❄ 点一点等在灯旁的小猫，带它回家';}
  function canPlay(){return active&&H.isStarted()&&!J.blocked()&&!document.hidden&&!finale&&!modal();}
  function modal(){var e=$('snowEnding');return !!e&&!e.hidden;}
  function sfx(deg,gap){if(GA&&GA.isSfxOn&&GA.isSfxOn()&&GA.melody)GA.melody(deg,gap||.15,true);}
  // Same footprint test the island props use (clipping.js), plus the pond and the cabin.
  function clear(x,z,pad){var C=window.GardenClip;return Math.hypot(x,z)<4.55-pad&&Math.hypot(x-H.POND.x,z-H.POND.z)>1.15+pad&&
    Math.hypot(x-CABIN.x,z-CABIN.z)>.85+pad&&(!C||C.groundClear(x,z,pad));}
  function pathAt(u){ // Catmull-Rom through PATH, u in [0,1]
    var n=PATH.length-1,f=Math.min(n-1e-6,Math.max(0,u*n)),i=Math.floor(f),t=f-i,p0=PATH[Math.max(0,i-1)],p1=PATH[i],p2=PATH[i+1],p3=PATH[Math.min(n,i+2)];
    function c(k){return .5*(2*p1[k]+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t);}
    return [c(0),c(1)];
  }
  function groundY(x,z){
    var lift=0,i,s,d,r,u;
    for(i=0;i<pathStones.length;i++){s=pathStones[i];d=Math.hypot(x-s[0],z-s[1]);r=s[2];if(d<r+.06){u=Math.max(0,Math.min(1,(r+.06-d)/.12));u=u*u*(3-2*u);if(u>lift)lift=u;}}
    return TOP+STONE_H*lift;
  }
  function lambert(color,extra){var o={color:color};for(var k in extra)o[k]=extra[k];return new T.MeshLambertMaterial(o);}
  function mesh(geo,mat,parent,x,y,z){var m=new T.Mesh(geo,mat);m.position.set(x||0,y||0,z||0);parent.add(m);return m;}
  function glow(parent,color,size,opacity,x,y,z){var s=new T.Sprite(new T.SpriteMaterial({map:H.glowTex,color:color,transparent:true,opacity:opacity,depthWrite:false,blending:T.AdditiveBlending}));s.position.set(x,y,z);s.scale.set(size,size,1);parent.add(s);return s;}
  function paintCloud(){ // a soft watercolour cloud: overlapping translucent washes with a pale rim
    var c=document.createElement('canvas');c.width=256;c.height=128;var g=c.getContext('2d');
    for(var i=0;i<14;i++){var x=40+Math.random()*176,y=58+Math.random()*30-Math.abs(x-128)*.12,r=24+Math.random()*30,gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,'rgba(236,242,255,.42)');gr.addColorStop(.7,'rgba(196,210,240,.22)');gr.addColorStop(1,'rgba(160,178,224,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();}
    var tex=new T.CanvasTexture(c);return tex;
  }
  function buildWorld(){
    if(group)return;
    group=new T.Group();group.name='snow-lantern-night';group.visible=false;H.island.add(group);
    var snowWhite=lambert(0xd4e2f7,{emissive:0x121b34}),dark=lambert(0x274d4c,{emissive:0x09141d}),wood=lambert(0x885738,{emissive:0x2c160a}),woodDark=lambert(0x523424);
    var dummy=new T.Object3D(),i;
    // Snowy pines (flora.js): trunk, five skirts of boughs and their snow in one instanced draw, plus a soft foot shade.
    var pines=new T.InstancedMesh(window.GardenFlora.pine(),lambert(0xffffff,{emissive:0x0c1522,vertexColors:true}),PINES.length);
    PINES.forEach(function(p,j){dummy.position.set(p[0],TOP,p[1]);dummy.rotation.set((j%3-1)*.035,j*1.9,(j%2?1:-1)*.03);dummy.scale.set(p[2],p[2]*(1+.05*(j%3-1)),p[2]);dummy.updateMatrix();pines.setMatrixAt(j,dummy.matrix);});
    pines.name='snow-pines';pines.frustumCulled=false;group.add(pines);
    group.add(window.GardenFlora.contacts(PINES.map(function(p){return [p[0],p[1],.95*p[2],.8];}),TOP+.006,H.glowTex));
    // The cabin: warm wood, a snow-laden roof and a glowing window that faces the default camera (+z).
    cabin=new T.Group();cabin.name='snow-cabin';cabin.position.set(CABIN.x,TOP,CABIN.z);group.add(cabin);
    mesh(new T.BoxGeometry(1.3,.8,1),wood,cabin,0,.4,0);
    [-1,1].forEach(function(side){var r=mesh(new T.BoxGeometry(.86,.07,1.2),woodDark,cabin,side*.34,1.03,0);r.rotation.z=-side*.62;
      var sn=mesh(new T.BoxGeometry(.86,.07,1.24),snowWhite,cabin,side*.36,1.08,0);sn.rotation.z=-side*.62;});
    var gable=new T.Shape();gable.moveTo(-.65,0);gable.lineTo(.65,0);gable.lineTo(0,.48);gable.lineTo(-.65,0);
    var gg=new T.ShapeGeometry(gable);[.5,-.5].forEach(function(z){var m=mesh(gg,wood,cabin,0,.8,z);if(z<0)m.rotation.y=Math.PI;});
    mesh(new T.BoxGeometry(.16,.36,.16),woodDark,cabin,.35,1.25,-.15);mesh(new T.BoxGeometry(.2,.06,.2),snowWhite,cabin,.35,1.45,-.15);
    mesh(new T.PlaneGeometry(.3,.52),lambert(0x4a2c1e),cabin,-.33,.27,.505);
    var win=new T.MeshBasicMaterial({color:0xffcf6e});mesh(new T.PlaneGeometry(.34,.28),win,cabin,.28,.48,.506);
    mesh(new T.BoxGeometry(.4,.04,.04),woodDark,cabin,.28,.48,.52);mesh(new T.BoxGeometry(.04,.34,.04),woodDark,cabin,.28,.48,.52);
    windowGlow=glow(cabin,0xffaa3c,1.75,.68,.28,.48,.62);
    cabinPool=new T.Mesh(new T.PlaneGeometry(2.3,1.9),new T.MeshBasicMaterial({map:H.glowTex,color:0xffb24c,transparent:true,opacity:.26,depthWrite:false,blending:T.AdditiveBlending}));
    cabinPool.rotation.x=-Math.PI/2;cabinPool.position.set(-.05,STONE_H+.01,1.0);cabinPool.renderOrder=-2;cabin.add(cabinPool);
    mesh(new T.BoxGeometry(1.42,.05,.16),snowWhite,cabin,0,.03,.55);
    // Six unlit snow lanterns along the path, alternating sides; a side that would clip a prop flips over.
    var domeGeo=new T.SphereGeometry(.2,12,8,0,Math.PI*2,0,Math.PI/2),base=window.GardenFlora.slab(.24,.27,.12,6),hole=new T.CircleGeometry(.082,10),poolGeo=new T.PlaneGeometry(1.25,1.25);
    var holeMat=new T.MeshBasicMaterial({color:0x1f1928});
    for(i=0;i<R.LANTERNS;i++){
      var u=.06+i*.15,a=pathAt(u),b=pathAt(u+.02),dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1,side=i%2?1:-1,x,z,tries;
      for(tries=0;tries<16;tries++){var off=tries<8?.62:.85;x=a[0]-dz/len*off*side;z=a[1]+dx/len*off*side;if(clear(x,z,.28))break;side=-side;if(tries%2){u+=(tries%4===1?.03:-.06);a=pathAt(u);b=pathAt(u+.02);dx=b[0]-a[0];dz=b[1]-a[1];len=Math.hypot(dx,dz)||1;}}
      var L=new T.Group();L.name='snow-lantern-'+i;L.position.set(x,TOP,z);L.scale.setScalar(1.25);group.add(L);
      mesh(base,snowWhite,L,0,.06,0);mesh(domeGeo,snowWhite,L,0,.12,0);
      var h=mesh(hole,holeMat.clone(),L,0,.2,.17);h.rotation.x=-.25;
      var e=glow(L,0xffae44,.6,.16,0,.2,.2);
      var ring=glow(L,0xffe2a8,.95,0,0,.16,0);
      var pool=new T.Mesh(poolGeo,new T.MeshBasicMaterial({map:H.glowTex,color:0xffa83c,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
      pool.rotation.x=-Math.PI/2;pool.position.set(0,(STONE_H+.008)/1.25,0);pool.renderOrder=-2;L.add(pool);
      lanterns.push({g:L,hole:h,ember:e,ring:ring,pool:pool,lit:false,u:u,flash:0});
    }
    // Falling snow: one Points draw call, animated entirely in the vertex shader (no per-frame CPU writes).
    var count=H.IS_MOBILE?360:620,pos=new Float32Array(count*3),size=new Float32Array(count),phase=new Float32Array(count);
    for(i=0;i<count;i++){var rr=Math.sqrt(Math.random())*8,aa=Math.random()*6.283;pos[i*3]=Math.cos(aa)*rr;pos[i*3+1]=Math.random()*12;pos[i*3+2]=Math.sin(aa)*rr;size[i]=.05+Math.random()*.07;phase[i]=Math.random()*6.283;}
    var sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(pos,3));sg.setAttribute('aSize',new T.BufferAttribute(size,1));sg.setAttribute('aPhase',new T.BufferAttribute(phase,1));
    snowU={uTime:{value:0},uScale:{value:600}};
    snow=new T.Points(sg,new T.ShaderMaterial({uniforms:snowU,transparent:true,depthWrite:false,
      vertexShader:'attribute float aSize;attribute float aPhase;uniform float uTime;uniform float uScale;varying float vA;'+
        'void main(){vec3 p=position;float sp=.35+fract(aPhase*7.3)*.3;p.y=mod(p.y-uTime*sp,12.0)-1.6;'+
        'p.x+=sin(uTime*.5+aPhase)*.35;p.z+=cos(uTime*.4+aPhase*1.7)*.25;vec4 mv=modelViewMatrix*vec4(p,1.0);'+
        'gl_PointSize=max(1.5,aSize*uScale/max(-mv.z,.5));gl_Position=projectionMatrix*mv;vA=smoothstep(-1.6,-.6,p.y)*smoothstep(10.4,8.8,p.y);}',
      fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.15,d);gl_FragColor=vec4(.93,.96,1.0,a*.9*vA);}'}));
    snow.name='snow-fall';snow.frustumCulled=false;group.add(snow);
    buildCats();
    // Build the continuous pressed-snow stepping path (main path + cat spurs + cabin porch apron) in ONE InstancedMesh draw call.
    buildPathStones();
    cats.forEach(function(c){c.root.position.y=groundY(c.root.position.x,c.root.position.z);});
    // A deep moonlit night wash over the existing sky (inside its 120 radius) and a few soft painterly clouds.
    dome=new T.Mesh(new T.SphereGeometry(100,24,12),new T.MeshBasicMaterial({color:0x10193c,transparent:true,opacity:.68,side:T.BackSide,depthWrite:false,fog:false}));
    dome.name='snow-sky-wash';dome.visible=false;H.scene.add(dome);
    var tex=paintCloud();
    [[-.9,9,1],[.5,11,1.25],[2.2,7,1.1],[3.6,10,.95],[5.0,8,1.15]].forEach(function(c){
      var s=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,opacity:.56,depthWrite:false,fog:false,color:0xaec0e8}));
      s.position.set(Math.cos(c[0])*48,c[1],Math.sin(c[0])*48-6);s.scale.set(34*c[2],17*c[2],1);s.visible=false;s.name='snow-cloud';H.scene.add(s);cloudSprites.push(s);});
  }
  function spurPoints(from,to,lantern){
    var pts=[from],lx=lantern?lantern.g.position.x:99,lz=lantern?lantern.g.position.z:99;
    var mx=(from[0]+to[0])*.5,mz=(from[1]+to[1])*.5,dx=to[0]-from[0],dz=to[1]-from[1],dl=Math.hypot(dx,dz)||1;
    // Keep the last spur clear of both lantern 5 and the cabin's front-right corner.
    var pad=lantern&&lz<-1.5?.43:.46,ld=Math.hypot(mx-lx,mz-lz);
    if(ld<pad){
      var side=((mx-lx)*(-dz/dl)+(mz-lz)*(dx/dl))>=0?1:-1;
      mx+=(-dz/dl)*side*(pad+.02-ld);mz+=(dx/dl)*side*(pad+.02-ld);
    }
    var segs=Math.max(2,Math.ceil(dl/.24));
    for(var s=1;s<segs;s++){var u=s/segs,v=1-u;pts.push([v*v*from[0]+2*v*u*mx+u*u*to[0],v*v*from[1]+2*v*u*mz+u*u*to[1]]);}
    // Put the stones and the walk on the same arc around each lantern.
    if(lantern)for(var j=1;j<pts.length;j++){
      var point=pts[j],vx=point[0]-lx,vz=point[1]-lz,r=Math.hypot(vx,vz)||1;
      var push=Math.max(0,pad-r);
      point[0]+=push*vx/r;point[1]+=push*vz/r;
    }
    pts.push(to);
    return pts;
  }
  function buildPathStones(){
    var defs=[],i,j,dummy=new T.Object3D();
    function addStone(x,z,u,sx,sz,rot){
      for(var k=0;k<defs.length;k++)if(Math.hypot(defs[k].x-x,defs[k].z-z)<.16)return;
      defs.push({x:x,z:z,u:u,sx:sx,sz:sz,rot:rot});
    }
    // 1. Dense main winding path (30 stones -> continuous stepping contact with zero gaps)
    var steps=30;
    for(i=0;i<steps;i++){var u=i/(steps-1),q=pathAt(u),sx=1.04+(i%3)*.06;addStone(q[0],q[1],u,sx,.92,i*.9);}
    // 2. Gentle branch stepping stones from each kitten's waiting spot onto the path (warm with its lantern)
    cats.forEach(function(c,ci){
      var L=lanterns[c.k.lantern],pts=spurPoints(c.spot,pathAt(L.u),L);
      for(j=0;j<pts.length;j++)addStone(pts[j][0],pts[j][1],L.u,.94,.88,ci*1.1+j*.7);
    });
    // 3. Cabin porch stepping apron from path end to each kitten's home spot
    var end=pathAt(1);
    cats.forEach(function(c,ci){
      var pts=spurPoints(end,c.home,null);
      for(j=0;j<pts.length;j++)addStone(pts[j][0],pts[j][1],.96,.96,.90,ci*.8+j*.6);
    });
    // Extend the left porch apron by one stone so seated and cutscene cats stay fully supported.
    addStone(CABIN.x-1.02,CABIN.z+1.02,.96,.96,.90,2.4);
    pathStones=[];patchU=[];
    patch=new T.InstancedMesh(new T.CylinderGeometry(.31,.33,STONE_H,32),lambert(0xffffff,{emissive:0x141e38}),defs.length);
    patch.name='snow-path';
    for(i=0;i<defs.length;i++){
      var d=defs[i];
      pathStones.push([d.x,d.z,.33*Math.max(d.sx,d.sz)]);
      patchU.push(d.u);
      dummy.position.set(d.x,TOP+STONE_H*.5,d.z);dummy.rotation.set(0,d.rot,0);dummy.scale.set(d.sx,1,d.sz);dummy.updateMatrix();
      patch.setMatrixAt(i,dummy.matrix);patch.setColorAt(i,cool);
    }
    patch.instanceColor.needsUpdate=true;
    group.add(patch);
  }
  // ---- Kittens: the four local Blender cats (src/cat-models.js) with their own Walk clip; a simple fallback cat if a
  // model cannot load. Each waits beside its lantern, a little away from the path.
  function fallbackCat(root,color){
    var m=lambert(color,{emissive:0x121522}),b=mesh(new T.SphereGeometry(.16,10,8),m,root,0,.17,0);b.scale.set(1,.85,1.35);
    mesh(new T.SphereGeometry(.12,10,8),m,root,0,.33,.18);
    [-1,1].forEach(function(s){var e=mesh(new T.ConeGeometry(.045,.09,4),m,root,s*.065,.45,.18);e.rotation.z=-s*.2;});
    var tl=mesh(new T.CylinderGeometry(.025,.03,.26,5),m,root,0,.25,-.22);tl.rotation.x=-.7;
  }
  function freeSpot(x,z,taken,pad){
    return clear(x,z,pad)&&lanterns.every(function(l){return Math.hypot(l.g.position.x-x,l.g.position.z-z)>.5;})&&
      PINES.every(function(p){return Math.hypot(p[0]-x,p[1]-z)>.75*p[2]+.25;})&&taken.every(function(q){return Math.hypot(q[0]-x,q[1]-z)>.55;});
  }
  function buildCats(){
    var taken=[],a,i;
    // Home spots: balanced in front of the cabin door and glowing window, clear of the path end and lanterns.
    var end=pathAt(1),pref=[[CABIN.x-.44,CABIN.z+1.08],[CABIN.x+1.02,CABIN.z+.67],[CABIN.x-.98,CABIN.z+.8],[CABIN.x-.5,CABIN.z+1.66]];
    for(i=0;i<pref.length&&homeSpots.length<4;i++){var px=pref[i][0],pz=pref[i][1];if(Math.hypot(px-end[0],pz-end[1])>.4&&freeSpot(px,pz,homeSpots,.12))homeSpots.push([px,pz]);}
    for(a=-1.5;a<=1.5&&homeSpots.length<4;a+=.12){var hx=CABIN.x+Math.sin(a)*1.2,hz=CABIN.z+Math.cos(a)*1.2;
      if(Math.abs(a)>.3&&Math.hypot(hx-end[0],hz-end[1])>.4&&freeSpot(hx,hz,homeSpots,.12))homeSpots.push([hx,hz]);}
    while(homeSpots.length<4)homeSpots.push([CABIN.x+.9,CABIN.z+.8+homeSpots.length*.1]);
    R.kittens.forEach(function(k,ki){
      var L=lanterns[k.lantern],lx=L.g.position.x,lz=L.g.position.z,pa=pathAt(L.u),dx=lx-pa[0],dz=lz-pa[1],dl=Math.hypot(dx,dz)||1,base=Math.atan2(dx/dl,dz/dl),x=lx,z=lz;
      for(i=0;i<24;i++){var ang=base+(i%2?1:-1)*Math.ceil(i/2)*.3,r=.62+(i>12?.25:0);x=lx+Math.sin(ang)*r;z=lz+Math.cos(ang)*r;if(freeSpot(x,z,taken,.18))break;}
      taken.push([x,z]);
      var root=new T.Group();root.name='snow-kitten-'+k.id;root.position.set(x,groundY(x,z),z);group.add(root);
      var c={k:k,i:ki,root:root,spot:[x,z],home:homeSpots[ki],walk:null,notice:0,owner:null,bob:Math.random()*6};
      root.rotation.y=Math.atan2(pa[0]-x,pa[1]-z);cats.push(c);
      var CM=window.GardenCatModels;
      if(CM&&CM.snowCat)CM.snowCat(k.id,root,.66,c.bob).then(function(o){if(o){c.owner=o;var st=progress();if(st.home.indexOf(k.id)>=0&&R.finished(st)&&!c.walk)o.curl=1;}else fallbackCat(root,k.color);});else fallbackCat(root,k.color);
    });
  }
  // Round the route once when a kitten sets off. Corner cutting keeps the
  // path inside its control polygon, including the turn on the narrow porch.
  // The first and last edges specify the facing of the two seated poses.
  function walkPath(points){
    var i,j,a,b;
    for(j=0;j<6;j++){
      var smooth=[points[0]];
      for(i=1;i<points.length;i++){
        a=points[i-1];b=points[i];
        smooth.push([.75*a[0]+.25*b[0],.75*a[1]+.25*b[1]],[.25*a[0]+.75*b[0],.25*a[1]+.75*b[1]]);
      }
      smooth.push(points[points.length-1]);points=smooth;
    }
    // Limit angular speed in the bend and brake *before* reaching it.
    // Integrate each segment with constant acceleration, including both
    // zero-speed endpoints. The film rescales this clock to the score.
    var n=points.length-1,dist=[0],yaw=[],v=[0],time=[0];
    for(i=0;i<=n;i++){
      a=points[Math.max(0,i-1)];b=points[Math.min(n,i+1)];
      var angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
      if(i){
        var turn=angle-yaw[i-1];
        angle=yaw[i-1]+Math.atan2(Math.sin(turn),Math.cos(turn));
        dist[i]=dist[i-1]+Math.hypot(points[i][0]-a[0],points[i][1]-a[1]);
      }
      yaw[i]=angle;
    }
    var limit=.75,turnRate=2.6,acceleration=1.5;
    for(i=1;i<=n;i++){
      var maxSpeed=turnRate*(dist[i]-dist[i-1])/Math.max(.0001,Math.abs(yaw[i]-yaw[i-1]));
      v[i-1]=Math.min(v[i-1],maxSpeed);
      v[i]=Math.min(limit,maxSpeed,Math.sqrt(v[i-1]*v[i-1]+2*acceleration*(dist[i]-dist[i-1])));
    }
    v[n]=0;
    for(i=n-1;i>0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]*v[i+1]+2*acceleration*(dist[i+1]-dist[i])));
    for(i=1;i<=n;i++)time[i]=time[i-1]+2*(dist[i]-dist[i-1])/Math.max(1e-6,v[i]+v[i-1]);
    function at(t){
      var lo=0,hi=n;
      t=Math.max(0,Math.min(time[n],t));
      while(hi-lo>1){var mid=(lo+hi)>>1;if(time[mid]<t)lo=mid;else hi=mid;}
      var dt=t-time[lo],f=dt/Math.max(1e-8,time[hi]-time[lo]);
      return segment(lo,dist[lo]+dt*(v[lo]+.5*f*(v[hi]-v[lo])));
    }
    function atDistance(d){
      var lo=0,hi=n;
      while(hi-lo>1){var mid=(lo+hi)>>1;if(dist[mid]<d)lo=mid;else hi=mid;}
      return segment(lo,d);
    }
    function segment(lo,d){
      var hi=lo+1,p=points[lo],q=points[hi];
      var u=(d-dist[lo])/Math.max(1e-8,dist[hi]-dist[lo]);
      // Extrapolate the first/last tangent for a paw straddling an endpoint.
      // Lift the tail as the apron narrows. The remaining distance also
      // reconstructs this cue exactly on a backwards seek in the film.
      var z=p[1]+(q[1]-p[1])*u;
      return {x:p[0]+(q[0]-p[0])*u,z:z,
        yaw:yaw[lo]+(yaw[hi]-yaw[lo])*Math.max(0,Math.min(1,u)),d:d,atDistance:atDistance,
        tuck:1-Math.min(T.MathUtils.smoothstep(dist[n]-d,.42,1.05),T.MathUtils.smoothstep(z,-2.06,-1.6))};
    }
    return {duration:time[n],at:at};
  }
  function route(c){
    var L=lanterns[c.k.lantern],u=L.u,j;
    var pts=spurPoints(c.spot,pathAt(u),L);
    // The kitten first steps along its waiting gaze, then follows the spur.
    var yaw=c.root.rotation.y;
    pts.splice(1,0,[c.spot[0]+.09*Math.sin(yaw),c.spot[1]+.09*Math.cos(yaw)]);
    var h=c.home,face=homeYaw(c),door=pathAt(1),approach=.14;
    // The last spur already meets the porch. Crossing to the door and back
    // here would double back across the other returning kittens.
    if(c.k.lantern!==R.LANTERNS-1){
      var steps=Math.ceil((.84-u)*20);
      for(j=1;j<=steps;j++)pts.push(pathAt(u+(.84-u)*j/steps));
      // Follow the front edge of the porch until the whole kitten clears
      // the corner of the cabin, then arc into the outer sleeping spots.
      if(h[0]>door[0]+.7){
        pts.push([door[0],-2.18],[.11,-2.23],[h[0]-.18,h[1]+.01]);
        approach=.11;
      }else if(h[0]<door[0]-.7){
        pts.push([door[0],-2.16],[-.92,-2.2],[h[0]+.22,h[1]-.03]);
        approach=.10;
      }else pts.push([door[0],-2.16],[h[0]+.19,-2.18]);
    }else{
      pts.pop();
      pts.push([door[0],h[1]-.37],[h[0]+.16,h[1]-.38]);
    }
    pts.push([h[0]-approach*Math.sin(face),h[1]-approach*Math.cos(face)],h);
    c.notice=0;
    var o=c.owner,wp=walkPath(pts),live=[];
    if(o){
      // A tap starts the walk: retract any cue still playing over .12 s instead of dropping it in one frame.
      (o.catAction||[]).forEach(function(a){if(a.cut===undefined?clockT>=a.startTime&&clockT<a.startTime+a.duration:clockT<a.end)live.push(a.cut===undefined?Object.assign({},a,{cut:clockT,end:clockT+.12}):a);});
      delete o.catAction;
      if(!reduced){
        var cSide=localSide(c.spot[0],c.spot[1],yaw,CABIN.x+.28,CABIN.z+.5);
        if(c.k.id==='calico')o.catAction=[{kind:'B1',startTime:clockT+1.1,duration:1.25,side:cSide,seed:1.4,startled:false}];
        else if(c.k.id==='black')o.catAction=[{kind:'B1',startTime:clockT+1.0,duration:1.25,side:cSide,seed:2.4,startled:false}];
        else if(c.k.id==='tabby'&&wp.duration>1.6)o.catAction=[{kind:'B2',startTime:clockT+Math.max(.55,wp.duration-1.3),duration:1.1,side:-1,seed:3.3}];
      }
      if(live.length)o.catAction=live.concat(o.catAction||[]);
    }
    return {path:wp,time:-.25,d:0,lead:o&&o.catLookYaw||0,pitch:o&&o.catLookPitch||0,interest:o&&o.catInterest||0};
  }
  function localSide(x,z,yaw,tx,tz){return ((tx-x)*Math.cos(yaw)-(tz-z)*Math.sin(yaw))<0?-1:1;}
  function lanternCues(c,l){
    if(!c.owner||reduced)return;
    var y=c.root.rotation.y,lSide=localSide(c.spot[0],c.spot[1],y,l.g.position.x,l.g.position.z);
    var cSide=localSide(c.spot[0],c.spot[1],y,CABIN.x+.28,CABIN.z+.5),t0=clockT;
    if(c.k.id==='orange')c.owner.catAction=[{kind:'A1',startTime:t0,duration:1.7,side:lSide,seed:.4}];
    else if(c.k.id==='calico')c.owner.catAction=[{kind:'A7',startTime:t0,duration:.6,side:lSide,seed:1.3},{kind:'A1',startTime:t0+.65,duration:1.7,side:cSide,seed:1.3}];
    else if(c.k.id==='black')c.owner.catAction=[{kind:'A1',startTime:t0,duration:1.8,side:cSide,seed:2.1}];
    else c.owner.catAction=[{kind:'A1',startTime:t0,duration:1.5,side:lSide,seed:3.4}];
  }
  function homeCues(c){
    if(!c.owner||reduced)return;
    var y=homeYaw(c),wSide=localSide(c.home[0],c.home[1],y,CABIN.x+.28,CABIN.z+.5),t0=clockT+.55;
    if(c.k.id==='orange')c.owner.catAction=[{kind:'A4',startTime:t0,duration:2.0,side:1,seed:.2},{kind:'A6',startTime:t0+2.5,duration:240,side:1,seed:.2}];
    else if(c.k.id==='calico')c.owner.catAction=[{kind:'A7',startTime:t0,duration:.6,side:1,seed:1.1},{kind:'A1',startTime:t0+.7,duration:1.8,side:wSide,seed:1.1},{kind:'A6',startTime:t0+2.9,duration:240,side:-1,seed:1.1}];
    else if(c.k.id==='black')c.owner.catAction=[{kind:'A1',startTime:t0,duration:1.8,side:wSide,seed:2.3},{kind:'A6',startTime:t0+2.0,duration:240,side:-1,seed:2.3}];
    else c.owner.catAction=[{kind:'A7',startTime:t0,duration:.6,side:-1,seed:3.1},{kind:'A6',startTime:t0+1.1,duration:240,side:1,seed:3.1}];
  }
  // Outer spots are too close to the corners for a full turn. Sit in
  // profile there, watching the path over the near shoulder.
  function homeYaw(c){
    if(c.home[0]>CABIN.x+.7)return 1.48;
    if(c.home[0]<CABIN.x-.7)return -1.24;
    return Math.atan2(-.2-c.home[0]*.12,1);
  }
  function sitHome(c){c.walk=null;c.notice=0;c.root.position.set(c.home[0],groundY(c.home[0],c.home[1]),c.home[1]);c.root.rotation.y=homeYaw(c);}
  function sitWaiting(c){c.walk=null;c.notice=0;c.root.position.set(c.spot[0],groundY(c.spot[0],c.spot[1]),c.spot[1]);var pa=pathAt(lanterns[c.k.lantern].u);c.root.rotation.y=Math.atan2(pa[0]-c.spot[0],pa[1]-c.spot[1]);if(c.owner){c.owner.curl=0;delete c.owner.catAction;}}
  // The rules record a rescue as soon as the walk starts, including in practice.
  function waiting(c){return progress().home.indexOf(c.k.id)<0;}
  function homeCount(){return cats.filter(function(c){return !waiting(c)&&!c.walk;}).length;}
  // Put every lantern and kitten in the state the progress says (on entry, practice replay, reload).
  function sync(){
    if(!group)return;var s=progress();
    lanterns.forEach(function(l,i){setLit(l,s.lit.indexOf(i)>=0);});
    litU=targetU();paintPath();
    cats.forEach(function(c){
      if(c.owner)delete c.owner.catAction;
      if(s.home.indexOf(c.k.id)>=0){sitHome(c);if(c.owner)c.owner.curl=R.finished(s)?1:0;}else sitWaiting(c);
      if(c.owner&&window.GardenCatMotion){c.owner.catInterest=0;window.GardenCatMotion.reset(c.owner);}
    });
  }
  function setLit(l,on){l.lit=on;l.hole.material.color.setHex(on?0xffd67a:0x1f1928);}
  function targetU(){var s=progress(),u=0;for(var i=0;i<R.LANTERNS&&s.lit.indexOf(i)>=0;i++)u=lanterns[i].u+.05;return i===R.LANTERNS?1.01:u;}
  function paintPath(){if(!patch)return;for(var i=0;i<patchU.length;i++){var f=litU<=0?0:Math.max(0,Math.min(1,(litU-patchU[i])/.06+.5));temp.set(1,1,1);patch.setColorAt(i,cool.clone().lerp(warm,f));}patch.instanceColor.needsUpdate=true;}
  function burst(pos,color){
    if(H.emitSpark){var c=new T.Color(color);for(var i=0;i<16;i++){var a=i*.39,sp=.5+Math.random()*.7;H.emitSpark(pos.x,pos.y,pos.z,Math.cos(a)*sp*.6,.8+Math.random()*.8,Math.sin(a)*sp*.6,.9+Math.random()*.5,.12+Math.random()*.1,c);}}
  }
  function act(kind,i){
    if(!canPlay())return;
    var s=progress(),res=R.act(s,kind,i);
    if(kind==='lantern'){
      var l=lanterns[i];
      if(res.progress){setLit(l,true);l.flash=1;l.g.getWorldPosition(temp);temp.y+=.3;burst(temp,0xffc978);sfx([[0,2],[1,4],[2,4],[2,5],[4,7],[5,9]][i]||[0,4],.16);
        var ready=cats.find(function(c){return c.k.lantern===i&&R.reachable(s,c.i);});
        if(ready&&!reduced){ready.notice=1.4;lanternCues(ready,l);}
        H.toast(ready?'第 '+(i+1)+' 盏雪灯亮了 · 「'+ready.k.name+'」看见光了，点它带它回家':'第 '+(i+1)+' 盏雪灯亮了'+(R.next(s)<0?' · 整条小路都暖起来了':''),2200);}
      else if(res.hint==='far')H.toast('先点亮那盏正在轻轻发光的雪灯 ✧ 不着急',1900);
      else if(res.hint==='lit'){l.flash=.6;sfx([4],.1);}
    }else{
      var c=cats[i];
      if(res.progress){sfx([2,4,7],.14);H.toast('「'+c.k.name+'」跟着灯光往小木屋走了',2000);
        if(reduced){sitHome(c);arrived(c);}else c.walk=route(c);}
      else if(res.hint==='dark'){var n=R.darkness(s,i);H.toast('「'+c.k.name+'」那边还暗着 · 再点亮 '+n+' 盏雪灯就能接它回家',2200);}
    }
    if(res.finished&&res.progress&&!practice)J.complete(6);
    if(res.changed){if(!practice)J.changed();render();}
    if(res.finished&&res.progress){if(reduced||!cats.some(function(c){return c.walk;}))startFinale();else pendingFinale=true;}
  }
  function arrived(c){
    homeCues(c);
    c.root.getWorldPosition(temp);temp.y+=.35;burst(temp,0xffe0a8);
    H.toast(c.k.name+'回到小木屋了'+(practice?'':' · 记进雪灯手记'),2200);sfx([4,5,7],.13);render();
    if(pendingFinale&&!cats.some(function(o){return o.walk;})){pendingFinale=false;startFinale();}
  }
  function startFinale(){finale=reduced?0:FIN;elapsed=0;render();if(reduced)showEnding();else sfx([0,2,4,5,7,9],.22);}
  function showEnding(){finale=0;elapsed=FIN;render();if(window.__holoCards&&window.__holoCards.reveal(6,showEnding0))return;showEnding0();}
  function showEnding0(){finale=0;elapsed=FIN;render();lastFocus=document.activeElement;$('snowEnding').hidden=false;$('snowStay').focus();}
  var l6Finale=startFinale;startFinale=function(){if(!reduced&&window.__l6Cutscene&&window.__l6Cutscene.enabled()){finale=0;elapsed=0;render();window.__l6Cutscene.play({source:'level6',onContinue:showEnding});return;}l6Finale();}; // for __l6Cutscene
  function closeEnding(){$('snowEnding').hidden=true;render();if(lastFocus&&document.contains(lastFocus)&&lastFocus.getClientRects().length)lastFocus.focus();}
  function replay(){if(!canPlay()||!R.finished(progress()))return;practice=R.normalize(null);pendingFinale=false;sync();render();H.toast('再走一程 · 收藏与成长都保留，这次只为看灯',2600);}
  // Snapshot every island/scene material we tint so leaving the level restores the exact original values.
  function tint(on){
    window.GardenFlora.season(on?'snow':'');
    if(on){
      saved=[];var seen=[];
      function take(m){if(!m||seen.indexOf(m)>=0||!m.color)return;var hex=m.color.getHex();if(WINTER[hex]===undefined)return;seen.push(m);
        saved.push({m:m,color:hex,emissive:m.emissive?m.emissive.getHex():null});m.color.setHex(WINTER[hex]);
        if(m.emissive&&EMISSIVE[m.emissive.getHex()]!==undefined)m.emissive.setHex(EMISSIVE[m.emissive.getHex()]);}
      H.island.children.forEach(function(o){if(o===group||H.flowers.some(function(f){return f.root===o;}))return;
        if(o.isMesh)take(o.material);
        else if(o.isGroup&&Math.abs(o.position.x-H.TREE.x)<.01&&Math.abs(o.position.z-H.TREE.z)<.01)o.children.forEach(function(c){if(c.isMesh)take(c.material);});});
      // Floating rocks and the drifting clouds are scene children with orbit userData {a, r, sp}.
      H.scene.children.forEach(function(o){if(o.isGroup&&o.userData&&o.userData.sp!==undefined)o.traverse(function(c){if(c.isMesh)take(c.material);});});
      H.scene.children.forEach(function(o){if(o.isHemisphereLight)hemi=o;if(o.isDirectionalLight&&!sun)sun=o;});
      saved.lights={hc:hemi&&hemi.color.getHex(),hg:hemi&&hemi.groundColor.getHex(),sc:sun&&sun.color.getHex()};
      if(hemi){hemi.color.setHex(0x98b6ee);hemi.groundColor.setHex(0x344374);}if(sun)sun.color.setHex(0xb4caf8);
    }else if(saved){
      saved.forEach(function(s){s.m.color.setHex(s.color);if(s.emissive!==null)s.m.emissive.setHex(s.emissive);});
      if(hemi){hemi.color.setHex(saved.lights.hc);hemi.groundColor.setHex(saved.lights.hg);}if(sun)sun.color.setHex(saved.lights.sc);
      saved=null;
    }
  }
  // Player flowers that would sit inside the cabin, a lantern or a pine are hidden for this level only.
  function hideFlowers(on){
    if(!on){hiddenFlowers.forEach(function(f){f.root.visible=f.was;});hiddenFlowers=[];return;}
    var spots=lanterns.map(function(l){return [l.g.position.x,l.g.position.z,.5];}).concat(PINES.map(function(p){return [p[0],p[1],.75*p[2]];}),[[CABIN.x,CABIN.z,1.1]]);
    for(var i=0;i<12;i++){var q=pathAt(i/11);spots.push([q[0],q[1],.38]);}
    cats.forEach(function(c){spots.push([c.spot[0],c.spot[1],.4],[c.home[0],c.home[1],.4]);});
    H.flowers.forEach(function(f){var p=f.root.position;if(spots.some(function(s){return Math.hypot(p.x-s[0],p.z-s[1])<s[2];})){hiddenFlowers.push({root:f.root,was:f.root.visible});f.root.visible=false;}});
  }
  function prompt(){var s=progress(),n=R.next(s),r=R.kittens.map(function(k,i){return R.reachable(s,i)?k.name:null;}).filter(Boolean);
    if(finale)return '雪灯一盏盏亮着，小猫们在窗边暖暖地睡了……';
    if(R.finished(s))return practice?'这一程也走完了 · 小屋一直暖着':'雪灯把小猫们都送回了家';
    if(r.length)return '点一点「'+r[0]+'」，带它沿着灯光回家';
    return '轻点正在发光的第 '+(n+1)+' 盏雪灯';}
  function render(){var hud=$('snowHud');if(!hud)return;hud.hidden=!active;var s=progress(),done=R.finished(s);
    $('snowCount').textContent=practice?'再走一程 · '+s.lit.length+'/'+R.LANTERNS+' 灯':R.progressText(s);
    var dock=$('snowDock');dock.hidden=!active;if(!active)return;
    $('snowPrompt').textContent=prompt();
    var walking=cats.some(function(c){return c.walk;});
    $('snowSkip').hidden=!finale;$('snowFinale').hidden=$('snowReplay').hidden=!done||!!finale||walking||pendingFinale;}
  function buildUI(){
    var hud=document.createElement('div');hud.id='snowHud';hud.className='glass';hud.hidden=true;hud.setAttribute('role','status');
    hud.innerHTML='<strong>❄ 雪灯归林</strong><span id="snowCount"></span>';
    var top=$('topbar');if(top)top.insertBefore(hud,top.firstChild);else document.body.appendChild(hud);
    var dock=document.createElement('div');dock.id='snowDock';dock.className='glass';dock.hidden=true;
    dock.innerHTML='<p id="snowPrompt" role="status" aria-live="polite"></p><div id="snowButtons"><button id="snowSkip" hidden>跳过</button><button id="snowFinale" hidden>重看雪灯归林</button><button id="snowReplay" hidden>再走一程</button></div>';
    document.body.appendChild(dock);
    $('snowSkip').onclick=function(){if(finale)showEnding();};$('snowFinale').onclick=function(){if(canPlay()&&R.finished(progress()))startFinale();};$('snowReplay').onclick=replay;
    var end=document.createElement('div');end.id='snowEnding';end.hidden=true;end.setAttribute('role','dialog');end.setAttribute('aria-modal','true');end.setAttribute('aria-labelledby','snowEndTitle');
    end.innerHTML='<div class="jr-card"><div class="jr-eyebrow">CHAPTER 06 · COMPLETE</div><h2 id="snowEndTitle">雪灯把小猫们都送回了家</h2><p>六盏雪灯连成一条暖暖的小路，<br>小橘、花卷、墨团和虎斑，<br>都在亮着窗的小木屋里睡着了。</p><p class="jr-note">收藏与首次通关的成长只领取一次</p><button class="jr-action" id="snowStay">留下来，看看雪</button><button class="jr-action" id="snowJournal">翻开成长手账</button></div>';
    document.body.appendChild(end);$('snowStay').onclick=closeEnding;$('snowJournal').onclick=function(){closeEnding();J.open('growth');};
    document.addEventListener('keydown',function(e){if(end.hidden)return;if(e.key==='Escape'){e.preventDefault();closeEnding();}
      if(e.key==='Tab'){var first=$('snowStay'),last=$('snowJournal');if(e.shiftKey&&(document.activeElement===first||!end.contains(document.activeElement))){last.focus();e.preventDefault();}else if(!e.shiftKey&&(document.activeElement===last||!end.contains(document.activeElement))){first.focus();e.preventDefault();}}});
    // From the level-5 card, a gentle way on to level 6.
    var le=$('lotusEnding');if(le&&!$('snowFromLotus')){var nb=document.createElement('button');nb.id='snowFromLotus';nb.className='jr-action';nb.textContent='第六关：雪灯归林';nb.onclick=function(){$('lotusStay').click();J.go(6);};le.querySelector('.jr-card').appendChild(nb);}
    var se=$('snowEnding');if(se&&window.HGL7Rules&&!$('springFromSnow')){var sb=document.createElement('button');sb.id='springFromSnow';sb.className='jr-action';sb.textContent='第七关：鸢鸢春信';sb.onclick=function(){$('snowStay').click();J.go(7);};se.querySelector('.jr-card').appendChild(sb);}
  }
  function leave(){if(!active)return;practice=null;finale=0;pendingFinale=false;$('snowEnding').hidden=true;cats.forEach(function(c){if(c.walk)sitHome(c);c.notice=0;if(c.owner){delete c.owner.catAction;if(window.GardenCatMotion){c.owner.catInterest=0;window.GardenCatMotion.reset(c.owner);}}});if(catShade)catShade.hide();tint(false);hideFlowers(false);if(group)group.visible=false;dome.visible=false;cloudSprites.forEach(function(s){s.visible=false;});}
  window.SnowChapter={
    init:function(hooks,bridge){H=hooks;T=hooks.THREE;J=bridge;temp=new T.Vector3();fogColor=new T.Color(0x2d3a68);warm=new T.Color(0xffc76a);cool=new T.Color(0x5d729c);
      reduced=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);buildUI();return this;},
    beforeLevel:function(n){if(active&&n!==6)leave();},
    onLevel:function(n){
      if(active&&n!==6)leave();
      var entering=!active&&n===6;active=n===6;
      if(entering){buildWorld();tint(true);group.visible=true;dome.visible=true;cloudSprites.forEach(function(s){s.visible=true;});hideFlowers(true);H.setNightTarget(.9);H.setDeepNight(0);sync();}
      render();
    },
    update:function(dt,t){
      if(!active)return;
      clockT=t;
      H.setNightTarget(.9);H.setDeepNight(0);
      // The main loop recomputes the fog colour every frame before this runs; give it the snowy blue.
      if(H.scene.fog)H.scene.fog.color.copy(fogColor);
      snowU.uTime.value=t;
      var pr=Math.min(1.5,window.devicePixelRatio||1);snowU.uScale.value=innerHeight*pr/(2*Math.tan(H.camera.fov*Math.PI/360))*H.camera.zoom;
      var s=progress(),nx=R.next(s),hc=homeCount(),fin=finale?Math.min(1,elapsed/1.5):0;
      if(windowGlow){var w=.52+hc*.12+fin*.22;windowGlow.material.opacity=Math.min(1,w+Math.sin(t*1.3)*.05);windowGlow.scale.setScalar(1.45+hc*.3+fin*.5);}
      if(cabinPool){cabinPool.material.opacity=Math.min(.78,.26+hc*.11+fin*.15+Math.sin(t*1.3)*.03);}
      lanterns.forEach(function(l,i){l.flash=Math.max(0,l.flash-dt*1.2);
        var wave=finale?Math.max(0,Math.sin(elapsed*2.2-i*.7)):0;
        if(l.lit){l.ember.material.opacity=Math.min(1,.78+Math.sin(t*1.9+i)*.07+l.flash*.22+wave*.2);l.ember.scale.setScalar(1.32+l.flash*.6+wave*.3);
          if(l.pool){l.pool.material.opacity=Math.min(.75,.42+Math.sin(t*1.9+i)*.05+l.flash*.2+wave*.15);l.pool.scale.setScalar(1.05+l.flash*.2+wave*.12);}}
        else if(i===nx&&!finale){var p=.5+.5*Math.sin(t*3.2);l.ember.material.opacity=.32+p*.42;l.ember.scale.setScalar(.72+p*.42);
          if(l.pool){l.pool.material.opacity=.14+p*.18;l.pool.scale.setScalar(.82+p*.14);}}
        else{l.ember.material.opacity=.10+Math.sin(t*1.7+i)*.03;l.ember.scale.setScalar(.48);if(l.pool)l.pool.material.opacity=0;}
        l.ring.material.opacity=l.flash*.85;l.ring.scale.setScalar(.95+(1-l.flash)*1.65);});
      var tu=targetU();if(Math.abs(litU-tu)>.002){litU+=(tu-litU)*Math.min(1,dt*(reduced?60:1.6));paintPath();}
      var CM=window.GardenCatModels,finDone=finale>0||R.finished(s);
      cats.forEach(function(c){
        var w=c.walk,speed=0,lead=0,pitch=0,notice=0;
        if(w){
          w.time+=dt;
          var q=w.path.at(w.time),ahead=w.path.at(w.time+.2);
          speed=dt>0?(q.d-w.d)/dt:0;w.d=q.d;
          c.root.position.set(q.x,groundY(q.x,q.z),q.z);c.root.rotation.y=q.yaw;
          var listen=1-T.MathUtils.smoothstep(w.time,-.25,.08);
          lead=Math.max(-.38,Math.min(.38,ahead.yaw-q.yaw))+w.lead*listen;
          pitch=w.pitch*listen;notice=w.interest*listen;
          if(w.time>=w.path.duration){sitHome(c);arrived(c);}
        }else{
          if(c.notice>0){
            c.notice=Math.max(0,c.notice-dt);
            var age=1.4-c.notice,L=lanterns[c.k.lantern].g.position;
            notice=T.MathUtils.smoothstep(age,0,.2)*T.MathUtils.smoothstep(c.notice,0,.45);
            var glance=T.MathUtils.smoothstep(age,.36,.85);
            var toLight=Math.atan2(L.x-c.spot[0],L.z-c.spot[1]),toDoor=Math.atan2(CABIN.x-c.spot[0],CABIN.z-c.spot[1]);
            lead=notice*((1-glance)*Math.sin(toLight-c.root.rotation.y)+glance*Math.sin(toDoor-c.root.rotation.y))*.38;
            pitch=notice*(.18-.31*glance);
          }
        }
        if(c.owner){
          if(w)c.owner.catRoute=q;
          else if(!c.owner.catStand)c.owner.catRoute=null;
          var homeLook=w?T.MathUtils.smoothstep(w.time-w.path.duration,-.38,0):waiting(c)?0:1;
          c.owner.catLookYaw=lead-.42*homeLook*Math.sin(homeYaw(c));
          c.owner.catLookPitch=pitch;c.owner.catInterest=notice;c.owner.catBank=w?lead*1.8:0;
          var activeCue=c.owner.catAction&&window.GardenCatActions&&window.GardenCatActions.sampleAt(c.owner.catAction,t,{reduced:reduced});
          var wantCurl=!w&&s.home.indexOf(c.k.id)>=0&&finDone&&!(c.owner.catStand>.05)&&!activeCue?1:0;
          c.owner.curl=(c.owner.curl||0)+(wantCurl-(c.owner.curl||0))*Math.min(1,dt*1.6);
          if(c.owner.curl<.002&&!wantCurl)c.owner.curl=0;
          if(CM.snowWalk)CM.snowWalk(c.owner,!!w,speed,dt,t);
        }
      });
      if(!catShade&&window.GardenCatShade)catShade=window.GardenCatShade.create(group,0x101836,{tag:'l6-play'});
      if(catShade){catShade.begin();cats.forEach(function(c){catShade.addCat(c.root,c.owner||c,groundY,{scale:.56});});catShade.end();}
      if(finale){elapsed+=dt;finale=Math.max(0,FIN-elapsed);if(!finale)showEnding();}
    },
    // Screen-space hit test with generous radii (one thumb on a phone): the nearest lantern or waiting kitten wins.
    tap:function(ray){if(!canPlay())return active;temp.copy(ray.ray.origin).addScaledVector(ray.ray.direction,10).project(H.camera);
      var x=(temp.x+1)*innerWidth/2,y=(1-temp.y)*innerHeight/2,best=null,dist=Math.max(44,Math.min(innerWidth,innerHeight)*.11);
      function test(obj,dy,kind,i){obj.getWorldPosition(temp);temp.y+=dy;temp.project(H.camera);if(temp.z<-1||temp.z>1)return;var d=Math.hypot((temp.x+1)*innerWidth/2-x,(1-temp.y)*innerHeight/2-y);if(d<dist){dist=d;best=[kind,i];}}
      lanterns.forEach(function(l,i){test(l.g,.25,'lantern',i);});
      cats.forEach(function(c){if(waiting(c))test(c.root,.25,'kitten',c.i);});
      if(best){act(best[0],best[1]);return true;}
      var now=performance.now();if(!this._last||now-this._last>2500){this._last=now;H.toast(hint(),2600);}return true;},
    cameraBusy:function(){return false;},
    // The level-6 film (l6-cutscene.js) borrows this snowy world as its set, on any level: stage(true) builds it,
    // tints the island and shows the group (if level 6 is not already active) and hands back display handles;
    // stage(false) puts everything back. It never touches progress or saves.
    stage:function(on){
      if(!H)return null;
      if(on){buildWorld();if(!active){tint(true);hideFlowers(true);}if(catShade)catShade.hide();staging=true;group.visible=true;
        return {group:group,snow:snow,cabin:cabin,patch:patch,patchU:patchU,lanterns:lanterns.map(function(l){return l.g;}),cats:cats.map(function(c){return c.root;}),
          dome:dome,clouds:cloudSprites,windowGlow:windowGlow,cabinPool:cabinPool,path:pathAt,walkPath:walkPath,groundY:groundY,cabinAt:{x:CABIN.x,z:CABIN.z},top:TOP,
          pines:PINES.map(function(p){return p.slice();})};}
      if(!staging)return null;staging=false;if(!active){tint(false);hideFlowers(false);group.visible=false;}return null;},
    isModalOpen:modal,
    hint:hint,
    // Read-only inspection for tests.
    isActive:function(){return active;},
    debug:function(){return {active:active,built:!!group,visible:!!group&&group.visible,lanterns:lanterns.map(function(l){return {x:l.g.position.x,z:l.g.position.z};}),
      cabin:CABIN,pines:PINES.map(function(p){return {x:p[0],z:p[1],r:.62*p[2]};}),path:PATH.map(function(p,i){return pathAt(i/(PATH.length-1));}),tinted:saved?saved.length:0,finale:finale,practice:!!practice,
      kittens:cats.map(function(c){return {id:c.k.id,x:c.root.position.x,z:c.root.position.z,spot:c.spot,home:c.home,walking:!!c.walk,model:!!c.owner,waiting:waiting(c)};}),
      stones:pathStones.map(function(s){return [s[0],s[1],s[2]];}),
      lit:lanterns.map(function(l){return l.lit;}),hiddenFlowers:hiddenFlowers.length,snow:snow?snow.geometry.attributes.position.count:0};}
  };
})(window,document);

