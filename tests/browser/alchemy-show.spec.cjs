const {test,expect}=require('@playwright/test');
const {measureTrails}=require('../../scripts/probe-map-alchemy.cjs');
// V28.68.119 alchemy show (audit A4): pills on stage equal pills made; static furnace with effects off or reduced motion.
async function boot(page){
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('/game-v2762.html');await page.locator('#introSkipChoiceV2898').check();await page.locator('#xiantuSafeBootButton').click();
 await page.locator('html.xiantu-v2762-ready').waitFor();
 await page.locator('#playerName').fill('丹炉测试');await page.getByRole('button',{name:'开始修仙',exact:true}).click();
}
const open=page=>page.evaluate(()=>{tutorialState.active=false;closeWorldOverlay();player.materials={'灵草':500};player.inventory=[];player.alchemyLevel=3;player.alchemyExp=0;showAlchemy();});
const craft=(page,seq,n)=>page.evaluate(([seq,n])=>{player.alchemyLevel=3;player.alchemyExp=0;const R=Math.random;let i=0;Math.random=()=>seq[i++%seq.length];try{return craftPill('小还丹',n);}finally{Math.random=R;}},[seq,n]);
test('a late frame hides the herb trails until the next replay',async({playwright,launchOptions,baseURL})=>{
 test.slow(); // Render the full smooth timeline and the skipped-frame replay in software WebGL.
 const browser=await playwright.chromium.launch({...launchOptions,args:[...(launchOptions.args||[]),'--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844}});
  await boot(page);
  await page.evaluate(()=>{tutorialState.active=false;closeWorldOverlay();});
  expect(await measureTrails(page)).toEqual({smooth1500:0,at500:16,at1500:0,at5200:0,replay0:0,replay500:16});
 } finally { await browser.close(); }
});
test('alchemy stage shows one pill per pill made, thunder only on a full x10, and keeps materials exact',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:390,height:844});await boot(page);await open(page);
 const stage=page.locator('#alchemyStageV2868110');
 const mounted=await stage.evaluate(el=>new Promise(r=>{const t0=performance.now();(function poll(){if(el.classList.contains('alchemy-webgl-v110'))r(true);else if(performance.now()-t0>10000)r(false);else setTimeout(poll,100);})();}));
 test.skip(!mounted,'WebGL unavailable in this browser; static fallback is covered below');
 for(const [seq,n,pills,thunder,smoke] of [[[.1],1,1,'false','0'],[[.1],5,5,'false','0'],[[.1],10,10,'true','0'],[[.1,.99,.1,.99,.1],5,3,'false','1'],[[.99],5,0,'false','1']]){
  const before=await page.evaluate(()=>player.materials['灵草']);
  const r=await craft(page,seq,n);expect(r.pills).toBe(pills);
  await expect(stage).toHaveAttribute('data-pills-shown',String(pills));await expect(stage).toHaveAttribute('data-thunder',thunder);await expect(stage).toHaveAttribute('data-smoke',smoke);
  expect(await page.evaluate(()=>player.materials['灵草'])).toBe(before-2*n);
 }
 await expect(page.locator('#alchemyPhaseV2868110')).toHaveText('此次未能成丹 · 可重新炼制',{timeout:8000});
 expect(errors).toEqual([]);
});
for(const mode of ['effects-off','reduced-motion','no-webgl'])test(`alchemy keeps the static furnace with ${mode}`,async({page})=>{
 await page.setViewportSize({width:844,height:390});
 if(mode==='reduced-motion')await page.emulateMedia({reducedMotion:'reduce'});
 if(mode==='no-webgl')await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...options){
   return type.includes('webgl')?null:getContext.call(this,type,...options);
  };
 });
 await boot(page);
 if(mode==='effects-off')await page.evaluate(()=>localStorage.setItem('xiantu_map_fx_v2868104','off'));
 await open(page);
 const stage=page.locator('#alchemyStageV2868110');
 const pills=stage.locator('#alchemyStillPillsV2868124 use:visible');
 const smoke=stage.locator('.alchemy-still-smoke');
 const result=page.locator('#alchemyResultV2868110');
 await expect(page.locator('#alchemyPhaseV2868110')).toHaveText('静览丹炉 · 可照常炼制');
 await expect(smoke).toBeHidden();
 await expect(pills).toHaveCount(0);
 const batches=[
  {rolls:[.1], count:10, made:10},
  {rolls:[.1,.99,.1,.99,.1], count:5, made:3},
  {rolls:[.99], count:1, made:0}
 ];
 for(const {rolls,count,made} of batches){
  const outcome=await craft(page,rolls,count);
  expect(outcome.pills).toBe(made);
  await expect(result).toContainText(`成丹 ${made} 枚 · 失败 ${count-made} 炉`);
  await expect(pills).toHaveCount(made);
  if(made<count){
   await expect(smoke).toBeVisible();
  }else{
   await expect(smoke).toBeHidden();
  }
 }
 await expect(stage.locator('canvas')).toHaveCount(0);
 await expect(stage.locator('.alchemy-still-v110')).toBeVisible();
 expect(await stage.getAttribute('data-pills-shown')).toBeNull();
 await page.evaluate(()=>{closeWorldOverlay();showAlchemy();});
 await expect(result).toHaveText('选择下方丹方，投入材料开炉。');
 await expect(pills).toHaveCount(0);
 await expect(smoke).toBeHidden();
 // 青绿鎏金 controls: the chosen fire is gilded, the batch buttons are jade with a gold edge.
 const style=await page.evaluate(()=>{const on=document.querySelector('#recipeList .alchemy-fire-v2868112 [aria-pressed="true"]'),btn=document.querySelector('#recipeList .recipe-item .craft-btn:not(:disabled)');return {on:getComputedStyle(on).backgroundImage,btn:getComputedStyle(btn).borderTopColor,h:btn.getBoundingClientRect().height};});
 expect(style.on).toContain('linear-gradient');expect(style.btn).toBe('rgb(138, 106, 50)');expect(style.h).toBeGreaterThanOrEqual(44);
});
