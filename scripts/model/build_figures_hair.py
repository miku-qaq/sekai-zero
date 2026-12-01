"""Character-specific locks and headwear, shaped from the catalog portrait of each edition."""

from math import cos, pi, sin

import numpy as np
from build_figures_shapes import mix


def tresses(f):
    n = f.num
    h = f.hair
    light = mix(h, "fff5df", 0.36)
    if n in (1, 2, 7, 10, 15, 16, 17):
        for s in (-1, 1):
            root = np.array([s * 0.251, 2.96, -0.085])
            f.orb("Tail fasteners", f.trim, root, (0.112, 0.096, 0.10), metal=0.28)
            if n == 7:
                for j, c in enumerate(("e9a4cf", "87cfdd")):
                    path = []
                    for t in np.linspace(0, 1, 36):
                        ang = (t * 3.2 + j) * pi + 0.3
                        path.append(
                            [
                                s * (0.26 + t * 0.49 + (0.06 + 0.17 * t) * sin(ang)),
                                3.01 - 2.38 * t,
                                -0.1 + (0.025 + 0.18 * t) * cos(ang) + j * 0.04,
                            ]
                        )
                    f.stroke(
                        "Candy spiral ribbons",
                        c,
                        path,
                        [0.054 * (1 - 0.66 * t) for t in np.linspace(0, 1, 36)],
                        0.017,
                        n=8,
                        steps=1,
                    )
                continue
            if n == 16:
                # The symphony locks trace large calligraphic loops around the dancer.
                path = (
                    [
                        (0.24, 2.95, -0.13),
                        (0.65, 3.12, -0.18),
                        (0.61, 3.55, -0.19),
                        (0.04, 3.58, -0.18),
                        (-0.58, 2.70, -0.14),
                        (-0.79, 1.77, -0.04),
                        (-0.71, 1.2, 0.13),
                        (-0.24, 0.97, 0.27),
                        (0.35, 1.18, 0.29),
                        (0.55, 1.52, 0.23),
                    ]
                    if s == 1
                    else [
                        (-0.24, 2.95, -0.12),
                        (-0.67, 3.13, -0.14),
                        (-1.02, 3.32, -0.18),
                        (-0.86, 2.88, -0.33),
                        (0.02, 2.26, -0.36),
                        (0.81, 1.33, -0.13),
                        (0.75, 0.64, 0.13),
                        (0.14, 0.25, 0.25),
                        (-0.49, 0.38, 0.24),
                        (-0.59, 0.62, 0.20),
                    ]
                )
                for j in range(3):
                    p = np.array(path, float) + [
                        0.055 * (j - 1),
                        0.024 * (j - 1),
                        0.051 * j,
                    ]
                    widths = np.array(
                        [
                            0.085,
                            0.12,
                            0.12,
                            0.103,
                            0.104,
                            0.10,
                            0.098,
                            0.066,
                            0.035,
                            0.002,
                        ]
                    ) * (1 - 0.23 * j)
                    f.lock(
                        "Looping symphony tresses",
                        mix(h, "c7cd90", j * 0.16),
                        p,
                        widths,
                        light,
                    )
                continue
            for j in range(4 if n != 15 else 3):
                if n == 1:
                    curve = [
                        root,
                        (s * (0.48 + j * 0.02), 2.82, -0.10),
                        (s * (0.87 + j * 0.05), 2.60, -0.16),
                        (s * (1.13 + j * 0.08), 2.28, -0.04),
                        (s * (1.15 + j * 0.06), 1.88, 0.11),
                        (s * (0.89 + j * 0.055), 1.50, 0.22),
                        (s * (0.86 + j * 0.075), 1.12 + j * 0.09, 0.21),
                        (s * (1.02 + j * 0.06), 1.03 + j * 0.12, 0.12),
                    ]
                    colors = (h, "bcb2df")
                elif n == 2:
                    curve = [
                        root,
                        (s * 0.42, 2.90, -0.13),
                        (s * (0.54 + j * 0.04), 2.55, -0.21),
                        (s * (0.32 + j * 0.09), 2.23, -0.23),
                        (s * (0.63 + j * 0.1), 1.82, -0.23),
                        (s * (0.88 + j * 0.10), 1.32, -0.10),
                        (s * (0.76 + j * 0.10), 0.91, 0.10),
                        (s * (0.40 + j * 0.10), 0.73 + j * 0.07, 0.18),
                    ]
                    colors = (h, "199dce")
                elif n == 10:
                    curve = [
                        root,
                        (s * 0.42, 2.77, -0.18),
                        (s * 0.43, 2.44, -0.22),
                        (0.22 + s * 0.48, 2.20, -0.27),
                        (0.62 + s * 0.45, 1.99, -0.26),
                        (1.17 + s * 0.20, 2.03, -0.15),
                        (1.45 + s * 0.08 + j * 0.09, 2.24 + j * 0.08, -0.06),
                        (1.37 + s * 0.12 + j * 0.13, 2.47 + j * 0.074, 0.0),
                    ]
                    colors = (h, "d0deac")
                elif n == 15:
                    curve = [
                        root,
                        (s * 0.49, 3.01, -0.05),
                        (s * 0.76, 2.79, -0.13),
                        (s * (1.03 + j * 0.07), 2.28, -0.20),
                        (s * (1.21 + j * 0.09), 1.70, -0.20),
                        (s * (1.27 + j * 0.09), 1.28, -0.05),
                        (s * (1.09 + j * 0.09), 1.08 + j * 0.08, 0.02),
                        (s * (0.75 + j * 0.10), 1.19 + j * 0.075, 0.12),
                    ]
                    colors = (h, "63c3c4")
                else:
                    curve = [
                        root,
                        (s * 0.38, 2.76, -0.13),
                        (s * 0.39, 2.45, -0.21),
                        (s * (0.57 + j * 0.05), 2.06, -0.27),
                        (s * (0.87 + j * 0.04), 1.65, -0.27),
                        (s * (0.94 + j * 0.06), 1.24, -0.12),
                        (s * (0.79 + j * 0.06), 0.87, 0.11),
                        (s * (0.57 + j * 0.065), 0.72 + j * 0.10, 0.13),
                    ]
                    colors = (h, "f6dcf1")
                p = np.asarray(curve)
                p[:, 2] += j * 0.039
                # The four locks twist out from a common tie and separate in depth at the ends.
                t = np.linspace(0, 1, len(p))
                p[:, 2] += (j - 1.5) * (0.027 * t + 0.092 * t**2)
                p[:, 0] += s * (j - 1.4) * 0.034 * np.sin(t * pi * 1.5)
                p[-2:, 0] += s * (j - 1.5) * 0.044
                p[-1, 1] += (j - 1.25) * 0.070
                if n == 17:
                    p[-3:, 2] += (j - 1.5) * np.array([0.03, 0.07, 0.12])
                    p[-1, 0] -= s * 0.18
                if n == 1:
                    p[-3:, 0] += s * np.array([0.03, -0.02, -0.12]) * cos(j * 1.7)
                    p[-1, 1] += 0.17 * sin(j * 1.6)
                widths = (
                    np.array([0.072, 0.092, 0.117, 0.13, 0.127, 0.108, 0.069, 0.002])
                    * (0.95 - 0.125 * j)
                    * (0.58 if n == 15 else 1)
                )
                f.lock(
                    "Swept twin-tail locks",
                    mix(colors[0], "ffffff", 0.055 * j),
                    p,
                    widths,
                    light,
                    tip=colors[1],
                )
    elif n == 13:
        for s in (-1, 1):
            center = np.array(
                [
                    (s * 0.25, 2.77, -0.08),
                    (s * 0.42 - 0.18, 2.59, -0.16),
                    (-0.32 + s * 0.37, 2.44, -0.15),
                    (-0.65 + s * 0.29, 2.35, -0.11),
                    (-0.85 + s * 0.22, 2.26, -0.01),
                ]
            )
            for j in range(3):
                p = []
                for k, t in enumerate(np.linspace(0, 1, 35)):
                    q = np.array(
                        [
                            np.interp(t, np.linspace(0, 1, 5), center[:, i])
                            for i in range(3)
                        ]
                    )
                    angle = t * pi * 7 + 2 * pi * j / 3
                    p.append(
                        q + [0.038 * sin(angle), 0.052 * cos(angle), 0.048 * sin(angle)]
                    )
                f.stroke(
                    "Woven braids",
                    mix(h, "d7c9eb", j * 0.10),
                    p,
                    np.linspace(0.055, 0.023, len(p)),
                    n=8,
                    steps=1,
                )
            e = center[-1]
            f.bow("Braid ribbons", e, 0.062, "4c4655")
            f.lock(
                "Loose braid ends",
                h,
                [e, e + [-0.06, -0.08, 0.01], e + [-0.07, -0.19, 0.05]],
                [0.046, 0.056, 0.003],
                light,
            )
    else:
        # Separate layered locks fan around the back of the skull; no visible rear seam.
        for j in range(13):
            a = (j - 6) * pi / 13
            x = sin(a)
            z = -cos(a)
            root = np.array([0.25 * x, 2.99, -0.015 + 0.18 * z])
            if n == 4:
                color = mix(h, "efa79d", j * 0.025)
                end = 1.20
                bend = 0.72
                curl = 0.28
            elif n == 6:
                color = mix(h, "c0c7ef", j * 0.025)
                end = 1.67
                bend = -0.92
                curl = 0.50
            elif n == 11:
                color = h
                end = 2.45 + 0.12 * sin(j * 1.8)
                bend = -0.1
                curl = 0.045
            elif n == 12:
                color = h
                end = 1.62 + 0.15 * sin(j * 1.3)
                bend = 0.87
                curl = 0.31
            elif n == 14:
                color = h
                end = 2.13 + 0.12 * sin(j * 1.3)
                bend = 0.69 if j > 7 else -0.13
                curl = 0.18
            elif n == 9:
                color = h
                end = 1.54 + 0.12 * sin(j)
                bend = 0.65
                curl = 0.25
            else:
                color = h
                end = 2.08 + 0.11 * sin(j * 1.4)
                bend = 0.45
                curl = 0.15
            curl *= 0.35 + 0.065 * j
            path = [
                root,
                [0.305 * x, 2.80, 0.27 * z],
                [0.346 * x + bend * 0.09, 2.62, 0.24 * z - 0.10],
                [0.355 * x + bend * 0.35, (end + 2.60) / 2, 0.29 * z - 0.11],
                [0.4 * x + bend * 0.74, end + 0.08, 0.35 * z - 0.13],
                [0.42 * x + bend, end + 0.02 + curl * sin(j * 1.8), 0.34 * z - 0.09],
                [
                    0.39 * x + bend + curl,
                    end + 0.08 + curl * cos(j * 1.4),
                    0.30 * z - 0.04,
                ],
            ]
            widths = [0.052, 0.074, 0.095, 0.096, 0.081, 0.049, 0.002]
            tip = (
                mix(color, ("99daca" if n == 4 else "f3bad2"), 0.55)
                if n in (4, 6)
                else color
            )
            f.lock(
                "Layered flowing hair",
                color,
                path,
                widths,
                light if j % 3 == 0 else None,
                tip=tip if tip != color else None,
            )


def hat(f, brim, color, band, height, *, slope=0.05, tilt=0):
    n = 54
    ang = np.arange(n) * 2 * pi / n
    b = 2.974
    for low, high, c in [(0, 0.995, mix(color, "d69fb7", 0.24)), (0.99, 1, color)]:
        rings = []
        seq = [0.42, 1, 0.998, 0.43] if not low else [0.43, 0.77, 0.996]
        for i, r in enumerate(seq):
            df = slope * np.sin(ang + 0.48) * r**2 + tilt * np.sin(ang) * r
            rings.append(
                np.array(
                    [
                        brim * r * np.sin(ang),
                        b + df + (0.022 if low or i > 1 else 0) + 0.018 * (1 - r),
                        -0.025 + brim * 0.86 * r * np.cos(ang),
                    ]
                ).T
            )
        f.surface("Shaped hat brim", f.material(c), rings, reverse=bool(low))
    if f.num in (8, 13):
        f.loft(
            "Folded witch crown",
            color,
            [
                (b + 0.015, brim * 0.47, 0.26),
                (b + 0.09, brim * 0.44, 0.245),
                (b + 0.21, brim * 0.32, 0.196, 0.028, -0.03),
                (b + height * 0.75, 0.135, 0.114, 0.090, -0.058),
                (b + height, 0.081, 0.077, 0.151, -0.061),
                (b + height * 0.98, 0.043, 0.047, 0.219, -0.062),
                (b + height * 0.87, 0.002, 0.003, 0.26, -0.05),
            ],
            n=34,
        )
    else:
        f.loft(
            "Hat crown",
            color,
            [
                (b, brim * 0.53, 0.25),
                (b + 0.10, brim * 0.5, 0.244),
                (b + height, brim * 0.46, 0.22),
                (b + height + 0.016, 0.01, 0.01),
            ],
            n=32,
        )
    f.loft(
        "Hatband",
        band,
        [
            (b + 0.045, brim * (0.48 if f.num in (8, 13) else 0.534), 0.253),
            (b + 0.11, brim * (0.44 if f.num in (8, 13) else 0.51), 0.251),
        ],
        n=36,
    )
