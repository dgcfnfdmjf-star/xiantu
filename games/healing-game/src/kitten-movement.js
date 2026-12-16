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
    var d = Math.hypot(k.tx - k.x, k.tz - k.z);
    if (d < .05) return true;
    var error = bearing(k, k.tx, k.tz);
    if (k.yarn) watchToy(k, dt);
    else lookAt(k, .72*error, 0, dt);
    var ready = window.GardenCatMotion ? T.MathUtils.smoothstep(k.catStand || 0, .23, .94) : 1;
    var steering = Math.max(-2.15, Math.min(2.15, error * 5.8));
    var yawStep = steering * ready * dt;
    k.catBank = (k.catBank || 0) + (steering/2.15 - (k.catBank || 0)) * (1-Math.exp(-dt*7));
    k.yaw += yawStep;
    // Brake before the arrival tolerance. For a target behind us the
    // approach radius must fit inside the remaining distance to avoid orbiting.
    var bend = T.MathUtils.smoothstep(Math.abs(error), .14, 1.24);
    var cruise = speed * (1 - bend) + Math.min(speed*.91, d*.86) * bend;
    var target = Math.min(cruise, Math.sqrt(3.4 * Math.max(0, d-.049)), (d - .041) * 4.6);
    if (k.state === 'roam') target = Math.min(target, 2.2*Math.max(0,k.timer));
    var drive = k.catDrive || 0, limit = (speed + 1.65)*dt;
    k.catDrive = drive + Math.max(-limit, Math.min(limit, target*ready - drive));
    var m = Math.min(d, k.catDrive*dt), heading = k.yaw - yawStep*.5;
    var wx = k.x + Math.sin(heading)*m, wz = k.z + Math.cos(heading)*m;
    k.x = wx; k.z = wz;
    if (window.GardenCatModels) window.GardenCatModels.prepareWalk(k, dt);
    resolve(k);
    k.moving = true;
    k.catWalkSpeed = speed;
    k.catStarting = ready < 1;
    // The target is inside an obstacle. Keep the original close-enough rule.
    return Math.abs(k.x-wx) + Math.abs(k.z-wz) > 1e-4 && Math.hypot(k.tx-k.x, k.tz-k.z) < .5;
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
      resolve(k);
    }
    k.y = .98*v*(1-v) * (window.GardenCatMotion ? window.GardenCatMotion.strength : 1);
  }
