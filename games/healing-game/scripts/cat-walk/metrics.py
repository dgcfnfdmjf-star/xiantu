"""Measure the shipped, decoded kittens. Run from a Git checkout with Node."""

import hashlib
import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'assets/cats'
REPO = ROOT.parents[3]
sys.path.insert(0, str(ROOT))
import compact_skin_glb as glb

REFERENCE = '8812ff565b29a0f57bdcb80698f6c8b950ca3965'
DECODE = """
const { ready, unpackGLB } = require('./tests/decode-cat-glb.cjs');
ready.then(() => process.stdout.write(unpackGLB(require('fs').readFileSync(0))));
"""


def read_image(doc, binary, image):
    view = doc['bufferViews'][image['bufferView']]
    start = view.get('byteOffset', 0)
    jpeg = binary[start : start + view['byteLength']]
    assert image['mimeType'] == 'image/jpeg' and jpeg.startswith(b'\xff\xd8')
    offset = jpeg.index(b'\xff\xc0')
    height, width = struct.unpack_from('>HH', jpeg, offset + 5)
    return [width, height]


def measure(kind):
    raw = (ROOT / f'{kind}-cat.glb').read_bytes()
    decoded = subprocess.check_output(['node', '-e', DECODE], input=raw, cwd=ROOT)
    doc, binary = glb.parse_glb(decoded)
    old = json.loads(
        subprocess.check_output(
            ['git', 'show', f'{REFERENCE}:games/healing-game/assets/cats/{kind}-cat-metrics.json'], cwd=REPO
        )
    )
    parts = {doc['materials'][p['material']]['name']: p for mesh in doc['meshes'] for p in mesh['primitives']}
    triangles = {name: doc['accessors'][p['indices']]['count'] // 3 for name, p in parts.items()}
    nodes = {n['name']: n for n in doc['nodes'] if 'name' in n}
    facts = next(n['extras'] for n in doc['nodes'] if 'catWalkStride' in n.get('extras', {}))

    def points(name):
        attr = parts[name]['attributes']['POSITION']
        return np.asarray(glb.accessor_values(doc, binary, attr, normalized=True))

    def patch(name):
        p = points(name)
        return np.ptp(p[p[:, 0] > 0, :2], axis=0).tolist()

    fur = points('Watercolor fur · runtime atlas')
    x, y, z = fur.T
    height = np.ptp(y)
    # The fused jaw has no hard edge. Track the lowest forward centre point
    # and the dome between the ears. Mirror the hip opposite the curled tail.
    crown = y[(abs(x) < 0.087) & (y > 0.78)].max()
    chin = y[(abs(x) < 0.06) & (y > 0.415) & (z > 0.216)].min()
    cheeks = np.ptp(x[(y > 0.47) & (y < 0.818)])
    hips = -2 * x[(x < 0) & (y < 0.24) & (z < 0.105)].min()
    foreleg = nodes['FrontUpper.L']['translation'][1] - nodes['FrontPaw.L']['translation'][1]
    # The eye centre vertex is the first vertex in each fitted patch.
    eye = points('Cat eyes · runtime')
    report = {
        'asset': kind + '-cat',
        'generator': 'Blender kitten sculpt and Walk IK, bounded quantization, meshopt 1.3.0',
        'blenderVersion': '4.3.2',
        'triangles': sum(triangles.values()),
        'triangleBudget': 7500,
        'trianglesByMaterial': triangles,
        'meshes': len(doc['meshes']),
        'drawCalls': len(parts),
        'materials': len(doc['materials']),
        'textures': len(doc['textures']),
        'images': len(doc['images']),
        'textureResolutions': [read_image(doc, binary, image) for image in doc['images']],
        'allImagesEmbedded': all('bufferView' in image for image in doc['images']),
        'gltfUpAxis': '+Y',
        'gltfForwardAxis': '+Z',
        'pivot': 'Ground origin (0,0,0)',
        'seatedBounds': {'min': fur.min(0).tolist(), 'max': fur.max(0).tolist()},
        'height': height,
        'landmarks': {
            'crownY': crown,
            'chinY': chin,
            'crownToChinFraction': (crown - chin) / height,
            'cheekWidth': cheeks,
            'hipWidth': hips,
            'cheekToHipRatio': cheeks / hips,
            'eyeWidthHeight': patch('Cat eyes · runtime'),
            'eyeCenterXY': eye[len(eye) // 2, :2].tolist(),
            'catchlightWidthHeight': patch('Soft eye catchlight'),
            'forelegPivotHeightFraction': foreleg / height,
            'forepawWidth': np.ptp(x[(x < 0) & (y < 0.094) & (z > 0.155)]),
        },
        'glbBytes': len(raw),
        'glbSha256': hashlib.sha256(raw).hexdigest(),
        'sourcePalette': old['palette'],
        'animation': {
            'clip': doc['animations'][0]['name'],
            'durationSeconds': facts['catWalkDuration'],
            'stride': facts['catWalkStride'],
            'stanceFraction': facts['catWalkStanceFraction'],
            'radius': facts['catWalkRadius'],
            'joints': len(doc['skins'][0]['joints']),
            'defaultPose': 'Seated kitten with morph weights zero',
        },
        'approvedStaticSource': {
            'commit': REFERENCE,
            'glbBytes': old['glbBytes'],
            'glbSha256': old['glbSha256'],
            'triangles': old['triangles'],
            'sourceTriangles': old['sourceTriangles'],
            'originalAtlasSha256': old['uvBake']['atlasSha256'],
        },
        'preservation': {
            'originalFurTriangles': 5254,
            'originalImageBytesUnchanged': False,
            'eyesAndCatchlightsRetained': False,
            'positionQuantizationMaxError': 0.5 / 32767,
            'uvQuantizationMaxError': 0.5 / 65535,
        },
        'render': {'engine': 'Cycles CPU', 'samples': 32, 'resolution': [768, 768]},
        'license': old['license'],
    }
    (ROOT / f'{kind}-cat-metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(kind, report['triangles'], len(raw), report['glbSha256'])


if __name__ == '__main__':
    for coat in ('orange', 'calico', 'black', 'tabby'):
        measure(coat)
