"""Write a compact report beside each generated GLB, before copying to assets."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image

def parse_glb(blob):
    n = int.from_bytes(blob[12:16],'little')
    return json.loads(blob[20:20+n]),blob[28+n:]


def bounds(parts, pose):
    xyz = np.vstack([p[pose] for p in parts])
    return dict(min=xyz.min(axis=0).round(7).tolist(), max=xyz.max(axis=0).round(7).tolist())


def record(model, path):
    data = path.read_bytes()
    # Images and accessor counts are identical before meshopt compression.
    doc, blob = parse_glb(path.with_name(model['kind'] + '-raw.glb').read_bytes())
    sizes = []
    for image in doc['images']:
        view = doc['bufferViews'][image['bufferView']]
        offset = view.get('byteOffset', 0)
        with Image.open(BytesIO(blob[offset:offset + view['byteLength']])) as texture:
            sizes.append(texture.size)
    triangles = {}
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            name = doc['materials'][primitive['material']]['name']
            count = doc['accessors'][primitive['indices']]['count'] // 3
            triangles[name] = triangles.get(name, 0) + count
    bind = model['bind']
    seated = bounds(model['parts'], 'seat')
    report = dict(
        asset=path.stem, generator=doc['asset']['generator'],
        triangles=sum(triangles.values()), triangleBudget=3000, trianglesByMaterial=triangles,
        meshes=len(doc['meshes']), materials=len(doc['materials']), textures=len(doc['textures']),
        textureResolutions=sizes, allImagesEmbedded=True,
        gltfUpAxis='+Y', gltfForwardAxis='+Z', pivot='Ground origin (0,0,0)',
        standBounds=bounds(model['parts'], 'xyz'), seatedBounds=seated,
        height=round(seated['max'][1] - seated['min'][1], 7),
        shoulderJointY=round(bind['FrontUpper.L'][1], 7), hipJointY=round(bind['RearUpper.L'][1], 7),
        bones=len(doc['skins'][0]['joints']), pose='Seat',
        walk=dict(duration=model['duration'], stride=model['stride'], frames=len(model['frames']) - 1),
        glbBytes=len(data), glbSha256=sha256(data).hexdigest())
    path.with_name(path.stem + '-metrics.json').write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    import sys
    from master import KINDS
    work = Path(sys.argv[1])
    for kind in KINDS:
        record(json.loads((work / (kind + '.json')).read_text()), work / (kind + '-cat.glb'))
