"""Ivory upsweep, enamel barrettes and the two pairs of spiral streamers."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import swept_surface
from build_figures_shapes import mix, smooth, unit
from PIL import Image


def barrette(f, center, angle, color, *, rear=False):
    """Folded enamel bow with a tinted rim, a heart cabochon and a buried clasp."""
    x, y, _ = center
    lateral = unit(np.array([cos(angle), sin(angle), -x * 2.12 - sin(angle) * 0.34]))
    vertical = unit(np.array([-sin(angle), cos(angle), -(y - 2.78) * 1.60]))
    normal = unit(np.cross(lateral, vertical))
    vertical = np.cross(normal, lateral)
    if rear:
        lateral = -lateral
        normal = -normal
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
        rim = [p + 0.0040 * normal for p in outline]
        f.stroke(frame, mix(color, "422e4c", 0.35), rim, 0.0032, metal=0.56, n=10)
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
    f.orb(frame, "bd976d", anchor + normal * 0.007, (0.016, 0.018, 0.010), metal=0.38)
    # A small heart-shaped cabochon catches a point of light between the two folds.
    jewel = [
        point(1, u, v, 0.016)
        for u, v in [
            (0, 0.008),
            (-0.006, 0.013),
            (-0.012, 0.011),
            (-0.014, 0.004),
            (-0.012, -0.002),
            (0, -0.013),
            (0.012, -0.002),
            (0.014, 0.004),
            (0.012, 0.011),
            (0.006, 0.013),
        ]
    ]
    f.panel(enamel, "fff3db", jewel, 0.007, 0.37)
    f.stroke(frame, "c39870", [*jewel, jewel[0]], 0.0018, metal=0.57, n=6)
    f.orb(
        enamel,
        "fffbef",
        point(1, -0.004, 0.004, 0.020),
        (0.005, 0.005, 0.003),
        metal=0.39,
    )
    f.stroke(
        frame,
        "978697",
        [anchor - normal * 0.041, anchor - normal * 0.020, anchor - normal * 0.004],
        [0.007, 0.013, 0.010],
        n=12,
        metal=0.43,
    )


def ivory(f, shaded=False):
    """Ivory at the part, light orchid towards the tips, a satin glint around the bevel."""
    name = "Orchid dip dye" if shaded else "Ivory pearl glaze"
    v, u = np.mgrid[0:256, 0:128]
    v, u = v / 255, u / 127
    t = np.clip((v - (0.29 if shaded else 0.58)) / (0.65 if shaded else 0.45), 0, 1)
    blend = (t * t * (3 - 2 * t))[..., None]
    pearl = np.array([251, 239, 212])
    bottom = np.array([176, 131, 207] if shaded else [235, 214, 213])
    rgb = pearl + blend * (bottom - pearl)
    edge = np.exp(-((np.sin(2 * pi * u) / 0.18) ** 2))
    gleam = np.exp(-(((v - 0.405 - 0.046 * np.cos(2 * pi * u)) / 0.155) ** 2))
    rgb += gleam[..., None] * [3, 7, 17] - edge[..., None] * [8, 11, 13]
    path = f.temp / (name.replace(" ", "_") + ".png")
    Image.fromarray(np.rint(np.clip(rgb, 0, 255)).astype("uint8")).save(path)
    return f.model.material(name, "ffffff", metal=0.035, roughness=0.425, texture=path)


def swept_crown(f):
    """Comb both halves from the centre rear seam towards the two high ties."""
    angle = np.linspace(-pi, pi, 161, endpoint=False)[None, :]
    c, s = np.cos(angle), np.sin(angle)
    rear = np.clip((0.25 - c) / 1.25, 0, 1)
    # Only the front of the hair cap recedes above the brows. The back
    # closes in a broad arc behind the ears, following the skull at the nape.
    crown = np.clip((0.83 - c) / 1.32, 0, 1)
    polar = np.linspace(1, 0.0004, 81)[:, None] * (
        1.07 + 0.545 * (1 - c) + 0.25 * crown * crown * (3 - 2 * crown)
    )
    # Pinch the narrow parting and lift arcs at different slopes on its two sides.
    pull = np.abs(s) * np.sin(polar)
    sweep = polar + (0.43 + 0.23 * np.sin(polar)) * pull + 0.039 * np.sin(angle * 3)
    bends = 2 * pi * (3.58 * sweep + 0.073 * np.sin(7.0 * sweep + 0.9 * s))
    sculpt = 0.004 * np.cos(bends) - 0.0026 * np.exp(-((np.cos(bends / 2) / 0.33) ** 2))
    part = np.exp(-((s / 0.069) ** 2))
    weight = np.sin(polar) ** 1.3
    dist = (sculpt * (0.86 - 0.35 * pull) - 0.009 * part) * rear * weight
    x = (0.35 + dist) * np.sin(polar) * s
    y = 2.729 + (0.436 + dist) * np.cos(polar)
    z = -0.025 + (0.327 + dist) * np.sin(polar) * c
    # Turn the edge into the neck so the hair has a sculpted underside in profile.
    rings = np.stack([x, y, z], axis=-1)
    tip = rings[:1].copy()
    tip[:, :, 0] *= 0.78
    tip[:, :, 2] *= 0.74
    tip[:, :, 1] += 0.046
    f.surface("Crown and nape", f.material("f4e5cf"), np.concatenate([tip, rings]))
    barrette(f, (-0.006, 2.653, -0.352), 0.08, "e74368", rear=True)


def section(f, name, mat, curve, depth, bias=0.42, turn=0):
    """A closed lock with an eccentric crest and a shallow, tapering separation."""
    p = smooth(curve, 5)
    center = p[:, :3]
    r = np.maximum(p[:, 3:4], 0.0007)
    t = np.linspace(0, 1, len(p))[:, None]
    tangent = unit(np.gradient(center, axis=0))
    outward = unit((center - [0, 2.72, -0.02]) / [0.35, 0.58, 0.32])
    outward[:, 1] *= np.clip((center[:, 1] - 2.75) / 0.22, 0, 1)
    outward[:, 0] *= 0.75
    across = unit(np.cross(outward, tangent))
    normal = np.cross(tangent, across)
    rotation = turn * np.sin(pi * t * 0.72)
    lateral = across * np.cos(rotation) + normal * np.sin(rotation)
    front = np.cross(tangent, lateral)
    a = np.arange(24) * 2 * pi / 24
    u, v = np.cos(a), np.sin(a)
    valley = np.exp(-(((u - bias + 0.17 * np.sin(t * pi)) / 0.125) ** 2))
    convex = (
        depth * r * v * (1 - 0.42 * valley * np.sin(t * pi) ** 1.25)
        - (r * u) ** 2 / 0.83
    )
    rings = (
        center[:, None, :]
        + (r * u)[:, :, None] * lateral[:, None, :]
        + convex[:, :, None] * front[:, None, :]
    )
    swept_surface(f, name, mat, rings, center)


def angel_fringe(f):
    """The high rolled forelock, asymmetric centre sweep and two lilac cheek pieces."""
    swept_crown(f)
    mat = ivory(f)
    lilac = ivory(f, shaded=True)
    for side in (-1, 1):
        # The ivory roll on top curves back on itself rather than rising to a spike.
        curled = np.array(
            [
                (-0.094, 3.108, 0.036, 0.008),
                (-0.075, 3.147, 0.071, 0.045),
                (-0.009, 3.165, 0.099, 0.058),
                (0.072, 3.141, 0.134, 0.059),
                (0.143, 3.091, 0.167, 0.047),
                (0.207, 3.023, 0.171, 0.004),
            ]
        )
        if side < 0:
            curled[:, 1] -= 0.012
            curled[:, 2] += 0.051
            curled[:, 3] *= 0.61
        section(f, "Combed crown", mat, curled, 0.40, turn=0.14 * side)

        # Long, softly chamfered points lie on either side of the sailor collar.
        lock = np.array(
            [
                (0.063, 3.119, 0.084, 0.011),
                (0.212, 3.033, 0.164, 0.071),
                (0.289, 2.906, 0.181, 0.081),
                (0.314, 2.760, 0.166, 0.084),
                (0.300, 2.589, 0.168, 0.081),
                (0.269, 2.449, 0.184, 0.064),
                (0.221, 2.335, 0.226, 0.041),
                (0.170, 2.266, 0.246, 0.022),
                (0.115, 2.227, 0.255, 0.001),
            ]
        )
        lock[:, 0] *= side
        if side < 0:
            lock[-4:, 0] += [0.005, 0.017, 0.036, 0.047]
            lock[-4:, 1] -= [0.012, 0.019, 0.018, 0.011]
            lock[-4:, 2] -= [0.008, 0.019, 0.023, 0.022]
        section(f, "Temple curls", lilac, lock, 0.54, 0.33 * side, turn=-0.34 * side)
        slip = lock.copy()
        slip[:, 0] += side * np.array(
            [0, 0.005, 0.018, 0.029, 0.039, 0.031, 0.021, 0.024, 0.023]
        )
        slip[:, 2] -= [0, 0.034, 0.059, 0.071, 0.064, 0.055, 0.036, 0.021, 0.007]
        slip[-4:, 1] += [0.012, 0.031, 0.038, 0.034]
        slip[:, 3] *= 0.59
        section(
            f, "Undercut side locks", lilac, slip, 0.54, -0.29 * side, turn=-0.55 * side
        )

        inner = np.array(
            [
                (0.114, 3.079, 0.128, 0.016),
                (0.209, 2.956, 0.212, 0.044),
                (0.257, 2.834, 0.230, 0.050),
                (0.263, 2.707, 0.206, 0.038),
                (0.228, 2.627, 0.211, 0.022),
                (0.163, 2.568, 0.223, 0.001),
            ]
        )
        inner[:, 0] *= side
        if side < 0:
            inner[-2:, 1] += [0.007, 0.026]
            inner[-1, 0] -= 0.026
        section(f, "Parting wisps", mat, inner, 0.31, turn=-0.11 * side)

    # The product's left eyebrow is framed by a wide open notch. The central
    # lock falls almost to the eyes and turns into two flanking, shorter points.
    pieces = [
        [
            (-0.089, 3.117, 0.082, 0.010),
            (-0.166, 3.045, 0.162, 0.060),
            (-0.216, 2.955, 0.215, 0.069),
            (-0.264, 2.830, 0.213, 0.067),
            (-0.274, 2.693, 0.199, 0.041),
            (-0.238, 2.586, 0.198, 0.001),
        ],
        [
            (-0.069, 3.122, 0.096, 0.014),
            (-0.116, 3.064, 0.195, 0.053),
            (-0.144, 2.984, 0.256, 0.065),
            (-0.178, 2.888, 0.267, 0.058),
            (-0.226, 2.803, 0.252, 0.034),
            (-0.261, 2.769, 0.231, 0.001),
        ],
        [
            (-0.065, 3.125, 0.098, 0.012),
            (-0.077, 3.052, 0.221, 0.032),
            (-0.099, 2.965, 0.291, 0.032),
            (-0.133, 2.890, 0.294, 0.024),
            (-0.173, 2.841, 0.287, 0.012),
            (-0.202, 2.826, 0.271, 0.001),
        ],
        [
            (-0.057, 3.118, 0.089, 0.012),
            (0.103, 3.043, 0.211, 0.079),
            (0.203, 2.952, 0.246, 0.064),
            (0.237, 2.836, 0.245, 0.046),
            (0.225, 2.784, 0.241, 0.028),
            (0.190, 2.764, 0.240, 0.001),
        ],
        [
            (-0.054, 3.127, 0.103, 0.009),
            (0.065, 3.048, 0.237, 0.083),
            (0.134, 2.965, 0.286, 0.067),
            (0.164, 2.862, 0.284, 0.052),
            (0.150, 2.797, 0.289, 0.027),
            (0.132, 2.780, 0.280, 0.001),
        ],
        [
            (-0.066, 3.133, 0.106, 0.009),
            (0.014, 3.062, 0.246, 0.065),
            (0.074, 2.973, 0.310, 0.067),
            (0.101, 2.863, 0.321, 0.056),
            (0.100, 2.799, 0.312, 0.025),
            (0.081, 2.761, 0.298, 0.001),
        ],
        [
            (-0.074, 3.137, 0.111, 0.012),
            (-0.059, 3.070, 0.237, 0.063),
            (-0.051, 2.972, 0.301, 0.079),
            (-0.029, 2.865, 0.331, 0.077),
            (-0.007, 2.788, 0.321, 0.045),
            (0.034, 2.750, 0.295, 0.002),
        ],
        [
            (-0.073, 3.131, 0.115, 0.012),
            (-0.019, 3.049, 0.279, 0.056),
            (0.022, 2.949, 0.347, 0.055),
            (0.044, 2.844, 0.350, 0.047),
            (0.054, 2.789, 0.339, 0.028),
            (0.059, 2.741, 0.307, 0.001),
        ],
    ]
    for i, p in enumerate(pieces):
        section(
            f, "Wind combed fringe", mat, p, 0.34 if i != 6 else 0.42, (-1) ** i * 0.42
        )
    barrette(f, (0.089, 3.054, 0.310), 0.27, "28bced")
    barrette(f, (0.182, 2.946, 0.308), 0.05, "a69ee0")
    barrette(f, (0.253, 2.797, 0.285), 0.32, "fb669e")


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
    (0.520, 0.502, 0.076),
    (0.565, 0.396, -0.041),
    (0.681, 0.390, -0.071),
    (0.752, 0.486, -0.054),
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
    (1.062, 1.330, 0.108),
    (1.253, 1.207, -0.038),
    (1.167, 1.082, -0.126),
    (0.870, 1.002, -0.121),
    (0.660, 0.905, -0.099),
    (0.615, 0.815, -0.041),
    (0.705, 0.725, 0.041),
    (0.896, 0.648, 0.111),
    (0.963, 0.585, 0.122),
    (0.917, 0.517, 0.088),
    (0.829, 0.512, 0.018),
    (0.787, 0.561, -0.036),
]


def satin(f, name, tone):
    """A pale selvedge follows both edges of each raised satin ribbon."""
    color = np.array(list(bytes.fromhex(tone)))
    v, u = np.mgrid[0:128, 0:128] / 127
    phase = u * 2 * pi
    edge = np.exp(-((np.sin(phase) / 0.16) ** 2))
    weave = 0.006 * np.sin(5 * phase + 0.44 * np.sin(3 * pi * v))
    tint = (
        0.29 * edge
        + 0.14 * np.sin(2.2 * v * pi + 0.7) ** 2
        + 0.055 * np.cos(phase + 3 * v)
        + weave
    )
    swatch = (color + (255 - color) * tint[..., None]).clip(0, 255)
    path = f.temp / (name.replace(" ", "_") + ".png")
    Image.fromarray(swatch.astype("uint8")).save(path)
    return f.model.material(name, "ffffff", metal=0.025, roughness=0.395, texture=path)


def angel_tails(f):
    """A planar silk band with a curled outer lip and a softly crowned middle."""
    for index, (design, tone) in enumerate([(PINK, "ff78b4"), (BLUE, "05c7fa")]):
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
            # Split the two arches at the temple. The loose turns are deliberately
            # offset from one another in elevation as well as in depth.
            if side > 0:
                p[:, 0] += np.interp(
                    t,
                    [0, 0.1, 0.22, 0.36, 0.65, 0.90, 1],
                    [0, 0.014, 0.033, 0.008, 0.014, -0.04, -0.015],
                )
                p[:, 1] += np.interp(
                    t,
                    [0, 0.1, 0.23, 0.43, 0.68, 0.83, 1],
                    [0, 0.019, 0.025, 0.012, -0.031, -0.015, 0.019],
                )
            else:
                p[:, 0] += np.interp(
                    t,
                    [0, 0.2, 0.4, 0.6, 0.79, 0.94, 1],
                    [0, 0.010, 0.039, -0.092, -0.131, -0.097, -0.056],
                )
                p[:, 1] += np.interp(
                    t,
                    [0, 0.16, 0.31, 0.55, 0.75, 0.90, 1],
                    [0, -0.013, -0.055, 0.043, 0.068, 0.096, 0.084],
                )
                p[:, 2] += np.interp(
                    t, [0, 0.25, 0.51, 0.82, 1], [0, -0.015, -0.105, 0.027, 0.067]
                )
            # The pink turn on the salute side climbs higher and opens earlier.
            # The blue turn on the other side stretches away from the skirt.
            if side < 0:
                p[:, 0] += np.interp(
                    t,
                    [0, 0.2, 0.37, 0.5, 0.65, 0.83, 1],
                    [0, 0.006, 0.06, 0.22, 0.14, 0.029, 0.009],
                )
                p[:, 1] += np.interp(
                    t,
                    [0, 0.2, 0.34, 0.50, 0.63, 0.78, 1],
                    [0, 0.021, 0.048, 0.15, 0.20, 0.06, -0.035],
                )
            else:
                p[:, 0] += np.interp(
                    t,
                    [0, 0.26, 0.48, 0.70, 0.89, 1],
                    [0, 0.013, 0.036, 0.095, -0.016, -0.039],
                )
                p[:, 1] += np.interp(
                    t, [0, 0.4, 0.66, 0.87, 1], [0, 0.001, -0.037, -0.019, -0.02]
                )
            if index == 1:
                p[:12, 0] += side * np.array(
                    [
                        0,
                        0.005,
                        0.012,
                        0.021,
                        0.031,
                        0.043,
                        0.055,
                        0.062,
                        0.062,
                        0.053,
                        0.035,
                        0.012,
                    ]
                )
                p[:11, 1] -= np.array(
                    [
                        0,
                        0,
                        0.003,
                        0.006,
                        0.011,
                        0.016,
                        0.021,
                        0.031,
                        0.035,
                        0.032,
                        0.019,
                    ]
                )
            # Fair the whole spiral in space before fitting its section. A
            # guide passes near each knot rather than changing direction on it.
            path = smooth(p, 7)
            window = np.exp(-0.5 * (np.arange(-10, 11) / 3.35) ** 2)
            path = np.column_stack(
                [
                    np.convolve(
                        np.pad(axis, 10, mode="edge"),
                        window / window.sum(),
                        mode="valid",
                    )
                    for axis in path.T
                ]
            )
            frac = np.interp(np.arange(len(path)) / 7, np.arange(len(p)), t)
            tangent = unit(np.gradient(path, axis=0))
            width = unit(np.cross(tangent, [0, 0, 1]))
            depth = np.cross(tangent, width)
            twist = side * (
                0.24
                + 0.645 * np.sin(5.1 * pi * frac + index * 2.4)
                + 0.25 * np.sin(9 * pi * frac + index)
            )
            twist *= 0.23 + 0.77 * np.clip((frac - 0.09) / 0.18, 0, 1)
            lateral = width * np.cos(twist)[:, None] + depth * np.sin(twist)[:, None]
            normal = np.cross(tangent, lateral)
            span = np.interp(
                frac,
                [0, 0.1, 0.33, 0.62, 0.76, 0.93, 1],
                [0.026, 0.039, 0.042, 0.036, 0.029, 0.016, 0.0012],
            )
            # Contract the broad axis only at sharp turns where it would fold
            # through the preceding section. The lip remains round in profile.
            bend = np.abs(np.sum(np.gradient(lateral, axis=0) * tangent, axis=1))
            advance = np.linalg.norm(np.gradient(path, axis=0), axis=1)
            compression = span * bend / np.maximum(advance, 1e-6)
            span /= (1 + (compression / 0.78) ** 4) ** 0.25
            a = np.arange(16) * 2 * pi / 16
            u = np.sin(a)
            v = 0.102 * u + 0.065 * np.tanh(7 * u) + 0.075 * np.cos(a) ** 2
            rings = path[:, None, :] + span[:, None, None] * (
                lateral[:, None, :] * np.cos(a)[None, :, None]
                + normal[:, None, :] * v[None, :, None]
            )
            swept_surface(f, "Spun candy ribbon", mat, rings, path)
            # A second, finer edge peels away around the outermost loop and
            # merges back on the underside, as on the cast double-width turn.
            if (index == 1) != (side > 0):
                continue
            low, high = (0.453, 0.772) if index else (0.622, 0.862)
            active = (frac > low) & (frac < high)
            v = (frac[active] - low) / (high - low)
            bow = (np.sin(pi * v) ** 2)[:, None]
            offset = np.array(
                [side * 0.121, 0.050 if index else 0.028, -0.071 if index else 0.071]
            )
            line = path[active] + bow * offset
            along = unit(np.gradient(line, axis=0))
            outer = unit(np.cross(normal[active], along))
            inner = np.cross(along, outer)
            thin = span[active] * (0.012 + 0.28 * bow[:, 0])
            angle = np.arange(10) * 2 * pi / 10
            tube = line[:, None, :] + thin[:, None, None] * (
                outer[:, None, :] * np.cos(angle)[None, :, None]
                + inner[:, None, :] * np.sin(angle)[None, :, None] * 0.36
            )
            swept_surface(f, "Spun candy ribbon", mat, tube, line)
