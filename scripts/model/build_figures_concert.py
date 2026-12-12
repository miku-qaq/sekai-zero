"""Edition-specific silk, metalwork and pose for the Yoneyama and Symphony Mikus."""

from math import cos, pi, sin

import numpy as np
from build_figures_shapes import unit


def shrine(f):
    gold = "c5aa75"
    # The physical statue wears a softly gathered sheath that narrows above the knees.
    for name in (
        "Pleated skirt",
        "Bound skirt edge",
        "Waistband",
        "Buttons",
        "Front piping",
        "Standing collar",
    ):
        f.model.groups.pop(name, None)
    angles = np.arange(112) * 2 * pi / 112
    skirt = []
    for t in np.linspace(0, 1, 51):
        # Tension fans diagonally down from the raised hem at the right hip.
        bias = 8.3 * pi * t + 4.6 * np.sin(angles - 0.62)
        drape = (
            0.009 * np.cos(5 * angles + 6 * t)
            + 0.009 * np.sin(bias)
            + 0.003 * np.sin(2 * bias)
        ) * np.sin(0.96 * pi * t)
        radius = 0.198 + 0.098 * sin(t * pi * 0.86)
        hem = (
            1.79
            - 0.58 * t
            + t**2
            * (
                0.124 * np.sin(angles + 0.42)
                + 0.034 * np.cos(2 * angles)
                + 0.006 * np.cos(11 * angles)
            )
        )
        skirt.append(
            np.stack(
                (
                    (radius + drape) * np.sin(angles),
                    hem,
                    (0.155 + 0.047 * sin(t * pi * 0.85) + drape) * np.cos(angles),
                ),
                axis=-1,
            )
        )
    f.surface("Gathered ivory sheath", f.material("f0ebe5"), skirt, reverse=True)
    f.stroke(
        "Scalloped silk hem",
        "e7d9c5",
        np.vstack((skirt[-1], skirt[-1][:1])),
        0.005,
        n=7,
        steps=1,
    )
    for sgn in (-1, 1):
        f.stroke(
            "Gilt corsage tendrils",
            gold,
            [
                (sgn * 0.18, 2.21, 0.13),
                (sgn * 0.195, 2.12, 0.144),
                (sgn * 0.143, 1.98, 0.13),
                (sgn * 0.184, 1.91, 0.11),
                (sgn * 0.204, 1.76, 0.103),
                (sgn * 0.184, 1.65, 0.148),
            ],
            [0.009, 0.013, 0.010, 0.013, 0.008, 0.003],
            n=7,
            metal=0.55,
        )
    for y, rx, rz in ((1.77, 0.204, 0.165), (1.88, 0.193, 0.15), (2.23, 0.23, 0.13)):
        f.loop(
            "Hammered dress bands",
            gold,
            (0, y, 0.003),
            (rx, 0, 0),
            (0, 0.018, rz),
            0.014,
            metal=0.6,
        )


def bow_at_waist(f):
    """Rotate the torso and head together, blending the bend through the waist."""
    for materials in f.model.groups.values():
        for primitive in materials.values():
            if not primitive.vertices:
                continue
            rows = np.array(primitive.vertices, dtype=float)
            x, dy = rows[:, 0].copy(), rows[:, 1] - 1.60
            t = np.clip((dy + 0.19) / 0.53, 0, 1)
            radians = 0.62 * t**2 * (3 - 2 * t)
            slope = 0.62 * 6 * t * (1 - t) / 0.53
            c, s = np.cos(radians), np.sin(radians)
            xx, yy = c * x + s * dy, -s * x + c * dy
            rows[:, 0], rows[:, 1] = xx, yy + 1.60
            # Inverse-transpose of the varying local rotation, including its bend.
            b, d = s + slope * yy, c - slope * xx
            nx, ny, nz = rows[:, 3].copy(), rows[:, 4].copy(), rows[:, 5].copy()
            normal = np.column_stack(
                (d * nx + s * ny, -b * nx + c * ny, (c * d + s * b) * nz)
            )
            rows[:, 3:6] = unit(normal)
            primitive.vertices = rows.tolist()


def concert(f):
    # Six overlapping satin petals curl back like a gramophone bell. Each open
    # mouth has a gilt rim and fine radial ribs visible from the side and back.
    for j, a in enumerate(np.linspace(0.78, 2 * pi - 0.78, 6)):
        radial = np.array([sin(a), 0, cos(a)])
        cross = np.array([cos(a), 0, -sin(a)])
        rows = []
        for t in np.linspace(0, 1, 16):
            middle = radial * (0.17 + 0.38 * t) + np.array(
                [0, 1.79 - 0.52 * t + 0.13 * t**3, 0]
            )
            half_width = 0.065 + 0.16 * sin(t * pi * 0.75)
            row = []
            for u in np.linspace(-1, 1, 15):
                cup = (0.025 + 0.19 * t * t) * (1 - u * u)
                row.append(
                    middle
                    + cross * u * half_width
                    + radial * (cup * 0.8)
                    + np.array([0, cup + 0.09 * t * t * u * u, 0])
                )
            rows.append(row)
        petal = np.asarray(rows)
        f.surface(
            "Ivory horn petals",
            f.material("efe1c4" if j % 2 else "f6ead1"),
            petal,
            closed=False,
        )
        f.surface(
            "Champagne petal lining",
            f.material("c3a878", 0.42),
            petal - radial * 0.008,
            reverse=True,
            closed=False,
        )
        f.stroke(
            "Gilded bell lips", "d1b77b", petal[-1], 0.012, n=8, steps=1, metal=0.52
        )
        for col in (0, 3, 7, 11, 14):
            f.stroke(
                "Petal filigree ribs",
                "d8c396",
                petal[:, col] + radial * 0.005,
                0.005 if col not in (0, 14) else 0.009,
                n=6,
                steps=1,
                metal=0.39,
            )
    for side, leg in zip((-1, 1), f.pose[:2]):
        ankle = np.array(leg[1])
        f.loop(
            "Toe shoe ribbon",
            "b59662",
            ankle + [0, 0.058, 0],
            (0.069, 0.025, 0),
            (0, 0, 0.065),
            0.012,
            metal=0.37,
        )
        f.orb(
            "Heel rosette",
            "d3ad74",
            ankle + [0.068 * side, 0.065, -0.02],
            (0.023, 0.038, 0.035),
            n=12,
            metal=0.45,
        )
    # The original has a broad, dark-edged stage with a gold corner at each foot.
    for name in ("Beveled display plinth", "Plinth inlay", "Ornate base feet"):
        f.model.groups.pop(name, None)
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for name, color, y0, y1, rx in [
        ("Rosewood stage", "563d35", -0.015, 0.057, 0.92),
        ("Gold stage lip", "c4a16c", 0.058, 0.083, 0.94),
        ("Polished stage top", "775647", 0.083, 0.096, 0.91),
    ]:
        rim = []
        for x, z in corners:
            rim.extend(
                [[rx * x * 0.94, y1, 0.40 * z], [rx * x, y1, 0.40 * z * 0.92]]
                if x == z
                else [[rx * x, y1, 0.40 * z * 0.92], [rx * x * 0.94, y1, 0.40 * z]]
            )
        f.panel(name, color, rim, y1 - y0, 0.4 if "Gold" in name else 0)
    for x, z in corners:
        f.orb(
            "Gilt corner feet",
            "9f7c4d",
            (x * 0.85, -0.012, z * 0.32),
            (0.065, 0.061, 0.057),
            metal=0.53,
        )
        for v in (1, -1):
            points = [
                (
                    x * (0.86 - 0.14 * t),
                    0.058 + 0.031 * sin(2 * pi * t),
                    z * (0.32 + 0.027 * v * sin(pi * t)),
                )
                for t in np.linspace(0, 1, 16)
            ]
            f.stroke(
                "Corner scrollwork", "c09d64", points, 0.013, n=7, steps=1, metal=0.58
            )
