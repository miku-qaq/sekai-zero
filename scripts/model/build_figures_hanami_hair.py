"""Windblown pearlescent locks and a soft, bias-cut beret for Hanami Miku."""

from math import pi

import numpy as np
from build_figures_locks import hair_finish, swept_surface
from build_figures_shapes import smooth, unit
from PIL import Image


# Each curve follows one of the two foil-like masses in the product photograph.
# The inner return is shorter and further behind the figure than the long outer one.
SWEEPS = (
    [
        (-0.25, 2.96, -0.14),
        (-0.36, 2.94, -0.22),
        (-0.43, 2.68, -0.32),
        (-0.52, 2.37, -0.39),
        (-0.77, 2.10, -0.38),
        (-1.04, 1.87, -0.31),
        (-1.24, 1.59, -0.20),
        (-1.30, 1.24, -0.10),
        (-1.19, 0.94, 0.05),
        (-1.03, 0.72, 0.23),
        (-0.98, 0.57, 0.38),
        (-1.11, 0.51, 0.44),
        (-1.29, 0.57, 0.39),
        (-1.40, 0.70, 0.31),
    ],
    [
        (0.25, 2.96, -0.15),
        (0.36, 2.91, -0.22),
        (0.41, 2.66, -0.36),
        (0.53, 2.34, -0.47),
        (0.71, 2.13, -0.54),
        (0.88, 1.94, -0.58),
        (0.98, 1.71, -0.51),
        (1.00, 1.47, -0.37),
        (0.88, 1.25, -0.28),
        (0.68, 1.09, -0.17),
        (0.51, 0.95, -0.05),
        (0.44, 0.82, 0.12),
        (0.48, 0.70, 0.20),
        (0.57, 0.66, 0.22),
    ],
)


def petal_lock(f, material, path, width, roll, camber):
    """Rotate a convex, grooved cross-section from its broad face to its edge."""
    path = smooth(path, 6)
    t = np.linspace(0, 1, len(path))
    widths = np.maximum(0.0008, smooth(width, 6))
    tangent = unit(np.gradient(path, axis=0))
    lateral = unit(np.cross(tangent, [0, 0, 1]))
    front = unit(np.cross(tangent, lateral))
    angle = np.interp(t, [0, 0.23, 0.47, 0.66, 0.81, 1], roll)
    across = lateral * np.cos(angle[:, None]) + front * np.sin(angle[:, None])
    normal = np.cross(tangent, across)
    theta = np.linspace(0, 2 * pi, 28, endpoint=False)
    x, y = np.cos(theta), np.sin(theta)
    # Shallow valleys travel across the ridge as the lock twists. This catches
    # the light from either side without drawing an opaque line on the hair.
    ridge = x[None, :] - 0.22 * np.sin(2 * pi * t[:, None])
    grooves = 0.28 * np.exp(-(((ridge - 0.24) / 0.16) ** 2))
    grooves += 0.17 * np.exp(-(((ridge + 0.53) / 0.12) ** 2))
    crown = 0.15 * (1 - x**2) + camber * y * (1 - grooves)
    rings = path[:, None, :] + widths[:, None, None] * (
        across[:, None, :] * x[None, :, None] + normal[:, None, :] * crown[:, :, None]
    )
    swept_surface(f, "Petal twin-tail locks", material, rings, path)


def tied_lengths(f):
    materials = [
        hair_finish(f, "fff4f3", "ffa8c9", root="df80af"),
        hair_finish(f, "ffe5e9", "f99bc5", root="de80af"),
        hair_finish(f, "fff9f6", "ffc4d8", root="ee99bc"),
    ]
    for side, spine in zip((-1, 1), SWEEPS):
        points = np.array(spine)
        t = np.linspace(0, 1, len(points))
        widths = np.interp(
            t,
            [0, 0.09, 0.29, 0.50, 0.72, 0.85, 0.94, 1],
            [0.058, 0.095, 0.151, 0.199, 0.147, 0.171, 0.091, 0.001],
        )
        for layer, (size, bias, depth, twist) in enumerate(
            (
                (1.0, 0.0, 0.0, 0.0),
                (0.69, 0.15, -0.19, 0.41),
                (0.60, -0.11, 0.17, -0.35),
            )
        ):
            p = points.copy()
            wave = np.sin(t * pi)
            p[:, 0] += side * bias * (wave + 0.53 * np.sin(t * pi * 2))
            p[:, 2] += depth * (wave + 0.48 * t)
            p[:, 1] += bias * (0.7 * np.sin(3 * pi * t) - 0.46 * t)
            # One blade unfurls up and away, another peels back under the
            # curl. These distinct silhouettes remain visible in profile.
            p[-4:, 0] += side * bias * np.array([0.43, 0.90, 1.48, 2.17])
            p[-4:, 1] += (
                (1 if layer == 1 else -1)
                * abs(bias)
                * np.array([0.35, 0.72, 1.25, 1.88])
            )
            roll = side * np.array([0.21, 0.36, -0.50, 0.80, 1.68, 2.76]) + twist
            petal_lock(f, materials[layer], p, widths * size, roll, 0.38 - 0.05 * layer)
        for bias in (-1, 1):
            p = points.copy()
            wave = np.sin(pi * t)
            p[:, 0] += side * bias * (0.17 * wave + 0.10 * np.sin(3 * pi * t))
            p[:, 1] += 0.15 * bias * np.sin(2.35 * pi * t)
            p[:, 2] += bias * (0.19 * wave + 0.16 * t)
            p[-4:, 0] -= side * np.array([0.015, 0.08, 0.18, 0.26])
            p[-4:, 1] += bias * np.array([0.02, 0.09, 0.21, 0.31])
            wisps = np.interp(
                t, [0, 0.24, 0.61, 0.86, 1], [0.008, 0.021, 0.030, 0.017, 0.001]
            )
            petal_lock(
                f,
                materials[2],
                p,
                wisps,
                side * np.array([0.2, 0.3, 0.5, 0.85, 0.5, 0.2]),
                0.40,
            )


def beret(f):
    # A padded lobe overhangs the narrow headband on the low side. Both
    # the crown and the turned-under lip close on the underside.
    angle = np.arange(96) * 2 * pi / 96
    s, c = np.sin(angle), np.cos(angle)
    profile = smooth(
        [
            [0.004, -0.024],
            [0.67, -0.024],
            [0.78, -0.014],
            [0.80, 0.003],
            [0.93, 0.017],
            [1.00, 0.048],
            [0.99, 0.080],
            [0.86, 0.124],
            [0.62, 0.166],
            [0.34, 0.188],
            [0.13, 0.192],
            [0.003, 0.194],
        ],
        3,
    ).clip([0.002, -0.028], [1.01, 0.198])

    def ring(r, h):
        fullness = np.clip((h + 0.005) / 0.13, 0, 1)
        wrinkle = (
            (0.003 * np.cos(8 * angle) + 0.005 * np.sin(3 * angle + 0.4)) * fullness * r
        )
        x = (0.337 * r + wrinkle) * s
        z = (0.263 * r + wrinkle) * c
        low_side = 0.028 * (s - 1) * r * fullness
        # The felt gathers where it folds over the left temple. Carry the
        # shallow dents into the dome and taper them out before the centre.
        outer = np.sin(np.clip((h + 0.004) / 0.202, 0, 1) * pi) * r
        dents = 0.019 * np.exp(8 * (np.cos(angle + 0.78 - 2 * h) - 1))
        dents += 0.014 * np.exp(11 * (np.cos(angle - 2.28 + 3 * h) - 1))
        return np.column_stack(
            (
                x - 0.062 - 0.037 * fullness,
                3.057 + h + 0.34 * x - 0.12 * z + low_side - outer * dents,
                z - 0.034,
            )
        )

    rows = np.array([ring(r, h) for r, h in profile])
    # A periodic, very low-contrast nap prevents a flat single-colour lobe in
    # portrait view. The crown's shape still carries its highlights.
    rng = np.random.default_rng(17)
    grain = rng.normal(0, 1.75, (160, 320, 1))
    fabric = np.uint8(np.clip(np.array([106, 91, 111]) + grain, 0, 255))
    filename = f.temp / "hanami-felt.png"
    Image.fromarray(fabric).save(filename)
    uv = np.stack(
        np.meshgrid(np.linspace(0, 1, len(angle) + 1), np.linspace(0, 1, len(rows))),
        axis=-1,
    )
    f.surface(
        "Spring beret",
        f.model.material("Mulberry felt", "ffffff", roughness=0.85, texture=filename),
        np.concatenate((rows, rows[:, :1]), axis=1),
        uv=uv,
        closed=False,
    )
    brim = np.array(
        [
            ring(r, h)
            for r, h in [
                (0.715, -0.033),
                (0.756, -0.034),
                (0.79, -0.027),
                (0.80, 0.008),
            ]
        ]
    )
    f.surface(
        "Spring beret",
        f.model.material("Grosgrain inner band", "594858", roughness=0.68),
        brim,
    )
    crown_hem = ring(1.003, 0.067)
    f.stroke(
        "Hand stitched beret edge",
        "776476",
        np.vstack([crown_hem, crown_hem[0]]),
        0.0019,
        n=6,
        steps=1,
    )
    rim = ring(0.793, -0.020)
    f.stroke(
        "Hand stitched beret edge",
        "956f88",
        np.vstack([rim, rim[0]]),
        0.0028,
        n=6,
        steps=1,
    )
    peak = rows[-1][0]
    f.stroke(
        "Beret stalk",
        "796376",
        [peak, peak + [-0.006, 0.014, 0], peak + [-0.019, 0.020, 0.005]],
        [0.007, 0.009, 0.006],
        n=10,
    )
