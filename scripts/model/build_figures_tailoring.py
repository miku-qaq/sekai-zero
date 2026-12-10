"""Pattern-cut clothing and painted trims, drawn expressly for each miniature."""

from math import cos, pi, sin

import numpy as np
from build_figures_angel_costume import sailor_outfit
from build_figures_shapes import mix, unit
from PIL import Image, ImageDraw


def brush_texture(f, pattern):
    """Paint the hem in UV space so the motifs follow the drape on both sides."""
    colors = {
        "plum": ("41313b", "c49c76", "925357"),
        "silk": ("f1ece3", "c2a77a", "7e988e"),
        "plaid": ("74626c", "d3bab3", "a494a1"),
    }
    base, thread, accent = ("#" + c for c in colors[pattern])
    width, height = 512, 768
    image = Image.new("RGB", (width, height), base)
    pen = ImageDraw.Draw(image)
    if pattern == "plaid":
        for x in range(-20, width, 52):
            pen.rectangle((x, 0, x + 13, height), fill="#584e59")
            pen.line((x + 20, 0, x + 20, height), fill=thread, width=2)
            pen.line((x + 40, 0, x + 40, height), fill=accent, width=3)
        for y in range(-12, height, 58):
            pen.rectangle((0, y, width, y + 6), fill="#91818b")
            pen.line((0, y + 10, width, y + 10), fill=thread, width=2)
    else:
        # An original plum branch or chrysanthemum border with visible negative space.
        for side in (-1, 1):

            def pos(x, y, side=side):
                return (x if side < 0 else width - x, y)

            branch = [
                pos(25 + 56 * t + 14 * sin(2 * pi * t), 711 - 400 * t)
                for t in np.linspace(0, 1, 90)
            ]
            pen.line(branch, fill=thread, width=3)
            for k in range(8):
                t = 0.13 + 0.10 * k
                x, y = 25 + 56 * t + 14 * sin(2 * pi * t), 711 - 400 * t
                endx = x + (-1 if k % 3 == 0 else 1) * (17 + 6 * (k % 3))
                pen.line(
                    [pos(x, y), pos(endx, y - 19), pos(endx + 9, y - 30)],
                    fill=thread,
                    width=2,
                )
                cx, cy = pos(endx + 8, y - 31)
                petals = 5 if pattern == "plum" else 10
                rad = 6 if pattern == "plum" else 9
                for j in range(petals):
                    a = 2 * pi * j / petals
                    px, py = cx + rad * cos(a), cy + rad * sin(a)
                    pen.ellipse((px - 3, py - 4, px + 3, py + 4), fill=accent)
                pen.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=thread)
        for y in (738, 745):
            pen.line((0, y, width, y), fill=thread, width=2)
        for x in range(-24, width, 24):
            if pattern == "silk":
                for r in (9, 16, 22):
                    pen.arc(
                        (x - r, 711 - r, x + r, 711 + r), 180, 360, fill=thread, width=1
                    )
            else:
                pen.line(((x, 725), (x + 8, 720), (x + 16, 725)), fill=accent, width=2)
    target = f.temp / (pattern + "-cloth.png")
    image.save(target, optimize=True)
    return f.model.material(
        pattern + " painted textile", "ffffff", 0.03, 0.66, texture=target
    )


def parasol_paper(f):
    u, t = np.meshgrid(np.arange(768) / 768, np.linspace(0, 1, 320))
    fold = ((np.cos(32 * u * 2 * pi) + 1) * 0.5) ** 1.7
    tone = 0.79 + 0.15 * t + 0.11 * fold - 0.16 * np.exp(-(((t - 0.075) / 0.065) ** 2))
    pigment = np.array([198, 69, 47])[None, None, :] * tone[:, :, None]
    # The outer binding and two narrow lacquer rules are painted along the ribs.
    for at, width in ((0.94, 0.007), (0.978, 0.004)):
        pigment *= (1 - 0.16 * np.exp(-(((t - at) / width) ** 2)))[:, :, None]
    path = f.temp / "vermilion-washi.png"
    Image.fromarray(np.clip(pigment, 0, 255).astype("uint8")).save(path)
    return f.model.material("Vermilion ribbed washi", "ffffff", 0, 0.72, texture=path)


def dress_panel(
    f, name, grid, outside, lining, trim, outward, *, texture=False, thickness=0.009
):
    """Sew an open piece with separate lining, attached selvages and a shaped hem."""
    outer = np.asarray(grid, dtype=float)
    normal = unit(np.cross(np.gradient(outer, axis=1), np.gradient(outer, axis=0)))
    flip = np.dot(normal[len(outer) // 2, len(outer[0]) // 2], outward) < 0
    if flip:
        normal *= -1
    inner = outer - thickness * normal
    h, w = outer.shape[:2]
    uu, vv = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h))
    uv = np.stack((uu, vv), axis=-1) if texture else None
    mat = outside if texture else f.material(outside)
    f.surface(name, mat, outer, reverse=flip, uv=uv, closed=False)
    f.surface(
        name + " lining", f.material(lining), inner, reverse=not flip, closed=False
    )
    for lower, upper in (
        (inner[:, 0], outer[:, 0]),
        (outer[:, -1], inner[:, -1]),
        (inner[-1], outer[-1]),
    ):
        f.surface(name + " binding", f.material(trim), [lower, upper], closed=False)
    f.stroke(name + " rolled hem", trim, outer[-1], 0.0065, n=6, steps=1)


def clear_groups(f, names):
    for name in names:
        f.model.groups.pop(name, None)


def jacket_body(f, name, color, shape, crease=0.012, metallic=0, shift=0):
    """Tailored torso with a soft flare and crushed folds drawn towards one hip."""
    rings = []
    angles = np.linspace(0, 2 * pi, 65)[:-1]
    h0, h1 = shape[0][0], shape[-1][0]
    for y in np.linspace(h0, h1, 29):
        t = (y - h0) / (h1 - h0)
        rx, rz = [
            np.interp(y, [p[0] for p in shape], [p[col] for p in shape])
            for col in (1, 2)
        ]
        folds = (
            crease
            * (0.35 + 0.65 * np.sin(pi * t) ** 2)
            * (np.cos(5 * angles + 3 * t) + 0.35 * np.sin(9 * angles - 4 * t))
        )
        rings.append(
            np.stack(
                (
                    (rx + folds) * np.sin(angles) + shift * (1 - t) ** 2,
                    y + 0.014 * (1 - t) ** 2 * np.sin(3 * angles),
                    (rz + folds) * np.cos(angles) + 0.01,
                ),
                axis=-1,
            )
        )
    f.surface(name, f.material(color, metallic), rings)


def hem_skirt(
    f, length, radius, color, *, flare=0.04, pleats=14, split=False, metallic=0
):
    """Knife pleats open in a sweep; a separate folded underlayer closes the bottom."""
    clear_groups(f, ("Pleated skirt", "Bound skirt edge"))
    a = np.linspace(-pi, pi, 145)[:-1]
    rows = []
    for t in np.linspace(0, 1, 26):
        bend = t * t * (1.5 - t)
        angle = a + 0.082 * t * np.cos(a) + 0.042 * t * t
        phase = pleats * (angle + 0.044 * t)
        # Pair a long flat face with a shorter turned-under edge.
        fold = (
            np.sin(phase)
            + 0.48 * np.sin(2 * phase + 0.78)
            + 0.15 * np.sin(3 * phase + 1.2)
        )
        opened = bend * (0.6 + 0.4 * (1 + np.sin(a + 0.47)) / 2)
        dr = opened * 0.032 * fold
        if split:
            dr *= 0.14 + 0.86 * np.clip((0.15 - np.sin(a)) * 3, 0, 1)
        rx = 0.222 + (radius - 0.222) * t**0.9
        rz = 0.175 + (0.285 - 0.175) * t
        y = (
            1.77
            - length * t
            + 0.043 * bend * np.sin(2 * a + 0.5)
            + 0.009 * opened * np.cos(phase)
        )
        x = (rx + dr) * np.sin(angle) + flare * bend
        z = (rz + dr) * np.cos(angle) - 0.045 * bend * np.cos(a - 1.1)
        rows.append(np.stack((x, y, z), axis=-1))
    rows = np.array(rows)
    f.surface("Tailored skirt pleats", f.material(color, metallic), rows, reverse=True)
    # The underside is visible from the low exhibit camera angles.
    inner = rows[::-1].copy()
    inner[:, :, 0] *= 0.975
    inner[:, :, 2] *= 0.975
    inner[:, :, 1] += 0.007
    f.surface(
        "Folded skirt facing",
        f.material(mix(color, "916e83", 0.22)),
        inner,
        reverse=True,
    )
    f.surface(
        "Finished skirt hem",
        f.material(mix(color, "fbf0e9", 0.30)),
        [rows[-1], inner[0]],
    )
    return rows


def track_on_hem(f, name, skirt, at, color, size):
    row = skirt[at] + [0, 0, 0.001]
    f.stroke(name, color, np.vstack((row, row[:1])), size, n=6, steps=1)


def cloak(f):
    # A different cut for the racing cape, witch cloak, ceremonial coat and haori.
    n = f.num
    if n == 10:
        clear_groups(f, ("Kimono panels", "Pleated skirt", "Bound skirt edge"))
    if n == 9:
        clear_groups(f, ("Pleated skirt", "Bound skirt edge", "Waistband"))
        jacket_body(
            f,
            "Split black jacket",
            "41303b",
            [
                (1.44, 0.29, 0.20),
                (1.58, 0.252, 0.18),
                (1.76, 0.215, 0.160),
                (1.94, 0.20, 0.152),
                (2.12, 0.257, 0.192),
                (2.23, 0.251, 0.14),
            ],
        )
    colors = {
        1: ("f6f2f7", "bf246d", "ece3eb"),
        8: ("443c4c", "77707f", "967d88"),
        9: ("plum", "764751", "be9976"),
        10: ("silk", "484253", "a68e66"),
        13: ("b58c4d", "774f37", "e3bb78"),
    }
    color, lining, trim = colors[n]
    tex = n in (9, 10)
    mat = brush_texture(f, color) if tex else color
    for s in (-1, 1):
        rows = []
        for t in np.linspace(0, 1, 35):
            row = []
            for v in np.linspace(0, 1, 41):
                a = 0.47 + v * (pi - 0.47)
                if n == 9:
                    # The long split coat tails lift from the lower back in separate arcs.
                    a = 0.85 + v * (pi - 0.92)
                    r = 0.21 + 0.29 * t
                    x = s * r * sin(a) + (0.49 + 0.27 * v) * t**1.7
                    z = (
                        (0.16 + 0.23 * t) * cos(a)
                        - 0.28 * t
                        + 0.22 * t * t * sin(3 * v + t)
                    )
                    y = (
                        1.82
                        - (0.48 + 1.04 * sin(pi * 0.82 * v)) * t
                        + 0.28 * t * t * sin(2 * pi * v + 0.5 * s)
                    )
                elif n == 10:
                    r = 0.24 + 0.54 * t
                    x = s * r * sin(a) + (0.21 + 0.69 * v) * t * t
                    z = (0.147 + 0.37 * t) * cos(a) - 0.12 * t - 0.48 * v * t * t
                    y = (
                        2.28
                        - t * (1.57 + 0.52 * v)
                        + 0.17 * t * t * sin(2 * pi * v - 0.6 * s)
                    )
                else:
                    # Seated Elaina's coat pools behind her and clears the raised knees.
                    top, drop, rx, zfall = {
                        1: (2.29, 1.26, 0.75, 0.51),
                        8: (2.29, 0.72, 0.64, 0.48),
                        13: (2.28, 1.25, 0.71, 0.45),
                    }[n]
                    r = 0.247 + (rx - 0.247) * t**1.26
                    x = s * r * sin(a) + (-0.27 if n == 13 else 0.09) * t * t
                    z = (0.15 + zfall * t) * cos(a) - 0.10 * t
                    y = (
                        top
                        - drop * t
                        + 0.19 * (1 - v) * t
                        + 0.10 * t * t * cos(3 * a + 0.67 * s)
                    )
                    if n == 1:
                        y += 0.032 * t * t * cos(9 * pi * v)
                fold = (0.018 * t + 0.054 * t * t) * sin(
                    4.6 * a + 1.4 * t + 0.6 * s
                ) + 0.016 * t * sin(8 * a - t)
                row.append((x + s * fold * sin(a), y, z + fold * cos(a)))
            rows.append(row)
        dress_panel(
            f,
            "Right cut coat" if s == 1 else "Left cut coat",
            rows,
            mat,
            lining,
            trim,
            (s, 0, -0.2),
            texture=tex,
        )
        if n == 10:
            edge = np.array(rows)[:, 0]
            for k, pigment in enumerate(("1e5659", "b96263", "292836")):
                pts = edge + [s * 0.010 * k, 0, 0.009 * k]
                f.stroke(
                    "Layered haori collar",
                    pigment,
                    pts,
                    0.012 - 0.002 * k,
                    n=7,
                    steps=1,
                )
    if n == 1:
        clear_groups(
            f,
            (
                "Riding coat hem",
                "Waistband",
                "Front piping",
                "Standing collar",
                "Buttons",
            ),
        )
        jacket_body(
            f,
            "Ivory race bodysuit",
            "f2edf6",
            [
                (1.48, 0.229, 0.174),
                (1.65, 0.224, 0.168),
                (1.81, 0.187, 0.142),
                (2.04, 0.222, 0.179),
                (2.15, 0.247, 0.192),
                (2.23, 0.226, 0.151),
            ],
            0.004,
        )
        for s in (-1, 1):
            f.stroke(
                "Hip contour inlay",
                "433544",
                [
                    (s * 0.143, 1.69, 0.13),
                    (s * 0.197, 1.71, 0.103),
                    (s * 0.223, 1.70, 0.06),
                    (s * 0.231, 1.65, 0.025),
                ],
                0.022,
                n=9,
            )
            f.stroke(
                "Brass inlay",
                "c7a57d",
                [
                    (s * 0.151, 1.705, 0.132),
                    (s * 0.191, 1.73, 0.104),
                    (s * 0.221, 1.721, 0.062),
                ],
                0.011,
                n=7,
            )
    if n == 10:
        short = hem_skirt(f, 0.35, 0.304, "302b37", flare=0.055, pleats=9)
        track_on_hem(f, "Kimono hem binding", short, -2, "3b8483", 0.012)


def balloon_sleeves(f, color, rough_metal=0):
    clear_groups(f, ("Draped sleeves", "Sleeve facings", "Set-in sleeve heads"))
    for side, arm in zip((-1, 1), f.pose[2:]):
        shoulder = np.array([side * 0.25, 2.246, 0])
        elbow, wrist = map(np.array, arm)
        path = np.array(
            [
                shoulder,
                shoulder * 0.55 + elbow * 0.45,
                elbow,
                elbow * 0.58 + wrist * 0.42,
                elbow * 0.18 + wrist * 0.82,
                wrist,
            ]
        )
        t = np.linspace(0, 1, 37)
        center = np.stack(
            [np.interp(t, np.linspace(0, 1, len(path)), c) for c in path.T], axis=-1
        )
        # Round the turn around a bent elbow, then draw the fabric into its cuff.
        for _ in range(3):
            center[1:-1] = (center[:-2] + 2 * center[1:-1] + center[2:]) * 0.25
        tangent = unit(np.gradient(center, axis=0))
        wide = unit(np.cross(tangent, np.tile([0, 0, 1], (len(t), 1))))
        deep = np.cross(tangent, wide)
        a = np.arange(48) * 2 * pi / 48
        rows = []
        for j, u in enumerate(t):
            r = np.interp(
                u,
                [0, 0.09, 0.42, 0.56, 0.78, 0.91, 0.95, 1],
                [0.095, 0.128, 0.122, 0.14, 0.141, 0.122, 0.074, 0.070],
            )
            radius = r * (
                1
                + 0.055 * np.sin(3 * a + 7 * u)
                + 0.065 * np.cos(5 * a - 8 * u) * sin(pi * u)
            )
            wrinkle = 0.014 * np.cos(20 * u + 2.2 * np.sin(a)) * sin(pi * u) ** 0.8
            rows.append(
                center[j]
                + (radius + wrinkle)[:, None]
                * (np.cos(a)[:, None] * wide[j] + np.sin(a)[:, None] * deep[j])
            )
        f.surface("Gathered sleeve", f.material(color, rough_metal), rows)
        f.stroke(
            "Ribbed wrist cuff",
            f.trim,
            [center[-3], center[-1]],
            0.075,
            0.065,
            n=22,
            metal=rough_metal,
        )
        for j in (-2, -1):
            ring = np.array(rows[j])
            f.stroke(
                "Folded cuff edge",
                mix(color, f.trim, 0.48),
                np.vstack((ring, ring[:1])),
                0.005,
                n=6,
                steps=1,
            )


def spring(f):
    clear_groups(
        f,
        (
            "Bodice",
            "Buttons",
            "Front piping",
            "Standing collar",
            "Waistband",
            "Checked scarf ribbons",
            "Scarf bow",
        ),
    )
    jacket_body(
        f,
        "Cropped ivory jacket",
        "f8edf2",
        [
            (1.80, 0.246, 0.168),
            (1.84, 0.251, 0.17),
            (1.97, 0.231, 0.168),
            (2.11, 0.265, 0.191),
            (2.22, 0.248, 0.146),
            (2.28, 0.138, 0.100),
        ],
        0.011,
    )
    balloon_sleeves(f, "f6eaf0")
    hem_skirt(f, 0.445, 0.422, "e8aac4", flare=-0.047, split=True, pleats=19)
    jacket_body(
        f,
        "High waisted pink yoke",
        "dfa3bc",
        [(1.65, 0.239, 0.184), (1.76, 0.218, 0.161), (1.85, 0.204, 0.154)],
        0.004,
    )
    f.stroke(
        "Blush front zipper",
        "bca7a7",
        [(0, 1.81, 0.184), (0.008, 1.94, 0.196), (0.01, 2.14, 0.207), (0, 2.26, 0.138)],
        0.006,
        n=7,
        metal=0.36,
    )
    f.bow("Ivory neck bow", (0.065, 2.27, 0.146), 0.121, "f5e8ed")
    cloth = brush_texture(f, "plaid")
    for s in (-1, 1):
        grid = []
        for t in np.linspace(0, 1, 31):
            p = np.array(
                [
                    s * 0.15 - 0.78 * t,
                    2.27 - 0.26 * t + 0.18 * t * t,
                    -0.086 - 0.31 * t + 0.08 * sin(pi * t),
                ]
            )
            grid.append(
                [
                    p
                    + [
                        0.032 * u,
                        0.084 * u + 0.030 * sin(3 * pi * t + u),
                        0.08 * u * sin(2 * pi * t + 0.7),
                    ]
                    for u in np.linspace(-1, 1, 10)
                ]
            )
        dress_panel(
            f,
            "Free checked scarf tails",
            grid,
            cloth,
            "867482",
            "a4919d",
            (0, 0, 1),
            texture=True,
        )


def seated_witch_skirt(f):
    """Carry the waist forward over the knees, then let the side panels fall over the broom."""
    clear_groups(f, ("Pleated skirt", "Bound skirt edge"))
    a = np.linspace(-pi, pi, 168, endpoint=False)
    near = np.cos(a)
    across = np.sin(a)
    front = np.clip((near - 0.16) / 0.69, 0, 1)
    front = front**2 * (3 - 2 * front)
    rows = []
    for t in np.linspace(0, 1, 31):
        phase = 10 * a + 0.82 * t + 0.32 * np.sin(3 * a)
        pleat = 0.025 * np.cos(phase) + 0.008 * np.cos(2 * phase - 0.7)
        drape = t**1.35 * pleat
        # The two thigh crests form a shallow saddle, gathered toward the waist.
        ridge = np.exp(-(((np.abs(across) - 0.36) / 0.23) ** 2))
        x = (0.213 + 0.269 * t + drape) * across + 0.044 * t
        z = (0.161 + 0.396 * t + drape) * near + 0.107 * t + 0.049 * t * across**2
        y = (
            1.768
            - 0.068 * t
            - (0.384 * (1 - front) + 0.056 * front) * t**2.4
            + (0.034 * ridge + 0.016 * np.cos(phase + 0.4)) * front * t**1.4
            + 0.022 * t**3 * np.sin(5 * a + 0.6)
        )
        # The hem rolls over the kneecaps before dropping toward the shins.
        z += (0.153 - 0.063 * across + 0.078 * ridge) * front * t**1.4
        y += front * (0.021 * t**3 - 0.143 * t**13)
        rows.append(np.stack((x, y, z), axis=-1))
    outer = np.asarray(rows)
    velvet = f.model.material("Mulberry wool", "41384e", 0.06, 0.50, double=True)
    f.surface("Witch lap drape", velvet, outer, reverse=True)
    # A narrow double welt wraps round the front opening and the dropping coat tails.
    for i, c, w in [(-1, "93788d", 0.006), (-3, "6e596e", 0.003)]:
        curve = outer[i]
        f.stroke(
            "Mulberry skirt welts", c, np.vstack((curve, curve[0])), w, n=6, steps=1
        )
    frill = []
    for u in np.linspace(0, 1, 7):
        wave = np.sin(31 * a + 0.50 * u)
        lace = outer[-1] * [0.972, 1, 0.966]
        lace[:, 0] += (0.012 * wave + 0.015) * u * across
        lace[:, 1] -= 0.006 + u * (0.031 + 0.007 * np.cos(31 * a))
        lace[:, 2] += (0.014 * wave + 0.020) * u * near
        frill.append(lace)
    lining = f.model.material(
        "Witch scalloped petticoat", "e4d5d4", 0.05, 0.63, double=True
    )
    f.surface("Scalloped underskirt", lining, frill, reverse=True)
    f.surface("Turned wool hem", velvet, [outer[-1], frill[0]], reverse=True)


def uniform(f):
    n = f.num
    if n == 5:
        skirt = hem_skirt(f, 0.48, 0.395, "3e3948", flare=0.092)
        track_on_hem(f, "Petticoat glimpse", skirt, -1, "d4c9cd", 0.010)
        jacket_body(
            f,
            "Tailored cream blazer",
            "ded3bd",
            [
                (1.51, 0.273, 0.196),
                (1.62, 0.248, 0.185),
                (1.81, 0.197, 0.145),
                (1.99, 0.218, 0.16),
                (2.15, 0.252, 0.184),
                (2.24, 0.238, 0.132),
            ],
            shift=0.033,
        )
        for s in (-1, 1):
            f.stroke(
                "Pocket welts",
                "a8947f",
                [
                    (s * 0.11, 1.70, 0.170),
                    (s * 0.182, 1.72, 0.14),
                    (s * 0.20, 1.73, 0.12),
                ],
                0.011,
                n=7,
            )
        f.stroke(
            "Blazer overlap",
            "b59f84",
            [
                (-0.072, 2.10, 0.19),
                (0.015, 1.94, 0.185),
                (0.034, 1.78, 0.177),
                (0.028, 1.51, 0.208),
            ],
            0.009,
            n=7,
        )
    if n == 8:
        seated_witch_skirt(f)
    if n == 13:
        skirt = hem_skirt(f, 0.43, 0.343, "625563", flare=-0.053, pleats=12)
        track_on_hem(f, "Tunic woven hem", skirt, -4, "cbb180", 0.009)
    if n == 14:
        clear_groups(f, ("Pleated skirt", "Bound skirt edge", "Waistband"))
        skirt = hem_skirt(f, 0.79, 0.407, "e9dfca", flare=0.068, pleats=8)
        for at, c in [(-1, "987846"), (-3, "d2b77c")]:
            track_on_hem(f, "Gilt tunic hem", skirt, at, c, 0.012)
        # The shoulder cape folds over the upper arms, distinct from the tunic.
        a = np.linspace(0.22, 2 * pi - 0.22, 65)
        panel = []
        for t in np.linspace(0, 1, 20):
            r = 0.125 + 0.27 * sin(t * pi * 0.50)
            z = 0.113 + 0.129 * sin(t * pi * 0.5)
            edge = 0.10 * np.cos(a) + 0.042 * np.cos(4 * a + 0.6)
            panel.append(
                np.stack(
                    (r * np.sin(a), 2.32 - (0.37 + edge) * t, z * np.cos(a)), axis=-1
                )
            )
        dress_panel(
            f, "Ivory shoulder cape", panel, "f1e5ce", "c6b58f", "b69861", (0, 0, -1)
        )
    if n == 15:
        skirt = hem_skirt(f, 0.325, 0.345, "eee8ea", flare=-0.035, pleats=13)
        track_on_hem(f, "Racing red hem", skirt, -1, "be424a", 0.014)
        track_on_hem(f, "Slate silver hem", skirt, -4, "6d727d", 0.007)
        for s in (-1, 1):
            # Embroidered shoulder patches, thin welted pockets and waist tabs.
            f.panel(
                "Pocket flaps",
                "eee7df",
                [
                    (s * 0.055, 2.07, 0.205),
                    (s * 0.157, 2.084, 0.18),
                    (s * 0.156, 2.043, 0.182),
                    (s * 0.096, 2.027, 0.198),
                ],
                0.007,
            )
            for j, c in enumerate(("bb525b", "5f8886", "d5af65")):
                f.stroke(
                    "Racing stitch bars",
                    c,
                    [
                        (s * 0.07, 2.120 + j * 0.021, 0.204),
                        (s * 0.122, 2.129 + j * 0.019, 0.192),
                    ],
                    0.005,
                    n=6,
                )
    if n == 7:
        sailor_outfit(f)
    if n == 17:
        spring(f)


def waist_to_head(f):
    """Respect the reference head-to-body ratio while keeping contacting parts together."""
    sitting = f.num in (6, 8)
    shrink = 0.105 if f.num == 6 else 0.175 if sitting or f.num == 4 else 0.223
    leg = 0.043 if sitting else 0.104
    for group in f.model.groups.values():
        for primitive in group.values():
            if not primitive.vertices:
                continue
            v = np.array(primitive.vertices, dtype=float)
            x, y, z = v[:, 0].copy(), v[:, 1].copy(), v[:, 2].copy()

            def ramp(k, d, y=y):
                pos = y - k + d * 0.5
                return np.where(
                    pos <= 0, 0, np.where(pos >= d, pos - d * 0.5, pos**2 / (2 * d))
                ), np.clip(pos / d, 0, 1)

            hip, dhip = ramp(1.58, 0.32)
            neck, dneck = ramp(2.33, 0.21)
            t = np.clip((y - 2.246) / 0.33, 0, 1)
            radial = 1 - shrink * t * t * (3 - 2 * t)
            derivative = -shrink * 6 * t * (1 - t) / 0.33
            vertical = 1 + leg * (1 - dhip) - shrink * dneck
            v[:, 0] = x * radial
            v[:, 2] = z * radial
            v[:, 1] = y + leg * (y - hip) - shrink * neck
            nx = v[:, 3] / radial
            nz = v[:, 5] / radial
            ny = (v[:, 4] - derivative * (x * nx + z * nz)) / vertical
            v[:, 3:6] = unit(np.stack((nx, ny, nz), axis=-1))
            primitive.vertices = v.tolist()
