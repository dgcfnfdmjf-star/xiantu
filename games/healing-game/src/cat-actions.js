/* Cat gestures. The film sampler has no clock or actor state. Only L2
 * events reserve the shared action slot, never a render or a seek. */
(function (window) {
  'use strict';
  var P = window.GardenCatPose, pulse = P.pulse;
  var RETRACT = .12;
  var lengths = { A1: 1.4, A2: 2.1, A3: 3.2, A4: 2, A5: 1, A6: 4, A7: .6 };
  var standing = { B1: 1.25, B2: 1.1, B3: 1.5, B4: 2.1, B5: 1.5, B6: 1 };
  var preferences = {
    orange: ['A2', 'A4', 'A6'],
    calico: ['A3', 'A1', 'sniff'],
    black: ['A1', 'A5', 'nose-boop', 'B1'],
    tabby: ['pounce', 'A7', 'ball-tap', 'B2']
  };
  var names = { B3:'pounce', B4:'sniff', B5:'nose-boop' };
  function weight(coat, kind) {
    return preferences[coat] && preferences[coat].indexOf(names[kind] || kind) >= 0 ? 2 : 1;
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

  function vigorous(kind) { return kind === 'A7' || kind === 'B2' || kind === 'B3'; }
  function shake(u, delay, sign) {
    var v = u - delay;
    return sign * Math.sin(8*Math.PI*v) * pulse(v, 0, .12, .51, .74);
  }

  // Angles are radians. Positive pitch looks down, negative X is the left
  // forepaw. The fixed channel set also makes interrupted poses easy to fade.
  function evalAction(kind, startTime, duration, side, seed, now, opts) {
    var g = { yaw:0, pitch:0, roll:0, earL:0, earR:0, left:0, right:0,
      lid:0, stretch:0, breath:0, tailTip:0, coil:0, groom:0, fold:0,
      neck:0, chest:0, spine:0, pelvis:0, stance:0, wiggle:0, air:0,
      reachForward:0, sniff:0, bat:0, rustle:0, boop:0, trot:0 };
    var t = now - startTime, u = t / duration, reduced = opts && opts.reduced;
    if (t < 0 || t >= duration || duration <= 0 || (reduced && vigorous(kind))) return g;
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
      case 'B1': // Turn the near pinna first. A sharp landing pins both back.
        g[near] = -sign * (.47*pulse(u, 0, .08, .25, .53) + .16*pulse(u, .68, .73, .74, .86));
        g.yaw = sign * .21*pulse(u, .10, .32, .62, 1);
        if (!opts || opts.startled !== false) {
          hold = pulse(u, .19, .31, .46, .78);
          g.earL += .62*hold; g.earR -= .62*hold;
          g.fold = .72*hold;
        }
        break;
      case 'B2': // A travelling wave, with the tail finishing after the hips.
        g.stance = pulse(u, 0, .18, .81, 1);
        g.roll = .24*shake(u, 0, sign);
        g.yaw = .14*shake(u, .018, sign);
        g.neck = .17*shake(u, .04, sign);
        g.chest = .13*shake(u, .08, sign);
        g.spine = .12*shake(u, .12, sign);
        g.pelvis = .10*shake(u, .17, sign);
        g.tailTip = .82*shake(u, .25, sign);
        g.earL = g.earR = .21*shake(u, .06, sign);
        g.lid = .88*pulse(u, 0, .12, .52, .77);
        break;
      case 'B3': // Launch only after the crouch. Land before folding into Seat.
        g.stance = pulse(u, 0, .24, .79, 1);
        g.coil = pulse(u, .2, .36, .51, .58) + .54*pulse(u, .69, .74, .75, .84);
        g.wiggle = sign * Math.sin(16*Math.PI*u + seed)*pulse(u, .26, .33, .47, .54);
        var v = Math.max(0, Math.min(1, (u - .55)/.18));
        g.air = .36*v*(1-v);
        g.reachForward = pulse(u, .52, .65, .73, .88);
        g.pitch = .19*g.coil - .14*g.reachForward;
        break;
      case 'B4':
        g.stance = pulse(u, 0, .19, .81, 1);
        g.sniff = pulse(u, .17, .35, .47, .64);
        g.pitch = .58*g.sniff + .08*Math.sin(31*u)*g.sniff;
        g.bat = pulse(u, .51, .65, .68, .80);
        g.rustle = .10*sign*Math.sin((u-.62)*39)*pulse(u, .62, .66, .70, .92);
        g[sign < 0 ? 'left' : 'right'] = .89*g.bat;
        g.roll = -.09*sign*g.bat;
        break;
      case 'B5':
        g.stance = pulse(u, 0, .22, .78, 1);
        g.boop = pulse(u, .21, .46, .61, .81);
        g.lid = .89*pulse(u, .42, .54, .62, .75);
        g.reachForward = .65*g.boop;
        break;
      case 'B6':
        g.trot = pulse(u, 0, .18, .82, 1);
        break;
    }
    if (reduced) for (var key in g) g[key] *= .3;
    return g;
  }

  var records, current, pairs, brushed;
  function releaseBush() {
    if (brushed) brushed.target.bush.rotation.z = 0;
    brushed = null;
  }
  function reset() {
    releaseBush();
    records = new WeakMap();
    pairs = new WeakMap();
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
  function schedule(k, t, requested, side, options) {
    if (standing[requested]) return scheduleStanding(k, t, requested, side, options);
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

  function ready(k, t, kind) {
    var last = records.get(k);
    return !k.dead && (!last || (last.kind !== kind && t >= last.nextAt));
  }
  function bearing(k, p) {
    var a = Math.atan2(p.x-k.x, p.z-k.z) - k.yaw;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }
  function scale(k) { return k.size * (k.catWalkScale || 1); }
  function nose(k) {
    return k.catModel ? (k.kind.id === 'black' ? .56726 : .56134) : .327;
  }
  function blossom(k) {
    var petals = window.__kittens.blossoms, sc = scale(k), best, score = Infinity;
    for (var i = 0; i < petals.length; i++) {
      var p = petals[i], d = Math.hypot(p.x-k.x, p.z-k.z)/sc;
      if (d < nose(k)-.15 || d > nose(k)+.10 || p.y/sc > .41) continue;
      var angle = bearing(k,p), cost = Math.abs(angle) + Math.abs(d-nose(k));
      if (Math.abs(angle) > .72 || cost >= score) continue;
      score = cost;
      best = { angle:angle, z:d, y:p.y/sc, bush:p.bush };
    }
    return best;
  }
  // Keep the original roots, heading, timers and collision radii. Two idle
  // actors can meet within neck reach by rising and leaning to one point.
  function pair(k, t, partner) {
    var cats = window.__kittens.list, seen = pairs.get(k), best, score = Infinity;
    for (var i = 0; i < cats.length; i++) {
      var p = cats[i];
      if (p === k || (partner && partner !== p) || p.state !== 'idle' || p.moving ||
          p.fade < 1 || p.timer < standing.B5 || !ready(p,t,'B5') || (seen && t < seen.get(p))) continue;
      var d = Math.hypot(p.x-k.x,p.z-k.z), a = scale(k), b = scale(p);
      var gap = d - nose(k)*a - nose(p)*b;
      // The black coat will lean farther to greet a neighbour. Double
      // the eligible distance window whether it initiates or responds.
      var preference = Math.max(weight(k.kind.id,'B5'), weight(p.kind.id,'B5'));
      if (gap < -.02 || gap > .10*preference-.02) continue;
      var left = bearing(k,p), right = bearing(p,k);
      var cost = Math.max(Math.abs(left),Math.abs(right));
      if (cost > .70 || cost / weight(p.kind.id,'B5') >= score) continue;
      score = cost / weight(p.kind.id,'B5');
      var h = ((k.catModel ? .498 : .412)*a + (p.catModel ? .498 : .412)*b)/2;
      best = { cat:p, first:{ angle:left, z:nose(k)+gap/(2*a), y:h/a },
        second:{ angle:right, z:nose(p)+gap/(2*b), y:h/b } };
    }
    return best;
  }
  function remember(k, other, t) {
    var times = pairs.get(k);
    if (!times) pairs.set(k, times = new WeakMap());
    times.set(other, t+20);
  }
  function scheduleStanding(k, t, kind, side, options) {
    if (busy(t) || !ready(k,t,kind) || (vigorous(kind) && reduced())) return;
    var seed = noise(Math.floor(t*60), (k.phase || 0) + 3);
    var duration = standing[kind], target, match;
    if (kind === 'B1' || kind === 'B2' || kind === 'B6') {
      if (!(k.catStand > .5) || !(k.state === 'idle' || k.state === 'roam' || k.state === 'hide')) return;
    } else {
      if (k.timer < duration || (k.state !== 'idle' && !(kind === 'B4' && k.state === 'hide' && k.arrived))) return;
      if (kind === 'B4') {
        target = blossom(k);
        if (!target) return;
        side = Math.sign(target.angle);
      }
      if (kind === 'B5') {
        if (k.moving || k.fade < 1) return;
        match = pair(k,t,options && options.partner);
        if (!match) return;
        target = match.first;
      }
    }
    var a = begin(k,kind,t,duration,side || (seed < .5 ? -1 : 1),seed);
    if (kind === 'B1') a.startled = !options || options.startled !== false;
    if (target) a.target = target;
    if (match) {
      a.partner = match.cat; a.otherTarget = match.second;
      records.set(a.partner, a);
      remember(k,a.partner,t); remember(a.partner,k,t);
    }
    return a;
  }
  // Only at the existing decision/arrival edges, never in the pose loop.
  function interact(k, t) {
    if (busy(t) || k.fade < 1) return;
    var a = scheduleStanding(k,t,'B5');
    if (a) return a;
    if (noise(Math.floor(t*60),k.phase+32) < .5*weight(k.kind.id,'B4')) return scheduleStanding(k,t,'B4');
  }
  function idleHopShare(k, t, side) {
    if (noise(Math.floor(t*60),k.phase+33) < .36*weight(k.kind.id,'B3')) {
      var a = scheduleStanding(k,t,'B3',side);
      if (a) return a;
    }
    return interact(k,t) || schedule(k,t,null,side);
  }

  function wake(k, t) {
    var a = records.get(k);
    if (!a || a !== current || a.kind !== 'A6' || a.cut !== undefined) return;
    return begin(k, 'A2', t, lengths.A2, a.side, a.seed);
  }
  function interrupt(k, t) {
    if (!busy(t) || (current.owner !== k && current.partner !== k) || current.cut !== undefined) return;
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

  function cue(kind, t, x, z, startled) {
    var kt = window.__kittens;
    if (!kt || kt.state().level !== 2 || busy(t) || (window.__l2Cutscene && window.__l2Cutscene.staged())) return;
    var cats = kt.list.filter(function (k) {
      return !k.dead && k.fade >= .3 && (k.state === 'idle' || k.state === 'hide' ||
        k.state === 'roam' && k.catStand > .5);
    });
    function distance(k) { return Math.hypot(k.x-x, k.z-z); }
    var upright = kind === 'A7' || kind === 'B2' ? 'B2' : 'B1';
    function priority(k) {
      var d = x === undefined ? 1 : distance(k);
      return k.catStand > .5 ? d/weight(k.kind.id,upright) : 100+d;
    }
    cats.sort(function (a,b) { return priority(a)-priority(b); });
    for (var i = 0; i < cats.length; i++) {
      var k = cats[i], side = x === undefined ? 0 : Math.sign((x-k.x)*Math.cos(k.yaw) - (z-k.z)*Math.sin(k.yaw));
      if (k.catStand > .5) {
        if (scheduleStanding(k,t,upright,side,{startled:!!startled})) return;
      } else if (!k.moving && !standing[kind] && schedule(k, t, kind, side)) return;
    }
  }

  // Film records are immutable inputs. Sampling a timeline never takes a
  // gameplay reservation, advances a cursor, or changes the actor's clock.
  function activeAt(a, t) {
    if (!a) return;
    if (Array.isArray(a)) {
      for (var i = 0; i < a.length; i++) {
        var cue = activeAt(a[i], t);
        if (cue) return cue;
      }
      return;
    }
    var duration = a.duration === undefined ? lengths[a.kind] || standing[a.kind] : a.duration;
    if (t >= a.startTime && t < a.startTime + duration && (a.end === undefined || t < a.end)) return a;
  }
  function evaluate(a, t, opts) {
    var duration = a.duration || lengths[a.kind] || standing[a.kind];
    var cut = a.cut !== undefined && t >= a.cut;
    var g = evalAction(a.kind, a.startTime, duration, a.side, a.seed || 0, cut ? a.cut : t,
      {startled:a.startled, reduced:opts && opts.reduced});
    if (cut) {
      var fade = 1 - P.smooth(a.cut, a.end, t);
      for (var key in g) g[key] *= fade;
    }
    return g;
  }

  function sampleAt(action, t, opts) {
    var a = activeAt(action,t);
    return a && evaluate(a,t,opts);
  }

  function sample(k, t) {
    var a = k.catAction || records.get(k);
    if (a && t < a.startTime) a = a.previous;
    a = activeAt(a,t);
    if (!a || (reduced() && vigorous(a.kind))) return;
    var g = evaluate(a,t);
    if (a.target) g.target = k === a.partner ? a.otherTarget : a.target;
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
    if (a.stance || a.trot || a.fold || a.neck) g.standing = a;
    g.fold = a.fold;
    g.wiggle = (g.wiggle || 0) + a.wiggle;
    g.trot = Math.max(g.trot || 0, a.trot);
    if (a.target) {
      g.yaw *= 1-a.stance;
      g.pitch -= (k.catLookPitch || 0)*a.stance;
    }
    return g;
  }

  // Only the display root turns or springs. No writes to x/z, steering,
  // navigation, walk distance, hit radii or the ordinary jump integrator.
  function poseActor(k, t) {
    var a = records.get(k);
    if (!a || !(a.target || a.kind === 'B3')) return;
    if (brushed === a) releaseBush();
    if (t >= a.end) return;
    var g = sample(k,t);
    if (!g) return;
    if (g.rustle) {
      brushed = a;
      a.target.bush.rotation.z = g.rustle*window.GardenCatMotion.strength;
    }
    if (g.air) k.root.position.y += g.air;
    if (g.target) k.root.rotation.y += g.stance*g.target.angle*window.GardenCatMotion.strength;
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
    evalAction:evalAction, sampleAt:sampleAt, weight:weight, alternateTaps:alternateTaps,
    interact:interact, idleHopShare:idleHopShare, poseActor:poseActor,
    schedule:schedule, wake:wake, pet:pet, cue:cue,
    interrupt:interrupt, sample:sample, overlay:overlay, reset:reset, poseResidentFallback:poseResidentFallback,
    actionOf:function (k) { return records.get(k); }
  };
})(window);
