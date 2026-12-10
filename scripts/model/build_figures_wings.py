"""Edition-specific pattern cutting and accessories, before the common pose pass."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import hair_finish, ribbon
from build_figures_shapes import mix, unit
from build_figures_tailoring import clear_groups


def refine(f):
    if f.num == 4:
        jibril(f)
    elif f.num == 5:
        kanade(f)
    elif f.num == 6:
        shiro(f)
    elif f.num == 8:
        elaina(f)


def wing(f, side, angel):
    """Overlapping, cambered vanes with the long primaries below the leading edge."""
    root = np.array([0.157 * side, 2.155 if angel else 1.70, -0.097])
    span = 0.91 if angel else 0.58
    bone = np.array([side, 1, 1]) * span
    tone = "e2e4f6" if angel else "47304e"
    edges = "fffefe" if angel else "b34f97"
    for layer, count in enumerate([10, 8, 6]):
        for i in range(count):
            t = i / (count - 1)
            start = root + bone * [
                0.045 + 0.32 * t,
                0.046 + 0.19 * t,
                -0.021 - 0.139 * t + 0.031 * layer,
            ]
            reach = (0.358 + 0.86 * t - 0.20 * t * t) * (1 - layer * 0.165)
            drop = -0.31 + 0.52 * t + 0.086 * layer + 0.13 * sin(pi * t)
            if not angel:
                drop -= 0.19 * (1 - t) + 0.092
            tip = root + bone * [
                reach,
                drop,
                -0.115 - 0.156 * t + 0.052 * layer + 0.034 * cos(i),
            ]
            mid = 0.49 * start + 0.51 * tip + bone * [0.047, 0.085, -0.029]
            if not angel:
                mid += bone * [0.027, 0.021, -0.064]
            path = np.array(
                [
                    start,
                    0.48 * start + 0.52 * mid + bone * [0, 0.031, 0],
                    mid,
                    0.23 * mid + 0.77 * tip + bone * [0.022, 0.029, 0],
                    tip,
                ]
            )
            width = span * (0.094 - 0.032 * t) * (1 - 0.08 * layer)
            c = mix(tone, edges, 0.16 * layer + 0.17 * (i % 3))
            f.stroke(
                "Overlapping flight vanes",
                c,
                path,
                [0.012, 0.73 * width, width, 0.55 * width, 0.001],
                [0.009, 0.017, 0.018, 0.013, 0.001],
                ref=(0, 1, 0),
                steps=4,
                n=12,
            )
            f.stroke(
                "Raised feather rachis",
                edges,
                path + np.array([0.006, 0.016, 0.018, 0.011, 0])[:, None] * [0, 0, 1],
                [0.003, 0.006, 0.005, 0.003, 0.0006],
                steps=2,
                n=5,
            )
    f.stroke(
        "Wing leading edge",
        mix(tone, edges, 0.4),
        [
            root,
            root + bone * [0.19, 0.20, -0.08],
            root + bone * [0.46, 0.32, -0.147],
            root + bone * [0.72, 0.318, -0.19],
            root + bone * [0.97, 0.22, -0.27],
        ],
        [0.047, 0.078, 0.060, 0.038, 0.001],
        [0.044, 0.048, 0.035, 0.025, 0.001],
        ref=(0, 1, 0),
        steps=4,
        n=16,
    )


def wind(f):
    clear_groups(
        f, ("Overlapping flight vanes", "Raised feather rachis", "Wing leading edge")
    )
    for s in (-1, 1):
        wing(f, s, f.num == 5)


def jibril(f):
    wind(f)
    clear_groups(f, ("Black geometric halo", "Halo points", "Weathered stones"))
    # The offset, openwork upper ring is tilted with the head, not with the shoulders.
    u = np.array([0.973, -0.194, 0.118])
    v = np.array([-0.065, 0.599, 0.79])
    origin = np.array([0.227, 3.278, -0.14])
    for r, w in ((0.21, 0.009), (0.25, 0.008), (0.369, 0.016), (0.416, 0.007)):
        f.loop(
            "Black geometric halo", "35283e", origin, r * u, r * v, w, n=64, metal=0.35
        )
    for i in range(8):
        a = i * pi / 4
        d = u * cos(a) + v * sin(a)
        e = v * cos(a) - u * sin(a)
        tip = 0.585 if i % 2 == 0 else 0.477
        f.panel(
            "Halo points",
            "3e2b49",
            [
                origin + 0.29 * d,
                origin + 0.392 * d + 0.044 * e,
                origin + tip * d,
                origin + 0.392 * d - 0.044 * e,
            ],
            0.006,
            0.41,
        )
        for s in (-1, 1):
            f.stroke(
                "Halo points",
                "51374d",
                [
                    origin + 0.245 * d + s * 0.03 * e,
                    origin + 0.32 * d + s * 0.018 * e,
                    origin + 0.36 * d + s * 0.042 * e,
                ],
                0.006,
                n=6,
            )
    upper = origin + np.array([0.074, 0.28, -0.082])
    f.loop(
        "Black geometric halo",
        "6c4868",
        upper,
        0.345 * u,
        0.345 * v,
        0.006,
        n=60,
        metal=0.31,
    )
    for s in (-1, 1):
        f.stroke(
            "Black geometric halo",
            "5b3e5a",
            [
                upper + 0.33 * s * u,
                upper + 0.42 * s * u + 0.11 * v,
                upper + 0.24 * s * u + 0.21 * v,
            ],
            [0.009, 0.007, 0.001],
            steps=5,
            n=6,
        )
    # Cyan underlocks curl back into the open space on the left of the figure.
    m = hair_finish(f, "88e0e3", "e5be6e")
    for j in range(3):
        p = np.array(
            [
                [-0.13, 2.969, -0.189],
                [-0.225, 2.64, -0.32],
                [-0.386, 2.41, -0.299],
                [-0.585, 2.285, -0.21],
                [-0.646, 2.072, -0.101],
                [-0.492, 1.93, -0.074],
                [-0.309, 1.95, 0.058],
                [-0.278, 2.05, 0.074],
            ]
        )
        t = np.linspace(0, 1, len(p))
        p[:, 0] -= 0.059 * j * np.sin(pi * t)
        p[:, 1] += 0.092 * j * t
        p[:, 2] -= 0.086 * j * np.sin(pi * t)
        ribbon(
            f,
            "Iridescent side locks",
            m,
            p,
            [0.021, 0.053, 0.085, 0.074, 0.060, 0.049, 0.027, 0.0015],
            roll=-0.75 + 0.54 * j,
            steps=4,
        )
    # The original one-colour mound hides the contrasting terrain on the product.
    for i, (x, z, h, r, tone) in enumerate(
        [
            (-0.5, 0.012, 0.24, 0.227, "6b3934"),
            (-0.32, 0.055, 0.35, 0.23, "c3b2ad"),
            (-0.12, 0.127, 0.165, 0.25, "654348"),
            (0.152, -0.143, 0.236, 0.202, "315774"),
            (0.367, -0.115, 0.314, 0.231, "246078"),
            (0.544, -0.08, 0.20, 0.169, "325067"),
            (0.315, 0.075, 0.138, 0.187, "58474b"),
        ]
    ):
        a = np.linspace(0, 2 * pi, 22, endpoint=False)
        levels = []
        for k, (y, breadth) in enumerate(
            (
                (0, 0.84),
                (0.17, 1),
                (0.42, 0.89),
                (0.67, 0.72),
                (0.81, 0.54),
                (0.94, 0.30),
                (1, 0.007),
            )
        ):
            peak = np.cos(3 * a + i + k * 0.27) + 0.65 * np.sin(7 * a + 0.8 * i)
            rr = r * breadth * (1 + 0.139 * peak)
            levels.append(
                np.stack(
                    [
                        x + 0.059 * y * sin(i * 8) + rr * np.sin(a),
                        0.065 + h * y + 0.025 * breadth * np.sin(a * 3 + i),
                        z + 0.827 * rr * np.cos(a),
                    ],
                    axis=1,
                )
            )
        for k, l1 in enumerate(levels[1:]):
            l0 = levels[k]
            f.surface(
                "Weathered stones", f.material(mix("3b303c", tone, k / 5)), [l0, l1]
            )
    # Gallery paint: alternate wine and ivory silk; the stock peach pigment
    # reads too close to unpainted vinyl under a warm key light.
    group = f.model.groups["Bandeau"]
    group[f.material("6b3855")] = group.pop(f.material(f.top))
    clear_groups(f, ("Bodice ribbon",))
    f.bow("Rose satin knot", (0, 2.115, 0.217), 0.068, "cd7997")
    f.loft(
        "Bodice back seam",
        "543751",
        [
            (2.055, 0.25, 0.187, 0, 0.008),
            (2.065, 0.255, 0.189, 0, 0.008),
            (2.105, 0.251, 0.181, 0, 0.015),
            (2.15, 0.25, 0.168, 0, 0.012),
        ],
        n=48,
    )
    for s in (-1, 1):
        f.stroke(
            "Violet braid",
            "6b395c",
            [
                (s * 0.175, 2.24, 0.101),
                (s * 0.219, 2.223, 0.034),
                (s * 0.197, 2.177, -0.107),
                (s * 0.104, 2.12, -0.15),
                (0, 2.10, -0.169),
            ],
            0.016,
            n=9,
        )
        f.stroke(
            "Clasp chains",
            "d19d64",
            [
                (s * 0.227, 1.671, 0.021),
                (s * 0.17, 1.574, 0.148),
                (s * 0.063, 1.554, 0.174),
                (0, 1.625, 0.187),
            ],
            0.009,
            n=7,
            metal=0.36,
        )


def kanade(f):
    wind(f)
    # Cut the uniform hem on the bias. Transform normals with the cofactor of
    # the same deformation; the welts and the inner pleats must stay in register.
    for label in (
        "Tailored skirt pleats",
        "Folded skirt facing",
        "Finished skirt hem",
        "Petticoat glimpse",
    ):
        for part in f.model.groups[label].values():
            p = np.asarray(part.vertices)
            x, y, z = p[:, 0].copy(), p[:, 1].copy(), p[:, 2].copy()
            t = np.clip((1.74 - y) / 0.49, 0, 1)
            wave = 0.068 * np.sin(11 * x + 5 * z) + 0.15 * x + 0.022
            p[:, 0] += (0.096 + 0.28 * x) * t * t
            p[:, 1] += wave * t * t
            p[:, 2] += 0.12 * t * t * z
            j = np.broadcast_to(np.eye(3), (len(p), 3, 3)).copy()
            j[:, 0, 0] += 0.28 * t * t
            j[:, 0, 1] -= 2 * t * (0.096 + 0.28 * x) / 0.49
            j[:, 1, 0] += t * t * (0.748 * np.cos(11 * x + 5 * z) + 0.15)
            j[:, 1, 1] -= 2 * t * wave / 0.49
            j[:, 1, 2] += t * t * 0.34 * np.cos(11 * x + 5 * z)
            j[:, 2, 1] -= 2 * t * 0.12 * z / 0.49
            j[:, 2, 2] += 0.12 * t * t
            p[:, 3:6] = unit(np.einsum("ni,nij->nj", p[:, 3:6], np.linalg.inv(j)))
            # Reduce bulk only where the skirt is hidden inside the jacket.
            # Its narrow waistband must not break through the front panels.
            inset = np.clip((p[:, 1] - 1.49) / 0.23, 0, 1)
            envelope = 1 - 0.23 * inset * inset * (3 - 2 * inset)
            slope = -6 * inset * (1 - inset)
            nx, ny, nz = p[:, 3:6].copy().T
            nx /= envelope
            nz /= envelope
            ny -= slope * (nx * p[:, 0] + nz * p[:, 2])
            p[:, 3:6] = unit(np.stack((nx, ny, nz), axis=1))
            p[:, 0] *= envelope
            p[:, 2] *= envelope
            part.vertices = p.tolist()
    # Pattern the jacket over the flared skirt. The two arched front edges
    # form a notch in the middle and leave room for the wind-blown pleats.
    clear_groups(f, ("Waistband", "Pocket welts", "Blazer overlap", "Buttons"))
    rows = []
    a = np.linspace(-pi, pi, 100, endpoint=False)
    for u in np.linspace(0, 1, 16):
        w = (1 - u) ** 1.47
        spread = 1.0 + 0.025 * w * np.sin(5 * a + 0.7)
        rows.append(
            np.stack(
                [
                    (0.203 + 0.204 * w) * np.sin(a) * spread + 0.031 * w,
                    1.486
                    + 0.35 * u
                    + w
                    * (
                        0.061 * np.exp(-((a / 0.16) ** 2))
                        + 0.026 * np.sin(3 * a)
                        + 0.053 * np.sin(a)
                    ),
                    (0.162 + 0.124 * w) * np.cos(a) * spread + 0.012,
                ],
                axis=1,
            )
        )
    f.surface(
        "Fitted blazer tails",
        f.model.material("Blazer twill", "ded3bd", double=True),
        rows,
    )
    f.stroke(
        "Jacket hem", "c3af97", np.vstack([rows[0], rows[0][0]]), 0.006, n=6, steps=1
    )
    f.stroke(
        "Blazer overlap",
        "b39b85",
        [
            (0, 1.972, 0.192),
            (0.017, 1.84, 0.183),
            (0.021, 1.76, 0.19),
            (0.024, 1.65, 0.237),
            (0.03, 1.553, 0.298),
        ],
        0.005,
        n=6,
    )
    # Solid turnback cuffs cover the old narrow piping, and the folded collar
    # rests outside the fitted blazer instead of disappearing inside the shirt.
    for s, arm in zip((-1, 1), f.pose[2:]):
        elbow, hand = map(np.array, arm)
        d = unit(elbow - hand)
        top = hand + d * 0.138
        f.stroke(
            "Twill turnback cuffs",
            "44374f",
            [hand - 0.004 * d, hand + 0.006 * d, top - 0.012 * d, top, top + 0.01 * d],
            [0.086, 0.093, 0.094, 0.096, 0.089],
            n=24,
        )
        f.stroke(
            "Cuff piping", "776987", [top - 0.021 * d, top - 0.013 * d], 0.095, n=22
        )
        f.panel(
            "Notched blazer collar",
            "ebe2d3",
            [
                (s * 0.118, 2.305, 0.094),
                (s * 0.196, 2.21, 0.119),
                (s * 0.135, 2.165, 0.186),
                (s * 0.176, 2.136, 0.159),
                (s * 0.026, 1.971, 0.182),
                (s * 0.077, 2.184, 0.197),
            ],
            0.009,
        )
        f.stroke(
            "Contrast lapel braid",
            "b19578",
            [
                (s * 0.19, 2.212, 0.134),
                (s * 0.146, 2.171, 0.189),
                (s * 0.168, 2.133, 0.177),
                (s * 0.028, 1.975, 0.197),
            ],
            0.005,
            n=6,
        )
        f.stroke(
            "Blazer pocket binding",
            "514359",
            [
                rows[j][50 + s * k] + [s * 0.002, 0, 0.003]
                for j, k in ((4, 7), (5, 10), (6, 14))
            ],
            0.012,
            n=7,
        )
    f.bow("Grosgrain school ribbon", (0, 2.208, 0.216), 0.093, "46354d")
    for h, z in ((1.88, 0.185), (1.748, 0.193), (1.62, 0.246)):
        f.orb(
            "Amber school buttons",
            "aa8258",
            (0.067, h, z),
            (0.017, 0.017, 0.009),
            metal=0.6,
            n=12,
            rows=7,
        )
    # The swept back tips continue past the short layers and break the right
    # outline above the lifted sleeve. All locks originate in the same nape.
    mat = hair_finish(f, "edeafc", "cac9e6")
    for i in range(5):
        t = i / 4
        path = [
            (0.043, 2.974, -0.195),
            (0.245, 2.757, -0.242),
            (0.457, 2.59 - 0.119 * t, -0.288),
            (0.672, 2.628 - 0.276 * t, -0.36 + 0.072 * t),
            (0.892 - 0.156 * t, 2.749 - 0.43 * t, -0.298 + 0.126 * t),
            (
                1.088 - 0.20 * t,
                2.77 - 0.474 * t + 0.066 * sin(i * 2),
                -0.293 + 0.168 * t,
            ),
        ]
        ribbon(
            f,
            "Lifted nape locks",
            mat,
            path,
            [0.018, 0.04, 0.047, 0.037, 0.022, 0.001],
            roll=0.58 - 0.31 * i,
            steps=4,
        )


def shiro(f):
    # Both feet rest on the same plane as the compressed tube. Angle the
    # entire seated pose towards the left and feather the offset into the hip.
    for _, ankle in f.pose[:2]:
        f.orb(
            "Ankle transition",
            "ffe2d2",
            np.array(ankle) + [0, -0.016, 0.004],
            (0.047, 0.060, 0.050),
            n=18,
            rows=12,
        )
    for name in (
        "Leg sculpture",
        "Instep and heel",
        "Five posed toes",
        "Ankle transition",
    ):
        for part in f.model.groups[name].values():
            pts = np.asarray(part.vertices)
            x, y, z = pts[:, :3].copy().T
            t = np.clip((z - 0.49) / 0.47, 0, 1)
            h = 0.176 * t * t * (3 - 2 * t)
            a = -0.303
            pts[:, 0] = x * cos(a) + z * sin(a)
            pts[:, 1] = y + h
            pts[:, 2] = -x * sin(a) + z * cos(a)
            nx, ny, nz = pts[:, 3:6].copy().T
            nz -= ny * 1.056 * t * (1 - t) / 0.47
            pts[:, 3:6] = unit(
                np.stack(
                    [nx * cos(a) + nz * sin(a), ny, -nx * sin(a) + nz * cos(a)], axis=1
                )
            )
            part.vertices = pts.tolist()
    # The seat and ankles remain fixed while the torso turns. Group the two
    # thighs with the same rigid float frame as the feet, even above the rim.
    f.model.groups["Float seated legs"] = f.model.groups.pop("Leg sculpture")
    # Use one primary crown with radial enamel inserts, rather than five
    # disconnected small triangles disappearing into the scalp.
    clear_groups(f, ("Golden crown", "Crown points", "Crown turquoise", "Flyaway lock"))
    p = np.array([-0.143, 3.125, -0.014])
    u = np.array([0.945, 0.326, 0])
    up = np.array([-0.326, 0.945, 0])
    v = np.array([0.0, 0.0, 1.0])
    gold = "cc9846"
    for h, r, w in (
        (-0.024, 0.151, 0.018),
        (0.01, 0.166, 0.009),
        (0.024, 0.169, 0.006),
    ):
        f.loop("Golden crown", gold, p + h * up, r * u, r * v, w, metal=0.56)
    for j in range(6):
        a = pi * j / 3 + pi / 6
        d = cos(a) * u + sin(a) * v
        e = -sin(a) * u + cos(a) * v
        tip = p + 0.24 * d + (0.184 + 0.036 * cos(2 * a)) * up
        for material, color, layer, scale in (
            ("Crown points", gold, 0, 1),
            ("Crown turquoise", "369caa", 0.012, 0.55),
        ):
            anchor = p + 0.164 * d
            outline = np.array(
                [anchor - 0.069 * e, tip, anchor + 0.069 * e, anchor - 0.026 * up]
            )
            inset = anchor + 0.047 * up
            f.panel(
                material,
                color,
                inset + (outline - inset) * scale + layer * d,
                0.009 if not layer else 0.004,
                0.55 if not layer else 0.19,
            )
        f.orb(
            "Crown points",
            "ebbc62",
            tip,
            (0.011, 0.014, 0.011),
            n=10,
            rows=6,
            metal=0.43,
        )
    for i in range(3):
        f.lock(
            "Flyaway lock",
            mix(f.hair, "f8f1fc", 0.20 * i),
            [
                (0.04, 3.108, -0.025),
                (0.16, 3.266, -0.078),
                (0.306, 3.288 - 0.058 * i, -0.065),
                (0.435 + 0.025 * i, 3.192 - 0.076 * i, -0.042),
                (0.448 + 0.03 * i, 3.101 - 0.076 * i, 0.016),
            ],
            [0.026, 0.022, 0.016, 0.012, 0.0009],
        )
    # Lift the lower edge of the fan over the ring; fine open curls pick up
    # the cream, salmon and blue sections visible on the back of the edition.
    for i, tip in enumerate(("f9e4b2", "ffeed5", "ffeac3", "f5ddc6")):
        t = i / 3
        p = [
            (0.156 - 0.16 * t, 2.95, -0.245),
            (-0.157, 2.647, -0.313),
            (-0.38, 2.435 - 0.14 * t, -0.39),
            (-0.72, 2.400 - 0.25 * t, -0.50 + 0.245 * t),
            (-1.07, 2.54 - 0.39 * t, -0.48 + 0.29 * t),
            (-1.39, 2.65 - 0.47 * t, -0.328 + 0.192 * t),
            (-1.653 + 0.16 * t, 2.56 - 0.441 * t, -0.26 + 0.32 * t),
            (-1.812 + 0.31 * t, 2.394 - 0.5 * t, -0.046 + 0.24 * t),
            (-1.78 + 0.386 * t, 2.231 - 0.46 * t, 0.147 + 0.18 * t),
            (-1.65 + 0.41 * t, 2.182 - 0.375 * t, 0.212 + 0.14 * t),
            (-1.56 + 0.42 * t, 2.24 - 0.288 * t, 0.226 + 0.16 * t),
        ]
        mat = hair_finish(f, tip, ("f9c6dd", "ee9bc4", "f2a2c2", "faa1bd")[i])
        ribbon(
            f,
            "Pastel fan curls",
            mat,
            p,
            [
                0.028,
                0.06,
                0.061,
                0.056,
                0.054,
                0.065,
                0.042,
                0.033,
                0.029,
                0.014,
                0.0013,
            ],
            roll=0.57 - i * 0.39,
            camber=0.39,
            steps=4,
        )
    # Continuous ivory fabric, bound straps and a centre-back fastening.
    # Part of the old two-dimensional trim stopped at the shoulder seam.
    clear_groups(
        f,
        ("Bandeau", "Halter straps", "Bodice ribbon", "Waist wrap", "Swimwear ribbon"),
    )
    a = np.linspace(-pi, pi, 96, endpoint=False)
    rows = []
    for h, rx, rz, shift in (
        (1.517, 0.238, 0.177, 0),
        (1.552, 0.247, 0.176, 0),
        (1.654, 0.236, 0.168, 0),
        (1.793, 0.192, 0.147, 0),
        (1.914, 0.197, 0.151, 0.003),
        (2.027, 0.238, 0.18, 0.004),
        (2.083, 0.257, 0.205, 0.014),
        (2.129, 0.265, 0.205, 0.015),
        (2.178, 0.26, 0.169, 0.015),
    ):
        r = np.stack(
            [rx * np.sin(a), h + 0.009 * np.sin(4 * a), shift + rz * np.cos(a)], axis=1
        )
        rows.append(r)
    f.surface("Ivory fabric and back panel", f.material("fff6f1"), rows)
    for s in (-1, 1):
        strap = [
            (s * 0.17, 2.157, 0.167),
            (s * 0.186, 2.245, 0.101),
            (s * 0.166, 2.292, 0.014),
            (s * 0.158, 2.274, -0.079),
            (s * 0.144, 2.166, -0.14),
        ]
        f.stroke(
            "Ivory shoulder bindings",
            "f9ede7",
            strap,
            [0.022, 0.021, 0.022, 0.025, 0.024],
            0.010,
            n=12,
            steps=5,
        )
    flounce = []
    for t in np.linspace(0, 1, 7):
        edge = rows[-1].copy()
        edge[:, 0] += (0.004 + t * (0.018 + 0.012 * np.sin(23 * a))) * np.sin(a)
        edge[:, 1] += 0.003 - t * (0.076 + 0.012 * np.cos(23 * a))
        edge[:, 2] += (0.005 + t * (0.046 + 0.013 * np.sin(23 * a))) * np.cos(a)
        flounce.append(edge)
    f.surface(
        "Gathered ivory flounce",
        f.model.material("Pearl canvas", "fff9f5", double=True),
        flounce,
        reverse=True,
    )
    f.stroke(
        "Bound scallops",
        "efc8ce",
        np.vstack([flounce[-1], flounce[-1][0]]),
        0.004,
        n=6,
        steps=1,
    )
    f.bow("Centre back ties", (0, 2.139, -0.186), 0.070, "d87a8a")
    f.bow("Ribbon knot", (0, 2.118, 0.254), 0.087, "c84061")
    # Inflatable: a taper from the printed chamber into a translucent, crimped
    # outer flange. Its matching ribbed contour runs under the weld, not on top.
    a = np.linspace(-pi, pi, 180, endpoint=False)
    weld = []
    for t in np.linspace(0, 1, 7):
        wave = 0.013 * np.cos(30 * a + 0.08 * t)
        r = 0.205 + t * (0.04 + wave)
        weld.append(
            np.stack(
                [
                    (0.64 + r) * np.sin(a),
                    1.374
                    + 0.011 * np.cos(2 * a)
                    - 0.051 * t
                    - 0.013 * t * np.sin(30 * a),
                    -0.045 + (0.5 + r) * np.cos(a),
                ],
                axis=-1,
            )
        )
    f.surface(
        "Vinyl pinch flange",
        f.model.material("Violet vinyl flange", "ac86c8", 0.05, 0.22, double=True),
        weld,
        reverse=True,
    )
    f.stroke(
        "Vinyl scallop weld",
        "8261ae",
        np.vstack([weld[-1], weld[-1][0]]),
        0.005,
        n=6,
        steps=1,
    )
    f.loop(
        "Vinyl lower binding",
        "cfa9e1",
        (0, 1.285, -0.045),
        (0.795, 0, 0),
        (0, 0, 0.659),
        0.008,
        n=88,
    )


def elaina(f):
    # The hatband, its upturned brim and the pendant are all in the rigid
    # head frame. Shaping the pink underside separately avoids a paper edge.
    for g in ("Milled felt brim", "Contrasting underbrim", "Rolled brim binding"):
        for part in f.model.groups[g].values():
            p = np.asarray(part.vertices)
            x = p[:, 0].copy()
            y = p[:, 1].copy()
            z = p[:, 2].copy() + 0.035
            a = np.clip((-x - 0.11) / 0.535, 0, 1)
            p[:, 0] = 1.108 * x
            p[:, 1] = y + 0.187 * a * a - 0.072 * z
            p[:, 2] = z * 1.092 - 0.035
            nx, ny, nz = p[:, 3:6].copy().T
            p[:, 3:6] = unit(
                np.stack(
                    [
                        (nx + 0.374 * a * ny / 0.535) / 1.108,
                        ny,
                        (nz + 0.072 * ny) / 1.092,
                    ],
                    axis=1,
                )
            )
            part.vertices = p.tolist()
    f.stroke(
        "Creased crown",
        "504255",
        [
            (0.277, 3.514, -0.071),
            (0.346, 3.485, -0.039),
            (0.397, 3.40, -0.021),
            (0.421, 3.405, 0.031),
            (0.44, 3.449, 0.048),
        ],
        [0.051, 0.047, 0.037, 0.018, 0.003],
        n=14,
        steps=5,
    )
    f.stroke(
        "Woven hatband",
        "ac7895",
        [
            (-0.257, 3.12, -0.012),
            (-0.299, 3.186, -0.054),
            (-0.327, 3.219, -0.11),
            (-0.327, 3.205, -0.152),
            (-0.28, 3.147, -0.127),
            (-0.253, 3.116, -0.049),
        ],
        [0.018, 0.054, 0.052, 0.045, 0.032, 0.016],
        0.012,
        ref=(0.6, -0.5, 0.3),
        n=12,
    )
    for i in range(4):
        centre = (0.428, 3.428 - i * 0.026, 0.048)
        f.loop(
            "Woven hatband",
            "d3a758",
            centre,
            (0.009, 0, 0) if i % 2 == 0 else (0, 0, 0.009),
            (0, 0.017, 0),
            0.003,
            metal=0.58,
            n=14,
        )
    f.stroke(
        "Woven hatband",
        "e1ae55",
        [
            (0.428, 3.342, 0.048),
            (0.428, 3.285, 0.048),
            (0.428, 3.259, 0.048),
            (0.428, 3.248, 0.048),
        ],
        [0.005, 0.031, 0.024, 0.001],
        n=12,
        metal=0.5,
    )
    # Retain two independent posts and place both precisely beneath the broom.
    # The previous left post was behind its point of support.
    clear_groups(f, ("Broom display posts", "Broom handle", "Broom twigs"))
    rod = "Broom display posts"
    f.stroke(
        "Broom handle",
        "705046",
        [
            (-1.229, 1.839, 0.148),
            (-1.15, 1.809, 0.149),
            (-0.947, 1.717, 0.137),
            (-0.665, 1.636, 0.091),
            (-0.31, 1.575, 0.03),
            (0.134, 1.511, -0.03),
            (0.62, 1.437, -0.112),
            (0.826, 1.403, -0.144),
        ],
        [0.052, 0.048, 0.041, 0.042, 0.039, 0.044, 0.046, 0.049],
        n=20,
        steps=5,
    )
    for x, y, z in ((-0.67, 1.622, 0.092), (0.62, 1.431, -0.112)):
        f.stroke(rod, "ada29b", [(x, 0.085, z), (x, y, z)], 0.016, n=12)
        for yy in (0.087, y - 0.061):
            f.loft(
                rod,
                "ac8856",
                [
                    (yy, 0.042, 0.042, x, z),
                    (yy + 0.008, 0.042, 0.042, x, z),
                    (yy + 0.018, 0.027, 0.027, x, z),
                    (yy + 0.053, 0.022, 0.022, x, z),
                ],
                metal=0.48,
                n=20,
            )
    for j in range(31):
        a = j * 2 * pi / 31
        c = cos(a)
        s = sin(a)
        r = 0.13 + 0.017 * sin(3 * a)
        y = 1.415
        f.stroke(
            "Broom twigs",
            mix("5b4242", "b38760", 0.45 + 0.26 * sin(3 * j)),
            [
                (0.727, y, 0.025 * s - 0.148),
                (0.961, y + 0.096 * c, -0.15 + 0.104 * s),
                (1.053, y + r * c + 0.04, -0.149 + r * s),
                (1.235, y + 0.139 * c + 0.087, -0.153 + 0.146 * s),
                (
                    1.357 + 0.064 * sin(3 * j),
                    y + 0.169 * c + 0.127 + 0.04 * sin(7 * j),
                    -0.172 + 0.166 * s,
                ),
            ],
            [0.009, 0.022, 0.034, 0.025, 0.003],
            n=8,
            steps=4,
        )
    for j in range(3):
        f.loop(
            "Broom binding",
            "cc8b98",
            (0.732 + 0.019 * j, 1.43 - 0.004 * j, -0.132),
            (0.011, 0.083, 0),
            (0, 0, 0.083),
            0.009,
            n=24,
        )
    for s in (-1, 1):
        f.stroke(
            "Broom ribbon",
            "ae6385",
            [
                (0.824, 1.39, -0.044),
                (0.892, 1.317, -0.011),
                (0.956 + s * 0.016, 1.279 + s * 0.039, -0.014),
                (1.076 + s * 0.028, 1.248 + s * 0.071, -0.027),
                (1.129 + s * 0.044, 1.283 + s * 0.073, -0.054),
            ],
            [0.016, 0.021, 0.022, 0.016, 0.001],
            0.008,
            ref=(0, 1, 0),
            n=10,
        )
    # Gilt lunar calendar inlaid into a broad blue enamel base, sized to the
    # existing contact surface and kept out of the hand and head pose fields.
    for r, w in ((0.942, 0.007), (0.896, 0.0038), (0.695, 0.004)):
        f.loop(
            "Plinth inlay",
            "d8b67b",
            (0, 0.089, 0),
            (0.9 * r, 0, 0),
            (0, 0, 0.48 * r),
            w,
            metal=0.42,
            n=94,
        )
    for j in range(24):
        a = j * pi / 12
        d = np.array([0.9 * cos(a), 0, 0.48 * sin(a)])
        e = np.array([-0.9 * sin(a), 0, 0.48 * cos(a)])
        p = np.array([0, 0.091, 0])
        if j % 3 == 0:
            f.panel(
                "Plinth inlay",
                "e0c288",
                [
                    p + 0.59 * d,
                    p + 0.789 * d + 0.043 * e,
                    p + 0.875 * d,
                    p + 0.789 * d - 0.043 * e,
                ],
                0.002,
                0.44,
            )
        else:
            f.stroke(
                "Plinth inlay",
                "d7b57d",
                [p + 0.812 * d, p + 0.887 * d],
                0.004,
                n=6,
                metal=0.48,
            )
    # A crescent cut as one strip avoids coplanar overlapping discs.
    t = np.linspace(-pi / 2, pi / 2, 48)
    rim = np.stack(
        [-0.28 * np.cos(t), np.full_like(t, 0.092), 0.227 * np.sin(t)], axis=1
    )
    inner = rim.copy()
    inner[:, 0] += 0.145 * np.cos(t) + 0.003
    f.surface(
        "Plinth inlay",
        f.model.material("Crescent enamel", "e1c07e", 0.49, 0.29, double=True),
        [rim, inner],
        closed=False,
    )
    for i in range(4):
        x = 0.172 + 0.051 * i
        z = -0.092 + 0.094 * i - 0.04 * sin(4 * i)
        f.orb(
            "Plinth inlay",
            "dfb873",
            (x, 0.09, z),
            (0.018, 0.004, 0.016),
            n=8,
            rows=4,
            metal=0.44,
        )
