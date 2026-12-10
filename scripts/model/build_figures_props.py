"""Edition-specific costume pieces, props and plinths for the physical figure catalog."""

from math import cos, pi, sin

import numpy as np
from build_figures_character import GOLD, INK, SKIN
from build_figures_float import swim_float
from build_figures_hair import hat
from build_figures_shapes import mix, unit
from build_figures_tailoring import parasol_paper


def plinth(f, x=0, z=0, r=0.75, rz=None, y=0.007, c="c0becd"):
    rz = rz or r
    f.loft(
        "Beveled display plinth",
        "6a626d",
        [
            (y, 0.001, 0.001, x, z),
            (y, r * 0.96, rz * 0.96, x, z),
            (y + 0.025, r, rz, x, z),
        ],
        n=52,
    )
    f.loft(
        "Plinth inlay",
        c,
        [
            (y + 0.025, r, rz, x, z),
            (y + 0.06, r, rz, x, z),
            (y + 0.08, r * 0.97, rz * 0.97, x, z),
            (y + 0.081, 0.004, 0.004, x, z),
        ],
        n=52,
    )


def rock(f, x, y, z, r, c):
    a = np.arange(12) * pi / 6
    seed = x * 11 + z * 7
    rows = []
    for i, (yy, rr) in enumerate(
        [(0, 0.71), (0.06, 0.96), (0.34, 1), (0.66, 0.76), (0.84, 0.35), (0.90, 0.004)]
    ):
        k = 1 + 0.17 * np.sin(3 * a + seed + i * 0.27) + 0.08 * np.cos(5 * a + seed)
        rows.append(
            np.array(
                [
                    x + r * rr * k * np.sin(a),
                    y + r * yy + (0.08 * r * rr * np.sin(2 * a + seed)),
                    z + r * 0.75 * rr * k * np.cos(a),
                ]
            ).T
        )
    f.surface("Weathered stones", f.material(c), rows)


def flower(f, center, r, c):
    p = np.array(center, float)
    for j in range(5):
        a = j * 2 * pi / 5
        u = np.array([sin(a), cos(a), 0])
        v = np.array([cos(a), -sin(a), 0])
        shape = [
            p + u * r * x + v * r * y + np.array([0, 0, z * r])
            for x, y, z in [
                (0, 0, 0),
                (0.55, -0.38, 0.05),
                (1, -0.23, 0),
                (0.88, 0, 0.02),
                (1, 0.23, 0),
                (0.51, 0.38, 0.05),
            ]
        ]
        f.panel("Flower petals", c, shape, 0.006)
    f.orb(
        "Flower centres",
        "e2b66f",
        p + [0, 0, 0.012],
        (r * 0.22, r * 0.22, 0.012),
        n=8,
        rows=5,
    )


def feathers(f, root, span, sgn, *, tone="f1eeee"):
    # Curved, overlapping vanes grow in two rows from a shared shoulder bone.
    # Width is taken perpendicular to each quill so a horizontal wing does
    # not collapse into a row of rods when seen in elevation.
    root = np.asarray(root)
    s = sgn
    for row, count in enumerate([10, 7]):
        for j in range(count):
            t = j / (count - 1)
            foot = root + span * np.array(
                [s * (0.08 + 0.41 * t), 0.04 + 0.17 * t, -0.13 * t + 0.035 * row]
            )
            tip = root + span * np.array(
                [
                    s * ((0.50 + 0.59 * t - 0.11 * t * t) * (1 - 0.24 * row)),
                    -0.29 + 0.65 * t + 0.13 * row + 0.19 * np.sin(t * pi),
                    -0.20 * t + 0.04 * np.sin(3 * pi * t) + 0.036 * row,
                ]
            )
            mid = (foot + tip) * 0.5 + [0.044 * s, 0.045 + span * 0.048, -0.026]
            curve = [
                foot,
                foot * 0.6 + mid * 0.4 + [0, 0.028, 0],
                mid,
                mid * 0.25 + tip * 0.75 + [s * 0.023, 0.025, 0],
                tip,
            ]
            width = span * (0.112 - 0.035 * t) * (0.77 if row else 1)
            color = mix(tone, "ffffff", 0.11 + 0.22 * t + 0.23 * row)
            f.stroke(
                "Overlapping flight vanes",
                color,
                curve,
                [0.025, width * 0.8, width, width * 0.54, 0.001],
                [0.012, 0.022, 0.019, 0.010, 0.001],
                ref=(0, 1, 0),
                n=12,
                steps=4,
            )
            f.stroke(
                "Raised feather rachis",
                mix(tone, "fffaf0", 0.45),
                np.asarray(curve) + [0, 0, 0.017],
                [0.004, 0.006, 0.004, 0.002, 0.0004],
                n=6,
                steps=2,
            )
    f.stroke(
        "Wing leading edge",
        tone,
        [
            root,
            root + span * np.array([s * 0.24, 0.22, -0.07]),
            root + span * np.array([s * 0.59, 0.36, -0.15]),
            root + span * np.array([s * 0.95, 0.37, -0.20]),
        ],
        [0.062, 0.092, 0.064, 0.002],
        n=14,
        steps=5,
        ref=(0, 1, 0),
    )


def parasol(f, center, r):
    p = np.array(center)
    # A radial canopy, tipped nearly upright behind the shoulders.
    ex = np.array([1, 0.08, 0.02])
    ey = unit(np.array([-0.08, 0.93, 0.36]))
    normal = unit(np.cross(ex, ey))
    # Alternating crests and valleys in the washi paper catch the light even
    # when the umbrella is viewed edge on. The bamboo spokes sit on its concave face.
    rings = []
    angles = np.linspace(0, 2 * pi, 193)
    radii = np.linspace(0.012, 1, 25)
    ribs = 32
    for t in radii:
        projected = np.outer(np.cos(angles), ex) + np.outer(np.sin(angles), ey)
        crease = (0.5 + 0.5 * np.cos(ribs * angles)) ** 2
        rise = 0.205 * (1 - t * t) + 0.024 * crease * t**0.72
        rings.append(p + r * t * projected + (rise * r)[:, None] * normal)
    u, v = np.meshgrid(angles / (2 * pi), radii)
    shade = parasol_paper(f)
    f.surface(
        "Folded vermilion canopy",
        shade,
        rings,
        reverse=True,
        uv=np.stack((u, v), axis=-1),
        closed=False,
    )
    inner = np.array(rings) - normal * 0.009
    f.surface("Vermilion paper underside", f.material("bd5443"), inner, closed=False)
    f.stroke("Lacquered umbrella rim", "963e33", rings[-1], 0.008, n=7, steps=1)
    for a in np.arange(ribs) * 2 * pi / ribs:
        d = ex * cos(a) + ey * sin(a)
        knots = np.linspace(0.055, 1, 13)
        curve = [
            p
            + r * t * d
            + r * (0.205 * (1 - t * t) + 0.024 * t**0.72) * normal
            + normal * 0.006
            for t in knots
        ]
        f.stroke(
            "Exposed bamboo spokes",
            "d39958",
            curve,
            np.linspace(0.009, 0.005, len(curve)),
            n=7,
            steps=1,
        )
        # Short split stretchers from the shaft to the long spokes on the reverse.
        f.stroke(
            "Interior umbrella stretchers",
            "9b6b47",
            [
                p - 0.084 * normal,
                p + r * 0.21 * d + 0.032 * normal,
                p + r * 0.49 * d + 0.143 * r * normal,
            ],
            [0.010, 0.009, 0.006],
            n=7,
        )
    f.orb(
        "Wagasa centre cap",
        "8b5645",
        p + 0.19 * r * normal,
        (0.048, 0.046, 0.036),
        n=12,
    )
    f.stroke(
        "Parasol shaft",
        "a67a54",
        [p + normal * 0.19 * r, (-0.38, 2.3, 0.26), (-0.48, 1.96, 0.36)],
        0.018,
        n=9,
    )


def racing_flag(f, x, y, z):
    f.stroke("Flagstaff", "574858", [(x, y - 0.5, z), (x, y + 0.26, z)], 0.013, n=8)
    # Softly waving fabric, genuinely double-sided with a geometric red racing stripe.
    for yy, band in [(0, "fff6e4"), (0.15, "c7444d"), (0.32, "fff6e4")]:
        pts = []
        for v in (yy, min(yy + 0.17, 0.42)):
            pts.append(
                [
                    [
                        x + t * 0.50,
                        y + 0.26 - v * 0.69 + t * 0.09,
                        z + 0.042 * sin(t * pi * 1.6),
                    ]
                    for t in np.linspace(0, 1, 12)
                ]
            )
        f.surface("Racing pennant", f.material(band), pts, closed=False)
        f.surface("Racing pennant", f.material(band), pts, closed=False, reverse=True)
    for j in range(5):
        a = x + 0.073 * j
        f.panel(
            "Checkered flag",
            "494754",
            [
                (a, y + 0.23, z + 0.06),
                (a + 0.034, y + 0.23, z + 0.06),
                (a + 0.034, y + 0.204, z + 0.06),
                (a, y + 0.204, z + 0.06),
            ],
            0.002,
        )


def racing_witch(f):
    hat(f, 0.65, "f4eef8", "dc5599", 0.23, slope=0.10, tilt=-0.13)
    f.bow("Magenta fascinator", (-0.343, 3.13, 0.03), 0.18, "cc518b")
    # Closed race umbrella with an elongated white tip and stacked purple folds.
    p = np.array([-0.98, 2.14, 0.23])
    q = np.array([0.90, 0.64, -0.06])
    d = unit(q - p)
    f.stroke("Race umbrella shaft", "9a9ca7", [p - d * 0.11, q + d * 0.13], 0.024, n=9)
    f.stroke(
        "Closed umbrella",
        "eeeaf4",
        [p * 0.76 + q * 0.24, p * 0.70 + q * 0.30, p * 0.41 + q * 0.59, q],
        [0.028, 0.126, 0.145, 0.014],
        n=13,
    )
    for j in range(7):
        a = 2 * pi * j / 7
        offset = np.array([0.55 * cos(a), 0.70 * cos(a), sin(a)])
        f.stroke(
            "Folded umbrella ribs",
            "a7a4b5",
            [
                p * 0.70 + q * 0.30 + offset * 0.12,
                p * 0.41 + q * 0.59 + offset * 0.14,
                q,
            ],
            0.007,
            n=5,
        )
    f.bow("Handle ribbon", p, 0.194, "e4dcf1")
    f.gem("Collar brooch", (0, 2.26, 0.15), 0.039, "c49157")
    for x in (-0.064, 0.064):
        for y in (2.09, 2.01, 1.93):
            f.orb(
                "Jacket fasteners",
                "b5a083",
                (x, y, 0.164),
                (0.013, 0.013, 0.009),
                n=9,
                rows=5,
            )
    for s in (-1, 1):
        f.lock(
            "Racing coat vents",
            "e7e2ec",
            [(s * 0.16, 1.79, -0.11), (s * 0.24, 1.51, -0.12), (s * 0.31, 1.31, -0.13)],
            [0.08, 0.095, 0.053],
            None,
            0.24,
        )
    plinth(f, r=0.93, rz=0.60)


def yoneyama(f):
    # Radiating Art Nouveau aureole and the foam/wave pedestal.
    p = np.array([0, 2.83, -0.42])
    for r in (0.43, 0.49, 0.78, 0.825):
        f.loop("Gilded halo", GOLD, p, (r, 0, 0), (0, r, 0), 0.016, metal=0.44, n=55)
    for k in range(22):
        a = 2 * pi * k / 22
        d = np.array([cos(a), sin(a), 0])
        side = np.array([-sin(a), cos(a), 0])
        f.stroke(
            "Aureole tracery",
            GOLD,
            [
                p + d * 0.435,
                p + d * 0.57 + side * 0.023,
                p + d * 0.73 + side * 0.035,
                p + d * 0.791,
            ],
            [0.013, 0.019, 0.032, 0.014],
            n=7,
            metal=0.35,
        )
    for s in (-1, 1):
        for j in range(3):
            f.lock(
                "Silk streamers",
                mix("e8e1d9", "fff7eb", j * 0.18),
                [
                    (s * 0.25, 2.24, -0.10),
                    (s * 0.47, 2.03, -0.15),
                    (s * (0.51 + j * 0.05), 1.7, -0.21),
                    (s * (0.69 + j * 0.05), 1.2, -0.18),
                    (s * 0.47, 0.88, 0.02),
                ],
                [0.10, 0.11, 0.10, 0.069, 0.012],
                None,
                0.21,
            )
        flower(f, (s * 0.189, 2.23, 0.115), 0.073, "eddfd4")
    for j in range(9):
        a = j * 2 * pi / 9
        path = [
            [
                cos(a + t * 1.7) * (0.23 + 0.21 * t),
                0.10 + 0.63 * t,
                sin(a + t * 1.7) * (0.26 + 0.18 * t),
            ]
            for t in np.linspace(0, 1, 9)
        ]
        f.lock(
            "Spiral wave pedestal",
            mix("36adba", "e9f5db", 0.075 * j),
            path,
            [0.10, 0.12, 0.128, 0.104, 0.083, 0.067, 0.054, 0.040, 0.003],
            None,
            0.54,
        )
    plinth(f, r=0.52, rz=0.42, c="74b5ae")


def jibril(f):
    for s in (-1, 1):
        feathers(f, [s * 0.15, 1.70, -0.11], 0.44, s, tone="9c7baf")
    p = np.array([0.18, 3.21, -0.12])
    for r in (0.27, 0.34, 0.46):
        f.loop(
            "Black geometric halo",
            "4c4053",
            p,
            (r, 0.08, 0),
            (-0.07, r * 0.62, r * 0.38),
            0.012,
            n=38,
        )
    for j in range(8):
        a = 2 * pi * j / 8
        q = p + [0.42 * cos(a), 0.28 * sin(a), 0.15 * sin(a)]
        f.gem("Halo points", q, 0.049, "605064")
    f.loft(
        "Layered battle girdle",
        "e1a448",
        [(1.54, 0.203, 0.153), (1.61, 0.237, 0.166), (1.68, 0.223, 0.156)],
        n=32,
    )
    f.panel(
        "Violet hip panel",
        "594165",
        [
            (-0.21, 1.67, 0.144),
            (-0.03, 1.60, 0.189),
            (0.18, 1.67, 0.144),
            (0.06, 1.53, 0.145),
            (-0.02, 1.47, 0.13),
            (-0.11, 1.55, 0.149),
        ],
        0.008,
    )
    for side in (-1, 1):
        f.gem("Hip pendants", (side * 0.245, 1.59, 0.029), 0.081, "bd81a8")
        f.stroke(
            "Gilt shoulder chain",
            "c49e64",
            [(side * 0.22, 2.24, 0.10), (side * 0.16, 2.17, 0.18), (0, 2.15, 0.211)],
            0.010,
            n=6,
        )
    # Pin the clasp to the top of the chain where it meets the raised shoulder.
    f.orb(
        "Shoulder clasp",
        GOLD,
        (-0.226, 2.251, 0.086),
        (0.049, 0.055, 0.022),
        n=24,
        rows=12,
        metal=0.46,
    )
    f.loop(
        "Clasp bezel",
        GOLD,
        (-0.226, 2.251, 0.103),
        (0.035, 0, 0),
        (0, 0.041, 0),
        0.006,
        metal=0.48,
    )
    f.orb(
        "Clasp enamel",
        "a66790",
        (-0.226, 2.251, 0.104),
        (0.033, 0.039, 0.015),
        n=24,
        rows=12,
        metal=0.12,
    )
    a = np.array([-0.88, 3.32, 0.08])
    b = np.array([1.12, 1.58, -0.10])
    f.stroke("Great War scythe shaft", "653a50", [a, b], 0.026, n=12)
    for t in (0.03, 0.23, 0.29, 0.88, 0.96):
        q = a * (1 - t) + b * t
        f.orb("Scythe fittings", "bc695d", q, (0.05, 0.045, 0.044), n=10, rows=6)
    f.lock(
        "Crimson scythe edge",
        "78354a",
        [
            b + [0.04, -0.10, 0],
            b + [0.01, 0.17, 0],
            b + [0.18, 0.43, 0.01],
            b + [0.24, 0.76, 0.03],
            b + [0.18, 1.07, 0.05],
        ],
        [0.09, 0.13, 0.105, 0.061, 0.002],
        "d86064",
        0.26,
    )
    for j in range(5):
        rock(
            f,
            -0.50 + j * 0.22,
            0.06,
            -0.04 + 0.10 * sin(j * 2),
            0.30 + 0.08 * sin(j * 1.4),
            "645b61",
        )
    f.stroke(
        "Display support",
        "b4abb2",
        [(0, 0.21, -0.12), (0, 1.44, -0.12), (-0.031, 1.62, -0.06)],
        0.022,
        n=9,
    )
    plinth(f, r=0.69, rz=0.43, c="746369")


def kanade(f):
    for s in (-1, 1):
        feathers(f, [s * 0.15, 2.16, -0.16], 0.69, s)
    for s in (-1, 1):
        f.panel(
            "School blazer lapels",
            "d9d2cc",
            [
                (s * 0.16, 2.26, 0.118),
                (s * 0.07, 2.29, 0.124),
                (0, 2.04, 0.18),
                (s * 0.147, 2.17, 0.156),
            ],
            0.013,
        )
    f.gem("School necktie", (0, 2.21, 0.18), 0.057, "5c5669")
    plinth(f, r=0.55, rz=0.45, c="c6c8d2")


def shiro(f):
    swim_float(f)
    p = np.array([-0.16, 3.04, -0.015])
    f.loop("Golden crown", GOLD, p, (0.14, 0, 0), (0, 0, 0.12), 0.025, metal=0.5)
    for j in range(5):
        a = 2 * pi * j / 5
        d = np.array([cos(a), 0, sin(a)])
        v = np.array([-sin(a), 0, cos(a)])
        f.panel(
            "Crown points",
            GOLD,
            [
                p + 0.13 * d - 0.058 * v,
                p + 0.17 * d + [0, 0.15 + 0.026 * cos(j * 1.9), 0],
                p + 0.13 * d + 0.058 * v,
            ],
            0.014,
            0.5,
        )
        f.orb(
            "Crown turquoise",
            "6ab9b8",
            p + 0.15 * d + [0, 0.061, 0],
            (0.019, 0.025, 0.019),
            n=8,
            rows=5,
        )
    f.lock(
        "Flyaway lock",
        f.hair,
        [
            (0.08, 3.04, -0.01),
            (0.21, 3.24, -0.07),
            (0.35, 3.29, -0.07),
            (0.45, 3.23, -0.06),
        ],
        [0.035, 0.025, 0.018, 0.003],
    )
    f.bow("Swimwear ribbon", (0, 2.12, 0.222), 0.086, "bb4c63")


def angel(f):
    f.bow("Pearlescent sailor bow", (0, 2.15, 0.2), 0.154, "faf0da")
    for s in (-1, 1):
        f.panel(
            "Sailor collar",
            "e2dbed",
            [
                (s * 0.23, 2.26, 0.095),
                (s * 0.10, 2.29, 0.12),
                (0, 2.12, 0.205),
                (s * 0.21, 2.2, 0.17),
            ],
            0.011,
        )
        f.bow(
            "Twin-tail ribbons",
            (s * 0.258, 2.96, 0.10),
            0.074,
            "9bd1e4" if s == -1 else "e6b6d4",
        )
    for i in range(3):
        flower(
            f,
            (0.185 + i * 0.036, 2.88 + i * 0.052, 0.209 - i * 0.03),
            0.036,
            "a9d5e4" if i % 2 else "c6b7e4",
        )
    for k in range(4):
        f.gem(
            "Stocking motif",
            (0.20, 0.47 + k * 0.13, 0.063),
            0.023,
            "d59fc5" if k % 2 else "83c4ce",
        )
    plinth(f, r=0.66, rz=0.48, c="bdb1d7")


def elaina(f):
    hat(f, 0.66, "494152", "b79caf", 0.51, slope=0.085, tilt=-0.18)
    f.bow("Neck ribbon", (0, 2.20, 0.182), 0.095, "ad8d55")
    a = np.array([-1.00, 1.69, 0.11])
    b = np.array([0.88, 1.41, -0.15])
    f.stroke(
        "Broom handle",
        "84634e",
        [a, a + [0.34, -0.07, 0.03], b],
        [0.040, 0.037, 0.051],
        n=12,
    )
    for j in range(19):
        t = 2 * pi * j / 19
        offset = np.array([0, cos(t), sin(t)])
        f.stroke(
            "Broom twigs",
            mix("7e5c4e", "c39769", 0.30 + 0.25 * sin(j * 1.2)),
            [
                b - [0.22, 0, 0] + offset * 0.036,
                b + offset * 0.092,
                b + [0.17, 0.022, 0] + offset * 0.137,
                b + [0.40 + 0.086 * sin(j), 0.063, 0] + offset * 0.16,
            ],
            [0.016, 0.027, 0.034, 0.009],
            n=7,
        )
    axis = unit(b - a)
    f.stroke(
        "Broom brush cover",
        "574856",
        [b - axis * 0.18, b - axis * 0.08, b + axis * 0.055, b + axis * 0.155],
        [0.061, 0.086, 0.109, 0.137],
        n=18,
    )
    f.bow("Broom ribbon", b - axis * 0.065 + [0, -0.025, 0.085], 0.075, "bc8396")
    f.stroke(
        "Broom binding",
        "b38687",
        [b - [0.16, 0, 0], b - [0.10, 0, 0]],
        [0.077, 0.08],
        n=12,
    )
    for x in (-0.65, 0.62):
        f.stroke(
            "Broom display posts",
            "aca2a7",
            [(x, 0.11, -0.02), (x, 1.58 - 0.11 * x, -0.03)],
            0.014,
            n=8,
        )
    plinth(f, r=0.90, rz=0.48, c="556787")


def hutao(f):
    hat(f, 0.36, "44343e", "9e515b", 0.18, slope=0.014, tilt=0.01)
    f.panel(
        "Hat talisman",
        "d3b079",
        [
            (-0.079, 3.19, 0.199),
            (-0.044, 3.26, 0.199),
            (0.063, 3.245, 0.2),
            (0.067, 3.12, 0.22),
            (-0.062, 3.12, 0.22),
        ],
        0.011,
    )
    for k in range(3):
        flower(
            f,
            (0.22 + 0.055 * k, 3.15 + 0.03 * sin(k * 2), 0.126 - 0.028 * k),
            0.062,
            "bd5764",
        )
    for s in (-1, 1):
        for y in (2.17, 2.09, 2.01):
            f.stroke(
                "Frog closures",
                GOLD,
                [(0, y, 0.20), (s * 0.071, y - 0.019, 0.181), (s * 0.09, y, 0.178)],
                0.009,
                n=6,
            )
    a = np.array([-0.71, 1.77, -0.20])
    b = np.array([1.19, 2.14, -0.06])
    f.stroke("Ceremonial staff", "694956", [a, b], 0.020, n=11)
    v = np.array([1.0, 0.18, 0])
    for s in (-1, 1):
        f.lock(
            "Staff of Homa flame",
            "c55758",
            [
                b,
                b + v * 0.14 + [0, s * 0.09, 0],
                b + v * 0.25 + [0, s * 0.075, 0],
                b + v * 0.42,
            ],
            [0.045, 0.071, 0.041, 0.001],
            "df9c69",
            0.28,
        )


def tokoyo(f):
    parasol(f, (0.12, 2.70, -0.55), 0.78)
    for s in (-1, 1):
        f.lock(
            "Kimono panels",
            mix("dad6cd", "756779", 0.26),
            [
                (s * 0.20, 2.24, 0.06),
                (s * 0.31, 1.97, 0.07),
                (s * 0.33, 1.52, 0.085),
                (s * 0.35 + 0.07, 0.85, -0.01),
                (s * 0.39 + 0.13, 0.35, -0.04),
            ],
            [0.14, 0.17, 0.17, 0.15, 0.12],
            None,
            0.23,
        )
        for j in range(3):
            flower(
                f,
                (s * (0.29 + 0.014 * j) + 0.03, 0.83 + 0.15 * j, 0.033),
                0.044,
                "c09c84",
            )
        f.bow("Hair ornaments", (s * 0.235, 2.97, 0.02), 0.09, "be8e64")
    f.loft("Brocade obi", "a7895a", [(1.70, 0.214, 0.156), (1.92, 0.197, 0.15)], n=30)
    f.bow("Obi knot", (0, 1.84, -0.19), 0.17, "a98a63")
    plinth(f, r=0.72, rz=0.48, c="9e826f")


def aegis(f):
    pyra = f.num == 11
    gold = "bc995b"
    rim = "b85155" if pyra else "73b5a3"
    for s in (-1, 1):
        shoulder = np.array([s * 0.259, 2.23, 0.015])
        f.panel(
            "Pauldron",
            f.top,
            [
                shoulder + [s * x, y, z]
                for x, y, z in [
                    (-0.055, 0.07, 0.065),
                    (0.06, 0.13, 0.035),
                    (0.18, 0.014, 0.00),
                    (0.095, -0.12, 0.07),
                    (-0.016, -0.066, 0.115),
                ]
            ],
            0.041,
            0.37,
        )
        f.panel(
            "Hip armour",
            gold,
            [
                (s * 0.14, 1.73, 0.147),
                (s * 0.25, 1.72, 0.11),
                (s * 0.34, 1.47, 0.085),
                (s * 0.20, 1.57, 0.13),
            ],
            0.025,
            0.40,
        )
        f.gem("Hair ornaments", (s * 0.16, 2.97, 0.18), 0.071, gold)
    start = np.array([-0.10, 1.66, 0.12]) if pyra else np.array([0.31, 1.63, -0.14])
    end = np.array([-1.82, 2.73, -0.21]) if pyra else np.array([1.97, 2.97, -0.22])
    vec = end - start
    perp = unit(np.array([-vec[1], vec[0], 0]))

    def at(t, w, z=0):
        return start + t * vec + w * perp + [0, 0, z]

    for s in (-1, 1):
        points = [
            at(0.12, s * 0.046),
            at(0.22, s * 0.22),
            at(0.46, s * 0.18),
            at(0.58, s * 0.11),
            at(0.68, s * 0.127),
            at(1, 0),
            at(0.49, s * 0.032),
            at(0.18, s * 0.034),
        ]
        f.panel("Aegis outer blade", rim, points, 0.027, 0.39)
        f.panel(
            "Gilded blade facets",
            gold,
            [
                at(0.21, s * 0.19, 0.046),
                at(0.41, s * 0.142, 0.046),
                at(0.82, s * 0.063, 0.046),
                at(0.44, s * 0.095, 0.046),
            ],
            0.007,
            0.57,
        )
    f.panel(
        "Luminous blade core",
        "6ccab9",
        [
            at(0.14, 0, 0.052),
            at(0.38, 0.066, 0.052),
            at(0.94, 0, 0.052),
            at(0.38, -0.066, 0.052),
        ],
        0.009,
        0.28,
    )
    f.stroke("Blade grip", gold, [at(-0.16, 0), at(0.15, 0)], 0.038, n=10, metal=0.36)
    for j in range(5):
        q = at(0.043 * j - 0.14, 0)
        f.orb("Grip detail", INK, q, (0.042, 0.041, 0.042), n=8, rows=5)
    plinth(
        f,
        x=-0.10 if pyra else 0.06,
        r=1.0,
        rz=0.51,
        c="ad9b68" if not pyra else "a59da7",
    )


def roxy(f):
    hat(f, 0.56, "514749", "bd944d", 0.40, slope=0.075, tilt=0.06)
    for s in (-1, 1):
        f.panel(
            "Ochre lapels",
            "c19862",
            [
                (s * 0.24, 2.26, 0.106),
                (s * 0.11, 2.28, 0.134),
                (s * 0.10, 2.04, 0.177),
                (s * 0.27, 1.88, 0.102),
            ],
            0.014,
        )
    p = np.array([0.84, 2.70, 0.08])
    q = np.array([1.30, 3.11, 0.045])
    d = unit(q - p)
    f.stroke("Mage staff", "71534c", [p - d * 0.29, q], 0.023, n=10)
    for s in (-1, 1):
        f.lock(
            "Pale crescent finial",
            "e9e0d6",
            [
                q - d * 0.12,
                q + [s * 0.073, 0.03, 0],
                q + [s * 0.084, 0.13, 0.01],
                q + [s * 0.041, 0.18, 0.02],
            ],
            [0.036, 0.047, 0.04, 0.008],
            None,
            0.64,
        )
    f.orb(
        "Staff crystal",
        "578bb5",
        q + [0, 0.045, 0.018],
        (0.045, 0.068, 0.044),
        n=11,
        metal=0.23,
    )
    for y in (1.93, 2.01, 2.09):
        f.stroke(
            "Tunic lacing",
            "786856",
            [(-0.087, y, 0.16), (0, y - 0.036, 0.17), (0.087, y, 0.16)],
            0.008,
            n=6,
        )
    plinth(f, r=0.64, rz=0.46)


def frieren(f):
    for s in (-1, 1):
        f.lock(
            "Long elven ears",
            SKIN,
            [
                (s * 0.245, 2.67, 0.01),
                (s * 0.34, 2.70, -0.008),
                (s * 0.49, 2.78, -0.06),
            ],
            [0.061, 0.051, 0.002],
            None,
            0.48,
        )
        f.orb(
            "Ruby earrings",
            "b65c64",
            (s * 0.324, 2.62, 0.034),
            (0.023, 0.054, 0.016),
            n=9,
        )
    for j in range(3):
        f.stroke(
            "Striped tunic",
            "605650",
            [
                (-0.105, 2.16 - j * 0.09, 0.17),
                (0, 2.16 - j * 0.09, 0.19),
                (0.105, 2.16 - j * 0.09, 0.17),
            ],
            0.02,
            n=7,
        )
    a = np.array([-0.73, 0.52, 0.17])
    b = np.array([0.68, 2.19, -0.01])
    f.stroke("Travelling staff", "8f5a50", [a, b], 0.023, n=10)
    p = a - [(0.04), 0.03, 0]
    f.loop("Staff head", GOLD, p, (0.159, 0.00, 0), (0.0, 0.159, 0), 0.031, metal=0.38)
    f.orb("Crimson orb", "aa434d", p, (0.089, 0.093, 0.08), n=15, metal=0.30)
    # Recessed valise panels, carved piping, corner protectors and paired latches.
    # Each strap lands on the front and wraps around both top corners.
    x, z = -0.585, -0.09
    boundary = [
        (-0.196, -0.118),
        (-0.220, -0.091),
        (-0.220, 0.089),
        (-0.197, 0.116),
        (0.197, 0.116),
        (0.220, 0.089),
        (0.220, -0.091),
        (0.196, -0.118),
    ]

    def shell(y, scale):
        return np.array([(x + u * scale, y, z + v * scale) for u, v in boundary])

    f.surface(
        "Travel trunk",
        f.material("896b54"),
        [
            shell(y, k)
            for y, k in [
                (0.087, 0.02),
                (0.087, 0.95),
                (0.105, 1),
                (0.606, 1),
                (0.631, 0.94),
                (0.631, 0.008),
            ]
        ],
    )
    for y in (0.11, 0.606):
        p = shell(y, 1.003)
        f.stroke("Suitcase bands", "5c413a", np.vstack([p, p[:1]]), 0.011, n=8, steps=1)
    for side in (-1, 1):
        a = x + 0.115 * side
        f.stroke(
            "Suitcase bands",
            "553831",
            [
                (a, 0.096, 0.028),
                (a, 0.571, 0.028),
                (a, 0.626, 0.012),
                (a, 0.637, -0.080),
                (a, 0.625, -0.186),
                (a, 0.589, -0.209),
                (a, 0.109, -0.209),
            ],
            0.021,
            0.009,
            n=10,
            ref=(1, 0, 0),
        )
        for y in (0.124, 0.586):
            f.panel(
                "Suitcase bands",
                "b49860",
                [
                    (a - 0.03, y - 0.018, 0.045),
                    (a + 0.03, y - 0.018, 0.045),
                    (a + 0.03, y + 0.018, 0.045),
                    (a - 0.03, y + 0.018, 0.045),
                ],
                0.007,
                0.66,
            )
        for y in (0.16, 0.551):
            f.orb(
                "Suitcase bands",
                "cfa86a",
                (a, y, 0.041),
                (0.006, 0.006, 0.006),
                n=8,
                rows=5,
                metal=0.63,
            )
    f.stroke(
        "Travel trunk handle",
        "4c3529",
        [
            (x - 0.068, 0.626, z),
            (x - 0.062, 0.672, z),
            (x, 0.677, z),
            (x + 0.062, 0.672, z),
            (x + 0.068, 0.626, z),
        ],
        0.012,
        0.016,
        n=10,
        ref=(0, 0, 1),
    )
    plinth(f, r=0.96, rz=0.56, c="b29b70")
    for j in range(9):
        x = 0.39 + 0.047 * j
        z = 0.14 * sin(j * 1.86)
        f.lock(
            "Roadside grass",
            "81955c",
            [
                (x, 0.095, z),
                (x + 0.025, 0.155 + 0.03 * sin(j), z),
                (x + 0.059, 0.19 + 0.053 * cos(j), z - 0.02),
            ],
            [0.015, 0.013, 0.001],
            None,
            0.35,
        )


def beret(f, color, band, offset):
    # Bias-cut felt with a narrow fitted band and a seam over the folded rim.
    a = np.arange(56) * 2 * pi / 56
    sections = [
        (3.031, 0.191, 0.174),
        (3.047, 0.258, 0.221),
        (3.067, 0.286, 0.241),
        (3.092, 0.319, 0.258),
        (3.136, 0.308, 0.251),
        (3.175, 0.241, 0.181),
        (3.203, 0.155, 0.12),
        (3.218, 0.077, 0.065),
        (3.222, 0.002, 0.002),
    ]
    rings = []
    for i, (y, rx, rz) in enumerate(sections):
        r = 1 + 0.031 * np.sin(4 * a + 0.25 * i) + 0.014 * np.sin(7 * a - 0.52 * i)
        x = offset * (0.58 + 0.56 * i / (len(sections) - 1)) + rx * np.sin(a) * r
        h = y - 0.094 * (x - offset) + 0.009 * np.cos(a * 2.0 + 0.35 * i)
        rings.append(np.column_stack((x, h, -0.036 + rz * r * np.cos(a))))
    f.surface("Spring beret", f.material(color), rings)
    for row in (2, 4):
        f.stroke(
            "Hand stitched beret edge",
            band,
            np.vstack((rings[row], rings[row][:1])),
            0.0045,
            n=6,
            steps=1,
        )
    peak = rings[-1][0]
    f.stroke(
        "Beret stalk",
        band,
        [peak - [0, 0.003, 0], peak + [-0.012, 0.017, 0], peak + [-0.020, 0.021, 0]],
        [0.010, 0.012, 0.005],
        n=9,
    )


def racing_sailor(f):
    beret(f, "f0edec", "b83845", -0.064)
    f.bow("Kerchief", (0, 2.24, 0.153), 0.12, "8fbdbf")
    for s in (-1, 1):
        f.panel(
            "Race suit shoulder flares",
            f.top,
            [
                (s * 0.28, 2.23, 0.03),
                (s * 0.38, 2.25, -0.015),
                (s * 0.56, 2.17, -0.09),
                (s * 0.38, 2.00, 0.018),
            ],
            0.022,
        )
        f.orb(
            "Twin-tail clasps",
            GOLD,
            (s * 0.267, 2.96, 0.046),
            (0.084, 0.068, 0.062),
            n=12,
            metal=0.35,
        )
        p = np.array([s * 0.68, 1.41, 0.075])
        f.orb("Paddock mascots", "69b9bd", p, (0.107, 0.093, 0.088), n=15)
        for k in (-1, 1):
            f.orb(
                "Mascot eyes",
                "35384a",
                p + [k * 0.04, 0.016, 0.079],
                (0.012, 0.018, 0.008),
                n=8,
                rows=5,
            )
            f.lock(
                "Mascot wings",
                "93d2d0",
                [
                    p + [k * 0.08, 0, 0],
                    p + [k * 0.14, 0.045, 0],
                    p + [k * 0.17, 0.08, -0.035],
                ],
                [0.033, 0.036, 0.002],
            )
        f.stroke("Display rods", "b3b7b8", [(s * 0.68, 0.10, 0.074), p], 0.009, n=7)
    racing_flag(f, 0.61, 2.01, 0.10)
    for x, y, c in [
        (-0.09, 2.11, "c95861"),
        (0.065, 2.07, "5a90a0"),
        (-0.075, 1.96, "ad9462"),
    ]:
        f.panel(
            "Racing badge",
            c,
            [
                (x - 0.046, y + 0.023, 0.193),
                (x + 0.046, y + 0.025, 0.193),
                (x + 0.048, y - 0.017, 0.191),
                (x - 0.042, y - 0.021, 0.191),
            ],
            0.003,
        )
    plinth(f, r=0.84, rz=0.52, c="cedbdb")


def symphony(f):
    for s in (-1, 1):
        for j in range(4):
            f.lock(
                "Gown petals",
                mix("ded2bb", "f6ebd5", j * 0.21),
                [
                    (s * 0.13, 1.84, -0.04),
                    (s * (0.25 + j * 0.035), 1.63, -0.08 - 0.028 * j),
                    (s * (0.32 + j * 0.038), 1.39, -0.08 - 0.04 * j),
                    (s * (0.33 + j * 0.05), 1.24 + 0.048 * j, -0.11 - 0.044 * j),
                ],
                [0.06, 0.109, 0.124, 0.024],
                None,
                0.32,
            )
        for j in range(3):
            flower(
                f,
                (s * (0.14 + 0.024 * j), 2.18 + 0.036 * j, 0.144 - j * 0.023),
                0.048,
                "e5d4af",
            )
    f.bow("Satin back bow", (0, 1.79, -0.165), 0.21, "e0cdaa")
    plinth(f, r=0.72, rz=0.48, c="92724e")
    for j in range(4):
        a = pi / 4 + j * pi / 2
        x = 0.64 * cos(a)
        z = 0.44 * sin(a)
        f.orb(
            "Ornate base feet",
            "a98a60",
            (x, 0.048, z),
            (0.072, 0.047, 0.062),
            n=12,
            metal=0.32,
        )


def sakura(f):
    # Small soft beret with cherry clusters, soft knit sleeves and a structured white handbag.
    beret(f, "b296ac", "eab8d1", -0.080)
    f.bow("Scarf bow", (0, 2.22, 0.196), 0.139, "eed8e8")
    for s in (-1, 1):
        for j in range(3):
            flower(
                f,
                (s * (0.236 + 0.041 * j), 3.033 + 0.035 * sin(j), 0.17 - 0.032 * j),
                0.058,
                "ca7f9f" if j % 2 else "f0bad0",
            )
        bead = np.array([s * 0.35, 2.91, 0.13])
        f.stroke(
            "Cherry charms",
            "ac8567",
            [
                bead + [0, 0.099, -0.02],
                bead + [0, 0.05, 0],
                bead + [s * 0.018, 0, 0.014],
            ],
            0.008,
            n=6,
        )
        f.orb(
            "Cherry charms",
            "a7516b",
            bead + [s * 0.018, 0, 0.014],
            (0.027, 0.032, 0.024),
            n=10,
            rows=7,
        )
        f.lock(
            "Checked scarf ribbons",
            "b099b9",
            [
                (s * 0.13, 2.26, -0.14),
                (s * 0.37, 2.12, -0.14),
                (s * 0.54, 2.04, -0.08),
                (s * 0.68, 2.13, -0.05),
            ],
            [0.052, 0.060, 0.061, 0.039],
            None,
            0.29,
        )
    for j in range(3):
        flower(
            f,
            (-0.065 + j * 0.061, 1.437 + 0.085 * sin(j * 1.7), 0.239 + 0.012 * j),
            0.029,
            "f3cfdf",
        )
    p = np.array([-0.36, 1.62, 0.086])
    f.loop(
        "Bag strap",
        "c4a3b1",
        p + [0, 0.252, 0],
        (0.124, 0, 0),
        (0, 0.23, 0),
        0.013,
        n=27,
    )
    f.panel(
        "Blossom handbag",
        "f2e1e7",
        [
            p + [-0.146, 0.097, 0],
            p + [0.116, 0.098, 0],
            p + [0.16, -0.127, 0.02],
            p + [-0.158, -0.13, 0.02],
        ],
        0.055,
    )
    flower(f, p + [0.061, 0.0, 0.06], 0.043, "ca96ad")
    for j in range(8):
        a = j * 2 * pi / 8
        flower(f, (0.53 * cos(a), 0.09, 0.39 * sin(a)), 0.033, "dfb0c9")
    plinth(f, r=0.66, rz=0.49, c="d7c2d3")


EDITIONS = {
    1: racing_witch,
    2: yoneyama,
    4: jibril,
    5: kanade,
    6: shiro,
    7: angel,
    8: elaina,
    9: hutao,
    10: tokoyo,
    11: aegis,
    12: aegis,
    13: roxy,
    14: frieren,
    15: racing_sailor,
    16: symphony,
    17: sakura,
}
