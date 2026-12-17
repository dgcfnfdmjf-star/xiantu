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
  function pulse(t, a, b, c, d) {
    return smooth(a, b, t) * (1 - smooth(c, d, t));
  }
  function sample(t, phase) {
    phase = phase || 0;
    var clock = t + 1.3 * phase;
    var blinkTime = eventTime(t, 4.1, phase, 2), variant = noise(Math.floor(clock / 4.1), phase + 23);
    var blink = variant < .22 ? pulse(blinkTime, 0, .16, .26, .56) : pulse(blinkTime, 0, .056, .088, .216);
    if (variant > .84) blink += pulse(blinkTime, .29, .35, .38, .52);
    var flickTime = eventTime(t, 5.6, phase, 9);
    var flick = pulse(flickTime, 0, .054, .054, .15) - .18 * pulse(flickTime, .12, .17, .17, .26);
    var curiosity = eventTime(t, 8.6, phase, 17);
    var turn = Math.floor(clock / 8.6), hold = 1 + noise(turn, phase + 31);
    var tilt = pulse(curiosity, 0, .48, .48 + hold, 1.06 + hold);
    var left = noise(Math.floor(clock / 5.6), phase + 4) > .5;
    var lean = noise(0, phase + 6), pawSide = lean > .5 ? 1 : -1;
    // Pause on a new point of interest. Each slot starts at the last target.
    var slot = Math.floor(clock / 3.8), look = smooth(0, .64, eventTime(t, 3.8, phase, 15));
    var dir = slot % 2 ? 1 : -1;
    var gaze = dir * ((.11 + .065 * noise(slot, phase)) * look -
      (.11 + .065 * noise(slot - 1, phase)) * (1 - look));
    var swish = pulse(eventTime(t, 5.4, phase, 12), 0, .38, 1.14, 2.3);
    var wave = Math.sin(t * (1.72 + .14 * Math.sin(phase)) + phase);
    return {
      breath: wave - .17 * (1 - wave * wave),
      yaw: gaze + .015 * Math.sin(t * .75 + phase),
      pitch: .042 * Math.sin(.87 * t + phase) - .06 * tilt,
      tilt: (lean - .5) * .16 + tilt * (noise(turn, phase + 19) > .5 ? .15 : -.15),
      earPulse: flick,
      earL: .055 + .12 * lean + (left ? .24 * flick : 0),
      earR: -.04 - .13 * (1 - lean) - (left ? 0 : .25 * flick),
      paw: pawSide * (.015 + .016 * noise(0, phase + 13)),
      tail: (.18 + .82 * swish) * Math.sin(t * 2.2 + phase),
      tailTip: (.22 + .78 * swish) * Math.sin(t * 2.2 + phase - .82) + .18 * flick,
      stretch: pulse(eventTime(t, 13.5, phase, 27), 0, .73, 1.18, 2.08),
      blink: blink
    };
  }

  // Resting tail centreline from the Blender sculpt, also used by the authored
  // Walk weights. Nearest-segment distance makes the field continuous where the
  // fused sitting mesh was split into separate body parts for the walking pose.
  var tail = [
    [.162,.142,-.115], [.230,.112,-.104], [.283,.082,-.025], [.291,.057,.096],
    [.273,.047,.217], [.201,.049,.284], [.131,.057,.280], [.111,.065,.242]
  ];
  function tailWeight(x, y, z, tagged) {
    if (y > .19 || x < .05) return 0;
    var nearest = Infinity, along = 0;
    for (var i = 1; i < tail.length; i++) {
      var a = tail[i - 1], b = tail[i], dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      var u = Math.max(0, Math.min(1, ((x-a[0])*dx + (y-a[1])*dy + (z-a[2])*dz) / (dx*dx+dy*dy+dz*dz)));
      var d = Math.hypot(x-a[0]-u*dx, y-a[1]-u*dy, z-a[2]-u*dz);
      if (d < nearest) { nearest = d; along = (i - 1 + u) / (tail.length - 1); }
    }
    return tagged ? along : along * (1 - smooth(.027, .057, nearest));
  }

  // Shared per template. One attribute supplies both the shader and the existing
  // stage's posed-vertex bounds probe. The paws and pelvis stay below the breath.
  function weights(position, joints, bones) {
    var data = new Float32Array(position.count * 4);
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i), at = i * 4;
      var tailFraction = tailWeight(x, y, z, !!joints);
      var fore = (1 - smooth(.11, .26, y)) * smooth(.062, .135, z)
        * (1 - smooth(.054, .095, Math.abs(Math.abs(x) - .094)));
      data[at] = smooth(.115, .312, y) * (1 - smooth(.305, .485, y));
      data[at + 1] = smooth(.732, .844, y) * smooth(.082, .145, Math.abs(x));
      // Reuse the ear channel for the tail (negative). Only tail bones
      // sweep around the flank, even where a forepaw touches the curl.
      if (joints && bones[joints.getX(i)].name.startsWith('Tail')) {
        // The root is fused to the haunch up to radius .0963. Wag
        // and unwrap only beyond that collar, including on shell layers.
        var free = smooth(.097, .174, Math.hypot(x - .162, z + .115));
        data[at + 1] = -free;
        tailFraction *= free;
      }
      data[at + 2] = Math.sign(x) * fore * (1 - smooth(.08, .6, tailFraction));
      if (joints) {
        var joint = bones[joints.getX(i)].name;
        // The seated bib, arm and haunch share a welded border. Evaluate
        // the same field on every copy, tapering behind the bib and above
        // the shoulder. The wrapped tail and rear toes remain independent.
        var arm = (1 - smooth(.065, .325, y)) * smooth(.002, .064, z);
        if (!/^Front/.test(joint)) {
          arm *= /^(Body|Haunch)/.test(joint) ? smooth(.101, .118, y) : 0;
        }
        data[at + 2] = Math.sign(x) * arm * smooth(0, .022, Math.abs(x));
        if (!/^Tail/.test(joint)) tailFraction = 0;
      }
      data[at + 3] = tailFraction;
    }
    var mask = new T.BufferAttribute(data, 4);
    mask.rest = position;
    return mask;
  }

  // Load the front feet before extending the hips. Reversing the same
  // spatial offset lowers the haunch before the chest. The face keeps
  // the original clock and the entire tail shares the rump's timing.
  function standAt(t, rest, mask, i) {
    var y = rest.getY(i), z = rest.getZ(i);
    var lead = mask.getY(i) < 0 ? -1 : (2*smooth(-.06,.115,z)-1) * (1-smooth(.25,.42,y));
    return t + .52*t*(1-t)*lead;
  }

  var vertexShader = [
    'attribute vec4 catAnatomy;',
    'uniform vec4 catMotion;', // chest expansion, forepaw lead, tail base, tail tip
    'uniform vec2 catEars; uniform mat4 catHead;',
    'uniform vec4 catPaws;',  // left/right arm angle, shared reach, tail lift
    'uniform vec4 catTorso;', // chest drop, lean, hind sway, haunch compression
    'float catStandAt(vec3 p) {',
    '  float lead = catAnatomy.y < 0. ? -1. : (2.*smoothstep(-.06,.115,p.z)-1.) * (1.-smoothstep(.25,.42,p.y));',
    '  return catStand + .52*catStand*(1.-catStand)*lead;',
    '}',
    'float catSwing() { return abs(catAnatomy.z) * (catAnatomy.z < 0. ? catPaws.x : catPaws.y); }',
    'mat2 catBend(float a) { float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }',
    'mat2 catEarTurn(vec3 p) {',
    '  float a = (p.x < 0.0 ? catEars.x : catEars.y) * max(0.,catAnatomy.y);',
    '  float c = cos(a), s = sin(a); return mat2(c,s,-s,c);',
    '}',
    'vec3 catSeatPoint(vec3 p) {',
    '  float neck = smoothstep(.305,.485,p.y), chest = catAnatomy.x * catMotion.x;',
    '  float poseWeight = catStandAt(p);',
    '  vec2 ear = vec2(sign(p.x)*.137,.733);',
    '  p.xy = ear + catEarTurn(p) * (p.xy - ear);',
    '  p += chest * vec3(.06*p.x, .009, .09*p.z-.006);',
    '  float arm = abs(catAnatomy.z), swing = catSwing();',
    '  if (swing > 0.) {',
    '    vec2 elbow = vec2(.174,.115);',
    '    p.yz = elbow + catBend(swing) * (p.yz - elbow);',
    '    p.y += .016 * sin(swing);',
    '  }',
    '  p.z += max(0.,catAnatomy.z*catMotion.y) + arm*catPaws.z;',
    '  float back = (1. - smoothstep(-.09,.12,p.z)) * smoothstep(.035,.17,p.y) * (1.-neck);',
    '  p += vec3(catTorso.z*back, -catTorso.w*back - catTorso.x*catAnatomy.x, catTorso.y*catAnatomy.x);',
    // The three tail joints turn almost 180 degrees about the same axis.
    // A linear blend collapses their cross sections into the haunch at
    // halfway. Add the missing 90-degree rotation term about the socket.
    // Mixing with Walk supplies the other factor in 4 * t * (1 - t).
    '  float arc = 4.05 * poseWeight * max(0.,-catAnatomy.y);',
    '  p += arc * cross(vec3(-.61,.78,.14),p-vec3(.162,.142,-.115));',
    '  float f = catAnatomy.w;',
    // Keep the unwrapping tip below the face until the base has turned.
    '  p.y -= .104 * arc * f;',
    '  p.x += f * mix(catMotion.z,catMotion.w,f);',
    '  p.y += f*f * (.009+.22*catMotion.w) + smoothstep(.06,.79,f)*catPaws.w;',
    '  return mix(p,(catHead*vec4(p,1.0)).xyz,neck);',
    '}',
    'vec3 catSeatNormal(vec3 p, vec3 n) {',
    '  float neck = smoothstep(.305,.485,p.y), chest = catAnatomy.x * catMotion.x;',
    '  n.xy = catEarTurn(p) * n.xy;',
    '  if (catSwing() > 0.) n.yz = catBend(catSwing()) * n.yz;',
    '  n += 4.05 * catStandAt(p) * max(0.,-catAnatomy.y) * cross(vec3(-.61,.78,.14),n);',
    '  n.xz /= 1.0 + vec2(.06,.09) * chest;',
    '  return normalize(mix(n,mat3(catHead)*n,neck));',
    '}'
  ].join('\n');

  // CPU counterpart to catSeatPoint for measuring bounds of the surface drawn
  // by the GPU. Only called by existing on-demand cutscene inspection.
  var point = null;
  function seatPoint(pose, p, mask, i) {
    var motion = pose.uMotion.value, ears = pose.uEars.value;
    var poseWeight = pose.stand ? standAt(pose.stand.value, mask.rest, mask, i) : 0;
    var chest = mask.getX(i) * motion.x, neck = smooth(.305,.485,p.y);
    var pivot = Math.sign(p.x) * .137, angle = (p.x < 0 ? ears.x : ears.y) * Math.max(0, mask.getY(i));
    var c = Math.cos(angle), s = Math.sin(angle), x = p.x - pivot, y = p.y - .733;
    p.x = pivot + c*x - s*y; p.y = .733 + s*x + c*y;
    p.x += chest * .06 * p.x;
    p.y += chest * .009;
    p.z += chest * (.09*p.z-.006);
    var paws = pose.uPaws && pose.uPaws.value, torso = pose.uTorso && pose.uTorso.value;
    if (paws) {
      var arm = Math.abs(mask.getZ(i)), swing = arm * (mask.getZ(i) < 0 ? paws.x : paws.y);
      if (swing > 0) {
        var sy = p.y - .174, sz = p.z - .115, sn = Math.sin(swing), cs = Math.cos(swing);
        p.y = .174 + cs*sy + sn*(sz + .016);
        p.z = .115 - sn*sy + cs*sz;
      }
      p.z += arm * paws.z + Math.max(0, mask.getZ(i)*motion.y);
      var back = (1 - smooth(-.09,.12,p.z)) * smooth(.035,.17,p.y) * (1-neck);
      p.x += torso.z*back; p.y -= torso.w*back + torso.x*mask.getX(i); p.z += torso.y*mask.getX(i);
    } else p.z += Math.max(0, mask.getZ(i)*motion.y);
    var arc = 4.05 * poseWeight * Math.max(0, -mask.getY(i));
    if (arc) {
      var dx = p.x - .162, dy = p.y - .142, dz = p.z + .115;
      p.x += arc * (.78*dz - .14*dy);
      p.y += arc * (.14*dx + .61*dz);
      p.z -= arc * (.61*dy + .78*dx);
    }
    var f = mask.getW(i);
    p.y -= .104 * arc * f;
    p.x += f * (motion.z + (motion.w-motion.z)*f);
    p.y += f*f * (.009+.22*motion.w) + smooth(.06,.79,f)*(paws ? paws.w : 0);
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
    var g = mood || {}, hug = g.hug || 0, coil = g.coil || 0, stretch = g.stretch || 0;
    var reach = g.reach || 0, wiggle = g.wiggle || 0, lift = g.lift || 0;
    var load = g.load || 0, sit = g.sit || 0;
    var drop = .06*coil + .038*stretch + .028*load + .023*sit - .024*lift;
    var lean = .044*coil + .049*stretch + .043*load + .032*lift;
    var pitch = motion.pitch * gazeStrength + (.22*curl + .10*coil - .07*hug - .1*stretch + .075*load + (g.pitch || 0)) * motionStrength;
    var headYaw = motion.yaw * gazeStrength + (sideSign*.14*curl + (g.yaw || 0)) * motionStrength;
    var headTilt = motion.tilt * gazeStrength + (sideSign*(.08*curl + .115*hug) + (g.roll || 0)) * motionStrength;
    pose.head.position.y -= (drop + .012*coil) * motionStrength;
    pose.head.position.z += lean * motionStrength;
    pose.head.quaternion.multiply(turn(pitch, headYaw, headTilt));
    pose.body.scale.x *= 1 + .06*breath;
    pose.body.scale.z *= 1 + .09*breath;
    var paw = motion.paw, side = paw > 0 ? 'R' : 'L';
    pose.bones['FrontPaw' + side].position.z += Math.abs(paw);
    pose.bones['FrontLower' + side].position.z += Math.abs(paw)*.4;
    var perk = (.11 * play - .09* hug + .08*load) * motionStrength;
    pose.uEars.value.set(motion.earL * motionStrength - perk, motion.earR * motionStrength + perk);
    if (pose.uPaws) {
      pose.uPaws.value.set(g.left || 0, g.right || 0, reach + .043*stretch,
        .073*play + .048*stretch + .064*lift + .044*hug).multiplyScalar(motionStrength);
      pose.uTorso.value.set(drop, lean, .048*wiggle, .043*sit).multiplyScalar(motionStrength);
    }
    pose.uMotion.value.set(breath, paw, .011 * motion.tail * motionStrength,
      (.039 * motion.tailTip + .026*wiggle) * motionStrength);
    window.GardenCatSurface.captureSeat(pose);
  }

  // Flat glTF bones are siblings. Rotate about the Walk's planted rump and carry
  // the tip about the middle joint before applying its own delayed bend.
  function gait(pose, cycle, strength, gesture) {
    if (strength === undefined) strength = 1;
    var g = gesture || {}, yaw = g.yaw || 0, bank = g.bank || 0, rush = g.rush || 0;
    var phase = cycle*TAU, bob = Math.sin(2 * phase);
    var rotation = turn((.033 + .009*rush)*bob*strength, .012*Math.cos(phase)*strength,
      (.032*Math.sin(phase) - .018*bank)*strength);
    var body = pose.body;
    rump.set(0, -.135, -.113).multiply(body.scale).applyQuaternion(body.quaternion);
    body.position.add(rump);
    body.position.sub(rump.applyQuaternion(rotation));
    body.quaternion.premultiply(rotation);
    // The authored head already counters the spine. Follow the step a beat
    // late and let the chin lead into a bend, without moving the contact bones.
    pose.head.position.y -= .0025 * Math.sin(2*phase - .85) * strength;
    pose.head.quaternion.premultiply(turn(
      (.027*Math.sin(2*phase - 1.1) + (g.pitch || 0))*strength,
      (.042*Math.sin(phase - .5) + yaw)*strength, (-.024*Math.sin(phase + .3) - .055*bank)*strength));
    var mid = pose.tailMid, tip = pose.tailTip;
    if (!mid || !tip) return; // previous coats had only TailRoot
    rotation = turn(.04 * Math.sin(phase-.7) * strength, .14 * Math.sin(phase-.8) * strength, .10 * Math.sin(phase-.6) * strength);
    tip.position.sub(mid.position).applyQuaternion(rotation).add(mid.position);
    mid.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(turn(.055 * Math.sin(phase-1.4) * strength, .22 * Math.sin(phase-1.65) * strength, .12 * Math.sin(phase-1.2) * strength));
    // Carry the curve slightly higher at the rump so the tip sweeps inside the
    // authored walk radius. The three flat sibling joints rotate together.
    var tuck = pose.owner.catRoute && pose.owner.catRoute.tuck || 0;
    rotation = turn((.47 + .065*Math.sin(2*phase-.8) + .09*rush)*strength + (.43 + .47*(1-strength))*tuck, .21*bank*strength, 0);
    var base = pose.tailRoot;
    mid.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    tip.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    base.quaternion.premultiply(rotation);
    mid.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(rotation);
  }

  window.GardenCatPose = {
    sample: sample, pulse: pulse, smooth: smooth, weights: weights, standAt: standAt, vertexShader: vertexShader, seatPoint: seatPoint, seat: seat, gait: gait,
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
