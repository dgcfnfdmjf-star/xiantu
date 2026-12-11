const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');

const sword='木剑', staff='万象玄霆·九霄玄霆杖·灵品';
const screenshots=path.resolve(__dirname,'../../output/playwright/field-journey');
test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});

async function loadCharacter(page){
  await page.goto('/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').tap();
  await page.getByRole('button',{name:'续行仙途',exact:true}).tap();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await page.evaluate(()=>{tutorialState.active=false;closeTutorialBubble();closeWorldOverlay();});
}

async function equipState(page){
  return page.evaluate(()=>({weapon:player.equipment.weapon,bag:[...player.equipmentInventory],attack:getAtk(),sword:buildFlagsV286821().sword}));
}

async function testSwordMarks(page,active){
  await page.evaluate(()=>{
    // An isolated, durable opponent and fixed hit rolls let each loadout play the same four actions.
    closeWorldOverlay();document.getElementById('equipmentPanel')?.remove();
    setBattlePresentationV2756('report');
    const enemy={...createRegionEnemyTemplate(getRegionInfo('south'),'山贼'),_realmLevel:2,_realmPhase:0,_regionId:'south'};
    startCombat(enemy,false,false,{id:'wm_equipment_preview',regionId:'south',enemy});
    currentEnemy.hp=currentEnemy.maxHp=99999;currentEnemy.def=0;currentEnemy.atk=1;
    player.hp=getMaxHp();player.mp=getMaxMp();Math.random=()=>0.5;
    updateCombatUI();updateCombatChoices();
  });
  const marks=()=>page.evaluate(()=>tacticsV286821.get(currentEnemy).marks);
  const turnReady=()=>page.waitForFunction(()=>isPlayerTurn&&gameState==='combat');
  expect(await page.evaluate(()=>tacticsV286821.get(currentEnemy).builds.sword)).toBe(active);
  const choices=page.locator('#combatChoices');
  for(let i=1;i<=3;i++){
    await turnReady();
    const hp=await page.evaluate(()=>currentEnemy.hp);
    await choices.locator('.quick-skill-v286816').filter({hasText:/^御剑术/}).tap();
    await expect.poll(()=>page.evaluate(()=>currentEnemy.hp)).toBeLessThan(hp);
    expect(await marks()).toBe(active?i:0);
  }
  await turnReady();
  const hp=await page.evaluate(()=>currentEnemy.hp);
  await choices.getByRole('button',{name:/普攻/}).tap();
  await expect.poll(()=>page.evaluate(()=>currentEnemy.hp)).toBeLessThan(hp);
  expect(await marks()).toBe(0);
  const log=page.locator('#combatLog');
  if(active){
    const bonus=await page.evaluate(()=>Math.floor(getAtk()*.8));
    await expect(log).toContainText(`剑气引爆：追加${bonus}点单体贯穿伤害`);
  }else await expect(log).not.toContainText('剑气引爆');
}

for(const [mode,viewport] of [['keep',{width:390,height:844}],['equip',{width:844,height:390}]]){
  test(`weapon preview agrees with the next battle when choosing ${mode}`,async({page})=>{
    await page.setViewportSize(viewport);
    await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    // Minimal legacy save with a legal Foundation-stage loadout. The current loader fills the missing slots.
    await page.addInitScript(({sword,staff})=>{
      if(sessionStorage.getItem('seededGear'))return;
      sessionStorage.setItem('seededGear','1');
      localStorage.setItem('xiantu_save',JSON.stringify({version:12,timestamp:Date.now(),achievements:{progress:{},completed:[]},player:{
        name:'问剑',level:2,phase:0,hp:250,mp:100,gold:50,exp:0,inventory:[],equipment:{weapon:sword},equipmentInventory:[staff],
        skills:[{name:'御剑术',element:'sword',mpCost:10,damage:1.5},{name:'清风剑诀',element:'sword',mpCost:8,damage:1.35}],tutorial:{skipped:true,completedSteps:[]}
      }}));
    },{sword,staff});
    await loadCharacter(page);
    await page.locator('#panelToggleBtn').tap();
    await page.getByRole('button',{name:'查看全部装备',exact:true}).tap();
    const equipment=page.locator('#equipmentPanel');
    const old=await equipState(page);
    if(mode==='keep'){
      await equipment.getByRole('button',{name:/一键装备最佳/}).tap();
      const dialog=page.locator('#xtDialogV2868114');
      await expect(dialog).toContainText('下场失去纯阳剑意');
      await dialog.locator('[data-xt-dialog="cancel"]').tap();
      expect(await equipState(page)).toEqual(old);
    }
    await equipment.getByRole('button',{name:/背包装备/}).tap();
    expect(old).toMatchObject({weapon:sword,bag:[staff],sword:true});
    await page.locator('#bagListV2905 [data-bv="toggle"]').filter({hasText:staff}).tap();
    const preview=page.locator('[data-weapon-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('失去纯阳剑意');
    await expect(preview).toContainText(/三层剑印.*普攻.*引爆/);
    const text=await preview.innerText();
    const attack=text.match(/攻击\s*(\d+)\s*→\s*(\d+)\s*[（(]\s*\+(\d+)/);
    expect(attack,text).toBeTruthy();
    expect(Number(attack[1])).toBe(old.attack);
    expect(Number(attack[2])-old.attack).toBe(Number(attack[3]));
    expect(await equipState(page)).toEqual(old);
    if(mode==='keep')await preview.evaluate(el=>el.scrollIntoView({block:'center'}));
    const readable=await preview.locator('p').evaluateAll(lines=>lines.map(line=>{
      const r=line.getBoundingClientRect();
      return line.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    expect(readable).toEqual(readable.map(()=>true));
    if(process.env.XIANTU_CAPTURE_FIELD_JOURNEY){
      fs.mkdirSync(screenshots,{recursive:true});
      await page.screenshot({path:path.join(screenshots,`P3-weapon-${viewport.width}x${viewport.height}.png`)});
    }
    await page.locator(`[data-bv="${mode}"]`).tap();
    const expected=mode==='keep'?old:{weapon:staff,bag:[sword],attack:Number(attack[2]),sword:false};
    expect(await equipState(page)).toEqual(expected);
    await loadCharacter(page);
    expect(await equipState(page)).toEqual(expected);
    await testSwordMarks(page,mode==='keep');
  });
}
