"""Sculpted wave forms for the Mai Yoneyama edition, in the unposed figure frame."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import hair_finish, ribbon
from build_figures_shapes import unit


def _clasp(f, side):
    """Two milled edges around an enamel core. Both rims face along the tied bundle."""
    centre = np.array([side * 0.345, 3.024 + side * 0.024, -0.121])
    axis = unit([side, 0.41, -0.14])
    u = unit(np.cross(axis, [0, 0, 1]))
    v = np.cross(u, axis)
    for dx, thick, tint in [
        (-0.036, 0.012, "f3d591"),
        (0, 0.025, "2a9d9f"),
        (0.034, 0.013, "f3d591"),
    ]:
        f.loop(
            "Twin-tail clasps",
            tint,
            centre + dx * axis,
            0.105 * u,
            0.093 * v,
            thick,
            n=36,
            metal=0.51,
        )
    for j in range(6):
        a = (j - 2.5) * 0.85
        c = centre + 0.129 * cos(a) * v + 0.135 * sin(a) * u
        f.orb(
            "Twin-tail clasps",
            "fff2ce",
            c,
            [0.012, 0.012, 0.012],
            n=10,
            rows=6,
            metal=0.28,
        )


def sea_glass_tails(f):
    sea = hair_finish(f, "087ac0", "13d1dc", root="16bcaf")
    surf = hair_finish(f, "38badb", "63e8e8", root="57e1cf")
    shade = hair_finish(f, "0067aa", "09a8bd", root="079e9a")
    jade = hair_finish(f, "1cc2c9", "20e0cf", root="18c5b2")
    for side in (-1, 1):
        _clasp(f, side)

        def lock(dye, twist, rows, *, fine=False, side=side):
            # One shared shoulder, independent lobes at the turns. Offsetting
            # the lobes in depth lets daylight through them in side views.
            x, y, z, w = np.array(rows).T
            phase = np.clip((3 - y) / 2.34, 0, 1)
            p = np.stack(
                [
                    side * (x + side * 0.05 * np.sin(phase * 2 * pi)),
                    y + side * (0.024 + 0.093 * np.sin(phase * 2.52 * pi)),
                    z + side * 0.131 * np.sin(phase * 1.56 * pi),
                ],
                axis=1,
            )
            ribbon(
                f,
                "Tidal locks",
                dye,
                p,
                w,
                roll=twist * side,
                camber=0.50 if fine else 0.58,
                steps=5,
            )

        # The falling loop and its shorter, inset curl turn through different
        # planes. Their tips point back into the white space under each sleeve.
        lock(
            sea,
            0.77,
            [
                (0.24, 2.98, -0.11, 0.067),
                (0.36, 3.03, -0.12, 0.092),
                (0.51, 3.036, -0.15, 0.108),
                (0.60, 2.86, -0.21, 0.117),
                (0.58, 2.57, -0.233, 0.135),
                (0.68, 2.245, -0.206, 0.118),
                (0.85, 2.01, -0.23, 0.101),
                (1.12, 1.764, -0.25, 0.082),
                (1.328, 1.535, -0.187, 0.117),
                (1.411, 1.273, -0.057, 0.131),
                (1.35, 0.99, 0.124, 0.106),
                (1.161, 0.791, 0.27, 0.067),
                (0.92, 0.746, 0.346, 0.031),
                (0.748, 0.833, 0.375, 0.001),
            ],
        )
        lock(
            shade,
            -0.72,
            [
                (0.28, 3, -0.147, 0.043),
                (0.46, 2.96, -0.201, 0.071),
                (0.49, 2.67, -0.21, 0.09),
                (0.54, 2.331, -0.18, 0.087),
                (0.72, 2.017, -0.22, 0.074),
                (0.958, 1.75, -0.245, 0.094),
                (1.137, 1.52, -0.203, 0.093),
                (1.164, 1.28, -0.07, 0.114),
                (1.051, 1.136, 0.077, 0.079),
                (0.86, 1.096, 0.167, 0.034),
                (0.76, 1.166, 0.205, 0.001),
            ],
        )
        lock(
            sea,
            -0.38,
            [
                (0.703, 2.126, -0.193, 0.024),
                (0.845, 1.93, -0.17, 0.05),
                (1.033, 1.71, -0.149, 0.086),
                (1.169, 1.48, -0.004, 0.078),
                (1.202, 1.253, 0.073, 0.095),
                (1.09, 1.07, 0.2, 0.059),
                (0.955, 1.018, 0.285, 0.03),
                (0.839, 0.997, 0.302, 0.001),
            ],
        )
        lock(
            shade,
            0.86,
            [
                (0.856, 1.975, -0.22, 0.017),
                (1.15, 1.732, -0.27, 0.052),
                (1.35, 1.45, -0.282, 0.061),
                (1.352, 1.165, -0.247, 0.094),
                (1.239, 0.936, -0.092, 0.09),
                (0.979, 0.823, 0.051, 0.045),
                (0.773, 0.89, 0.154, 0.001),
            ],
        )
        # A backward eddy lifts away from the main fall and meets a second,
        # upturned wave at shoulder height.
        lock(
            jade,
            -0.48,
            [
                (0.399, 3.046, -0.146, 0.035),
                (0.55, 2.95, -0.206, 0.076),
                (0.596, 2.727, -0.214, 0.069),
                (0.704, 2.53, -0.184, 0.057),
                (0.94, 2.379, -0.16, 0.062),
                (1.033, 2.184, -0.14, 0.06),
                (0.998, 1.982, -0.106, 0.037),
                (0.876, 1.898, -0.1, 0.003),
            ],
        )
        lock(
            jade,
            0.52,
            [
                (0.478, 2.767, -0.145, 0.032),
                (0.526, 2.504, -0.125, 0.078),
                (0.636, 2.265, -0.066, 0.096),
                (0.839, 2.112, 0.012, 0.11),
                (1.054, 2.082, 0.11, 0.08),
                (1.211, 2.181, 0.148, 0.046),
                (1.244, 2.372, 0.161, 0.001),
            ],
        )
        lock(
            jade,
            -0.59,
            [
                (0.633, 2.319, -0.066, 0.033),
                (0.77, 2.093, -0.04, 0.057),
                (1.009, 1.98, 0.03, 0.055),
                (1.241, 2.024, 0.068, 0.024),
                (1.399, 2.185, 0.114, 0.001),
            ],
        )
        lock(
            shade,
            0.34,
            [
                (0.58, 2.533, -0.238, 0.063),
                (0.61, 2.143, -0.27, 0.106),
                (0.766, 1.914, -0.271, 0.086),
                (0.922, 1.803, -0.274, 0.058),
                (1.096, 1.77, -0.252, 0.023),
                (1.233, 1.838, -0.243, 0.001),
            ],
        )
        lock(
            jade,
            -0.55,
            [
                (0.794, 1.951, -0.251, 0.041),
                (0.918, 1.751, -0.281, 0.071),
                (0.916, 1.538, -0.231, 0.059),
                (0.793, 1.41, -0.118, 0.039),
                (0.674, 1.394, -0.024, 0.001),
            ],
        )
        # Fine strands skim the illuminated edges and peel away from the tips.
        lock(
            surf,
            0.48,
            [
                (0.34, 3.044, -0.089, 0.012),
                (0.549, 3.158, -0.109, 0.03),
                (0.704, 3.051, -0.133, 0.024),
                (0.76, 2.785, -0.173, 0.019),
                (0.844, 2.596, -0.115, 0.016),
                (0.96, 2.494, 0.005, 0.001),
            ],
            fine=True,
        )
        lock(
            surf,
            -0.21,
            [
                (0.439, 3.055, -0.139, 0.003),
                (0.535, 2.941, -0.079, 0.022),
                (0.508, 2.68, -0.07, 0.019),
                (0.545, 2.392, -0.02, 0.027),
                (0.704, 2.189, 0.03, 0.023),
                (0.902, 2.181, 0.106, 0.011),
                (1.017, 2.305, 0.144, 0.001),
            ],
            fine=True,
        )
        lock(
            surf,
            0.31,
            [
                (0.73, 2.028, -0.137, 0.015),
                (0.979, 1.883, -0.111, 0.025),
                (1.266, 1.689, -0.08, 0.017),
                (1.482, 1.399, 0.031, 0.03),
                (1.489, 1.095, 0.212, 0.016),
                (1.32, 0.89, 0.34, 0.001),
            ],
            fine=True,
        )
        lock(
            sea,
            -0.28,
            [
                (0.906, 1.882, -0.22, 0.015),
                (1.285, 1.64, -0.186, 0.02),
                (1.511, 1.371, -0.154, 0.028),
                (1.552, 1.074, -0.04, 0.032),
                (1.456, 0.806, 0.152, 0.025),
                (1.228, 0.65, 0.288, 0.001),
            ],
            fine=True,
        )
        lock(
            sea,
            0.71,
            [
                (1.394, 1.41, -0.083, 0.022),
                (1.428, 1.148, 0.114, 0.047),
                (1.275, 0.868, 0.283, 0.038),
                (1.049, 0.681, 0.379, 0.027),
                (0.849, 0.653, 0.436, 0.001),
            ],
            fine=True,
        )


def _chiffon(f, side):
    # A bias-cut panel with a rolled hem. Let the free edge travel farther
    # than the seam so that the hanging fabric turns over in long flounces.
    for layer in (0, 1):
        t = np.linspace(0, 1, 73)[:, None]
        u = np.linspace(-1, 1, 19)
        phase = side * 0.38 + layer * 2.6
        a = 5.7 * pi * t + phase + 0.73 * u
        centre = 0.297 + 0.55 * t - 0.12 * t**6 + 0.055 * np.sin(3.37 * pi * t + phase)
        width = 0.043 + 0.091 * np.sin(pi * t) ** 0.65 + 0.034 * t
        frill = (0.47 + 0.53 * u * u) * (0.47 + 0.53 * np.sin(pi * t))
        flare = width * (u + 0.25 * frill * np.cos(a))
        x = centre + flare * np.cos(0.83 * np.sin(a)) + layer * 0.044
        y = (
            2.196
            - 1.51 * t
            + 0.09 * u * t
            + 0.063 * np.sin(a + 0.48) * frill
            + 0.077 * layer * t
        )
        z = (
            0.014
            + 0.122 * t
            - layer * 0.217
            + (0.09 + 0.033 * u) * np.sin(a) * frill
            + 0.038 * u
        )
        z += 0.015 * np.cos(3.1 * pi * u + 4 * t) + 0.023 * np.sin(2.3 * pi * t)
        sheet = np.stack([side * x, y, z], axis=-1)
        n = unit(np.cross(np.gradient(sheet, axis=1), np.gradient(sheet, axis=0)))
        f.surface(
            "Porcelain chiffon",
            f.material("fffcf8" if layer == 0 else "e2efef"),
            np.concatenate((sheet + 0.002 * n, (sheet - 0.002 * n)[:, ::-1]), axis=1),
        )
        for edge in (sheet[:, -1], sheet[-1]):
            f.stroke("Rolled silk hem", "f3e8d0", edge, 0.0048, steps=1, n=7)
    # Slim winding sash in front of the long sleeve, anchored to the sleeve cap.
    points = [
        (0.31, 2.2, 0.07),
        (0.445, 2.022, 0.092),
        (0.544, 1.833, 0.172),
        (0.492, 1.635, 0.134),
        (0.563, 1.404, 0.092),
        (0.729, 1.279, 0.214),
        (0.765, 1.114, 0.237),
        (0.726, 0.965, 0.22),
        (0.82, 0.784, 0.195),
        (0.963, 0.739, 0.137),
    ]
    ribbon(
        f,
        "Silk sash",
        f.material("fcfaf5"),
        np.array(points) * [side, 1, 1],
        [0.035, 0.071, 0.079, 0.035, 0.063, 0.067, 0.035, 0.054, 0.032, 0.001],
        roll=side * 2.47,
        camber=0.19,
    )


def shrine_costume(f):
    gold = "d3b578"
    # A few diagonal, wispy sections interrupt the symmetrical fringe.
    paint = hair_finish(f, "14a4b1", "25d2c1", root="17b3a9")
    for offset, w in ((0, 0.042), (0.046, 0.011)):
        path = np.array(
            [
                (0.131, 3.091, 0.058),
                (0.062, 3.076, 0.194),
                (-0.022, 3.015, 0.25),
                (-0.127, 2.958, 0.291),
                (-0.141, 2.912, 0.293),
                (-0.111, 2.88, 0.302),
                (-0.052, 2.854, 0.306),
                (0.016, 2.806, 0.313),
            ]
        )
        path[:, 0] -= offset * np.sin(np.linspace(0, pi * 0.85, len(path)))
        ribbon(
            f,
            "Wind combed fringe",
            paint,
            path,
            w * np.array([0.12, 0.71, 1, 0.91, 0.71, 0.46, 0.25, 0.02]),
            roll=0.23,
            camber=0.33,
        )
    # Scalloped ivory collar with small waves along the outer piping.
    for side in (-1, 1):
        _chiffon(f, side)
        a = np.linspace(0, 1.87, 40)[:, None]
        t = np.linspace(0, 1, 8)
        w = np.sin(a * 14.2 + t * 1.23)
        x = (0.298 + 0.092 * t + 0.02 * w * t) * np.sin(a)
        y = 2.232 - 0.122 * t + 0.042 * np.sin(a * 3.5) + 0.031 * w * t
        z = (0.201 + 0.054 * t + 0.027 * w * t) * np.cos(a)
        sheet = np.stack([side * x, y, z], axis=-1)
        f.surface(
            "Scalloped neckline",
            f.material("fff7ef"),
            np.concatenate((sheet, (sheet - [0, 0.009, 0])[:, ::-1]), axis=1),
            reverse=side > 0,
        )
        f.stroke("Rolled silk hem", "f3e8d0", sheet[:, -1], 0.006, steps=1, n=7)
        f.stroke(
            "Gilt necklace",
            gold,
            np.array(
                [
                    (0.122, 2.371, -0.004),
                    (0.115, 2.333, 0.072),
                    (0.073, 2.302, 0.12),
                    (0.033, 2.291, 0.155),
                    (0, 2.26, 0.178),
                ]
            )
            * [side, 1, 1],
            [0.009, 0.011, 0.019, 0.013, 0.008],
            n=10,
            metal=0.56,
        )
        f.loop(
            "Cloisonne pins",
            gold,
            (side * 0.33, 2.162, 0.104),
            (0.042, 0, 0),
            (0, 0.078, -0.01),
            0.008,
            n=25,
            metal=0.63,
        )
        f.orb(
            "Cloisonne pins",
            "46bdb3",
            (side * 0.33, 2.162, 0.111),
            (0.027, 0.056, 0.024),
            n=15,
            rows=10,
            metal=0.27,
        )
    f.orb(
        "Cloisonne pins",
        "46bdb3",
        (0, 2.25, 0.19),
        (0.019, 0.043, 0.017),
        n=15,
        rows=10,
        metal=0.27,
    )
    # A gilded garter at the short hem, and two bias strips that catch at the knee.
    for y, r, d in ((1.149, 0.009, 0.106), (1.116, 0.005, 0.101)):
        f.loop(
            "Gilt leg bands",
            gold,
            (0.128, y, 0.063),
            (d, -0.008, 0),
            (0, 0.009, d),
            r,
            n=36,
            metal=0.5,
        )
    for j in (0, 1):
        path = [
            (-0.196, 1.31, 0.131),
            (-0.228, 1.113, 0.066),
            (-0.148, 0.917, 0.138),
            (-0.045, 0.828, 0.193),
            (0.114, 0.71, 0.274),
            (0.132, 0.552, 0.32),
            (0.068, 0.448, 0.369),
        ]
        points = np.array(path)
        points[:, 0] -= j * 0.05
        points[:, 1] -= j * 0.042
        ribbon(
            f,
            "Silk sash",
            f.material("fcfaf5"),
            points,
            [0.061, 0.069, 0.056, 0.042, 0.052, 0.029, 0.002],
            roll=1.46 + j,
            camber=0.24,
        )


def aureole(f):
    # Rigid backing in the posed coordinate system. Hold the crown clear of
    # the tied lengths and carry its weight down to the cast base scrolls.
    p = np.array([0, 2.925, -0.442])
    brass, gold = "cfb273", "f4dfaa"
    for r, section, tint in (
        (0.358, 0.017, "72cbc0"),
        (0.383, 0.012, gold),
        (0.72, 0.013, brass),
        (0.747, 0.015, gold),
    ):
        f.loop("Gilded halo", tint, p, (r, 0, 0), (0, r, 0), section, n=96, metal=0.51)
    for j in range(22):
        a = 2 * pi * j / 22
        d = np.array([cos(a), sin(a), 0])
        lateral = np.array([-sin(a), cos(a), 0])
        bands = []
        for r, w in (
            (0.37, 0.022),
            (0.431, 0.03),
            (0.44, 0.04),
            (0.61, 0.037),
            (0.655, 0.04),
            (0.662, 0.051),
            (0.68, 0.055),
            (0.699, 0.064),
            (0.709, 0.08),
            (0.721, 0.102),
            (0.736, 0.103),
        ):
            bands.append(
                [
                    p + r * d + dx * w * lateral + [0, 0, z]
                    for dx, z in (
                        (-1, -0.012),
                        (-0.89, -0.021),
                        (0.89, -0.021),
                        (1, -0.012),
                        (1, 0.012),
                        (0.89, 0.021),
                        (-0.89, 0.021),
                        (-1, 0.012),
                    )
                ]
            )
        f.surface("Aureole tracery", f.material(brass, 0.51), bands)
        for sign in (-1, 1):
            f.stroke(
                "Engraved sunbeams",
                gold,
                [p + r * d + [0, 0, 0.022 * sign] for r in (0.44, 0.58, 0.698)],
                [0.002, 0.006, 0.001],
                steps=2,
                n=7,
                metal=0.51,
            )
        f.orb(
            "Aureole tracery",
            gold,
            p + 0.421 * d + [0, 0, 0.022],
            (0.015, 0.015, 0.009),
            n=10,
            rows=6,
            metal=0.51,
        )
    for side in (-1, 1):
        vine = np.array(
            [
                (0.422, 0.057, 0.019),
                (0.579, 0.302, -0.121),
                (0.677, 0.527, -0.09),
                (0.677, 0.858, -0.21),
                (0.788, 1.117, -0.336),
                (0.724, 1.431, -0.49),
                (0.699, 1.806, -0.518),
                (0.754, 2.102, -0.5),
                (0.677, 2.294, -0.467),
                (0.6, 2.483, -0.442),
            ]
        ) * [side, 1, 1]
        f.stroke(
            "Laurel supports",
            brass,
            vine,
            [0.022, 0.029, 0.027, 0.016, 0.033, 0.019, 0.014, 0.028, 0.04, 0.025],
            depth=0.016,
            n=12,
            steps=5,
            metal=0.54,
        )
        for anchor, angle, scale in ((vine[4], -0.48, 0.152), (vine[7], 0.44, 0.181)):
            t = np.linspace(0, 1, 51)
            a = angle + 2.36 * pi * t
            r = scale * (1 - 0.88 * t)
            line = anchor + np.stack(
                [
                    side * (-scale * cos(angle) + r * np.cos(a)),
                    r * np.sin(a) - scale * sin(angle),
                    0.027 * np.sin(2 * pi * t),
                ],
                axis=1,
            )
            f.stroke(
                "Laurel supports",
                brass,
                line,
                0.018 - 0.011 * t,
                n=9,
                steps=1,
                metal=0.54,
            )
            f.orb(
                "Laurel supports",
                gold,
                line[-1],
                (0.028, 0.028, 0.022),
                n=12,
                rows=8,
                metal=0.48,
            )
            leaf = anchor + np.array(
                [
                    (0, 0, 0),
                    (0.085, 0.106, 0.011),
                    (0.136, 0.222, 0.021),
                    (0.113, 0.363, 0.036),
                ]
            ) * [side, 1, 1]
            ribbon(
                f,
                "Gilded leaves",
                f.material(gold, 0.51),
                leaf,
                [0.009, 0.028, 0.032, 0.001],
                roll=side * 0.79,
                camber=0.42,
            )
