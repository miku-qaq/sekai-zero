"""2023 racing uniform, angled cap, crossed boots and flag-bearing paddock birds."""

from math import cos, pi, sin

import numpy as np
from build_figures_anatomy import hand
from build_figures_shapes import unit
from PIL import Image, ImageDraw, ImageFont

PEARL = "eef4fa"
BLUE = "c1d6e5"
RED = "c12e42"
INK = "423447"
MINT = "21b9c5"
GOLD = "c69c51"
SKIN = "ffe2d2"
TAU = pi * 2


def seam(f, g, c, p, r=0.006, closed=False):
    if closed:
        p = np.vstack((p, p[0]))
    f.stroke(g, c, p, r, n=6, steps=1)


def star(f, name, p, r):
    # Five folded facets converge on a polished central ridge.
    for k in range(5):
        a = k * TAU / 5

        def at(t, w, a=a):
            return p + r * np.array([w * sin(t + a), w * cos(t + a), 0])

        f.panel(
            name,
            GOLD,
            [at(-pi / 5, 0.47), at(0, 1), at(pi / 5, 0.47), p],
            r * 0.105,
            0.55,
        )
    f.orb(
        name,
        "f3db94",
        p + [0, 0, 0.008],
        (r * 0.35, r * 0.35, r * 0.18),
        n=12,
        rows=7,
        metal=0.4,
    )


def cap(f):
    a = np.arange(56) * TAU / 56
    sections = [
        (0.02, -0.063),
        (0.81, -0.053),
        (0.985, -0.026),
        (1, 0.002),
        (0.97, 0.027),
        (0.81, 0.06),
        (0.59, 0.081),
        (0.27, 0.096),
        (0.006, 0.104),
    ]
    rings = []
    for r, h in sections:
        x = 0.268 * r * np.sin(a)
        z = 0.228 * r * np.cos(a)
        rings.append(
            np.column_stack((x - 0.102, 3.121 + h + 0.485 * x - 0.24 * z, 0.085 + z))
        )
    f.surface("White race beret", f.material(PEARL), rings)
    for j, c in [(2, "8aa5b6"), (4, BLUE)]:
        seam(f, "Hand stitched beret edge", c, rings[j], 0.005, True)
    for s in (-1, 1):
        p = np.array([s * 0.368, 2.948, 0.136])
        f.orb(
            "Twin-tail clasps",
            GOLD,
            p - [0, 0, 0.106],
            (0.059, 0.068, 0.12),
            n=18,
            metal=0.48,
        )
        star(f, "Twin-tail clasps", p, 0.126)
        for j in range(2):
            f.lock(
                "Twin-tail clasps",
                PEARL,
                [
                    p,
                    p + [s * 0.035, -0.106, -0.031],
                    p + [s * (0.122 + j * 0.039), -0.26, -0.059],
                    p + [s * (0.132 + j * 0.091), -0.384 + 0.04 * j, -0.068],
                ],
                [0.013, 0.024, 0.036, 0.013],
                None,
                0.29,
            )


def legs(f):
    a = np.arange(40) * TAU / 40
    for s in [-1, 1]:
        hip = np.array([s * 0.12, 1.568, 0])
        knee = (
            np.array([-0.021, 0.915, 0.156])
            if s < 0
            else np.array([0.115, 0.894, -0.031])
        )
        ankle = (
            np.array([-0.425, 0.462, -0.128])
            if s < 0
            else np.array([0.215, 0.206, 0.021])
        )

        def ring(p, w, d, peak=0, a=a):
            return p + np.column_stack(
                (
                    w * np.sin(a),
                    peak * (np.cos(2 * a) * 0.45 + np.cos(a) * 0.55),
                    d * np.cos(a),
                )
            )

        thigh = hip * 0.595 + knee * 0.405
        f.surface(
            "Thigh sculpture",
            f.material(SKIN),
            [
                ring(thigh + [0, 0.023, 0], 0.12, 0.12, 0.055),
                ring(hip * 0.81 + knee * 0.19, 0.135, 0.127),
                ring(hip, 0.116, 0.119),
            ],
        )
        rings = [
            ring(knee, 0.083, 0.088),
            ring(0.86 * knee + 0.14 * thigh, 0.084, 0.09),
            ring(0.54 * knee + 0.46 * thigh, 0.10, 0.101),
            ring(thigh, 0.122, 0.121, 0.048),
            ring(thigh + [0, 0.023, 0], 0.124, 0.123, 0.055),
        ]
        f.surface("Graphite overknees", f.material(INK, 0.14), rings)
        seam(f, "Stocking silver piping", "9e98ae", rings[-1], 0.005, True)
        for j in (6, 33):
            seam(f, "Boot pinstripes", "c2bacc", np.array(rings)[:, j], 0.004)
        # Seven paired chevrons printed directly on the curved stocking.
        for i in range(7):
            t = 0.10 + i * 0.115
            for wing in (-1, 1):
                badge = []
                for v in (t, t + 0.030):
                    curve = []
                    for u in np.linspace(0, 1, 7):
                        q = v + 0.048 * u
                        j = 0 if q < 0.14 else 1 if q < 0.46 else 2
                        bounds = (0, 0.14, 0.46, 1)
                        blend = (q - bounds[j]) / (bounds[j + 1] - bounds[j])
                        loop = (1 - blend) * rings[j] + blend * rings[j + 1]
                        k = 3 * s + wing * u * 1.7
                        m = int(np.floor(k))
                        pt = loop[m] + (k - m) * (loop[m + 1] - loop[m])
                        curve.append(pt + [0.0012 * s, 0, 0.002])
                    badge.append(curve)
                f.surface(
                    "Boot chevron transfers",
                    f.material("ded9ec", 0.19),
                    badge,
                    closed=False,
                    reverse=wing < 0,
                )
        shin = knee - ankle
        f.stroke(
            "Sculpted white greaves",
            PEARL,
            [ankle + v * shin for v in [0, 0.08, 0.31, 0.58, 0.8, 0.95, 1]],
            [0.055, 0.053, 0.062, 0.091, 0.093, 0.076, 0.077],
            n=24,
        )
        for k, c in [(0.806, INK), (0.878, BLUE)]:
            f.stroke(
                "Boot yoke",
                c,
                [ankle + shin * k, ankle + shin * (k + 0.071)],
                [0.098, 0.098],
                n=24,
            )
        mid = ankle + 0.85 * shin + [0, 0.011, 0.104]
        f.bow("Boot bows", mid, 0.066, BLUE)
        foot = ankle + [0.005 * s, -0.083, 0.044]

        def shoe(k, lo, high=0, foot=foot, a=a):
            return foot + np.column_stack(
                (
                    k * 0.075 * np.sin(a),
                    lo + high * (1 - np.cos(a)) * 0.5,
                    k * 0.159 * np.cos(a),
                )
            )

        sole = [shoe(0.01, -0.047), shoe(0.95, -0.048), shoe(1, -0.027)]
        f.surface("Scarlet racing soles", f.material(RED, 0.25), sole)
        f.surface(
            "Boot insteps",
            f.material(PEARL),
            [
                sole[-1],
                shoe(1, -0.012),
                shoe(0.88, 0.012, 0.042),
                shoe(0.65, 0.033, 0.055),
                ring(ankle, 0.056, 0.055),
            ],
        )
        f.stroke(
            "Lacquer heels",
            RED,
            [foot + [0, -0.052, -0.07], foot + [0, 0.014, -0.076]],
            [0.032, 0.041],
            n=12,
        )
        if s < 0:
            f.loft(
                "Display support",
                "c6e3eb",
                [
                    (0.078, 0.104, 0.096, foot[0], foot[2]),
                    (0.336, 0.065, 0.066, foot[0], foot[2]),
                    (0.337, 0.004, 0.004, foot[0], foot[2]),
                ],
                n=28,
                metal=0.22,
            )


def dress(f):
    # Radial folds of the short layered skirt and asymmetric racing belt.
    a = np.arange(96) * TAU / 96

    def row(t):
        pleat = 0.019 * np.sin(16 * a + 0.45 * t) + 0.008 * np.sin(32 * a)
        return np.column_stack(
            (
                (0.211 + (0.154 + pleat) * t) * np.sin(a),
                1.754 - 0.287 * t + 0.029 * t * np.sin(a + 0.7),
                (0.16 + (0.107 + pleat) * t) * np.cos(a),
            )
        )

    skirt = [row(t) for t in np.linspace(0, 1, 15)]
    f.surface(
        "Silver knife pleats",
        f.model.material("Racing silver", "dae7f1", 0.14, 0.44, double=True),
        skirt,
        reverse=True,
    )
    seam(f, "Silver skirt binding", "8ba1b0", skirt[-1], 0.007, True)
    belt = [row(t) * [1.09, 1, 1.08] for t in [0.11, 0.215, 0.352, 0.426]]
    f.surface("Scarlet utility belt", f.material(RED, 0.19), belt, reverse=True)
    for i in (0, -1):
        seam(f, "Belt topstitch", "fc9292", belt[i], 0.0036, True)
    for j in (14, 23, 31, 40, 47, 62, 76, 81):
        center = belt[2][j]
        tangent = unit(belt[2][j + 1] - belt[2][j - 1])
        outer = unit(np.cross(tangent, [0, 1, 0]))
        f.loop(
            "Belt eyelets",
            GOLD,
            center + outer * 0.003,
            tangent * 0.009,
            (0, 0.009, 0),
            0.0028,
            metal=0.54,
            n=12,
        )
    for j in [3, 10, 36, 53, 69, 86, 91]:
        seam(f, "Belt keepers", INK, np.array(belt)[:, j], 0.012)
    f.panel(
        "Belt buckle",
        GOLD,
        [
            (-0.054, 1.655, 0.21),
            (0.062, 1.655, 0.21),
            (0.062, 1.718, 0.21),
            (-0.054, 1.718, 0.21),
        ],
        0.009,
        0.47,
    )
    f.loft(
        "Fitted pearl bodice",
        PEARL,
        [
            (1.687, 0.211, 0.163),
            (1.804, 0.186, 0.145),
            (1.936, 0.194, 0.151),
            (2.088, 0.245, 0.184),
            (2.159, 0.24, 0.163),
            (2.235, 0.217, 0.109),
            (2.29, 0.105, 0.085),
        ],
        n=52,
    )
    for j in range(3):
        y = 1.796 + 0.126 * j
        r = [0.187, 0.196, 0.24][j]
        d = [0.147, 0.152, 0.181][j]
        f.loft(
            "Waist harness",
            INK,
            [(y - 0.013, r + 0.004, d + 0.004), (y + 0.013, r + 0.007, d + 0.007)],
            n=40,
        )
        for s in [-1, 1]:
            star(
                f,
                "Gilt harness buttons",
                np.array([s * 0.131, y, 0.126 + j * 0.014]),
                0.043,
            )
    f.loft("High collar", BLUE, [(2.26, 0.15, 0.132), (2.335, 0.109, 0.108)], n=28)
    for s in [-1, 1]:
        f.panel(
            "Point collar",
            PEARL,
            [
                (0, 2.278, 0.134),
                (s * 0.125, 2.334, 0.071),
                (s * 0.163, 2.259, 0.114),
                (s * 0.1, 2.195, 0.165),
            ],
            0.009,
        )
    f.lock(
        "Turquoise necktie",
        MINT,
        [
            (0, 2.293, 0.132),
            (0.012, 2.206, 0.159),
            (0.037, 2.11, 0.195),
            (0.025, 2.079, 0.201),
        ],
        [0.021, 0.019, 0.042, 0.002],
        None,
        0.32,
    )
    for s in (-1, 1):
        elbow, wrist = map(np.array, f.pose[2 if s < 0 else 3])
        shoulder = np.array([s * 0.248, 2.229, 0])
        f.orb("Arms", SKIN, shoulder, (0.092, 0.087, 0.084), n=20, rows=11)
        f.stroke(
            "Arms",
            SKIN,
            [shoulder, 0.5 * (shoulder + elbow), elbow],
            [0.079, 0.081, 0.055],
            n=20,
        )
        f.stroke("Wrist inset", SKIN, [0.16 * elbow + 0.84 * wrist, wrist], 0.039, n=16)
        hand(f, s, elbow, wrist)
        # Open shoulders with a pleated cold-shoulder cape, cut on the bias.
        layers = []
        for t in np.linspace(0, 1, 16):
            p = shoulder + (0.21 + 0.48 * t) * (elbow - shoulder)
            wave = 0.101 + 0.103 * t + 0.016 * t * np.sin(11 * a)
            layers.append(
                p
                + np.column_stack(
                    (
                        s * wave * np.sin(a),
                        -0.103 * t + 0.138 * t * np.sin(a),
                        wave * np.cos(a),
                    )
                )
            )
        f.surface(
            "Fluted race cape",
            f.model.material("Cirrus silver", BLUE, 0.08, 0.46, double=True),
            layers,
            reverse=s > 0,
        )
        seam(f, "Cape binding", "96aebb", layers[-1], 0.007, True)
        f.stroke(
            "Wrist gauntlets",
            PEARL,
            [elbow + (wrist - elbow) * v for v in [-0.09, 0.12, 0.48, 0.78, 0.946]],
            [0.075, 0.084, 0.073, 0.057, 0.056],
            n=16,
        )
        f.stroke(
            "Wing cuffs",
            BLUE,
            [0.20 * elbow + 0.80 * wrist, wrist],
            [0.083, 0.109],
            n=20,
        )
        f.stroke(
            "Cuff lining",
            RED,
            [0.028 * elbow + 0.972 * wrist, wrist + 0.008 * unit(wrist - elbow)],
            [0.094, 0.09],
            n=18,
        )
        f.orb(
            "Cuff studs",
            GOLD,
            0.118 * elbow + 0.882 * wrist + [0, 0, 0.095],
            (0.02, 0.02, 0.011),
            n=12,
            metal=0.47,
        )
    # Three pleats flare away from the spine at the center back.
    a = np.linspace(-1, 1, 36)
    flap = []
    for t in np.linspace(0, 1, 12):
        flap.append(
            np.column_stack(
                (
                    a * (0.194 + 0.23 * t),
                    2.26 - 0.23 * t + 0.06 * a**2 * t,
                    -0.116 - 0.156 * t + 0.052 * a**2 + 0.012 * t * np.cos(8 * pi * a),
                )
            )
        )
    f.surface(
        "Rear sailor cape",
        f.model.material("Pale satin", BLUE, 0.09, 0.43, double=True),
        flap,
        closed=False,
    )
    seam(f, "Cape binding", "97afbe", flap[-1], 0.006)
    for k in (-4, -3):
        seam(
            f,
            "Sailor cape braid",
            "edfaff" if k == -4 else "8aa4b7",
            flap[k] - [0, 0, 0.002],
            0.003,
        )
    f.orb(
        "Back clasp", RED, (0, 2.206, -0.157), (0.024, 0.021, 0.014), n=14, metal=0.27
    )
    palms = f.model.groups["Articulated palms"]
    palms[f.material(INK)] = palms.pop(f.material(SKIN))


def patch(f):
    # Draw lettering into a dedicated cloth texture, independent of the camera.
    im = Image.new("RGB", (512, 174), "#f7f9fd")
    d = ImageDraw.Draw(im)
    try:
        font = ImageFont.truetype(
            "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf", 94
        )
    except OSError:
        font = ImageFont.load_default(size=90)
    d.text((335, 94), "RACING", font=font, anchor="mm", fill="#be3345")
    d.ellipse((16, 25, 143, 152), outline="#bc3242", width=10)
    d.arc((41, 42, 122, 129), 15, 161, fill="#bc3242", width=9)
    for x in (62, 99):
        d.ellipse((x - 6, 68, x + 6, 81), fill="#bc3242")
    d.polygon([(120, 32), (418, 10), (307, 33)], fill="#bc3242")
    tex = f.temp / "race-banner.png"
    im.save(tex)
    return f.model.material("Silk screen", "ffffff", texture=tex, double=True)


def patch_mesh(f, name, mat, p, w, h):
    rows = []
    uv = []
    for v in [0, 0.5, 1]:
        rows.append(
            [
                p
                + [
                    (t - 0.5) * w,
                    (0.5 - v) * h + (t - 0.5) * w * 0.24,
                    0.065 * w * sin(t * TAU),
                ]
                for t in np.linspace(0, 1, 17)
            ]
        )
        uv.append([[t, v] for t in np.linspace(0, 1, 17)])
    f.surface(name, mat, rows, uv=np.array(uv), reverse=True, closed=False)


def paddock(f):
    mat = patch(f)
    patch_mesh(f, "Chest badge", mat, np.array([0.023, 2.112, 0.212]), 0.242, 0.075)
    for s in (-1, 1):
        x = s * 0.673
        p = np.array([x, 1.17 if s < 0 else 1.425, 0.163])
        f.stroke("Display support", "aec7d0", [(x, 0.074, 0.163), p], 0.009, n=9)
        f.orb("Paddock coats", BLUE, p - [0, 0.102, 0], (0.107, 0.114, 0.086), n=16)
        f.orb("Paddock hoods", PEARL, p, (0.137, 0.121, 0.113), n=19)
        f.orb("Paddock mascots", MINT, p + [0, 0, 0.037], (0.121, 0.1, 0.108), n=19)
        # Follow the intersection between the hood and its inset, then add the bill.
        f.loop(
            "Paddock hoods",
            "98bbd2",
            p + [0, 0, 0.060],
            (0.12, 0, 0),
            (0, 0.103, 0),
            0.007,
            n=36,
        )
        f.stroke(
            "Paddock hoods",
            "ebf8ff",
            [
                p + [q, 0.117 - 2.5 * q * q, 0.043 - 0.51 * q]
                for q in np.linspace(-0.078, 0.078, 12)
            ],
            0.006,
            n=7,
            steps=1,
        )
        f.orb(
            "Canary bills",
            "eeb543",
            p + [0, -0.021, 0.139],
            (0.045, 0.026, 0.026),
            n=12,
            rows=8,
        )
        star(f, "Paddock pins", p + [0.013, -0.174, 0.087], 0.04)
        for k in [-1, 1]:
            f.orb(
                "Mascot eyes",
                INK,
                p + [k * 0.062, 0.003, 0.131],
                (0.012, 0.019, 0.008),
                n=10,
                rows=7,
            )
            end = p + [k * 0.15, -0.019, 0.025]
            f.stroke(
                "Mascot wings", BLUE, [p - [0, 0.106, 0], end], [0.037, 0.052], n=12
            )
            f.orb("Mascot wings", MINT, end, (0.037, 0.031, 0.033), n=12, rows=6)
            f.lock(
                "Paddock coats",
                BLUE,
                [
                    p + [k * 0.024, -0.103, 0.027],
                    p + [k * 0.09, -0.147, 0.025],
                    p + [k * 0.121, -0.187, 0.011],
                ],
                [0.016, 0.045, 0.029],
                None,
                0.55,
            )
            if s < 0:
                top = end + [k * 0.076, 0.21, 0]
                f.stroke("Waving pennants", INK, [end, top], 0.006, n=8)
                for col in range(4):
                    for j in range(3):
                        q = top + [k * 0.029 * col, -0.028 * j, 0.001]
                        f.panel(
                            "Waving pennants",
                            INK if (col + j) % 2 else PEARL,
                            [
                                q,
                                q + [k * 0.029, 0, 0],
                                q + [k * 0.029, -0.028, 0],
                                q + [0, -0.028, 0],
                            ],
                            0.002,
                        )
        if s > 0:
            top = p + [-0.405, 0.432, 0.026]
            f.stroke(
                "Waving banner pole",
                INK,
                [p + [-0.149, -0.023, 0.026], top],
                0.009,
                n=10,
            )
            patch_mesh(f, "Race banner", mat, top + [0.38, -0.06, 0], 0.661, 0.235)


def racing23(f):
    cap(f)
    legs(f)
    dress(f)
    paddock(f)
