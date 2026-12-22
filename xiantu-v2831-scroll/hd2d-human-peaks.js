/* 群宗仙山 · Max. FLAT_WORLD owns movement, exploration, saves and actions.
 * Only immutable layout data and the current view cross the worker boundary. */
window.createPeaksScene = function createPeaksScene(layout, compact) {
  'use strict';
  const { min, max, hypot, floor, PI } = Math;
  const tau = 2 * PI;
  const clamp = (n, a, b) => min(b, max(n, a));
  const mix = (a, b, t) => a + (b - a) * t;
  const labels = [];
  const scale = FLAT_WORLD.width / 80;
  const sites = FLAT_WORLD.pois.filter((p) => layout.rooms[p.id]);
  const byId = layout.rooms;
  const worker = new Worker('./hd2d-peaks-model.js');
  let submittedAt = 0,
    slow = false;
  let width = 0,
    height = 0,
    frame = null,
    next = null,
    atlas = null,
    atlasLayer = null,
    ox = 0,
    oy = 0;
  let pending = false,
    initialized = false,
    failure = null,
    lastMove = 0,
    previousX,
    previousY;

  function dispose() {
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    frame?.image.close();
    next?.image.close();
    atlas?.close();
    atlasLayer?.remove();
    frame = next = atlas = atlasLayer = null;
  }
  // Keep the last displayed image pickable until draw() switches both the view
  // and the input transform to the painted scene in a single frame.
  worker.onerror = (event) => {
    event.preventDefault();
    failure = new Error(event.message || 'Scene worker unavailable');
  };
  worker.onmessage = ({ data }) => {
    pending = false;
    if (data.error) {
      failure = new Error(data.error);
      return;
    }
    // A long moving exposure can stall compositing on software WebGL. Use
    // more of the image margin there, leaving stationary views at full detail.
    if (data.fast && performance.now() - submittedAt > 95) slow = true;
    if (data.atlas) {
      atlas = data.image;
      if (currentRegion === 'human_peaks' && document.getElementById('scrollMapV2831'))
        renderScrollTargetsV2837();
    } else next = data;
  };

  // One outstanding frame at most. While the GPU works, pan the spare margin
  // of the preceding exposure. All actors and taps use its actual camera.
  function request(w, h, t) {
    const { x, y } = FLAT_WORLD.player;
    if (x !== previousX || y !== previousY) lastMove = t;
    previousX = x;
    previousY = y;
    if (pending) return;
    const fast = !!frame && t - lastMove < 155;
    const pan = slow ? min(60, (44 * w) / h) : 13;
    if (fast && hypot(frame.x - x, frame.y - y) < pan && frame.w === w && frame.h === h) return;
    const same = frame && frame.w === w && frame.h === h && frame.x === x && frame.y === y;
    const overhead = same && !frame.fast && !atlas && t - lastMove > 650;
    if (same && !overhead && (!frame.fast || fast)) return;
    const message = { w, h, x, y, fast, slow, seen: explorationV2828().seen, cell: EXPLORATION_CELL_V2900 };
    if (!initialized) {
      message.layout = {
        roads: layout.roads,
        links: layout.links,
        rooms: layout.rooms,
        rocks: layout.rocks,
        width: layout.width,
        height: layout.height,
        spawn: getWorldMapConfig().spawn
      };
      message.pois = FLAT_WORLD.pois.map(({ id, x, y, name, action }) => ({ id, x, y, name, action }));
      message.scale = scale;
      message.compact = compact;
      initialized = true;
    } else if (overhead) {
      Object.assign(message, { atlas: true, w: 1440, h: 1080 });
    }
    submittedAt = performance.now();
    worker.postMessage(message);
    pending = true;
  }

  // Camera has pitch but no yaw. Invert the same perspective projection for
  // ground taps, minimap corners and the visible portion of the route.
  function pointOnGround(u, v) {
    const m = frame.matrix;
    const ny = (1 - 2 * v + (2 * oy) / height) / frame.margin;
    const nx = (2 * u - 1 - (2 * ox) / width) / frame.margin;
    const z = (ny * m[15] - m[13]) / (m[9] - ny * m[11]);
    const x = (nx * (m[11] * z + m[15]) - m[12]) / m[0];
    return { x: (x + 40) * scale, y: (z + 30) * scale };
  }
  function project(p) {
    const m = frame.matrix;
    const x = p.x / scale - 40,
      z = p.y / scale - 30;
    const depth = m[11] * z + m[15];
    const k = frame.margin / (2 * max(0.01, depth));
    return {
      x: width * (0.5 + (m[0] * x + m[12]) * k) + ox,
      y: height * (0.5 - (m[9] * z + m[13]) * k) + oy,
      size: (m[0] * k * width) / scale,
      depth
    };
  }
  function sample(x, y) {
    const { pw, ph, margin } = frame;
    const i = clamp(floor((0.5 + ((x - ox) / width - 0.5) / margin) * pw), 0, pw - 1);
    const j = clamp(floor((0.5 - ((y - oy) / height - 0.5) / margin) * ph), 0, ph - 1);
    return 4 * (j * pw + i);
  }
  function pickWorld(u, v) {
    const x = u * width,
      y = v * height;
    const label = labels.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const point = pointOnGround(u, v);
    const id = frame.pixels[sample(x, y)];
    // Preserve a door-sized target even when another roof projects over the
    // threshold. The center of the visible nameplate always selects its owner.
    const door = sites.find((p) => hypot(p.x - point.x, p.y - point.y) < min(p.r, 34));
    const poi = label?.poi || door || sites[id - 1];
    return { ...point, poi: poi || null };
  }

  function routeOverlay(ctx, t) {
    const route = worldRouteDisplayV2881();
    if (!route) return;
    // Clip behind-camera segments before perspective division. A route may
    // double back into view even when its destination is off screen.
    const back = pointOnGround(0.5, 1.15).y;
    let a = route.start;
    for (let i = route.index; i < route.points.length; i++) {
      const b = route.points[i];
      if (a.y <= back || b.y <= back) {
        const edge = () => ({ x: mix(a.x, b.x, (back - a.y) / (b.y - a.y)), y: back });
        const start = project(a.y > back ? edge() : a),
          end = project(b.y > back ? edge() : b);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.setLineDash([9, 7]);
        if (!mapAliveCalmV2893() && mapAliveQualityV2893() === 'high') ctx.lineDashOffset = (-t * 0.018) % 16;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#30291dbb';
        ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ffe19a';
        ctx.stroke();
        ctx.restore();
      }
      a = b;
    }
    if (route.end.y <= back) {
      const q = project(route.end);
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, 17, 8, 0, 0, tau);
      ctx.strokeStyle = '#fff0af';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function marks(ctx, points, hero) {
    if (!ensureMapLabelStateV211()) return;
    const body = {
      x: hero.x - 27 * hero.size,
      y: hero.y - 76 * hero.size,
      w: 54 * hero.size,
      h: 86 * hero.size
    };
    const mobile = width < 700 || height < 500;
    ctx.font = 'bold ' + (mobile ? 13 : 16) + 'px "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { poi, screen: q } of points) {
      if (!byId[poi.id] || q.depth > 39) continue;
      const near = FLAT_WORLD.nearby === poi;
      const marked = markedExplorationV2829()?.id === poi.id;
      const text = (marked ? '◆ ' : '') + poi.name;
      const w = Math.ceil(ctx.measureText(text).width) + 24,
        h = mobile ? 25 : 30;
      const box = { x: q.x - w / 2, y: q.y + 7, w, h, poi };
      if (labelOverlapV2836(box, body)) {
        box.y = body.y + body.h + 6;
        if (box.y + h > height) continue;
      }
      if (labels.some((b) => labelOverlapV2836(box, b))) continue;
      labels.push(box);
      ctx.fillStyle = near ? '#693920ed' : '#122f2ce6';
      ctx.strokeStyle = near || marked ? '#ffe29b' : '#ddc796cc';
      ctx.lineWidth = 1;
      roundedRectPathV211(ctx, box.x, box.y, w, h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff0c7';
      ctx.fillText(text, q.x, box.y + h * 0.52);
    }
  }

  function paintActors(ctx, t, dt) {
    const hero = FLAT_WORLD.player;
    const items = [hero],
      points = [];
    const view = { minX: 0, minY: 0, maxX: FLAT_WORLD.width, maxY: FLAT_WORLD.height };
    const visible = (q) =>
      q.depth > 1 && q.depth < 44 && q.x >= -95 && q.x <= width + 95 && q.y >= -30 && q.y <= height + 200;
    labels.length = 0;
    for (const poi of FLAT_WORLD.pois) {
      if (poi.action === 'explore_v2828' && !exploredPointV2828(poi.x, poi.y)) continue;
      const screen = project(poi);
      if (!visible(screen)) continue;
      if (byId[poi.id]) points.push({ poi, screen });
      else items.push(poi);
    }
    for (const m of FLAT_WORLD.monsters) {
      if (m.alive && !m.inCombat && exploredPointV2828(m.x, m.y)) items.push(m);
    }
    if (typeof appendWarUnitsV2840 === 'function') appendWarUnitsV2840(items, dt, view);
    routeOverlay(ctx, t);
    items.sort((a, b) => a.y - b.y);
    FLAT_WORLD.deferLabelsV2836 = true;
    try {
      for (const p of items) {
        const q = project(p);
        if (!visible(q)) continue;
        const factor = q.size;
        const depth = (frame.pixels[sample(q.x, q.y - 27 * factor) + 1] * frame.far) / 255;
        ctx.save();
        try {
          ctx.translate(q.x, q.y);
          if (p !== hero && depth < q.depth - 1.9) {
            if (p.enemy && hypot(p.x - hero.x, p.y - hero.y) > 165) continue;
            ctx.globalAlpha *= 0.36;
          }
          ctx.scale(factor, factor);
          ctx.translate(-p.x, -p.y - 17);
          if (p === hero) drawWorldPlayer(ctx, p);
          else if (p.enemy) drawWorldMonster(ctx, p);
          else if (p._warUnitV2840) drawWarUnitV2840(ctx, p);
          else {
            if (p.action === 'war_map_v2840') drawWarPostV2840(ctx, p);
            else drawWorldPoi(ctx, p);
            const span = max(22, 30 * factor);
            labels.push({ x: q.x - span, y: q.y - span * 2, w: 2 * span, h: 2 * span + 12, poi: p });
          }
        } finally {
          ctx.restore();
        }
      }
    } finally {
      FLAT_WORLD.deferLabelsV2836 = false;
    }
    marks(ctx, points, project(hero));
  }

  function draw(ctx, w, h, t, dt) {
    if (failure) throw failure;
    if (next) {
      frame?.image.close();
      frame = next;
      next = null;
    }
    request(w, h, t);
    if (!frame || frame.w !== w || frame.h !== h) return false;
    width = w;
    height = h;
    ox = oy = 0;
    const hero = project(FLAT_WORLD.player);
    if (hero.depth < 10 || hero.depth > 32 || hero.x < -0.1 * w || hero.x > 1.1 * w) return false;
    const anchor = project(frame),
      pad = (frame.margin - 1) * 0.5;
    ox = clamp(anchor.x - hero.x, -w * pad, w * pad);
    oy = clamp(anchor.y - hero.y, -h * pad, h * pad);
    ctx.save();
    try {
      ctx.drawImage(frame.image, ox - w * pad, oy - h * pad, w * frame.margin, h * frame.margin);
      paintActors(ctx, t, dt);
    } finally {
      ctx.restore();
    }
    return true;
  }

  function drawView(ctx, mx, my) {
    ctx.beginPath();
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ]) {
      const p = pointOnGround(u, v);
      ctx.lineTo(mx(p.x), my(p.y));
    }
    ctx.closePath();
    ctx.stroke();
  }
  function decorate(field) {
    if (!atlas) return;
    if (!atlasLayer) {
      atlasLayer = document.createElement('canvas');
      atlasLayer.width = atlas.width;
      atlasLayer.height = atlas.height;
      atlasLayer.setAttribute('aria-hidden', 'true');
      atlasLayer.className = 'peaks-atlas';
      atlasLayer.getContext('2d').drawImage(atlas, 0, 0);
    }
    field.prepend(atlasLayer);
  }
  return {
    draw,
    pickWorld,
    drawView,
    dispose,
    decorate,
    get atlas() {
      return atlas;
    }
  };
};
