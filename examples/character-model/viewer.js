// Three.js r128 经典脚本。角色只依赖 GLB 内的皮肤、贴图和动作。
const canvas = document.querySelector('canvas');
const play = document.querySelector('#play');
const bones = document.querySelector('#bones');
const seek = document.querySelector('input');
const clockLabel = document.querySelector('output');
const clips = document.querySelectorAll('[data-clip]');

async function preview() {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 30);
  camera.position.set(-1.2, 1.9, 6);
  const controls = new THREE.OrbitControls(camera, canvas);
  controls.target.set(0, .765, 0);
  controls.enablePan = false;
  controls.minZoom = .6;
  controls.maxZoom = 3;
  controls.maxPolarAngle = Math.PI * .5;
  controls.update();
  controls.saveState();
  document.querySelector('#reset').onclick = () => controls.reset();
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    const half = Math.max(1.04, 1.08 / aspect);
    Object.assign(camera, {left: -half * aspect, right: half * aspect, top: half, bottom: -half});
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }).observe(canvas);

  scene.add(new THREE.HemisphereLight(0xfff8ed, 0xc7e3db, .57));
  const sun = new THREE.DirectionalLight(0xfff1de, .71);
  sun.position.set(-3, 5, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -1.6, right: 1.6, top: 2, bottom: -1.2});
  sun.shadow.normalBias = .006;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffefcb, .54);
  rim.position.set(2, 3, -3);
  scene.add(rim);

  // 地台只在预览页中，导出的角色可独立使用。
  function disk(radius, y, height, color) {
    const surface = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 96),
      new THREE.MeshStandardMaterial({color: new THREE.Color(color).convertSRGBToLinear()}));
    surface.position.y = y;
    surface.receiveShadow = true;
    scene.add(surface);
  }
  disk(.86, -.05, .078, 0x54877c);
  disk(.864, -.026, .012, 0xeaba66);
  disk(.858, -.009, .018, 0xb9d5c8);
  const trim = new THREE.Mesh(new THREE.RingGeometry(.787, .795, 96),
    new THREE.MeshBasicMaterial({color: new THREE.Color(0xc19749).convertSRGBToLinear()}));
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = .001;
  scene.add(trim);

  const gltf = await new THREE.GLTFLoader().loadAsync('./qinghe.glb');
  const model = gltf.scene;
  const skin = model.getObjectByProperty('isSkinnedMesh', true);
  if (!skin?.skeleton.bones.length) throw new Error('缺少蒙皮或骨骼');
  skin.castShadow = skin.receiveShadow = true;
  scene.add(model);
  const helper = new THREE.SkeletonHelper(model);
  helper.material.depthTest = false;
  helper.material.depthWrite = false;
  helper.renderOrder = 10;
  helper.visible = false;
  scene.add(helper);
  bones.onclick = () => {
    helper.visible = !helper.visible;
    bones.setAttribute('aria-pressed', String(helper.visible));
  };

  const mixer = new THREE.AnimationMixer(model);
  let action, playing = true;
  function select(name) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip?.duration) throw new Error('找不到可播放的动作 ' + name);
    action?.stop();
    action = mixer.clipAction(clip).reset().play();
    mixer.update(0);
    for (const button of clips) button.setAttribute('aria-pressed', String(button.dataset.clip === name));
  }
  select('Wave');
  for (const button of clips) button.onclick = () => select(button.dataset.clip);
  play.onclick = () => {
    playing = !playing;
    play.title = playing ? '暂停' : '播放';
    play.setAttribute('aria-label', play.title);
    play.querySelector('path').setAttribute('d', playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3l15 9L6 21z');
  };
  seek.oninput = () => {
    action.time = Math.min(+seek.value, .999999) * action.getClip().duration;
    mixer.update(0);
  };
  for (const control of document.querySelectorAll('button,input')) control.disabled = false;
  document.querySelector('#status').textContent =
    skin.skeleton.bones.length + ' 根骨骼 · ' + gltf.animations.length + ' 段动画';

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .1);
    if (playing) mixer.update(dt);
    const duration = action.getClip().duration;
    seek.value = action.time / duration;
    clockLabel.value = action.time.toFixed(2) + ' / ' + duration.toFixed(2) + ' s';
    renderer.render(scene, camera);
  });
  return {renderer, scene, camera, skin, helper, mixer, get action() { return action; }};
}

// 在开发者工具中执行 await viewer 可查看当前动作和骨骼。
const viewer = preview().catch(error => {
  document.querySelector('#status').textContent = '加载失败';
  const message = document.querySelector('#error');
  message.textContent = '请从仓库根目录启动 HTTP 服务，并检查 WebGL 和资源路径。' + error.message;
  message.hidden = false;
  console.error(error);
});
