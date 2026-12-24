#!/usr/bin/env node
'use strict';

/**
 * Before/after visual comparison capture for Xiantu HD-2D shared actor layer.
 *
 * Usage:
 *   node scripts/capture-hd2d-actors.cjs <output-dir> [--base=0fecc0b] [--regions=south,east,north,human_peaks,human_valleys] [--skip-extra]
 *
 * - Extracts the baseline commit with `git archive` into ignored `output/` without touching git state.
 * - Serves both baseline and current workspace files via Playwright route interception (no local port listen).
 * - Fixes daylight (`day`), weather (`clear`), high quality, reduced motion, frozen monsters/NPCs, disposable hero.
 * - Produces raw screenshots (`before/`, `after/`), per-region "改前 | 改后" collages, night & fallback comparisons, and `report.json`.
 */

const execFile = require('node:util').promisify(require('node:child_process').execFile);
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const REPO_ROOT = path.resolve(__dirname, '..');
const CURRENT_ROOT = path.join(REPO_ROOT, 'xiantu-v2831-scroll');
const ALL_REGIONS = ['south', 'east', 'north', 'human_peaks', 'human_valleys'];
const SYNTHETIC_ORIGIN = 'http://127.0.0.1:8799';
// Optional offline shim: set XIANTU_OFFLINE_LD_PRELOAD to a preload library path if the sandbox blocks local sockets.
const OFFLINE_SO = process.env.XIANTU_OFFLINE_LD_PRELOAD || '';

const REGION_META = {
  south: {
    title: '南域 · 青云村',
    note: '含云游道人 NPC、普通与精英敌人；另有石台、桥栏局部遮挡与手机横屏'
  },
  east: {
    title: '东域 · 灵兽森林',
    note: '牧灵童子在山壁后，交互范围内保留半透明提示和姓名。右侧灵兽展示山壁局部遮挡。'
  },
  north: {
    title: '北域 · 凌霄宗',
    note: '含宗门执事 NPC、普通与精英敌人，以及雪岩局部遮挡'
  },
  human_peaks: {
    title: '中州 · 群宗仙山',
    note: '注：群宗仙山无室外 NPC，以建筑名牌（青鸾宫/山门路引）与探索点（残旧道碑）代替；遮挡机位为路引石灯后'
  },
  human_valleys: {
    title: '江南 · 百花灵谷',
    note: '注：百花灵谷无室外 NPC，以建筑名牌（霓裳阁/山门路引）与野生灵草探索点代替；遮挡机位为路引「紫霞庄/莲华宗」石碑后'
  }
};

function parseArgs(argv) {
  const opts = {
    outDir: null,
    baseRef: '0fecc0b',
    regions: ALL_REGIONS.slice(),
    skipExtra: false
  };
  for (const arg of argv) {
    if (arg.startsWith('--base=')) opts.baseRef = arg.slice(7);
    else if (arg.startsWith('--regions=')) {
      opts.regions = arg
        .slice(10)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === '--skip-extra') opts.skipExtra = true;
    else if (arg === '-h' || arg === '--help') {
      console.log(
        'Usage: node scripts/capture-hd2d-actors.cjs <output-dir> [--base=0fecc0b] [--regions=south,east,north,human_peaks,human_valleys] [--skip-extra]'
      );
      process.exit(0);
    } else if (!arg.startsWith('-') && !opts.outDir) {
      opts.outDir = path.resolve(arg);
    } else {
      throw new Error('Unknown argument: ' + arg);
    }
  }
  if (!opts.outDir) {
    throw new Error('Missing <output-dir>. Example: node scripts/capture-hd2d-actors.cjs ./shots');
  }
  for (const r of opts.regions) {
    if (!ALL_REGIONS.includes(r)) throw new Error('Invalid region: ' + r);
  }
  return opts;
}

async function ensureBaselineArchive(baseRef) {
  const rev = (await execFile('git', ['rev-parse', '--verify', '--end-of-options', baseRef + '^{commit}'], { cwd: REPO_ROOT })).stdout.trim();
  const shortRev = rev.slice(0, 7);
  const archiveBase = path.join(REPO_ROOT, 'output', 'playwright', `hd2d-actors-base-${shortRev}`);
  const marker = path.join(archiveBase, '.commit');
  const gameDir = path.join(archiveBase, 'xiantu-v2831-scroll');
  if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').trim() === rev && fs.existsSync(gameDir)) {
    return { gameDir, rev, shortRev };
  }
  fs.rmSync(archiveBase, { recursive: true, force: true });
  fs.mkdirSync(archiveBase, { recursive: true });
  const tar = path.join(archiveBase, 'game.tar');
  try {
    await execFile('git', ['archive', '--format=tar', '--output=' + tar, rev, 'xiantu-v2831-scroll'], { cwd: REPO_ROOT });
    await execFile('tar', ['-xf', tar, '-C', archiveBase]);
  } finally {
    fs.rmSync(tar, { force: true });
  }
  fs.writeFileSync(marker, rev + '\n');
  return { gameDir, rev, shortRev };
}

function launchBrowser() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const env = { ...process.env };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  if (!env.LD_PRELOAD && OFFLINE_SO && fs.existsSync(OFFLINE_SO)) {
    env.LD_PRELOAD = OFFLINE_SO;
  }
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-zygote', '--ozone-platform=headless', '--disable-dev-shm-usage',
      '--enable-unsafe-swiftshader'],
    env
  });
}

// Chrome can still expose WebGL to OffscreenCanvas with --disable-webgl.
// Simulate failed context creation in both realms, keeping 2D fully native.
function denyWebGL() {
  self.__failedGL = {};
  for (const canvas of [self.HTMLCanvasElement, self.OffscreenCanvas]) {
    if (!canvas) continue;
    const getContext = canvas.prototype.getContext;
    canvas.prototype.getContext = function (kind, ...args) {
      if (/webgl/i.test(kind)) {
        self.__failedGL[kind] = true;
        return null;
      }
      return getContext.call(this, kind, ...args);
    };
  }
}

async function createSession(browser, rootDir, { width, height, mobile = false, dpr = 1, dayPhase = 'day', watchWebGL = false }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== SYNTHETIC_ORIGIN) return route.abort();
    const rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname);
    const full = path.resolve(rootDir, '.' + rel);
    if (!full.startsWith(rootDir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return route.fulfill({ status: 404, body: '' });
    }
    if (watchWebGL && rel === '/hd2d-peaks-model.js') {
      return route.fulfill({ contentType: 'text/javascript', body:
        '(' + denyWebGL.toString() + ')();\n' + fs.readFileSync(full, 'utf8') });
    }
    return route.fulfill({ path: full, headers: { 'cache-control': 'no-store' } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(75000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  if (watchWebGL) await page.addInitScript(denyWebGL);
  await page.addInitScript(() => {
    localStorage.setItem('xiantu_gfx_quality_v2876', 'high');
  });
  await page.goto(SYNTHETIC_ORIGIN + '/game-v2762.html');
  await page.locator('#introSkipChoiceV2898').check();
  await page.locator('#xiantuSafeBootButton').click();
  await page.waitForSelector('html.xiantu-v2762-ready');
  await page.locator('#playerName').fill('云舟');
  await page.getByRole('button', { name: '开始修仙', exact: true }).click();
  await page.evaluate((phase) => {
    player.tutorial.skipped = true;
    player.tutorial.completedSteps = TUTORIAL_ORDER.slice();
    player.firstJourneyV28687 = { step: 5 };
    player.level = 10;
    player.hp = getMaxHp();
    player.mp = getMaxMp();
    tutorialState.active = false;
    closeTutorialBubble();
    closeWorldOverlay();
    PERF_CONFIG.graphicsQuality = 'high';
    PERF_CONFIG.lowEnd = false;
    PERF_CONFIG.ultraSmooth = false;
    updateWorldMonsters = () => {};
    updateMapNpcWalkV1 = () => {};
    if (typeof resetMapNpcWalkV1 === 'function') resetMapNpcWalkV1();
    mapDayPhaseV2893 = () => phase;
    mapWeatherV2893 = () => 'clear';
    mapAliveCalmV2893 = () => true;
    updateWorldHUD();
  }, dayPhase);
  return { context, page, errors };
}

async function enterRegion(page, region) {
  await page.evaluate((id) => {
    closeWorldOverlay();
    if (typeof clearInteriorV286886 === 'function') clearInteriorV286886();
    setScene25dV2888(true);
    PERF_CONFIG.graphicsQuality = 'high';
    PERF_CONFIG.lowEnd = false;
    PERF_CONFIG.ultraSmooth = false;
    if (currentRegion !== id) travelToWorldMap(id);
  }, region);
  await page.waitForFunction(
    (id) =>
      currentRegion === id &&
      wildSceneReadyV286898() &&
      ({
        south: () => !!southHD2D?.canvas?.isConnected,
        east: () => !!window.EastHD2D?.active,
        north: () => !!northView,
        human_peaks: () => !!peaksView,
        human_valleys: () => !!baihuaView
      })[id](),
    region,
    { timeout: 45000 }
  );
}

async function stageAndSettle(page, region, spec) {
  const staged = await page.evaluate(
    ({ region, spec }) => {
      resetWorldMovementV28686();
      closeWorldOverlay();
      if (typeof clearInteriorV286886 === 'function') clearInteriorV286886();
      const w = FLAT_WORLD;
      const p = w.player;
      if (spec.npc) {
        const npc = w.pois.find((o) => String(o.action || '').startsWith('npc_'));
        p.x = npc.x + spec.npc[0];
        p.y = npc.y + spec.npc[1];
      } else {
        p.x = spec.x;
        p.y = spec.y;
      }
      if (typeof resetPaintedMotionV2838 === 'function') resetPaintedMotionV2838();
      if (typeof PAINTED_ACTOR_V2838 !== 'undefined') PAINTED_ACTOR_V2838.dir = spec.dir ?? 4;
      w.monsters.length = 0;
      w._regionSpawnPending = 0;

      // Resolve special relative anchors (e.g. peaks stone lanterns, baihua stone steles)
      const anchors = {};
      if (region === 'human_peaks') {
        const guide = w.pois.find((o) => o.id === 'human_peaks_guide');
        const sc = w.width / 80;
        const hx = guide.x / sc - 40;
        const hz = guide.y / sc - 30;
        anchors.leftLantern = { x: (hx - 3.65 + 40) * sc, y: (hz + 2.6 + 30) * sc };
        anchors.rightLantern = { x: (hx + 3.65 + 40) * sc, y: (hz + 2.6 + 30) * sc };
      } else if (region === 'human_valleys') {
        const guide = w.pois.find((o) => o.id === 'human_valleys_guide');
        const sc = 22;
        const hx = (guide.x - w.width / 2) / sc;
        const hz = (guide.y - w.height / 2) / sc;
        anchors.leftStele = { x: (hx - 4.68) * sc + w.width / 2, y: (hz + 0.3) * sc + w.height / 2 };
        anchors.rightStele = { x: (hx + 4.68) * sc + w.width / 2, y: (hz + 0.3) * sc + w.height / 2 };
      }

      const mobInfos = [];
      (spec.mobs || []).forEach((m, idx) => {
        let mx, my;
        if (m.abs) {
          mx = m.abs[0];
          my = m.abs[1];
        } else if (m.anchor && anchors[m.anchor]) {
          mx = anchors[m.anchor].x + (m.dx || 0);
          my = anchors[m.anchor].y + (m.dy || 0);
        } else {
          mx = p.x + (m.dx || 0);
          my = p.y + (m.dy || 0);
        }
        const elite = !!m.elite;
        const obj = {
          id: 'cap_' + idx,
          regionId: currentRegion,
          x: mx,
          y: my,
          radius: 18,
          alive: true,
          inCombat: false,
          battleCooldown: 0,
          dir: { x: 0, y: 0 },
          dirTimer: 5,
          enemy: {
            name: (elite ? '【精英】' : '') + m.name,
            hp: elite ? 280 : 120,
            maxHp: elite ? 400 : 160,
            atk: 20,
            def: 10,
            level: elite ? 5 : 3,
            _isElite: elite
          }
        };
        w.monsters.push(obj);
        const st = monsterWalkStateV1(obj);
        const atlas = st.key === 'frost-wolf' || st.key === 'phoenix' ? st.key : st.profile.atlas;
        // Kick off walk atlas load immediately.
        monsterWalkImageV1(atlas);
        mobInfos.push({ id: obj.id, name: obj.enemy.name, x: mx, y: my, atlas, elite });
      });

      const seen = explorationV2828().seen;
      const c = EXPLORATION_CELL_V2900;
      for (let i = Math.floor((p.x - 950) / c); i <= Math.ceil((p.x + 950) / c); i++) {
        for (let j = Math.floor((p.y - 950) / c); j <= Math.ceil((p.y + 950) / c); j++) {
          if (i >= 0 && j >= 0) seen[i + ',' + j] = 1;
        }
      }
      ALIVE_V2893.snap = true;
      // Hide transient floating text banners so they never clutter comparison shots.
      document.querySelectorAll('.floating-text, .toast-banner').forEach((el) => el.remove());
      return { hero: { x: p.x, y: p.y }, mobs: mobInfos };
    },
    { region, spec }
  );

  // Wait for monster walk atlases to finish loading.
  const atlases = [...new Set(staged.mobs.map((m) => m.atlas))];
  if (atlases.length) {
    await page
      .waitForFunction(
        (list) => list.every((a) => !!monsterWalkImageV1(a)),
        atlases,
        { timeout: 15000 }
      );
  }

  // Wait for region-specific HD-2D renderer to match the staged hero position.
  if (region === 'human_peaks') {
    await page.waitForFunction(
      () => {
        if (!peaksView) return false;
        const c = document.getElementById('worldCanvas');
        if (!c || Math.abs(c.clientWidth - innerWidth) > 2) return false;
        const pt = peaksView.pickWorld(0.5, 0.68);
        return Math.hypot(pt.x - FLAT_WORLD.player.x, pt.y - FLAT_WORLD.player.y) < 42;
      },
      null,
      { timeout: 25000 }
    );
    // Allow full-quality stationary frame (after 155ms fast window) to arrive from worker.
    await page.waitForTimeout(1800);
  } else if (region === 'human_valleys') {
    await page.waitForFunction(
      () => !!baihuaView && Math.abs(baihuaHD2D.width / baihuaHD2D.height - innerWidth / innerHeight) < 0.02,
      null,
      { timeout: 20000 }
    );
    await page.waitForTimeout(1600);
  } else if (region === 'east') {
    await page.waitForTimeout(2600);
  } else if (region === 'north') {
    await page.waitForTimeout(2000);
  } else {
    await page.waitForFunction(() => !ALIVE_V2893.snap, null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1600);
  }

  // Measure actual sprite pixels before any health or risk text is painted.
  // This diagnostic runs only in the capture page, never in the game loop.
  return page.evaluate(() => {
    const canvas = document.getElementById('worldCanvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const api = window.HD2DActors;
    const ink = drawInkEnemyV2833;
    const boxes = {};
    let hero, labels = [], depthId;
    function measure(m, x, y, draw) {
      const dx = canvas.width / w, dy = canvas.height / h;
      const x0 = Math.round((x - 70) * dx), y0 = Math.round((y - 155) * dy);
      const crop = () => ctx.getImageData(x0, y0, Math.round(140 * dx), Math.round(145 * dy)).data;
      const a = crop();
      const r = draw();
      const b = crop();
      let pixels = 0;
      for (let i = 0; i < a.length; i += 4) {
        // Disregard faint shadow edges. The bottom 10 CSS pixels were excluded above.
        if (Math.abs(a[i + 3] - b[i + 3]) > 100 ||
            (b[i + 3] > 150 && Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 60)) pixels++;
      }
      boxes[m.id] = { screen: [Math.round(x), Math.round(y)], visible: r?.visible ?? null, pixels };
      return r;
    }
    if (api) {
      let width, height;
      window.HD2DActors = {
        ...api,
        begin(c, opts) {
          width = opts.w;
          height = opts.h;
          depthId = opts.frame?.id;
          return api.begin(c, opts);
        },
        actor(kind, o, q) {
          const x = q.x * w / width, y = q.y * h / height;
          const draw = () => api.actor(kind, o, q);
          if (kind === 'monster') return measure(o, x, y, draw);
          const r = draw();
          if (kind === 'hero') hero = r.box;
          else if (r.box && x >= 0 && x < w && y >= 0 && y < h) {
            boxes[o.id] = { kind, name: o.name, screen: [Math.round(x), Math.round(y)], visible: r.visible };
          }
          return r;
        },
        end(opts) {
          const hits = api.end(opts);
          labels = hits.map(({ poi, ...box }) => ({ name: poi.name, ...box }));
          return hits;
        }
      };
    } else {
      drawInkEnemyV2833 = function (c, m) {
        const pt = c.getTransform().transformPoint({ x: 0, y: 18 });
        return measure(m, pt.x * w / canvas.width, pt.y * h / canvas.height, () => ink(c, m));
      };
    }
    try {
      drawFlatWorld(performance.now(), 0);
    } finally {
      if (api) window.HD2DActors = api;
      else drawInkEnemyV2833 = ink;
    }
    const mobs = FLAT_WORLD.monsters.map(m => {
      const b = boxes[m.id];
      const [x, y] = b?.screen || [];
      return { id: m.id, name: m.enemy.name, x: m.x, y: m.y, explored: exploredPointV2828(m.x, m.y),
        ...b, inView: !!b && x > 16 && x < w - 16 && y > 40 && y < h - 40 && b.pixels > 0 };
    });
    const points = Object.values(boxes).filter(b => b.kind);
    return { viewport: [w,h], dpr: devicePixelRatio, phase: mapDayPhaseV2893(), weather: mapWeatherV2893(),
      hero, depthId, points, labels, mobs };
  });
}

function buildShotPlan(regions) {
  const desktop = [];
  const phone = [];
  const landscape = [];

  if (regions.includes('south')) {
    desktop.push(
      {
        key: 'desktop-south-mentor',
        region: 'south',
        label: '桌面 1366×900 · 云游道人 (NPC + 普通/精英敌)',
        spec: { npc: [45, 72], mobs: [{ name: '山贼', dx: -99, dy: -142 }, { name: '野狼', dx: 105, dy: -25, elite: true }] }
      },
      {
        key: 'desktop-south-platform',
        region: 'south',
        label: '桌面 1366×900 · 石台 (943,812)',
        spec: { x: 943, y: 812, mobs: [{ name: '山贼', dx: 95, dy: -20 }, { name: '妖兽', dx: -110, dy: -135, elite: true }] }
      },
      {
        key: 'desktop-south-occlusion',
        region: 'south',
        label: '桌面 1366×900 · 遮挡机位：桥 (1170,708)，山贼在桥栏后',
        spec: { x: 1170, y: 708, mobs: [{ name: '山贼', abs: [1165, 740] }, { name: '野狼', abs: [1240, 680], elite: true }] }
      }
    );
    phone.push(
      {
        key: 'phone-south-mentor',
        region: 'south',
        label: '手机 390×844 · 云游道人 (NPC + 普通/精英敌)',
        spec: { npc: [45, 72], mobs: [{ name: '山贼', dx: -9, dy: -153 }, { name: '野狼', dx: 48, dy: -22, elite: true }] }
      },
      {
        key: 'phone-south-platform',
        region: 'south',
        label: '手机 390×844 · 石台 (943,812)',
        spec: { x: 943, y: 812, mobs: [{ name: '山贼', dx: 48, dy: -22 }, { name: '妖兽', dx: -48, dy: -130, elite: true }] }
      }
    );
    landscape.push({
      key: 'landscape-south-mentor',
      region: 'south',
      label: '手机横屏 844×390 · 云游道人',
      spec: { npc: [45, 72], mobs: [{ name: '山贼', dx: -6, dy: -153 }, { name: '野狼', dx: 85, dy: -18, elite: true }] }
    });
  }

  if (regions.includes('east')) {
    desktop.push(
      {
        key: 'desktop-east-basic',
        region: 'east',
        label: '桌面 1366×900 · 牧灵童子 (NPC + 普通/精英敌)',
        spec: { npc: [45, 72], mobs: [{ name: '灵兽', dx: 26, dy: -30 }, { name: '野狼', dx: -17, dy: -73, elite: true }] }
      },
      {
        key: 'desktop-east-occlusion',
        region: 'east',
        label: '桌面 1366×900 · 遮挡机位：虎在前景山壁后',
        spec: { x: 509, y: 362, mobs: [{ name: '灵兽', abs: [545, 340] }, { name: '野狼', dx: -17, dy: -73, elite: true }] }
      }
    );
    phone.push({
      key: 'phone-east-basic',
      region: 'east',
      label: '手机 390×844 · 牧灵童子 (NPC + 普通/精英敌)',
      spec: { npc: [45, 72], mobs: [{ name: '灵兽', dx: 26, dy: -30 }, { name: '野狼', dx: -17, dy: -73, elite: true }] }
    });
  }

  if (regions.includes('north')) {
    desktop.push(
      {
        key: 'desktop-north-basic',
        region: 'north',
        label: '桌面 1366×900 · 宗门执事 (NPC + 普通/精英敌)',
        spec: { npc: [45, 72], mobs: [{ name: '冰霜巨狼', dx: 95, dy: -20 }, { name: '冰晶傀儡', dx: -29, dy: -221, elite: true }] }
      },
      {
        key: 'desktop-north-occlusion',
        region: 'north',
        label: '桌面 1366×900 · 遮挡机位：傀儡在雪岩后',
        spec: { x: 741, y: 1348, mobs: [{ name: '冰晶傀儡', abs: [630, 1130] }, { name: '冰霜巨狼', dx: 88, dy: -18, elite: true }] }
      }
    );
    phone.push({
      key: 'phone-north-basic',
      region: 'north',
      label: '手机 390×844 · 宗门执事 (NPC + 普通/精英敌)',
      spec: { npc: [45, 72], mobs: [{ name: '冰霜巨狼', dx: 55, dy: -88 }, { name: '冰晶傀儡', dx: -8, dy: -195, elite: true }] }
    });
  }

  if (regions.includes('human_peaks')) {
    desktop.push(
      {
        key: 'desktop-human_peaks-basic',
        region: 'human_peaks',
        label: '桌面 1366×900 · (1015,480) 青鸾宫名牌 + 残旧道碑探索点（无室外NPC）',
        spec: { x: 1015, y: 480, mobs: [{ name: '山贼', dx: 85, dy: -20 }, { name: '妖兽', dx: 165, dy: -115, elite: true }] }
      },
      {
        key: 'desktop-human_peaks-occlusion',
        region: 'human_peaks',
        label: '桌面 1366×900 · 遮挡机位：路引门前 (1160,1015)，虎在石灯后',
        spec: {
          x: 1160,
          y: 1015,
          mobs: [
            { name: '妖兽', anchor: 'leftLantern', dx: -10, dy: -36 },
            { name: '妖兽', anchor: 'rightLantern', dx: 8, dy: -36, elite: true }
          ]
        }
      }
    );
    phone.push({
      key: 'phone-human_peaks-basic',
      region: 'human_peaks',
      label: '手机 390×844 · (1015,480) 青鸾宫名牌（无室外NPC）',
      spec: { x: 1015, y: 480, mobs: [{ name: '山贼', dx: 79, dy: -14 }, { name: '妖兽', dx: 35, dy: -153, elite: true }] }
    });
  }

  if (regions.includes('human_valleys')) {
    desktop.push(
      {
        key: 'desktop-human_valleys-basic',
        region: 'human_valleys',
        label: '桌面 1366×900 · (1522,523) 霓裳阁名牌（无室外NPC）',
        spec: { x: 1522, y: 523, mobs: [{ name: '山贼', dx: 95, dy: -20 }, { name: '妖兽', dx: -115, dy: -135, elite: true }] }
      },
      {
        key: 'desktop-human_valleys-occlusion',
        region: 'human_valleys',
        label: '桌面 1366×900 · 遮挡机位：路引门前 (1160,1015)，虎在石碑后',
        spec: {
          x: 1160,
          y: 1015,
          mobs: [
            { name: '妖兽', anchor: 'leftStele', dx: -20, dy: -34 },
            { name: '妖兽', anchor: 'rightStele', dx: 14, dy: -34, elite: true }
          ]
        }
      }
    );
    phone.push({
      key: 'phone-human_valleys-basic',
      region: 'human_valleys',
      label: '手机 390×844 · (1522,523) 霓裳阁名牌（无室外NPC）',
      spec: { x: 1522, y: 523, mobs: [{ name: '山贼', dx: 48, dy: -20 }, { name: '妖兽', dx: -48, dy: -125, elite: true }] }
    });
  }

  if (regions.includes('north')) {
    landscape.push({
      key: 'landscape-north-hud', region: 'north',
      label: '手机横屏 844×390 · 展开的玩家面板与雪岩后傀儡血条',
      spec: desktop.find(s => s.key === 'desktop-north-occlusion').spec
    });
  }
  // Keep the specified door cameras. The real exploration points can lie
  // outside those views, so approach them in separate shots without moving POIs.
  for (const [region, name, x, y] of [
    ['human_peaks', '残旧道碑', 1227, 570],
    ['human_valleys', '野生灵草', 1151, 689]
  ]) {
    if (!regions.includes(region)) continue;
    for (const group of [desktop, phone]) {
      const mobile = group === phone;
      group.push({
        key: (mobile ? 'phone-' : 'desktop-') + region + '-explore', region,
        label: (mobile ? '手机 390×844' : '桌面 1366×900') + ' · 探索点「' + name + '」（本区无室外 NPC）',
        spec: { x, y, mobs: region === 'human_peaks'
          ? [{ name: '山贼', dx: -73, dy: -70 }, { name: '妖兽', dx: 30, dy: -217, elite: true }]
          : [{ name: '野狼', dx: -39, dy: -13 }, { name: '妖兽', dx: -8, dy: -146, elite: true }] }
      });
    }
  }
  return { desktop, phone, landscape };
}

function buildFallbackPlan(regions) {
  const list = [];
  if (regions.includes('east')) {
    list.push({ key: 'fallback-east-2d', region: 'east', mode: 'off25d', label: '东域关闭「立体」回退' });
    list.push({ key: 'fallback-east-low', region: 'east', mode: 'lowGfx', label: '东域省电（低画质）回退' });
  }
  if (regions.includes('north')) {
    list.push({ key: 'fallback-north-2d', region: 'north', mode: 'off25d', label: '北域关闭「立体」回退' });
  }
  if (regions.includes('human_peaks')) {
    list.push({ key: 'fallback-human_peaks-2d', region: 'human_peaks', mode: 'off25d', label: '群宗关闭「立体」回退' });
  }
  if (regions.includes('human_valleys')) {
    list.push({ key: 'fallback-human_valleys-low', region: 'human_valleys', mode: 'lowGfx', label: '百花省电（低画质）回退' });
  }
  for (const region of regions) {
    list.push({ key: `fallback-${region}-nogl`, region, mode: 'noGL', label: `${REGION_META[region].title} · 禁用 WebGL` });
  }
  return list;
}

async function capturePass(browser, rootDir, outSubDir, tag, plan, fallbackPlan, includeExtra) {
  fs.mkdirSync(outSubDir, { recursive: true });
  const results = { shots: {}, fallbacks: {}, night: null, errors: [] };

  async function runViewportGroup(shots, vpOpts) {
    if (!shots.length) return;
    const { context, page, errors } = await createSession(browser, rootDir, vpOpts);
    try {
      let current = null;
      for (const item of shots) {
        if (current !== item.region) {
          await enterRegion(page, item.region);
          current = item.region;
        }
        const info = await stageAndSettle(page, item.region, item.spec);
        const file = path.join(outSubDir, item.key + '.png');
        await page.screenshot({ path: file, scale: 'css' });
        results.shots[item.key] = { file, ...info };
        if (info.phase !== 'day' || info.weather !== 'clear' ||
            info.viewport.join('x') !== [vpOpts.width, vpOpts.height].join('x') || info.dpr !== vpOpts.dpr ||
            !info.mobs.some(m => m.inView) || info.mobs.some(m => !m.explored) ||
            (tag === 'after' && (!info.hero || !info.depthId || info.mobs.some(m => !m.inView))) ||
            (tag === 'after' && item.spec.npc && !info.points.some(p => p.kind === 'npc')) ||
            (tag === 'after' && item.key.endsWith('-explore') && !info.points.some(p => p.kind === 'pickup'))) {
          results.errors.push('Incomplete capture ' + item.key + ' in ' + tag);
        }
        console.log(`[${tag}] ${item.key}`, JSON.stringify(info.mobs.map((m) => ({ n: m.name, sc: m.screen, vis: m.visible, pixels: m.pixels, inView: m.inView }))));
      }
    } finally {
      results.errors.push(...errors);
      await context.close();
    }
  }

  await runViewportGroup(plan.desktop, { width: 1366, height: 900, mobile: false, dpr: 1 });
  await runViewportGroup(plan.phone, { width: 390, height: 844, mobile: true, dpr: 2 });
  await runViewportGroup(plan.landscape, { width: 844, height: 390, mobile: true, dpr: 2 });

  if (includeExtra) {
    // Night shot (south platform, mapDayPhaseV2893 = 'night', mapWeatherV2893 = 'clear')
    const nightRegion = plan.desktop.some((s) => s.region === 'south') ? 'south' : plan.desktop[0]?.region;
    if (nightRegion) {
      const { context, page, errors } = await createSession(browser, rootDir, {
        width: 1366,
        height: 900,
        mobile: false,
        dpr: 1,
        dayPhase: 'night'
      });
      try {
        await enterRegion(page, nightRegion);
        const spec =
          nightRegion === 'south'
            ? { x: 943, y: 812, mobs: [{ name: '山贼', dx: 95, dy: -20 }, { name: '妖兽', dx: -110, dy: -135, elite: true }] }
            : plan.desktop.find((s) => s.region === nightRegion).spec;
        await stageAndSettle(page, nightRegion, spec);
        const file = path.join(outSubDir, 'night-' + nightRegion + '.png');
        await page.screenshot({ path: file, scale: 'css' });
        results.night = { key: 'night-' + nightRegion, region: nightRegion, file };
        console.log(`[${tag}] night-${nightRegion}`);
      } finally {
        results.errors.push(...errors);
        await context.close();
      }
    }

    // Fallback deterministic fixed-clock canvas captures
    async function captureFallbacks(targetBrowser, cases, watchWebGL) {
      const { context, page, errors } = await createSession(targetBrowser, rootDir, {
        width: 1366, height: 900, watchWebGL
      });
      try {
        for (const fb of cases) {
          await page.evaluate(({ region, mode }) => {
            resumeVisualsV2767();
            closeWorldOverlay();
            if (typeof clearInteriorV286886 === 'function') clearInteriorV286886();
            setScene25dV2888(mode !== 'off25d');
            const quality = mode === 'lowGfx' ? 'low' : 'high';
            if (PERF_CONFIG.graphicsQuality !== quality) {
              if (!setGraphicsQualityV2903(quality)) throw new Error('Could not set graphics mode ' + quality);
              closeWorldOverlay();
            }
            if (currentRegion !== region) {
              if (mode === 'noGL') window.__failedGL = {};
              travelToWorldMap(region);
            }
          }, fb);
          console.log('[fallback] waiting', fb.key);
          await page.waitForFunction(({ region, mode }) => {
            if (currentRegion !== region || !wildSceneReadyV286898() || !PERF_CONFIG.staticWorldReady) return false;
            if (mode === 'noGL') {
              const settled = {
                south: (!window.WebGLRenderingContext && !window.WebGL2RenderingContext) ||
                  (window.__failedGL.webgl2 && window.__failedGL.webgl && !southPending),
                east: window.EastHD2D && window.__failedGL.webgl2,
                north: !window.WebGLRenderingContext || northFailed,
                human_peaks: peaksUnavailable,
                human_valleys: baihuaFailed
              };
              if (!settled[region]) return false;
            }
            const npc = { south: 'mentor', east: 'beast', north: 'elder' }[region];
            return !!(PAINTED_ACTOR_V2838.ready && monsterWalkImageV1('bandit') && (!npc || mapNpcWalkFramesV2(npc)));
          }, fb, { timeout: 30000 });
          const dataUrl = await page.evaluate(({ region, mode }) => {
            pauseVisualsV2767();
            resetMapNpcWalkV1();
            const cfg = getWorldMapConfig();
            const npc = FLAT_WORLD.pois.find((p) => String(p.action).startsWith('npc_'));
            const anchor = npc ? { x: npc.x + 45, y: npc.y + 72 } : cfg.spawn;
            Object.assign(FLAT_WORLD.player, { x: anchor.x, y: anchor.y });
            resetWorldMovementV28686();
            resetPaintedMotionV2838();
            Object.assign(PAINTED_ACTOR_V2838, { dir: 4, phase: 0 });
            FLAT_WORLD.monsters.length = 0;
            FLAT_WORLD._regionSpawnPending = 0;
            // Add one deterministic normal monster to verify drawWorldMonster parity too.
            const m = {
              id: 'fb_mob',
              regionId: region,
              x: anchor.x + 88,
              y: anchor.y - 24,
              radius: 18,
              alive: true,
              inCombat: false,
              battleCooldown: 0,
              dir: { x: 0, y: 0 },
              dirTimer: 5,
              enemy: { name: '山贼', hp: 120, maxHp: 160, atk: 20, def: 10, level: 3 }
            };
            FLAT_WORLD.monsters.push(m);
            const seen = explorationV2828().seen;
            const cSize = EXPLORATION_CELL_V2900;
            for (let i = Math.floor((anchor.x - 600) / cSize); i <= Math.ceil((anchor.x + 600) / cSize); i++) {
              for (let j = Math.floor((anchor.y - 600) / cSize); j <= Math.ceil((anchor.y + 600) / cSize); j++) {
                if (i >= 0 && j >= 0) seen[i + ',' + j] = 1;
              }
            }
            const c = document.getElementById('worldCanvas');
            const dpr = c._dpr || 1;
            const vw = c.width / dpr;
            const vh = c.height / dpr;
            FLAT_WORLD.camera.x = Math.max(0, Math.min(Math.max(0, FLAT_WORLD.width - vw), FLAT_WORLD.player.x - vw / 2));
            FLAT_WORLD.camera.y = Math.max(0, Math.min(Math.max(0, FLAT_WORLD.height - vh), FLAT_WORLD.player.y - vh / 2));
            ALIVE_V2893.snap = true;
            const origPerfNow = performance.now.bind(performance);
            const origDateNow = Date.now;
            const origMapFx = typeof mapFxPreferenceV2868104 === 'function' ? mapFxPreferenceV2868104 : null;
            performance.now = () => 10000;
            Date.now = () => 1700000000000;
            if (origMapFx) mapFxPreferenceV2868104 = () => 'off';
            try {
              drawFlatWorld(10000, 0);
              drawFlatWorld(10000, 0);
            } finally {
              performance.now = origPerfNow;
              Date.now = origDateNow;
              if (origMapFx) mapFxPreferenceV2868104 = origMapFx;
            }
            const hdActive = !!(southHD2D || window.EastHD2D?.active || northView || peaksView || baihuaView);
            const quality = PERF_CONFIG.graphicsQuality;
            const relief = scene25dOnV2888();
            if (hdActive || !PERF_CONFIG.staticWorldReady || currentRegion !== region ||
                relief !== (mode !== 'off25d') || quality !== (mode === 'lowGfx' ? 'low' : 'high') ||
                mapDayPhaseV2893() !== 'day' || mapWeatherV2893() !== 'clear') {
              throw new Error('Unexpected fallback state in ' + region + ' / ' + mode);
            }
            return { png: c.toDataURL('image/png'), hdActive, quality, relief, anchor };
          }, fb);
          const file = path.join(outSubDir, fb.key + '.png');
          fs.writeFileSync(file, Buffer.from(dataUrl.png.replace(/^data:image\/png;base64,/, ''), 'base64'));
          const { hdActive, quality, relief, anchor } = dataUrl;
          results.fallbacks[fb.key] = { file, hdActive, quality, relief, anchor };
          console.log(`[${tag}] ${fb.key} (hdActive=${dataUrl.hdActive})`);
        }
      } finally {
        results.errors.push(...errors);
        await context.close();
      }
    }
    const settings = fallbackPlan.filter((fb) => fb.mode !== 'noGL');
    const unavailable = fallbackPlan.filter((fb) => fb.mode === 'noGL');
    if (settings.length) await captureFallbacks(browser, settings, false);
    if (unavailable.length) await captureFallbacks(browser, unavailable, true);
  }

  return results;
}

async function stitchAndCompare(browser, outDir, baseShortRev, regions, plan, fallbackPlan, beforeRes, afterRes) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();
  await page.setContent('<!doctype html><html><body style="margin:0;background:#0e1717"></body></html>');

  function toDataUri(file) {
    return 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
  }

  async function renderCollage(outFile, title, subtitle, rows) {
    const payload = {
      title,
      subtitle,
      leftHeader: `改前 (${baseShortRev})`,
      rightHeader: '改后 (当前工作区)',
      rows: rows.map((r) => ({
        label: r.label,
        extra: r.extra || '',
        left: toDataUri(r.beforeFile),
        right: toDataUri(r.afterFile)
      }))
    };
    const b64 = await page.evaluate(async (p) => {
      async function loadImg(src) {
        const im = new Image();
        im.src = src;
        await im.decode();
        return im;
      }
      const loaded = [];
      for (const row of p.rows) {
        const [L, R] = await Promise.all([loadImg(row.left), loadImg(row.right)]);
        const maxW = 680;
        const scale = Math.min(1, maxW / Math.max(L.width, R.width));
        const dw = Math.round(L.width * scale);
        const dh = Math.round(L.height * scale);
        loaded.push({ ...row, L, R, dw, dh });
      }
      const pad = 20;
      const gap = 16;
      const colW = Math.max(...loaded.map((r) => r.dw), 420);
      const totalW = pad * 2 + colW * 2 + gap;
      const headerH = p.subtitle ? 74 : 52;
      const colHeaderH = 30;
      const rowLabelH = 26;
      const totalH =
        pad +
        headerH +
        colHeaderH +
        loaded.reduce((acc, r) => acc + rowLabelH + r.dh + pad, 0);

      const canvas = document.createElement('canvas');
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#101b1b';
      ctx.fillRect(0, 0, totalW, totalH);

      ctx.fillStyle = '#f7e6b5';
      ctx.font = 'bold 22px "Noto Serif CJK SC", "Noto Sans CJK SC", serif';
      ctx.fillText(p.title, pad, pad + 24);
      if (p.subtitle) {
        ctx.fillStyle = '#bdd0c6';
        ctx.font = '14px "Noto Sans CJK SC", sans-serif';
        ctx.fillText(p.subtitle, pad, pad + 50);
      }

      let y = pad + headerH;
      ctx.fillStyle = '#1b2f2e';
      ctx.fillRect(pad, y, colW, colHeaderH - 4);
      ctx.fillRect(pad + colW + gap, y, colW, colHeaderH - 4);
      ctx.fillStyle = '#f2deb0';
      ctx.font = 'bold 15px "Noto Sans CJK SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.leftHeader, pad + colW / 2, y + 18);
      ctx.fillText(p.rightHeader, pad + colW + gap + colW / 2, y + 18);
      ctx.textAlign = 'left';
      y += colHeaderH;

      for (const row of loaded) {
        ctx.fillStyle = '#d9e5dc';
        ctx.font = '600 14px "Noto Sans CJK SC", sans-serif';
        ctx.fillText(row.label + (row.extra ? '   ' + row.extra : ''), pad, y + 17);
        y += rowLabelH;
        const leftX = pad + Math.round((colW - row.dw) / 2);
        const rightX = pad + colW + gap + Math.round((colW - row.dw) / 2);
        ctx.drawImage(row.L, leftX, y, row.dw, row.dh);
        ctx.drawImage(row.R, rightX, y, row.dw, row.dh);
        ctx.strokeStyle = '#3a5753';
        ctx.lineWidth = 1;
        ctx.strokeRect(leftX + 0.5, y + 0.5, row.dw - 1, row.dh - 1);
        ctx.strokeRect(rightX + 0.5, y + 0.5, row.dw - 1, row.dh - 1);
        y += row.dh + pad;
      }
      return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
    }, payload);
    fs.writeFileSync(outFile, Buffer.from(b64, 'base64'));
  }

  const allOrdered = [...plan.desktop, ...plan.phone, ...plan.landscape];
  const collages = [];
  for (const r of regions) {
    const rows = allOrdered
      .filter((s) => s.region === r)
      .map((s) => ({
        label: s.label,
        beforeFile: beforeRes.shots[s.key].file,
        afterFile: afterRes.shots[s.key].file
      }));
    if (!rows.length) continue;
    const outFile = path.join(outDir, `compare-${r}.png`);
    await renderCollage(outFile, `${REGION_META[r].title} · 改前 | 改后对比`, REGION_META[r].note, rows);
    collages.push(outFile);
    console.log('[collage]', path.basename(outFile));
  }

  if (beforeRes.night && afterRes.night) {
    const outFile = path.join(outDir, 'compare-night.png');
    await renderCollage(
      outFile,
      `夜间联暗对照 (${REGION_META[beforeRes.night.region].title})`,
      '固定 mapDayPhaseV2893 = night, mapWeatherV2893 = clear；确认角色与地图同步变暗',
      [{ label: '桌面 1366×900 · 夜间', beforeFile: beforeRes.night.file, afterFile: afterRes.night.file }]
    );
    collages.push(outFile);
    console.log('[collage] compare-night.png');
  }

  // Pixel-exact comparison for fallback shots
  const fallbackDiffs = {};
  if (fallbackPlan.length) {
    const fbRows = [];
    for (const fb of fallbackPlan) {
      const bf = beforeRes.fallbacks[fb.key];
      const af = afterRes.fallbacks[fb.key];
      if (!bf || !af) throw new Error('Missing fallback capture ' + fb.key);
      const diff = await page.evaluate(
        async ([aUri, bUri]) => {
          async function pixels(uri) {
            const im = new Image();
            im.src = uri;
            await im.decode();
            const c = document.createElement('canvas');
            c.width = im.width;
            c.height = im.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(im, 0, 0);
            return { w: im.width, h: im.height, data: ctx.getImageData(0, 0, im.width, im.height).data };
          }
          const A = await pixels(aUri);
          const B = await pixels(bUri);
          if (A.w !== B.w || A.h !== B.h) return { sizeMismatch: true, a: [A.w, A.h], b: [B.w, B.h] };
          let diffPixels = 0;
          let maxDelta = 0;
          const total = A.w * A.h;
          for (let i = 0; i < A.data.length; i += 4) {
            const d = Math.max(
              Math.abs(A.data[i] - B.data[i]),
              Math.abs(A.data[i + 1] - B.data[i + 1]),
              Math.abs(A.data[i + 2] - B.data[i + 2]),
              Math.abs(A.data[i + 3] - B.data[i + 3])
            );
            if (d > 0) diffPixels++;
            if (d > maxDelta) maxDelta = d;
          }
          return {
            width: A.w,
            height: A.h,
            totalPixels: total,
            diffPixels,
            diffPct: +((diffPixels * 100) / total).toFixed(4),
            maxDelta,
            exactMatch: diffPixels === 0
          };
        },
        [toDataUri(bf.file), toDataUri(af.file)]
      );
      fallbackDiffs[fb.key] = {
        ...diff, beforeHdActive: bf.hdActive, afterHdActive: af.hdActive,
        mode: fb.mode, quality: af.quality, relief: af.relief, beforeHero: bf.anchor, afterHero: af.anchor,
        before: path.relative(outDir, bf.file), after: path.relative(outDir, af.file)
      };
      fbRows.push({
        label: fb.label,
        extra: diff.sizeMismatch
          ? `[尺寸不一致 ${diff.a.join('×')} / ${diff.b.join('×')}]`
          : diff.exactMatch
          ? `[逐像素完全一致 0/${diff.totalPixels}]`
          : `[差异像素 ${diff.diffPixels}/${diff.totalPixels} (${diff.diffPct}%), maxDelta=${diff.maxDelta}]`,
        beforeFile: bf.file,
        afterFile: af.file
      });
      console.log('[fallback-diff]', fb.key, JSON.stringify(fallbackDiffs[fb.key]));
    }
    if (fbRows.length) {
      const outFile = path.join(outDir, 'compare-fallback.png');
      await renderCollage(
        outFile,
        '回退画面固定时钟逐像素对照',
        '东域、北域、群宗关闭立体，东域、百花省电，各区禁用 WebGL。固定白昼、晴天与静止帧，对比 worldCanvas。',
        fbRows
      );
      collages.push(outFile);
      console.log('[collage] compare-fallback.png');
    }
  }

  await context.close();
  return { collages, fallbackDiffs };
}

(async () => {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, { recursive: true });
  const base = await ensureBaselineArchive(opts.baseRef);
  console.log(`Baseline ${base.shortRev} ready at ${base.gameDir}`);
  console.log(`Target regions: ${opts.regions.join(', ')} -> ${opts.outDir}`);

  const plan = buildShotPlan(opts.regions);
  const fallbackPlan = opts.skipExtra ? [] : buildFallbackPlan(opts.regions);
  const browser = await launchBrowser();
  try {
    const beforeRes = await capturePass(
      browser,
      base.gameDir,
      path.join(opts.outDir, 'before'),
      'before',
      plan,
      fallbackPlan,
      !opts.skipExtra
    );
    const afterRes = await capturePass(
      browser,
      CURRENT_ROOT,
      path.join(opts.outDir, 'after'),
      'after',
      plan,
      fallbackPlan,
      !opts.skipExtra
    );
    const { collages, fallbackDiffs } = await stitchAndCompare(
      browser,
      opts.outDir,
      base.shortRev,
      opts.regions,
      plan,
      fallbackPlan,
      beforeRes,
      afterRes
    );

    const report = {
      generatedAt: new Date().toISOString(),
      baselineCommit: base.rev,
      regions: opts.regions,
      collages: collages.map((f) => path.basename(f)),
      fallbackDiffs,
      beforeErrors: beforeRes.errors,
      afterErrors: afterRes.errors,
      shots: Object.fromEntries(
        Object.keys(afterRes.shots).map((k) => [
          k,
          {
            before: path.relative(opts.outDir, beforeRes.shots[k].file),
            after: path.relative(opts.outDir, afterRes.shots[k].file),
            viewport: afterRes.shots[k].viewport,
            dpr: afterRes.shots[k].dpr,
            phase: afterRes.shots[k].phase,
            weather: afterRes.shots[k].weather,
            hero: afterRes.shots[k].hero,
            depthId: afterRes.shots[k].depthId,
            points: afterRes.shots[k].points,
            labels: afterRes.shots[k].labels,
            beforeMobs: beforeRes.shots[k].mobs,
            afterMobs: afterRes.shots[k].mobs
          }
        ])
      )
    };
    fs.writeFileSync(path.join(opts.outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('DONE:', path.join(opts.outDir, 'report.json'));
    if (Object.values(fallbackDiffs).some((diff) => !diff.exactMatch)) {
      console.error('Fallback pixels differ from baseline. See report.json.');
      process.exitCode = 1;
    }
    if (beforeRes.errors.length || afterRes.errors.length) {
      console.error('Page errors detected:', { before: beforeRes.errors, after: afterRes.errors });
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
