'use strict';

// PR 4b review fixes: L6/L7 chapter cues retract smoothly when interrupted,
// reduced motion keeps the L6 sleeping cats' eyes shut, and the L6/L7 films
// stay rewind-consistent.
const assert = require('node:assert/strict');
const f = require('./cat-models-fixture.cjs');

const L6_SAVE = { randomSeed: 43, save: { level: 6, total: 20, ended: true },
  progress: { completed: [1, 2, 3, 4, 5], lamps: [true, true, true], chimes: { round: 3 },
    lotus: { light: [3, 3, 3, 3, 3, 3] }, snow: { lit: [], home: [] } } };
const L7_SAVE = { randomSeed: 43, save: { level: 6, total: 20, ended: true },
  progress: { completed: [1, 2, 3, 4, 5, 6], lamps: [true, true, true], chimes: { round: 3 },
    lotus: { light: [3, 3, 3, 3, 3, 3] }, snow: { lit: [0, 1, 2, 3, 4, 5], home: ['orange', 'calico', 'black', 'tabby'] } } };

// Gameplay L6: light each lantern, let the ready cat's cue reach its hold, tap it, measure the tap-frame head turn.
function l6Tap(reduced) {
  const owners = {}, orig = GardenCatModels.snowWalk;
  const upd = SnowChapter.update.bind(SnowChapter); SnowChapter.update = () => {};
  GardenCatModels.snowWalk = function (o, ...a) { const v = orig.call(this, o, ...a); owners[o.root.name.split('-').at(-1)] = o; return v; };
  function tap(name) {
    const { island, camera } = GardenClip.world;
    const p = island.getObjectByName(name).getWorldPosition(new THREE.Vector3()); p.y += .25;
    const ray = new THREE.Raycaster(); ray.setFromCamera(p.project(camera), camera); SnowChapter.tap(ray);
  }
  let n = 6000; const step = () => { n++; upd(1 / 60, n / 60); };
  for (let i = 0; i < 5; i++) step();
  const q = o => o.catPose.seatHead.quaternion.clone();
  const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;
  const out = [], done = [];
  for (let L = 0; L < 6; L++) {
    tap('snow-lantern-' + L);
    let id = ['orange', 'calico', 'black', 'tabby'].find(i => owners[i] && owners[i].catAction && !done.includes(i) &&
      owners[i].catAction.some(a => a.startTime === n / 60));
    if (!id && reduced) {
      // Reduced motion plays no lantern cue: tap the next waiting kitten directly.
      for (const k of SnowChapter.debug().kittens) if (k.waiting) tap('snow-kitten-' + k.id);
      for (let i = 0; i < 150; i++) step();
      continue;
    }
    if (!id) { for (let i = 0; i < 150; i++) step(); continue; }
    done.push(id); const o = owners[id];
    const wait = { orange: 50, calico: 75, black: 54, tabby: 45 }[id];
    for (let i = 0; i < wait; i++) step();
    const before = q(o), cue = (o.catAction || []).map(a => a.kind).join('+');
    tap('snow-kitten-' + id); step();
    const after = (o.catAction || []).map(a => a.kind + (a.cut !== undefined ? '(cut)' : '')).join('+');
    out.push({ id, cue, after, tapFrameHeadDeg: +deg(before, q(o)).toFixed(2) });
    for (let i = 0; i < 1100; i++) step();
  }
  for (let i = 0; i < 600; i++) step();
  const fin = ['orange', 'calico', 'black', 'tabby'].map(id => ({ id, curl: +owners[id].curl.toFixed(3), blink: +owners[id].catPose.blink.value.x.toFixed(3),
    act: (owners[id].catAction || []).map(a => a.kind).join('+') }));
  GardenCatModels.snowWalk = orig; SnowChapter.update = upd;
  return { out, fin };
}

// L6 film end: eyelid closure of the four sleeping kittens.
function l6FilmEnd() {
  const cs = __l6Cutscene, owners = new Map(), orig = GardenCatMotion.seek;
  cs.pause();
  GardenCatMotion.seek = function (o, ...a) { const v = orig.call(this, o, ...a); owners.set(o.root.parent.name, o); return v; };
  cs.seek(49.5); GardenPlay.update(0, 49.5, .4);
  GardenCatMotion.seek = orig;
  const lids = {};
  for (const [id, o] of owners) lids[id] = { blink: +o.catPose.blink.value.x.toFixed(3), act: (o.catAction || []).map(a => a.kind).join('+') };
  return lids;
}

// L6/L7 films: forward pass vs backward and shuffled seeks.
function rewind(film, from, to) {
  const cs = film === 'l6' ? __l6Cutscene : __l7Cutscene, key = film === 'l6' ? 'seek' : 'step', orig = GardenCatMotion[key], owners = new Map();
  cs.pause();
  GardenCatMotion[key] = function (o, ...a) { const v = orig.call(this, o, ...a); owners.set(film === 'l6' ? o.root.parent.name : o.root.name, o); return v; };
  function shot(t) {
    cs.seek(t); GardenPlay.update(0, t, .4); const out = {};
    for (const [id, o] of owners) {
      const v = []; o.catModel.traverse(x => { if (x.isBone) { x.updateMatrix(); v.push(...x.matrix.elements); } });
      const p = o.catPose; v.push(...p.seatHead.quaternion.toArray(), ...p.uEars.value.toArray(), p.stand.value, p.blink.value.x);
      out[id] = v;
    }
    return out;
  }
  const ts = []; for (let i = from * 20; i <= to * 20; i++) ts.push(i / 20);
  shot(from); const fwd = ts.map(shot); let worst = 0;
  const cmp = (i, x) => { for (const id in x) x[id].forEach((v, j) => { worst = Math.max(worst, Math.abs(v - fwd[i][id][j])); }); };
  for (let i = ts.length - 1; i >= 0; i--) cmp(i, shot(ts[i]));
  for (let k = 0; k < 200; k++) { const i = (k * 7919) % ts.length; cmp(i, shot(ts[i])); }
  GardenCatMotion[key] = orig;
  return { owners: owners.size, samples: ts.length, worst };
}

const rewindSrc = 'var rewind=' + rewind.toString() + ';';

(async () => {
  const server = await f.server(), browser = await f.browser();
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const test = await f.fresh(browser, L6_SAVE);
      await test.page.emulateMedia({ reducedMotion });
      await f.start(test, server.url + '?level=6&l6cutscene=0&holo=0&mute=1');
      await test.page.waitForFunction(() => window.SnowChapter?.debug().kittens.filter(k => k.model).length === 4);
      const r = await test.page.evaluate(l6Tap, reducedMotion === 'reduce');
      console.log('l6 gameplay', reducedMotion, JSON.stringify(r));
      if (reducedMotion === 'no-preference') {
        assert.equal(r.out.length, 4, 'each L6 cat played a lantern cue');
        for (const c of r.out) {
          assert(c.tapFrameHeadDeg < 4, c.id + ' tap during ' + c.cue + ' retracts smoothly, got ' + c.tapFrameHeadDeg + ' deg');
          assert(c.after.includes('(cut)'), c.id + ' keeps the interrupted cue as a retracting record');
        }
      } else {
        for (const c of r.fin) assert(c.curl > .95 && c.blink > .9 && !c.act.includes('A6'), c.id + ' sleeps with shut eyes under reduced motion, blink ' + c.blink);
      }
      assert.deepEqual(test.errors, []);
      await test.context.close();

      const film = await f.fresh(browser, L6_SAVE);
      await film.page.emulateMedia({ reducedMotion });
      await film.page.goto(server.url + '?cutscene=l6&mute=1');
      await film.page.waitForFunction(() => window.__l6Cutscene?.probe()?.kittens.filter(k => k.model).length === 4);
      const lids = await film.page.evaluate(l6FilmEnd);
      const rw = await film.page.evaluate(rewindSrc + ";rewind('l6', 14, 49)");
      console.log('l6 film', reducedMotion, JSON.stringify({ lids, rw }));
      assert.equal(Object.keys(lids).length, 4);
      if (reducedMotion === 'reduce') for (const [id, v] of Object.entries(lids)) assert(v.blink > .9 && !v.act.includes('A6'), id + ' film nap keeps shut eyes under reduced motion, blink ' + v.blink);
      assert(rw.owners === 4 && rw.worst < 1e-9, 'l6 film rewinds exactly, worst ' + rw.worst);
      assert.deepEqual(film.errors, []);
      await film.context.close();
    }

    // L7 gameplay: force the assist handover while an idle cue is playing.
    const l7 = await f.fresh(browser, L7_SAVE);
    let patched = 0;
    await l7.page.route(/l7-chapter.*\.js/, async route => {
      const res = await route.fetch(); let body = await res.text();
      const a = 'rope.target ? (rope.target.x < rope.ax ? 0 : 1) : -1';
      if (body.includes(a)) { patched++; body = body.replace(a, '(window.__help===undefined?(' + a + '):window.__help)'); }
      await route.fulfill({ response: res, body });
    });
    await f.start(l7, server.url + '?level=7&l7cutscene=0&holo=0&mute=1');
    await l7.page.waitForFunction(() => window.SpringChapter?.debug().blender === 2);
    assert.equal(patched, 1, 'L7 assist override installed');
    const r7 = await l7.page.evaluate(async () => {
      const orig = GardenCatMotion.step, rec = {};
      GardenCatMotion.step = function (o, ...a) {
        const v = orig.call(this, o, ...a); if (!/^spring-/.test(o.root.name)) return v;
        (rec[o.root.name] ||= []).push({ t: a[3], q: o.catPose.seatHead.quaternion.clone(),
          act: (o.catAction || []).map(c => c.kind + (c.cut !== undefined ? '(cut)' : '')).join('+') });
        return v;
      };
      const w = ms => new Promise(r => setTimeout(r, ms)), now = () => rec['spring-orange']?.at(-1).t || 0;
      while (now() < 1.75) await w(10); window.__help = 0;
      while (now() < 2.45) await w(10); window.__help = -1;
      while (now() < 6.5) await w(10);
      GardenCatMotion.step = orig;
      const a = rec['spring-orange']; let max = 0, retracted = false;
      for (let i = 1; i < a.length; i++) {
        max = Math.max(max, 2 * Math.acos(Math.min(1, Math.abs(a[i].q.dot(a[i - 1].q)))) * 180 / Math.PI);
        if (a[i].act.includes('(cut)')) retracted = true;
      }
      return { n: a.length, maxHeadStepDeg: +max.toFixed(2), retracted };
    });
    console.log('l7 gameplay', JSON.stringify(r7));
    assert(r7.retracted, 'L7 handover retracts the idle cue');
    assert(r7.maxHeadStepDeg < 8, 'L7 handover does not snap the head, got ' + r7.maxHeadStepDeg);
    assert.deepEqual(l7.errors, []);
    await l7.context.close();

    const l7f = await f.fresh(browser, L7_SAVE);
    await l7f.page.goto(server.url + '?cutscene=l7&mute=1');
    await l7f.page.waitForFunction(() => window.__l7Cutscene?.staged() && SpringChapter.debug().blender === 2);
    const rw7 = await l7f.page.evaluate(rewindSrc + ";rewind('l7', 2, 29)");
    console.log('l7 film', JSON.stringify(rw7));
    assert(rw7.owners === 2 && rw7.worst < 1e-9, 'l7 film rewinds exactly, worst ' + rw7.worst);
    await l7f.context.close();
    console.log('cat-chapter-cues-browser: PASS');
  } finally { await browser.close(); await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
