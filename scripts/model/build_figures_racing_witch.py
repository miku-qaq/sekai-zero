"""Sculpted race-witch accessories and split, wind lifted mantles for the 2024 edition."""

from math import cos, pi, sin

import numpy as np
from build_figures_locks import hair_finish, ribbon
from build_figures_shapes import smooth, unit
from build_figures_tailoring import dress_panel

FROST = "f7f5ff"
PEARL = "deddf1"
ROSE = "d72278"
INK = "302839"
GOLD = "c39249"


def sparkle(f, group, origin, across, rise, r, metal=0.55, color=GOLD):
    """A four-point jewel whose long axis follows the local surface."""
    shape = []
    for i in range(8):
        a = i * pi / 4
        q = r * (1 if i % 2 == 0 else 0.325)
        shape.append(origin + q * (0.83 * cos(a) * across + sin(a) * rise))
    f.panel(group, color, shape, r * 0.087, metal)


def sorceress_hat(f):
    # The leading edge arcs high on her right and rolls up at the opposite tip.
    angle = np.linspace(-pi, pi, 121)

    def sweep(t, dy, a=angle):
        x = 0.835 * t * np.sin(a)
        z = -0.038 + 0.657 * t * np.cos(a)
        y = (
            3.077
            - 0.304 * x
            + t
            * t
            * (
                0.028 * np.sin(2 * a - 0.65)
                + 0.035 * np.cos(a)
                - 0.107 * np.sin(a) * np.cos(a)
            )
            + 0.085 * np.maximum(x, 0) ** 3
        )
        return np.stack([x, y + dy, z], axis=-1)

    levels = np.linspace(0.185, 1, 18)
    for name, dy, c, flip in (
        ("Milled felt brim", 0.016, FROST, True),
        ("Contrasting underbrim", -0.008, ROSE, False),
    ):
        f.surface(
            name,
            f.material(c),
            [sweep(t, dy) for t in levels],
            reverse=flip,
            closed=False,
        )
    f.stroke("Rolled brim binding", "eee0ef", sweep(1, 0.004), 0.013, n=8, steps=1)
    f.stroke("Woven hatband", "dcabc5", sweep(0.978, 0.015), 0.0035, n=6, steps=1)
    # Double turn the brim to bridge the gap between its two colours.
    edge = np.array([sweep(1, dy) for dy in (-0.008, 0.016)])
    f.surface("Rolled brim binding", f.material("edd8e9"), edge, closed=False)
    for rad in (0.89, 0.904):
        f.stroke(
            "Woven hatband",
            "f28db6",
            sweep(rad, -0.009),
            0.0028,
            n=6,
            steps=1,
            metal=0.21,
        )
    # Four-point decals wrap under the lifted edge, following the slanted plane.
    for deg, r in [(-1.42, 0.062), (-1.17, 0.042), (-0.992, 0.027)]:
        a = np.array(deg)
        center = sweep(0.85, -0.023, a)
        across = unit(sweep(0.85, 0, a + 0.02) - sweep(0.85, 0, a - 0.02))
        rise = unit(sweep(0.87, 0, a) - sweep(0.83, 0, a))
        sparkle(f, "Contrasting underbrim", center, across, rise, r, 0.08, FROST)
    # A soft, creased cap bends twice, ending in a suspended brass star.
    rows = smooth(
        [
            (0, 3.078, -0.036, 0.287),
            (0.001, 3.125, -0.041, 0.302),
            (0.027, 3.190, -0.042, 0.263),
            (0.065, 3.263, -0.045, 0.207),
            (0.094, 3.350, -0.041, 0.138),
            (0.119, 3.421, -0.029, 0.086),
            (0.138, 3.485, -0.019, 0.029),
            (0.179, 3.438, -0.014, 0.040),
            (0.240, 3.381, -0.023, 0.041),
            (0.280, 3.375, -0.014, 0.034),
            (0.287, 3.315, 0.005, 0.032),
            (0.333, 3.272, 0.020, 0.025),
            (0.438, 3.251, 0.036, 0.006),
        ],
        4,
    )
    lean = np.interp(
        np.arange(len(rows)) / 4,
        [0, 4, 5, 6, 7, 9, 12],
        [0, 0.1, 0.3, 1.36, 2.17, 1.97, 1.8],
    )
    side = np.column_stack([np.cos(lean), -np.sin(lean), np.zeros_like(lean)])
    back = np.tile(np.array([0.0, 0.0, -1.0]), (len(rows), 1))
    u = np.arange(48) * 2 * pi / 48
    rings = []
    for i, (x, y, z, w) in enumerate(rows):
        t = i / (len(rows) - 1)
        q = w * (1 + 0.095 * np.cos(4 * u + 13 * t) + 0.033 * np.sin(7 * u + 19 * t))
        points = [x, y, z] + q[:, None] * (
            side[i] * np.cos(u[:, None]) + 0.89 * back[i] * np.sin(u[:, None])
        )
        points[:, 1] -= 0.304 * (points[:, 0] - x) * max(0, 1 - 4.6 * t)
        rings.append(points)
    f.surface("Creased crown", f.material(FROST), rings, reverse=False)
    sparkle(
        f,
        "Magenta fascinator",
        np.array([0.482, 3.239, 0.046]),
        np.array([1.0, -0.18, 0]),
        np.array([0.17, 1.0, 0]),
        0.066,
    )
    f.orb(
        "Magenta fascinator",
        "f0c47d",
        (0.482, 3.239, 0.050),
        (0.018, 0.022, 0.012),
        metal=0.60,
    )
    for side in (-1, 1):
        p = np.array([side * 0.221, 3.120 - side * 0.071, 0.165])
        f.panel(
            "Woven hatband",
            INK,
            [
                p + [-0.062, 0, 0.003],
                p + [-0.026, 0.062, 0],
                p + [0.067, 0.025, 0.009],
                p + [0.069, -0.026, 0],
            ],
            0.012,
        )
        f.stroke(
            "Magenta fascinator",
            FROST,
            [
                p + [0.025 * side, 0, 0.005],
                p + [0.039 * side, 0.060, 0],
                p + [0.006 * side, 0.133, -0.021],
            ],
            [0.044, 0.056, 0.004],
            n=15,
            steps=6,
        )
        f.stroke(
            "Magenta fascinator",
            PEARL,
            [p, p + [0.066 * side, 0.043, 0.023], p + [0.091 * side, 0.069, 0.018]],
            [0.024, 0.043, 0.004],
            n=12,
        )
    for i in range(3):
        a = 0.91 + 0.094 * i
        p = sweep(0.882, 0.026, np.array(a))
        f.panel(
            "Milled felt brim",
            GOLD,
            [
                p + [-0.019, 0.006, -0.021],
                p + [-0.028, 0.007, 0.012],
                p + [0.015, -0.002, 0.025],
                p + [0.026, -0.003, -0.010],
            ],
            0.004,
            0.51,
        )


def umbrella(f):
    """The closed race parasol has a fluted sleeve above an exposed rib cage."""
    p = np.array([-1.090, 2.128, 0.185])
    q = np.array([0.955, 0.495, 0.402])
    d = unit(q - p)
    u = unit(np.cross([0, 0, 1], d))
    v = np.cross(d, u)

    def at(t, x=0, z=0):
        return p + t * (q - p) + u * x + v * z

    def ring(t, r, width, color):
        f.loop(
            "Race umbrella collars", color, at(t), r * u, r * v, width, metal=0.35, n=36
        )

    f.stroke(
        "Race umbrella shaft",
        "c8c8d8",
        [at(-0.120), at(0.0), at(0.09), at(0.415), at(0.735), at(1.025)],
        0.016,
        n=16,
        metal=0.36,
    )
    f.stroke(
        "Race umbrella grip",
        INK,
        [at(-0.085), at(-0.008), at(0.060)],
        [0.021, 0.019, 0.014],
        n=16,
    )
    f.stroke(
        "Race umbrella crook",
        FROST,
        [at(-0.095), at(-0.128), at(-0.187, -0.076, 0.018), at(-0.256, -0.181, 0.026)],
        [0.031, 0.051, 0.048, 0.018],
        depth=[0.026, 0.038, 0.029, 0.020],
        ref=u,
        n=14,
    )
    f.stroke(
        "Race umbrella crook",
        INK,
        [at(-0.132, -0.049), at(-0.183, -0.114), at(-0.248, -0.206)],
        [0.013, 0.020, 0.011],
        n=10,
    )
    # The bow is above the hand, exposing the palm on the narrow grip.
    anchor = at(-0.069, 0.007, 0.041)
    for s in (-1, 1):
        f.stroke(
            "Race umbrella bow",
            FROST,
            [
                anchor,
                anchor + s * 0.068 * u + 0.033 * v,
                anchor + s * 0.136 * u + 0.045 * v,
                anchor + s * 0.130 * u + 0.003 * v,
                anchor + s * 0.089 * u - 0.029 * v,
                anchor,
            ],
            [0.020, 0.049, 0.073, 0.067, 0.043, 0.016],
            depth=[0.012, 0.015, 0.014, 0.014, 0.012, 0.010],
            n=14,
            ref=d,
        )
        ribbon(
            f,
            "Race umbrella bow",
            f.material(PEARL),
            [
                anchor,
                anchor + [0.008 * s, -0.085, 0.045],
                anchor + [0.074 * s, -0.182, 0.048],
                anchor + [0.113 * s, -0.245, 0.041],
            ],
            [0.024, 0.031, 0.044, 0.022],
            roll=s * 0.47,
            camber=0.18,
        )
    f.orb("Race umbrella bow", FROST, anchor, (0.042, 0.041, 0.039))
    f.stroke(
        "Race umbrella case",
        FROST,
        [at(0.282), at(0.313), at(0.382), at(0.401)],
        [0.036, 0.115, 0.108, 0.069],
        n=24,
        ref=u,
    )
    f.stroke(
        "Race umbrella case",
        PEARL,
        [at(0.4), at(0.455), at(0.472)],
        [0.061, 0.061, 0.046],
        n=22,
    )
    for t, w, c in [
        (0.291, 0.049, PEARL),
        (0.338, 0.113, FROST),
        (0.391, 0.087, INK),
        (0.414, 0.061, ROSE),
        (0.445, 0.060, ROSE),
        (0.462, 0.053, PEARL),
    ]:
        ring(t, w, 0.007, c)
    f.stroke(
        "Race umbrella case",
        INK,
        [at(0.315, 0.016, 0.114), at(0.351, 0.010, 0.117), at(0.376, -0.021, 0.112)],
        0.010,
        n=8,
    )
    f.stroke(
        "Race umbrella core",
        INK,
        [at(0.475), at(0.613), at(0.952), at(1)],
        [0.029, 0.042, 0.062, 0.046],
        n=16,
        ref=u,
    )
    f.stroke(
        "Race umbrella canopy",
        PEARL,
        [at(0.545), at(0.647), at(0.727), at(0.805)],
        [0.032, 0.084, 0.092, 0.075],
        n=20,
        ref=u,
    )
    for t, r, c in [
        (0.511, 0.038, INK),
        (0.554, 0.052, FROST),
        (0.601, 0.081, INK),
        (0.623, 0.091, FROST),
        (0.793, 0.122, PEARL),
        (0.806, 0.121, FROST),
        (0.951, 0.068, ROSE),
    ]:
        ring(t, r, 0.010, c)
    for j in range(7):
        a = 2 * pi * j / 7
        radial = cos(a) * u + sin(a) * v
        line = [
            at(t) + radial * r
            for t, r in [
                (0.563, 0.041),
                (0.638, 0.084),
                (0.795, 0.114),
                (0.926, 0.155),
                (0.993, 0.177),
            ]
        ]
        f.stroke(
            "Folded umbrella ribs",
            "e1dfeb",
            line,
            [0.010, 0.010, 0.009, 0.012, 0.010],
            n=8,
            steps=4,
            metal=0.25,
        )
        f.orb(
            "Race umbrella ferrules",
            FROST,
            line[-1],
            (0.024, 0.024, 0.024),
            n=12,
            rows=7,
        )
        f.stroke(
            "Race umbrella spreaders",
            "c9c4d4",
            [at(0.707) + radial * 0.065, line[2], at(0.865) + radial * 0.145],
            0.005,
            n=6,
            metal=0.36,
        )
    f.orb(
        "Race umbrella ferrules", "b7b4c1", at(1.024), (0.027, 0.027, 0.027), metal=0.42
    )


def racewear(f):
    sorceress_hat(f)
    umbrella(f)
    # A padded cowl closes over a contrasting bib and a gold clasp.
    f.loft(
        "Folded racing hood",
        FROST,
        [
            (2.233, 0.247, 0.167, 0, -0.036),
            (2.285, 0.263, 0.173, 0, -0.053),
            (2.338, 0.209, 0.149, 0, -0.037),
            (2.385, 0.135, 0.119, 0, -0.017),
            (2.390, 0.105, 0.100),
        ],
        n=48,
        fold=0.064,
        waves=5,
    )
    for s in (-1, 1):
        f.panel(
            "Competition lapels",
            INK,
            [
                (0, 2.230, 0.176),
                (s * 0.148, 2.273, 0.134),
                (s * 0.183, 2.207, 0.135),
                (s * 0.127, 2.193, 0.181),
                (0.011 * s, 2.218, 0.182),
            ],
            0.009,
        )
        f.stroke(
            "Turned hood facing",
            PEARL,
            [
                (0, 2.269, 0.152),
                (0.082 * s, 2.296, 0.139),
                (0.172 * s, 2.316, 0.094),
                (0.232 * s, 2.324, -0.045),
                (0.176 * s, 2.299, -0.179),
                (0.0, 2.287, -0.206),
            ],
            [0.024, 0.032, 0.045, 0.058, 0.047, 0.034],
            n=12,
        )
        for j in range(2):
            a = np.array([0.061 * s, 1.981 - 0.056 * j, 0.181 - 0.010 * j])
            f.stroke(
                "Jacket fasteners",
                INK,
                [a + [0.008 * s, 0.014, 0.0], a, a + [-0.010 * s, -0.012, 0]],
                0.008,
                n=9,
            )
            f.orb(
                "Jacket fasteners",
                "e0bb71",
                a + [0, 0, 0.008],
                (0.007, 0.007, 0.004),
                n=8,
                rows=6,
                metal=0.58,
            )
        f.stroke(
            "Bodice princess seams",
            "c5bfd5",
            [
                (s * 0.143, 2.195, 0.153),
                (s * 0.123, 2.130, 0.183),
                (s * 0.106, 2.041, 0.174),
                (s * 0.091, 1.920, 0.144),
                (s * 0.097, 1.823, 0.136),
                (s * 0.134, 1.713, 0.133),
            ],
            0.0033,
            n=6,
        )
        shoulder = [0.272 * s, 2.241, 0]
        f.orb("Petal cuffs", FROST, shoulder, (0.152, 0.144, 0.143), n=26, rows=17)
        for j in range(3):
            center = np.array(shoulder) + [0.063 * s, 0.072 - 0.065 * j, 0.121]
            sparkle(
                f,
                "Petal cuffs",
                center,
                np.array([1, 0, 0]),
                np.array([0, 1, 0]),
                0.022,
                0.15,
                ROSE,
            )
    f.stroke(
        "Collar brooch",
        GOLD,
        [(0, 2.224, 0.180), (0, 2.261, 0.168), (0, 2.298, 0.157)],
        [0.018, 0.023, 0.019],
        n=18,
        metal=0.60,
    )
    f.loop(
        "Bodice crest",
        ROSE,
        (0, 2.148, 0.209),
        (0.083, 0, 0),
        (0, 0.023, 0),
        0.004,
        n=32,
    )
    for i in range(5):
        x = (i - 2) * 0.021
        f.stroke(
            "Bodice crest",
            ROSE,
            [(x - 0.011, 2.140, 0.210), (x + 0.010, 2.156, 0.210)],
            0.005,
            n=6,
        )


def race_mantle(f, s):
    """The two cape panels flare behind the arms. A shorter scalloped mantle covers the join."""
    for short in [False, True]:
        t, v = np.mgrid[0:1:30j, 0:1:89j]
        # Swing the opening back to reveal the raspberry satin under each panel.
        theta = (0.75 + 1.05 * t) + (pi - 0.75 - 1.05 * t) * v
        if short:
            theta = (0.90 + 0.39 * t) + (pi - 0.90 - 0.39 * t) * v
        sc = 1 - np.abs(np.sin(pi * v * (8 if short else 9))) ** 0.62
        flutes = np.sin(4.1 * theta + 2.6 * t + 0.4 * s) + 0.32 * np.cos(
            8 * theta + 2 * t
        )
        radius = (
            0.243
            + (0.490 if short else 0.788) * t**1.02
            + (0.041 if short else 0.062) * t * flutes
        )
        x = s * radius * np.sin(theta) + 0.044 * t * t
        z = (0.155 + (0.261 if short else 0.415) * t) * np.cos(theta) - (
            0.082 if short else 0.169
        ) * t
        z += 0.049 * t * np.sin(6 * theta + 0.4 * s)
        if s < 0:
            z -= 0.18 * t * (1 - v) ** 2
        y = 2.277 - (0.462 if short else 1.357) * t
        y += (
            t
            * t
            * (
                (0.063 if short else 0.091) * np.cos(3 * theta + 1.6 * s)
                + (0.064 if short else 0.072) * sc
            )
        )
        if not short:
            y += 0.128 * t * np.sin(pi * v) - 0.133 * t * (1 - v)
            z += 0.317 * t**2 * (1 - v) ** 3
            x += s * 0.068 * t * np.sin(4 * pi * v)
        points = np.stack([x, y, z], axis=-1)
        if not short:
            # Make a softer roll at the opening and free the last scallop from
            # the sleeve. The lining, the silver edge and the shell follow it.
            turn = np.exp(-((v / 0.255) ** 2)) * t**1.46
            points[:, :, 0] += s * 0.087 * turn
            points[:, :, 1] += 0.113 * turn * np.sin(1.4 * pi * t + s * 0.51)
            points[:, :, 2] += 0.15 * turn * np.cos(pi * v * 4)
        else:
            points[:, :, 1] += 0.033 * t * np.cos(2 * pi * v)
        name = "Scalloped shoulder cape" if short else "Wind lifted racing mantle"
        dress_panel(
            f,
            name,
            points,
            FROST if short else "eeecfa",
            ROSE,
            "ded7e7",
            (s * 0.67, 0, -0.7),
            thickness=0.014,
        )
        f.stroke(name + " welt", PEARL, points[:, 0], 0.008, n=8, steps=2)
        # Fold the trim around the actual scallops and fasten the short
        # shoulder layer at the apex of every other arch.
        edge = points[-1]
        f.stroke(name + " welt", "dbc0da", edge, 0.0055, n=8, steps=1, metal=0.23)
        if not short:
            along = unit(np.gradient(edge, axis=0))
            down = unit(edge - points[-2])
            out = unit(np.cross(along, down))
            out *= np.where((out @ [s, 0, -0.7]) > 0, 1, -1)[:, None]
            for fraction, color in [(0.38, "ee91bd"), (0.61, "fff0fb")]:
                braid = edge + (points[-2] - edge) * fraction + out * 0.001
                f.stroke("Mantle bias binding", color, braid, 0.0037, n=6, steps=1)
            for j in range(5, 88, 10):
                sparkle(
                    f,
                    "Mantle foil stars",
                    points[-3, j] + out[j] * 0.004,
                    along[j],
                    down[j],
                    0.021,
                    0.30,
                    "dd6f9e",
                )
        if short:
            for j in range(7, 85, 11):
                p = points[-5, j]
                along = unit(points[-5, j + 1] - points[-5, j - 1])
                down = unit(points[-4, j] - points[-6, j])
                out = unit(np.cross(along, down))
                if np.dot(out, [s, 0, -0.65]) < 0:
                    out = -out
                sparkle(
                    f,
                    "Pierced mantle insets",
                    p + out * 0.005,
                    along * 0.64,
                    down,
                    0.022,
                    0.11,
                    "962157",
                )


def racing_locks(f, s):
    """The long sweeps cross at the waist and unroll as separate upward-facing hooks."""
    mat = hair_finish(f, "cab4ed", "13b7d1", root="008eac")
    silk = hair_finish(f, "dfcaf4", "40cce3", root="149eb6")
    spine = np.array(
        [
            (0.274, 2.975, -0.109),
            (0.487, 2.879, -0.176),
            (0.765, 2.738, -0.248),
            (0.935, 2.566, -0.301),
            (1.079, 2.409, -0.338),
            (1.239, 2.264, -0.375),
            (1.438, 2.071, -0.351),
            (1.509, 1.839, -0.285),
            (1.464, 1.621, -0.173),
            (1.352, 1.412, -0.023),
            (1.262, 1.212, 0.121),
            (1.214, 1.019, 0.202),
            (1.248, 0.845, 0.230),
            (1.329, 0.744, 0.213),
            (1.419, 0.750, 0.177),
            (1.455, 0.840, 0.161),
        ]
    )
    t = np.linspace(0, 1, len(spine))
    if s < 0:
        spine[:, 0] += 0.064 * np.sin(2 * pi * t) + 0.036 * t
        spine[:, 1] += 0.105 * np.sin(t * 2 * pi) - 0.053 * t
        spine[:, 2] -= 0.130 * np.sin(pi * t)
    # Broad locks are carved as separate volumes with independent side profiles.
    for i, (spread, w, depth) in enumerate(
        [
            (0, 0.137, 0.70),
            (-0.161, 0.082, 0.62),
            (0.164, 0.071, 0.63),
            (-0.104, 0.059, 0.54),
            (0.327, 0.041, 0.54),
            (-0.278, 0.028, 0.53),
        ]
    ):
        p = spine.copy()
        fall = np.clip((t - 0.23) / 0.60, 0, 1)
        p[:, 0] += spread * (0.31 * np.sin(pi * t) + 0.81 * fall) + 0.063 * np.sin(
            (2.36 * t + i * 0.38) * pi
        ) * np.sin(pi * t)
        p[:, 2] += (0.128 * np.sin(6.2 * t + 0.76 * i) + spread * 0.92) * np.sin(
            pi * t * 0.92
        )
        p[:, 1] += spread * (0.20 * np.sin(4.1 * pi * t) + fall)
        p[9:, 0] += (0.00, -0.125, 0.082, -0.020, -0.12, 0.052)[i] * np.arange(7) / 6
        p[10:, 1] += np.linspace(0, [0, -0.146, 0.106, 0.390, 0.120, 0.224][i], 6)
        p[11:, 2] += np.linspace(0, [0, 0.067, 0.161, -0.115, -0.124, 0.141][i], 5)
        if i == 3:
            p[-3:, 0] -= [0.087, 0.241, 0.301]
        if i == 0:
            p[-5:, 1] -= [0.01, 0.086, 0.125, 0.102, 0.049]
            p[-4:, 0] -= [0.062, 0.041, 0.018, 0.018]
        if i == 4:
            p[8:, :2] = [
                [1.76, 1.79],
                [1.74, 1.62],
                [1.65, 1.48],
                [1.53, 1.37],
                [1.381, 1.29],
                [1.259, 1.277],
                [1.188, 1.326],
                [1.177, 1.420],
            ]
        if i == 2:
            p[9:, :2] = [
                [1.548, 1.508],
                [1.483, 1.332],
                [1.448, 1.171],
                [1.477, 1.023],
                [1.544, 0.954],
                [1.617, 0.982],
                [1.646, 1.073],
            ]
        # Stagger the curls instead of mirroring their endpoints.
        if s < 0:
            p[8:, 1] += [0.016, 0.020, 0.004, -0.014, -0.036, -0.097, -0.082, -0.044]
            p[8:, 0] += [-0.033, -0.053, -0.077, -0.082, -0.094, -0.117, -0.133, -0.123]
        p[:, 0] *= s
        widths = (
            np.interp(
                t,
                [0, 0.14, 0.33, 0.535, 0.67, 0.78, 0.90, 1],
                [0.30, 0.59, 0.79, 1, 0.94, 0.61, 0.28, 0.007],
            )
            * w
        )
        group = "Parted twin-tail sweep" if i < 4 else "Separated flyaway"
        shade = mat if i in (0, 1, 4) else silk
        mesh = f.model.groups[group][shade]
        first = len(mesh.vertices)
        ribbon(
            f,
            group,
            shade,
            p,
            widths,
            roll=s * (0.44 + 0.27 * i),
            camber=depth,
            steps=5,
        )
        # Spread the head-to-body scale transition along the full arc so the
        # hair remains tangent where it passes the shoulder.
        values = np.array(mesh.vertices[first:])
        height = values[:, 1]

        def scale(lo, span, height=height):
            blend = np.clip((height - lo) / span, 0, 1)
            return 1 - 0.223 * blend**2 * (3 - 2 * blend), -0.223 * 6 * blend * (
                1 - blend
            ) / span

        a, da = scale(1.954, 1.010)
        b, db = scale(2.246, 0.33)
        ratio = a / b
        slope = (da * b - db * a) / b**2
        values[:, 3] /= ratio
        values[:, 4] -= values[:, 0] * values[:, 3] * slope
        values[:, 0] *= ratio
        values[:, 3:6] = unit(values[:, 3:6])
        mesh.vertices[first:] = values.tolist()
    # Longer mint-to-lilac side pieces lean away from her mouth at the jaw.
    p = np.array(
        [
            (0.227, 2.917, 0.131),
            (0.245, 2.774, 0.211),
            (0.235, 2.611, 0.215),
            (0.212, 2.488, 0.204),
            (0.221, 2.339, 0.211),
            (0.262, 2.197, 0.233),
            (0.331, 2.112, 0.223),
            (0.362, 2.136, 0.222),
        ]
    )
    p[:, 0] *= s
    ribbon(
        f,
        "Cheek curls",
        mat,
        p,
        [0.038, 0.056, 0.043, 0.031, 0.029, 0.029, 0.016, 0.001],
        roll=-s * 0.48,
        camber=0.60,
        steps=5,
    )
    f.orb(
        "Tie cushion",
        INK,
        (s * 0.278, 2.967, -0.110),
        (0.084, 0.074, 0.087),
        n=18,
        rows=10,
        metal=0.20,
    )
