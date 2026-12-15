'use strict';
const {test,expect}=require('@playwright/test');

async function boot(page){
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('/game-v2762.html');
 await page.locator('#introSkipChoiceV2898').check();
 await page.locator('#xiantuSafeBootButton').click();
 await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
}

test('first 3 minutes loop: binary prologue trait -> first duel guaranteed equip -> first breakthrough lifespan surge',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:390,height:844});
 await boot(page);
 await page.locator('#playerName').fill('青云试道');
 await page.getByRole('button',{name:'开始修仙',exact:true}).click();

 // 1. 情断青云二选一给词条
 const swordChoice=page.getByRole('button',{name:/断情剑心/});
 const azureChoice=page.getByRole('button',{name:/念旧青云/});
 await expect(swordChoice).toBeVisible();
 await expect(azureChoice).toBeVisible();
 await azureChoice.click();
 await expect(page.locator('#storyText')).toContainText('念旧青云');
 await expect(page.locator('#worldLifespan')).toHaveText('88年');

 // 2. 60秒内首场决斗必掉装备 (force worst RNG 0.99 to prove guaranteed drop)
 const duelStart=Date.now();
 await page.evaluate(()=>{Math.random=()=>0.99;});
 await page.getByRole('button',{name:/立即迎战村外妖狼/}).click();
 await expect(page.locator('#combatPanel')).toBeVisible();
 // Defeat the starter wolf with attacks
 for(let i=0;i<6;i++){
  const done=await page.evaluate(()=>gameState!=='combat');
  if(done)break;
  await page.evaluate(()=>{if(gameState==='combat'&&isPlayerTurn)combat('attack');});
  await page.waitForTimeout(260);
 }
 await expect.poll(()=>page.evaluate(()=>gameState),{timeout:10000}).toBe('exploring');
 expect(Date.now()-duelStart).toBeLessThan(60000);
 expect(await page.evaluate(()=>player.firstDuelDropDoneV2868127)).toBe(true);
 expect(await page.evaluate(()=>player.equipmentInventory.length)).toBeGreaterThanOrEqual(1);
 await expect(page.locator('#afterBattleV2838')).toBeVisible();
 await expect(page.locator('#afterBattleV2838 .loot-tile-v2868118.rare')).toHaveCount(1);
 await page.locator('#afterBattleV2838 [data-after="close"]').click();

 // 3. 3分钟内首破涨寿元强反馈
 const chip=page.locator('#xtBreakChipV2868116');
 await expect(chip).toBeVisible();
 await expect(chip).toHaveText('可突破 · 凡人中期');
 await chip.click();
 await expect(page.locator('#storyText [data-retreat-view-v2868102="breakthrough"]')).toHaveCount(1);
 await page.getByRole('button',{name:/跳过动画/}).click();
 const card=page.locator('#breakthroughSuccess');
 await expect(card).toBeVisible();
 await expect(card.locator('.breakthrough-lifespan-banner-v2868127')).toContainText('+5 年');
 await expect(card.locator('.value').nth(0)).toContainText('93');
 await expect(card.locator('.value').nth(0)).toContainText('+5');
 await expect(page.locator('#worldLifespan')).toHaveText('93年');
 await card.locator('.btn-continue').click();
 expect(errors).toEqual([]);
});
