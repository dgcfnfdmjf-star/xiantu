"""Bake the standing GLB's +Z Walk. Units are metres, +Y is up.

All deform joints are siblings of Body. Translation keys are absolute joint
origins and rotations are deltas from the neutral standing frame. No seated
pose, uncoiling transformation or corrective scale participates in the clip.
"""
from math import atan2, cos, hypot, pi, radians, sin, sqrt, tau

# At fixed island speed a shorter stride means more steps per second.
STRIDES = {'orange': .390, 'calico': .416, 'black': .448, 'tabby': .430}
SAMPLES = 48
DURATION = 1.6
STANCE = .60
IDENTITY = (0., 0., 0., 1.)


def foot(u, stride):
    """Linearly planted until toe-off. Match velocity and acceleration at both ends."""
    z = stride * (.5 * STANCE - u)
    if u <= STANCE:
        return z, 0.
    t = (u - STANCE) / (1 - STANCE)
    ease = t**3 * (10 + t * (-15 + 6 * t))
    return z + stride * ease, .040 * sin(pi * t)**2


def pitch(angle):
    return sin(.5 * angle), 0., 0., cos(.5 * angle)


def hinge(a, b, start, end):
    """Sagittal rotation taking the standing segment a→b to start→end."""
    rest = atan2(b[2] - a[2], a[1] - b[1])
    now = atan2(end[2] - start[2], start[1] - end[1])
    return rest - now


def knee(a, b, c, start, end, forward):
    """Two-link IK. Fold stifles forward, elbows back.

    Ease into full extension over the last few millimetres of reach so
    adjacent animation keys cannot flip a nearly straight joint.
    """
    upper = hypot(b[1] - a[1], b[2] - a[2])
    lower = hypot(c[1] - b[1], c[2] - b[2])
    dy, dz = end[1] - start[1], end[2] - start[2]
    length = hypot(dy, dz)
    along = (upper**2 - lower**2 + length**2) / (2 * length)
    bend2 = upper**2 - along**2
    bend = sqrt(.5 * (bend2 + hypot(bend2, .025**2)))
    if not forward:
        bend = -bend
    return (b[0], start[1] + (dy * along + dz * bend) / length,
            start[2] + (dz * along - dy * bend) / length)


def around_x(p, origin, moved, angle):
    dy, dz = p[1] - origin[1], p[2] - origin[2]
    return (p[0] + moved[0] - origin[0],
            moved[1] + cos(angle)*dy - sin(angle)*dz,
            moved[2] + sin(angle)*dy + cos(angle)*dz)


def leg(keys, bind, side, rear, phase, stride, bob):
    # Rear left leads front left by one beat. The opposite pair follows
    # half a cycle later. Runtime track() and plant() share this clock.
    u = (phase + (.5 if side == 'R' else 0) + (.25 if rear else 0)) % 1
    reach, lift = foot(u, stride)
    limb = 'Rear' if rear else 'Front'
    upper, lower, paw = [limb + part + '.' + side for part in ('Upper', 'Lower', 'Paw')]
    a, b, p = bind[upper], bind[lower], bind[paw]
    goal = (p[0], p[1] + lift, p[2] + reach)
    keys[paw] = (goal, IDENTITY)

    # Glide the scapula along the thorax. The hip has much less excursion.
    glide = (.07 if rear else .21) * reach
    start = (a[0], a[1] + bob, a[2] + glide)
    if rear:
        ankle = 'RearAnkle.' + side
        c = bind[ankle]
        # The hock pivots on the planted paw. Straighten as the leg trails.
        angle = -.95 * reach + .13 * (lift / .040)
        end = around_x(c, p, goal, angle)
        keys[ankle] = (end, pitch(angle))
    else:
        c, end = p, goal
    joint = knee(a, b, c, start, end, rear)
    angle = hinge(a, b, start, joint)
    keys[upper] = (start, pitch(angle))
    keys[lower] = (joint, pitch(hinge(b, c, joint, end)))
    if rear:
        name = 'Haunch.' + side
        keys[name] = (around_x(bind[name], a, start, angle), pitch(angle))


def tail(keys, bind, phase, sway, bob):
    """Delayed lateral wave about the already raised standing tail."""
    for i, name in enumerate(('TailRoot', 'TailMid', 'TailTip')):
        p = bind[name]
        if i == 0:
            moved = (p[0] + sway, p[1] + bob, p[2])
        else:
            dx, dy, dz = (a - b for a, b in zip(p, parent))
            moved = (moved[0] + dx*cos(yaw) + dz*sin(yaw), moved[1] + dy,
                     moved[2] - dx*sin(yaw) + dz*cos(yaw))
        yaw = (.09 + .12*i) * sin(tau*phase - .5 - .85*i)
        keys[name] = (moved, (0., sin(.5*yaw), 0., cos(.5*yaw)))
        parent = p


def frames(bind, kind):
    """Return (stride, seconds, 49 poses), including the duplicate closing key."""
    stride = STRIDES[kind]
    shoulder, hip = bind['FrontUpper.L'], bind['RearUpper.L']
    span = shoulder[2] - hip[2]
    amplitude = .025 * shoulder[1] / .74
    clip = []
    for i in range(SAMPLES):
        phase = i / SAMPLES
        # Two weight transfers per cycle. The pelvis lags the chest by
        # 30% of one rise/fall wave. Peak occurs just before mid-stance.
        wave = 2 * tau * (phase - .205)
        chest = amplitude * cos(wave)
        rump = amplitude * cos(wave - .30*tau)
        sway = -.004 * sin(tau*phase)
        angle = max(-radians(2), min(radians(2), atan2(rump - chest, span)))
        pose = {'Root': ((0., 0., 0.), IDENTITY)}
        for name in ('Pelvis', 'Body', 'Spine', 'Chest', 'Neck', 'Head'):
            x, y, z = bind[name]
            # Interpolate once in model space. Never accumulate pitch up a
            # hierarchy or give the middle of the back its own oscillation.
            mix = max(0., min(1., (z - hip[2]) / span))
            bob = rump + mix * (chest - rump)
            q = pitch(angle)
            if name == 'Head':
                bob = .58 * amplitude * cos(wave - .4)
                q = pitch(.015*sin(wave - .4))
            pose[name] = ((x + sway, y + bob, z), q)
        for side in ('L', 'R'):
            leg(pose, bind, side, False, phase, stride, chest)
            leg(pose, bind, side, True, phase, stride, rump)
        tail(pose, bind, phase, sway, rump)
        clip.append(pose)
    clip.append(clip[0].copy())
    return stride, DURATION, clip
