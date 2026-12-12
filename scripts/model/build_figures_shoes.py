"""Shoemaker's lasts, uppers and tread for the gallery statuettes (Y up, +Z forward)."""

from math import pi

import numpy as np
from build_figures_angel_costume import platform_shoes
from build_figures_shapes import mix


def footwear(f, foot, side):
    n = f.num
    # A lifted shoe points away from the knee. Rotate the complete last,
    # including its welt, heel and buckles, around the actual ankle.
    pitch = {
        1: (0, 19),
        2: (0, 23),
        4: (72, 63),
        5: (44, 0),
        8: (29, 35),
        9: (0, 56),
        11: (0, 43),
        12: (54, 0),
    }.get(n, (0, 0))[0 if side < 0 else 1]
    yaw = {4: 0.61, 8: 0.18, 11: 0.36, 12: 0.31}.get(n, 0.16)
    if n == 8:
        # Sidesaddle, both shoes swing to the same side of the broom.
        yaw += side * 0.45

    def rot(v):
        a = np.deg2rad(pitch)
        x, y, z = v
        y, z = y * np.cos(a) - z * np.sin(a), y * np.sin(a) + z * np.cos(a)
        return np.array(
            [
                x * np.cos(yaw) + side * z * np.sin(yaw),
                y,
                z * np.cos(yaw) - side * x * np.sin(yaw),
            ]
        )

    ankle = np.asarray(f.pose[0 if side < 0 else 1][1])
    frame = ankle + rot(foot - ankle)
    toe = np.array([side * 0.10, 0.0, 0.995])
    lateral = np.array([0.995, 0, -side * 0.10])
    up = np.array([0, 1, 0])

    toe, lateral, up = map(rot, (toe, lateral, up))

    def at(x, y, z):
        return frame + x * lateral + y * up + z * toe

    if n == 8:
        # Overlap the rotated instep and the shin with a flared, embroidered boot cuff.
        shin = np.asarray(f.pose[0 if side < 0 else 1][0]) - ankle
        crest = ankle + 0.087 * shin
        f.stroke(
            "Witch ankle boots",
            "40334c",
            [at(0, 0.040, -0.065), ankle, crest],
            [0.060, 0.061, 0.069],
            n=22,
        )
        f.stroke(
            "Turned boot tops",
            "75657e",
            [ankle + 0.028 * shin, crest],
            [0.073, 0.079],
            n=22,
        )
        f.stroke(
            "Cuff gilt edge",
            "c39c69",
            [ankle + 0.077 * shin, crest],
            [0.080, 0.081],
            n=22,
            metal=0.35,
        )
        f.orb(
            "Star clasp",
            "edc079",
            ankle + [side * 0.052, 0.020, 0.041],
            (0.014, 0.017, 0.012),
            n=10,
            rows=7,
            metal=0.45,
        )
    if n == 7:
        platform_shoes(f, at, side)
        return
    if n == 6:
        # The toes share a metatarsal pad and separate only at the distal joints.
        # The shortened front of this last leaves the toe tips visible from above.
        def ring(y, x_radius, z_radius, z):
            a = np.arange(32) * 2 * pi / 32
            return [at(x_radius * np.sin(i), y, z + z_radius * np.cos(i)) for i in a]

        f.surface(
            "Instep and heel",
            f.material("ffe2d2"),
            [
                ring(*r)
                for r in [
                    (-0.051, 0.002, 0.01, 0.018),
                    (-0.049, 0.053, 0.114, 0.018),
                    (-0.034, 0.071, 0.130, 0.015),
                    (-0.009, 0.072, 0.129, 0.011),
                    (0.012, 0.065, 0.114, -0.001),
                    (0.043, 0.054, 0.072, -0.04),
                    (0.084, 0.042, 0.045, -0.072),
                ]
            ],
        )
        for j in range(5):
            x = side * (-0.047 + j * 0.024)
            length = 0.061 - 0.0057 * j
            base = at(x, -0.029, 0.103 - 0.002 * j * j)
            f.stroke(
                "Five posed toes",
                "ffe2d2",
                [
                    base,
                    base + toe * length * 0.32 + up * 0.005,
                    base + toe * length * 0.73,
                    base + toe * length,
                ],
                [0.014, 0.020 - 0.0017 * j, 0.017 - 0.0014 * j, 0.002],
                [0.011, 0.015 - 0.0012 * j, 0.013 - 0.001 * j, 0.002],
                n=12,
            )
        return
    profiles = {
        "leather": (0.084, 0.172, 0.049, 0.058),
        "boot": (0.079, 0.189, 0.074, 0.045),
        "sneaker": (0.089, 0.174, 0.035, 0.084),
        "sandal": (0.070, 0.165, 0.059, 0.039),
        "armour": (0.081, 0.204, 0.063, 0.043),
        "pump": (0.079, 0.178, 0.068, 0.034),
    }
    style = {
        1: "boot",
        2: "sandal",
        4: "sandal",
        5: "leather",
        8: "boot",
        9: "leather",
        10: "sandal",
        11: "armour",
        12: "armour",
        13: "boot",
        14: "boot",
        15: "sneaker",
        16: "pump",
        17: "pump",
    }[n]
    w, length, heel, heel_width = profiles[style]
    a = np.linspace(0, 2 * pi, 48, endpoint=False)

    def perimeter(scale, baseline, arch, top=0):
        out = []
        for angle in a:
            c = np.cos(angle)
            t = (1 + c) / 2
            x = (
                np.sin(angle)
                * w
                * (0.73 + 0.30 * t + 0.18 * np.exp(-(((t - 0.74) / 0.27) ** 2)))
            )
            # Toe box falls toward the little toe. The medial shank draws in.
            x -= side * 0.011 * t**3
            if x * side < 0:
                x *= 1 - 0.16 * np.exp(-(((t - 0.40) / 0.22) ** 2))
            z = 0.012 + c * (length if c > 0 else 0.142)
            y = (
                baseline
                + arch * np.exp(-(((t - 0.35) / 0.29) ** 2))
                + top * (1 - t) ** 1.5
            )
            out.append(at(x * scale, y, z * scale))
        return np.array(out)

    rubber = "a85376" if n == 8 else mix(f.shoe, "302932", 0.51)
    sole = [
        perimeter(0.008, -0.073, 0),
        perimeter(0.95, -0.075, 0.041),
        perimeter(1, -0.069, 0.04),
        perimeter(1, -0.050, 0.029),
        perimeter(0.975, -0.043, 0.024),
    ]
    f.surface("Lasted outsole", f.material(rubber), sole)
    if style != "sneaker":
        heel_z = -0.085
        levels = [(-0.077, 0.83), (-0.071, 0.90), (-0.067, 0.88), (-0.077 + heel, 1)]
        rings = []
        for yy, q in levels:
            rings.append(
                [
                    at(
                        heel_width * np.sign(np.sin(v)) * abs(np.sin(v)) ** 0.72 * q,
                        yy,
                        heel_z
                        + 0.048 * np.sign(np.cos(v)) * abs(np.cos(v)) ** 0.74 * q,
                    )
                    for v in a
                ]
            )
        f.surface("Stacked heel", f.material(mix(f.shoe, "433a37", 0.49)), rings)
    upper = [
        perimeter(0.965, -0.048, 0.021),
        perimeter(0.975, -0.033, 0.017),
        perimeter(0.915, -0.013, 0.015, 0.015),
    ]
    for rise, scale, rz, zc in [
        (0.011, 0.85, 0.127, 0.001),
        (0.036, 0.72, 0.095, -0.019),
        (0.060, 0.64, 0.068, -0.043),
        (0.087, 0.60, 0.053, -0.066),
    ]:
        upper.append(
            [
                at(w * scale * np.sin(v), rise + 0.006 * np.cos(v), zc + rz * np.cos(v))
                for v in a
            ]
        )
    f.surface("Shaped toe box and heel counter", f.material(f.shoe), upper)
    rim = perimeter(0.983, -0.046, 0.022)
    f.stroke(
        "Welt",
        mix(f.shoe, "d0b5a5", 0.32),
        np.vstack([rim, rim[:1]]),
        0.0028,
        n=6,
        steps=1,
    )
    if style in ("leather", "pump", "sandal"):
        # A strap that curves over the vamp, with the buckle on the outside.
        strap = np.array(
            [
                at(x, y, z)
                for x, y, z in [
                    (-0.069, -0.012, 0.026),
                    (-0.057, 0.019, 0.012),
                    (-0.025, 0.047, -0.001),
                    (0.024, 0.047, -0.002),
                    (0.055, 0.021, 0.012),
                    (0.069, -0.012, 0.026),
                ]
            ]
        )
        f.stroke(
            "Curved instep straps",
            mix(f.shoe, "fff2e1", 0.10),
            strap,
            0.012,
            0.007,
            n=10,
            ref=(0, 0, 1),
        )
        f.loop(
            "Shoe buckle",
            mix(f.trim, "c0a276", 0.60),
            at(side * 0.06, 0.017, 0.014),
            (0.003 * side, 0.013, 0),
            (0, 0.003, 0.014),
            0.0034,
            metal=0.58,
            n=18,
        )
    elif style in ("boot", "sneaker"):
        eyestay = mix(f.shoe, "42333b", 0.26)
        lace = mix(f.shoe, "fff3df", 0.43)
        for j in range(3):
            z = 0.054 - 0.030 * j
            y = 0.022 + 0.014 * j
            for d in (-1, 1):
                f.stroke(
                    "Crossed shoe laces",
                    lace,
                    [
                        at(d * 0.047, y - 0.005, z + 0.006),
                        at(d * 0.011, y + 0.012, z - 0.004),
                        at(-d * 0.038, y + 0.011, z - 0.019),
                    ],
                    0.0038,
                    n=6,
                    steps=2,
                )
                f.orb(
                    "Lace eyelets",
                    eyestay,
                    at(d * 0.046, y - 0.002, z + 0.005),
                    (0.006, 0.004, 0.006),
                    n=9,
                    rows=5,
                    metal=0.25,
                )
    else:
        toeplate = [
            at(0, 0.017, 0.145),
            at(-0.061, 0.018, 0.066),
            at(-0.049, 0.043, -0.012),
            at(0, 0.063, -0.044),
            at(0.049, 0.043, -0.012),
            at(0.061, 0.018, 0.066),
        ]
        f.panel(
            "Articulated sabaton", mix(f.shoe, "eed8a1", 0.30), toeplate, 0.007, 0.45
        )
        f.stroke(
            "Sabaton repoussé edge",
            "d9b46d",
            [toeplate[1], toeplate[0], toeplate[-1]],
            0.005,
            n=7,
        )
