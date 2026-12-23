/* Walk runs at full weight in standing bind space. Interpolate the drawn
 * surface toward the seated shape without changing the gameplay actor. */
(function (window) {
  'use strict';
  var P = window.GardenCatPose;
  var RISE = .42, SETTLE = .49;
  var strength = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? .3 : 1;

  // Absolute cue times keep film seeks, repeated poses and the lightweight
  // coats in step. No extra random draws or timers on the gameplay clock.
  function expression(k, t, sample, stand, settling) {
    var pulse = P.pulse, p = k.phase || 0, alert = k.catInterest || 0;
    var g = { yaw: k.catLookYaw || 0, pitch: k.catLookPitch || 0,
      bank: k.catBank || 0, rush: k.state === 'lure' ? 1 : 0,
      trot: k.moving ? P.smooth(.55,1.05,k.catDrive || 0) : 0,
      curl: k.curl || 0, play: alert, left: 0, right: 0, lid: 0 };
    var side = sample.paw < 0 ? 'L' : 'R';
    if (settling) g.sit = P.smooth(0, .72, stand);
    else g.load = pulse(stand, 0, .22, .28, 1);
    // L2 kittens reserve their stretches at a transition. Other chapter
    // actors keep the original timeline sampler.
    if (k.state === 'idle' && !alert && !k.kind) {
      g.stretch = sample.stretch * (1-stand);
      g.lid = .97*P.smooth(.56,.76,g.stretch);
    } else if (k.state === 'play' && k.yarn) {
      var period = 3.45 + .54*Math.sin(p), age = k.playT || 0, u = age % period;
      var spring = pulse(u, .72, .9, .94, 1.18);
      g.coil = pulse(u, .18, .53, .73, .91) + .42*pulse(u, 1, 1.13, 1.17, 1.4);
      g.wiggle = pulse(u, .35, .48, .68, .81)*Math.sin(29*u+p);
      g.play = 1;
      g.lift = spring;
      var first = 1.03*pulse(u, .71, .88, .95, 1.2);
      var second = .89*pulse(u, 1.42, 1.56, 1.64, 1.91);
      var left = (k.catAlternateTaps || Math.floor(age / period) % 2 === 0) === (side === 'L');
      g.left = left ? first : second; g.right = left ? second : first;
      g.roll = (left ? 1 : -1)*.105*(first-second);
      g.lid = .22*pulse(u, 1.06, 1.12, 1.14, 1.27);
    } else if (k.state === 'hug') {
      var h = k.hugT || 0, hold = pulse(h, 0, .14, .82, 1.06);
      var knead = pulse(h, .13, .32, .66, .87);
      g.hug = hold; g.lid = .97*pulse(h, .035, .125, .82, .955);
      g.pitch = -.065*hold;
      g.yaw += .16*Math.sin(8*h)*hold;
      g.left = (.44 + .14*Math.sin(16*h))*knead;
      g.right = (.44 - .14*Math.sin(16*h))*knead;
    } else if (k.state === 'hop') {
      var jump = (k.hopT || 0)/k.hopDur;
      g.lift = pulse(jump, .15, .36, .65, .85);
      g.coil = pulse(jump, 0, .15, .15, .26) + pulse(jump, .72, .84, .84, 1);
      g.left = .72*g.lift; g.right = .55*g.lift;
      g.pitch = (.5-jump)*-.63*g.lift;
    } else if (alert) {
      g[side === 'L' ? 'left' : 'right'] = alert*(.32+.21*Math.sin(4.5*t+p));
    }
    return window.GardenCatActions ? window.GardenCatActions.overlay(k, t, g) : g;
  }

  function motionOf(k) {
    if (k.catMotion !== undefined) return k.catMotion;
    var pose = P.create(k);
    if (!pose) return (k.catMotion = null);
    // The mixer skips unchanged tracks. Snapshot the whole rig, including
    // the four trunk joints, before any procedural offsets. Ears on these
    // coats are vertices weighted to Head, not separate joints.
    var bones = [];
    k.catModel.traverse(function (b) {
      if (!b.isBone) return;
      bones.push({ bone: b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone(),
        walkP: b.position.clone(), walkQ: b.quaternion.clone(), walkS: b.scale.clone() });
    });
    // Aim a turning foot at the actual mid-stance point of this rig.
    var pawZ = ['FrontPawL', 'FrontPawR', 'RearPawL', 'RearPawR'].map(function (name) {
      return pose.bones[name].position.z;
    });
    return (k.catMotion = { pose: pose, bones: bones, pawZ: pawZ, progress: 0, running: false });
  }

  function restore(m, clip) {
    for (var i = 0; i < m.bones.length; i++) {
      var b = m.bones[i];
      b.bone.position.copy(clip ? b.walkP : b.p);
      b.bone.quaternion.copy(clip ? b.walkQ : b.q);
      b.bone.scale.copy(clip ? b.walkS : b.s);
    }
  }

  function restoreSeat(m) {
    restore(m, false);
    var head = m.pose.head;
    if (head.userData.seat) head.position.fromArray(head.userData.seat);
  }

  // Keep each contact in island space through support. During swing, blend
  // *from the saved toe-off offset*, never the last rendered offset. Aim at
  // the next mid-stance using the curvature measured during recovery.
  function plant(k, m, phase, dt) {
    var b = m.pose.bones, path = m.path;
    if (!path) path = m.path = { feet: [{}, {}, {}, {}] };
    var dx = k.x-path.x, dz = k.z-path.z, dyaw = k.yaw-path.yaw;
    path.x = k.x; path.z = k.z; path.yaw = k.yaw;
    var sc = k.size*k.catWalkScale, d = Math.hypot(dx,dz)/sc;
    if (!isFinite(d) || d > .16 || Math.abs(dyaw) > .4) {
      path.active = false;
      return;
    }
    var sn = Math.sin(k.yaw), cs = Math.cos(k.yaw);
    var travel = m.stepDistance/sc;
    // A stall or sit holds the last walking offsets. Never reach backwards
    // toward an old footprint while the actor is being picked up or pushed.
    var hold = m.settling || travel <= 1e-7;
    var turning = !hold && Math.abs(dyaw) > 1e-7;
    var curve = turning ? dyaw/travel : 0;
    var residual = false;
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L', foot = path.feet[i];
      var u = (phase + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var x = paw.position.x, z = paw.position.z;
      if (!path.active || !(turning || path.curving)) {
        foot.dx = foot.dz = foot.angle = 0;
        foot.swing = false;
      } else if (!hold && u < .51) {
        foot.dx = ((foot.x-k.x)*cs - (foot.z-k.z)*sn)/sc - x;
        foot.dz = ((foot.x-k.x)*sn + (foot.z-k.z)*cs)/sc - z;
        foot.angle -= dyaw;
        if (turning && u < .10) {
          // A turn may have started since the last swing. Ease the imprint
          // around the arc while rolling onto the heel.
          var distance = k.catWalkStride*(.30-u), heading = curve*distance;
          var z0 = z-distance, radius = d/dyaw;
          var vx = x*Math.cos(heading) + z0*Math.sin(heading) + radius*(1-Math.cos(heading)) - x;
          var vz = z0*Math.cos(heading) - x*Math.sin(heading) + radius*Math.sin(heading) - z;
          var weight = Math.min(1-Math.exp(-dt*20), dt*.88/Math.max(.001,Math.hypot(vx-foot.dx,vz-foot.dz)));
          foot.dx += (vx-foot.dx)*weight; foot.dz += (vz-foot.dz)*weight;
          foot.angle += (heading-foot.angle)*weight;
        }
        foot.swing = false;
      } else if (!hold) {
        if (!foot.swing) {
          foot.swing = true;
          foot.fromX = foot.dx; foot.fromZ = foot.dz; foot.fromA = foot.angle;
          foot.toX = foot.toZ = foot.toA = 0;
        }
        var tx = 0, tz = 0, a = 0;
        if (turning) {
          var lead = k.catWalkStride*.30, center = m.pawZ[i];
          a = curve*lead;
          var R = d/dyaw;
          tx = x*Math.cos(a) + center*Math.sin(a) + R*(1-Math.cos(a)) - x;
          tz = center*Math.cos(a) - x*Math.sin(a) + R*Math.sin(a) - center - lead;
        }
        // Stop adjusting the landing as the toes touch down. A last-moment
        // change of target is absorbed by the *next* step.
        var follow = (1-Math.exp(-dt*22))*(1-P.smooth(.79,.97,u));
        foot.toX += (tx-foot.toX)*follow;
        foot.toZ += (tz-foot.toZ)*follow;
        foot.toA += (a-foot.toA)*follow;
        var t = P.smooth(.635,.97,u);
        foot.dx = (1-t)*foot.fromX + t*foot.toX;
        foot.dz = (1-t)*foot.fromZ + t*foot.toZ;
        foot.angle = (1-t)*foot.fromA + t*foot.toA;
      }
      foot.x = k.x + ((x+foot.dx)*cs + (z+foot.dz)*sn)*sc;
      foot.z = k.z + ((z+foot.dz)*cs - (x+foot.dx)*sn)*sc;
      if (Math.abs(foot.dx)+Math.abs(foot.dz)+Math.abs(foot.angle) < 1e-6) continue;
      residual = true;
      placeFoot(b, rear, side, paw, foot.dx, foot.dz, foot.angle);
    }
    path.active = true; path.curving = turning || residual;
  }
  var up = new window.THREE.Vector3(0,1,0), turn = new window.THREE.Quaternion();

  // The deform joints are siblings. Rotate the whole bent leg about the
  // shoulder/hip, distributing any small change in reach along the chain.
  // Share some yaw with the limb so it meets the turned paw at the wrist.
  var from = new window.THREE.Vector3(), to = from.clone(), reach = from.clone();
  var bend = new window.THREE.Quaternion();
  function steer(joint, pivot, weight) {
    joint.position.sub(pivot).applyQuaternion(bend).add(pivot).addScaledVector(reach,weight);
    joint.quaternion.premultiply(bend);
  }
  function placeFoot(b, rear, side, paw, dx, dz, angle) {
    var leg = rear ? 'Rear' : 'Front', upper = b[leg+'Upper'+side], pivot = upper.position;
    from.subVectors(paw.position,pivot);
    to.copy(from); to.x += dx; to.z += dz;
    turn.setFromAxisAngle(up,.35*angle);
    from.applyQuaternion(turn);
    var extra = to.length() - from.length();
    bend.setFromUnitVectors(from.normalize(),to.normalize()).multiply(turn);
    reach.copy(to).multiplyScalar(extra);
    upper.quaternion.premultiply(bend);
    steer(b[leg+'Lower'+side],pivot,.48);
    if (rear) {
      steer(b['Haunch'+side],pivot,.20);
      steer(b['RearAnkle'+side],pivot,.79);
    }
    paw.position.x += dx; paw.position.z += dz;
    paw.quaternion.premultiply(turn.setFromAxisAngle(up,angle));
  }

  // A short toe curl leaves the grass, then opens into the reach. Preserve
  // both ends of the planted section of Walk. The shin socket must follow
  // its paw through the same arc, since these bones are siblings.
  var across = new window.THREE.Vector3(1,0,0);
  function flex(b, cycle, amount) {
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L';
      var u = (cycle + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      if (u <= .65 || u >= .96) continue;
      var lift = P.pulse(u, .65, .74, .79, .95)*amount;
      var pitch = ((rear ? .13 : .10)*P.pulse(u,.65,.72,.735,.82)
        - (rear ? .09 : .07)*P.pulse(u,.77,.84,.855,.96))*amount;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var q = turn.setFromAxisAngle(across,pitch);
      if (rear) {
        var ankle = b['RearAnkle'+side];
        ankle.position.sub(paw.position).applyQuaternion(q).add(paw.position);
        ankle.position.y += .007*lift;
        ankle.quaternion.premultiply(q);
      } else b['FrontLower'+side].position.y += .003*lift;
      paw.position.y += .007*lift;
      paw.quaternion.premultiply(q);
    }
  }

  // For a known path there is no need to store the previous frame. Find the
  // mid-stance footprint by distance and apply the relative transform between
  // that point and today's tangent. This also works during a backward seek.
  function track(k, pose, cycle, here, sample) {
    var b = pose.bones, scale = k.catWalkScale*k.size;
    flex(b, cycle, strength);
    var sn = Math.sin(here.yaw), cs = Math.cos(here.yaw);
    // The stage centres the longer walking cat inside its personal space.
    var origin = k.catVisual ? k.catVisual.position.z / k.catWalkScale : 0;
    // During a cinematic rise the chest may still face the viewer.
    // Ease onto the tangent as the body turns to take the first step.
    var alignment = here.stand === undefined ? 1 : P.smooth(.6, 1, here.stand);
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L';
      var u = (cycle + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      if (u > .82) u -= 1;
      // Finish the swing before steering into a tight corner. Contact
      // stays locked over the full mid-stance interval on either route.
      var support = alignment * P.pulse(u, -.06, .098, .50, .735);
      if (!support) continue;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var lead = (.30 - u)*k.catWalkStride;
      var q = sample(here.d + lead*scale), a = q.yaw-here.yaw;
      var x = paw.position.x, z = paw.position.z + origin - lead;
      var dx = (q.x-here.x)/scale, dz = (q.z-here.z)/scale;
      var tx = cs*dx - sn*dz + x*Math.cos(a) + z*Math.sin(a) - x;
      var tz = sn*dx + cs*dz - x*Math.sin(a) + z*Math.cos(a) - paw.position.z - origin;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      placeFoot(b, rear, side, paw, tx*support, tz*support, a*support);
    }
  }

  function render(k, m, t, stand, scale, dt, cycle, strength) {
    var action = k.catWalkAction, duration = action.getClip().duration;
    var sample = P.sample(t, k.phase);
    var g = expression(k, t, sample, stand, cycle === undefined ? m.settling : k.catSettling);
    // A stationary action uses the four planted feet of the standing bind.
    // Freezing Walk anywhere in its cycle would hold one paw in the air.
    var planted = cycle === undefined && m.settling && g.standing && g.standing.stance > 0;
    k.catBaseStand = planted ? stand : undefined;
    if (stand === 0 && m.running) {
      m.path = null;
      action.stop();
      m.running = false;
    }
    if (planted) stand += (1-stand)*g.standing.stance*strength;
    if (stand < 1) {
      restoreSeat(m);
      if (k.state === 'play' && k.yarn) {
        // At mid-swat the pad reaches .316 in model space. Reach the near
        // wrap of the ball with just that paw, keeping the other planted.
        var distance = Math.hypot(k.yarn.position.x-k.x, k.yarn.position.z-k.z);
        var lead = Math.max(0, (Math.min(distance, .54)-.12)/(k.size*k.catWalkScale) - .316);
        var left = Math.max(0, -sample.paw), right = Math.max(0, sample.paw);
        left += (lead-left)*P.smooth(0, .55, g.left)*strength;
        right += (lead-right)*P.smooth(0, .55, g.right)*strength;
        // The shader adds shared reach, then the signed lead on one side.
        g.reach = Math.min(left, right);
        sample.paw = right-left;
      }
      var gaze = 1 - Math.max(.85*g.curl, g.hug || 0, .88*g.play);
      P.seat(m.pose, sample, strength * gaze, strength * (1 - .5*g.curl), g);
    }
    if (planted) {
      restore(m,false);
      // An arrival or rain cue can catch a cat mid-step. Ease the final
      // clip sample into four-point support instead of snapping to bind.
      if (m.running) {
        for (var j = 0; j < m.bones.length; j++) {
          var saved = m.bones[j], remain = 1-g.standing.stance;
          saved.bone.position.lerp(saved.walkP, remain);
          saved.bone.quaternion.slerp(saved.walkQ, remain);
          saved.bone.scale.lerp(saved.walkS, remain);
        }
      }
      P.gait(m.pose, 0, strength, g, stand === 1 ? sample : null);
    } else if (stand > 0) {
      // On the first step give the mixer the standing Head, even if the
      // preceding sample captured a seated head for this very frame.
      restore(m, m.running);
      if (!m.running) {
        action.reset().play();
        // Start with the planted forepaw under its seated position.
        action.time = (sample.paw < 0 ? .25 : .75) * duration;
        m.running = true;
      }
      action.setEffectiveTimeScale(scale);
      if (cycle !== undefined) action.time = (cycle % 1) * duration;
      k.catMixer.update(dt);
      for (var i = 0; i < m.bones.length; i++) {
        var b = m.bones[i];
        b.walkP.copy(b.bone.position); b.walkQ.copy(b.bone.quaternion); b.walkS.copy(b.bone.scale);
      }
      P.gait(m.pose, action.time / duration, strength, g, stand === 1 ? sample : null);
      if (k.catRoute) track(k, m.pose, action.time/duration, k.catRoute, k.catRoute.atDistance);
      else {
        flex(m.pose.bones, action.time/duration, strength);
        if (cycle === undefined && k.kind && dt) plant(k, m, action.time/duration, dt);
      }
    }
    P.blend(m.pose, stand);
    P.blink(m.pose, Math.max(sample.blink, g.curl, g.lid));
    k.catStand = stand;
  }

  function step(k, moving, speed, dt, t) {
    if (!k || !k.catMixer || !k.catWalkAction) return false;
    var m = motionOf(k);
    if (!m) return false;
    t = Number.isFinite(t) ? t : (m.time || 0) + dt;
    m.time = t;
    m.settling = !moving;
    var duration = moving ? RISE : k.state === 'hug' ? .35 : SETTLE;
    m.progress = Math.max(0, Math.min(1, m.progress + (moving ? dt : -dt) / duration));
    if (m.progress < 1e-8) m.progress = 0;
    if (m.progress > 1 - 1e-8) m.progress = 1;
    var stand = m.progress * m.progress * (3 - 2 * m.progress);
    var stride = k.catWalkStride * k.catWalkScale * k.size;
    // Normally one cycle spans the exported stride. On a tighter bend than
    // the hip span, shorten the steps so a planted foot never has to make
    // a half-turn underneath the torso. Do not advance during a stall.
    m.stepDistance = speed*dt;
    if (k.kind && moving && speed > 0 && m.path && isFinite(m.path.yaw)) {
      var arc = Math.abs(k.yaw - m.path.yaw);
      if (arc < .4) m.stepDistance = Math.max(m.stepDistance, .34*arc);
    }
    var rate = dt ? m.stepDistance/dt : speed;
    render(k, m, t, stand, rate * k.catWalkAction.getClip().duration / stride, dt, undefined, strength);
    // The gameplay footprint still switches at the original movement boundary.
    k.catWalkWeight = moving ? 1 : 0;
    k.catWalkActive = moving;
    if (window.GardenCatFur && window.GardenCatFur.sampleFrame && dt > 0 && k === firstSampledCat(k)) {
      window.GardenCatFur.sampleFrame(dt);
    }
    return true;
  }
  var _sampleTick = -1;
  function firstSampledCat(k) {
    var m = k.catMotion;
    if (!m || m.time === _sampleTick) return null;
    _sampleTick = m.time;
    return k;
  }

  function reset(k) {
    var m = k.catMotion;
    if (!m) return;
    m.progress = 0; m.path = null;
    k.catDrive = k.catBank = k.catLookYaw = k.catLookPitch = k.catStillTime = 0;
    k.catWalkActive = false; k.catWalkWeight = 0;
    render(k, m, m.time || 0, 0, 0, 0, undefined, strength);
  }

  // Cinematic seeks provide both endpoints and the distance absolutely. The
  // resulting gait, face and posture are independent of the previous frame.
  function seek(k, t, stand, cycle, amount) {
    var m = motionOf(k);
    if (!m) return;
    render(k, m, t, stand, 0, 0, cycle, amount === undefined ? strength : amount);
    k.catWalkActive = m.running;
    k.catWalkWeight = stand;
  }

  // Resident decorative cat: sleeps with eyes shut when unpetted (cat.k = 0),
  // wakes with open eyes, lifted head and lively tail when petted (cat.k -> 1).
  function ambient(cat, t) {
    if (!cat || !cat.catModel) return false;
    var m = motionOf(cat);
    if (!m) return false;
    var awake = Math.max(0, Math.min(1, cat.k || 0)), sleep = 1 - awake;
    var sample = P.sample(t, 1.7);
    restoreSeat(m);
    var g = { play: awake * .55, curl: sleep, lid: 0 };
    if (window.GardenCatActions) window.GardenCatActions.overlay(cat, t, g);
    P.seat(m.pose, sample, strength * (.15 + .85 * awake), strength * (.5 + .5 * awake), g);
    P.blend(m.pose, 0);
    P.blink(m.pose, Math.max(sample.blink, g.lid, P.smooth(.08, .9, sleep)));
    return true;
  }

  window.GardenCatMotion = { step: step, track: track, expression: expression, strength: strength, reset: reset, seek: seek, ambient: ambient };
})(window);
