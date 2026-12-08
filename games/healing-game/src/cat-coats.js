/* Two watercolor coats on the orange kitten's UVs. Sample the pigment in
 * seated model space once so markings follow the skin through every pose. */
(function (window) {
  'use strict';
  var T = window.THREE, eyes = {}, irisGeometries = new WeakMap(), colors = {};
  function pigment(hex) {
    return colors[hex] || (colors[hex] = new T.Color(hex).convertSRGBToLinear());
  }
  function wash(x, y, z, cx, cy, cz, rx, ry, rz) {
    var d = Math.hypot((x-cx)/rx, (y-cy)/ry, (z-cz)/rz);
    return 1 - T.MathUtils.smoothstep(d, .68, 1.16);
  }
  function paint(geometry, position, kind) {
    var glow = kind === 'glow', tint = new T.Color(), data = new Uint8Array(position.count * 3);
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      tint.copy(pigment(glow ? 0xfff2b0 : 0xfbf8f4));
      if (glow) {
        var pink = Math.max(wash(x,y,z,.15,.31,.01,.12,.14,.15), wash(x,y,z,-.104,.752,.066,.094,.13,.14));
        var blue = Math.max(wash(x,y,z,-.15,.22,-.04,.13,.13,.14), wash(x,y,z,.116,.751,.048,.083,.108,.13));
        tint.lerp(pigment(0xffc8ec), pink).lerp(pigment(0xa8ecff), blue);
      }
      // Pigment pools under the toes and inside the ears; leave a light fur rim.
      var toes = (1 - T.MathUtils.smoothstep(y, .04, .10)) * T.MathUtils.smoothstep(z, -.03, .09);
      var ear = wash(Math.abs(x),y,z,.113,.813,.072,.037,.061,.058) * T.MathUtils.smoothstep(z,.025,.061);
      tint.lerp(pigment(glow ? 0xdbc59e : 0xe4d9dc), toes * .78).lerp(pigment(0xffd3dc), ear);
      data[i*3] = Math.round(255*tint.r); data[i*3+1] = Math.round(255*tint.g); data[i*3+2] = Math.round(255*tint.b);
    }
    geometry.setAttribute('color', new T.BufferAttribute(data, 3, true));
  }
  function material(m, kind) {
    if (!m.map) m.color.copy(pigment(kind === 'glow' ? 0xecd9ae : 0xf4edf0));
    else {
      m.vertexColors = true;
      // Retain the original baked brush texture at low contrast under the new wash.
      var previous = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = function (shader, renderer) {
        previous.call(m, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
          'diffuseColor.rgb *= .78 + .24 * texture2D(map, vUv).g;');
      };
      m.customProgramCacheKey = function () { return key + '|watercolor-wash'; };
    }
    if (kind === 'glow') m.emissive.copy(pigment(0x392d19));
  }
  function iris(mesh, kind) {
    var geometry = irisGeometries.get(mesh.geometry);
    if (!geometry) {
      geometry = mesh.geometry.clone();
      var p = geometry.attributes.position, data = new Uint8Array(p.count*3);
      for (var i = 0; i < p.count; i++) {
        // The source almond is .068 wide. Leave blue/violet around a soft pupil.
        var dx = (Math.abs(p.getX(i))-.067)/.034;
        var light = .17 + .83*T.MathUtils.smoothstep(Math.abs(dx),.20,.51);
        data.fill(Math.round(255*light),i*3,i*3+3);
      }
      geometry.setAttribute('color', new T.BufferAttribute(data,3,true));
      irisGeometries.set(mesh.geometry,geometry);
    }
    mesh.geometry = geometry;
    var m = eyes[kind];
    if (!m) {
      m = mesh.material.clone();
      m.onBeforeCompile = mesh.material.onBeforeCompile;
      m.customProgramCacheKey = mesh.material.customProgramCacheKey;
      m.color.copy(pigment(kind === 'glow' ? 0x6a58c8 : 0x4a6fa8));
      m.vertexColors = true;
      eyes[kind] = m;
    }
    mesh.material = m;
  }
  window.GardenKittenCoats = { paint: paint, material: material, iris: iris };
})(window);
