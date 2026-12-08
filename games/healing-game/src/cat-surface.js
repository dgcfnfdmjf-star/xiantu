/* One opaque surface per Blender primitive. The authored seat and the corrected,
 * skinned Walk share topology and UVs, but have different bind coordinates. */
(function (window) {
  'use strict';
  var T = window.THREE, surfaces = new WeakMap();

  function limbWeights(part) {
    var g = part.geometry, joints = g.attributes.skinIndex, weights = g.attributes.skinWeight;
    var side = part.skeleton.bones.map(function (bone) {
      return /^Front/.test(bone.name) ? (/L$/.test(bone.name) ? -1 : 1) : 0;
    });
    var tail = part.skeleton.bones.map(function (bone) { return /^Tail/.test(bone.name); });
    var data = new Float32Array(joints.count*2);
    for (var i = 0; i < joints.count; i++) {
      data[2*i] = side[joints.getX(i)] * weights.getX(i) + side[joints.getY(i)] * weights.getY(i)
        + side[joints.getZ(i)] * weights.getZ(i) + side[joints.getW(i)] * weights.getW(i);
      data[2*i+1] = tail[joints.getX(i)] ? 1 : 0;
    }
    return new T.BufferAttribute(data, 2);
  }

  // Lifting either arm also uncovers surfaces on the chest, haunch, hind
  // foot and curled tail. Pose those socket rims with their seated neighbors.
  function seatedSockets(rest, part) {
    var attrs = part.geometry.attributes, p = new T.Vector3(), data = new Float32Array(attrs.position.count * 3);
    for (var i = 0; i < attrs.position.count; i++) {
      var bone = part.skeleton.bones[attrs.skinIndex.getX(i)].name;
      p.fromBufferAttribute(attrs.position, i);
      if (/^Tail/.test(bone)) {
        // Undo tuck_seated_caps.py's half-size inset about (0,.25,0).
        // The Walk tail has a different bind here, out behind the rump.
        p.fromBufferAttribute(rest.attributes.position, i).multiplyScalar(2); p.y -= .25;
      }
      p.toArray(data, i*3);
    }
    return new T.BufferAttribute(data, 3);
  }

  // The fused sculpt has indentations where the forelegs rest against belly
  // and thighs. Once those faces separate, shade each mass as a rounded form
  // on both sides of the old seam. Ellipsoid normals divide the offset from
  // the sculpt's center by its squared radii.
  function gestureNormals(part, position) {
    var a = part.geometry.attributes, joints = a.skinIndex, data = new Int8Array(position.count*3);
    var n = new T.Vector3(), original = new T.Vector3(), smooth = T.MathUtils.smoothstep;
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      var bone = part.skeleton.bones[joints.getX(i)].name, side = x < 0 ? -1 : 1, w = 1;
      original.fromBufferAttribute(a.normal,i).normalize();
      if (bone === 'Body') {
        var chest = smooth(y,.19,.47);
        n.set(x/.032, (y-.235-.12*chest)/.052, (z+.047-.055*chest)/.021);
        w = (1-smooth(y,.40,.54))*smooth(z,-.07,.055);
      } else if (/^Haunch/.test(bone)) {
        n.set((x-side*.137)/.0092,(y-.157)/.0205,(z+.027)/.0161);
      } else if (/^RearPaw/.test(bone)) {
        n.set((x-side*.162)/.0042,(y-.045)/.00185,(z-.054)/.0081);
      } else if (/^Front/.test(bone)) {
        var wrist = smooth(y,.056,.105);
        n.set((x-side*.076)/.0026, (1-wrist)*(y-.044)/.002 + Math.max(0,y-.32)/.008,
          (z-.165+wrist*(.04+.019*smooth(y,.10,.28)))/(.0058-.0031*wrist));
      } else w = 0;
      original.lerp(n.normalize(),w).normalize();
      data[i*3] = Math.round(127*original.x); data[i*3+1] = Math.round(127*original.y); data[i*3+2] = Math.round(127*original.z);
    }
    return new T.BufferAttribute(data,3,true);
  }

  function sharedAttributes(source) {
    var g = new T.BufferGeometry();
    g.setIndex(source.index);
    Object.keys(source.attributes).forEach(function (name) { g.setAttribute(name, source.attributes[name]); });
    g.morphAttributes = source.morphAttributes;
    g.morphTargetsRelative = source.morphTargetsRelative;
    return g;
  }

  function geometryFor(seated, part, pose) {
    var walk = part.geometry, variants = surfaces.get(walk);
    if (!variants) { variants = {}; surfaces.set(walk, variants); }
    var variant = pose.kitten ? 'kitten' : 'original';
    var base = variants[variant];
    if (!base) {
      base = sharedAttributes(walk);
      base.setAttribute('l2SeatPosition', seated.attributes.position);
      base.setAttribute('l2SeatNormal', seated.attributes.normal);
      var sockets = pose.kitten && /closures/.test(part.material.name) && seatedSockets(seated, part);
      if (sockets) base.setAttribute('catSocket', sockets);
      if (pose.kitten) {
        base.setAttribute('catLimb', limbWeights(part));
        if (part.material.map) base.setAttribute('catGestureNormal', gestureNormals(part, sockets || walk.attributes.position));
      }
      base.setAttribute('catAnatomy', window.GardenCatPose.weights(sockets || seated.attributes.position));
      variants[variant] = base;
    }
    if (!pose.coat || !part.material.map) return base;
    if (!variants[pose.coat]) {
      var painted = sharedAttributes(base);
      window.GardenKittenCoats.paint(painted, base.attributes.catSocket || seated.attributes.position, pose.coat);
      variants[pose.coat] = painted;
    }
    return variants[pose.coat];
  }

  function materialFor(src, pose) {
    var m = src.clone(), previous = src.onBeforeCompile, key = src.customProgramCacheKey();
    var defines = '';
    if (pose.kitten) {
      defines += '#define KITTEN_LIMBS\n';
      if (src.map) defines += '#define KITTEN_FUR\n';
      if (/closures/.test(src.name)) defines += '#define KITTEN_SOCKETS\n';
    }
    m.onBeforeCompile = function (shader, renderer) {
      previous.call(m, shader, renderer);
      shader.uniforms.catStand = pose.stand;
      shader.uniforms.catHead = pose.uHeadMatrix;
      shader.uniforms.catMotion = pose.uMotion;
      shader.uniforms.catEars = pose.uEars;
      if (pose.kitten) shader.uniforms.catKitten = pose.shape;
      shader.vertexShader = defines + `
        uniform float catStand;
        attribute vec3 l2SeatPosition, l2SeatNormal;
        #ifdef KITTEN_LIMBS
          uniform vec4 catKitten;
          attribute vec2 catLimb;
        #endif
        #ifdef KITTEN_FUR
          attribute vec3 catGestureNormal;
        #endif
        #ifdef KITTEN_SOCKETS
          attribute vec3 catSocket;
        #endif
      ` + window.GardenCatPose.vertexShader + '\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          float blend = catStand;
          vec3 seat = l2SeatPosition, seatN = l2SeatNormal;
          #ifdef KITTEN_LIMBS
            bool turnTail = catLimb.y > .5 && catStand > 0. && catStand < 1.;
            float reach = max(catKitten.x, catKitten.y);
            blend = turnTail ? 1. : mix(catStand, 1., dot(catKitten.xy, vec2(max(-catLimb.x,0.), max(catLimb.x,0.))));
            #ifdef KITTEN_SOCKETS
              seat = mix(seat, catSocket, reach);
              seatN = mix(seatN, normal, reach);
            #endif
            #ifdef KITTEN_FUR
              float softArm = (1.-catStand)*reach;
              seatN = mix(seatN, catGestureNormal, softArm);
              objectNormal = mix(objectNormal, catGestureNormal, softArm);
            #endif
            if (turnTail) objectNormal = mix(catSeatNormal(seat,seatN), objectNormal, catStand);
          #endif
        `)
        .replace('#include <skinnormal_vertex>', `
          #include <skinnormal_vertex>
          if (blend < 1.) objectNormal = mix(catSeatNormal(seat,seatN), objectNormal, blend);
        `)
        .replace('#include <skinning_vertex>', `
          #ifdef KITTEN_LIMBS
            if (turnTail) transformed = mix(catSeatPoint(seat), transformed, catStand);
          #endif
          #include <skinning_vertex>
          if (blend < 1.) transformed = mix(catSeatPoint(seat), transformed, blend);
          #ifdef KITTEN_LIMBS
            transformed.y -= catKitten.z * smoothstep(.04,.30,transformed.y);
          #endif
        `);
    };
    m.customProgramCacheKey = function () { return key + '|garden-cat-pose' + defines; };
    if (pose.coat && (m.map || /hind shins/i.test(m.name))) window.GardenKittenCoats.material(m, pose.coat);
    return m;
  }

  function copyTransform(to, from) {
    to.position.copy(from.position); to.quaternion.copy(from.quaternion); to.scale.copy(from.scale);
  }

  function create(owner) {
    var model = owner.catModel, parts = [], bones = {}, shapes = window.GardenCatGeometry;
    if (!model || !shapes) return null;
    model.traverse(function (node) {
      if (node.isBone) bones[node.name.replace(/[^a-zA-Z]/g, '')] = node;
      if (node.isSkinnedMesh && !Array.isArray(node.material)) parts.push(node);
    });
    var head = bones.Head;
    if (!head || !bones.Body || !bones.TailRoot || !bones.FrontPawL || !bones.FrontPawR ||
        !bones.FrontLowerL || !bones.FrontLowerR || !parts.length) return null;
    if (owner.l2Kitten && (!bones.FrontUpperL || !bones.FrontUpperR)) return null;
    var coat = owner.l2Kitten && owner.kind.id;
    var pose = { kitten: !!owner.l2Kitten, coat: coat === 'white' || coat === 'glow' ? coat : null, shape: { value: new T.Vector4(0,0,0,0) },
      bones: bones, head: head, body: bones.Body, tailRoot: bones.TailRoot, tailMid: bones.TailMid, tailTip: bones.TailTip,
      stand: { value: 0 }, uMotion: { value: new T.Vector4(0, 0, 0, 0) }, uEars: { value: new T.Vector2() }, uHeadMatrix: { value: new T.Matrix4() },
      parts: parts, face: [], eyes: [], materials: [], seatHead: new T.Object3D(), capturedHead: new T.Object3D() };
    head.updateMatrix();
    pose.inverseBindHead = head.matrix.clone().invert();
    shapes.setWalk(model, false);
    var seated = parts.map(function (p) { return { geometry: p.geometry, material: p.material, visible: p.visible }; });
    pose.original = seated;
    var prepared;
    try {
      shapes.setWalk(model, true);
      prepared = parts.map(function (p, i) {
        var geometry = geometryFor(seated[i].geometry, p, pose), material = materialFor(p.material, pose);
        pose.materials.push(material);
        return geometry;
      });
    } catch (e) {
      pose.materials.forEach(function (m) { m.dispose(); });
      return null;
    } finally {
      shapes.setWalk(model, false);
    }
    parts.forEach(function (p, i) {
      p.geometry = prepared[i]; p.material = pose.materials[i];
      p.l2stand = pose.stand; p.l2seatVisible = seated[i].visible;
    });
    // Rigid eye/nose/whisker children use model-space coordinates offset by
    // the bind Head. Give them the same interpolated transform as the fur.
    pose.seatHead.name = 'CatPoseHead';
    head.parent.add(pose.seatHead);
    head.children.slice().forEach(function (part) {
      if (!part.isMesh || (owner.cutscene && /catchlight/i.test(part.name))) return;
      pose.seatHead.add(part); pose.face.push(part);
      if (pose.coat && /Cat eyes/i.test(part.material.name)) window.GardenKittenCoats.iris(part, pose.coat);
      if (!owner.cutscene && /eye|catchlight/i.test(part.name)) {
        var shine = /catchlight/i.test(part.name);
        if (!shine) {
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          var bb = part.geometry.boundingBox;
          pose.eyeLine = part.position.y + part.scale.y * (bb.min.y + bb.max.y) * .5;
        }
        pose.eyes.push({ mesh: part, y: part.position.y, sy: part.scale.y, shine: shine });
      }
    });
    captureSeat(pose); blend(pose, 0);
    return pose;
  }

  function captureSeat(pose) {
    copyTransform(pose.capturedHead, pose.head);
    pose.head.updateMatrix();
    pose.uHeadMatrix.value.multiplyMatrices(pose.head.matrix, pose.inverseBindHead);
  }

  function blend(pose, stand) {
    pose.stand.value = stand;
    var shape = pose.shape.value, arms = shape.x > 0 || shape.y > 0;
    shape.z = pose.kitten ? .035 * stand + .012 * Math.sin(Math.PI * stand) : 0;
    for (var i = 0; i < pose.parts.length; i++) {
      var p = pose.parts[i];
      p.visible = p.l2seatVisible || stand > 0 || (arms && /closures/.test(p.material.name));
    }
    var face = pose.seatHead, walk = pose.head;
    copyTransform(face, pose.capturedHead);
    face.position.lerp(walk.position, stand); face.scale.lerp(walk.scale, stand); face.quaternion.slerp(walk.quaternion, stand);
    face.position.y -= shape.z;
  }

  function blink(pose, lid) {
    if (pose.eyeLine === undefined) return;
    for (var i = 0; i < pose.eyes.length; i++) {
      var eye = pose.eyes[i], mesh = eye.mesh, open = 1 - .96 * lid;
      mesh.scale.y = eye.sy * open;
      mesh.position.y = eye.y + (pose.eyeLine - eye.y) * (1 - open);
      if (eye.shine) mesh.visible = lid < .90;
    }
  }

  function dispose(pose) {
    blink(pose, 0);
    pose.face.forEach(function (p) { pose.head.add(p); });
    pose.head.parent.remove(pose.seatHead);
    pose.parts.forEach(function (p, i) {
      var original = pose.original[i];
      p.geometry = original.geometry; p.material = original.material; p.visible = original.visible;
      delete p.l2stand; delete p.l2seatVisible;
    });
    pose.materials.forEach(function (m) { m.dispose(); });
  }

  window.GardenCatSurface = { create: create, captureSeat: captureSeat, blend: blend, blink: blink, dispose: dispose };
})(window);
