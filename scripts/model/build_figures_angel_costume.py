"""Pattern pieces for the POP UP PARADE edition of OMGkawaiiAngel, in Y-up space."""

from math import pi

import numpy as np
from build_figures_shapes import smooth, unit
from PIL import Image

PEARL = "beddf7"
VIOLET = "47617c"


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
        (1.530, 0.336, 0.240),
        (1.569, 0.325, 0.230),
        (1.690, 0.293, 0.207),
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
        0.003 * np.sin(8 * a - 3 * waist)
        + 0.002 * np.sin(11 * a + 7 * waist)
        + 0.009
        * np.sin(29 * waist + 4.8 * np.sin(a))
        * pull
        * np.exp(-(((waist - 0.425) / 0.196) ** 2))
        + 0.005 * np.sin(23 * waist + 3 * np.cos(2 * a)) * np.sin(a) ** 4
    ) * (1 - waist**4)
    # Narrow mountain folds open below the bow and fade out above the flared hem.
    for height, slope, depth in [
        (0.41, -0.245, 0.016),
        (0.53, -0.235, 0.012),
        (0.32, -0.310, 0.006),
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
    # The fist at the right hip pulls two diagonal ridges across the back.
    for height, amount in ((0.34, 0.013), (0.439, 0.010)):
        line = waist - height + 0.23 * np.sin(a - 0.16)
        fold += (
            amount
            * np.maximum(-np.cos(a), 0) ** 2
            * (
                np.exp(-((line / 0.034) ** 2))
                - 0.55 * np.exp(-(((line - 0.045) / 0.023) ** 2))
            )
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
    a = np.arange(132) * 2 * pi / 132
    heights = np.unique(
        np.concatenate((np.linspace(1.53, 1.99, 71), PROFILE[PROFILE[:, 0] > 1.99, 0]))
    )
    cloth = blouse_point(heights[:, None], a)
    f.surface("Pearl sailor blouse", moonstone(f), cloth)
    turn = cloth[0].copy()
    turn[:, (0, 2)] *= 0.968
    turn[:, 1] += 0.009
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

    track = zipline(np.linspace(0, 1, 63)) + [0, 0, 0.004]
    f.stroke(
        "Ribbon zipper tape", "718099", track, 0.0075, 0.004, steps=1, n=8, metal=0.21
    )
    for i, p in enumerate(track[1:-2]):
        s = (-1) ** i
        f.stroke(
            "Interlocking zip teeth",
            "f9f8ff",
            [p + [-s * 0.003, 0, 0.004], p + [s * 0.007, -s * 0.003, 0.005]],
            0.0033,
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
    f.stroke("Heart zip pull", "c58a3f", wire, 0.007, n=10, steps=1, metal=0.53)
    f.stroke(
        "Zip pull rolled rim",
        "fff0ad",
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
            (0, "edf7ff", 0.0048),
            (6, VIOLET, 0.0045),
            (8, "778b98", 0.006),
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

    # The back of the actual sailor flap is scalloped in two lobes on
    # either side of an inverted V, with an ivory heart bridging the piping.
    a = np.linspace(-1, 1, 85)

    def flap(x, v):
        x, v = np.broadcast_arrays(x, v)
        w = np.abs(x)
        cut = (
            0.113 * (1 - np.minimum(1, w / 0.53)) ** 2
            + 0.068 * (1 - w**4)
            - 0.018 * np.sin(2 * pi * w) ** 2
        )
        y = 2.327 - v * 0.407 - (1 - v) * w**2 * 0.012 + cut * v**1.30
        z = (
            -0.119
            - 0.114 * np.sin(v * pi * 0.69)
            + v * (0.055 * x**2 - 0.007 * np.cos(3 * pi * x))
        )
        return np.stack((x * (0.259 - 0.004 * v), y, z), axis=-1)

    rows = flap(a, np.linspace(0, 1, 33)[:, None])
    f.surface("Scalloped sailor flap", satin, rows, closed=False)
    for edge, c in [(0, "fff6ff"), (3, "628098"), (5, "445b79")]:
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
            metal=0.34,
        )
    rim = heart_outline()
    rings = []
    for scale, height in [(1, 0), (0.94, 0.004), (0.78, 0.006), (0.01, 0.007)]:
        x, y = (rim * scale).T
        # Invert the scallop profile so the applique keeps a round silhouette.
        v = 0.67 - y * 0.15
        for _ in range(6):
            v += (flap(x * 0.17, v)[:, 1] - 2.155 - 0.044 * y) / 0.29
        p = flap(x * 0.17, v)
        p[:, 2] -= height + 0.0015
        rings.append(p)
    f.surface("Pearl heart appliqué", f.material("fff7fc", 0.22), rings)

    # Enamel cross and the two gold fasteners on the right lapel.
    for pos, tone in [
        ((0.179, 2.257, 0.169), "52c2e9"),
        ((0.203, 2.289, 0.153), "ffe4a7"),
    ]:
        p = np.array(pos)
        f.stroke(
            "Sailor bar pins",
            tone,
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
            "e24a9e",
            [p - vec, p + vec],
            0.011,
            n=8,
            steps=1,
            metal=0.26,
        )


def champagne_bow(f):
    """Gather the two satin loops into a narrow waist and roll back the free edges."""
    silk = f.model.material("Champagne satin", "ffefdd", 0.50, 0.265, double=True)
    lining = f.model.material(
        "Champagne satin lining", "dbbda9", 0.47, 0.31, double=True
    )
    u = np.linspace(-1, 1, 33)
    for s in (-1, 1):
        front, back, tails = [], [], []
        for t in np.linspace(0, 1, 23):
            # The bias runs almost vertically at the tip. Each loop cups inward
            # at the centre, like the turned edge of a real doubled ribbon.
            x = (
                0.012
                + (0.195 + 0.005 * s) * t
                + t**3 * (0.020 * u * u + 0.006 * u * s)
                - 0.010 * t**5 * u**10
            )
            y = (
                2.074
                + u * (0.042 + 0.081 * (1 - (1 - t) ** 1.5))
                + (0.002 - 0.010 * s) * t
            )
            ridge = u + 0.09 * np.sin(4 * t + 0.47 * s)
            gathers = (
                0.013 * np.cos(2.4 * pi * ridge) - 0.005 * np.cos(4.4 * pi * ridge)
            ) * np.exp(-((t / 0.48) ** 2))
            tension = (
                0.013 * np.sin(1.65 * pi * u - 0.36 * s) * np.sin(0.93 * pi * t) ** 1.4
            )
            z = (
                0.253
                - 0.033 * t**2
                + 0.033 * np.sin(pi * t)
                + gathers
                + tension
                - 0.011 * u**2
                + 0.007 * t**5 * u
            )
            leaf = np.stack((s * x, y, z), axis=-1)
            front.append(leaf)
            depth = (0.008 + 0.027 * np.sin(t * pi) ** 0.64) * (1 - 0.48 * u**4)
            back.append(
                leaf
                - np.stack((s * 0.004 * t * (1 - u**2), 0.003 * u * t, depth), axis=-1)
            )

            # The broad tail passes behind the turned loop. Fold its cut
            # corners softly inwards and leave the zip visible between tails.
            tx = s * (
                0.015
                + 0.145 * t
                + u * (0.016 + 0.054 * t)
                + 0.015 * np.sin(pi * t)
                - 0.007 * t**4 * u**9
            )
            ty = (
                2.067
                - (0.213 + 0.004 * s) * t
                + u * (0.010 + 0.062 * t)
                + 0.012 * np.sin(1.3 * pi * t)
                + 0.007 * t**4 * u**10
            )
            tz = (
                0.221
                - 0.012 * t
                + 0.013 * np.sin(pi * t)
                + 0.010 * np.cos(5.5 * u + 1.8 * t) * np.exp(-1.3 * t)
                - 0.055 * (tx / 0.224) ** 2
                + 0.009 * np.sin(pi * (0.7 * u + t))
            )
            tails.append(np.stack((tx, ty, tz), axis=-1))
        front, back, tails = map(np.asarray, (front, back, tails))
        f.surface("Folded satin loops", silk, front, reverse=s > 0, closed=False)
        f.surface("Folded satin loops", lining, back, reverse=s < 0, closed=False)
        bend = (front[-1] + back[-1]) / 2 + [s * 0.005, 0, 0]
        f.surface(
            "Turned loop edges",
            silk,
            [front[-1], bend, back[-1]],
            reverse=s > 0,
            closed=False,
        )
        f.surface("Bow streamers", silk, tails, reverse=s > 0, closed=False)
        for grid in [front, tails]:
            edge = np.vstack((grid[:-1, 0], grid[-1], grid[-2::-1, -1]))
            f.stroke(
                "Satin bow picot edge", "c39e89", edge, 0.0034, n=7, steps=1, metal=0.43
            )
        for edge in [back[:, 0], back[:, -1]]:
            f.stroke(
                "Satin loop lining edge",
                "d8b99e",
                edge,
                0.0028,
                n=6,
                steps=1,
                metal=0.39,
            )
    # The binding rolls around both loops with a narrow fold along each side.
    a = np.arange(40) * pi / 20
    rings = []
    for t in np.linspace(-1, 1, 17):
        w = 0.026 + 0.006 * t**2 - 0.005 * t**8
        z = 0.253 + (0.032 - 0.006 * t**6 + 0.0027 * np.cos(7 * a + 0.8 * t)) * np.cos(
            a
        )
        rings.append(
            np.stack(
                (w * np.sin(a) + 0.003 * t, 2.074 + 0.046 * t + 0.003 * np.sin(a), z),
                axis=-1,
            )
        )
    f.surface("Satin bow knot", silk, rings)
    for ring in [rings[0], rings[-1]]:
        f.stroke(
            "Rolled knot ends",
            "dcbea3",
            np.vstack((ring, ring[0])),
            0.003,
            n=6,
            steps=1,
            metal=0.52,
        )


def knife_pleats(f):
    """Tapered box folds with a short turn-under on each pleat and a silver woven stripe."""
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
        0.802,
        0.807,
        0.817,
        0.838,
        0.843,
        0.912,
        0.988,
        1,
    ]
    rows = []
    for t in samples:
        a = (
            base
            + 0.05 * t
            + 0.064 * np.sin(base) * t
            + 0.033 * t**2 * np.sin(4 * base + 0.54)
        )
        ridge = turn * (0.005 + 0.025 * t**1.7)
        r = 0.201 + 0.149 * t + 0.041 * t**3
        y = (
            1.742
            - 0.417 * t
            + t**2
            * (
                0.020 * np.sin(2 * a + 0.56)
                + 0.007 * turn
                + 0.008 * np.cos(6 * a + 0.40)
                + 0.008 * np.sin(4 * a + 0.2)
            )
        )
        x = (r + ridge) * np.sin(a) + 0.011 * t - 0.021 * t**3
        z = (0.141 + 0.101 * t + 0.040 * t**3 + ridge) * np.cos(a) + 0.008
        rows.append(np.stack((x, y, z), axis=-1))
    shell = f.model.material("Sky satin pleats", "c4daf9", 0.30, 0.31, double=True)
    tape = f.model.material("Pewter woven edges", "587087", 0.39, 0.29, double=True)
    pearl = f.model.material("Woven silver band", "99a9be", 0.52, 0.28, double=True)
    for start, end, mat in [
        (0, 7, shell),
        (7, 8, tape),
        (8, 10, pearl),
        (10, 11, tape),
        (11, 14, shell),
    ]:
        f.surface(
            "Knife pleats and woven bands", mat, rows[start : end + 1], reverse=True
        )
    inside = rows[-1] * [0.973, 1, 0.973] + [0, 0.002, 0]
    f.surface("Satin hem facing", pearl, [rows[-1], inside], reverse=True)
    # Fold the lining back under the moving pleats. The lip holds its thickness
    # in a low camera view, and each box fold ends on the same silver welt.
    lining = f.model.material("Lavender twill lining", "b0bada", 0.09, 0.53)
    folded = [inside] + [r * [0.974, 1, 0.972] for r in rows[-2::-1]]
    f.surface("Pressed pleat lining", lining, folded, reverse=True)
    edge = np.vstack((rows[-1], rows[-1][0]))
    f.stroke(
        "Overlocked silver thread", "daeafe", edge, 0.0027, n=6, steps=1, metal=0.41
    )


def nacre_finish(f):
    """Airbrush blue and pink under the clear coat along the sculpted grain.

    The paint changes with the orientation of the folds. The narrower moving
    reflection on top is supplied by the regular glTF metallic/roughness lobe.
    """
    path = f.temp / "angel-nacre.png"
    stops = np.array(
        [
            [0.00, 156, 220, 246],
            [0.23, 145, 211, 241],
            [0.46, 172, 225, 249],
            [0.62, 215, 236, 255],
            [0.72, 233, 222, 250],
            [0.87, 177, 220, 249],
            [1, 141, 211, 244],
        ]
    )
    ramp = np.column_stack(
        [np.interp(np.linspace(0, 1, 128), stops[:, 0], c) for c in stops.T[1:]]
    )
    Image.fromarray(np.repeat(ramp[:, None, :], 4, axis=1).astype(np.uint8)).save(path)
    for name in (
        "Angel moonstone lamé",
        "Sky satin pleats",
        "Periwinkle sailor collar",
    ):
        mat, _ = f.model.materials[name]
        mat["pbrMetallicRoughness"].update(
            baseColorFactor=[1, 1, 1, 1], metallicFactor=0.25, roughnessFactor=0.235
        )
        f.model.materials[name] = mat, path
        for parts in f.model.groups.values():
            if name not in parts:
                continue
            part = parts[name]
            v = np.asarray(part.vertices)
            x, y, z, nx, ny, nz = v.T
            shift = (
                0.41
                + 0.26 * nx
                + 0.29 * ny
                + 0.08 * nz
                + 0.09 * np.cos(10 * y + 7 * x - 6 * z)
            )
            part.vertices = np.column_stack(
                (v, np.full_like(x, 0.5), np.clip(shift, 0, 1))
            ).tolist()


def sailor_outfit(f):
    blouse(f)
    collar(f)
    champagne_bow(f)
    knife_pleats(f)
    leg_motifs(f)
    nacre_finish(f)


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
        (0.44, 0.007, 0.028, "259fe9", "2976b2"),
        (0.54, 0.037, 0.020, "ffde80", "cd9162"),
    ]:
        x, y, _ = knee + (ankle - knee) * t + [offset, 0, 0]
        shape = heart_outline() * radius
        shape[:, 1] += (0.11 if t > 0.3 else -0.15) * shape[:, 0]
        rings = []
        for scale, raised in [
            (1, 0.00065),
            (0.89, 0.0010),
            (0.74, 0.0012),
            (0.56, 0.0013),
            (0.36, 0.0014),
            (0.18, 0.0014),
            (0.009, 0.0015),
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
            (px, py, on_shin(px, py) + 0.0013),
            (0.0024, 0.0031, 0.0008),
            n=8,
            rows=5,
        )


def platform_shoes(f, at, side):
    """Low-cut Mary Janes with a platform, instep strap and two separate ankle bands."""
    knee, ankle = map(np.asarray, f.pose[0 if side < 0 else 1])
    bottom = 0.086 - (ankle[1] - 0.075)
    shape = np.arange(52) * (2 * pi / 52)
    last = at

    # The splayed foot balances on its toe, with the heel off the plinth.
    def at(x, y, z):
        lift = (0.163 - z) * 0.148 if side < 0 else 0
        return last(x, y + lift, z)

    def ring(height, width, length, offset, raised=0):
        rows = []
        for angle in shape:
            front = np.cos(angle)
            width_at_toe = width * (
                1 + 0.15 * front - 0.115 * np.cos(3 * angle) + 0.08 * np.cos(2 * angle)
            )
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
        ring(
            bottom + y, 0.087 * scale, 0.163 * scale, 0.009, 0.025 * (y / 0.081) ** 1.5
        )
        for y, scale in [
            (0, 0.003),
            (0, 0.94),
            (0.004, 1),
            (0.007, 1.014),
            (0.017, 1.012),
            (0.057, 0.982),
            (0.074, 1.00),
            (0.080, 0.97),
            (0.081, 0.84),
        ]
    ]
    f.surface("Lavender platform tread", f.material("a7c8db", 0.24), sole[:4])
    f.surface("Pearl platform sole", pearl, sole[3:])
    upper = [
        ring(bottom + 0.073, 0.081, 0.156, 0.009, 0.025),
        ring(0.034, 0.083, 0.159, 0.009, 0.026),
        ring(0.040, 0.084, 0.157, 0.009, 0.024),
        ring(0.050, 0.082, 0.150, 0.006, 0.022),
        ring(0.059, 0.078, 0.137, 0.003, 0.021),
        ring(0.063, 0.073, 0.120, -0.005, 0.024),
        ring(0.063, 0.063, 0.108, -0.017, 0.029),
        ring(0.064, 0.054, 0.099, -0.021, 0.029),
    ]
    f.surface("Pearl Mary Janes", pearl, upper)
    welt = upper[2]
    f.stroke(
        "Cemented platform welt",
        "b5dced",
        np.vstack((welt, welt[0])),
        0.0027,
        n=6,
        steps=1,
        metal=0.26,
    )
    # The centre seam follows the raised heel counter down to the platform.
    heel = np.array([row[len(shape) // 2] for row in upper[1:-1]])
    f.stroke("Shoe heel counter seam", "c8ecfb", heel, 0.0022, n=6, steps=1, metal=0.20)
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
        at(0.071 * np.cos(t), 0.045 + 0.053 * np.sin(t), 0.001 - 0.016 * np.sin(t))
        for t in np.linspace(0, pi, 19)
    ]
    f.stroke(
        "Pearl instep strap",
        PEARL,
        path,
        0.022,
        0.007,
        ref=(0, 0, 1),
        n=10,
        steps=1,
        metal=0.28,
    )
    # The silver stud locks the inside edge of the broad crossing strap.
    stud = path[3 if side > 0 else -4] + np.array([0, 0.005, 0.002])
    f.orb(
        "Instep strap studs",
        "f2effe",
        stud,
        (0.007, 0.007, 0.008),
        n=10,
        rows=6,
        metal=0.49,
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

        # A rectangular metal slider and a tongue sit on the back of each
        # ankle strap. Work in angular coordinates to keep the hardware flush.
        def on_band(angle, h, rise, mid=mid, radius=radius):
            rad = radius + rise
            return (
                mid
                + axis * h
                + rad * (side * np.sin(angle) * lateral - np.cos(angle) * normal)
            )

        center = 0.46
        corners = np.linspace(0, 2 * pi, 25)
        wire = [
            on_band(
                center + 0.347 * np.sign(np.sin(u)) * abs(np.sin(u)) ** 0.48,
                0.022 * np.sign(np.cos(u)) * abs(np.cos(u)) ** 0.48,
                0.006,
            )
            for u in corners
        ]
        f.stroke(
            "Silver ankle sliders", "dce4ee", wire, 0.0038, n=7, steps=1, metal=0.71
        )
        f.stroke(
            "Ankle slider prongs",
            "9d9baa",
            [on_band(center + v, 0, 0.008) for v in (-0.38, 0, 0.40)],
            0.0032,
            n=6,
            metal=0.64,
        )
        for u in (-0.73, -0.40, -0.06, 1.12):
            f.orb(
                "Punched strap eyelets",
                "627e94",
                on_band(u, 0, 0.003),
                (0.003, 0.003, 0.003),
                n=8,
                rows=5,
                metal=0.45,
            )
