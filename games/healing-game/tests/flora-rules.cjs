'use strict';
// Rules for the modelled grass, stone and trees (src/flora.js): footprints that gameplay and clipping.js rely on,
// base colours that the level 6 / 7 palettes look up, season round trips and triangle budgets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../assets/cats/vendor/three-r128/three.min.js');
const src = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');

function load(calm) {
  const window = { THREE, matchMedia: () => ({ matches: calm, addEventListener() {} }) };
  for (const file of ['clipping.js', 'flora.js']) vm.runInNewContext(src(file), { window, Math, console });
  return window;
}
const window = load(false), flora = window.GardenFlora;
const TREE = { x: -2.5, z: -1.7 }, POND = { x: 2.3, z: -1.3 }, TOP_Y = 0.25;
const garden = mobile => {
  const mats = [0xffc4d8, 0xffd3e2, 0xf7b6cf].map(c => new THREE.MeshLambertMaterial({ color: c, emissive: 0x4a2034 }));
  return flora.garden({ TREE, POND, TOP_Y, IS_MOBILE: mobile, glowTex: null, leafMaterials: mats });
};
const points = g => { const a = g.attributes.position, out = []; for (let i = 0; i < a.count; i++) out.push([a.getX(i), a.getY(i), a.getZ(i)]); return out; };
const tris = g => g.index.count / 3;
const finite = g => ['position', 'normal', 'color'].forEach(k => g.attributes[k] && assert(g.attributes[k].array.every(Number.isFinite), k + ' is finite'));

// 1. Island body: planting raycasts a flat top at TOP_Y; the outline and depth stay those of the old cylinders and cone.
const body = flora.island();
Object.values(body).forEach(finite);
const top = points(body.turf).filter(p => Math.hypot(p[0], p[2]) < 4.9);
assert(top.filter(p => p[1] > 0.2).every(p => Math.abs(p[1] - TOP_Y) < 1e-6), 'meadow is flat');
for (const g of Object.values(body)) assert(points(g).every(p => Math.hypot(p[0], p[2]) < 5.07 && p[1] < TOP_Y + 1e-6), 'nothing outside the old rim');
const rockY = points(body.rock).map(p => p[1]);
assert(Math.min(...rockY) < -6 && Math.min(...rockY) > -6.9, 'rock underside keeps its depth');
const shelf = points(body.rock).filter((p, i) => p[1] > -0.9 && body.rock.attributes.normal.getY(i) > 0.9);
assert(shelf.length >= 200 && Math.min(...shelf.map(p => Math.hypot(p[0], p[2]))) < 4.3, 'a solid shelf joins rock and soil, no gap to see through');
const drape = points(body.turf).filter(p => Math.hypot(p[0], p[2]) > 5).map(p => p[1]);
assert(Math.max(...points(body.soil).map(p => p[1])) >= Math.min(...drape) + 0.1, 'soil starts behind the hanging turf');

// 2. Blossom tree: trunk + the four original masses, inside the canopy sphere of clipping.js.
const g = garden(false), tree = g.tree;
assert.equal(tree.children.length, 5);
assert.deepEqual([tree.position.x, tree.position.y, tree.position.z], [TREE.x, TOP_Y, TREE.z]);
tree.children.slice(1).forEach(m => { finite(m.geometry); points(m.geometry).forEach(p => {
  assert(Math.hypot(p[0], p[1] - 1.95, p[2]) < 1.46, 'canopy reach ' + p);
  assert(p[1] > 0.95, 'canopy stays above cats and blades');
}); });
const wood = points(tree.children[0].geometry);
assert(wood.every(p => p[1] > 0.6 || Math.hypot(p[0], p[2]) < 0.6), 'roots stay inside the kitten clearance');
assert(Math.min(...wood.map(p => p[1])) < -0.02, 'roots dive under the turf');

// 3. Stones are bedded in the ground, clear of the water and of every chapter prop.
const stones = points(g.stones.geometry);
assert(!window.GardenFlora.open(-2.05, 3.95, 0) && window.GardenFlora.open(0, 0, .3), 'chapter flowers can ask where the boulders are');
finite(g.stones.geometry);
assert.equal(g.stones.position.y, TOP_Y);
assert(stones.some(p => p[1] < -0.03) && stones.every(p => p[1] < 0.75));
assert(stones.every(p => Math.hypot(p[0] - POND.x, p[2] - POND.z) > 0.74), 'pond stays open');
stones.filter(p => p[1] > 0 && Math.hypot(p[0] - POND.x, p[2] - POND.z) > 1.25).forEach(p => assert(window.GardenClip.groundClear(p[0], p[2], 0), 'boulder on a prop ' + p));

// 4. Grass: instanced curved blades, off the water and the trunk; fewer on phones; none on the snow path.
const m = new THREE.Matrix4(), at = new THREE.Vector3();
for (let i = 0; i < g.grass.instanceMatrix.count; i++) {
  g.grass.getMatrixAt(i, m); at.setFromMatrixPosition(m);
  assert(Math.hypot(at.x, at.z) <= 4.8 && Math.abs(at.y - TOP_Y) < 1e-6);
  assert(Math.hypot(at.x - POND.x, at.z - POND.z) >= 1.2 && window.GardenClip.groundClear(at.x, at.z, 0.06));
}
const full = g.grass.count;
flora.season('snow');
assert(g.grass.count < full && g.grass.count > full / 3, 'pressed snow has no grass through it');

// 5. Seasons repaint vertex colours only, and come back exactly.
const leaf = tree.children[1].geometry.attributes.color, snowy = Array.from(leaf.array);
flora.season('spring'); flora.season('');
const plain = Array.from(leaf.array);
assert.notDeepEqual(snowy, plain);
flora.season('snow'); assert.deepEqual(Array.from(leaf.array), snowy); flora.season(''); assert.deepEqual(Array.from(leaf.array), plain);
assert.equal(g.grass.count, full);

// 6. The chapter palettes still find every base colour, and flora.js knows the tint each one becomes.
const table = src('flora.js').match(/var PALETTE = \{([\s\S]*?)\n  \};/)[1];
const winter = src('snow-chapter.js').match(/var WINTER=\{([\s\S]*?)\};/)[1], spring = src('l7-island.js').match(/var tints = \{([\s\S]*?)\};/)[1];
const pairs = s => Object.fromEntries([...s.matchAll(/(0x[0-9a-f]{6}):\s*(0x[0-9a-f]{6})/g)].map(x => [x[1], x[2]]));
const W = pairs(winter), S = pairs(spring);
const rows = [...table.matchAll(/'': \[(0x\w+), \w+\], snow: \[(0x\w+), \w+\], spring: \[(0x\w+), \w+\]/g)];
assert.equal(rows.length, 9);
rows.forEach(([, base, snow, warm]) => { assert.equal(W[base], snow, base + ' in winter'); assert.equal(S[base] || base, warm, base + ' in spring'); });

// 7. Budgets, wind and reduced motion.
const phone = garden(true), islet = flora.floater(), pine = flora.pine(), kit = flora.bushes();
[pine, islet.cap, islet.rock, ...kit.shapes].forEach(finite);
const base = Object.values(body).reduce((n, q) => n + tris(q), 0) + 3 * (tris(islet.cap) + tris(islet.rock)) + tree.children.reduce((n, c) => n + tris(c.geometry), 0) + tris(g.stones.geometry);
const total = base + tris(g.grass.geometry) * full, mobile = base + tris(phone.grass.geometry) * phone.grass.count;
assert(mobile < total && total < 68000 && mobile < 60000, `island triangles ${total} / phone ${mobile}`);
assert(tris(pine) < 3300 && kit.shapes.every(q => tris(q) < 3400 && q.userData.hull));
assert.equal(full, 210); assert.equal(phone.grass.count, 145);
assert(g.grass.isInstancedMesh && phone.grass.isInstancedMesh);
// Granularity alone won't catch a return to faceted light or a split seam.
// Check the actual index sharing and the direction of neighbouring normals.
function curved(name, geo, minimum) {
  finite(geo);
  const { normal, position } = geo.attributes, indices = geo.index.array;
  assert(tris(geo) >= minimum, name + ' curve resolution');
  assert(position.count < tris(geo), name + ' shares vertices across faces');
  const normals = Array.from({ length: normal.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(normal, i));
  assert(normals.every(n => Math.abs(n.lengthSq() - 1) < 1e-5), name + ' unit normals');
  let alignment = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = normals[indices[i]], b = normals[indices[i + 1]], c = normals[indices[i + 2]];
    alignment += a.dot(b) + b.dot(c) + c.dot(a);
  }
  assert(alignment / indices.length > .8, name + ' smooth neighbour normals');
}
curved('meadow', body.turf, 2600);
curved('soil', body.soil, 1500);
curved('rock', body.rock, 4400);
curved('stones', g.stones.geometry, 5000);
curved('tuft', g.grass.geometry, 105);
curved('trunk', tree.children[0].geometry, 1400);
tree.children.slice(1).forEach(mesh => curved('canopy', mesh.geometry, 1800));
curved('pine', pine, 2000);
kit.shapes.forEach(q => curved('bush', q, 1800));
curved('pedestal', flora.slab(.38, .47, .12, 5), 200);
for (const mesh of [g.grass, g.stones, ...tree.children]) assert(!mesh.material.flatShading);
kit.shapes.forEach(q => points(q).forEach(p => assert(Math.hypot(p[0], p[2]) < 0.6 && p[1] < 0.72, 'bush footprint ' + p)));
points(pine).forEach(p => assert(Math.hypot(p[0], p[2]) < 0.68 && p[1] < 1.7));
flora.tick(3); assert.equal(flora.state().wind, 1); assert.equal(flora.state().time, 3);
assert.equal(load(true).GardenFlora.state().wind, 0, 'reduced motion stands still');
console.log(JSON.stringify({ islandTriangles: total, phone: mobile, pine: tris(pine), bush: kit.shapes.map(tris), tufts: [full, phone.grass.count] }));
