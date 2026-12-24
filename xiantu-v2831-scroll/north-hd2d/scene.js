// The same perspective is used for billboards, the navigation line and taps.
// World x/y -> model x/z. Only the renderer sees the elevated terraces.
import { buildNorth } from './model.js';
export function createScene(THREE, canvas, layout, world, cell) {
  const { min, max } = Math;
  const { width, height } = world;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(38, 1, 0.2, 46);
  scene.background = new THREE.Color(0xc4dff5);
  scene.fog = new THREE.Fog(0xc3ddef, 21.4, 43);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance'
  });
  // The exploration grid is owned and revealed by the game. Only sample it
  // here, filtering the edges into the snow haze instead of painting hard tiles.
  const cols = Math.ceil(width / cell),
    rows = Math.ceil(height / cell);
  const fogPixels = new Uint8Array(cols * rows * 4);
  const veil = new THREE.DataTexture(fogPixels, cols, rows, THREE.RGBAFormat);
  veil.minFilter = veil.magFilter = THREE.LinearFilter;
  const grid = new THREE.Vector4();
  function readExploration(seen) {
    let changed = false;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const i = (row * cols + col) * 4;
        const value = seen?.[col + ',' + row] ? 0 : 255;
        if (fogPixels[i] === value) continue;
        fogPixels[i] = value;
        changed = true;
      }
    if (changed) veil.needsUpdate = true;
  }
  veil.needsUpdate = true;
  const resources = new Set([veil]);
  function dispose() {
    for (const root of [scene, film])
      root.traverse((o) => {
        if (o.geometry) resources.add(o.geometry);
        if (o.shadow?.map) resources.add(o.shadow.map);
        for (const m of [o.material, o.customDepthMaterial])
          if (m) {
            resources.add(m);
            if (m.map) resources.add(m.map);
          }
      });
    for (const r of resources) r.dispose();
    resources.clear();
    tap?.dispose();
    negative?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  // Fixed shadows and a tilt-shift colour pass adapted from hd2d-south.
  function initLight() {
    scene.add(new THREE.HemisphereLight(0xc4ddff, 0x91acce, 0.69));
    const sun = new THREE.DirectionalLight(0xffe6bd, 0.71);
    sun.position.set(-49, 64, 32);
    sun.castShadow = true;
    const shadow = sun.shadow;
    const size = min(renderer.capabilities.maxTextureSize, 2048);
    shadow.mapSize.set(size, size);
    Object.assign(shadow.camera, { left: -58, right: 58, top: 56, bottom: -56, near: 5, far: 166 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.00022;
    shadow.normalBias = 0.037;
    scene.add(sun);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Only static scenery casts into the sun atlas. The walker has a contact shadow.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  const focus = { value: vec(0, 0, 0) };
  function sightline(shader) {
    shader.uniforms.walker = focus;
    shader.uniforms.discovery = { value: veil };
    shader.uniforms.grid = { value: grid };
    const varying = 'varying vec4 sight; varying vec2 cellUV;\n';
    shader.vertexShader =
      'uniform vec3 walker; uniform vec4 grid;\n' +
      varying +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    cellUV=position.xz*grid.xy+grid.zw;
    vec3 eye=(viewMatrix*vec4(walker,1.)).xyz;
    sight=vec4(mvPosition.xy*eye.z/mvPosition.z-eye.xy,mvPosition.z-eye.z,position.y-walker.y);`
      );
    shader.fragmentShader =
      'uniform sampler2D discovery;\n' +
      varying +
      shader.fragmentShader
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
    float unknown=texture2D(discovery,cellUV).r;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.759,.859,.941),.62*unknown);`
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
    if(sight.z>.12 && sight.w>-.68) {
      float radius=length(sight.xy*vec2(.69,.57));
      float grain=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(smoothstep(1.05,1.8,radius)<grain) discard;
    }`
        );
  }
  const film = new THREE.Scene();
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  let negative, grade, tap;
  function lens() {
    const mip = renderer.capabilities.isWebGL2;
    negative = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      generateMipmaps: mip
    });
    tap = window.HD2DActors.depthTap(THREE, renderer, camera);
    tap?.attach(negative);
    // The reduced pass copies one texel to each drawing-buffer pixel.
    if (tap) tap.target.texture.minFilter = tap.target.texture.magFilter = THREE.NearestFilter;
    grade = new THREE.ShaderMaterial({
      uniforms: {
        picture: { value: negative.texture },
        pixel: { value: new THREE.Vector2() }
      },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      varying vec2 st;
      void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
      fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 pixel;
      varying vec2 st;
      void main(){
        // A narrow focus band through the traveller, a lighter wash at the edges.
        vec2 uv=st;
        vec2 edge=abs(2.*uv-1.);

        float bokeh=1.85*smoothstep(.58,1.08,edge.y);
        vec2 offset=pixel*(.36+.45*bokeh);
        vec3 ink=texture2D(picture,uv,bokeh).rgb*.44;
        ink+=texture2D(picture,uv+offset,bokeh).rgb*.14;
        ink+=texture2D(picture,uv-offset,bokeh).rgb*.14;
        ink+=texture2D(picture,uv+vec2(offset.x,-offset.y),bokeh).rgb*.14;
        ink+=texture2D(picture,uv+vec2(-offset.x,offset.y),bokeh).rgb*.14;
        vec3 bloom=texture2D(picture,uv,4.).rgb;
        ink+=max(bloom-.63,0.)*.16;
        ink=(ink-.44)*1.076+.43;
        ink+=vec3(.012,.038,.081)*(1.-smoothstep(.12,.6,ink.g));
        float vignette=dot(edge,edge);
        vec3 gold=vec3(1.,.77,.54);
        ink+=gold*max(.0,.76-length(vec2(uv.x-.26,uv.y-1.15)))*.16;
        ink*=1.-.123*vignette;
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
        gl_FragColor=vec4(ink+.018*grain,1.);
      }
    `
    });
    film.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade));
  }

  let model;
  try {
    initLight();
    lens();
    model = buildNorth(THREE, renderer, scene, layout, world.pois, width, height, sightline);
  } catch (error) {
    dispose();
    throw error;
  }
  const { pickable, worldX, worldZ, unit, floorAt } = model;
  grid.set(unit / (cols * cell), unit / (rows * cell), width / (2 * cols * cell), height / (2 * rows * cell));
  const visibleMeshes = [];
  const doorHits = [];
  const ray = new THREE.Raycaster();
  const aim = new THREE.Vector2();
  const projected = vec();
  let w = 0,
    h = 0,
    minDepthId = 0,
    prevX,
    prevY,
    prevLimit;
  const full = 1920,
    reduced = 896,
    low = 448;
  let lastMove = 0,
    late = 0,
    quick = 0,
    motionLimit = full;
  function render(p, newWidth, newHeight, dpr, seen) {
    // Collect a completed PBO before submitting more GPU work. Poll even
    // when the terrain is cached, so the last step can finish after stopping.
    const depth = tap?.poll();
    const frame = depth && depth.id >= minDepthId ? depth : null;
    const portrait = newWidth / newHeight < 0.8;
    // Only reduce the moving background on a measured slow device. The native
    // sprite layer, idle scene, camera, input and simulation keep their settings.
    const now = performance.now(),
      gap = now - lastMove;
    if (world.moving) {
      if (lastMove && gap < 1200) {
        late = gap > 54 ? late + 1 : 0;
        quick = gap < 39 ? quick + 1 : 0;
        if (late >= 2 || gap > 240) motionLimit = min(motionLimit, gap > 145 ? low : reduced);
        // Recover a quality step after sustained smooth motion. One short
        // stall should not leave a fast device at low resolution forever.
        if (quick >= 120) {
          motionLimit = motionLimit === low ? reduced : full;
          quick = 0;
        }
      }
      lastMove = now;
    } else lastMove = late = 0;
    const limit = world.moving ? motionLimit : full;
    const scale = min(dpr, 1.5, limit / max(newWidth, newHeight));
    const rw = Math.round(newWidth * scale),
      rh = Math.round(newHeight * scale);
    if (
      w === newWidth &&
      h === newHeight &&
      rw === canvas.width &&
      rh === canvas.height &&
      prevX === p.x &&
      prevY === p.y &&
      prevLimit === limit
    )
      return { changed: false, frame };
    // A jump beyond the sightline opening or a rotation invalidates the old
    // foreground. Normal walking can still sample the last frame in its own VP.
    const resized = w !== newWidth || h !== newHeight;
    const cut = resized || Math.hypot(p.x - prevX, p.y - prevY) > 1.8 * unit;
    if (resized || rw !== canvas.width || rh !== canvas.height) {
      w = newWidth;
      h = newHeight;
      camera.aspect = w / h;
      camera.fov = portrait ? 51 : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh, false);
    }
    readExploration(seen);
    prevX = p.x;
    prevY = p.y;
    prevLimit = limit;
    const x = worldX(p.x),
      z = worldZ(p.y),
      y = floorAt(x, z);
    camera.position.set(x, 13.1 + y, z + 17.9);
    if (h <= 450 && w > h) camera.lookAt(x, 0.95 + y, z - 2);
    else camera.lookAt(x, 1.56 + y, z - 3.5);
    focus.value.set(x, y + 1.03, z);
    model.frame(x, z);
    visibleMeshes.length = 0;
    for (const m of pickable) if (m.visible) visibleMeshes.push(m);
    const reducedPass = limit < full;
    if (reducedPass) tap?.size(rw, rh);
    else if (negative.width !== rw || negative.height !== rh) {
      negative.setSize(rw, rh);
      grade.uniforms.pixel.value.set(1 / rw, 1 / rh);
    }
    const target = reducedPass ? tap?.target ?? null : negative;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    if (reducedPass && tap) {
      // blit overwrites every pixel with depth testing off.
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        tap.blit();
      } finally {
        renderer.autoClear = clear;
      }
    } else if (!reducedPass) {
      renderer.setRenderTarget(null);
      renderer.render(film, screenCamera);
    }
    const depthId = tap?.capture(target);
    if (cut && tap) minDepthId = depthId;
    return { changed: true, frame: cut ? null : frame };
  }
  function project(p, above = 0) {
    const x = worldX(p.x),
      z = worldZ(p.y),
      y = floorAt(x, z) + above;
    projected.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -projected.z;
    if (depth < 0.6) return null;
    projected.applyMatrix4(camera.projectionMatrix);
    const ppm = (h * camera.projectionMatrix.elements[5]) / (2 * depth);
    return {
      x: w * (0.5 + 0.5 * projected.x),
      y: h * (0.5 - 0.5 * projected.y),
      scale: ppm / unit,
      ppm,
      scene: [x, y, z],
      depth
    };
  }
  function pick(x, y) {
    aim.set((x / w) * 2 - 1, 1 - (y / h) * 2);
    ray.setFromCamera(aim, camera);
    const { origin, direction } = ray.ray;
    // Intersect the same height field used for the actor's feet.
    if (direction.y >= 0) return null;
    let lo = 0,
      hi = -origin.y / direction.y;
    const hit = vec();
    for (let i = 0; i < 16; i++) {
      const t = (lo + hi) / 2;
      ray.ray.at(t, hit);
      if (hit.y > floorAt(hit.x, hit.z)) lo = t;
      else hi = t;
    }
    ray.far = hi + 0.18;
    const mesh = ray.intersectObjects(visibleMeshes, false).find(({ point }) => {
      // Ignore front geometry cut away by the sightline shader.
      const q = point.clone().applyMatrix4(camera.matrixWorldInverse);
      const eye = focus.value.clone().applyMatrix4(camera.matrixWorldInverse);
      return (
        point.y < focus.value.y - 0.68 ||
        q.z - eye.z <= 0.12 ||
        Math.hypot(0.69 * ((q.x * eye.z) / q.z - eye.x), 0.57 * ((q.y * eye.z) / q.z - eye.y)) > 1.35
      );
    });
    const pos = { x: hit.x * unit + width / 2, y: hit.z * unit + height / 2 };
    if (mesh) return { ...pos, id: mesh.object.userData.site };
    return pos.x >= 0 && pos.y >= 0 && pos.x <= width && pos.y <= height ? pos : null;
  }
  function occluded(p, above = 1, ownSite = null) {
    const x = worldX(p.x),
      z = worldZ(p.y),
      target = vec(x, floorAt(x, z) + above, z);
    const delta = target.sub(camera.position);
    ray.far = delta.length() - 0.08;
    ray.set(camera.position, delta.normalize());
    // A door cannot occlude itself. Skip its (often detailed) facade before
    // testing triangles, and stop at the first foreign obstruction. Picking
    // still needs the complete sorted intersections above.
    for (const mesh of visibleMeshes) {
      if (mesh.userData.site === ownSite) continue;
      if (ray.intersectObject(mesh, false, doorHits).length) {
        doorHits.length = 0;
        return true;
      }
    }
    return false;
  }
  return { render, project, pick, occluded, dispose };
}
