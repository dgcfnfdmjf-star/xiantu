"""One self-contained HTML of the working site, for opening straight from a phone's file manager / QQ.

  python3 games/healing-game/scripts/single-file.py [out.html]

Reads site/healing-game/index.html (run scripts/build.py first) and embeds the two things it still loads beside
itself as data URIs: the four Blender cat models (cats/*.glb, GLTFLoader reads data: URIs) and the 星灯夜航
recording (nightvoyage-bgm.mp3, fetch() of a data: URI). Without them the page already falls back to the
procedural cats and the original night-voyage scheduler; with them the single file plays exactly like the site.
Default output: site/healing-game-single/index.html. Fails if the result is over 24 MB or still references a file."""
from pathlib import Path
import base64
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site/healing-game'
html = (SITE / 'index.html').read_text()

def uri(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()

def replace(old, new):
    global html
    assert html.count(old) == 1, (old[:80], html.count(old))
    html = html.replace(old, new)

cats = {k: uri(SITE / 'cats' / (k + '-cat.glb'), 'model/gltf-binary') for k in ('orange', 'calico', 'black', 'tabby')}
replace("loader.load('./cats/' + kind + '-cat.glb',",
        "loader.load((window.__catGLB && window.__catGLB[kind]) || './cats/' + kind + '-cat.glb',")
replace("fetch('nightvoyage-bgm.mp3',", "fetch(window.__voyageMP3 || 'nightvoyage-bgm.mp3',")
inline = ('<script>/* single-file: embedded cat models + night-voyage recording */\nwindow.__catGLB=' +
          '{' + ','.join('"%s":"%s"' % (k, v) for k, v in cats.items()) + '};\n' +
          'window.__voyageMP3="' + uri(SITE / 'nightvoyage-bgm.mp3', 'audio/mpeg') + '";\n</script>\n')
replace('</head>', inline + '</head>')

out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'site/healing-game-single/index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
size = out.stat().st_size
ext = re.findall(r'''(?:src|href)\s*=\s*["'](?!data:|#|javascript:)[^"'+]+\.(?:js|css|png|jpe?g|mp3|glb|webp)["']''', html)
assert not ext, ext[:5]
assert size <= 24 * 1024 * 1024, size
print(f'single file: {out} {size} bytes ({size / 1048576:.2f} MB)')
