"""Elaina in flight (008). Sculpted in the head and broom frames before posing."""

from math import cos, pi, sin

import numpy as np
from build_figures_shapes import mix, smooth, unit


def edging(f, name, color, ring, radius):
    f.stroke(name, color, np.vstack([ring, ring[0]]), radius, n=8, steps=1)


def travelling_hat(f):
    # The left edge of the brim turns back toward the crown. The opposite
    # quadrant passes over the tips of the raised hand in the final head pose.
    angle = np.arange(96) * 2 * pi / 96
    c, s = np.cos(angle), np.sin(angle)
    felt = "40384f"
    braid = "Woven hatband"

    # Tuck the longest roots under the tilted hat when they cross the seat.
    # Keep strand spacing and transpose the local shear for the normals.
    for name in (
        "Combed crown",
        "Wind combed fringe",
        "Parting wisps",
        "Temple curls",
        "Undercut side locks",
        "Overlapping nape locks",
        "Crown and nape",
    ):
        for primitive in f.model.groups[name].values():
            mesh = np.asarray(primitive.vertices)
            x, y, z = mesh[:, :3].T
            excess = y - 3.009 + 0.445 * x - 0.095 * (z + 0.035)
            mask = excess > 0
            mesh[mask, 1] -= 0.724 * excess[mask]
            nx, ny, nz = mesh[mask, 3:6].T
            mesh[mask, 3:6] = unit(
                np.stack(
                    [
                        nx + 0.445 * 0.724 * ny / 0.276,
                        ny / 0.276,
                        nz - 0.095 * 0.724 * ny / 0.276,
                    ],
                    axis=-1,
                )
            )
            primitive.vertices = mesh.tolist()

    def sweep(r, depth):
        curl = np.maximum(0, -s + 0.56 * c)
        bend = np.clip((r - 0.39) / 0.61, 0, 1) ** 2
        x = 0.768 * r * s + 0.115 * curl**2 * bend
        z = 0.632 * r * c - 0.035 - 0.080 * curl * bend
        y = 3.046 - 0.445 * x + 0.06 * r * c + depth
        y += 0.047 * np.exp(-(((x - 0.462) / 0.20) ** 2) - ((z - 0.110) / 0.24) ** 2)
        y += bend * (0.119 * curl**2 - 0.096 * np.sin(2 * angle + 0.07) + 0.052 * c)
        return np.stack([x, y, z], axis=-1)

    span = np.linspace(0.001, 1, 25)
    f.surface(
        "Milled felt brim",
        f.material(felt),
        [sweep(r, 0.014) for r in span],
        reverse=True,
    )
    f.surface(
        "Contrasting underbrim", f.material("e2a4c5"), [sweep(r, -0.012) for r in span]
    )
    rim = "Rolled brim binding"
    edging(f, rim, "493c55", sweep(1, 0), 0.016)
    edging(f, rim, "f7cddf", sweep(0.95, -0.012), 0.0038)
    edging(f, rim, "796079", sweep(0.942, 0.014), 0.0038)

    # Section planes rotate with the tip instead of stacking horizontal discs.
    # This lets the felt fold down and back up in a single continuous surface.
    crown = smooth(
        [
            (0.0, 3.051, -0.035, 0.309, 0.267, 0.418),
            (0.031, 3.109, -0.042, 0.307, 0.266, 0.425),
            (0.072, 3.193, -0.047, 0.279, 0.246, 0.425),
            (0.128, 3.276, -0.056, 0.226, 0.201, 0.467),
            (0.209, 3.367, -0.068, 0.181, 0.144, 0.610),
            (0.289, 3.429, -0.074, 0.125, 0.110, 0.724),
            (0.345, 3.461, -0.059, 0.084, 0.079, 1.432),
            (0.386, 3.424, -0.040, 0.069, 0.062, 2.405),
            (0.416, 3.380, -0.030, 0.059, 0.050, 2.397),
            (0.457, 3.365, -0.016, 0.048, 0.044, 1.421),
            (0.502, 3.395, -0.003, 0.041, 0.038, 0.920),
            (0.545, 3.425, 0.008, 0.033, 0.029, 1.232),
            (0.592, 3.403, 0.019, 0.021, 0.019, 2.288),
            (0.632, 3.371, 0.025, 0.005, 0.004, 2.35),
        ],
        4,
    )
    rings = []
    for j, (x, y, z, w, d, roll) in enumerate(crown):
        ripple = 1 + (
            0.045 * np.sin(3 * angle + 0.21 * j) + 0.038 * np.sin(5 * angle - 0.08 * j)
        ) * min(j / 13, 1)
        rings.append(
            np.stack(
                [
                    x + w * s * ripple * cos(roll),
                    y - w * s * ripple * sin(roll) + 0.023 * c * max(0, 1 - j / 11),
                    z + d * c * ripple,
                ],
                axis=-1,
            )
        )
    f.surface("Creased crown", f.material(felt), rings)
    # Two raised folds of ribbon and their shared dark crease.
    for i in (0, 1):
        band = []
        for t in np.linspace(0, 1, 6):
            h = i + t
            w = 0.322 - 0.013 * h + 0.007 * sin(t * pi)
            x = 0.012 + 0.028 * h + w * s * cos(0.425)
            y = (
                3.082
                + 0.064 * h
                - w * s * sin(0.425)
                + 0.024 * c
                + 0.005 * np.sin(2 * angle + h * 0.5)
            )
            z = -0.04 + (w * 0.875) * c
            band.append(np.stack([x, y, z], axis=-1))
        f.surface(braid, f.material(("ad7399", "d394b2")[i]), band)
        edging(f, braid, "f2c0d5", band[-1], 0.005)
    # Antique brass chain, bail, and cut drop.
    for i in range(4):
        f.loop(
            braid,
            "d3a758",
            (0.606, 3.383 - i * 0.026, 0.020),
            (0.010, 0, 0) if i % 2 == 0 else (0, 0, 0.010),
            (0, 0.017, 0),
            0.0032,
            metal=0.58,
            n=14,
        )
    f.loft(
        braid,
        "ecb458",
        [
            (y, w, w, 0.606, 0.02)
            for y, w in [
                (3.194, 0.001),
                (3.207, 0.024),
                (3.228, 0.033),
                (3.253, 0.026),
                (3.292, 0.006),
            ]
        ],
        n=10,
        metal=0.52,
    )
    f.orb(braid, "f6d48d", (0.606, 3.284, 0.020), (0.014, 0.013, 0.014), metal=0.52)


def bell_sleeves(f):
    # Cut the robe well below the wrist. The raised arm shows the inside of
    # the lavender facing and the folds beneath it, especially from the back.
    for name in ("Draped sleeves", "Sleeve facings"):
        f.model.groups.pop(name, None)
    a = np.arange(48) * 2 * pi / 48
    c, s = np.cos(a), np.sin(a)
    cloth = "423b4b"
    for i, side in enumerate((-1, 1)):
        shoulder = np.array([side * 0.265, 2.245, 0])
        elbow, wrist = map(np.array, f.pose[2 + i])
        axis = unit(wrist - elbow)
        u = unit(np.cross(axis, [0, 0, 1]))
        v = np.cross(axis, u)
        radial = np.outer(c, u) + np.outer(s, v)
        f.stroke(
            "Draped sleeves",
            cloth,
            [shoulder, (shoulder + elbow) * 0.5, elbow, elbow + axis * 0.065],
            [0.119, 0.112, 0.107, 0.104],
            n=24,
        )
        extent = np.linalg.norm(wrist - elbow) * (0.76 if i else 0.71)

        def cuff(t, inset, elbow=elbow, extent=extent, axis=axis, radial=radial):
            pleat = 0.006 * np.sin(5 * a - 1.2 * t) + 0.005 * np.cos(3 * a + 1.4 * t)
            lip = (0.038 * c - 0.012 * s + 0.013 * np.cos(3 * a)) * t**3
            r = 0.108 + 0.066 * t**2 + inset + t * pleat
            return elbow + np.outer(extent * t + lip, axis) + radial * r[:, None]

        span = np.linspace(0, 1, 14)
        f.surface("Draped sleeves", f.material(cloth), [cuff(t, 0) for t in span])
        lining = "Sleeve facings"
        f.surface(
            lining, f.material("867b95"), [cuff(t, -0.012) for t in span], reverse=True
        )
        f.surface(lining, f.material("bfb5c9"), [cuff(1, 0), cuff(1, -0.012)])
        # Doubled, flared fold over the outside of each bell.
        facing = []
        for t in np.linspace(0, 1, 8):
            angle_cut = 0.078 * (0.55 + 0.45 * np.cos(3 * a + 0.4))
            facing.append(
                cuff(1, 0.006 + 0.009 * t**2) - np.outer(t * (angle_cut + 0.024), axis)
            )
        f.surface(lining, f.material("958da6"), facing, reverse=True)
        edging(f, lining, "d9cddd", facing[0], 0.006)
        edging(f, lining, "bbb1cb", facing[-1], 0.005)


def brush(f):
    # A bias-cut broom slip. Place the bundle and the cover on the same arc,
    # so bristles only emerge beyond the cut edge, even under the broom.
    # Close the sawn handle and add the growth rings visible from its end.
    butt = np.array([-1.229, 1.839, 0.148])
    axis = unit(np.array([0.079, -0.030, 0.001]))
    u = unit(np.cross(axis, [0, 0, 1]))
    v = np.cross(axis, u)
    f.stroke(
        "Broom handle",
        "b18869",
        [butt - axis * 0.002, butt + axis * 0.004],
        [0.051, 0.056],
        n=24,
    )
    for r in (0.016, 0.032, 0.045):
        f.loop(
            "Broom handle", "8c674f", butt - axis * 0.002, r * u, r * v, 0.0014, n=24
        )

    shell = "Broom brush cover"
    binding = "Broom binding"
    ribbon = "Broom ribbon"

    def bundle(x, a, depth):
        t = np.clip((x - 0.79) / 0.49, 0, 1)
        taper = 1 - (1 - t) ** 2
        y = 1.408 + 0.148 * t * t * (1.65 - 0.65 * t)
        z = -0.144 - 0.014 * t
        fold = 0.005 * np.sin(a * 7 + 2.1 * t) * np.sin(pi * t)
        radius = 0.081 + 0.114 * taper + depth + fold
        return np.stack(
            [x + 0 * a, y + radius * np.cos(a), z + 0.91 * radius * np.sin(a)], axis=-1
        )

    angle = np.arange(64) * 2 * pi / 64
    end = (
        1.158
        + 0.128 * np.cos(angle)
        + 0.022 * np.sin(angle)
        - 0.018 * np.cos(2 * angle)
    )

    def wrap(t, d=0):
        return bundle(0.711 + t * (end - 0.711), angle, d)

    turns = np.linspace(0, 1, 25)
    f.surface(shell, f.material("443950"), [wrap(t) for t in turns])
    f.surface(
        shell, f.material("786985"), [wrap(t, -0.012) for t in turns], reverse=True
    )
    f.surface(shell, f.material("aca0b4"), [wrap(1), wrap(1, -0.012)])
    edging(f, shell, "a69ab0", wrap(1, -0.003), 0.009)
    edging(f, shell, "736580", wrap(0.946), 0.003)
    f.surface(shell, f.material("584e62"), [wrap(0, -0.033), wrap(0)])

    # Interior core and three unequal tiers of bent, tapered willow twigs.
    f.stroke(
        "Broom twigs",
        "77594e",
        [
            (0.750, 1.409, -0.144),
            (0.942, 1.447, -0.150),
            (1.110, 1.488, -0.151),
            (1.240, 1.533, -0.153),
            (1.352, 1.542, -0.154),
        ],
        [0.053, 0.091, 0.126, 0.130, 0.006],
        n=26,
    )
    colors = [mix("63484a", "c09269", t) for t in (0.17, 0.37, 0.51, 0.66, 0.79)]
    for layer, count in enumerate((29, 17, 8)):
        for j in range(count):
            a = j * 2 * pi / count + 0.172 * layer
            phase = 9 * j + 2 * layer
            lift = 0.051 * sin(phase) + 0.024 * cos(3 * j)
            inset = -0.041 - 0.046 * layer
            tip = bundle(1.366 + 0.071 * sin(3 * j + layer), a + 0.14, inset)
            f.stroke(
                "Broom twigs",
                colors[(j + layer) % len(colors)],
                [
                    bundle(0.914, a, inset),
                    bundle(1.050, a + 0.073, inset),
                    bundle(1.161, a + 0.03, inset),
                    bundle(1.236, a + 0.14, inset) + [0, -0.008, 0],
                    tip + [-0.062, lift * 0.59, 0.012 * sin(j)],
                    tip + [0, lift - 0.012 * cos(j), 0.035 * sin(phase)],
                ],
                [0.011, 0.024, 0.029, 0.027, 0.018, 0.0017],
                n=9,
                steps=3,
            )

    # Rolled satin wrap, individual loops, keeper, and two streaming tails.
    strap = [
        bundle(x, angle, d)
        for x, d in [
            (0.732, -0.012),
            (0.734, 0.007),
            (0.741, 0.013),
            (0.755, 0.011),
            (0.774, 0.011),
            (0.783, 0.006),
            (0.785, -0.012),
        ]
    ]
    f.surface(binding, f.material("db83a6"), strap)
    for k in (2, 4):
        edging(f, binding, "f3adbf", strap[k], 0.0038)
    root = np.array([0.763, 1.351, -0.076])
    for sign in (-1, 1):
        f.stroke(
            ribbon,
            "d5779b",
            [
                root,
                root + [0.077 * sign, 0.021, 0.011],
                root + [0.114 * sign, 0.006, 0.016],
                root + [0.108 * sign, -0.021, 0.009],
                root + [0.059 * sign, -0.025, 0.004],
                root,
            ],
            [0.009, 0.024, 0.026, 0.024, 0.016, 0.009],
            0.006,
            n=10,
            steps=4,
            ref=(0, 0, 1),
        )
        f.stroke(
            ribbon,
            "c5658a",
            [
                root,
                (0.845, 1.313, -0.041),
                (0.922, 1.267 + sign * 0.021, -0.034),
                (0.987 + sign * 0.024, 1.238 + sign * 0.046, -0.025),
                (1.071 + sign * 0.028, 1.205 + sign * 0.061, -0.033),
                (1.129 + sign * 0.044, 1.237 + sign * 0.071, -0.063),
            ],
            [0.009, 0.027, 0.018, 0.029, 0.019, 0.001],
            0.007,
            ref=(0, 1, 0),
            n=10,
            steps=4,
        )
    f.orb(ribbon, "f59ab3", root + [0, 0, 0.011], (0.022, 0.028, 0.020))


def collar(f):
    # The pale collar folds outward at the ears and is split beneath the chin.
    # Each facing carries its own return and fine piping at the open edge.
    f.model.groups.pop("Standing collar", None)
    collar_name = "Standing collar"
    f.loft(
        collar_name,
        "dfd2dd",
        [(2.264, 0.125, 0.102), (2.34, 0.104, 0.103), (2.375, 0.109, 0.106)],
        n=32,
    )
    front = np.linspace(0, 1, 39)
    a = 0.17 + front * (pi - 0.161)
    s, c = np.sin(a), np.cos(a)
    u = np.sin(np.minimum(1, front * 1.82) * pi * 0.5)

    for side in (-1, 1):

        def leaf(t, d, side=side):
            radius = 0.152 + 0.089 * t + 0.028 * sin(t * pi * 0.84) + d
            turn = 0.017 * np.sin(4 * a + 0.7 * t)
            x = side * (radius * s + 0.049 * t * (1 - u))
            y = 2.209 + 0.09 * u + t * (0.042 + 0.178 * u) + turn
            z = (0.154 + 0.039 * t + d) * c + 0.043 * (1 - u)
            return np.stack([x, y, z], axis=-1)

        profile = np.linspace(0, 1, 11)
        f.surface(
            collar_name,
            f.material("f9eef3"),
            [leaf(t, 0) for t in profile],
            closed=False,
            reverse=side < 0,
        )
        f.surface(
            collar_name,
            f.material("beb2cb"),
            [leaf(t, -0.013) for t in profile],
            closed=False,
            reverse=side > 0,
        )
        f.surface(
            collar_name,
            f.material("f9eef3"),
            [leaf(1, 0), leaf(1, -0.013)],
            closed=False,
            reverse=side < 0,
        )
        f.stroke(collar_name, "fff6f2", leaf(1, -0.006), 0.007, n=8, steps=1)

    # A tied gold ribbon, with the tails sitting on either side of the placket.
    bow = "Neck ribbon"
    root = np.array([0.0, 2.245, 0.213])
    for side in (-1, 1):
        f.stroke(
            bow,
            "c19753",
            [
                root,
                root + [0.052 * side, 0.017, -0.002],
                root + [0.084 * side, 0.033, 0.006],
                root + [0.093 * side, 0.010, 0.001],
                root + [0.082 * side, -0.016, 0.007],
                root + [0.052 * side, -0.015, 0.003],
                root,
            ],
            [0.009, 0.022, 0.026, 0.025, 0.022, 0.017, 0.012],
            0.007,
            ref=(0, 0, 1),
            n=10,
            steps=4,
        )
        f.stroke(
            bow,
            "c89852",
            [
                root,
                root + [0.026 * side, -0.062, 0.006],
                root + [0.041 * side, -0.104, 0.01],
                root + [0.06 * side, -0.153, 0.005],
                root + [0.072 * side, -0.178 + 0.015 * side, 0.013],
            ],
            [0.01, 0.018, 0.023, 0.021, 0.007],
            0.005,
            ref=(1, 0, 0),
            n=10,
            steps=4,
        )
    f.orb(bow, "d8af68", root + [0, 0, 0.008], (0.025, 0.021, 0.015), metal=0.35)
    f.orb(bow, "b98093", root + [0, 0, 0.020], (0.012, 0.013, 0.006), metal=0.25)
