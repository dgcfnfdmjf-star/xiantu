/* One opaque surface per Blender primitive. One standing skin and its seated shape key. Both endpoints use the same
 * indexed UV charts. Each clone owns its pose and shares the template arrays. */
(function (window) {
  'use strict';
  var T = window.THREE, surfaces = new WeakMap();

  function geometryFor(index, parts, originals) {
    var part = parts[index], seated = originals[index].geometry, walk = part.geometry;
    var g = surfaces.get(walk);
    if (g) return g;
    g = new T.BufferGeometry();
    g.setIndex(walk.index);
    Object.keys(walk.attributes).forEach(function (name) { g.setAttribute(name, walk.attributes[name]); });
    g.morphAttributes = walk.morphAttributes;
    g.morphTargetsRelative = walk.morphTargetsRelative;
    g.setAttribute('l2SeatPosition', seated.attributes.position);
    g.setAttribute('l2SeatNormal', seated.attributes.normal);
    var anatomy = window.GardenCatPose.weights(g.attributes.l2SeatPosition, g.attributes.skinIndex, part.skeleton.bones);
    if (part.userData.charts || g.attributes.color) {
      // The curled tail grazes the seated right foot. Keep all pads and
      // digits rigidly together even when the tip swishes past them.
      for (var i = 0; i < anatomy.count; i++) {
        var name = part.skeleton.bones[g.attributes.skinIndex.getX(i)].name;
        if (/Paw/.test(name)) anatomy.setXYZW(i, 0, 0, /^Front/.test(name) ? Math.sign(g.attributes.position.getX(i)) : 0, 0);
      }
    }
    g.setAttribute('catAnatomy', anatomy);
    surfaces.set(walk, g);
    return g;
  }


  // Both rigid eyeballs use the coat's atlas. Append their vertices once per
  // template so an actor can draw its coat, eyes and blink in a single pass.
  // The stage uses its own iris shader and keeps the two GLB primitives.
  var joined = new WeakMap();
  function withEyes(body, eye, head, bones) {
    if (joined.has(body)) return joined.get(body);
    var g = new T.BufferGeometry(), offset = body.attributes.position.count;
    var iris = eye.geometry.attributes, n = iris.position.count, joint = bones.indexOf(head);
    Object.keys(body.attributes).forEach(function (name) {
      var a = body.attributes[name], size = a.itemSize;
      var data = new a.array.constructor((offset + n) * size);
      data.set(a.array);
      var extra = data.subarray(offset * size);
      if (name === 'position' || name === 'l2SeatPosition') {
        var origin = name === 'position' ? head.userData.stand : head.userData.seat;
        for (var j = 0; j < extra.length; j++) extra[j] = iris.position.array[j] + origin[j % 3];
      } else if (name === 'skinIndex' || name === 'skinWeight' || name === 'catAnatomy') {
        // Negative chest weight tags an iris. Its only influence is Head.
        for (var i = 0; i < n; i++) extra[i * size] = name === 'skinIndex' ? joint : name === 'skinWeight' ? 1 : -1;
      } else {
        extra.set(iris[name === 'l2SeatNormal' ? 'normal' : name].array);
      }
      g.setAttribute(name, new T.BufferAttribute(data, size, a.normalized));
    });
    g.attributes.catAnatomy.rest = g.attributes.l2SeatPosition;
    var ids = new Uint16Array(body.index.count + eye.geometry.index.count);
    ids.set(body.index.array);
    for (var i = 0; i < eye.geometry.index.count; i++) ids[body.index.count + i] = offset + eye.geometry.index.getX(i);
    g.setIndex(new T.BufferAttribute(ids, 1));
    joined.set(body, g);
    return g;
  }

  function blinkShader(shader, blink) {
    shader.uniforms.catBlink = blink;
    shader.vertexShader = 'uniform vec3 catBlink; varying float vIris;\n' + shader.vertexShader
      .replace('#include <skinning_vertex>', [
        'vIris = step(catAnatomy.x, -.5);',
        'vec3 seatedPoint = l2SeatPosition;',
        'float closeEye = vIris * catBlink.x;',
        'transformed.y += (catBlink.y - transformed.y) * closeEye;',
        'seatedPoint.y += (catBlink.z - seatedPoint.y) * closeEye;',
        '#include <skinning_vertex>'
      ].join('\n'))
      .replace('catSeatPoint(l2SeatPosition)', 'catSeatPoint(seatedPoint)');
    shader.fragmentShader = 'uniform vec3 catBlink; varying float vIris;\n' + shader.fragmentShader
      .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', [
        'if (vIris > .5) {',
        '  vec3 iris = mix(diffuseColor.rgb, outgoingLight, .27);',
        '  outgoingLight = mix(iris, vec3(.011,.007,.013), smoothstep(.47,.90,catBlink.x));',
        '}',
        'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
      ].join('\n'));
  }

  function materialFor(src, pose) {
    var m = src.clone(), previous = src.onBeforeCompile, key = src.customProgramCacheKey();
    m.onBeforeCompile = function (shader, renderer) {
      previous.call(m, shader, renderer);
      shader.uniforms.catStand = pose.stand;
      shader.uniforms.catHead = pose.uHeadMatrix;
      shader.uniforms.catMotion = pose.uMotion;
      shader.uniforms.catEars = pose.uEars;
      shader.uniforms.catPaws = pose.uPaws;
      shader.uniforms.catTorso = pose.uTorso;
      shader.vertexShader = 'uniform float catStand;\nattribute vec3 l2SeatPosition;\nattribute vec3 l2SeatNormal;\n' +
        window.GardenCatPose.vertexShader + '\n' + shader.vertexShader
          .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nif (catStand < 1.) objectNormal = mix(catSeatNormal(l2SeatPosition, l2SeatNormal), objectNormal, catStandAt(l2SeatPosition));')
          .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nif (catStand < 1.) transformed = mix(catSeatPoint(l2SeatPosition), transformed, catStandAt(l2SeatPosition));');
      if (window.GardenCatFur && window.GardenCatFur.patchBaseMaterial) window.GardenCatFur.patchBaseMaterial(shader, renderer);
      if (pose.blink) blinkShader(shader, pose.blink);
    };
    m.customProgramCacheKey = function () { return key + (pose.blink ? '|garden-cat-iris' : '|garden-cat-pose-fur'); };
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
    var pose = { bones: bones, head: head, body: bones.Body, tailRoot: bones.TailRoot, tailMid: bones.TailMid, tailTip: bones.TailTip,
      stand: { value: 0 }, uPaws: { value: new T.Vector4(0,0,0,0) }, uTorso: { value: new T.Vector4(0,0,0,0) },
      uMotion: { value: new T.Vector4(0, 0, 0, 0) }, uEars: { value: new T.Vector2() }, uHeadMatrix: { value: new T.Matrix4() },
      parts: parts, face: [], eyes: [], materials: [], seatHead: new T.Object3D(), capturedHead: new T.Object3D() };
    head.updateMatrix();
    pose.inverseBindHead = head.matrix.clone().invert();
    shapes.setWalk(model, false);
    var seated = parts.map(function (p) { return { geometry: p.geometry, material: p.material, visible: p.visible }; });
    pose.original = seated;
    var eye = !owner.cutscene && parts.length === 1 && head.children.find(function (p) {
      return p.isMesh && p.userData.features && p.userData.features['Eye.L'] && p.material.map === parts[0].material.map;
    });
    if (eye) {
      if (!eye.geometry.boundingBox) eye.geometry.computeBoundingBox();
      var box = eye.geometry.boundingBox, line = (box.min.y + box.max.y) * .5 - .006;
      pose.blink = { value: new T.Vector3(0, head.userData.stand[1] + line, head.userData.seat[1] + line) };
    }
    var prepared;
    try {
      shapes.setWalk(model, true);
      prepared = parts.map(function (p, i) {
        var geometry = geometryFor(i, parts, seated);
        var material = materialFor(p.material, pose);
        pose.materials.push(material);
        return eye ? withEyes(geometry, eye, head, p.skeleton.bones) : geometry;
      });
    } catch (e) {
      pose.materials.forEach(function (m) { m.dispose(); });
      return null;
    } finally {
      shapes.setWalk(model, false);
    }
    parts.forEach(function (p, i) {
      p.geometry = prepared[i]; p.material = pose.materials[i];
      p.l2stand = pose.stand;
    });
    // Rigid eye/nose/whisker children use model-space coordinates offset by
    // the bind Head. Give them the same interpolated transform as the fur.
    pose.seatHead.name = 'CatPoseHead';
    head.parent.add(pose.seatHead);
    head.children.slice().forEach(function (part) {
      if (!part.isMesh || (owner.cutscene && /catchlight/i.test(part.name))) return;
      pose.seatHead.add(part); pose.face.push(part);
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
    if (eye) eye.visible = false;
    captureSeat(pose); blend(pose, 0);
    // Start the mixer from the true bind, not the offset cached for Seat.
    if (head.userData.stand) head.position.fromArray(head.userData.stand);
    if (!owner.cutscene && window.GardenCatFur && window.GardenCatFur.attachToPose) pose.shellFur = window.GardenCatFur.attachToPose(owner, pose);
    return pose;
  }

  function captureSeat(pose) {
    copyTransform(pose.capturedHead, pose.head);
    pose.head.updateMatrix();
    pose.uHeadMatrix.value.multiplyMatrices(pose.head.matrix, pose.inverseBindHead);
  }

  function blend(pose, stand) {
    pose.stand.value = stand;
    var face = pose.seatHead, walk = pose.head;
    copyTransform(face, pose.capturedHead);
    face.position.lerp(walk.position, stand); face.scale.lerp(walk.scale, stand); face.quaternion.slerp(walk.quaternion, stand);
  }

  function blink(pose, lid) {
    if (pose.blink) pose.blink.value.x = .96 * lid;
    if (pose.eyeLine === undefined) return;
    for (var i = 0; i < pose.eyes.length; i++) {
      var eye = pose.eyes[i], mesh = eye.mesh, open = 1 - .96 * lid;
      mesh.scale.y = eye.sy * open;
      mesh.position.y = eye.y + (pose.eyeLine - .006 - eye.y) * (1 - open);
      if (eye.shine) mesh.visible = lid < .45;
    }
  }

  function dispose(pose) {
    if (pose.shellFur && window.GardenCatFur && window.GardenCatFur.detachRig) {
      window.GardenCatFur.detachRig(pose.shellFur);
      pose.shellFur = null;
    }
    blink(pose, 0);
    pose.face.forEach(function (p) { if (pose.blink) p.visible = true; pose.head.add(p); });
    pose.head.parent.remove(pose.seatHead);
    if (pose.head.userData.seat) pose.head.position.fromArray(pose.head.userData.seat);
    pose.parts.forEach(function (p, i) {
      var original = pose.original[i];
      p.geometry = original.geometry; p.material = original.material; p.visible = original.visible;
      delete p.l2stand;
    });
    pose.materials.forEach(function (m) { m.dispose(); });
  }

  window.GardenCatSurface = { create: create, captureSeat: captureSeat, blend: blend, blink: blink, dispose: dispose };
})(window);
