/* webgl-recovery.js — Graceful WebGL webglcontextlost / webglcontextrestored recovery for 暮色浮岛 V9.7 (ES5).
 * Prevents permanent blank canvas on iOS Safari / WeChat / mobile GPU context loss:
 *   1. Calls e.preventDefault() on webglcontextlost so the browser restores WebGL automatically.
 *   2. Pauses the Three.js render loop, flushes pending saves, logs runtime_health telemetry,
 *      and displays a gentle non-destructive recovery overlay (with manual reload fallback after 4s).
 *   3. On webglcontextrestored, re-uploads all textures, shader uniform textures, geometry/instance
 *      buffers, and SkinnedMesh bone textures, restores DPR & canvas size, restarts the render loop,
 *      and logs recovery downtime. */
(function (window, document) {
  'use strict';

  var T = window.THREE;
  var state = {
    attached: false,
    lost: false,
    lostCount: 0,
    restoredCount: 0,
    lastLostAt: 0,
    lastRestoredAt: 0,
    lastDowntimeMs: 0,
    refreshedTextures: 0,
    refreshedMaterials: 0,
    refreshedSkeletons: 0
  };
  var banner = null, reloadBtn = null, fallbackTimer = null;

  function ensureStyle() {
    if (document.getElementById('webglRecoveryStyle')) return;
    var st = document.createElement('style');
    st.id = 'webglRecoveryStyle';
    st.textContent = [
      '#webglLostBanner{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(18,22,42,.82);backdrop-filter:blur(6px);color:#f6f1ff;text-align:center}',
      '#webglLostBanner[hidden]{display:none!important}',
      '#webglLostBanner .wgl-card{max-width:320px;padding:22px 20px;border-radius:18px;background:rgba(36,42,72,.92);border:1px solid rgba(226,214,255,.32);box-shadow:0 16px 48px rgba(4,8,24,.55)}',
      '#webglLostBanner h3{margin:0 0 8px;font-size:16px;font-weight:600;color:#ffe6b8}',
      '#webglLostBanner p{margin:0;font-size:13px;line-height:1.55;color:#dbe4ff}',
      '#webglLostBanner button{margin-top:14px;min-height:44px;padding:0 18px;border-radius:12px;border:1px solid rgba(255,226,170,.45);background:rgba(255,214,148,.2);color:#fff7e6;font-size:13px;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function ensureBanner() {
    if (banner) return banner;
    ensureStyle();
    banner = document.createElement('div');
    banner.id = 'webglLostBanner';
    banner.hidden = true;
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.innerHTML = '<div class="wgl-card"><h3>画面暂时休眠</h3><p>正在温柔恢复小岛画面，你的进度已安全保存……</p><button id="webglReloadBtn" type="button" hidden>重新加载画面</button></div>';
    document.body.appendChild(banner);
    reloadBtn = document.getElementById('webglReloadBtn');
    if (reloadBtn) reloadBtn.onclick = function () { window.location.reload(); };
    return banner;
  }

  function showBanner() {
    var b = ensureBanner();
    b.hidden = false;
    if (reloadBtn) reloadBtn.hidden = true;
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(function () {
      if (state.lost && reloadBtn) reloadBtn.hidden = false;
    }, 4000);
  }

  function hideBanner() {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
    if (banner) banner.hidden = true;
    if (reloadBtn) reloadBtn.hidden = true;
  }

  var TEX_SLOTS = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap', 'specularMap'];

  function refreshSceneResources(scene) {
    var seenTex = new Set(), seenMat = new Set(), seenGeo = new Set(), seenSkel = new Set();
    var texCount = 0, matCount = 0, skelCount = 0;

    function markTex(tex) {
      if (!tex || !tex.isTexture || seenTex.has(tex)) return;
      seenTex.add(tex);
      tex.needsUpdate = true;
      texCount++;
    }

    function markMat(m) {
      if (!m || seenMat.has(m)) return;
      seenMat.add(m);
      m.needsUpdate = true;
      matCount++;
      for (var i = 0; i < TEX_SLOTS.length; i++) {
        if (m[TEX_SLOTS[i]]) markTex(m[TEX_SLOTS[i]]);
      }
      if (m.uniforms) {
        for (var u in m.uniforms) {
          if (!Object.prototype.hasOwnProperty.call(m.uniforms, u)) continue;
          var val = m.uniforms[u] && m.uniforms[u].value;
          if (val && val.isTexture) markTex(val);
        }
      }
    }

    if (scene && scene.traverse) {
      scene.traverse(function (obj) {
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            for (var i = 0; i < obj.material.length; i++) markMat(obj.material[i]);
          } else {
            markMat(obj.material);
          }
        }
        if (obj.geometry && !seenGeo.has(obj.geometry)) {
          seenGeo.add(obj.geometry);
          var attrs = obj.geometry.attributes;
          if (attrs) {
            for (var k in attrs) {
              if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k]) attrs[k].needsUpdate = true;
            }
          }
          if (obj.geometry.index) obj.geometry.index.needsUpdate = true;
        }
        if (obj.isInstancedMesh) {
          if (obj.instanceMatrix) obj.instanceMatrix.needsUpdate = true;
          if (obj.instanceColor) obj.instanceColor.needsUpdate = true;
        }
        if (obj.isSkinnedMesh && obj.skeleton && !seenSkel.has(obj.skeleton)) {
          seenSkel.add(obj.skeleton);
          if (obj.skeleton.boneTexture) {
            try { obj.skeleton.boneTexture.dispose(); } catch (e) { /* ignore */ }
            obj.skeleton.boneTexture = null;
          }
          skelCount++;
        }
      });
    }

    if (window.GardenCatFur && window.GardenCatFur.onContextRestored) {
      try { window.GardenCatFur.onContextRestored(); } catch (e) { /* ignore */ }
    }
    state.refreshedTextures = texCount;
    state.refreshedMaterials = matCount;
    state.refreshedSkeletons = skelCount;
  }

  function currentLevel() {
    try { return window.__kittens ? window.__kittens.state().level : 1; } catch (e) { return 1; }
  }

  function attach(renderer, scene, camera, opts) {
    if (!renderer || !renderer.domElement) return false;
    opts = opts || {};
    var canvas = renderer.domElement;
    if (canvas.__webglRecoveryBound) return true;
    canvas.__webglRecoveryBound = true;
    state.attached = true;

    canvas.addEventListener('webglcontextlost', function (e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      state.lost = true;
      state.lostCount++;
      state.lastLostAt = Date.now();
      window.__gardenContextLost = true;

      if (typeof opts.pauseLoop === 'function') {
        try { opts.pauseLoop(); } catch (err) { /* ignore */ }
      }
      if (typeof opts.flushSaves === 'function') {
        try { opts.flushSaves(); } catch (err) { /* ignore */ }
      }
      showBanner();

      if (window.GardenTelemetry && window.GardenTelemetry.track) {
        window.GardenTelemetry.track('runtime_health', {
          kind: 'webgl_context_lost',
          level: currentLevel(),
          lostCount: state.lostCount
        });
      }
    }, false);

    canvas.addEventListener('webglcontextrestored', function () {
      state.lost = false;
      state.restoredCount++;
      state.lastRestoredAt = Date.now();
      state.lastDowntimeMs = state.lastLostAt ? Math.max(0, state.lastRestoredAt - state.lastLostAt) : 0;
      window.__gardenContextLost = false;

      try {
        var dpr = typeof opts.getDpr === 'function' ? opts.getDpr() : Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (camera) {
          camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
          camera.updateProjectionMatrix();
        }
        refreshSceneResources(scene);
        renderer.render(scene, camera);
      } catch (err) { /* keep trying via loop */ }

      hideBanner();
      if (typeof opts.resumeLoop === 'function') {
        try { opts.resumeLoop(); } catch (err) { /* ignore */ }
      }
      if (typeof opts.toast === 'function') {
        try { opts.toast('画面已恢复 ✦', 2200); } catch (err) { /* ignore */ }
      }

      if (window.GardenTelemetry && window.GardenTelemetry.track) {
        window.GardenTelemetry.track('runtime_health', {
          kind: 'webgl_context_restored',
          level: currentLevel(),
          restoredCount: state.restoredCount,
          downtimeMs: state.lastDowntimeMs,
          refreshedTextures: state.refreshedTextures,
          refreshedMaterials: state.refreshedMaterials
        });
      }
    }, false);

    return true;
  }

  window.GardenWebGLRecovery = {
    attach: attach,
    refreshSceneResources: refreshSceneResources,
    isLost: function () { return state.lost; },
    state: function () { return JSON.parse(JSON.stringify(state)); }
  };
})(window, document);
