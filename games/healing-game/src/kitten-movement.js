  // L2 movement uses the island's +Z local forward. Turn on a short arc,
  // then lengthen the stride as the nose comes round to the target.
  function bearing(k, x, z) {
    var a = Math.atan2(x - k.x, z - k.z) - k.yaw;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }
  function lookAt(k, yaw, pitch, dt) {
    var follow = 1 - Math.exp(-dt * 12);
    k.catLookYaw = (k.catLookYaw || 0) + (Math.max(-.55, Math.min(.55, yaw)) - (k.catLookYaw || 0)) * follow;
    k.catLookPitch = (k.catLookPitch || 0) + (pitch - (k.catLookPitch || 0)) * follow;
  }
  function watchToy(k, dt) {
    var ball = k.yarn.position, d = Math.hypot(ball.x-k.x, ball.z-k.z);
    var pitch = Math.atan2(H.TOP_Y + k.y + .46*k.size - ball.y, .10 + d);
    lookAt(k, bearing(k, ball.x, ball.z), Math.max(-.42, Math.min(.47, pitch)), dt);
  }
  function faceCamera(k, dt) {
    var c = camLocal();
    lookAt(k, .55*bearing(k, c.x, c.z), 0, dt);
  }
  function stepTo(k, speed, dt) {
    // Chase the ball itself, stopping on a circle around it. Steering to
    // the *original* near side instead can put the ball behind a turning cat.
    var toy = k.state === 'lure' && k.yarn && k.yarn.position;
    var x = toy ? toy.x : k.tx, z = toy ? toy.z : k.tz;
    var d = Math.max(0, Math.hypot(x-k.x, z-k.z) - (toy ? .55 : 0));
    var error = bearing(k, x, z), aligned = !toy || Math.abs(error) < .16;
    if (toy) watchToy(k, dt);
    if (aligned && (d < (toy ? .022 : .05) || (toy && k.timer <= 0))) return true;
    if (!toy) lookAt(k, .72*error, 0, dt);
    // A visual rise during a greeting or pounce gives no head start if a
    // tap sends the kitten walking before the gesture has fully retracted.
    var stand = k.catBaseStand === undefined ? k.catStand : k.catBaseStand;
    var ready = window.GardenCatMotion ? T.MathUtils.smoothstep(stand || 0, .23, .94) : 1;
    var steering = Math.max(-2.15, Math.min(2.15, error * 5.8));
    var yawStep = steering * ready * dt;
    k.catBank = (k.catBank || 0) + (steering/2.15 - (k.catBank || 0)) * (1-Math.exp(-dt*7));
    k.yaw += yawStep;
    // Brake before the arrival tolerance. For a target behind us the
    // approach radius must fit inside the remaining distance to avoid orbiting.
    var bend = T.MathUtils.smoothstep(Math.abs(error), .14, 1.24);
    var cruise = speed * (1 - bend) + Math.min(speed*.91, d*.86) * bend;
    // A quick trot for the last few tenths, braking just short of the
    // yarn. Taper speed on a tight bend to leave room for the final step.
    var target;
    if (toy) {
      // Include this tick's travel in the stopping distance, even at 24 Hz.
      var remaining = Math.max(0, d-.018), brake = 3.2*dt;
      target = Math.min(cruise, Math.sqrt(6.4*remaining + brake*brake) - brake, remaining*12);
    } else target = Math.min(cruise, Math.sqrt(3.4 * Math.max(0, d-.049)), (d - .041) * 4.6);
    if (k.state === 'roam') target = Math.min(target, 2.2*Math.max(0,k.timer));
    var drive = k.catDrive || 0, limit = (speed + (toy ? 2.6 : 1.65))*dt;
    k.catDrive = drive + Math.max(-limit, Math.min(limit, target*ready - drive));
    var m = Math.min(d, k.catDrive*dt), heading = k.yaw - yawStep*.5;
    var wx = k.x + Math.sin(heading)*m, wz = k.z + Math.cos(heading)*m;
    k.x = wx; k.z = wz;
    if (window.GardenCatModels) window.GardenCatModels.prepareWalk(k, dt);
    k.moving = true;
    resolve(k, dt);
    k.catWalkSpeed = speed;
    k.catStarting = ready < 1 || !aligned;
    // The target is inside an obstacle. Allow a moment to get around it,
    // then let the yarn roll to the paws once the kitten is facing it.
    if (Math.abs(k.x-wx) + Math.abs(k.z-wz) <= 1e-4) return false;
    return toy ? (Math.hypot(x-k.x, z-k.z) < 1.05 || k.timer < 15) && Math.abs(bearing(k,x,z)) < .16
      : Math.hypot(k.tx-k.x, k.tz-k.z) < .5;
  }

  // The ten ordinary tosses can all be obstructed in a planted garden.
  // Look closer, starting in front of the kitten, without consuming random
  // draws. In a completely full ring, toss toward the middle of the island.
  function nearbyToss(k) {
    for (var i = 0; i < 24; i++) {
      var a = Math.PI/2 - k.yaw + i*Math.PI/12;
      var x = k.x + .6*Math.cos(a), z = k.z + .6*Math.sin(a);
      if (freeSpot(x, z)) return a;
    }
    return Math.atan2(-k.z, -k.x);
  }

  function beginPlay(k) {
    k.state = 'play'; k.playT = 0; k.timer = Infinity; k.y = 0; k.moving = false;
    k.catAlternateTaps = window.GardenCatActions && window.GardenCatActions.alternateTaps(k, now);
    if (!k.yarn) return;
    var p = k.yarn.position, gap = Math.hypot(p.x-k.x, p.z-k.z);
    if (gap < .49 || gap > .54) k.yarn.rollFrom = {x:p.x, z:p.z};
  }
  function playWithYarn(k, dt) {
    k.playT = (k.playT || 0) + dt;
    if (!k.yarn) return;
    if (k.yarn.rollFrom) {
      var p = k.yarn.position, start = k.yarn.rollFrom;
      var roll = T.MathUtils.smoothstep(k.playT, 0, .52);
      p.x = start.x + (k.x + .51*Math.sin(k.yaw) - start.x)*roll;
      p.z = start.z + (k.z + .51*Math.cos(k.yaw) - start.z)*roll;
      if (roll === 1) k.yarn.rollFrom = null;
    }
    watchToy(k, dt);
  }
  function finishPlay(k) {
    if (invitedKitten === k) invitedKitten = null;
    dropYarn(k);
    k.y = 0; k.playT = 0; k.moving = false;
    k.state = 'idle'; k.timer = 1;
  }
  function restCoat(k) {
    finishPlay(k);
    k.hugFrom = 0; k.state = 'hug'; k.hugT = .9;
  }

  function springHop(k, dt) {
    var u = k.hopT / k.hopDur, v = Math.max(0, Math.min(1, (u-.18)/.64));
    // Aim once. Recomputing a bearing from the landing point to itself
    // turns every airborne kitten back to +Z just as its paws touch down.
    if (k.hopT <= dt) {
      k.hopYaw = k.yaw;
      k.hopTurn = bearing(k, k.tx, k.tz);
      k.hopDX = k.tx-k.x; k.hopDZ = k.tz-k.z;
    }
    k.yaw = k.hopYaw + k.hopTurn * T.MathUtils.smoothstep(v, 0, 1);
    lookAt(k, .52*(k.hopYaw+k.hopTurn-k.yaw), 0, dt);
    // Move only in flight. Integrate the same arc even when a tick straddles
    // the beginning or end of the hop.
    var last = Math.max(0, (u - dt/k.hopDur - .18)/.64);
    // Keep the resolved offset after brushing a prop. Re-aiming at a
    // blocked landing point would snap back through it on the final tick.
    var step = v-last;
    if (step > 0) {
      k.x += k.hopDX*step; k.z += k.hopDZ*step;
      resolve(k, dt);
    }
    k.y = .98*v*(1-v) * (window.GardenCatMotion ? window.GardenCatMotion.strength : 1);
  }
