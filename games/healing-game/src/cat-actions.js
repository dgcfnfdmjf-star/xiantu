/* Seated gestures. The film sampler has no clock or actor state. Only L2
 * events reserve the shared action slot, never a render or a seek. */
(function (window) {
  'use strict';
  var P = window.GardenCatPose, pulse = P.pulse;
  var RETRACT = .12;
  var lengths = { A1: 1.4, A2: 2.1, A3: 3.2, A4: 2, A5: 1, A6: 4, A7: .6 };
  var preferences = {
    orange: ['A2', 'A4', 'A6'],
    calico: ['A3', 'A1', 'sniff'],
    black: ['A1', 'A5', 'nose-boop'],
    tabby: ['pounce', 'A7', 'ball-tap']
  };
  function weight(coat, kind) {
    return preferences[coat] && preferences[coat].indexOf(kind) >= 0 ? 2 : 1;
  }
  function noise(slot, phase) {
    var v = Math.sin(slot * 46.37 + phase * 17.61) * 43758.5453;
    return v - Math.floor(v);
  }
  // Choose once on reaching the toy. Either alternate continuously (LRLR)
  // or swap the lead paw between pairs (LRRL). Both keep the same contacts.
  function alternateTaps(k, t) {
    var w = weight(k.kind.id, 'ball-tap');
    return noise(Math.floor(t*60), k.phase) * (w + 1) < w;
  }

  // Angles are radians. Positive pitch looks down, negative X is the left
  // forepaw. The fixed channel set also makes interrupted poses easy to fade.
  function evalAction(kind, startTime, duration, side, seed, now, opts) {
    var g = { yaw:0, pitch:0, roll:0, earL:0, earR:0, left:0, right:0,
      lid:0, stretch:0, breath:0, tailTip:0, coil:0, groom:0 };
    var t = now - startTime, u = t / duration, reduced = opts && opts.reduced;
    if (t < 0 || t >= duration || duration <= 0 || (reduced && kind === 'A7')) return g;
    var sign = side < 0 ? -1 : 1, near = sign < 0 ? 'earL' : 'earR';
    var hold, beat, paw;
    switch (kind) {
      case 'A1': // Hear it with one ear before following with the face.
        g[near] = -sign * .39 * pulse(u, 0, .09, .41, .77);
        hold = pulse(u, .10, .35, .72, 1);
        g.yaw = sign * .31 * hold;
        g.roll = -sign * .18 * pulse(u, .18, .42, .71, .96);
        g.pitch = -.08 * hold;
        g.lid = .94 * pulse(u, .49, .64, .69, .88);
        break;
      case 'A2': // Both pads stay down as the sternum sinks between them.
        g.stretch = pulse(u, 0, .36, .61, 1);
        g.pitch = .22 * pulse(u, .03, .34, .50, .85);
        g.lid = .99 * pulse(u, .09, .32, .67, .92);
        g.tailTip = .72 * pulse(u, .20, .53, .72, 1);
        break;
      case 'A3': // Let the haunch settle before the paw comes up.
        hold = pulse(u, .16, .32, .76, .92);
        beat = pulse(u, .29, .39, .42, .54) + pulse(u, .55, .66, .69, .81);
        g[sign < 0 ? 'left' : 'right'] = 1.26 * hold + .12 * beat;
        g.groom = beat;
        g.coil = .48 * hold + .24 * beat;
        g.yaw = sign * .23 * hold;
        g.roll = -sign * .14 * hold;
        g.pitch = .14 * hold + .27 * beat;
        g.lid = .46 * hold + .5 * beat;
        break;
      case 'A4': // Four separate beats, including a double-support interval.
        beat = (u - .06) / .22;
        if (beat >= 0 && beat < 4) {
          paw = (Math.floor(beat) % 2 ? -sign : sign);
          var lift = pulse(beat % 1, 0, .36, .48, .90);
          g[paw < 0 ? 'left' : 'right'] = .38 * lift;
          g.roll = paw * .068 * lift;
          g.coil = .13 * pulse(beat % 1, .45, .80, .86, 1);
        }
        g.lid = .73 * pulse(u, 0, .19, .81, 1);
        break;
      case 'A5':
        hold = pulse(u, 0, .39, .55, .95);
        g.roll = sign * .25 * hold;
        g.yaw = -sign * .16 * hold;
        g.lid = .99 * pulse(u, .08, .45, .56, .91);
        g.tailTip = -sign * .86 * pulse(u, .08, .44, .49, 1);
        break;
      case 'A6':
        hold = pulse(t, 0, 1.55, duration - .64, duration);
        g.breath = 1.16 * Math.sin(1.42*t + seed) * hold;
        g.pitch = .34 * hold;
        g.roll = sign * .092 * hold;
        g.coil = .34 * hold;
        g.lid = .99 * pulse(t, .26, 1.32, duration - .42, duration);
        break;
      case 'A7':
        hold = pulse(u, 0, .19, .66, 1);
        g.yaw = sign * .16 * Math.sin(5*Math.PI*u) * hold;
        g.roll = sign * .066 * Math.sin(5*Math.PI*u - .44) * hold;
        g.earL = g.earR = sign * .28 * Math.sin(5*Math.PI*u - 1.04) * hold;
        break;
    }
    if (reduced) for (var key in g) g[key] *= .3;
    return g;
  }

  var records, current;
  function reset() {
    records = new WeakMap();
    current = null;
  }
  reset();

  function reduced() {
    return window.GardenCatMotion.strength < 1;
  }
  function busy(t) {
    return current && !current.owner.dead && t < current.end;
  }
  function begin(k, kind, t, duration, side, seed) {
    var a = { owner:k, kind:kind, startTime:t, duration:duration, side:side, seed:seed,
      end:t + duration, nextAt:t + 8 + 6*noise(seed, 21) };
    // Reserve the wake-up too. Another cat can reach chooseNext on the
    // same tick, before the sleeping actor gets its turn.
    if (kind === 'A6') a.end += lengths.A2;
    current = a;
    records.set(k, a);
    return a;
  }

  // Select among actions which fit this particular window. External cues
  // request one kind and still respect all the ambient scheduling limits.
  function schedule(k, t, requested, side) {
    var hide = k.state === 'hide' && k.arrived, room = k.timer, last = records.get(k);
    if (busy(t) || k.dead || (!hide && k.state !== 'idle') || (last && t < last.nextAt)) return;
    var seed = noise(Math.floor(t*60), (k.phase || 0) + 3), choices = [], count = 0;
    for (var kind in lengths) {
      // The groom's first lift is already past the .49s sit transition.
      // Kneading starts sooner, so leave room for the last Walk paw to land.
      var delay = kind === 'A4' && k.catStand > 0 ? .49 : 0;
      if ((requested && requested !== kind) || (last && last.kind === kind) || room < lengths[kind] + delay) continue;
      if ((!hide && (kind === 'A3' || kind === 'A6')) || (kind === 'A7' && reduced())) continue;
      count += weight(k.kind.id, kind);
      choices.push({ kind:kind, delay:delay, limit:count });
    }
    var draw = noise(seed, 7) * count;
    for (var i = 0; i < choices.length; i++) {
      if (draw >= choices[i].limit) continue;
      kind = choices[i].kind;
      var duration = lengths[kind];
      if (kind === 'A1') duration += Math.min(.8, room - duration) * noise(seed, 11);
      if (kind === 'A6') duration = room;
      return begin(k, kind, t + choices[i].delay, duration, side || (noise(seed, 5) < .5 ? -1 : 1), seed);
    }
  }

  function wake(k, t) {
    var a = records.get(k);
    if (!a || a !== current || a.kind !== 'A6' || a.cut !== undefined) return;
    return begin(k, 'A2', t, lengths.A2, a.side, a.seed);
  }
  function interrupt(k, t) {
    if (!busy(t) || current.owner !== k || current.cut !== undefined) return;
    current.cut = t;
    current.end = t < current.startTime ? Math.min(current.startTime, t + RETRACT) : t + RETRACT;
  }

  // A deliberate pet takes priority over the ambient cooldown. Wait for
  // the outgoing paw to land, even when petting a different cat mid-beat.
  function pet(cat, t, first) {
    var last = records.get(cat);
    var kind = first ? 'A2' : last && last.kind === 'A4' ? 'A5' : 'A4';
    if (busy(t)) interrupt(current.owner, t);
    var start = busy(t) ? current.end : t;
    var a = begin(cat, kind, start, lengths[kind], last ? -last.side : 1, 1.7);
    // Rapid taps may replace a gesture that is still waiting to start.
    // Retain just the retracting pose, never a chain of previous pets.
    if (last && t < last.end) {
      a.previous = t < last.startTime ? last.previous : last;
      if (a.previous) delete a.previous.previous;
    }
    return a;
  }

  function cue(kind, t, x, z) {
    var kt = window.__kittens;
    if (!kt || kt.state().level !== 2 || busy(t) || (window.__l2Cutscene && window.__l2Cutscene.staged())) return;
    var cats = kt.list.filter(function (k) {
      return !k.dead && !k.moving && k.fade >= .3 && (k.state === 'idle' || k.state === 'hide' && k.arrived);
    });
    function distance(k) { return Math.hypot(k.x-x, k.z-z); }
    if (x !== undefined) cats.sort(function (a,b) { return distance(a)-distance(b); });
    for (var i = 0; i < cats.length; i++) {
      var k = cats[i], side = x === undefined ? 0 : Math.sign((x-k.x)*Math.cos(k.yaw) - (z-k.z)*Math.sin(k.yaw));
      if (schedule(k, t, kind, side)) return;
    }
  }

  function sample(k, t) {
    var a = records.get(k);
    if (a && t < a.startTime) a = a.previous;
    if (!a || t < a.startTime || t >= a.end) return;
    var cut = a.cut !== undefined && t >= a.cut;
    var g = evalAction(a.kind, a.startTime, a.duration, a.side, a.seed, cut ? a.cut : t);
    if (cut) {
      var fade = 1 - P.smooth(a.cut, a.end, t);
      for (var key in g) g[key] *= fade;
    }
    return g;
  }

  // Both pose paths already apply motion strength to every channel except
  // eyelids. Scale those here so reduced motion is applied exactly once.
  function overlay(k, t, g) {
    var a = sample(k, t);
    if (!a) return g;
    g.lid = Math.max(g.lid || 0, a.lid * window.GardenCatMotion.strength);
    if (!g.left && !g.right) { g.left = a.left; g.right = a.right; }
    g.stretch = a.stretch; g.groom = a.groom;
    g.coil = (g.coil || 0) + a.coil;
    g.pitch = (g.pitch || 0) + a.pitch;
    g.yaw = (g.yaw || 0) + a.yaw;
    g.roll = (g.roll || 0) + a.roll;
    g.earL = a.earL; g.earR = a.earR;
    g.breath = a.breath; g.tailTip = a.tailTip;
    return g;
  }

  // The original +X-facing resident remains visible during a slow or failed
  // orange GLB load. gameplay.js restores these transforms before every pose.
  function poseResidentFallback(cat, t) {
    var g = sample(cat, t);
    if (!g) return;
    var strength = window.GardenCatMotion.strength;
    cat.body.scale.x += .17 * g.stretch * strength;
    cat.head.position.y -= (.09*g.stretch + .06*g.coil) * strength;
    cat.head.rotation.x += g.roll * strength;
    cat.head.rotation.z -= g.pitch * strength;
    cat.tail.rotation.z -= .32 * g.tailTip * strength;
    for (var i = 0; i < cat.eyes.length; i++) cat.eyes[i].scale.y *= 1 - .91*g.lid*strength;
  }

  window.GardenCatActions = {
    evalAction:evalAction, weight:weight, alternateTaps:alternateTaps,
    schedule:schedule, wake:wake, pet:pet, cue:cue,
    interrupt:interrupt, sample:sample, overlay:overlay, reset:reset, poseResidentFallback:poseResidentFallback,
    actionOf:function (k) { return records.get(k); }
  };
})(window);
