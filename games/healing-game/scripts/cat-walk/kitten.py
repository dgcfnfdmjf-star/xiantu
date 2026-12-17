"""Blender sculpt pass on the split V9.5 shells, before final quantization and IK.

Operate in glTF axes. Keep the UV seams, material slots and separate anatomical
closures created by rig.py. Fit the face to the finished low-poly skin.
The runtime can load the new proportions directly from the mesh.
"""

import sys
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'assets/cats'))
import compact_skin_glb as glb
from cat_atlas import kitten_atlas


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def height(y):
    # Cubic Hermite sections (height, remapped height, slope) from the study.
    knots = np.array(
        [
            [0, 0, 1.13],
            [0.085, 0.094, 0.99],
            [0.21, 0.189, 0.62],
            [0.36, 0.276, 0.57],
            [0.48, 0.358, 0.76],
            [0.56, 0.439, 1.19],
            [0.584, 0.471, 1.47],
            [0.681, 0.619, 1.57],
            [0.812, 0.823, 1.52],
            [0.89, 0.94, 1.5],
        ]
    )
    i = np.searchsorted(knots[1:-1, 0], y)
    y0, f0, s0 = knots[i].T
    y1, f1, s1 = knots[i + 1].T
    t = (y - y0) / (y1 - y0)
    return mix(f0, f1, t * t * (3 - 2 * t)) + (y1 - y0) * (s0 * t * (1 - t) ** 2 + s1 * t * t * (t - 1))


def sculpt(points):
    x, y, z = points.T
    ax = abs(x)
    head = smooth(0.484, 0.618, y)
    belly = smooth(0.12, 0.32, y) * (1 - smooth(0.42, 0.59, y)) * (1 - smooth(0.10, 0.17, z))
    paw = (
        (1 - smooth(0.065, 0.164, y))
        * smooth(0.07, 0.155, z)
        * (1 - smooth(0.137, 0.181, ax))
        * (1 - smooth(0.218, 0.262, z))
    )
    fore = (
        smooth(0.06, 0.125, z)
        * (1 - smooth(0.19, 0.25, z))
        * (1 - smooth(0.12, 0.17, ax))
        * (1 - smooth(0.29, 0.43, y))
    )
    flank = (
        1 + 0.045 * smooth(0.028, 0.12, y) + 0.41 * smooth(0.215, 0.519, y) - 0.053 * smooth(0.444, 0.572, y)
    )
    front = smooth(0.005, 0.126, z) * (1 - smooth(0.105, 0.169, ax)) * (1 - smooth(0.28, 0.545, y))
    X = x * mix(flank, 1.13 + 0.099 * (1 - smooth(0.07, 0.26, y)), front)
    Y = height(y)
    # Fade chest and belly shaping across the flanks so it cannot inflate the back.
    front_z = smooth(-0.05, 0.01, z)
    Z = (
        z * (1 + 0.175 * smooth(0.08, 0.39, y) * front_z)
        + 0.013 * fore
        + (z - 0.165) * 0.09 * paw
        - 0.003 * belly * front_z
    )
    # Blend the compressed pelvis into the rib cage, keeping the seated rump round.
    back_z = smooth(-0.01, -0.15, z)
    tuck = smooth(0.09, 0.26, y) * (1 - smooth(0.32, 0.46, y))
    upper_fill = smooth(0.37, 0.43, y) * (1 - smooth(0.45, 0.52, y))
    Z += (0.028 * tuck - 0.004 * upper_fill) * back_z
    # Broaden the seated curl without moving the buried walking tail socket.
    w = np.minimum(1, smooth(0.21, 0.26, x) + smooth(0.227, 0.277, z) * smooth(0.065, 0.125, x)) * (
        1 - smooth(0.078, 0.146, y)
    )
    r = np.hypot(x - 0.162, z - 0.094)
    X = mix(X, x + 0.003 * smooth(0.17, 0.269, x) + (x - 0.162) * (r - 0.161), w)
    Y = mix(Y, 0.005 + y * 1.18, w)
    Z = mix(Z, z + 0.004 + (z - 0.094) * (r - 0.161) * 0.78, w)

    cheek = np.exp(-(((y - 0.661) / 0.06) ** 2)) * smooth(0.038, 0.14, ax)
    temple = smooth(0.655, 0.733, y) * (1 - smooth(0.747, 0.815, y))
    hx = x * (1.47 + 0.105 * cheek + 0.075 * temple)
    hz = (
        0.080
        + (z - 0.064) * 1.40
        + 0.014 * smooth(0.075, 0.169, z) * smooth(0.636, 0.722, y)
        - 0.019 * smooth(0.179, 0.22, z) * (1 - smooth(0.648, 0.698, y))
    )
    ear = smooth(0.735, 0.804, y) * smooth(0.067, 0.099, ax) * (1 - smooth(0.054, 0.108, z))
    t = np.clip((y - 0.715) / 0.171, 0, 1)
    hx = mix(
        hx,
        np.sign(x) * (0.137 + 0.067 * t + (ax - 0.094 - 0.033 * t) * (1.67 + 0.71 * smooth(0.69, 0.98, t))),
        ear,
    )
    hz = mix(hz, 0.043 + (z - 0.034) * 1.88 + 0.008 * (1 - t), ear)
    Y -= ear * (0.045 * smooth(0.51, 1, t) + 0.008 * smooth(0.86, 1, t))
    Y += 0.012 * cheek * smooth(0.08, 0.145, ax)
    return np.column_stack((mix(X, hx, head), Y, mix(Z, hz, head)))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def relax(pos, normal, faces):
    # Transport normals by the cofactor of the deformation gradient, then
    # relax a welded copy. Averages must cross both UV seams and leg cuts.
    old, first, inv = np.unique(pos, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    p = sculpt(old)
    a, b, c = [sculpt(old + step) - p for step in np.eye(3) * 0.0001]
    n = unit(
        np.einsum(
            'ij,ijk->ik', normal[first], np.stack([np.cross(b, c), np.cross(c, a), np.cross(a, b)], axis=1)
        )
        * 1e8
    )
    tri = inv[faces]
    edges = np.stack([tri, np.roll(tri, 1, axis=1)], axis=-1).reshape(-1, 2)
    i, j = np.unique(np.concatenate([edges, edges[:, ::-1]]), axis=0).T
    y = old[:, 1]
    f = (
        0.37 * smooth(0.07, 0.17, y) * (1 - smooth(0.53, 0.63, y))
        + 0.19 * smooth(0.57, 0.67, y) * (1 - smooth(0.788, 0.872, y))
    )[:, None]
    for _ in range(5):
        w = 1 / np.maximum(0.004, np.linalg.norm(p[i] - p[j], axis=1))
        w /= np.bincount(i, weights=w)[i]

        def mean(v, weights=w):
            out = np.zeros_like(v)
            np.add.at(out, i, weights[:, None] * v[j])
            return out

        p = mix(p, mean(p), f)
        n = unit(mix(n, unit(mean(n)), f * 0.78))
    return p[inv], n[inv]


class Mesh:
    """Small, indexed patches and tapered strokes with smooth vertex normals."""

    def __init__(self):
        self.points, self.triangles, self.uv = [], [], []

    def disc(self, count, rings, sample):
        center = len(self.points)
        for ring in range(rings + 1):
            for i in range(count if ring else 1):
                angle = i * 2 * np.pi / count
                r = ring / rings
                u, v = r * np.cos(angle), r * np.sin(angle)
                self.points.append(sample(u, v, r))
                self.uv.append([u, -v])
                if ring:
                    a = center + 1 + (ring - 1) * count + i
                    b = a + 1 if i + 1 < count else a + 1 - count
                    if ring == 1:
                        self.triangles.append([center, a, b])
                    else:
                        self.triangles.extend([[a - count, a, b], [a - count, b, b - count]])

    def stroke(self, points, radius, count=4):
        path = np.array(points)
        start = len(self.points)
        for i, tangent in enumerate(unit(np.gradient(path, axis=0))):
            a = unit(np.cross(tangent, [0, 0, 1]))
            b = np.cross(tangent, a)
            for j in range(count):
                t = 2 * np.pi * j / count
                self.points.append(path[i] + radius * (np.cos(t) * a + np.sin(t) * b))
                if i:
                    l = start + i * count + j
                    r = start + i * count + (j + 1) % count
                    self.triangles.extend([[l - count, r - count, r], [l - count, r, l]])

    def normals(self):
        points = np.array(self.points)
        i = np.array(self.triangles)
        a, b, c = points[i].transpose(1, 0, 2)
        n = np.zeros_like(points)
        for k in range(3):
            np.add.at(n, i[:, k], np.cross(b - a, c - a))
        return unit(n)


def build(kind, source, output):
    doc, old = glb.parse_glb(source.read_bytes())
    data = bytearray(old)
    joints = [doc['nodes'][i]['name'] for i in doc['skins'][0]['joints']]
    parts = {doc['materials'][p['material']]['name']: p for m in doc['meshes'] for p in m['primitives']}

    def get(index):
        return np.asarray(glb.accessor_values(doc, old, index, normalized=True))

    def store(payload):
        data.extend(bytes(-len(data) % 4))
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(payload)})
        data.extend(payload)
        return len(doc['bufferViews']) - 1

    def put(values, component=5126):
        array = np.asarray(values, dtype={5126: '<f4', 5123: '<u2', 5121: 'u1'}[component])
        if component == 5123:
            array = array.reshape(-1, 1)
        acc = {
            'bufferView': store(array.tobytes()),
            'componentType': component,
            'count': len(array),
            'type': ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][array.shape[1]],
            'min': array.min(0).tolist(),
            'max': array.max(0).tolist(),
        }
        doc['accessors'].append(acc)
        return len(doc['accessors']) - 1

    def detail(name, mesh, colour=None):
        prim = parts[name]
        prim['indices'] = put(mesh.triangles, 5123)
        prim['attributes'] = {'POSITION': put(mesh.points), 'NORMAL': put(mesh.normals())}
        pbr = doc['materials'][prim['material']]['pbrMetallicRoughness']
        if colour:
            pbr['baseColorFactor'] = [*[(v / 255) ** 2.2 for v in bytes.fromhex(colour)], 1]
        return prim['attributes']

    fur = parts['Watercolor fur · runtime atlas']
    attr = fur['attributes']
    original = get(attr['POSITION'])
    faces = get(fur['indices']).reshape(-1, 3).astype(int)
    seat, n = relax(original, get(attr['NORMAL']), faces)
    # Keep the chart layout. Both eyes share a small map with a painted
    # bounce light. The top catchlights are separate, blinkable meshes.
    tex = doc['materials'][fur['material']]['pbrMetallicRoughness']['baseColorTexture']
    image = doc['images'][doc['textures'][tex['index']]['source']]
    view = doc['bufferViews'][image['bufferView']]
    off = view.get('byteOffset', 0)
    jpg = output.with_suffix('.jpg')
    ref = output.with_suffix('.source.jpg')
    ref.write_bytes(old[off : off + view['byteLength']])
    radius = kitten_atlas(kind, original, get(attr['TEXCOORD_0']), faces, ref, jpg)
    image['bufferView'] = store(jpg.read_bytes())
    image['name'] = kind + '-kitten'

    # Keep the validated walking hindquarters and hidden sockets. Shorten
    # the bib and forelegs in the separate, fully extended walking surface.
    def joined(reference, deformed, rim, exterior):
        # The seated closure is tucked into the body. Match the relaxed
        # exterior by the original Walk coordinate, so both copies of every
        # boundary vertex receive the same moving endpoint.
        for i, point in enumerate(reference):
            key = tuple(np.round(point, 5))
            if exterior:
                rim[key] = deformed[i]
            elif key in rim:
                deformed[i] = rim[key]
        return deformed

    chest_rim, arm_rim = {}, {}
    for part in (fur, parts['Anatomical closures • transferred fur']):
        at = part['attributes']
        target = part['targets'][0]
        p = get(at['POSITION'])
        walk = p + get(target['POSITION'])
        names = np.array(joints)[get(at['JOINTS_0'])[:, 0].astype(int)]
        chest = np.isin(names, ['Body', 'Head'])
        front = np.char.startswith(names, 'Front')
        if part is fur:
            at['POSITION'], at['NORMAL'] = put(seat), put(n)
            rest = seat
        else:
            rest = sculpt(p)
            at['POSITION'] = put(rest)
        # A short neck joins the mobile Head to the rotated chest. Keep the
        # face rigid above the chin; no delta between the two expressions.
        x, y, z = walk[chest].T
        swell = smooth(0.22, 0.43, y)
        body = np.column_stack([x * (1 + 0.23 * swell), y, z * (1 + 0.14 * swell)])
        # In the rotated Walk bind +Z is the underside of the chest.
        # Round the bib over both sliding scapulae up to the throat.
        bib = smooth(0.24, 0.41, y) * (1 - smooth(0.454, 0.56, y)) * smooth(-0.015, 0.11, z)
        body[:, 2] += 0.060 * bib
        body[:, 1] -= 0.022 * smooth(0.355, 0.43, y)
        body[:, 1] += 0.050 * smooth(0.43, 0.53, y)
        chest_shape = mix(body, rest[chest], smooth(0.414, 0.585, y)[:, None])
        walk[chest] = joined(walk[chest], chest_shape, chest_rim, part is fur)
        arm = rest[front] if part is fur else sculpt(walk[front])
        walk[front] = joined(walk[front], arm, arm_rim, part is fur)
        target['POSITION'] = put(walk - rest)

    # Retract only the invisible shin basis. The solver regenerates its
    # four corrective targets from the new basis and unchanged ankle sockets.
    shin = parts['Hidden hind shins • approved coat']['attributes']
    shin['POSITION'] = put(sculpt(get(shin['POSITION'])) * 0.66 + [0, 0.066, 0])
    tree = BVHTree.FromPolygons(seat.tolist(), faces.tolist(), all_triangles=True)

    def depth(x, y):
        hit = tree.ray_cast((x, y, 0.6), (0, 0, -1))[0]
        assert hit is not None, (x, y)
        return hit.z

    eyes, glints, nose, lines, whiskers = [Mesh() for _ in range(5)]
    for s in (-1, 1):

        def eye(u, v, r, side=s):
            x, y = (
                side * 0.095 + 0.055 * u,
                0.624 + 0.049 * v + 0.002 * side * u - 0.003 * v * v + 0.001 * u * u,
            )
            return x, y, depth(x, y) + 0.0025 + 0.006 * (1 - r * r)

        eyes.disc(32, 5, eye)

        def glint(u, v, r):
            x, y, z = eye(
                -0.313 + 0.213 * u, 0.315 + 0.224 * v, np.hypot(-0.313 + 0.213 * u, 0.315 + 0.224 * v)
            )
            return x, y, z + 0.0016 + 0.001 * (1 - r * r)

        glints.disc(20, 2, glint)
        arc = []
        for t in np.linspace(0, 1, 8):
            x, y = s * 0.031 * t, 0.533 - 0.007 * np.sin(t * np.pi)
            arc.append([x, y, depth(x, y) + 0.003])
        lines.stroke(arc, 0.00185)
        for j in range(3):
            x, y = 0.081 + 0.008 * j, 0.554 - 0.010 * j
            z = depth(s * x, y) + 0.003
            whiskers.stroke(
                [
                    [
                        s * mix(x, 0.258 - 0.009 * j, t),
                        y + (0.022 - 0.021 * j) * t**1.4,
                        z + 0.010 * t**0.7 - 0.061 * t * t,
                    ]
                    for t in np.linspace(0, 1, 6)
                ],
                0.00094,
            )
        for j in (-1, 1):
            toe = []
            for t in np.linspace(0, 1, 4):
                x, y = s * 0.094 + j * (0.018 - 0.0032 * t), 0.025 + 0.026 * t
                toe.append([x, y, depth(x, y) + 0.0014])
            lines.stroke(toe, 0.00138)
    lines.stroke([[0, y, depth(0, y) + 0.003] for y in (0.546, 0.533)], 0.0017)

    def rose(u, v, r):
        x, y = 0.017 * u * (1 + 0.6 * v), 0.554 + 0.0118 * v - 0.002 * u * u
        return x, y, depth(x, y) + 0.0038 + 0.006 * (1 - r * r)

    nose.disc(18, 3, rose)
    dark = kind == 'black'
    detail('Muted rose nose', nose, 'ea999b' if dark else 'b96665')
    detail('Warm cream whiskers', whiskers, 'f9e8cc')
    attr = detail('Sepia facial detail', lines, 'dba39b' if dark else '744039')
    bones = ['Head' if y > 0.3 else 'FrontPaw.' + ('L' if x < 0 else 'R') for x, y, z in lines.points]
    attr['JOINTS_0'] = put([[joints.index(name), 0, 0, 0] for name in bones], 5121)
    attr['WEIGHTS_0'] = put([[1, 0, 0, 0]] * len(bones))
    detail('Soft eye catchlight', glints, 'ffefcd')
    doc['materials'][parts['Soft eye catchlight']['material']]['emissiveFactor'] = [0.42, 0.35, 0.22]
    attr = detail('Cat eyes · runtime', eyes)
    attr['TEXCOORD_0'] = put(0.5 + radius * np.array(eyes.uv))
    doc['images'].append(
        {
            'name': kind + '-iris',
            'mimeType': 'image/jpeg',
            'bufferView': store(jpg.with_suffix('.iris.jpg').read_bytes()),
        }
    )
    doc['textures'].append(dict(doc['textures'][tex['index']], source=len(doc['images']) - 1))
    iris = {'index': len(doc['textures']) - 1}
    mat = doc['materials'][parts['Cat eyes · runtime']['material']]
    mat['pbrMetallicRoughness'].update(
        baseColorFactor=[0.68, 0.68, 0.68, 1], baseColorTexture=iris, roughnessFactor=0.98
    )
    mat.update(emissiveTexture=iris, emissiveFactor=[0.32, 0.32, 0.32])
    doc['buffers'][0]['byteLength'] = len(data)
    result, _ = glb.compact(glb.write_glb(doc, data), compact_normals=True)
    output.write_bytes(result)


if __name__ == '__main__':
    kind, src, dst = sys.argv[sys.argv.index('--') + 1 :]
    build(kind, Path(src), Path(dst))
