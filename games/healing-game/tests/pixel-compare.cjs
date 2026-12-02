'use strict';

// Deterministic pixel-exact visual regression harness for 暮色浮岛 (games/healing-game/).
//
// Determinism / reproducibility method:
//   1. Seeded PRNG: Replaces Math.random before any page script executes with a
//      fixed-seed Mulberry32 generator (seed = 0x5EED1234), making all procedural
//      island placement (rocks, pebbles, grass tufts, clouds, fireflies, petals,
//      butterflies, stars) identical across runs.
//   2. Virtual monotonic clock: Freezes performance.now() (starting at 1000 ms)
//      and Date.now() (1700000000000 + nowMs) so THREE.Clock.getDelta() and
//      timestamp checks never depend on wall-clock speed.
//   3. Manual requestAnimationFrame + virtual setTimeout/setInterval queue:
//      Prevents background rAF ticks or wall-clock timer races (e.g. welcome
//      toasts firing early/late under different SwiftShader frame speeds).
//      window.__det.step(frames, dtMs) advances virtual time by exact dtMs
//      increments, flushes due timers, and executes exactly one rAF generation
//      per step.
//   4. Fixed viewport & software WebGL: 390x844 CSS px, DPR = 1, isMobile = true,
//      hasTouch = true, SwiftShader WebGL2, empty localStorage, external URLs blocked.
//   5. Deterministic CSS: page.screenshot({ animations: 'disabled' }) freezes
//      infinite CSS animations (e.g. .startbtn breathe) at their initial frame
//      and completes finite CSS transitions (e.g. #start.hidden fade-out).
//
// Captured scenes:
//   - title   : Title overlay (#start visible) after 30 fixed steps of 20 ms (t = 0.60 s)
//   - l1-idle : L1 garden idle after clicking #start and stepping 40 fixed steps of 20 ms
//               (t = 1.40 s, before the 900 ms welcome toast, showing the garden & HUD cleanly)
//
// Zero-tolerance comparison:
//   Every pixel (R, G, B, A) of every captured PNG is compared byte-for-byte
//   against the recorded baseline in output/playwright/pixel-compare/.
//   Any diffPixels > 0 fails with exit code 1 and writes a diff visualization PNG.
//
// Usage:
//   Record baseline (and self-verify 0 diff across two fresh contexts):
//     node games/healing-game/tests/pixel-compare.cjs --record
//   Compare current build against recorded baseline:
//     node games/healing-game/tests/pixel-compare.cjs

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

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
          candidates.push({ modPath, mtimeMs: fs.statSync(modPath).mtimeMs });
        }
      }
      candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const c of candidates) {
        try {
          const pw = require(c.modPath);
          if (pw && pw.chromium && fs.existsSync(pw.chromium.executablePath())) return pw;
        } catch (_) { /* try next */ }
      }
      for (const c of candidates) {
        try { return require(c.modPath); } catch (_) { /* try next */ }
      }
    }
    throw err;
  }
}

const { chromium } = loadPlaywright();

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(__dirname, '../../../output/playwright/pixel-compare');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

const VIEWPORT = { width: 390, height: 844 };
const DPR = 1;
const STEP_DT_MS = 20;
const TITLE_STEPS = 30;   // t = 0.60 s
const L1_IDLE_STEPS = 40; // +0.80 s after #start click -> t = 1.40 s

// ---------------------------------------------------------------------------
// Minimal zero-dependency PNG decoder (8-bit RGB / RGBA, non-interlaced)
// and PNG encoder for visual diff output.
// ---------------------------------------------------------------------------

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG signature');
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  while (pos < buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[srcOff + x];
      const a = x >= bpp ? recon[dstOff + x - bpp] : 0;
      const b = y > 0 ? recon[dstOff - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[dstOff - stride + x - bpp] : 0;
      let out;
      if (filter === 0) out = val;
      else if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(a, b, c)) & 0xff;
      else throw new Error(`Unknown PNG filter type: ${filter}`);
      recon[dstOff + x] = out;
    }
  }

  const rgba = Buffer.alloc(width * height * 4);
  if (bpp === 4) {
    recon.copy(rgba);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return { width, height, rgba };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function comparePngBuffers(baseBuf, curBuf) {
  const a = decodePng(baseBuf);
  const b = decodePng(curBuf);
  if (a.width !== b.width || a.height !== b.height) {
    return {
      width: b.width,
      height: b.height,
      expectedWidth: a.width,
      expectedHeight: a.height,
      totalPixels: a.width * a.height,
      diffPixels: a.width * a.height,
      maxChannelDelta: 255,
      sizeMismatch: true,
      samples: [],
      diffPng: null,
    };
  }
  const totalPixels = a.width * a.height;
  let diffPixels = 0;
  let maxChannelDelta = 0;
  const samples = [];
  let diffRgba = null;

  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    const dr = Math.abs(a.rgba[o] - b.rgba[o]);
    const dg = Math.abs(a.rgba[o + 1] - b.rgba[o + 1]);
    const db = Math.abs(a.rgba[o + 2] - b.rgba[o + 2]);
    const da = Math.abs(a.rgba[o + 3] - b.rgba[o + 3]);
    const d = Math.max(dr, dg, db, da);
    if (d > 0) {
      if (!diffRgba) {
        diffRgba = Buffer.alloc(totalPixels * 4);
        for (let k = 0; k < totalPixels; k++) {
          const ko = k * 4;
          const lum = Math.round((a.rgba[ko] * 0.299 + a.rgba[ko + 1] * 0.587 + a.rgba[ko + 2] * 0.114) * 0.25);
          diffRgba[ko] = lum;
          diffRgba[ko + 1] = lum;
          diffRgba[ko + 2] = lum;
          diffRgba[ko + 3] = 255;
        }
      }
      diffPixels++;
      if (d > maxChannelDelta) maxChannelDelta = d;
      diffRgba[o] = 255;
      diffRgba[o + 1] = Math.min(255, d * 4);
      diffRgba[o + 2] = 0;
      diffRgba[o + 3] = 255;
      if (samples.length < 8) {
        samples.push({
          x: i % a.width,
          y: Math.floor(i / a.width),
          base: [a.rgba[o], a.rgba[o + 1], a.rgba[o + 2], a.rgba[o + 3]],
          cur: [b.rgba[o], b.rgba[o + 1], b.rgba[o + 2], b.rgba[o + 3]],
        });
      }
    }
  }

  return {
    width: a.width,
    height: a.height,
    totalPixels,
    diffPixels,
    maxChannelDelta,
    sizeMismatch: false,
    samples,
    diffPng: diffRgba ? encodePngRgba(a.width, a.height, diffRgba) : null,
  };
}

// ---------------------------------------------------------------------------
// Deterministic runtime injection (runs before any game script)
// ---------------------------------------------------------------------------

function deterministicInitScript() {
  // 1. Fixed-seed Mulberry32 PRNGs:
  //    Keep Three.js internal UUID generation (ct()) on an independent stream so
  //    draw-call / material / geometry batching optimizations that allocate fewer
  //    Three.js objects do not perturb procedural scene placement (tufts, clouds,
  //    fireflies, butterflies).
  function makeMulberry32(initialSeed) {
    let s = initialSeed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gameRng = makeMulberry32(0x5EED1234);
  const uuidRng = makeMulberry32(0x1111ABCD);
  Math.random = function () {
    const st = new Error().stack;
    if (st && st.indexOf('at ct (') !== -1) return uuidRng();
    return gameRng();
  };

  // 2. Virtual monotonic clock (no wall-clock drift)
  let nowMs = 1000;
  const epochBase = 1700000000000;
  if (typeof performance !== 'undefined') {
    performance.now = function () { return nowMs; };
  }
  Date.now = function () { return epochBase + nowMs; };

  // 3. Manual rAF queue (never runs asynchronously on wall clock)
  let nextRafId = 1;
  const rafQueue = new Map();
  window.requestAnimationFrame = function (cb) {
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = function (id) {
    rafQueue.delete(id);
  };

  // 4. Virtual setTimeout / setInterval queue
  let nextTimerId = 1;
  const timers = new Map();
  window.setTimeout = function (fn, delay) {
    const id = nextTimerId++;
    const args = Array.prototype.slice.call(arguments, 2);
    const ms = Math.max(0, Number(delay) || 0);
    timers.set(id, { id, fn, args, due: nowMs + ms, interval: null });
    return id;
  };
  window.clearTimeout = function (id) {
    timers.delete(id);
  };
  window.setInterval = function (fn, delay) {
    const id = nextTimerId++;
    const args = Array.prototype.slice.call(arguments, 2);
    const ms = Math.max(1, Number(delay) || 1);
    timers.set(id, { id, fn, args, due: nowMs + ms, interval: ms });
    return id;
  };
  window.clearInterval = function (id) {
    timers.delete(id);
  };

  function flushTimers() {
    let guard = 0;
    while (guard++ < 500) {
      let earliest = null;
      for (const item of timers.values()) {
        if (item.due <= nowMs && (!earliest || item.due < earliest.due || (item.due === earliest.due && item.id < earliest.id))) {
          earliest = item;
        }
      }
      if (!earliest) break;
      if (earliest.interval !== null) {
        earliest.due += earliest.interval;
      } else {
        timers.delete(earliest.id);
      }
      if (typeof earliest.fn === 'function') {
        earliest.fn.apply(window, earliest.args);
      }
    }
  }

  window.__det = {
    now: () => nowMs,
    pendingRafs: () => rafQueue.size,
    step: function (count, dtMs) {
      const n = Math.max(0, count | 0);
      const dt = Number(dtMs) || 20;
      for (let i = 0; i < n; i++) {
        nowMs += dt;
        flushTimers();
        const batch = Array.from(rafQueue.entries());
        rafQueue.clear();
        for (let j = 0; j < batch.length; j++) {
          batch[j][1](nowMs);
        }
      }
      return { nowMs, pendingRafs: rafQueue.size };
    },
  };
}

async function captureScenes(browser, url) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DPR,
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(deterministicInitScript);

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const reqUrl = new URL(route.request().url());
    if (reqUrl.hostname === '127.0.0.1' || reqUrl.hostname === 'localhost') {
      return route.continue();
    }
    return route.abort();
  });

  try {
    await page.goto(url, { waitUntil: 'load' });

    // Scene 1: Title overlay at exact t = TITLE_STEPS * STEP_DT_MS (0.60 s)
    const titleMeta = await page.evaluate(({ steps, dt }) => {
      const res = window.__det.step(steps, dt);
      return {
        ...res,
        startedVisible: !document.getElementById('start').classList.contains('hidden'),
        level: window.__kittens ? window.__kittens.state().level : null,
      };
    }, { steps: TITLE_STEPS, dt: STEP_DT_MS });
    const titlePng = await page.screenshot({ animations: 'disabled' });

    // Enter L1 garden via #start click (dispatched synchronously under virtual clock)
    await page.evaluate(() => {
      document.getElementById('start').click();
    });

    // Scene 2: L1 garden idle at exact t = (TITLE_STEPS + L1_IDLE_STEPS) * STEP_DT_MS (1.40 s)
    const l1Meta = await page.evaluate(({ steps, dt }) => {
      const res = window.__det.step(steps, dt);
      return {
        ...res,
        startedHidden: document.getElementById('start').classList.contains('hidden'),
        toastShown: document.getElementById('toast').classList.contains('show'),
        level: window.__kittens ? window.__kittens.state().level : null,
        butterflies: window.__bf && window.__bf.butterflies ? window.__bf.butterflies.length : null,
      };
    }, { steps: L1_IDLE_STEPS, dt: STEP_DT_MS });
    const l1IdlePng = await page.screenshot({ animations: 'disabled' });

    if (errors.length) {
      throw new Error('Page errors during capture: ' + errors.join('; '));
    }
    if (!titleMeta.startedVisible) {
      throw new Error('Expected #start visible in title scene');
    }
    if (!l1Meta.startedHidden || l1Meta.level !== 1) {
      throw new Error('Expected L1 garden active in l1-idle scene: ' + JSON.stringify(l1Meta));
    }

    return {
      title: { png: titlePng, meta: titleMeta },
      l1Idle: { png: l1IdlePng, meta: l1Meta },
    };
  } finally {
    await context.close();
  }
}

async function main() {
  const recordMode = process.argv.includes('--record') || process.argv.includes('--baseline');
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
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });

  try {
    const baseTitlePath = path.join(OUT, 'baseline-title.png');
    const baseL1Path = path.join(OUT, 'baseline-l1-idle.png');

    if (recordMode) {
      const pass1 = await captureScenes(browser, url);
      const pass2 = await captureScenes(browser, url);

      const selfTitle = comparePngBuffers(pass1.title.png, pass2.title.png);
      const selfL1 = comparePngBuffers(pass1.l1Idle.png, pass2.l1Idle.png);

      if (selfTitle.diffPixels > 0 || selfL1.diffPixels > 0) {
        if (selfTitle.diffPng) fs.writeFileSync(path.join(OUT, 'self-diff-title.png'), selfTitle.diffPng);
        if (selfL1.diffPng) fs.writeFileSync(path.join(OUT, 'self-diff-l1-idle.png'), selfL1.diffPng);
        console.error(JSON.stringify({
          pass: false,
          mode: 'record',
          error: 'Baseline capture is not deterministic across two runs!',
          selfCheck: {
            title: { diffPixels: selfTitle.diffPixels, maxChannelDelta: selfTitle.maxChannelDelta, samples: selfTitle.samples },
            l1Idle: { diffPixels: selfL1.diffPixels, maxChannelDelta: selfL1.maxChannelDelta, samples: selfL1.samples },
          },
        }, null, 2));
        process.exit(1);
      }

      fs.writeFileSync(baseTitlePath, pass1.title.png);
      fs.writeFileSync(baseL1Path, pass1.l1Idle.png);
      console.log(JSON.stringify({
        pass: true,
        mode: 'record',
        outDir: OUT,
        determinismSelfCheck: {
          title: { width: selfTitle.width, height: selfTitle.height, totalPixels: selfTitle.totalPixels, diffPixels: 0, maxChannelDelta: 0, meta: pass1.title.meta },
          l1Idle: { width: selfL1.width, height: selfL1.height, totalPixels: selfL1.totalPixels, diffPixels: 0, maxChannelDelta: 0, meta: pass1.l1Idle.meta },
        },
      }, null, 2));
      return;
    }

    if (!fs.existsSync(baseTitlePath) || !fs.existsSync(baseL1Path)) {
      throw new Error(`Baseline images missing in ${OUT}. Run with --record first.`);
    }

    const cur = await captureScenes(browser, url);
    fs.writeFileSync(path.join(OUT, 'current-title.png'), cur.title.png);
    fs.writeFileSync(path.join(OUT, 'current-l1-idle.png'), cur.l1Idle.png);

    const cmpTitle = comparePngBuffers(fs.readFileSync(baseTitlePath), cur.title.png);
    const cmpL1 = comparePngBuffers(fs.readFileSync(baseL1Path), cur.l1Idle.png);

    if (cmpTitle.diffPng) fs.writeFileSync(path.join(OUT, 'diff-title.png'), cmpTitle.diffPng);
    else if (fs.existsSync(path.join(OUT, 'diff-title.png'))) fs.unlinkSync(path.join(OUT, 'diff-title.png'));

    if (cmpL1.diffPng) fs.writeFileSync(path.join(OUT, 'diff-l1-idle.png'), cmpL1.diffPng);
    else if (fs.existsSync(path.join(OUT, 'diff-l1-idle.png'))) fs.unlinkSync(path.join(OUT, 'diff-l1-idle.png'));

    const pass = cmpTitle.diffPixels === 0 && cmpL1.diffPixels === 0;
    const summary = {
      pass,
      mode: 'compare',
      outDir: OUT,
      scenes: {
        title: {
          width: cmpTitle.width,
          height: cmpTitle.height,
          totalPixels: cmpTitle.totalPixels,
          diffPixels: cmpTitle.diffPixels,
          maxChannelDelta: cmpTitle.maxChannelDelta,
          samples: cmpTitle.samples,
          meta: cur.title.meta,
        },
        l1Idle: {
          width: cmpL1.width,
          height: cmpL1.height,
          totalPixels: cmpL1.totalPixels,
          diffPixels: cmpL1.diffPixels,
          maxChannelDelta: cmpL1.maxChannelDelta,
          samples: cmpL1.samples,
          meta: cur.l1Idle.meta,
        },
      },
    };

    if (!pass) {
      console.error(JSON.stringify(summary, null, 2));
      process.exit(1);
    }
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
