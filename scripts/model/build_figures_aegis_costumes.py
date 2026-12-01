"""Pyra and Mythra's separate plate, textile and enamel work.

The product references are Good Smile Company's Pyra (4687) and Mythra (4912).
Local armour coordinates follow each figure's existing bent limbs.
"""

import numpy as np
from build_figures_shapes import smooth, unit

RUBY = "ad3047"
VERMILION = "cb4754"
BURGUNDY = "68283c"
LINER = "352936"
BRASS = "c49c5e"
GILT = "dfbd76"
PEARL = "f3eee1"
IVORY = "dfd9ca"
TEAL = "269d91"
ENAMEL = "50cead"


def mirrored(points, side):
    return [(side * x, y, z) for x, y, z in points]


def plate(f, name, color, points, side=1, metal=0.32):
    f.panel(name, color, mirrored(points, side), 0.012, metal)


def rim(f, name, color, points, side=1, r=0.009):
    f.stroke(name, color, mirrored(points, side), r, n=7, steps=2, metal=0.35)


def cuffs(f, name, color, start, end, r0, r1, metal=0.19):
    f.stroke(
        name,
        color,
        [start, start * 0.45 + end * 0.55, end],
        [r0, (r0 + r1) * 0.50, r1],
        n=18,
        metal=metal,
    )


def limb_plate(f, name, color, a, b, shape, side, metal=0.30):
    # Project each station onto a moving surface frame rather than mirroring global Z.
    along = unit(b - a)
    right = unit(np.cross(along, [0, 0, 1])) * side
    forward = unit(np.cross(right, along)) * side
    pts = [a + (b - a) * t + right * x + forward * z for t, x, z in shape]
    f.panel(name, color, pts, 0.012, metal)


def streamer(f, name, main, edge, path, widths, twist):
    centres = smooth(path, 5)
    t = np.linspace(0, len(path) - 1, len(centres))
    width = np.interp(t, np.arange(len(widths)), widths)
    angle = np.interp(t, np.arange(len(twist)), twist)
    tangent = unit(np.gradient(centres, axis=0))
    face = np.column_stack([np.sin(angle), 0.19 * np.sin(angle * 0.7), np.cos(angle)])
    across = unit(np.cross(face, tangent))
    front = unit(np.cross(tangent, across))
    left, right = centres - width[:, None] * across, centres + width[:, None] * across
    # Give the ribbon two faces; it remains visible through a full turn.
    rings = np.stack(
        [
            left + front * 0.007,
            right + front * 0.007,
            right - front * 0.007,
            left - front * 0.007,
        ],
        axis=1,
    )
    f.surface(name, f.material(main, 0.13), rings)
    f.stroke(name + " woven edge", edge, right + 0.002 * front, 0.006, n=6, steps=1)


def pyra(f):
    # A short ruby cuirass leaves the centre of the midriff open. The dark side
    # panels continue down to a separate high-waisted pair of fitted shorts.
    f.loft(
        "Pyra neck and undercollar",
        LINER,
        [
            (2.14, 0.234, 0.163),
            (2.24, 0.220, 0.140),
            (2.29, 0.127, 0.105),
            (2.36, 0.106, 0.099),
        ],
        n=28,
    )
    f.loft(
        "Pyra enamel cuirass",
        BURGUNDY,
        [
            (1.974, 0.172, 0.138),
            (2.02, 0.206, 0.163),
            (2.10, 0.257, 0.199, 0, 0.008),
            (2.18, 0.269, 0.167),
            (2.23, 0.244, 0.136),
        ],
        n=32,
        metal=0.23,
    )
    f.loft(
        "Pyra waist guard",
        RUBY,
        [
            (1.49, 0.209, 0.159),
            (1.56, 0.259, 0.182),
            (1.63, 0.244, 0.175),
            (1.696, 0.217, 0.154),
            (1.72, 0.199, 0.148),
        ],
        n=36,
    )
    f.loft(
        "Pyra back waist belt",
        LINER,
        [(1.624, 0.251, 0.180), (1.669, 0.231, 0.169)],
        n=36,
    )
    for s in (-1, 1):
        plate(
            f,
            "Pyra red breastplates",
            VERMILION,
            [
                (0.008, 2.18, 0.207),
                (0.106, 2.26, 0.159),
                (0.232, 2.23, 0.120),
                (0.274, 2.12, 0.144),
                (0.209, 2.017, 0.169),
                (0.096, 1.996, 0.171),
                (0.018, 2.074, 0.218),
            ],
            s,
        )
        rim(
            f,
            "Pyra collar gold",
            GILT,
            [(0.008, 2.188, 0.218), (0.103, 2.270, 0.162), (0.215, 2.235, 0.132)],
            s,
        )
        plate(
            f,
            "Pyra cuirass cutwork",
            BURGUNDY,
            [
                (0.065, 2.106, 0.215),
                (0.112, 2.187, 0.213),
                (0.225, 2.197, 0.160),
                (0.155, 2.132, 0.200),
                (0.109, 2.061, 0.205),
            ],
            s,
        )
        plate(
            f,
            "Pyra side underlay",
            LINER,
            [
                (0.151, 2.016, 0.156),
                (0.231, 2.069, 0.108),
                (0.190, 1.88, 0.104),
                (0.193, 1.778, 0.093),
                (0.134, 1.662, 0.152),
                (0.122, 1.776, 0.143),
            ],
            s,
            metal=0.03,
        )
        plate(
            f,
            "Pyra flared hip armour",
            RUBY,
            [
                (0.111, 1.695, 0.151),
                (0.240, 1.732, 0.073),
                (0.322, 1.624, 0.064),
                (0.354, 1.489, 0.040),
                (0.270, 1.54, 0.095),
                (0.202, 1.491, 0.136),
            ],
            s,
        )
        rim(
            f,
            "Pyra gilt hip rims",
            GILT,
            [(0.111, 1.698, 0.160), (0.240, 1.735, 0.082), (0.317, 1.624, 0.069)],
            s,
        )
        plate(
            f,
            "Pyra collar tabs",
            RUBY,
            [
                (0.009, 2.345, 0.101),
                (0.091, 2.338, 0.077),
                (0.129, 2.264, 0.124),
                (0.066, 2.264, 0.142),
            ],
            s,
        )
        plate(
            f,
            "Pyra shoulder crests",
            RUBY,
            [
                (0.182, 2.245, 0.090),
                (0.224, 2.358, 0.027),
                (0.401, 2.439, -0.022),
                (0.415, 2.291, 0.015),
                (0.373, 2.178, 0.073),
                (0.289, 2.169, 0.131),
            ],
            s,
        )
        plate(
            f,
            "Pyra shoulder facets",
            VERMILION,
            [
                (0.403, 2.414, -0.007),
                (0.396, 2.297, 0.041),
                (0.360, 2.204, 0.092),
                (0.324, 2.232, 0.102),
            ],
            s,
        )
        rim(
            f,
            "Pyra shoulder rims",
            BRASS,
            [(0.182, 2.248, 0.098), (0.227, 2.358, 0.036), (0.403, 2.439, -0.014)],
            s,
        )
        plate(
            f,
            "Pyra lower cuirass flange",
            BURGUNDY,
            [
                (0.014, 2.095, 0.218),
                (0.147, 2.046, 0.198),
                (0.211, 2.013, 0.164),
                (0.135, 1.977, 0.160),
                (0.049, 1.944, 0.159),
                (0.010, 1.985, 0.170),
            ],
            s,
        )
        rim(
            f,
            "Pyra lower flange lining",
            BRASS,
            [(0.202, 2.013, 0.174), (0.136, 1.985, 0.170), (0.050, 1.950, 0.167)],
            s,
            r=0.006,
        )
        streamer(
            f,
            "Pyra long scarf",
            BURGUNDY if s < 0 else LINER,
            "a03c50",
            mirrored(
                [
                    (0.15, 2.254, -0.116),
                    (0.417, 2.16, -0.26),
                    (0.718, 2.018, -0.39),
                    (0.978, 1.82, -0.30),
                    (1.058, 1.57, -0.188),
                    (0.965, 1.325, -0.038),
                    (0.816, 1.173, 0.02),
                    (0.719, 1.134, 0.002),
                ],
                s,
            ),
            [0.045, 0.067, 0.069, 0.076, 0.080, 0.070, 0.044, 0.006],
            [0.35, 0.82, 1.35, 0.83, 0.12, -0.87, -1.42, -1.73],
        )
    f.gem("Pyra emerald core", (0, 2.157, 0.231), 0.062, ENAMEL)


def mythra(f):
    f.loft(
        "Mythra ivory tunic",
        PEARL,
        [
            (1.42, 0.314, 0.221),
            (1.51, 0.278, 0.205),
            (1.67, 0.226, 0.167),
            (1.8, 0.191, 0.143),
            (1.94, 0.202, 0.153),
            (2.08, 0.25, 0.186),
            (2.18, 0.263, 0.163),
            (2.24, 0.230, 0.132),
            (2.29, 0.11, 0.108),
        ],
        n=40,
    )
    f.loft(
        "Mythra gold gorget",
        BRASS,
        [(2.303, 0.119, 0.107), (2.347, 0.11, 0.102)],
        n=24,
        metal=0.40,
    )
    for s in (-1, 1):
        plate(
            f,
            "Mythra ivory chest armour",
            PEARL,
            [
                (0.017, 2.174, 0.193),
                (0.105, 2.259, 0.150),
                (0.223, 2.230, 0.128),
                (0.271, 2.135, 0.133),
                (0.193, 2.041, 0.165),
                (0.071, 2.034, 0.189),
                (0.025, 2.094, 0.204),
            ],
            s,
        )
        rim(
            f,
            "Mythra chest filigree",
            GILT,
            [
                (0.018, 2.176, 0.205),
                (0.105, 2.264, 0.158),
                (0.215, 2.235, 0.137),
                (0.258, 2.162, 0.143),
            ],
            s,
            r=0.011,
        )
        plate(
            f,
            "Mythra dark waist insets",
            LINER,
            [
                (0.208, 2.047, 0.134),
                (0.259, 2.095, 0.079),
                (0.206, 1.913, 0.086),
                (0.219, 1.711, 0.097),
                (0.159, 1.763, 0.131),
                (0.147, 1.887, 0.137),
            ],
            s,
            metal=0.08,
        )
        rim(
            f,
            "Mythra emerald waist piping",
            TEAL,
            [(0.206, 2.048, 0.143), (0.157, 1.884, 0.149), (0.168, 1.767, 0.142)],
            s,
        )
        plate(
            f,
            "Mythra skirt side fins",
            LINER,
            [
                (0.130, 1.713, 0.150),
                (0.264, 1.733, 0.066),
                (0.378, 1.573, 0.032),
                (0.435, 1.361, 0.019),
                (0.302, 1.416, 0.107),
                (0.244, 1.55, 0.167),
            ],
            s,
        )
        plate(
            f,
            "Mythra ivory skirt layers",
            PEARL,
            [
                (0.012, 1.707, 0.164),
                (0.186, 1.713, 0.140),
                (0.294, 1.584, 0.146),
                (0.309, 1.453, 0.156),
                (0.227, 1.397, 0.178),
                (0.118, 1.474, 0.208),
                (0.036, 1.45, 0.224),
            ],
            s,
        )
        rim(
            f,
            "Mythra layered skirt gold",
            GILT,
            [
                (0.303, 1.458, 0.160),
                (0.228, 1.403, 0.186),
                (0.117, 1.480, 0.216),
                (0.038, 1.456, 0.232),
            ],
            s,
        )
        plate(
            f,
            "Mythra gold shoulder frame",
            BRASS,
            [
                (0.182, 2.254, 0.068),
                (0.280, 2.354, 0.014),
                (0.393, 2.368, -0.062),
                (0.410, 2.322, -0.047),
                (0.344, 2.218, 0.072),
                (0.247, 2.201, 0.121),
            ],
            s,
        )
        plate(
            f,
            "Mythra ivory shoulder wings",
            PEARL,
            [
                (0.208, 2.259, 0.086),
                (0.276, 2.334, 0.036),
                (0.369, 2.346, -0.030),
                (0.341, 2.263, 0.048),
                (0.264, 2.217, 0.121),
            ],
            s,
        )
        plate(
            f,
            "Mythra shoulder inlay",
            TEAL,
            [
                (0.266, 2.322, 0.057),
                (0.355, 2.341, -0.010),
                (0.307, 2.307, 0.039),
                (0.25, 2.282, 0.086),
            ],
            s,
        )
        streamer(
            f,
            "Mythra split rear tabard",
            LINER,
            TEAL,
            mirrored(
                [
                    (0.16, 1.722, -0.135),
                    (0.294, 1.655, -0.211),
                    (0.431, 1.515, -0.249),
                    (0.540, 1.37, -0.276),
                    (0.696, 1.229, -0.203),
                    (0.788, 1.175, -0.177),
                ],
                s,
            ),
            [0.060, 0.117, 0.111, 0.083, 0.062, 0.006],
            [0.04, 0.39, 0.75, 0.51, 0.13, -0.66],
        )
    plate(
        f,
        "Mythra centre embroidery",
        BRASS,
        [
            (-0.023, 2.096, 0.197),
            (0.029, 2.101, 0.197),
            (0.017, 1.985, 0.174),
            (0, 1.883, 0.162),
            (-0.012, 1.98, 0.174),
        ],
    )
    f.gem("Mythra emerald core", (0, 2.187, 0.211), 0.066, ENAMEL)


def arms_and_legs(f, pyra_edition):
    for i, s in enumerate((-1, 1)):
        e, w = map(np.array, f.pose[i + 2])
        gauntlet = w * 0.37 + e * 0.63
        colour = RUBY if pyra_edition else PEARL
        cuffs(f, "Fitted gauntlets", colour, gauntlet, w, 0.081, 0.061)
        cuffs(f, "Wrist seals", BRASS, w * 0.89 + e * 0.11, w, 0.071, 0.063)
        cuffs(
            f,
            "Forearm upper bands",
            BRASS,
            gauntlet * 0.85 + w * 0.15,
            gauntlet * 0.99 + w * 0.01,
            0.082,
            0.087,
        )
        limb_plate(
            f,
            "Gauntlet enamel ridge",
            VERMILION if pyra_edition else IVORY,
            e,
            w,
            [
                (0.32, 0.015, 0.061),
                (0.48, -0.059, 0.070),
                (0.88, -0.032, 0.063),
                (0.98, 0.016, 0.060),
                (0.58, 0.054, 0.072),
            ],
            s,
        )
        limb_plate(
            f,
            "Gauntlet inset",
            BURGUNDY if pyra_edition else TEAL,
            e,
            w,
            [
                (0.42, 0.005, 0.081),
                (0.56, -0.023, 0.084),
                (0.86, 0.005, 0.075),
                (0.57, 0.023, 0.085),
            ],
            s,
        )
        if pyra_edition:
            # Her red fingerless gloves leave a sliver of skin at the fingertips.
            d = unit(w - e)
            cuffs(f, "Pyra leather gloves", LINER, w, w + d * 0.104, 0.051, 0.042)
        knee, ankle = map(np.array, f.pose[i])
        hip = np.array([s * 0.142, 1.61, 0])
        if pyra_edition:
            high = hip * 0.74 + knee * 0.26
            short_hem = hip * 0.865 + knee * 0.135
            cuffs(
                f,
                "Pyra fitted shorts",
                RUBY,
                hip + [0, 0.04, 0],
                short_hem,
                0.144,
                0.146,
            )
            cuffs(
                f,
                "Pyra shorts hems",
                BURGUNDY,
                short_hem * 0.92 + hip * 0.08,
                short_hem,
                0.148,
                0.148,
            )
            cuffs(
                f,
                "Thighs above the boot",
                "ffe2d2",
                hip,
                hip * 0.70 + knee * 0.30,
                0.143,
                0.136,
                0,
            )
            thigh = hip * 0.48 + knee * 0.52 + np.array([s * 0.009, 0.021, 0])
            f.stroke(
                "Pyra thigh-high boots",
                RUBY,
                [high, thigh, knee, knee * 0.52 + ankle * 0.48, ankle],
                [0.148, 0.137, 0.094, 0.097, 0.053],
                [0.150, 0.146, 0.099, 0.092, 0.058],
                n=18,
            )
            cuffs(
                f,
                "Pyra thigh bands",
                LINER,
                high,
                high * 0.92 + knee * 0.08,
                0.151,
                0.150,
            )
            cuffs(
                f,
                "Pyra thigh band piping",
                BRASS,
                high * 0.905 + knee * 0.095,
                high * 0.88 + knee * 0.12,
                0.15,
                0.149,
            )
            limb_plate(
                f,
                "Pyra long boot greaves",
                VERMILION,
                knee,
                ankle,
                [
                    (-0.04, 0, 0.102),
                    (0.15, -0.066, 0.091),
                    (0.68, -0.052, 0.078),
                    (0.89, 0, 0.070),
                    (0.64, 0.062, 0.078),
                    (0.13, 0.071, 0.086),
                ],
                s,
            )
        else:
            cuffs(
                f,
                "Mythra ankle boots",
                PEARL,
                knee * 0.30 + ankle * 0.70,
                ankle,
                0.078,
                0.060,
            )
        foot = ankle + np.array([s * 0.012, -0.083, 0.08])
        f.orb(
            "Porcelain toe guards",
            PEARL,
            foot + [0, 0.009, 0.051],
            (0.080, 0.066, 0.116),
            n=16,
            metal=0.14,
        )
        limb_plate(
            f,
            "Gold ankle vanes",
            BRASS,
            knee,
            ankle,
            [
                (0.55, 0.063, 0.069),
                (0.69, -0.066, 0.080),
                (0.96, -0.075, 0.060),
                (1.06, 0.021, 0.062),
                (0.98, 0.063, 0.071),
                (0.73, 0.077, 0.073),
            ],
            s,
        )
        limb_plate(
            f,
            "Enamel ankle crystals",
            ENAMEL,
            knee,
            ankle,
            [
                (0.695, 0.002, 0.082),
                (0.785, -0.038, 0.091),
                (0.910, -0.005, 0.087),
                (0.777, 0.042, 0.091),
            ],
            s,
        )
        for side in (-1, 1):
            pts = [
                foot + [side * 0.074, 0.006, 0.037],
                foot + [side * 0.067, 0.053, 0.013],
                foot + [side * 0.042, 0.068, -0.019],
            ]
            f.stroke("Shoe gold edging", GILT, pts, 0.008, n=7, metal=0.4)


def detail_aegis(f):
    if f.num not in (11, 12):
        raise ValueError("Costume applies only to Pyra or Mythra")
    # The shared anatomy builder supplies the skin and the hands. Remove its
    # generic armour guides before attaching the two product-specific outfits.
    for group in (
        "Battle cuirass",
        "Armour filigree",
        "Aegis core",
        "Pauldron",
        "Hip armour",
        "Ankle ribbons",
        "Stockings and boot shafts",
        "Turned cuffs",
        "Wrist bracelet",
    ):
        f.model.groups.pop(group, None)
    if f.num == 11:
        f.model.groups.pop("Leg sculpture", None)
        pyra(f)
    else:
        f.model.groups.pop("Bodice", None)
        mythra(f)
    arms_and_legs(f, f.num == 11)
