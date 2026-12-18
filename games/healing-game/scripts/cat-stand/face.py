"""Keep the approved kitten's face, ear outline and painted UVs in seat space.

The source is the decoded 685a8ea sculpt. Detail patches are polar grids
(eyes, catchlights and nose) and four-sided tubes (whiskers and mouth).
Resample their original rings so all four coats have identical indices.
"""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'assets/cats'))
from compact_skin_glb import accessor_values, parse_glb


def _discs(count, spokes, rings, keep, step=1):
    faces = []
    for i in range(count):
        center = i * (1 + spokes * rings)
        previous = None
        for ring in keep:
            rim = center + 1 + ring * spokes + np.arange(0, spokes, step)
            for j in range(len(rim)):
                if previous is None:
                    faces.append((center, rim[j-1], rim[j]))
                else:
                    faces.extend([(previous[j-1], rim[j-1], rim[j]),
                                  (previous[j-1], rim[j], previous[j])])
            previous = rim
    return np.array(faces)


def _tubes(starts, keep):
    faces = []
    for start in starts:
        for lo, hi in zip(keep, keep[1:]):
            a, b = start + 4*lo, start + 4*hi
            for i in range(4):
                j = (i+1) % 4
                faces.extend([(a+i, a+j, b+j), (a+i, b+j, b+i)])
    return np.array(faces)


def _head(p, t, n, uv):
    # Cut along the original edge loop at the base of the cheeks. Weld UV
    # copies temporarily to get a single oriented contour for the throat.
    t = t[p[t, 1].mean(axis=1) > .45]
    points, first, weld = np.unique(p, axis=0, return_index=True, return_inverse=True)
    triangles = weld[t]
    edges = {(a, b) for tri in triangles for a, b in zip(tri, np.roll(tri, -1))}
    boundary = sorted((b, a) for a, b in edges if (b, a) not in edges)
    keys, rim = np.unique(boundary, return_inverse=True)
    assert len(boundary) == len(keys) == 31
    rim = rim.reshape(-1, 2)

    # Ease the rim under the cheekbone, leaving the upper head undisturbed.
    blend = np.clip((.48 - p[:, 1:2]) / .035, 0, 1)
    blend = blend**2 * (3 - 2*blend)
    radial = p[:, [0, 2]] - [0, .06]
    radius = np.linalg.norm(radial, axis=1, keepdims=True)
    direction = radial / np.maximum(radius, 1.e-9)
    p[:, [0, 2]] -= blend * np.maximum(radius - .112, 0) * direction
    down = np.column_stack((direction[:, 0], np.full(len(p), -1.65), direction[:, 1]))
    n = n*(1-blend) + down/np.linalg.norm(down, axis=1, keepdims=True)*blend

    # Duplicate only the rim for the separate planar UV island in coat.py.
    # Its positions and shading normals match the existing fur exactly.
    ids = first[keys]
    cap = np.vstack([p[ids], [0, .424, .06]])
    cap_normal = np.vstack([n[ids], [0, -1, 0]])
    cap_uv = (cap[:, [0, 2]] - [0, .06])*3.1 + [2.5, .5]
    fan = np.column_stack((rim, np.full(len(keys), len(keys)))) + len(p)
    return (np.vstack((p, cap)), np.vstack((t, fan)),
            np.vstack((n, cap_normal)), np.vstack((uv, cap_uv)))


def read(path):
    """Return material -> (xyz, triangles, normals, UV or None), +Y up, +Z forward."""
    doc, binary = parse_glb(Path(path).read_bytes())
    result = {}
    # In this sculpt the inverse head transform is baked into each rigid
    # detail node. All POSITION streams are already in model coordinates.
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            name = doc['materials'][prim['material']]['name']
            if name.startswith(('Anatomical closures', 'Hidden hind shins')):
                continue
            def attr(key):
                return np.array(accessor_values(doc, binary, prim['attributes'][key], True))
            p, n = attr('POSITION'), attr('NORMAL')
            uv = attr('TEXCOORD_0') if 'TEXCOORD_0' in prim['attributes'] else None
            if name.startswith('Watercolor fur'):
                t = np.array(accessor_values(doc, binary, prim['indices'])).reshape(-1, 3)
                p, t, n, uv = _head(p, t, n, uv)
            elif name.startswith('Cat eyes'):
                t = _discs(2, 32, 5, [1, 3, 4], 2)
            elif name == 'Soft eye catchlight':
                t = _discs(2, 20, 2, [1])
            elif name == 'Muted rose nose':
                t = _discs(1, 18, 3, [1, 2])
            elif name == 'Sepia facial detail':
                # Mouth arcs and philtrum. The other strips were old toe lines.
                t = np.vstack((_tubes([0, 64], [0, 2, 4, 5, 7]), _tubes([128], [0, 1])))
            elif name == 'Warm cream whiskers':
                t = _tubes(range(0, 144, 24), [0, 1, 3, 5])
            else:
                raise ValueError(f'Unrecognized face material: {name}')
            ids, triangles = np.unique(t, return_inverse=True)
            normals = n[ids]
            normals /= np.linalg.norm(normals, axis=1, keepdims=True)
            result[name] = (p[ids], triangles.reshape(-1, 3), normals, uv[ids] if uv is not None else None)
    return result
