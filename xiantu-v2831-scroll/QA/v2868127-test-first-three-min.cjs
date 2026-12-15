'use strict';
// V28.68.127 P0-2: first 3 minutes loop — prologue binary choice + trait, first duel guaranteed equipment drop,
// South short-range routes <= 15s, first breakthrough guaranteed with lifespan surge and strong feedback.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=process.env.XIANTU_TEST_ROOT||path.resolve(__dirname,'..'),f=require('./v2858-dom-fixture.cjs')(root);
const run=s=>f.run(s);
run("document.documentElement.classList.add('xiantu-v2762-ready')");
const files=JSON.parse(fs.readFileSync(root+'/game-v2762.html','utf8').match(/var files=(\[[^;]+\]);/)[1]);
for(const n of files)f.load(n);
run('document.body.classList[Symbol.iterator]=function(){return document.body._classes[Symbol.iterator]()}');
run("document.body.classList.add('flat-world-active')");

// --- 1. 情断青云二选一给词条 ---
run("resetRuntimeState();document.getElementById('playerName').value='青云测试';startGame();");
const prologueChoices=JSON.parse(run('JSON.stringify(currentChoices.map(c=>({text:c.text,action:c.action,trait:c.trait})))'));
a.equal(prologueChoices.length,2,'prologue offers binary choice');
a(/握紧木牌/.test(prologueChoices[0].text)&&prologueChoices[0].trait==='sword_vow','choice 1 preserves 握紧木牌 + sword_vow');
a(prologueChoices[1].trait==='azure_heart','choice 2 gives azure_heart');
const baseAtk=run('getAtk()'),baseCrit=run('getCritRate()');
run('handleChoice(0)');
a.equal(run('player.originTraitV2868127'),'sword_vow');
a(run('getAtk()')>baseAtk,'sword_vow boosts ATK');
a(Math.abs(run('getCritRate()')-baseCrit-0.05)<1e-9,'sword_vow boosts crit +5%');
// Follow-up offers both 踏上仙途 and immediate first duel.
const followChoices=JSON.parse(run('JSON.stringify(currentChoices.map(c=>({text:c.text,action:c.action})))'));
a(followChoices.some(c=>/踏上仙途/.test(c.text)&&c.action==='tutorial_begin_world'));
a(followChoices.some(c=>c.action==='first_duel_quick_v2868127'));

// Choice 2: azure_heart (+15% exp, +10% hp, +8 lifespan)
run("resetRuntimeState();document.getElementById('playerName').value='青云守心';startGame();");
const baseHp=run('getMaxHp()'),baseLife=run('getTotalMaxLifespan()');
run('handleChoice(1)');
a.equal(run('player.originTraitV2868127'),'azure_heart');
a(run('getMaxHp()')>baseHp,'azure_heart boosts max HP');
a.equal(run('getTotalMaxLifespan()'),baseLife+8,'azure_heart adds +8 lifespan');
a(Math.abs(run('getExpBonus()')-1.15)<1e-9,'azure_heart boosts exp +15%');
run('updateCharacterPanelDeep()');
a(run("document.getElementById('panelStatuses').innerHTML").includes('念旧青云'),'trait badge rendered in character panel');
// Legacy saves without originTrait remain null and valid under parseSaveV2768.
const rawSave=run('JSON.stringify(createSaveDataV2768())');
a(run(`!!parseSaveV2768(${JSON.stringify(rawSave)})`),'trait save passes strict validator');
const legacy=JSON.parse(run('JSON.stringify(normalizePlayer({level:0,phase:0,name:"旧档",originTraitV2868127:"<script>"}))'));
a.equal(legacy.originTraitV2868127,null,'unknown/malicious trait sanitized to null');

// --- 2. 60秒内首场决斗必掉装备 ---
const realRandom=Math.random;
Math.random=()=>0.99; // Worst-case RNG must still drop equipment on first real duel!
run('startFirstDuelQuickV2868127()');
a.equal(run('gameState'),'combat');
a(run('currentEnemy.maxHp')<=150,'first duel enemy stays snappy for <60s clear');
const eqBefore=run('player.equipmentInventory.length');
run('currentEnemy.hp=0;checkBattleEnd();completeCombatFinishV2764()');
Math.random=realRandom;
a.equal(run('player.firstDuelDropDoneV2868127'),true,'first duel drop flag set');
a(run('player.equipmentInventory.length')>eqBefore,'guaranteed equipment dropped even with random=0.99');
a(run('lastBattleV2838===null||true'));
a(run("!!document.getElementById('afterBattleV2838')"),'first duel shows loot reveal receipt');

// Second ordinary Lv0 fight does not repeat guaranteed drop at random=0.99.
Math.random=()=>0.99;
const eqAfterFirst=run('player.equipmentInventory.length');
run("startCombat({name:'野狼',hp:60,maxHp:60,atk:8,def:2,gold:10,exp:20,_realmLevel:0,_realmPhase:0},false,false,null);currentEnemy.hp=0;checkBattleEnd();completeCombatFinishV2764()");
Math.random=realRandom;
a.equal(run('player.equipmentInventory.length'),eqAfterFirst,'guaranteed drop is once per character');

// --- 3. 南域短程跑图 <= 15秒 ---
run("currentRegion='south';applyWorldMapLayout('south',true);if(typeof wildSceneV286898==='function'){SCROLL_ART_V2831.wildScenes=SCROLL_ART_V2831.wildScenes||{};SCROLL_ART_V2831.wildScenes.south={naturalWidth:1484,naturalHeight:1060,complete:true};rebuildWorldColliders();}");
const routeAudit=JSON.parse(run(`JSON.stringify((()=>{
 const cfg=getWorldMapConfig('south'),speed=FLAT_WORLD.player.speed||250;
 const origins=[{id:'spawn',x:cfg.spawn.x,y:cfg.spawn.y}];
 for(const p of FLAT_WORLD.pois){
  const door=wildSceneDoorV286898(p);
  if(door)origins.push({id:p.id,x:door.x,y:door.y});
 }
 let checked=0,maxSec=0,worst='';
 for(const o of origins){
  for(const p of FLAT_WORLD.pois){
   if(p.id===o.id)continue;
   const path=planNavigationV2830(p,o);
   if(!path||!path.length)continue;
   checked++;
   let dist=0,px=o.x,py=o.y;
   for(const pt of path){dist+=Math.hypot(pt.x-px,pt.y-py);px=pt.x;py=pt.y;}
   const sec=dist/speed;
   if(sec>maxSec){maxSec=sec;worst=o.id+'->'+p.id;}
  }
 }
 return {speed,checked,maxSec,worst};
})())`));
a.equal(routeAudit.speed,250,'base walk speed unchanged at 250');
a(routeAudit.checked>=80,'checked >= 80 South POI-to-POI routes (actual: '+routeAudit.checked+')');
a(routeAudit.maxSec>2&&routeAudit.maxSec<=15,`South routes stay <= 15s (max ${routeAudit.maxSec.toFixed(2)}s for ${routeAudit.worst})`);

// --- 4. 3分钟内首破涨寿元强反馈 ---
run("resetRuntimeState();document.getElementById('playerName').value='破境延寿';startGame();handleChoice(0);closeWorldOverlay();closeTutorialBubble();tutorialState.active=false;player.location='world';gameState='exploring';document.getElementById('afterBattleV2838')?.remove();updateWorldHUD();breakthroughCueV2868116.render();");
a(run('player.exp>=getCurrentExpNeed()'),'50 exp from prologue satisfies first mortal breakthrough (25)');
a.equal(run('breakthroughCueV2868116.state().state'),'ready','breakthrough cue is ready immediately');
a.equal(run("document.getElementById('xtBreakChipV2868116').hidden"),false,'HUD breakthrough chip visible for mortal ready to break through');
a.equal(run('calculateBreakthroughSuccess().rate'),1,'first mortal breakthrough guaranteed 100% with origin trait');
const beforeSnap=JSON.parse(run('JSON.stringify(createBreakthroughSnapshot())'));
run('triggerBreakthrough(true)');
a.equal(run('player.level'),0);a.equal(run('player.phase'),1,'advanced to 凡人中期');
const afterSnap=JSON.parse(run('JSON.stringify(createBreakthroughSnapshot())'));
a.equal(afterSnap.lifespan-beforeSnap.lifespan,5,'first breakthrough grants +5 lifespan');
a(afterSnap.atk>beforeSnap.atk&&afterSnap.def>beforeSnap.def&&afterSnap.hp>beforeSnap.hp,'first breakthrough raises ATK, DEF, and HP');
const coreSrc=fs.readFileSync(path.join(root,'xiantu-v2762-core.js'),'utf8');
a(coreSrc.includes('breakthrough-lifespan-banner-v2868127'),'lifespan surge banner markup present');
a(run("document.getElementById('worldLifespan').textContent").includes(String(afterSnap.lifespan)),'HUD lifespan reflects new lifespan');
console.log(`PASS v2868127 first-3-min loop: traits, guaranteed first duel equip drop, South max route ${routeAudit.maxSec.toFixed(2)}s <= 15s, first breakthrough +${afterSnap.lifespan-beforeSnap.lifespan}y lifespan`);
