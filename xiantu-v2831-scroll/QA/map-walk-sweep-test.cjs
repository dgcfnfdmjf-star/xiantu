'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.XIANTU_TEST_ROOT || path.resolve(__dirname, '..');
const fixture = require('./v2858-dom-fixture.cjs')(root);
fixture.c.Math = Object.create(Math);
for (const file of JSON.parse(fs.readFileSync(path.join(root, 'game-v2762.html'), 'utf8').match(/var files=(\[[^;]+\]);/)[1])) fixture.load(file);

const result = fixture.run(`(() => {
  document.body.classList[Symbol.iterator] = () => document.body._classes[Symbol.iterator]();
  resetRuntimeState();
  player = createDefaultPlayer();
  player.name = '巡游'; player.level = 15; player.hp = getMaxHp();
  player.tutorial.skipped = true; player.firstJourneyV28687 = {step: 4};
  gameState = 'exploring'; closeTutorialBubble(); closeWorldOverlay();
  let seed = 41833;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  applyWorldMapLayout('west', true);
  spawnMonsters();
  // Spawn IDs normally contain the wall clock and seed each monster's independent gait.
  FLAT_WORLD.monsters.forEach((monster, i) => { monster.id = 'roam' + i; });
  const distance = worldDistanceSegmentV2827;
  let active;
  const count = fn => {
    const stats = {sweeps: 0, distances: 0};
    return {stats, measured(...args) {
      active = stats; stats.sweeps++;
      try { return fn(...args); } finally { active = null; }
    }};
  };
  const originalMonster = monsterWalkStepClearV1, originalNpc = mapNpcWalkClearV1;
  const monster = count(originalMonster), npc = count(originalNpc);
  monsterWalkStepClearV1 = monster.measured;
  mapNpcWalkClearV1 = npc.measured;
  worldDistanceSegmentV2827 = (...args) => {
    if (active) active.distances++;
    return distance(...args);
  };
  const trajectory = [];
  for (let i = 0; i < 480; i++) {
    updateWorldMonsters(1 / 30); updateMapNpcWalkV1(1 / 30);
    trajectory.push([mapNpcWalkV1.poi, ...FLAT_WORLD.monsters].map(p => [p.x, p.y]));
  }
  // A nearly tangent step still uses the exact distance and original tolerance. An
  // embedded monster may leave an obstacle, but may not move further inside it.
  monsterWalkStepClearV1 = originalMonster; mapNpcWalkClearV1 = originalNpc;
  const walk = {from: {x: 500, y: 500}, homeX: 500, homeY: 500, profile: {range: 210}};
  const probe = {x: 506, y: 500, radius: 22, regionId: 'west'};
  FLAT_WORLD.pois = []; getWorldMapConfig = () => ({safeZones: []});
  const checkMonster = (x, y) => {
    FLAT_WORLD.colliders = [{x, y, radius: 8}];
    return monsterWalkStepClearV1(probe, walk, 30, 2000, 30, 1500);
  };
  const edge = [checkMonster(503, 530), checkMonster(503, 530 - .25e-6),
    checkMonster(503, 530 - 2e-6), checkMonster(480, 500), checkMonster(520, 500)];
  const p = {x: 500, y: 500};
  const npcWalk = {homeX: p.x, homeY: p.y, poi: p, probe: {}, profile: MAP_NPC_WALK_V1.west};
  for (const y of [524, 524 - 2e-6]) {
    FLAT_WORLD.colliders = [{x: 503, y, radius: 8}];
    edge.push(mapNpcWalkClearV1(npcWalk, 506, 500));
  }
  return {monster: monster.stats, npc: npc.stats, trajectory, edge};
})()`);
assert.deepEqual(Array.from(result.edge), [true, true, false, true, false, true, false]);
const digest = createHash('sha256').update(JSON.stringify(result.trajectory)).digest('hex');
// Full-precision coordinates of all five walkers at every time step on the original main.
assert.equal(digest, '2fba54aa60c19b4c4b90cec62d59001ca3aad5e47ecf4eb4ac7a10ce1e7d502e');
console.log('West, 480 steps at 30 Hz', JSON.stringify({monster: result.monster, npc: result.npc, trajectorySHA256: digest}));
for (const [actor, {sweeps, distances}] of Object.entries({monster: result.monster, npc: result.npc})) {
  assert(sweeps > 100, `${actor} completed real walking steps`);
  assert(distances < sweeps * 4, `${actor} used ${distances} exact distances for ${sweeps} sweeps`);
}
