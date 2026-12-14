"""V9.7 engineering stop-loss bundle splitter + content-hashed asset manifest.
Applied last in build.py (after l7-chapter-v97.py and telemetry-webgl-v97.py).
The frozen V9.5 release HTML (release_html) and cutscene_html are NEVER touched.

Extracts non-first-screen chapter code, cutscenes, cat runtime, and L7 binary media out of
site/healing-game/index.html into:
  - site/healing-game/chunks/*.js  (loaded lazily per chapter / cutscene with ?v=<hash>)
  - site/healing-game/l7/*         (binary PNGs & MP3s loaded only on Level 7 with ?v=<hash>)
  - site/healing-game/cats/*.glb   (referenced with ?v=<hash>)
  - site/healing-game/nightvoyage-bgm.mp3 (referenced with ?v=<hash>)
Keeps first-screen site/healing-game/index.html well under 2.5 MB (~1.05 MB)."""

import hashlib as _hl
import json as _json
import re as _re

_SITE_DIR = ROOT / 'site/healing-game'
_CHUNKS_DIR = _SITE_DIR / 'chunks'
_L7_OUT_DIR = _SITE_DIR / 'l7'
_CHUNKS_DIR.mkdir(parents=True, exist_ok=True)
_L7_OUT_DIR.mkdir(parents=True, exist_ok=True)


def _sha8(data: bytes) -> str:
    return _hl.sha256(data).hexdigest()[:8]


def _extract_tag(tag_name: str, marker: str):
    """Find the unique <tag_name ...>...marker...</tag_name> in html, remove it, and return inner text."""
    global html
    pat = _re.compile(rf'<{tag_name}(?:\s[^>]*)?>([\s\S]*?)</{tag_name}>\s*', _re.S)
    matches = [m for m in pat.finditer(html) if marker in m.group(1)]
    assert len(matches) == 1, (tag_name, marker[:60], len(matches))
    m = matches[0]
    inner = m.group(1)
    html = html[:m.start()] + html[m.end():]
    return inner


def _css_injector(chunk_id: str, css_text: str) -> str:
    return f'if (window.__gardenChunks) window.__gardenChunks.injectCss({_json.dumps(chunk_id)}, {_json.dumps(css_text)});\n'


# 1. Emit L7 binary assets under site/healing-game/l7/ and compute hashes for cats, bgm, and l7 assets.
_asset_hashes = {}

_bgm_bytes = (ROOT / 'assets/nightvoyage-bgm.mp3').read_bytes()
_asset_hashes['nightvoyage-bgm.mp3'] = _sha8(_bgm_bytes)

for _kind in ('orange', 'calico', 'black', 'tabby'):
    _rel = f'cats/{_kind}-cat.glb'
    _asset_hashes[_rel] = _sha8((ROOT / 'assets' / _rel).read_bytes())

_l7_src = ROOT / 'assets/l7'
_l7_art_map = {}
for _p in sorted(_l7_src.glob('l7-*.png')):
    _data = _p.read_bytes()
    (_L7_OUT_DIR / _p.name).write_bytes(_data)
    _rel = f'l7/{_p.name}'
    _asset_hashes[_rel] = _sha8(_data)
    _l7_art_map[_p.name[3:-4].replace('-', '_')] = _rel

_l7_audio_map = {}
for _k in ('bgm', 'wind', 'clear'):
    _fname = f'l7-{_k}.mp3'
    _data = (_l7_src / _fname).read_bytes()
    (_L7_OUT_DIR / _fname).write_bytes(_data)
    _rel = f'l7/{_fname}'
    _asset_hashes[_rel] = _sha8(_data)
    _l7_audio_map[_k] = _rel

_l7_meta = _json.loads((_l7_src / 'l7-audio-meta.json').read_text())

# 2. Extract non-first-screen inline <script> and <style> blocks into per-chapter chunks.
_cat_vendor = _extract_tag('script', 'THREE.GLTFLoader')
_cat_models = _extract_tag('script', '/* cat-models.js —')
# Add ?v=hash + single-file __catGLB support to cat-models.js inside the chunk
assert _cat_models.count("loader.load('./cats/' + kind + '-cat.glb',") == 1
_cat_models = _cat_models.replace(
    "loader.load('./cats/' + kind + '-cat.glb',",
    "loader.load((window.__catGLB && window.__catGLB[kind]) || (window.__assetUrl ? window.__assetUrl('cats/' + kind + '-cat.glb') : './cats/' + kind + '-cat.glb'),",
    1,
)

_l1_cs = _extract_tag('script', '/* l1-cutscene.js:')
_l2_cs = _extract_tag('script', '/* l2-cutscene.js:')
_l3_cs = _extract_tag('script', '/* l3-cutscene.js:')
_l4_cs = _extract_tag('script', '/* l4-cutscene.js:')
_l5_cs = _extract_tag('script', '/* l5-cutscene.js:')
_l6_cs = _extract_tag('script', '/* l6-cutscene.js:')

_l1_cs_music = _extract_tag('script', '/* l1-cutscene-music.js:')
_l2_cs_music = _extract_tag('script', '/* l2-cutscene-music.js:')
_l3_cs_music = _extract_tag('script', '/* l3-cutscene-music.js:')
_l4_cs_music = _extract_tag('script', '/* l4-cutscene-music.js:')
_l5_cs_music = _extract_tag('script', '/* l5-cutscene-music.js:')
_l6_cs_music = _extract_tag('script', '/* l6-cutscene-music.js:')

_l3_fx = _extract_tag('script', '* level3fx.js —')
_l3_voyage = _extract_tag('script', '* voyage.js —')
_l4_chapter = _extract_tag('script', '/* 晨风铃谷 —')
_l5_chapter = _extract_tag('script', '/* Chapter 5 grows inside the original island pond')
# Ensure #snowFromLotus button is added to #lotusEnding even if L6 chunk hasn't loaded yet
assert _l5_chapter.count("end.innerHTML=") == 1 or "lotusEnding" in _l5_chapter
_l6_css = _extract_tag('style', '/* Chapter 6 「雪灯归林」:')
_l6_chapter = _extract_tag('script', '/* Chapter 6 「雪灯归林」:')

# Copy the 3 tiny chapter BGM track definitions (morningchimes, moonlotus, snowlantern; ~2.4 KB total)
# inline before music-lush.js (preserving morningchimes_classic & instant L3->L5/L6 MP3 stop).
# Keep the original blocks inside chunks untouched (register() deduplicates by id) so src/snow-chapter.js stays verbatim.
def _find_track_reg(src: str, track_id: str) -> str:
    pat = _re.compile(r'  if\s*\(\s*K\s*&&\s*V\s*\)\s*M\.register\(\{\s*id:\s*\'' + _re.escape(track_id) + r'\'[\s\S]*?\n  \}\);\n')
    m = pat.search(src)
    assert m is not None, f'track register block missing for {track_id}'
    return m.group(0)

_track_l4 = _find_track_reg(_l4_chapter, 'morningchimes')
_track_l5 = _find_track_reg(_l5_chapter, 'moonlotus')
_track_l6 = _find_track_reg(_l6_chapter, 'snowlantern')
_chapter_tracks_script = (
    "<script>\n/* Pre-registered lightweight synth tracks for lazy chapters L4/L5/L6 (eng-stoploss-v97.py) */\n"
    "(function (window) {\n  'use strict';\n"
    "  var GA = window.GardenAudio, M = window.__music2, K = GA && GA.kit, V = M && M.voices;\n"
    + _track_l4 + _track_l5 + _track_l6
    + "})(window);\n</script>\n"
)

# Guard cross-chapter next-level buttons so direct entry to L4/L5/L6 never throws on missing prior-chapter DOM,
# and L4/L3 endings always show their next-chapter button even before the next chapter chunk loads.
assert _l4_chapter.count("$('starEnding').querySelector('.jr-card').appendChild(next);") == 1
_l4_chapter = _l4_chapter.replace(
    "    var next=document.createElement('button');next.id='chimeNext';next.className='jr-action';next.textContent='第四关：晨风铃谷';next.onclick=function(){$('starStay').click();J.go(4);};\n"
    "    $('starEnding').querySelector('.jr-card').appendChild(next);",
    "    if($('starEnding')&&!$('chimeNext')){var next=document.createElement('button');next.id='chimeNext';next.className='jr-action';next.textContent='第四关：晨风铃谷';next.onclick=function(){$('starStay').click();J.go(4);};$('starEnding').querySelector('.jr-card').appendChild(next);}\n"
    "    if($('chimeEnding')&&!$('lotusFromChime')){var nb5=document.createElement('button');nb5.id='lotusFromChime';nb5.className='jr-action';nb5.textContent='第五关：月汐莲湾';nb5.onclick=function(){$('chimeStay').click();J.go(5);};$('chimeEnding').querySelector('.jr-card').appendChild(nb5);}",
    1,
)
assert _l5_chapter.count("$('chimeEnding').querySelector('.jr-card').appendChild(nextButton);") == 1
_l5_chapter = _l5_chapter.replace(
    "    var nextButton=document.createElement('button');nextButton.id='lotusFromChime';nextButton.className='jr-action';nextButton.textContent='第五关：月汐莲湾';nextButton.onclick=function(){$('chimeStay').click();J.go(5);};$('chimeEnding').querySelector('.jr-card').appendChild(nextButton);",
    "    if($('chimeEnding')&&!$('lotusFromChime')){var nextButton=document.createElement('button');nextButton.id='lotusFromChime';nextButton.className='jr-action';nextButton.textContent='第五关：月汐莲湾';nextButton.onclick=function(){$('chimeStay').click();J.go(5);};$('chimeEnding').querySelector('.jr-card').appendChild(nextButton);}",
    1,
)
# Ensure #springFromSnow works even before L7 chunk loads (J.go(7) will lazy-load L7)
_l6_chapter = _l6_chapter.replace(
    "var se=$('snowEnding');if(se&&window.HGL7Spring){",
    "var se=$('snowEnding');if(se&&window.HGL7Rules&&!$('springFromSnow')){",
    1,
)

# Extract L7 CSS and script, keeping ONLY tiny l7-rules.js inline for journey save/UI!
_l7_css = _extract_tag('style', 'l7.css — Level 7')
_l7_block = _extract_tag('script', '/* level 7 「鸢鸢春信」 (l7-chapter-v97.py) */')
_l7_rules_src = (ROOT / 'src/l7-rules.js').read_text()
_l7_runtime_src = '\n'.join((ROOT / 'src' / f).read_text() for f in ('l7-kite-rope.js', 'l7-cutscene.js', 'l7-spring-chapter.js', 'l7-host.js'))

# Build hashed L7 media table inside chunks/l7-chapter.js (zero base64 in index.html; supports single-file __l7Data!)
_l7_media_js = (
    "/* level 7 「鸢鸢春信」 lazy chunk (eng-stoploss-v97.py) */\n"
    "(function (w) {\n"
    "  'use strict';\n"
    "  var artRel = " + _json.dumps(_l7_art_map) + ";\n"
    "  var audRel = " + _json.dumps(_l7_audio_map) + ";\n"
    "  var meta = " + _json.dumps(_l7_meta) + ";\n"
    "  var art = { _cache: {} };\n"
    "  Object.keys(artRel).forEach(function (k) {\n"
    "    art[k] = (w.__l7Data && w.__l7Data.art && w.__l7Data.art[k]) || (w.__assetUrl ? w.__assetUrl(artRel[k]) : './' + artRel[k]);\n"
    "  });\n"
    "  art.image = function (n) {\n"
    "    if (art._cache[n]) return art._cache[n];\n"
    "    var i = new Image(); i.src = art[n]; art._cache[n] = i; return i;\n"
    "  };\n"
    "  var audio = { meta: meta };\n"
    "  Object.keys(audRel).forEach(function (k) {\n"
    "    audio[k] = (w.__l7Data && w.__l7Data.audio && w.__l7Data.audio[k]) || (w.__assetUrl ? w.__assetUrl(audRel[k]) : './' + audRel[k]);\n"
    "  });\n"
    "  w.HGL7Art = art;\n"
    "  w.HGL7AudioData = audio;\n"
    "})(window);\n"
)

# Guard L3 score helper for L4/L5/L6 cutscenes (which borrow L3 celesta)
_l3_music_guarded = "if (!window.__l3Score || window.__l3Score._lazyStub) {\n" + _l3_cs_music + "\n}\n"

def _wrap_cutscene_chunk(n: int, body: str) -> str:
    """Capture GP.init/GP.update synchronously during chunk eval without pausing GP.update during network fetch."""
    return (
        f";(function(){{\n"
        f"  var __gp = window.GardenPlay, __si = __gp && __gp.init, __su = __gp && __gp.update;\n"
        f"  if (__gp) {{ __gp.init = function () {{}}; __gp.update = function () {{}}; }}\n"
        f"  try {{\n{body}\n  }} finally {{\n"
        f"    if (__gp) {{\n"
        f"      window.__l{n}CsHooks = {{ init: __gp.init, tick: __gp.update }};\n"
        f"      __gp.init = __si; __gp.update = __su;\n"
        f"    }}\n"
        f"  }}\n"
        f"}})();\n"
    )

# 3. Write all chunks and record their SHA-256 hashes.
_chunks = {
    'cats-runtime': _cat_vendor + '\n' + _cat_models,
    'l1-cutscene': _wrap_cutscene_chunk(1, _l1_cs_music + '\n' + _l1_cs),
    'l2-cutscene': _wrap_cutscene_chunk(2, _l2_cs_music + '\n' + _l2_cs),
    'l3-cutscene': _wrap_cutscene_chunk(3, _l3_cs_music + '\n' + _l3_cs),
    'l4-cutscene': _wrap_cutscene_chunk(4, _l3_music_guarded + _l4_cs_music + '\n' + _l4_cs),
    'l5-cutscene': _wrap_cutscene_chunk(5, _l3_music_guarded + _l5_cs_music + '\n' + _l5_cs),
    'l6-cutscene': _wrap_cutscene_chunk(6, _l3_music_guarded + _l6_cs_music + '\n' + _l6_cs),
    'l3-chapter': _l3_fx + '\n' + _l3_voyage,
    'l4-chapter': _l4_chapter,
    'l5-chapter': _l5_chapter,
    'l6-chapter': _css_injector('l6-chapter', _l6_css) + _l6_chapter,
    'l7-chapter': _css_injector('l7-chapter', _l7_css) + _l7_media_js + '\n' + _l7_runtime_src,
}

for _cid, _code in _chunks.items():
    _cbytes = _code.encode('utf-8')
    (_CHUNKS_DIR / f'{_cid}.js').write_bytes(_cbytes)
    _asset_hashes[f'chunks/{_cid}.js'] = _sha8(_cbytes)

# 4. Patch nightvoyage-bgm.mp3 fetch URL to use ?v=hash (while keeping window.__voyageMP3 for single-file.py).
replace(
    "fetch('nightvoyage-bgm.mp3', { signal: controller.signal })",
    "fetch(window.__voyageMP3 || (window.__assetUrl ? window.__assetUrl('nightvoyage-bgm.mp3') : 'nightvoyage-bgm.mp3'), { signal: controller.signal })",
)

# 4b. Pre-register lightweight L4/L5/L6 synth tracks right before music-lush.js so morningchimes_classic
#     is preserved and switching L3->L5/L6 immediately stops nightvoyage MP3 even before chunks load.
replace(
    "<script>\n/* ==================================================================\n * music-lush.js",
    _chapter_tracks_script + "<script>\n/* ==================================================================\n * music-lush.js",
)
# Deduplicate track registration by id (safe when chunks replay M.register) and activate if matching current level.
replace(
    "    register: function (def) { def.index = GA.addTrack(def); defs.push(def); return def.index; },",
    "    register: function (def) { var ex = find(def.id); if (ex) { if (LEVEL_THEME[curLevel] === def.id) play(def.id); return ex.index; } def.index = GA.addTrack(def); defs.push(def); if (LEVEL_THEME[curLevel] === def.id) play(def.id); return def.index; },",
)
# Ensure #starEnding includes #chimeNext even before l4-chapter.js lazy-loads.
replace(
    "    $('starJournal').onclick = function () { setModal('starEnding', false); open('growth'); };",
    "    $('starJournal').onclick = function () { setModal('starEnding', false); open('growth'); };\n"
    "    if (!$('chimeNext')) { var cn = document.createElement('button'); cn.id = 'chimeNext'; cn.className = 'jr-action'; cn.textContent = '第四关：晨风铃谷'; cn.onclick = function () { $('starStay').click(); go(4); }; ending.querySelector('.jr-card').appendChild(cn); }",
)

# 5. Re-insert tiny inline l7-rules.js + lightweight pre-load chapter stubs + chunk-loader + __assetHashes manifest.
_chapter_stubs = """/* Lightweight pre-load stubs for lazy chapters L4/L5/L6 (replaced seamlessly when chunk loads) */
(function (w) {
  'use strict';
  if (!w.ChimeChapter) w.ChimeChapter = { _stub: true, hint: function () { return '♪ 先听旋律，再点风铃或底部编号'; }, isModalOpen: function () { return false; }, cancelPreview: function () {}, onLevel: function () {} };
  if (!w.LotusChapter) w.LotusChapter = { _stub: true, hint: function () { return '☾ 循着六朵月莲找回归途'; }, isModalOpen: function () { return false; }, cameraBusy: function () { return false; }, carryLantern: function () {}, beforeLevel: function () {}, onLevel: function () {} };
  if (!w.SnowChapter) w.SnowChapter = { _stub: true, hint: function () { return '❄ 轻点发光的那盏雪灯，把小路点亮'; }, isModalOpen: function () { return false; }, isActive: function () { return false; }, cameraBusy: function () { return false; }, beforeLevel: function () {}, onLevel: function () {}, stage: function () { return null; }, debug: function () { return { built: false, active: false, visible: false, tinted: 0, kittens: [], lanterns: [], stones: [], lit: [], hiddenFlowers: 0, snow: 0 }; } };
})(window);
"""

_manifest_script = (
    "<script>\n/* V9.7 asset content hashes + lazy chunk loader */\n"
    "window.__assetHashes = " + _json.dumps(_asset_hashes, sort_keys=True) + ";\n"
    + (ROOT / 'src/chunk-loader.js').read_text() + "\n"
    + _l7_rules_src + "\n"
    + _chapter_stubs
    + "</script>\n"
)
replace("<script>/* kittens.js", _manifest_script + "<script>/* kittens.js")

# 6. Upgrade __gardenLazy in gameplay.js to load external chunks asynchronously (or inline chunks synchronously in single-file mode).
replace(
    """  /* --- Lazy module loader & direct GP.update dispatcher (Hotspot 4) --- */
  var _lazyLoaded = {}, _lazyHooks = null, _ambientCatRef = null;
  function _lazyQuery(key) {
    try { return new URLSearchParams(window.location.search).get(key); } catch (e) { return null; }
  }
  function _evalLazy(id) {
    if (_lazyLoaded[id]) return;
    _lazyLoaded[id] = true;
    var el = document.querySelector('script[data-lazy="' + id + '"]');
    if (!el) return;
    var s = document.createElement('script');
    s.textContent = el.textContent;
    document.head.appendChild(s);
    if (s.parentNode) s.parentNode.removeChild(s);
  }
  function _ensureCats() {
    if (_lazyLoaded['cat-models']) return;
    _evalLazy('cat-models');
    if (_ambientCatRef && window.GardenCatModels && window.GardenCatModels.registerAmbient) {
      window.GardenCatModels.registerAmbient(_ambientCatRef);
    }
  }
  function _ensureCutscene(n) {
    var key = 'l' + n + '-cutscene';
    if (_lazyLoaded[key]) return window['__l' + n + 'Cutscene'];
    if (n === 2 || n === 6) _ensureCats();
    if (n === 3 && window.GardenJourney && window.GardenJourney._ensureLevel) window.GardenJourney._ensureLevel(3);
    if (n === 6 && window.GardenJourney && window.GardenJourney._ensureLevel) window.GardenJourney._ensureLevel(6);
    var ph = document.getElementById('l' + n + 'csPaper');
    if (ph && ph.getAttribute('data-lazy-placeholder') === '1' && ph.parentNode) ph.parentNode.removeChild(ph);
    var savedInit = GP.init, savedUpdate = GP.update;
    GP.init = function () {};
    GP.update = function () {};
    _evalLazy(key);
    var csInit = GP.init, csTick = GP.update;
    GP.init = savedInit;
    GP.update = savedUpdate;
    if (csTick && csTick !== savedUpdate) GP._cutsceneTicks.push(csTick);
    if (_lazyHooks && csInit && csInit !== savedInit) csInit(_lazyHooks);
    return window['__l' + n + 'Cutscene'];
  }
  function _makeCutsceneStub(n) {
    var en = _lazyQuery('l' + n + 'cutscene') !== '0';
    var stub = {
      _lazyStub: true,
      ready: function () { return !!_lazyHooks; },
      enabled: function () { return en; },
      setEnabled: function (v) { en = !!v; return en; },
      staged: function () { return false; },
      playing: function () { return false; },
      busy: function () { return false; },
      finished: function () { return false; },
      scored: function () { return false; },
      muted: function () { return _lazyQuery('mute') === '1'; },
      state: function () { return 'idle'; },
      time: function () { return 0; },
      close: function () {}
    };
    ['play', 'preparePaper', 'stage', 'seek', 'pause', 'resume', 'skip', 'duration', 'frame', 'text', 'fly', '_setClock'].forEach(function (m) {
      stub[m] = function () {
        var real = _ensureCutscene(n);
        if (real && !real._lazyStub && real.setEnabled && !en) real.setEnabled(false);
        return real && !real._lazyStub && typeof real[m] === 'function' ? real[m].apply(real, arguments) : undefined;
      };
    });
    window['__l' + n + 'Cutscene'] = stub;
  }
  for (var _cn = 1; _cn <= 6; _cn++) _makeCutsceneStub(_cn);
  window.__gardenLazy = {
    load: _evalLazy,
    ensureCats: _ensureCats,
    ensureCutscene: _ensureCutscene,
    setHooks: function (hooks) {
      _lazyHooks = hooks;
      var q = _lazyQuery('cutscene');
      if (q === '1') _ensureCutscene(2);
      else if (q === 'l1') _ensureCutscene(1);
      else if (q === 'l3') _ensureCutscene(3);
      else if (q === 'l4') _ensureCutscene(4);
      else if (q === 'l5') _ensureCutscene(5);
      else if (q === 'l6') _ensureCutscene(6);
    }
  };""",
    """  /* --- Async per-chapter lazy chunk loader & cutscene bridge (V9.7) --- */
  var _lazyLoaded = {}, _lazyPromises = {}, _lazyHooks = null, _ambientCatRef = null;
  function _lazyQuery(key) {
    try { return new URLSearchParams(window.location.search).get(key); } catch (e) { return null; }
  }
  function _loadChunk(id) {
    if (window.__gardenChunks) return window.__gardenChunks.load(id);
    return Promise.resolve(false);
  }
  function _ensureCats() {
    if (_lazyLoaded['cats-runtime']) return Promise.resolve(true);
    if (_lazyPromises['cats-runtime']) return _lazyPromises['cats-runtime'];
    _lazyPromises['cats-runtime'] = _loadChunk('cats-runtime').then(function (ok) {
      if (!ok) { delete _lazyPromises['cats-runtime']; return false; }
      _lazyLoaded['cats-runtime'] = true;
      if (window.GardenCatFur && window.GardenCatFur.init) window.GardenCatFur.init(window.__l3Render);
      if (_ambientCatRef && window.GardenCatModels && window.GardenCatModels.registerAmbient) {
        window.GardenCatModels.registerAmbient(_ambientCatRef);
      }
      if (window.__kittens && window.GardenCatModels) {
        var st = window.__kittens.state();
        if (st.level === 2) window.GardenCatModels.setLevel(2, window.__kittens.list || []);
      }
      return true;
    });
    return _lazyPromises['cats-runtime'];
  }
  function _ensureCutscene(n) {
    var key = 'l' + n + '-cutscene';
    if (_lazyLoaded[key]) return Promise.resolve(window['__l' + n + 'Cutscene']);
    if (_lazyPromises[key]) return _lazyPromises[key];
    var deps = [];
    if (n === 2 || n === 6) deps.push(_ensureCats());
    if (n === 3 && window.GardenJourney && window.GardenJourney._ensureLevel) deps.push(window.GardenJourney._ensureLevel(3));
    if (n === 6 && window.GardenJourney && window.GardenJourney._ensureLevel) deps.push(window.GardenJourney._ensureLevel(6));
    _lazyPromises[key] = Promise.all(deps).then(function () {
      var prevStub = window['__l' + n + 'Cutscene'];
      return _loadChunk(key).then(function (ok) {
        if (!ok) { delete _lazyPromises[key]; return window['__l' + n + 'Cutscene']; }
        var ph = document.getElementById('l' + n + 'csPaper');
        if (ph && ph.getAttribute('data-lazy-placeholder') === '1' && ph.parentNode) ph.parentNode.removeChild(ph);
        _lazyLoaded[key] = true;
        var hooks = window['__l' + n + 'CsHooks'];
        if (hooks) {
          if (hooks.tick) GP._cutsceneTicks.push(hooks.tick);
          if (_lazyHooks && hooks.init) hooks.init(_lazyHooks);
        }
        var real = window['__l' + n + 'Cutscene'];
        if (prevStub && prevStub._lazyStub && real && !real._lazyStub) {
          prevStub._real = real;
          if (prevStub._origPlay && prevStub.play !== prevStub._origPlay && typeof real.play === 'function') {
            var origRealPlay = real.play, wrappedPlay = prevStub.play;
            prevStub._origRealPlay = origRealPlay;
            real.play = function () { return wrappedPlay.apply(this, arguments); };
          }
        }
        return real;
      });
    });
    return _lazyPromises[key];
  }
  function _makeCutsceneStub(n) {
    var key = 'l' + n + '-cutscene';
    var en = _lazyQuery('l' + n + 'cutscene') !== '0';
    var loadingPlay = false;
    var stub = {
      _lazyStub: true,
      _real: null,
      ready: function () { return !!_lazyHooks; },
      enabled: function () { return en; },
      setEnabled: function (v) { en = !!v; return en; },
      staged: function () { return false; },
      playing: function () { return loadingPlay; },
      busy: function () { return loadingPlay; },
      finished: function () { return false; },
      scored: function () { return false; },
      muted: function () { return _lazyQuery('mute') === '1'; },
      state: function () { return loadingPlay ? 'playing' : 'idle'; },
      time: function () { return 0; },
      stage: function () { return { staged: false, blender: 0, rig: [], reduced: false }; },
      close: function () {
        loadingPlay = false;
        if (stub._real && typeof stub._real.close === 'function') return stub._real.close.apply(stub._real, arguments);
        if (_lazyPromises[key]) {
          var args = Array.prototype.slice.call(arguments);
          _lazyPromises[key].then(function (real) {
            if (real && !real._lazyStub && typeof real.close === 'function') real.close.apply(real, args);
          });
        }
      }
    };
    ['play', 'preparePaper', 'seek', 'pause', 'resume', 'skip', 'duration', 'frame', 'text', 'fly', '_setClock'].forEach(function (m) {
      stub[m] = function () {
        var args = Array.prototype.slice.call(arguments);
        if (stub._real) {
          var fn = (m === 'play' && stub._origRealPlay) ? stub._origRealPlay : stub._real[m];
          return typeof fn === 'function' ? fn.apply(stub._real, args) : undefined;
        }
        if (m === 'play') loadingPlay = true;
        var p = _ensureCutscene(n);
        p.then(function (real) {
          loadingPlay = false;
          if (real && !real._lazyStub) {
            if (real.setEnabled && !en) real.setEnabled(false);
            var fn = (m === 'play' && stub._origRealPlay) ? stub._origRealPlay : real[m];
            if (typeof fn === 'function') fn.apply(real, args);
          }
        });
        return undefined;
      };
    });
    stub._origPlay = stub.play;
    window['__l' + n + 'Cutscene'] = stub;
    if (!window['__l' + n + 'Score']) {
      window['__l' + n + 'Score'] = {
        _lazyStub: true,
        state: function () { return { active: false, current: false, steps: 0, lastStep: -1, position: 0, musicOn: false, track: '' }; }
      };
    }
  }
  for (var _cn = 1; _cn <= 6; _cn++) _makeCutsceneStub(_cn);
  window.__gardenLazy = {
    load: _loadChunk,
    ensureCats: _ensureCats,
    ensureCutscene: _ensureCutscene,
    setHooks: function (hooks) {
      _lazyHooks = hooks;
      var q = _lazyQuery('cutscene');
      if (q === '1') _ensureCutscene(2);
      else if (q === 'l1') _ensureCutscene(1);
      else if (q === 'l3') _ensureCutscene(3);
      else if (q === 'l4') _ensureCutscene(4);
      else if (q === 'l5') _ensureCutscene(5);
      else if (q === 'l6') _ensureCutscene(6);
    }
  };""",
)

# 7. Upgrade ensureL3 / ensureLevel / springLevel in journey.js to load chapter chunks asynchronously & hydrate cleanly.
replace(
    """  function ensureL3() {
    if (l3Built || !H) return;
    l3Built = true;
    if (window.__gardenLazy) { window.__gardenLazy.load('level3fx'); window.__gardenLazy.load('voyage'); }
    if (!sharedGemGeo) sharedGemGeo = new T.OctahedronGeometry(.17);
    if (!sharedGoldMat) sharedGoldMat = new T.MeshLambertMaterial({ color: 0xd5bb86 });
    var gemGeo = sharedGemGeo, wingGeo = new T.SphereGeometry(.13, 6, 4), gold = sharedGoldMat;
    TYPES.forEach(function (sp, i) {
      var g = new T.Group(), mat = new T.MeshBasicMaterial({ color: sp.color });
      var gem = new T.Mesh(gemGeo, mat); g.add(gem);
      var wings = [];
      [-1, 1].forEach(function (side) {
        var m = new T.Mesh(wingGeo, mat); m.scale.set(1.5, .22, 1); m.position.x = side * .26; g.add(m); wings.push(m);
      });
      var glow = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: sp.color, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending }));
      glow.scale.set(1.4, 1.4, 1); g.add(glow); world.add(g);
      wisps.push({ g: g, wings: wings, glow: glow, type: i, slot: i, phase: i * Math.PI / 3, cooldown: 0 });
    });
    var stone = new T.MeshLambertMaterial({ color: 0xa4b9bd });
    var baseGeo = new T.CylinderGeometry(.38, .48, .16, 8), stemGeo = new T.CylinderGeometry(.12, .2, .55, 8);
    [[-3.7, .7], [0, 3.8], [3.7, .7]].forEach(function (p) {
      var g = new T.Group(); g.position.set(p[0], H.TOP_Y, p[1]);
      var base = new T.Mesh(baseGeo, stone); base.position.y = .08; g.add(base);
      var stem = new T.Mesh(stemGeo, stone); stem.position.y = .42; g.add(stem);
      var top = new T.Mesh(new T.TorusGeometry(.31, .04, 4, 16), gold); top.position.y = .91; g.add(top);
      var core = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: 0x706b8b })); core.position.y = .91; g.add(core);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: 0xffdca4, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
      halo.position.y = .91; halo.scale.set(2, 2, 1); g.add(halo); world.add(g);
      lamps.push({ g: g, core: core, halo: halo });
    });
    updateLamps();
    if (window.__level3) L3 = window.__level3.init(H, lamps);
    if (window.__level3fx) FX = window.__level3fx.init(H, { wisps: wisps, lamps: lamps, lit: function (i) { return S.lamps[i]; }, charge: function () { return S.charge; }, allLit: function () { return litCount() === 3; }, canPlay: canPlay, collect: collect, miss: miss });
    if (window.__voyage) VG = window.__voyage.init(H, { progress: S, types: TYPES, wisps: wisps, lamps: lamps, save: function () { return save(true); }, canPlay: canPlay });
    GP._levelUpdaters[3] = updateL3;
  }
  function ensureLevel(n) {
    if (!H) return;
    if (n === 2 && window.__gardenLazy) window.__gardenLazy.ensureCats();
    if (n === 3) ensureL3();
    if (n === 4 && !l4Inited && window.ChimeChapter) {
      l4Inited = true;
      CH = window.ChimeChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
        changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
      GP._levelUpdaters[4] = function (dt, t) { if (window.__l4Cutscene && window.__l4Cutscene.staged()) return; if (CH) CH.update(dt, t); };
    }
    if (n === 5 && !l5Inited && window.LotusChapter) {
      ensureLevel(4);
      l5Inited = true;
      LC = window.LotusChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
        changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
      GP._levelUpdaters[5] = function (dt, t) { if (window.__l5Cutscene && window.__l5Cutscene.staged()) return; if (LC) LC.update(dt, t); };
    }
    if (n === 6 && !l6Inited && window.SnowChapter) {
      ensureLevel(5);
      l6Inited = true;
      if (window.__gardenLazy) window.__gardenLazy.ensureCats();
      SC = window.SnowChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
        changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
      GP._levelUpdaters[6] = function (dt, t) { if (window.__l6Cutscene && window.__l6Cutscene.staged()) return; if (SC) SC.update(dt, t); };
    }
  }""",
    """  var l3Promise = null, l4Promise = null, l5Promise = null, l6Promise = null, l7Promise = null;
  function buildL3World() {
    if (l3Built || !H) return;
    l3Built = true;
    if (!sharedGemGeo) sharedGemGeo = new T.OctahedronGeometry(.17);
    if (!sharedGoldMat) sharedGoldMat = new T.MeshLambertMaterial({ color: 0xd5bb86 });
    var gemGeo = sharedGemGeo, wingGeo = new T.SphereGeometry(.13, 6, 4), gold = sharedGoldMat;
    TYPES.forEach(function (sp, i) {
      var g = new T.Group(), mat = new T.MeshBasicMaterial({ color: sp.color });
      var gem = new T.Mesh(gemGeo, mat); g.add(gem);
      var wings = [];
      [-1, 1].forEach(function (side) {
        var m = new T.Mesh(wingGeo, mat); m.scale.set(1.5, .22, 1); m.position.x = side * .26; g.add(m); wings.push(m);
      });
      var glow = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: sp.color, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending }));
      glow.scale.set(1.4, 1.4, 1); g.add(glow); world.add(g);
      wisps.push({ g: g, wings: wings, glow: glow, type: i, slot: i, phase: i * Math.PI / 3, cooldown: 0 });
    });
    var stone = new T.MeshLambertMaterial({ color: 0xa4b9bd });
    var baseGeo = new T.CylinderGeometry(.38, .48, .16, 8), stemGeo = new T.CylinderGeometry(.12, .2, .55, 8);
    [[-3.7, .7], [0, 3.8], [3.7, .7]].forEach(function (p) {
      var g = new T.Group(); g.position.set(p[0], H.TOP_Y, p[1]);
      var base = new T.Mesh(baseGeo, stone); base.position.y = .08; g.add(base);
      var stem = new T.Mesh(stemGeo, stone); stem.position.y = .42; g.add(stem);
      var top = new T.Mesh(new T.TorusGeometry(.31, .04, 4, 16), gold); top.position.y = .91; g.add(top);
      var core = new T.Mesh(gemGeo, new T.MeshBasicMaterial({ color: 0x706b8b })); core.position.y = .91; g.add(core);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: H.glowTex, color: 0xffdca4, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
      halo.position.y = .91; halo.scale.set(2, 2, 1); g.add(halo); world.add(g);
      lamps.push({ g: g, core: core, halo: halo });
    });
    updateLamps();
    if (window.__level3) L3 = window.__level3.init(H, lamps);
    GP._levelUpdaters[3] = updateL3;
  }
  function ensureL3() {
    if (!H) return Promise.resolve(false);
    buildL3World();
    if (FX && VG) return Promise.resolve(true);
    if (l3Promise) return l3Promise;
    l3Promise = (window.__gardenChunks ? window.__gardenChunks.load('l3-chapter') : Promise.resolve(true)).then(function (ok) {
      if (!ok) { l3Promise = null; return false; }
      if (!FX && window.__level3fx) FX = window.__level3fx.init(H, { wisps: wisps, lamps: lamps, lit: function (i) { return S.lamps[i]; }, charge: function () { return S.charge; }, allLit: function () { return litCount() === 3; }, canPlay: canPlay, collect: collect, miss: miss });
      if (!VG && window.__voyage) VG = window.__voyage.init(H, { progress: S, types: TYPES, wisps: wisps, lamps: lamps, save: function () { return save(true); }, canPlay: canPlay });
      var lv = level();
      if (FX) FX.onLevel(lv === 3, lv, H.isStarted());
      if (VG) VG.onLevel(lv === 3);
      renderHud();
      if ($('journeyPanel') && !$('journeyPanel').hidden) render();
      return true;
    });
    return l3Promise;
  }
  function ensureLevel(n) {
    if (!H) return Promise.resolve(false);
    if (n === 2 && window.__gardenLazy) return window.__gardenLazy.ensureCats();
    if (n === 3) return ensureL3();
    if (n === 4) {
      if (l4Inited) return Promise.resolve(true);
      if (l4Promise) return l4Promise;
      l4Promise = (window.__gardenChunks ? window.__gardenChunks.load('l4-chapter') : Promise.resolve(true)).then(function (ok) {
        if (!ok || !window.ChimeChapter || window.ChimeChapter._stub) { l4Promise = null; return false; }
        if (!l4Inited) {
          l4Inited = true;
          CH = window.ChimeChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
            changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
          GP._levelUpdaters[4] = function (dt, t) { if (window.__l4Cutscene && window.__l4Cutscene.staged()) return; if (CH) CH.update(dt, t); };
        }
        if (level() === 4) { CH.onLevel(4); if (window.__music2 && window.__music2.onLevel) window.__music2.onLevel(4); }
        return true;
      });
      return l4Promise;
    }
    if (n === 5) {
      if (l5Inited) return Promise.resolve(true);
      if (l5Promise) return l5Promise;
      l5Promise = (window.__gardenChunks ? window.__gardenChunks.load('l5-chapter') : Promise.resolve(true)).then(function (ok) {
        if (!ok || !window.LotusChapter || window.LotusChapter._stub) { l5Promise = null; return false; }
        if (!l5Inited) {
          l5Inited = true;
          LC = window.LotusChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
            changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
          var le = $('lotusEnding');
          if (le && !$('snowFromLotus')) {
            var nb = document.createElement('button'); nb.id = 'snowFromLotus'; nb.className = 'jr-action'; nb.textContent = '第六关：雪灯归林';
            nb.onclick = function () { $('lotusStay').click(); go(6); };
            le.querySelector('.jr-card').appendChild(nb);
          }
          GP._levelUpdaters[5] = function (dt, t) { if (window.__l5Cutscene && window.__l5Cutscene.staged()) return; if (LC) LC.update(dt, t); };
        }
        if (level() === 5) { LC.onLevel(5); if (window.__music2 && window.__music2.onLevel) window.__music2.onLevel(5); }
        return true;
      });
      return l5Promise;
    }
    if (n === 6) {
      if (l6Inited) return Promise.resolve(true);
      if (l6Promise) return l6Promise;
      var pCats = window.__gardenLazy ? window.__gardenLazy.ensureCats() : Promise.resolve(true);
      var pSnow = window.__gardenChunks ? window.__gardenChunks.load('l6-chapter') : Promise.resolve(true);
      l6Promise = Promise.all([pCats, pSnow]).then(function (res) {
        if (!res[1] || !window.SnowChapter || window.SnowChapter._stub) { l6Promise = null; return false; }
        if (!l6Inited) {
          l6Inited = true;
          SC = window.SnowChapter.init(H, { progress: S, blocked: blocked, complete: complete, open: open, go: go,
            changed: function () { save(); updateRewards(); if (!$('journeyPanel').hidden) render(); } });
          GP._levelUpdaters[6] = function (dt, t) { if (window.__l6Cutscene && window.__l6Cutscene.staged()) return; if (SC) SC.update(dt, t); };
        }
        if (level() === 6) { SC.onLevel(6); if (window.__music2 && window.__music2.onLevel) window.__music2.onLevel(6); }
        return true;
      });
      return l6Promise;
    }
    if (n === 7) {
      if (window.HGL7Host && window.HGL7Spring) return Promise.resolve(true);
      if (l7Promise) return l7Promise;
      l7Promise = (window.__gardenChunks ? window.__gardenChunks.load('l7-chapter') : Promise.resolve(true)).then(function (ok) {
        if (!ok) { l7Promise = null; return false; }
        if (level() === 7) springLevel(7);
        return true;
      });
      return l7Promise;
    }
    return Promise.resolve(true);
  }""",
)

# Guard hint() when VG hasn't finished loading yet
replace(
    "  function hint() {\n"
    "    if (done(3)) return '三座星灯都亮着 · 留下来慢慢拾光';\n"
    "    if (!VG) ensureL3();\n"
    "    if (S.charge >= 4) return '星光已满 · 轻点带「点我点亮」的星灯，或上方未亮编号';\n"
    "    return VG.wishHint() + '，匹配才 +1 · 集满 4 点可点亮任一未亮星灯';\n"
    "  }",
    "  function hint() {\n"
    "    if (done(3)) return '三座星灯都亮着 · 留下来慢慢拾光';\n"
    "    if (!VG) { ensureL3(); return '收集当前星灯偏爱色的星萤 · 集满 4 点点亮星灯'; }\n"
    "    if (S.charge >= 4) return '星光已满 · 轻点带「点我点亮」的星灯，或上方未亮编号';\n"
    "    return VG.wishHint() + '，匹配才 +1 · 集满 4 点可点亮任一未亮星灯';\n"
    "  }",
)

# Guard springLevel(n) to trigger lazy load of l7-chapter when entering level 7
replace(
    "  function springLevel(n) {\n"
    "    if (!window.HGL7Host || !window.HGL7Spring) return;\n",
    "  function springLevel(n) {\n"
    "    if (n === 7 && (!window.HGL7Host || !window.HGL7Spring)) { ensureLevel(7); return; }\n"
    "    if (!window.HGL7Host || !window.HGL7Spring) return;\n",
)

# Guard snowFromLotus duplicate creation inside snow-chapter.js when L5 already added it
_l6_chunk_path = _CHUNKS_DIR / 'l6-chapter.js'
_l6_code = _l6_chunk_path.read_text()
if "var le=$('lotusEnding');if(le){" in _l6_code:
    _l6_code = _l6_code.replace("var le=$('lotusEnding');if(le){", "var le=$('lotusEnding');if(le&&!$('snowFromLotus')){" , 1)
    _l6_chunk_path.write_text(_l6_code)
    _asset_hashes['chunks/l6-chapter.js'] = _sha8(_l6_code.encode('utf-8'))
    # Refresh the hash manifest in html to match updated l6-chapter.js
    _old_manifest = _re.search(r'window\.__assetHashes = \{[^\n]+\};', html).group(0)
    html = html.replace(_old_manifest, 'window.__assetHashes = ' + _json.dumps(_asset_hashes, sort_keys=True) + ';', 1)

# Guard first-screen budget strictly at build time!
_first_screen_bytes = len(html.encode('utf-8'))
assert _first_screen_bytes <= 2_500_000, f'First-screen index.html exceeds 2.5 MB budget: {_first_screen_bytes} bytes'
print(f'Split V9.7 bundle: first-screen index.html = {_first_screen_bytes:,} bytes ({_first_screen_bytes/1048576:.2f} MiB), {len(_chunks)} chunks, {len(_l7_art_map)} L7 images, {len(_l7_audio_map)} L7 audio files')
