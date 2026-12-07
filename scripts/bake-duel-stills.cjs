// Bake the ordinary idle pose through the production renderer. Run from any directory:
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node scripts/bake-duel-stills.cjs
'use strict';
const {chromium}=require('playwright');
const {fork,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
async function main(){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'xiantu-duel-stills-'));
 const port=process.env.DUEL_STILLS_PORT||'18963',origin='http://127.0.0.1:'+port;
 const server=fork(path.join(__dirname,'serve.cjs'),[],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit','ipc']});
 let browser;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Local art server did not start');})]);
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  const page=await browser.newPage({reducedMotion:'reduce',deviceScaleFactor:1});
  await page.route('**/bake-stills.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}main{width:720px}</style><main></main>'}));
  await page.goto(origin+'/bake-stills.html');
  await page.addScriptTag({url:origin+'/xiantu-v2868124-duel-scene.js'});
  const keys=await page.evaluate(()=>XiantuDuel25D.roster.map(p=>p.key));
  fs.writeFileSync(path.join(temp,'keys.json'),JSON.stringify(keys));
  for(const key of ['player',...keys]){
   await page.evaluate(key=>{
    window.baked?.destroy();
    // The other fighter finishes its upright dissolve; its ground shadow lies outside this cut.
    const hero=key==='player';
    window.baked=XiantuDuel25D.create(document.querySelector('main'),()=>({
     active:true,compact:true,playerName:'剑修',enemyName:key,playerHp:hero?100:0,enemyHp:hero?0:100,enemyMax:100
    }),hero?'wolf':key);
   },key);
   await page.waitForFunction(()=>baked.ready&&document.querySelector('main.duel25-active')&&baked.canvas.width===720);
   await page.waitForTimeout(650);
   for(const part of key==='player'?['background','player']:[key]){
    const canvas=page.locator(part==='background'?'.duel25-backdrop':'.duel25-canvas');
    const data=await canvas.evaluate(c=>c.toDataURL('image/png').split(',')[1]);
    fs.writeFileSync(path.join(temp,part+'.png'),Buffer.from(data,'base64'));
   }
  }
  execFileSync(process.env.PYTHON||'python3',[path.join(__dirname,'pack-duel-stills.py'),temp],{cwd:root,stdio:'inherit'});
 }finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1});
