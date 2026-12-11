'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fixture = require('./v2858-dom-fixture.cjs');

const root = process.env.XIANTU_TEST_ROOT || path.resolve(__dirname, '..');
const f = fixture(root);
f.c.Math = Object.create(Math);
f.c.Math.random = () => 0.5;
const entry = fs.readFileSync(path.join(root, 'game-v2762.html'), 'utf8');
for (const file of JSON.parse(entry.match(/var files=(\[[^;]+\]);/)[1])) f.load(file);
const run = f.run;
const read = code => JSON.parse(run('JSON.stringify(' + code + ')'));

run(`
  startGame(); closeWorldOverlay();
  player.tutorial.skipped=true; player.firstJourneyV28687={step:5};
  SCROLL_ART_V2831.wildScenes={south:{width:1484,height:1060}}; rebuildWorldColliders();
  Object.assign(FLAT_WORLD.player,{x:570,y:920}); Object.assign(FLAT_WORLD.camera,{x:375,y:498});
  Object.assign(document.getElementById('worldCanvas'),{width:390,height:844,_dpr:1});
  revealExplorationV2828(); player.hp=130; player.tutorial.fieldPillPrep='active';
  globalThis.herb=FLAT_WORLD.pois.find(p=>p.id==='explore_v2828_3');
  globalThis.bandit={id:'test-bandit',regionId:'south',alive:true,inCombat:false,x:455,y:910,
    battleCooldown:0,enemy:{name:'山贼'}};
  FLAT_WORLD.monsters=[bandit];
  globalThis.banditCell=[bandit.x,bandit.y].map(n=>Math.floor(n/EXPLORATION_CELL_V2900)).join(',');
  globalThis.herbCell=[herb.x,herb.y].map(n=>Math.floor(n/EXPLORATION_CELL_V2900)).join(',');
`);
const fork = () => run('fieldHerbFork(herb)');
const state = () => read('[FLAT_WORLD.colliders,FLAT_WORLD.player,FLAT_WORLD.monsters,player.explorationV2828,player.materials]');
const initial = state();
const {short,detour} = read('fieldHerbFork(herb)');
assert.deepEqual(state(), initial, 'preview must not move actors, add blockers, claim herbs or mark the save');
assert.deepEqual(short, read('planNavigationV2830(herb)'), 'near route uses the existing approach');
assert.deepEqual(detour.at(-1), short.at(-1), 'both paths stop on the same side of the same patch');
const start = read('FLAT_WORLD.player');
function length(route) {
  return route.reduce((sum, q, i) => {
    const prev = i ? route[i-1] : start;
    return sum + Math.hypot(q.x-prev.x, q.y-prev.y);
  }, 0);
}
assert.ok(length(detour) > length(short));
assert.ok(detour.some(p=>Math.hypot(p.x-458.25,p.y-690.80)<1), 'walks the painted shop approach');
for (const [route, expectedContact] of [[short,true],[detour,false]]) {
  f.c.checkedRoute=route;
  const clearance=run('Math.min(...checkedRoute.map((q,i)=>worldDistanceSegmentV2827(bandit.x,bandit.y,i?checkedRoute[i-1]:FLAT_WORLD.player,q)))');
  assert.equal(clearance<60,expectedContact);
  assert.ok(run('checkedRoute.every((q,i)=>FLAT_WORLD.colliders.every(c=>worldDistanceSegmentV2827(c.x,c.y,i?checkedRoute[i-1]:FLAT_WORLD.player,q)>=c.radius+FLAT_WORLD.player.r))'));
}
for (const [setup,reset] of [
  ['player.hp=getMaxHp()','player.hp=130'],
  ['player.tutorial.fieldPillPrep="packed"','player.tutorial.fieldPillPrep="active"'],
  ['currentRegion="north"','currentRegion="south"'],
  ['bandit.enemy._isElite=true','delete bandit.enemy._isElite'],
  ['bandit.battleCooldown=4','bandit.battleCooldown=0'],
  ['bandit.alive=false','bandit.alive=true'],
  ['FLAT_WORLD.camera.x=500','FLAT_WORLD.camera.x=375'],
  ['delete explorationV2828().seen[banditCell]','explorationV2828().seen[banditCell]=1'],
  ['delete explorationV2828().seen[herbCell]','explorationV2828().seen[herbCell]=1'],
  ['explorationV2828().claimed[herb.id]="take"','delete explorationV2828().claimed[herb.id]'],
  ['bandit.y+=120','bandit.y-=120'],
  ['Object.assign(bandit,shortEnd)','Object.assign(bandit,{x:455,y:910})'],
]) {
  f.c.shortEnd=short.at(-1);
  run(setup);
  assert.ok(!fork(),setup);
  run(reset);
  assert.ok(fork(),reset);
}
// The first contrast above places one stationary bandit. Also reproduce a real
// southern roll, with the spawn exclusions, cooldowns and elite rules enabled.
let seed=2;
f.c.Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
run(`
  FLAT_WORLD.monsters=[]; Object.assign(FLAT_WORLD.player,{x:445,y:1015});
  spawnMonsters(2); for(let i=0;i<50;i++)updateWorldMonsters(.033);
`);
assert.ok(run('planNavigationV2830({x:410,y:1250,exact:true})?.length'));
run(`
  Object.assign(FLAT_WORLD.player,{x:410,y:1250});
  Object.assign(FLAT_WORLD.camera,{x:215,y:606});
  revealExplorationV2828();
`);
const natural=fork();
assert.ok(natural&&run('FLAT_WORLD.monsters.includes(fieldHerbFork(herb).threat)'), 'a normally spawned enemy can create the fork');
console.log('PASS southern herb fork: same claimed-once destination, ordinary visible threat, longer clear mountain route, unchanged map and saves');
