/* chunk-loader.js — On-demand per-chapter lazy chunk loader & content-hashed asset URL helper (ES5).
 * Keeps L1 first screen <= 2.5 MB by deferring L2-L7 chapter modules, L1-L7 cutscenes,
 * cat runtime (GLTFLoader + meshopt + Shell fur + cat-models), and L7 media until needed.
 * Also supports single-file.py inline <script type="text/plain" data-chunk="..."> with zero network requests. */
(function (window, document) {
  'use strict';

  var loaded = {};
  var promises = {};
  var loadMs = {};
  var errors = {};

  function assetUrl(rel) {
    var clean = String(rel || '').replace(/^\.\//, '');
    var h = window.__assetHashes && window.__assetHashes[clean];
    return './' + clean + (h ? '?v=' + h : '');
  }

  function injectCss(id, cssText) {
    if (!cssText) return;
    var domId = 'chunk-css-' + id;
    if (document.getElementById(domId)) return;
    var st = document.createElement('style');
    st.id = domId;
    st.textContent = cssText;
    document.head.appendChild(st);
  }

  function evalInline(id) {
    var el = document.querySelector('script[data-chunk="' + id + '"]');
    if (!el) return false;
    var t0 = window.performance ? performance.now() : Date.now();
    var s = document.createElement('script');
    s.textContent = el.textContent;
    document.head.appendChild(s);
    if (s.parentNode) s.parentNode.removeChild(s);
    loaded[id] = true;
    loadMs[id] = Math.round(((window.performance ? performance.now() : Date.now()) - t0) * 10) / 10;
    return true;
  }

  function fetchScript(id, attempt) {
    return new Promise(function (resolve) {
      var t0 = window.performance ? performance.now() : Date.now();
      var s = document.createElement('script');
      s.async = true;
      s.src = assetUrl('chunks/' + id + '.js');
      s.onload = function () {
        loaded[id] = true;
        loadMs[id] = Math.round(((window.performance ? performance.now() : Date.now()) - t0) * 10) / 10;
        if (s.parentNode) s.parentNode.removeChild(s);
        resolve(true);
      };
      s.onerror = function () {
        if (s.parentNode) s.parentNode.removeChild(s);
        if (attempt < 1) {
          setTimeout(function () { fetchScript(id, attempt + 1).then(resolve); }, 250);
          return;
        }
        errors[id] = (errors[id] || 0) + 1;
        delete promises[id];
        if (window.GardenTelemetry && window.GardenTelemetry.track) {
          window.GardenTelemetry.track('runtime_health', { kind: 'chunk_load_error', chunk: id });
        }
        resolve(false);
      };
      document.head.appendChild(s);
    });
  }

  function load(id) {
    if (loaded[id]) return Promise.resolve(true);
    if (promises[id]) return promises[id];
    if (evalInline(id)) {
      promises[id] = Promise.resolve(true);
      return promises[id];
    }
    promises[id] = fetchScript(id, 0);
    return promises[id];
  }

  function loadAll(ids) {
    var list = Array.isArray(ids) ? ids : [ids];
    return Promise.all(list.map(load)).then(function (res) {
      for (var i = 0; i < res.length; i++) if (!res[i]) return false;
      return true;
    });
  }

  window.__assetUrl = assetUrl;
  window.__gardenChunks = {
    load: load,
    loadAll: loadAll,
    isLoaded: function (id) { return !!loaded[id]; },
    injectCss: injectCss,
    status: function () {
      return {
        loaded: Object.keys(loaded),
        pending: Object.keys(promises).filter(function (k) { return !loaded[k]; }),
        loadMs: JSON.parse(JSON.stringify(loadMs)),
        errors: JSON.parse(JSON.stringify(errors))
      };
    }
  };
})(window, document);
