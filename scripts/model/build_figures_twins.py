"""Edition-specific hair, circlets, enamel work and stands for GSC 4687 and 4912."""

from math import cos, pi, sin

import numpy as np
from build_figures_aegis_costumes import (
    BRASS,
    BURGUNDY,
    ENAMEL,
    GILT,
    LINER,
    PEARL,
    RUBY,
    TEAL,
    VERMILION,
    cuffs,
    limb_plate,
    mirrored,
    plate,
    rim,
)
from build_figures_locks import hair_finish, ribbon


def hair(f, pyra):
    # The short bob flares on the left. The long style separates underneath
    # the cheek, then fans away from the lifted foot in overlapping S curves.
    f.model.groups.pop("Overlapping nape locks", None)
    f.model.groups.pop("Loose outer strands", None)
    main = hair_finish(f, "ed8275" if pyra else "f8dc8a")
    shadow = hair_finish(
        f, "d45557" if pyra else "f0b54f", root="b33d51" if pyra else "eaba5b"
    )
    light = hair_finish(
        f, "ffa993" if pyra else "fff0ad", root="d75257" if pyra else "f5ce66"
    )
    for i, a in enumerate(np.linspace(-1.51, 1.51, 15)):
        s, c = sin(a), cos(a)
        kink = sin(i * 1.92)
        layer = cos(i * 2.36)
        start = [
            (0.165 * s, 3.066, -0.027 - 0.149 * c),
            (0.286 * s, 2.94, -0.03 - 0.265 * c),
            (0.342 * s, 2.795, -0.043 - 0.303 * c),
        ]
        if pyra:
            x = 0.452 * s - 0.099
            y = 2.425 + 0.067 * kink + 0.021 * s
            z = -0.046 - 0.331 * c + 0.042 * layer
            path = start + [
                (0.371 * s - 0.048, 2.68, -0.076 - 0.322 * c),
                (x - 0.011 * s, 2.57 + 0.027 * kink, z - 0.012),
                (x - 0.032 * s, y + 0.034, z + 0.055),
                (x - 0.096 * s, y, z + 0.089),
            ]
            sizes = [0.019, 0.068, 0.083, 0.093, 0.082, 0.041, 0.001]
        else:
            x = 0.517 * s + 0.426 + 0.112 * layer
            y = 1.486 + 0.196 * kink + 0.095 * s
            z = -0.235 - 0.305 * c + 0.129 * layer
            path = start + [
                (0.359 * s + 0.044, 2.57, -0.144 - 0.269 * c),
                (0.408 * s + 0.155, 2.28 + 0.043 * kink, -0.269 - 0.226 * c),
                (0.48 * s + 0.306, 2.05 + 0.103 * kink, z - 0.088),
                (x, y + 0.225, z - 0.056),
                (x + 0.05 * layer, y + 0.059, z + 0.051),
                (x - 0.099 + 0.076 * layer, y, z + 0.121),
                (x - 0.178 + 0.086 * layer, y + 0.081 + 0.062 * kink, z + 0.151),
            ]
            sizes = [
                0.019,
                0.061,
                0.082,
                0.09,
                0.091,
                0.098,
                0.085,
                0.052,
                0.021,
                0.001,
            ]
        ribbon(
            f,
            "Overlapping nape locks",
            shadow if i % 4 == 2 else main,
            path,
            sizes,
            roll=1.12 * s + 0.20 * kink,
            camber=0.52,
            steps=5,
        )
    # Sculpt the broad turn visible above the right eyebrow and its free
    # secondary tip. Both profiles sit in the rigid head frame.
    arc = [
        (-0.099, 3.077, 0.154),
        (-0.055, 3.013, 0.268),
        (0.01, 2.952, 0.312),
        (0.102, 2.89, 0.323),
        (0.219, 2.856, 0.294),
        (0.33, 2.889, 0.236),
        (0.395, 2.966, 0.181),
    ]
    ribbon(
        f,
        "Wind combed fringe",
        main,
        arc,
        [0.01, 0.048, 0.077, 0.081, 0.06, 0.03, 0.001],
        roll=-0.36,
        camber=0.44,
    )
    crest = np.array(arc)
    crest[:, 1] += [0, 0.013, 0.039, 0.028, 0.02, 0.013, 0.054]
    crest[:, 2] += [0, 0.016, 0.024, 0.033, 0.026, 0.012, -0.004]
    crest[-1, 0] -= 0.034
    ribbon(
        f,
        "Parting wisps",
        light,
        crest,
        [0.005, 0.014, 0.018, 0.015, 0.012, 0.007, 0.001],
        roll=-0.28,
    )
    if pyra:
        for i in range(3):
            path = [
                (-0.133, 3.074, -0.037),
                (-0.28, 2.92, -0.07),
                (-0.408, 2.813, -0.112),
                (-0.583, 2.739, -0.128),
                (-0.657, 2.63, -0.101),
                (-0.574, 2.559, -0.056),
            ]
            p = np.array(path)
            p[:, 1] -= i * np.array([0, 0.014, 0.041, 0.065, 0.049, 0.048])
            p[:, 0] += i * np.array([0, 0.009, 0.023, 0.027, 0.038, 0.02])
            p[:, 2] -= i * np.array([0.0, 0.036, 0.091, 0.11, 0.13, 0.13])
            ribbon(
                f,
                "Loose outer strands",
                main if i else light,
                p,
                [0.014, 0.042, 0.039, 0.026, 0.017, 0.0009],
                roll=0.38 + i * 0.17,
            )
    else:
        curls = [
            [
                (0.246, 2.944, -0.111),
                (0.366, 2.713, -0.148),
                (0.537, 2.509, -0.235),
                (0.769, 2.415, -0.29),
                (0.941, 2.485, -0.264),
                (0.962, 2.636, -0.247),
                (0.879, 2.727, -0.263),
                (0.796, 2.716, -0.276),
            ],
            [
                (0.307, 2.813, -0.071),
                (0.435, 2.511, -0.185),
                (0.745, 2.308, -0.287),
                (1.062, 2.212, -0.329),
                (1.303, 2.066, -0.361),
                (1.38, 1.896, -0.335),
                (1.347, 1.748, -0.285),
                (1.298, 1.707, -0.217),
            ],
            [
                (-0.235, 2.916, -0.167),
                (-0.339, 2.626, -0.173),
                (-0.373, 2.394, -0.175),
                (-0.478, 2.158, -0.17),
                (-0.694, 1.958, -0.198),
                (-0.846, 1.89, -0.175),
                (-0.974, 1.952, -0.143),
                (-0.997, 2.04, -0.154),
            ],
            [
                (-0.29, 2.839, -0.155),
                (-0.347, 2.536, -0.207),
                (-0.346, 2.279, -0.32),
                (-0.354, 1.988, -0.394),
                (-0.451, 1.724, -0.378),
                (-0.606, 1.692, -0.286),
                (-0.737, 1.761, -0.207),
                (-0.76, 1.867, -0.125),
            ],
        ]
        for i, p in enumerate(curls):
            ribbon(
                f,
                "Loose outer strands",
                main if i % 2 else light,
                p,
                [0.012, 0.031, 0.039, 0.036, 0.03, 0.022, 0.011, 0.001],
                roll=(-1) ** i * 0.74,
                camber=0.6,
                steps=6,
            )


def jewellery(f, pyra):
    f.model.groups.pop("Hair ornaments", None)

    # The circlet conforms to the forehead in depth. Each ray has its own
    # taper and is tucked into the radiant setting below the crossing.
    def band(points, widths, color):
        f.stroke(
            "Golden crown",
            color,
            points,
            widths,
            np.array(widths) * 0.54,
            steps=3,
            n=10,
            metal=0.56,
        )

    for s in (-1, 1):
        band(
            mirrored(
                [
                    (0.042, 2.948, 0.36),
                    (0.0, 2.989, 0.33),
                    (0.07, 3.084, 0.213),
                    (0.119, 3.15, 0.107),
                ],
                s,
            ),
            [0.003, 0.015, 0.014, 0.0009],
            GILT,
        )
        band(
            mirrored(
                [
                    (0.008, 3.024, 0.306),
                    (0.089, 3.047, 0.256),
                    (0.186, 3.025, 0.214),
                    (0.25, 2.942, 0.203),
                ],
                s,
            ),
            [0.009, 0.013, 0.012, 0.002],
            BRASS,
        )
        if not pyra:
            band(
                mirrored(
                    [
                        (0.123, 3.043, 0.248),
                        (0.2, 3.002, 0.237),
                        (0.249, 2.946, 0.203),
                        (0.268, 2.886, 0.192),
                    ],
                    s,
                ),
                [0.011, 0.013, 0.01, 0.001],
                LINER,
            )
        x = s * 0.303
        f.stroke(
            "Ruby earrings",
            GILT,
            [(x, 2.60, 0.046), (x, 2.551, 0.082), (x, 2.507, 0.098)],
            0.008,
            n=8,
            metal=0.53,
        )
        f.gem("Ruby earrings", (x, 2.493, 0.098), 0.039, "09697a" if pyra else TEAL)
    p = np.array(
        [
            (0, 3.097, 0.206),
            (0.056, 3.045, 0.266),
            (0, 2.968, 0.357),
            (-0.056, 3.045, 0.266),
        ]
    )
    f.panel("Crown points", GILT, p, 0.019, 0.4)
    f.panel(
        "Crown turquoise",
        "085b56",
        p.mean(0) + (p - p.mean(0)) * 0.793 + [0, 0.013, 0.019],
        0.011,
        0.45,
    )
    f.panel(
        "Crown turquoise",
        ENAMEL,
        [(0, 3.093, 0.245), (0.036, 3.059, 0.287), (0, 3.018, 0.34)],
        0.004,
        0.44,
    )


def shoulder_shell(f, s, pyra):
    # Rolled shell with a skived lip, enclosing the top of the sleeve even
    # where the arm is lifted. Its outer edge sweeps out and up in three axes.
    stations = [
        (2.12, 0.304, 0.054, 0.075, 0.026),
        (2.144, 0.301, 0.101, 0.103, 0.019),
        (2.208, 0.297, 0.13, 0.126, 0.009),
        (2.265, 0.269, 0.145, 0.128, 0.0),
        (2.321, 0.28, 0.152, 0.109, -0.008),
        (2.373, 0.358, 0.072, 0.054, -0.026),
        (2.44 if pyra else 2.409, 0.475 if pyra else 0.446, 0.003, 0.004, -0.053),
    ]
    name = "Raised shoulder shells"
    color = RUBY if pyra else PEARL
    if not pyra and s < 0:
        stations = [
            (y + 0.037, x + 0.013, rx * 1.04, rz * 1.12, z + 0.053)
            for y, x, rx, rz, z in stations
        ]
    f.loft(
        name,
        color,
        [(y, rx, rz, s * x, z) for y, x, rx, rz, z in stations],
        n=24,
        metal=0.24,
    )
    y, x, rx, rz, z = stations[1]
    f.loop(
        "Folded shoulder piping",
        BRASS,
        (s * x, y, z),
        (rx, 0, 0),
        (0, 0, rz),
        0.011,
        metal=0.42,
        n=30,
    )
    # A conforming inlay uses the shell's own sections. A single flat
    # face would clip through the curved shoulder between its corners.
    strips = []
    for idx, sweep in [(1, 0.032), (2, 0.43), (3, 0.51), (4, 0.37), (5, 0.017)]:
        y, x, rx, rz, z = stations[idx]
        angle = np.linspace(-sweep, sweep, 11)
        strips.append(
            np.column_stack(
                (
                    s * x + (rx + 0.006) * np.sin(angle),
                    np.full(len(angle), y),
                    z + (rz + 0.006) * np.cos(angle),
                )
            )
        )
    f.surface(
        "Inlaid shoulder shell",
        f.material(VERMILION if pyra else TEAL, 0.21),
        strips,
        closed=False,
    )
    for edge in (0, -1):
        f.stroke(
            "Gilded shoulder border",
            GILT,
            [row[edge] for row in strips],
            0.005,
            n=8,
            metal=0.33,
        )


def dress(f, pyra):
    # A second shoulder layer and the enamelled scallops leading down the
    # side make the shoulder read in profile as well as in the frontal view.
    if not pyra:
        # The open glove has a graphite palm and pale fingers.
        f.model.groups.pop("Natural nail beds", None)
        for group, color in (
            ("Articulated palms", LINER),
            ("Opposing thumbs", PEARL),
            ("Finger joints", PEARL),
        ):
            pieces = f.model.groups[group]
            old = next(iter(pieces))
            pieces[f.material(color)] = pieces.pop(old)
    for i, s in enumerate((-1, 1)):
        e, w = map(np.array, f.pose[i + 2])
        shoulder = np.array([s * 0.265, 2.245, 0])
        shoulder_shell(f, s, pyra)
        if pyra:
            plate(
                f,
                "Back yoke",
                BRASS,
                [
                    (0.135, 2.278, -0.105),
                    (0.335, 2.334, -0.098),
                    (0.277, 2.121, -0.14),
                    (0.18, 2.069, -0.157),
                ],
                s,
            )
            rim(
                f,
                "Enamel seams",
                TEAL,
                [(0.08, 2.246, 0.196), (0.153, 2.225, 0.19), (0.183, 2.193, 0.195)],
                s,
                r=0.005,
            )
            plate(
                f,
                "Back yoke",
                RUBY,
                [
                    (0.01, 2.31, -0.11),
                    (0.19, 2.218, -0.148),
                    (0.114, 2.083, -0.193),
                    (0.029, 1.995, -0.165),
                ],
                s,
            )
            rim(
                f,
                "Back yoke piping",
                BRASS,
                [(0.007, 2.276, -0.134), (0.103, 2.168, -0.192), (0.03, 2.004, -0.185)],
                s,
            )
        else:
            # Draw the glove as a continuous smooth sleeve under the cuff.
            high = 0.67 * shoulder + 0.33 * e
            f.stroke(
                "Ivory opera gloves",
                PEARL,
                [
                    high,
                    0.29 * shoulder + 0.71 * e,
                    e,
                    0.84 * e + 0.16 * w,
                    0.53 * e + 0.47 * w,
                ],
                [0.096, 0.08, 0.069, 0.074, 0.076],
                n=20,
                steps=4,
            )
            cuffs(
                f,
                "Gold sleeve band",
                BRASS,
                high,
                0.51 * shoulder + 0.49 * e,
                0.106,
                0.096,
            )
            limb_plate(
                f,
                "Ink glove inserts",
                LINER,
                shoulder,
                e,
                [
                    (0.398, 0, 0.093),
                    (0.523, -0.032, 0.077),
                    (0.978, 0, 0.062),
                    (0.56, 0.021, 0.079),
                ],
                s,
                metal=0.12,
            )
            plate(
                f,
                "Ivory overskirt",
                BRASS,
                [
                    (0.155, 1.713, 0.134),
                    (0.292, 1.708, 0.097),
                    (0.414, 1.617, 0.068),
                    (0.287, 1.601, 0.148),
                ],
                s,
            )
            plate(
                f,
                "Emerald hip settings",
                TEAL,
                [
                    (0.167, 1.724, 0.145),
                    (0.209, 1.789, 0.139),
                    (0.316, 1.712, 0.092),
                    (0.257, 1.681, 0.137),
                ],
                s,
            )
            rim(
                f,
                "Embroidered sunburst",
                BRASS,
                [
                    (0.037, 2.064, 0.206),
                    (0.109, 2.04, 0.198),
                    (0.095, 1.988, 0.166),
                    (0.021, 1.926, 0.164),
                ],
                s,
                r=0.006,
            )
        knee, ankle = map(np.array, f.pose[i])
        limb_plate(
            f,
            "Raised ankle wings",
            BRASS if not pyra else BURGUNDY,
            knee,
            ankle,
            [
                (0.39, -0.131, 0.013),
                (0.68, -0.035, 0.076),
                (0.88, -0.055, 0.062),
                (0.739, -0.113, 0.039),
            ],
            s,
        )
        limb_plate(
            f,
            "Embossed ankle rims",
            GILT,
            knee,
            ankle,
            [
                (0.395, -0.133, 0.018),
                (0.70, -0.088, 0.072),
                (0.83, -0.066, 0.069),
                (0.732, -0.107, 0.054),
            ],
            s,
        )
    if not pyra:
        f.loft(
            "Box pleated lining",
            "ece6e1",
            [
                (1.397, 0.337, 0.216, 0, 0, 0.009),
                (1.429, 0.338, 0.225),
                (1.50, 0.279, 0.192),
                (1.591, 0.249, 0.177),
            ],
            fold=0.065,
            waves=22,
            n=132,
        )


def plinth(f, pyra):
    f.model.groups.pop("Beveled display plinth", None)
    f.model.groups.pop("Plinth inlay", None)
    if pyra:
        # Frosted edge and a wide unbroken top surface.
        f.loft(
            "Beveled display plinth",
            "c7c9d5",
            [
                (0.005, 0.002, 0.002, -0.115, 0),
                (0.005, 1.04, 0.69, -0.115, 0),
                (0.011, 1.054, 0.705, -0.115, 0),
                (0.061, 1.054, 0.705, -0.115, 0),
                (0.075, 1.042, 0.697, -0.115, 0),
                (0.077, 0.002, 0.002, -0.115, 0),
            ],
            n=112,
            metal=0.12,
        )
        f.loop(
            "Plinth inlay",
            "eeeff8",
            (-0.115, 0.064, 0),
            (1.05, 0, 0),
            (0, 0, 0.703),
            0.006,
            metal=0.15,
            n=112,
        )
    else:
        # Six offset tiles with a recessed gold border, as in the solo edition.
        corners = []
        for i in range(4):
            angle = pi * 0.5 * i
            for theta in np.linspace(angle, angle + pi * 0.5, 6):
                corners.append(
                    [
                        0.912 * np.sign(sin(angle + pi / 4)) + 0.088 * sin(theta),
                        0.912 * np.sign(cos(angle + pi / 4)) + 0.088 * cos(theta),
                    ]
                )
        coords = np.array(corners)
        for x, z in [
            (x, z)
            for x in (-0.795, -0.265, 0.265, 0.795)
            for z in (-0.265, 0.265)
            if not (x * z < 0 and abs(x) > 0.7)
        ]:
            for name, col, levels in [
                (
                    "Beveled display plinth",
                    "c9a456",
                    [
                        (0.003, 0.001),
                        (0.003, 0.252),
                        (0.013, 0.265),
                        (0.053, 0.265),
                        (0.061, 0.252),
                        (0.062, 0.001),
                    ],
                ),
                (
                    "Plinth inlay",
                    "e2bf62",
                    [(0.060, 0.253), (0.066, 0.245), (0.069, 0.001)],
                ),
            ]:
                rings = [
                    np.column_stack(
                        (
                            x + r * coords[:, 0],
                            np.full(len(coords), y),
                            z - 0.112 + r * coords[:, 1],
                        )
                    )
                    for y, r in levels
                ]
                f.surface(name, f.material(col, 0.21), rings)


def refine(f):
    if f.num not in (11, 12):
        return
    pyra = f.num == 11
    hair(f, pyra)
    jewellery(f, pyra)
    dress(f, pyra)
    plinth(f, pyra)
