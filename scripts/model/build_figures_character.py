"""Shared anatomy and painting for the sixteen individual catalog sculptures."""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from build_figures_shapes import Sculpt, face_paint, mix, smooth, unit

SKIN = "ffe2d2"
WHITE = "f7f4fa"
INK = "353044"
GOLD = "c8a364"

# Hair, eyes, bodice, skirt, trim and shoe pigments sampled by eye from each reference.
PALETTES = {
    1: ("118da6", "24a8b6", "f4f2fa", "f4f2fa", "e5599a", "eee8f2"),
    2: ("19cabe", "27b3b3", "fff9ed", "f3ede6", "cbb77f", "e1c6a1"),
    4: ("e492c2", "e2a448", "f4cfad", "382640", "e3a035", "e3a544"),
    5: ("c9cced", "ab8b53", "f1e8da", "3e3a4d", "6c637e", "353244"),
    6: ("a0d8ef", "bc525b", "fff3ec", "f7e5e9", "d5596e", SKIN),
    7: ("dfd2ef", "8b75ba", "adcae9", "adc6e4", "fcf2e6", "a8c9dc"),
    8: ("cabbcf", "8c78af", "e3d9e0", "4f4654", "bb946a", "3f3849"),
    9: ("553744", "ae4351", "47313c", "3d313b", "c58f57", "41323c"),
    10: ("73c7b7", "489f9c", "312f39", "3c3241", "b99356", "443842"),
    11: ("b74652", "d18a45", "8e2e46", "892946", "d4a55c", "af4152"),
    12: ("edc36a", "c69c50", "f4efe5", "efebe0", "ac8d4a", "eee7d6"),
    13: ("6866ad", "76649c", "eae3d8", "635765", "997142", "ebd9bc"),
    14: ("d4cbd2", "69a49b", "e8dccb", "e7dbca", "ab8c52", "715240"),
    15: ("1296a4", "3ba6af", "f5f2ef", "d5dce2", "bf4952", "e6eeed"),
    16: ("83a86b", "739b70", "eee1ce", "f5e7d9", "ba9a68", "d3b893"),
    17: ("e59fc7", "bf7497", "f8e4ef", "e5aaca", "b88aaf", "f9eaf4"),
}

# Each leg follows hip -> knee -> ankle. Forearms are positioned at the reference props.
POSE = {
    1: (
        ((-0.19, 0.88, 0.01), (-0.11, 0.20, 0.10)),
        ((0.16, 0.90, -0.05), (0.08, 0.35, -0.08)),
        ((-0.55, 1.94, 0.10), (-0.94, 2.13, 0.23)),
        ((0.47, 2.50, 0.08), (0.38, 2.93, 0.15)),
    ),
    2: (
        ((-0.11, 0.89, 0.02), (-0.14, 0.23, 0.02)),
        ((0.12, 0.95, 0.08), (0.07, 0.37, 0.17)),
        ((-0.42, 1.94, 0.04), (-0.39, 1.60, 0.13)),
        ((0.43, 1.91, 0.05), (0.32, 1.58, 0.17)),
    ),
    4: (
        ((-0.49, 1.16, 0.12), (-0.21, 1.29, -0.4)),
        ((0.09, 1.14, 0.19), (0.62, 1.21, -0.13)),
        ((-0.66, 2.65, 0.06), (-0.42, 3.00, 0.14)),
        ((0.41, 2.78, -0.18), (-0.43, 3.04, 0.12)),
    ),
    5: (
        ((-0.18, 0.95, -0.14), (-0.39, 0.54, -0.27)),
        ((0.17, 0.89, 0.05), (0.12, 0.22, 0.18)),
        ((-0.43, 1.95, 0.05), (-0.15, 2.22, 0.29)),
        ((0.49, 1.91, 0.11), (0.76, 2.03, 0.16)),
    ),
    6: (
        ((-0.40, 1.91, 0.62), (-0.62, 1.19, 1.05)),
        ((0.13, 1.76, 0.66), (-0.19, 1.17, 1.07)),
        ((-0.57, 1.91, 0.23), (-0.38, 2.36, 0.22)),
        ((0.47, 1.81, -0.07), (0.83, 1.46, -0.11)),
    ),
    7: (
        ((-0.27, 0.91, 0.05), (-0.54, 0.20, 0.04)),
        ((0.14, 0.92, -0.02), (0.21, 0.21, -0.02)),
        ((-0.62, 2.23, 0.09), (-0.38, 2.68, 0.22)),
        ((0.61, 2.0, 0.08), (0.31, 1.87, 0.27)),
    ),
    8: (
        ((-0.14, 1.54, 0.66), (0.04, 0.82, 0.84)),
        ((0.24, 1.55, 0.60), (0.37, 0.84, 0.88)),
        ((-0.48, 1.94, 0.12), (-0.64, 1.64, 0.19)),
        ((0.53, 2.08, 0.19), (0.43, 2.69, 0.2)),
    ),
    9: (
        ((-0.19, 0.91, 0.12), (-0.14, 0.23, 0.24)),
        ((0.41, 1.18, 0.09), (0.02, 1.04, -0.29)),
        ((-0.58, 2.55, 0.1), (-0.37, 2.84, 0.20)),
        ((0.62, 2.09, -0.04), (0.88, 2.07, -0.07)),
    ),
    10: (
        ((-0.20, 0.85, 0.08), (-0.23, 0.21, 0.18)),
        ((0.12, 0.93, -0.08), (0.15, 0.22, -0.14)),
        ((-0.38, 2.10, 0.20), (-0.4, 2.34, 0.31)),
        ((0.50, 2.10, 0.14), (-0.01, 2.21, 0.33)),
    ),
    11: (
        ((-0.48, 0.83, 0.05), (-0.91, 0.23, -0.01)),
        ((0.50, 1.10, 0.08), (0.05, 1.00, -0.26)),
        ((-0.46, 1.92, 0.03), (-0.43, 1.52, 0.20)),
        ((0.36, 1.84, 0.12), (0.14, 1.57, 0.28)),
    ),
    12: (
        ((-0.59, 1.47, 0.10), (-0.08, 1.05, -0.26)),
        ((0.28, 0.89, 0.04), (0.62, 0.22, -0.03)),
        ((-0.57, 2.29, 0.17), (-0.41, 2.60, 0.25)),
        ((0.45, 1.91, -0.03), (0.64, 1.71, -0.13)),
    ),
    13: (
        ((-0.25, 0.88, 0.05), (-0.4, 0.23, 0.02)),
        ((0.26, 0.90, 0.05), (0.42, 0.22, 0.12)),
        ((-0.56, 1.92, 0.02), (-0.80, 2.07, 0.09)),
        ((0.63, 2.55, 0.01), (0.96, 2.75, 0.09)),
    ),
    14: (
        ((-0.19, 0.89, 0.02), (-0.16, 0.23, -0.02)),
        ((0.15, 0.88, 0.09), (0.32, 0.23, 0.14)),
        ((-0.40, 1.92, 0.02), (-0.39, 1.66, 0.11)),
        ((0.47, 1.99, 0.08), (0.48, 1.71, 0.12)),
    ),
    15: (
        ((-0.18, 0.86, 0.06), (-0.30, 0.23, 0.04)),
        ((0.10, 0.93, 0.08), (0.23, 0.23, -0.03)),
        ((-0.56, 2.0, 0.10), (-0.88, 1.90, 0.19)),
        ((0.50, 2.27, 0.21), (0.33, 2.53, 0.26)),
    ),
    16: (
        ((-0.14, 0.90, 0.09), (-0.22, 0.23, 0.19)),
        ((0.20, 0.91, -0.02), (0.40, 0.23, -0.04)),
        ((-0.41, 2.35, -0.05), (-0.59, 2.59, -0.02)),
        ((0.43, 2.21, 0.1), (0.35, 2.55, 0.23)),
    ),
    17: (
        ((-0.14, 0.90, 0.03), (-0.05, 0.23, 0.03)),
        ((0.16, 0.95, -0.06), (0.07, 0.33, -0.27)),
        ((-0.54, 2.32, 0.1), (-0.36, 2.74, 0.24)),
        ((0.58, 2.43, 0.06), (0.31, 2.90, 0.2)),
    ),
}


class Figure(Sculpt):
    def __init__(self, number, temp):
        super().__init__()
        self.num = number
        self.hair, self.eye, self.top, self.skirt, self.trim, self.shoe = PALETTES[
            number
        ]
        self.temp = Path(temp)
        self.pose = POSE[number]

    def head(self):
        x, y, z = 0, 2.72, 0.012
        a = np.arange(64) * 2 * pi / 64
        profile = [
            (-0.357, 0.01, 0.06, 0.03),
            (-0.327, 0.091, 0.123, 0.022),
            (-0.278, 0.17, 0.173, 0.014),
            (-0.193, 0.240, 0.217, 0.013),
            (-0.1, 0.276, 0.246, 0.014),
            (0.01, 0.292, 0.257, 0),
            (0.12, 0.301, 0.260, -0.01),
            (0.22, 0.271, 0.24, -0.021),
            (0.3, 0.212, 0.209, -0.02),
            (0.357, 0.14, 0.139, -0.018),
            (0.389, 0.008, 0.012, -0.01),
        ]
        profile = smooth(profile, 10)
        heights = np.linspace(profile[0, 0], profile[-1, 0], 47)
        rings = []
        nose = {
            4: 0.87,
            5: 0.77,
            6: 0.74,
            7: 0.76,
            12: 1.10,
            14: 0.91,
            16: 1.05,
            17: 0.81,
        }.get(self.num, 0.94)
        for h in heights:
            rx, rz, offset = [
                np.interp(h, profile[:, 0], profile[:, i]) for i in (1, 2, 3)
            ]
            xx = rx * np.sin(a)
            zz = z + offset + rz * np.cos(a)
            nose_ridge = 0.019 * np.exp(
                -(((h + 0.006) / 0.089) ** 2) - (xx / 0.024) ** 2
            )
            nose_tip = (
                0.033 * nose * np.exp(-(((h + 0.078) / 0.028) ** 2) - (xx / 0.029) ** 2)
            )
            zz += (nose_ridge + nose_tip) * np.maximum(0, np.cos(a)) ** 8
            rings.append(np.array([x + xx, np.full_like(a, y + h), zz]).T)
        rings = np.asarray(rings)
        tex = self.temp / f"face-{self.num}.png"
        face_paint(tex, self.eye, self.hair, self.num)
        m = self.model.material(
            "Original painted portrait", "ffffff", texture=tex, roughness=0.73
        )
        # Full face projected over the shaped cheeks; use a one-pixel plain skin swatch on the nape.
        uv = np.dstack(
            (
                np.clip((rings[:, :, 0] - x) / 0.62 + 0.5, 0.005, 0.995),
                np.clip(0.5 - (rings[:, :, 1] - y) / 0.754, 0.005, 0.995),
            )
        )
        uv[:, np.cos(a) < -0.01, :] = (0.006, 0.60)
        self.surface("Portrait_face", m, rings, uv=uv)
        for s in (-1, 1):
            self.orb("Ears", SKIN, (s * 0.284, 2.67, 0), (0.066, 0.083, 0.039), n=12)
        self.loft(
            "Neck",
            SKIN,
            [
                (2.25, 0.105, 0.093),
                (2.31, 0.094, 0.092),
                (2.44, 0.083, 0.088),
                (2.51, 0.102, 0.096),
            ],
            n=18,
        )
        # The cap fits the asymmetrical actual jaw. A lowered nape fully covers the rear hemisphere.
        a = np.arange(72) * 2 * pi / 72

        def scalp(t, a):
            theta = t * (1.10 + 1.10 * (1 - np.cos(a)) * 0.5)
            wave = 1 + 0.014 * np.cos(18 * a + 0.8 * np.sin(theta)) * np.sin(theta)
            return np.stack(
                (
                    0.343 * np.sin(theta) * np.sin(a) * wave,
                    2.72 + 0.433 * np.cos(theta),
                    -0.021 + 0.318 * np.sin(theta) * np.cos(a) * wave,
                ),
                axis=-1,
            )

        rings = [scalp(t, a) for t in np.linspace(1, 0.001, 22)]
        self.surface("Crown and nape", self.material(self.hair), rings)
        # Nape locks tie the cap into the swept-up hair and break up the back hairline.
        for j, aa in enumerate(np.linspace(0.95, 2 * pi - 0.95, 17)):
            path = np.array(
                [
                    scalp(t, np.array(aa + 0.17 * (1 - t)))
                    for t in (0.10, 0.34, 0.61, 0.84, 1)
                ]
            )
            path[-1, 1] -= 0.04 + 0.018 * sin(j * 1.7)
            path[:, 2] -= 0.006
            self.lock(
                "Combed crown",
                mix(self.hair, "ffffff", 0.025 * (j % 3)),
                path,
                [0.010, 0.035, 0.039, 0.033, 0.002],
                None,
                0.22,
            )
        # The forehead part, strand lengths and sweep come from each character design.
        kind = {
            1: "part",
            2: "curtain",
            4: "swept",
            5: "blunt",
            6: "part",
            7: "soft",
            8: "curtain",
            9: "soft",
            10: "part",
            11: "swept",
            12: "curtain",
            13: "swept",
            14: "curtain",
            15: "part",
            16: "swept",
            17: "soft",
        }[self.num]
        settings = {
            "part": (
                [-0.23, -0.16, -0.09, -0.028, 0.055, 0.13, 0.209],
                [0.015, 0.041, 0.03, -0.021, -0.034, -0.03, -0.013],
                [0.005, 0.065, 0.080, 0.019, 0.069, 0.075, 0.006],
            ),
            "curtain": (
                [-0.235, -0.164, -0.082, -0.017, 0.061, 0.14, 0.215],
                [-0.022, -0.043, -0.077, -0.102, 0.047, 0.041, 0.019],
                [0.0, 0.040, 0.079, 0.116, 0.109, 0.053, 0.005],
            ),
            "swept": (
                [-0.23, -0.15, -0.065, 0.018, 0.097, 0.173, 0.238],
                [-0.051, -0.07, -0.078, -0.105, -0.094, -0.061, -0.021],
                [0.008, 0.044, 0.064, 0.072, 0.066, 0.037, 0.003],
            ),
            "blunt": (
                [-0.24, -0.174, -0.112, -0.044, 0.025, 0.092, 0.157, 0.222],
                [0.004, 0.011, 0.011, 0.013, 0.016, 0.011, 0.016, 0.017],
                [0.014, 0.046, 0.053, 0.052, 0.049, 0.052, 0.044, 0.01],
            ),
            "soft": (
                [-0.23, -0.157, -0.073, 0.014, 0.089, 0.164, 0.227],
                [-0.03, -0.05, -0.045, -0.055, -0.038, 0.018, 0.024],
                [0.011, 0.054, 0.082, 0.059, 0.079, 0.055, 0.009],
            ),
        }
        starts, bends, ends = settings[kind]
        for i, (xx, bend, tip_h) in enumerate(zip(starts, bends, ends)):
            tip = xx + bend
            zfront = 0.301 * cos(xx / 0.385)
            h = 2.738 + tip_h - 0.028 * abs(xx) / 0.24
            path = [
                (xx * 0.42 - bend * 0.4, 3.122, 0.082),
                (xx * 0.84 - bend * 0.08, 3.035, zfront * 0.78),
                (xx + bend * 0.31, 2.933, zfront),
                (tip, h, zfront * 0.98),
            ]
            self.lock(
                "Sculpted fringe",
                mix(self.hair, "ffffff", 0.036 * (i % 3)),
                path,
                [0.024, 0.078, 0.067, 0.002],
                mix(self.hair, "ffffff", 0.23),
                0.35,
            )
        for s in (-1, 1):
            self.lock(
                "Face framing sidelocks",
                self.hair,
                [
                    (s * 0.23, 3.0, 0.10),
                    (s * 0.296, 2.80, 0.12),
                    (s * 0.29, 2.59, 0.15),
                    (s * 0.242, 2.47, 0.19),
                ],
                [0.06, 0.079, 0.052, 0.002],
                mix(self.hair, "ffffff", 0.27),
            )

    def stance(self):
        n = self.num
        for idx, side in enumerate((-1, 1)):
            hip = np.array((side * 0.121, 1.61, 0))
            knee, ankle = map(np.array, self.pose[idx])
            thigh = (hip + knee) * 0.5 + np.array([side * 0.016, 0.03, 0])
            calf = knee * 0.48 + ankle * 0.52 + np.array([side * 0.01, 0.055, -0.015])
            tights = {1: "f4eff6", 11: "a94a59", 14: "4e4959", 15: "4d4052"}.get(
                n, SKIN
            )
            boot = {
                1: 0.36,
                5: 0.75,
                9: 0.33,
                11: 0.84,
                12: 0.40,
                13: 0.57,
                14: 0.65,
                15: 0.84,
                17: 0.31,
            }.get(n, 0)
            if boot:
                stop = knee * boot + ankle * (1 - boot)
                self.stroke(
                    "Leg sculpture",
                    tights,
                    [hip, thigh, knee, stop],
                    [0.111, 0.115, 0.079, 0.073 if boot > 0.52 else 0.055],
                    [0.109, 0.117, 0.085, 0.074 if boot > 0.52 else 0.054],
                    n=16,
                )
            else:
                self.stroke(
                    "Leg sculpture",
                    tights,
                    [hip, thigh, knee, calf, ankle],
                    [0.111, 0.115, 0.079, 0.089, 0.046],
                    [0.109, 0.117, 0.085, 0.083, 0.046],
                    n=16,
                )
            if boot:
                top = knee * boot + ankle * (1 - boot)
                mid = (top + ankle) * 0.5
                sock = "f7f4f2" if n in (1, 5, 9, 13, 15, 17) else self.shoe
                self.stroke(
                    "Stockings and boot shafts",
                    sock,
                    [top, mid, ankle],
                    [0.089 if boot > 0.52 else 0.066, 0.08, 0.054],
                    n=14,
                )
                self.stroke(
                    "Turned cuffs",
                    self.trim if n in (9, 11, 12, 14, 17) else sock,
                    [top, top * 0.96 + ankle * 0.04],
                    [0.091 if boot > 0.52 else 0.07] * 2,
                    n=14,
                )
            foot = ankle + np.array([side * 0.011, -0.075, 0.078])
            xx, yy, zz = foot
            if n == 6:
                self.loft(
                    "Bare feet",
                    SKIN,
                    [
                        (yy - 0.054, 0.057, 0.135, xx, zz + 0.014),
                        (yy - 0.035, 0.074, 0.148, xx, zz + 0.018),
                        (yy - 0.009, 0.074, 0.148, xx, zz + 0.014),
                        (yy + 0.012, 0.062, 0.127, xx, zz - 0.005),
                        (yy + 0.046, 0.051, 0.073, xx, zz - 0.043),
                        (yy + 0.083, 0.046, 0.045, xx, zz - 0.076),
                    ],
                    n=22,
                )
            else:
                sole = mix(self.shoe, "36313c", 0.30)
                self.loft(
                    "Shoes",
                    self.shoe,
                    [
                        (yy - 0.063, 0.065, 0.137, xx, zz + 0.018),
                        (yy - 0.040, 0.084, 0.164, xx, zz + 0.012),
                        (yy - 0.010, 0.083, 0.168, xx, zz + 0.016),
                        (yy + 0.012, 0.077, 0.155, xx, zz + 0.006),
                        (yy + 0.038, 0.064, 0.118, xx, zz - 0.014),
                        (yy + 0.066, 0.056, 0.078, xx, zz - 0.047),
                        (yy + 0.108, 0.053, 0.057, xx, zz - 0.066),
                    ],
                    n=24,
                )
                self.loft(
                    "Soles",
                    sole,
                    [
                        (yy - 0.077, 0.064, 0.145, xx, zz + 0.012),
                        (yy - 0.074, 0.081, 0.164, xx, zz + 0.012),
                        (yy - 0.05, 0.083, 0.166, xx, zz + 0.013),
                    ],
                    n=24,
                )
                if n in (5, 8, 9, 14, 17):
                    self.stroke(
                        "Instep straps",
                        mix(self.shoe, "ffffff", 0.24),
                        [
                            (xx - 0.064, yy + 0.015, zz + 0.044),
                            (xx, yy + 0.034, zz + 0.056),
                            (xx + 0.064, yy + 0.015, zz + 0.044),
                        ],
                        0.012,
                        n=6,
                    )
            if n in (1, 2, 7, 12, 16, 17):
                self.bow("Ankle ribbons", foot + [0, 0.075, 0.011], 0.067, self.trim)
        for idx, side in enumerate((-1, 1)):
            elbow, wrist = map(np.array, self.pose[idx + 2])
            shoulder = np.array([side * 0.265, 2.245, 0])
            self.stroke(
                "Arms",
                SKIN,
                [
                    shoulder,
                    (shoulder + elbow) * 0.5,
                    elbow,
                    (elbow + wrist) * 0.5,
                    wrist,
                ],
                [0.10, 0.084, 0.068, 0.066, 0.043],
                n=14,
            )
            dress_sleeve = n in (1, 5, 7, 8, 9, 10, 13, 14, 15, 17)
            cape = n in (8, 9, 10, 13, 14)
            if dress_sleeve:
                end = wrist if n not in (13, 14) else elbow * 0.38 + wrist * 0.62
                cloth = {8: "423b4b", 10: "e7e0db", 13: "ac814a"}.get(n, self.top)
                self.orb(
                    "Set-in sleeve heads", cloth, shoulder, (0.127, 0.117, 0.111), n=16
                )
                self.stroke(
                    "Draped sleeves",
                    cloth,
                    [
                        shoulder,
                        (shoulder + elbow) * 0.5,
                        elbow,
                        (elbow + end) * 0.5,
                        end,
                    ],
                    [
                        0.12,
                        0.115,
                        0.115 if cape else 0.089,
                        0.121 if cape else 0.081,
                        0.16 if cape else 0.083,
                    ],
                    n=16,
                )
                self.stroke(
                    "Sleeve facings",
                    self.trim,
                    [end * 0.89 + elbow * 0.11, end],
                    [0.155 if cape else 0.085, 0.162 if cape else 0.086],
                    n=16,
                )
            elif n in (2, 4, 11, 12, 16):
                self.stroke(
                    "Wrist bracelet",
                    self.trim,
                    [elbow * 0.13 + wrist * 0.87, wrist],
                    [0.061, 0.055],
                    n=12,
                    metal=0.24,
                )
            direction = unit(wrist - elbow)
            palm = wrist + direction * 0.065
            self.stroke(
                "Sculpted hands",
                SKIN,
                [wrist, palm, palm + direction * 0.046],
                [0.044, 0.052, 0.038],
                [0.034, 0.034, 0.024],
                n=12,
            )
            lateral = unit(np.cross(direction, np.array([0.0, 0.0, 1.0])))
            spread = n in (1, 5, 7, 17)
            for j in range(4):
                off = (j - 1.5) * 0.020
                start = palm + direction * 0.032 + lateral * off
                end = (
                    start
                    + direction * (0.073 - abs(j - 1.2) * 0.011)
                    + lateral * (off * 0.8 if spread else 0)
                )
                self.stroke(
                    "Fingertips",
                    SKIN,
                    [start, (start + end) * 0.5 + [0, 0, 0.005], end],
                    [0.012, 0.012, 0.003],
                    n=7,
                    steps=2,
                )
            self.stroke(
                "Thumbs",
                SKIN,
                [
                    palm - lateral * 0.03,
                    palm - lateral * 0.057 + direction * 0.019,
                    palm - lateral * 0.06 + direction * 0.056,
                ],
                [0.017, 0.015, 0.004],
                n=7,
                steps=2,
            )

    def bow(self, g, center, size, c):
        p = np.array(center)
        for sign in (-1, 1):
            self.panel(
                g,
                c,
                [
                    p + [sign * x * size, y * size, z * size]
                    for x, y, z in [
                        (0, 0, 0),
                        (0.9, 0.58, -0.1),
                        (1.15, 0.28, 0),
                        (1.0, -0.42, 0),
                        (0.55, -0.27, 0.02),
                    ]
                ],
                thickness=size * 0.09,
            )
            self.lock(
                g,
                c,
                [
                    p,
                    p + [sign * 0.3 * size, -0.56 * size, 0],
                    p + [sign * 0.45 * size, -0.88 * size, 0.13 * size],
                ],
                [size * 0.14, size * 0.14, size * 0.055],
            )
        self.orb(
            g,
            mix(c, "ffffff", 0.12),
            p,
            (size * 0.22, size * 0.2, size * 0.16),
            n=10,
            rows=6,
        )

    def garments(self):
        n = self.num
        sw = n in (4, 6, 11, 12)
        self.loft(
            "Bodice",
            SKIN if sw else self.top,
            [
                (1.54, 0.235, 0.166),
                (1.65, 0.221, 0.149),
                (1.81, 0.178, 0.132),
                (1.96, 0.19, 0.142),
                (2.10, 0.249, 0.176, 0, 0.013),
                (2.21, 0.254, 0.134),
                (2.26, 0.22, 0.104),
                (2.31, 0.103, 0.087),
            ],
            n=32,
        )
        if sw:
            if n in (4, 6):
                for s in (-1, 1):
                    self.orb(
                        "Bandeau",
                        self.top,
                        (s * 0.104, 2.13, 0.117),
                        (0.126, 0.081, 0.096),
                        n=18,
                    )
                    self.stroke(
                        "Halter straps",
                        self.trim,
                        [
                            (s * 0.17, 2.15, 0.17),
                            (s * 0.18, 2.25, 0.09),
                            (s * 0.1, 2.29, -0.05),
                        ],
                        0.011,
                        n=6,
                    )
                self.loft(
                    "Waist wrap",
                    self.top,
                    [(1.55, 0.207, 0.146), (1.64, 0.227, 0.154), (1.69, 0.206, 0.156)],
                    n=26,
                )
                self.bow("Bodice ribbon", (0, 2.12, 0.192), 0.082, self.trim)
            else:
                self.loft(
                    "Battle cuirass",
                    self.top,
                    [
                        (1.64, 0.228, 0.16),
                        (1.77, 0.192, 0.151),
                        (1.94, 0.206, 0.15),
                        (2.13, 0.26, 0.182),
                        (2.24, 0.238, 0.126),
                        (2.29, 0.13, 0.112),
                    ],
                    n=28,
                )
                self.panel(
                    "Armour filigree",
                    self.trim,
                    [
                        (-0.24, 2.18, 0.165),
                        (-0.11, 2.12, 0.20),
                        (0, 2.18, 0.20),
                        (0.11, 2.12, 0.20),
                        (0.24, 2.18, 0.165),
                        (0.13, 1.95, 0.164),
                        (0, 1.81, 0.169),
                        (-0.13, 1.95, 0.164),
                    ],
                    0.012,
                    0.4,
                )
                self.gem("Aegis core", (0, 2.09, 0.229), 0.096, "42c5a6")
            return
        # Garment construction: independent rolled collar, front placket and inset belt.
        self.loft(
            "Standing collar",
            self.trim,
            [(2.27, 0.125, 0.102), (2.32, 0.101, 0.095), (2.35, 0.099, 0.093)],
            n=24,
        )
        self.stroke(
            "Front piping",
            mix(self.top, self.trim, 0.57),
            [(0, 2.28, 0.115), (0, 2.09, 0.192), (0, 1.94, 0.151), (0, 1.76, 0.141)],
            0.009,
            n=6,
        )
        for yy, zz in [(2.20, 0.156), (2.03, 0.173), (1.91, 0.15)]:
            self.orb(
                "Buttons",
                self.trim,
                (0.036, yy, zz),
                (0.015, 0.015, 0.008),
                n=8,
                rows=5,
                metal=0.28,
            )
        if n == 1:
            self.loft(
                "Riding coat hem",
                self.top,
                [(1.54, 0.244, 0.17), (1.65, 0.235, 0.156), (1.75, 0.191, 0.141)],
                n=28,
            )
        else:
            bottom = {
                2: 1.46,
                5: 1.31,
                7: 1.36,
                8: 1.33,
                9: 1.41,
                10: 1.42,
                13: 1.32,
                14: 1.05,
                15: 1.40,
                16: 1.27,
                17: 1.33,
            }.get(n, 1.33)
            radius = {
                2: 0.32,
                8: 0.388,
                9: 0.31,
                10: 0.32,
                14: 0.402,
                15: 0.31,
                16: 0.50,
                17: 0.395,
            }.get(n, 0.36)
            pts = [
                (bottom + 0.02, radius * 0.98, 0.267, 0, 0, 0.016),
                (bottom, radius, 0.275, 0, 0, 0.02),
                (bottom + 0.08, radius * 0.98, 0.257, 0, 0, 0.012),
                (1.58, 0.30, 0.218),
                (1.72, 0.237, 0.181),
                (1.77, 0.207, 0.157),
            ]
            self.loft("Pleated skirt", self.skirt, pts, fold=0.094, waves=13, n=78)
            self.loft(
                "Bound skirt edge",
                mix(self.skirt, self.trim, 0.6),
                [
                    (bottom + 0.006, radius * 1.006, 0.276, 0, 0, 0.02),
                    (bottom + 0.029, radius * 1.002, 0.272, 0, 0, 0.018),
                ],
                fold=0.092,
                waves=13,
                n=78,
            )
        self.loft(
            "Waistband",
            self.trim,
            [(1.723, 0.238, 0.181), (1.78, 0.208, 0.159), (1.80, 0.193, 0.148)],
            n=28,
        )

    def gem(self, g, center, size, color):
        x, y, z = center
        self.panel(
            g,
            color,
            [
                (x, y + size, z),
                (x + 0.64 * size, y, z),
                (x, y - size, z),
                (x - 0.64 * size, y, z),
            ],
            size * 0.16,
            0.4,
        )
