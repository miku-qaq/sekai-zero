"""Edition-specific robes, folded silk and jewelry. Coordinates before waist fitting."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import hair_finish, ribbon
from build_figures_shapes import smooth, unit


def _drop(f, *names):
    for key in names:
        f.model.groups.pop(key, None)


def _trim(f, group, points, paint="d5b372", width=0.007, metal=0.4):
    f.stroke(group, paint, points, width, n=7, steps=2, metal=metal)


def _ribbon(f, key, path, sizes, color, edge, angle=0, twist=1.2):
    # A shallow channel section gives each side a separate glint as it twists.
    points = smooth(path, 6)
    tangent = unit(np.gradient(points, axis=0))
    side = unit(np.cross(tangent, [0, 0, 1]))
    normal = np.cross(tangent, side)
    t = np.linspace(0, 1, len(points))[:, None]
    a = angle + twist * t
    x = side * np.cos(a) + normal * np.sin(a)
    y = normal * np.cos(a) - side * np.sin(a)
    w = smooth(sizes, 6)[:, None]
    cols = np.linspace(-1, 1, 9)
    strip = np.stack(
        [points + w * (u * x + (0.29 * u * u + 0.04 * cos(7 * u)) * y) for u in cols],
        axis=1,
    )
    # Adjacent bands share actual edge vertices to avoid overlaps and moire.
    bands = [(0, 8, color)] if isinstance(color, str) else color
    for left, right, shade in bands:
        panel = strip[:, left : right + 1]
        f.surface(key, f.material(shade), panel, closed=False)
        f.surface(
            key,
            f.material(shade),
            panel - 0.004 * y[:, None, :],
            closed=False,
            reverse=True,
        )
    for i in (0, -1):
        f.stroke(key, edge, strip[:, i], 0.0038, n=6, steps=1, metal=0.23)


def _bell(f, side, color, trim, shape, lining):
    """Sleeves follow the actual elbow bend and turn inward at the wrist."""
    e, w = map(np.asarray, f.pose[2 if side < 0 else 3])
    start = np.array([side * 0.265, 2.245, 0])
    axis = unit(w - e)
    # Carry the actual wrist into the sleeve, behind the hollow cuff.
    f.stroke(
        "Arms",
        "ffe2d2",
        [w - 0.124 * axis, w - 0.067 * axis, w - 0.028 * axis, w + 0.012 * axis],
        [0.059, 0.047, 0.04, 0.034],
        n=18,
    )
    bend = unit(np.cross(e - start, axis))
    route = smooth(
        [
            start,
            start * 0.62 + e * 0.38,
            start * 0.2 + e * 0.8,
            e * 0.81 + w * 0.19,
            e * 0.5 + w * 0.5,
            w - 0.044 * axis,
            w - 0.018 * axis,
            w - 0.011 * axis,
            w - 0.034 * axis,
            w - 0.105 * axis,
        ],
        4,
    )
    radii = smooth([0.108, 0.106, 0.103, *shape, shape[-1] - 0.011, 0.058], 4)
    a = np.arange(32) * pi / 16
    rows = []
    for j, (point, r) in enumerate(zip(route, radii)):
        u = unit(
            np.cross(axis if j >= 19 else route[j + 1] - route[max(0, j - 1)], bend)
        )
        v = bend
        fold = r * (
            1 + 0.032 * np.cos(6 * a + 0.35 * j) + 0.027 * np.sin(3 * a - 0.12 * j)
        )
        rows.append(
            point + np.outer(fold * np.cos(a), u) + np.outer(fold * np.sin(a), v)
        )
    rows = np.array(rows)
    # cross(axis, bend) x bend points back along the sleeve.
    for l, h, tint in [
        (0, 17, color),
        (17, 18, trim),
        (18, 19, color),
        (19, 21, trim),
        (21, 26, color),
        (26, 28, trim),
        (28, 36, lining),
    ]:
        f.surface(
            "Turned brocade sleeves", f.material(tint), rows[l : h + 1], reverse=True
        )


def _roxy(f):
    _drop(f, "Set-in sleeve heads", "Arms")
    _drop(
        f,
        "Draped sleeves",
        "Sleeve facings",
        "Tunic lacing",
        "Mage staff",
        "Front piping",
        "Buttons",
        "Waistband",
        "Ochre lapels",
        "Turned cuffs",
        "Stockings and boot shafts",
        "Standing collar",
    )
    f.loft(
        "High linen bib",
        "f2e7d5",
        [
            (2.15, 0.178, 0.184),
            (2.22, 0.163, 0.157),
            (2.285, 0.114, 0.115),
            (2.35, 0.106, 0.101),
        ],
        n=36,
    )
    # Lift and swing both braids clear of the palm. All braid details receive
    # the same continuous shear, including the inverse-transpose for normals.
    for name, materials in f.model.groups.items():
        if not any(word in name for word in ("plait", "Braid ribbons")):
            continue
        for item in materials.values():
            xyz = np.asarray(item.vertices)
            t = np.clip((-xyz[:, 0] - 0.278) / 0.56, 0, 1)
            w = t * t * (3 - 2 * t)
            zshift = np.array([-0.172, 0.047, -0.095])
            xyz[:, :3] += w[:, None] * zshift
            g = -6 * t * (1 - t) / 0.56
            xyz[:, 3] -= g * (xyz[:, 3:6] @ zshift) / (1 + g * zshift[0])
            xyz[:, 3:6] = unit(xyz[:, 3:6])
            item.vertices = xyz.tolist()
    # A separate slate inset on top of the tunic clears the original skirt pleats.
    rows = []
    for y, r, z in [
        (2.17, 0.104, 0.209),
        (2.03, 0.114, 0.201),
        (1.82, 0.118, 0.179),
        (1.7, 0.126, 0.211),
        (1.53, 0.126, 0.253),
        (1.46, 0.124, 0.286),
    ]:
        rows.append(
            [
                (r * u, y + 0.06 * u * u * (y < 1.5), z - 0.028 * u * u)
                for u in np.linspace(-1, 1, 19)
            ]
        )
    rows = np.array(rows)
    f.surface(
        "Slate centre apron", f.material("737387"), rows, reverse=True, closed=False
    )
    for side in (-1, 1):
        _bell(f, side, "e2d2b6", "584648", [0.096, 0.086, 0.083, 0.08, 0.077], "483641")
        edge = rows[:, 0 if side < 0 else -1] + [0, 0, 0.005]
        _trim(f, "Sapphire edging", edge, "455376", 0.016, 0.05)
        _trim(
            f, "Sapphire edging", edge + [side * 0.004, 0, 0.012], "8caad6", 0.008, 0.18
        )
        for y, z in [(2.225, 0.155), (2.142, 0.192)]:
            f.orb(
                "Dark coat studs",
                "423442",
                (side * 0.085, y, z),
                (0.022, 0.023, 0.015),
                n=10,
                rows=6,
                metal=0.34,
            )
        f.orb(
            "Set-in sleeve heads",
            "bc8c44",
            (side * 0.239, 2.244, 0),
            (0.136, 0.118, 0.118),
            n=18,
        )
        # Curved yoke hem swept up towards the arm with a broad cream turnback.
        rails = [
            (0.106, 2.306, 0.104, 0.13),
            (0.108, 2.19, 0.189, 0.206),
            (0.12, 2.048, 0.19, 0.24),
            (0.151, 1.943, 0.177, 0.245),
            (0.219, 1.981, 0.15, 0.21),
            (0.30, 2.065, 0.122, 0.15),
            (0.332, 2.172 + 0.112 * side, 0.129, 0.066),
        ]
        a = smooth(rails, 5)
        bands = []
        for t in (0, 0.069, 0.184, 0.247, 0.7, 1):
            bands.append(
                [
                    (
                        side * (x + t * (0.177 - x) * 0.7),
                        y + t * w,
                        z - 0.026 * t + 0.028 * sin(pi * t),
                    )
                    for x, y, z, w in a
                ]
            )
        for i, col in enumerate(("643f31", "f0d7ab", "875126", "b58037", "be904f")):
            f.surface(
                "Double faced shoulder cape",
                f.material(col),
                bands[i : i + 2],
                reverse=side < 0,
                closed=False,
            )
        knee, ankle = map(np.array, f.pose[int(side > 0)])
        axis = unit(knee - ankle)
        top = ankle + (knee - ankle) * 0.625
        a = np.arange(44) * 2 * pi / 44
        x = unit(np.cross(axis, [0, 0, 1]))
        z = np.cross(x, axis)
        field = np.outer(np.sin(a), x) + np.outer(np.cos(a), z)
        shell = []
        for t, r in [
            (0, 0.064),
            (0.11, 0.093),
            (0.17, 0.099),
            (0.21, 0.085),
            (0.35, 0.103),
            (0.41, 0.095),
            (0.63, 0.106),
            (0.88, 0.122),
            (1, 0.122),
            (1.02, 0.108),
            (1, 0.082),
        ]:
            notch = (1 - np.abs(np.sin(a)) ** 0.77) * np.clip(np.cos(a), 0, 1)
            shell.append(
                ankle
                + (top - ankle) * t
                + field * r
                - np.outer(notch, axis) * 0.123 * t**3
            )
        f.surface("Turned ivory gaiters", f.material("f2e4d2"), shell)
        f.surface(
            "Dark boot gussets",
            f.material("463740"),
            [
                shell[-1],
                top + 0.106 * axis + 0.081 * field,
                top + 0.123 * axis + 0.077 * field,
            ],
        )
        _trim(
            f, "Turned boot piping", np.vstack([shell[8], shell[8][0]]), "bf9565", 0.006
        )
        _trim(f, "Shoulder bias", np.asarray(bands[0]), "754835", 0.009, 0.08)
    for y, z in [(2.225, 0.17), (2.142, 0.209), (1.88, 0.181), (1.809, 0.19)]:
        w = 0.091 if y > 2 else 0.144
        _trim(
            f,
            "Coat fastenings",
            [(-w, y, z - 0.013), (0, y - 0.012, z), (w, y, z - 0.013)],
            "70635b" if y > 2 else "c8a455",
            0.008,
        )
    # Split ivory tails of the tunic flank the inset, with a detached lower trim.
    for sign in (-1, 1):
        outer = []
        for yy, zz, rin, rout in [
            (2.04, 0.18, 0.136, 0.204),
            (1.90, 0.173, 0.131, 0.208),
            (1.78, 0.181, 0.134, 0.219),
            (1.64, 0.219, 0.137, 0.271),
            (1.53, 0.255, 0.14, 0.28),
            (1.47, 0.268, 0.13, 0.277),
        ]:
            outer.append(
                [
                    (
                        sign * (rin + (rout - rin) * q),
                        yy + 0.049 * q * (yy < 1.5),
                        zz - 0.089 * q**1.35,
                    )
                    for q in np.linspace(0, 1, 10)
                ]
            )
        f.surface(
            "Ivory tunic turnback",
            f.material("f2e4cf"),
            outer,
            reverse=sign > 0,
            closed=False,
        )
        _trim(f, "Tunic lining", outer[-1], "b2906e", 0.006)
    for y, r in [(3.079, 0.287), (3.131, 0.277)]:
        f.loop(
            "Woven hatband",
            "f4e1c0",
            (-0.005, y, -0.031),
            (r, 0, 0),
            (0, 0.009, r * 0.877),
            0.012,
            n=45,
        )
    # Keep the lower end at the closed palm, clear of the raised forearm.
    f.stroke(
        "Mage staff",
        "71534c",
        [(0.928, 2.77, 0.079), (1.301, 3.108, 0.046)],
        0.023,
        n=14,
        steps=1,
    )
    # Glazed, flared silk petals curl out beyond the hand on the raised side.
    _drop(f, "Pale crescent finial")
    p = np.array([1.30, 3.11, 0.045])
    axis = unit(np.array([0.46, 0.41, -0.035]))
    for i in range(3):
        a = i * 2 * pi / 3
        out = np.array([-sin(a) * 0.65, sin(a) * 0.75, cos(a)])
        _ribbon(
            f,
            "Pale crescent finial",
            [
                p - axis * 0.08,
                p + 0.066 * axis + out * 0.09,
                p + 0.217 * axis + out * 0.13,
                p + 0.305 * axis + out * 0.21,
                p + 0.301 * axis + out * 0.29,
            ],
            [0.02, 0.047, 0.058, 0.078, 0.006],
            "fbf0e6",
            "e9cea8",
            0.28 + i * 0.64,
            -1.25,
        )
    for t in (-0.185, -0.145, -0.121, -0.087):
        f.stroke(
            "Staff collar",
            "b5925d",
            [p + t * axis, p + (t + 0.015) * axis],
            0.034,
            n=14,
            metal=0.51,
        )
    f.stroke(
        "Staff crystal",
        "4279a6",
        [p, p + 0.102 * axis, p + 0.20 * axis],
        [0.009, 0.043, 0.002],
        n=6,
        steps=1,
        metal=0.31,
    )


def _shrine(f):
    _drop(
        f,
        "Arched halo windows",
        "Aureole tracery",
        "Gilded pedestal volutes",
        "Seafoam ribbon",
        "Seafoam ribbon selvage",
        "Scalloped silk hem",
    )
    # Solid, trumpet-ended fretwork on a deep backing ring. Scallops are true
    # apertures with an uninterrupted rim, visible in profile and from behind.
    p = np.array([0, 2.83, -0.42])
    for k in range(22):
        a = 2 * pi * k / 22
        r = np.array([cos(a), sin(a), 0])
        s = np.array([-sin(a), cos(a), 0])
        bands = []
        for radius, w in (
            (0.436, 0.029),
            (0.492, 0.036),
            (0.503, 0.046),
            (0.65, 0.046),
            (0.722, 0.048),
            (0.75, 0.055),
            (0.768, 0.066),
            (0.785, 0.108),
            (0.803, 0.116),
            (0.815, 0.117),
        ):
            v = p + radius * r
            bands.append(
                [
                    v + du * w * s + [0, 0, dz]
                    for du, dz in (
                        (-1, -0.012),
                        (-0.92, -0.022),
                        (0.92, -0.022),
                        (1, -0.012),
                        (1, 0.012),
                        (0.92, 0.022),
                        (-0.92, 0.022),
                        (-1, 0.012),
                    )
                ]
            )
        f.surface("Aureole tracery", f.material("dbc58b", 0.49), bands)
        _trim(
            f,
            "Aureole tracery",
            [p + t * r + [0, 0, 0.022] for t in (0.51, 0.59, 0.72)],
            "f5e3b2",
            0.005,
        )
    for side in (-1, 1):
        # Shoulder frills taper in from the white silk, wrapping the upper bust.
        _ribbon(
            f,
            "Draped shoulder flounces",
            [
                (0, 2.189, 0.193),
                (side * 0.116, 2.192, 0.182),
                (side * 0.208, 2.18, 0.162),
                (side * 0.292, 2.22, 0.086),
                (side * 0.381, 2.186, 0.03),
            ],
            [0.028, 0.047, 0.055, 0.051, 0.022],
            "f7efea",
            "e8d9be",
            0.05,
            -side * 0.72,
        )
        if side == 1:
            for j in range(4):
                _ribbon(
                    f,
                    "Bias-cut silk folds",
                    [
                        (-0.181, 1.84 - 0.078 * j, 0.103),
                        (-0.117, 1.807 - 0.078 * j, 0.143),
                        (-0.05, 1.735 - 0.067 * j, 0.17),
                        (0.141, 1.633 - 0.067 * j, 0.177),
                        (0.259, 1.529 - 0.068 * j, 0.079),
                    ],
                    [0.004, 0.019, 0.027, 0.021, 0.006],
                    "f8f2ed",
                    "ede3da",
                    0.21,
                    0.41,
                )
        for j in range(2):
            _ribbon(
                f,
                "Wind lifted shrine sleeves",
                [
                    (side * 0.319, 2.203, 0.032),
                    (side * 0.414, 1.921, 0.05),
                    (side * 0.53, 1.55, -0.033),
                    (side * (0.651 + j * 0.072), 1.22, 0.006),
                    (side * (0.79 + j * 0.077), 0.91, 0.132),
                    (side * (0.598 + j * 0.11), 0.721, 0.236),
                    (side * 0.517, 0.568, 0.19),
                ],
                [0.059, 0.071, 0.102, 0.112, 0.081, 0.067, 0.005],
                "f8faf8",
                "d2e1dc",
                j * 0.65,
                side * 3.7,
            )
        for j in range(2):
            path = []
            for t in np.linspace(0, 1, 31):
                a = t * 2.5 * pi + j * pi
                path.append(
                    [
                        side
                        * (
                            0.421
                            + 0.123 * sin(pi * t)
                            + 0.193 * cos(a) * sin(pi * t) ** 0.68
                        ),
                        0.042 + 0.51 * t,
                        0.019 + 0.21 * sin(a) * sin(pi * t) ** 0.72,
                    ]
                )
            f.stroke(
                "Cast gilt base scrolls",
                "c6aa74",
                path,
                [0.009 + 0.024 * sin(t * pi) ** 0.6 for t in np.linspace(0, 1, 31)],
                0.014,
                steps=1,
                n=10,
                metal=0.53,
            )
        _trim(
            f,
            "Cast gilt base scrolls",
            [
                (side * 0.486, 0.121, 0.095),
                (side * 0.623, 0.43, 0.036),
                (side * 0.653, 0.73, 0.087),
                (side * 0.735, 1.043, 0.147),
                (side * 0.655, 1.247, 0.082),
            ],
            "d4b476",
            [0.027, 0.023, 0.013, 0.021, 0.004],
        )
    # A crest folds around the foremost shoe instead of allowing its toe to
    # project through the blue water of the sculpted base.
    for j in range(3):
        path = [
            (-0.316, 0.185, 0.051),
            (-0.233, 0.153, 0.26),
            (-0.131, 0.128 + 0.047 * j, 0.387),
            (0.047, 0.172 + 0.057 * j, 0.41),
            (0.251, 0.276 + 0.072 * j, 0.359),
            (0.328, 0.387 + 0.082 * j, 0.233),
            (0.386, 0.541 + 0.061 * j, 0.144),
        ]
        f.stroke(
            "Foaming crest",
            "2eafbd",
            path,
            [0.042, 0.059, 0.07, 0.065, 0.048, 0.035, 0.001],
            0.036,
            n=10,
            steps=4,
            tip="e7f7ed",
        )
    for j in range(5):
        a0 = 2 * pi * j / 5
        ts = np.linspace(0, 1, 10)
        path = [
            [
                (0.24 + 0.423 * t) * cos(a0 + 3.0 * t),
                0.135 + 0.654 * t + 0.099 * sin(pi * t),
                (0.194 + 0.31 * t) * sin(a0 + 3.0 * t),
            ]
            for t in ts
        ]
        f.stroke(
            "Breaking jade surf",
            "50bfce",
            path,
            0.013 + 0.116 * np.sin(pi * ts) ** 0.68,
            0.033,
            n=13,
            steps=4,
            tip="eaf8ed",
        )
        _ribbon(
            f,
            "Foaming wave edges",
            path,
            0.007 + 0.066 * np.sin(pi * ts) ** 0.72,
            "dcf6ed",
            "f9ffff",
            j * 0.53,
            2.17,
        )


def _flower(f, group, p, r, paint="c44752", count=5):
    p = np.asarray(p)
    for k in range(count):
        a = 2 * pi * k / count
        d = np.array([sin(a), cos(a), 0])
        v = np.array([cos(a), -sin(a), 0])
        path = [
            p + r * (t * d + np.array([0, 0, z]))
            for t, z in ((0.05, 0), (0.43, 0.13), (0.77, 0.15), (0.95, 0.23), (1, 0.28))
        ]
        f.stroke(
            group,
            paint,
            path,
            r * np.array([0.064, 0.26, 0.294, 0.201, 0.01]),
            r * np.array([0.064, 0.105, 0.101, 0.07, 0.009]),
            n=8,
            steps=2,
            ref=v,
        )
    f.orb(
        group,
        "ecc68b",
        p + [0, 0, 0.012],
        (r * 0.19, r * 0.19, 0.012),
        n=9,
        rows=5,
        metal=0.36,
    )


def _hutao(f):
    from copy import copy

    from build_figures_anatomy import hand

    # The two palms have independent poses. Curve the right fingertips into
    # the palm, with the knuckles just above the sleeve braid.
    _drop(
        f, "Articulated palms", "Finger joints", "Opposing thumbs", "Natural nail beds"
    )
    hand(f, -1, *map(np.asarray, f.pose[2]))
    grip = copy(f)
    grip.num = 13
    elbow, wrist = map(np.array, f.pose[3])
    hand(grip, 1, elbow - [0, 0.089, 0], wrist + [0, 0.012, 0.022])
    glaze = hair_finish(f, "a5564c")
    for side in (-1, 1):
        for j in range(2):
            path = [
                (0.21 * side, 2.731, -0.199),
                (0.365 * side, 2.59, -0.29),
                (0.572 * side, 2.50 - j * 0.083, -0.361),
                (0.801 * side, 2.46 - 0.09 * j, -0.337),
                (0.932 * side, 2.271 - 0.114 * j, -0.28),
                (0.871 * side, 2.037 - 0.089 * j, -0.274),
                (0.706 * side, 1.957 - 0.103 * j, -0.197),
                (0.636 * side, 2.069 - 0.122 * j, -0.162),
            ]
            if side < 0:
                path = [
                    (x, y - 0.41 * t, z - 0.039 * t)
                    for t, (x, y, z) in zip(np.linspace(0, 1, len(path)), path)
                ]
            ribbon(
                f,
                "Low tied lengths",
                glaze,
                path,
                [0.024, 0.048, 0.058, 0.064, 0.047, 0.038, 0.016, 0.001],
                roll=0.49 * side + j * 0.43,
                camber=0.46,
            )

    _drop(
        f,
        "Front piping",
        "Standing collar",
        "Buttons",
        "Draped sleeves",
        "Sleeve facings",
        "Arms",
        "Turned cuffs",
        "Stockings and boot shafts",
    )
    f.loft(
        "Carmine mandarin collar",
        "a43743",
        [
            (2.228, 0.218, 0.16),
            (2.27, 0.148, 0.138),
            (2.302, 0.119, 0.118),
            (2.363, 0.114, 0.109),
        ],
        n=30,
    )
    # Inlaid talisman and the arched stems of the plum blossom corsage rotate
    # in the exact head coordinate frame, independent of the wind-blown hair.
    f.panel(
        "Hat talisman",
        "453340",
        [
            (-0.055, 3.22, 0.221),
            (0, 3.25, 0.222),
            (0.055, 3.22, 0.221),
            (0.051, 3.138, 0.239),
            (-0.05, 3.138, 0.239),
        ],
        0.005,
    )
    for side in (-1, 1):
        _trim(
            f,
            "Hat talisman",
            [
                (0, 3.213, 0.233),
                (side * 0.036, 3.197, 0.241),
                (side * 0.021, 3.175, 0.244),
                (0, 3.192, 0.246),
                (0, 3.146, 0.25),
            ],
            "efd696",
            0.0065,
        )
        for k in range(2):
            q = side * (0.035 + 0.03 * k)
            _trim(
                f,
                "Cinnabar lapel",
                [
                    (q, 2.322, 0.106),
                    (side * 0.073, 2.27, 0.133),
                    (side * 0.135, 2.209, 0.146),
                    (side * 0.189, 2.176, 0.125),
                ],
                "8b3544" if k == 0 else "cd9655",
                0.011 if k == 0 else 0.005,
                0.3,
            )
        _bell(f, side, "42303e", "b6895c", [0.121, 0.128, 0.15, 0.163, 0.158], "892f3c")
        knee, ankle = map(np.array, f.pose[int(side > 0)])
        axis = unit(knee - ankle)
        top = 0.585 * knee + 0.415 * ankle
        f.stroke(
            "Pearl white stockings",
            "eeeae7",
            [
                ankle - 0.044 * axis,
                ankle,
                ankle * 0.65 + top * 0.35,
                top - 0.08 * axis,
                top,
            ],
            [0.043, 0.059, 0.074, 0.089, 0.093],
            n=22,
        )
        f.stroke(
            "Cinnabar stocking ribbons",
            "b63745",
            [top - 0.047 * axis, top - 0.014 * axis, top - 0.011 * axis],
            [0.093, 0.095, 0.091],
            n=22,
            steps=1,
        )
        _trim(
            f,
            "Swept coat piping",
            [
                (side * 0.19, 2.03, 0.108),
                (side * 0.158, 1.924, 0.114),
                (side * 0.122, 1.81, 0.144),
                (side * 0.04, 1.724, 0.184),
                (side * 0.145, 1.585, 0.169),
                (side * 0.251, 1.498, 0.099),
            ],
            "c79d69",
            0.009,
        )
        _trim(
            f,
            "Looped silk belt",
            [
                (0, 1.711, 0.175),
                (side * 0.103, 1.696, 0.176),
                (side * 0.214, 1.754, 0.085),
                (side * 0.217, 1.79, -0.015),
            ],
            "ead3ad",
            0.012,
        )
        # Two articulated pendants touch the brocade belt at the hip.
        p = np.array([side * 0.199, 1.73, 0.107])
        _trim(
            f,
            "Bronze pendants",
            [p, p + [side * 0.088, -0.032, 0.061], p + [side * 0.128, -0.133, 0.1]],
            "ac804d",
            0.009,
        )
        f.gem("Bronze pendants", p + [side * 0.128, -0.15, 0.105], 0.056, "d7ae6c")
    _flower(f, "Stocking blossom", (0.301, 1.141, 0.069), 0.071, "cb4144")
    _flower(f, "Cinnabar waist seal", (0, 1.725, 0.195), 0.079, "a53b48", 6)
    f.gem("Gold collar seal", (0, 2.256, 0.177), 0.049, "d4a460")
    for k in range(3):
        _trim(
            f,
            "Hat talisman",
            [
                (0.122, 3.07, 0.174),
                (0.224, 3.135, 0.139),
                (0.344, 3.168, 0.074),
                (0.409 + k * 0.018, 3.24 - k * 0.093, 0.054),
            ],
            "734247",
            0.009,
            0,
        )
    for k, position in enumerate(
        [(0.371, 3.202, 0.088), (0.436, 3.078, 0.065), (0.293, 3.105, 0.141)]
    ):
        _flower(f, "Hat talisman", position, [0.048, 0.04, 0.058][k], "da4554")
    _ribbon(
        f,
        "Hat talisman",
        [
            (0.236, 3.1, 0.056),
            (0.342, 3.04, -0.033),
            (0.434, 2.979, -0.109),
            (0.556, 3.013, -0.155),
            (0.569, 3.047, -0.163),
        ],
        [0.026, 0.029, 0.022, 0.016, 0.003],
        "743246",
        "c37660",
        0.25,
        1.78,
    )
    for sign in (-1, 1):
        _ribbon(
            f,
            "Trailing ivory sash",
            [
                (sign * 0.18, 1.758, -0.061),
                (0.245, 1.702 - 0.042 * sign, -0.077),
                (0.484, 1.706 - 0.061 * sign, -0.199),
                (0.729, 1.649 + 0.098 * sign, -0.26),
                (0.961, 1.358 + 0.098 * sign, -0.312),
                (0.892, 1.214 + 0.098 * sign, -0.305),
                (0.73, 1.279 + 0.098 * sign, -0.255),
            ],
            [0.05, 0.047, 0.051, 0.064, 0.053, 0.072, 0.008],
            "ecdac2" if sign > 0 else "a44147",
            "d9b36f",
            0.79,
            0.94,
        )


def _tokoyo(f):
    _drop(
        f,
        "Draped sleeves",
        "Sleeve facings",
        "Arms",
        "Hair ornaments",
        "Parasol shaft",
        "Buttons",
        "Front piping",
        "Waistband",
        "Flower petals",
        "Flower centres",
    )
    # Let the opening of the coat start behind the forward leg. The previous
    # nearly flat edge emerged halfway through the knee on the leading side.
    for name, materials in f.model.groups.items():
        if "cut coat" not in name and name != "Layered haori collar":
            continue
        for item in materials.values():
            xyz = np.asarray(item.vertices)
            x, y, z = xyz[:, :3].T
            offset = 0.154 * np.exp(
                -(((x + 0.228) / 0.236) ** 2)
                - ((y - 0.845) / 0.56) ** 2
                - ((z - 0.20) / 0.46) ** 2
            )
            gradient = (
                -2
                * offset[:, None]
                * (xyz[:, :3] - [-0.228, 0.845, 0.20])
                / [0.236**2, 0.56**2, 0.46**2]
            )
            xyz[:, 2] += offset
            xyz[:, 3:6] -= gradient * (xyz[:, 5] / (1 + gradient[:, 2]))[:, None]
            xyz[:, 3:6] = unit(xyz[:, 3:6])
            item.vertices = xyz.tolist()
    # The parasol shaft crosses the curved palm just beyond the cuff.
    tip = np.array([0.12, 2.70, -0.55]) + 0.19 * 0.78 * unit(
        np.cross([1, 0.08, 0.02], [-0.08, 0.93, 0.36])
    )
    palm = np.array([-0.412, 2.444, 0.321])
    direction = unit(palm - tip)
    f.stroke(
        "Parasol shaft",
        "8a5940",
        [tip, palm, palm + 0.26 * direction],
        0.016,
        n=14,
        steps=1,
    )
    f.stroke(
        "Parasol grip detail",
        "502f32",
        [palm - 0.081 * direction, palm + 0.24 * direction],
        0.023,
        n=14,
    )
    for t in (-0.085, 0.136, 0.161, 0.249):
        f.stroke(
            "Parasol ferrules",
            "c79e61",
            [palm + t * direction, palm + (t + 0.015) * direction],
            0.026,
            n=14,
            metal=0.58,
        )
    for side in (-1, 1):
        _bell(
            f, side, "eee9dd", "31635f", [0.106, 0.102, 0.085, 0.075, 0.074], "413547"
        )
        # A crescent-shaped ribbon is folded into the side bun, with small
        # beads suspended off the outer comb. The shared name follows the head.
        _flower(f, "Cherry charms", (side * 0.26, 2.916, 0.212), 0.087, "b98748", 8)
        _flower(f, "Cherry charms", (side * 0.209, 2.989, 0.25), 0.064, "b43a39")
        _flower(f, "Cherry charms", (side * 0.285, 3.035, 0.144), 0.072, "f7e4ca", 7)
        _trim(
            f,
            "Cherry charms",
            [
                (side * 0.206, 2.97, 0.187),
                (side * 0.318, 2.947, 0.115),
                (side * 0.354, 2.888, 0.072),
                (side * 0.358, 2.747, 0.101),
            ],
            "b99250",
            0.005,
        )
        for k in range(4):
            f.orb(
                "Cherry charms",
                "e0ad61",
                (side * 0.358, 2.866 - 0.039 * k, 0.079 + 0.007 * k),
                (0.012, 0.018, 0.012),
                n=8,
                rows=5,
                metal=0.55,
            )
        _trim(
            f,
            "Obi cord",
            [
                (0, 1.81, 0.181),
                (side * 0.111, 1.811, 0.145),
                (side * 0.209, 1.823, 0.039),
                (side * 0.191, 1.836, -0.081),
                (side * 0.052, 1.86, -0.166),
            ],
            "c34847",
            0.012,
        )
        # White tabi with a deep plum strap, visible over each dark geta.
        knee, ankle = map(np.array, f.pose[int(side > 0)])
        axis = unit(knee - ankle)
        f.stroke(
            "Split toe socks",
            "f6f1ec",
            [ankle - 0.048 * axis, ankle, ankle + 0.036 * axis, ankle + 0.073 * axis],
            [0.054, 0.058, 0.059, 0.05],
            n=22,
        )
        _trim(
            f,
            "Geta thong",
            [
                ankle + [-0.057, -0.037, 0.12],
                ankle + [0, 0.012, 0.076],
                ankle + [0.062, -0.037, 0.115],
            ],
            "2e2638",
            0.014,
            0.1,
        )
    _ribbon(
        f,
        "Layered silk sleeve bands",
        [
            (0.013, 2.210, 0.35),
            (0.198, 2.021, 0.436),
            (0.51, 1.845, 0.438),
            (0.862, 1.733, 0.377),
            (1.254, 1.721, 0.182),
            (1.489, 1.841, -0.1),
            (1.47, 1.941, -0.195),
        ],
        [0.064, 0.092, 0.137, 0.129, 0.094, 0.048, 0.004],
        [(0, 1, "236962"), (1, 2, "a44c62"), (2, 3, "382e3f"), (3, 8, "f3eee4")],
        "d3b07c",
        -0.14,
        0.73,
    )
    for k in range(3):
        _ribbon(
            f,
            "Trailing kimono cords",
            [
                (-0.086, 2.206, 0.387),
                (0.255, 2.112 + 0.094 * k, 0.423),
                (0.606, 2.029 + 0.092 * k, 0.39),
                (0.858, 2.135 + 0.05 * k, 0.299),
                (0.636, 2.271 + 0.061 * k, 0.139),
                (0.358, 2.284 + 0.024 * k, 0.065),
            ],
            [0.009, 0.014, 0.014, 0.013, 0.01, 0.004],
            ("3e607f", "b6667e", "e1b560")[k],
            ("517496", "d39795", "efdc9c")[k],
            0,
            1.83,
        )
    # A loose lining lifted by the same gust as the hair extends the back hem.
    for k in range(3):
        _ribbon(
            f,
            "Wind lifted haori lining",
            [
                (0.097, 1.837, -0.076),
                (0.34, 1.374, -0.265),
                (0.633, 0.984, -0.346),
                (0.964, 0.634, -0.352),
                (1.407, 0.414 + 0.086 * k, -0.352),
                (1.73, 0.497 + 0.099 * k, -0.34),
                (1.774, 0.705 + 0.103 * k, -0.336),
                (1.669, 0.788 + 0.114 * k, -0.324),
            ],
            [0.081, 0.131, 0.17, 0.188, 0.182, 0.123, 0.069, 0.003],
            ("403242", "ede6da", "e7d8b8")[k],
            "c4a06b",
            0.55 * k,
            1.32,
        )
    # Offset split ends use the same longitudinal glaze as the underlying locks.
    glaze = hair_finish(f, "e6dfba")
    for k, (xx, yy, turn) in enumerate(
        [
            (1.83, 2.3, 0.1),
            (2.257, 2.744, -0.035),
            (1.97, 2.12, 0.146),
            (1.906, 2.703, 0.07),
        ]
    ):
        z = 0.154 - 0.091 * k
        path = [
            (0.385, 2.61, -0.214),
            (0.711, 2.219, -0.204),
            (0.965, 2.108, z - 0.154),
            (1.355, 2.094 + 0.052 * k, z),
            (1.56 + (xx - 1.8) * 0.46, 2.135 + (yy - 2.108) * 0.44, z - 0.021),
            (xx - 0.184, yy - 0.098, z - 0.04),
            (xx, yy, z - 0.094),
            (xx + turn, yy - 0.092, z - 0.131),
            (xx + turn - 0.082, yy - 0.19, z - 0.177),
        ]
        ribbon(
            f,
            "Windswept kimono tresses",
            glaze,
            path,
            [0.029, 0.048, 0.062, 0.056, 0.047, 0.032, 0.019, 0.01, 0.001],
            roll=0.19 * k,
            camber=0.41,
        )


def refine(f):
    sculpt = {2: _shrine, 9: _hutao, 10: _tokoyo, 13: _roxy}.get(f.num)
    if sculpt:
        sculpt(f)
