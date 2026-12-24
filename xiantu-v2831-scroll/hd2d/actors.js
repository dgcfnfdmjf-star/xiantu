/* Shared HD-2D billboards. The map owns the camera, simulation and draw order.
 * All public rectangles are in CSS pixels, measured from the top left. */
window.HD2DActors = (() => {
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const light={
    south:         {sun:'255,233,188',shade:'34,58,62', fog:'223,229,207',near:18,far:51},
    east:          {sun:'255,233,188',shade:'29,66,61', fog:'213,233,215',near:19,far:48},
    north:         {sun:'255,230,189',shade:'52,86,128',fog:'195,221,239',near:21.4,far:43},
    human_peaks:   {sun:'255,233,188',shade:'40,60,66', fog:'224,238,224',near:19.5,far:45},
    human_valleys: {sun:'255,233,188',shade:'63,60,82', fog:'241,238,220',near:19,far:51}
  };

  // Each view owns its tap. No synchronous readPixels or extra render loop.
  function depthTap(T,renderer,camera) {
    if(!renderer.capabilities.isWebGL2)return null;
    const gl=renderer.getContext();
    function attach(rt) {
      rt.depthTexture??=new T.DepthTexture(rt.width,rt.height,T.UnsignedIntType);
      return rt;
    }
    const target=attach(new T.WebGLRenderTarget(1,1));
    const small=new T.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    const screen=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const plane=new T.PlaneGeometry(2,2);
    function pass(fragmentShader) {
      const scene=new T.Scene();
      const material=new T.ShaderMaterial({
        uniforms:{tex:{value:null},n:{value:0},f:{value:0}},
        depthTest:false,depthWrite:false,
        vertexShader:'varying vec2 st; void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:'varying vec2 st; uniform sampler2D tex; '+fragmentShader
      });
      const mesh=new T.Mesh(plane,material);
      mesh.frustumCulled=false;
      scene.add(mesh);
      return {scene,material,uniforms:material.uniforms};
    }
    const copy=pass('void main(){gl_FragColor=vec4(texture2D(tex,st).rgb,1.);}');
    const pack=pass(`uniform float n,f;
      void main(){
        float d=texture2D(tex,st).r;
        float v=floor(clamp(n/(f-d*(f-n)),0.,1.)*65535.+.5);
        gl_FragColor=vec4(0.,floor(v/256.)/255.,mod(v,256.)/255.,1.);
      }`);
    const queue=[],free=[];
    let frame=null,serial=0,deferred=null,disposed=false;
    function size(w,h) { target.setSize(w,h); }
    function blit() {
      copy.uniforms.tex.value=target.texture;
      renderer.setRenderTarget(null);
      renderer.render(copy.scene,screen);
    }
    function issue({rt,meta,near}) {
      const {pw,ph,far}=meta,previous=renderer.getRenderTarget();
      const buffer=free.pop()||gl.createBuffer();
      if(!buffer)throw Error('Depth buffer unavailable');
      small.setSize(pw,ph);
      pack.uniforms.tex.value=rt.depthTexture;
      pack.uniforms.n.value=near;
      pack.uniforms.f.value=far;
      try {
        renderer.setRenderTarget(small);
        renderer.render(pack.scene,screen);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER,pw*ph*4,gl.STREAM_READ);
        gl.readPixels(0,0,pw,ph,gl.RGBA,gl.UNSIGNED_BYTE,0);
        const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if(!sync)throw Error('Depth fence unavailable');
        queue.push({buffer,sync,meta});
        gl.flush();
      } catch(error) {
        gl.deleteBuffer(buffer);
        throw error;
      } finally {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
        renderer.setRenderTarget(previous);
      }
    }
    function capture(rt=target) {
      const e=camera.matrixWorldInverse.elements;
      const meta={
        id:++serial,pw:Math.ceil(rt.width/4),ph:Math.ceil(rt.height/4),far:camera.far,
        vp:new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements,
        p5:camera.projectionMatrix.elements[5],asp:camera.aspect,tan:Math.abs(e[6]/e[5])
      };
      // Keep at most two transfers in flight. Coalesce excess poses, retaining
      // the final one even if the lens stops before a fence is signalled.
      deferred={rt,meta,near:camera.near};
      if(queue.length<2){issue(deferred);deferred=null;}
      return serial;
    }
    function poll() {
      while(queue.length){
        const {sync,buffer,meta}=queue[0];
        const status=gl.clientWaitSync(sync,0,0);
        if(status===gl.TIMEOUT_EXPIRED)break;
        queue.shift();
        gl.deleteSync(sync);
        free.push(buffer);
        if(status===gl.WAIT_FAILED)throw Error('Depth readback failed');
        const px=new Uint8Array(meta.pw*meta.ph*4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
        try{gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,px);}
        finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
        frame={...meta,px};
      }
      if(deferred&&queue.length<2){issue(deferred);deferred=null;}
      return frame;
    }
    function dispose() {
      if(disposed)return;
      disposed=true;
      for(const job of queue){gl.deleteSync(job.sync);gl.deleteBuffer(job.buffer);}
      for(const buffer of free)gl.deleteBuffer(buffer);
      queue.length=free.length=0;
      deferred=frame=null;
      target.dispose();small.dispose();plane.dispose();
      copy.material.dispose();pack.material.dispose();
    }
    return {target,attach,size,blit,capture,poll,dispose};
  }

  // A single map draws at a time. Dispose the underlying stores as well as the
  // JS references when the view, player or quality tier changes.
  const tiles=new Map();
  let state=null,region=null,owner=null,low=false,bytes=0,limit=0;
  let masks=new WeakMap(),work=null,maskSource=null,lastPixels=null,epoch=0;
  function surface(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    return canvas.getContext('2d');
  }
  function release(id) {
    if(id&&region!==id)return;
    for(const ctx of [...tiles.values(),work,maskSource])if(ctx)ctx.canvas.width=ctx.canvas.height=0;
    tiles.clear();bytes=0;
    masks=new WeakMap();
    state=region=owner=work=maskSource=lastPixels=null;
  }
  window.addEventListener('pagehide',()=>release());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});

  function begin(ctx,{region:id,w,h,dpr=1,frame=null,t,sx=1}) {
    if(id!==region||owner!==player||low!==PERF_CONFIG.lowEnd){
      release();
      region=id;owner=player;low=PERF_CONFIG.lowEnd;
      limit=(PERF_CONFIG.mobile?4:12)*1024*1024;
    }
    if(frame?.px!==lastPixels){
      epoch++;
      lastPixels=frame?.px;
    }
    state={ctx,w,h,dpr,frame,t,sx,labels:[],bodies:[],focus:fieldHerbFocus(),names:ensureMapLabelStateV211()};
  }

  // Read the original depth decisions throughout the pass, so filtering one
  // cell never propagates down a row. One scratch grid serves all actors.
  const samples=new Uint8Array(28*36);
  function maskAlpha(i,w) {
    const s=samples,c=s[i];
    // Keep continuous one-cell rails and gaps. Elsewhere a 3x3 vote rejects
    // isolated dither dots, with two intermediate levels at a split edge.
    if((s[i-1]===c&&s[i+1]===c)||(s[i-w]===c&&s[i+w]===c))return c*255;
    const count=s[i-w-1]+s[i-w]+s[i-w+1]+s[i-1]+c+s[i+1]+s[i+w-1]+s[i+w]+s[i+w+1];
    return clamp(count-3,0,3)*85;
  }

  // The image may be panned or held while a newer camera is in flight. Always
  // compute the sample centre AND the metres-to-texels ratio in the old VP.
  function coverage(o,scene,shape,unit) {
    const f=state.frame;
    if(!f)return {visible:1};
    const [x,y,z]=scene,{half,top,bottom,height}=shape;
    const old=masks.get(o);
    if(old&&old.epoch===epoch&&old.id===f.id&&old.x===x&&old.y===y&&old.z===z&&
       old.unit===unit&&old.half===half&&old.top===top&&old.height===height)return old;
    const m=f.vp,d=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(d<1)return {visible:1};
    const u=.5+.5*(m[0]*x+m[4]*y+m[8]*z+m[12])/d;
    const v=.5+.5*(m[1]*x+m[5]*y+m[9]*z+m[13])/d;
    const ky=unit*f.p5/(2*d),kx=ky/f.asp;
    const cols=low?14:28,rows=low?18:36;
    const img=old?.img||new ImageData(cols,rows);
    const pixels=img.data,dx=2*half*kx*f.pw/cols,left=(u-half*kx)*f.pw+dx/2;
    let blocked=false;
    for(let j=0;j<rows;j++){
      const up=top-(j+.5)*(top+bottom)/rows;
      const row=Math.floor((v+up*ky)*f.ph);
      // Below the feet the shadow follows the ground towards the lens.
      const threshold=(d+(up<0?up/Math.max(.2,f.tan):-up*f.tan)*unit-.30)*65535/f.far;
      for(let i=0;i<cols;i++){
        const col=Math.floor(left+i*dx),offset=(row*f.pw+col)*4;
        const show=col<0||row<0||col>=f.pw||row>=f.ph||
          f.px[offset+1]*256+f.px[offset+2]>=threshold;
        samples[j*cols+i]=show;
        if(!show)blocked=true;
      }
    }
    let n=0,seen=0,partial=false,changed=false;
    if(blocked)for(let j=0;j<rows;j++){
      const up=top-(j+.5)*(top+bottom)/rows;
      for(let i=0;i<cols;i++){
        const index=j*cols+i,a=4*index+3;
        const alpha=i&&j&&i<cols-1&&j<rows-1?maskAlpha(index,cols):samples[index]*255;
        if(pixels[a]!==alpha){pixels[a]=alpha;changed=true;}
        if(alpha<255)partial=true;
        // Count the filtered body only, excluding the margins and shadow.
        if(up>=0&&up<=height&&Math.abs((i+.5)/cols-.5)<.28){n+=255;seen+=alpha;}
      }
    }
    // Recycle one mask and at most one composite tile per actor. Advancing
    // the camera must not let obsolete composites evict the whole gait atlas.
    const result=old||{};
    // Camera movement often leaves every cell unchanged. The cached composite
    // is still exact in that case, even though the depth frame has advanced.
    if(changed)result.key=null;
    Object.assign(result,{id:f.id,epoch,x,y,z,unit,half,top,height,img,partial,visible:n?seen/n:1});
    if(!old)masks.set(o,result);
    return result;
  }

  // Pixels per source unit. South supplies the original projected 2.1 m
  // height (including the effect of the sloping deck and lens pitch).
  function scaleFor(kind,q) {
    const {ppm}=q,pickup=kind==='pickup',npc=kind==='npc';
    switch(region){
      case 'south': {
        const size=clamp(q.size??ppm*.027,.48,1.8);
        return pickup?Math.max(.86,size):npc?size*.94:size;
      }
      case 'east':return ppm*(pickup ? .021 : .0275);
      case 'north':return ppm*(pickup ? .72 : kind==='monster' ? .76 : .85)/25;
      case 'human_peaks': {
        const portrait=clamp((1.45-state.w/state.h)/.7,0,1);
        const factor=.90+.06*portrait*portrait*(3-2*portrait);
        return ppm/(FLAT_WORLD.width/80)*(kind==='hero'?factor:1);
      }
      case 'human_valleys':return clamp(ppm*(pickup ? .023 : .028),.67,2.35);
    }
  }

  // First opaque rows of the existing 128x160 gait cells, front/side/back.
  const insets={
    ape:[37,47,32],bandit:[11,13,12],bat:[63,61,59],celestial:[40,10,34],
    cultivator:[11,11,11],demon:[18,15,12],dragon:[28,10,24],eagle:[29,27,26],
    fox:[30,49,47],'frost-wolf':[30,63,39],ghost:[11,15,14],golem:[27,28,22],
    phoenix:[15,10,33],rabbit:[16,26,17],serpent:[30,33,33],spider:[66,80,77],
    tiger:[38,67,38],treant:[19,13,11],turtle:[74,82,74],wolf:[30,64,41]
  };
  function pose(kind,o) {
    if(kind==='monster'){
      const s=monsterWalkStateV1(o);
      const atlas=s.key==='frost-wolf'||s.key==='phoenix'?s.key:s.profile.atlas;
      const ready=!!monsterWalkImageV1(atlas),moving=s.moving&&!(o.battleCooldown>0);
      const row=s.dir===2||s.dir===6?1:s.dir>=3&&s.dir<=5?2:0;
      const frame=moving?MONSTER_WALK_CYCLE_V1[Math.floor(s.phase/(Math.PI/2))]:0;
      const h=o.enemy._isElite?86:76,pad=ready?insets[atlas][row]:7;
      const flying=['bat','ghost','bird'].includes(s.family);
      const radius=['rabbit','fox','bat','turtle'].includes(s.family)?15:
        ['tiger','golem','treant','ape','dragon'].includes(s.family)?25:20;
      return {half:ready?40:60,top:84,bottom:12,height:h*(1-pad/160)-6,
        radius:radius*h/76,flying,bob:moving&&ready?Math.sin(s.phase*2)*s.profile.bob:0,
        key:ready?'m/'+atlas+'/'+s.dir+'/'+frame+'/'+h:null,
        draw(c){c.translate(0,-18);drawInkEnemyV2833(c,o);}};
    }
    if(kind==='npc'){
      const s=mapNpcWalkV1,gait=s?.poi===o&&MAP_NPC_GAITS_V2[o.id];
      const moving=gait&&mapNpcSteppingV2(s);
      if(gait)s.renderMoving=moving;
      const ready=gait&&mapNpcWalkFramesV2(gait.key);
      const frame=moving?MAP_NPC_WALK_CYCLE_V2[Math.floor(s.phase/(Math.PI/2))]:0;
      const child=o.id==='beast_npc';
      return {half:44,top:96,bottom:12,height:child?70:o.id==='mentor_npc'?90:86,
        radius:child?16:21,bob:moving&&ready?Math.sin(s.phase*2)*gait.bob:0,
        key:ready?'n/'+gait.key+'/'+s.dir+'/'+frame:null,
        draw(c){
          c.translate(0,-24);
          if(!gait||!drawMapNpcWalkFrameV2(c,s,gait,moving,true))drawMapNpcStillV2863(c,o);
        }};
    }
    if(kind==='hero')return {half:42,top:94,bottom:12,height:85,draw(c){
      c.translate(-o.x,-o.y-17);
      drawActor25DV2770(c,o);
    }};
    if(kind==='war')return {half:56,top:112,bottom:14,
      height:((o.rank?51:45)+(o.liftV2841||0))*WAR_ART_V286888.unit,draw(c){
      c.translate(-o.x,-o.y);drawWarUnitV2840(c,o);
    }};
    if(kind==='post')return {half:64,top:136,bottom:16,height:125,draw(c){
      c.scale(WAR_ART_V286888.post,WAR_ART_V286888.post);
      warFlagV2840(c,0,0,0,0,'令');
    }};
    return {half:36,top:96,bottom:20,height:o.exploreTypeV2828===0?59:44,draw(c){
      c.translate(0,region==='east'||region==='human_peaks'?-17:-12);
      drawExplorationPresenceV286889(c,o);
    }};
  }

  function pool(ctx,x,y,rx,ry,color,alpha) {
    ctx.save();
    ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba('+color+','+alpha+')');
    g.addColorStop(.5,'rgba('+color+','+alpha*.55+')');
    g.addColorStop(1,'rgba('+color+',0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  function pickupRing(c,o) {
    const r=o.r+16;
    c.save();
    c.beginPath();c.ellipse(0,0,r,r*.42,0,0,Math.PI*2);
    c.fillStyle='rgba(239,201,108,.12)';c.fill();
    c.strokeStyle='rgba(239,201,108,.78)';c.lineWidth=3;
    c.setLineDash([8,8]);c.stroke();
    c.restore();
  }
  function shadow(c,kind,p,near) {
    const shade='20,28,28';
    if(kind==='hero'){
      // The avatar already paints the planted shoe (or its small flight shadow).
      if(typeof swordFlightV2896==='undefined'||!swordFlightV2896)pool(c,7,1,29,7,shade,.36);
      c.save();c.scale(1,.42);
      drawRealmAura(c,0,0,38,getRealmVisualTier(player.level||0),
        {alpha:.82+Math.min(3,player.phase||0)*.12,compact:PERF_CONFIG.ultraSmooth});
      c.restore();
    }else if(p.radius){
      const r=p.radius;
      if(kind==='npc'&&near)pool(c,0,0,r*1.95,r*.63,'255,213,102',.65);
      if(p.flying)pool(c,3,1,r,r*.28,shade,.26);
      else{
        pool(c,r*.54,r*.12,r*1.5,r*.36,shade,.39);
        pool(c,0,0,r*1.06,r*.33,shade,.76);
      }
    }
  }

  function shade(c,w,h,fog) {
    const l=light[region];
    c.globalCompositeOperation='source-atop';
    let g=c.createLinearGradient(0,0,w,h*.55);
    g.addColorStop(0,'rgba('+l.sun+',.16)');
    g.addColorStop(.5,'rgba('+l.sun+',0)');
    g.addColorStop(1,'rgba('+l.shade+',.18)');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    g=c.createLinearGradient(0,h*.61,0,h*.93);
    g.addColorStop(0,'rgba('+l.shade+',0)');
    g.addColorStop(1,'rgba('+l.shade+',.30)');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    if(fog){c.fillStyle='rgba('+l.fog+','+fog+')';c.fillRect(0,0,w,h);}
    c.globalCompositeOperation='source-over';
  }
  function cached(key) {
    const c=tiles.get(key);
    if(c){tiles.delete(key);tiles.set(key,c);}
    return c;
  }
  function remember(key,c) {
    const old=tiles.get(key);
    if(old){
      bytes-=old.canvas.width*old.canvas.height*4;
      tiles.delete(key);
      if(old!==c)old.canvas.width=old.canvas.height=0;
    }
    const {width,height}=c.canvas;
    bytes+=width*height*4;
    tiles.set(key,c);
    while(bytes>limit){
      const [first,ctx]=tiles.entries().next().value;
      bytes-=ctx.canvas.width*ctx.canvas.height*4;
      tiles.delete(first);
      ctx.canvas.width=ctx.canvas.height=0;
    }
  }
  function scratch(w,h) {
    if(!work)work=surface(w,h);
    if(work.canvas.width<w)work.canvas.width=w;
    if(work.canvas.height<h)work.canvas.height=h;
    work.setTransform(1,0,0,1,0,0);
    work.globalCompositeOperation='source-over';
    work.clearRect(0,0,w,h);
    return work;
  }
  function paint(kind,o,p,q,mask,near,close) {
    const {ctx}=state,hero=kind==='hero';
    const cut=mask?.partial,lit=!low&&kind!=='pickup';
    if(!cut)shadow(ctx,kind,p,near);
    // Only the main canvas receives the breathing / planted-foot transform.
    // drawActor25DV2770 advances the gait, so it runs exactly once per draw.
    const juice=hero&&typeof playerJuiceV2893==='function'&&playerJuiceV2893(ctx,{x:0,y:-17});
    try{
      if(!cut&&!lit){p.draw(ctx);return;}
      const {half,top,bottom}=p;
      const ratio=hero||kind==='npc'?3:2;
      const w=2*half*ratio,h=(top+bottom)*ratio;
      const l=light[region];
      const fog=hero||close?0:Math.round(11*clamp((q.depth-l.near-6)/(l.far-l.near-6),0,1))*.02;
      let key=lit&&p.key&&p.key+'/'+fog;
      const offset=key?p.bob:0;
      const masked=key&&cut&&!offset;
      const scale=cut?Math.min(ratio,Math.max(1,Math.ceil(scaleFor(kind,q)*state.dpr))):ratio;
      const mw=2*half*scale,mh=(top+bottom)*scale;
      if(masked&&mask.key===key&&mask.near===near){
        const stored=cached(mask);
        if(stored?.canvas.width===mw&&stored.canvas.height===mh){
          ctx.drawImage(stored.canvas,-half,-top,2*half,top+bottom);return;
        }
      }
      let tile=key&&cached(key);
      if(!tile){
        tile=key?surface(w,h):scratch(w,h);
        tile.save();
        tile.setTransform(ratio,0,0,ratio,half*ratio,top*ratio);
        if(cut&&!key)shadow(tile,kind,p,near);
        if(key)tile.translate(0,-offset);
        p.draw(tile);
        tile.restore();
        // Read the chosen gait AFTER advancing it. The contact shadow belongs
        // to the same cell. Airborne bob and the fallback avatar stay live.
        if(hero&&paintedActorGroundedV2838()){
          const a=PAINTED_ACTOR_V2838;
          key='hero/'+a.dir+'/'+(a.moving?Math.floor(a.phase/(Math.PI/2))+1:0);
          const ready=cached(key);
          if(ready){ctx.drawImage(ready.canvas,0,0,w,h,-half,-top,2*half,top+bottom);return;}
          work=null;
        }
        if(lit)shade(tile,w,h,fog);
        if(key)remember(key,tile);
      }
      // Keep continuous bob outside the cached colour cell. The mask clips
      // both the moving feet and the shadow, even at the edge of a rail.
      if(cut){
        if(key){
          let c=masked?tiles.get(mask):scratch(mw,mh);
          if(masked){
            if(c?.canvas.width===mw&&c.canvas.height===mh)c.clearRect(0,0,mw,mh);
            else c=surface(mw,mh);
          }
          c.save();c.setTransform(scale,0,0,scale,half*scale,top*scale);
          shadow(c,kind,p,near);c.restore();
          c.drawImage(tile.canvas,0,offset*scale,mw,mh);tile=c;
        }
        const {img}=mask;
        maskSource??=surface(img.width,img.height);
        maskSource.putImageData(img,0,0);
        tile.globalCompositeOperation='destination-in';
        tile.imageSmoothingEnabled=true;
        const cw=key?mw:w,ch=key?mh:h;
        tile.drawImage(maskSource.canvas,0,0,cw,ch);
        tile.globalCompositeOperation='source-over';
        ctx.drawImage(tile.canvas,0,0,cw,ch,-half,-top,2*half,top+bottom);
        if(masked){
          mask.key=key;mask.near=near;
          remember(mask,tile);
        }
      }else ctx.drawImage(tile.canvas,0,0,w,h,-half,offset-top,2*half,top+bottom);
    }finally{if(juice)ctx.restore();}
  }

  function actor(kind,o,q) {
    const {ctx,sx,bodies,labels,focus,names}=state;
    const {x,y,ppm,scene}=q,k=scaleFor(kind,q),p=pose(kind,o);
    const hero=kind==='hero',npc=kind==='npc',enemy=kind==='monster';
    const near=FLAT_WORLD.nearby===o;
    const close=enemy&&Math.hypot(o.x-FLAT_WORLD.player.x,o.y-FLAT_WORLD.player.y)<150;
    // Keep the active interaction and the herb route legible through foliage.
    const pickup=kind==='pickup',prompt=pickup&&(near||o===focus);
    const mask=hero||prompt?null:coverage(o,scene,p,k/ppm);
    const visible=mask?.visible??1;
    const reveal=npc&&near&&visible<.35;
    const shown=visible>=.04||reveal;
    const half=(hero?26:npc?29:kind==='post'?46:kind==='pickup'?27:p.half*.67)*k*sx;
    const box=shown?{x:x-half,y:y-p.height*k,w:half*2,h:p.height*k}:null;
    if(shown){
      ctx.save();
      try{
        ctx.translate(x,y);ctx.scale(k*sx,k);
        if(reveal)ctx.globalAlpha*=.38;
        // The tracked plant has its own ring. Leave harvested stems unmarked.
        if(pickup&&near&&o!==focus&&!(o.exploreTypeV2828===0&&explorationV2828().claimed[o.id]))
          pickupRing(ctx,o);
        paint(kind,o,p,q,reveal?null:mask,near,close);
      }finally{ctx.restore();}
      bodies.push(box);
      if(hero)state.hero=box;
    }
    const priority=near?0:o===focus?1:close?2:3;
    const top=y-p.height*k;
    if(enemy){
      if(shown)labels.push({bar:o,x,y:top-9,priority});
      if(close||shown&&o.battleCooldown>0){
        const e=o.enemy,weak=close&&weaknessV286821(e),risk=close&&enemyRiskV286817(e);
        const text=close?String(e.name||'敌人').slice(0,12)+' · '+risk.label+
          (weak?' · '+SKILL_ELEMENT_META_V212[weak].short+'弱点':'')+(o.battleCooldown>0?' · 警戒':''):'警戒';
        labels.push({text,x,y:y+20,risk:risk?.color||'#702f29',priority,close,elite:e._isElite});
      }
    }else if(shown&&npc){
      if(names||reveal)labels.push({poi:o,text:o.name,x,y:y+19,priority});
      const status=mapNpcStatusV2864(o);
      if(status)labels.push({poi:o,text:status,x,y:top-17,priority,above:true});
    }else if(shown&&kind==='post'){
      labels.push({poi:o,text:'军令台',x,y:y+22,priority});
    }else if(kind==='pickup'&&(o===focus||shown&&near&&names)){
      const claimed=explorationV2828().claimed[o.id];
      const text=claimed?(o.exploreTypeV2828===0?'已采过':'已领取'):o.name;
      labels.push({poi:o,text,x,y:top-17,above:true,priority});
    }
    return {visible,box};
  }

  function overlaps(a,b) {
    return a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y;
  }
  function controls() {
    const {ctx,w,h}=state,rects=[];
    const area=ctx.canvas.getBoundingClientRect();
    if(!area.width||!area.height)return rects;
    const hud=[document.querySelector('.world-hud'),document.getElementById('worldMinimap'),
      document.getElementById('xtQuestBar'),document.querySelector('.world-location-card'),
      document.querySelector('#worldInteract.show')];
    if(PERF_CONFIG.mobile)hud.push(document.getElementById('virtualJoystick'),document.getElementById('touchAction'));
    for(const el of hud){
      const r=el?.getBoundingClientRect();
      if(r?.width&&r.height&&getComputedStyle(el).visibility!=='hidden')rects.push({x:(r.left-area.left)*w/area.width,y:(r.top-area.top)*h/area.height,
        w:r.width*w/area.width,h:r.height*h/area.height});
    }
    return rects;
  }
  function health(ctx,o,b) {
    const e=o.enemy,width=e._isElite?54:44;
    const pct=clamp((e.hp||0)/Math.max(1,e.maxHp||e.hp||1),0,1);
    const y=Math.round(b.y+b.h/2-2.5);
    ctx.fillStyle='rgba(0,0,0,.72)';ctx.fillRect(b.x,y,width,5);
    ctx.fillStyle=pct>.5?'#4caf50':pct>.25?'#ffb74d':'#f44336';
    ctx.fillRect(b.x,y,width*pct,5);
    if(e._isElite){
      ctx.fillStyle='#ffd86b';
      ctx.fillText('★',b.x+width+8,y+3);
    }
  }
  function end({avoid=[],labels=[]}={}) {
    const {ctx,h,bodies,focus,names,sx}=state,hits=[];
    // Baihua can have a logical backing width larger than its CSS width.
    // Lay out and draw text at physical aspect, then return logical hit boxes.
    const w=state.w/sx;
    const screen=b=>sx===1?b:{...b,x:b.x/sx,w:b.w/sx};
    const hero=state.hero&&screen(state.hero),hud=controls().map(screen);
    const occupied=[...bodies.map(screen),...avoid.map(screen),...hud];
    const queue=state.labels;
    if(names)for(const {poi,x,y,text=poi.name} of labels){
      queue.push({poi,x,y,text,building:true,priority:poi===FLAT_WORLD.nearby?0:3});
    }
    queue.sort((a,b)=>a.priority-b.priority);
    ctx.save();
    try{
      ctx.scale(sx,1);
      ctx.font='600 '+(PERF_CONFIG.mobile?12:13)+'px serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=1;
      for(const l of queue){
        const {bar,y,poi,risk}=l,x=l.x/sx;
        if(l.priority===3&&(x<0||x>w||y< -24||y>h+24))continue;
        const elite=bar?.enemy._isElite;
        const width=bar?(elite?70:44):Math.ceil(ctx.measureText(l.text).width)+20;
        const height=bar?(elite?15:5):24;
        function find(width,height,alert=false) {
          if(width>w-8)return null;
          const dir=l.above||bar?-1:1;
          const offsets=bar?[[0,0],[0,-10],[0,-20]]:
            [[0,0],[0,dir*26],[-width*.65,0],[width*.65,0],[0,dir*52]];
          if(alert||l.priority<2)offsets.push([-width-12,0],[width+12,0],[0,dir*78],[0,-dir*26]);
          if(l.building&&hero&&overlaps({x:x-width/2,y:y-height/2,w:width,h:height},hero)){
            // Use the actual projected bounds. A fixed offset can still be
            // inside a tall hero, especially at a door on the camera axis.
            const left=hero.x-x-width/2-5,right=hero.x+hero.w-x+width/2+5;
            const sides=Math.abs(left)<Math.abs(right)?[left,right]:[right,left];
            offsets.push([0,hero.y+hero.h-y+height/2+6],...sides.map(dx=>[dx,0]),
              [0,hero.y-y-height/2-6]);
          }
          if(bar){
            // Slide only as far as the edge of an expanded HUD panel,
            // keeping the bar close to its owner even on a narrow screen.
            for(const r of hud){
              const cx=x+(elite?8:0);
              const dx=[r.x+r.w+4+width/2-cx,r.x-4-width/2-cx].find(d=>Math.abs(d)<=width);
              if(dx!=null&&y>=r.y-height&&y<=r.y+r.h+height)
                for(const dy of [0,-10,-20,-30,-40])offsets.push([dx,dy]);
            }
            offsets.push([0,-30],[0,-40]);
          }
          for(const [dx,dy] of offsets){
            const b={x:clamp(Math.round(x+dx-width/2+(elite?8:0)),4,w-width-4),
              y:clamp(Math.round(y+dy-height/2),3,h-height-3),w:width,h:height};
            if(occupied.some(o=>overlaps(b,o)))continue;
            return b;
          }
          if(alert){
            // At the edge of a crowded viewport search outwards from the
            // shoulder for the nearest free warning, including above the pad.
            for(let r=1;r<=Math.ceil(Math.max(w,h)/20);r++){
              for(let i=-r;i<=r;i++)for(const j of [-r,r]){
                const b={x:clamp(x+i*20-9,4,w-22),y:clamp(y+j*20-9,4,h-22),w:18,h:18};
                if(!occupied.some(o=>overlaps(b,o)))return b;
              }
            }
          }
          return null;
        }
        // Keep the route's herb conspicuous when an ordinary warning would
        // cover the destination. An elite retains the full plaque if it fits.
        const conflict=focus&&l.close&&!l.elite&&hits.some(b=>b.poi===focus&&
          Math.abs(x-b.x-b.w/2)<(width+b.w)/2&&Math.abs(y-b.y-b.h/2)<80);
        let b=conflict?null:find(width,height);
        const alert=!b&&l.close;
        if(alert)b=find(18,18,true);
        if(!b)continue;
        occupied.push(b);
        if(bar){health(ctx,bar,b);continue;}
        const cx=b.x+b.w/2,cy=b.y+b.h/2;
        roundedRectPathV211(ctx,b.x,b.y,b.w,b.h,alert?9:7);
        ctx.fillStyle=alert?'#592d27':risk?'rgba(247,235,207,.96)':'rgba(12,36,32,.90)';
        ctx.fill();ctx.strokeStyle=poi===FLAT_WORLD.nearby||alert?'#f9d684':'#baae80';ctx.stroke();
        ctx.fillStyle=alert?'#fff1cd':risk||'#fff3cb';
        ctx.fillText(alert?'!':l.text,cx,cy+1);
        if(poi)hits.push({poi,...b});
      }
    }finally{ctx.restore();state=null;}
    if(sx!==1)for(const b of hits){b.x*=sx;b.w*=sx;}
    return hits;
  }

  return {depthTap,begin,actor,end,release};
})();
