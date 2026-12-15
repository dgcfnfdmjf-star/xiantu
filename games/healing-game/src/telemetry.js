/* telemetry.js — 8-node lightweight local funnel & runtime health telemetry for 暮色浮岛 V9.7 (ES5).
 * Zero external network calls by default; persists a compact funnel summary under
 * healingGarden.telemetry.v1 (cleaned automatically by GardenReset). */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'healingGarden.telemetry.v1';
  var MAX_EVENTS = 200;
  var NODES = [
    'boot_ready',
    'session_start',
    'chapter_enter',
    'first_interaction',
    'chapter_complete',
    'cutscene_end',
    'holo_card_claim',
    'runtime_health'
  ];
  var NODE_SET = {};
  for (var i = 0; i < NODES.length; i++) NODE_SET[NODES[i]] = true;

  var doc = root.document || null;
  var bootEpoch = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
  function makeSessionSuffix() {
    if (window.crypto && window.crypto.getRandomValues) {
      var u = new Uint32Array(1);
      window.crypto.getRandomValues(u);
      return (u[0] % 1000000).toString(36);
    }
    var n = (Date.now() ^ (window.performance ? Math.floor(window.performance.now() * 1000) : 0)) >>> 0;
    return (n % 1000000).toString(36);
  }
  var sessionId = 's_' + Date.now().toString(36) + '_' + makeSessionSuffix();
  var events = [];
  var sink = null;
  var bootTracked = false;
  var startTracked = false;
  var chapterEnterAt = {};
  var firstInteracted = {};
  var currentLevel = 1;

  function nowMs() {
    return (root.performance && root.performance.now) ? Math.round(root.performance.now() - bootEpoch) : 0;
  }

  function defaultSummary() {
    var counts = {};
    for (var k = 0; k < NODES.length; k++) counts[NODES[k]] = 0;
    return {
      v: 1,
      sessions: 0,
      counts: counts,
      chaptersEntered: [],
      chaptersCompleted: [],
      cardsClaimed: [],
      healthCounts: {},
      lastEventAt: 0
    };
  }

  function sanitizeArray(arr, maxVal) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var k = 0; k < arr.length; k++) {
      var n = +arr[k];
      if (isFinite(n) && n >= 1 && n <= maxVal && out.indexOf(n) < 0) out.push(n);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function loadSummary() {
    var s = defaultSummary();
    try {
      var raw = root.localStorage ? root.localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return s;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return s;
      s.sessions = (typeof d.sessions === 'number' && isFinite(d.sessions) && d.sessions >= 0) ? Math.floor(d.sessions) : 0;
      if (d.counts && typeof d.counts === 'object') {
        for (var k = 0; k < NODES.length; k++) {
          var v = d.counts[NODES[k]];
          s.counts[NODES[k]] = (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.floor(v) : 0;
        }
      }
      s.chaptersEntered = sanitizeArray(d.chaptersEntered, 7);
      s.chaptersCompleted = sanitizeArray(d.chaptersCompleted, 7);
      s.cardsClaimed = sanitizeArray(d.cardsClaimed, 7);
      if (d.healthCounts && typeof d.healthCounts === 'object') {
        for (var hk in d.healthCounts) {
          if (Object.prototype.hasOwnProperty.call(d.healthCounts, hk) && typeof d.healthCounts[hk] === 'number' && isFinite(d.healthCounts[hk])) {
            s.healthCounts[hk] = Math.max(0, Math.floor(d.healthCounts[hk]));
          }
        }
      }
      s.lastEventAt = (typeof d.lastEventAt === 'number' && isFinite(d.lastEventAt)) ? d.lastEventAt : 0;
    } catch (e) { /* storage disabled or corrupt: start clean */ }
    return s;
  }

  var summary = loadSummary();

  function persist() {
    if (root.GardenReset && root.GardenReset.pending && root.GardenReset.pending()) return;
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(summary));
    } catch (e) { /* private mode / quota: ignore */ }
  }

  function clonePayload(p) {
    if (!p || typeof p !== 'object') return {};
    var out = {};
    for (var k in p) {
      if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
      var v = p[k];
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) out[k] = v;
    }
    return out;
  }

  function addUnique(list, n) {
    n = +n;
    if (!isFinite(n) || n < 1 || n > 7) return;
    if (list.indexOf(n) < 0) {
      list.push(n);
      list.sort(function (a, b) { return a - b; });
    }
  }

  function track(node, payload) {
    if (!NODE_SET[node]) return false;
    var data = clonePayload(payload);
    if (node === 'boot_ready') {
      if (bootTracked) return false;
      bootTracked = true;
      if (data.bootMs === undefined) data.bootMs = nowMs();
    } else if (node === 'session_start') {
      if (startTracked) return false;
      startTracked = true;
      summary.sessions++;
      if (data.timeToStartMs === undefined) data.timeToStartMs = nowMs();
    } else if (node === 'chapter_enter') {
      var lv = +data.level || currentLevel;
      if (data.fromLevel === undefined) data.fromLevel = currentLevel;
      currentLevel = lv;
      chapterEnterAt[lv] = nowMs();
      addUnique(summary.chaptersEntered, lv);
    } else if (node === 'first_interaction') {
      var ilv = +data.level || currentLevel;
      if (firstInteracted[ilv]) return false;
      firstInteracted[ilv] = true;
      data.level = ilv;
      if (data.sinceEnterSec === undefined && chapterEnterAt[ilv] !== undefined) {
        data.sinceEnterSec = Math.round((nowMs() - chapterEnterAt[ilv]) / 100) / 10;
      }
    } else if (node === 'chapter_complete') {
      var clv = +data.level || currentLevel;
      data.level = clv;
      if (data.durationSec === undefined && chapterEnterAt[clv] !== undefined) {
        data.durationSec = Math.round((nowMs() - chapterEnterAt[clv]) / 100) / 10;
      }
      addUnique(summary.chaptersCompleted, clv);
    } else if (node === 'holo_card_claim') {
      addUnique(summary.cardsClaimed, +data.level || +data.cardLevel);
    } else if (node === 'runtime_health') {
      var hk = String(data.kind || 'unknown');
      summary.healthCounts[hk] = (summary.healthCounts[hk] || 0) + 1;
      if (data.level === undefined) data.level = currentLevel;
    }

    var evt = {
      node: node,
      ts: Date.now(),
      tMs: nowMs(),
      sid: sessionId,
      data: data
    };
    events.push(evt);
    if (events.length > MAX_EVENTS) events.shift();
    summary.counts[node] = (summary.counts[node] || 0) + 1;
    summary.lastEventAt = evt.ts;
    persist();

    if (typeof sink === 'function') {
      try { sink(evt); } catch (e) { /* never break gameplay */ }
    }
    return true;
  }

  function flushBeacon() {
    var endpoint = root.__GARDEN_TELEMETRY_ENDPOINT;
    if (!endpoint || !events.length || !root.navigator || typeof root.navigator.sendBeacon !== 'function') return;
    try {
      var body = JSON.stringify({ sid: sessionId, summary: summary, recent: events.slice(-20) });
      root.navigator.sendBeacon(endpoint, body);
    } catch (e) { /* ignore beacon errors */ }
  }

  if (root.addEventListener) {
    root.addEventListener('pagehide', function () { persist(); flushBeacon(); });
  }
  if (doc && doc.addEventListener) {
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) persist(); });
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    nodes: function () { return NODES.slice(); },
    track: track,
    trackFirstInteraction: function (level, action, extra) {
      var d = clonePayload(extra);
      d.level = level || currentLevel;
      d.action = action || 'tap';
      return track('first_interaction', d);
    },
    setSink: function (fn) { sink = typeof fn === 'function' ? fn : null; },
    events: function () { return JSON.parse(JSON.stringify(events)); },
    summary: function () { return JSON.parse(JSON.stringify(summary)); },
    exportJSON: function () { return JSON.stringify({ sid: sessionId, summary: summary, events: events }); },
    clear: function () {
      events.length = 0;
      summary = defaultSummary();
      bootTracked = false; startTracked = false;
      chapterEnterAt = {}; firstInteracted = {};
      try { if (root.localStorage) root.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    }
  };

  root.GardenTelemetry = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
