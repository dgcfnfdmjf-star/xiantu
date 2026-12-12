"""Tessellate the moving coat in posed space. The GLB and the game share the rig."""
import json
from pathlib import Path
import subprocess

import numpy as np


def walk_matrices(asset, bone_names):
    sampler = Path(__file__).with_name('sample_kitten_walk.cjs')
    frames = json.loads(subprocess.check_output(['node', sampler, asset]))
    return np.array([[f[b] for b in bone_names] for f in frames]).reshape(-1, len(bone_names), 4, 4)[:, :, :3]


def pack_weights(influences):
    joints = np.argsort(-influences, axis=1, kind='stable')[:, :4]
    values = np.take_along_axis(influences, joints, axis=1)
    values *= 255 / values.sum(axis=1, keepdims=True)
    packed = np.floor(values).astype(int)
    order = np.argsort(packed-values, axis=1, kind='stable')
    for i, total in enumerate(packed.sum(axis=1)):
        packed[i, order[i, :255-total]] += 1
    return joints.astype(np.uint8), packed.astype(np.uint8)


def fit_bind(matrices, points):
    rotation = matrices[:, :, :, :3]
    target = points - matrices[:, :, :, 3]
    lhs = np.einsum('feij,feik->ejk', rotation, rotation)
    rhs = np.einsum('feij,fei->ej', rotation, target)
    return np.linalg.solve(lhs, rhs[:, :, None]).squeeze(-1)


def fair_joints(edges, dense, frames, seat, matrices):
    # Smooth the deformed patch *and* its influences with the same stencil.
    # This respects the distance between neighbors in the standing coat,
    # including edges that stretch or compress as the leg unfolds.
    a, b = np.vstack((edges, edges[:, ::-1])).T
    length = np.linalg.norm(frames[:, a]-frames[:, b], axis=2).mean(axis=0)
    factor = 1 / np.maximum(length, .008)
    factor /= np.bincount(a, weights=factor)[a]
    # Feather the smoothing into the soles and collar. A hard height cutoff
    # leaves a visible ridge around the wrist when the pad rotates.
    def smoothstep(x):
        t = np.clip(x, 0, 1)
        return t*t*(3-2*t)

    variation = np.bincount(a, weights=factor * np.abs(dense[a] - dense[b]).sum(axis=1))
    y = seat[:, 1]
    mask = smoothstep(variation/.075) * smoothstep((y-.01)/.065) * smoothstep((.47-y)/.055)
    amount = .55*mask[:, None]
    samples = np.concatenate((dense, frames.transpose(1,0,2).reshape(len(seat), -1)), axis=1)
    for _ in range(5):
        nearby = np.zeros_like(samples)
        np.add.at(nearby, a, factor[:, None]*samples[b])
        samples += amount*(nearby-samples)
    bones = dense.shape[1]
    joints, weights = pack_weights(samples[:, :bones])
    transforms = np.einsum('fvqij,vq->fvij', matrices[:, joints], weights/255)
    target = samples[:, bones:].reshape(len(seat), -1, 3).transpose(1,0,2)
    return joints, weights, fit_bind(transforms, target)


def split_faces(triangles, midpoints):
    out = []
    for triangle, mids in zip(triangles, midpoints):
        count = np.count_nonzero(mids >= 0)
        if count == 0:
            out.append(triangle)
        elif count == 3:
            a, b, c = triangle
            ab, bc, ca = mids
            out.extend(((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)))
        else:
            # Rotate to put a single split on AB or the single unsplit edge on CA.
            i = np.flatnonzero(mids >= 0)[0] if count == 1 else (np.flatnonzero(mids < 0)[0]+1) % 3
            a, b, c = np.roll(triangle, -i)
            ab, bc, _ = np.roll(mids, -i)
            if count == 1:
                out.extend(((a, ab, c), (ab, b, c)))
            else:
                out.extend(((a, ab, c), (ab, b, bc), (ab, bc, c)))
    return np.array(out, dtype='<u2')


def refine_walk(tri, seat, bind, normals, joints, weights, matrices):
    # A nearly flat patch of seated fur can become a long unsupported triangle
    # when the kitten stands. Spend vertices there and keep the rigid spans.
    fair = True
    while True:
        per_face = np.stack((tri, np.roll(tri, -1, axis=1)), axis=-1)
        edges, incidence = np.unique(np.sort(per_face.reshape(-1, 2), axis=1), axis=0, return_inverse=True)
        a, b = edges.T
        dense = np.zeros((len(seat), matrices.shape[1]))
        np.add.at(dense, (np.arange(len(seat))[:, None], joints), weights / 255)
        transforms = np.einsum('vb,fbij->fvij', dense, matrices, optimize=True)
        frames = (transforms[:, :, :, :3] @ bind[None, :, :, None]).squeeze(-1) + transforms[:, :, :, 3]
        if fair:
            joints, weights, bind = fair_joints(edges, dense, frames, seat, matrices)
            fair = False
            continue
        # Match the shader's planted-sole belly adjustment in model space.
        y = frames[:, :, 1]
        t = np.clip((y-.04)/.26, 0, 1)
        displayed = frames.copy()
        displayed[:, :, 1] -= .035*t*t*(3-2*t)
        span = np.linalg.norm(displayed[:, a]-displayed[:, b], axis=2)
        seat_length = np.linalg.norm(seat[a]-seat[b], axis=1)
        extension = span.max(axis=0) - np.minimum(seat_length, np.median(span, axis=0))
        split = extension > .0135
        if not np.any(split):
            # Fit smooth normals from the surfaces actually drawn through the
            # stride. Each incident face contributes its area vector.
            walked_normals = np.zeros_like(displayed)
            a, b, c = tri.T
            area = np.cross(displayed[:, b]-displayed[:, a], displayed[:, c]-displayed[:, a])
            for pose_normals, face_normals in zip(walked_normals, area):
                for corner in tri.T:
                    np.add.at(pose_normals, corner, face_normals)
            walked_normals /= np.maximum(np.linalg.norm(walked_normals, axis=2, keepdims=True), 1e-10)
            bind_normals = fit_bind(transforms, walked_normals + transforms[:, :, :, 3])
            bind_normals /= np.maximum(np.linalg.norm(bind_normals, axis=1, keepdims=True), 1e-10)
            return tri, seat, bind, normals, bind_normals, joints, weights
        a, b = edges[split].T
        new_indices = np.full(len(edges), -1, dtype=int)
        new_indices[split] = np.arange(len(a)) + len(seat)
        if len(seat) + len(a) >= 65535:
            raise ValueError('Kitten skin exceeds its 16-bit index buffer')
        tri = split_faces(tri, new_indices[incidence.reshape(-1, 3)])
        j, w = pack_weights((dense[a]+dense[b])*.5)
        mw = np.einsum('feqij,eq->feij', matrices[:, j], w/255)
        # Fit the midpoint to *both* neighboring moving vertices throughout the
        # stride. Interpolating just their binds multiplies two varying fields
        # (position and weight) and can introduce a kink between support rings.
        fitted = fit_bind(mw, (frames[:, a]+frames[:, b])*.5)
        bind = np.vstack((bind, fitted))
        seat = np.vstack((seat, (seat[a]+seat[b])*.5))
        joints = np.vstack((joints, j))
        weights = np.vstack((weights, w))
        pair = normals[a]+normals[b]
        normals = np.vstack((normals, pair / np.maximum(np.linalg.norm(pair, axis=1)[:,None], 1e-10)))
