    var M = window.GardenCatMotion, P = window.GardenCatPose;
    if (!k.moving) {
      k.catDrive = 0; k.catStarting = false;
      k.catBank = (k.catBank || 0) * Math.exp(-dt*8);
      if (s !== 'idle' && s !== 'play' && s !== 'hide' && s !== 'hop') lookAt(k, 0, 0, dt);
    }
    var sc = k.size * Math.max(.01, k.fade), sy = 1;
    var soft = M ? M.strength : 1;
    if (P && s === 'hug') {
      var h = k.hugT;
      // A short brace, extension into the lift, then a cushioned landing.
      sy += soft * (-.095*P.pulse(h, 0, .10, .10, .18) + .068*P.pulse(h, .15, .27, .27, .43)
        - .046*P.pulse(h, .32, .49, .56, .74) - .077*P.pulse(h, .79, .88, .88, 1.04));
    } else if (P && s === 'hop') {
      sy += soft * (.07*P.pulse(u, .15, .33, .51, .72) - .08*(P.pulse(u, 0, .13, .13, .23) + P.pulse(u, .74, .84, .84, 1)));
    } else if (P && s === 'play') {
      var beat = k.playT % (3.45 + .54*Math.sin(k.phase));
      k.y = soft*.077*P.pulse(beat, .75, .905, .915, 1.085);
    }
    k.root.position.set(k.x, H.TOP_Y + k.y, k.z);
    k.root.rotation.y = k.yaw;
    var width = sc / Math.sqrt(sy);
    k.root.scale.set(width, sc*sy, width);
    if (window.GardenCatModels && window.GardenCatModels.pose(k, t, dt)) return;
    if (M) poseLightKitten(k, t, dt, P, M);
