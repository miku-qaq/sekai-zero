"""Limb contours and posed hands. Coordinates follow the catalog sculptures' existing joints."""

from math import pi

import numpy as np
from build_figures_shapes import mix, smooth, unit

SKIN = "ffe2d2"


def leg(f, hip, knee, ankle, side, color, boot):
    femur = knee - hip
    shin = ankle - knee
    # Smooth the patella into the tibial crest; place the calf mass above the middle
    # of the shin and narrow the Achilles before the malleoli flare out again.
    path, width, depth = [], [], []
    for t, w, d, outer, front in [
        (0, 0.109, 0.112, 0, 0),
        (0.19, 0.126, 0.126, 0.009, -0.009),
        (0.40, 0.117, 0.119, 0.013, -0.002),
        (0.63, 0.104, 0.105, 0.008, 0.005),
        (0.80, 0.088, 0.087, 0.001, 0.013),
        (0.925, 0.074, 0.080, -0.005, 0.014),
        (1, 0.078, 0.082, -0.006, 0.016),
    ]:
        point = hip + femur * t + [side * outer, 0, front]
        if f.num == 7 and side < 0:
            # Ease the weight-bearing thigh into the skirt before splaying the knee.
            point[0] += np.interp(
                t, [0, 0.19, 0.4, 0.63, 1], [0.018, 0.043, 0.034, 0.009, 0]
            )
        path.append(point)
        width.append(w)
        depth.append(d)
    stop = 1 - boot
    shank = np.array(
        [
            (0, 0.078, 0.082, -0.006, 0.016),
            (0.11, 0.071, 0.068, -0.001, 0.004),
            (0.23, 0.083, 0.080, 0.004, -0.011),
            (0.35, 0.094, 0.090, 0.008, -0.028),
            (0.48, 0.084, 0.082, 0.006, -0.030),
            (0.65, 0.063, 0.064, 0.002, -0.022),
            (0.80, 0.046, 0.047, 0, -0.015),
            (0.88, 0.041, 0.042, -0.002, -0.011),
            (0.955, 0.047, 0.045, -0.002, -0.004),
            (1, 0.045, 0.044, 0, 0),
        ]
    )
    for t in [*shank[(shank[:, 0] > 0) & (shank[:, 0] < stop), 0], stop]:
        w, d, outer, front = [
            np.interp(t, shank[:, 0], shank[:, i]) for i in range(1, 5)
        ]
        if boot:
            # The shaft hides the end; bury it inside the existing cuff.
            endblend = np.clip((t - stop + 0.12) / 0.12, 0, 1)
            w = w * (1 - 0.20 * endblend)
            d = d * (1 - 0.20 * endblend)
        path.append(knee + shin * t + [side * outer, 0, front])
        width.append(w)
        depth.append(d)
    f.stroke("Leg sculpture", color, path, width, depth, n=22, steps=3)


def arm(f, shoulder, elbow, wrist, side):
    upper = elbow - shoulder
    lower = wrist - elbow
    bent_wrist = f.num == 6 and side > 0
    # Start the deltoid inside the torso; the elbow has a narrow bony tip and the
    # forearm broadens again before twisting into the flattened wrist.
    path = [
        shoulder - side * np.array([0.078, 0, 0]) + [0, 0.022, -0.013],
        shoulder - side * np.array([0.032, 0, 0]) + [0, 0.008, -0.003],
        shoulder + upper * 0.11,
        shoulder + upper * 0.29 + [side * 0.005, 0, 0.011],
        shoulder + upper * 0.57 + [0, 0, 0.008],
        shoulder + upper * 0.80 + [0, 0, 0.004],
        elbow + [0, 0, -0.008],
        elbow + lower * 0.15 + [side * 0.004, 0, -0.003],
        elbow + lower * 0.32 + [0, 0, 0.005],
        elbow + lower * 0.58,
        elbow + lower * 0.80,
        elbow + lower * 0.96,
        wrist - unit(lower) * 0.006 if bent_wrist else wrist,
    ]
    f.stroke(
        "Arms",
        SKIN,
        path,
        [
            0.060,
            0.089,
            0.101,
            0.094,
            0.075,
            0.058,
            0.062,
            0.068,
            0.075,
            0.060,
            0.045,
            0.038,
            0.032 if bent_wrist else 0.043,
        ],
        [
            0.068,
            0.089,
            0.096,
            0.087,
            0.073,
            0.057,
            0.065,
            0.065,
            0.067,
            0.051,
            0.040,
            0.033,
            0.028 if bent_wrist else 0.035,
        ],
        n=22,
        steps=3,
    )
    if bent_wrist:
        # The palm turns over the rim. Round the exposed heel of the hand.
        f.orb("Arms", SKIN, wrist, (0.040, 0.038, 0.039), n=20, rows=14)


def hand(f, side, elbow, wrist):
    # The salute, bonnet touch and staff grip have different finger articulation.
    gestures = {
        1: ("grip", "touch"),
        2: ("touch", "relax"),
        4: ("grip", "grip"),
        5: ("touch", "offer"),
        6: ("curl", "offer"),
        7: ("peace", "hip"),
        8: ("grip", "touch"),
        9: ("touch", "offer"),
        10: ("grip", "relax"),
        11: ("grip", "grip"),
        12: ("touch", "grip"),
        13: ("offer", "grip"),
        14: ("grip", "relax"),
        15: ("offer", "touch"),
        16: ("offer", "relax"),
        17: ("grip", "touch"),
    }
    gesture = gestures[f.num][0 if side == -1 else 1]
    forearm = unit(wrist - elbow)
    if gesture == "peace":
        # The fingers fan in the plane of the face. The wrist sits forward
        # of the temple so neither fingertip disappears under the side lock.
        forward = unit(np.array([0.959, 0.026, -0.283]))
        lateral = np.array([0, 1, 0])
    elif gesture == "hip":
        forward = unit(np.array([-0.14, -0.58, 0.81]))
        lateral = np.array([0, 1, 0])
    elif f.num == 6 and side > 0:
        # Rest the heel of the hand on top of the float and let the fingertips
        # curl over the far edge, clear of the rounded sidewall after posing.
        forward = unit(np.array([0.91, -0.34, -0.31]))
        lateral = np.array([0.31, 0.0, 0.91])
    elif f.num == 14 and side < 0:
        # Align the knuckles with the staff passing diagonally behind the dress.
        forward = unit(np.array([0.387, -0.919, -0.078]))
        lateral = np.array([0.821, 0.536, -0.27])
    elif f.num == 8 and side < 0:
        # Her palm rests over the broom; the fingers fold toward its underside.
        forward = unit(np.array([-0.21, -0.932, 0.30]))
        lateral = np.array([1.0, 0, 0])
    else:
        forward = unit(forearm + [0, -0.085, 0.015])
        lateral = np.cross(forward, [0, 0, 1]) * side
    lateral = unit(lateral - forward * np.dot(lateral, forward))
    normal = np.cross(forward, lateral)
    dorsal = normal if normal[2] > 0 else -normal
    if f.num == 6 and side > 0 and dorsal[1] < 0:
        dorsal = -dorsal
    skin = "f8f1f5" if f.num == 1 else SKIN
    # The dorsal and palmar surfaces split along four arched scallops.
    # Each scallop becomes the first ring of a finger, sharing the web contour.
    lengths = np.array([0.095, 0.103, 0.097, 0.081])
    radii = np.array([0.0135, 0.0133, 0.0126, 0.0108])
    if gesture == "peace":
        radii *= 1.04
        lengths += [0.011, 0.007, -0.001, -0.006]
    edges = np.r_[radii.sum(), radii.sum() - 2 * radii.cumsum()]
    web = np.array([0.090, 0.094, 0.093, 0.086, 0.073])
    if gesture == "peace":
        web += [0.010, 0.008, 0.004, 0, 0]
    half = 8
    theta = np.arange(half * 2) * pi / half
    sections = []
    for i, r in enumerate(radii):
        across = (edges[i] + edges[i + 1]) / 2 + r * np.cos(theta)
        extension = np.interp(across, edges[i : i + 2][::-1], web[i : i + 2][::-1])
        sections.append(
            wrist
            + extension[:, None] * forward
            + across[:, None] * lateral
            + (r * 0.95 * np.sin(theta))[:, None] * normal
        )
    bridge = np.vstack(
        [row[:half] for row in sections]
        + [np.roll(row, -half, axis=0)[:half] for row in sections[::-1]]
    )
    a = np.arange(len(bridge)) * 2 * pi / len(bridge)
    ca, sa = np.cos(a), np.sin(a)
    rows = []
    for t, w, d, bulge, transition in [
        (-0.031, 0.030, 0.023, 0, 0),
        (-0.013, 0.036, 0.029, 0, 0),
        (0, 0.038, 0.031, 0, 0),
        (0.016, 0.040, 0.029, 0.003, 0),
        (0.035, 0.044, 0.027, 0.007, 0),
        (0.050, 0.049, 0.025, 0.006, 0.05),
        (0.063, 0.052, 0.024, 0.003, 0.16),
        (0.071, 0.054, 0.022, 0.002, 0.37),
        (0.077, 0.053, 0.020, 0, 0.60),
        (0.081, 0.053, 0.019, 0, 0.82),
    ]:
        x = w * np.sign(ca) * abs(ca) ** 0.80 + bulge * np.maximum(0, ca)
        z = d * np.sign(sa) * abs(sa) ** 0.86
        center = wrist + (forearm if t < 0 else forward) * t
        row = center + x[:, None] * lateral + z[:, None] * normal
        row -= (0.006 * (x / w) ** 2 * min(1, max(t, 0) / 0.06))[:, None] * dorsal
        rows.append(row * (1 - transition) + transition * bridge)
    f.surface("Articulated palms", f.material(skin), [*rows, bridge])
    flex, spread = {
        "offer": ((0.09, 0.21, 0.38, 0.51), (0.17, 0.03, -0.11, -0.25)),
        "relax": ((0.21, 0.35, 0.53, 0.67), (0.08, 0.005, -0.07, -0.15)),
        "touch": ((0.13, 0.27, 0.54, 0.75), (0.12, 0.018, -0.07, -0.15)),
        "curl": ((0.58, 0.81, 0.94, 0.98), (0.04, 0, -0.04, -0.07)),
        "grip": ((0.91, 0.98, 1, 1.01), (0.03, 0, -0.025, -0.04)),
        "peace": ((0, 0, 1.17, 1.23), (0, 0, -0.026, -0.009)),
        "hip": ((0.28, 0.36, 0.42, 0.52), (0.09, 0.013, -0.069, -0.15)),
    }[gesture]
    for i, start in enumerate(sections):
        root = (start[0] + start[half]) / 2
        direction = unit(forward + lateral * spread[i])
        if gesture == "peace" and i < 2:
            tip = np.array([(-0.005, 2.841, 0.359), (-0.006, 2.675, 0.346)][i])
            joint = root * 0.56 + tip * 0.44 + [0, 0.003, 0.005]
            dip = root * 0.26 + tip * 0.74 + [0, 0.002, 0.004]
        elif gesture == "hip":
            # Follow the taper around the waist. The outer fingers reach farther
            # down the hip; the index is highest on the front of the blouse.
            tip = np.array(
                [
                    (0.218, 1.803, 0.139),
                    (0.233, 1.782, 0.125),
                    (0.253, 1.765, 0.107),
                    (0.273, 1.752, 0.085),
                ][i]
            )
            joint = 0.57 * root + 0.43 * tip + [0.007, 0, 0.004]
            dip = 0.27 * root + 0.73 * tip + [0.005, 0, 0.002]
        else:

            def bent(angle, direction=direction):
                return direction * np.cos(angle) - dorsal * np.sin(angle)

            length = lengths[i]
            joint = root + length * 0.44 * bent(flex[i] * 0.23)
            dip = joint + length * 0.31 * bent(flex[i] * 1.27)
            tip = dip + length * 0.25 * bent(flex[i] * 2.02)
        sculpt_digit(
            f, skin, start, root, joint, dip, tip, lateral, dorsal, radii[i], i
        )

    # The thumb emerges from the tapered thenar pad. Its two phalanges rotate
    # across the bent fingers for a fist or follow the radial wrist for a salute.
    def point(x, y, z):
        return wrist + x * forward + y * lateral + z * dorsal

    thumb = [point(0.018, 0.019, -0.004), point(0.039, 0.039, -0.006)]
    if gesture == "peace":
        thumb += [
            point(0.054, 0.048, -0.026),
            point(0.076, 0.032, -0.045),
            point(0.091, -0.002, -0.053),
            point(0.092, -0.010, -0.051),
        ]
    elif gesture == "hip":
        thumb += [
            point(0.052, 0.051, -0.009),
            point(0.058, 0.058, -0.018),
            point(0.069, 0.063, -0.024),
            point(0.074, 0.064, -0.027),
        ]
    elif gesture in ("grip", "curl"):
        thumb += [
            point(0.063, 0.054, -0.024),
            point(0.084, 0.043, -0.045),
            point(0.108, 0.014, -0.057),
            point(0.111, 0.008, -0.059),
        ]
    else:
        thumb += [
            point(0.059, 0.059, -0.016),
            point(0.073, 0.069, -0.021),
            point(0.096, 0.077, -0.031),
            point(0.102, 0.079, -0.034),
        ]
    f.stroke(
        "Opposing thumbs",
        skin,
        thumb,
        [0.018, 0.020, 0.017, 0.014, 0.011, 0.0006],
        [0.015, 0.018, 0.015, 0.013, 0.010, 0.0006],
        ref=lateral,
        n=16,
        steps=3,
    )


def sculpt_digit(f, skin, start, root, joint, dip, tip, lateral, dorsal, radius, index):
    """Continuous nail bed, curved finger pad and two slightly raised knuckles."""
    last = unit(tip - dip)
    path = smooth([root, (root + joint) / 2, joint, dip, tip - last * 0.008, tip], 4)
    tangent = unit(np.gradient(path, axis=0))
    across = unit(lateral - (tangent @ lateral)[:, None] * tangent)
    deep = np.cross(tangent, across)
    nail_side = 1 if deep[0] @ dorsal > 0 else -1
    theta = np.arange(len(start)) * 2 * pi / len(start)
    u = np.arange(len(path)) / 4
    widths = radius * np.interp(
        u,
        [0, 1, 2, 2.5, 3, 3.4, 4, 4.5, 4.75, 5],
        [1, 0.95, 0.94, 0.82, 0.83, 0.78, 0.75, 0.61, 0.43, 0.04],
    )
    depth = widths * np.interp(
        u, [0, 1, 2, 3, 4, 5], [0.95, 0.99, 0.92, 0.91, 0.96, 0.96]
    )
    cross = np.cos(theta)[None, :, None] * (widths[:, None] * across)[:, None, :]
    cross += np.sin(theta)[None, :, None] * (depth[:, None] * deep)[:, None, :]
    rings = path[:, None, :] + cross
    rings[0] = start
    f.surface("Finger joints", f.material(skin), rings)
    if f.num == 1:
        return
    # Follow the last dorsal arc instead of placing a flat disc beyond the tip.
    manicure = mix(skin, "e998a4", 0.38)
    if f.num == 7:
        manicure = ["e996b5", "95d9f6", "f1a4c8", "b8a4dc"][index]
    nail = []
    for j, arc in zip(range(13, 19), (0.36, 0.63, 0.74, 0.76, 0.70, 0.42)):
        a = np.linspace(-arc, arc, 7)
        nail.append(
            path[j]
            + (widths[j] * np.sin(a))[:, None] * across[j]
            + (depth[j] * np.cos(a) + 0.00055)[:, None] * deep[j] * nail_side
        )
    f.surface(
        "Natural nail beds",
        f.material(manicure, 0.10),
        nail,
        reverse=nail_side > 0,
        closed=False,
    )
