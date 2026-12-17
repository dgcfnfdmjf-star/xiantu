'use strict';

// Explicit art-baseline update after reviewing a complete four-coat build.
// node games/healing-game/scripts/cat-walk/snapshot-rest.cjs /tmp/cat-walk-build
// The game build and tests never write their own reference meshes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const T = require('../../assets/cats/vendor/three-r128/three.min.js');
const { readGLB, restFingerprint } = require('../../assets/cats/tests/cat-walk-assets.cjs');
const out = path.resolve(__dirname, '../../assets/cats/tests');
const input = process.argv[2];
assert(input, 'Pass the staging directory from cat-walk/build.py');
const baseline = 'kitten-sculpt-v1', cats = {}, meshes = [], coatOverrides = {};
const hidden = new Set(['Anatomical closures • transferred fur', 'Hidden hind shins • approved coat']);

function encode(rows, indices = false) {
  const values = rows.flat(), bytes = Buffer.alloc(values.length * (indices ? 2 : 4));
  values.forEach((v, i) => indices ? bytes.writeUInt16LE(v, 2 * i) : bytes.writeFloatLE(v, 4 * i));
  return bytes.toString('base64');
}

for (const kind of ['orange', 'calico', 'black', 'tabby']) {
  const stage = name => fs.readFileSync(path.join(input, kind + '-walk-' + name + '.glb'));
  const source = stage('kitten'), { gltf, worlds, accessor } = readGLB(source);
  const sculpt = restFingerprint(source), finished = restFingerprint(stage('refined'));
  const surfaces = sculpt.surfaces.filter(s => !hidden.has(s.material));
  assert.equal(surfaces.length, 6);
  for (const surface of surfaces) {
    surface.materialHash = finished.surfaces.find(s => s.material === surface.material).materialHash;
  }
  cats[kind] = { surfaces, images: finished.images };

  const overrides = [];
  gltf.nodes.forEach((node, i) => {
    if (node.mesh === undefined || !worlds[i]) return;
    for (const p of gltf.meshes[node.mesh].primitives) {
      const material = gltf.materials[p.material].name;
      if (hidden.has(material)) continue; // measured against the closed outer volume instead
      const a = p.attributes, normal = new T.Matrix3().getNormalMatrix(worlds[i]);
      assert.equal(gltf.accessors[a.POSITION].componentType, 5126, 'use the unquantized sculpt');
      const positions = accessor(a.POSITION).map(v => new T.Vector3().fromArray(v).applyMatrix4(worlds[i]).toArray());
      const normals = accessor(a.NORMAL).map(v => new T.Vector3().fromArray(v).applyMatrix3(normal).normalize().toArray());
      const indices = accessor(p.indices);
      const ref = { material, count: positions.length, indexCount: indices.length, positions: encode(positions),
        normals: encode(normals), uv: a.TEXCOORD_0 === undefined ? null : encode(accessor(a.TEXCOORD_0)), indices: encode(indices, true) };
      if (kind === 'orange') meshes.push(ref);
      else {
        const shared = meshes.find(m => m.material === material);
        assert(shared, material);
        if (JSON.stringify(ref) !== JSON.stringify(shared)) {
          assert(!material.startsWith('Watercolor fur'), 'the four cats must share one seated silhouette');
          overrides.push(ref);
        }
      }
    }
  });
  if (overrides.length) coatOverrides[kind] = overrides;
}

fs.writeFileSync(path.join(out, 'cat-seated-rest.json'), JSON.stringify({ baseline, cats }, null, 2) + '\n');
fs.writeFileSync(path.join(out, 'cat-seated-surfaces.json.gz'),
  zlib.gzipSync(JSON.stringify({ baseline, meshes, coatOverrides }), { level: 9 }));
