/* Display poses for the four authored coats. Rest coordinates are in glTF metres,
 * +Y up, +Z forward. Every idle gesture can be sampled at any timeline second. */
(function (window) {
  'use strict';
  var TAU = 2 * Math.PI, T = window.THREE;

  function smooth(lo, hi, x) {
    var u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return u * u * (3 - 2 * u);
  }

  // One event at a jittered offset inside each slot. Seeking backwards produces
  // the same ears/eyelids and consumes none of the game's random numbers.
  function noise(slot, salt) {
    var n = Math.sin(slot * 46.37 + salt * 17.61) * 43758.5453;
    return n - Math.floor(n);
  }
  function eventTime(t, period, phase, salt) {
    var time = t + 1.3 * phase, slot = Math.floor(time / period);
    return time - period * (slot + .08 + .46 * noise(slot, phase + salt));
  }
  function sample(t, phase) {
    var blinkTime = eventTime(t, 4.1, phase, 2), flickTime = eventTime(t, 3.5, phase, 9);
    var flick = flickTime > 0 && flickTime < .27 ? Math.sin(Math.PI * flickTime / .27) : 0;
    var curiosity = eventTime(t, 8.6, phase, 17);
    var turn = Math.floor((t + 1.3 * phase) / 8.6), hold = 1 + noise(turn, phase + 31);
    var tilt = smooth(0, .48, curiosity) * (1 - smooth(.48 + hold, 1.06 + hold, curiosity));
    var left = noise(Math.floor((t + 1.3 * phase) / 3.5), phase + 4) > .5;
    var lean = noise(0, phase + 6), pawSide = lean > .5 ? 1 : -1;
    return {
      breath: Math.sin(t * (1.48 + .14 * Math.sin(phase)) + phase),
      yaw: .15 * Math.sin(t * (.49 + .04 * Math.sin(phase)) + phase),
      tilt: (lean - .5) * .16 + tilt * (noise(turn, phase + 19) > .5 ? .15 : -.15),
      earPulse: flick,
      earL: .055 + .12 * lean + (left ? .24 * flick : 0),
      earR: -.04 - .13 * (1 - lean) - (left ? 0 : .25 * flick),
      paw: pawSide * (.015 + .016 * noise(0, phase + 13)),
      tail: Math.sin(t * 1.13 + phase),
      tailTip: Math.sin(t * 1.13 + phase - .82),
      blink: blinkTime > 0 && blinkTime < .19 ? Math.sin(Math.PI * blinkTime / .19) : 0
    };
  }

  // Resting tail centreline from the Blender sculpt, also used by the authored
  // Walk weights. Nearest-segment distance makes the field continuous where the
  // fused sitting mesh was split into separate body parts for the walking pose.
  var tail = [
    [.162,.142,-.115], [.230,.112,-.104], [.283,.082,-.025], [.291,.057,.096],
    [.273,.047,.217], [.201,.049,.284], [.131,.057,.280], [.111,.065,.242]
  ];
  function tailWeight(x, y, z) {
    if (y > .19 || x < .05) return 0;
    var nearest = Infinity, along = 0;
    for (var i = 1; i < tail.length; i++) {
      var a = tail[i - 1], b = tail[i], dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      var u = Math.max(0, Math.min(1, ((x-a[0])*dx + (y-a[1])*dy + (z-a[2])*dz) / (dx*dx+dy*dy+dz*dz)));
      var d = Math.hypot(x-a[0]-u*dx, y-a[1]-u*dy, z-a[2]-u*dz);
      if (d < nearest) { nearest = d; along = (i - 1 + u) / (tail.length - 1); }
    }
    return along * (1 - smooth(.027, .057, nearest));
  }

  // Shared per template. One attribute supplies both the shader and the existing
  // stage's posed-vertex bounds probe. The paws and pelvis stay below the breath.
  function weights(position, joints, bones) {
    var data = new Float32Array(position.count * 4);
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i), at = i * 4;
      var tailFraction = tailWeight(x, y, z);
      var fore = (1 - smooth(.11, .26, y)) * smooth(.062, .135, z)
        * (1 - smooth(.054, .095, Math.abs(Math.abs(x) - .094)));
      data[at] = smooth(.16, .29, y) * (1 - smooth(.36, .47, y));
      data[at + 1] = smooth(.732, .844, y) * smooth(.082, .145, Math.abs(x));
      // Reuse the ear channel for the tail (negative). Only tail bones
      // sweep around the flank, even where a forepaw touches the curl.
      if (joints && bones[joints.getX(i)].name.startsWith('Tail')) {
        data[at + 1] = -smooth(.035, .130, Math.hypot(x - .162, z + .115));
      }
      data[at + 2] = Math.sign(x) * fore * (1 - smooth(.08, .6, tailFraction));
      data[at + 3] = tailFraction;
    }
    return new T.BufferAttribute(data, 4);
  }

  var vertexShader = [
    'attribute vec4 catAnatomy;',
    'uniform vec4 catMotion;', // chest expansion, forepaw lead, tail base, tail tip
    'uniform vec2 catEars; uniform mat4 catHead;',
    'mat2 catEarTurn(vec3 p) {',
    '  float a = (p.x < 0.0 ? catEars.x : catEars.y) * max(0.,catAnatomy.y);',
    '  float c = cos(a), s = sin(a); return mat2(c,s,-s,c);',
    '}',
    'vec3 catSeatPoint(vec3 p) {',
    '  float neck = smoothstep(.36,.47,p.y), chest = catAnatomy.x * catMotion.x;',
    '  vec2 ear = vec2(sign(p.x)*.137,.733);',
    '  p.xy = ear + catEarTurn(p) * (p.xy - ear);',
    '  p += chest * vec3(.06*p.x, .009, .09*p.z-.006);',
    '  p.z += max(0.0, catAnatomy.z*catMotion.y);',
    // The three tail joints turn almost 180 degrees about the same axis.
    // A linear blend collapses their cross sections into the haunch at
    // halfway. Add the missing 90-degree rotation term about the socket.
    // Mixing with Walk supplies the other factor in 4 * t * (1 - t).
    '  float arc = 4. * catStand * max(0.,-catAnatomy.y);',
    '  p += arc * cross(vec3(-.61,.78,.14),p-vec3(.162,.142,-.115));',
    '  float f = catAnatomy.w;',
    '  p.x += f * mix(catMotion.z,catMotion.w,f);',
    '  p.y += f*f * (.009+.22*catMotion.w);',
    '  return mix(p,(catHead*vec4(p,1.0)).xyz,neck);',
    '}',
    'vec3 catSeatNormal(vec3 p, vec3 n) {',
    '  float neck = smoothstep(.36,.47,p.y), chest = catAnatomy.x * catMotion.x;',
    '  n.xy = catEarTurn(p) * n.xy;',
    '  n += 4. * catStand * max(0.,-catAnatomy.y) * cross(vec3(-.61,.78,.14),n);',
    '  n.xz /= 1.0 + vec2(.06,.09) * chest;',
    '  return normalize(mix(n,mat3(catHead)*n,neck));',
    '}'
  ].join('\n');

  // CPU counterpart to catSeatPoint for measuring bounds of the surface drawn
  // by the GPU. Only called by existing on-demand cutscene inspection.
  var point = null;
  function seatPoint(pose, p, mask, i) {
    var motion = pose.uMotion.value, ears = pose.uEars.value;
    var chest = mask.getX(i) * motion.x, neck = smooth(.36,.47,p.y);
    var pivot = Math.sign(p.x) * .137, angle = (p.x < 0 ? ears.x : ears.y) * Math.max(0, mask.getY(i));
    var c = Math.cos(angle), s = Math.sin(angle), x = p.x - pivot, y = p.y - .733;
    p.x = pivot + c*x - s*y; p.y = .733 + s*x + c*y;
    p.x += chest * .06 * p.x;
    p.y += chest * .009;
    p.z += chest * (.09*p.z-.006) + Math.max(0, mask.getZ(i)*motion.y);
    var arc = 4 * (pose.stand ? pose.stand.value : 0) * Math.max(0, -mask.getY(i));
    if (arc) {
      var dx = p.x - .162, dy = p.y - .142, dz = p.z + .115;
      p.x += arc * (.78*dz - .14*dy);
      p.y += arc * (.14*dx + .61*dz);
      p.z -= arc * (.61*dy + .78*dx);
    }
    var f = mask.getW(i);
    p.x += f * (motion.z + (motion.w-motion.z)*f);
    p.y += f*f * (.009+.22*motion.w);
    if (neck) {
      if (!point) point = new T.Vector3();
      p.lerp(point.copy(p).applyMatrix4(pose.uHeadMatrix.value), neck);
    }
    return p;
  }

  var q, euler, rump;
  function turn(x, y, z) {
    if (!q) { q = new T.Quaternion(); euler = new T.Euler(); rump = new T.Vector3(); }
    return q.setFromEuler(euler.set(x, y, z, 'YXZ'));
  }

  // Called on the seated endpoint from rest (after any directed stage action).
  function seat(pose, motion, gazeStrength, motionStrength, mood) {
    if (gazeStrength === undefined) gazeStrength = 1;
    if (motionStrength === undefined) motionStrength = 1;
    var breath = motion.breath * motionStrength;
    var play = mood && mood.play > 0 ? mood.play : 0;
    var curl = mood && mood.curl > 0 ? mood.curl : 0;
    var sideSign = motion.paw >= 0 ? 1 : -1;
    var pitch = (.14 * play + .22 * curl) * motionStrength;
    var headYaw = motion.yaw * gazeStrength + sideSign * .14 * curl * motionStrength;
    var headTilt = motion.tilt * gazeStrength + (sideSign * .08 * curl + .05 * play * Math.sin((mood ? mood.t : 0) * 3.2)) * motionStrength;
    pose.head.quaternion.multiply(turn(pitch, headYaw, headTilt));
    pose.body.scale.x *= 1 + .06*breath;
    pose.body.scale.z *= 1 + .09*breath;
    var paw = play > 0 ? sideSign * (.016 + .024 * Math.max(0, Math.sin((mood.t || 0) * 6.5 + (mood.phase || 0)))) * play + motion.paw * (1 - play) : motion.paw;
    var side = paw > 0 ? 'R' : 'L';
    pose.bones['FrontPaw' + side].position.z += Math.abs(paw);
    pose.bones['FrontLower' + side].position.z += Math.abs(paw)*.4;
    var earPerk = .06 * play * motionStrength;
    pose.uEars.value.set(motion.earL * motionStrength - earPerk, motion.earR * motionStrength + earPerk);
    var tailBase = play > 0 ? motion.tail * (1 - play) + Math.sin((mood.t || 0) * 4.2 + (mood.phase || 0)) * play * 1.4 : motion.tail;
    var tailTip = play > 0 ? motion.tailTip * (1 - play) + Math.sin((mood.t || 0) * 4.2 + (mood.phase || 0) - .7) * play * 1.4 : motion.tailTip;
    pose.uMotion.value.set(breath, paw, .011 * tailBase * motionStrength, .039 * tailTip * motionStrength);
    window.GardenCatSurface.captureSeat(pose);
  }

  // Flat glTF bones are siblings. Rotate about the Walk's planted rump and carry
  // the tip about the middle joint before applying its own delayed bend.
  function gait(pose, cycle, strength) {
    if (strength === undefined) strength = 1;
    var phase = cycle*TAU, bob = Math.sin(2 * phase);
    var rotation = turn(.033 * bob * strength, 0, .015 * Math.sin(phase) * strength);
    var body = pose.body;
    rump.set(0, -.135, -.113).multiply(body.scale).applyQuaternion(body.quaternion);
    body.position.add(rump);
    body.position.sub(rump.applyQuaternion(rotation));
    body.quaternion.premultiply(rotation);
    pose.head.position.y += .005 * bob * strength;
    var mid = pose.tailMid, tip = pose.tailTip;
    if (!mid || !tip) return; // previous coats had only TailRoot
    rotation = turn(.04 * Math.sin(phase-.7) * strength, .14 * Math.sin(phase-.8) * strength, .10 * Math.sin(phase-.6) * strength);
    tip.position.sub(mid.position).applyQuaternion(rotation).add(mid.position);
    mid.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(turn(.055 * Math.sin(phase-1.4) * strength, .22 * Math.sin(phase-1.65) * strength, .12 * Math.sin(phase-1.2) * strength));
    // Carry the curve slightly higher at the rump so the tip sweeps inside the
    // authored walk radius. The three flat sibling joints rotate together.
    rotation = turn(.12 * strength, 0, 0);
    var base = pose.tailRoot;
    mid.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    tip.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    base.quaternion.premultiply(rotation);
    mid.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(rotation);
  }

  window.GardenCatPose = {
    sample: sample, weights: weights, vertexShader: vertexShader, seatPoint: seatPoint, seat: seat, gait: gait,
    create: function (owner) {
      if (owner.catPose) return owner.catPose;
      var pose = window.GardenCatSurface.create(owner);
      if (pose) { pose.owner = owner; owner.catPose = pose; }
      return pose;
    },
    blend: function (pose, amount) { window.GardenCatSurface.blend(pose, amount); },
    blink: function (pose, lid) { window.GardenCatSurface.blink(pose, lid); },
    dispose: function (pose) {
      if (!pose || !pose.owner) return;
      window.GardenCatSurface.dispose(pose);
      pose.owner.catPose = null;
      pose.owner = null;
    }
  };
})(window);
