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
    await page.evaluate(()=>southHD2D.canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
    await expect(page.locator('#southHD2D')).toHaveCount(0);
    expect(await page.evaluate(()=>[currentRegion,wildSceneReadyV286898(),!!southHD2D])).toEqual(['south',true,false]);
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
