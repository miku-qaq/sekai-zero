"""The Magic of the Eventide Glow, catalogue 014.

The silhouette is defined in three dimensions by the wind lifting the right
side of the mantle and skirt. The staff runs behind her, clear of both layers.
"""

import itertools
from math import cos, pi, sin

import numpy as np
from build_figures_shapes import unit
from PIL import Image
from shapely import voronoi_polygons
from shapely.geometry import MultiPoint, Polygon
from shapely.geometry.polygon import orient

IVORY = "f7f0e9"
GILT = "b99554"
EDGE = "e6ca84"
BRONZE = "805937"
RUBY = "ad2137"
INK = "38323b"
TAU = 2 * pi


def line(f, name, points, color, radius, metal=0, closed=False):
    p = np.array(points)
    if closed:
        p = np.vstack([p, p[0]])
    f.stroke(name, color, p, radius, n=7, steps=1, metal=metal)


def gown(f):
    # A contrasting undershirt peeks through the split in the shoulder mantle.
    levels = np.array(
        [
            (1.702, 0.223, 0.171),
            (1.810, 0.194, 0.153),
            (1.895, 0.189, 0.149),
            (2.012, 0.224, 0.168),
            (2.111, 0.247, 0.181),
            (2.192, 0.244, 0.154),
            (2.252, 0.21, 0.132),
            (2.313, 0.122, 0.10),
        ]
    )

    def row(y):
        return [y, *(np.interp(y, levels[:, 0], a) for a in levels[:, 1:].T)]

    divisions = [1.71, 1.83, 1.886, 1.949, 2.009, 2.067, 2.127, 2.19, 2.29, 2.32]
    for j, (lo, hi) in enumerate(itertools.pairwise(divisions)):
        f.loft(
            "Striped knit tunic",
            IVORY if j % 2 == 0 else INK,
            [row(t) for t in np.linspace(lo, hi, 5)],
            n=48,
        )
    f.loft(
        "Bridle leather belt",
        "483839",
        [
            (1.709, 0.239, 0.181),
            (1.717, 0.25, 0.186),
            (1.773, 0.23, 0.176),
            (1.79, 0.215, 0.161),
        ],
        n=48,
    )
    for side in (-1, 1):
        f.stroke(
            "Belt buckle",
            BRONZE,
            [(side * 0.053, 1.72, 0.185), (side * 0.053, 1.776, 0.178)],
            0.006,
            n=8,
            metal=0.52,
        )
        f.stroke(
            "Belt buckle",
            GILT,
            [
                (-0.053, 1.748 + side * 0.028, 0.182 - side * 0.004),
                (0.053, 1.748 + side * 0.028, 0.182 - side * 0.004),
            ],
            0.006,
            n=8,
            metal=0.47,
        )

    # The right panel hangs back and opens in the wind. Preserve the displaced
    # hem through both welts, the turned edge and the lining.
    a = np.arange(88) * TAU / 88
    u, v = np.sin(a), np.cos(a)
    wind = ((1 + np.sin(a - 0.45)) / 2) ** 3
    folds = 0.019 * np.cos(8 * a + 0.4) + 0.011 * np.cos(5 * a - 0.74)

    def row_at(t):
        dx = (0.224 + 0.177 * t**0.77 + 0.031 * t**2) * u + 0.246 * t**2 * wind
        dz = (0.166 + 0.143 * t**0.83) * v - 0.148 * t**2 * wind
        dr = folds * (0.18 + 0.82 * t) + 0.012 * np.cos(6 * a - 1.4 * t) * np.sin(
            t * pi
        )
        # Cut a narrow inverted pleat below the belt and release its two lips
        # at different rates as they catch the crosswind.
        fold = np.arctan2(u, v) - 0.218 - 0.183 * t
        dr += (
            0.035 * np.exp(-(((fold - 0.108) / 0.147) ** 2))
            - 0.04 * np.exp(-((fold / 0.091) ** 2))
            + 0.013 * np.exp(-(((fold + 0.17) / 0.09) ** 2))
        ) * np.sin(t * pi * 0.67) ** 0.8
        y = 1.74 - 0.795 * t + (0.312 * wind + 0.019 * np.sin(4 * a + 0.9)) * t**2
        return np.column_stack((dx + u * dr, y, dz + v * dr))

    skirt = [row_at(t) for t in np.linspace(0, 0.93, 23)]
    f.surface("Windswept ivory coat", f.material(IVORY), skirt, reverse=True)
    hem = [row_at(t) for t in [0.93, 0.94, 0.99, 1]]
    f.surface("Coat gilt facing", f.material(GILT, 0.3), hem, reverse=True)
    for k, c in [(0, EDGE), (-1, "a77b41")]:
        line(f, "Coat hem braid", hem[k], c, 0.006, 0.37, True)
    lining = [
        row_at(t) * [0.973, 1, 0.973] + [0, 0.006, 0]
        for t in [1, 0.95, 0.85, 0.67, 0.43, 0.20, 0.03]
    ]
    f.surface("Coat lining", f.material("ddd4d2"), [hem[-1], *lining], reverse=True)

    # A high piping-bound collar, dark inset and front stone, without a hood.
    for j, (y0, y1, r, c) in enumerate(
        [
            (2.286, 2.314, 0.15, GILT),
            (2.31, 2.384, 0.141, IVORY),
            (2.381, 2.401, 0.146, GILT),
            (2.395, 2.417, 0.114, INK),
        ]
    ):
        f.loft(
            "High collar",
            c,
            [
                (y0, r * 0.96, r * 0.87),
                (y0 + 0.005, r, r * 0.90),
                (y1 - 0.004, r, r * 0.9),
                (y1, r * 0.96, r * 0.87),
            ],
            n=48,
            metal=0.33 if j in (0, 2) else 0,
        )
    for c, w, z in [(GILT, 0.029, 0.126), (RUBY, 0.019, 0.139)]:
        f.orb("Collar pin", c, (0, 2.347, z), (w, w * 1.19, w * 0.57), n=18, metal=0.32)

    # The mantle is open at the neck, with a triangular lapel on the lifted
    # side. Trace its two front edges separately so they follow the cloth.
    def cape(t):
        q = np.linspace(0, 1, 91)
        opening = 0.183 + 0.079 * np.sin(t * pi)
        a = opening + q * (TAU - 2 * opening)
        s, c = np.sin(a), np.cos(a)
        gust = (0.5 + 0.5 * s) ** 3
        shoulder = 1 - (1 - t) ** 5
        fall = (0.5 - 0.5 * s) ** 3
        x = (
            0.142
            + 0.249 * shoulder
            + 0.083 * t
            + 0.195 * t * t * gust
            + 0.116 * t * t * fall
        )
        z = 0.122 + 0.105 * shoulder + 0.052 * t + 0.132 * t**2 * fall
        p = 0.021 * np.cos(5 * a - 1.1 * t) * t + 0.011 * np.sin(9 * a + 0.9) * t
        y = (
            2.31
            - (0.615 - 0.054 * fall) * t**1.36
            + (0.178 * gust + 0.024 * np.sin(4 * a + 0.5)) * t * t
        )
        x = (x + p) * s + 0.101 * t**2 * gust
        z = (z + p) * c - 0.075 * t * t * gust
        z += 0.154 * t**2 * np.maximum(0, s * c) * (s > 0)
        x += np.exp(-12 * q) * (
            0.17 * t**3 + 0.05 * np.exp(-(((t - 0.80) / 0.10) ** 2))
        )
        return np.column_stack((x, y, z))

    panel = np.array([cape(t) for t in np.linspace(0, 1, 33)])
    # A wind pocket opens the right corner into a turned-back lapel. The
    # lining, welt and outer face are cut together to keep the opening closed.
    t, u = np.mgrid[0:1:33j, 0:1:91j]
    lift = t**3 * np.exp(-(((u - 0.07) / 0.09) ** 2))
    panel[:, :, 1] += 0.115 * lift
    panel[:, :, 2] += 0.054 * lift
    panel[:, :, 0] += 0.086 * lift
    panel[:, :, 2] -= 0.032 * np.cos(7 * u * TAU + t) * t**1.5
    mat = f.model.material("Mantle ivory", "f9f3ee", roughness=0.51, double=True)
    f.surface("Wind lifted cape", mat, panel, reverse=True, closed=False)
    norm = unit(np.cross(np.gradient(panel, axis=0), np.gradient(panel, axis=1)))
    lining = panel - norm * 0.012
    f.surface("Mantle pearl lining", f.material("dfd2cc"), lining, closed=False)
    for edge, inner in [
        (panel[:, 0], lining[:, 0]),
        (panel[:, -1], lining[:, -1]),
        (panel[-1], lining[-1]),
        (panel[0], lining[0]),
    ]:
        f.surface(
            "Turned mantle edge", f.material(GILT, 0.32), [edge, inner], closed=False
        )
    for section in [panel[:, 0], panel[:, -1], panel[-1]]:
        line(f, "Mantle gold binding", section, GILT, 0.017, 0.39)
    for section in [panel[:, 1], panel[:, -2], panel[-2]]:
        line(f, "Mantle fine braid", section, EDGE, 0.005, 0.36)
    for idx in [21, 69]:
        # A tapered tab follows the apex of the shoulder instead of floating
        # horizontally over its curved surface.
        tab = panel[:29, idx].copy()
        tab[:, 0] += 0.006 * np.sign(tab[:, 0])
        tab[:, 1] += 0.004
        line(f, "Shoulder galloon", tab, GILT, 0.018, 0.35)
        for k in [7, -1]:
            f.orb(
                "Cape pins",
                RUBY,
                tab[k] + [0.01 * np.sign(tab[k, 0]), 0.007, 0],
                (0.013, 0.017, 0.013),
                n=12,
                rows=7,
                metal=0.23,
            )


def sleeve_and_boot(f, side):
    idx = 0 if side < 0 else 1
    elbow, wrist = map(np.array, f.pose[2 + idx])
    shoulder = np.array([side * 0.227, 2.105, 0])
    # Flared sleeve and a recessed lining with a real opening for the wrist.
    a = np.arange(32) * TAU / 32
    direction = unit(wrist - elbow)
    across = unit(np.cross(direction, [0, 0, 1]))
    axis = np.cross(direction, across)

    def ring(t, r):
        origin = (
            elbow + (wrist - elbow) * t if t >= 0 else elbow + (elbow - shoulder) * t
        )
        wave = 1 + 0.042 * np.sin(5 * a + 1.1 * t) + 0.021 * np.cos(8 * a - t)
        return origin + r * wave[:, None] * (
            across * np.cos(a)[:, None] + axis * np.sin(a)[:, None]
        )

    garment = [
        ring(t, w)
        for t, w in [
            (-1, 0.11),
            (-0.75, 0.117),
            (-0.45, 0.114),
            (-0.15, 0.097),
            (0, 0.099),
            (0.18, 0.094),
            (0.40, 0.096),
            (0.526, 0.105),
        ]
    ]
    f.surface("Bell sleeves", f.material(IVORY), garment)
    for lo, hi, w1, w2, c in [
        (0.526, 0.616, 0.105, 0.108, GILT),
        (0.616, 0.71, 0.108, 0.113, IVORY),
        (0.71, 0.943, 0.113, 0.125, GILT),
    ]:
        f.surface(
            "Brass cuff bands",
            f.material(c, 0.36 if c == GILT else 0),
            [ring(lo, w1), ring(hi, w2)],
        )
    for t, w in [(0.526, 0.105), (0.616, 0.108), (0.71, 0.113), (0.943, 0.125)]:
        line(f, "Cuff braid", ring(t, w), "d7b978", 0.004, 0.36, True)
    f.surface(
        "Turned cuff",
        f.material("af8861"),
        [
            ring(0.943, 0.125),
            ring(0.943, 0.11),
            ring(0.872, 0.102),
            ring(0.62, 0.073),
            ring(0.58, 0.036),
        ],
    )
    # Build up the welt and raised rear seam on each riding boot.
    knee, ankle = map(np.array, f.pose[idx])
    shin = knee - ankle
    boot = [
        (-0.078, 0.061),
        (0.001, 0.066),
        (0.048, 0.065),
        (0.137, 0.058),
        (0.32, 0.078),
        (0.45, 0.088),
        (0.52, 0.095),
    ]
    for start, end, c in [
        (boot[0], boot[-1], "704b38"),
        ((0.4, 0.09), (0.52, 0.097), "64432e"),
        ((0.03, 0.071), (0.079, 0.068), "57382b"),
    ]:
        pairs = boot if c == "704b38" else [start, end]
        f.stroke(
            "Riding boot leather",
            c,
            [ankle + t * shin for t, w in pairs],
            [w for t, w in pairs],
            n=26,
        )
    for t, w in [(0.408, 0.092), (0.473, 0.094), (0.526, 0.098)]:
        f.stroke(
            "Boot welts",
            "50342b",
            [ankle + (t - 0.014) * shin, ankle + t * shin],
            [w, w + 0.001],
            n=24,
        )
    f.orb(
        "Ankle rivets",
        GILT,
        ankle + [side * 0.067, 0.032, 0.005],
        (0.008, 0.012, 0.012),
        metal=0.45,
        n=10,
        rows=6,
    )


def portrait_details(f):
    for s in (-1, 1):
        f.lock(
            "Long elven ears",
            "ffe2d2",
            [
                (s * 0.244, 2.665, 0.001),
                (s * 0.328, 2.683, -0.005),
                (s * 0.412, 2.735, -0.026),
                (s * 0.535, 2.797, -0.057),
            ],
            [0.064, 0.066, 0.039, 0.001],
            None,
            0.51,
        )
        # A gold rivet and jump ring unite the ruby drop and ear lobe.
        p = np.array([s * 0.34, 2.637, 0.018])
        f.orb("Ruby earrings", GILT, p, (0.015, 0.018, 0.012), n=14, rows=8, metal=0.52)
        f.loop(
            "Ruby earrings",
            GILT,
            p + [0, -0.017, 0],
            (0.009, 0, 0),
            (0, 0.015, 0),
            0.003,
            n=15,
            metal=0.45,
        )
        f.stroke(
            "Ruby earrings",
            RUBY,
            [
                p + [0.0, -0.027, 0],
                p + [0.008, -0.049, 0.004],
                p + [0.026, -0.104, 0.01],
                p + [0.031, -0.128, 0.011],
                p + [0.032, -0.133, 0.011],
            ],
            [0.006, 0.016, 0.021, 0.014, 0.001],
            n=15,
            metal=0.2,
        )


def staff(f):
    # The straight haft follows the curled left hand. Its ruby head is open at
    # the top and cradled by three spokes and an offset bronze crescent.
    grip = np.array([-0.428, 1.359, -0.205])
    direction = np.array([1, 0.699, -0.285])

    def at(dx):
        return grip + dx * direction

    center = at(-0.882)
    f.stroke(
        "Staff lacquer",
        "8f3542",
        [at(-0.711), grip, at(1.309)],
        0.024,
        n=18,
        metal=0.19,
    )
    for t in [-0.692, -0.625, 1.19, 1.294]:
        f.stroke(
            "Staff ferrules",
            GILT,
            [at(t - 0.011), at(t), at(t + 0.015)],
            [0.034, 0.039, 0.035],
            n=20,
            metal=0.48,
        )
    for t, h in [(-0.695, 0.067), (1.196, 0.10)]:
        f.stroke(
            "Staff ferrules",
            "cda05e",
            [at(t), at(t + h)],
            [0.031, 0.033],
            n=18,
            metal=0.45,
        )
    f.orb(
        "Staff finial",
        GILT,
        at(1.311),
        (0.037, 0.035, 0.037),
        n=18,
        rows=10,
        metal=0.48,
    )

    def arc(a, r):
        return center + np.array([r * cos(a), r * sin(a), -r * 0.11 * cos(a)])

    a = np.linspace(1.39, -3.28, 32)
    p = [arc(t, 0.24 + 0.018 * sin(2 * t)) for t in a]
    width = 0.009 + 0.045 * np.sin(np.linspace(0, pi, len(a))) ** 0.74
    width += 0.022 * np.exp(-(((a - 1.03) / 0.39) ** 2))
    f.stroke(
        "Staff bronze crescent", GILT, p, width, width * 0.75, n=16, steps=2, metal=0.46
    )
    for t in [-2.84, -1.01, 0.61]:
        f.stroke(
            "Staff spokes",
            BRONZE,
            [arc(t, 0.117), arc(t, 0.249)],
            [0.013, 0.019],
            n=10,
            metal=0.34,
        )
    f.loop(
        "Staff ruby setting",
        BRONZE,
        center,
        (0.129, 0, -0.015),
        (0, 0.129, 0),
        0.017,
        n=42,
        metal=0.48,
    )
    f.orb("Staff ruby", RUBY, center, (0.114, 0.114, 0.098), n=30, rows=19, metal=0.28)
    for i in range(9):
        t = -0.65 + 0.126 * i
        p = arc(t, 0.242)
        f.stroke(
            "Staff grip detail",
            "703336",
            [
                p - 0.013 * np.array([-sin(t), cos(t), 0]),
                p + 0.013 * np.array([-sin(t), cos(t), 0]),
            ],
            0.056,
            n=12,
        )
    f.stroke(
        "Staff tie",
        "742636",
        [
            arc(-0.21, 0.239),
            arc(0.22, 0.255),
            center + [0.332, 0.134, 0.005],
            center + [0.495, 0.251, 0.003],
            center + [0.582, 0.279, 0.009],
            center + [0.643, 0.237, 0.018],
        ],
        [0.012, 0.019, 0.014, 0.015, 0.014, 0.001],
        0.006,
        n=9,
        steps=4,
    )


def frieren(f):
    portrait_details(f)
    for side in (-1, 1):
        sleeve_and_boot(f, side)
    gown(f)
    staff(f)
    valise(f)
    roadside(f)


def valise(f):
    # A narrow case with a deep lid. The broad faces turn away from the camera.
    xaxis = np.array([0.55, 0, -0.835])
    zaxis = np.array([0.835, 0, 0.55])

    def point(x, y, z):
        return np.array([-0.575, y, 0.006]) + x * xaxis + z * zaxis

    h0, h1 = 0.074, 0.897

    def rim(z, r=1):
        pts = []
        for j in range(4):
            a = (j + 0.5) * pi / 2
            cx = 0.354 * np.sign(cos(a))
            cy = 0.379 * np.sign(sin(a))
            for t in np.linspace(j * pi / 2, (j + 1) * pi / 2, 5):
                pts.append(
                    point(
                        r * (cx + 0.032 * cos(t)),
                        (h0 + h1) / 2 + r * (cy + 0.032 * sin(t)),
                        z,
                    )
                )
        return np.array(pts)

    for z0, z1, c in [(-0.13, -0.06, "875e44"), (-0.061, 0.127, "946b4d")]:
        f.surface(
            "Travel trunk",
            f.material(c),
            [
                rim(z0, 0.005),
                rim(z0, 0.931),
                rim(z0 + 0.011),
                rim(z1 - 0.012),
                rim(z1, 0.94),
                rim(z1, 0.008),
            ],
        )
    for z in [-0.122, -0.061, 0.118]:
        line(f, "Suitcase bands", rim(z, 0.995), "d7b694", 0.009, 0.29, True)
    # Luggage has two differently sized shells. The narrow latch spans the
    # join on the edge visible in the product's three-quarter view.
    for side in (-1, 1):
        for h in (0.188, 0.772):

            def place(y, z, lift=0.0, side=side, h=h):
                return point(side * (0.386 + lift), h + y, z - 0.06)

            plate = [
                place(-0.037, -0.042),
                place(0.037, -0.042),
                place(0.037, 0.065),
                place(-0.037, 0.065),
            ]
            f.panel("Suitcase bands", BRONZE, plate, 0.007, 0.5)
            line(
                f,
                "Suitcase bands",
                [place(-0.034, 0, 0.01), place(0.034, 0, 0.01)],
                EDGE,
                0.010,
                0.58,
            )
            for y in (-0.020, 0.020):
                f.orb(
                    "Suitcase bands",
                    GILT,
                    place(y, 0.045, 0.005),
                    (0.007, 0.007, 0.007),
                    n=9,
                    rows=5,
                    metal=0.41,
                )
    for side in [-1, 1]:
        for z in [-0.127, 0.126]:
            for s in [-1, 1]:
                xx = side * 0.375
                yy = (h0 + h1) / 2 + s * 0.404
                p = point(xx, yy, z)
                f.panel(
                    "Suitcase bands",
                    "d3b792",
                    [
                        p,
                        p - side * 0.069 * xaxis,
                        p - side * 0.045 * xaxis - [0, 0.038 * s, 0],
                        p - [0, 0.072 * s, 0],
                    ],
                    0.006,
                    0.45,
                )
                f.orb(
                    "Suitcase bands",
                    BRONZE,
                    p - side * 0.021 * xaxis - [0, 0.021 * s, 0],
                    (0.006, 0.006, 0.006),
                    n=9,
                    rows=5,
                    metal=0.5,
                )
        x = side * 0.145
        f.stroke(
            "Travel trunk handle",
            "b38c68",
            [point(x - 0.026, 0.897, -0.016), point(x + 0.026, 0.897, -0.016)],
            0.021,
            0.01,
            n=12,
            metal=0.5,
        )
        f.stroke(
            "Suitcase bands",
            "714934",
            [
                point(side * 0.274, 0.886, -0.118),
                point(side * 0.274, 0.894, -0.06),
                point(side * 0.274, 0.893, 0.061),
            ],
            0.021,
            0.009,
            n=9,
            ref=xaxis,
        )
        f.orb(
            "Suitcase bands",
            GILT,
            point(side * 0.274, 0.907, -0.06),
            (0.021, 0.009, 0.019),
            n=12,
            rows=6,
            metal=0.51,
        )
    grip = [
        point(x, y, -0.018)
        for x, y in [
            (-0.148, 0.902),
            (-0.121, 0.947),
            (-0.060, 0.957),
            (0.061, 0.957),
            (0.121, 0.947),
            (0.148, 0.902),
        ]
    ]
    f.stroke("Travel trunk handle", "4d342c", grip, 0.018, 0.021, n=13, ref=zaxis)
    line(f, "Travel trunk handle", np.array(grip) + 0.016 * zaxis, "aa7850", 0.003)


def roadside(f):
    # Convex cells form the cracked flagstones. Their edge bevels meet over a
    # darker substrate. Fixed seeds preserve the position of every contact.
    rng = np.random.default_rng(14)
    border = Polygon(
        [
            (-1.17, -0.75),
            (0.21, -0.81),
            (1.04, -0.49),
            (1.39, -0.11),
            (1.39, 0.17),
            (0.92, 0.44),
            (0.42, 0.64),
            (-0.59, 0.714),
            (-1.17, 0.53),
        ]
    )
    pts = MultiPoint(
        np.array(
            [
                [x, z]
                for x in np.linspace(-1.11, 1.34, 8)
                for z in np.linspace(-0.71, 0.68, 5)
            ]
        )
        + rng.uniform(-0.11, 0.11, (40, 2))
    )

    # One shared pigment field for the sandstone. Sample it in world space
    # across broken corners to keep the strata continuous between side faces.
    stone_path = f.temp / "limestone.png"
    grain = np.random.default_rng(114)
    pigment = np.full((512, 512), 219.0)
    for size, contrast in [(7, 13), (31, 8), (88, 5), (256, 4), (512, 3)]:
        grains = Image.fromarray(
            grain.normal(0, contrast, (size, size)).astype("float32")
        )
        pigment += np.asarray(grains.resize((512, 512), Image.Resampling.BICUBIC))
    Image.fromarray(np.clip(pigment, 0, 255).astype("uint8")).convert("RGB").save(
        stone_path
    )

    def block(boundary, lo, hi, c, cut=0.024, name="Weathered stones"):
        xy = np.array(orient(boundary, sign=-1).exterior.coords[:-1])
        chipped = hi > 0.10
        if chipped:
            # Vary the fractures along each weathered edge, not just its four corners.
            next_pt = np.roll(xy, -1, axis=0)
            shoulder = 0.46 * xy + 0.54 * next_pt + rng.uniform(-0.011, 0.011, xy.shape)
            xy = np.stack([xy, shoulder], axis=1).reshape(-1, 2)
        middle = xy.mean(axis=0)
        wear = rng.uniform(0.71, 1.28, len(xy)) if chipped else np.ones(len(xy))
        crack = rng.uniform(-0.023, 0.023, len(xy)) if chipped else np.zeros(len(xy))

        def layer(k, y):
            cutback = 1 - (1 - k) * wear if k > 0.5 else k
            x, z = (middle + (xy - middle) * np.asarray(cutback).reshape(-1, 1)).T
            return np.column_stack((x, y + crack if k > 0.5 else np.full_like(z, y), z))

        grid = [layer(0.004, lo), layer(0.91, lo), layer(0.988, lo + cut)]
        if chipped:
            for k in (0.27, 0.51, 0.74):
                rim = layer(0.993, lo + k * (hi - lo))
                rim += rng.uniform(-0.014, 0.014, rim.shape)
                grid.append(rim)
        grid.extend([layer(0.988, hi - cut), layer(0.935, hi), layer(0.004, hi)])
        x, y, z = np.moveaxis(np.asarray(grid), 2, 0)
        uv = np.stack((0.46 + x * 0.29 + z * 0.106, 0.20 + y * 0.63 - z * 0.25), -1)
        mat = f.model.material(
            "Ochre stone " + c, c, roughness=0.85, texture=stone_path
        )
        f.surface(name, mat, grid, uv=uv)

    block(border, 0, 0.041, "7d573c", 0.008)
    for cell in voronoi_polygons(pts).geoms:
        poly = cell.intersection(border)
        if poly.area < 0.002:
            continue
        color = rng.choice(["bc9061", "c89b66", "c69659", "d3a670"])
        block(poly, 0.021, 0.081 + float(rng.uniform(-0.001, 0.001)), str(color), 0.009)
    # Three uneven courses behind the case, with a single broken capstone.
    for j, seams in enumerate(
        [
            [-1.116, -0.66, -0.24, 0.29],
            [-1.165, -0.83, -0.42, 0.198],
            [-1.143, -0.64, -0.13],
            [-1.111, -0.59],
        ]
    ):
        for x0, x1 in itertools.pairwise(seams):
            z = -0.608 + 0.014 * rng.normal()
            corners = [
                (x0 + 0.011, z - 0.139),
                (x1 - 0.043, z - 0.137),
                (x1 - 0.004, z - 0.085),
                (x1 - 0.008, z + 0.119),
                (x1 - 0.055, z + 0.154),
                (x0 + 0.045, z + 0.137),
                (x0 + 0.006, z + 0.082),
            ]
            poly = Polygon(
                np.array(corners) + rng.uniform(-0.009, 0.009, (len(corners), 2))
            )
            color = str(rng.choice(["a57646", "ae7d48", "b58a58", "b98448"]))
            block(poly, 0.068 + j * 0.282, 0.358 + 0.282 * j, color, 0.031)
    # Individual blades emerge in fans from cracks, not from the feet.
    for x, z, h in [
        (0.58, -0.37, 0.224),
        (1.047, -0.072, 0.116),
        (0.624, 0.437, 0.058),
        (-0.725, 0.525, 0.049),
    ]:
        for j in range(13):
            a = j * 2.4
            radius = 0.014 + j * 0.007
            side = np.array([sin(a), 0, cos(a)])
            root = np.array([x, 0.069, z]) + radius * side
            height = h * (0.68 + rng.random() * 0.53)
            arc = np.array(
                [
                    root + height * (t * np.array([0, 1, 0]) + t**2 * side * 0.53)
                    for t in [0, 0.37, 0.74, 1]
                ]
            )
            f.stroke(
                "Roadside grass",
                ["75884c", "526735", "8e994c"][j % 3],
                arc,
                [0.007, 0.013, 0.009, 0.0005],
                [0.003, 0.004, 0.003, 0.0003],
                ref=(cos(a), 0, -sin(a)),
                n=6,
                steps=2,
            )
