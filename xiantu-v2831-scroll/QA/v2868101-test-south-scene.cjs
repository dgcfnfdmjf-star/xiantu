'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=process.env.XIANTU_TEST_ROOT||path.resolve(__dirname,'..'),f=require('./v2858-dom-fixture.cjs')(root),images=[];
f.c.console.log=()=>{};const Base=f.c.Image;f.c.Image=class extends Base{constructor(){super();images.push(this)}};
for(const file of JSON.parse(fs.readFileSync(root+'/game-v2762.html','utf8').match(/var files=(\[[^;]+\]);/)[1]))f.load(file);
const run=s=>f.run(s),j=s=>JSON.parse(run(`JSON.stringify(${s})`));
function activate(region){run(`applyWorldMapLayout('${region}',true);loadScrollArtV2831()`);const data=j('wildSceneV286898()');const im=images.filter(im=>im.src==='./'+data.file).at(-1);if(im.onload){im.naturalWidth=data.width||1484;im.naturalHeight=data.height||1060;im.onload();}a(run('wildSceneReadyV286898()'));return im;}
run('player=createDefaultPlayer();player.level=10;gameState="exploring";applyWorldMapLayout("south",true);loadScrollArtV2831()');
const pois=run('JSON.stringify(FLAT_WORLD.pois)'),save=run('JSON.stringify(player)');
activate('south');a.equal(run('JSON.stringify(FLAT_WORLD.pois)'),pois);a.equal(run('JSON.stringify(player)'),save);
a.equal(run('FLAT_WORLD.colliders.some(c=>c.type==="tree"||c.type==="stone")'),false);
a.equal(run('Object.keys(wildSceneV286898().rooms).length'),7);
// The village panorama encloses several houses, roads, two stairs and the watermill bridge.
function pickPixel(x,y){
 const at=j(`wildSceneWorldV286898(${x},${y})`);
 return run(`tappedPoiV2904(${at.x},${at.y})?.id`);
}
for(const [x,y] of [[660,115],[805,145],[772,171],[665,186],[552,212],[867,185],[721,240],[625,343],[948,239],[855,119],[705,390]])
 a.equal(pickPixel(x,y),'village','tap on village building, plaque or entrance '+[x,y]);
for(const [x,y] of [[717,288],[717,315],[717,342],[787,312],[852,309],[881,269],[905,268],[922,277],[944,300],[950,307]])
 a.equal(pickPixel(x,y),undefined,'village must leave stairs, wall, stream and bridge to ground navigation '+[x,y]);
// Exercise the normal tap entry. Geography and obstacles are checked by the existing ground planner.
const tapGround=f.c.setWorldTapDestinationV2900;
let ground;
f.c.setWorldTapDestinationV2900=(x,y)=>{ground={x,y};return true;};
run("player.controlMode='touch';closeWorldOverlay()");
for(const [x,y,offset] of [[905,268,17],[717,315,17],[787,312,17],[700,610,0]]){
 const at=j(`wildSceneWorldV286898(${x},${y})`);
 a(run(`handleWorldTapV2904(${at.x},${at.y},'touch')`),'tap should reach ground '+[x,y]);
 a.deepEqual(ground,{x:at.x,y:at.y-offset});
}
f.c.setWorldTapDestinationV2900=tapGround;
// The foreground stone covers part of the painted mill. Tapping its glyph approaches it without entering the village or claiming a reward.
const glyph=j("landmarkPointV2893(FLAT_WORLD.pois.find(o=>o.id==='explore_v2828_5'),0,-6*1.38)");
a.equal(run(`tappedPoiV2904(${glyph.x},${glyph.y})?.id`),'explore_v2828_5');
a(run(`handleWorldTapV2904(${glyph.x},${glyph.y},'touch')`));
a.equal(run('autoNavigationV2830?.goal'),'explore_v2828_5');
a.equal(run('autoNavigationV2830?.poi'),null);
run('stopNavigationV2830()');
// One tap from the far landing must navigate to the clicked ground, even inside the stone's much wider interaction range.
run("Object.assign(FLAT_WORLD.player,wildSceneWorldV286898(948,302));FLAT_WORLD.player.y-=17");
const landing=j('wildSceneWorldV286898(884,274)');
a(run(`handleWorldTapV2904(${landing.x},${landing.y},'touch')`));
a.equal(run('autoNavigationV2830?.goal'),null);
a.deepEqual(j('autoNavigationV2830.route.at(-1)'),{x:landing.x,y:landing.y-17});
const bridgeRoute=j('autoNavigationV2830.route.map(p=>wildScenePixelV286898(p.x,p.y+17))');
a(bridgeRoute.every(p=>p.x>=883&&p.x<=949&&p.y>=266&&p.y<=304),'one tap should stay on the stone arch');
run('stopNavigationV2830()');

run("explorationV2828().seen['0,0']=1;explorationV2828().claimed.explore_v2828_0='taken'");const beforeState=run('JSON.stringify(player.explorationV2828)');run('ensureStaticWorldCache();ensureStaticWorldCache();drawWorldMinimap(390,844)');a.equal(run('JSON.stringify(player.explorationV2828)'),beforeState,'painting does not reveal fog or grant rewards');
// Existing exploration IDs and all entrances remain reachable from spawn and each authored door.
let routes=0;
for(const start of [null,...j('Object.keys(wildSceneV286898().rooms)')]){
 run(`globalThis.start101=${start?`wildSceneDoorV286898(FLAT_WORLD.pois.find(p=>p.id==='${start}'))`:'getWorldMapConfig().spawn'};FLAT_WORLD.player.x=start101.x;FLAT_WORLD.player.y=start101.y`);
 for(const id of j('FLAT_WORLD.pois.map(p=>p.id)')){
  run(`globalThis.goal101=FLAT_WORLD.pois.find(p=>p.id==='${id}');globalThis.route101=planNavigationV2830(goal101)`);
  a(run('route101?.length>0'),start+' -> '+id);
  a(run(`(()=>{let p=start101;for(const q of route101){if(FLAT_WORLD.colliders.some(c=>worldDistanceSegmentV2827(c.x,c.y,p,q)<c.radius+17-1e-5))return false;p=q;}return true})()`),'route crosses solid body '+id);
  if(run('!!wildSceneRoomV286898(goal101)')){a(run('!!wildSceneDoorV286898(goal101)'),'door in original interaction radius '+id);a(run('Math.hypot(route101.at(-1).x-wildSceneDoorV286898(goal101).x,route101.at(-1).y-wildSceneDoorV286898(goal101).y)<.1'));
   const box=j('poiTapBoxV2904(goal101)');run('FLAT_WORLD.camera.y+=350');a.deepEqual(j('poiTapBoxV2904(goal101)'),box);
  }routes++;
 }
}
// Coordinates in this regression refer to the boots in the original 1484×1060
// painting. The playable actor is a circle whose centre sits 17 world units above them.
const imageSize = j('[wildSceneV286898().width, wildSceneV286898().height]');
const worldSize = j('[FLAT_WORLD.width, FLAT_WORLD.height]');
function actorAtFoot([x, y]) {
  const ground = f.c.wildSceneWorldV286898(x, y);
  return {x: ground.x, y: ground.y - 17};
}
function footAtActor(p) {
  return [p.x * imageSize[0] / worldSize[0], (p.y + 17) * imageSize[1] / worldSize[1]];
}
function walkLeg(from, to, frames = 1) {
  let p = from;
  const dx = (to.x - from.x) / frames, dy = (to.y - from.y) / frames;
  for (let frame = 0; frame < frames; frame++) {
    p = f.c.resolvePlayerMotionV2896(p.x, p.y, p.x + dx, p.y + dy, 17);
  }
  return p;
}
// The pale paving narrows between the house garden to the north and the
// raised bed to the south. This outline is traced on the art independently
// of the runtime obstacles, so the top of the hedge cannot count as ground.
const paving = [[717,286],[730,285],[742,278],[755,274],[765,274],[773,266],[783,259],
  [800,255],[800,268],[794,271],[790,273],[785,278],[780,284],[775,283],[771,280],
  [766,279],[762,281],[758,285],[753,284],[750,281],[746,284],[740,291],[733,294],[717,296]];
function onCourtyardPaving(x,y) { return f.c.paintedTapShapeContainsV2904(paving,x,y); }
// A coarse navigation grid may miss the first step out of the courtyard
// or off the bridge. Keep the full 17-unit body on each planned segment.
let landingRoutes = 0;
const obstacles = j('FLAT_WORLD.colliders');
for (const foot of [[787,260],[884,274]]) {
  const start = actorAtFoot(foot);
  run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(start)})`);
  for (const poi of j('FLAT_WORLD.pois')) {
    let route;
    if (poi.id==='village' || poi.id==='shop') {
      a(f.c.startNavigationV2830(poi.id), 'landmark menu must accept ' + foot + ' to ' + poi.id);
      route=j('autoNavigationV2830.route');
      f.c.stopNavigationV2830();
    } else {
      route=f.c.planNavigationV2830(poi,start);
    }
    a(route?.length, 'cannot leave ' + foot + ' for ' + poi.id);
    let from=start;
    for (const to of route) {
      for (const c of obstacles) {
        a(f.c.worldDistanceSegmentV2827(c.x,c.y,from,to)>=c.radius+17-1e-6,
          'route from ' + foot + ' to ' + poi.id + ' intersects ' + c.id);
      }
      from=to;
    }
    landingRoutes++;
  }
}
const courtyard = actorAtFoot([784, 268]);
const wall = actorAtFoot([787, 309]);
const river = actorAtFoot([787, 335]);
for (const target of [wall, river]) {
  a.equal(f.c.planNavigationV2830({...target, exact:true}, courtyard), null,
    'ground navigation cannot place the boots on the retaining wall or in the river');
}
// These three points lie in the visible channel when approached from the south.
// Test the complete ground-tap handler, including the cheap direct-movement path.
function tapPaintedGround(foot) {
  const at = f.c.wildSceneWorldV286898(...foot);
  return f.c.handleWorldTapV2904(at.x, at.y, 'touch');
}
// The grass/water edge between painted (820,348) and (880,325) is
// approximately straight here. Classify the resulting feet, even after a slide.
function onSouthBank(x,y) {
  const edgeY = 348 + (x-820)*(325-348)/(880-820);
  return x >= 819 && x <= 881 && y >= edgeY && y <= 390;
}
const lowerBank = actorAtFoot([840,370]);
run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(lowerBank)})`);
a(tapPaintedGround([840,360]), 'a tap on the south bank starts movement');
for (const water of [[835,332],[840,332],[850,326]]) {
  const start = actorAtFoot([water[0],370]);
  run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(start)})`);
  a.equal(tapPaintedGround(water), false, 'tap from the south bank must reject open water at ' + water);
  a(run('!FLAT_WORLD.target&&!FLAT_WORLD.tapTargetFx&&!autoNavigationV2830'), 'an invalid water tap clears earlier movement');
  const target = actorAtFoot(water);
  a.equal(f.c.planNavigationV2830({...target,exact:true},start), null, 'no alternate route may finish in the channel');
  const [x,y] = footAtActor(walkLeg(start,target,30));
  a(onSouthBank(x,y) && y < 370, 'walking north must stop on the near bank: ' + [x,y]);
}
const hedgeFeet = [[772,297],[787,290]];
run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(courtyard)})`);
a(tapPaintedGround([760,277]), 'touch can follow the exposed paving between the two gardens');
for (const hedge of hedgeFeet) {
  a.equal(tapPaintedGround(hedge),false,'tapping the top of the raised bed must not start movement: ' + hedge);
}
const diagonal = actorAtFoot([795, 333]);
for (const target of [river, diagonal]) {
  for (const fps of [null, 20, 60, 120]) {
    // Same intended displacement at 250 world units per second, plus one long swept move.
    const length = Math.hypot(target.x - courtyard.x, target.y - courtyard.y);
    const frames = fps ? Math.ceil(length * fps / 250) : 1;
    const [x, y] = footAtActor(walkLeg(courtyard, target, frames));
    a(onCourtyardPaving(x,y),
      'bank crossing (' + (fps ? fps + ' FPS' : 'single sweep') + ') left the pale courtyard paving: ' + [x, y]);
  }
}
function assertPassage(points, name) {
  for (const direction of [points, [...points].reverse()]) {
    let p = actorAtFoot(direction[0]);
    for (const waypoint of direction.slice(1)) {
      const target = actorAtFoot(waypoint);
      p = walkLeg(p, target, 12);
      a(Math.hypot(p.x-target.x, p.y-target.y) < 1,
        name + ' obstructed at painted foot ' + waypoint + ': ' + footAtActor(p));
    }
  }
}
assertPassage([[750,278],[760,277],[775,270],[784,268],[793,264]], 'paving between the gardens');
assertPassage([[717,294],[717,307],[717,322],[717,339]], 'village stairs');
// Coordinates traced on the paving, not on the back rail or the arch face below the deck.
const bridge = [[884,274],[900,272],[913,275],[923,279],[932,286],[941,295],[948,302]];
assertPassage(bridge, 'waterwheel bridge');
for (const [start,solid] of [[bridge[0],[884,268]],[bridge[1],[895,265]],[bridge[2],[910,285.8]]]) {
  const from = actorAtFoot(start), target = actorAtFoot(solid);
  run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(from)})`);
  a.equal(tapPaintedGround(solid),false,'bridge rail or arch face cannot be selected as paving: ' + solid);
  a.equal(f.c.planNavigationV2830({...target,exact:true},from),null);
  const stop = walkLeg(from,target,10);
  a(Math.hypot(stop.x-target.x,stop.y-target.y)>1,'manual walking cannot end on the rail or arch face: ' + solid);
}
for (const [fromFoot,toFoot] of [[bridge[0],bridge.at(-1)],[bridge.at(-1),bridge[0]]]) {
  let from = actorAtFoot(fromFoot);
  const route = f.c.planNavigationV2830({...actorAtFoot(toFoot),exact:true},from);
  a(route?.length, 'a walking route must connect the two bridge landings');
  for (const waypoint of route) {
    // Sample the entire route. A straight line clips the arch face, while a
    // route via the village stairs can reach the far end without using the bridge.
    const count = Math.ceil(Math.hypot(waypoint.x-from.x,waypoint.y-from.y)/2);
    for (let i=1;i<=count;i++) {
      const [x,y] = footAtActor({x:from.x+(waypoint.x-from.x)*i/count,y:from.y+(waypoint.y-from.y)*i/count});
      const onDeck = bridge.slice(1).some(([bx,by],n) => f.c.worldDistanceSegmentV2827(x,y,
        {x:bridge[n][0],y:bridge[n][1]},{x:bx,y:by})<5);
      a(onDeck,'bridge route left the painted paving at ' + [x,y]);
    }
    from = waypoint;
  }
}

// Both patrol systems sweep the proposed step against the same solids. The free
// move uses the same actor, range, safe zones and POIs as the move into the wall.
const patrolFrom = actorAtFoot([775,270]);
const patrol = {from:patrolFrom, homeX:patrolFrom.x, homeY:patrolFrom.y,
  profile:{range:500, radius:500, bounds:[-500,-500,500,500]}, poi:patrolFrom, probe:{}};
for (const [foot, expected] of [[[784,268],true], [[787,290],false], [[830,301],false]]) {
  const to = actorAtFoot(foot);
  a.equal(f.c.mapNpcWalkClearV1(patrol,to.x,to.y),expected,'NPC patrol to ' + foot);
  a.equal(f.c.monsterWalkStepClearV1({...to,regionId:'south',radius:18},patrol,0,worldSize[0],0,worldSize[1]),
    expected, 'monster patrol to ' + foot);
}
// Late load only mutates the active scene, and decoded scene cache is bounded to two.
activate('east');activate('south');activate('west');a.equal(run('Object.keys(SCROLL_ART_V2831.wildScenes).length'),2);a(run('!!SCROLL_ART_V2831.wildScenes.west'));a(run('!!SCROLL_ART_V2831.wildScenes.south'));a.equal(run('SCROLL_ART_V2831.wildScenes.east'),undefined);
run('applyWorldMapLayout("east",true);loadScrollArtV2831();applyWorldMapLayout("south",true)');const im=images.filter(im=>im.src?.includes('east-panorama')).at(-1),geometry=run('JSON.stringify(FLAT_WORLD.colliders)'),pos=run('JSON.stringify(FLAT_WORLD.player)');im.naturalWidth=1484;im.naturalHeight=1060;im.onload();a.equal(run('JSON.stringify(FLAT_WORLD.colliders)'),geometry);a.equal(run('JSON.stringify(FLAT_WORLD.player)'),pos);a(run('!!SCROLL_ART_V2831.wildScenes.south'));a(run('Object.keys(SCROLL_ART_V2831.wildScenes).length<=2'));
// Failed/malformed paint preserves legacy geometry and never repeatedly requests per frame.
for(const malformed of [false,true]){run('delete SCROLL_ART_V2831.wildScenes.south;delete SCROLL_ART_V2831.wildSceneRequested.south;applyWorldMapLayout("south",true);loadScrollArtV2831()');const data=j('wildSceneV286898()'),im=images.filter(im=>im.src==='./'+data.file).at(-1),before=run('JSON.stringify(FLAT_WORLD.colliders)'),count=images.length;if(malformed){im.naturalWidth=1;im.naturalHeight=1;im.onload()}else im.onerror();a.equal(run('wildSceneReadyV286898()'),false);a.equal(run('JSON.stringify(FLAT_WORLD.colliders)'),before);for(let i=0;i<20;i++)run('loadScrollArtV2831()');a.equal(images.length,count);}
// Load into an old position inside a new building, with an active monster at the same location.
run('delete SCROLL_ART_V2831.wildSceneRequested.south;loadScrollArtV2831();globalThis.rock101=wildSceneV286898().rocks[0];globalThis.oldPos101=wildSceneWorldV286898(rock101[0],rock101[1]);FLAT_WORLD.player.x=oldPos101.x;FLAT_WORLD.player.y=oldPos101.y;FLAT_WORLD.keys={joystick:{x:1,y:0}};FLAT_WORLD.monsters=[{...oldPos101,r:22,alive:true,inCombat:false},{...oldPos101,r:22,alive:true,inCombat:true}]');
const data=j('wildSceneV286898()'),imSouth=images.filter(im=>im.src==='./'+data.file).at(-1);imSouth.naturalWidth=data.width||1484;imSouth.naturalHeight=data.height||1060;imSouth.onload();
a(run('!FLAT_WORLD.keys.joystick'));a(run('!FLAT_WORLD.colliders.some(c=>Math.hypot(FLAT_WORLD.player.x-c.x,FLAT_WORLD.player.y-c.y)<c.radius+17)'));a(run('!FLAT_WORLD.colliders.some(c=>Math.hypot(FLAT_WORLD.monsters[0].x-c.x,FLAT_WORLD.monsters[0].y-c.y)<c.radius+22)'));a.equal(run('FLAT_WORLD.monsters[1].x'),run('oldPos101.x'));
// Repeat the decode with an old wall position and stale input. Check the
// rendered destination as well as physical separation from the obstacles.
function recoverOldFeet(position) {
  run("delete SCROLL_ART_V2831.wildScenes.south;delete SCROLL_ART_V2831.wildSceneRequested.south;loadScrollArtV2831()");
  run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(position)});FLAT_WORLD.keys={joystick:{x:0,y:1}};
    FLAT_WORLD.target=${JSON.stringify(river)};FLAT_WORLD.tapTargetFx={...FLAT_WORLD.target};
    autoNavigationV2830={target:FLAT_WORLD.target};FLAT_WORLD.monsters=[];`);
  const decode=images.filter(image=>image.src==='./'+data.file).at(-1);
  decode.naturalWidth=data.width;decode.naturalHeight=data.height;decode.onload();
  const p=j('({x:FLAT_WORLD.player.x,y:FLAT_WORLD.player.y})');
  a(!f.c.wildSceneSafePointV286898(p.x,p.y,17),'recovered boots must be on clear ground');
  a(run('!FLAT_WORLD.keys.joystick&&!FLAT_WORLD.target&&!FLAT_WORLD.tapTargetFx&&!autoNavigationV2830'),
    'recovery clears input and navigation created against the old geometry');
  return footAtActor(p);
}
for (const old of [wall,...hedgeFeet.map(actorAtFoot)]) {
  const [x,y] = recoverOldFeet(old);
  a(onCourtyardPaving(x,y),'old feet on the wall or in the raised bed should return to pale paving: ' + [x,y]);
}
const [shoreX,shoreY] = recoverOldFeet(actorAtFoot([840,332]));
a(onSouthBank(shoreX,shoreY),
  'old feet in the stream should return to the vegetated south bank: ' + [shoreX,shoreY]);

// South mountain & cliff collision + 2.5D depth regression (V28.68.126 south-2.5d).
// Reported screenshot mountain stands at eastern waterfall rock (1313, 353);
// freestanding market-south peak stands at (1072, 610) with walkable ground on all four sides.
function tapPaintedWorld(px) {
  const at = f.c.wildSceneWorldV286898(...px);
  return f.c.handleWorldTapV2904(at.x, at.y, 'touch');
}
// 1) Reported screenshot mountain: walking from accessible foot directions cannot enter the rock massif.
const screenshotPeak = [1313, 353];
for (const [label, startFoot, targetFoot] of [
  ['west of screenshot mountain', [1205, 353], screenshotPeak],
  ['northwest of screenshot mountain', [1185, 310], screenshotPeak],
  ['south of screenshot mountain', [1285, 480], screenshotPeak]
]) {
  const from = actorAtFoot(startFoot), to = actorAtFoot(targetFoot);
  const [fx, fy] = footAtActor(walkLeg(from, to, 36));
  a(Math.hypot(fx - screenshotPeak[0], fy - screenshotPeak[1]) > 35,
    label + ' entered reported screenshot mountain: ' + [fx, fy]);
}
// 2) Freestanding central mountain at (1072, 610): approaching from all four cardinal directions cannot stand on the peak.
const marketPeak = [1072, 610];
for (const [dir, startFoot] of [
  ['north', [1072, 550]],
  ['south', [1072, 672]],
  ['west', [995, 610]],
  ['east', [1152, 610]]
]) {
  for (const fps of [null, 60]) {
    const from = actorAtFoot(startFoot), to = actorAtFoot(marketPeak);
    const frames = fps ? Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * fps / 250) : 1;
    const [fx, fy] = footAtActor(walkLeg(from, to, frames));
    const insidePeak = fx > 1036 && fx < 1108 && fy > 585 && fy < 636;
    a(!insidePeak, `walking from ${dir} (${fps ? fps + ' FPS' : 'single sweep'}) stood on market-south mountain: ` + [fx, fy]);
  }
}
// 3) Tapping three points on the reported mountain (and other south mountains) must never generate a route.
const roadStart = actorAtFoot([1180, 353]);
run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(roadStart)})`);
for (const rock of [[1313, 353], [1310, 298], [1375, 425]]) {
  a.equal(tapPaintedWorld(rock), false, 'tap on reported waterfall mountain must be rejected: ' + rock);
  a(run('!FLAT_WORLD.target&&!FLAT_WORLD.tapTargetFx&&!autoNavigationV2830'), 'rejected mountain tap clears nav: ' + rock);
  const target = f.c.wildSceneWorldV286898(...rock);
  a.equal(f.c.planNavigationV2830({...target, exact: true}, roadStart), null, 'planner must reject mountain pixel ' + rock);
}
const plazaStart = actorAtFoot([1040, 535]);
run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(plazaStart)})`);
for (const rock of [[1072, 610], [785, 445], [570, 955], [845, 955], [1175, 655], [1355, 760]]) {
  a.equal(tapPaintedWorld(rock), false, 'tap on south mountain massif must be rejected: ' + rock);
  const target = f.c.wildSceneWorldV286898(...rock);
  a.equal(f.c.planNavigationV2830({...target, exact: true}, plazaStart), null, 'planner must reject mountain ' + rock);
}
// Cave roof above home door cannot be an exact ground destination even though tapping home's POI bounds walks to its door.
a.equal(f.c.planNavigationV2830({...f.c.wildSceneWorldV286898(1160, 725), exact: true}, plazaStart), null, 'planner must reject cave roof');
// 4) Old saves or spawns trapped inside the reported mountain or other peaks recover to nearest clear ground and clear stale navigation.
for (const trappedFoot of [[1313, 353], [1072, 610], [785, 445], [1160, 725], [570, 955]]) {
  const [rx, ry] = recoverOldFeet(actorAtFoot(trappedFoot));
  a(Math.hypot(rx - trappedFoot[0], ry - trappedFoot[1]) > 18, 'trapped save at ' + trappedFoot + ' must move clear: ' + [rx, ry]);
}
// 5) 2.5D south depth: mountain occluders exist, Y-sort places mountain peaks over actors behind them and below actors in front of them,
// and baked relief responds cleanly to the 2.5D toggle.
const occluders = j('wildSceneV286898().occluders||[]');
a(occluders.length >= 10, 'south panorama must declare mountain/terrain 2.5D occluders');
a(occluders.some(o => o.id === 'market_south_peak') && occluders.some(o => o.id === 'east_waterfall_peak'),
  'south occluders must include the freestanding market-south peak and reported waterfall peak');
{
  const order = [];
  const origPlayer = f.c.drawWorldPlayer;
  const origOcc = f.c.drawWildOccluderV286898;
  a.equal(typeof origOcc, 'function', 'drawWildOccluderV286898 must be defined');
  f.c.drawWorldPlayer = (...args) => { order.push('player'); return origPlayer(...args); };
  f.c.drawWildOccluderV286898 = (ctx, occ, ...rest) => { order.push('occ:' + occ.id); return origOcc(ctx, occ, ...rest); };
  try {
    run("Object.assign(document.getElementById('worldCanvas'),{width:844,height:390,_dpr:1});closeWorldOverlay();FLAT_WORLD.monsters=[]");
    // Standing north of market_south_peak (behind the peak): player draws BEFORE the mountain occluder.
    const behind = actorAtFoot([1072, 574]);
    run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(behind)});FLAT_WORLD.camera.x=Math.max(0,FLAT_WORLD.player.x-422);FLAT_WORLD.camera.y=Math.max(0,FLAT_WORLD.player.y-195);ALIVE_V2893.snap=true;drawFlatWorld(1000,1/60)`);
    const pIdx = order.indexOf('player'), oIdx = order.indexOf('occ:market_south_peak');
    a(pIdx >= 0 && oIdx > pIdx, 'mountain peak must draw after player when player stands behind peak: ' + JSON.stringify(order));
    // Standing south of market_south_peak (in front of the mountain foot): peak must NOT draw after player.
    order.length = 0;
    const inFront = actorAtFoot([1072, 658]);
    run(`Object.assign(FLAT_WORLD.player,${JSON.stringify(inFront)});FLAT_WORLD.camera.x=Math.max(0,FLAT_WORLD.player.x-422);FLAT_WORLD.camera.y=Math.max(0,FLAT_WORLD.player.y-195);ALIVE_V2893.snap=true;drawFlatWorld(1100,1/60)`);
    const pFront = order.indexOf('player'), oFront = order.indexOf('occ:market_south_peak');
    a(pFront >= 0 && (oFront < 0 || oFront < pFront), 'player must draw after mountain foot when standing in front: ' + JSON.stringify(order));
  } finally {
    f.c.drawWorldPlayer = origPlayer;
    f.c.drawWildOccluderV286898 = origOcc;
  }
}
console.log(`PASS south scene: ${routes} clear routes plus ${landingRoutes} from the courtyard and bridge landings, bank & mountain collision and recovery, 2.5D mountain occlusion, walkable stairs and bridge, NPC and monster sweeps, stable IDs/rewards/fog, camera-independent hit boxes, bounded cache and failure/late-load isolation`);
