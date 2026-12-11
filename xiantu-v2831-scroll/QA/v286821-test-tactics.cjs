'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.env.XIANTU_TEST_ROOT||path.resolve(__dirname,'..'),f=require('./v2858-dom-fixture.cjs')(root);
f.c.console.log=()=>{};f.c.Math=Object.create(Math);f.c.Math.random=()=>.5;
for(const name of JSON.parse(fs.readFileSync(root+'/game-v2762.html','utf8').match(/var files=(\[[^;]+\]);/)[1]))f.load(name);
f.run('startGame();closeWorldOverlay();startCombat({...ENEMIES[0],name:"树精",hp:99999,maxHp:99999,def:100});currentEnemy.def=100');f.timers.clear();
a.equal(f.run("weaknessV286821(currentEnemy)"),'fire');a.equal(f.run('enemyDefenseV286818()'),100);
a.equal(f.run("enemyDefenseV286818(currentEnemy,{element:'fire'})"),75);
f.run('currentEnemy.burnTurns=2;currentEnemy._iceBreakTurnsV286818=2');a.equal(f.run("enemyDefenseV286818(currentEnemy,{element:'fire'})"),50);
f.run("hitTacticsV286821({element:'fire'},1)");a.equal(f.run('skipEnemyTurn'),true);
f.run("skipEnemyTurn=false;hitTacticsV286821({element:'fire'},1)");a.equal(f.run('skipEnemyTurn'),false);
f.run("setupTacticsV286821();isBossFight=true;hitTacticsV286821({element:'fire'},1)");a.equal(f.run('skipEnemyTurn'),false);
f.run("isBossFight=false;currentEnemy._isElite=true;setupTacticsV286821();hitTacticsV286821({element:'fire'},1)");a.equal(f.run('skipEnemyTurn'),false);
f.run("currentEnemy._isElite=false;setupTacticsV286821();tacticsV286821.get(currentEnemy).builds.sword=true;for(let i=0;i<5;i++)hitTacticsV286821({element:'sword'},1)");a.equal(f.run('tacticsV286821.get(currentEnemy).marks'),3);
let hp=f.run('currentEnemy.hp'),bonus=f.run('Math.max(1,Math.floor(getAtk()*.8))');f.run('hitTacticsV286821(null,1)');a.equal(f.run('currentEnemy.hp'),hp-bonus);a.equal(f.run('tacticsV286821.get(currentEnemy).marks'),0);
f.run('hitTacticsV286821(null,1)');a.equal(f.run('currentEnemy.hp'),hp-bonus);
f.run('tacticsV286821.get(currentEnemy).builds.guard=true;elementGuardsV286818.set(currentEnemy,{owner:player,pool:20,turns:2})');a.equal(f.run('defendTacticsV286821(100)'),90);
f.run('elementGuardsV286818.get(currentEnemy).pool=0');a.equal(f.run('defendTacticsV286821(100)'),100);
f.run('tacticsV286821.get(currentEnemy).builds.thunder=true;player._thunderArmorTurns=2;player.mp=getMaxMp()-2;defendTacticsV286821(100)');a.equal(f.run('player.mp'),f.run('getMaxMp()'));
f.run('setupTacticsV286821()');a.equal(f.run('tacticsV286821.get(currentEnemy).marks'),0);
f.run(`player.skills=['御剑术','清风剑诀','雷击术','雷链术','回春术','冰甲护身'].map(n=>SKILLS.find(s=>s.name===n)).filter(Boolean);
player.skillLoadoutInitializedV212=false;ensureSkillLoadoutV212();
player.equipment.weapon=Object.keys(EQUIPMENT_DB).find(n=>EQUIPMENT_DB[n].weaponFamily==='sword');
player.equipment.robe=Object.keys(EQUIPMENT_DB).find(n=>EQUIPMENT_DB[n].slot==='robe');player.equipment.head=Object.keys(EQUIPMENT_DB).find(n=>EQUIPMENT_DB[n].slot==='head'&&EQUIPMENT_DB[n].modsV2790?.spellCrit>0);`);
a.equal(f.run('buildFlagsV286821().sword'),true);
a.equal(f.run('buildFlagsV286821().guard'),true);
f.run("player.skills.push(...SKILLS.filter(s=>s.element==='thunder').slice(0,2));player.skillLoadoutV212.thunder=SKILLS.filter(s=>s.element==='thunder').slice(0,2).map(s=>s.name)");
a.equal(f.run('buildFlagsV286821().thunder'),true);
f.run('player.equipment={};');a.equal(f.run('Object.values(buildFlagsV286821()).some(Boolean)'),false);
console.log('PASS weakness armor floor, once-per-battle opening, elite/boss immunity, capped sword marks, single detonation, live shield requirement and capped MP');
f.run("currentEnemy.name='野狼';currentEnemy._realmLevel=0;recordTripWinV286821(currentEnemy);gameState='exploring';player.level=1");
a.equal(f.run('tripStateV286821().wins.wolf'),0);
f.run('showHome();handleChoice(currentChoices.findIndex(c=>c.action==="trip_v286821"))');a.match(f.ids.get('storyText').innerHTML,/游历派遣/);
f.run('isBossFight=true;currentEnemy.name="山贼";recordTripWinV286821(currentEnemy)');a.equal(f.run('tripStateV286821().wins.bandit'),undefined);f.run('isBossFight=false');
a.equal(f.run('startTripV286821(1)'),false);a.equal(f.run('startTripV286821(0)'),true);a.equal(f.run('startTripV286821(0)'),false);
a.equal(f.run('claimTripV286821()'),false);
f.run('player.expeditionV286821.active.started=Date.now()+100000');a.equal(f.run('tripYieldV286821().gold'),0);
f.run('player.expeditionV286821.active.started=Date.now()-86400000');a.equal(f.run('tripYieldV286821().gold'),160);a.equal(f.run('tripYieldV286821().herbs'),24);
const gold=f.run('player.gold');a.equal(f.run('claimTripV286821()'),true);a.equal(f.run('player.gold'),gold+160);a.equal(f.run('claimTripV286821()'),false);
const raw=f.storage.get('xiantu_save');a.equal(JSON.parse(raw).player.expeditionV286821.active,null);
f.run('startTripV286821(0);player.expeditionV286821.active.started=Date.now()-3600000');
const before=f.run('JSON.stringify([player.gold,player.materials,player.expeditionV286821])');const original=f.c.localStorage.setItem;f.c.localStorage.setItem=()=>{throw Error('quota')};
a.equal(f.run('claimTripV286821()'),false);a.equal(f.run('JSON.stringify([player.gold,player.materials,player.expeditionV286821])'),before);
f.c.localStorage.setItem=original;a.equal(f.run('claimTripV286821()'),true);
f.run("gameState='combat'");a.equal(f.run('startTripV286821(0)'),false);
f.run("player.expeditionV286821={wins:{wolf:NaN},active:{key:'bad',started:0}};");a.equal(f.run('tripStateV286821().active'),null);
console.log('PASS victory eligibility, realm gate, active trip guard, clock reversal, 8h cap, exactly-once collection, persisted completion and save failure rollback');

// Read each quote on the actual dispatch and collect one capped trip per day.
const minutes=[0,10,20,30,40,60,480,1440];
const routes=[
 {key:'wolf',expected:[[0,0],[3,0],[6,1],[10,1],[13,2],[20,3],[160,24],[160,24]],week:[1120,168]},
 {key:'bandit',expected:[[0,0],[6,0],[13,0],[20,1],[26,1],[40,2],[320,16],[320,16]],week:[2240,112]},
 {key:'ghost',expected:[[0,0],[10,0],[20,0],[30,0],[40,0],[60,1],[480,8],[480,8]],week:[3360,56]}
];
f.run("gameState='exploring';player.expeditionV286821={wins:{wolf:0,bandit:0,ghost:0},active:null}");
function wallet(){return [f.run('player.gold'),f.run("player.materials['灵草']||0")];}
for(const [index,route] of routes.entries()){
 const before=wallet();
 a.equal(f.run(`startTripV286821(${index})`),true);
 a.equal(f.run('loadGame().player.expeditionV286821.active.rewardPlan'),1);
 f.run("currentEnemy.name='野狼';recordTripWinV286821(currentEnemy)");
 a.equal(f.run('tripStateV286821().active.rewardPlan'),1);
 for(const [i,elapsed] of minutes.entries()){
  const y=JSON.parse(f.run(`JSON.stringify(tripYieldV286821(tripStateV286821().active.started+${elapsed}*60000))`));
  a.deepEqual([y.gold,y.herbs],route.expected[i],`${route.key} at ${elapsed} minutes`);
 }
 for(let day=1;day<=7;day++){
  f.run('player.expeditionV286821.active.started=Date.now()-86400000');
  a.equal(f.run(`claimTripV286821(true,${day<7})`),true);
 }
 a.deepEqual(wallet().map((n,i)=>n-before[i]),route.week);
 a.equal(route.week[0]+20*route.week[1],4480);
}
console.log('PASS three expedition mixes, short legs and first herbs, win during dispatch, persisted payout plan, seven daily capped collections');
