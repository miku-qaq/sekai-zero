"""Sculpted figure coiffures and headwear. Coordinates face +Z."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import cluster, hair_finish, ribbon
from build_figures_shapes import mix, smooth, unit

# Each entry is a half-coiffure traced in elevation and then staged in depth.
# The two ties share their root but the free lengths sweep on different arcs.
TAIL_CURVES = {
    1: [
        (0.27, 2.98, -0.12),
        (0.57, 2.829, -0.22),
        (0.96, 2.633, -0.278),
        (1.25, 2.457, -0.263),
        (1.414, 2.271, -0.193),
        (1.433, 2.063, -0.094),
        (1.341, 1.865, -0.002),
        (1.162, 1.619, 0.095),
        (1.051, 1.328, 0.185),
        (1.061, 1.077, 0.254),
        (1.173, 0.948, 0.286),
        (1.276, 0.956, 0.264),
        (1.316, 1.020, 0.207),
    ],
    2: [
        (0.26, 2.99, -0.12),
        (0.435, 3.01, -0.15),
        (0.53, 2.87, -0.26),
        (0.46, 2.61, -0.34),
        (0.61, 2.40, -0.28),
        (0.52, 2.16, -0.21),
        (0.83, 1.91, -0.22),
        (1.16, 1.64, -0.29),
        (1.28, 1.38, -0.13),
        (1.14, 1.13, 0.11),
        (0.82, 0.99, 0.23),
        (0.66, 1.08, 0.26),
    ],
    15: [
        (0.274, 2.998, -0.093),
        (0.412, 3.058, -0.146),
        (0.595, 2.999, -0.221),
        (0.845, 2.823, -0.348),
        (1.084, 2.571, -0.460),
        (1.318, 2.260, -0.451),
        (1.490, 1.898, -0.318),
        (1.531, 1.586, -0.112),
        (1.448, 1.361, 0.076),
        (1.285, 1.207, 0.165),
        (1.095, 1.143, 0.183),
        (0.947, 1.162, 0.149),
        (0.840, 1.238, 0.126),
    ],
    17: [
        (0.24, 2.96, -0.15),
        (0.37, 2.92, -0.22),
        (0.41, 2.59, -0.31),
        (0.53, 2.25, -0.44),
        (0.87, 1.98, -0.36),
        (1.09, 1.72, -0.17),
        (1.11, 1.42, 0.04),
        (0.91, 1.10, 0.17),
        (0.77, 0.85, 0.23),
        (0.85, 0.59, 0.15),
        (1.05, 0.56, 0.03),
        (1.13, 0.71, -0.03),
    ],
}


def tied_hair(f):
    n = f.num
    ends = {1: "c0aedf", 2: "0084c7", 15: "26b6be", 17: "ffe2ea"}[n]
    mat = hair_finish(f, ends, "fb9fc6" if n == 17 else None)
    width = {1: 0.164, 2: 0.16, 15: 0.135, 17: 0.193}[n]
    for side in (-1, 1):
        p = np.array(TAIL_CURVES[n], float)
        t = np.linspace(0, 1, len(p))
        p[:, 0] *= side
        if side == -1:
            p[:, 0] += (0.05 + 0.084 * np.sin(2.3 * pi * t)) * t
            p[:, 1] += (0.10 if n in (1, 15) else 0.19) * np.sin(t * pi * 1.42)
            p[:, 2] += 0.15 * np.sin(t * pi * 1.50)
        if n == 15:
            p[:, 1] -= 0.33 * t**1.21
            p[:, 0] += 0.14 * side * np.sin(pi * t) ** 2
            p[:, 2] -= 0.17 * np.sin(pi * t)
        if n == 17 and side == -1:
            # The left tail unfurls over the handbag, the other curls up behind the legs.
            p[-6:] = [
                (-1.22, 1.58, -0.23),
                (-1.34, 1.28, -0.12),
                (-1.29, 0.95, 0.10),
                (-1.11, 0.69, 0.26),
                (-0.93, 0.58, 0.32),
                (-0.83, 0.67, 0.35),
            ]
        if n == 17:
            # Keep the ribbon-like tips separated in front view. The right
            # tail turns inward behind the ankle while the left blows away.
            if side > 0:
                p[5:] = [
                    (0.98, 1.71, -0.26),
                    (0.93, 1.38, -0.06),
                    (0.69, 1.10, 0.06),
                    (0.47, 0.92, 0.21),
                    (0.44, 0.72, 0.26),
                    (0.58, 0.64, 0.22),
                    (0.71, 0.73, 0.12),
                ]
            p[:, 2] -= 0.105 * np.sin(pi * t) ** 2
            for bias in (1, -1):
                strand = p.copy()
                roll = np.sin(pi * t)
                strand[:, 0] += side * bias * 0.184 * roll + side * 0.077 * t
                strand[:, 2] += 0.212 * np.sin(t * pi * 1.28) * bias
                strand[:, 1] += (0.121 * np.sin(pi * t * 1.71) - 0.065 * t) * bias
                strand[-3:, 0] += side * bias * np.array([0.036, 0.116, 0.206])
                strand[-3:, 1] -= np.array([0.035, 0.116, 0.163])
                ribbon(
                    f,
                    "Petal twin-tail tips",
                    hair_finish(f, "ffebf0", "fbbad0"),
                    strand,
                    np.interp(
                        t,
                        [0, 0.23, 0.53, 0.72, 0.88, 1],
                        [0.009, 0.042, 0.069, 0.074, 0.041, 0.001],
                    ),
                    roll=side * bias * 0.74,
                    camber=0.33,
                )
        if n == 1:
            from build_figures_racing_witch import racing_locks

            racing_locks(f, side)
            continue
        cluster(
            f,
            "Parted twin-tail sweep",
            mat,
            p,
            width,
            fan=0.30 if n != 15 else 0.21,
            roll=side * (-0.91 if n == 17 else 0.70),
            hand=side,
        )
        if n == 2:
            # Locks curve up and away from the body at two distinct heights,
            # echoing the sweeping ends of the aureole without crossing the face.
            crests = [
                [
                    (0.33, 2.82, -0.19),
                    (0.43, 2.56, -0.22),
                    (0.54, 2.42, -0.20),
                    (0.70, 2.36, -0.14),
                    (0.83, 2.40, -0.10),
                    (0.92, 2.50, -0.07),
                    (0.93, 2.60, -0.08),
                ],
                [
                    (0.48, 2.13, -0.20),
                    (0.67, 1.99, -0.18),
                    (0.90, 1.88, -0.14),
                    (1.10, 1.86, -0.07),
                    (1.23, 1.93, -0.01),
                    (1.31, 2.08, -0.03),
                    (1.29, 2.16, -0.07),
                ],
            ]
            for crest in crests:
                points = np.array(crest)
                points[:, 0] *= side
                if side < 0:
                    points[:, 1] += 0.14 * np.sin(np.linspace(0, pi * 0.8, len(points)))
                ribbon(
                    f,
                    "Upturned wave crests",
                    mat,
                    points,
                    [0.018, 0.061, 0.079, 0.067, 0.042, 0.019, 0.0015],
                    roll=side * 0.72,
                    camber=0.39,
                )
        # Float a bowed strand over the main sweep. The fine return at the
        # bottom is swept past the last lock instead of turning back through it.
        for strand in (-1, 1):
            fly = p.copy()
            amplitude = np.sin(t * (1.40 + 0.06 * strand) * pi)
            fly[:, 0] += side * strand * (0.135 * amplitude + 0.065 * t)
            fly[:, 1] += strand * (0.084 * np.sin(2 * pi * t) + 0.056 * t)
            fly[:, 2] -= strand * (0.21 * np.sin(pi * t) + 0.142 * t)
            if n == 15:
                # Separate the return curls in elevation as well as depth.
                fly[:, 0] += side * strand * 0.119 * np.sin(1.16 * pi * t)
                fly[:, 1] += strand * 0.144 * np.sin(1.78 * pi * t)
                if strand > 0:
                    fly[-4:, 0] += side * np.array([0.04, 0.12, 0.24, 0.32])
                    fly[-4:, 1] -= [0.054, 0.085, 0.11, 0.164]
            if n in (1, 2):
                # Keep the forward arc behind the hand supporting the umbrella.
                fly[:, 2] -= 0.31 * np.sin(t * pi) * (1 - strand) * 0.5
            fly[-4:, 0] += side * strand * np.array([0.025, 0.035, 0.003, -0.069])
            fly[-4:, 1] -= np.array([0.02, 0.064, 0.135, 0.171]) * (0.87 + strand * 0.4)
            widths = np.interp(
                t, [0, 0.19, 0.56, 0.79, 1], [0.009, 0.022, 0.027, 0.014, 0.0007]
            )
            ribbon(f, "Separated flyaway", mat, fly, widths, roll=side * strand * 0.64)
        root = np.array(TAIL_CURVES[n][0])
        root[0] *= side
        f.orb(
            "Tie cushion",
            f.trim,
            root,
            (0.081, 0.080, 0.095),
            n=18,
            rows=10,
            metal=0.15,
        )
        if n in (1, 15):
            for z in (-0.037, 0.037):
                f.loop(
                    "Enamel fastener rims",
                    "e6ebed",
                    root + [0, 0, z],
                    (0.069, 0, 0),
                    (0, 0.069, 0),
                    0.009,
                    metal=0.35,
                )


def dancing_tresses(f):
    if f.num == 10:
        paths = [
            [
                (-0.27, 2.97, -0.12),
                (-0.53, 2.79, -0.16),
                (-0.687, 2.355, -0.243),
                (-0.510, 2.025, -0.367),
                (0.035, 1.900, -0.369),
                (0.766, 1.932, -0.301),
                (1.31, 2.20, -0.31),
                (1.55, 2.43, -0.19),
                (1.37, 2.59, -0.13),
            ],
            [
                (0.27, 2.96, -0.11),
                (0.38, 2.72, -0.20),
                (0.479, 2.481, -0.308),
                (0.834, 2.287, -0.264),
                (1.24, 2.08, -0.15),
                (1.49, 2.04, 0.10),
                (1.61, 2.18, 0.26),
                (1.51, 2.26, 0.26),
            ],
        ]
        mat = hair_finish(f, "e6dfba")
        for side, p in zip((-1, 1), paths):
            # The streams pass before the tilted paper parasol, not through its disk.
            p = np.array(p)
            cluster(
                f,
                "Wind-tossed kimono tresses",
                mat,
                p,
                0.121,
                fan=0.160,
                roll=0.86 * side,
                hand=side,
            )
        return
    mat = hair_finish(f, "c7d090")
    # Two different split arcs frame the curtsey. The high loop passes behind
    # the neck before rising; the second describes a low oval in front of the legs.
    paths = [
        [
            (0.25, 2.94, -0.14),
            (0.45, 3.17, -0.26),
            (0.25, 3.47, -0.40),
            (-0.17, 3.63, -0.37),
            (-0.48, 3.41, -0.24),
            (-0.61, 2.78, -0.09),
            (-0.68, 1.95, -0.03),
            (-0.70, 1.40, 0.12),
            (-0.56, 1.17, 0.25),
            (-0.29, 1.15, 0.36),
            (-0.09, 1.30, 0.37),
        ],
        [
            (-0.26, 2.92, -0.14),
            (-0.56, 3.09, -0.27),
            (-0.97, 3.09, -0.41),
            (-1.10, 3.25, -0.39),
            (-1.05, 2.99, -0.49),
            (-0.59, 2.59, -0.50),
            (0.09, 2.18, -0.39),
            (0.79, 1.52, -0.03),
            (0.83, 0.78, 0.30),
            (0.50, 0.37, 0.41),
            (-0.07, 0.265, 0.34),
            (-0.50, 0.38, 0.19),
            (-0.64, 0.62, 0.18),
        ],
    ]
    for side, p in zip((-1, 1), paths):
        points = np.array(p)
        t = np.linspace(0, 1, len(p))
        widths = np.interp(
            t, [0, 0.17, 0.48, 0.75, 0.92, 1], [0.047, 0.120, 0.113, 0.104, 0.04, 0.002]
        )
        ribbon(
            f,
            "Lacquered symphony arcs",
            mat,
            points,
            widths,
            roll=-0.97 * side,
            camber=0.39,
            steps=6,
        )
        echo = points + np.column_stack(
            (
                0.12 * side * np.sin(t * pi * 2),
                0.09 * np.sin(t * pi * 3),
                -0.13 * np.sin(t * pi),
            )
        )
        echo[-2:, 0] -= side * np.array([0.08, 0.21])
        echo[-1, 1] += 0.11
        ribbon(
            f,
            "Counterpoint hair ribbon",
            mat,
            echo,
            widths * 0.41,
            roll=0.9 * side,
            camber=0.37,
        )
        f.orb("Gold hair clasp", "bda16c", points[0], (0.084, 0.098, 0.090), metal=0.47)


# End, lateral drift, depth and tip dyes for unbound coats of hair. Position-
# dependent curl leaves clear gaps, with a joined core only close to the scalp.
LOOSE = {
    4: (1.42, 0.69, 0.42, "a7def2", "efca74"),
    5: (2.19, 0.54, 0.26, "e7e5f3", None),
    8: (2.02, 0.72, 0.31, "f3e9ee", None),
    11: (2.47, 0.02, 0.14, "de7775", None),
    12: (1.76, 0.81, 0.40, "f4df9c", None),
}


def loose(f):
    n = f.num
    end, drift, depth, tip, mid = LOOSE[n]
    normal = hair_finish(f, tip, mid)
    # The wind carries separate under- and over-locks across the nape; they
    # overlap as roof tiles at their roots and divide irregularly at the tips.
    for j, a in enumerate(np.linspace(-1.57, 1.57, 11)):
        x, z = sin(a), -cos(a)
        w = (j - 5) / 5
        phase = sin(j * 1.91)
        length = end + (0.07 if n == 11 else 0.13) * phase
        bend = drift * (0.72 + 0.28 * cos(a)) * (1 + 0.24 * sin(j * 1.39))
        swing = (0.12 + 0.13 * abs(w)) * phase
        p = [
            (0.245 * x, 2.98, -0.02 + 0.19 * z),
            (0.306 * x, 2.78, -0.03 + 0.263 * z),
            (0.323 * x + 0.04 * bend, 2.59, -0.08 + 0.24 * z),
            (0.346 * x + 0.29 * bend, (2.65 + length) / 2, -0.16 + depth * 0.66 * z),
            (
                0.36 * x + 0.73 * bend,
                length + 0.04 + 0.10 * w,
                -0.18 + depth * 0.56 * z + 0.11 * phase,
            ),
            (
                0.37 * x + 0.94 * bend,
                length - 0.035 + swing,
                -0.17 + 0.21 * z + 0.14 * w,
            ),
            (
                0.36 * x + 1.04 * bend + swing,
                length + 0.075 + swing,
                -0.09 + 0.15 * z + 0.11 * w,
            ),
        ]
        if n == 11:
            p[3:] = [
                (0.341 * x, 2.61, -0.085 + 0.25 * z),
                (0.352 * x + 0.04 * w, 2.48 + 0.07 * phase, -0.10 + 0.20 * z),
                (0.365 * x + 0.052 * w, 2.43 + 0.05 * phase, -0.05 + 0.19 * z),
                (0.35 * x + 0.092 * w, 2.48 + 0.049 * phase, -0.03 + 0.18 * z),
            ]
        if n == 4:
            p[4:] = [
                (0.44 * x + 0.62 * bend, length + 0.14, -0.25 + depth * 0.63 * z),
                (
                    0.53 * x + 0.91 * bend,
                    length + 0.04 + swing,
                    -0.07 + 0.29 * z + 0.14 * w,
                ),
                (
                    0.62 * x + 1.1 * bend,
                    length + 0.30 + swing,
                    0.05 + 0.19 * z + 0.14 * w,
                ),
            ]
        # Give the raised forearm and sleeve a relief channel in the nape.
        # Use an arc across neighbouring locks to keep the back continuous.
        hand_side, clearance = {
            4: (1, 0.39),
            5: (-1, 0.18),
            8: (1, 0.31),
            11: (1, 0.10),
            12: (-1, 0.29),
        }[n]
        p = np.array(p)
        spread = np.clip(0.36 + hand_side * x, 0, 1)
        p[:, 2] -= clearance * spread * np.array([0.0, 0.62, 1, 1, 0.67, 0.28, 0.12])
        if n == 4:
            # Tuck the roots beneath the arm reaching across the crown.
            p[:3, 0] -= spread * np.array([0.151, 0.131, 0.078])
            p[:2, 2] -= spread * np.array([0.147, 0.070])
        widths = [0.025, 0.071, 0.095, 0.108, 0.077, 0.040, 0.0015]
        if n == 11:
            widths = [0.029, 0.07, 0.099, 0.11, 0.078, 0.042, 0.0015]
        ribbon(
            f,
            "Overlapping nape locks",
            normal,
            p,
            widths,
            roll=0.85 * w + 0.32 * phase,
            camber=0.51,
        )
    # Air can be seen through these independent wind-lifted wisps.
    if n != 11:
        for layer, side in enumerate((-1, 1)):
            d = 0.21 * side
            p = [
                (0.24 * side, 2.94, -0.19),
                (0.35 * side, 2.71, -0.24),
                (0.4 * side + 0.28 * drift, 2.51, -0.39),
                (0.44 * side + 0.68 * drift, end + 0.32 + 0.11 * side, -0.44 + d),
                (0.45 * side + 1.12 * drift, end + 0.29 + 0.13 * side, -0.15 + d),
                (0.44 * side + 1.2 * drift, end + 0.35 + 0.19 * side, 0.08 + d),
            ]
            if n == 4 and side == 1:
                p = np.array(p)
                p[:, 2] -= [0, 0.21, 0.19, 0.11, 0.06, 0]
            ribbon(
                f,
                "Loose outer strands",
                normal,
                p,
                [0.009, 0.027, 0.035, 0.035, 0.014, 0.001],
                roll=side * 0.7,
                camber=0.38,
            )


def tied_nape(f):
    # Frieren's low side ties leave her ears exposed. Hu Tao's long tails move
    # independently across the coat, with the left one lifted in a tighter loop.
    if f.num == 14:
        mat = hair_finish(f, "ede6e5")
        paths = [
            [
                (-0.234, 2.99, -0.14),
                (-0.314, 3.00, -0.17),
                (-0.39, 2.86, -0.24),
                (-0.427, 2.56, -0.33),
                (-0.355, 2.416, -0.432),
                (-0.132, 2.340, -0.466),
                (0.132, 2.323, -0.452),
                (0.329, 2.201, -0.372),
            ],
            [
                (0.232, 2.91, -0.17),
                (0.31, 2.71, -0.22),
                (0.46, 2.54, -0.27),
                (0.69, 2.51, -0.33),
                (0.917, 2.609, -0.306),
                (1.074, 2.601, -0.249),
                (1.192, 2.503, -0.147),
                (1.222, 2.358, -0.11),
            ],
        ]
        width = 0.087
    else:
        mat = hair_finish(f, "975452")
        paths = [
            [
                (-0.23, 2.66, -0.22),
                (-0.44, 2.51, -0.47),
                (-0.63, 2.30, -0.52),
                (-0.73, 2.12, -0.49),
                (-0.69, 1.93, -0.44),
                (-0.47, 1.76, -0.405),
                (-0.40, 1.57, -0.226),
                (-0.46, 1.48, -0.04),
            ],
            [
                (0.23, 2.70, -0.22),
                (0.42, 2.55, -0.29),
                (0.69, 2.48, -0.39),
                (0.89, 2.51, -0.34),
                (1.04, 2.45, -0.29),
                (1.15, 2.28, -0.22),
                (1.15, 2.17, -0.21),
                (1.09, 2.13, -0.20),
            ],
        ]
        width = 0.096
    for side, p in zip((-1, 1), paths):
        root = np.array(p[0])
        f.orb(
            "Nape ties", mix(f.hair, "57535b", 0.65), root, (0.058, 0.062, 0.062), n=16
        )
        cluster(
            f, "Low tied lengths", mat, p, width, fan=0.10, roll=0.76 * side, hand=side
        )
        if f.num == 14:
            # An outer silver wisp and a low swept under-lock frame the pointed ears.
            for sweep in (-1, 1):
                filament = np.array(p)
                t = np.linspace(0, 1, len(p))
                arc = np.sin(1.42 * pi * t)
                filament[:, 0] += sweep * side * 0.063 * arc
                filament[:, 1] += sweep * 0.058 * arc - 0.046 * t
                filament[:, 2] -= sweep * (0.067 * arc + 0.096 * t)
                filament[-2:, 0] += side * sweep * np.array([0.025, 0.082])
                ribbon(
                    f,
                    "Low tied lengths",
                    mat,
                    filament,
                    [0.011, 0.025, 0.018, 0.019, 0.022, 0.016, 0.008, 0.0007],
                    roll=0.43 * sweep,
                    camber=0.39,
                )
        # Roots flow from the cap into each real side tie.
        for j in range(3):
            start = (side * (0.12 + 0.048 * j), 2.88 + 0.04 * j, -0.272 + 0.023 * j)
            ribbon(
                f,
                "Gathered sections",
                mat,
                [start, (side * (0.19 + 0.028 * j), 2.79, -0.286), root],
                [0.018, 0.033, 0.017],
                roll=side * 0.42,
            )


def shiro(f):
    # The swimsuit sculpture has a high crown, rainbow fan and open ivory curls.
    # It rises again over the left shoulder, outside the swim ring.
    fan = [
        (-0.19, 2.92, -0.20),
        (-0.31, 2.66, -0.24),
        (-0.36, 2.42, -0.33),
        (-0.54, 2.28, -0.38),
        (-0.81, 2.36, -0.39),
        (-1.09, 2.51, -0.31),
        (-1.34, 2.52, -0.19),
        (-1.55, 2.40, -0.05),
        (-1.62, 2.20, 0.08),
        (-1.54, 2.08, 0.17),
        (-1.42, 2.11, 0.19),
    ]
    for j in range(5):
        p = np.array(fan)
        t = np.linspace(0, 1, len(p))
        w = (j - 2) / 2
        p[:, 0] += 0.17 * w * (np.sin(pi * t) + t)
        p[:, 1] += (
            0.17 * w * np.sin(t * pi * 0.85) + 0.058 * np.sin(2 * pi * t + 0.85 * j) * t
        )
        p[:, 2] += 0.19 * w * np.sin(t * pi * 0.9)
        p[-1] += [w * 0.06, w * 0.13, 0.120 * w]
        # The entire nape feeds into this wind-swept mass; bare scalp between
        # a pair of skinny tails reads incorrectly as a pulled-up hairstyle.
        p[0] = [-0.22 + 0.44 * j / 4, 2.91, -0.20 - 0.08 * np.cos(w * pi / 2)]
        p[1] = [-0.29 + 0.23 * j / 4, 2.70, -0.25 - 0.08 * np.cos(w * pi / 2)]
        p[2] = [-0.36 + 0.16 * j / 4, 2.43, -0.29 - 0.12 * np.cos(w * pi / 2)]
        p[4:, 1] += w * 0.13 * np.sin(np.linspace(0, pi, len(p) - 4))
        if j in (1, 3):
            p[-4:] += np.array(
                [
                    [-0.06, 0.13, -0.03],
                    [-0.17, 0.16, -0.06],
                    [-0.16, 0.12, -0.02],
                    [-0.2, 0.24, 0.05],
                ]
            )
        elif j == 0:
            p[-3:] += np.array(
                [[0.12, -0.08, 0.09], [0.23, -0.07, 0.12], [0.25, 0.11, 0.17]]
            )
        ends = ("f8dfac", "fff3d8", "f7d9bb", "f1d1d9", "fbecd5")
        center = ("e895b2", "f3b4ce", "f2b6cb", "f6c3d7", "f1c7e0")
        m = hair_finish(f, ends[j], center[j])
        widths = np.interp(
            t, [0, 0.26, 0.56, 0.82, 1], [0.03, 0.081, 0.102, 0.058, 0.0018]
        )
        ribbon(f, "Pastel fan curls", m, p, widths, roll=-0.48 + 0.68 * w, camber=0.42)
    for s in (-1, 1):
        path = [
            (0.19 * s, 2.91, 0.10),
            (0.33 * s, 2.76, 0.11),
            (0.34 * s, 2.56, 0.14),
            (0.28 * s, 2.45, 0.17),
            (0.37 * s, 2.32, 0.16),
            (0.49 * s, 2.32, 0.12),
            (0.50 * s, 2.40, 0.14),
        ]
        if s == -1:
            path = np.asarray(path)
            path[:, 2] += [0, 0, 0.055, 0.10, 0.125, 0.13, 0.13]
        ribbon(
            f,
            "Cheek curls",
            hair_finish(f, "edc8d7"),
            path,
            [0.02, 0.04, 0.042, 0.04, 0.034, 0.021, 0.002],
            roll=0.6 * s,
        )


def braids(f):
    mat = hair_finish(f, "9282b9")
    for s in (-1, 1):
        base = [
            (s * 0.239, 2.70, -0.19),
            (s * 0.32 - 0.10, 2.55, -0.25),
            (-0.38 + s * 0.27, 2.51, -0.34),
            (-0.76 + s * 0.25, 2.43, -0.24),
            (-0.95 + s * 0.18, 2.27, -0.07),
            (-0.98 + s * 0.13, 2.17, 0.05),
        ]
        path = smooth(base, 7)
        t = np.linspace(0, 1, len(path))
        tang = unit(np.gradient(path, axis=0))
        across = unit(np.cross(tang, [0, 0, 1]))
        up = np.cross(tang, across)
        for j in range(3):
            angle = (7.4 * t + 2 * j / 3) * pi
            r = 0.045 * (1 - 0.56 * t)
            line = path + r[:, None] * (
                across * np.sin(angle)[:, None] + up * np.cos(angle)[:, None]
            )
            ribbon(
                f,
                "Interleaved plait",
                mat,
                line,
                0.041 * (1 - 0.54 * t),
                roll=0.5,
                camber=0.73,
                steps=2,
            )
        f.bow("Braid ribbons", path[-1], 0.061, "545764")
        for j in (-1, 1):
            tip = path[-1] + [-0.055 + j * 0.042, -0.18, 0.075 + j * 0.046]
            ribbon(
                f,
                "Frayed plait ends",
                mat,
                [path[-1], path[-1] + [-0.032, -0.091, 0.026], tip],
                [0.025, 0.033, 0.002],
                roll=j * 0.45,
            )


def tresses(f):
    if f.num in TAIL_CURVES:
        tied_hair(f)
    elif f.num in (10, 16):
        dancing_tresses(f)
    elif f.num in (9, 14):
        tied_nape(f)
    elif f.num == 7:
        from build_figures_angel_hair import angel_tails

        angel_tails(f)
    elif f.num == 6:
        shiro(f)
    elif f.num == 13:
        braids(f)
    else:
        loose(f)


def hat(f, brim, color, band, height, *, slope=0.05, tilt=0):
    n = f.num
    a = np.linspace(0, 2 * pi, 81)
    base = {1: 3.073, 8: 3.038, 9: 2.995, 13: 3.032}[n]
    crown_rx = {1: 0.294, 8: 0.295, 9: 0.272, 13: 0.287}[n]
    crown_rz = {1: 0.262, 8: 0.258, 9: 0.235, 13: 0.249}[n]
    inner = {1: "d83281", 8: "bc91a9", 9: "63484c", 13: "9f7955"}[n]

    def brim_curve(r, thickness):
        # The rolled tip and asymmetric waves survive in the front silhouette.
        harmonics = slope * (
            0.7 * np.sin(a + 0.60)
            + 0.32 * np.sin(2 * a - 0.3)
            + 0.18 * np.sin(3 * a + 1.4)
        )
        local = r * (0.015 * (1 - r) + tilt * np.sin(a)) + r**2 * harmonics
        if n == 1:
            local = -0.207 * r * np.sin(a) + r * r * (
                0.035 * np.sin(2 * a + 0.48) - 0.040 * np.cos(a)
            )
        if n == 8:
            local = (
                -0.224 * r * np.sin(a)
                + 0.082 * r * r * np.cos(2 * a - 0.56)
                + 0.043 * np.sin(a) * r**3
            )
        return np.stack(
            (
                brim * r * np.sin(a) * (1 + 0.024 * np.cos(a)),
                base + local + thickness,
                -0.035 + brim * 0.87 * r * np.cos(a),
            ),
            axis=-1,
        )

    frac = np.linspace(0.46, 1, 12)
    top = [brim_curve(r, 0.024 + 0.013 * (1 - r)) for r in frac]
    bottom = [brim_curve(r, -0.004 + 0.008 * (1 - r)) for r in frac]
    # theta increases clockwise when viewed from above; top needs outward normals.
    f.surface("Milled felt brim", f.material(color), top, reverse=True, closed=False)
    f.surface("Contrasting underbrim", f.material(inner), bottom, closed=False)
    mid = brim_curve(1, 0.010)
    f.stroke(
        "Rolled brim binding",
        mix(color, inner, 0.39),
        mid,
        0.015 if n != 9 else 0.011,
        n=9,
        steps=1,
    )
    if n == 1:
        levels = [
            (0.012, 1, 0, 0),
            (0.09, 0.93, 0.006, -0.018),
            (0.17, 0.75, 0.021, -0.031),
            (0.27, 0.49, 0.054, -0.041),
            (0.33, 0.27, 0.085, -0.045),
            (0.35, 0.12, 0.123, -0.038),
            (0.31, 0.008, 0.151, -0.02),
        ]
    elif n in (8, 13):
        side = -1 if n == 13 else 1
        levels = [
            (0.014, 1, 0, 0),
            (height * 0.15, 0.98, 0, 0),
            (height * 0.36, 0.76, 0.025 * side, -0.024),
            (height * 0.59, 0.62, 0.063 * side, -0.051),
            (height * 0.73, 0.43, 0.14 * side, -0.064),
            (height * 0.89, 0.32, 0.20 * side, -0.06),
            (height * 0.97, 0.23, 0.255 * side, -0.04),
            (height * 0.96, 0.13, 0.297 * side, -0.014),
            (height * 0.78, 0.008, 0.34 * side, 0.006),
        ]
    else:
        levels = [
            (0.014, 1, 0, 0),
            (0.053, 1.02, 0, 0),
            (0.14, 1.05, 0, -0.009),
            (0.194, 0.99, -0.002, -0.009),
            (0.196, 0.01, -0.002, -0.009),
        ]
    crown = []
    for i, (y, size, x, z) in enumerate(levels):
        ripple = 1 + (0 if n == 9 else 0.038) * np.sin(3 * a + 0.56 * i) * np.sin(
            pi * i / len(levels)
        )
        crown.append(
            np.stack(
                (
                    x + crown_rx * size * np.sin(a) * ripple,
                    np.full_like(a, base + y),
                    z - 0.035 + crown_rz * size * np.cos(a) * ripple,
                ),
                axis=-1,
            )
        )
    f.surface("Creased crown", f.material(color), crown, closed=False)
    radius = 1.010 if n == 9 else 0.994
    for start, end, c in (
        (0.034, 0.041, mix(band, "e5d8ce", 0.29)),
        (0.041, 0.099, band),
        (0.099, 0.108, mix(band, "eee3d1", 0.3)),
    ):
        r = []
        for y in (start, end):
            t = (y - 0.034) / 0.074
            size = radius * (1 - 0.055 * t if n != 9 else 1 + 0.035 * t)
            r.append(
                np.stack(
                    (
                        crown_rx * size * np.sin(a),
                        base + y + 0.009 * np.sin(a),
                        -0.032 + crown_rz * size * np.cos(a),
                    ),
                    axis=-1,
                )
            )
        f.surface("Woven hatband", f.material(c), r, closed=False)
