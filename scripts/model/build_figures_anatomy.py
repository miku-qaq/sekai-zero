"""Limb contours and posed hands. Coordinates follow the catalog sculptures' existing joints."""

from math import pi

import numpy as np
from build_figures_shapes import mix, unit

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
        path.append(hip + femur * t + [side * outer, 0, front])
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
        wrist,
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
            0.043,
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
            0.035,
        ],
        n=22,
        steps=3,
    )


def hand(f, side, elbow, wrist):
    # The salute, bonnet touch and staff grip have different finger articulation.
    gestures = {
        1: ("grip", "touch"),
        2: ("touch", "relax"),
        4: ("grip", "grip"),
        5: ("touch", "offer"),
        6: ("curl", "offer"),
        7: ("peace", "curl"),
        8: ("grip", "touch"),
        9: ("touch", "offer"),
        10: ("grip", "relax"),
        11: ("grip", "grip"),
        12: ("touch", "grip"),
        13: ("offer", "grip"),
        14: ("relax", "grip"),
        15: ("offer", "touch"),
        16: ("offer", "relax"),
        17: ("grip", "touch"),
    }
    gesture = gestures[f.num][0 if side == -1 else 1]
    forearm = unit(wrist - elbow)
    forward = (
        unit(np.array([0.96, 0.17, 0.44]))
        if gesture == "peace"
        else unit(forearm + [0, -0.085, 0.015])
    )
    lateral = unit(np.cross(forward, np.array([0, 0, 1.0]))) * side
    if gesture == "peace":
        lateral = unit(np.cross(forward, np.array([0, 0, -1.0])))
    normal = np.cross(forward, lateral)
    dorsal = normal if normal[2] > 0 else -normal
    skin = "f8f1f5" if f.num == 1 else SKIN
    # Flattened elliptical palm with a waist at the wrist and biased thenar pad.
    a = np.linspace(0, 2 * pi, 24, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    rows = []
    for t, w, d, bulge in [
        (-0.031, 0.030, 0.023, 0),
        (-0.014, 0.040, 0.032, 0),
        (0, 0.042, 0.034, 0),
        (0.021, 0.047, 0.031, 0.003),
        (0.048, 0.055, 0.032, 0.007),
        (0.077, 0.057, 0.030, 0.005),
        (0.096, 0.053, 0.025, 0.001),
        (0.106, 0.050, 0.019, 0),
        (0.111, 0.041, 0.013, 0),
        (0.114, 0.030, 0.006, 0),
        (0.115, 0.002, 0.001, 0),
    ]:
        shift = forearm * (0.012 * np.exp(-(((t - 0.018) / 0.024) ** 2)))
        row = (w * np.sign(ca) * abs(ca) ** 0.83)[:, None] * lateral
        row += (d * np.sign(sa) * abs(sa) ** 0.83)[:, None] * normal
        row += bulge * np.maximum(0, ca)[:, None] * lateral
        knuckle_arc = (0.007 - 0.012 * ca**2) * np.clip((t - 0.05) / 0.06, 0, 1)
        rows.append(wrist + t * forward + shift + row + knuckle_arc[:, None] * forward)
    f.surface("Articulated palms", f.material(skin), rows)
    curl = {
        "offer": (0.10, 0.18, 0.34, 0.50),
        "relax": (0.24, 0.42, 0.58, 0.74),
        "touch": (0.16, 0.32, 0.61, 0.78),
        "curl": (0.62, 0.86, 0.96, 1.05),
        "grip": (0.85, 1, 1, 1.06),
        "peace": (0.04, 0.06, 0.95, 1.08),
    }[gesture]
    spreads = {
        "offer": (0.17, 0.025, -0.10, -0.26),
        "relax": (0.06, 0, -0.055, -0.12),
        "touch": (0.12, 0.018, -0.07, -0.15),
        "curl": (0.04, 0, -0.04, -0.08),
        "grip": (0.03, 0, -0.025, -0.05),
        "peace": (0.72, -0.62, -0.10, -0.12),
    }[gesture]
    for i, (offset, length, radius) in enumerate(
        [
            (0.038, 0.088, 0.0134),
            (0.0125, 0.099, 0.0137),
            (-0.014, 0.092, 0.0126),
            (-0.039, 0.073, 0.0111),
        ]
    ):
        center = wrist + forward * (0.088 + 0.009 * np.cos(i - 1)) + lateral * offset
        axis = unit(forward + lateral * spreads[i])
        angle = curl[i]
        knuckle = center + axis * (length * 0.44) + dorsal * 0.004
        mid = knuckle + length * 0.34 * (
            axis * np.cos(angle * 0.96) - dorsal * np.sin(angle * 0.96)
        )
        tipaxis = unit(axis * np.cos(angle * 1.85) - dorsal * np.sin(angle * 1.85))
        pad = mid + tipaxis * (length * 0.14)
        tip = mid + tipaxis * (length * 0.25)
        f.stroke(
            "Finger joints",
            skin,
            [
                center,
                center + axis * 0.013,
                knuckle,
                mid,
                pad,
                tip,
                tip + tipaxis * 0.003,
            ],
            [
                radius * 0.79,
                radius,
                radius * 0.91,
                radius * 0.82,
                radius * 0.78,
                radius * 0.46,
                0.001,
            ],
            [
                radius * 0.71,
                radius * 0.90,
                radius * 0.84,
                radius * 0.74,
                radius * 0.70,
                radius * 0.44,
                0.001,
            ],
            n=12,
            steps=3,
            ref=lateral,
        )
        if f.num != 1:
            # A tiny domed nail follows the last joint, on the back of the finger.
            tipnormal = unit(dorsal - tipaxis * np.dot(dorsal, tipaxis))
            start = mid + tipaxis * 0.004 + tipnormal * (radius * 0.71)
            end = tip - tipaxis * 0.004 + tipnormal * (radius * 0.54)
            f.stroke(
                "Natural nail beds",
                mix(skin, "d99e9e", 0.28),
                [start, (start + end) / 2 + tipnormal * 0.001, end],
                [radius * 0.26, radius * 0.50, radius * 0.24],
                [0.001, 0.002, 0.001],
                n=9,
                steps=2,
                ref=lateral,
            )
    thumbbase = wrist + 0.044 * forward + 0.029 * lateral
    thumbjoint = thumbbase + 0.032 * lateral + 0.022 * forward - 0.009 * dorsal
    thumbcurl = 0.030 if gesture in ("grip", "curl", "peace") else 0.010
    thumbtip = thumbjoint + 0.012 * lateral + 0.041 * forward - thumbcurl * dorsal
    if gesture == "peace":
        thumbtip = thumbjoint - 0.033 * lateral + 0.035 * forward + 0.013 * dorsal
    f.stroke(
        "Opposing thumbs",
        skin,
        [
            thumbbase,
            thumbjoint,
            (thumbjoint + thumbtip) * 0.5 + 0.004 * lateral,
            thumbtip,
            thumbtip + 0.003 * forward,
        ],
        [0.027, 0.021, 0.016, 0.011, 0.002],
        [0.020, 0.017, 0.014, 0.010, 0.002],
        ref=lateral,
        n=13,
    )
