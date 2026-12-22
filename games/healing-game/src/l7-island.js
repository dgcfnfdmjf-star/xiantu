/* The meadow belongs to the island. The film borrows the same reel, paper,
 * cat rigs and breeze. Only the flight plane is fitted to the visible sky. */
(function (window) {
  'use strict';
  window.SpringIsland = function (H, reduced) {
    var T = H.THREE, camera = H.camera, group = new T.Group(), tmp = new T.Vector3(), rotation = new T.Quaternion();
    var warm = new T.Color(0xffd48a), saved = [], hidden = [], baseZoom, fog = new T.Color(0xd8a8bc), catShade = null;
    group.name = 'spring-meadow'; group.visible = false; H.island.add(group);
    function mesh(parent, geo, material, x, y, z) {
      var m = new T.Mesh(geo, material);
      parent.add(m); m.position.set(x || 0, y || 0, z || 0); return m;
    }
    function lit(color, emissive) { return new T.MeshLambertMaterial({ color: color, emissive: emissive || 0 }); }
    function flat(color) { return new T.MeshBasicMaterial({ color: color }); }
    function halo(root, color, size, opacity) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: color, transparent: true, opacity: opacity,
        depthWrite: false, blending: T.AdditiveBlending }));
      root.add(s); s.scale.setScalar(size); return s;
    }
    function shadow(parent, size) {
      var m = mesh(parent, new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({
        color: 0x412d50, map: H.glowTex, transparent: true, opacity: .55, depthWrite: false }), 0, .012, 0);
      m.rotation.x = -Math.PI / 2; return m;
    }
    function face(obj) {
      group.getWorldQuaternion(rotation).invert().multiply(camera.quaternion);
      obj.quaternion.copy(rotation);
    }
    function project(obj) {
      obj.getWorldPosition(tmp).project(camera);
      return { x: (tmp.x + 1) * innerWidth / 2, y: (1 - tmp.y) * innerHeight / 2 };
    }
    function place(obj, x, y, depth, size) {
      // Join the 2D Verlet plane to the real world at the reel's camera depth.
      var scale = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / innerHeight;
      tmp.set(x * 2 / innerWidth - 1, 1 - y * 2 / innerHeight, .5).applyMatrix4(camera.projectionMatrixInverse);
      tmp.multiplyScalar(-depth / tmp.z).applyMatrix4(camera.matrixWorld);
      obj.position.copy(group.worldToLocal(tmp));
      if (size) { obj.scale.setScalar(size * scale); face(obj); }
    }
    function recolor(c, value) { saved.push([c, c.clone()]); c.setHex(value); }
    function show() {
      if (group.visible) return;
      group.visible = true; baseZoom = camera.zoom; window.GardenFlora.season('spring');
      var tints = { 0xa9dcb2: 0x82bb94, 0xe6b8a2: 0x996b83, 0xc6a0c0: 0x826491, 0x86c993: 0x588964,
        0xffc4d8: 0xff98af, 0xffd3e2: 0xffc8b4, 0xf7b6cf: 0xf691b5, 0xc4e8ff: 0x81c9df };
      function touch(obj) {
        var c = obj.material && obj.material.color;
        if (c && tints[c.getHex()]) recolor(c, tints[c.getHex()]);
      }
      H.island.children.forEach(function (obj) {
        if (obj.isMesh) touch(obj);
        if (obj.position.x === H.TREE.x && obj.position.z === H.TREE.z) obj.traverse(touch);
      });
      H.scene.children.forEach(function (light) {
        if (light.isHemisphereLight) { recolor(light.color, 0xffdfeb); recolor(light.groundColor, 0x896692); }
        if (light.isDirectionalLight) recolor(light.color, 0xffcca1);
      });
      H.flowers.forEach(function (f) {
        if (f.root && f.root.visible && Math.abs(f.root.position.x) < 1.6 && Math.abs(f.root.position.z - 2.2) < 1) {
          hidden.push(f.root); f.root.visible = false;
        }
      });
    }
    function restoreCamera() {
      camera.clearViewOffset(); camera.zoom = baseZoom; camera.updateProjectionMatrix();
    }
    function hide() {
      if (!group.visible) return;
      if (catShade) catShade.hide();
      cats.forEach(function (c) {
        c.lastTime = null; c.wasHelping = false; c.playCues = null; c.cueBase = null; c.cueCarry = null;
        if (c.owner) delete c.owner.catAction;
      });
      group.visible = false; restoreCamera();
      saved.forEach(function (p) { p[0].copy(p[1]); }); saved = []; window.GardenFlora.season('');
      hidden.forEach(function (o) { o.visible = true; }); hidden = [];
    }
    var wood = lit(0x9a5937, 0x391804), gold = lit(0xf3ad5a, 0x693411), coral = lit(0xf66568, 0x681024);
    var reel = new T.Group(); group.add(reel); reel.position.set(0, .65, 2.35);
    mesh(reel, new T.CylinderGeometry(.07, .085, .42, 8), wood, 0, -.2);
    mesh(reel, new T.CylinderGeometry(.12, .12, .32, 12), lit(0xffdda8, 0x5f3311)).rotation.z = Math.PI / 2;
    [-1, 1].forEach(function (s) { mesh(reel, new T.CylinderGeometry(.18, .18, .048, 12), coral, s * .16).rotation.z = Math.PI / 2; });
    var cats = ['orange', 'calico'].map(function (kind, i) {
      var root = new T.Group(), fallback = new T.Group(), cm = window.GardenCatModels;
      var c = { root: root, owner: null, kind: kind };
      root.name = 'spring-' + kind; root.position.set(i ? .9 : -.9, H.TOP_Y, 2.25);
      root.rotation.y = i ? -.48 : .48; group.add(root);
      root.add(fallback);
      var fur = lit(i ? 0xffead2 : 0xf39b52, 0x381f16);
      mesh(fallback, new T.SphereGeometry(.24, 10, 8), fur, 0, .27).scale.set(1, 1.2, 1.25);
      mesh(fallback, new T.SphereGeometry(.21, 10, 8), fur, 0, .55, .13);
      [-1, 1].forEach(function (s) {
        mesh(fallback, new T.ConeGeometry(.08, .19, 4), i && s < 0 ? wood : fur, s * .12, .77, .13).rotation.z = -s * .28;
        mesh(fallback, new T.SphereGeometry(.022, 6, 5), flat(0x442c36), s * .08, .56, .32);
      });
      mesh(fallback, new T.TorusGeometry(.18, .045, 6, 12, 3.3), fur, -.18, .19, -.13).rotation.z = 2.35;
      if (cm && cm.snowCat) cm.snowCat(kind, root, .98, i ? 3.6 : .6).then(function (owner) {
        if (owner) { c.owner = owner; fallback.visible = false; }
      });
      return c;
    });
    // A scatter of tiny daisies, batched into two draws. Keep the work area and pond clear.
    var blossoms = [], dummy = new T.Object3D(), seed = 371;
    function random() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    for (var j = 0; j < 82; j++) {
      var a = random() * 6.28, r = 1.6 + random() * 3.05, x = r * Math.cos(a), z = r * Math.sin(a);
      if (Math.hypot(x - H.POND.x, z - H.POND.z) < 1.2 || Math.abs(x) < 1.7 && z > 1 || !window.GardenClip.groundClear(x, z, .08)) continue;
      var tall = .08 + .15 * random();
      if (window.GardenFlora.open(x, z, .08)) blossoms.push([x, z, tall]); // none growing out of a boulder
    }
    var stems = new T.InstancedMesh(new T.CylinderGeometry(.014, .023, 1, 4), lit(0x47774c), blossoms.length);
    var petals = new T.InstancedMesh(new T.SphereGeometry(.06, 5, 3), lit(0xffffff, 0x41201c), blossoms.length * 5);
    blossoms.forEach(function (p, i) {
      dummy.position.set(p[0], H.TOP_Y + p[2] / 2, p[1]); dummy.scale.set(1, p[2], 1); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(1, .64, 1);
      for (var k = 0; k < 5; k++) {
        dummy.position.set(p[0] + .065 * Math.cos(k * 1.257), H.TOP_Y + p[2], p[1] + .065 * Math.sin(k * 1.257));
        dummy.updateMatrix(); petals.setMatrixAt(i * 5 + k, dummy.matrix);
        petals.setColorAt(i * 5 + k, new T.Color([0xff7d93, 0xffc34f, 0xffe8da][i % 3]));
      }
    });
    group.add(stems, petals);
    // Loose banks of painted cloud behind the garden, in the same space as the floaters.
    var cloudMap = document.createElement('canvas'); cloudMap.width = 384; cloudMap.height = 144;
    var wash = cloudMap.getContext('2d'), clouds = [];
    for (i = 0; i < 48; i++) {
      var cx = 45 + 288 * random(), cy = 85 - Math.sin((cx - 45) / 288 * Math.PI) * random() * 44;
      var radius = 17 + random() * 36, g = wash.createRadialGradient(cx, cy, 0, cx, cy, radius);
      g.addColorStop(0, 'rgba(255,249,232,.39)'); g.addColorStop(.6, 'rgba(255,229,217,.22)'); g.addColorStop(1, 'rgba(245,195,211,0)');
      wash.fillStyle = g; wash.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    var cloudTex = new T.CanvasTexture(cloudMap);
    for (i = 0; i < 10; i++) {
      var cloud = new T.Sprite(new T.SpriteMaterial({ map:cloudTex, transparent:true, opacity:i%2 ? .64 : .42, depthWrite:false }));
      cloud.scale.set(11 + i % 4, 4.2, 1); clouds.push(cloud); group.add(cloud);
    }
    function cloudBank(t) {
      var azimuth = Math.atan2(camera.position.x, camera.position.z);
      clouds.forEach(function (cloud, i) {
        var angle = i * Math.PI / 5 + .19 + t * .008;
        cloud.visible = Math.cos(angle - azimuth) < -.18;
        cloud.position.set(15 * Math.sin(angle), -5.3 + Math.sin(4.9 * i) * 5.8, 15 * Math.cos(angle));
      });
    }
    var seedGeo = new T.BufferGeometry(), positions = new Float32Array(60 * 3), offsets = [];
    for (var i = 0; i < 60; i++) offsets.push([random() * 16, random() * 9, random() * 8 - 4]);
    seedGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
    var seeds = new T.Points(seedGeo, new T.PointsMaterial({ color: 0xfff3c0, map: H.glowTex, size: .19,
      transparent: true, opacity: .88, depthWrite: false, blending: T.AdditiveBlending }));
    seeds.frustumCulled = false; group.add(seeds);
    // Sitting-only L7 choreography: gaze first, ears follow, single paw last.
    // Orange leads around the 16 s handoff with a tail-tip flick; calico relays at 21 s.
    var FILM_CUES = [
      [
        { kind: 'A1', startTime: 14.6, duration: 1.8, side: 1, seed: .6 },
        { kind: 'A5', startTime: 18.4, duration: 1.2, side: -1, seed: .6 },
        { kind: 'A2', startTime: 26.6, duration: 2.1, side: 1, seed: .6 }
      ],
      [
        { kind: 'A1', startTime: 19.5, duration: 1.45, side: -1, seed: 3.6 },
        { kind: 'A1', startTime: 26.5, duration: 1.6, side: -1, seed: 3.6 }
      ]
    ];
    function playCueAt(c, i, t, isHelping) {
      if (reduced || t <= 0) return null;
      if (isHelping && !c.wasHelping) {
        c.playCues = i === 0
          ? [{ kind: 'A1', startTime: t, duration: 1.4, side: 1, seed: .6 },
             { kind: 'A5', startTime: t + 1.6, duration: 1.2, side: -1, seed: .6 }]
          : [{ kind: 'A1', startTime: t, duration: 1.4, side: -1, seed: 3.6 }];
      }
      c.wasHelping = isHelping;
      if (c.playCues && t < c.playCues[c.playCues.length - 1].startTime + c.playCues[c.playCues.length - 1].duration) {
        return c.playCues;
      }
      var slot = Math.floor(t / 10), start = slot * 10 + 1.5;
      if (slot % 2 !== i) return null;
      if (i === 0) return [{ kind: slot % 4 === 0 ? 'A1' : 'A5', startTime: start, duration: slot % 4 === 0 ? 1.6 : 1.1, side: slot % 4 === 0 ? 1 : -1, seed: .6 }];
      return [{ kind: 'A1', startTime: start, duration: 1.5, side: -1, seed: 3.6 }];
    }
    function breeze(t, wind, helping, film) {
      // Both kittens follow the kite. Use their local right vector for
      // azimuth, so crossing behind them never flips a neck by 180 degrees.
      cats.forEach(function (c, i) {
        var o = c.owner;
        if (!o) return;
        var yaw = 0, pitch = 0, interest = 0;
        if (kite.visible && !reduced) {
          var d = tmp.copy(kite.position).sub(c.root.position), a = c.root.rotation.y;
          var side = d.x * Math.cos(a) - d.z * Math.sin(a), range = Math.hypot(d.x, d.z);
          yaw = .48 * Math.atan2(side, .4 + .6 * range);
          pitch = -Math.min(.4, Math.max(0, Math.atan2(d.y - .68, range) * .52));
          if (film) {
            // The hand-off is sampled from the score, including backward seeks.
            var start = 16 + i * 5, ease = T.MathUtils.smoothstep;
            interest = ease(t, start - .3, start + .3) * (1 - ease(t, start + 4.7, start + 5.3));
          } else interest = i === helping ? 1 : 0;
        }
        // Gameplay targets can change on every pointer event.
        var follow = film || c.lastTime == null || t < c.lastTime ? 1 : 1 - Math.exp(-9 * (t - c.lastTime));
        c.lastTime = film ? null : t;
        o.catLookYaw = T.MathUtils.lerp(o.catLookYaw || 0, yaw, follow);
        o.catLookPitch = T.MathUtils.lerp(o.catLookPitch || 0, pitch, follow);
        o.catInterest = T.MathUtils.lerp(o.catInterest || 0, interest, follow);
        var cues = film ? FILM_CUES[i] : playCueAt(c, i, t, i === helping);
        if (film) c.cueCarry = null;
        else {
          // Gameplay: when the cue list changes or ends mid-cue, retract the outgoing cue over .12 s
          // instead of snapping the pose in one frame.
          var prev = c.cueBase || null, same = prev === cues;
          if (!same && prev && cues && prev.length === cues.length) same = prev.every(function (a, j) { return a.kind === cues[j].kind && a.startTime === cues[j].startTime; });
          var carry = (c.cueCarry || []).filter(function (a) { return t < a.end; });
          if (!same) (prev || []).forEach(function (a) {
            var dur = a.duration === undefined ? 2 : a.duration;
            if (t >= a.startTime && t < a.startTime + dur) carry.push(Object.assign({}, a, { cut: t, end: t + .12 }));
          });
          c.cueCarry = carry.length ? carry : null;
          c.cueBase = cues;
          if (c.cueCarry) cues = c.cueCarry.concat(cues || []);
        }
        if (cues) o.catAction = cues;
        else delete o.catAction;
        o.state = 'idle';
        window.GardenCatMotion.step(o, false, 0, 0, t);
      });
      if (!catShade && window.GardenCatShade) catShade = window.GardenCatShade.create(group, 0x412d50, { tag: 'l7-play' });
      if (catShade) {
        catShade.begin();
        cats.forEach(function (c) { catShade.addCat(c.root, c.owner || c, H.TOP_Y, { scale: 0.92 }); });
        catShade.end();
      }
      seeds.visible = !reduced;
      if (reduced) return;
      for (var i = 0; i < offsets.length; i++) {
        var p = offsets[i];
        positions[3 * i] = (p[0] + 32 + wind * (1 + i % 3 * .23)) % 16 - 8;
        positions[3 * i + 1] = .45 + p[1] + .26 * Math.sin(i + t); positions[3 * i + 2] = p[2];
      }
      seedGeo.attributes.position.needsUpdate = true;
    }
    function bamboo() {
      var g = new T.Group();
      [[0, .56, .4, 0], [.4, 0, 0, -.56], [0, -.56, -.4, 0], [-.4, 0, 0, .56], [0, .56, 0, -.56], [-.4, 0, .4, 0]].forEach(function (v) {
        var dx = v[2] - v[0], dy = v[3] - v[1];
        mesh(g, new T.CylinderGeometry(.013, .013, Math.hypot(dx, dy), 6), wood, (v[0] + v[2]) / 2, (v[1] + v[3]) / 2).rotation.z = -Math.atan2(dx, dy);
      });
      return g;
    }
    var tex = new T.TextureLoader().load(window.HGL7Art.kite);
    var paper = new T.MeshBasicMaterial({ color: 0xffffff, map: tex, transparent: true, alphaTest: .05, side: T.DoubleSide });
    function sheet() {
      var g = new T.Group();
      // A bamboo silhouette remains if the paper texture is unavailable.
      var base = mesh(g, new T.PlaneGeometry(.67, .67), lit(0xffba8a, 0x81401a), 0, 0, -.012);
      base.rotation.z = Math.PI / 4; base.scale.setScalar(.81);
      mesh(g, new T.PlaneGeometry(1.08, 1.36), paper);
      return g;
    }
    function bow() {
      var g = new T.Group();
      [-1, 1].forEach(function (s) {
        var m = mesh(g, new T.TorusGeometry(.19, .06, 6, 16), coral, s * .21, .065);
        m.scale.set(1.22, .72, 1); m.rotation.z = .35 * s;
        mesh(g, new T.BoxGeometry(.125, .4, .04), coral, .12 * s, -.16).rotation.z = s * .52;
      });
      mesh(g, new T.SphereGeometry(.105, 8, 5), gold, 0, 0, .04); return g;
    }
    var parts = [bamboo(), sheet(), bow()].map(function (obj, i) {
      var stand = new T.Group(), point = [[-2.82, 1.16], [2.9, .98], [.15, -1.55]][i];
      group.add(stand); stand.position.set(point[0], H.TOP_Y, point[1]); stand.add(obj); obj.position.y = .84;
      var glow = halo(stand, 0xffc263, 2.12, .82); glow.position.y = .78;
      mesh(stand, new T.TorusGeometry(.43, .026, 6, 32), flat(0xffdb88), 0, .045).rotation.x = Math.PI / 2;
      shadow(stand, 1.24);
      return { root: stand, obj: obj, glow: glow };
    });
    var frame = bamboo(), leaf = sheet(), ribbon = bow(), kite = sheet();
    var knot = bow(); kite.add(knot); knot.scale.setScalar(.24); knot.position.set(0, -.50, .04);
    group.add(frame, leaf, ribbon, kite);
    var star = new T.Group(), shape = new T.Shape();
    for (i = 0; i < 8; i++) {
      var rad = i % 2 ? .19 : .53, sx = Math.sin(i * Math.PI / 4) * rad, sy = Math.cos(i * Math.PI / 4) * rad;
      if (i) shape.lineTo(sx, sy); else shape.moveTo(sx, sy);
    }
    shape.closePath(); mesh(star, new T.ShapeGeometry(shape), flat(0xfff3a5)); halo(star, 0xffb14a, 3.1, .82); group.add(star);
    var progress = mesh(star, new T.TorusGeometry(.67, .039, 6, 64), flat(0xffdf82));
    var rings = [];
    for (i = 0; i < 5; i++) {
      var ring = new T.Group(); group.add(ring);
      mesh(ring, new T.TorusGeometry(1.02, .105, 6, 48), flat(0xa45967));
      mesh(ring, new T.TorusGeometry(1, .07, 6, 48), flat(0xffedaf), 0, 0, .065);
      halo(ring, 0xffd38b, 3.65, .28);
      var bead = mesh(ring, new T.OctahedronGeometry(.17), flat(0xfff8d2), 0, 1, .08);
      halo(bead, 0xffd784, 1.45, .87); rings.push(ring);
    }
    var holder = {position:new T.Vector3()};
    var path = new T.BufferGeometry(), coords = new Float32Array(15 * 3);
    path.setAttribute('position', new T.BufferAttribute(coords, 3));
    var line = new T.Line(path, new T.LineBasicMaterial({color: 0xffecbb})); line.frustumCulled = false; group.add(line);
    var tail = [];
    for (i = 0; i < 6; i++) tail.push(mesh(group, new T.SphereGeometry(1, 6, 4), i % 2 ? gold : coral));
    function trail(at, size, t, angle) {
      kite.position.copy(at); kite.scale.setScalar(size); face(kite); kite.rotateZ(angle);
      for (var i = 0; i < tail.length; i++) {
        var seg = tail[i], u = (i + 1) / 6;
        seg.position.copy(at); seg.position.y -= size * (.51 + .72 * u);
        seg.position.x += size * (.15 * Math.sin(4 * u + t * 2.3) * u + angle * .55);
        seg.scale.set(.045 * size, .093 * size, .03 * size);
      }
    }
    function pose(t, pos, light) {
      clouds.forEach(function (c) { c.visible = false; });
      frame.visible = leaf.visible = ribbon.visible = progress.visible = false;
      parts.forEach(function (p) { p.root.visible = false; });
      rings.forEach(function (m) { m.visible = false; });
      kite.visible = line.visible = star.visible = true;
      tail.forEach(function (m) { m.visible = true; });
      star.position.copy(light); face(star); star.scale.setScalar(.86);
      trail(pos, 1.48, t, -.18 + Math.sin(t * 1.4) * .09);
      for (var i = 0; i < 15; i++) {
        var u = i / 14;
        tmp.copy(reel.position).lerp(pos, u); tmp.x += .22 * Math.sin(u * Math.PI) * Math.sin(.8 * t + u);
        tmp.y -= .46 * Math.sin(u * Math.PI); tmp.toArray(coords, 3 * i);
      }
      path.attributes.position.needsUpdate = true;
      breeze(t, t * .6, -1, true);
    }
    function burst(obj) {
      obj.getWorldPosition(tmp);
      for (var i = 0; i < (reduced ? 2 : 12); i++) {
        var a = i * Math.PI / 6;
        H.emitSpark(tmp.x, tmp.y, tmp.z, Math.sin(a) * .8, .6 + (i % 3) * .24, Math.cos(a) * .8, .85, .14, warm);
      }
    }
    function render(s, t, wind, rope, drag, dock, toggles) {
      var w = innerWidth, h = innerHeight, wide = w > h, flight = s.stage === 'soar' || s.stage === 'post';
      var mend = s.stage === 'mend', launch = s.stage === 'launch', gather = s.stage === 'gather';
      var bottom = wide && h < 500 ? h - 8 : dock.top - 10;
      var top = wide ? 14 : toggles.bottom + 12;
      var reelY = Math.min(bottom - (wide ? 60 : 88), h * (wide ? .73 : .74));
      var centerX = wide ? Math.min(w / 2, toggles.left - 168) : w / 2;
      var c = camera, scale = Math.min(w / 390, (reelY - top) / 426);
      c.zoom = baseZoom * (flight ? (wide ? .72 : .81) : 1);
      c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld();
      if (flight) {
        var a = project(reel);
        c.setViewOffset(w, h, a.x - centerX, a.y - reelY, w, h);
      }
      if (H.scene.fog) H.scene.fog.color.lerp(fog, .32);
      var depth = -reel.getWorldPosition(tmp).applyMatrix4(c.matrixWorldInverse).z;
      var near = depth * .72;
      parts.forEach(function (p, i) {
        p.root.visible = gather && s.items.indexOf(window.HGL7Rules.parts[i]) < 0;
        if (!p.root.visible) return;
        face(p.obj); p.obj.position.y = .87 + .07 * Math.sin(2 * t + i);
        p.glow.material.opacity = .65 + .18 * Math.sin(2.8 * t + i);
      });
      frame.visible = mend; leaf.visible = mend; ribbon.visible = mend && s.snapped;
      if (mend) {
        var size = Math.min(w * .30, h * .31, 142), y = wide ? h * .5 : Math.max(h * .49, top + size * .62);
        var fx = w / 2 - (s.snapped ? 0 : size * .64);
        place(frame, fx, y, near, size);
        place(leaf, drag ? drag.x : s.snapped ? fx : w / 2 + size * .64, drag ? drag.y : y, near * .98, size);
        if (s.snapped) place(ribbon, fx, y + size * .53, near * .96, size * .49);
      }
      kite.visible = launch || flight; line.visible = flight; star.visible = s.stage === 'post';
      tail.forEach(function (m) { m.visible = flight; });
      rings.forEach(function (m) { m.visible = false; });
      if (launch) {
        place(kite, w / 2, h * .44, near, Math.min(114, h * .22));
        kite.rotateZ(.16 * Math.sin(2 * t));
      }
      if (flight) {
        var xs = Math.max(.3, Math.min((wide ? (toggles.left - centerX - 24) * 2 : w) / 390, scale * 1.46));
        var ys = Math.max(.3, scale), px = function (x) { return centerX + (x - rope.ax) * xs; };
        var py = function (y) { return reelY + (y - rope.ay) * ys; };
        var target = rope.pickTarget(), k = rope.segs, unit = Math.max(.64, ys);
        rope.rings.forEach(function (p, i) {
          var m = rings[i]; m.visible = !p.hit;
          if (m.visible) {
            place(m, px(p.x), py(p.y), depth * .84, p.r * unit);
            m.children[1].material.color.setHex(target === p ? 0xffffd2 : 0xffc67f);
            m.children[2].material.opacity = target === p ? .52 : .19;
            m.children[3].visible = target === p;
          }
        });
        progress.visible = !s.done;
        if (star.visible) {
          var p = rope.star || {x:259, y:62, progress:0};
          place(star, px(p.x), py(p.y), depth * .83, 50 * unit);
          progress.geometry.setDrawRange(0, Math.floor(p.progress * 64) * 36);
        }
        for (var i = 0; i <= k; i++) {
          place(holder, px(rope.x[i]), py(rope.y[i]), depth * (1 - .22 * i / k));
          holder.position.toArray(coords, i * 3);
        }
        path.attributes.position.needsUpdate = true;
        place(kite, px(rope.x[k]), py(rope.y[k]), depth * .78, 78 * unit);
        kite.rotateZ(-rope.steer * .32 + .07 * Math.sin(2 * t));
        tail.forEach(function (m, i) {
          place(m, px(rope.x[k + i + 1]), py(rope.y[k + i + 1]) + 35 * unit, depth * .78);
          m.scale.set(.042, .083, .043).multiplyScalar(kite.scale.x);
        });
      }
      cloudBank(t); breeze(t, wind, rope.target ? (rope.target.x < rope.ax ? 0 : 1) : -1);
    }
    return {group: group, cats: cats, kite: kite, reel: reel, star: star, line: line, pose: pose,
      parts: parts, frame: frame, leaf: leaf, ribbon: ribbon, rings: rings, burst: burst, project: project,
      show: show, hide: hide, restoreCamera: restoreCamera, render: render};
  };
})(window);
