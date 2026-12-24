'use strict';
const {test,expect}=require('@playwright/test');

test.use({hasTouch:true,reducedMotion:'reduce'});
test.beforeEach(async ({page})=>{
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
});

async function title(page) {
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.locator('html.xiantu-v2762-ready').waitFor();
  await page.evaluate(()=>{
    mapDayPhaseV2893=()=>'day';
    mapWeatherV2893=()=>'clear';
  });
}

async function start(page) {
  await page.goto('/game-v2762.html');
  await title(page);
  await page.locator('#playerName').fill('云舟');
  await page.getByRole('button',{name:'开始修仙',exact:true}).click();
  await page.evaluate(()=>{
    player.tutorial.completedSteps=TUTORIAL_ORDER.slice();
    player.tutorial.skipped=true;
    player.firstJourneyV28687={step:5};
    tutorialState.active=false;
    closeTutorialBubble();
    closeWorldOverlay();
  });
}

async function ready(page) {
  await expect(page.locator('#southHD2D')).toBeVisible({timeout:20000});
  await expect(page.locator('#worldCanvas')).toBeVisible();
  expect(await page.evaluate(()=>[currentRegion,player.worldMapId,FLAT_WORLD.colliders===southHD2D.colliders])).toEqual(['south','south',true]);
}

async function stand(page,x,y) {
  await page.evaluate(([x,y])=>{
    resetWorldMovementV28686();
    FLAT_WORLD.monsters=[];
    FLAT_WORLD._regionSpawnPending=0;
    Object.assign(FLAT_WORLD.player,{x,y});
    revealExplorationV2828();
    ALIVE_V2893.snap=true;
  },[x,y]);
  await page.waitForFunction(()=>!ALIVE_V2893.snap);
}

async function actorScene(page,x,y) {
  await page.setViewportSize({width:1366,height:900});
  await page.addInitScript(()=>localStorage.setItem('xiantu_gfx_quality_v2876','high'));
  await start(page);await ready(page);
  await stand(page,x,y);
  await page.evaluate(()=>{
    updateWorldMonsters=()=>{};
    updateMapNpcWalkV1=()=>{};
    resetMapNpcWalkV1();
  });
}

// Observe the actual scene without exposing a renderer / test hook in production.
// A completed readback can still be from the previous camera while walking.
async function observeActors(page) {
  await page.evaluate(()=>{
    const api=window.HD2DActors, sample=window.southSample={};
    window.HD2DActors={
      ...api,
      begin(ctx,options){
        sample.frame=options.frame;
        sample.current=false;
        return api.begin(ctx,sample.unmasked?{...options,frame:null}:options);
      },
      actor(kind,object,projection){
        const result=api.actor(kind,object,projection);
        sample[kind]=result;
        if(kind==='hero'&&sample.frame){
          const m=sample.frame.vp,[x,y,z]=projection.scene;
          const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
          sample.current=Math.abs(depth-projection.depth)<.01&&Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<.01;
        }
        return result;
      },
      end(options){
        return sample.labels=api.end(options);
      }
    };
  });
  await page.waitForFunction(()=>southSample.current);
}

test('the road to the mentor clears the shop roof for both rendering and taps',async({page},info)=>{
  test.slow();
  await actorScene(page,943,812);
  expect(await page.evaluate(()=>startPointNavigationV28685({x:596,y:352,exact:true,silent:true}))).toBe(true);
  await page.waitForFunction(()=>!autoNavigationV2830&&!FLAT_WORLD.moving);
  expect(await page.evaluate(()=>Math.hypot(FLAT_WORLD.player.x-596,FLAT_WORLD.player.y-352))).toBeLessThan(1);
  await observeActors(page);
  const result=await page.evaluate(()=>{
    const {frame:f,hero,npc,labels}=southSample;
    const c=southHD2D.canvas, w=c.clientWidth,h=c.clientHeight;
    const tap=(x,y)=>southHD2D.tap(x/w,y/h)?.poi?.id;
    const center=b=>tap(b.x+b.w/2,b.y+b.h/2);
    const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
    const foot=southHD2D.project(FLAT_WORLD.pois.find(o=>o.id==='mentor_npc'));
    const name=labels.find(b=>b.poi?.id==='mentor_npc'&&b.y>=foot.y);
    // This ray went through the shop's roof about 5 m from the camera.
    // Depth is bottom-up. Check the real terrain as well as the CPU pick.
    const u=.30,v=.44,i=4*(Math.floor((1-v)*f.ph)*f.pw+Math.floor(u*f.pw));
    return {
      depth:(f.px[i+1]*256+f.px[i+2])*f.far/65535,shop:tap(w*u,h*v)==='shop',
      body:center(npc.box),name:name&&center(name),
      overlap:labels.some(b=>overlaps(b,hero.box)||overlaps(b,npc.box)),
      clipped:labels.some(b=>b.x<0||b.y<0||b.x+b.w>w||b.y+b.h>h)
    };
  });
  expect(result.depth).toBeGreaterThan(10);
  expect(result).toMatchObject({shop:false,body:'mentor_npc',name:'mentor_npc',overlap:false,clipped:false});
  await page.screenshot({path:info.outputPath('south-mentor.png')});
});

test('the near bridge rail masks the bandit’s legs and leaves his upper body clear',async({page},info)=>{
  await actorScene(page,1170,708);
  await page.evaluate(()=>{
    FLAT_WORLD.monsters=[{
      id:'bridge-bandit',regionId:'south',x:1165,y:740,alive:true,radius:18,
      dir:{x:0,y:0},dirTimer:5,battleCooldown:0,
      enemy:{name:'山贼',hp:120,maxHp:160,atk:20,def:10,level:3}
    }];
  });
  await observeActors(page);
  await page.waitForFunction(()=>!!monsterWalkImageV1('bandit'));
  const pixels=await page.evaluate(()=>{
    const c=document.querySelector('#worldCanvas'),ctx=c.getContext('2d');
    const bandit=FLAT_WORLD.monsters[0],foot=southHD2D.project(bandit);
    const d=c.width/c.clientWidth,w=Math.round(54*d),h=Math.round(115*d);
    const t=performance.now();
    function crop(alive,unmasked){
      bandit.alive=alive;
      southSample.unmasked=unmasked;
      ctx.save();ctx.resetTransform();ctx.clearRect(0,0,c.width,c.height);ctx.restore();
      southHD2D.draw(ctx,t,0);
      return ctx.getImageData(Math.round(foot.x*d-w/2),Math.round(foot.y*d)-h,w,h).data;
    }
    // The terrain under this transparent layer is static. Compare identical
    // frames with no monster, with the full sprite and with real depth.
    const empty=crop(false,false),full=crop(true,true),masked=crop(true,false);
    let clear=0,hidden=0;
    for(let i=3;i<full.length;i+=4){
      if(full[i]-empty[i]<200)continue;
      const aboveFoot=(h-Math.floor(i/(4*w)))/d;
      if(aboveFoot>45&&Math.abs(masked[i]-full[i])<12)clear++;
      if(aboveFoot>6&&aboveFoot<40&&Math.abs(masked[i]-empty[i])<32)hidden++;
    }
    return {clear,hidden,visible:southSample.monster.visible};
  });
  expect(pixels.visible).toBeGreaterThan(.04);
  expect(pixels.visible).toBeLessThan(1);
  expect(pixels.clear).toBeGreaterThan(400);
  expect(pixels.hidden).toBeGreaterThan(25);
  await page.screenshot({path:info.outputPath('south-bridge-rail.png')});
});

test('WebGL 1 keeps the 3D terrain, projected taps and movement without a depth frame',async({page})=>{
  await page.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:getContext.call(this,type,...args);
    };
  });
  await start(page);await ready(page);
  await stand(page,943,812);
  const target=await page.evaluate(()=>{
    const c=southHD2D.canvas;
    if(!(c.getContext('webgl') instanceof WebGLRenderingContext))throw Error('expected WebGL 1');
    const api=window.HD2DActors;
    let withoutDepth=false;
    window.HD2DActors={...api,begin(ctx,options){
      withoutDepth=!options.frame;
      return api.begin(ctx,options);
    }};
    try{drawFlatWorld(performance.now(),0);}finally{window.HD2DActors=api;}
    if(!withoutDepth)throw Error('expected a depth-free actor pass');
    const p=southHD2D.project({x:943,y:705});
    return southHD2D.tap(p.x/c.clientWidth,p.y/c.clientHeight);
  });
  expect(target.poi).toBeNull();
  expect(target.x).toBeCloseTo(943,1);
  expect(target.y).toBeCloseTo(705,1);
  expect(await page.evaluate(p=>handleWorldTapV2904(p.x,p.y,'mouse',p.poi),target)).toBe(true);
  await page.waitForFunction(()=>Math.hypot(FLAT_WORLD.player.x-943,FLAT_WORLD.player.y-705)<24);
  await ready(page);
});

test('south HD-2D projects the real hero and keeps all 14 round trips clear',async({page},info)=>{
  await page.setViewportSize({width:1366,height:768});
  await start(page);await ready(page);
  const results=await page.evaluate(()=>{
    const spawn=getWorldMapConfig().spawn;
    const sweep=(a,points)=>{
      for(const b of points||[]){
        const stop=resolvePlayerMotionV2896(a.x,a.y,b.x,b.y,FLAT_WORLD.player.r);
        if(Math.hypot(stop.x-b.x,stop.y-b.y)>.1)return false;
        a=b;
      }
      return !!points?.length;
    };
    return FLAT_WORLD.pois.map(o=>{
      const out=planNavigationV2830(o,spawn);
      const end=out?.at(-1);
      return [o.id,sweep(spawn,out),!!end&&Math.hypot(o.x-end.x,o.y-end.y)<o.r+62,
        !!end&&sweep(end,planNavigationV2830({...spawn,exact:true},end))];
    });
  });
  expect(results).toHaveLength(14);
  expect(results.filter(([,out,near,back])=>!out||!near||!back)).toEqual([]);
  console.log('PASS 8 POIs + 6 exploration points | 28/28 swept paths');
  await stand(page,943,812);
  await page.screenshot({path:info.outputPath('south-crossroads.png')});
  // The river away from the three bridges and the village's rear wall are solid.
  expect(await page.evaluate(()=>[
    resolvePlayerMotionV2896(1090,812,1290,812).x<1190,
    resolvePlayerMotionV2896(943,570,943,400).y>490
  ])).toEqual([true,true]);
  // Click a real roof, walk up to the door, open the original village panel.
  const point=await page.evaluate(()=>southHD2D.project({x:943,y:450},3.3));
  await page.mouse.click(point.x,point.y);
  await expect(page.locator('#storyPanel')).toHaveClass(/village-v286897/,{timeout:12000});
  await page.keyboard.press('Escape');
  await stand(page,551,744);
  await page.locator('#touchAction').click();
  await expect(page.locator('#interiorHudV286886')).toContainText('百宝阁');
  await expect(page.locator('#southHD2D')).toBeHidden();
  await page.evaluate(()=>clearInteriorV286886());
  await ready(page);
});

test.describe('touch',()=>{
  test.use({isMobile:true,deviceScaleFactor:2,viewport:{width:390,height:844}});
  test('HUD, zoom, touch, joystick, rotation and context loss',async({page},info)=>{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await start(page);await ready(page);
    await page.screenshot({path:info.outputPath('south-portrait.png'),scale:'css'});
    await page.locator('#taskBtn').tap();
    await expect(page.locator('#taskListContainer')).toBeVisible();
    await page.locator('#taskPanel').getByRole('button',{name:'关闭',exact:true}).tap();
    await page.locator('#panelToggleBtn').tap();
    await expect(page.locator('#characterPanel')).toBeVisible();
    await page.getByRole('button',{name:'关闭角色面板'}).tap();
    await page.locator('#inventoryToggleBtn').tap();
    await expect(page.locator('#mobileInventoryOverlay')).toBeVisible();
    await page.locator('.mobile-inventory-close').tap();
    await page.locator('#minimapZoomIn').tap();
    await expect(page.locator('#minimapZoomLabel')).toContainText('1.5');
    await page.locator('#minimapZoomOut').tap();
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>southHD2D.canvas.width>southHD2D.canvas.height);
    await stand(page,596,352);
    await page.locator('#worldInteract.show').waitFor();
    expect(await page.evaluate(()=>{
      const prompt=document.getElementById('worldInteract').getBoundingClientRect();
      const q=southHD2D.project(FLAT_WORLD.player,2.6);
      return prompt.bottom<q.y && prompt.left>document.querySelector('.world-hud').getBoundingClientRect().right;
    })).toBe(true);
    await stand(page,943,812);
    await page.screenshot({path:info.outputPath('south-landscape.png'),scale:'css'});
    const pad=await page.locator('#virtualJoystick').boundingBox();
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+pad.width*.5,y:pad.y+pad.height*.18}]});
    await page.waitForFunction(()=>FLAT_WORLD.player.y<790);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>!FLAT_WORLD.moving);
    await stand(page,943,812);
    const target=await page.evaluate(()=>{
      player.controlMode='touch';
      return southHD2D.project({x:943,y:705});
    });
    await page.touchscreen.tap(target.x,target.y);
    await page.waitForFunction(()=>Math.hypot(FLAT_WORLD.player.x-943,FLAT_WORLD.player.y-705)<24);
    await page.evaluate(()=>{
      const c=southHD2D.canvas;
      const lose=(c.getContext('webgl2')||c.getContext('webgl')).getExtension('WEBGL_lose_context');
      if(lose)lose.loseContext();
      else c.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
    });
    await expect(page.locator('#southHD2D')).toHaveCount(0);
    expect(await page.evaluate(()=>[currentRegion,wildSceneReadyV286898(),!!southHD2D])).toEqual(['south',true,false]);
    expect(await page.evaluate(()=>{
      drawFlatWorld(performance.now(),0);
      const c=document.querySelector('#worldCanvas'),r=c.getBoundingClientRect();
      const p=worldTapPointV2893(c,r,r.left+20,r.top+20);
      return Number.isFinite(p.x)&&Number.isFinite(p.y)&&!southPending;
    })).toBe(true);
    expect(errors).toEqual([]);
  });
});

test('travel permissions, south ↔ east, south save and reload',async({page},info)=>{
  await page.setViewportSize({width:1280,height:720});
  await start(page);await ready(page);
  await stand(page,943,1180);
  await page.locator('#touchAction').click();
  const east=page.locator('#choices').getByRole('button',{name:/东域/});
  await expect(east).toBeDisabled();
  await page.keyboard.press('Escape');
  // Only the throwaway character is advanced, using the normal region gate.
  await page.evaluate(()=>{player.level=2;player.gold=731;player.inventory.push('小还丹');updateWorldHUD();});
  await page.locator('#touchAction').click();
  await page.screenshot({path:info.outputPath('travel.png')});
  await east.click();
  await page.waitForFunction(()=>currentRegion==='east'&&wildSceneReadyV286898());
  await expect(page.locator('#southHD2D')).toHaveCount(0);
  expect(await page.evaluate(()=>!!southHD2D)).toBe(false);
  await page.screenshot({path:info.outputPath('east.png')});
  if(await page.locator('.world-hud').evaluate(el=>el.classList.contains('mobile-hud-collapsed')))
    await page.locator('#mobileHudToggle').click();
  await page.locator('#worldRegionStatus').click();
  await page.locator('#choices').getByRole('button',{name:/南域/}).click();
  await ready(page);
  await expect(page.locator('#southHD2D')).toHaveCount(1);
  const state=()=>page.evaluate(()=>[player.name,player.worldMapId,player.gold,player.inventory.slice(),Object.keys(player.tasks.active)]);
  const saved=await state();
  expect(await page.evaluate(()=>saveGame())).toBe(true);
  await page.reload();await title(page);
  await page.locator('#loadDialog').getByRole('button',{name:'续行仙途'}).click();
  await expect(page.locator('#storyPanel')).toContainText('修行记录已恢复');
  await page.keyboard.press('Escape');await ready(page);
  expect(await state()).toEqual(saved);
  console.log('PASS unlocked travel + reload',JSON.stringify(saved));
});

test('late south resources cannot mount into another region',async({page})=>{
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  await page.route('**/south-hd2d/garden.webp',async r=>{await hold;await r.continue();});
  const sent=page.waitForRequest('**/south-hd2d/garden.webp');
  await start(page);await sent;
  await page.evaluate(()=>{player.level=3;travelToWorldMap('west');});
  const done=page.waitForResponse('**/south-hd2d/garden.webp');
  release();await done;
  await page.waitForFunction(()=>currentRegion==='west'&&wildSceneReadyV286898());
  await expect(page.locator('#southHD2D')).toHaveCount(0);
  expect(await page.evaluate(()=>[southPending,southHD2D])).toEqual([null,null]);
});

test('a tracked task crossing into south finds the market over a real bridge',async({page})=>{
  await start(page);await ready(page);
  await page.evaluate(()=>{
    player.level=3;
    travelToWorldMap('east');
    player.sectTasks=[{templateId:'donate_stardust',completed:false}];
    navigateToSectTask(0);
  });
  await ready(page);
  await page.waitForFunction(()=>autoNavigationV2830?.goal==='market'||FLAT_WORLD.nearby?.id==='market');
  await page.waitForFunction(()=>!autoNavigationV2830&&!FLAT_WORLD.moving&&FLAT_WORLD.nearby?.id==='market');
  // Slow renderers may hold the lens during a walk. On arrival the cutout
  // through the trees must be centered on the player's final position.
  expect(await page.evaluate(()=>Math.abs(southHD2D.project(FLAT_WORLD.player).x-southHD2D.canvas.clientWidth/2)))
    .toBeLessThan(1);
  expect(await page.evaluate(()=>[FLAT_WORLD._taskNavPoiId,player.sectTasks[0].completed,!!interiorV286886]))
    .toEqual(['market',false,false]);
});

test('a missing shared actor script keeps the original south map and retries on re-entry',async({page})=>{
  let attempts=0;
  await page.route('**/hd2d/actors.js',route=>++attempts===1?route.abort():route.continue());
  await page.goto('/game-v2762.html');
  await title(page);
  expect(attempts).toBe(0);
  const failed=page.waitForEvent('requestfailed',r=>r.url().endsWith('/hd2d/actors.js'));
  await page.locator('#playerName').fill('云舟');
  await page.getByRole('button',{name:'开始修仙',exact:true}).click();
  await failed;
  await page.evaluate(()=>{
    player.level=5;player.tutorial.skipped=true;player.firstJourneyV28687={step:5};
    tutorialState.active=false;closeTutorialBubble();closeWorldOverlay();
  });
  await page.waitForFunction(()=>wildSceneReadyV286898()&&!hd2dActorsLoading&&!!window.buildSouthScenery);
  expect(await page.evaluate(()=>{
    drawFlatWorld(performance.now(),0);
    return [currentRegion,!!southHD2D,!!southPending,!!window.HD2DActors];
  })).toEqual(['south',false,false,false]);
  await expect(page.locator('#worldCanvas')).toBeVisible();
  await page.evaluate(()=>travelToWorldMap('west'));
  await page.waitForFunction(()=>currentRegion==='west'&&wildSceneReadyV286898());
  await page.evaluate(()=>travelToWorldMap('south'));
  await ready(page);
  expect(attempts).toBe(2);
});
