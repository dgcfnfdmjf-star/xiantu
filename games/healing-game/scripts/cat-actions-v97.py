"""Cat gestures and their L2 event hooks, after the V9.5 snapshot.
Keep the evaluator with the pose code in the existing cats-runtime chunk."""
replace('/* cat-models.js —', (ROOT / 'src/cat-actions.js').read_text() + '\n/* cat-models.js —')

# A nap and its wake stretch are a single reservation. Pick the next
# destination only once the player has seen the cat wake up.
replace('  function chooseNext(k) {', '''  function chooseNext(k) {
    var actions = window.GardenCatActions;
    var wake = actions && k.state === 'hide' && actions.wake(k, now);
    if (wake) { k.state = 'idle'; k.timer = wake.duration; return; }''')
replace("    if (r < 0.52) { k.state = 'idle'; k.timer = rand(1.5, 4); return; }", """    if (r < 0.52) {
      k.state = 'idle'; k.timer = rand(1.5, 4);
      if (actions) actions.interact(k, now);
      return;
    }""")
replace("if (stepTo(k, 0.55, dt) || k.timer <= 0) { k.state = 'idle'; k.timer = rand(0.8, 2.4); }",
        """if (stepTo(k, 0.55, dt) || k.timer <= 0) {
        k.state = 'idle'; k.timer = rand(0.8, 2.4);
        if (window.GardenCatActions) window.GardenCatActions.interact(k, t);
      }""")
replace("if (u >= 1) { k.y = 0; k.state = 'idle'; k.timer = rand(1, 2.5); }",
        """if (u >= 1) {
        k.y = 0; k.state = 'idle'; k.timer = rand(1, 2.5);
        if (window.GardenCatActions) window.GardenCatActions.interact(k, t);
      }""")
replace('    if (r < 0.66) { startHop(k, null); return; }', '''    if (r < 0.66) {
      // G11: [.52, .58) hops (.06), [.58, .66) pounces or sits. Reuse the same choice
      // and the hop's two draws (heading and distance) for side and time.
      if (r < 0.58 && canHop()) { startHop(k, null); return; }
      var side = rand(-1, 1) < 0 ? -1 : 1;
      k.state = 'idle'; k.timer = rand(1.5, 4);
      if (actions) actions.idleHopShare(k, now, side);
      return;
    }''')
replace('  function startHop(k, from) {', '''  function canHop() {
    return window.GardenCatMotion ? window.GardenCatMotion.strength === 1 :
      !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function startHop(k, from) {
    if (window.GardenCatActions) window.GardenCatActions.interrupt(k, now);''')
replace('          startHop(near, camLocal()); near.y = 0;',
        '          if (canHop()) { startHop(near, camLocal()); near.y = 0; }')
# stepTo also reports arrival at a blocked hiding spot. Retrying every
# frame would restart Walk while the cat is trying to groom or nap.
replace('if (stepTo(k, 0.75, dt)) { faceCamera(k, dt);', '''if (k.arrived || stepTo(k, 0.75, dt)) {
        if (!k.arrived) {
          k.arrived = true; k.moving = false;
          var actions = window.GardenCatActions;
          if (actions && !actions.interact(k, t)) actions.schedule(k, t);
        }
        faceCamera(k, dt);''')

# React only to the landing edge, a new planting, a newly lit lantern or
# a change in weather. The yarn owner already has a directed approach.
replace('    y.age += dt;', '''    if (y.age < .55 && y.age + dt >= .55 && window.GardenCatActions)
      window.GardenCatActions.cue('A1', t, y.position.x, y.position.z, true);
    y.age += dt;''')
replace('    onPlant: function (f, lx, lz, restored) {', '''    lanternLit: function (position) {
      if (!window.GardenCatActions) return;
      H.island.worldToLocal(tmp.copy(position));
      window.GardenCatActions.cue('A1', now, tmp.x, tmp.z);
    },
    onPlant: function (f, lx, lz, restored) {''')
replace('      var sp = f.sp; if (!sp) return;', '''      var sp = f.sp; if (!sp) return;
      if (!restored && window.GardenCatActions) window.GardenCatActions.cue('A1', now, lx, lz);''')
replace('    lanterns.push({ g: g, mats:', '''    if (window.GardenPlay) window.GardenPlay.lanternLit(g.position);
    lanterns.push({ g: g, mats:''')
replace('    W.cur = w;', '''    if (w === 'rain' && W.cur !== w && window.GardenCatActions) window.GardenCatActions.cue('A7', now);
    W.cur = w;''')

# Only the authored bush petals are candidates. Cache their island coordinates
# once, before any film animation. The player's flower list is never consulted.
replace('  function buildBushes() {', '''  var blossoms = [];
  function buildBushes() {''')
replace('      bushSpots.push({ x: at[i][0], z: at[i][1] });', '''      bushSpots.push({ x: at[i][0], z: at[i][1] });
      m.geometry.userData.blossoms.forEach(function (p) {
        var q = new T.Vector3(p.x, p.y, p.z).multiply(m.scale).applyQuaternion(m.quaternion);
        blossoms.push({ x:b.position.x + q.x, y:q.y, z:b.position.z + q.z, bush:b });
      });''')
replace('    list: kittens,', '    list: kittens, blossoms: blossoms,')
replace('      catShade.addCat(k.root, k, H.TOP_Y);',
        '      catShade.addCat(k.root, k, H.TOP_Y, {airY:k.root.position.y-H.TOP_Y});')

# Pointer-down covers drags, which never reach onTap. Reuse both original
# picking routines without activating the tap, invitation or reward path.
replace('    var first = cat.awake <= 0;', '''    var first = cat.awake <= 0;
    if (window.GardenCatActions) window.GardenCatActions.pet(cat, now, first);
    else if (window.__gardenLazy) window.__gardenLazy.ensureCats().then(function (ok) {
      if (ok && cat.root.visible && cat.awake > 0) window.GardenCatActions.pet(cat, now, first);
    });''')
replace('    if (window.GardenCatModels) window.GardenCatModels.poseAmbient(cat, t);',
        '''    if (!cat.catVisual && window.GardenCatActions) window.GardenCatActions.poseResidentFallback(cat, t);
    else if (window.GardenCatModels) window.GardenCatModels.poseAmbient(cat, t);''')
replace('  function tapKitten(k) {', '''  function tapKitten(k) {
    if (window.GardenCatActions) window.GardenCatActions.interrupt(k, now);''')
replace("    if (k.dead || k.state === 'hug') return;", """    if (k.dead || k.state === 'hug') return;
    if (window.GardenCatActions) window.GardenCatActions.interrupt(k, now);""")
replace('    GP.init = function (hooks) { baseInit.apply(GP, arguments); KT.init(hooks); };', '''    GP.interruptCat = function (ray) {
      if (level !== 2 || endingUp || !window.GardenCatActions) return;
      var k = pickFromRay(ray.ray, .8), cat = GP._ambientCat;
      if (!k && cat && cat.root.visible && ray.intersectObjects(cat.root.children.filter(function (o) {
        return o.userData.gp && o.userData.gp.kind === 'cat';
      }), false).length) k = cat;
      if (k) window.GardenCatActions.interrupt(k, now);
    };
    GP.init = function (hooks) { baseInit.apply(GP, arguments); KT.init(hooks); };''')
replace("  cvs.addEventListener('pointerdown', function (e) {\n    if (cvs.setPointerCapture)", """  cvs.addEventListener('pointerdown', function (e) {
    if (started && window.GardenPlay && window.GardenPlay.interruptCat &&
        !(window.GardenJourney && window.GardenJourney.blocked())) {
      ndc.set(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2);
      raycaster.setFromCamera(ndc, camera);
      window.GardenPlay.interruptCat(raycaster);
    }
    if (cvs.setPointerCapture)""")
replace('    if (!two && catShade) catShade.hide();', '''    if (!two && catShade) catShade.hide();
    if (!two && window.GardenCatActions) window.GardenCatActions.reset();''')
