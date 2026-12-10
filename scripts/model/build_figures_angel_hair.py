"""Pearl bob, enamel clips and the four two-tone streamers of the Angel edition."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import hair_finish, ribbon, swept_surface
from build_figures_shapes import mix, smooth, unit
from PIL import Image


def barrette(f, center, angle, color):
    """Two cupped enamel wings sit inside a raised dark-chrome wire rim."""
    x, y, _ = center
    lateral = unit(np.array([cos(angle), sin(angle), -x * 2.12 - sin(angle) * 0.34]))
    vertical = unit(np.array([-sin(angle), cos(angle), -(y - 2.78) * 1.60]))
    normal = unit(np.cross(lateral, vertical))
    vertical = np.cross(normal, lateral)
    anchor = np.asarray(center)
    frame, enamel = "Polished barrette rims", "Enamel bow barrettes"

    def point(side, u, v, relief):
        return anchor + side * u * lateral + v * vertical + relief * normal

    for side in (-1, 1):
        contour = [
            (0.004, 0.008, 0),
            (0.048, 0.031, 0.004),
            (0.066, 0.034, 0.002),
            (0.071, 0.018, 0.005),
            (0.072, -0.019, 0.007),
            (0.066, -0.032, 0.007),
            (0.045, -0.029, 0.005),
            (0.004, -0.008, 0),
        ]
        outline = [point(side, *row) for row in contour]
        f.panel(enamel, color, outline, 0.006, 0.22)
        rim = [p + 0.0045 * normal for p in outline]
        f.stroke(frame, "554963", rim, 0.0044, metal=0.48, n=8)
        fold = [
            point(side, *p)
            for p in [(0.006, 0.0, 0.011), (0.034, 0.005, 0.010), (0.064, 0.012, 0.009)]
        ]
        f.stroke(enamel, mix(color, "301c47", 0.4), fold, [0.002, 0.005, 0.001], n=8)
        f.stroke(
            frame,
            "fffbef",
            [p + 0.004 * normal for p in fold],
            [0.0008, 0.0025, 0.001],
            n=6,
            metal=0.24,
        )
    f.orb(frame, "61516a", anchor + normal * 0.007, (0.016, 0.018, 0.010), metal=0.38)
    f.orb(enamel, "fff3dd", anchor + normal * 0.014, (0.012, 0.012, 0.009), metal=0.22)
    f.orb(frame, "8d7794", anchor - normal * 0.015, (0.040, 0.012, 0.019), metal=0.42)


def angel_fringe(f):
    """The broad, straight cut is subdivided at the hem, with a side part over her open eye."""
    pearl = hair_finish(f, "f7ebf3", "fff7ee", root="e9deea")
    lavender = hair_finish(f, "d2c2de", "eee4f5", root="ded3e5")
    # Cut coordinates are measured in the head's local frame before its tilt.
    # Adjacent tips share a continuous arc. Only their lower edges are notched.
    for i, (x, w, y, bevel) in enumerate(
        [
            (-0.244, 0.042, 2.782, -0.025),
            (-0.193, 0.041, 2.824, -0.025),
            (-0.139, 0.042, 2.852, -0.016),
            (-0.070, 0.058, 2.833, 0.024),
            (0.007, 0.059, 2.802, 0.011),
            (0.080, 0.048, 2.801, -0.001),
            (0.144, 0.048, 2.793, 0.003),
            (0.209, 0.048, 2.795, -0.014),
            (0.258, 0.041, 2.755, 0.027),
        ]
    ):
        upper = -0.106
        path = smooth(
            [
                [upper + x * 0.17, 3.122, 0.071, 0.009],
                [upper * 0.66 + x * 0.51, 3.086, 0.183, w * 0.66],
                [upper * 0.39 + x * 0.80, 3.013, 0.262, w * 0.93],
                [upper * 0.18 + x * 0.96, 2.942, 0.305, w],
                [x - 0.009, y + (2.942 - y) * 0.45, 0.325, w * 0.96],
                [x - 0.001, y + 0.009, 0.322, w * 0.91],
                [x, y, 0.314, w * 0.84],
            ],
            4,
        )
        a = np.arange(24) * (2 * pi / 24)
        t = np.linspace(0, 1, len(path))[:, None]
        u = np.cos(a)
        xpos = path[:, 0:1] + path[:, 3:4] * u
        ypos = path[:, 1:2] - t**4 * (
            bevel * u - 0.005 * u**2 + 0.0028 * np.sin(5.4 * u + i * 2.0)
        )
        projected = np.sqrt(np.clip(1 - (xpos / 0.364) ** 2, 0.11, 1))
        thickness = 0.014 + 0.004 * sin(i * 2.47)
        zpos = path[:, 2:3] * projected + thickness * np.sin(a) * (1 - 0.48 * t**7)
        zpos += (0.005 * sin(i * 1.45) + 0.002 * np.cos(7 * a + 1.7 * t)) * t
        # For a descending strand the outward front is the positive-z side at a=pi/2.
        surface = np.stack((xpos, ypos, zpos), axis=-1)
        swept_surface(f, "Wind combed fringe", pearl, surface, surface.mean(axis=1))
        if i in (1, 3, 5, 7):
            edge = surface[:, 9, :].copy()
            edge[:, 2] += 0.003
            edge[-3:, 1] -= [0.003, 0.007, 0.017]
            ribbon(
                f,
                "Parting wisps",
                pearl,
                edge[::3],
                [0.001, 0.005, 0.007, 0.008, 0.007, 0.006, 0.005, 0.004, 0.0006],
                roll=0.10,
                camber=0.41,
                steps=3,
            )

    for side in (-1, 1):
        # The clipped side hangs down below the chin, the saluting side is tucked behind.
        path = np.array(
            [
                (0.136, 3.042, 0.104),
                (0.227, 2.993, 0.178),
                (0.276, 2.886, 0.215),
                (0.297, 2.747, 0.181),
                (0.298, 2.602, 0.164),
                (0.27, 2.461, 0.188),
                (0.192, 2.314 if side > 0 else 2.448, 0.205),
            ]
        )
        path[:, 0] *= side
        if side < 0:
            path[-3:, 1] += [0.013, 0.050, 0.0]
            path[-3:, 2] -= [0.038, 0.06, 0.056]
            path[-1, 0] -= 0.056
        for j, (spread, mat) in enumerate(
            [(0, pearl), (0.058, lavender), (0.091, pearl)]
        ):
            lock = path.copy()
            t = np.linspace(0, 1, len(path))
            lock[:, 0] += side * spread * np.sin(t * 2.25)
            lock[:, 2] -= spread * (0.35 + 1.25 * np.sin(t * pi * 0.67))
            lock[-2:, 1] += j * np.array([0.019, 0.047])
            ribbon(
                f,
                "Temple curls",
                mat,
                lock,
                np.array([0.026, 0.060, 0.058, 0.047, 0.044, 0.034, 0.0012])
                * (1 - 0.16 * j),
                roll=-side * (0.23 + 0.2 * j),
                camber=0.36,
                steps=5,
            )
        for j in range(4):
            a = 0.56 * pi + j * 0.117 * pi
            dx, dz = side * sin(a), cos(a)
            bob = [
                (0.132 * dx, 3.045, 0.116 * dz),
                (0.294 * dx, 2.91, 0.278 * dz - 0.02),
                (0.342 * dx, 2.72, 0.33 * dz - 0.02),
                (0.350 * dx, 2.55, 0.334 * dz - 0.025),
                (0.338 * dx, 2.446, 0.317 * dz - 0.026),
                (0.299 * dx, 2.389 + 0.014 * j, 0.267 * dz - 0.021),
            ]
            ribbon(
                f,
                "Undercut side locks",
                lavender,
                bob,
                [0.017, 0.069, 0.090, 0.091, 0.063, 0.003],
                roll=side * (a - pi),
                camber=0.28,
            )
    barrette(f, (0.073, 3.030, 0.278), 0.29, "5bd6ee")
    barrette(f, (0.168, 2.938, 0.297), 0.08, "b9afec")
    barrette(f, (0.243, 2.814, 0.277), 0.32, "fb89b2")


# Per-colour centreline in elevation and depth. The four curls end at different heights.
PINK = [
    (0.204, 2.976, -0.082),
    (0.236, 3.044, -0.076),
    (0.268, 3.097, -0.069),
    (0.302, 3.132, -0.056),
    (0.337, 3.146, -0.045),
    (0.368, 3.143, -0.032),
    (0.397, 3.125, -0.016),
    (0.419, 3.090, -0.002),
    (0.438, 3.040, 0.008),
    (0.453, 2.970, 0.018),
    (0.474, 2.852, 0.023),
    (0.517, 2.692, 0.023),
    (0.613, 2.546, -0.066),
    (0.679, 2.415, -0.214),
    (0.495, 2.172, -0.451),
    (0.403, 1.954, -0.447),
    (0.563, 1.777, -0.284),
    (0.867, 1.658, -0.049),
    (1.009, 1.571, 0.117),
    (0.952, 1.476, 0.206),
    (0.710, 1.332, 0.246),
    (0.624, 1.226, 0.102),
    (0.694, 1.135, -0.187),
    (1.023, 1.015, -0.372),
    (1.157, 0.911, -0.181),
    (1.065, 0.819, 0.076),
    (0.846, 0.741, 0.222),
    (0.633, 0.627, 0.184),
    (0.559, 0.502, 0.076),
    (0.590, 0.432, -0.041),
    (0.679, 0.423, -0.071),
    (0.731, 0.487, -0.054),
]
BLUE = [
    (0.186, 2.987, -0.144),
    (0.227, 3.048, -0.145),
    (0.268, 3.101, -0.149),
    (0.307, 3.133, -0.152),
    (0.346, 3.152, -0.153),
    (0.384, 3.152, -0.153),
    (0.419, 3.139, -0.155),
    (0.450, 3.113, -0.161),
    (0.482, 3.067, -0.173),
    (0.502, 2.994, -0.185),
    (0.502, 2.850, -0.203),
    (0.459, 2.624, -0.256),
    (0.423, 2.425, -0.318),
    (0.569, 2.247, -0.270),
    (0.759, 2.066, -0.079),
    (0.746, 1.911, 0.138),
    (0.551, 1.709, 0.229),
    (0.528, 1.570, 0.223),
    (0.708, 1.424, 0.209),
    (1.053, 1.288, 0.113),
    (1.227, 1.180, -0.038),
    (1.159, 1.109, -0.074),
    (0.870, 1.002, -0.121),
    (0.660, 0.905, -0.099),
    (0.615, 0.815, -0.041),
    (0.705, 0.725, 0.041),
    (0.896, 0.648, 0.111),
    (0.963, 0.585, 0.122),
    (0.912, 0.538, 0.088),
    (0.837, 0.535, 0.018),
    (0.812, 0.574, -0.036),
]


def satin(f, name, tone):
    """A pale selvedge follows both edges of each raised satin ribbon."""
    color = np.array(list(bytes.fromhex(tone)))
    v, u = np.mgrid[0:128, 0:128] / 127
    phase = u * 2 * pi
    edge = np.exp(-((np.sin(phase) / 0.205) ** 2))
    weave = 0.021 * np.sin(15 * phase + 0.44 * np.sin(3 * pi * v))
    tint = (
        0.40 * edge + 0.12 * np.sin(v * pi) ** 2 + 0.09 * np.cos(phase + 3 * v) + weave
    )
    swatch = (color + (255 - color) * tint[..., None]).clip(0, 255)
    path = f.temp / (name.replace(" ", "_") + ".png")
    Image.fromarray(swatch.astype("uint8")).save(path)
    return f.model.material(name, "ffffff", metal=0.09, roughness=0.32, texture=path)


def angel_tails(f):
    """A planar silk band with a curled outer lip and a softly crowned middle."""
    for index, (design, tone) in enumerate([(PINK, "ff99cf"), (BLUE, "57d6ff")]):
        mat = satin(f, ("Rose opal satin", "Sky opal satin")[index], tone)
        for side in (-1, 1):
            p = np.array(design)
            p[:, 0] *= side
            # Maintain a common arc coordinate through the more closely sampled crowns.
            t = np.interp(np.arange(len(p)), [0, 10, len(p) - 1], [0, 0.16, 1])
            if side < 0:
                p[:, 0] += np.sin(4.1 * pi * t) * 0.108 * np.minimum(t, 0.72)
                p[-4:, 0] -= np.linspace(0.005, 0.072, 4)
                p[:, 1] += 0.067 * np.sin(t * 2.7 * pi) - 0.038 * t
                p[:, 2] -= 0.098 * np.sin(t * 1.45 * pi)
            path = smooth(p, 6)
            frac = np.interp(np.arange(len(path)) / 6, np.arange(len(p)), t)
            tangent = unit(np.gradient(path, axis=0))
            width = unit(np.cross(tangent, [0, 0, 1]))
            depth = np.cross(tangent, width)
            twist = side * (
                0.24
                + 0.75 * np.sin(5.1 * pi * frac + index * 2.4)
                + 0.36 * np.sin(9 * pi * frac + index)
            )
            twist *= 0.23 + 0.77 * np.clip((frac - 0.09) / 0.18, 0, 1)
            lateral = width * np.cos(twist)[:, None] + depth * np.sin(twist)[:, None]
            normal = np.cross(tangent, lateral)
            span = np.interp(
                frac,
                [0, 0.1, 0.33, 0.62, 0.76, 0.93, 1],
                [0.021, 0.029, 0.039, 0.035, 0.027, 0.013, 0.0012],
            )
            a = np.arange(16) * 2 * pi / 16
            u = np.sin(a)
            v = 0.08 * u + 0.06 * np.tanh(8 * u) + 0.05 * np.cos(a) ** 2
            rings = path[:, None, :] + span[:, None, None] * (
                lateral[:, None, :] * np.cos(a)[None, :, None]
                + normal[:, None, :] * v[None, :, None]
            )
            swept_surface(f, "Spun candy ribbon", mat, rings, path)
