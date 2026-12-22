/* 百花灵谷 · Max. The game's map loop owns time, movement, interaction and saves.
 * A stationary lens reuses the browser's composited WebGL surface. Sprites and
 * HUD stay on worldCanvas, including the original animated Xiantu walk sheet. */
window.createBaihuaView = function (canvas, map, world) {
  'use strict';
  const T = window.THREE;
  const scale = 22; // game pixels per metre
  const small = PERF_CONFIG.mobile || PERF_CONFIG.lowEnd;
  const surface = document.createElement('canvas');
  surface.id = 'baihuaHD2D';
  surface.setAttribute('aria-hidden', 'true');
  surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const oldPosition = canvas.style.position;
  const gl = surface.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const renderer = new T.WebGLRenderer({ canvas: surface, context: gl, alpha: false, antialias: false });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 1, 0.4, 56);
  scene.background = new T.Color(0xfff0d7);
  scene.fog = new T.Fog(0xf1eedc, 19, 51);
  const focus = { value: new T.Vector3() };
  const pixel = { value: new T.Vector2() };
  let w = 0,
    h = 0,
    aspect = 0,
    eyeX,
    eyeY,
    lost = false;
  const hits = [],
    chunks = [],
    solids = [];
  const ray = new T.Raycaster();
  const cell = EXPLORATION_CELL_V2900;
  const cols = Math.ceil(world.width / cell),
    rows = Math.ceil(world.height / cell);
  const seen = new Uint8Array(cols * rows * 4);
  const veil = new T.DataTexture(seen, cols, rows, T.RGBAFormat);
  veil.minFilter = veil.magFilter = T.LinearFilter;
  const bounds = new T.Vector4(world.width / 2, world.height / 2, cell * cols, cell * rows);
  // A soft veil follows the game's explored grid. Unknown moving objects are
  // culled separately using exploredPointV2828, just like the painted map.
  function updateFog() {
    let changed = false;
    const cells = explorationV2828().seen;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = 4 * (x + y * cols),
          value = cells[x + ',' + y] ? 255 : 0;
        if (seen[i] !== value) {
          seen[i] = value;
          changed = true;
        }
      }
    if (changed || !veil.version) veil.needsUpdate = true;
    return changed;
  }
  // A shared soft opening cuts intervening roofs and canopies, adapted from
  // hd2d-south. The actor still has collision behind the cutaway.
  function sightline(shader) {
    shader.uniforms.walker = focus;
    shader.uniforms.seenGrid = { value: veil };
    shader.uniforms.mapBounds = { value: bounds };
    const varying = 'varying vec3 sight; varying vec3 land;\n';
    shader.vertexShader =
      'uniform vec3 walker; uniform vec4 mapBounds;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 eye=(viewMatrix*vec4(walker,1.)).xyz;
        sight=vec3(mvPosition.xy*eye.z/min(-.2,mvPosition.z)-eye.xy,mvPosition.z-eye.z);
        land=vec3((position.xz*${scale.toFixed(1)}+mapBounds.xy)/mapBounds.zw,position.y);`
      );
    shader.fragmentShader =
      'uniform sampler2D seenGrid;\n' +
      varying +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
        if(sight.z>.12 && land.z>.14) {
          float radius=length(sight.xy*vec2(.79,.59));
          float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(smoothstep(1.0,1.65,radius)<noise) discard;
        }`
        )
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
        float hidden=1.-smoothstep(.1,.92,texture2D(seenGrid,land.xy).r);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.94,.92,.82),.68*hidden);`
        );
  }
  const negative = new T.WebGLRenderTarget(1, 1, {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true
  });
  const film = new T.Scene(),
    screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  // Warm backlight and a narrow tilt-shift focus band. One colour pyramid
  // supplies the edge defocus and the glow of illuminated paper lanterns.
  const grade = new T.ShaderMaterial({
    uniforms: { picture: { value: negative.texture }, pixel },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D picture;
      uniform vec2 pixel;
      void main(){
        vec2 edge=abs(st*2.-1.);
        float blur=1.78*smoothstep(.63,1.02,edge.y);
        vec2 d=pixel*(.38+.32*blur);
        vec3 ink=texture2D(picture,st,blur).rgb*.52;
        ink+=texture2D(picture,st+d,blur).rgb*.24;
        ink+=texture2D(picture,st-d,blur).rgb*.24;
        ink+=max(texture2D(picture,st,4.).rgb-.54,0.)*.20;
        ink=(ink-.44)*1.09+.43;
        ink+=vec3(.018,.047,.071)*(1.-smoothstep(.12,.6,ink.g));
        ink+=vec3(1.,.79,.55)*max(0.,.73-distance(st,vec2(.26,1.1)))*.14;
        ink*=1.-.066*dot(edge,edge);
        gl_FragColor=vec4(ink,1.);
      }`
  });
  film.add(new T.Mesh(new T.PlaneGeometry(2, 2), grade));
  function contextLost(event) {
    event.preventDefault();
    lost = true;
  }
  function dispose() {
    surface.removeEventListener('webglcontextlost', contextLost);
    surface.remove();
    canvas.style.position = oldPosition;
    const resources = new Set([veil, negative]);
    for (const group of [scene, film])
      group.traverse((o) => {
        for (const r of [o.geometry, o.material, o.material?.map, o.customDepthMaterial, o.shadow?.map])
          if (r) resources.add(r);
      });
    for (const r of resources) r.dispose();
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
  }

  let garden;
  try {
    if (renderer.capabilities.maxTextureSize < 2048) throw new Error('Small texture limit');
    garden = window.buildBaihuaGarden(T, renderer, scene, map, world, scale, sightline, small);
    for (const mesh of scene.children)
      if (mesh.isMesh) {
        // The garden batches are already in world space. Box culling is tighter
        // than the default sphere for low beds of flowers and long roof ridges.
        mesh.geometry.computeBoundingBox();
        chunks.push(mesh);
        if (mesh.userData.poi && !mesh.material.transparent) solids.push(mesh);
      }
    surface.addEventListener('webglcontextlost', contextLost);
    if (getComputedStyle(canvas).position === 'static') canvas.style.position = 'relative';
    canvas.before(surface);
  } catch (error) {
    dispose();
    throw error;
  }

  const toX = (x) => (x - world.width / 2) / scale,
    toZ = (y) => (y - world.height / 2) / scale;
  // Limit fragment work only after slow moving frames. Restore full quality
  // at rest without an extra RAF or a timer that could outlive the region.
  let lastMove = 0,
    motionLimit = Infinity,
    renderEdge = 0,
    slowFrames = 0;
  const viewProjection = new T.Matrix4(),
    frustum = new T.Frustum();
  function photograph(ctx, vw, vh, t) {
    if (lost || gl.isContextLost()) throw new Error('WebGL context lost');
    const p = world.player,
      ratio = canvas.clientWidth / canvas.clientHeight || vw / vh;
    const dirty = updateFog();
    const moved = eyeX !== p.x || eyeY !== p.y;
    if (moved && eyeX !== undefined) {
      const gap = t - lastMove;
      if (gap > 0 && gap < 1500 && lastMove) {
        slowFrames = gap > 54 ? slowFrames + 1 : 0;
        if (slowFrames >= 2) motionLimit = gap > 100 ? 512 : Math.min(896, motionLimit);
      }
      lastMove = t;
    }
    const maxEdge = Math.min(
      small ? 1152 : 1728,
      lastMove && (moved || t - lastMove < 160) ? motionLimit : Infinity
    );
    if (w === vw && h === vh && aspect === ratio && !moved && !dirty && maxEdge === renderEdge) return;
    if (w !== vw || h !== vh || aspect !== ratio || maxEdge !== renderEdge) {
      renderEdge = maxEdge;
      w = vw;
      h = vh;
      aspect = ratio;
      // The game's minimum backing width can exceed the portrait CSS width.
      // Use the physical aspect for the lens, and compensate only on the 2D layer.

      const rh = Math.round(Math.min(ctx.canvas.height, maxEdge, maxEdge / ratio));
      const rw = Math.round(rh * ratio);
      renderer.setSize(rw, rh, false);
      if (maxEdge > 512) negative.setSize(rw, rh);
      pixel.value.set(1 / rw, 1 / rh);
      camera.aspect = ratio;
      camera.far = maxEdge <= 512 ? 38 : 56;
      scene.fog.far = camera.far - 4;
      camera.fov = ratio < 0.75 ? 48 : 38;
      camera.updateProjectionMatrix();
    }
    eyeX = p.x;
    eyeY = p.y;
    const x = toX(eyeX),
      z = toZ(eyeY),
      y = garden.heightAt(x, z);
    camera.position.set(x, 10.2 + y * 0.5, z + 16.1);
    camera.lookAt(x, 1.51 + y * 0.5, z - 2.9);
    focus.value.set(x, y + 1.15, z);
    // With the camera behind the traveller, the taller courts on the
    // south rim can otherwise fill the entire view of the next courtyard.
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    );
    for (const mesh of chunks) {
      const site = garden.byId[mesh.userData.poi];
      mesh.visible =
        (renderer.shadowMap.needsUpdate || frustum.intersectsBox(mesh.geometry.boundingBox)) &&
        (!site || site.z < z + 2.5 || Math.abs(site.x - x) > 8.5);
    }
    if (maxEdge <= 512) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(negative);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(film, screen);
  }
  // Project the same world coordinates used by collision, routes and saves.
  function project(p, elevation = 0) {
    const x = toX(p.x),
      z = toZ(p.y);
    const v = new T.Vector3(x, garden.heightAt(x, z) + elevation, z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    v.applyMatrix4(camera.projectionMatrix);
    return {
      x: ((v.x + 1) * w) / 2,
      y: ((1 - v.y) * h) / 2,
      depth,
      unit: (h * 0.5 * camera.projectionMatrix.elements[5]) / depth
    };
  }
  function ground(u, v) {
    ray.setFromCamera({ x: u * 2 - 1, y: 1 - v * 2 }, camera);
    const { origin, direction } = ray.ray;
    const point = new T.Vector3();
    let y = 0;
    for (let i = 0; i < 4; i++) {
      ray.ray.at(Math.min(51, (y - origin.y) / Math.min(-0.01, direction.y)), point);
      const level = garden.heightAt(point.x, point.z);
      if (Math.abs(y - level) < 0.001) break;
      y = level;
    }
    return { x: point.x * scale + world.width / 2, y: point.z * scale + world.height / 2 };
  }
  function pick(u, v) {
    const point = ground(u, v);
    for (let i = hits.length - 1; i >= 0; i--) {
      const hit = hits[i];
      if (Math.abs(u * w - hit.x) <= hit.rx && Math.abs(v * h - hit.y) <= hit.ry)
        return { ...point, poi: hit.poi };
    }
    const hit = ray
      .intersectObjects(
        solids.filter((o) => o.visible),
        false
      )
      .find((hit) => hit.distance < 41);
    const poi = hit && world.pois.find((p) => p.id === hit.object.userData.poi);
    return { ...point, poi: poi || null };
  }
  function drawFootprint(ctx, mx, my) {
    ctx.beginPath();
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ]) {
      const p = ground(u, v);
      ctx.lineTo(mx(p.x), my(p.y));
    }
    ctx.closePath();
    ctx.stroke();
  }
  function springLight(ctx, t) {
    if (mapAliveQualityV2893() === 'off' || mapAliveCalmV2893() || mapFxPreferenceV2868104() === 'off') return;
    const spring = garden.byId.human_valleys_rest;
    if (Math.abs(toX(eyeX) - spring.x) > 16 || toZ(eyeY) < spring.z - 2.5 || toZ(eyeY) > spring.z + 15) return;
    ctx.save();
    for (let i = 0; i < 22; i++) {
      const phase = (t * 0.00048 + i * 0.618) % 1;
      const q = project(
        {
          x: world.width / 2 + scale * (spring.x + Math.sin(8.2 * i) * (1.62 + phase * 0.97)),
          y: world.height / 2 + scale * (spring.z - 5 + Math.cos(i * 2.6) * (1 + phase))
        },
        0.09
      );
      const r = q.unit * (0.06 + 0.27 * phase);
      ctx.strokeStyle = i % 3 ? '#e8ffff' : '#dfc0ff';
      ctx.globalAlpha = 0.65 * Math.sin(Math.PI * phase);
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, (r * w) / (h * aspect), r * 0.31, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawTrail(ctx, t) {
    const route = worldRouteDisplayV2881();
    if (route) {
      const points = [];
      let last = route.start;
      outer: for (let index = route.index; index < route.points.length; index++) {
        const q = route.points[index];
        const count = Math.max(1, Math.ceil(Math.hypot(last.x - q.x, last.y - q.y) / 16));
        for (let i = 1; i <= count; i++) {
          const a = project({
            x: last.x + ((q.x - last.x) * i) / count,
            y: last.y + ((q.y - last.y) * i) / count
          });
          if (a.depth < 5 || a.depth > 48 || a.x < -60 || a.x > w + 60 || a.y > h + 60) break outer;
          points.push(a);
        }
        last = q;
      }
      if (points.length)
        drawWorldRouteV2881(ctx, { start: project(route.start), points, index: 0, end: points.at(-1) }, null, t);
    }
    const fx = world.tapTargetFx;
    if (!fx) return;
    if (!world.target || Math.hypot(world.target.x - fx.x, world.target.y - fx.y) >= 4) {
      world.tapTargetFx = null;
      return;
    }
    const q = project(fx);
    if (q.depth < 4) return;
    ctx.save();
    ctx.strokeStyle = '#ffe698';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, q.unit * 0.44, q.unit * 0.23, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  function drawMarker(ctx, poi, q, near, hero) {
    const name = poi.name;
    const font = small ? 15 : 14;
    const k = w / (h * aspect);
    const ry = font * 0.88,
      rx = font * (name.length * 0.5 + 0.93);
    const y = q.y + ry + 6;
    const overhead =
      y + ry > hero.y - hero.unit * 2.58 &&
      y - ry < hero.y + 14 &&
      Math.abs(q.x - hero.x) < (hero.unit * 0.72 + rx) * k;
    let x = q.x;
    if (overhead) {
      const side = q.x < hero.x ? -1 : 1;
      x = hero.x + side * (rx + hero.unit * 0.72 + 7) * k;
    }
    if (y + ry > h || x + rx * k > w || x - rx * k < 0) return;
    if (small && y > h * 0.68 && (x < w * 0.26 || x > w * 0.73)) return;
    if (
      !near &&
      hits.some((a) => a.poi !== poi && Math.abs(x - a.x) < a.rx + rx * k && Math.abs(y - a.y) < a.ry + ry)
    )
      return;
    hits.push({ poi, x, y, rx: rx * k, ry: ry + 3 });
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, 1);
    roundedRectPathV211(ctx, -rx, -ry, 2 * rx, 2 * ry, 5);
    ctx.fillStyle = near ? '#542c25ee' : '#172d2bdc';
    ctx.fill();
    ctx.strokeStyle = near ? '#ffe593' : '#dec498';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = 'bold ' + font + 'px "Noto Serif CJK SC",serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff0ca';
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }
  // Check a sprite's centre against the masonry between it and the lens.
  // A discovered herb behind the guide hall should not float on its signboard.
  const walls = map.bodies.map(
    ([l, n, r, s]) =>
      new T.Box3(
        new T.Vector3(toX((l * world.width) / map.width), 0, toZ((n * world.height) / map.height)),
        new T.Vector3(toX((r * world.width) / map.width), 3.45, toZ((s * world.height) / map.height))
      )
  );
  const line = new T.Ray(),
    intersection = new T.Vector3(),
    centre = new T.Vector3();
  function behindWall(o) {
    if (o.y > eyeY - 92) return false;
    centre.set(toX(o.x), o.enemy ? 1.1 : 0.64, toZ(o.y));
    line.origin.copy(camera.position);
    line.direction.subVectors(centre, line.origin).normalize();
    const d = line.origin.distanceTo(centre);
    return walls.some(
      (wall) => line.intersectBox(wall, intersection) && line.origin.distanceTo(intersection) < d - 0.38
    );
  }
  function draw(ctx, vw, vh, t) {
    photograph(ctx, vw, vh, t);
    hits.length = 0;
    springLight(ctx, t);
    drawTrail(ctx, t);
    const p = world.player;
    const actors = [p],
      labels = [];
    for (const m of world.monsters)
      if (m.alive && !m.inCombat && exploredPointV2828(m.x, m.y) && !behindWall(m)) actors.push(m);
    for (const o of world.pois) {
      if (o.action === 'explore_v2828' && (!exploredPointV2828(o.x, o.y) || behindWall(o))) continue;
      if (!map.rooms[o.id]) actors.push(o);
      if (!String(o.action).startsWith('npc_')) labels.push(o);
    }
    const k = w / (h * aspect);
    actors.sort((a, b) => a.y - b.y);
    world.deferLabelsV2836 = true;
    try {
      for (const actor of actors) {
        const q = project(actor);
        if (q.depth < 4 || q.depth > 42 || q.x < -130 || q.x > w + 130 || q.y > h + 220 || q.y < 0) continue;
        const hero = actor === p,
          marker = !hero && !actor.enemy;
        const size = Math.max(0.67, Math.min(2.35, q.unit * (marker ? 0.023 : 0.028)));
        ctx.save();
        try {
          ctx.translate(q.x, q.y);
          ctx.scale(size * k, size);
          ctx.translate(-actor.x, -actor.y - (marker ? 0 : 17));
          if (hero) drawWorldPlayer(ctx, p);
          else if (actor.enemy) drawWorldMonster(ctx, actor);
          else {
            drawWorldPoi(ctx, actor);
            hits.push({ poi: actor, x: q.x, y: q.y - 9 * size, rx: 24 * k * size, ry: 25 * size });
          }
        } finally {
          ctx.restore();
        }
      }
    } finally {
      world.deferLabelsV2836 = false;
    }
    const names = ensureMapLabelStateV211(),
      hero = project(p);
    labels.sort((a, b) => Number(b === world.nearby) - Number(a === world.nearby));
    for (const poi of labels) {
      const q = project(poi);
      if (q.depth < 6 || q.depth > 35 || q.x < 0 || q.x > w || q.y < 0 || q.y > h) continue;
      if (map.rooms[poi.id] && garden.byId[poi.id].z > toZ(eyeY) + 2.5) continue;
      if (map.rooms[poi.id]) hits.push({ poi, x: q.x, y: q.y, rx: k * 24, ry: 18 });
      if (names && (!small || Math.hypot(poi.x - p.x, poi.y - p.y) < 300))
        drawMarker(ctx, poi, q, poi === world.nearby, hero);
    }
  }
  return { draw, pick, drawFootprint, dispose };
};
