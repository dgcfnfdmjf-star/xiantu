'use strict';
const {test,expect}=require('@playwright/test');

async function isolate(page){
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
}

test('first visit freezes at 3s climax with interactive entry button and stops video transfer',async({page})=>{
 const urls=[],errors=[];
 page.on('request',r=>urls.push(r.url()));
 page.on('pageerror',e=>errors.push(e.message));
 await isolate(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/game-v2762.html');
 // Zero MP4 requested before user starts.
 expect(urls.some(u=>u.includes('.mp4'))).toBe(false);
 await page.locator('#xiantuSafeBootButton').click();
 await expect(page.locator('#introPanelV2860')).toBeVisible();
 // Freezes within ~3.5s (never forces a 30s wait) and exposes interactive enter CTA.
 await expect(page.locator('#introPanelV2860')).toHaveAttribute('data-intro-phase','frozen',{timeout:8000});
 await expect(page.locator('#introClimaxOverlayV2868127')).toBeVisible();
 await expect(page.locator('#introEnterV286891')).toBeVisible({timeout:10000});
 // Video source cleared to stop downloading the remaining 27 seconds.
 expect(await page.locator('#introVideoV2860').getAttribute('src')).toBeNull();
 await page.locator('#introEnterV286891').click();
 await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
 await expect(page.locator('#startScreen')).toBeVisible();
 expect(errors).toEqual([]);
});

test('0-second skip immediately exits intro without fade delay',async({page})=>{
 await isolate(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/game-v2762.html');
 await page.locator('#xiantuSafeBootButton').click();
 await expect(page.locator('#introSkipV2860')).toBeVisible();
 const skipTiming=await page.evaluate(()=>{
  const btn=document.getElementById('introSkipV2860'),panel=document.getElementById('introPanelV2860'),host=document.getElementById('xiantuSafeBoot');
  const t0=performance.now();
  btn.click();
  return {elapsedMs:performance.now()-t0,hidden:panel.hidden,fading:host.classList.contains('intro-fading'),seen:localStorage.getItem('xiantu_intro_seen_v286891')};
 });
 expect(skipTiming.hidden).toBe(true);
 expect(skipTiming.fading).toBe(false);
 expect(skipTiming.elapsedMs).toBeLessThan(50);
 expect(skipTiming.seen).toBe('1');
 await expect(page.locator('#introPanelV2860')).toBeHidden();
 await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/,{timeout:15000});
});

test('title stays lazy and the first idle southern map loads only its own scene',async({page})=>{
 const urls=[];
 page.on('request',r=>urls.push(r.url()));
 await isolate(page);
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/game-v2762.html');
 await page.locator('#introSkipChoiceV2898').check();
 await page.locator('#xiantuSafeBootButton').click();
 await expect(page.locator('html')).toHaveClass(/xiantu-v2762-ready/);
 expect(urls.some(u=>u.includes('/south-hd2d/'))).toBe(false);
 // Hidden story portrait is not eagerly assigned on title screen.
 expect(await page.locator('#storyProtagonistPortrait').getAttribute('src')).toBeNull();
 expect(urls.some(u=>u.includes('three-r128.min.js'))).toBe(false);
 expect(urls.some(u=>u.includes('xiantu-v2868104-map-fx.js'))).toBe(false);
 expect(urls.some(u=>u.includes('xiantu-v2855-skill-fx.js'))).toBe(false);
 expect(urls.some(u=>u.includes('xiantu-v2868124-duel-scene.js'))).toBe(false);
 expect(urls.some(u=>u.includes('north-panorama')||u.includes('east-panorama')||u.includes('west-panorama'))).toBe(false);
 await page.locator('#playerName').fill('懒加载验收');
 await page.getByRole('button',{name:'开始修仙',exact:true}).click();
 // Opening story populates portrait on demand.
 await expect(page.locator('#storyProtagonistPortrait')).toHaveAttribute('src',/protagonist\.webp/);
 await page.evaluate(()=>closeWorldOverlay());
 await page.waitForTimeout(400);
 // The southern model needs Three.js on entry. It must load only once, independently of map effects.
 await expect(page.locator('#southHD2D')).toBeVisible({timeout:20000});
 expect(urls.filter(u=>u.includes('three-r128.min.js'))).toHaveLength(1);
 expect(urls.some(u=>u.includes('xiantu-v2868104-map-fx.js'))).toBe(false);
});
