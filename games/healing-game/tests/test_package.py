"""Validate V9.5's local cat assets, recording and deterministic release."""
from pathlib import Path
import hashlib
import json
import re
import struct
import subprocess
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
ZIP = ROOT / 'releases/healing-game-v9.5-tencent.zip'
KINDS = ('orange', 'calico', 'black', 'tabby')

class Package(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run(['python3', str(ROOT / 'scripts/build.py')], check=True)
        # The ZIP carries the frozen V9.5 HTML; the working site adds the V9.6 level-2 cutscene scaffold.
        cls.html = (ROOT / 'site/healing-game-v9.5-baseline/index.html').read_bytes()
        cls.site = (ROOT / 'site/healing-game/index.html').read_bytes()

    def test_independent_folder_and_crc(self):
        with zipfile.ZipFile(ZIP) as z:
            self.assertEqual(z.namelist(), ['healing-game/index.html', 'healing-game/nightvoyage-bgm.mp3'] + ['healing-game/cats/' + kind + '-cat.glb' for kind in KINDS])
            self.assertEqual(z.read('healing-game/nightvoyage-bgm.mp3'), (ROOT / 'assets/nightvoyage-bgm.mp3').read_bytes())
            for kind in KINDS:
                name = 'cats/' + kind + '-cat.glb'
                self.assertEqual(z.read('healing-game/' + name), (ROOT / 'assets' / name).read_bytes())
                self.assertEqual(z.read('healing-game/' + name), (ROOT / 'site/healing-game' / name).read_bytes())
            self.assertIsNone(z.testzip())
            self.assertEqual(z.read(z.namelist()[0]), self.html)

    def test_recording_identity(self):
        asset = (ROOT / 'site/healing-game/nightvoyage-bgm.mp3').read_bytes()
        self.assertEqual(len(asset), 2161729)
        self.assertEqual(hashlib.sha256(asset).hexdigest(), '19a90003e4b3b45c075b4c1da5a81341fddac954397d481e680a6ea3c1a5cb31')

    def test_version_and_checksum(self):
        self.assertIn('月汐莲湾 V9.5'.encode(), self.html)
        self.assertIn(b'name="garden-version" content="9.5.0"', self.html)
        self.assertIn('V9.5 · 月汐莲湾'.encode(), self.html)
        self.assertEqual(ZIP.with_name('healing-game-v9.5-SHA256SUMS.txt').read_text().split()[0], hashlib.sha256(ZIP.read_bytes()).hexdigest())

    def test_all_inline_scripts_parse(self):
        self.assertEqual(len(re.findall(r'<script[^>]*>([\s\S]*?)</script>', self.html.decode())), 19)
        scripts = re.findall(r'<script[^>]*>([\s\S]*?)</script>', self.site.decode())
        # V9.5's 19, the five films and their five scores, the working
        # player's focus, persistence, instrument worker and target controls,
        # the level-6 chapter, cutscene and its score, the holo keepsake cards and level 7 (鸢鸢春信).
        self.assertEqual(len(scripts), 38)
        with tempfile.TemporaryDirectory() as tmp:
            for i, script in enumerate(scripts):
                path = Path(tmp) / f'{i}.js'
                path.write_text(script)
                subprocess.run(['node', '--check', str(path)], check=True, capture_output=True)

    def test_no_remote_assets(self):
        # URLs in the embedded MIT library comments are not network assets.
        for html in (self.html, self.site):
            markup = re.sub(r'<script[^>]*>[\s\S]*?</script>', '', html.decode())
            self.assertFalse(re.search(r'(?:src|href)=["\'](?:https?:)?//', markup))

    def test_cats_embedded_and_mobile_budget(self):
        total_bytes = 0
        for kind in KINDS:
            asset = (ROOT / 'assets/cats' / (kind + '-cat.glb')).read_bytes()
            total_bytes += len(asset)
            self.assertEqual(struct.unpack_from('<III', asset), (0x46546C67, 2, len(asset)))
            length, chunk = struct.unpack_from('<II', asset, 12)
            self.assertEqual(chunk, 0x4E4F534A)
            data = json.loads(asset[20:20 + length])
            # Core skinning with the locally bundled official meshopt decoder.
            self.assertLessEqual(set(data.get('extensionsRequired', [])), {'KHR_mesh_quantization', 'EXT_meshopt_compression'})
            self.assertTrue(data.get('skins'), 'walking cats must retain their deformation rig')
            self.assertEqual([clip.get('name') for clip in data.get('animations', [])], ['Walk'])
            self.assertTrue(data['animations'][0].get('channels'))
            self.assertTrue(data['images'])
            self.assertTrue(all('bufferView' in image and 'uri' not in image for image in data['images']))
            self.assertTrue(all('uri' not in buffer for buffer in data['buffers']))
            triangles = 0
            for mesh in data['meshes']:
                for primitive in mesh['primitives']:
                    self.assertEqual(primitive.get('mode', 4), 4)
                    triangles += data['accessors'][primitive['indices']]['count'] // 3
            self.assertGreater(triangles, 0)
            # Keep the optimized runtime mesh; the retained 35k source is Blender-only.
            self.assertLessEqual(triangles, 7500)
        # Keep the animated cats close to the 1,149,404-byte seated baseline.
        self.assertLess(total_bytes, 1_200_000)

    def test_working_site_cutscene_stays_out_of_release(self):
        module = (ROOT / 'src/l2-cutscene.js').read_bytes()
        self.assertIn(module, self.site)
        self.assertIn(b'name="garden-working" content="9.6-l2-cutscene"', self.site)
        # V9.7 (level 7 鸢鸢春信) bumps the working site's visible version and its meta; the release stays 9.5.0.
        self.assertIn(b'name="garden-version" content="9.7.0"', self.site)
        self.assertIn('<title>暮色浮岛 · 鸢鸢春信 V9.7</title>'.encode(), self.site)
        self.assertIn(b'name="garden-version" content="9.5.0"', self.html)
        self.assertIn('<title>暮色浮岛 · 月汐莲湾 V9.5</title>'.encode(), self.html)
        self.assertNotIn(b'__l2Cutscene', self.html)
        self.assertIn((ROOT / 'src/l1-cutscene.js').read_bytes(), self.site)
        self.assertNotIn(b'__l1Cutscene', self.html)
        self.assertIn((ROOT / 'src/l3-cutscene.js').read_bytes(), self.site)
        self.assertEqual(self.site.count(b"if (query('cutscene') !== 'l3') return;"), 1)
        self.assertNotIn(b'__l3', self.html)
        self.assertIn((ROOT / 'src/l4-cutscene.js').read_bytes(), self.site)
        self.assertIn((ROOT / 'src/l4-cutscene-music.js').read_bytes(), self.site)
        self.assertLess(self.site.index((ROOT / 'src/l3-cutscene-music.js').read_bytes()), self.site.index((ROOT / 'src/l4-cutscene-music.js').read_bytes()))  # it borrows the level-3 celesta
        self.assertEqual(self.site.count(b"if (query('cutscene') !== 'l4') return;"), 1)
        self.assertNotIn(b'__l4', self.html)
        self.assertIn((ROOT / 'src/l5-cutscene.js').read_bytes(), self.site)
        self.assertEqual(self.site.count(b"if (query('cutscene') !== 'l5') return;"), 1)
        self.assertIn((ROOT / 'src/l5-cutscene-music.js').read_bytes(), self.site)
        self.assertLess(self.site.index((ROOT / 'src/l4-cutscene-music.js').read_bytes()), self.site.index((ROOT / 'src/l5-cutscene-music.js').read_bytes()))  # after the level-3/4 scores (it borrows the level-3 celesta)
        self.assertNotIn(b'__l5', self.html)
        self.assertNotIn(b'garden-working', self.html)
        # Level 6 (雪灯归林) lives only in the working site.
        # The level-6 cutscene hook adds one line (naming __l6Cutscene) inside the chapter; without it the chapter is verbatim.
        # The holo-card hook (holo-card-v96.py) wraps showEnding in one line naming __holoCards and renames the original showEnding0;
        # l7-chapter-v97.py adds one line (springFromSnow: the level-6 card's way on to level 7).
        self.assertIn((ROOT / 'src/snow-chapter.js').read_bytes(), b'\n'.join(l for l in self.site.split(b'\n') if b'__l6Cutscene' not in l and b'__holoCards' not in l and b'springFromSnow' not in l).replace(b'function showEnding0(', b'function showEnding('))
        self.assertIn((ROOT / 'src/holo-card.js').read_bytes(), self.site)
        self.assertNotIn(b'__holoCards', self.html)
        self.assertNotIn(b'HoloRules', self.html)
        self.assertIn((ROOT / 'src/l6-cutscene.js').read_bytes(), self.site)
        self.assertEqual(self.site.count(b"if (query('cutscene') !== 'l6') return;"), 1)
        self.assertNotIn(b'__l6', self.html)
        self.assertIn((ROOT / 'src/snow-rules.js').read_bytes(), self.site)
        self.assertLess(self.site.index((ROOT / 'src/snow-rules.js').read_bytes()), self.site.index(b'window.SnowRules.normalize(null)'))
        self.assertNotIn(b'SnowChapter', self.html)
        self.assertNotIn(b'SnowRules', self.html)
        self.assertNotIn(b'snowlantern', self.html)

    def test_reproducible_release(self):
        before = ZIP.read_bytes()
        subprocess.run(['python3', str(ROOT / 'scripts/build.py')], check=True)
        self.assertEqual(before, ZIP.read_bytes())

if __name__ == '__main__':
    unittest.main()
