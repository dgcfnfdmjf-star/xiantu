/* One opaque surface per Blender primitive. The authored seat and the corrected,
 * skinned Walk share topology and UVs, but have different bind coordinates. */
(function (window) {
  'use strict';
  var T = window.THREE, surfaces = new WeakMap();

  // A cap can be watertight and still form a spike. Its tucked interior has
  // no seated counterpart. Interpolate it from the welded rim, identifying
  // UV copies by Walk position so each physical neighbour contributes once.
  function seatForelegCaps(g, walk, rest, bones, inner) {
    var edges = g.index, joints = g.attributes.skinIndex, nodes = new Map(), byIndex = [], free = [];
    for (var i = 0; i < walk.count; i++) {
      var joint = bones[joints.getX(i)].name;
      if (!/^Front/.test(joint)) continue;
      var key = [joint, walk.getX(i), walk.getY(i), walk.getZ(i)].join(',');
      var node = nodes.get(key);
      if (!node) {
        node = { first: i, copies: [], neighbours: new Set() };
        nodes.set(key, node);
        if (inner[i] && /^Front(Upper|Lower)/.test(joint)) free.push(node);
      }
      node.copies.push(i);
      byIndex[i] = node;
    }
    for (i = 0; i < edges.count; i++) {
      var v = byIndex[edges.getX(i)];
      if (!v) continue;
      var base = i - i % 3;
      for (var c = base; c < base + 3; c++) {
        var other = byIndex[edges.getX(c)];
        if (other && other !== v) v.neighbours.add(other.first);
      }
    }
    var p = new T.Vector3(), q = new T.Vector3();
    // Twelve interior points per coat. Solve once per shared geometry.
    for (var pass = 0; pass < 12; pass++) {
      free.forEach(function (v) {
        if (!v.neighbours.size) return;
        p.set(0, 0, 0);
        v.neighbours.forEach(function (j) { p.add(q.fromBufferAttribute(rest, j)); });
        p.divideScalar(v.neighbours.size);
        v.copies.forEach(function (j) { rest.setXYZ(j, p.x, p.y, p.z); });
      });
    }
  }

  // The GLB tucks the closure patches inside the torso in its seated bind.
  // During a partial rise the old patch edges lagged behind the coat, exposing
  // the inside of the hip, hock and paw. Stitch in the common Walk bind, then
  // give both copies of each rim vertex identical endpoints and skinning.
  function stitchClosures(g, fur, seat, bones) {
    var inner = new Uint8Array(g.attributes.position.count);
    var a = g.attributes, f = fur.attributes, byJoint = [];
    var walk = a.position.clone(), rest = a.position.clone(), weights = a.skinWeight.clone();
    var normal = a.normal.clone(), restNormal = normal.clone();
    var p = new T.Vector3(), q = new T.Vector3(), n = new T.Vector3();
    for (var i = 0; i < f.position.count; i++) {
      var joint = f.skinIndex.getX(i);
      if (!byJoint[joint]) byJoint[joint] = [];
      byJoint[joint].push(i);
    }
    for (var v = 0; v < walk.count; v++) {
      // Coincident body/leg vertices can be attached to different bones.
      var group = byJoint[a.skinIndex.getX(v)];
      if (!group) continue;
      p.fromBufferAttribute(walk, v);
      var best = Infinity, hit = 0;
      for (var j = 0; j < group.length; j++) {
        var d = q.fromBufferAttribute(f.position, group[j]).distanceToSquared(p);
        if (d < best) { best = d; hit = group[j]; }
        if (d === 0) break;
      }
      q.fromBufferAttribute(f.position, hit);
      // 0.1 mm covers quantization of the bind and morph delta. Interior
      // vertices only need the local change of bind, not a snap to the rim.
      if (best < 1e-8) {
        p.copy(q);
        walk.setXYZ(v, p.x, p.y, p.z);
        weights.copyAt(v, f.skinWeight, hit);
        n.fromBufferAttribute(f.normal, hit).normalize();
        normal.setXYZ(v, n.x, n.y, n.z);
        n.fromBufferAttribute(seat.attributes.normal, hit).normalize();
        restNormal.setXYZ(v, n.x, n.y, n.z);
      } else inner[v] = 1;
      p.sub(q);
      p.add(q.fromBufferAttribute(seat.attributes.position, hit));
      rest.setXYZ(v, p.x, p.y, p.z);
    }
    seatForelegCaps(g, walk, rest, bones, inner);
    g.setAttribute('position', walk);
    g.setAttribute('normal', normal);
    g.setAttribute('skinWeight', weights);
    g.setAttribute('l2SeatPosition', rest);
    g.setAttribute('l2SeatNormal', restNormal);
  }

  // At rest, normals soften the joins in the fused sculpt. Once the thigh
  // swings out, match the gradients on both sides of the cut to the ellipsoids
  // in scripts/cat-walk/rounded_caps.py, converted to glTF (+Y up, +Z forward).
  // Without this step the old tail socket reads as a dark disc.
  function walkingNormals(g, bones) {
    var a = g.attributes, p = new T.Vector3(), n = new T.Vector3();
    var normals = new Float32Array(a.position.count * 3);
    for (var i = 0; i < a.position.count; i++) {
      var name = bones[a.skinIndex.getX(i)].name;
      p.fromBufferAttribute(a.position, i);
      n.fromBufferAttribute(a.normal, i).normalize();
      var side = Math.sign(p.x);
      if (/^RearPaw/.test(name)) {
        n.set((p.x - side*.162)/(.065*.065), (p.y-.045)/(.043*.043), (p.z-.054)/(.090*.090));
      } else if (/^FrontPaw/.test(name) && p.z > .17) {
        var toe = T.MathUtils.smoothstep(p.z, .17, .23);
        p.set((p.x - side*.094)/(.065*.065), (p.y-.049)/(.049*.049), (p.z-.178)/(.078*.078)).normalize();
        n.lerp(p, toe);
      } else if (name === 'Body' && p.y < .34) {
        p.set(p.x/(.184*.184), (p.y-.235)/(.221*.221), (p.z+.047)/(.145*.145)).normalize();
        n.lerp(p, 1 - T.MathUtils.smoothstep(a.position.getY(i), .25, .34));
      }
      n.normalize().toArray(normals, i * 3);
    }
    g.setAttribute('normal', new T.BufferAttribute(normals, 3));
  }

  // Recess the old flat soles just enough to clear the pads. Preserve the
  // exported ground plane and keep the correction below the ankle sockets.
  function recessSoles(g, bones) {
    var a = g.attributes, walk = a.position.clone(), seat = a.l2SeatPosition.clone();
    for (var i = 0; i < walk.count; i++) {
      if (walk.getY(i) < .005 && /Paw/.test(bones[a.skinIndex.getX(i)].name)) {
        walk.setY(i, .005);
        seat.setY(i, Math.max(.005, seat.getY(i)));
      }
    }
    g.setAttribute('position', walk);
    g.setAttribute('l2SeatPosition', seat);
  }

  // Batch the paws with the existing untextured, skinned detail primitive.
  // A paw follows its Walk bone and uses the same seated gesture as the fur.
  // This keeps the draw count fixed and avoids duplicating toes in fur shells.
  function shapePaws(g, part, coat) {
    var a = g.attributes, bones = part.skeleton.bones, detail = part.material.color;
    var positions = [], normals = [], colors = [], joints = [], weights = [], indices = [];
    var n = new T.Vector3(), p = new T.Vector3(), vec = new T.Vector4();
    for (var i = 0; i < a.position.count; i++) {
      p.fromBufferAttribute(a.position, i).toArray(positions, 3*i);
      n.fromBufferAttribute(a.normal, i).normalize().toArray(normals, 3*i);
      detail.toArray(colors, 3*i);
      vec.fromBufferAttribute(a.skinIndex, i).toArray(joints, 4*i);
      vec.fromBufferAttribute(a.skinWeight, i).toArray(weights, 4*i);
    }
    // Drop the old two hairline marks on each forefoot.
    for (i = 0; i < g.index.count; i += 3) {
      var v = g.index.getX(i);
      if (!/^FrontPaw/.test(bones[a.skinIndex.getX(v)].name)) indices.push(v, g.index.getX(i+1), g.index.getX(i+2));
    }
    var toe = new T.SphereGeometry(1, 10, 5);
    var pad = new T.Color(coat.r < .1 ? 0x9f727b : 0xd47d79).convertSRGBToLinear();

    bones.forEach(function (bone, joint) {
      var match = /^(Front|Rear)Paw\.?[LR]$/.exec(bone.name);
      if (!match) return;
      var front = match[1] === 'Front';
      // Use the inverse bind rather than the current pose of this instance.
      p.setFromMatrixPosition(part.skeleton.boneInverses[joint].clone().invert());
      var x = p.x, z = p.z;
      var width = front ? 1.08 : 1.10;
      var tint = coat.clone().lerp(new T.Color(1, .87, .76), (front ? .27 : .10) * coat.r);
      function vertex(dx, y, dz, color, shade) {
        positions.push(x + width*dx, y, z + (front ? .93 : width)*dz);
        normals.push(n.x, n.y, n.z);
        colors.push(color.r*shade, color.g*shade, color.b*shade);
        joints.push(joint, 0, 0, 0);
        weights.push(1, 0, 0, 0);
      }
      function bean(dx, dz, rx, rz, palm) {
        var start = positions.length / 3, count = palm ? 24 : 8;
        n.set(0, -1, 0);
        vertex(dx, .001, dz, pad, 1.12);
        for (var k = 0; k < count; k++) {
          var angle = k * Math.PI * 2 / count, u = Math.cos(angle), v = Math.sin(angle);
          // Three lobes along the heel, two softer bumps toward the toes.
          var radius = palm ? 1 - .10*Math.sin(3*angle) - .08*Math.sin(5*angle) : 1;
          n.set(u, -1, v).normalize();
          vertex(dx + rx*u*radius, .0022, dz + rz*v*radius, pad, .93);
          vertex(dx + rx*u*radius*1.08, palm ? .019 : .011, dz + rz*v*radius*1.08, pad, .69);
          var b = start + 1 + 2*k, c = start + 1 + 2*((k+1)%count);
          indices.push(start, b, c, b, b+1, c, c, b+1, c+1);
        }
      }
      // The middle pair lead, with shorter, splayed outer digits.
      for (var digit = -1.5; digit <= 1.5; digit++) {
        var outer = Math.abs(digit) > 1, dx = digit*.028, dz = outer ? .040 : .054;
        var start = positions.length / 3;
        for (var j = 0; j < toe.attributes.position.count; j++) {
          p.fromBufferAttribute(toe.attributes.position, j);
          n.set(p.x/.024, p.y/.028, p.z/.038).normalize();
          var shade = 1 + .20*p.z - .20*Math.abs(p.x);
          vertex(dx + .024*p.x + digit*.0015*p.z, Math.max(.005, .030 + .028*p.y), dz + .038*p.z, tint, shade);
        }
        for (j = 0; j < toe.index.count; j++) indices.push(start + toe.index.getX(j));
        bean(dx, dz + .003, .011, .016, false);
      }
      bean(0, -.004, .032, .030, true);
    });
    toe.dispose();
    var pos = new T.Float32BufferAttribute(positions, 3), norm = new T.Float32BufferAttribute(normals, 3);
    g.setIndex(indices);
    g.setAttribute('position', pos);
    g.setAttribute('normal', norm);
    g.setAttribute('l2SeatPosition', pos);
    g.setAttribute('l2SeatNormal', norm);
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  }

  function geometryFor(index, parts, originals, shin) {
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
    if (/^Anatomical closures/.test(part.material.name)) {
      var fur = parts.findIndex(function (p) { return /^Watercolor fur/.test(p.material.name); });
      if (fur >= 0) stitchClosures(g, parts[fur].geometry, originals[fur].geometry, part.skeleton.bones);
    }
    if (/^(Watercolor fur|Anatomical closures)/.test(part.material.name)) walkingNormals(g, part.skeleton.bones);
    if (/^Watercolor fur/.test(part.material.name)) recessSoles(g, part.skeleton.bones);
    if (part.material.name === 'Sepia facial detail' && shin) shapePaws(g, part, shin.material.color);
    var anatomy = window.GardenCatPose.weights(g.attributes.l2SeatPosition, g.attributes.skinIndex, part.skeleton.bones);
    if (part.material.name === 'Sepia facial detail' && g.attributes.color) {
      // The curled tail grazes the seated right foot. Keep all pads and
      // digits rigidly together even when the tip swishes past them.
      for (var i = 0; i < anatomy.count; i++) {
        var name = part.skeleton.bones[g.attributes.skinIndex.getX(i)].name;
        if (/Paw/.test(name)) anatomy.setXYZW(i, 0, 0, /^Front/.test(name) ? Math.sign(g.attributes.position.getX(i)) : 0, 0);
      }
    }
    anatomy.walk = g.attributes.position;
    g.setAttribute('catAnatomy', anatomy);
    surfaces.set(walk, g);
    return g;
  }

  // The walking haunch, calf and chest overlap as the stride changes.
  // Shade both sides of a contact from the same rounded torso gradient
  // and continue the coat across the smaller, separately unwrapped atlas.
  // Use the skinned position before the seated blend, in model coordinates.
  var jointVaryings = 'varying vec3 vCatWalk, vCatSlope;\n';
  var jointVertex = [
    'vCatWalk = transformed;',
    'vec3 centre = mix(vec3(0.,.29,-.155), vec3(0.,.25,.139), smoothstep(-.11,.04,transformed.z));',
    'vCatSlope = normalMatrix * ((transformed-centre) * vec3(1.,.88,.68));'
  ].join('\n');
  // A raised arm reveals the recessed bib. Continue the chest normal over
  // the closure, sampled after the seated deformation, up to the shoulder.
  var seatVertex = [
    'if (catStand == 0. && catPaws.x + catPaws.y + catPaws.z > 0.) {',
    '  vCatWalk = transformed;',
    '  vCatSlope = normalMatrix * ((transformed-vec3(0.,.235,-.075)) * vec3(1.,1.,.85));',
    '}'
  ].join('\n');
  var jointWash = [
    'float contact = 0.;',
    'if (catStand > 0.) {',
    '  vec3 p = vCatWalk;',
    '  float hip = smoothstep(-.40,-.315,p.z) * (1. - smoothstep(-.06,.03,p.z))',
    '            * smoothstep(.105,.225,p.y) * (1. - smoothstep(.36,.44,p.y));',
    '  float bib = smoothstep(-.08,.025,p.z) * (1. - smoothstep(.245,.295,p.z))',
    '            * smoothstep(.105,.19,p.y) * (1. - smoothstep(.25,.33,p.y));',
    '  contact = max(hip,bib) * smoothstep(0.,.58,catStand);',
    '  vec3 spot = (p-vec3(.174,.317,-.155)) / vec3(.14,.133,.154);',
    '  vec3 tint = mix(catCoat,catPatch,1. - smoothstep(.69,1.09,length(spot)));',
    '  diffuseColor.rgb = mix(diffuseColor.rgb,tint,contact);',
    '} else {',
    '  vec3 p = vCatWalk;',
    '  contact = smoothstep(0.,.45,catPaws.x+catPaws.y+8.*catPaws.z)',
    '    *smoothstep(.025,.09,p.y)*(1.-smoothstep(.26,.345,p.y))*(1.-smoothstep(.13,.25,p.z));',
    '  diffuseColor.rgb = mix(diffuseColor.rgb,catCoat,.08*contact);',
    '}'
  ].join('\n');

  function materialFor(src, pose, shin) {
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
          .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nif (catStand < 1.) objectNormal = mix(catSeatNormal(l2SeatPosition, l2SeatNormal), objectNormal, catStand);')
          .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nif (catStand < 1.) transformed = mix(catSeatPoint(l2SeatPosition), transformed, catStand);');
      if (shin) {
        var coat = shin.material.color;
        shader.uniforms.catCoat = { value: coat };
        shader.uniforms.catPatch = { value: /^Calico/.test(shin.name) ? new T.Color(0xe58f45).convertSRGBToLinear() : coat };
        shader.vertexShader = jointVaryings + shader.vertexShader
          .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + jointVertex)
          .replace('#include <project_vertex>', seatVertex + '\n#include <project_vertex>');
        shader.fragmentShader = 'uniform float catStand; uniform vec4 catPaws; uniform vec3 catCoat, catPatch;\n' + jointVaryings + shader.fragmentShader
          .replace('#include <map_fragment>', '#include <map_fragment>\n' + jointWash)
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' +
            'if (contact > 0.) normal = normalize(mix(normal, normalize(vCatSlope), contact));');
      }
      if (window.GardenCatFur && window.GardenCatFur.patchBaseMaterial) window.GardenCatFur.patchBaseMaterial(shader, renderer, !!shin);
    };
    m.customProgramCacheKey = function () { return key + '|garden-cat-pose-fur' + (shin ? '|joints' : ''); };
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
    var prepared;
    try {
      shapes.setWalk(model, true);
      var shin = parts.find(function (p) { return /^Hidden hind shins/.test(p.material.name); });
      prepared = parts.map(function (p, i) {
        var geometry = geometryFor(i, parts, seated, shin);
        var material = materialFor(p.material, pose, /^(Watercolor fur|Anatomical closures|Hidden hind shins)/.test(p.material.name) && shin);
        if (p.material.name === 'Sepia facial detail' && geometry.attributes.color) {
          material.vertexColors = true;
          material.color.setHex(0xffffff);
        }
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
    if (window.GardenCatFur && window.GardenCatFur.attachToPose) pose.shellFur = window.GardenCatFur.attachToPose(owner, pose);
    return pose;
  }

  function captureSeat(pose) {
    copyTransform(pose.capturedHead, pose.head);
    pose.head.updateMatrix();
    pose.uHeadMatrix.value.multiplyMatrices(pose.head.matrix, pose.inverseBindHead);
  }

  function blend(pose, stand) {
    pose.stand.value = stand;
    var arms = pose.uPaws.value;
    var open = arms.x + arms.y + arms.z > .0001;
    for (var i = 0; i < pose.parts.length; i++) {
      var part = pose.parts[i];
      part.visible = part.l2seatVisible || stand > 0 || (open && /^Anatomical closures/.test(part.material.name));
    }
    var face = pose.seatHead, walk = pose.head;
    copyTransform(face, pose.capturedHead);
    face.position.lerp(walk.position, stand); face.scale.lerp(walk.scale, stand); face.quaternion.slerp(walk.quaternion, stand);
  }

  function blink(pose, lid) {
    if (pose.eyeLine === undefined) return;
    for (var i = 0; i < pose.eyes.length; i++) {
      var eye = pose.eyes[i], mesh = eye.mesh, open = 1 - .96 * lid;
      mesh.scale.y = eye.sy * open;
      mesh.position.y = eye.y + (pose.eyeLine - .006 - eye.y) * (1 - open);
      if (eye.shine) mesh.visible = lid < .84;
    }
  }

  function dispose(pose) {
    if (pose.shellFur && window.GardenCatFur && window.GardenCatFur.detachRig) {
      window.GardenCatFur.detachRig(pose.shellFur);
      pose.shellFur = null;
    }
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
