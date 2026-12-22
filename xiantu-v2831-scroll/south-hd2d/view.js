/* Southern map presentation. FLAT_WORLD owns all movement, actors and actions. */
(() => {
  'use strict';
  const base=document.currentScript.src;

  function script(src) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.onload = () => { tag.remove(); resolve(); };
      tag.onerror = () => { tag.remove(); reject(new Error(src)); };
      tag.src = new URL(src,base);
      document.head.appendChild(tag);
    });
  }
  async function image(src) {
    const canvas = new Image();
    canvas.src = new URL(src,base);
    await canvas.decode();
    return {canvas};
  }

  // Reuse the game's swept-circle collision and navigation. Render units are
  // metres, but logical positions, including the player's footprint, stay in
  // map units. The same shapes are used for monsters and walking NPCs.
  function footprints(model) {
    const {width, depth, scale, obstacles, bridges, riverX, riverRadius, deckCoords, pool} = model;
    const solids = [];
    function circle(x, z, r) {
      if (Math.abs(x) > width/2+r || Math.abs(z) > depth/2+r) return;
      solids.push({x:(x+width/2)*scale, y:(z+depth/2)*scale, radius:r*scale, type:'wild-scene'});
    }
    for (const o of obstacles) {
      if (o.radius) { circle(o.x, o.z, o.radius); continue; }
      const r = Math.min(o.rx, o.rz, .85);
      const nx = Math.ceil((o.rx-r)/r*2), nz = Math.ceil((o.rz-r)/r*2);
      for (let i=0; i<=nx; i++) for (let j=0; j<=nz; j++) {
        circle(o.x + (o.rx-r)*(2*i/(nx||1)-1), o.z + (o.rz-r)*(2*j/(nz||1)-1), r);
      }
    }
    // Keep a continuous channel below the three decks and close the sides
    // with the actual rails. Never cover a diagonal bridge with a bank circle.
    for (let z=-depth/2; z<=depth/2; z+=.54) {
      const x=riverX(z), radius=riverRadius(z);
      for (const side of [-1,0,1]) {
        const cx=x+side*radius*.65, r=radius*.38;
        if (bridges.some(b=>{
          const p=deckCoords(b,cx,z);
          return Math.abs(p.along)<b.half+r && Math.abs(p.across)<1.35+r;
        })) continue;
        circle(cx,z,r);
      }
    }
    for (const b of bridges) for (const side of [-1,1]) {
      for (let d=-b.half; d<=b.half; d+=.56) {
        circle(b.x+d*b.ux-side*1.58*b.uz, b.z+d*b.uz+side*1.58*b.ux, .13);
      }
    }
    for (let i=0; i<28; i++) {
      const a=i*Math.PI/14;
      circle(pool.x+(pool.rx-.65)*Math.sin(a), pool.z+(pool.rz-.65)*Math.cos(a), .7);
    }
    circle(pool.x,pool.z,pool.rz-.45);
    return solids;
  }

  // Spatial index only for route searches. Each small candidate segment sees
  // all overlapping physical circles, including those in adjacent bins.
  function indexFor(blockers) {
    const bins = new Map(), cell = n => Math.floor(n/96);
    for (const b of blockers) {
      for (let y=cell(b.y-b.limit);y<=cell(b.y+b.limit);y++)
        for (let x=cell(b.x-b.limit);x<=cell(b.x+b.limit);x++) {
          const key=y*64+x;
          if (!bins.has(key)) bins.set(key,[]);
          bins.get(key).push(b);
        }
    }
    const empty=[];
    return (x,y,u,v) => cell(x)===cell(u) && cell(y)===cell(v)
      ? bins.get(cell(y)*64+cell(x)) || empty : blockers;
  }

  // Interactive volumes in local metres, relative to each original POI.
  // The elder and exploration points have moving / screen-sized targets.
  const buildings = {
    village: [-5.6,-8,5.6,.4,7],
    shop: [-4.7,-8,4.7,.35,9],
    market: [-5,-4.3,8.5,4.4,3.6],
    home: [-4.5,-7,4.5,.4,5.5],
    romance: [-3.6,-3.6,3.6,3.6,6.3],
    rest: [-6.8,.25,3.6,8.1,1.45],
    travel_gate: [-4.5,-1,4.5,1,6.7]
  };
  function door(p) {
    if (!p || !Object.hasOwn(buildings,p.id)) return null;
    const offset={village:24,shop:20,home:16,rest:-24,travel_gate:-14};
    return {x:p.x,y:p.y+(offset[p.id]||0)};
  }

  function view(THREE,renderer,model,overview,lose) {
    const {scene,focus,bridges,deckCoords,hill,onMap,scale,width,depth}=model;
    const canvas=renderer.domElement;
    canvas.id='southHD2D';
    canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const camera=new THREE.PerspectiveCamera(38,1,.4,54);
    const v=new THREE.Vector3(), ray=new THREE.Raycaster(), box=new THREE.Box3();
    const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    const hits=[];
    let w=0,h=0,atX,atY,disposed=false,slow=0,lastRender=0;
    let previousPosition='';
    function level(x,z) {
      for(const b of bridges){
        const {along,across}=deckCoords(b,x,z);
        if(Math.abs(along)<=b.half && Math.abs(across)<1.6) return hill(along,b.half)+.045;
      }
      return 0;
    }
    function project(o, lift=0) {
      const {x,z}=onMap(o.x,o.y);
      v.set(x,level(x,z)+lift,z).project(camera);
      if (v.z>1 || v.z< -1) return null;
      return {x:(1+v.x)*w*.5, y:(1-v.y)*h*.5};
    }
    function pick(x,y) {
      if(!w || !h) return null;
      for(let i=hits.length-1;i>=0;i--){
        const q=hits[i];
        if(Math.abs(x-q.x)<=q.rx && Math.abs(y-q.y)<=q.ry) return q.poi;
      }
      ray.setFromCamera({x:x/w*2-1,y:1-y/h*2},camera);
      let poi=null,dist=Infinity;
      for(const o of FLAT_WORLD.pois){
        const body=buildings[o.id];
        if(!body)continue;
        const p=onMap(o.x,o.y);
        box.min.set(p.x+body[0],0,p.z+body[1]);
        box.max.set(p.x+body[2],body[4],p.z+body[3]);
        if(ray.ray.intersectBox(box,v) && v.distanceToSquared(camera.position)<dist){
          poi=o;dist=v.distanceToSquared(camera.position);
        }
      }
      return poi;
    }
    function ground(x,y) {
      ray.setFromCamera({x:x/w*2-1,y:1-y/h*2},camera);
      floor.constant=0;
      if(!ray.ray.intersectPlane(floor,v))return null;
      // Refine against the curved deck so taps land at the height of the boots.
      for(let i=0;i<6;i++){
        const height=level(v.x,v.z);
        if(Math.abs(height-v.y)<.005)break;
        floor.constant=-height;
        ray.ray.intersectPlane(floor,v);
      }
      return {x:(v.x+width/2)*scale,y:(v.z+depth/2)*scale};
    }
    function tap(u,v) {
      const x=u*w,y=v*h;
      const poi=pick(x,y);
      if(poi)return {x:poi.x,y:poi.y,poi};
      const point=ground(x,y);
      return point && project(point) ? {...point,poi:null} : null;
    }
    function terrain(ctx,p,t) {
      const world=ctx.canvas;
      const resize=w!==world.clientWidth || h!==world.clientHeight;
      if(resize){
        w=world.clientWidth;h=world.clientHeight;
        if(!w||!h)return;
        const d=Math.min(PERF_CONFIG.mobile?1.15:1.5,devicePixelRatio||1,
          Math.sqrt((PERF_CONFIG.mobile?540000:1600000)/(w*h)));
        renderer.setSize(Math.round(w*d),Math.round(h*d),false);
        camera.aspect=w/h;
        camera.fov=w<h?46:38;
        camera.updateProjectionMatrix();
      }
      // Break the timing sample when the walker stops. Even a very long
      // frame counts if the camera was moving continuously.
      if(!resize && p.x===atX && p.y===atY){lastRender=0;return;}
      // On a GPU missing consecutive frame budgets, let the walker cross a
      // small part of the frame before moving the lens. All sprites, taps and
      // minimap use this same, held projection. Simulation still ticks normally.
      if(!resize && lastRender && slow<3) {
        slow=t-lastRender>65?slow+1:Math.max(0,slow-1);
      }
      // Recenter once on stopping so the foliage cutout follows the hero's feet.
      if(!resize && slow>=3 && FLAT_WORLD.moving){
        const q=project(p);
        if(q && q.x>w*.29 && q.x<w*.71 && q.y>h*.42 && q.y<h*.78)return;
      }
      lastRender=t;
      atX=p.x;atY=p.y;
      const {x,z}=onMap(p.x,p.y),y=level(x,z);
      focus.value.set(x,y+1.1,z);
      camera.position.set(x,10.4+y*.48,z+15.4);
      camera.lookAt(x,1.65+y*.48,z-2.94);
      renderer.render(scene,camera);
      if(!canvas.parentNode){
        previousPosition=world.style.position;
        world.style.position='relative';
        world.before(canvas);
      }
    }
    function route(ctx,t) {
      const path=worldRouteDisplayV2881();
      if(!path)return;
      const start=project(path.start),points=[];
      if(!start)return;
      for(let i=path.index;i<path.points.length;i++){
        const q=project(path.points[i]);
        if(!q)break;
        points.push(q);
      }
      if(points.length)drawWorldRouteV2881(ctx,{start,points,index:0,end:points.at(-1)},null,t);
    }
    function draw(ctx,t,dt) {
      const world=FLAT_WORLD,p=world.player;
      terrain(ctx,p,t);
      if(!w||!h)return;
      canvas.hidden=false;
      hits.length=0;
      ctx.save();
      try{
        ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0);
        route(ctx,t);
        const items=world._drawItems;
        items.length=0;
        items.push(p);
        for(const o of world.pois)if(o.action!=='explore_v2828'||exploredPointV2828(o.x,o.y))items.push(o);
        for(const m of world.monsters)if(m.alive&&!m.inCombat&&exploredPointV2828(m.x,m.y))items.push(m);
        if(typeof appendWarUnitsV2840==='function')appendWarUnitsV2840(items,dt,{minX:0,minY:0,maxX:world.width,maxY:world.height});
        items.sort((a,b)=>a.y-b.y);
        const labels=[];
        for(const o of items){
          const q=project(o);
          if(!q||q.x< -90||q.x>w+90||q.y< -50||q.y>h+160)continue;
          const near=world.nearby===o;
          const actor=o===p||o.enemy||o._warUnitV2840;
          const npc=o.id==='mentor_npc',explore=o.action==='explore_v2828';
          const distance=Math.hypot(o.x-p.x,o.y-p.y);
          if(!actor && (near||distance<400||o===fieldHerbFocus()) &&
              (o===fieldHerbFocus()||ensureMapLabelStateV211()&&(!explore||near))) {
            labels.push({o,q,near,npc,explore});
          }
          if(!actor&&!npc&&!explore&&o.action!=='war_map_v2840')continue;
          const top=project(o,2.1);
          if(!top)continue;
          const size=Math.max(.48,Math.min(1.8,(q.y-top.y)/72));
          const k=npc?size*.73:explore?Math.max(.86,size):size;
          if(!actor)hits.push({poi:o,x:q.x,y:q.y-(npc?46:16)*k,rx:30*k,ry:(npc?54:25)*k});
          ctx.save();
          try{
            ctx.translate(q.x,q.y);ctx.scale(k,k);
            if(npc){ctx.translate(0,-24);drawMapNpcPresenceV286889(ctx,o,true);}
            else if(explore){ctx.translate(0,-12);drawExplorationPresenceV286889(ctx,o);}
            else{
              ctx.translate(-o.x,-o.y-17);
              if(o===p)drawWorldPlayer(ctx,p);
              else if(o.enemy)drawWorldMonster(ctx,o);
              else if(o._warUnitV2840)drawWarUnitV2840(ctx,o);
              else drawWarPostV2840(ctx,o);
            }
          }finally{ctx.restore();}
        }
        const hero=project(p),head=project(p,2.1);
        if(!hero||!head)return;
        for(const {o,q,near,npc,explore} of labels){
          const x=q.x,y=npc?q.y-118:explore?q.y-54:q.y+18;
          if(Math.abs(x-hero.x)<60 && y>head.y-26 && y<hero.y+16 && o!==fieldHerbFocus())continue;
          ctx.font='600 13px serif';ctx.textAlign='center';ctx.textBaseline='middle';
          const claimed=explore&&explorationV2828().claimed[o.id];
          const title=claimed?(o.exploreTypeV2828===0?'已采过':'已领取'):o.name;
          const r=Math.ceil(ctx.measureText(title).width/2)+12;
          ctx.beginPath();roundedRectPathV211(ctx,x-r,y-12,2*r,24,7);
          ctx.fillStyle='rgba(12,36,32,.88)';ctx.fill();ctx.lineWidth=1;
          ctx.strokeStyle=near?'#f9d684':'#baae80';ctx.stroke();
          ctx.fillStyle='#fff3cb';ctx.fillText(title,x,y+1);
          hits.push({poi:o,x,y,rx:r,ry:13});
        }
      }finally{ctx.restore();}
    }
    function drawViewport(ctx,mx,my) {
      // The upper corners can be past the far plane. Clip the footprint
      // to the fog band, then project all four corners rather than a diagonal.
      const farY=project({x:atX,y:atY-410})?.y||0;
      ctx.beginPath();
      for(const [x,y] of [[0,h],[0,Math.max(0,farY)],[w,Math.max(0,farY)],[w,h]]){
        const point=ground(x,y);
        if(point)ctx.lineTo(mx(point.x),my(point.y));
      }
      ctx.closePath();ctx.stroke();
    }
    function lost(e) {
      e.preventDefault();
      if(!disposed)lose();
    }
    canvas.addEventListener('webglcontextlost',lost);
    function dispose() {
      if(disposed)return;
      disposed=true;
      canvas.removeEventListener('webglcontextlost',lost);
      if(canvas.parentNode){
        document.getElementById('worldCanvas').style.position=previousPosition;
        canvas.remove();
      }
      const resources=new Set();
      scene.traverse(obj=>{
        for(const res of [obj.geometry,obj.material,obj.material?.map,obj.customDepthMaterial,obj.shadow])
          if(res)resources.add(res);
      });
      resources.forEach(r=>r.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    }
    return {draw,tap,project,drawViewport,door,overview,dispose,canvas,indexFor,colliders:footprints(model)};
  }

  window.loadSouthHD2D=async function(current,lose){
    const [garden,grove,overview]=await Promise.all([
      image('./garden.webp'), image('./grove.webp'), image('./overview.webp'),
      window.THREE?.REVISION==='128'||script('../vendor/three-r128.min.js'),
      window.buildSouthScenery||script('./scenery.js')
    ]);
    if(!current())return null;
    // Resource decoding can overlap a story or a route. Allocate the WebGL
    // context only when the existing map loop can actually display it.
    return () => {
      if(!current())return null;
      const canvas=document.createElement('canvas');
      const options={alpha:false,antialias:false,powerPreference:'low-power'};
      const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options);
      if(!context)return null;
      const renderer=new THREE.WebGLRenderer({canvas,context,...options});
      try {
        const model=buildSouthScenery(THREE,renderer,{garden,grove},PERF_CONFIG.mobile);
        return view(THREE,renderer,model,overview.canvas,lose);
      }catch(error){renderer.dispose();renderer.forceContextLoss();throw error;}
    };
  };
})();
