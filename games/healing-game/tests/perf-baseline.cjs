'use strict';

// Performance baseline measurement for 暮色浮岛 (games/healing-game/).
// Read-only measurement harness — does not modify any game code or saved state.
//
// Prerequisites:
//   python3 games/healing-game/scripts/build.py
//
// Usage:
//   node games/healing-game/tests/perf-baseline.cjs
//
// Optional environment overrides:
//   PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH  Explicit Chromium binary path
//   PERF_RUNS                            Number of runs (default: 3)
//   PERF_DURATION_MS                     Idle / moving capture window in ms (default: 30000)
//   PERF_PROFILE_MS                      CDP CPU profiler capture window per mode in ms (default: 8000)
//   PERF_VIEWPORT_W / PERF_VIEWPORT_H    Viewport CSS size (default: 390 x 844)
//   PERF_DPR                             Device scale factor (default: 1)

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (err) {
    const npxRoot = path.join(os.homedir(), '.npm', '_npx');
    if (fs.existsSync(npxRoot)) {
      const candidates = [];
      for (const entry of fs.readdirSync(npxRoot)) {
        const modPath = path.join(npxRoot, entry, 'node_modules', 'playwright');
        if (fs.existsSync(modPath)) {
          const stat = fs.statSync(modPath);
          candidates.push({ modPath, mtimeMs: stat.mtimeMs });
        }
      }
      candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const c of candidates) {
        try {
          const pw = require(c.modPath);
          if (pw && pw.chromium && fs.existsSync(pw.chromium.executablePath())) {
            return pw;
          }
        } catch (_) { /* try next */ }
      }
      for (const c of candidates) {
        try {
          return require(c.modPath);
        } catch (_) { /* try next */ }
      }
    }
    throw err;
  }
}

const { chromium } = loadPlaywright();

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(__dirname, '../../../output/playwright/perf-baseline');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

const RUNS = Math.max(1, Number(process.env.PERF_RUNS || 3));
const DURATION_MS = Math.max(2000, Number(process.env.PERF_DURATION_MS || 30000));
const PROFILE_MS = Math.max(1000, Number(process.env.PERF_PROFILE_MS || 10000));
const WARMUP_MS = Math.max(500, Number(process.env.PERF_WARMUP_MS || 2000));
const VIEWPORT = {
  width: Number(process.env.PERF_VIEWPORT_W || 390),
  height: Number(process.env.PERF_VIEWPORT_H || 844),
};
const DPR = Number(process.env.PERF_DPR || 1);

function round(v, digits = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

function mean(arr) {
  const valid = arr.filter(Number.isFinite);
  if (!valid.length) return null;
  return valid.reduce((s, v) => s + v, 0) / valid.length;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeDist(values) {
  const valid = values.filter(Number.isFinite);
  if (!valid.length) return { n: 0 };
  const sorted = valid.slice().sort((a, b) => a - b);
  return {
    n: sorted.length,
    min: round(sorted[0], 2),
    mean: round(mean(sorted), 2),
    p50: round(percentile(sorted, 50), 2),
    p90: round(percentile(sorted, 90), 2),
    p95: round(percentile(sorted, 95), 2),
    p99: round(percentile(sorted, 99), 2),
    max: round(sorted[sorted.length - 1], 2),
  };
}

function summarizeFrames(frames, wallElapsedMs) {
  const intervals = frames.map(f => f.interval).filter(v => Number.isFinite(v) && v > 0);
  const jsWork = frames.map(f => f.jsWorkMs).filter(Number.isFinite);
  const drawCalls = frames.map(f => f.drawCalls).filter(Number.isFinite);
  const triangles = frames.map(f => f.triangles).filter(Number.isFinite);
  const points = frames.map(f => f.points).filter(Number.isFinite);
  const programSwitches = frames.map(f => f.programSwitches).filter(Number.isFinite);
  const bufferSubData = frames.map(f => f.bufferSubData).filter(Number.isFinite);

  const sumIntervals = intervals.reduce((s, v) => s + v, 0);
  const avgFps = sumIntervals > 0 ? (intervals.length * 1000) / sumIntervals : 0;

  // Standard 1% low FPS: 1000 / mean(worst 1% frame intervals)
  const desc = intervals.slice().sort((a, b) => b - a);
  const worstCount = Math.max(1, Math.ceil(desc.length * 0.01));
  const worst1PctMeanMs = mean(desc.slice(0, worstCount));
  const onePercentLowFps = worst1PctMeanMs > 0 ? 1000 / worst1PctMeanMs : 0;

  return {
    frameCount: intervals.length,
    wallElapsedMs: round(wallElapsedMs, 1),
    measuredSpanMs: round(sumIntervals, 1),
    avgFps: round(avgFps, 2),
    onePercentLowFps: round(onePercentLowFps, 2),
    worst1PctFrameMs: round(worst1PctMeanMs, 2),
    frameIntervalMs: summarizeDist(intervals),
    jsWorkMs: summarizeDist(jsWork),
    drawCallsPerFrame: summarizeDist(drawCalls),
    trianglesPerFrame: summarizeDist(triangles),
    pointsPerFrame: summarizeDist(points),
    programSwitchesPerFrame: summarizeDist(programSwitches),
    bufferSubDataPerFrame: summarizeDist(bufferSubData),
  };
}

function analyzeCpuProfile(profile) {
  if (!profile || !Array.isArray(profile.nodes) || !Array.isArray(profile.samples)) {
    return { totalSampledMs: 0, sampleCount: 0, topSelf: [], topTotal: [] };
  }
  const nodeMap = new Map();
  const parentMap = new Map();
  for (const n of profile.nodes) {
    nodeMap.set(n.id, n);
    if (Array.isArray(n.children)) {
      for (const cid of n.children) parentMap.set(cid, n.id);
    }
  }

  const timeDeltas = profile.timeDeltas || [];
  const selfUs = new Map();
  const totalUs = new Map();
  let totalSampledUs = 0;

  for (let i = 0; i < profile.samples.length; i++) {
    const id = profile.samples[i];
    const dt = timeDeltas[i] || 0;
    totalSampledUs += dt;
    selfUs.set(id, (selfUs.get(id) || 0) + dt);

    const seen = new Set();
    let cur = id;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      totalUs.set(cur, (totalUs.get(cur) || 0) + dt);
      cur = parentMap.get(cur);
    }
  }

  const byKey = new Map();
  for (const [id, n] of nodeMap.entries()) {
    const cf = n.callFrame || {};
    const fn = cf.functionName || '(anonymous)';
    const url = cf.url || '(native)';
    const line = (cf.lineNumber ?? -1) + 1;
    const col = (cf.columnNumber ?? -1) + 1;
    const key = `${fn}|${url}|${line}:${col}`;
    const entry = byKey.get(key) || {
      functionName: fn,
      url,
      line,
      col,
      selfUs: 0,
      totalUs: 0,
    };
    entry.selfUs += selfUs.get(id) || 0;
    entry.totalUs += totalUs.get(id) || 0;
    byKey.set(key, entry);
  }

  const all = Array.from(byKey.values());
  const isMeta = e => ['(root)', '(idle)', '(program)', '(garbage collector)'].includes(e.functionName);
  const nonMeta = all.filter(e => !isMeta(e));
  const jsUs = nonMeta.reduce((s, e) => s + e.selfUs, 0);

  const fmt = e => ({
    functionName: e.functionName,
    url: e.url.replace(/^http:\/\/127\.0\.0\.1:\d+/, ''),
    line: e.line,
    col: e.col,
    selfMs: round(e.selfUs / 1000, 2),
    selfPctOfTotal: totalSampledUs > 0 ? round((e.selfUs / totalSampledUs) * 100, 2) : 0,
    selfPctOfJs: jsUs > 0 ? round((e.selfUs / jsUs) * 100, 2) : 0,
    totalMs: round(e.totalUs / 1000, 2),
    totalPctOfTotal: totalSampledUs > 0 ? round((e.totalUs / totalSampledUs) * 100, 2) : 0,
    totalPctOfJs: jsUs > 0 ? round((e.totalUs / jsUs) * 100, 2) : 0,
  });

  const breakdown = {};
  for (const name of ['(idle)', '(program)', '(garbage collector)']) {
    const sum = all.filter(e => e.functionName === name).reduce((s, e) => s + e.selfUs, 0);
    breakdown[name] = {
      ms: round(sum / 1000, 2),
      pct: totalSampledUs > 0 ? round((sum / totalSampledUs) * 100, 2) : 0,
    };
  }
  breakdown['(js+bindings)'] = {
    ms: round(jsUs / 1000, 2),
    pct: totalSampledUs > 0 ? round((jsUs / totalSampledUs) * 100, 2) : 0,
  };

  return {
    totalSampledMs: round(totalSampledUs / 1000, 2),
    jsMs: round(jsUs / 1000, 2),
    sampleCount: profile.samples.length,
    breakdown,
    topSelf: nonMeta.slice().sort((a, b) => b.selfUs - a.selfUs).slice(0, 25).map(fmt),
    topTotal: nonMeta.slice().sort((a, b) => b.totalUs - a.totalUs).slice(0, 25).map(fmt),
    _allNonMeta: nonMeta.map(fmt),
  };
}

function initScriptFn() {
  const perf = {
    firstRafMs: null,
    firstWebGLDrawMs: null,
    firstRenderCompleteMs: null,
    interactiveMs: null,
    recording: false,
    frames: [],
    glContext: null,
    glVersion: null,
    cur: {
      drawCalls: 0,
      triangles: 0,
      points: 0,
      lines: 0,
      programSwitches: 0,
      bufferSubData: 0,
    },
    lastFrameStart: null,
    currentFrameTs: null,
    frameJsWorkAccum: 0,
    inFrame: false,
  };
  window.__perf = perf;

  function resetCur() {
    perf.cur.drawCalls = 0;
    perf.cur.triangles = 0;
    perf.cur.points = 0;
    perf.cur.lines = 0;
    perf.cur.programSwitches = 0;
    perf.cur.bufferSubData = 0;
  }

  function countPrimitives(mode, count, instances) {
    const inst = instances || 1;
    perf.cur.drawCalls += 1;
    if (mode === 4) perf.cur.triangles += (count / 3) * inst; // TRIANGLES
    else if (mode === 5 || mode === 6) perf.cur.triangles += Math.max(0, count - 2) * inst; // TRIANGLE_STRIP / FAN
    else if (mode === 0) perf.cur.points += count * inst; // POINTS
    else if (mode === 1) perf.cur.lines += (count / 2) * inst; // LINES
    if (perf.firstWebGLDrawMs === null) {
      perf.firstWebGLDrawMs = performance.now();
    }
  }

  function wrapGLProto(proto) {
    if (!proto || proto.__perfWrapped) return;
    proto.__perfWrapped = true;

    const origDrawElements = proto.drawElements;
    if (origDrawElements) {
      proto.drawElements = function (mode, count, type, offset) {
        countPrimitives(mode, count, 1);
        return origDrawElements.apply(this, arguments);
      };
    }
    const origDrawArrays = proto.drawArrays;
    if (origDrawArrays) {
      proto.drawArrays = function (mode, first, count) {
        countPrimitives(mode, count, 1);
        return origDrawArrays.apply(this, arguments);
      };
    }
    const origDrawElementsInstanced = proto.drawElementsInstanced;
    if (origDrawElementsInstanced) {
      proto.drawElementsInstanced = function (mode, count, type, offset, instanceCount) {
        countPrimitives(mode, count, instanceCount);
        return origDrawElementsInstanced.apply(this, arguments);
      };
    }
    const origDrawArraysInstanced = proto.drawArraysInstanced;
    if (origDrawArraysInstanced) {
      proto.drawArraysInstanced = function (mode, first, count, instanceCount) {
        countPrimitives(mode, count, instanceCount);
        return origDrawArraysInstanced.apply(this, arguments);
      };
    }
    const origUseProgram = proto.useProgram;
    if (origUseProgram) {
      proto.useProgram = function () {
        perf.cur.programSwitches += 1;
        return origUseProgram.apply(this, arguments);
      };
    }
    const origBufferSubData = proto.bufferSubData;
    if (origBufferSubData) {
      proto.bufferSubData = function () {
        perf.cur.bufferSubData += 1;
        return origBufferSubData.apply(this, arguments);
      };
    }
  }

  if (typeof WebGLRenderingContext !== 'undefined') wrapGLProto(WebGLRenderingContext.prototype);
  if (typeof WebGL2RenderingContext !== 'undefined') wrapGLProto(WebGL2RenderingContext.prototype);

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type) {
    const ctx = origGetContext.apply(this, arguments);
    if (ctx && (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl')) {
      perf.glContext = ctx;
      perf.glVersion = type;
    }
    return ctx;
  };

  function checkInteractive() {
    if (perf.interactiveMs !== null) return;
    if (document.readyState === 'loading') return;
    const startEl = document.getElementById('start');
    if (
      startEl &&
      !startEl.classList.contains('hidden') &&
      getComputedStyle(startEl).display !== 'none' &&
      startEl.getBoundingClientRect().height > 0 &&
      window.__kittens &&
      window.GardenJourney &&
      window.GardenJourney.ready &&
      window.GardenClip &&
      window.GardenClip.world
    ) {
      perf.interactiveMs = performance.now();
    }
  }
  document.addEventListener('DOMContentLoaded', checkInteractive);

  const origRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return origRAF(function (ts) {
      const start = performance.now();
      if (perf.firstRafMs === null) perf.firstRafMs = start;

      const isNewTick = perf.currentFrameTs !== ts;
      if (isNewTick) {
        perf.currentFrameTs = ts;
        resetCur();
      }

      const drawsBefore = perf.cur.drawCalls;
      let err;
      try {
        cb(ts);
      } catch (e) {
        err = e;
      }
      const end = performance.now();
      const work = end - start;
      const drew = perf.cur.drawCalls > drawsBefore;

      if (drew && perf.firstRenderCompleteMs === null) {
        perf.firstRenderCompleteMs = end;
      }
      checkInteractive();

      if (perf.recording && drew) {
        const interval = perf.lastFrameStart === null ? null : start - perf.lastFrameStart;
        perf.lastFrameStart = start;
        perf.frames.push({
          t: start,
          interval,
          jsWorkMs: work,
          drawCalls: perf.cur.drawCalls,
          triangles: Math.round(perf.cur.triangles),
          points: Math.round(perf.cur.points),
          lines: Math.round(perf.cur.lines),
          programSwitches: perf.cur.programSwitches,
          bufferSubData: perf.cur.bufferSubData,
        });
      }
      if (err) throw err;
    });
  };
}

async function sampleMemory(cdp, page) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const map = {};
  for (const m of metrics) map[m.name] = m.value;
  const pageMem = await page.evaluate(() => {
    const m = performance.memory;
    return m
      ? {
          usedJSHeapSize: m.usedJSHeapSize,
          totalJSHeapSize: m.totalJSHeapSize,
          jsHeapSizeLimit: m.jsHeapSizeLimit,
        }
      : null;
  });
  return {
    tMs: Date.now(),
    cdpUsedMB: round((map.JSHeapUsedSize || 0) / (1024 * 1024), 3),
    cdpTotalMB: round((map.JSHeapTotalSize || 0) / (1024 * 1024), 3),
    domNodes: map.Nodes || null,
    eventListeners: map.JSEventListeners || null,
    perfMemUsedMB: pageMem ? round(pageMem.usedJSHeapSize / (1024 * 1024), 3) : null,
    perfMemTotalMB: pageMem ? round(pageMem.totalJSHeapSize / (1024 * 1024), 3) : null,
  };
}

async function collectSceneInfo(page) {
  return page.evaluate(() => {
    const perf = window.__perf;
    const gl = perf && perf.glContext;
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const canvas = document.querySelector('canvas:not(#bfTrail)');
    const trailCanvas = document.getElementById('bfTrail');
    const world = window.GardenClip && window.GardenClip.world;
    const counts = {
      objects: 0,
      meshes: 0,
      sprites: 0,
      points: 0,
      lines: 0,
      lights: 0,
      groups: 0,
      visibleMeshes: 0,
      visibleSprites: 0,
      visiblePoints: 0,
      uniqueGeometries: 0,
      uniqueMaterials: 0,
      uniqueTextures: 0,
      shaderMaterials: 0,
    };
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    if (world && world.scene) {
      world.scene.traverse(obj => {
        counts.objects++;
        if (obj.isMesh) {
          counts.meshes++;
          if (obj.visible) counts.visibleMeshes++;
        } else if (obj.isSprite) {
          counts.sprites++;
          if (obj.visible) counts.visibleSprites++;
        } else if (obj.isPoints) {
          counts.points++;
          if (obj.visible) counts.visiblePoints++;
        } else if (obj.isLine) {
          counts.lines++;
        } else if (obj.isLight) {
          counts.lights++;
        } else if (obj.isGroup) {
          counts.groups++;
        }
        if (obj.geometry) geos.add(obj.geometry);
        const ms = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (const m of ms) {
          if (!mats.has(m)) {
            mats.add(m);
            if (m.isShaderMaterial) counts.shaderMaterials++;
            for (const k of ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap']) {
              if (m[k]) texs.add(m[k]);
            }
          }
        }
      });
      counts.uniqueGeometries = geos.size;
      counts.uniqueMaterials = mats.size;
      counts.uniqueTextures = texs.size;
    }
    return {
      level: window.__kittens ? window.__kittens.state().level : null,
      flowerCount: window.__garden ? window.__garden.count() : null,
      butterflyCount: window.__bf && window.__bf.butterflies ? window.__bf.butterflies.length : null,
      viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
      canvasBacking: canvas ? { width: canvas.width, height: canvas.height } : null,
      trailCanvasBacking: trailCanvas ? { width: trailCanvas.width, height: trailCanvas.height } : null,
      glVersion: perf ? perf.glVersion : null,
      glRenderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : null,
      glVendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl ? gl.getParameter(gl.VENDOR) : null,
      sceneGraph: counts,
    };
  });
}

async function measureWindow(page, cdp, durationMs, driverFn) {
  await page.evaluate(() => {
    window.__perf.frames.length = 0;
    window.__perf.lastFrameStart = null;
    window.__perf.recording = true;
  });

  const memSamples = [];
  const t0 = Date.now();
  memSamples.push(await sampleMemory(cdp, page));

  let done = false;
  const memLoop = (async () => {
    while (!done) {
      await new Promise(r => setTimeout(r, 1000));
      if (done) break;
      try {
        memSamples.push(await sampleMemory(cdp, page));
      } catch (_) { /* ignore if closing */ }
    }
  })();

  if (driverFn) {
    await driverFn(durationMs);
  } else {
    await page.waitForTimeout(durationMs);
  }

  done = true;
  await memLoop;
  memSamples.push(await sampleMemory(cdp, page));
  const wallElapsedMs = Date.now() - t0;

  const frames = await page.evaluate(() => {
    window.__perf.recording = false;
    return window.__perf.frames.slice();
  });

  const cdpUsedSeries = memSamples.map(s => s.cdpUsedMB);
  const perfMemSeries = memSamples.map(s => s.perfMemUsedMB).filter(Number.isFinite);
  const tail5 = cdpUsedSeries.slice(-5);

  return {
    frames: summarizeFrames(frames, wallElapsedMs),
    memory: {
      sampleCount: memSamples.length,
      startUsedMB: cdpUsedSeries[0],
      peakUsedMB: round(Math.max(...cdpUsedSeries), 3),
      end30sUsedMB: cdpUsedSeries[cdpUsedSeries.length - 1],
      tail5MeanUsedMB: round(mean(tail5), 3),
      peakTotalMB: round(Math.max(...memSamples.map(s => s.cdpTotalMB)), 3),
      endTotalMB: memSamples[memSamples.length - 1].cdpTotalMB,
      perfMemPeakUsedMB: perfMemSeries.length ? round(Math.max(...perfMemSeries), 3) : null,
      perfMemEndUsedMB: perfMemSeries.length ? perfMemSeries[perfMemSeries.length - 1] : null,
      endDomNodes: memSamples[memSamples.length - 1].domNodes,
      endEventListeners: memSamples[memSamples.length - 1].eventListeners,
      samples: memSamples.map((s, idx) => ({ sec: idx, cdpUsedMB: s.cdpUsedMB, cdpTotalMB: s.cdpTotalMB, perfMemUsedMB: s.perfMemUsedMB })),
    },
  };
}

// Simulates continuous L1 garden roaming: smooth 3D camera orbit/tilt (right-button drag)
// + periodic zoom (mouse wheel) while keeping net mode active (at most NET_MAX=3 catches per stroke,
// so it stays in L1 garden without triggering the 30-butterfly ending cutscene).
async function driveL1Roaming(page, durationMs) {
  const cx = Math.round(VIEWPORT.width * 0.5);
  const cy = Math.round(VIEWPORT.height * 0.52);
  const rx = Math.round(VIEWPORT.width * 0.30);
  const ry = Math.round(VIEWPORT.height * 0.18);

  const readCam = () => page.evaluate(() => {
    const p = window.GardenClip.world.camera.position;
    return [p.x, p.y, p.z];
  });

  const camBefore = await readCam();

  await page.mouse.move(cx + rx, cy);
  await page.mouse.down({ button: 'right' });

  const t0 = Date.now();
  let lastSampleAt = t0;
  let step = 0;
  let totalCamDist = 0;
  let minY = camBefore[1];
  let maxY = camBefore[1];
  let lastCam = camBefore;

  try {
    while (Date.now() - t0 < durationMs) {
      const now = Date.now();
      const elapsed = (now - t0) / 1000;
      // Smooth continuous figure-8 / orbit drag around the center of the island
      const angle = elapsed * 1.6;
      const x = Math.max(20, Math.min(VIEWPORT.width - 20, cx + Math.cos(angle) * rx));
      const y = Math.max(120, Math.min(VIEWPORT.height - 140, cy + Math.sin(angle * 2) * ry));
      await page.mouse.move(x, y, { steps: 1 });

      if (step > 0 && step % 20 === 0) {
        const wheelDelta = (Math.floor(step / 20) % 2 === 0) ? -120 : 120;
        await page.mouse.wheel(0, wheelDelta);
      }
      if (now - lastSampleAt >= 500) {
        lastSampleAt = now;
        const curCam = await readCam();
        totalCamDist += Math.hypot(curCam[0] - lastCam[0], curCam[1] - lastCam[1], curCam[2] - lastCam[2]);
        if (curCam[1] < minY) minY = curCam[1];
        if (curCam[1] > maxY) maxY = curCam[1];
        lastCam = curCam;
      }
      step++;
      await page.waitForTimeout(35);
    }
  } finally {
    await page.mouse.up({ button: 'right' });
  }

  const camAfter = await readCam();
  totalCamDist += Math.hypot(camAfter[0] - lastCam[0], camAfter[1] - lastCam[1], camAfter[2] - lastCam[2]);
  if (camAfter[1] < minY) minY = camAfter[1];
  if (camAfter[1] > maxY) maxY = camAfter[1];

  return {
    steps: step,
    camBefore: camBefore.map(v => round(v, 3)),
    camAfter: camAfter.map(v => round(v, 3)),
    totalCamDist: round(totalCamDist, 2),
    camYRange: round(maxY - minY, 2),
  };
}

async function profileWindow(page, cdp, durationMs, driverFn) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  if (driverFn) {
    await driverFn(durationMs);
  } else {
    await page.waitForTimeout(durationMs);
  }
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.send('Profiler.disable');
  return profile;
}

async function runOneTrial(browser, url, runIndex) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DPR,
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(initScriptFn);

  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  const blockedExternal = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const reqUrl = new URL(route.request().url());
    if (reqUrl.hostname === '127.0.0.1' || reqUrl.hostname === 'localhost') {
      return route.continue();
    }
    blockedExternal.push(reqUrl.href);
    return route.abort();
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  try {
    // 1. Cold load timing: navigation start -> first frame -> interactive (title UI ready)
    const navWallStart = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => window.__perf && window.__perf.firstRenderCompleteMs !== null && window.__perf.interactiveMs !== null,
      null,
      { timeout: 30000 }
    );
    await page.waitForLoadState('load');
    const navWallEnd = Date.now();

    const loadTiming = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const paints = performance.getEntriesByType('paint');
      const fp = paints.find(p => p.name === 'first-paint');
      const fcp = paints.find(p => p.name === 'first-contentful-paint');
      return {
        firstRafMs: window.__perf.firstRafMs,
        firstWebGLDrawMs: window.__perf.firstWebGLDrawMs,
        firstRenderCompleteMs: window.__perf.firstRenderCompleteMs,
        interactiveMs: window.__perf.interactiveMs,
        firstPaintMs: fp ? fp.startTime : null,
        firstContentfulPaintMs: fcp ? fcp.startTime : null,
        domInteractiveMs: nav ? nav.domInteractive : null,
        domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
        loadEventEndMs: nav ? nav.loadEventEnd : null,
        transferSizeBytes: nav ? nav.transferSize : null,
      };
    });
    for (const k of Object.keys(loadTiming)) {
      if (k !== 'transferSizeBytes') loadTiming[k] = round(loadTiming[k], 2);
    }
    loadTiming.navWallMs = navWallEnd - navWallStart;

    if (runIndex === 1) {
      await page.screenshot({ path: path.join(OUT, 'run1-title.png') });
    }

    // 2. Enter L1 garden by clicking #start
    await page.locator('#start').click();
    await page.waitForFunction(() => {
      const el = document.getElementById('start');
      return el && el.classList.contains('hidden');
    });
    await page.waitForTimeout(WARMUP_MS);

    const sceneInfo = await collectSceneInfo(page);
    assert.equal(sceneInfo.level, 1, 'Must remain in L1 garden');

    if (runIndex === 1) {
      await page.screenshot({ path: path.join(OUT, 'run1-l1-idle.png') });
    }

    // 3. L1 Garden Idle (30s) — unperturbed by CPU profiler
    console.log(`[Run ${runIndex}/${RUNS}] Measuring L1 idle (${DURATION_MS}ms)...`);
    const idle = await measureWindow(page, cdp, DURATION_MS, null);

    // 4. L1 Garden Moving / Roaming (30s) — unperturbed by CPU profiler
    console.log(`[Run ${runIndex}/${RUNS}] Measuring L1 moving (${DURATION_MS}ms)...`);
    let roamMeta = null;
    const moving = await measureWindow(page, cdp, DURATION_MS, async ms => {
      roamMeta = await driveL1Roaming(page, ms);
    });

    const levelAfterMoving = await page.evaluate(() => (window.__kittens ? window.__kittens.state().level : null));
    assert.equal(levelAfterMoving, 1, 'Must still be in L1 garden after moving phase');
    assert(roamMeta && roamMeta.totalCamDist > 1.0, 'Camera must actually move during moving phase: ' + JSON.stringify(roamMeta));

    if (runIndex === 1) {
      await page.screenshot({ path: path.join(OUT, 'run1-l1-moving-end.png') });
    }

    // 5. Separate CDP CPU Profiler passes (Idle & Moving) so FPS measurements stay unperturbed
    console.log(`[Run ${runIndex}/${RUNS}] Profiling CPU (idle ${PROFILE_MS}ms + moving ${PROFILE_MS}ms)...`);
    await page.waitForTimeout(1000);
    const idleProfileRaw = await profileWindow(page, cdp, PROFILE_MS, null);
    const movingProfileRaw = await profileWindow(page, cdp, PROFILE_MS, async ms => {
      await driveL1Roaming(page, ms);
    });

    const idleProfile = analyzeCpuProfile(idleProfileRaw);
    const movingProfile = analyzeCpuProfile(movingProfileRaw);

    fs.writeFileSync(path.join(OUT, `run${runIndex}-cpu-idle.cpuprofile`), JSON.stringify(idleProfileRaw));
    fs.writeFileSync(path.join(OUT, `run${runIndex}-cpu-moving.cpuprofile`), JSON.stringify(movingProfileRaw));

    assert.deepEqual(errors, [], 'Unexpected page errors: ' + errors.join('; '));

    return {
      run: runIndex,
      load: loadTiming,
      sceneInfo,
      idle,
      moving: { ...moving, roamMeta },
      profiles: { idle: idleProfile, moving: movingProfile },
      errors,
      blockedExternalCount: blockedExternal.length,
    };
  } finally {
    await context.close();
  }
}

function aggregateProfiles(profilesList, mode = 'self') {
  const nRuns = Math.max(1, profilesList.length);
  const perRunMaps = profilesList.map(prof => {
    const m = new Map();
    const src = prof._allNonMeta || prof[mode === 'total' ? 'topTotal' : 'topSelf'] || [];
    for (const fn of src) {
      m.set(`${fn.functionName}|${fn.url}|${fn.line}:${fn.col}`, fn);
    }
    return { map: m, jsMs: prof.jsMs || 0 };
  });

  const allKeys = new Set();
  for (const r of perRunMaps) for (const k of r.map.keys()) allKeys.add(k);
  const meanJsMs = mean(perRunMaps.map(r => r.jsMs)) || 0;

  const sortKey = mode === 'total' ? 'meanTotalMs' : 'meanSelfMs';
  const rows = [];
  for (const key of allKeys) {
    let sample = null;
    const selfMsRuns = [];
    const totalMsRuns = [];
    for (const r of perRunMaps) {
      const fn = r.map.get(key);
      if (fn && !sample) sample = fn;
      selfMsRuns.push(fn ? fn.selfMs : 0);
      totalMsRuns.push(fn ? fn.totalMs : 0);
    }
    const meanSelfMs = round(selfMsRuns.reduce((a, b) => a + b, 0) / nRuns, 2);
    const meanTotalMs = round(totalMsRuns.reduce((a, b) => a + b, 0) / nRuns, 2);
    rows.push({
      functionName: sample.functionName,
      url: sample.url,
      line: sample.line,
      col: sample.col,
      meanSelfMs,
      meanTotalMs,
      meanSelfPctOfJs: meanJsMs > 0 ? round((meanSelfMs / meanJsMs) * 100, 2) : 0,
      meanTotalPctOfJs: meanJsMs > 0 ? round((meanTotalMs / meanJsMs) * 100, 2) : 0,
      selfMsRuns,
      totalMsRuns,
    });
  }

  return rows.sort((a, b) => b[sortKey] - a[sortKey]).slice(0, 15);
}

(async () => {
  assert(fs.existsSync(path.join(SITE, 'index.html')), 'Missing built site; run python3 games/healing-game/scripts/build.py first');
  fs.mkdirSync(OUT, { recursive: true });

  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.resolve(SITE, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';

  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
  });

  const startedAt = new Date().toISOString();
  try {
    const chromiumVersion = browser.version();
    const runs = [];
    for (let i = 1; i <= RUNS; i++) {
      runs.push(await runOneTrial(browser, url, i));
    }

    const extract = fn => {
      const vals = runs.map(fn);
      return { runs: vals, mean: round(mean(vals), 2) };
    };

    const summary = {
      load: {
        firstRafMs: extract(r => r.load.firstRafMs),
        firstWebGLDrawMs: extract(r => r.load.firstWebGLDrawMs),
        firstRenderCompleteMs: extract(r => r.load.firstRenderCompleteMs),
        firstContentfulPaintMs: extract(r => r.load.firstContentfulPaintMs),
        interactiveMs: extract(r => r.load.interactiveMs),
        domContentLoadedMs: extract(r => r.load.domContentLoadedMs),
        loadEventEndMs: extract(r => r.load.loadEventEndMs),
      },
      idle: {
        avgFps: extract(r => r.idle.frames.avgFps),
        onePercentLowFps: extract(r => r.idle.frames.onePercentLowFps),
        frameP50Ms: extract(r => r.idle.frames.frameIntervalMs.p50),
        frameP95Ms: extract(r => r.idle.frames.frameIntervalMs.p95),
        frameP99Ms: extract(r => r.idle.frames.frameIntervalMs.p99),
        jsWorkMeanMs: extract(r => r.idle.frames.jsWorkMs.mean),
        jsWorkP95Ms: extract(r => r.idle.frames.jsWorkMs.p95),
        drawCallsMean: extract(r => r.idle.frames.drawCallsPerFrame.mean),
        trianglesMean: extract(r => r.idle.frames.trianglesPerFrame.mean),
        pointsMean: extract(r => r.idle.frames.pointsPerFrame.mean),
        programSwitchesMean: extract(r => r.idle.frames.programSwitchesPerFrame.mean),
        bufferSubDataMean: extract(r => r.idle.frames.bufferSubDataPerFrame.mean),
        heapPeakMB: extract(r => r.idle.memory.peakUsedMB),
        heapStable30sMB: extract(r => r.idle.memory.end30sUsedMB),
        heapTail5MeanMB: extract(r => r.idle.memory.tail5MeanUsedMB),
      },
      moving: {
        avgFps: extract(r => r.moving.frames.avgFps),
        onePercentLowFps: extract(r => r.moving.frames.onePercentLowFps),
        frameP50Ms: extract(r => r.moving.frames.frameIntervalMs.p50),
        frameP95Ms: extract(r => r.moving.frames.frameIntervalMs.p95),
        frameP99Ms: extract(r => r.moving.frames.frameIntervalMs.p99),
        jsWorkMeanMs: extract(r => r.moving.frames.jsWorkMs.mean),
        jsWorkP95Ms: extract(r => r.moving.frames.jsWorkMs.p95),
        drawCallsMean: extract(r => r.moving.frames.drawCallsPerFrame.mean),
        trianglesMean: extract(r => r.moving.frames.trianglesPerFrame.mean),
        pointsMean: extract(r => r.moving.frames.pointsPerFrame.mean),
        programSwitchesMean: extract(r => r.moving.frames.programSwitchesPerFrame.mean),
        bufferSubDataMean: extract(r => r.moving.frames.bufferSubDataPerFrame.mean),
        heapPeakMB: extract(r => r.moving.memory.peakUsedMB),
        heapStable30sMB: extract(r => r.moving.memory.end30sUsedMB),
        heapTail5MeanMB: extract(r => r.moving.memory.tail5MeanUsedMB),
      },
      topFunctionsIdleSelf: aggregateProfiles(runs.map(r => r.profiles.idle), 'self'),
      topFunctionsIdleTotal: aggregateProfiles(runs.map(r => r.profiles.idle), 'total'),
      topFunctionsMovingSelf: aggregateProfiles(runs.map(r => r.profiles.moving), 'self'),
      topFunctionsMovingTotal: aggregateProfiles(runs.map(r => r.profiles.moving), 'total'),
    };

    // Strip verbose full-node lists before writing JSON report.
    for (const r of runs) {
      delete r.profiles.idle._allNonMeta;
      delete r.profiles.moving._allNonMeta;
    }

    const report = {
      meta: {
        startedAt,
        finishedAt: new Date().toISOString(),
        chromiumVersion,
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.release()} (${os.arch()})`,
        cpuCount: os.cpus().length,
        cpuModel: os.cpus()[0] ? os.cpus()[0].model : 'unknown',
        viewport: VIEWPORT,
        deviceScaleFactor: DPR,
        runs: RUNS,
        durationMs: DURATION_MS,
        profileMs: PROFILE_MS,
        warmupMs: WARMUP_MS,
        renderer: runs[0].sceneInfo.glRenderer,
        glVersion: runs[0].sceneInfo.glVersion,
        siteHtmlBytes: fs.statSync(path.join(SITE, 'index.html')).size,
      },
      sceneInfo: runs[0].sceneInfo,
      summary,
      runs,
    };

    const reportPath = path.join(OUT, 'perf-baseline.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log('\n=== SUMMARY ===');
    console.log(JSON.stringify({ meta: report.meta, sceneInfo: report.sceneInfo, summary: report.summary, reportPath }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
