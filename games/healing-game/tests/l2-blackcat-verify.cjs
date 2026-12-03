'use strict';

// Reproducible Level-2 black cat (小煤球 / black-cat.glb) verification without playing through L1's 30 butterflies.
// Verifies:
//   1) Direct URL entry (?level=2) on a clean fresh save unlocks L2, loads cats/black-cat.glb,
//      mounts visible SkinnedMesh/Mesh nodes (hiding procedural inner fallback), and renders real pixels.
//   2) Synthetic localStorage save injection (hg_level2_unlocked + healingGarden.kittens.v1 + journey)
//      passes save-session.js cleanly without warnings and renders black-cat.glb in L2 gameplay.
//   3) Direct L2 cutscene preview (?cutscene=1&mute=1) mounts black-cat.glb on CHASER (actor #2),
//      renders real pixels on screen, and satisfies PR #101's smooth seated-turn assertions (t=37-38.5s).
//
// Run after `python3 games/healing-game/scripts/build.py`:
//   NODE_PATH=~/workspace/goals/rainy-hangar-fps-and-mech-kitten/repo/fps/node_modules \
//     node games/healing-game/tests/l2-blackcat-verify.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../site/healing-game');
const OUT = path.resolve(__dirname, '../../../output/playwright/l2-blackcat');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePng(buf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert(buf.length >= 8 && buf.subarray(0, 8).equals(sig), 'valid PNG signature');
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(bitDepth, 8, '8-bit PNG');
  assert(colorType === 6 || colorType === 2, 'RGB or RGBA PNG');
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const recon = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[srcOff + x];
      const a = x >= bpp ? recon[dstOff + x - bpp] : 0;
      const b = y > 0 ? recon[dstOff - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[dstOff - stride + x - bpp] : 0;
      let out;
      if (filter === 0) out = val;
      else if (filter === 1) out = (val + a) & 255;
      else if (filter === 2) out = (val + b) & 255;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 255;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 255;
      else throw Error('Unsupported PNG filter: ' + filter);
      recon[dstOff + x] = out;
    }
  }
  return { width, height, bpp, data: recon };
}

function diffBox(pngA, pngB, box, threshold = 8) {
  const a = decodePng(pngA);
  const b = decodePng(pngB);
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  const x0 = Math.max(0, Math.floor(box.minX) - 6);
  const y0 = Math.max(0, Math.floor(box.minY) - 6);
  const x1 = Math.min(a.width - 1, Math.ceil(box.maxX) + 6);
  const y1 = Math.min(a.height - 1, Math.ceil(box.maxY) + 6);
  let totalPixels = 0, diffPixels = 0, darkCatPixels = 0, maxDelta = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      totalPixels++;
      const offA = (y * a.width + x) * a.bpp;
      const offB = (y * b.width + x) * b.bpp;
      const dr = Math.abs(a.data[offA] - b.data[offB]);
      const dg = Math.abs(a.data[offA + 1] - b.data[offB + 1]);
      const db = Math.abs(a.data[offA + 2] - b.data[offB + 2]);
      const d = Math.max(dr, dg, db);
      if (d > maxDelta) maxDelta = d;
      if (d >= threshold) {
        diffPixels++;
        const lumA = 0.299 * a.data[offA] + 0.587 * a.data[offA + 1] + 0.114 * a.data[offA + 2];
        if (lumA < 110) darkCatPixels++;
      }
    }
  }
  return {
    region: { x0, y0, x1, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 },
    totalPixels,
    diffPixels,
    darkCatPixels,
    maxDelta,
  };
}

function startServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = path.resolve(SITE, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file)) {
      requests.push({ pathname, status: 404, bytes: 0 });
      res.writeHead(404).end();
      return;
    }
    const data = fs.readFileSync(file);
    requests.push({ pathname, status: 200, bytes: data.length });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: 'http://127.0.0.1:' + server.address().port + '/',
        requests,
        close: () => new Promise(r => server.close(r)),
      });
    });
  });
}

// Inspect a live L2 gameplay black cat and project its GLB mesh vertices to 2D screen bounds.
async function inspectGameplayBlackCat(page) {
  return page.evaluate(() => {
    const camera = window.GardenClip && window.GardenClip.world && window.GardenClip.world.camera;
    const island = window.GardenClip && window.GardenClip.world && window.GardenClip.world.island;
    if (!camera || !island || !window.__kittens) return null;
    island.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const blacks = __kittens.list.filter(k => !k.dead && k.kind.id === 'black' && k.catModel && k.catVisual);
    if (!blacks.length) return null;
    const v = new THREE.Vector3();
    const candidates = blacks.map(k => {
      let meshCount = 0, skinnedCount = 0, vertexCount = 0;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let minWorldY = Infinity, maxWorldY = -Infinity;
      const worldVisible = k.root.visible && k.catVisual.visible && k.catModel.visible;
      k.catModel.traverseVisible(node => {
        if (!node.isMesh) return;
        meshCount++;
        if (node.isSkinnedMesh) skinnedCount++;
        const pos = node.geometry && node.geometry.attributes && node.geometry.attributes.position;
        if (!pos) return;
        vertexCount += pos.count;
        const step = Math.max(1, Math.floor(pos.count / 250));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
          if (v.y < minWorldY) minWorldY = v.y;
          if (v.y > maxWorldY) maxWorldY = v.y;
          v.project(camera);
          const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
          if (sx < minX) minX = sx;
          if (sy < minY) minY = sy;
          if (sx > maxX) maxX = sx;
          if (sy > maxY) maxY = sy;
        }
      });
      const width = maxX - minX, height = maxY - minY;
      const inView = minX >= 0 && minY >= 0 && maxX <= window.innerWidth && maxY <= window.innerHeight;
      return {
        uuid: k.root.uuid,
        kind: k.kind.id,
        state: k.state,
        fade: +k.fade.toFixed(3),
        worldVisible,
        innerVisible: !!k.inner.visible,
        meshCount,
        skinnedCount,
        vertexCount,
        worldPos: [+k.root.position.x.toFixed(3), +k.root.position.y.toFixed(3), +k.root.position.z.toFixed(3)],
        worldYRange: [+minWorldY.toFixed(3), +maxWorldY.toFixed(3)],
        screenBox: { minX: +minX.toFixed(1), minY: +minY.toFixed(1), maxX: +maxX.toFixed(1), maxY: +maxY.toFixed(1), width: +width.toFixed(1), height: +height.toFixed(1) },
        inView,
      };
    });
    candidates.sort((a, b) => (Number(b.inView) - Number(a.inView)) || (b.screenBox.width * b.screenBox.height - a.screenBox.width * a.screenBox.height));
    return candidates[0];
  });
}

async function measureGameplayPixelProof(page, uuid, screenBox, shotPath) {
  const shotVisible = await page.screenshot({ path: shotPath });
  await page.evaluate(id => {
    const k = __kittens.list.find(c => c.root.uuid === id);
    if (k && k.catVisual) k.catVisual.visible = false;
  }, uuid);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const shotHidden = await page.screenshot();
  await page.evaluate(id => {
    const k = __kittens.list.find(c => c.root.uuid === id);
    if (k && k.catVisual) k.catVisual.visible = true;
  }, uuid);
  return diffBox(shotVisible, shotHidden, screenBox);
}

async function runScenarioUrlDirect(browser, server) {
  const beforeReqs = server.requests.length;
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== '127.0.0.1') { external.push(u.href); return r.abort(); }
    return r.continue();
  });

  await page.goto(server.url + '?level=2');
  const title = await page.title();
  await page.locator('#start').click();
  await page.waitForFunction(() => window.__kittens && __kittens.state().level === 2 &&
    __kittens.list.some(k => !k.dead && k.kind.id === 'black' && k.catModel && k.catVisual && !k.inner.visible && k.fade >= 0.99),
    null, { timeout: 30000 });
  // Let a few frames settle so cat poses and island bobbing render cleanly.
  await page.waitForTimeout(400);

  const unlockFlag = await page.evaluate(() => localStorage.getItem('hg_level2_unlocked'));
  const saveNotice = await page.evaluate(() => window.GardenSaves ? window.GardenSaves.message() : '');
  const black = await inspectGameplayBlackCat(page);
  assert(black, 'black cat present in L2 via ?level=2');
  assert.equal(unlockFlag, '1', '?level=2 unlocks L2 automatically');
  assert.equal(saveNotice, '', 'no save warning on clean ?level=2 entry');
  assert.equal(black.worldVisible, true, 'black cat GLB visible');
  assert.equal(black.innerVisible, false, 'procedural inner fallback hidden once GLB attaches');
  assert(black.meshCount >= 1 && black.skinnedCount >= 1 && black.vertexCount > 1000,
    'black-cat.glb meshes mounted: ' + JSON.stringify(black));
  assert(black.inView && black.screenBox.width >= 15 && black.screenBox.height >= 15,
    'black cat visible within viewport: ' + JSON.stringify(black.screenBox));

  const shotPath = path.join(OUT, 'l2-url-direct-blackcat.png');
  const pixels = await measureGameplayPixelProof(page, black.uuid, black.screenBox, shotPath);
  assert(pixels.diffPixels >= 80, 'black cat contributes real rendered pixels: ' + JSON.stringify(pixels));
  assert(pixels.darkCatPixels >= 30, 'black cat renders dark fur pixels: ' + JSON.stringify(pixels));

  const glbReqs = server.requests.slice(beforeReqs).filter(r => r.pathname.endsWith('/black-cat.glb'));
  assert(glbReqs.length >= 1 && glbReqs[0].status === 200 && glbReqs[0].bytes > 100000,
    'black-cat.glb fetched cleanly: ' + JSON.stringify(glbReqs));
  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(external, [], 'no external requests');
  await context.close();

  return {
    method: 'URL query ?level=2 (clean fresh localStorage)',
    title,
    unlockFlag,
    saveNotice,
    blackCatGlbBytes: glbReqs[0].bytes,
    mesh: black,
    pixelProof: pixels,
    screenshot: path.relative(path.resolve(__dirname, '../../..'), shotPath),
  };
}

async function runScenarioSaveInjection(browser, server) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== '127.0.0.1') { external.push(u.href); return r.abort(); }
    return r.continue();
  });

  await page.addInitScript(() => {
    if (sessionStorage.getItem('l2-blackcat-verify')) return;
    sessionStorage.setItem('l2-blackcat-verify', '1');
    localStorage.setItem('hg_level2_unlocked', '1');
    localStorage.setItem('healingGarden.butterflies.v1', JSON.stringify({ caught: { monarch: 30 }, total: 30, ended: true }));
    localStorage.setItem('healingGarden.kittens.v1', JSON.stringify({ level: 2, total: 19, ended: false, caught: { black: 2 }, companions: {} }));
    localStorage.setItem('healingGarden.journey.v1', JSON.stringify({ completed: [1] }));
    localStorage.setItem('xiantu_save', 'L2_BLACKCAT_CANARY');
  });

  await page.goto(server.url);
  await page.locator('#start').tap();
  await page.waitForFunction(() => window.__kittens && __kittens.state().level === 2 &&
    __kittens.list.some(k => !k.dead && k.kind.id === 'black' && k.catModel && k.catVisual && !k.inner.visible && k.fade >= 0.99),
    null, { timeout: 30000 });
  await page.waitForTimeout(400);

  const state = await page.evaluate(() => ({
    level: __kittens.state().level,
    total: __kittens.state().total,
    saveMessage: window.GardenSaves ? window.GardenSaves.message() : '',
    catSlotStatus: window.GardenSaves ? window.GardenSaves.status('healingGarden.kittens.v1') : null,
    canary: localStorage.getItem('xiantu_save'),
  }));
  assert.equal(state.level, 2, 'injected save lands directly on L2');
  assert.equal(state.total, 19, 'injected kitten total preserved');
  assert.equal(state.saveMessage, '', 'save-session.js accepts injected save cleanly');
  assert.equal(state.catSlotStatus.state, 'loaded', 'kittens save slot loaded cleanly');
  assert.equal(state.canary, 'L2_BLACKCAT_CANARY', 'unrelated save untouched');

  const black = await inspectGameplayBlackCat(page);
  assert(black && black.worldVisible && !black.innerVisible && black.meshCount >= 1 && black.skinnedCount >= 1,
    'black cat GLB mounted on phone viewport: ' + JSON.stringify(black));

  const shotPath = path.join(OUT, 'l2-save-inject-phone-blackcat.png');
  const pixels = await measureGameplayPixelProof(page, black.uuid, black.screenBox, shotPath);
  assert(pixels.diffPixels >= 40, 'phone viewport black cat contributes real pixels: ' + JSON.stringify(pixels));
  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(external, [], 'no external requests');
  await context.close();

  return {
    method: 'localStorage save injection (390x844 phone viewport)',
    state,
    mesh: black,
    pixelProof: pixels,
    screenshot: path.relative(path.resolve(__dirname, '../../..'), shotPath),
  };
}

async function runScenarioCutscenePR101(browser, server) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== '127.0.0.1') { external.push(u.href); return r.abort(); }
    return r.continue();
  });

  await page.goto(server.url + '?cutscene=1&mute=1');
  await page.waitForFunction(() => window.__l2Cutscene && __l2Cutscene.ready() && __l2Cutscene.playing() &&
    __l2Cutscene.stage().staged && __l2Cutscene.stage().blender >= 4, null, { timeout: 30000 });

  const shots = {};
  for (const [label, t] of [['t37', 37.0], ['t37_75', 37.75], ['t38_5', 38.5], ['t40', 40.0]]) {
    await page.evaluate(sec => { window.__l2Cutscene.pause(); window.__l2Cutscene.seek(sec); }, t);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const file = path.join(OUT, `l2-cutscene-blackcat-${label}.png`);
    await page.screenshot({ path: file });
    shots[label] = path.relative(path.resolve(__dirname, '../../..'), file);
  }

  // Inspect cutscene black cat (actor #2 = CHASER) at t=37.75s (mid seated turn)
  await page.evaluate(() => { window.__l2Cutscene.pause(); window.__l2Cutscene.seek(37.75); });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

  const actorInfo = await page.evaluate(() => {
    const island = window.GardenClip.world.island, camera = window.GardenClip.world.camera;
    island.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const actors = [];
    island.traverse(o => { if (o.l2cat) actors.push(o); });
    const blackRoot = actors[2];
    let visual = null;
    blackRoot.traverse(o => {
      if (o.name === 'BlenderCatVisual') visual = o;
    });
    const inner = blackRoot.children[0];
    let meshCount = 0, skinnedCount = 0, vertexCount = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const v = new THREE.Vector3();
    if (visual) {
      visual.traverseVisible(node => {
        if (!node.isMesh) return;
        meshCount++;
        if (node.isSkinnedMesh) skinnedCount++;
        const pos = node.geometry && node.geometry.attributes && node.geometry.attributes.position;
        if (!pos) return;
        vertexCount += pos.count;
        const step = Math.max(1, Math.floor(pos.count / 250));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld).project(camera);
          const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
          if (sx < minX) minX = sx;
          if (sy < minY) minY = sy;
          if (sx > maxX) maxX = sx;
          if (sy > maxY) maxY = sy;
        }
      });
    }
    return {
      actorCount: actors.length,
      hasVisual: !!visual,
      worldVisible: !!(blackRoot.visible && visual && visual.visible),
      innerVisible: !!(inner && inner.visible),
      meshCount,
      skinnedCount,
      vertexCount,
      screenBox: { minX: +minX.toFixed(1), minY: +minY.toFixed(1), maxX: +maxX.toFixed(1), maxY: +maxY.toFixed(1), width: +(maxX - minX).toFixed(1), height: +(maxY - minY).toFixed(1) },
    };
  });

  assert.equal(actorInfo.actorCount, 7, '7 cutscene actors');
  assert(actorInfo.hasVisual && actorInfo.worldVisible, 'cutscene black-cat.glb visible: ' + JSON.stringify(actorInfo));
  assert.equal(actorInfo.innerVisible, false, 'cutscene black cat procedural inner hidden');
  assert(actorInfo.meshCount >= 1 && actorInfo.skinnedCount >= 1 && actorInfo.vertexCount > 1000,
    'cutscene black-cat.glb meshes mounted');

  // Visible vs hidden pixel proof on cutscene black cat at t=37.75s
  const shotVis = await page.screenshot();
  await page.evaluate(() => {
    const actors = [];
    window.GardenClip.world.island.traverse(o => { if (o.l2cat) actors.push(o); });
    actors[2].traverse(o => { if (o.name === 'BlenderCatVisual') o.visible = false; });
  });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const shotHid = await page.screenshot();
  await page.evaluate(() => {
    const actors = [];
    window.GardenClip.world.island.traverse(o => { if (o.l2cat) actors.push(o); });
    actors[2].traverse(o => { if (o.name === 'BlenderCatVisual') o.visible = true; });
  });
  const pixelProof = diffBox(shotVis, shotHid, actorInfo.screenBox);
  assert(pixelProof.diffPixels >= 80, 'cutscene black cat renders real pixels: ' + JSON.stringify(pixelProof));
  assert(pixelProof.darkCatPixels >= 30, 'cutscene black cat renders dark fur pixels: ' + JSON.stringify(pixelProof));

  // PR #101 60Hz seated turn trajectory check (t = 37.0 -> 38.5s)
  const turn = await page.evaluate(() => {
    const cs = __l2Cutscene, island = GardenClip.world.island, actors = [];
    island.traverse(o => { if (o.l2cat) actors.push(o); });
    const black = actors[2];
    const rows = [];
    cs.pause();
    for (let i = 0; i <= 90; i++) {
      const t = 37 + i / 60;
      cs.seek(t);
      GardenPlay.update(0, t, 0.4);
      island.updateMatrixWorld(true);
      const frame = cs.frame().cats[2];
      rows.push({
        t: +t.toFixed(4),
        x: black.position.x,
        z: black.position.z,
        yaw: black.rotation.y,
        head: cs.stage().rig[2].head,
        seated: frame.stand === 0,
      });
    }
    return rows;
  });

  const deg = a => a * 180 / Math.PI;
  const delta = (a, b) => Math.abs(deg(Math.atan2(Math.sin(b - a), Math.cos(b - a))));
  const headYaw = ([x, y, z, w]) => Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y));
  const peakStepDeg = Math.max(...turn.slice(1).map((r, i) => delta(turn[i].yaw, r.yaw)));
  const totalTurnDeg = delta(turn[0].yaw, turn[90].yaw);
  const headLeadDeg = deg(headYaw(turn[10].head) - headYaw(turn[0].head));
  const torsoAt10Deg = delta(turn[0].yaw, turn[10].yaw);
  const seatedAll = turn.every(r => r.seated && r.x === turn[0].x && r.z === turn[0].z);

  assert(seatedAll, 'black cat remains seated at fixed (x,z) during 37.0-38.5s turn');
  assert(totalTurnDeg > 150, 'full seated turn > 150 deg: ' + totalTurnDeg);
  assert(peakStepDeg < 4, 'smooth seated turn < 4 deg/frame: ' + peakStepDeg);
  assert(headLeadDeg > 4 && torsoAt10Deg < 1,
    `head leads chest at frame 10: headLead=${headLeadDeg.toFixed(2)} deg, torso=${torsoAt10Deg.toFixed(2)} deg`);

  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(external, [], 'no external requests');
  await context.close();

  return {
    method: 'URL query ?cutscene=1&mute=1 (390x844 phone viewport, PR #101 check)',
    actor: actorInfo,
    pixelProof,
    pr101Turn: {
      samples: turn.length,
      seatedAll,
      totalTurnDeg: +totalTurnDeg.toFixed(2),
      peakStepDeg: +peakStepDeg.toFixed(3),
      headLeadAtFrame10Deg: +headLeadDeg.toFixed(2),
      torsoAtFrame10Deg: +torsoAt10Deg.toFixed(3),
    },
    screenshots: shots,
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer();
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const urlDirect = await runScenarioUrlDirect(browser, server);
    const saveInjection = await runScenarioSaveInjection(browser, server);
    const cutscenePR101 = await runScenarioCutscenePR101(browser, server);
    const report = {
      pass: true,
      timestamp: new Date().toISOString(),
      scenarios: { urlDirect, saveInjection, cutscenePR101 },
    };
    const reportPath = path.join(OUT, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
