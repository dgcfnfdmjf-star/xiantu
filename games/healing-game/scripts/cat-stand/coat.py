"""Relax the standing kitten's tube charts and bake the complete coat in glTF UVs."""
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.special import expit


# glTF has its texture origin at the upper left. Tile boundaries fall on JPEG blocks.
SIZE, FACE = 1024, 640
TILES = {
    'Rear.L': (640, 0, 192, 248), 'Rear.R': (832, 0, 192, 248),
    'Front.L': (640, 248, 192, 216), 'Front.R': (832, 248, 192, 216),
    'Neck': (640, 464, 320, 176), 'Chin': (960, 464, 64, 64),
    'Torso': (0, 640, 544, 384), 'Tail': (544, 640, 160, 384),
    'FrontPaw.L': (704, 640, 320, 96), 'FrontPaw.R': (704, 736, 320, 96),
    'RearPaw.L': (704, 832, 320, 96), 'RearPaw.R': (704, 928, 320, 96),
}
# sRGB, sampled from the corresponding kitten washes in the seated source.
# Columns: main coat, soft underside, dark ink.
COLOURS = {
    'orange': ((246, 162, 88), (255, 223, 183), (206, 98, 39)),
    'tabby': ((176, 153, 128), (233, 218, 197), (84, 62, 51)),
    'calico': ((249, 232, 217), (254, 244, 234), (59, 48, 55)),
    'black': ((64, 58, 72), (85, 76, 91), (50, 44, 57)),
}


def _face_texture(path):
    data = Path(path).read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    mat = next(m for m in gltf['materials'] if m['name'].startswith('Watercolor fur'))
    texture = gltf['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]
    view = gltf['bufferViews'][gltf['images'][texture['source']]['bufferView']]
    start = 28 + size + view.get('byteOffset', 0)
    return Image.open(BytesIO(data[start:start + view['byteLength']])).convert('RGB')


def head_uv(uv):
    """Keep the approved head layout, with a dedicated chart for the new chin cap."""
    uv = np.asarray(uv)
    x, y, w, h = TILES['Chin']
    cap = [x+6, y+6] + (uv - [2, 0]) * [w-12, h-12]
    return np.where(uv[:, :1] >= 2, cap, uv * FACE) / SIZE


def _relax(xyz, seat, uv):
    """Minimize stretch along each ring, retaining ordered, noncrossing rows.

    A single atlas must fit both the standing bind and curled rest shape. Fit the
    edge lengths to both poses, with standing weighted more heavily. Use common
    vertical spacing around the ring so bends cannot fold the inside of a knee.
    """
    def distance(a, b):
        return (.8 * np.linalg.norm(xyz[a] - xyz[b], axis=-1) +
                .2 * np.linalg.norm(seat[a] - seat[b], axis=-1))

    result = np.zeros_like(uv, dtype=float)
    levels = np.unique(uv[:, 1])
    rows = []
    for v in levels:
        idx = np.flatnonzero(uv[:, 1] == v)
        rows.append(idx[np.argsort(uv[idx, 0])])
    # Each strip has a duplicated U seam and one pole at either end.
    rings = np.stack(rows[1:-1])
    edges = distance(rings[:, :-1], rings[:, 1:])
    girth = edges.sum(axis=1, keepdims=True)
    arc = np.cumsum(edges, axis=1) / girth
    u = np.column_stack((np.zeros(len(rings)), arc))
    # Taper the chart near the poles, regularized to avoid long skinny UV fans.
    width = .38 + .62 * girth / girth.max()
    result[rings, 0] = .5 + (u - .5) * width
    result[rows[0], 0] = result[rows[-1], 0] = .5
    rise = np.array([distance(a, b).mean() for a, b in zip(rows, rows[1:])])
    v = np.r_[0., np.cumsum(rise)] / rise.sum()
    for row, t in zip(rows, v):
        result[row, 1] = t
    return result


def _paint(kind, name, points, along):
    """Evaluate one continuous pigment field on the outside and inside surfaces."""
    x, y, z = points.T
    base, cream, ink = np.asarray(COLOURS[kind])
    colour = np.broadcast_to(base, points.shape).astype(float)

    def paint(rgb, amount):
        colour[:] += (rgb - colour) * amount[:, None]

    # Warm bib and tapered belly. The same field continues onto the inner thighs.
    width = .077 + .018 * np.sin(7*z + 1) + .003 * np.sin(92*y + 33*x)
    chest = expit((z-.226)*70) * expit((.51-y)*40)
    belly = expit((.247-y)*54) * expit((z+.318)*42)
    light = expit((width-abs(x))*95) * np.maximum(chest, belly)
    light *= expit((y-.106)*58)
    feet = expit((.069-y)*67) * np.where(z > 0, .46, .20)
    paint(cream, np.maximum(.86*light, feet))

    # Soft edges and broken brush strokes in model space cross each UV seam.
    wash = (np.sin(33*x + 4*np.sin(14*y) + 17*z) +
            np.sin(49*y + 12*z) + np.sin(81*z + 17*x)) / 3
    if kind in ('orange', 'tabby'):
        if name == 'Tail':
            bands = [(.24, .041), (.414, .038), (.59, .042), (.758, .035), (.92, .044)]
            mark = np.maximum.reduce([np.exp(-((along-t)/w)**2) for t, w in bands])
            mark = np.maximum(.79*mark, .74*expit((along-.93)*100))
        else:
            # Four tapered flank stripes branch from a diffuse dorsal stripe.
            mark = .32*np.exp(-(x/.046)**2) * expit((y-.377)*76)
            for center, low, phase in [(-.242, .306, 1.), (-.121, .243, 2.1),
                                       (-.025, .273, -.8), (.09, .291, 1.9)]:
                curve = center + .027*np.sin(17*y+phase) + .018*np.sin(14*x+phase)
                width = .008 + .015*expit((y-.34)*43)
                stroke = np.exp(-((z-curve)/width)**2)*expit((y-low)*65)
                mark = np.maximum(mark, .61*stroke)
            mark *= expit((.207-z)*38)
            if name.startswith(('Rear.', 'Front.')):
                # Fine cuffs follow the leg around to its inner side.
                line = y - .009*np.sin(z*32 + x*16)
                cuff = np.exp(-((line-.148)/.013)**2) + .7*np.exp(-((line-.107)/.011)**2)
                mark = np.maximum(mark, .275*cuff)
        paint(ink, mark*(.89+.10*wash))
    elif kind == 'calico':
        def patch(center, radius):
            q = (points-center)/radius
            r = np.linalg.norm(q, axis=1)
            return expit((1-r + .048*np.sin(x*71+z*18)*np.sin(y*63)+.025*wash)*32)
        ginger = np.maximum(patch([-.136, .389, .11], [.123, .146, .142]),
                            patch([.166, .308, -.211], [.115, .115, .124]))
        dark = np.maximum(patch([-.095, .415, -.174], [.136, .122, .161]),
                          patch([.137, .389, .109], [.094, .117, .126]))
        if name == 'Tail':
            ginger = expit((along-.095)*56)
            dark = expit((along-.753)*67)
        paint([225, 137, 63], ginger)
        paint(ink, dark)

    grain = np.sin(x*1421 + np.sin(z*377))*np.sin(y*1193 + z*837)
    colour += (6.9*wash + 1.7*grain)[:, None]
    return np.clip(np.rint(colour), 0, 255).astype(np.uint8)


def _tile(kind, name, xyz, seat, triangles, uv):
    x, y, w, h = TILES[name]
    coords = 7 + _relax(xyz, seat, uv) * [w-14, h-14]
    valid = np.zeros((h, w), dtype=bool)
    points = np.zeros((h, w, 3))
    for face in triangles:
        tri = coords[face]
        x0, y0 = np.floor(tri.min(axis=0)).astype(int)
        x1, y1 = np.ceil(tri.max(axis=0)).astype(int)
        a, b, c = tri
        ax, ay = a-c
        bx, by = b-c
        det = ax*by - bx*ay
        if abs(det) < 1e-6:
            raise ValueError(f'{name}: collapsed UV triangle {face}')
        yy, xx = np.ogrid[y0:y1, x0:x1]
        dx, dy = xx+.5-c[0], yy+.5-c[1]
        u, v = (by*dx-bx*dy)/det, (ax*dy-ay*dx)/det
        inside = (u >= -1e-8) & (v >= -1e-8) & (u+v <= 1+1e-8)
        block = np.s_[y0:y1, x0:x1]
        sample = np.stack((u, v, 1-u-v), axis=-1) @ xyz[face]
        conflict = valid[block] & inside
        if conflict.any() and np.linalg.norm(points[block][conflict]-sample[conflict], axis=1).max() > 1e-5:
            raise ValueError(f'{name}: UV overlap')
        points[block][inside] = sample[inside]
        valid[block] |= inside
    tile = np.empty((h, w, 3), dtype=np.uint8)
    along = (np.nonzero(valid)[0]+.5-7)/(h-14)
    tile[valid] = _paint(kind, name, points[valid], along)
    # Pad each chart independently before JPEG encoding and mip generation.
    nearest = distance_transform_edt(~valid, return_distances=False, return_indices=True)
    return tile[tuple(nearest)], (coords+[x, y])/SIZE


def bake(kind, path, charts):
    """Return the self-contained JPEG, head UV transform and packed tube UVs."""
    atlas = np.empty((SIZE, SIZE, 3), dtype=np.uint8)
    atlas[:] = COLOURS[kind][0]
    atlas[:FACE, :FACE] = _face_texture(path).resize((FACE, FACE), Image.Resampling.LANCZOS)
    mapped = []
    for chart in charts:
        x, y, w, h = TILES[chart[0]]
        pixels, uv = _tile(kind, *chart)
        atlas[y:y+h, x:x+w] = pixels
        mapped.append(uv)
    image = Image.fromarray(atlas)
    for quality in (86, 82, 78, 74, 70):
        data = BytesIO()
        image.save(data, 'JPEG', quality=quality, optimize=True)
        if data.tell() <= 65_000:
            break
    return data.getvalue(), head_uv, mapped
