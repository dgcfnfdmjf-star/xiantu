/* One opaque surface per Blender primitive. The authored seat and the corrected,
 * skinned Walk share topology and UVs, but have different bind coordinates. */
(function (window) {
  'use strict';
  var T = window.THREE, surfaces = new WeakMap();

  // A shared, mipmapped brush grain for the compact vertex-painted body.
  // Seated model coordinates keep the fibers continuous through every joint.
  var grain;
  function furGrain() {
    if (grain) return grain;
    var size = 64, rgba = new Uint8Array(size * size * 4), seed = 19;
    for (var i = 0; i < rgba.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = seed >>> 24;
      rgba[i + 3] = 255;
    }
    grain = new T.DataTexture(rgba, size, size);
    grain.wrapS = grain.wrapT = T.RepeatWrapping;
    grain.magFilter = T.LinearFilter;
    grain.minFilter = T.LinearMipmapLinearFilter;
    grain.generateMipmaps = true;
    grain.needsUpdate = true;
    return grain;
  }

  function limbWeights(part, g) {
    var joints = g.attributes.skinIndex, weights = g.attributes.skinWeight;
    var data = new Float32Array(joints.count*4);
    var lanes = part.skeleton.bones.map(function (bone) {
      var name = bone.name, arm = /^Front(Upper|Lower|Paw)([LR])$/.exec(name);
      if (arm) return { channel:['Upper','Lower','Paw'].indexOf(arm[1]), sign:arm[2]==='L' ? -1 : 1 };
      return /^Tail/.test(name) ? { channel:3, sign:1 } : null;
    });
    var components = ['getX','getY','getZ','getW'];
    for (var i=0;i<joints.count;i++) {
      for (var j=0;j<4;j++) {
        var lane=lanes[joints[components[j]](i)];
        if (lane) data[4*i+lane.channel] += lane.sign*weights[components[j]](i);
      }
    }
    return new T.BufferAttribute(data,4);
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
      var fur = pose.kitten && part.material.map;
      base = fur ? window.GardenKittenSkin.geometry(seated,part,pose.coat ? 'orange' : pose.kind) : sharedAttributes(walk);
      if (!fur) {
        base.setAttribute('l2SeatPosition',seated.attributes.position);
        base.setAttribute('l2SeatNormal',seated.attributes.normal);
      }
      if (pose.kitten && !fur && /facial detail/i.test(part.material.name)) {
        // The old toe ink is a separate mesh fitted to the pad on the legacy rig.
        var index=[], faces=base.index, y=base.attributes.position;
        for (var i=0;i<faces.count;i+=3) {
          if (y.getY(faces.getX(i))>.5) index.push(faces.getX(i),faces.getX(i+1),faces.getX(i+2));
        }
        base.setIndex(index);
      }
      if (pose.kitten) base.setAttribute('catLimb', limbWeights(part,base));
      base.setAttribute('catAnatomy', window.GardenCatPose.weights(base.attributes.l2SeatPosition));
      variants[variant] = base;
    }
    if (!pose.coat || !part.material.map) return base;
    if (!variants[pose.coat]) {
      var painted = sharedAttributes(base);
      window.GardenKittenCoats.paint(painted, base.attributes.l2SeatPosition, pose.coat);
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
      if (pose.coat && src.map) defines += '#define KITTEN_WASH\n';
    }
    m.onBeforeCompile = function (shader, renderer) {
      previous.call(m, shader, renderer);
      shader.uniforms.catStand = pose.stand;
      shader.uniforms.catHead = pose.uHeadMatrix;
      shader.uniforms.catMotion = pose.uMotion;
      shader.uniforms.catEars = pose.uEars;
      if (pose.kitten) {
        shader.uniforms.catKitten = pose.shape;
        shader.uniforms.catTailBones = pose.tailBones;
        shader.uniforms.armRotation = pose.armRotation;
        shader.uniforms.armTranslation = pose.armTranslation;
      }
      shader.vertexShader = defines + `
        uniform float catStand;
        attribute vec3 l2SeatPosition, l2SeatNormal;
        #ifdef KITTEN_LIMBS
          uniform vec4 catKitten;
          uniform vec3 catTailBones;
          attribute vec4 catLimb;
          uniform vec4 armRotation[6], armTranslation[6];
          vec3 catRotate(vec4 q, vec3 v) { return v + 2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
        #endif
        #ifdef KITTEN_FUR
          varying vec3 kittenBrush;
        #endif
      ` + window.GardenCatPose.vertexShader + '\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          float blend = catStand;
          vec3 seat = l2SeatPosition, seatN = l2SeatNormal;
          #ifdef KITTEN_LIMBS
            #ifdef KITTEN_FUR
              kittenBrush = vec3(dot(seat,vec3(5.1,.7,3.3)), dot(seat,vec3(.4,1.9,-1.1)),
                                 smoothstep(.527,.57,seat.y));
            #endif
            vec3 w = abs(catLimb.xyz);
            bool left = dot(catLimb.xyz,vec3(1.)) < 0.;
            float reach = left ? catKitten.x : catKitten.y;
            vec3 resting = catSeatPoint(seat);
            vec3 restingN = catSeatNormal(seat,seatN);
            if (catStand < 1. && reach > 0. && dot(w,vec3(1.)) > 0.) {
              int side = left ? 0 : 3;
              w *= reach;
              vec4 real = vec4(0.,0.,0.,1.-dot(w,vec3(1.))) +
                armRotation[side]*w.x + armRotation[side+1]*w.y + armRotation[side+2]*w.z;
              vec4 dual = armTranslation[side]*w.x + armTranslation[side+1]*w.y + armTranslation[side+2]*w.z;
              float invLength = inversesqrt(dot(real,real));
              real *= invLength; dual *= invLength;
              resting = catRotate(real,resting) + 2.*(real.w*dual.xyz-dual.w*real.xyz+cross(real.xyz,dual.xyz));
              restingN = catRotate(real,restingN);
            }
          #else
            vec3 resting = catSeatPoint(seat), restingN = catSeatNormal(seat,seatN);
          #endif
        `)
        .replace('#include <skinnormal_vertex>', `
          #include <skinnormal_vertex>
          #if defined(KITTEN_LIMBS) && defined(USE_SKINNING)
            if (catLimb.w > 0. && blend > 0. && blend < 1.) {
              vec4 delta = min(abs(skinIndex-catTailBones.x),min(abs(skinIndex-catTailBones.y),abs(skinIndex-catTailBones.z)));
              vec4 tw = skinWeight * (1.-step(vec4(.5),delta));
              mat4 tail = bindMatrixInverse * (tw.x*boneMatX + tw.y*boneMatY + tw.z*boneMatZ + tw.w*boneMatW) * bindMatrix;
              resting = (1.-catLimb.w)*resting + (tail*vec4(resting,1.)).xyz;
              restingN = (1.-catLimb.w)*restingN + mat3(tail)*restingN;
            }
          #endif
          if (blend < 1.) objectNormal = mix(restingN,objectNormal,blend);
        `)
        .replace('#include <skinning_vertex>', `
          #include <skinning_vertex>
          if (blend < 1.) transformed = mix(resting,transformed,blend);
          #ifdef KITTEN_LIMBS
            transformed.y -= catKitten.z * smoothstep(.04,.30,transformed.y);
          #endif
        `);
      if (pose.kitten && src.map) {
        shader.uniforms.kittenGrain = { value: furGrain() };
        shader.fragmentShader = defines + 'uniform sampler2D kittenGrain; varying vec3 kittenBrush;\n' + shader.fragmentShader
          .replace('#include <map_fragment>', `
            vec4 brush = texture2D(map,vUv);
            #ifdef KITTEN_WASH
              diffuseColor.rgb *= vColor * mix(.96,.78+.24*brush.g,kittenBrush.z);
            #else
              diffuseColor.rgb *= mix(vColor,mapTexelToLinear(brush).rgb,kittenBrush.z);
            #endif
            float grain = texture2D(kittenGrain,kittenBrush.xy).r - .5;
            diffuseColor.rgb *= 1.0 + .13 * grain * (1.0-kittenBrush.z);
          `).replace('#include <color_fragment>','');
      }
    };
    if (pose.kitten && src.map) {
      m.vertexColors = true;
      // The welded fur encloses the entire limb. Back faces from a tight
      // bend can otherwise draw dark slivers across the outside of the coat.
      m.side = T.FrontSide;
    }
    m.customProgramCacheKey = function () { return key + '|garden-cat-pose' + defines; };
    if (pose.coat === 'glow' && m.map) m.emissive.setHex(0x392d19).convertSRGBToLinear();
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
    var coat = owner.l2Coat;
    if (coat && (!bones.FrontUpperL || !bones.FrontUpperR)) return null;
    var pose = { kitten: !!coat, kind: coat, coat: coat === 'white' || coat === 'glow' ? coat : null, shape: { value: new T.Vector4(0,0,0,0) },
      armRotation: { value:Array.from({length:6},function () { return new T.Quaternion(); }) },
      armTranslation: { value:Array.from({length:6},function () { return new T.Quaternion(0,0,0,0); }) },
      bones: bones, head: head, body: bones.Body, tailRoot: bones.TailRoot, tailMid: bones.TailMid, tailTip: bones.TailTip,
      stand: { value: 0 }, uMotion: { value: new T.Vector4(0, 0, 0, 0) }, uEars: { value: new T.Vector2() }, uHeadMatrix: { value: new T.Matrix4() },
      parts: parts, face: [], eyes: [], materials: [], seatHead: new T.Object3D(), capturedHead: new T.Object3D() };
    if (coat) {
      var rig = parts[0].skeleton.bones;
      pose.tailBones = { value:new T.Vector3(rig.indexOf(pose.tailRoot),rig.indexOf(pose.tailMid),rig.indexOf(pose.tailTip)) };
    }
    head.updateMatrix();
    pose.inverseBindHead = head.matrix.clone().invert();
    // These two legacy draws close the cut walking model. The playable skin
    // contains the four legs and their interiors in the fur draw itself.
    pose.omitted = pose.kitten ? parts.filter(function(p){return /closures|hind shins/i.test(p.material.name);}) : [];
    parts = pose.parts = parts.filter(function(p){return pose.omitted.indexOf(p)<0;});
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
    pose.omitted = pose.omitted.map(function (part) {
      var parent=part.parent;
      parent.remove(part);
      return { part:part, parent:parent };
    });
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
    var shape = pose.shape.value;
    shape.z = pose.kitten ? .035 * stand + .012 * Math.sin(Math.PI * stand) : 0;
    for (var i = 0; i < pose.parts.length; i++) {
      var p = pose.parts[i];
      p.visible = p.l2seatVisible || stand > 0;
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
    pose.omitted.forEach(function (entry) { entry.parent.add(entry.part); });
    pose.materials.forEach(function (m) { m.dispose(); });
  }

  window.GardenCatSurface = { create: create, captureSeat: captureSeat, blend: blend, blink: blink, dispose: dispose };
})(window);
