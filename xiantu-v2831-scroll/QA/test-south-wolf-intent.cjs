'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.XIANTU_TEST_ROOT || path.resolve(__dirname, '..');
const files = JSON.parse(fs.readFileSync(path.join(root, 'game-v2762.html'), 'utf8').match(/var files=(\[[^;]+\]);/)[1]);
const fixture = require('./v2858-dom-fixture.cjs')(root);
fixture.c.console.log = () => {};
let rolls = 0;
fixture.c.Math = Object.create(Math);
fixture.c.Math.random = () => { rolls++; return .5; };
for (const file of files) fixture.load(file);
const run = fixture.run;
run('startGame(); closeWorldOverlay()');

function start(region = 'south', flags = {}, boss = false) {
  const ref = region ? {id:'wm_test', regionId:region} : null;
  run(`resetRuntimeState(); player=createDefaultPlayer();
    startCombat({...ENEMIES[0],name:'野狼',_realmLevel:0,_realmPhase:0,...${JSON.stringify(flags)}},${boss},false,${JSON.stringify(ref)});
    currentEnemy.hp=currentEnemy.maxHp=2000; currentEnemy.atk=30; player.hp=getMaxHp(); player.mp=getMaxMp()`);
  fixture.timers.clear();
  rolls = 0;
}
function chips() { return run('BattleClarityV2856.read().chips.map(c=>c.text).join(" / ")'); }
function playerAction(name) {
  if(name)run(`combat('skill',player.skills.findIndex(s=>s.name===${JSON.stringify(name)}))`);
  else run("combat('attack')");
  fixture.flush(name?300:150);
}
function finishEnemyTurn() {
  // Advance the existing battle timer chain and let the monster AI choose its action.
  fixture.flush(800);
  fixture.flush(150);
  assert.equal(run('isPlayerTurn'),true);
}
function twoTurns(region, finish, guard) {
  start(region);
  if(region==='south')assert.match(chips(), /野狼盯住你/);
  playerAction('清风剑诀');
  finishEnemyTurn();
  assert.equal(run('monsterStateV2844().mp'),82,'normal opening heavy attack spends 18 MP');
  if(region==='south'){
    assert.match(chips(),/野狼伏身蓄扑 · 下次普攻将扑向你 · 可接御剑术回锋/);
    const before = run('player.hp');
    run("combat('skill',-1); toggleCombatMedicineDrawer(true); toggleCombatMedicineDrawer(false)");
    assert.equal(run('player.hp'),before);
    assert.equal(run('isPlayerTurn'),true);
    assert.match(chips(),/伏身蓄扑/);
  }
  if(guard)run(`applyGuardV2785({name:'玄罡剑盾',guardRatio:.5})`);
  const before = run('player.hp');
  playerAction(finish);
  finishEnemyTurn();
  assert.equal(run('monsterStateV2844().wolfPounce'),region==='south'?(finish==='御剑术'&&!guard?'parried':'struck'):undefined,
    'the illustration acknowledges only the sword guard that actually mitigated the hit');
  return {hpLoss:before-run('player.hp'),foeHp:run('currentEnemy.hp'),mp:run('player.mp'),
    foeMp:run('monsterStateV2844().mp'),rolls,exp:run('currentEnemy.exp'),gold:run('currentEnemy.gold')};
}
const bare = twoTurns('south');
assert.match(chips(),new RegExp('野狼扑击 · 气血减少 '+bare.hpLoss+' 点'));
assert.ok(bare.hpLoss>0);
assert.deepEqual(bare,twoTurns('east'),'the tell preserves both attacks, costs, rewards and random draws');
const defended = twoTurns('south','御剑术');
assert.equal(defended.hpLoss,Math.floor(bare.hpLoss*.7));
assert.match(chips(),new RegExp('御剑回锋挡下 '+(bare.hpLoss-defended.hpLoss)+' 点，气血减少 '+defended.hpLoss+' 点'));
assert.deepEqual(defended,twoTurns('east','御剑术'));
const stronger = twoTurns('south','御剑术',true);
assert.equal(stronger.hpLoss,Math.floor(bare.hpLoss*.5));
assert.match(chips(),/玄罡剑盾挡下/);
playerAction();
finishEnemyTurn();
assert.doesNotMatch(chips(),/野狼扑击|伏身蓄扑/,'the teaching moment is once per encounter');

start();
playerAction('清风剑诀'); finishEnemyTurn();
playerAction(); run('skipEnemyTurn=true');
finishEnemyTurn();
assert.match(chips(),/野狼扑势被打断/);
assert.equal(run('monsterStateV2844().wolfPounce'),undefined,'an interrupted wolf cannot launch');
playerAction(); finishEnemyTurn();
assert.doesNotMatch(chips(),/扑势|伏身蓄扑|野狼扑击/);

start();
playerAction('清风剑诀');
run('playerPressureStun=true');
finishEnemyTurn();
assert.doesNotMatch(chips(),/伏身蓄扑/,'no tell while the next player action is lost to pressure');
run("combat('attack')");
fixture.flush(500);
fixture.flush(150);
assert.equal(run('isPlayerTurn'),true);
assert.match(chips(),/伏身蓄扑/,'the tell waits until the player can act');

start();
assert.match(chips(),/可先用清风剑诀起势/);
run('player.mp=12'); // Enough to cast either skill separately, insufficient for the sequence.
assert.match(chips(),/野狼盯住你 · 可普攻命中回灵/);
run("player.mp=getMaxMp(); player.skillLoadoutV212.sword=['御剑术']");
assert.match(chips(),/野狼盯住你 · 可普攻命中回灵/,'learned but unequipped opener');
run("player.skillLoadoutV212.sword=['清风剑诀']");
assert.match(chips(),/野狼盯住你 · 可普攻命中回灵/,'learned but unequipped finisher');
playerAction('清风剑诀'); finishEnemyTurn();
assert.match(chips(),/下次普攻将扑向你 · 可普攻命中回灵/);
run("player.skillLoadoutV212.sword.push('御剑术'); player.mp=0");
assert.match(chips(),/下次普攻将扑向你 · 可普攻命中回灵/,'equipped finisher with no mana');
run("player.mp=10");
assert.match(chips(),/下次普攻将扑向你 · 可接御剑术回锋/);

start();
playerAction('清风剑诀'); finishEnemyTurn();
playerAction('御剑术');
const artifact = fixture.c.applyArtifactEffects;
fixture.c.applyArtifactEffects = function (kind, ...args) {
  return kind === 'defense' || artifact.call(this, kind, ...args);
};
const preDodge = run('player.hp');
finishEnemyTurn();
fixture.c.applyArtifactEffects = artifact;
assert.equal(run('player.hp'), preDodge);
assert.equal(run('monsterStateV2844().wolfPounce'), 'missed', 'dodging with a sword guard does not emit a parry');
// A genuine parry can reflect lethal damage. The herb seller still crosses;
// there is no living wolf to pursue, nor a kill or a victory drop for leaving.
start(null,{_herbalistEscort:'cover'});
playerAction('清风剑诀'); finishEnemyTurn();
playerAction('御剑术');
run('currentEnemy.hp=1;player._thunderArmorTurns=1;player._thunderReflectRatio=1');
const beforeReflection=run('JSON.stringify([player.gold,player.exp,achievementProgress.monstersKilled])');
finishEnemyTurn();
assert.equal(run('currentEnemy.hp'),0);
assert.equal(run('monsterStateV2844().wolfPounce'),'parried');
assert.equal(run('currentEnemy._herbalistEscort'),'crossed');
assert.match(run("document.getElementById('combatChoices').innerHTML"),/收剑离开/);
assert.doesNotMatch(run("document.getElementById('combatChoices').innerHTML"),/留下追狼/);
assert.equal(run('JSON.stringify([player.gold,player.exp,achievementProgress.monstersKilled])'),beforeReflection);

for (const [region,flags,boss] of [
  ['east',{}], [null,{}], ['south',{name:'山贼'}], ['south',{_isElite:true}],
  ['south',{_isTutorial:true}], ['south',{_isTaskBattle:true}], ['south',{tournamentFight:true}], ['south',{},true]
]){
  start(region,flags,boss);
  assert.doesNotMatch(chips(),/野狼盯住你|伏身蓄扑|野狼扑击/);
}
assert.deepEqual(fixture.errors,[]);
console.log(`PASS south field wolf tell, full player turn, interrupt and exclusions. Pounce ${bare.hpLoss}, guarded ${defended.hpLoss}, stronger guard ${stronger.hpLoss}.`);
