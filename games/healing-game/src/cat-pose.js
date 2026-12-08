/* Display poses for the shared kitten rigs. Rest coordinates are in glTF metres,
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
    [.155,.137,-.113], [.225,.100,-.105], [.278,.065,-.028], [.292,.044,.092],
    [.270,.036,.213], [.200,.037,.276], [.132,.044,.273], [.111,.056,.239]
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
  function weights(position) {
    var data = new Float32Array(position.count * 4);
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i), at = i * 4;
      var tailFraction = tailWeight(x, y, z);
      var fore = (1 - smooth(.12, .32, y)) * smooth(.054, .120, z)
        * (1 - smooth(.044, .085, Math.abs(Math.abs(x) - .077)));
      data[at] = smooth(.21, .395, y) * (1 - smooth(.52, .625, y));
      data[at + 1] = smooth(.754, .841, y) * smooth(.036, .083, Math.abs(x));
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
    '  float a = (p.x < 0.0 ? catEars.x : catEars.y) * catAnatomy.y;',
    '  float c = cos(a), s = sin(a); return mat2(c,s,-s,c);',
    '}',
    'vec3 catSeatPoint(vec3 p) {',
    '  float neck = smoothstep(.49,.612,p.y), chest = catAnatomy.x * catMotion.x;',
    '  vec2 ear = vec2(sign(p.x)*.094,.747);',
    '  p.xy = ear + catEarTurn(p) * (p.xy - ear);',
    '  p += chest * vec3(.06*p.x, .009, .09*p.z-.006);',
    '  p.z += max(0.0, catAnatomy.z*catMotion.y);',
    '  float f = catAnatomy.w;',
    '  p.x += f * mix(catMotion.z,catMotion.w,f);',
    '  p.y += f*f * (.009+.22*catMotion.w);',
    '#ifdef KITTEN_LIMBS',
    '  p.z += catKitten.w * smoothstep(.085,.32,p.y) * (1.-neck) * (1.-dot(abs(catLimb.xyz),vec3(1.)));',
    '#endif',
    '  return mix(p,(catHead*vec4(p,1.0)).xyz,neck);',
    '}',
    'vec3 catSeatNormal(vec3 p, vec3 n) {',
    '  float neck = smoothstep(.49,.612,p.y), chest = catAnatomy.x * catMotion.x;',
    '  n.xy = catEarTurn(p) * n.xy;',
    '  n.xz /= 1.0 + vec2(.06,.09) * chest;',
    '  return normalize(mix(n,mat3(catHead)*n,neck));',
    '}'
  ].join('\n');

  // CPU counterpart to catSeatPoint for measuring bounds of the surface drawn
  // by the GPU. Only called by existing on-demand cutscene inspection.
  var point = null;
  function seatPoint(pose, p, mask, i, armWeight) {
    var motion = pose.uMotion.value, ears = pose.uEars.value;
    var chest = mask.getX(i) * motion.x, neck = smooth(.49,.612,p.y);
    var pivot = Math.sign(p.x) * .094, angle = (p.x < 0 ? ears.x : ears.y) * mask.getY(i);
    var c = Math.cos(angle), s = Math.sin(angle), x = p.x - pivot, y = p.y - .747;
    p.x = pivot + c*x - s*y; p.y = .747 + s*x + c*y;
    p.x += chest * .06 * p.x;
    p.y += chest * .009;
    p.z += chest * (.09*p.z-.006) + Math.max(0, mask.getZ(i)*motion.y);
    var f = mask.getW(i);
    p.x += f * (motion.z + (motion.w-motion.z)*f);
    p.y += f*f * (.009+.22*motion.w);
    if (pose.kitten) p.z += pose.shape.value.w * smooth(.085,.32,p.y) * (1-neck) * (1-(armWeight || 0));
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
  function seat(pose, motion, gazeStrength, motionStrength) {
    if (gazeStrength === undefined) gazeStrength = 1;
    if (motionStrength === undefined) motionStrength = 1;
    var breath = motion.breath * motionStrength;
    pose.head.quaternion.multiply(turn(0, motion.yaw*gazeStrength, motion.tilt*gazeStrength));
    pose.body.scale.x *= 1 + .06*breath;
    pose.body.scale.z *= 1 + .09*breath;
    var side = motion.paw > 0 ? 'R' : 'L';
    pose.bones['FrontPaw' + side].position.z += Math.abs(motion.paw);
    pose.bones['FrontLower' + side].position.z += Math.abs(motion.paw)*.4;
    pose.uEars.value.set(motion.earL * motionStrength, motion.earR * motionStrength);
    pose.uMotion.value.set(breath, motion.paw, .011 * motion.tail * motionStrength, .039 * motion.tailTip * motionStrength);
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

  function makeArm(pose, side) {
    var bones = ['FrontUpper', 'FrontLower', 'FrontPaw'].map(function (name) {
      var bone = pose.bones[name + side];
      return { bone: bone, rest: bone.position.clone(), inverse: bone.quaternion.clone().invert() };
    });
    var upper = bones[1].rest.clone().sub(bones[0].rest), lower = bones[2].rest.clone().sub(bones[1].rest);
    return { joints: bones, upper: upper, lower: lower, a: upper.length(), b: lower.length(),
      sign: side === 'L' ? -1 : 1, advance: 0, lastAdvance: 0, lastSwat: new T.Vector4(), lastWeight: 0 };
  }
  var angles, elbowQ;

  // The exported shoulder, elbow and paw are siblings. Carry each distal pivot
  // around its parent, just as the directed film poses do.
  function bendArm(arm, wrist) {
    var upper = arm.joints[0], lower = arm.joints[1], paw = arm.joints[2];
    var shoulder = turn(angles.x, angles.z, angles.w);
    upper.bone.quaternion.premultiply(shoulder);
    upper.bone.position.z += arm.advance;
    lower.bone.position.copy(arm.upper).applyQuaternion(shoulder).add(upper.bone.position);
    elbowQ.copy(shoulder).multiply(turn(angles.y, 0, 0));
    lower.bone.quaternion.premultiply(elbowQ);
    paw.bone.position.copy(arm.lower).applyQuaternion(elbowQ).add(lower.bone.position);
    // The GLB stores the paw bone at pad height. Rotate about the wrist 5 cm
    // above it, carrying the pad centre around the hinge.
    rump.set(0,.050,-.009).applyQuaternion(elbowQ);
    paw.bone.position.add(rump);
    paw.bone.quaternion.premultiply(elbowQ.multiply(turn(wrist,0,0)));
    paw.bone.position.sub(rump.set(0,.050,-.009).applyQuaternion(elbowQ));
  }

  // Aim the contact pose at the near surface of the ball. The negative
  // elbow solution folds behind the chest. Clamp unreachable tosses at reach.
  function swat(arm, k, u, strength) {
    var wind = smooth(0,.23,u) * (1-smooth(.29,.58,u));
    var tap = smooth(.23,.58,u) * (1-smooth(.64,.99,u));
    var shoulder = arm.joints[0].rest, dx = -shoulder.x, dz = .34, dy = -.22;
    if (k.yarn) {
      var scale = k.catWalkScale * k.size, x = k.yarn.position.x-k.x, z = k.yarn.position.z-k.z;
      var sin = Math.sin(k.yaw), cos = Math.cos(k.yaw);
      dx = (x*cos-z*sin)/scale - shoulder.x;
      dz = Math.max(.07, (x*sin+z*cos-.10)/scale - shoulder.z);
      dy = (k.yarn.position.y - k.root.position.y + .033)/scale - shoulder.y;
    }
    // The shoulder blade slides forward under the fur on a long reach.
    // Move the shoulder and chest together while the other sole stays planted.
    arm.advance = T.MathUtils.clamp(Math.hypot(dx,dy,dz)-arm.a-arm.b+.015,0,.075)*tap*strength;
    dz -= arm.advance;
    var ahead = Math.hypot(dx, dz), d = T.MathUtils.clamp(Math.hypot(ahead,dy), .10, arm.a+arm.b-.002);
    var upper = Math.atan2(ahead,-dy) - Math.acos(T.MathUtils.clamp((arm.a*arm.a+d*d-arm.b*arm.b)/(2*arm.a*d),-1,1));
    var bend = Math.acos(T.MathUtils.clamp((d*d-arm.a*arm.a-arm.b*arm.b)/(2*arm.a*arm.b),-1,1));
    var a = Math.atan2(arm.upper.z,-arm.upper.y), b = Math.atan2(arm.lower.z,-arm.lower.y);
    angles.set(-.07*wind + (a-upper)*tap, -.95*wind + (b-a-bend)*tap,
      T.MathUtils.clamp(Math.atan2(dx,dz),-.75,.75)*tap, arm.sign*.12*wind).multiplyScalar(strength);
    return Math.max(wind, tap, smooth(0,.14,u)*(1-smooth(.80,1,u)));
  }

  function gesture(pose, k, motion, strength, stand) {
    if (!angles) { angles = new T.Vector4(); elbowQ = new T.Quaternion(); }
    var hug = k.state === 'hug', play = k.state === 'play', h = k.hugT || 0;
    var lift = hug ? smooth(.095,.35,h) * (1-smooth(.67,.94,h)) : 0;
    var wrap = hug ? smooth(.32,.55,h) * (1-smooth(.69,.94,h)) : 0;
    var carry = hug ? 1-smooth(0,.15,h) : 0;
    var air = k.state === 'hop' ? k.hopT/k.hopDur : 0;
    var tuck = smooth(.10,.40,air)*(1-smooth(.54,.89,air));
    var beat = (k.playT || 0)/.60 + (k.phase > Math.PI ? 1 : 0);
    var head = pose.head, shape = pose.shape.value, strongest = 0;
    shape.w = 0;
    for (var i = 0; i < 2; i++) {
      var arm = pose.arms[i], weight = 0, wrist = 0;
      angles.set(0,0,0,0); arm.advance = 0;
      if (play) {
        var u = (beat+i)%2;
        if (u < 1) weight = swat(arm,k,u,strength);
        wrist = .45 * weight * strength;
        arm.lastSwat.copy(angles); arm.lastWeight = weight; arm.lastAdvance = arm.advance;
      } else if (hug) {
        weight = smooth(.035,.16,h)*(1-smooth(.78,.98,h));
        angles.set(-1.00*lift, -.90*lift-.55*wrap, arm.sign*(.22*lift-.54*wrap), arm.sign*.31*lift).multiplyScalar(strength);
        if (arm.lastWeight) angles.lerp(arm.lastSwat,carry);
        arm.advance = arm.lastAdvance*carry;
        weight += (arm.lastWeight-weight)*carry;
        wrist = (.23*lift-.28*wrap+.45*carry*arm.lastWeight)*strength;
      } else {
        arm.lastWeight = 0; arm.lastAdvance = 0;
        if (tuck) {
          weight = tuck;
          angles.set(.24,-.88,0,arm.sign*.07).multiplyScalar(tuck*strength);
          wrist = .35*tuck*strength;
        }
      }
      shape.setComponent(i,weight);
      shape.w = Math.max(shape.w,arm.advance);
      strongest = Math.max(strongest,weight);
      if (!weight) continue;
      bendArm(arm,wrist);
      arm.joints.forEach(function (j,n) {
        var real=pose.armRotation.value[i*3+n], dual=pose.armTranslation.value[i*3+n];
        real.copy(j.bone.quaternion).multiply(j.inverse);
        var sign=n ? real.dot(pose.armRotation.value[i*3+n-1]) : real.w;
        if (sign<0) real.set(-real.x,-real.y,-real.z,-real.w);
        rump.copy(j.rest).applyQuaternion(real).negate().add(j.bone.position).multiplyScalar(.5);
        dual.set(rump.x,rump.y,rump.z,0).multiply(real);
      });
    }
    if (!strongest) return;
    var lean = play ? .15*strongest : -.16*lift;
    head.quaternion.premultiply(turn(lean*strength,0,(shape.y-shape.x)*.065*strength));
    head.position.z += (play ? .014*strongest : -.012*wrap)*strength + shape.w;
    if (hug) {
      motion.blink = Math.max(motion.blink, .93*smooth(.2,.46,h)*(1-smooth(.67,.92,h)));
      pose.uMotion.value.z += .018*Math.sin(h*15)*lift*strength;
      pose.uMotion.value.w += .052*Math.sin(h*15-.8)*lift*strength;
    }
    window.GardenCatSurface.captureSeat(pose);
  }

  function kittenWalk(pose, stand) {
    if (stand === 1) return;
    // Uncurl around the rump. A linear crossfade between the forward curled
    // tail and the rearward Walk used to collapse it inside the haunch.
    var chain = pose.tailChain;
    for (var j = 0; j < chain.length; j++) {
      var link = chain[j], bone = link.bone;
      link.walkP.copy(bone.position); link.walkQ.copy(bone.quaternion);
      if (j === 0) {
        bone.position.lerp(link.restP,1-stand);
        bone.quaternion.copy(link.restQ).slerp(link.walkQ,stand);
      }
      else {
        var parent = chain[j-1];
        q.copy(parent.walkQ).invert();
        rump.copy(link.walkP).sub(parent.walkP).applyQuaternion(q);
        bone.position.copy(link.localOffset).lerp(rump,stand).applyQuaternion(parent.bone.quaternion).add(parent.bone.position);
        // Both absolute rotations approach a half-turn as the tail uncurls.
        // Interpolate their small relative bend to keep the tip on the same arc.
        bone.quaternion.copy(link.localRotation).slerp(q.multiply(link.walkQ),stand).premultiply(parent.bone.quaternion);
      }
    }
  }

  // Walk is authored along +Z. A collision can slide the root sideways, and
  // turning can rotate a sole even when the distance-driven cadence is exact.
  // Hold its island-space contact and let the elbow/stifle take up the offset.
  var ankle, axis, upper, lower, bend, elbow, delta, direction, correction;
  function plantPaws(pose, k, phase, stand) {
    if (!pose.feet) {
      pose.feet = ['FrontL','RearL','FrontR','RearR'].map(function (leg, i) {
        var side = leg.slice(-1), name = leg.slice(0,-1), b = pose.bones;
        return { upper:b[name+'Upper'+side], lower:b[name+'Lower'+side], pad:b[name+'Paw'+side],
          hock:name==='Rear' ? b['RearAnkle'+side] : null, phase:i*.25, last:1, held:false };
      });
    }
    var sin = Math.sin(k.yaw), cos = Math.cos(k.yaw), scale = k.root.scale.x*k.catWalkScale;
    for (var i=0; i<pose.feet.length; i++) {
      var foot = pose.feet[i], u = (phase+foot.phase)%1;
      if (!stand || u<foot.last || u>=.70) foot.held = false;
      foot.last = u;
      if (!stand || !(scale>0) || u>=.70) continue;
      var pad = foot.pad, pos = pad.position;
      var x = k.x + scale*(cos*pos.x+sin*pos.z), z = k.z + scale*(cos*pos.z-sin*pos.x);
      if (!foot.held) {
        if (u>=.60) continue;
        foot.x = x; foot.z = z; foot.yaw = k.yaw; foot.held = true;
      }
      var weight = stand*smooth(0,.08,u)*(1-smooth(.50,.70,u));
      var dx = foot.x-x, dz = foot.z-z;
      var yaw = Math.atan2(Math.sin(foot.yaw-k.yaw),Math.cos(foot.yaw-k.yaw));
      if (Math.abs(dx)+Math.abs(dz)+Math.abs(yaw)<1e-7) continue;
      if (!ankle) {
        ankle = new T.Vector3(); axis = new T.Vector3(); upper = new T.Vector3(); lower = new T.Vector3();
        bend = new T.Vector3(); elbow = new T.Vector3(); delta = new T.Vector3(); direction = new T.Vector3();
        correction = new T.Quaternion();
      }
      delta.set(cos*dx-sin*dz,0,sin*dx+cos*dz).divideScalar(scale).clampLength(0,.11).multiplyScalar(weight);
      if (foot.hock) ankle.copy(foot.hock.position);
      else ankle.set(0,.05,-.009).applyQuaternion(pad.quaternion).add(pos);
      upper.subVectors(foot.lower.position,foot.upper.position);
      lower.subVectors(ankle,foot.lower.position);
      var a = upper.length(), b = lower.length();
      // Preserve the clip's bend plane and both segment lengths.
      axis.subVectors(ankle,foot.upper.position).add(delta).normalize();
      var d = T.MathUtils.clamp(direction.subVectors(ankle,foot.upper.position).add(delta).length(),
        Math.abs(a-b)+1e-6,a+b-1e-6);
      var along = (a*a-b*b+d*d)/(2*d);
      bend.copy(upper).addScaledVector(axis,-upper.dot(axis)).normalize();
      elbow.copy(foot.upper.position).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
      direction.subVectors(elbow,foot.upper.position).normalize();
      foot.upper.quaternion.premultiply(correction.setFromUnitVectors(upper.normalize(),direction));
      delta.copy(foot.upper.position).addScaledVector(axis,d).sub(ankle);
      direction.copy(ankle).add(delta).sub(elbow).normalize();
      foot.lower.quaternion.premultiply(correction.setFromUnitVectors(lower.normalize(),direction));
      foot.lower.position.copy(elbow);
      if (foot.hock) foot.hock.position.add(delta);
      pos.add(delta);
      pad.quaternion.premultiply(turn(0,T.MathUtils.clamp(yaw,-.65,.65)*weight,0));
    }
  }

  function bodyScale(k) {
    var strength = k.catPose.strength, sy = 1, h = k.hugT || 0;
    if (k.state === 'hug') {
      sy += strength * (-.06*smooth(0,.09,h)*(1-smooth(.09,.21,h))
        + .065*smooth(.10,.29,h)*(1-smooth(.38,.74,h)) - .035*smooth(.71,.85,h)*(1-smooth(.85,1,h)));
    } else if (k.state === 'hop') {
      var u = T.MathUtils.clamp(k.hopT/k.hopDur,0,1);
      sy += strength * (-.07*smooth(0,.09,u)*(1-smooth(.09,.24,u))
        + .075*smooth(.10,.31,u)*(1-smooth(.40,.77,u)) - .05*smooth(.70,.86,u)*(1-smooth(.86,1,u)));
    }
    sy *= 1 - (1-(k.catStand || 0))*((k.crouch || 0)*.025+(k.curl || 0)*.015);
    var width = 1/Math.sqrt(sy);
    k.catVisual.scale.set(width,sy,width);
  }

  window.GardenCatPose = {
    sample: sample, weights: weights, vertexShader: vertexShader, seatPoint: seatPoint, seat: seat, gait: gait,
    gesture: gesture, kittenWalk: kittenWalk, plantPaws: plantPaws, bodyScale: bodyScale,
    create: function (owner) {
      if (owner.catPose) return owner.catPose;
      var pose = window.GardenCatSurface.create(owner);
      if (pose) {
        pose.owner = owner; owner.catPose = pose;
        if (pose.kitten) {
          pose.arms = [makeArm(pose,'L'),makeArm(pose,'R')];
          pose.tailChain = [pose.tailRoot,pose.tailMid,pose.tailTip].filter(Boolean).map(function (bone,i,chain) {
            var offset = bone.position.clone(), localRotation = bone.quaternion.clone();
            if (i) {
              var invParent = chain[i-1].quaternion.clone().invert();
              offset.sub(chain[i-1].position).applyQuaternion(invParent);
              localRotation.premultiply(invParent);
            }
            return { bone: bone, restP: bone.position.clone(), restQ: bone.quaternion.clone(),
              localOffset: offset, localRotation: localRotation, walkP: new T.Vector3(), walkQ: new T.Quaternion() };
          });
        }
      }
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
