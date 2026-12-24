import { createScene } from './scene.js';

// This module is imported only after the north panorama has settled. A slow
// import never owns the player or the clock. The next world frame mounts it.
export async function prepareNorth() {
  await loadMapThree();
  return mount;
}

function mount(canvas, layout, onLoss) {
  const layer = document.createElement('canvas');
  layer.id = 'northHD2D';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const scene = createScene(window.THREE, layer, layout, FLAT_WORLD, EXPLORATION_CELL_V2900);
  const position = canvas.style.position;
  canvas.style.position = 'relative';
  canvas.before(layer);
  // Place the existing interaction text below the projected feet and above
  // the quest bar. A long spring description otherwise covers the character.
  const hints = document.createElement('style');
  hints.textContent = `
    html.xiantu-mobile-dedicated #northHD2D ~ #worldInteract {
      bottom:auto!important; left:50%!important; min-width:0!important; max-width:none!important;
      padding:4px 8px!important; line-height:1.32!important;
    }
    @media (orientation:landscape) {
      html.xiantu-mobile-dedicated #northHD2D ~ #worldInteract {
        top:70%!important; width:clamp(180px,calc(100% - 470px),350px)!important;
      }
    }
    @media (orientation:landscape) and (max-height:450px) {
      html.xiantu-mobile-dedicated #northHD2D ~ #worldInteract {top:64%!important}
    }
    @media (orientation:portrait) {
      html.xiantu-mobile-dedicated #northHD2D ~ #worldInteract {
        top:67%!important; width:min(88%,360px)!important;
      }
      #northHD2D ~ .world-location-card:has(~ #worldInteract.show) {visibility:hidden}
    }`;
  document.head.appendChild(hints);
  layer.addEventListener('webglcontextlost', onLoss);
  const { project } = scene;
  const hits = [];
  const covered = new Set();
  let w = 0,
    h = 0;
  function dispose() {
    layer.removeEventListener('webglcontextlost', onLoss);
    hints.remove();
    layer.remove();
    canvas.style.position = position;
    window.HD2DActors.release('north');
    scene.dispose();
  }
  function pick(u, v) {
    const x = u * w,
      y = v * h;
    const hit = hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const point = hit || scene.pick(x, y);
    if (!point) return null;
    const poi = FLAT_WORLD.pois.find((p) => p.id === point.id) || null;
    return poi ? { x: poi.x, y: poi.y, poi } : { x: point.x, y: point.y, poi: null };
  }
  function onScreen(q, pad = 0) {
    return q && q.depth < 37 && q.x >= -pad && q.x < w + pad && q.y >= -pad && q.y < h + pad;
  }
  function path(ctx, t) {
    const route = worldRouteDisplayV2881();
    if (route) {
      const points = [];
      for (let i = route.index; i < route.points.length; i++) {
        const p = project(route.points[i]);
        if (!p) break;
        points.push(p);
      }
      if (points.length)
        drawWorldRouteV2881(
          ctx,
          { start: project(route.start), points, index: 0, end: points.at(-1) },
          null,
          t
        );
    }
    const fx = FLAT_WORLD.tapTargetFx,
      target = FLAT_WORLD.target;
    if (!fx) return;
    if (!target || Math.hypot(target.x - fx.x, target.y - fx.y) > 4) {
      FLAT_WORLD.tapTargetFx = null;
      return;
    }
    const q = project(fx);
    if (!onScreen(q, 40)) return;
    const r = (15 + (mapAliveCalmV2893() ? 0 : 3 * Math.sin(t * 0.01))) * q.scale;
    ctx.strokeStyle = '#ffe1a2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, r, r * 0.61, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  function drawActors(actors) {
    const playerPos = FLAT_WORLD.player;
    const items = [playerPos];
    for (const o of FLAT_WORLD.pois) {
      if (!layout.rooms[o.id] && (o.action !== 'explore_v2828' || exploredPointV2828(o.x, o.y)))
        items.push(o);
    }
    for (const m of FLAT_WORLD.monsters)
      if (m.alive && !m.inCombat && exploredPointV2828(m.x, m.y)) items.push(m);
    items.sort((a, b) => a.y - b.y);
    for (const o of items) {
      const q = project(o);
      if (!onScreen(q, 210)) continue;
      const kind = o === playerPos ? 'hero' : o.enemy ? 'monster' : o.action === 'explore_v2828' ? 'pickup' : 'npc';
      const { box } = actors.actor(kind, o, q);
      if (box && (kind === 'npc' || kind === 'pickup')) hits.unshift({ id: o.id, ...box });
    }
  }
  function landmarks(changed) {
    if (changed) covered.clear();
    const p = FLAT_WORLD.player;
    const labels = [];
    const doors = [];
    for (const o of FLAT_WORLD.pois) {
      const door = wildSceneDoorV286898(o);
      if (!door) continue;
      const distance = Math.hypot(door.x - p.x, door.y - p.y);
      if (distance > 390) continue; // More distant models still accept direct mesh taps.
      const q = project(door);
      if (!onScreen(q, 16)) continue;
      // A rear doorway and its screen-space touch area must never float
      // over a nearer facade, e.g. the inner arena behind the portal.
      if (changed && distance > o.r + 62 && scene.occluded(door, 0.12, o.id)) covered.add(o.id);
      if (covered.has(o.id)) continue;
      const near = o === FLAT_WORLD.nearby;
      doors.push({ o, q, distance, near });
    }
    doors.sort((a, b) => Number(b.near) - Number(a.near) || a.distance - b.distance);
    for (const { o, q, distance, near } of doors) {
      hits.push({ x: q.x - 23, y: q.y - 21, w: 46, h: 44, id: o.id });
      if (player.mapBuildingLabelsV211 === false || (!near && distance > (w < 650 ? 225 : 350))) continue;
      const allowed = !o.buildingId || canAccessBuilding(o.buildingId).allowed;
      const text = o.name + (allowed ? '' : ' · 未解锁');
      labels.push({ poi: o, x: q.x, y: q.y + 20, text });
    }
    return labels;
  }
  function snowfall(ctx, time) {
    if (mapAliveCalmV2893() || mapAliveQualityV2893() === 'off' || mapFxPreferenceV2868104() === 'off')
      return;
    const t = time * 0.001,
      count = Math.min(180, Math.round((w * h) / 5600));
    ctx.fillStyle = '#fff';
    for (let i = 1; i <= count; i++) {
      const d = (i % 7) + 1;
      const x = ((i * 241.36 + Math.cos(i + t * 0.7) * d * 4 + t * (9 + d * 2)) % (w + 20)) - 10;
      const y = ((i * 93.47 + t * (19 + d * 6)) % (h + 10)) - 5;
      ctx.globalAlpha = 0.35 + d * 0.07;
      ctx.beginPath();
      ctx.arc(x, y, d * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function draw(ctx, t) {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return false;
    const { changed, frame } = scene.render(
      FLAT_WORLD.player,
      w,
      h,
      window.devicePixelRatio || 1,
      player.explorationV2828?.maps?.north?.seen
    );
    hits.length = 0;
    ctx.save();
    try {
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      path(ctx, t);
      const actors = window.HD2DActors;
      actors.begin(ctx, { region: 'north', w, h, dpr: canvas.width / w, frame, t });
      drawActors(actors);
      const labels = landmarks(changed);
      for (const { poi, ...box } of actors.end({ labels })) hits.unshift({ id: poi.id, ...box });
      snowfall(ctx, t);
    } finally {
      ctx.restore();
    }
    return true;
  }
  return { dispose, draw, pick, project };
}
