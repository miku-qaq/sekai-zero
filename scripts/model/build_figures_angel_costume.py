"""Pattern pieces for the POP UP PARADE edition of OMGkawaiiAngel, in Y-up space."""

from math import pi

import numpy as np
from build_figures_shapes import smooth, unit

PEARL = "beddf7"
VIOLET = "67588d"
GOLD = "ffe9cc"


def moonstone(f):
    return f.model.material(
        "Angel moonstone lamé", PEARL, 0.26, 0.27, glow=(0.022, 0.027, 0.046)
    )


def acrylic_base(f):
    """A tinted cast edge around a clear, ground-flat acrylic disc."""
    mat = f.model.material("Lilac acrylic", "d1bde9", 0.10, 0.20, double=True)
    data = f.model.materials[mat][0]
    data["alphaMode"] = "BLEND"
    data["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.38
    angle = np.arange(96) * 2 * pi / 96
    cx = (f.pose[0][1][0] + f.pose[1][1][0]) * 0.5
    rings = []
    for y, r in [
        (0.009, 0.001),
        (0.009, 0.801),
        (0.012, 0.813),
        (0.019, 0.817),
        (0.078, 0.817),
        (0.086, 0.813),
        (0.088, 0.806),
        (0.088, 0.001),
    ]:
        rings.append(
            np.stack(
                (cx + r * np.sin(angle), y + angle * 0, r * np.cos(angle)), axis=-1
            )
        )
    f.surface("Beveled display plinth", mat, rings)
    f.loop(
        "Plinth inlay",
        "c4afd9",
        (cx, 0.079, 0),
        (0.816, 0, 0),
        (0, 0, 0.816),
        0.0035,
        metal=0.32,
        n=96,
    )


# The snap at the right hip pulls a fan of diagonal creases toward one side.
# The zip and the collar use the same pattern coordinates as the blouse.
PROFILE = smooth(
    [
        (1.530, 0.350, 0.256),
        (1.569, 0.334, 0.243),
        (1.690, 0.284, 0.207),
        (1.843, 0.238, 0.180),
        (1.930, 0.243, 0.181),
        (2.083, 0.274, 0.195),
        (2.161, 0.274, 0.176),
        (2.230, 0.272, 0.147),
        (2.269, 0.254, 0.124),
        (2.315, 0.147, 0.099),
        (2.326, 0.078, 0.073),
    ],
    7,
)


def blouse_point(y, a):
    y, a = np.broadcast_arrays(y, a)
    rx, rz = (np.interp(y, PROFILE[:, 0], col) for col in PROFILE.T[1:])
    waist = (y - 1.53) / 0.796
    pull = np.maximum(0, np.cos(a - 0.48))
    fold = (
        0.005 * np.sin(8 * a - 3 * waist)
        + 0.003 * np.sin(11 * a + 7 * waist)
        + 0.009
        * np.sin(29 * waist + 4.8 * np.sin(a))
        * pull
        * np.exp(-(((waist - 0.425) / 0.196) ** 2))
        + 0.005 * np.sin(23 * waist + 3 * np.cos(2 * a)) * np.sin(a) ** 4
    ) * (1 - waist**4)
    # Narrow mountain folds open below the bow and fade out above the flared hem.
    for height, slope, depth in [
        (0.40, -0.29, 0.010),
        (0.53, -0.22, 0.008),
        (0.21, -0.32, 0.007),
    ]:
        line = waist - height - slope * np.sin(a)
        falloff = np.exp(-(((np.sin(a) - 0.23) / 0.53) ** 2))
        fold += (
            depth
            * (
                np.exp(-((line / 0.03) ** 2))
                - 0.72 * np.exp(-(((line + 0.035) / 0.020) ** 2))
            )
            * falloff
            * pull
        )
    return np.stack(
        (
            (rx + fold) * np.sin(a) + 0.015 * (1 - waist) ** 2,
            y + (0.035 * np.sin(a) - 0.019 * np.cos(2 * a + 0.4)) * (1 - waist) ** 3,
            (rz + fold) * np.cos(a) + 0.008,
        ),
        axis=-1,
    )


def heart_outline():
    t = np.arange(36) * (2 * pi / 36)
    return np.stack(
        (
            np.sin(t) ** 3,
            (
                13 * np.cos(t)
                - 5 * np.cos(2 * t)
                - 2 * np.cos(3 * t)
                - np.cos(4 * t)
                + 2.5
            )
            / 16,
        ),
        axis=-1,
    )


def blouse(f):
    a = np.arange(108) * 2 * pi / 108
    cloth = blouse_point(PROFILE[:, :1], a)
    f.surface("Pearl sailor blouse", moonstone(f), cloth)
    turn = cloth[0].copy()
    turn[:, (0, 2)] *= 0.954
    turn[:, 1] += 0.007
    f.surface("Turned blouse hem", f.material("c9badc", 0.25), [turn, cloth[0]])
    f.stroke(
        "Pearl edge piping",
        "e2e9ff",
        np.vstack((cloth[0], cloth[0, 0])),
        0.0045,
        n=6,
        steps=1,
        metal=0.33,
    )

    # The fastening crosses the body. Alternate the bright teeth between two tapes.
    def zipline(t):
        return blouse_point(1.534 + 0.544 * t, -0.553 * (1 - t) ** 1.2 + 0.018)

    track = zipline(np.linspace(0, 1, 49)) + [0, 0, 0.004]
    f.stroke(
        "Ribbon zipper tape", "9585ad", track, 0.010, 0.004, steps=1, n=8, metal=0.21
    )
    for i, p in enumerate(track[1:-2]):
        s = (-1) ** i
        f.stroke(
            "Interlocking zip teeth",
            "f9ecec",
            [p + [-s * 0.003, 0, 0.004], p + [s * 0.009, -s * 0.003, 0.005]],
            0.0039,
            n=6,
            steps=1,
            metal=0.58,
        )
    p = zipline(0.55) + [0, 0.003, 0.017]
    f.loop(
        "Zip pull bail",
        "c3957a",
        p,
        (0.008, 0, 0),
        (-0.003, 0.016, 0.004),
        0.0033,
        metal=0.63,
        n=16,
    )
    wire = np.column_stack((heart_outline() * 0.034, np.zeros(36)))
    wire += p + [-0.010, -0.031, 0.009]
    wire[:, 1] += 0.17 * (wire[:, 0] - p[0])
    wire = np.vstack((wire, wire[0]))
    f.stroke("Heart zip pull", "b57776", wire, 0.007, n=10, steps=1, metal=0.53)
    f.stroke(
        "Zip pull rolled rim",
        "ffe1b6",
        wire + [0, 0, 0.0048],
        0.0037,
        n=6,
        steps=1,
        metal=0.60,
    )


def collar(f):
    satin = f.model.material(
        "Periwinkle sailor collar", "c7e1ff", 0.21, 0.31, double=True
    )
    # The striped lapels follow the shoulder and taper into the V at the bow knot.
    for side in (-1, 1):
        inner = smooth(
            [
                (0.101, 2.325, -0.118),
                (0.110, 2.338, 0.001),
                (0.093, 2.332, 0.097),
                (0.073, 2.258, 0.155),
                (0.044, 2.195, 0.188),
                (0, 2.153, 0.211),
            ],
            4,
        )
        outer = smooth(
            [
                (0.260, 2.315, -0.119),
                (0.278, 2.379, 0.012),
                (0.256, 2.314, 0.136),
                (0.193, 2.198, 0.173),
                (0.120, 2.122, 0.208),
                (0.012, 2.073, 0.224),
            ],
            4,
        )
        u = np.linspace(0, 1, 11)
        row = inner[:, None, :] * (1 - u[:, None]) + outer[:, None, :] * u[:, None]
        row[:, :, 2] += 0.006 * np.sin(u * pi)
        along = np.arange(len(row))[:, None]
        row[:, :, 1] += 0.011 * np.sin(u * pi) * np.exp(-(((along - 4) / 3) ** 2))
        if side < 0:
            # The raised arm lifts the working edge of this shoulder above the sleeve head.
            row[:, :, 1] += 0.044 * u**2 * np.exp(-(((along - 5.4) / 2.9) ** 2))
        else:
            row[:, :, 1] -= 0.010 * u * np.exp(-(((along - 4) / 3) ** 2))
        row[0, :, 2] = -0.119
        row[:, :, 0] *= side
        f.surface("Folded sailor lapel", satin, row, reverse=side > 0, closed=False)
        # The folded underside turns under the lapel and meets the jacket at the armhole.
        edge = row[:12, -1]
        under = edge.copy()
        under[:, 0] *= 0.86
        under[:, 1] -= 0.044 * np.exp(-(((np.arange(len(edge)) - 4) / 4) ** 2))
        under[:, 2] *= 0.81
        turn = 0.67 * edge + 0.33 * under - [0, 0.005, 0]
        f.surface(
            "Shoulder facing",
            satin,
            [edge, turn, under],
            reverse=side < 0,
            closed=False,
        )
        for index, color, size in [
            (0, "e7edff", 0.0048),
            (6, VIOLET, 0.0045),
            (8, "6b80af", 0.004),
            (10, "f3f5ff", 0.0055),
        ]:
            f.stroke(
                "Lapel braid",
                color,
                row[:, index] + [0, 0.002, 0.002],
                size,
                n=6,
                steps=1,
                metal=0.19,
            )

    a = np.linspace(-1, 1, 27)
    rows = []
    for v in np.linspace(0, 1, 15):
        y = 2.327 - v * 0.323 - (1 - v) * (a**2 * 0.012)
        x = a * (0.259 - 0.004 * v)
        z = (
            -0.119
            - 0.090 * np.sin(v * pi * 0.76)
            + v * (0.046 * a**2 - 0.006 * np.cos(3 * pi * a))
        )
        rows.append(np.stack((x, y, z), axis=-1))
    f.surface("Square sailor flap", satin, rows, closed=False)
    rows = np.array(rows)
    for edge, c in [(0, "fff6ff"), (2, "6981ae"), (3, VIOLET)]:
        k = -1 - edge
        curve = np.vstack(
            (rows[:k, edge], rows[k, edge : len(a) - edge], rows[:k, k][::-1])
        )
        f.stroke(
            "Back sailor braid",
            c,
            curve + [0, 0, -0.002],
            0.0045,
            n=6,
            steps=1,
            metal=0.19,
        )

    # Enamel cross and the two gold fasteners on the right lapel.
    for pos in [(0.179, 2.257, 0.169), (0.203, 2.289, 0.153)]:
        p = np.array(pos)
        f.stroke(
            "Sailor bar pins",
            "ffe4a7",
            [p - [0.031, -0.006, -0.005], p + [0.031, -0.006, -0.005]],
            0.006,
            n=8,
            steps=1,
            metal=0.57,
        )
    for vec in (np.array([0.033, -0.010, 0.001]), np.array([0.010, 0.033, -0.009])):
        p = np.array([0.143, 2.196, 0.188])
        f.stroke(
            "Candy cross pin",
            "b557a0",
            [p - vec, p + vec],
            0.011,
            n=8,
            steps=1,
            metal=0.26,
        )


def champagne_bow(f):
    """Closed silk loops with raised ridges and individually folded streamers."""
    silk = f.model.material("Champagne satin", "ffedda", 0.53, 0.25, double=True)
    u = np.linspace(-1, 1, 19)
    for s in (-1, 1):
        # Each side has a separate back leaf; the shaded opening is visible edge-on.
        front, back, tails = [], [], []
        for t in np.linspace(0, 1, 15):
            x = 0.011 + 0.207 * t - 0.016 * t**5 * u**4
            y = 2.074 + u * (0.032 + 0.093 * t**0.8) + 0.009 * t
            z = (
                0.246
                - 0.044 * t * t
                + 0.010 * np.sin(2.6 * pi * u + 0.31 * s) * (1 - t)
                + 0.019 * np.sin(pi * t)
            )
            front.append(np.stack((s * x, y, z - 0.012 * u**2), axis=-1))
            back.append(
                np.stack(
                    (
                        s * x,
                        y,
                        z - 0.013 * u**2 - 0.041 * (1 - u**2) * np.sin(0.84 * pi * t),
                    ),
                    axis=-1,
                )
            )

            tx = s * (
                0.015 + 0.142 * t + u * (0.021 + 0.042 * t) + 0.010 * np.sin(pi * t)
            )
            ty = (
                2.065
                - 0.211 * t
                + u * (0.014 + 0.043 * t)
                + 0.009 * np.sin(1.8 * pi * t)
            )
            tz = (
                0.223
                - 0.019 * t
                + 0.013 * np.sin(pi * t)
                + 0.008 * np.sin(5 * u + t)
                - 0.051 * (tx / 0.224) ** 2
            )
            tails.append(np.stack((tx, ty, tz), axis=-1))
        front, back, tails = map(np.array, (front, back, tails))
        f.surface("Folded satin loops", silk, front, reverse=s > 0, closed=False)
        f.surface("Folded satin loops", silk, back, reverse=s < 0, closed=False)
        f.surface("Bow streamers", silk, tails, reverse=s > 0, closed=False)
        for grid in [front, tails]:
            edge = np.vstack((grid[:-1, 0], grid[-1], grid[-2::-1, -1]))
            f.stroke(
                "Satin bow picot edge", "a78386", edge, 0.0037, n=6, steps=1, metal=0.43
            )
        f.stroke("Turned loop edges", GOLD, back[-1], 0.003, n=6, steps=1, metal=0.38)

    f.loft(
        "Satin bow knot",
        GOLD,
        [
            (2.024, 0.018, 0.014, 0, 0.244),
            (2.033, 0.031, 0.027, 0, 0.244),
            (2.073, 0.024, 0.032, 0, 0.246),
            (2.112, 0.030, 0.028, 0, 0.244),
            (2.122, 0.021, 0.017, 0, 0.244),
        ],
        n=24,
        metal=0.45,
    )


def knife_pleats(f):
    """Tapered box folds with a short turn-under on each pleat and twin woven stripes."""
    count = 17
    # Work across the flat face, around the folded edge, then back under the adjoining leaf.
    crease = np.array([0.0, 0.16, 0.49, 0.79, 0.87, 0.895, 0.88, 0.82, 0.84, 0.91])
    turn = np.tile(
        [-0.55, -0.25, 0.30, 0.77, 0.83, 0.68, 0.30, -0.57, -0.82, -0.73], count
    )
    base = (np.arange(count)[:, None] + crease).ravel() * 2 * pi / count
    samples = [
        0,
        0.13,
        0.25,
        0.39,
        0.51,
        0.65,
        0.75,
        0.795,
        0.820,
        0.838,
        0.855,
        0.880,
        0.912,
        0.988,
        1,
    ]
    rows = []
    for t in samples:
        a = base + 0.08 * t + 0.05 * np.sin(base) * t
        ridge = turn * (0.006 + 0.020 * t)
        r = 0.201 + 0.149 * t + 0.041 * t**3
        y = 1.742 - 0.417 * t + t**2 * (0.021 * np.sin(2 * a + 0.56) + 0.005 * turn)
        x = (r + ridge) * np.sin(a) + 0.011 * t - 0.021 * t**3
        z = (0.141 + 0.101 * t + 0.040 * t**3 + ridge) * np.cos(a) + 0.008
        rows.append(np.stack((x, y, z), axis=-1))
    shell = f.model.material("Sky satin pleats", "c4daf9", 0.30, 0.31, double=True)
    tape = f.model.material("Lavender grosgrain", "706895", 0.20, 0.34, double=True)
    pearl = f.model.material("Woven ice trim", "f0f0ff", 0.24, 0.28, double=True)
    for start, end, mat in [
        (0, 7, shell),
        (7, 8, tape),
        (8, 10, pearl),
        (10, 11, tape),
        (11, 13, shell),
        (13, 14, pearl),
    ]:
        f.surface(
            "Knife pleats and woven bands", mat, rows[start : end + 1], reverse=True
        )
    inside = rows[-1] * [0.973, 1, 0.973] + [0, 0.002, 0]
    f.surface("Satin hem facing", pearl, [rows[-1], inside], reverse=True)


def sailor_outfit(f):
    blouse(f)
    collar(f)
    champagne_bow(f)
    knife_pleats(f)
    leg_motifs(f)


def leg_motifs(f):
    """Project each heart onto the sculpted shin so it hugs the calf from every angle."""
    leg = next(iter(f.model.groups["Leg sculpture"].values()))
    faces = np.asarray(leg.vertices)[:, :3][np.asarray(leg.indices).reshape(-1, 3)]
    faces = faces[
        (faces[:, :, 0].min(axis=1) > 0) & (faces[:, :, 1].min(axis=1) < 0.92)
    ]
    a = faces[:, 0]
    b = faces[:, 1] - a
    c = faces[:, 2] - a
    det = b[:, 0] * c[:, 1] - b[:, 1] * c[:, 0]
    det[abs(det) < 1e-12] = np.nan

    def on_shin(x, y):
        dx, dy = x - a[:, 0], y - a[:, 1]
        u = (dx * c[:, 1] - dy * c[:, 0]) / det
        v = (dy * b[:, 0] - dx * b[:, 1]) / det
        hits = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1.000001)
        return (a[:, 2] + u * b[:, 2] + v * c[:, 2])[hits].max()

    knee, ankle = np.asarray(f.pose[1])
    for t, offset, radius, colour, edge in [
        (0.25, 0.035, 0.023, "ff68b2", "b72d7e"),
        (0.44, 0.007, 0.028, "4bd6f3", "2976b2"),
        (0.54, 0.037, 0.020, "ffde80", "cd9162"),
    ]:
        x, y, _ = knee + (ankle - knee) * t + [offset, 0, 0]
        shape = heart_outline() * radius
        shape[:, 1] += (0.11 if t > 0.3 else -0.15) * shape[:, 0]
        rings = []
        for scale, raised in [
            (1, 0.001),
            (0.82, 0.0027),
            (0.55, 0.0037),
            (0.009, 0.0042),
        ]:
            rings.append(
                [(i, j, on_shin(i, j) + raised) for i, j in [x, y] + shape * scale]
            )
        f.surface("Heart decal outline", f.material(edge), rings[:2], reverse=True)
        f.surface(
            "Heart enamel inlay", f.material(colour, 0.18), rings[1:], reverse=True
        )
        px, py = x - radius * 0.47, y + radius * 0.48
        f.orb(
            "Heart catchlight",
            "fff2ff",
            (px, py, on_shin(px, py) + 0.003),
            (0.003, 0.005, 0.002),
            n=8,
            rows=5,
        )


def platform_shoes(f, at, side):
    """Low-cut Mary Janes with a platform, instep strap and two separate ankle bands."""
    knee, ankle = map(np.asarray, f.pose[0 if side < 0 else 1])
    bottom = 0.086 - (ankle[1] - 0.075)
    shape = np.arange(40) * (2 * pi / 40)

    def ring(height, width, length, offset, raised=0):
        rows = []
        for angle in shape:
            front = np.cos(angle)
            width_at_toe = width * (1 + 0.14 * front - 0.09 * np.cos(3 * angle))
            rows.append(
                at(
                    width_at_toe * np.sin(angle),
                    height + raised * (1 - front) / 2,
                    offset + front * length,
                )
            )
        return np.asarray(rows)

    pearl = moonstone(f)
    sole = [
        ring(bottom + y, 0.085 * scale, 0.163 * scale, 0.009)
        for y, scale in [
            (0, 0.003),
            (0, 0.94),
            (0.004, 1),
            (0.013, 1.02),
            (0.074, 1.00),
            (0.080, 0.97),
            (0.081, 0.84),
        ]
    ]
    f.surface("Lavender platform tread", f.material("928ba9", 0.2), sole[:4])
    f.surface("Pearl platform sole", pearl, sole[3:])
    upper = [
        ring(bottom + 0.071, 0.081, 0.159, 0.009),
        ring(0.025, 0.083, 0.158, 0.009),
        ring(0.042, 0.080, 0.143, 0.004, 0.016),
        ring(0.053, 0.074, 0.126, -0.005, 0.025),
        ring(0.063, 0.063, 0.108, -0.017, 0.029),
        ring(0.064, 0.054, 0.099, -0.021, 0.029),
    ]
    f.surface("Pearl Mary Janes", pearl, upper)
    f.stroke(
        "Piped shoe opening",
        "e4ecff",
        np.vstack((upper[-2], upper[-2][0])),
        0.003,
        n=6,
        steps=1,
    )
    arch = [
        ring(0.036, 0.064, 0.124, -0.004),
        ring(0.067, 0.058, 0.096, -0.023),
        ring(0.084, 0.047, 0.065, -0.054),
        ring(0.105, 0.038, 0.038, -0.076),
    ]
    f.surface("Instep under the strap", f.material("ffe2d2"), arch)
    path = [
        at(0.071 * np.cos(t), 0.039 + 0.064 * np.sin(t), -0.003 - 0.010 * np.sin(t))
        for t in np.linspace(0, pi, 19)
    ]
    f.stroke(
        "Pearl instep strap",
        PEARL,
        path,
        0.019,
        0.008,
        ref=(0, 0, 1),
        n=10,
        steps=1,
        metal=0.28,
    )
    axis = unit(knee - ankle)
    lateral = unit(np.cross(axis, [0, 0, 1]))
    normal = np.cross(lateral, axis)
    for t, radius, z in [(0.246, 0.059, -0.017), (0.161, 0.052, -0.014)]:
        mid = ankle * (1 - t) + knee * t + [0, 0, z]
        circle = np.outer(np.sin(shape), lateral) + np.outer(np.cos(shape), normal)
        bands = [
            mid + axis * shift + (radius + rim) * circle
            for shift, rim in [
                (-0.018, -0.009),
                (-0.019, 0),
                (-0.016, 0.003),
                (0.016, 0.003),
                (0.019, 0),
                (0.018, -0.009),
            ]
        ]
        f.surface("Ankle bands", pearl, bands)
        clasp = mid + side * lateral * (radius + 0.001)
        f.loop(
            "Silver ankle sliders",
            "f3e5fd",
            clasp,
            axis * 0.023,
            normal * 0.014,
            0.004,
            metal=0.48,
            n=14,
        )
