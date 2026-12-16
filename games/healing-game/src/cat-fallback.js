  /* Procedural kittens in kittens.js. Snowball and Starlight always use these
   * meshes. The four Blender coats use them while loading or on a failed load.
   * All geometry, vertex washes and eye textures are shared across instances. */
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
    function curve(points, segments, radius) {
      return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(function (a) {
        return new T.Vector3(a[0], a[1], a[2]);
      })), segments, radius, 8, false);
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
