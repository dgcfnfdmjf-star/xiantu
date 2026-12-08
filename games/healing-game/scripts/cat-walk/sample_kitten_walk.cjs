'use strict';
// Sample the shipped glTF joints, including the island's spine and tail motion,
// for the offline skin bake. All four coats carry this same Walk clip.
const fs = require('node:fs');
const T = require('../../assets/cats/vendor/three-r128/three.min.js');
const { ready } = require('../../assets/cats/tests/decode-cat-glb.cjs');
const { readGLB } = require('../../assets/cats/tests/cat-walk-assets.cjs');
global.window = { THREE: T };
require('../../src/cat-pose.js');

ready.then(() => {
  const { gltf, accessor } = readGLB(fs.readFileSync(process.argv[2]));
  const clip = gltf.animations.find(a => a.name === 'Walk');
  const bones = {}, inverse = {};
  for (const id of gltf.skins[0].joints) {
    const src = gltf.nodes[id], name = src.name.replace(/\./g, ''), bone = new T.Bone();
    bone.position.fromArray(src.translation);
    bone.updateMatrix();
    bones[name] = bone;
    inverse[name] = bone.matrix.clone().invert();
  }
  const tracks = clip.channels.filter(ch => ch.target.path !== 'weights').map(ch => {
    const name = gltf.nodes[ch.target.node].name.replace(/\./g, '');
    const property = { translation: 'position', rotation: 'quaternion', scale: 'scale' }[ch.target.path];
    const sampler = clip.samplers[ch.sampler];
    const Track = property === 'quaternion' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    const times = accessor(sampler.input).flat();
    const track = new Track(name, times, accessor(sampler.output).flat());
    return { target: bones[name][property], sample: track.createInterpolant(), duration: times.at(-1) };
  });
  const pose = { body: bones.Body, head: bones.Head, tailRoot: bones.TailRoot, tailMid: bones.TailMid, tailTip: bones.TailTip };
  const frames = [];
  const duration = Math.max(...tracks.map(track => track.duration));
  for (let i = 0; i < 52; i++) {
    const phase = i / 52;
    for (const track of tracks) track.target.fromArray(track.sample.evaluate(phase * duration));
    window.GardenCatPose.gait(pose, phase, 1);
    const frame = {};
    for (const [name, bone] of Object.entries(bones)) {
      bone.updateMatrix();
      frame[name] = bone.matrix.clone().multiply(inverse[name]).transpose().toArray();
    }
    frames.push(frame);
  }
  process.stdout.write(JSON.stringify(frames));
}).catch(error => { console.error(error); process.exitCode = 1; });
