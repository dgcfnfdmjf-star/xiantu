#!/usr/bin/env python3
"""Refine cat Walk GLB: skeleton alignment, smooth skin weights, walking-pose
shoulder/tail-root/hind-shin refinements, and natural feline walk kinematics.

Operates on an unpacked (non-meshopt) single-buffer GLB and writes an unpacked
GLB ready for games/healing-game/scripts/cat-walk/compress.mjs.

Preserves all approved seated-rest exterior geometry (POSITION, NORMAL,
TEXCOORD_0, indices), materials, and embedded JPEG atlas bytes verbatim.
"""
from __future__ import annotations

import copy
import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

REPO = (
    Path(__file__).resolve().parents[4]
    if len(Path(__file__).resolve().parents) > 4
    and (Path(__file__).resolve().parents[4] / 'games/healing-game').exists()
    else Path.cwd()
)
sys.path.insert(0, str(REPO / 'games/healing-game/assets/cats'))
import compact_skin_glb as c


def smoothstep(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3.0 - 2.0 * x)


def rot_between(v: np.ndarray, w: np.ndarray) -> np.ndarray:
    """3x3 shortest-arc rotation matrix mapping unit direction v -> w."""
    a = v / max(np.linalg.norm(v), 1e-12)
    b = w / max(np.linalg.norm(w), 1e-12)
    dot = float(np.clip(np.dot(a, b), -1.0, 1.0))
    if dot > 1.0 - 1e-10:
        return np.eye(3)
    if dot < -1.0 + 1e-10:
        axis = np.cross(a, np.array([1.0, 0.0, 0.0]))
        if np.linalg.norm(axis) < 1e-6:
            axis = np.cross(a, np.array([0.0, 1.0, 0.0]))
        axis /= np.linalg.norm(axis)
        return Rotation.from_rotvec(math.pi * axis).as_matrix()
    axis = np.cross(a, b)
    s = np.linalg.norm(axis)
    axis /= s
    angle = math.atan2(s, dot)
    return Rotation.from_rotvec(angle * axis).as_matrix()


def mat4_trs(t: np.ndarray, R: np.ndarray, scale: float = 1.0) -> np.ndarray:
    M = np.eye(4, dtype=np.float64)
    M[:3, :3] = R * scale
    M[:3, 3] = t
    return M


def at_bone(center: np.ndarray, target: np.ndarray, R: np.ndarray, scale: float = 1.0) -> tuple[np.ndarray, np.ndarray, float]:
    return np.asarray(target, dtype=np.float64), np.asarray(R, dtype=np.float64), float(scale)


def segment_bone(rest_start: np.ndarray, rest_end: np.ndarray, start: np.ndarray, end: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
    v = np.asarray(rest_end, dtype=np.float64) - np.asarray(rest_start, dtype=np.float64)
    w = np.asarray(end, dtype=np.float64) - np.asarray(start, dtype=np.float64)
    R = rot_between(v, w)
    return np.asarray(start, dtype=np.float64), R, 1.0


def two_bone_ik(start: np.ndarray, target: np.ndarray, upper: float, lower: float, bend_hint: np.ndarray) -> np.ndarray:
    delta = target - start
    dist = float(np.linalg.norm(delta))
    max_reach = (upper + lower) * 0.999
    if dist >= max_reach:
        raise AssertionError(f"Unreachable IK target: dist={dist:.4f} >= upper+lower={upper+lower:.4f}")
    min_reach = abs(upper - lower) * 1.001
    if dist <= min_reach:
        raise AssertionError(f"Collapsed IK target: dist={dist:.4f} <= |upper-lower|={abs(upper-lower):.4f}")
    direction = delta / dist
    along = (dist * dist + upper * upper - lower * lower) / (2.0 * dist)
    height = math.sqrt(max(0.0, upper * upper - along * along))
    axis = np.asarray(bend_hint, dtype=np.float64)
    axis = axis - direction * np.dot(axis, direction)
    axis /= max(np.linalg.norm(axis), 1e-12)
    return start + direction * along + axis * height


def foot_trajectory(q: float, stride: float = 0.42, stance: float = 0.60, lift_peak: float = 0.041,
                    front: bool = False) -> tuple[float, float, float]:
    """Return (dz_forward, lift_y, pitch_x) in glTF (+Z forward, +Y up, +X pitch = toes down).

    - Stance q in [0, stance]: exact linear backward velocity -stride, lift=0, pitch=0 -> zero slip.
    - Swing q in (stance, 1): C2 quintic Hermite return matching velocity and acceleration at
      toe-off and touchdown, asymmetric early-peak bell lift for crisp clearance and soft landing,
      gentle wrist/ankle swing roll staying cleanly above y=0.
    """
    q = q % 1.0
    span = stride * stance
    if q <= stance:
        dz = span * 0.5 - stride * q
        return dz, 0.0, 0.0
    t = (q - stance) / (1.0 - stance)
    ease = t * t * t * (10.0 + t * (-15.0 + 6.0 * t))
    dz = -span * 0.5 - stride * (1.0 - stance) * t + stride * ease
    s = math.sin(math.pi * t)
    lift = lift_peak * (s * s) * (1.0 + 0.16 * math.cos(math.pi * t))
    if front:
        # Gentle toe-off droop (+X) transitioning to toes-up (-X) as the foreleg reaches forward,
        # reducing anterior wrist stretch while keeping the paw cleanly above y=0 and flat at landing.
        pitch = (
            0.16 * math.sin(math.pi * t) * math.exp(-3.2 * t)
            - 0.34 * (s * s) * math.sin(math.pi * t) * smoothstep((t - 0.18) / 0.40)
        ) * (s * s)
    else:
        pitch = (0.18 * math.sin(math.pi * t) * math.exp(-2.8 * t) - 0.055 * (s * s) * max(0.0, 2.0 * t - 1.0)) * (s * s)
    return dz, lift, pitch


def hock_angle(q: float) -> float:
    """Natural feline metatarsus angle (radians from -Z backward toward +Y up) vs leg phase q.

    - Touchdown (q=0.00): ~57 deg (upright athletic landing)
    - Mid-stance (q=0.30): ~51 deg (elastic weight cushion)
    - Push-off (q=0.58): ~70 deg (strong hind propulsion)
    - Mid-swing (q=0.82): ~46 deg (relaxed tucked swing, sloping calf)
    """
    ang = 2.0 * math.pi * (q % 1.0)
    deg = (
        57.027
        - 6.164 * math.cos(ang)
        + 0.584 * math.sin(ang)
        + 6.097 * math.cos(2.0 * ang)
        + 5.518 * math.sin(2.0 * ang)
    )
    return math.radians(deg)


def make_tail_basis(base: np.ndarray, mid: np.ndarray, tip: np.ndarray) -> np.ndarray:
    """Right-handed orthonormal basis (chord, bulge, side) of the seated tail curve."""
    chord = tip - base
    c_hat = chord / np.linalg.norm(chord)
    b_vec = (mid - base) - np.dot(mid - base, c_hat) * c_hat
    b_hat = b_vec / np.linalg.norm(b_vec)
    s_hat = np.cross(c_hat, b_hat)
    return np.column_stack([c_hat, b_hat, s_hat])


def body_runtime_pose(phase: float, pelvis: np.ndarray, R_body: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Mirror GardenCatPose.gait(pose, phase, 1.0) in cat-pose.js on Body so sibling
    shoulder anchors track the actual runtime-rendered chest without vertical separation."""
    ang = 2.0 * math.pi * phase
    bob = math.sin(2.0 * ang)
    R_rot = (
        Rotation.from_euler('x', 0.033 * bob)
        * Rotation.from_euler('z', 0.015 * math.sin(ang))
    ).as_matrix()
    rump = R_body @ np.array([0.0, -0.135, -0.113], dtype=np.float64)
    bp = pelvis + rump - (R_rot @ rump)
    bR = R_rot @ R_body
    return bp, bR


def evaluate_pose(phase: float, centers: dict[str, np.ndarray], tail_from_basis: np.ndarray,
                  stride: float = 0.42, stance: float = 0.60) -> dict[str, tuple[np.ndarray, np.ndarray, float]]:
    """Compute world-space glTF transforms (translation, R_3x3, scale) for all 21 deform bones at phase in [0, 1]."""
    ang = 2.0 * math.pi * phase

    # 1. Spine / Torso (Body):
    # Upright, relaxed feline stance (pelvis y=0.355, balanced ~63.5 deg torso pitch)
    # with coordinated 2x vertical bob, 2x spine pitch wave, 1x lateral weight shift,
    # gentle roll, and subtle hip-shoulder yaw counter-twist.
    bob = 0.0068 * math.sin(2.0 * ang - 0.55)
    surge = 0.0030 * math.cos(2.0 * ang - 0.55)
    sway_x = -0.0072 * math.sin(ang + 0.35)
    pitch_body = math.radians(63.5) + 0.025 * math.sin(2.0 * ang - 0.25)
    roll_body = 0.022 * math.sin(ang + 0.25)
    yaw_body = 0.026 * math.cos(ang - 0.15)

    R_body = (
        Rotation.from_euler('y', yaw_body)
        * Rotation.from_euler('x', pitch_body)
        * Rotation.from_euler('z', roll_body)
    ).as_matrix()
    pelvis = np.array([sway_x, 0.355 + bob, -0.116 + surge], dtype=np.float64)
    bp_rt, R_rt = body_runtime_pose(phase, pelvis, R_body)

    def body_point(rest_p: np.ndarray) -> np.ndarray:
        return pelvis + R_body @ (rest_p - centers['Body'])

    def body_point_rt(rest_p: np.ndarray) -> np.ndarray:
        return bp_rt + R_rt @ (rest_p - centers['Body'])

    bones: dict[str, tuple[np.ndarray, np.ndarray, float]] = {}
    bones['Body'] = at_bone(centers['Body'], pelvis, R_body, 1.0)

    # 2. Head:
    # Rides comfortably on the neck with ~65% feline roll/pitch stabilization
    # and gentle inertial vertical lag.
    neck_anchor = body_point(centers['Head']) + np.array([0.0, 0.122, -0.074])
    head_bob_lag = 0.0030 * math.sin(2.0 * ang - 1.15) - bob * 0.45
    head_pos = neck_anchor + np.array([-sway_x * 0.25, head_bob_lag, 0.0025 * math.sin(2.0 * ang - 1.1)])
    head_pitch = -0.016 * math.sin(2.0 * ang - 0.65) + 0.012
    head_yaw = -0.018 * math.cos(ang - 0.35)
    head_roll = -0.014 * math.sin(ang + 0.45)
    R_head = (
        Rotation.from_euler('y', head_yaw)
        * Rotation.from_euler('x', head_pitch)
        * Rotation.from_euler('z', head_roll)
    ).as_matrix()
    bones['Head'] = at_bone(centers['Head'], head_pos, R_head, 1.0)

    # 3. Four legs (phase offsets match cat-gait-browser.cjs:
    #    Front.L: +0.00, Rear.L: +0.25, Front.R: +0.50, Rear.R: +0.75)
    half_span = stride * stance * 0.5
    for side, s in [('L', -1.0), ('R', 1.0)]:
        # --- FRONT LEG ---
        fu, fl, fp = f'FrontUpper.{side}', f'FrontLower.{side}', f'FrontPaw.{side}'
        ph_f = (phase + (0.0 if side == 'L' else 0.5)) % 1.0
        dz_f, lift_f, pitch_f = foot_trajectory(ph_f, stride=stride, stance=stance, lift_peak=0.041, front=True)

        # Shoulder socket anchored to runtime-posed chest (inward x=+/-0.048)
        # with natural feline mobile-scapula fore-aft glide so the upper rim stays inside the chest.
        shoulder_base = body_point_rt(np.array([s * 0.048, 0.420, 0.050]))
        scapula_z = 0.48 * dz_f
        scapula_y = -0.005 * (abs(dz_f) / half_span)
        start_f = np.array([shoulder_base[0], .267 + .28*bob + scapula_y,
                            shoulder_base[2] + .019 + scapula_z])

        # Front paw: narrow feline track (x = +/- 0.094), centered symmetrically under the shoulder (z = +0.136)
        paw_target_f = np.array([s * 0.094, centers[fp][1] + lift_f, 0.136 + dz_f], dtype=np.float64)
        R_fp = Rotation.from_euler('x', pitch_f).as_matrix()

        # Connect FrontLower cleanly into FrontPaw's true anatomical wrist hinge center
        wrist_rest_f = np.array([centers[fp][0], 0.100, 0.152], dtype=np.float64)
        wrist_posed_f = paw_target_f + R_fp @ (wrist_rest_f - centers[fp])

        L1_f = float(np.linalg.norm(centers[fl] - centers[fu]))
        L2_f = float(np.linalg.norm(wrist_rest_f - centers[fl]))
        elbow_f = two_bone_ik(start_f, wrist_posed_f, L1_f, L2_f, np.array([0.0, 0.0, -1.0]))

        bones[fu] = segment_bone(centers[fu], centers[fl], start_f, elbow_f)
        bones[fl] = segment_bone(centers[fl], wrist_rest_f, elbow_f, wrist_posed_f)
        bones[fp] = at_bone(centers[fp], paw_target_f, R_fp, 1.0)

        # --- REAR LEG ---
        ru, rl, ra, rp, ha = (
            f'RearUpper.{side}', f'RearLower.{side}',
            f'RearAnkle.{side}', f'RearPaw.{side}', f'Haunch.{side}'
        )
        ph_r = (phase + (0.0 if side == 'L' else 0.5) + 0.25) % 1.0
        dz_r, lift_r, pitch_r = foot_trajectory(ph_r, stride=stride, stance=stance, lift_peak=0.041, front=False)

        # Hip socket nestled snugly into the pelvis with slight pelvic sway
        hip_base = body_point(centers[ru])
        start_r = np.array([s * 0.116 + sway_x * 0.65, hip_base[1] - 0.008, hip_base[2] - 0.020], dtype=np.float64)

        # Rear paw: clean narrow track (x = +/- 0.120), centered at z = -0.164
        paw_target_r = np.array([s * 0.120, centers[rp][1] + lift_r, -0.164 + dz_r], dtype=np.float64)
        R_rp = Rotation.from_euler('x', pitch_r).as_matrix()

        ankle_socket_rest = np.array([centers[rp][0], 0.062, 0.026], dtype=np.float64)
        ankle_socket_posed = paw_target_r + R_rp @ (ankle_socket_rest - centers[rp])

        L1_r = float(np.linalg.norm(centers[rl] - centers[ru]))
        L2_r = float(np.linalg.norm(centers[ra] - centers[rl]))
        L3_r = float(np.linalg.norm(centers[rp] - centers[ra]))

        alpha = hock_angle(ph_r)
        hock_dir = np.array([0.0, math.sin(alpha), -math.cos(alpha)], dtype=np.float64)
        hock_r = ankle_socket_posed + hock_dir * L3_r

        stifle_r = two_bone_ik(start_r, hock_r, L1_r, L2_r, np.array([0.0, 0.0, 1.0]))

        bones[ru] = segment_bone(centers[ru], centers[rl], start_r, stifle_r)
        bones[rl] = segment_bone(centers[rl], centers[ra], stifle_r, hock_r)
        bones[ra] = segment_bone(centers[ra], ankle_socket_rest, hock_r, ankle_socket_posed)
        bones[rp] = at_bone(centers[rp], paw_target_r, R_rp, 1.0)

        # Haunch tucked snugly against the pelvis flank (scale 0.85 uniform),
        # angled smoothly toward the stifle so it bridges into HindShins seamlessly.
        haunch_pos = start_r * 0.74 + stifle_r * 0.26 + np.array([-s * 0.012, -0.006, -0.004])
        R_thigh = bones[ru][1]
        q_body_h = Rotation.from_euler('x', pitch_body * 0.48)
        q_thigh = Rotation.from_matrix(R_thigh)
        q_rel = q_thigh * q_body_h.inv()
        R_haunch = (Rotation.from_rotvec(q_rel.as_rotvec() * 0.45) * q_body_h).as_matrix()
        bones[ha] = at_bone(centers[ha], haunch_pos, R_haunch, 0.85)

    # 4. Tail (TailRoot -> TailMid -> TailTip):
    # Anchor tucked cleanly inside the rump midline (~1.7 cm from RUMP [0, -0.135, -0.113])
    # so the seated tail collar blends cleanly into the pelvis while satisfying L2 tail probes.
    rump_world = body_point(centers['Body'] + np.array([0.0, -0.138, -0.096]))

    # Relaxed upward sagittal curve (~24 deg chord elevation standalone -> ~31 deg in-game
    # with cat-pose.js's +0.12 rad lift), dead-center on x = 0 midline.
    base_elev = math.radians(24.0) + 0.042 * math.sin(2.0 * ang - 0.95)
    base_yaw = 0.090 * math.sin(ang - 0.35)
    c_des = np.array([0.0, math.sin(base_elev), -math.cos(base_elev)], dtype=np.float64)
    b_des = np.array([0.0, -math.cos(base_elev), -math.sin(base_elev)], dtype=np.float64)
    s_des = np.cross(c_des, b_des)
    R_sagittal = np.column_stack([c_des, b_des, s_des]) @ tail_from_basis.T
    R_tail_root = Rotation.from_euler('y', base_yaw).as_matrix() @ R_sagittal
    bones['TailRoot'] = at_bone(centers['TailRoot'], rump_world, R_tail_root, 1.0)

    # Travelling S-wave down TailMid and TailTip, plus gentle static uncurl (-0.22 rad) on
    # TailTip to soften the seated curl into an airy feline curve.
    cur_pos = rump_world
    cur_R = R_tail_root
    cur_rest = centers['TailRoot']
    for name, static_pitch, yaw_amp, yaw_lag, pitch_amp, pitch_lag in [
        ('TailMid', -0.08, 0.11, 0.90, 0.050, 1.35),
        ('TailTip', -0.22, 0.14, 1.70, 0.065, 2.00),
    ]:
        pivot = cur_pos + cur_R @ (centers[name] - cur_rest)
        dR = (
            Rotation.from_euler('y', yaw_amp * math.sin(ang - yaw_lag))
            * Rotation.from_euler('x', static_pitch + pitch_amp * math.sin(2.0 * ang - pitch_lag))
        ).as_matrix()
        cur_R = dR @ cur_R
        cur_pos = pivot
        cur_rest = centers[name]
        bones[name] = at_bone(centers[name], cur_pos, cur_R, 1.0)

    return bones


def smooth_front_leg_weights(doc: dict, binary: bytes, prim: dict, jnames: list[str]) -> tuple[np.ndarray, np.ndarray]:
    """Refine front-leg skin weights using WALKING-SPACE coordinates (pos + morph[0])!

    Using pos + morph[0] is critical for closure caps (prim 1), whose seated rest
    positions are tucked inside the torso by tuck_seated_caps.py.

    Strictly preserves:
    - All paw sole/pad vertices (walk_y <= 0.064) at 100% FrontPaw.[LR]
    - All Body, Head, Haunch, RearPaw, Tail vertices unchanged
    """
    pos = np.array(c.accessor_values(doc, binary, prim['attributes']['POSITION'], True), dtype=np.float64)
    morph = np.array(c.accessor_values(doc, binary, prim['targets'][0]['POSITION'], True), dtype=np.float64)
    wpos = pos + morph
    jnt = np.array(c.accessor_values(doc, binary, prim['attributes']['JOINTS_0']), dtype=np.int32)
    wgt = np.array(c.accessor_values(doc, binary, prim['attributes']['WEIGHTS_0'], True), dtype=np.float64)

    new_jnt = jnt.copy()
    new_wgt = wgt.copy()

    for side in ('L', 'R'):
        ji_u = jnames.index(f'FrontUpper.{side}')
        ji_l = jnames.index(f'FrontLower.{side}')
        ji_p = jnames.index(f'FrontPaw.{side}')
        front_set = {ji_u, ji_l, ji_p}

        for i in range(len(pos)):
            active = {int(jnt[i, k]) for k in range(4) if wgt[i, k] > 1e-5}
            if not active or not active.issubset(front_set):
                continue
            y = float(wpos[i, 1])
            paw = 1 - smoothstep((y-.064)/.124)
            upper = smoothstep((y-.125)/.143)
            ww = [(ji_p,paw), (ji_u,upper), (ji_l,1-paw-upper)]

            ww = [(j, w) for j, w in ww if w > 1e-6]
            ww.sort(key=lambda kv: -kv[1])
            total = sum(w for _, w in ww)
            row_j = [0, 0, 0, 0]
            row_w = [0.0, 0.0, 0.0, 0.0]
            for slot, (j, w) in enumerate(ww[:4]):
                row_j[slot] = j
                row_w[slot] = w / total
            new_jnt[i] = row_j
            new_wgt[i] = row_w

    return new_jnt, new_wgt


def refine_walk_surface_morph(doc: dict, binary: bytes, prim: dict, jnames: list[str],
                              jnt: np.ndarray, wgt: np.ndarray,
                              update_normals: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """Round the walking shoulder, inside elbow and tail collar in bind space.

    The seated surface and paw soles stay fixed. smooth_walk_seams subsequently
    relaxes the exposed joins in posed space using both halves of each cut.
    """
    pos = np.array(c.accessor_values(doc, binary, prim['attributes']['POSITION'], True), dtype=np.float64)
    nrm = np.array(c.accessor_values(doc, binary, prim['attributes']['NORMAL'], True), dtype=np.float64)
    dpos = np.array(c.accessor_values(doc, binary, prim['targets'][0]['POSITION'], True), dtype=np.float64)
    dnrm = np.array(c.accessor_values(doc, binary, prim['targets'][0]['NORMAL'], True), dtype=np.float64)
    idx = np.array(c.accessor_values(doc, binary, prim['indices']), dtype=np.int32).flatten().reshape(-1, 3)

    # Seated rest tail centerline in glTF coords (matches rig.py & cat-pose.js)
    tail_knots = np.array([
        [0.155, 0.137, -0.113], [0.225, 0.100, -0.105], [0.278, 0.065, -0.028],
        [0.292, 0.044,  0.092], [0.270, 0.036,  0.213], [0.200, 0.037,  0.276],
        [0.132, 0.044,  0.273], [0.111, 0.056,  0.239],
    ], dtype=np.float64)
    seg_lens = np.array([float(np.linalg.norm(tail_knots[k + 1] - tail_knots[k])) for k in range(len(tail_knots) - 1)])
    cum_s = np.concatenate([[0.0], np.cumsum(seg_lens)])
    total_s = float(cum_s[-1])
    t0_hat = (tail_knots[1] - tail_knots[0]) / seg_lens[0]
    chord_hat = (tail_knots[-1] - tail_knots[0]) / np.linalg.norm(tail_knots[-1] - tail_knots[0])

    def eval_tail_curve(s_val: float) -> tuple[np.ndarray, np.ndarray]:
        """Return (point, unit_tangent) along tail_knots at arc-length s_val, blending C1-smoothly
        toward chord_hat inside the rump (s_val < 0.04) so buried base vertices nest deep in the pelvis."""
        if s_val <= 0.0:
            pt_poly = tail_knots[0] + t0_hat * s_val
            tan_poly = t0_hat
        elif s_val >= total_s:
            tn = (tail_knots[-1] - tail_knots[-2]) / seg_lens[-1]
            return tail_knots[-1] + tn * (s_val - total_s), tn
        else:
            si = int(np.searchsorted(cum_s, s_val, side='right')) - 1
            si = max(0, min(len(seg_lens) - 1, si))
            frac = (s_val - cum_s[si]) / seg_lens[si]
            pt_poly = tail_knots[si] + frac * (tail_knots[si + 1] - tail_knots[si])
            tan_poly = (tail_knots[si + 1] - tail_knots[si]) / seg_lens[si]
        if s_val < 0.04:
            blend = smoothstep((0.04 - s_val) / 0.08)
            pt_chord = tail_knots[0] + chord_hat * s_val
            pt = pt_poly * (1.0 - blend) + pt_chord * blend
            tan = tan_poly * (1.0 - blend) + chord_hat * blend
            tan = tan / max(np.linalg.norm(tan), 1e-12)
            return pt, tan
        return pt_poly, tan_poly

    def nearest_tail_arc(pt: np.ndarray) -> tuple[np.ndarray, float, float, np.ndarray]:
        best_d = 1e9
        best_q = tail_knots[0]
        best_s = 0.0
        best_t = t0_hat
        for si in range(len(tail_knots) - 1):
            a, b = tail_knots[si], tail_knots[si + 1]
            ab = b - a
            t = float(np.clip(np.dot(pt - a, ab) / np.dot(ab, ab), 0.0, 1.0))
            q = a + t * ab
            d = float(np.linalg.norm(pt - q))
            if d < best_d:
                best_d = d
                best_q = q
                best_s = float(cum_s[si] + t * seg_lens[si])
                best_t = ab / seg_lens[si]
        return best_q, best_d, best_s, best_t

    wpos = pos + dpos
    new_wpos = wpos.copy()
    modified = np.zeros(len(pos), dtype=bool)

    ji_fu_l, ji_fu_r = jnames.index('FrontUpper.L'), jnames.index('FrontUpper.R')
    ji_fl_l, ji_fl_r = jnames.index('FrontLower.L'), jnames.index('FrontLower.R')
    ji_fp_l, ji_fp_r = jnames.index('FrontPaw.L'), jnames.index('FrontPaw.R')
    ji_tr, ji_tm, ji_tt = jnames.index('TailRoot'), jnames.index('TailMid'), jnames.index('TailTip')
    tail_set = {ji_tr, ji_tm, ji_tt}

    for i in range(len(pos)):
        dom = int(jnt[i, np.argmax(wgt[i])])
        # 1. Gently taper & lift the upper-shoulder rim of FrontUpper cleanly INTO the chest socket
        if dom in (ji_fu_l, ji_fu_r, ji_fl_l, ji_fl_r, ji_fp_l, ji_fp_r):
            y = wpos[i, 1]
            z = wpos[i, 2]
            # Restore the curved inside of the forearm where the seated
            # leg and belly met. Ease into the wrist instead of a sharp lip.
            if z < .107:
                fade = smoothstep((y-.060)/.067)*(1-smoothstep((y-.166)/.073))
                new_wpos[i,2] += (.107-z)*fade
                modified[i] = True
            if y > .235:
                u = smoothstep((y-.235)/.054)
                s = -1.0 if dom == ji_fu_l else 1.0
                new_wpos[i,0] = wpos[i,0]*(1-.23*u)-s*.004*u
                new_wpos[i,1] += .038*u
                new_wpos[i,2] = z + (.114-z)*.23*u
                modified[i] = True
        # 3. Smoothly pull proximal tail base (where seated tail fused along right flank up to s=0.11 m)
        #    inward along the tail centerline into the rump socket with strictly monotone arc-length
        #    reparameterization (ds_new/ds >= 1.0 -> zero folds) and smooth cylindrical collar rounding.
        elif dom in tail_set:
            q_pt, r, s_arc, tan_old = nearest_tail_arc(wpos[i])
            pull = 0.040 + 0.105 * (1.0 - smoothstep(s_arc / 0.48))
            s_new = s_arc - pull
            q_new, tan_new = eval_tail_curve(s_new)
            radial = wpos[i] - q_pt
            R_tan = rot_between(tan_old, tan_new)
            radial_rot = R_tan @ radial
            r_cur = float(np.linalg.norm(radial_rot))
            if s_arc < 0.24 and r_cur > 0.025:
                fade = smoothstep((0.24 - s_arc) / 0.14)
                target_r = r_cur + (0.024 - r_cur) * 0.92 * fade
                radial_rot = radial_rot * (target_r / r_cur)
            new_wpos[i] = q_new + radial_rot
            modified[i] = True

    new_dpos = new_wpos - pos
    new_dnrm = dnrm.copy()
    if update_normals and modified.any():
        v0, v1, v2 = new_wpos[idx[:, 0]], new_wpos[idx[:, 1]], new_wpos[idx[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)
        wnrm = np.zeros_like(new_wpos)
        for k in range(3):
            np.add.at(wnrm, idx[:, k], fn)
        wnrm /= np.maximum(np.linalg.norm(wnrm, axis=1, keepdims=True), 1e-12)
        orig_wnrm = nrm + dnrm
        orig_wnrm /= np.maximum(np.linalg.norm(orig_wnrm, axis=1, keepdims=True), 1e-12)
        for i in np.where(modified)[0]:
            if float(np.dot(wnrm[i], orig_wnrm[i])) > 0.2:
                new_dnrm[i] = wnrm[i] - nrm[i]

    return new_dpos, new_dnrm


def smooth_walk_seams(doc, raw, parts, names, centers, basis):
    """Relax the *closed*, posed surfaces, then map back through the skin.

    Smoothing either side of a cut separately would open it. Use a neutral
    stride sample, weld duplicates by anatomical part and position, and only
    soften the elbow/shoulder, bib and tail. Never move a planted sole.
    """
    from scipy.spatial import cKDTree

    def read(p, key):
        return np.array(c.accessor_values(doc, raw, p['attributes'][key], True))

    pos = np.vstack([read(p, 'POSITION') for p, *_ in parts])
    normal = np.vstack([read(p, 'NORMAL') for p, *_ in parts])
    offsets = np.cumsum([0] + [len(j) for p, j, *_ in parts])
    tri = np.vstack(
        [
            np.array(c.accessor_values(doc, raw, p['indices'])).reshape(-1, 3) + offset
            for offset, (p, *_) in zip(offsets, parts)
        ]
    )
    joints, weights, delta = [np.vstack(v) for v in list(zip(*parts))[1:4]]
    bind = pos + delta
    groups = [name.split('.')[0] for name in names]
    tags = np.array(
        [
            'Front' if name.startswith('Front') else 'Tail' if name.startswith('Tail') else name
            for name in groups
        ]
    )[joints[:, 0]]
    weld = np.arange(len(bind))
    for i, j in sorted(cKDTree(bind).query_pairs(0.0001)):
        if tags[i] == tags[j]:
            weld[j] = weld[i]
    ids, remap = np.unique(weld, return_inverse=True)
    remap = remap.ravel()
    faces = remap[tri]
    edges = np.stack([faces, np.roll(faces, 1, axis=1)], axis=-1).reshape(-1, 2)
    i, j = np.unique(np.concatenate([edges, edges[:, ::-1]]), axis=0).T
    # A walking chest rolls almost 64 degrees, but the kitten holds its head
    # level. Work after that rotation so the neck cannot double back on itself.
    pose = evaluate_pose(0.25, centers, basis)
    other = evaluate_pose(0.75, centers, basis)
    for key in pose:
        if key.startswith('Front') and key.endswith('.R'):
            pose[key] = other[key]
    transforms = np.tile(np.eye(4), (len(names), 1, 1))
    for name, (t, R, scale) in pose.items():
        transforms[names.index(name)] = mat4_trs(t, R, scale) @ mat4_trs(-centers[name], np.eye(3))
    matrices = np.einsum('ij,ijkl->ikl', weights[ids], transforms[joints[ids]])

    def apply(matrix, points):
        return np.einsum('ijk,ik->ij', matrix[:, :3, :3], points) + matrix[:, :3, 3]

    points = apply(matrices, bind[ids])

    def ramp(a, b, v):
        t = np.clip((v - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)

    # Interior samples are stowed inside the seated torso. Only the Walk
    # bind tells us where they belong along the actual foreleg.
    y = np.where(tags[ids] == 'Front', bind[ids, 1], pos[ids, 1])
    neck = np.isin(tags[ids], ['Head', 'Body']) * ramp(0.18, 0.30, y) * (1 - ramp(0.415, 0.47, y))
    arm = (tags[ids] == 'Front') * ramp(0.072, 0.127, y) * (1 - ramp(0.235, 0.31, y))
    tail = (tags[ids] == 'Tail').astype(float)
    shoulder = (tags[ids] == 'Front') * ramp(0.185, 0.255, y)
    strength = (0.38 * neck + 0.15 * arm + 0.36 * shoulder + 0.29 * tail)[:, None]
    for _ in range(5):
        w = 1 / np.maximum(0.006, np.linalg.norm(points[i] - points[j], axis=1))
        w /= np.bincount(i, weights=w)[i]
        mean = np.zeros_like(points)
        np.add.at(mean, i, points[j] * w[:, None])
        points += strength * (mean - points)
    # Fair the contact patches with their rims fixed to the same closed
    # mesh as the coat. The backs of both elbows were sculpted against
    # the seated belly and can otherwise form a projecting point in Walk.
    forearm = (tags[ids] == 'Front') * ramp(.080, .136, y) * (1 - ramp(.234, .266, y))
    interior = (ids >= offsets[1]) & (tags[ids] == 'Front')
    fair = np.maximum(.18 * forearm, .72 * interior * ramp(.066, .110, y))
    count = np.bincount(i)[:, None]
    for _ in range(5):
        mean = np.zeros_like(points)
        np.add.at(mean, i, points[j])
        points += fair[:, None] * (mean / count - points)
    # Round the top of the moving scapula inward. At maximum reach the
    # arm's front edge should enter the bib before the shoulder pivots.
    socket = (tags[ids] == 'Front') * ramp(.19, .286, y)
    points[:, 0] *= 1 - .055 * socket
    points[:, 2] -= .004 * socket
    # Flesh out the brisket underneath the throat. Project its underside on
    # a smooth oval in posed space, preserving a rounded profile around the
    # moving scapula even at maximum forward reach.
    x, y, z = points.T
    chest = (tags[ids] == 'Body') * ramp(-0.13, 0.035, z) * (1 - ramp(0.31, 0.41, y))
    oval = (x / 0.167) ** 2 + ((z - 0.080) / 0.208) ** 2
    depth = 0.364 - 0.179 * np.sqrt(np.maximum(0.001, 1 - oval))
    points[:, 1] += 0.65 * np.minimum(0, depth - y) * chest
    points[:, 2] += 0.012 * chest * ramp(0.055, 0.21, z)
    for _ in range(4):
        mean = np.zeros_like(points)
        np.add.at(mean, i, points[j] * w[:, None])
        points += 0.48 * chest[:, None] * (mean - points)
    rest = apply(np.linalg.inv(matrices), points)
    # Blend the relaxed surface normals into the transferred smooth normals.
    a, b, corn = rest[faces].transpose(1, 0, 2)
    fn = np.cross(b - a, corn - a)
    normals = np.zeros_like(points)
    for k in range(3):
        np.add.at(normals, faces[:, k], fn)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-10)
    # Smooth lighting over the welded arm, including the narrow triangles
    # that switch from the outer coat to the elbow and shoulder closures.
    limb = (tags[ids] == 'Front') * ramp(.068, .114, y)
    for _ in range(3):
        mean = np.zeros_like(normals)
        np.add.at(mean, i, normals[j])
        normals += .48 * limb[:, None] * (mean / count - normals)
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-10)
    # The tail used to cover this side of the thigh at rest. Continue the
    # same ellipsoid gradient across both halves of the exposed hip, including
    # the UV splits, so standalone glTF viewers get the rounded flank too.
    thigh = tags[ids] == 'Haunch'
    center = np.tile([.137, .157, -.027], (thigh.sum(), 1))
    center[:, 0] *= np.sign(rest[thigh, 0])
    gradient = (rest[thigh] - center) / np.square([.096, .143, .127])
    normals[thigh] = gradient / np.maximum(np.linalg.norm(gradient, axis=1, keepdims=True), 1e-10)
    for k, (p, nj, nw, dp, dn) in enumerate(parts):
        section = slice(offsets[k], offsets[k + 1])
        u = remap[section]
        active = (strength[u, 0] > 0) | (chest[u] > 0) | (limb[u] > 0) | thigh[u]
        # Both endpoints share the exact same quantized walking coordinate.
        dp[active] = (rest[u] - pos[section])[active]
        if k == 0:
            dn[:] = 0
        base = normal[section]
        w = np.maximum((limb + thigh)[u, None], np.minimum(0.92, strength[u] * 2.75))
        dn[active] = ((normals[u] - base) * w)[active]


def catmull_rom(pts: list[np.ndarray], u: float) -> np.ndarray:
    p = [pts[0]] + list(pts) + [pts[-1]]
    seg = min(int(math.floor(u)), len(pts) - 2)
    t = u - seg
    p0, p1, p2, p3 = p[seg], p[seg + 1], p[seg + 2], p[seg + 3]
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t * t * t
    )


def rebuild_hind_shins_morphs(doc: dict, binary: bytes, shin_prim: dict, jnames: list[str],
                              centers: dict[str, np.ndarray], tail_from_basis: np.ndarray,
                              stride: float, stance: float) -> tuple[np.ndarray, np.ndarray, list[tuple[np.ndarray, np.ndarray]]]:
    """Rebuild smooth weights and 4 anatomical Walk calf corrective morph targets (pos & normal)."""
    spos = np.array(c.accessor_values(doc, binary, shin_prim['attributes']['POSITION'], True), dtype=np.float64)
    snrm = np.array(c.accessor_values(doc, binary, shin_prim['attributes']['NORMAL'], True), dtype=np.float64)
    sidx = np.array(c.accessor_values(doc, binary, shin_prim['indices']), dtype=np.int32).flatten().reshape(-1, 3)

    new_jnt = np.zeros((112, 4), dtype=np.int32)
    new_wgt = np.zeros((112, 4), dtype=np.float64)
    ring_weights_spec = [
        [(0, 1.0)],
        [(0, 0.82), (1, 0.18)],
        [(0, 0.45), (1, 0.55)],
        [(1, 0.85), (2, 0.15)],
        [(1, 0.40), (2, 0.60)],
        [(2, 0.72), (3, 0.28)],
        [(3, 1.0)],
    ]
    for si, side in enumerate(('L', 'R')):
        bnames = [f'RearUpper.{side}', f'RearLower.{side}', f'RearAnkle.{side}', f'RearPaw.{side}']
        bj = [jnames.index(n) for n in bnames]
        for ri, spec in enumerate(ring_weights_spec):
            for az in range(8):
                vi = si * 56 + ri * 8 + az
                for slot, (bi, w) in enumerate(spec):
                    new_jnt[vi, slot] = bj[bi]
                    new_wgt[vi, slot] = w

    radii_u = [0.048, 0.060, 0.056, 0.050, 0.045, 0.042, 0.035]
    radii_v = [0.060, 0.066, 0.061, 0.053, 0.047, 0.043, 0.037]

    morph_targets: list[tuple[np.ndarray, np.ndarray]] = []
    for sample in range(4):
        phase = sample * 0.25
        bones = evaluate_pose(phase, centers, tail_from_basis, stride=stride, stance=stance)

        bone_mats: dict[int, np.ndarray] = {}
        for name, (bt, bR, bs) in bones.items():
            ji = jnames.index(name)
            bone_mats[ji] = mat4_trs(bt, bR, bs) @ mat4_trs(-centers[name], np.eye(3), 1.0)

        desired_world = np.zeros_like(spos)
        for si, side in enumerate(('L', 'R')):
            bnames = [f'RearUpper.{side}', f'RearLower.{side}', f'RearAnkle.{side}', f'RearPaw.{side}']
            p_hip = bones[bnames[0]][0]
            p_stifle = bones[bnames[1]][0]
            p_hock = bones[bnames[2]][0]
            ankle_socket_rest = np.array([centers[bnames[3]][0], 0.054, 0.036], dtype=np.float64)
            p_paw = bones[bnames[3]][0] + bones[bnames[3]][1] @ (ankle_socket_rest - centers[bnames[3]])

            ctrl = [p_hip + np.array([0.0, 0.014, 0.004]), p_stifle, p_hock, p_paw]
            ring_centers = [catmull_rom(ctrl, ri * 0.5) for ri in range(7)]
            # Ease the stifle and hock around the fold, leaving both rings
            # that enter the thigh and ankle sockets exactly where IK put them.
            for k in (2,4,3,5):
                ring_centers[k] = .50*ring_centers[k] + .25*(ring_centers[k-1]+ring_centers[k+1])

            for ri in range(7):
                t_vec = ring_centers[min(ri + 1, 6)] - ring_centers[max(ri - 1, 0)]
                t_vec /= max(np.linalg.norm(t_vec), 1e-12)
                u_vec = np.array([1.0, 0.0, 0.0], dtype=np.float64)
                u_vec = u_vec - t_vec * np.dot(t_vec, u_vec)
                u_vec /= max(np.linalg.norm(u_vec), 1e-12)
                v_vec = np.cross(t_vec, u_vec)
                v_vec /= max(np.linalg.norm(v_vec), 1e-12)

                for az in range(8):
                    a = az * 2.0 * math.pi / 8.0
                    vi = si * 56 + ri * 8 + az
                    desired_world[vi] = (
                        ring_centers[ri]
                        + u_vec * (radii_u[ri] * math.cos(a))
                        + v_vec * (radii_v[ri] * math.sin(a))
                    )

        v0, v1, v2 = desired_world[sidx[:, 0]], desired_world[sidx[:, 1]], desired_world[sidx[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)
        desired_nrm = np.zeros_like(desired_world)
        for k in range(3):
            np.add.at(desired_nrm, sidx[:, k], fn)
        desired_nrm /= np.maximum(np.linalg.norm(desired_nrm, axis=1, keepdims=True), 1e-12)

        delta_pos = np.zeros_like(spos)
        delta_nrm = np.zeros_like(snrm)
        for vi in range(112):
            M_blend = np.zeros((4, 4), dtype=np.float64)
            for slot in range(4):
                w = new_wgt[vi, slot]
                if w > 0:
                    M_blend += w * bone_mats[int(new_jnt[vi, slot])]
            p_morphed = (np.linalg.inv(M_blend) @ np.array([*desired_world[vi], 1.0]))[:3]
            delta_pos[vi] = p_morphed - spos[vi]

            n_morphed = np.linalg.solve(M_blend[:3, :3], desired_nrm[vi])
            n_morphed /= max(np.linalg.norm(n_morphed), 1e-12)
            delta_nrm[vi] = n_morphed - snrm[vi]

        morph_targets.append((delta_pos, delta_nrm))

    return new_jnt, new_wgt, morph_targets


def pack_weights_ubyte(wgt: np.ndarray) -> np.ndarray:
    out = np.zeros_like(wgt, dtype=np.uint8)
    for i, row in enumerate(wgt):
        row = np.maximum(row, 0.0)
        norm = row / float(row.sum())
        scaled = norm * 255.0
        ints = [int(math.floor(x)) for x in scaled]
        order = sorted(range(4), key=lambda k: (-(scaled[k] - ints[k]), k))
        for k in order[:255 - sum(ints)]:
            ints[k] += 1
        assert sum(ints) == 255
        out[i] = ints
    return out


def refine_glb(input_path: Path, output_path: Path, stride: float = 0.42, stance: float = 0.60) -> dict:
    raw = input_path.read_bytes()
    doc, old_bin = c.parse_glb(raw)
    doc = copy.deepcopy(doc)
    binary = bytearray(old_bin[:doc['buffers'][0]['byteLength']])

    def append_accessor(data_bytes: bytes, count: int, acc_type: str, ctype: int,
                        normalized: bool = False, min_v=None, max_v=None,
                        view_meta: dict | None = None) -> int:
        binary.extend(b'\0' * (-len(binary) % 4))
        view = {'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data_bytes)}
        if view_meta:
            view.update(view_meta)
        vi = len(doc['bufferViews'])
        doc['bufferViews'].append(view)
        binary.extend(data_bytes)
        acc = {'bufferView': vi, 'componentType': ctype, 'count': count, 'type': acc_type}
        if normalized:
            acc['normalized'] = True
        if min_v is not None:
            acc['min'] = min_v
        if max_v is not None:
            acc['max'] = max_v
        ai = len(doc['accessors'])
        doc['accessors'].append(acc)
        return ai

    def write_morph_target(dpos: np.ndarray, dnrm: np.ndarray | None, pos_step: int = 1, nrm_step: float = 1 / 512.0) -> dict:
        assert np.abs(dpos).max() <= 1.0 - 1e-6, f"Morph delta exceeds [-1,1]: {np.abs(dpos).max()}"
        p_q = (np.rint(dpos * 32767.0 / pos_step) * pos_step).clip(-32767, 32767).astype('<i2')
        p_storage = np.zeros((len(p_q), 4), dtype='<i2')
        p_storage[:, :3] = p_q
        p_acc = append_accessor(
            p_storage.tobytes(), len(p_q), 'VEC3', 5122, normalized=True,
            min_v=p_q.min(axis=0).tolist(), max_v=p_q.max(axis=0).tolist(),
            view_meta={'target': 34962, 'byteStride': 8}
        )
        out = {'POSITION': p_acc}
        if dnrm is not None and float(np.abs(dnrm).max()) > 1e-6:
            n_q = (np.rint(dnrm / nrm_step) * nrm_step).astype('<f4')
            n_acc = append_accessor(
                n_q.tobytes(), len(n_q), 'VEC3', 5126,
                min_v=n_q.min(axis=0).tolist(), max_v=n_q.max(axis=0).tolist()
            )
            out['NORMAL'] = n_acc
        return out

    skin = doc['skins'][0]
    joint_nodes = skin['joints']
    jnames = [doc['nodes'][ni]['name'] for ni in joint_nodes]
    node_by_name = {doc['nodes'][ni]['name']: ni for ni in joint_nodes}

    # The authored face children use model-space positions. Change their
    # parent inverse along with Head to preserve their exact seated fit.
    head = doc['nodes'][node_by_name['Head']]
    head['translation'] = [0, .619, .080]
    for child in head['children']:
        doc['nodes'][child]['matrix'][12:15] = [-v for v in head['translation']]
    for side, s in [('L', -1.0), ('R', 1.0)]:
        for joint, xyz in [('FrontUpper', [.089*s,.276,.130]),
                           ('FrontLower', [.088*s,.183,.106]),
                           ('FrontPaw', [.094*s,.049,.178])]:
            doc['nodes'][node_by_name[joint + '.' + side]]['translation'] = xyz

    centers = {doc['nodes'][ni]['name']: np.array(doc['nodes'][ni].get('translation', [0.0, 0.0, 0.0]), dtype=np.float64)
               for ni in joint_nodes}
    inverses = []
    for ni in joint_nodes:
        t = np.array(doc['nodes'][ni].get('translation', [0.0, 0.0, 0.0]), dtype=np.float64)
        m = np.eye(4, dtype=np.float32)
        m[:3, 3] = -t.astype(np.float32)
        inverses.append(m.T.flatten())
    skin['inverseBindMatrices'] = append_accessor(np.array(inverses, dtype='<f4').tobytes(), len(joint_nodes), 'MAT4', 5126)

    tail_from_basis = make_tail_basis(centers['TailRoot'], centers['TailMid'], centers['TailTip'])

    # 2. Refine front-leg skin weights (using walking-space coords!) + walking-only shoulder/tail-root sculpt on Fur
    fur_mesh = next(m for m in doc['meshes']
                    if any(doc['materials'][p['material']]['name'] == 'Watercolor fur · runtime atlas' for p in m['primitives']))
    fur_p0_wpos = None
    fur_p0_jnt = None
    fur_p0_wgt = None
    parts = []
    for pi, p in enumerate(fur_mesh['primitives']):
        nj, nw = smooth_front_leg_weights(doc, old_bin, p, jnames)
        p['attributes']['JOINTS_0'] = append_accessor(nj.astype(np.uint8).tobytes(), len(nj), 'VEC4', 5121, view_meta={'target': 34962})
        p['attributes']['WEIGHTS_0'] = append_accessor(pack_weights_ubyte(nw).tobytes(), len(nw), 'VEC4', 5121, normalized=True, view_meta={'target': 34962})
        dpos, dnrm = refine_walk_surface_morph(doc, old_bin, p, jnames, nj, nw, update_normals=(pi == 1))
        parts.append((p,nj,nw,dpos,dnrm))
    smooth_walk_seams(doc, old_bin, parts, jnames, centers, tail_from_basis)
    for pi, (p,nj,nw,dpos,dnrm) in enumerate(parts):
        p['targets'][0] = write_morph_target(dpos, dnrm, nrm_step=1/128)
        if pi == 0:
            base_pos = np.array(c.accessor_values(doc, old_bin, p['attributes']['POSITION'], True), dtype=np.float64)
            fur_p0_wpos = base_pos + np.rint(dpos * 32767.0) / 32767.0
            fur_p0_jnt = nj
            fur_p0_wgt = pack_weights_ubyte(nw).astype(np.float64) / 255.0

    # 3. Rebuild HindShins weights + 4 anatomical Walk calf morph targets (POSITION + NORMAL)
    shin_mesh = next(m for m in doc['meshes']
                     if any(doc['materials'][p['material']]['name'] == 'Hidden hind shins • approved coat' for p in m['primitives']))
    shin_prim = shin_mesh['primitives'][0]
    sj, sw, shin_morphs = rebuild_hind_shins_morphs(doc, old_bin, shin_prim, jnames, centers, tail_from_basis, stride, stance)
    shin_prim['attributes']['JOINTS_0'] = append_accessor(sj.astype(np.uint8).tobytes(), len(sj), 'VEC4', 5121, view_meta={'target': 34962})
    shin_prim['attributes']['WEIGHTS_0'] = append_accessor(pack_weights_ubyte(sw).tobytes(), len(sw), 'VEC4', 5121, normalized=True, view_meta={'target': 34962})
    for ti, (dpos, dnrm) in enumerate(shin_morphs):
        shin_prim['targets'][ti] = write_morph_target(dpos, dnrm)

    # 4. Generate Walk animation clip (1.6 s duration, 53 keyframes = full 30fps + 4 exact toe-off subframes)
    duration = 1.6
    phases = sorted(set([i / 48.0 for i in range(49)] + [0.10, 0.35, 0.60, 0.85]))
    times = np.array([p * duration for p in phases], dtype='<f4')
    time_acc = append_accessor(times.tobytes(), len(times), 'SCALAR', 5126,
                               min_v=[float(times[0])], max_v=[float(times[-1])])

    deform_names = [n for n in jnames if n != 'Root']
    trans_tracks = {n: [] for n in deform_names}
    rot_tracks = {n: [] for n in deform_names}
    scale_tracks = {n: [] for n in deform_names}
    prev_quat: dict[str, np.ndarray] = {}

    for ph in phases:
        pose = evaluate_pose(0.0 if abs(ph - 1.0) < 1e-12 else ph, centers, tail_from_basis, stride=stride, stance=stance)
        for name in deform_names:
            bt, bR, bs = pose[name]
            q = Rotation.from_matrix(bR).as_quat()
            if name in prev_quat and float(np.dot(q, prev_quat[name])) < 0.0:
                q = -q
            prev_quat[name] = q.copy()
            trans_tracks[name].append(bt)
            rot_tracks[name].append(q)
            scale_tracks[name].append([bs, bs, bs])

    for name in deform_names:
        trans_tracks[name][-1] = trans_tracks[name][0]
        if float(np.dot(rot_tracks[name][-1], rot_tracks[name][0])) < 0.0:
            rot_tracks[name][-1] = -rot_tracks[name][-1]
        assert np.abs(rot_tracks[name][-1] - rot_tracks[name][0]).max() < 1e-6
        rot_tracks[name][-1] = rot_tracks[name][0]

    samplers = []
    channels = []

    def add_channel(node_idx: int, path: str, values: np.ndarray, acc_type: str, t_acc: int = time_acc):
        out_acc = append_accessor(values.astype('<f4').tobytes(), len(values), acc_type, 5126)
        si = len(samplers)
        samplers.append({'input': t_acc, 'output': out_acc, 'interpolation': 'LINEAR'})
        channels.append({'sampler': si, 'target': {'node': node_idx, 'path': path}})

    for name in deform_names:
        ni = node_by_name[name]
        add_channel(ni, 'translation', np.array(trans_tracks[name]), 'VEC3')
        add_channel(ni, 'rotation', np.array(rot_tracks[name]), 'VEC4')
        sc = np.array(scale_tracks[name])
        if np.abs(sc - 1.0).max() > 1e-6:
            add_channel(ni, 'scale', sc, 'VEC3')

    shin_node = next(i for i, n in enumerate(doc['nodes']) if n.get('name', '').endswith('_HindShins'))
    shin_w = []
    for ph in phases:
        p4 = (ph * 4.0) % 4.0
        idx_p = int(p4)
        frac = p4 - idx_p
        row = [0.0, 0.0, 0.0, 0.0]
        row[idx_p] = 1.0 - frac
        row[(idx_p + 1) % 4] = frac
        shin_w.extend(row)
    add_channel(shin_node, 'weights', np.array(shin_w), 'SCALAR')

    fur_node = next(i for i, n in enumerate(doc['nodes']) if n.get('name', '').endswith('_Fur'))
    const_t_acc = append_accessor(np.array([0.0, duration], dtype='<f4').tobytes(), 2, 'SCALAR', 5126,
                                  min_v=[0.0], max_v=[duration])
    add_channel(fur_node, 'weights', np.array([1.0, 1.0], dtype='<f4'), 'SCALAR', t_acc=const_t_acc)

    doc['animations'] = [{'name': 'Walk', 'channels': channels, 'samplers': samplers}]
    doc['buffers'][0]['byteLength'] = len(binary)

    # 5. Measure exact max radius & ground bounds across 96 phases
    max_r = 0.0
    max_body_r = 0.0
    min_y = 1e9
    tail_set = {jnames.index('TailRoot'), jnames.index('TailMid'), jnames.index('TailTip')}
    is_tail = np.array([int(fur_p0_jnt[i, np.argmax(fur_p0_wgt[i])]) in tail_set for i in range(len(fur_p0_wpos))])
    pts_h = np.concatenate([fur_p0_wpos, np.ones((len(fur_p0_wpos), 1))], axis=1)
    for k in range(96):
        ph = k / 96.0
        pose = evaluate_pose(ph, centers, tail_from_basis, stride=stride, stance=stance)
        mats = np.zeros((len(jnames), 4, 4), dtype=np.float64)
        mats[0] = np.eye(4)
        for name, (bt, bR, bs) in pose.items():
            ji = jnames.index(name)
            mats[ji] = mat4_trs(bt, bR, bs) @ mat4_trs(-centers[name], np.eye(3), 1.0)
        out_pts = np.zeros((len(fur_p0_wpos), 3), dtype=np.float64)
        for slot in range(4):
            M = mats[fur_p0_jnt[:, slot]]
            w = fur_p0_wgt[:, slot:slot + 1]
            out_pts += w * np.einsum('nij,nj->ni', M, pts_h)[:, :3]
        r = np.hypot(out_pts[:, 0], out_pts[:, 2])
        max_r = max(max_r, float(r.max()))
        max_body_r = max(max_body_r, float(r[~is_tail].max()))
        min_y = min(min_y, float(out_pts[:, 1].min()))

    rig_node = next(n for n in doc['nodes'] if 'catWalkStride' in n.get('extras', {}))
    walk_radius = round(max(0.71, max_r + 0.005), 3)
    rig_node['extras']['catWalkStride'] = stride
    rig_node['extras']['catWalkStanceFraction'] = stance
    rig_node['extras']['catWalkRadius'] = walk_radius
    rig_node['extras']['catWalkDuration'] = duration

    uncompacted = c.write_glb(doc, bytes(binary))
    packed, _ = c.compact(uncompacted, compact_normals=False)
    output_path.write_bytes(packed)

    summary = {
        'input': str(input_path),
        'output': str(output_path),
        'packedBytes': len(packed),
        'stride': stride,
        'stance': stance,
        'measuredMaxRadius': round(max_r, 4),
        'measuredBodyRadiusNoTail': round(max_body_r, 4),
        'exportedWalkRadius': walk_radius,
        'measuredMinY': round(min_y, 5),
        'channels': len(c.parse_glb(packed)[0]['animations'][0]['channels']),
    }
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == '__main__':
    refine_glb(Path(sys.argv[1]), Path(sys.argv[2]))
