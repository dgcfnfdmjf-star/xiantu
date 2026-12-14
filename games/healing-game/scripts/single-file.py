"""One self-contained HTML of the working site, for opening straight from a phone's file manager / QQ.

  python3 games/healing-game/scripts/single-file.py [out.html]

Reads site/healing-game/index.html (run scripts/build.py first) and embeds all external runtime assets:
  - chunks/*.js as <script type="text/plain" data-chunk="<id>"> tags (evaluated synchronously by chunk-loader.js)
  - cats/*.glb as data URIs in window.__catGLB
  - nightvoyage-bgm.mp3 as a data URI in window.__voyageMP3
  - l7/*.png and l7/*.mp3 as data URIs in window.__l7Data
Default output: site/healing-game-single/index.html. Fails if the result is over 24 MB or still references a file."""
from pathlib import Path
import base64
import json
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
l7_dir = SITE / 'l7'
l7_art = {p.name[3:-4].replace('-', '_'): uri(p, 'image/png') for p in sorted(l7_dir.glob('l7-*.png'))}
l7_audio = {k: uri(l7_dir / f'l7-{k}.mp3', 'audio/mpeg') for k in ('bgm', 'wind', 'clear')}

chunks_dir = SITE / 'chunks'
chunk_tags = []
for p in sorted(chunks_dir.glob('*.js')):
    # Escape </script> defensively so HTML parser never terminates the plain-text tag early.
    code = p.read_text().replace('</script', '<\\/script')
    chunk_tags.append(f'<script type="text/plain" data-chunk="{p.stem}">\n{code}\n</script>')

inline = (
    '<script>/* single-file: embedded cat models, night-voyage recording, and L7 media */\n'
    'window.__catGLB=' + json.dumps(cats) + ';\n'
    'window.__voyageMP3=' + json.dumps(uri(SITE / 'nightvoyage-bgm.mp3', 'audio/mpeg')) + ';\n'
    'window.__l7Data=' + json.dumps({'art': l7_art, 'audio': l7_audio}) + ';\n'
    '</script>\n'
    + '\n'.join(chunk_tags) + '\n'
)
replace('</head>', inline + '</head>')

out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'site/healing-game-single/index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
size = out.stat().st_size
ext = re.findall(r'''(?:src|href)\s*=\s*["'](?!data:|#|javascript:)[^"'+]+\.(?:js|css|png|jpe?g|mp3|glb|webp)["']''', html)
assert not ext, ext[:5]
assert size <= 24 * 1024 * 1024, size
print(f'single file: {out} {size} bytes ({size / 1048576:.2f} MB)')
