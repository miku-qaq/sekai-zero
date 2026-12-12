"""Sakura Miku's asymmetric Hanami skirt, organza scarf and cherry handbag."""

from math import pi

import numpy as np
from build_figures_anatomy import hand, leg
from build_figures_shapes import smooth, unit

IVORY = "fff4f8"
GILT = "c69959"


def pipe(f, name, c, ring, r=0.003):
    f.stroke(name, c, np.vstack([ring, ring[0]]), r, n=6, steps=1)


def pumps(f, side, knee, ankle):
    pitch = 0.98 if side < 0 else 0
    yaw = 0.76 if side > 0 else 0.39
    across = np.array([np.cos(yaw), 0, -np.sin(yaw)])
    toe = np.array([np.sin(yaw), 0, np.cos(yaw)])
    up = toe * np.sin(pitch) + [0, np.cos(pitch), 0]
    along = toe * np.cos(pitch) - [0, np.sin(pitch), 0]

    def at(x, y, z):
        return ankle + x * across + y * up + z * along

    a = np.linspace(0, 2 * pi, 44, endpoint=False)

    def ring(y, w, d, z, rise=0):
        return np.array(
            [
                at(
                    w * np.sin(t) * (1 + 0.15 * np.cos(t) - 0.10 * np.cos(3 * t)),
                    y + rise * (1 - np.cos(t)) / 2,
                    z + d * np.cos(t),
                )
                for t in a
            ]
        )

    soles = [
        ring(y, w, l, 0.083, h)
        for y, w, l, h in [
            (-0.138, 0.002, 0.002, 0.02),
            (-0.14, 0.077, 0.167, 0.019),
            (-0.135, 0.082, 0.17, 0.02),
            (-0.122, 0.082, 0.17, 0.023),
            (-0.118, 0.079, 0.167, 0.024),
        ]
    ]
    f.surface("Plum leather soles", f.material("695365"), soles)
    heel = [
        ring(y, w, d, -0.034)
        for y, w, d in [
            (-0.142, 0.001, 0.001),
            (-0.142, 0.054, 0.047),
            (-0.139, 0.057, 0.05),
            (-0.091, 0.061, 0.052),
        ]
    ]
    f.surface("Stacked low heels", f.material("796677"), heel)
    upper = [
        soles[-1],
        ring(-0.105, 0.08, 0.164, 0.082, 0.026),
        ring(-0.083, 0.079, 0.154, 0.075, 0.035),
        ring(-0.069, 0.074, 0.135, 0.061, 0.038),
        ring(-0.058, 0.067, 0.101, 0.036, 0.035),
        ring(-0.047, 0.059, 0.079, 0.016, 0.032),
    ]
    f.surface("Ivory loafers", f.material("fff8fc", 0.12), upper)
    pipe(f, "Opening piping", "ecd9eb", upper[-1])
    strap = [
        at(0.078 * np.cos(t), -0.068 + 0.055 * np.sin(t), 0.101 - 0.018 * np.sin(t))
        for t in np.linspace(0, pi, 23)
    ]
    f.stroke("Gilt horsebit", GILT, strap, 0.011, n=8, steps=1, metal=0.73)
    for point in (strap[1], strap[-2]):
        f.orb(
            "Horsebit anchors",
            GILT,
            point,
            (0.012, 0.012, 0.012),
            n=10,
            rows=6,
            metal=0.67,
        )
    axis = unit(knee - ankle)
    ax = unit(np.cross(axis, [0, 0, 1]))
    front = np.cross(ax, axis)

    def sock(h, r):
        return (
            ankle
            + h * axis
            + [0, 0, -0.014 * h / 0.169]
            + r * (np.outer(np.sin(a), ax) + np.outer(np.cos(a), front))
        )

    rings = [
        ring(-0.08, 0.064, 0.102, 0.034),
        ring(-0.044, 0.059, 0.078, 0.015),
        ring(-0.018, 0.056, 0.065, 0.008),
    ] + [
        sock(h, r)
        for h, r in [
            (0, 0.055),
            (0.065, 0.05),
            (0.127, 0.053),
            (0.163, 0.063),
            (0.177, 0.065),
            (0.18, 0.053),
        ]
    ]
    f.surface("Rose ankle socks", f.material("f9b3d0"), rings)
    for i in range(7):
        u = np.linspace(-1, 1, 11)
        a0 = i * 2 * pi / 7
        rows = []
        for t in np.linspace(0, 1, 9):
            b = a0 + (0.45 - 0.21 * t * t) * u
            h = 0.144 + t * (0.084 - 0.02 * u**2 - 0.015 * np.exp(-((u / 0.19) ** 2)))
            rows.append(
                ankle
                + [0, 0, -0.014]
                + np.outer(h, axis)
                + (0.058 + 0.045 * t * t)
                * (np.outer(np.sin(b), ax) + np.outer(np.cos(b), front))
            )
        f.surface(
            "Petal sock cuffs",
            f.model.material("Rose organdy", "ffcadd", 0.05, 0.46, double=True),
            rows,
            closed=False,
        )


def sleeves(f, s, elbow, wrist):
    shoulder = np.array([s * 0.228, 2.213, 0.0])
    axis = unit(wrist - elbow)
    controls = [
        shoulder - [s * 0.099, 0, 0],
        shoulder,
        shoulder * 0.62 + elbow * 0.38,
        shoulder * 0.27 + elbow * 0.73,
        elbow * 0.90 + shoulder * 0.05 + wrist * 0.05,
        elbow * 0.8 + wrist * 0.2,
        elbow * 0.45 + wrist * 0.55,
        wrist - axis * 0.155,
        wrist - axis * 0.112,
        wrist - axis * 0.087,
    ]
    widths = smooth(
        [0.066, 0.101, 0.105, 0.104, 0.097, 0.111, 0.115, 0.127, 0.102, 0.071], 5
    )
    path = smooth(controls, 5)
    tangent = unit(np.gradient(path, axis=0))
    normal = unit(np.cross(tangent, [0, 0, 1]))
    depth = np.cross(tangent, normal)
    a = np.linspace(0, 2 * pi, 40, endpoint=False)
    rows = []
    for i, (c, w) in enumerate(zip(path, widths)):
        t = i / 5
        r = (
            w
            + 0.008 * np.sin(5 * a + 0.83 * t)
            + 0.004 * np.cos(8 * a - 1.05 * t)
            + 0.010 * np.sin(5 * t + 3 * np.sin(a)) * np.exp(-(((t - 4) / 1.4) ** 2))
        )
        rows.append(
            c + np.outer(r * np.cos(a), normal[i]) + np.outer(r * np.sin(a), depth[i])
        )
    f.surface("Gathered poet sleeves", f.material(IVORY), rows)
    outline = np.outer(np.cos(a), normal[-1]) + np.outer(np.sin(a), depth[-1])
    cuff = [
        wrist + axis * h + outline * r
        for h, r in [
            (-0.124, 0.076),
            (-0.113, 0.082),
            (-0.064, 0.088),
            (-0.013, 0.103),
            (-0.006, 0.099),
            (-0.024, 0.079),
            (-0.090, 0.049),
        ]
    ]
    f.surface(
        "Turned tulip cuffs",
        f.model.material("Tulip lining", "fbe5f0", 0.04, 0.46, double=True),
        cuff,
    )
    pipe(f, "Cuff piping", "e8bcd1", cuff[3])
    for row in cuff[1:3]:
        f.orb(
            "Pearl buttons",
            "fffafd",
            row[np.argmax(row[:, 2])],
            (0.008, 0.008, 0.008),
            n=8,
            rows=6,
            metal=0.21,
        )
    f.stroke("Wrists", "ffe2d2", [wrist - axis * 0.14, wrist], [0.045, 0.036], n=16)


def stance(f):
    for i, s in enumerate((-1, 1)):
        knee, ankle = map(np.array, f.pose[i])
        leg(f, np.array([s * 0.115, 1.61, 0]), knee, ankle, s, "ffe2d2", 0)
        pumps(f, s, knee, ankle)
        elbow, wrist = map(np.array, f.pose[i + 2])
        sleeves(f, s, elbow, wrist)
        hand(f, s, elbow, wrist)


def skirt(f):
    # A fitted yoke fans out above open knife pleats. The long petal section
    # wraps from behind the left hip and stops diagonally over the front folds.
    count = 19
    spacing = np.array([0, 0.28, 0.63, 0.88, 0.91, 0.88, 0.78, 0.80, 0.84, 0.92])
    base = (np.arange(count)[:, None] + spacing).ravel() * 2 * pi / count
    fold = np.tile(
        [-0.5, -0.14, 0.42, 0.92, 0.77, 0.20, -0.45, -0.88, -0.86, -0.66], count
    )

    def coords(a, t, ridge):
        r = 0.216 + 0.228 * t + 0.016 * np.sin(t * pi) + ridge
        return np.stack(
            (
                r * np.sin(a) - 0.031 * t * t,
                1.785
                - 0.48 * t
                + 0.035 * t**2 * np.sin(a * 3 + 0.64)
                + 0.013 * ridge * 20,
                (0.162 + 0.152 * t + ridge) * np.cos(a),
            ),
            axis=-1,
        )

    rows = [
        coords(
            base + 0.11 * t + 0.043 * np.sin(base) * t, t, fold * (0.006 + 0.021 * t)
        )
        for t in np.linspace(0, 1, 21)
    ]
    f.surface(
        "Pressed rose pleats",
        f.model.material("Cherry satin", "f69cbd", 0.12, 0.43, double=True),
        rows,
        reverse=True,
    )
    f.surface(
        "Skirt turn-under",
        f.material("fbcadc"),
        [rows[-1], rows[-1] * [0.97, 1, 0.97] + [0, 0.004, 0]],
        reverse=True,
    )
    a = np.linspace(-pi, pi, 129)[:-1]
    length = (
        0.32
        + 0.60 * np.exp(-(((a + 1.02) / 0.99) ** 2))
        + 0.14 * np.exp(-(((a + 2.3) / 0.59) ** 2))
    )
    rows = []
    for q in np.linspace(0, 1, 25):
        t = length * q
        p = coords(a, t, 0.014 + 0.026 * t)
        p[:, 1] -= 0.012 * q * np.sin(4 * a + 0.23)
        rows.append(p)
    f.surface(
        "Petal wrap overskirt",
        f.model.material("Petal wool", "f6aec8", 0.03, 0.55, double=True),
        rows,
        reverse=True,
    )
    pipe(f, "Petal hem", "ffcfdd", rows[-1], 0.004)
    # The appliqué is cut as a split cherry petal, following the curvature
    # of the wrap at the point where the pleats emerge.
    u = np.linspace(-1, 1, 23)
    patch = []
    for t in np.linspace(0.006, 1, 22):
        b = -0.09 - 0.55 * t + 0.15 * u * np.sin(t * pi * 0.72)
        h = (
            0.357
            + 0.317 * t
            + 0.138 * u * np.sin(t * pi * 0.75)
            - 0.089 * t**5 * np.exp(-((u / 0.18) ** 2))
        )
        patch.append(coords(b, h, 0.024 + 0.031 * h))
    f.surface(
        "Split cherry petal",
        f.model.material("Sakura blush", "ffc7d6", 0.09, 0.39, double=True),
        patch,
        closed=False,
    )
    f.stroke("Sakura petal welt", "ffdfeb", patch[-1], 0.003, n=6, steps=1)
    f.loft(
        "Rose waistband",
        "ef9dbc",
        [
            (1.762, 0.244, 0.187),
            (1.79, 0.234, 0.181),
            (1.842, 0.212, 0.16),
            (1.851, 0.202, 0.156),
        ],
        n=64,
    )


def cherry(f, p, r):
    group = "Grip detail · cherry " if p[1] < 2 else "Cherry charms"
    azimuth = np.arange(28) * (2 * pi / 28)
    elevation = np.linspace(-pi / 2 + 0.002, pi / 2 - 0.002, 19)
    enamel = f.model.material("Burgundy cherry enamel", "9d1643", 0.18, 0.23)
    for side in (-1, 1):
        # One pendant swings further from the bow while the other hangs lower.
        center = p + [
            side * 0.044,
            (-0.086 if side > 0 else -0.119),
            0.017 + 0.007 * side,
        ]
        rings = []
        for t in elevation:
            breadth = np.cos(t)
            # A shallow stem well and a twin-lobed shoulder give the bead the
            # silhouette of a cherry when viewed from the side or above.
            swell = 1 + 0.11 * np.sin(t) + 0.04 * np.cos(2 * azimuth - side * 0.3)
            y = r * (0.95 * np.sin(t) - 0.21 * np.maximum(0, np.sin(t)) ** 11)
            rings.append(
                center
                + np.column_stack(
                    (
                        r * swell * breadth * np.sin(azimuth),
                        np.full_like(azimuth, y),
                        r * breadth * np.cos(azimuth),
                    )
                )
            )
        f.surface(group, enamel, rings)
        tip = center + [0, r * 0.75, 0]
        f.stroke(
            group,
            GILT,
            [
                p,
                p + [side * 0.011, -0.022, 0.012],
                tip + [-side * 0.003, 0.022, -0.002],
                tip,
            ],
            0.0038,
            n=8,
            metal=0.66,
        )
        # Each folded metal bow has two open sides, a polished ridge, and
        # a tapered return at the knot. Hands and hair use the same shape.
        surface = []
        for t in np.linspace(0, 1, 29):
            arch = np.sin(pi * t)
            span = 0.003 + 0.009 * arch
            along = np.array(
                [
                    side * (0.005 + 0.057 * arch),
                    0.006 + 0.037 * arch + 0.014 * np.sin(2 * pi * t),
                    0.018 * arch - 0.006 * np.sin(2 * pi * t),
                ]
            )
            surface.append(
                [
                    p + along + [0, span * u * 0.42, span * u + 0.002 * (1 - u**2)]
                    for u in (-1, -0.5, 0, 0.5, 1)
                ]
            )
        f.surface(
            group,
            f.model.material("Gilt folded charm", "d4a968", 0.67, 0.30, double=True),
            surface,
            closed=False,
        )
    f.orb(group, GILT, p, (0.012, 0.012, 0.010), n=12, rows=7, metal=0.65)


def purse(f):
    # The two gussets expand below a folded flap, with a single loop running
    # through the curled hand. Keep each piece in the same grip frame.
    wrist = np.asarray(f.pose[2][1])
    p = wrist + [-0.026, -0.314, -0.044]
    a = np.linspace(0, 2 * pi, 64, endpoint=False)

    def ring(y, w, d):
        return p + np.stack(
            (
                w * np.sign(np.sin(a)) * abs(np.sin(a)) ** 0.32,
                0 * a + y,
                d * np.sign(np.cos(a)) * abs(np.cos(a)) ** 0.32,
            ),
            axis=-1,
        )

    rows = [
        ring(y, w, d)
        for y, w, d in [
            (-0.117, 0.003, 0.002),
            (-0.117, 0.158, 0.066),
            (-0.11, 0.168, 0.079),
            (-0.089, 0.172, 0.080),
            (0.078, 0.156, 0.064),
            (0.112, 0.149, 0.056),
            (0.121, 0.142, 0.046),
            (0.121, 0.004, 0.002),
        ]
    ]
    f.surface("Grip detail · calfskin handbag", f.material("fff5fb", 0.09), rows)
    pipe(f, "Grip detail · bag piping", "d9bdd3", rows[2])
    u = np.linspace(-1, 1, 31)
    flap = [
        p
        + np.stack(
            (
                u * (0.15 + 0.008 * q),
                0.092 - q * (0.077 + 0.041 * (1 - u * u)),
                0.063 + q * 0.019 + 0.008 * (1 - u**6),
            ),
            axis=-1,
        )
        for q in np.linspace(0, 1, 8)
    ]
    f.surface(
        "Grip detail · satchel flap",
        f.model.material("Handbag napa", "f8e7ee", 0.05, 0.42, double=True),
        flap,
        reverse=True,
        closed=False,
    )
    f.stroke("Grip detail · handbag welt", "e0c6d4", flap[-1], 0.003, n=6, steps=1)
    path = [
        p + [0.092 * np.cos(t), 0.128 + 0.092 * np.sin(t), 0.010]
        for t in np.linspace(0, pi, 31)
    ]
    f.stroke("Grip detail · handbag arch", "e9d6e1", path, 0.012, 0.015, n=10, steps=1)
    for s in (-1, 1):
        f.loop(
            "Grip detail · D rings",
            GILT,
            p + [s * 0.092, 0.119, 0.012],
            (0.014, 0, 0),
            (0, 0.023, 0),
            0.0048,
            metal=0.65,
            n=18,
        )
    cherry(f, p + [-0.03, 0.066, 0.10], 0.024)


def blouse(f):
    a = np.arange(80) * pi / 40
    profile = smooth(
        [
            (1.80, 0.18, 0.138),
            (1.831, 0.221, 0.163),
            (1.850, 0.241, 0.179),
            (1.887, 0.233, 0.168),
            (1.97, 0.217, 0.154),
            (2.098, 0.256, 0.186),
            (2.187, 0.258, 0.153),
            (2.248, 0.216, 0.125),
            (2.298, 0.145, 0.106),
            (2.337, 0.09, 0.080),
        ],
        5,
    )
    rows = []
    for y, w, d in profile:
        t = (y - 1.8) / 0.537
        crease = (0.007 * np.sin(8 * a + 3 * t) + 0.006 * np.sin(13 * a - 4 * t)) * (
            1 - t
        ) ** 2 + 0.006 * np.cos(30 * t + 5 * np.sin(a)) * np.exp(
            -(((t - 0.20) / 0.16) ** 2)
        )
        rows.append(
            np.stack(
                (
                    (w + crease) * np.sin(a),
                    y + 0.011 * np.cos(6 * a) * (1 - t) ** 3,
                    (d + crease) * np.cos(a) + 0.007 * np.sin(t * pi),
                ),
                axis=-1,
            )
        )
    rows = np.array(rows)
    f.surface("Tucked ivory blouse", f.material(IVORY), rows)
    for s in (-1, 1):
        armhole = np.array(
            [
                [s * 0.133, 2.282, 0.068],
                [s * 0.182, 2.254, 0.101],
                [s * 0.209, 2.194, 0.108],
                [s * 0.221, 2.145, 0.105],
                [s * 0.226, 2.099, 0.088],
            ]
        )
        f.stroke("Set-in shoulder seam", "edd9e1", armhole, 0.004, n=7)
    for i in (-2, -1, 1, 2):
        f.stroke(
            "Front pintucks",
            "fffaff" if abs(i) == 1 else "e9d4de",
            rows[4:-5, i] + [0, 0, 0.003],
            0.004,
            n=6,
            steps=1,
        )
    f.loft(
        "Frilled neckline",
        "fff2f6",
        [
            (2.263, 0.146, 0.111),
            (2.307, 0.124, 0.102),
            (2.36, 0.115, 0.098),
            (2.382, 0.141, 0.117),
        ],
        fold=0.067,
        waves=17,
        n=90,
    )
    u = np.linspace(-1, 1, 23)
    for s in (-1, 1):
        leaves = []
        tails = []
        for t in np.linspace(0, 1, 19):
            x = s * (0.012 + 0.194 * t + 0.015 * u**2 * t - 0.014 * t**5 * u**8)
            y = 2.258 + u * (0.036 + 0.069 * t**0.8) + 0.03 * t
            z = (
                0.232
                + 0.043 * np.sin(np.pi * t)
                + 0.014 * np.cos(5 * u) * (1 - t)
                - 0.044 * t * t
                - 0.013 * u * u
            )
            leaves.append(np.stack((x, y, z), axis=-1))
            x = s * (0.008 + 0.207 * t + u * (0.018 + 0.058 * t))
            y = (
                2.231
                - 0.190 * t
                + 0.040 * u * t
                + 0.047 * t**5 * np.exp(-((u / 0.19) ** 2))
            )
            z = 0.195 + 0.027 * np.sin(t * pi) - 0.032 * t**3 + 0.004 * u
            tails.append(np.stack((x, y, z), axis=-1))
        for grid, name, color in [
            (leaves, "Porcelain bow", "fff9fd"),
            (tails, "Petal bow tails", "ffbcd8"),
        ]:
            f.surface(
                name,
                f.model.material(name, color, 0.055, 0.41, double=True),
                grid,
                closed=False,
                reverse=s > 0,
            )
            edge = np.vstack(
                [np.array(grid)[:-1, 0], grid[-1], np.array(grid)[-2::-1, -1]]
            )
            f.stroke("Bow turned edges", color, edge, 0.004, n=6, steps=1)
        f.surface(
            "Bow lining",
            f.material("f4dce6"),
            np.asarray(leaves) - [0, 0, 0.018],
            closed=False,
            reverse=s < 0,
        )
    f.orb(
        "Wrapped bow knot",
        "f4e3eb",
        (0, 2.256, 0.229),
        (0.040, 0.045, 0.037),
        n=24,
        rows=12,
    )


def attire(f):
    blouse(f)
    skirt(f)
    purse(f)
