"""Hu Tao's garden plinth, carved stone lantern, plume-shaped ghost and plum flowers."""

from math import cos, pi, sin, sqrt

import numpy as np
from build_figures_shapes import smooth, unit
from PIL import Image


def granite_texture(f):
    path = f.temp / "garden-granite.png"
    if path.exists():
        return path
    # Low-frequency mineral patches under a fine salt-and-pepper pigment.
    # Stable local noise keeps repeat builds identical.
    rng = np.random.default_rng(397)
    grain = rng.normal(0, 2.7, (256, 256))
    for side, amplitude in ((8, 7), (32, 3), (85, 3)):
        field = rng.normal(126, 26, (side, side)).clip(0, 255).astype("uint8")
        enlarged = Image.fromarray(field).resize((256, 256), Image.Resampling.BICUBIC)
        grain += (np.asarray(enlarged, dtype=float) - 126) * amplitude / 26
    tile = np.clip(241 + grain, 207, 255).astype("uint8")
    Image.fromarray(tile).convert("RGB").save(path)
    return path


def stone(f, center, radii, height, seed, top):
    """Fractured bedding planes with a broad, load-bearing upper face."""
    x, z = center
    rx, rz = radii
    a = np.arange(11) * 2 * pi / 11
    angles = a + 0.079 * np.sin(a * 3 + seed)
    profile = (
        1 + 0.09 * np.sin(angles * 3 + seed) + 0.06 * np.cos(angles * 5 - 0.34 * seed)
    )
    shelf = 0.045 * np.sin(angles * 2.0 + seed) + 0.028 * np.cos(angles * 5 + seed)
    rings = []
    for r, y, irregular, shift in [
        (0.72, top - height, 0, -0.055),
        (0.96, top - height * 0.8, 0.33, -0.035),
        (1, top - height * 0.47, 0.72, 0),
        (0.87, top - height * 0.18, 0.48, 0.027),
        (0.65, top, 0.12, 0.018),
    ]:
        rings.append(
            np.column_stack(
                (
                    x + rx * r * profile * np.sin(angles) + shift,
                    y + irregular * shelf,
                    z + rz * r * profile * np.cos(angles),
                )
            )
        )
    rings = np.array(rings)
    palette = ["8c8882", "918c86", "938f87", "82807c", "a09b94"]
    mats = [
        f.model.material(
            "Weathered granite " + c, c, roughness=0.90, texture=granite_texture(f)
        )
        for c in palette
    ]

    def facet(points, shade):
        pts = np.asarray(points)
        face = unit(np.cross(pts[1] - pts[0], pts[2] - pts[0]))
        radial = unit(
            (pts - np.array([x, top - height * 0.55, z]))
            / np.array([rx * rx, (0.56 * height) ** 2, rz * rz])
        )
        normals = unit(0.70 * face + 0.30 * radial)
        projection = np.delete(pts, int(np.argmax(np.abs(face))), axis=1) * 0.46 + 0.5
        f.model.groups["Fractured river stones"][mats[shade]].triangle(
            pts, normals, projection
        )

    for k in range(4):
        for j in range(11):
            jj = (j + 1) % 11
            quad = [rings[k, j], rings[k, jj], rings[k + 1, jj], rings[k + 1, j]]
            shade = (j + seed + k) % 3 if k >= 2 else (3 if (j + seed) % 3 else 0)
            facet(quad[:3], shade)
            facet(
                [quad[0], quad[2], quad[3]],
                shade if (j + k) % 4 else (4 if k == 3 else 0),
            )
    for j in range(11):
        facet(
            [rings[-1, (j + 1) % 11], np.array([x, top + 0.004, z]), rings[-1, j]],
            4 if j % 3 else 2,
        )


def lamp(f):
    x, z = -0.55, -0.04
    yaw = 0.64

    def at(u, y, v):
        return np.array(
            [x + cos(yaw) * u + sin(yaw) * v, y, z - sin(yaw) * u + cos(yaw) * v]
        )

    boundary = [
        (-0.90, -1),
        (-1, -0.90),
        (-1, 0.90),
        (-0.90, 1),
        (0.90, 1),
        (1, 0.90),
        (1, -0.90),
        (0.90, -1),
    ]

    # Bottom mortise, flared shoulders and stepped coping are continuous at
    # each joint. Square cut pillars are visible at all four corners.
    def prism(name, color, levels):
        shape = [
            np.array([at(u * r, y, v * r) for u, v in boundary]) for y, r in levels
        ]
        f.surface(name, f.model.material(name, color, roughness=0.82), shape)

    prism(
        "Plinth and mouldings",
        "626267",
        [
            (-0.021, 0.137),
            (0.004, 0.169),
            (0.042, 0.171),
            (0.052, 0.155),
            (0.074, 0.154),
            (0.088, 0.169),
            (0.116, 0.167),
            (0.132, 0.139),
            (0.141, 0.126),
            (0.142, 0.002),
        ],
    )
    prism(
        "Concave lantern shaft",
        "79777b",
        [
            (0.133, 0.114),
            (0.167, 0.123),
            (0.19, 0.107),
            (0.235, 0.091),
            (0.324, 0.08),
            (0.394, 0.085),
            (0.453, 0.097),
            (0.478, 0.124),
            (0.504, 0.123),
        ],
    )
    prism(
        "Window sill",
        "56565c",
        [
            (0.489, 0.103),
            (0.504, 0.15),
            (0.519, 0.16),
            (0.545, 0.16),
            (0.55, 0.149),
            (0.554, 0.142),
            (0.555, 0.004),
        ],
    )
    # Mildly luminous amber paper behind the frame, with a lip above and below.
    paper = f.model.material(
        "Amber lantern paper", "ffcd72", roughness=0.68, glow=[0.12, 0.067, 0.014]
    )
    size = 0.118

    def pane_pos(t, k, y):
        u, v = [(t, size), (size, -t), (-t, -size), (-size, t)][k]
        return at(u, y, v)

    for k in range(4):
        outer = f.model.groups["Four amber panes"][paper]
        outer.quad(
            pane_pos(-size, k, 0.545),
            pane_pos(size, k, 0.545),
            pane_pos(size, k, 0.742),
            pane_pos(-size, k, 0.742),
        )
        for h in (0.569, 0.713):
            pts = [pane_pos(t, k, h) for t in (-size, size)]
            normal = unit(np.mean(pts, axis=0) - np.array([x, h, z]))
            f.stroke(
                "Window frame rails",
                "595555",
                np.array(pts) + 0.006 * normal,
                0.010,
                n=6,
                steps=1,
            )
    for u in (-size, size):
        for v in (-size, size):
            f.stroke(
                "Angled lantern cornerposts",
                "555357",
                [
                    at(u * 0.97, 0.538, v * 0.97),
                    at(u, 0.582, v),
                    at(u * 1.12, 0.736, v * 1.12),
                ],
                [0.021, 0.018, 0.022],
                n=8,
                steps=2,
            )
    prism(
        "Roof beam",
        "666368",
        [(0.723, 0.123), (0.735, 0.157), (0.755, 0.163), (0.76, 0.154)],
    )
    # A four-facet pagoda roof: bowed eaves, raised corners and carved ridge tiles.
    roof = f.model.material("Slate roof", "77757a", roughness=0.79)
    under = f.model.material("Slate underside", "56555a", roughness=0.87)

    def roof_point(face, t, u):
        radius = 0.018 + 0.207 * t
        y = 0.865 - 0.119 * (t**0.60) + 0.064 * (abs(u) ** 2.5) * (t**1.25)
        a, b = [(u, 1), (1, -u), (-u, -1), (-1, u)][face]
        return at(radius * a, y, radius * b)

    for k in range(4):
        patch = np.array(
            [
                [roof_point(k, t, u) for u in np.linspace(-1, 1, 13)]
                for t in np.linspace(0.001, 1, 10)
            ]
        )
        f.surface("Upturned slate eaves", roof, patch, reverse=True, closed=False)
        f.surface("Eave soffits", under, patch - [0, 0.014, 0], closed=False)
        f.stroke("Roof ridge tiles", "868288", patch[:, 0], 0.007, n=7, steps=1)
        f.stroke("Rounded fascia", "625f64", patch[-1], 0.009, n=7, steps=1)
    prism(
        "Pyramid finial",
        "66646a",
        [
            (0.84, 0.028),
            (0.858, 0.045),
            (0.875, 0.033),
            (0.893, 0.021),
            (0.915, 0.020),
            (0.954, 0.002),
        ],
    )


GHOST_PROFILE = [
    (-0.024, 0.037, 0.045, 0.275, -0.085),
    (0.019, 0.101, 0.080, 0.36, -0.073),
    (0.093, 0.139, 0.126, 0.51, -0.061),
    (0.218, 0.195, 0.155, 0.599, -0.042),
    (0.43, 0.229, 0.180, 0.634, -0.040),
    (0.62, 0.232, 0.188, 0.638, -0.055),
    (0.77, 0.215, 0.17, 0.625, -0.059),
    (0.89, 0.151, 0.13, 0.604, -0.066),
    (0.956, 0.072, 0.061, 0.60, -0.07),
    (0.971, 0.004, 0.004, 0.60, -0.07),
]


def ghost(f):
    # The right-of-figure ghost is one domed sweep, curving directly into the
    # rear rock. Profile interpolation is shared with the raised face painting.
    profile = smooth(GHOST_PROFILE, 5)
    front_offset = 0.21
    profile[:, 4] += front_offset
    a = np.arange(48) * 2 * pi / 48
    rings = [
        np.stack((cx + rx * np.sin(a), np.full_like(a, y), cz + rz * np.cos(a)), axis=1)
        for y, rx, rz, cx, cz in profile
    ]
    ivory = f.model.material("Glazed warm porcelain", "fff4e8", roughness=0.45)
    f.surface("Billowing ghost", ivory, rings)
    for s in (-1, 1):
        f.stroke(
            "Tapering ghost sleeves",
            "fff4e8",
            [
                (0.631 + s * 0.162, 0.403, front_offset - 0.038),
                (0.631 + s * 0.222, 0.376, front_offset - 0.030),
                (0.631 + s * 0.289, 0.389, front_offset - 0.01),
                (0.631 + s * 0.344, 0.426, front_offset + 0.012),
            ],
            [0.084, 0.071, 0.043, 0.002],
            [0.062, 0.058, 0.034, 0.002],
            n=16,
            steps=5,
        )

    def front(x, y):
        rx, rz, cx, cz = [
            np.interp(y, profile[:, 0], profile[:, i]) for i in (1, 2, 3, 4)
        ]
        return cz + rz * sqrt(max(0.001, 1 - ((x - cx) / rx) ** 2))

    def paint(name, color, outline):
        # Conform each stroke to the porcelain, including its centre.
        outline = smooth([*outline, outline[0]], 3)[:-1]
        centre = outline.mean(axis=0)
        layers = []
        for r in (0.008, 0.32, 0.71, 1):
            shape = centre + r * (outline - centre)
            layers.append([[x, y, front(x, y) + 0.0035] for x, y in shape])
        f.surface(
            name, f.model.material(name, color, roughness=0.55, double=True), layers
        )

    for s in (-1, 1):
        x = 0.619 + s * 0.095
        paint(
            "Vermilion laughing eyes",
            "b74f51",
            [
                (x - 0.039, 0.720 + s * 0.009),
                (x - 0.028, 0.745 + s * 0.007),
                (x + 0.024, 0.741 - s * 0.006),
                (x + 0.042, 0.729 - s * 0.008),
                (x + 0.035, 0.712 - s * 0.009),
                (x, 0.719),
                (x - 0.032, 0.709 + s * 0.009),
            ],
        )
    paint(
        "Open ghost smile",
        "ce5758",
        [
            (0.551, 0.665),
            (0.581, 0.689),
            (0.61, 0.691),
            (0.634, 0.675),
            (0.661, 0.681),
            (0.685, 0.665),
            (0.684, 0.628),
            (0.662, 0.59),
            (0.626, 0.573),
            (0.584, 0.591),
            (0.562, 0.623),
        ],
    )


def blossoms(f):
    center = np.array([-0.70, -0.195, 0.328])
    axes = np.array([0.277, 0.258, 0.253])
    f.orb("Carved plum thicket", "a5435a", center, axes * 0.90, n=25, rows=16)
    mats = ["bd475e", "d0586d", "df7187", "b23e59", "de6577", "e98492", "cc4e69"]

    def bloom(name, position, normal, r, color, phase):
        ref = [0, 1, 0] if abs(normal[1]) < 0.95 else [0, 0, 1]
        e = unit(np.cross(normal, ref))
        v = np.cross(normal, e)
        material = f.model.material(
            "Plum glaze " + color, color, roughness=0.72, double=True
        )
        for j in range(5):
            a = 2 * pi * j / 5 + phase
            radial = cos(a) * e + sin(a) * v
            side = -sin(a) * e + cos(a) * v
            rows = []
            for t in np.linspace(0.01, 1, 6):
                across = np.linspace(-1, 1, 7)
                width = np.maximum(0.001, np.sin(pi * t * 0.94) ** 0.62) * 0.43
                length = t * (1 - 0.09 * np.exp(-((across / 0.29) ** 2)) * (t**4))
                lift = 0.05 * t + 0.23 * t * t + 0.15 * t * across**2
                rows.append(
                    position
                    + r
                    * (
                        length[:, None] * radial
                        + across[:, None] * width * side
                        + lift[:, None] * normal
                    )
                )
            f.surface(name, material, rows, reverse=True, closed=False)
        f.orb(
            "Plum stamens",
            "c79270",
            position + normal * 0.010,
            (r * 0.13,) * 3,
            n=7,
            rows=4,
        )

    # Golden-angle placement keeps visible petals on the back and the sides.
    for j in range(82):
        h = -0.48 + 1.47 * (j + 0.5) / 82
        a = j * pi * (3 - sqrt(5))
        p = np.array([sqrt(1 - h * h) * cos(a), h, sqrt(1 - h * h) * sin(a)])
        normal = unit(p / axes)
        bloom(
            "Layered plum blossoms",
            center + axes * p,
            normal,
            0.057 + 0.009 * sin(j * 1.73),
            mats[(j * 3) % len(mats)],
            j * 0.9,
        )
    for p, color, size in [
        ((-0.49, 0.44, 0.75), "f6ded8", 0.108),
        ((-0.90, 0.16, 0.34), "f7c6c9", 0.087),
        ((-0.21, 0.87, -0.44), "f1b8bd", 0.078),
    ]:
        p = unit(np.array(p))
        bloom(
            "Pale fallen blossoms",
            center + (axes + 0.028) * p,
            unit(p / axes),
            size,
            color,
            0.41,
        )


def lantern_garden(f):
    # The highest stone meets the supporting shoe just below its sole at y=.08.
    for centre, radii, height, seed, top in [
        ((-0.14, 0.25), (0.32, 0.264), 0.405, 3, 0.086),
        ((-0.54, -0.035), (0.281, 0.26), 0.448, 8, -0.012),
        ((0.30, -0.13), (0.394, 0.34), 0.395, 12, -0.026),
        ((0.37, 0.123), (0.253, 0.227), 0.366, 9, -0.011),
        ((0.51, 0.15), (0.278, 0.291), 0.363, 6, -0.079),
        ((-0.09, -0.30), (0.320, 0.24), 0.388, 11, -0.06),
        ((0.062, 0.512), (0.243, 0.177), 0.221, 4, -0.219),
        ((-0.42, 0.30), (0.235, 0.213), 0.228, 2, -0.181),
        ((0.67, -0.28), (0.17, 0.17), 0.21, 5, -0.201),
    ]:
        stone(f, centre, radii, height, seed, top)
    for name, col, y, rx, rz in [
        ("Blue glass foot", "69a9b5", -0.472, 0.938, 0.625),
        ("Waterline facet", "8ec0cd", -0.448, 0.964, 0.642),
        ("Shallow water surface", "95c6cf", -0.431, 0.96, 0.641),
    ]:
        f.loft(
            name,
            col,
            [
                (y, 0.003, 0.003, 0.055, -0.035),
                (y, rx * 0.991, rz * 0.991, 0.055, -0.035),
                (y + 0.008, rx, rz, 0.055, -0.035),
                (y + 0.019, rx * 0.991, rz * 0.991, 0.055, -0.035),
                (y + 0.020, 0.003, 0.003, 0.055, -0.035),
            ],
            n=72,
            metal=0.15,
        )
    lamp(f)
    ghost(f)
    blossoms(f)
