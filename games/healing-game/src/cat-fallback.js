  /* Procedural kittens in kittens.js. Snowball and Starlight always use these
   * meshes. The four Blender coats use them while loading or on a failed load.
   * Geometry, vertex washes and eye textures are shared except the moving tail tube. */
  var G = null, group = null, mats = {}, bushSpots = [], yarnMat = null, yarnMat2 = null;
  var tmp = null, tmp2 = null;
  function flat(col, em) { return new T.MeshLambertMaterial({ color: col, emissive: em || 0x000000 }); }

  // The four legs still pivot .16 above the ground. Keep the .05 sole radius
  // used by the film's planted-step solver, widening just above it into toes.
  function legShape() {
    // Height relative to hip, half-width, half-depth.
    var profile = [[.062, .016, .018], [.044, .046, .050], [.008, .060, .066],
      [-.068, .052, .058], [-.094, .054, .063], [-.116, .064, .078],
      [-.139, .062, .070], [-.154, .056, .057], [-.16, .05, .05]];
    var around = 16, last = profile.length - 1;
    var g = new T.CylinderGeometry(1, 1, 1, around, last), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var row = Math.round((.5 - p.getY(i)) * last), r = profile[row];
      p.setXYZ(i, p.getX(i) * r[1], r[0], p.getZ(i) * r[2]);
    }
    g.computeVertexNormals();
    return g;
  }
  function buildShared() {
    var eye = new T.SphereGeometry(1, 20, 14), p = eye.attributes.position;
    // Frontal projection keeps both catchlights circular on the domed lenses.
    for (var i = 0; i < p.count; i++) eye.attributes.uv.setXY(i, .5 + .5 * p.getX(i), .5 + .5 * p.getY(i));
    eye.scale(.046, .044, .030);
    function spline(points) {
      return new T.CatmullRomCurve3(points.map(function (a) {
        return new T.Vector3(a[0], a[1], a[2]);
      }));
    }
    function curve(points, segments, radius) {
      return new T.TubeGeometry(spline(points), segments, radius, 8, false);
    }
    G = {
      ball: new T.SphereGeometry(1, 12, 8), head: new T.SphereGeometry(1, 32, 24),
      body: new T.SphereGeometry(1, 20, 16), ear: new T.CylinderGeometry(.009, .084, .166, 14, 1),
      eye: eye, leg: legShape(),
      mouth: curve([[-.024, -.064, .172], [-.012, -.069, .173], [0, -.063, .175],
        [.012, -.069, .173], [.024, -.064, .172]], 12, .0019),
      tail: curve([[0, 0, 0], [.139, -.085, .027], [.223, -.14, .111], [.254, -.206, .216],
        [.262, -.216, .324], [.245, -.22, .41], [.203, -.226, .452], [.164, -.225, .461]], 24, .034),
      bush: new T.IcosahedronGeometry(.34, 1), yarn: new T.IcosahedronGeometry(.11, 1), wrap: new T.TorusGeometry(.108, .012, 4, 12)
    };
    // Three guides for the same 25 rings. The middle one keeps the bend
    // outside the thigh as the tip uncurls from beside the front foot.
    G.wrapped = G.tail.parameters.path.getSpacedPoints(24);
    G.flank = spline([[0, 0, 0], [.14, -.064, -.05], [.27, -.118, -.11], [.41, -.17, -.13],
      [.48, -.195, -.10], [.503, -.182, -.026], [.491, -.105, .031], [.455, -.055, .057]]).getSpacedPoints(24);
    G.perk = spline([[0, 0, 0], [0, -.018, -.09], [.005, -.002, -.202], [.014, .057, -.295],
      [.013, .13, -.347], [-.01, .171, -.339], [-.015, .18, -.283], [.003, .145, -.249]]).getSpacedPoints(24);
    G.rings = G.wrapped.map(function () { return new T.Vector3(); });
    G.rim = Array.from({length: 9}, function (_, j) {
      return [-Math.cos(j*Math.PI/4), Math.sin(j*Math.PI/4)];
    });
    G.frame = { q: new T.Quaternion(), t: new T.Vector3(), n: new T.Vector3(), b: new T.Vector3(), r: new T.Vector3() };
    // Round the lower cheeks and the two muzzle pads. Leave the rear
    // half of the torso unchanged for the stage actor's tail attachment.
    p = G.head.attributes.position;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var cheek = Math.exp(-Math.pow((y + .31) / .36, 2));
      p.setX(i, x * (1 + .053 * cheek));
      if (z > 0) p.setZ(i, z + .055 * cheek * Math.exp(-Math.pow((Math.abs(x) - .16) / .28, 2)));
    }
    G.head.computeVertexNormals();
    p = G.body.attributes.position;
    for (i = 0; i < p.count; i++) {
      if (p.getZ(i) > 0) p.setZ(i, .79 * p.getZ(i));
    }
    G.body.computeVertexNormals();
    G.bush.computeVertexNormals(); G.yarn.computeVertexNormals();
    yarnMat = flat(0xff9db8, 0x301018); yarnMat2 = new T.MeshBasicMaterial({ color: 0xffd3e0 });
    group = new T.Group(); group.visible = false; H.island.add(group);
    buildBushes();
  }

  // Same iris palette and two glints on the meshes and the illustrated book.
  function drawKittenEye(g, id, x, y, r) {
    var hue = { orange: '#bb713d', calico: '#9a7948', black: '#f5c262', tabby: '#769953', white: '#50719b', glow: '#7951ac' };
    function disk(color, u, v, radius) {
      g.fillStyle = color; g.beginPath(); g.arc(x + u * r, y + v * r, radius * r, 0, Math.PI * 2); g.fill();
    }
    var iris = g.createLinearGradient(0, y - r, 0, y + r);
    iris.addColorStop(0, '#291e29'); iris.addColorStop(1, hue[id]);
    disk('#382734', 0, 0, 1); disk(iris, 0, 0, .89); disk('#241b2d', 0, -.06, .745);
    disk('#fff2d6', -.31, -.31, .222); disk('#f0dbbd', .28, .31, .079);
  }

  // The halo must stay behind the face. Fade its lower edge before the grass
  // can clip it, even at the widest pulse (.32 / 1.7 of a sprite below centre).
  function haloTexture() {
    return spriteTex(function (g) {
      g.drawImage(H.glowTex.image, 0, 0, 64, 64);
      var fade = g.createLinearGradient(0, 32, 0, 43);
      fade.addColorStop(0, '#fff'); fade.addColorStop(1, 'transparent');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    });
  }

  function matsFor(kind) {
    if (mats[kind.id]) return mats[kind.id];
    var rare = kind.rare, pearl = kind.id === 'white', black = kind.id === 'black';
    var fur = new T.Color(rare ? 0xffedaa : pearl ? 0xf7edee : kind.fur);
    var bib = new T.Color(rare ? 0xfff3cd : pearl ? 0xfff7f2 : kind.belly);
    var coral = new T.Color(rare ? 0xf4adbd : kind.mark), sky = new T.Color(rare ? 0x98d7ee : kind.mark2 || kind.mark);
    var blush = new T.Color(black ? 0x95616d : 0xf1919c);
    function coat(color, painted) {
      var m = flat(color, rare ? 0x20140b : black ? 0x060408 : 0x120e0d);
      m.vertexColors = !!painted;
      // Keep the pearl and gold distinguishable under the island's bright sun.
      m.customProgramCacheKey = function () { return 'garden-kitten-wash'; };
      m.onBeforeCompile = function (s) {
        s.fragmentShader = s.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
          'gl_FragColor = vec4( mix( outgoingLight, diffuseColor.rgb, .49 ), diffuseColor.a );');
      };
      return m;
    }
    // Wash the cheek colour, bib, socks and markings into the continuous skin.
    function tint(source, paint) {
      var geo = source.clone(), p = geo.attributes.position, colors = [], c = new T.Color();
      for (var i = 0; i < p.count; i++) {
        paint(c.copy(fur), p.getX(i), p.getY(i), p.getZ(i));
        colors.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      return geo;
    }
    var smooth = T.MathUtils.smoothstep;
    function markings(c, x, y, z) {
      if (kind.pat === 'patches') {
        c.lerp(sky, smooth(-x + .51 * y + .07 * Math.sin(x * 10 + y * 4), .73, 1.01));
        c.lerp(coral, smooth(x + .38 * y, .92, 1.08));
      }
    }
    var head = tint(G.head, function (c, x, y, z) {
      markings(c, x, y, z);
      x = Math.abs(x);
      if (kind.pat === 'stripes' && z > 0) {
        var d = Math.min(x, Math.abs(x - .12 - .34 * y));
        c.lerp(coral, .74 * (1 - smooth(d, .016, .12)) * smooth(y, .28 + .3 * x, .68));
      }
      if (z <= 0) return;
      c.lerp(bib, 1 - smooth(Math.hypot((x - .16) / .32, (y + .36) / .27), .62, 1.4));
      c.lerp(blush, .52 * (1 - smooth(Math.hypot((x - .59) / .2, (y + .31) / .12), .21, 1.37)));
    });
    var body = tint(G.body, function (c, x, y, z) {
      markings(c, x, y, z);
      if (kind.pat === 'stripes') c.lerp(coral, smooth(y, -.18, .64) * smooth(Math.cos(13 * z), .18, .92));
      c.lerp(bib, smooth(z, .49, .66));
    });
    var leg = tint(G.leg, function (c, x, y) { c.lerp(bib, 1 - smooth(y, -.115, -.08)); });
    var iris = new T.MeshBasicMaterial({ map: spriteTex(function (g) {
      g.fillStyle = '#382734'; g.fillRect(0, 0, 64, 64); drawKittenEye(g, kind.id, 32, 32, 32);
    }) });
    // A closed eye reads as a dark line. Sample the pupil alone once the
    // eyelid has compressed the lens, without editing the shared texture.
    iris.onBeforeCompile = function (shader) {
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nif (length(modelMatrix[1].xyz) < .62 * length(modelMatrix[0].xyz)) vUv = vec2(.5);');
    };
    return (mats[kind.id] = {
      body: body, head: head, leg: leg, fur: coat(fur), painted: coat(0xffffff, true),
      pink: coat(black ? 0xb87583 : 0xf3acb6), left: coat(sky), right: coat(coral), eye: iris,
      nose: new T.MeshBasicMaterial({ color: black ? 0xea999b : 0xc67575 }),
      mouth: new T.MeshBasicMaterial({ color: black ? 0xdba39b : 0x74423f }),
      halo: rare ? new T.SpriteMaterial({ map: haloTexture(), color: 0xfff0b0, transparent: true, opacity: .28,
        blending: T.AdditiveBlending, depthTest: true, depthWrite: false }) : null
    });
  }
  function buildKitten(kind) {
    var m = matsFor(kind), root = new T.Group(), inner = new T.Group(); root.add(inner);
    var body = new T.Group(); body.position.y = .24; inner.add(body);
    mesh(m.body, m.painted, body, 0, 0, 0).scale.set(.204, .192, .288);
    var head = new T.Group(); head.position.set(0, .226, .142); body.add(head);
    mesh(m.head, m.painted, head, 0, 0, 0).scale.set(.214, .171, .173);
    mesh(G.ball, m.nose, head, 0, -.054, .176).scale.set(.016, .010, .009);
    mesh(G.mouth, m.mouth, head, 0, 0, 0);
    var ears = [], eyes = [], legs = [];
    for (var s = -1; s <= 1; s += 2) {
      // The outer pivot flicks independently of the permanent outward tilt.
      var ear = new T.Group(); ear.position.set(s * .134, .160, 0); head.add(ear); ears.push(ear);
      var outer = kind.pat === 'patches' ? (s < 0 ? m.left : m.right) : m.fur;
      var pinna = mesh(G.ear, outer, ear, 0, 0, 0);
      pinna.scale.z = .71; pinna.rotation.z = -.29 * s;
      mesh(G.ear, m.pink, pinna, 0, .007, .034).scale.set(.65, .63, .47);
      var eye = mesh(G.eye, m.eye, head, s * .082, -.009, .158);
      eye.rotation.y = s * .318; eye.scale.z = .6; eyes.push(eye);
    }
    for (var i = 0; i < 4; i++) {
      var leg = mesh(m.leg, m.painted, inner, i % 2 ? .1 : -.1, .16, i < 2 ? .15 : -.15);
      if (i >= 2) mesh(G.ball, m.fur, leg, i % 2 ? .025 : -.025, .003, .034).scale.set(.096, .126, .129);
      legs.push(leg);
    }
    var tailMat = kind.rare ? m.left : kind.pat === 'stripes' ? m.right : m.fur;
    var tail = mesh(G.tail, tailMat, body, 0, .04, -.26);
    mesh(G.ball, tailMat, tail, .164, -.225, .461).scale.setScalar(.034);
    var halo = null;
    if (m.halo) {
      halo = new T.Sprite(m.halo); halo.position.set(0, .32, -.14); halo.scale.setScalar(1.5); root.add(halo);
    }
    return { root: root, inner: inner, body: body, head: head, legs: legs, tail: tail, eyes: eyes, ears: ears, halo: halo };
  }

  function releaseTail(k) {
    // The actor survives level changes. Three uploads its buffers again
    // on the next visible frame, retaining the exact curl across a pause.
    if (k.tail.geometry !== G.tail) k.tail.geometry.dispose();
  }

  // Transport a circular cross-section along the bent centreline. Blending
  // tube vertices directly would flatten or twist the rings as they turn.
  // Reuse the shared rest mesh until this kitten actually begins to move.
  function unfoldTail(tail, u) {
    if (u === (tail.raised || 0)) return;
    tail.raised = u;
    if (tail.geometry === G.tail) {
      tail.geometry = new T.BufferGeometry().copy(G.tail);
      tail.frustumCulled = false;
    }
    var v = 1-u, frame = G.frame, rings = G.rings, data = tail.geometry.attributes;
    var q = frame.q, t = frame.t, n = frame.n, b = frame.b, r = frame.r;
    var i, j;
    for (i = 0; i <= 24; i++) {
      rings[i].copy(G.wrapped[i]).multiplyScalar(v*v).addScaledVector(G.flank[i], 2*u*v).addScaledVector(G.perk[i], u*u);
    }
    t.copy(G.tail.tangents[0]); n.copy(G.tail.normals[0]);
    for (i = 0; i <= 24; i++) {
      r.subVectors(rings[Math.min(24,i+1)], rings[Math.max(0,i-1)]).normalize();
      n.applyQuaternion(q.setFromUnitVectors(t, r));
      t.copy(r); b.crossVectors(t, n);
      for (j = 0; j <= 8; j++) {
        r.copy(n).multiplyScalar(G.rim[j][0]).addScaledVector(b, G.rim[j][1]);
        data.normal.setXYZ(9*i+j, r.x, r.y, r.z);
        r.multiplyScalar(.034).add(rings[i]);
        data.position.setXYZ(9*i+j, r.x, r.y, r.z);
      }
    }
    data.position.needsUpdate = data.normal.needsUpdate = true;
    tail.children[0].position.copy(rings[24]);
  }

  // Place each paw on a distance-driven stance/swing curve and support
  // its tilted circular sole.
  function poseLightKitten(k, t, dt, P, M) {
    var c = k.curl, soft = M.strength, s = P.sample(t, k.phase);
    var step = k.moving ? dt/.42 : -dt/.49;
    k.procRise = Math.min(1, Math.max(0, (k.procRise || 0) + step));
    var stand = k.catStand = P.smooth(0, 1, k.procRise);
    var g = M.expression(k, t, s, stand, !k.moving);
    var action = g.standing, trot = g.trot*soft;
    // A posed rise doesn't advance the steps or capture new footprints.
    var holdStand = !k.moving && action && action.stance*soft || 0;
    k.catBaseStand = holdStand ? stand : undefined;
    k.catStand = Math.max(stand, holdStand);
    var d = k.moving && isFinite(k.procX) ? Math.hypot(k.x-k.procX, k.z-k.procZ) : 0;
    // Steps also cover the arc swept by the hips. A sharp turn needs
    // shorter steps to keep the planted foot within reach of its shoulder.
    var yaw = k.moving && isFinite(k.procYaw) ? k.yaw - k.procYaw : 0;
    var travel = d/k.size + .19*Math.abs(yaw);
    k.procX = k.x; k.procZ = k.z; k.procYaw = k.yaw;
    k.procPhase = ((k.procPhase || 0) + travel/.32) % 1;
    var turn = travel > 1e-6 ? yaw/travel : 0;
    k.procBend = (k.procBend || 0) + (turn - (k.procBend || 0)) * (1 - Math.exp(-19*dt));
    var cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
    var a = 2*Math.PI*k.procPhase, idle = (1-stand)*(1-c);
    var lift = g.lift || 0, coil = g.coil || 0, stretch = g.stretch || 0;
    var wag = .05*(s.tailTip + (g.tailTip || 0))*soft*(1-c), perk = soft*(g.play*.12 - .09*(g.hug || 0));
    k.inner.scale.y = 1 - k.crouch*.23 - c*.21;
    k.body.position.y = .24 - c*.044 + soft*(.007*(s.breath + (g.breath || 0))*idle +
      .009*stand*Math.sin(2*a) - .036*coil - .018*stretch);
    k.body.position.x = .042*(g.wiggle || 0)*soft;
    k.body.rotation.set(.13*coil*soft, 0, .042*stand*Math.sin(a)*soft);
    k.body.rotation.x += .045*trot;
    if (action) k.body.rotation.z += action.spine*soft;
    for (var i = 0; i < 4; i++) {
      var leg = k.legs[i], ph = (k.procPhase + (i%2 ? .5 : 0) + (i>=2 ? .25 : 0))%1;
      var u = Math.max(0, (ph-.6)/.4);
      // Aim for the midpoint of the next support arc, then hold the
      // footprint in island space until the paw rolls into its next swing.
      var span = .32*(.30 - ph + u*u*u*(10 + u*(6*u-15)));
      var angle = span*k.procBend, stride = span*(1 - .19*Math.abs(k.procBend));
      var x = leg.position.x, z = i < 2 ? .15 : -.15;
      var px = x*Math.cos(angle) + z*Math.sin(angle) + stride*Math.sin(angle/2);
      var pz = z*Math.cos(angle) - x*Math.sin(angle) + stride*Math.cos(angle/2);
      if (stand === 0 || ph > .8 || ph < leg.lastPhase) leg.planted = false;
      leg.lastPhase = ph;
      if (stand === 1 && ph < .6 && !leg.planted) {
        leg.printX = k.x + k.size*(px*cy + pz*sy);
        leg.printZ = k.z + k.size*(pz*cy - px*sy);
        leg.planted = true;
      }
      if (leg.planted) {
        var wx = (leg.printX-k.x)/k.size, wz = (leg.printZ-k.z)/k.size;
        var hold = 1 - P.smooth(.54, .8, ph);
        px += (wx*cy - wz*sy - px)*hold;
        pz += (wx*sy + wz*cy - pz)*hold;
      }
      // Resolve both lateral and forward reach about the hip. A collision
      // push-out can displace the actor farther than the length of the leg.
      var dx = px-x, dz = pz-z, reach = stand*.14/Math.max(.14, Math.hypot(dx, dz));
      var roll = Math.asin(dx*reach/.16), cr = Math.cos(roll);
      var swing = stand*.029*Math.pow(Math.sin(Math.PI*u), 2);
      // Limit the shorter rigid legs to a cheek-height arc.
      var bat = soft*Math.min(1.35 - .45*k.crouch, i === 0 ? g.left : i === 1 ? g.right : 0);
      var pitch = -Math.asin(dz*reach/(.16*cr)) - 1.25*bat;
      leg.rotation.set(pitch, 0, roll);
      var vertical = cr*Math.cos(pitch), tilt = Math.sqrt(Math.max(0, 1 - vertical*vertical));
      leg.position.y = Math.max(.16, .16*vertical + .05*tilt) + swing + .027*bat;
      leg.position.z = z + (i < 2 ? .043*stretch*soft : 0);
      leg.scale.y = 1 - c*.68;
      leg.position.y *= leg.scale.y;
    }
    var focus = 1 - Math.max(g.play, g.hug || 0, holdStand);
    k.head.position.set(c*.17-k.body.position.x, .226 - c*.17 - k.crouch*.09 - .034*stretch*soft, .142 - c*.03 + .044*lift);
    k.head.rotation.set(c*.45 + soft*(g.pitch + s.pitch*focus - .08*(g.hug || 0)),
      c + soft*(g.yaw + s.yaw*idle*focus), c*.3 + soft*(idle*s.tilt + .17*(g.hug || 0) + (g.roll || 0)));
    k.head.rotation.x += .06*trot;
    k.head.position.z += .012*trot;
    if (action) {
      k.head.position.y -= .082*action.sniff*soft;
      k.head.position.z += (.044*action.sniff + .06*action.reachForward)*soft;
      if (action.boop && action.target) {
        k.head.position.y += (action.target.y - .412)*action.boop*soft;
        k.head.position.z += (action.target.z - .185 - k.head.position.z)*action.boop*soft;
      }
    }
    for (i = 0; i < 2; i++) {
      k.ears[i].rotation.x = -(g.fold || 0)*soft;
      k.ears[i].rotation.z = i ? (s.earR + (g.earR || 0))*soft+perk : (s.earL + (g.earL || 0))*soft-perk;
      k.eyes[i].scale.y = 1 - .95*Math.max(c, g.lid, s.blink);
    }
    // Kneading and interrupted swats can change the goal in a single tick.
    var target = Math.max(stand, g.play*.76, lift), old = k.tail.raised || 0;
    var raised = old + Math.max(-4*dt, Math.min(4*dt, target-old));
    unfoldTail(k.tail, raised);
    // Counter the chest pitch during the coil so the curled tip stays
    // above the grass when the shoulders drop.
    var tip = (.13*coil + .11*stretch)*soft*(1-raised);
    k.tail.rotation.set(-.055 - wag - tip + raised*((.1+.05*Math.sin(a-.8))*soft + .16*trot),
      wag, -.15*raised*Math.sin(2.7*t+k.phase)*soft, 'YXZ');
  }
