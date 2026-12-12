"""Sculpt SEGA's six seated Miku plushes from the gallery references in content/fufu.ts.

Run with NumPy, Pillow and Shapely. This writes the five zodiac plushes to
public/models/collectibles and the jumbo base mesh to work/model-bases.
Run Blender with bake_collectible_occlusion.py on fufu-zodiac-*.glb, then
follow blender/fufu_plush.py for the jumbo's tailoring, native file and bake.
"""

import math
import tempfile
from pathlib import Path

import numpy as np
from fufu_textiles import PlushModel
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/models/collectibles"
PI = math.pi
IDS = {
    "jumbo": "figure-003",
    "tiger": "fufu-zodiac-2022-tiger",
    "rabbit": "fufu-zodiac-2023-rabbit",
    "dragon": "fufu-zodiac-2024-dragon",
    "snake": "fufu-zodiac-2025-snake",
    "horse": "fufu-zodiac-2026-horse",
}

COLORS = {
    "hair": "60c7ce",
    "hairshade": "3fa9b2",
    "grey": "b5b8c1",
    "black": "252532",
    "pink": "e0779d",
    "white": "f6f0ed",
    "cream": "fff1d5",
    "gold": "e4b24b",
    "red": "bd2c39",
    "sole": "666874",
    "tiger": "f4b342",
    "rabbit": "f7eef1",
    "dragon": "80c3ac",
    "snake": "edecf4",
    "horse": "292733",
    "shadow": "656272",
}


def grid(model, node, material, points, *, flip=False, closed=True):
    """Indexed parametric patch with a joined lighting normal across its UV seam."""
    # The suit patterns are sewn around a seated plush. Carry volume into the
    # front of the lap and flatten only the cloth that actually rests on the shelf.
    animal = model.pattern
    if animal != "jumbo":
        points = points.copy()
        x, y, z = points.transpose(2, 0, 1)
        lap = np.exp(-(((y - 0.235) / 0.28) ** 2))
        waist = np.exp(-(((y - 0.53) / 0.27) ** 2))
        width = {
            "tiger": 0.17,
            "rabbit": 0.12,
            "dragon": 0.23,
            "snake": 0.11,
            "horse": 0.21,
        }[animal]
        x *= 1 + width * lap * np.exp(-((x / 0.61) ** 4))
        z += (0.048 * lap + 0.016 * waist) * np.exp(-((x / 0.62) ** 4))
        if node in {
            "Portrait_face",
            "Raised satin eyelids",
            "Swept central fringe",
            "Temple locks",
            "Hood turned opening",
            "Hood shell",
        }:
            cheeks = np.exp(
                -(((np.abs(x) - 0.29) / 0.16) ** 2) - ((y - 1.11) / 0.16) ** 2
            )
            z += 0.027 * cheeks * np.clip(z / 0.22, 0, 1)
        if node in {"Animal ears", "Ear linings", "Heart ear backs"}:
            lift = np.clip((y - 1.55) / 0.22, 0, 1)
            if animal == "horse":
                y += lift * 0.079
                x += np.sign(x) * lift * 0.024
            elif animal == "tiger":
                x -= np.sign(x) * lift * 0.048
                y += 0.038 * np.sin(lift * np.pi)
        if animal == "horse" and node == "Long white horse nose":
            x *= 1 + 0.15 * np.clip((1.60 - y) / 0.14, -1, 1)
            y -= 0.029 * np.clip((1.58 - y) / 0.14, 0, 1)
        if node in {"Dragon tail", "Ochre felt dorsal spines"}:
            # Bend the tail and its felt scales along the same arc.
            x += 1.12 * np.maximum(0, -z - 0.45) ** 2 * np.clip((0.4 - y) / 0.16, 0, 1)
    lower_leg = {
        "Tailored sitting legs",
        "Inside leg seam",
        "Padded soles",
        "Embroidered paw toes",
        "Paw pads",
        "Felt claws",
        "Hind-leg tiger stripes",
        "Toe binding",
    }
    sleeves = {
        "Sleeves",
        "Arm warmers",
        "Striped sleeves",
        "Foreleg cuffs",
        "Mitten fingertips",
        "Mitten talons",
        "Sleeve mark",
    }
    if node in lower_leg or node in sleeves or node == "Satin horseshoe soles":
        points = points.copy()
        y = points[:, :, 1]
        # Increasing the splay at the feet alone would detach them from the
        # haunch. Lose the shift gradually over the length of each sewn piece.
        foot_gate = np.clip((points[:, :, 2] + 0.13) / 0.42, 0, 1)
        splay = 0.105 * foot_gate
        if node in sleeves:
            splay = 0.085 * np.clip((0.84 - y) / 0.42, 0, 1)
            points[:, :, 2] += 0.050 * np.clip((0.84 - y) / 0.42, 0, 1)
            points[:, :, 1] -= 0.054 * np.clip((0.84 - y) / 0.42, 0, 1)
        elif node == "Satin horseshoe soles":
            splay = np.where(y > 0.34, 0.085, splay)
            points[:, :, 2] += np.where(y > 0.34, 0.050, 0)
            points[:, :, 1] -= np.where(y > 0.34, 0.054, 0)
        points[:, :, 0] += np.sign(points[:, :, 0]) * splay
    nv, nu, _ = points.shape
    ids = np.arange(nu * nv).reshape(nv, nu)
    a, b = ids[:-1, :-1].flatten(), ids[1:, :-1].flatten()
    c, d = ids[1:, 1:].flatten(), ids[:-1, 1:].flatten()
    ix = np.stack((np.stack((a, b, d), 1), np.stack((b, c, d), 1)), 1).reshape(-1, 3)
    if flip:
        ix = ix[:, ::-1]
    pts = points.reshape(-1, 3)
    fn = np.cross(pts[ix[:, 1]] - pts[ix[:, 0]], pts[ix[:, 2]] - pts[ix[:, 0]])
    normals = np.zeros_like(pts)
    for column in ix.T:
        np.add.at(normals, column, fn)
    normals = normals.reshape(nv, nu, 3)
    if closed:
        joint = normals[:, 0] + normals[:, -1]
        normals[:, 0] = normals[:, -1] = joint
    normals = normals.reshape(-1, 3)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    if not material.startswith("Pile tufts"):
        model.record_panel(node, material, points, normals)
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    primitive = model.groups[node][material]
    start = len(primitive.vertices)
    primitive.vertices.extend(
        np.column_stack((pts, normals, u.ravel(), v.ravel())).tolist()
    )
    primitive.indices.extend((ix + start).ravel().tolist())


def ellipsoid(m, node, mat, c, r, *, tilt=0, yaw=0, nu=26, nv=16):
    lon, lat = np.meshgrid(
        np.linspace(-PI, PI, nu + 1), np.linspace(0.002, PI - 0.002, nv + 1)
    )
    x = np.sin(lat) * np.sin(lon) * r[0]
    y = np.cos(lat) * r[1]
    z = np.sin(lat) * np.cos(lon) * r[2]
    x, y = x * np.cos(tilt) - y * np.sin(tilt), x * np.sin(tilt) + y * np.cos(tilt)
    x, z = x * np.cos(yaw) + z * np.sin(yaw), -x * np.sin(yaw) + z * np.cos(yaw)
    grid(m, node, mat, np.stack((x, y, z), -1) + c)


def interpolate(knots, count):
    """Centripetal path approximated with local tangents along evenly placed design stations."""
    k = np.array(knots, float)
    t = np.linspace(0, len(k) - 1.0000001, count)
    j = np.floor(t).astype(int)
    f = (t - j)[:, None]
    p0, p1 = k[j], k[j + 1]
    m0 = (k[j + 1] - k[np.maximum(0, j - 1)]) * 0.5
    m1 = (k[np.minimum(len(k) - 1, j + 2)] - k[j]) * 0.5
    return (
        (2 * f**3 - 3 * f**2 + 1) * p0
        + (f**3 - 2 * f**2 + f) * m0
        + (-2 * f**3 + 3 * f**2) * p1
        + (f**3 - f**2) * m1
    )


def sweep(
    m, name, mat, stations, *, axis=(0, 0, 1), nu=18, nv=28, gathers=0, settle=False
):
    """A stuffed panel swept through (x,y,z, half-width, half-thickness) stations."""
    knots = interpolate(stations, nv + 1)
    tangents = np.gradient(knots[:, :3], axis=0)
    tangents /= np.linalg.norm(tangents, axis=1)[:, None]
    first = np.cross(axis, tangents)
    first /= np.maximum(np.linalg.norm(first, axis=1)[:, None], 0.00001)
    second = np.cross(tangents, first)
    theta = np.linspace(0, 2 * PI, nu + 1)[None, :]
    along = np.linspace(0, 1, nv + 1)[:, None]
    # Gentle asymmetric folds where the long twin-tail panels settle on the shelf.
    wave = 1 + gathers * np.sin(PI * along) ** 0.65 * (
        0.48 * np.sin(11 * PI * along + 2 * np.sin(theta) + 0.6 * np.cos(3 * theta))
        + 0.32 * np.sin(17 * PI * along - 3 * theta)
        + 0.20 * np.cos(4 * theta + 4 * along)
    )
    xx = np.maximum(knots[:, 3:4], 0.0007) * np.cos(theta) * wave
    zz = np.maximum(knots[:, 4:5], 0.0007) * np.sin(theta) * wave
    points = (
        knots[:, None, :3]
        + first[:, None, :] * xx[:, :, None]
        + second[:, None, :] * zz[:, :, None]
    )
    if settle:
        low = points[:, :, 1] < 0.07
        points[:, :, 1][low] = 0.016 + 0.054 * np.exp(
            (points[:, :, 1][low] - 0.07) / 0.054
        )
    grid(m, name, mat, points, flip=True)
    return points


def seam(m, node, mat, points, r=0.009, axis=(0, 0, 1)):
    sweep(
        m,
        node,
        mat,
        [(*p, r, r) for p in points],
        axis=axis,
        nu=8,
        nv=max(8, len(points) * 2),
    )


def dye(path, base, seed, pattern=None, size=(512, 384)):
    """Fine, irregular brushed pile with the woven graphics on the same surface."""
    w, h = size
    u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    rgb = np.broadcast_to(np.array(tuple(bytes.fromhex(base)), float), (h, w, 3)).copy()
    if pattern:
        rgb = pattern(rgb, u, v)
    rng = np.random.default_rng(seed)
    nap = rng.standard_normal((h, w))
    nap = 0.47 * nap + 0.32 * np.roll(nap, 1, axis=0) + 0.21 * np.roll(nap, 2, axis=0)
    cloud = np.sin(2 * PI * (2 * u + v) + np.sin(2 * PI * (u - 3 * v))) + 0.65 * np.cos(
        2 * PI * (5 * u - 2 * v)
    )
    luminance = (
        cloud * 1.8
        + nap * 3.7
        + 0.55 * np.sin(u * 2 * PI * 183 + 0.75 * np.sin(2 * PI * v * 41))
    )
    Image.fromarray(np.clip(rgb + luminance[:, :, None], 0, 255).astype("uint8")).save(
        path, quality=85, subsampling=0, optimize=True
    )


def face_art(path, animal):
    size = 1600
    # The face is embroidered directly onto velvet. Its UV seam runs down the back.
    skin = (251, 222, 206)
    img = Image.new("RGB", (size, size), skin)
    d = ImageDraw.Draw(img)

    def project(x, y):
        dy = np.clip((y - 1.24) / 0.465, -0.992, 0.992)
        lat = np.arccos(dy)
        lon = np.arcsin(np.clip(x / (0.514 * np.sin(lat)), -0.995, 0.995))
        return ((0.5 + lon / (2 * PI)) * size, lat / PI * size)

    def patch(pts, color):
        d.polygon([project(x, y) for x, y in pts], fill=color)

    def oval(cx, cy, rx, ry, color, lean=0):
        a = np.linspace(0, 2 * PI, 90)
        patch(zip(cx + rx * np.cos(a) + lean * np.sin(a), cy + ry * np.sin(a)), color)

    def stitch(pts, color, width):
        d.line(
            [project(x, y) for x, y in pts],
            fill=color,
            width=round(width * size / 1000),
            joint="curve",
        )

    def curve(pts):
        return interpolate(pts, max(16, len(pts) * 8))

    # Soft oval blush under a few alternating, subtly darker satin-stitch passes.
    blush = Image.new("RGB", (size, size), skin)
    old = d
    d = ImageDraw.Draw(blush)
    for s in [-1, 1]:
        oval(s * 0.326, 1.128, 0.081, 0.044, (248, 181, 183))
    d = old
    img.paste(blush.filter(ImageFilter.GaussianBlur(size * 0.007)))
    for side in [-1, 1]:
        if animal == "rabbit" and side == 1:
            stitch(
                curve(
                    [
                        (0.180, 1.214),
                        (0.208, 1.234),
                        (0.245, 1.242),
                        (0.275, 1.233),
                        (0.286, 1.219),
                    ]
                ),
                (87, 48, 50),
                6,
            )
        else:
            x = side * (0.230 if animal != "tiger" else 0.218)
            oval(x, 1.235, 0.032, 0.079, (92, 53, 48), lean=side * 0.004)
            for k in range(6):
                y = 1.189 + k * 0.020
                stitch([(x - 0.021, y), (x + 0.018, y + 0.010)], (111, 61, 60), 1)
        for k in [-1, 0, 1]:
            x = side * 0.332 + k * 0.024
            stitch([(x - 0.006, 1.124), (x + 0.009, 1.138)], (237, 167, 169), 2)
    ink = (99, 51, 52)
    if animal in ("horse", "jumbo", "tiger", "snake"):
        dims = {
            "horse": (0.153, 0.089),
            "jumbo": (0.139, 0.104),
            "tiger": (0.112, 0.124),
            "snake": (0.083, 0.047),
        }
        w, h = dims[animal]
        if animal == "tiger":
            ctr = [
                (-w, 0.016),
                (-w * 0.79, 0.048),
                (w * 0.78, 0.048),
                (w, 0.016),
                (w * 0.94, -h * 0.66),
                (w * 0.7, -h * 0.76),
                (-w * 0.7, -h * 0.76),
                (-w * 0.94, -h * 0.66),
            ]
        else:
            ctr = [
                (-w, 0.008),
                (-w * 0.52, 0.000),
                (0, -0.005),
                (w * 0.56, 0.001),
                (w, 0.009),
                (w * 0.73, -h * 0.57),
                (w * 0.35, -h * 0.91),
                (0, -h),
                (-w * 0.40, -h * 0.91),
                (-w * 0.76, -h * 0.52),
            ]
        outline = curve([(x, 1.111 + y) for x, y in ctr + [ctr[0]]])
        patch(outline, ink)
        center = outline.mean(axis=0)
        patch((outline - center) * [0.86, 0.80] + center, (219, 108, 133))
        if animal == "tiger":
            patch([(0.054, 1.149), (0.081, 1.148), (0.066, 1.118)], (255, 241, 213))
    elif animal == "rabbit":
        stitch(
            curve(
                [
                    (-0.082, 1.104),
                    (-0.052, 1.089),
                    (-0.028, 1.091),
                    (0, 1.106),
                    (0.034, 1.089),
                    (0.055, 1.092),
                    (0.08, 1.105),
                ]
            ),
            ink,
            4,
        )
    elif animal == "dragon":
        stitch(
            [
                (-0.113, 1.106),
                (-0.100, 1.096),
                (0, 1.074),
                (0.1, 1.096),
                (0.113, 1.106),
            ],
            ink,
            5,
        )
    else:
        stitch(
            curve(
                [
                    (-0.125, 1.112),
                    (-0.066, 1.087),
                    (0, 1.078),
                    (0.064, 1.086),
                    (0.12, 1.112),
                ]
            ),
            ink,
            4,
        )
    arr = np.asarray(img).astype(float)
    rng = np.random.default_rng(20)
    noise = rng.normal(0, 2.2, (size, size, 1))
    arr += noise * 0.52 + np.roll(noise, 1, axis=0) * 0.48
    Image.fromarray(np.uint8(np.clip(arr, 0, 255))).resize(
        (1408, 1152), Image.Resampling.LANCZOS
    ).save(path, quality=91, optimize=True)


def textile(m, key, tone=None, texture=None):
    color = COLORS.get(tone or key, tone or key)
    m.material(key, "ffffff" if texture else color, roughness=0.94, texture=texture)
    return key


def hood_direction(u, v):
    a = 2 * PI * u
    rim = 0.956 - 0.118 * np.sin(a)
    polar = rim + (PI - 0.002 - rim) * v
    return np.sin(polar) * np.cos(a), np.sin(polar) * np.sin(a), np.cos(polar)


def tiger_pattern(rgb, x, y, z, body=False):
    black = np.array([46, 42, 49])
    for y0, width, reach in (
        [(0.38, 0.125, 0.1), (-0.07, 0.112, 0.14), (-0.56, 0.095, 0.09)]
        if body
        else [
            (0.63, 0.098, 0.11),
            (0.10, 0.111, 0.22),
            (-0.40, 0.107, 0.12),
            (-0.75, 0.065, -0.12),
        ]
    ):
        curve = y0 + 0.105 * x * x
        thickness = width * np.clip((reach - z) * 2.9, 0, 1)
        rgb[np.abs(y - curve) < thickness] = black
    if not body:
        rgb[
            (np.abs(x) < (0.09 + 0.045 * y))
            & (y > 0.02)
            & (z < 0.43 + 0.05 * np.cos(8 * x))
        ] = black
    return rgb


def brocade(rgb, x, y, z, tail=False):
    for cx, cy, cz, r in (
        [
            (0.44, 0.65, 0.52, 0.13),
            (0.64, 0.47, 0.59, 0.08),
            (-0.70, 0.12, -0.63, 0.125),
            (-0.5, 0.30, -0.78, 0.08),
        ]
        if not tail
        else [(0.3, 0.7, 0.7, 0.15), (-0.55, 0.51, 0.62, 0.1), (0.72, 0.55, -0.4, 0.13)]
    ):
        # Draw fine plum blossoms and little spirals in the tangent plane of a patch.
        center = np.array([cx, cy, cz])
        center /= np.linalg.norm(center)
        ex = np.cross(center, [0, 1, 0])
        ex /= np.linalg.norm(ex)
        ey = np.cross(center, ex)
        X = x * ex[0] + y * ex[1] + z * ex[2]
        Y = x * ey[0] + y * ey[1] + z * ey[2]
        front = x * center[0] + y * center[1] + z * center[2] > 0.68
        for i in range(5):
            a = 2 * PI * i / 5
            rr = np.sqrt(
                (X - 0.61 * r * np.cos(a)) ** 2 + (Y - 0.61 * r * np.sin(a)) ** 2
            )
            rgb[(np.abs(rr - r * 0.38) < r * 0.095) & front] = [192, 175, 193]
        rgb[(X * X + Y * Y < (0.17 * r) ** 2) & front] = [225, 173, 173]
        radius = np.hypot(X + 0.15, Y - 0.05)
        angle = np.arctan2(Y - 0.05, X + 0.15)
        spiral = 0.017 + 0.052 * (angle + PI) / (2 * PI)
        rgb[(np.abs(radius - spiral) < 0.008) & front] = [182, 188, 200]
    return rgb


def face_front(x, y):
    q = np.clip((y - 1.24) / 0.456, -1, 1)
    lat = np.sign(q) * np.abs(q) ** (1 / 0.91)
    cheek = 0.517 * (1 + 0.07 * np.exp(-(((lat + 0.35) / 0.39) ** 2)))
    front = np.sqrt(np.maximum(0, 1 - lat * lat - (x / cheek) ** 2))
    return 0.012 + 0.398 * front**0.77


def head(m, animal, tmp):
    face = tmp / "face.jpg"
    face_art(face, animal)
    textile(m, "Skin embroidery", "white", face)
    lon, lat = np.meshgrid(np.linspace(-PI, PI, 65), np.linspace(0.002, PI - 0.002, 39))
    x, y, z = np.sin(lon) * np.sin(lat), np.cos(lat), np.cos(lon) * np.sin(lat)
    # The face is cut from a broad front panel and two side gores. The jaw
    # settles onto the collar and the cheeks swell gently below the eye line.
    face = np.stack(
        (
            0.517 * x * (1 + 0.07 * np.exp(-(((y + 0.35) / 0.39) ** 2))),
            1.24 + 0.456 * np.sign(y) * np.abs(y) ** 0.91,
            0.012 + 0.398 * np.sign(z) * np.abs(z) ** 0.77,
        ),
        axis=-1,
    )
    if animal != "jumbo":
        # The hidden side gores bend back under a close-fitting hood. This
        # keeps skin from peeking out on the far side of the temple lock.
        turn = np.clip((np.abs(face[:, :, 0]) - 0.334) / 0.151, 0, 1)
        turn = turn * turn * (3 - 2 * turn)
        face[:, :, 0] *= 1 - 0.095 * turn
        face[:, :, 2] -= 0.061 * turn * np.clip(z * 3, 0, 1)
    grid(m, "Portrait_face", "Skin embroidery", face)
    # The face is embroidered onto velvet. Give the dark satin eyes a shallow
    # lens-shaped section so their rim catches the light when seen obliquely.
    if animal != "jumbo":
        for side in (-1, 1):
            if animal == "rabbit" and side == 1:
                continue
            a, r = np.meshgrid(np.linspace(0, 2 * PI, 41), np.linspace(0.002, 1, 8))
            ex = side * (0.218 if animal == "tiger" else 0.230)
            # The printed iris uses the spherical layout in face_art. Reproject
            # the patch onto the same sewn cheek rather than a flat face plane.
            px = ex + 0.029 * r * np.cos(a) + side * 0.004 * r * np.sin(a)
            py = 1.235 + 0.074 * r * np.sin(a)
            lat = np.arccos((py - 1.24) / 0.465)
            lon = np.arcsin(px / (0.514 * np.sin(lat)))
            fx, fy, fz = (
                np.sin(lon) * np.sin(lat),
                np.cos(lat),
                np.cos(lon) * np.sin(lat),
            )
            eye = np.stack(
                (
                    0.517 * fx * (1 + 0.07 * np.exp(-(((fy + 0.35) / 0.39) ** 2))),
                    1.24 + 0.456 * np.sign(fy) * np.abs(fy) ** 0.91,
                    0.012 + 0.398 * fz**0.77 + 0.001 + 0.0055 * (1 - r * r),
                ),
                axis=-1,
            )
            grid(m, "Raised satin eyelids", "iris thread", eye)
    if animal == "jumbo":
        jumbo_wig(m)
        return
    u, v = np.meshgrid(np.linspace(0, 1, 65), np.linspace(0, 1, 31))
    x, y, z = hood_direction(u, v)
    tone = animal
    if animal in ("tiger", "snake"):

        def art(rgb, u, v):
            x, y, z = hood_direction(u, v)
            return (
                tiger_pattern(rgb, x, y, z)
                if animal == "tiger"
                else brocade(rgb, x, y, z)
            )

        p = tmp / "hood.jpg"
        dye(p, COLORS[tone], 44, art)
        mat = textile(m, "Patterned hood", tone, p)
    else:
        mat = tone
    # The front of the hood is open, with a rolled-in narrow edge; it is hollow
    # around the face instead of being a second sphere pushed into the cheeks.
    xyz = np.stack((x * 0.565, 1.27 + y * 0.56, z * 0.485 - 0.025), -1)
    # The face is stitched inside the opening. Beyond the turned rim, let
    # the whole front gore wrap around the cheek, including its lateral bulge.
    # Lifting only the rim lets the next row of cloth cross behind the cheek.
    inside_face = (xyz[:, :, 0] / 0.535) ** 2 + (
        (xyz[:, :, 1] - 1.24) / 0.456
    ) ** 2 < 1.04
    front_gore = (xyz[:, :, 2] > 0.003) & inside_face
    clearance = face_front(xyz[:, :, 0], xyz[:, :, 1]) + 0.015
    xyz[:, :, 2] = np.where(
        front_gore, np.maximum(xyz[:, :, 2], clearance), xyz[:, :, 2]
    )
    if animal == "dragon":
        # Bring the green border up over the chin, just above the collar.
        tuck = np.maximum(0, -y) ** 2.5 * np.exp(-12 * v)
        xyz[:, :, 1] += 0.118 * tuck
        jaw = face_front(xyz[:, :, 0], xyz[:, :, 1]) + 0.018
        xyz[:, :, 2] = np.where(front_gore, np.maximum(xyz[:, :, 2], jaw), xyz[:, :, 2])
    grid(m, "Hood shell", mat, xyz)
    rim = xyz[0]
    # Turn the opening back into the face fabric. The fold has thickness even
    # under the chin where the two ellipsoids have quite different curvatures.
    inset = rim.copy()
    inset[:, 0] *= 0.90
    inset[:, 1] = 1.24 + (inset[:, 1] - 1.24) * 0.88
    inset[:, 2] = face_front(inset[:, 0], inset[:, 1]) - 0.009
    fold = np.stack(
        [
            rim,
            rim * 0.75 + inset * 0.25 + [0, 0, 0.006],
            rim * 0.20 + inset * 0.80,
            inset,
        ]
    )
    if animal == "dragon":
        # Follow the cheek continuously at the turn to avoid a sawtooth
        # intersection between the otherwise independent face and hood grids.
        for row, offset in zip(fold[1:], (0.018, 0.007, -0.013)):
            row[:, 2] = face_front(row[:, 0], row[:, 1]) + offset
    grid(m, "Hood turned opening", tone, fold, flip=True)
    # Short darts close the hood around the temples, then taper under the chin.
    # Read the actual panel grid so the turned seams follow its changing depth.
    if animal != "tiger":
        darts = (10, 22, 42, 54) if animal == "dragon" else (10, 54)
        for j in darts:
            row = xyz[8:26:2, j].copy()
            row[:, 0] *= 1.003
            row[:, 2] *= 1.004
            seam(m, "Tailored hood side darts", tone, row.tolist(), 0.004)
        # Back crown joins two cut cloth panels.
        t = np.linspace(0.38, PI - 0.17, 21)
        pts = [(0, 1.27 + 0.559 * np.cos(a), -0.025 - 0.489 * np.sin(a)) for a in t]
        seam(m, "Crown centre seam", tone, pts, 0.007, axis=(1, 0, 0))


def hair_leaf(m, name, stations):
    knots = interpolate(stations, 22)
    angle = np.linspace(0, 2 * PI, 19)[None, :]
    x = knots[:, 0:1] + np.maximum(0.001, knots[:, 2:3]) * np.cos(angle)
    y = knots[:, 1:2] + np.zeros_like(x)
    # Every bang lies around the face; its back and its front are both modeled.
    face = face_front(x, y)
    z = face + 0.019 + np.maximum(0.001, knots[:, 3:4]) * 0.75 * np.sin(angle)
    xyz = np.stack((x, y, z), -1)
    if m.pattern == "dragon" and name == "Swept central fringe":
        # Seat the back of the padded fringe against the forehead in profile.
        xyz[:, :, 2] = face + 0.005 + knots[:, 3:4] * np.sin(angle)
        xyz[:, :, 0] -= 0.025 * np.clip((1.44 - y) / 0.22, 0, 1) ** 2
    grid(m, name, "hair", xyz, flip=True)


def twin_tail(m, animal, side):
    # Two broad pattern pieces meet at a narrow gusset. Stuffing spreads in
    # depth near the shelf, while only the front corners turn out sideways.
    width = {
        "jumbo": 0.84,
        "tiger": 1.025,
        "rabbit": 0.99,
        "dragon": 1.04,
        "snake": 0.99,
        "horse": 1.03,
    }[animal]
    stations = [
        (0.46, 1.56, -0.10, 0.022, 0.026),
        (0.52, 1.52, -0.12, 0.123, 0.121),
        (0.58, 1.35, -0.13, 0.137, 0.16),
        (0.66, 1.10, -0.125, 0.152, 0.191),
        (0.74, 0.83, -0.107, 0.173, 0.232),
        (0.84, 0.58, -0.087, 0.197, 0.277),
        (0.97, 0.365, -0.044, 0.224, 0.30),
        (1.093, 0.232, 0.036, 0.198, 0.293),
        (1.218, 0.154, 0.108, 0.139, 0.213),
        (1.338, 0.099, 0.150, 0.072, 0.114),
        (1.412, 0.054, 0.164, 0.002, 0.008),
    ]
    curve = interpolate(stations, 65)
    t = np.linspace(0, 1, len(curve))[:, None]
    curve[:, 0] = side * (0.46 + (curve[:, 0] - 0.46) * width) + 0.021 * np.sin(
        t[:, 0] * PI * 1.8
    )
    # The bag settles backwards from the hood. Each costume supports it at
    # a different height; a rabbit's long ear presses the upper gore inwards.
    reach, setback, puff = {
        "jumbo": (1.0, 0, 1.0),
        "tiger": (0.97, 0.23, 0.87),
        "rabbit": (0.94, 0.35, 0.89),
        "dragon": (1.17, 0.22, 0.97),
        "snake": (0.98, 0.30, 0.96),
        "horse": (0.94, 0.29, 0.87),
    }[animal]
    progress = t[:, 0]
    if animal == "rabbit":
        # The long ears bear on the upper bag. Stuffing collects in the
        # lower corners where the twin tails rest on the shelf.
        flattened = np.exp(-(((progress - 0.73) / 0.16) ** 2))
        curve[:, 1] -= 0.096 * flattened
        corner = np.exp(-(((progress - 0.84) / 0.11) ** 2)) * np.sin(PI * progress)
        curve[:, 3] += 0.072 * corner
        curve[:, 4] += 0.090 * corner
    elif animal == "dragon":
        # The wider tail bags gather at the hem and pool on the shelf.
        weight = np.exp(-(((progress - 0.72) / 0.145) ** 2))
        curve[:, 1] -= 0.077 * weight
        curve[:, 4] += 0.047 * weight
    curve[:, 0] = side * 0.46 + (curve[:, 0] - side * 0.46) * reach
    curve[:, 2] -= setback * np.sin(progress * PI * 0.68) ** 1.8
    curve[:, 3] *= 1 - (1 - puff) * np.sin(progress * PI * 0.8)
    curve[:, 4] *= 1 + 0.16 * np.sin(progress * PI) - 0.16 * progress
    curve[:, 2] += side * 0.035 * np.sin(t[:, 0] * PI * 0.9)
    tangent = np.gradient(curve[:, :3], axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    cross = np.cross([0.0, 0.0, 1.0], tangent)
    cross /= np.linalg.norm(cross, axis=1, keepdims=True)
    depth = np.cross(tangent, cross)
    angle = np.linspace(0, 2 * PI, 49)[None, :]
    ca, sa = np.cos(angle), np.sin(angle)
    envelope = 1 - 0.06 * np.exp(-((sa / 0.25) ** 2))
    fold = 0.23 if animal == "dragon" else 0.12
    for station, pitch, aperture in [
        (0.16, 0.054, 0.034),
        (0.37, -0.066, 0.043),
        (0.58, 0.087, 0.033),
        (0.77, -0.075, 0.035),
        (0.89, 0.055, 0.030),
    ]:
        crease = t - station - pitch * ca - 0.02 * side * sa
        frontage = 0.22 + 0.78 * (0.5 + 0.5 * sa) ** 1.2
        envelope = envelope - fold * frontage * np.exp(-((crease / aperture) ** 2))
        envelope = envelope + 0.033 * frontage * np.exp(
            -(((crease - 0.053) / 0.038) ** 2)
        )
    # The shelf flattens the lower bag. A small twist exposes the sewn turn
    # between the face and back panels at the end of each ponytail.
    twist = side * (0.12 + 0.43 * t**2)
    cc = np.sign(ca) * np.abs(ca) ** 0.86
    ss = np.sign(sa) * np.abs(sa) ** 0.83
    u = curve[:, 3:4] * cc * envelope
    v = curve[:, 4:5] * ss * envelope
    points = (
        curve[:, None, :3]
        + cross[:, None, :] * (u * np.cos(twist) - v * np.sin(twist))[:, :, None]
        + depth[:, None, :] * (u * np.sin(twist) + v * np.cos(twist))[:, :, None]
    )
    low = points[:, :, 1] < 0.091
    points[:, :, 1][low] = 0.022 + 0.069 * np.exp(
        (points[:, :, 1][low] - 0.091) / 0.069
    )
    grid(m, "Twin-tail sewn panels", "hair", points, flip=True)
    for j in (0, 24):
        seam(
            m,
            "Twin-tail turned joining edge",
            "hairseam",
            points[3:-2:2, j].tolist(),
            0.0028,
        )


def jumbo_wig(m):
    # A single sewn wig crown flows straight down into the three cut fringe
    # pieces. The hem rises around each eye and sinks into the cheek at its tip.
    lon, f = np.meshgrid(np.linspace(-PI, PI, 153), np.linspace(0, 1, 41))
    angles = [
        -PI,
        -2.0,
        -1.55,
        -1.28,
        -1.13,
        -0.99,
        -0.77,
        -0.58,
        -0.43,
        -0.32,
        -0.27,
        -0.16,
        0.01,
        0.19,
        0.27,
        0.30,
        0.36,
        0.41,
        0.46,
        0.68,
        0.90,
        1.10,
        1.19,
        1.35,
        1.52,
        2.0,
        PI,
    ]
    hem_y = [
        0.98,
        1.00,
        1.03,
        1.055,
        0.959,
        0.898,
        1.16,
        1.39,
        1.55,
        1.50,
        1.44,
        1.36,
        1.27,
        1.205,
        1.19,
        1.26,
        1.45,
        1.57,
        1.59,
        1.43,
        1.28,
        1.13,
        0.917,
        1.01,
        1.035,
        1.00,
        0.98,
    ]
    hem = np.interp(lon, angles, hem_y)
    lat = 0.004 + f * (np.arccos(np.clip((hem - 1.27) / 0.561, -0.99, 0.99)) - 0.004)
    radius = np.sin(lat)
    for cleft in (-0.43, 0.45):
        groove = np.exp(-(((lon - cleft - 0.08 * (1 - f)) / 0.085) ** 2)) * f**2
        radius -= 0.020 * groove * np.sin(lat)
    points = np.stack(
        (
            0.565 * radius * np.sin(lon),
            1.27 + 0.561 * np.cos(lat),
            -0.012 + 0.504 * radius * np.cos(lon),
        ),
        axis=-1,
    )
    # The lower fringe tracks the face cloth around the temples. An ellipsoid
    # drawn here leaves an air gap in profile and clips through the side cheeks.
    q = (points[:, :, 1] - 1.24) / 0.456
    face_y = np.sign(q) * np.minimum(0.999, np.abs(q)) ** (1 / 0.91)
    cross = np.sqrt(np.maximum(0.0001, 1 - face_y**2))
    follow = np.clip((f - 0.62) / 0.38, 0, 1)
    follow = follow * follow * (3 - 2 * follow)
    face_x = (
        0.517 * (1 + 0.07 * np.exp(-(((face_y + 0.35) / 0.39) ** 2))) * cross + 0.011
    ) * np.sin(lon)
    face_z = (
        0.012
        + 0.398 * np.sign(np.cos(lon)) * np.abs(cross * np.cos(lon)) ** 0.77
        + 0.014 * np.cos(lon)
    )
    points[:, :, 0] += (face_x - points[:, :, 0]) * follow
    points[:, :, 2] += (face_z - points[:, :, 2]) * follow
    grid(m, "Cut felt crown and fringe", "hair", points)
    edge = points[-1]
    inward = edge * np.array([0.95, 1, 0.95])
    inward[:, 1] += 0.018
    under = inward * np.array([0.98, 1, 0.97])
    grid(
        m,
        "Fringe turned under",
        "hair",
        np.stack((edge, 0.5 * (edge + inward) - [0, 0.004, 0], inward, under)),
    )


def hair(m, animal):
    main = animal == "jumbo"
    for s in [-1, 1]:
        twin_tail(m, animal, s)
        # Side locks frame the small face. Left and right fall at different angles.
        if not main:
            hair_leaf(
                m,
                "Temple locks",
                [
                    (s * 0.302, 1.61, 0.047, 0.019),
                    (s * 0.399, 1.50, 0.066, 0.036),
                    (s * 0.447, 1.36, 0.068, 0.035),
                    (s * 0.453, 1.17, 0.050, 0.022),
                    (s * 0.423, 1.032, 0.008, 0.005),
                ],
            )
        if main:
            ellipsoid(
                m,
                "Hair ties",
                "black",
                (s * 0.477, 1.55, -0.088),
                (0.108, 0.155, 0.139),
                tilt=-s * 0.24,
            )
            ellipsoid(
                m,
                "Magenta tie trim",
                "pink",
                (s * 0.515, 1.56, -0.085),
                (0.084, 0.149, 0.13),
                tilt=-s * 0.24,
            )
            ellipsoid(
                m,
                "Headphones",
                "black",
                (s * 0.492, 1.271, -0.015),
                (0.102, 0.168, 0.149),
            )
            ellipsoid(
                m,
                "Ear cup pads",
                "pink",
                (s * 0.545, 1.273, -0.009),
                (0.061, 0.127, 0.111),
            )
    if main:
        return
    if animal in ("rabbit", "dragon"):
        hair_leaf(
            m,
            "Swept central fringe",
            [
                (-0.060, 1.570, 0.155, 0.016),
                (-0.050, 1.485, 0.158, 0.017),
                (-0.019, 1.401, 0.133, 0.015),
                (0.019, 1.328, 0.089, 0.013),
                (0.060, 1.270, 0.054, 0.011),
                (0.101, 1.219, 0.012, 0.008),
                (0.109, 1.208, 0.002, 0.004),
            ],
        )
        return
    hair_leaf(
        m,
        "Swept central fringe",
        [
            (-0.126, 1.691, 0.081, 0.018),
            (-0.092, 1.596, 0.172, 0.045),
            (-0.079, 1.506, 0.169, 0.05),
            (-0.038, 1.416, 0.154, 0.053),
            (0.026, 1.32, 0.119, 0.042),
            (0.081, 1.229 if main else 1.266, 0.051, 0.026),
            (0.108, 1.193 if main else 1.241, 0.002, 0.003),
        ],
    )


def sphere_direction(u, v):
    a = (u - 0.5) * 2 * PI
    b = v * PI
    return np.sin(b) * np.sin(a), np.cos(b), np.sin(b) * np.cos(a)


def lapel(m, name, material, points, offset=0.008):
    """A folded felt applique on a softly curving support, with a closed edge."""
    v = np.array(points, float)
    center = v.mean(axis=0)
    rings = np.stack(
        [
            center + (v - center) * 0.001,
            center + (v - center) * 0.82 + [0, 0, offset],
            v,
            v - [0, 0, offset],
            center + (v - center) * 0.001 - [0, 0, offset],
        ]
    )
    rings = np.concatenate([rings, rings[:, :1]], axis=1)
    # Rings start at the outward surface then curl around to the underside.
    cross = np.cross(v[1] - v[0], v[2] - v[1])
    grid(m, name, material, rings, flip=cross[2] < 0)


def body(m, animal, tmp):
    jumbo = animal == "jumbo"
    torso = "grey" if jumbo else animal
    if animal == "tiger":
        p = tmp / "tunic.jpg"
        dye(
            p,
            COLORS["tiger"],
            52,
            lambda rgb, u, v: tiger_pattern(rgb, *sphere_direction(u, v), body=True),
        )
        torso = textile(m, "Banded back", "tiger", p)
    # Weight sits on the haunches; darted side panels taper toward the neck.
    lon, lat = np.meshgrid(np.linspace(-PI, PI, 49), np.linspace(0.002, PI - 0.002, 29))
    X, Y, Z = np.sin(lon) * np.sin(lat), np.cos(lat), np.cos(lon) * np.sin(lat)
    # Follow the original bodice under the skirt. The rear panel spreads over
    # the shelf, while the front stays inside the embroidered belly appliqué.
    haunch = 1 + 0.09 * np.exp(-(((Y + 0.48) / 0.35) ** 2)) - 0.055 * np.maximum(0, Y)
    if jumbo:
        haunch = 1 - 0.09 * np.maximum(0, -Y)
    lower = np.maximum(0, -Y)
    depth = 0.318 * Z * (1 + 0.055 * np.maximum(0, -Z) * lower)
    seat = np.stack(
        (0.362 * X * haunch, 0.564 + 0.449 * Y - 0.086 * lower**2, -0.061 + depth),
        axis=-1,
    )
    if animal == "rabbit":
        # The suit is supported by both haunches; the center of the belly
        # draws up between the feet instead of hanging below the pads.
        seat[:, :, 1] += 0.085 * lower**3
    seat[:, :, 1] = np.maximum(0.024, seat[:, :, 1])
    grid(m, "Seated body", torso, seat)
    if animal == "rabbit":
        rabbit_bib(m, tmp)
    if animal not in ("jumbo", "tiger"):
        # The two back gores are sewn into the seat. Add genuine tuck lines
        # that converge at the neck and fan outward towards the haunches.
        for j in (5, 43):
            line = seat[7:24:2, j].copy()
            line[:, 0] *= 1.006
            line[:, 2] -= 0.0015
            seam(m, "Back gusset piping", animal, line.tolist(), 0.0043)

    if animal == "snake":
        for s in [-1, 1]:
            ellipsoid(
                m,
                "Primrose side gussets",
                "palesun",
                (s * 0.210, 0.555, 0.145),
                (0.070, 0.263, 0.056),
                tilt=-s * 0.19,
            )
    if animal in ("dragon", "tiger", "snake"):
        color = {"tiger": "cream", "dragon": "cream", "snake": "white"}[animal]

        def applique_depth(x, y):
            # Invert the cushioning profile rather than intersecting an extra sphere.
            h = (y - 0.564) / 0.449
            ydir = np.where(
                h < 0,
                (0.449 - np.sqrt(np.maximum(0, 0.449**2 - 0.344 * (y - 0.564))))
                / 0.172,
                h,
            )
            spread = (
                1
                + 0.09 * np.exp(-(((ydir + 0.48) / 0.35) ** 2))
                - 0.055 * np.maximum(0, ydir)
            )
            front = np.sqrt(np.maximum(0.01, 1 - ydir**2 - (x / (0.362 * spread)) ** 2))
            radius = (x / 0.192) ** 2 + ((y - 0.548) / 0.301) ** 2
            return -0.061 + 0.318 * front + 0.008 + 0.028 * np.maximum(0, 1 - radius)

        a, r = np.meshgrid(np.linspace(-PI, PI, 51), np.linspace(0.003, 1, 15))
        x = 0.192 * r * np.sin(a)
        y = 0.548 + 0.301 * r * np.cos(a)
        z = applique_depth(x, y)
        grid(m, "Belly appliqué", color, np.stack((x, y, z), axis=-1), flip=True)
        if animal == "tiger":
            for h in (0.55, 0.698):
                center = (0, h, applique_depth(0, h) + 0.013)
                ellipsoid(
                    m, "Plush belly knots", "white", center, (0.035, 0.036, 0.028)
                )
        if animal in ("dragon", "snake"):
            for h in [0.37, 0.49, 0.61, 0.73]:
                w = 0.18 * np.sqrt(max(0.04, 1 - ((h - 0.548) / 0.301) ** 2))
                xs = np.linspace(-w, w, 12)
                arch = 0.022 if animal == "dragon" else -0.012
                ys = h + arch * (1 - (xs / w) ** 2)
                seam(
                    m,
                    "Quilted belly",
                    "Apricot thread" if animal == "dragon" else color,
                    np.column_stack((xs, ys, applique_depth(xs, ys) + 0.002)).tolist(),
                    0.0058 if animal == "dragon" else 0.0038,
                )
    if jumbo:
        # A flared pleated skirt. A shallow zig-zag comes from alternating sewn gores.
        a, v = np.meshgrid(np.linspace(-PI, PI, 153), np.linspace(0, 1, 8))
        wave = np.cos(a * 14)
        radius = 0.294 + 0.113 * v + 0.020 * wave * v
        pts = np.stack(
            [
                radius * np.sin(a),
                0.442 - 0.215 * v + 0.016 * wave * v,
                -0.05 + radius * 0.76 * np.cos(a),
            ],
            -1,
        )
        grid(m, "Pleated skirt", "black", pts)
        trim = np.stack(
            [
                radius[-2:] * np.sin(a[-2:]),
                pts[-2:, :, 1] - 0.003,
                -0.05 + radius[-2:] * 0.769 * np.cos(a[-2:]),
            ],
            -1,
        )
        grid(m, "Skirt hem", "hair", trim)
        for s in [-1, 1]:
            lapel(
                m,
                "Collar",
                "grey",
                [
                    (s * 0.035, 0.849, 0.251),
                    (s * 0.148, 0.882, 0.202),
                    (s * 0.212, 0.801, 0.220),
                    (s * 0.093, 0.751, 0.273),
                ],
            )
        lapel(
            m,
            "Turquoise necktie",
            "hair",
            [
                (-0.053, 0.861, 0.267),
                (0.054, 0.861, 0.267),
                (0.041, 0.791, 0.299),
                (0.116, 0.514, 0.315),
                (0, 0.411, 0.321),
                (-0.111, 0.52, 0.316),
                (-0.038, 0.792, 0.298),
            ],
        )
        # Pointed front panels and a narrow turquoise topstitch at the hip.
        for side in [-1, 1]:
            pts = [
                (side * 0.035, 0.454, 0.251),
                (side * 0.242, 0.453, 0.180),
                (side * 0.255, 0.371, 0.168),
                (side * 0.184, 0.331, 0.214),
                (side * 0.094, 0.390, 0.251),
                (side * 0.035, 0.411, 0.263),
            ]
            lapel(m, "Waistcoat tails", "grey", pts)
            seam(m, "Waistcoat hem", "hairseam", pts[2:6], 0.006)
        for h in [0.682, 0.634]:
            seam(
                m,
                "Chest welt",
                "shadow",
                [(0.130, h, 0.247), (0.188, h + 0.010, 0.215)],
                0.004,
            )
    for s in [-1, 1]:
        # Hands stitch into the end of the sleeves; the feet point slightly outward.
        arm = "skin" if jumbo else animal
        shoulder = [
            (s * 0.19, 0.86, -0.01, 0.074, 0.088),
            (s * 0.269, 0.795, 0.01, 0.108, 0.109),
            (s * 0.347, 0.672, 0.052, 0.107, 0.110),
            (s * 0.43, 0.525, 0.116, 0.101, 0.099),
            (s * 0.493, 0.44, 0.158, 0.081, 0.07),
            (s * 0.516, 0.408, 0.169, 0.013, 0.013),
        ]
        if animal == "dragon":
            shoulder[-3:] = [
                (s * 0.456, 0.562, 0.116, 0.101, 0.099),
                (s * 0.528, 0.477, 0.166, 0.087, 0.073),
                (s * 0.563, 0.444, 0.181, 0.012, 0.014),
            ]
        sweep(m, "Sleeves", arm, shoulder, nu=22, nv=22)
        if animal == "dragon":
            for index in (-1, 0, 1):
                x = s * (0.525 - 0.034 * index)
                depth = 0.172 + 0.039 * index
                sweep(
                    m,
                    "Mitten talons",
                    "Felt",
                    [
                        (x, 0.487, depth, 0.019, 0.016),
                        (x + s * 0.030, 0.446, depth + 0.011, 0.027, 0.021),
                        (x + s * 0.058, 0.420, depth + 0.018, 0.017, 0.014),
                        (x + s * 0.084, 0.404, depth + 0.027, 0.002, 0.002),
                    ],
                    nu=12,
                    nv=8,
                )
        if jumbo or animal == "horse":
            for i, (lo, hi, tone) in enumerate(
                [(0.42, 0.93, "black"), (0.42, 0.48, "hair")]
                if jumbo
                else [(0.60, 0.83, "white"), (0.82, 1, "sole")]
            ):
                part = interpolate(shoulder, 65)
                sub = part[round(lo * 63) : round(hi * 63) + 1 : 2].copy()
                sub[:, 3:] += 0.005 + i * 0.002
                sweep(
                    m,
                    "Arm warmers" if jumbo else "Foreleg cuffs",
                    tone,
                    sub,
                    nu=20,
                    nv=14,
                )
        if jumbo:
            ellipsoid(
                m,
                "Mitten fingertips",
                "skin",
                (s * 0.501, 0.425, 0.166),
                (0.055, 0.053, 0.057),
                tilt=s * 0.38,
                nu=19,
                nv=13,
            )
            # Red "01" embroidery on the left shoulder.
            if s == 1:
                seam(
                    m,
                    "Sleeve mark",
                    "red",
                    [
                        (0.313, 0.783, 0.092),
                        (0.30, 0.796, 0.098),
                        (0.293, 0.79, 0.103),
                        (0.304, 0.772, 0.106),
                        (0.313, 0.783, 0.092),
                    ],
                    0.004,
                )
                seam(
                    m,
                    "Sleeve mark",
                    "red",
                    [(0.314, 0.807, 0.083), (0.326, 0.789, 0.092)],
                    0.004,
                )
        if animal == "tiger":
            for lo, hi in [(15, 23), (32, 40)]:
                band = interpolate(shoulder, 64)[lo:hi].copy()
                band[:, 3:] += 0.004
                sweep(m, "Striped sleeves", "black", band, nu=22, nv=6)
        foot = "black" if jumbo else animal
        # A continuous padded leg, broad at the haunch and narrowing where
        # the sole is stitched on. The tips bow outward under the arm weight.
        leg = [
            (s * 0.11, 0.28, -0.166, 0.026, 0.028),
            (s * 0.19, 0.226, -0.118, 0.140, 0.132),
            (s * 0.254, 0.185, -0.042, 0.190, 0.152),
            (s * 0.313, 0.181, 0.068, 0.192, 0.161),
            (s * 0.349, 0.195, 0.176, 0.167, 0.165),
            (s * 0.361, 0.202, 0.247, 0.158, 0.167),
            (s * 0.364, 0.203, 0.300, 0.140, 0.145),
            (s * 0.367, 0.200, 0.327, 0.094, 0.102),
            (s * 0.367, 0.199, 0.342, 0.003, 0.002),
        ]
        leg_points = sweep(
            m,
            "Tailored sitting legs",
            foot,
            leg,
            nu=30,
            nv=32,
            axis=(0, 1, 0),
            settle=True,
        )
        seam(
            m,
            "Inside leg seam",
            foot,
            leg_points[5:26:2, 24].tolist(),
            0.003,
            axis=(1, 0, 0),
        )
        if animal == "tiger":
            for row in (15, 21):
                ring = leg_points[row]
                idx = np.flatnonzero(ring[:, 1] > ring[:, 1].mean() + 0.018)
                if len(idx):
                    high = idx[np.argmax(ring[idx, 1])]
                    indices = np.arange(high - 6, high + 7) % (len(ring) - 1)
                    points = ring[indices].copy()
                    points[:, 1] += 0.007
                    widths = (
                        0.018 * np.sin(np.linspace(0.08, PI - 0.06, len(points))) ** 0.8
                    )
                    sweep(
                        m,
                        "Hind-leg tiger stripes",
                        "black",
                        np.column_stack((points, widths, widths * 0.45)),
                        axis=(0, 0, 1),
                        nu=9,
                        nv=18,
                    )
        sole = {
            "jumbo": "hair",
            "tiger": "cream",
            "rabbit": "earpink",
            "snake": "palesun",
            "horse": "sole",
            "dragon": "Quilted soles",
        }[animal]
        if animal == "rabbit":
            rabbit_paw(m, s)
        else:
            ellipsoid(
                m,
                "Padded soles",
                sole,
                (s * 0.364, 0.199, 0.298),
                (0.137, 0.146, 0.085),
                tilt=s * -0.68 if animal == "dragon" else s * -0.20,
                yaw=s * 0.38,
            )
        if animal == "tiger":
            for k in [-1, 0, 1]:
                ellipsoid(
                    m,
                    "Embroidered paw toes",
                    "pink",
                    (
                        s * 0.365 + k * 0.064,
                        0.255 + 0.027 * (k == 0),
                        0.366 - s * k * 0.012,
                    ),
                    (0.032, 0.035, 0.013),
                    tilt=-k * 0.30,
                    nu=14,
                    nv=9,
                )
            ellipsoid(
                m,
                "Paw pads",
                "pink",
                (s * 0.369, 0.166, 0.379),
                (0.070, 0.063, 0.014),
                nu=18,
                nv=14,
            )
        elif animal == "dragon":
            # Three pieces of felt are inserted into the outer edge of the foot.
            # Keep the tips outside the quilted dome, including in profile.
            for angle in (-1.95, -0.26, 0.80):
                dx, dy = np.cos(angle), np.sin(angle)
                stations = []
                for r, w, d in [
                    (0.099, 0.031, 0.013),
                    (0.132, 0.041, 0.018),
                    (0.167, 0.026, 0.012),
                    (0.197, 0.003, 0.002),
                ]:
                    x = s * (0.364 + r * dx)
                    y = 0.199 + r * dy * (0.935 if dy < 0 else 1)
                    z = 0.327 - 0.041 * dx + (r - 0.13) * 0.21
                    stations.append((x, y, z, w, d))
                sweep(m, "Felt claws", "Felt", stations, nu=12, nv=10)
        elif animal == "horse":
            # The silver facing and its U-shaped appliqué share the foot's
            # local tilt and yaw. A flat decal would sink behind one side.
            for hand in (False, True):
                center = (s * 0.364, 0.199, 0.298)
                radii = (0.137, 0.146, 0.085)
                if hand:
                    center = (s * 0.499, 0.436, 0.196)
                    radii = (0.078, 0.073, 0.059)
                    ellipsoid(
                        m,
                        "Foreleg cuffs",
                        "sole",
                        center,
                        radii,
                        tilt=-s * 0.2,
                        yaw=s * 0.38,
                    )
                angle = np.linspace(0.74 * PI, 2.26 * PI, 26)
                x = 0.68 * radii[0] * np.cos(angle)
                y = 0.68 * radii[1] * np.sin(angle)
                z = radii[2] * np.sqrt(1 - 0.68**2) + 0.002
                x, y = (
                    x * np.cos(0.2) + s * y * np.sin(0.2),
                    y * np.cos(0.2) - s * x * np.sin(0.2),
                )
                x, z = (
                    x * np.cos(0.38) + s * z * np.sin(0.38),
                    z * np.cos(0.38) - s * x * np.sin(0.38),
                )
                arc = np.column_stack((x, y, z)) + center
                seam(
                    m,
                    "Satin horseshoe soles",
                    "white",
                    arc.tolist(),
                    0.011 if hand else 0.020,
                )
        elif animal == "snake":
            seam(
                m,
                "Toe binding",
                "cream",
                [
                    (s * 0.351 - 0.068, 0.243, 0.360),
                    (s * 0.351, 0.264, 0.374),
                    (s * 0.351 + 0.066, 0.246, 0.355),
                ],
                0.005,
            )


def ribbon(m, animal, tmp):
    if animal in ("tiger", "rabbit"):
        y = 0.80
        for s in [-1, 1]:
            sweep(
                m,
                "Back bow loops",
                "red",
                [
                    (s * 0.015, y, -0.288, 0.020, 0.016),
                    (s * 0.102, y + 0.044, -0.317, 0.040, 0.022),
                    (s * 0.196, y + 0.078, -0.313, 0.044, 0.022),
                    (s * 0.205, y + 0.011, -0.329, 0.037, 0.016),
                    (s * 0.118, y - 0.012, -0.328, 0.029, 0.017),
                    (s * 0.027, y, -0.298, 0.018, 0.017),
                ],
                nu=12,
                nv=21,
            )
            sweep(
                m,
                "Back bow ends",
                "red",
                [
                    (s * 0.04, y - 0.005, -0.317, 0.016, 0.011),
                    (s * 0.117, 0.654, -0.361, 0.025, 0.014),
                    (s * 0.175, 0.468, -0.35, 0.024, 0.011),
                    (s * 0.235, 0.341, -0.323, 0.014, 0.008),
                ],
                nu=10,
                nv=16,
            )
        if animal == "rabbit":
            # The knot sits on the outer face of both loops, below the hood.
            sweep(
                m,
                "Ribbon knot",
                "red",
                [
                    (-0.048, y + 0.009, -0.333, 0.029, 0.028),
                    (-0.033, y + 0.006, -0.342, 0.043, 0.038),
                    (0.008, y - 0.004, -0.350, 0.044, 0.041),
                    (0.037, y - 0.009, -0.342, 0.038, 0.034),
                    (0.048, y - 0.009, -0.332, 0.024, 0.025),
                ],
                nu=16,
                nv=14,
            )
        else:
            ellipsoid(m, "Ribbon knot", "red", (0, y, -0.296), (0.046, 0.047, 0.036))
    elif animal in ("horse", "dragon", "snake"):
        if animal == "dragon":
            # Tuck the collar ends under. Ripple the cloth itself so the
            # silhouette stays soft without the black fringes of alpha tufts.
            a, t = np.meshgrid(
                np.linspace(-PI, PI, 129), np.linspace(-0.65, PI + 0.65, 24)
            )
            wave = np.sin(27 * a + 1.05 * np.sin(7 * a) + 0.84 * np.sin(2 * t))
            nap = np.sin(56 * a + 1.8 * np.sin(6 * t + 4 * a)) * np.cos(10 * t + 7 * a)
            width = 0.332 + 0.141 * np.sin(t) + 0.012 * wave + 0.006 * nap
            y = (
                0.824
                + 0.112 * np.cos(t)
                - 0.037 * np.cos(a)
                + 0.006 * wave
                + 0.004 * nap
            )
            ruff = np.stack((width * np.sin(a), y, 0.724 * width * np.cos(a)), axis=-1)
            grid(m, "Gathered dragon ruff", "Scarlet fleece", ruff)
        else:
            ellipsoid(
                m,
                "Scarf collar",
                "red",
                (0, 0.855, 0.01),
                (0.372, 0.107, 0.276),
                nu=32,
                nv=14,
            )
        if animal == "horse":
            lapel(
                m,
                "Kerchief front",
                "red",
                [
                    (-0.311, 0.884, 0.195),
                    (0.303, 0.884, 0.196),
                    (0.206, 0.735, 0.245),
                    (0.016, 0.626, 0.28),
                    (-0.170, 0.718, 0.255),
                ],
            )
            ribbon_tail = [
                (0, 0.89, -0.302, 0.038, 0.016),
                (0.108, 0.817, -0.342, 0.064, 0.024),
                (0.244, 0.747, -0.315, 0.035, 0.016),
                (0.255, 0.740, -0.312, 0.002, 0.003),
            ]
            for s in [-1, 1]:
                sweep(
                    m,
                    "Knotted bandana ends",
                    "red",
                    [(s * x, y, z, w, h) for x, y, z, w, h in ribbon_tail],
                    nu=14,
                    nv=15,
                )
        if animal == "snake":
            lapel(
                m,
                "Scarf front",
                "red",
                [
                    (0.041, 0.892, 0.251),
                    (0.208, 0.862, 0.237),
                    (0.204, 0.623, 0.274),
                    (0.229, 0.419, 0.26),
                    (0.146, 0.479, 0.280),
                    (0.083, 0.432, 0.279),
                    (0.065, 0.615, 0.285),
                ],
            )
            ellipsoid(
                m, "Scarf clasp", "gold", (0, 0.859, 0.265), (0.052, 0.047, 0.021)
            )
        if animal == "dragon":
            for y, z, size in [(0.757, 0.354, 0.062), (0.612, 0.292, 0.055)]:
                ellipsoid(
                    m, "Collar pompom", "cream", (0, y, z), (size, size, size * 0.87)
                )


def stuffed_visor(m, animal):
    # A wide stuffed visor grows out of the crown. The centre seam divides
    # its two padded lobes, while the broad underside shadows the forehead.
    color = "dragon" if animal == "dragon" else "white"
    width = {"rabbit": 0.323, "snake": 0.365, "dragon": 0.393}[animal]
    depth = {"rabbit": 0.177, "snake": 0.226, "dragon": 0.217}[animal]
    lon, lat = np.meshgrid(np.linspace(-PI, PI, 65), np.linspace(0.002, PI - 0.002, 27))
    X, Y, Z = np.sin(lon) * np.sin(lat), np.cos(lat), np.cos(lon) * np.sin(lat)
    x = width * np.sign(X) * np.abs(X) ** 0.9
    y = 1.615 + 0.147 * np.sign(Y) * np.abs(Y) ** 0.86 + 0.041 * X * X
    y -= 0.026 * np.exp(-(((np.abs(x) - 0.122) / 0.085) ** 2)) * np.maximum(0, -Y)
    z = (
        0.270
        + depth * np.sign(Z) * np.abs(Z) ** 0.83
        - 0.015 * np.exp(-((x / 0.025) ** 2)) * np.maximum(0, Z)
    )
    if animal == "dragon":
        # Pad the snout all the way to the temples, with a gathered centre
        # point above the fringe and a lower hem that turns under the brow.
        below = np.maximum(0, -Y)
        pleat = np.cos(57 * x + 1.6 * Y) * below**2
        y += 0.019 * Y - 0.089 * X**2 - 0.043 * np.exp(-((x / 0.065) ** 2)) * below
        y += 0.006 * pleat
        z += 0.067 * below + 0.012 * pleat
    shell = np.stack((x, y, z), axis=-1)
    grid(m, "Stuffed two-gore visor", color, shell)

    def front(x, y):
        xx = np.sign(x) * np.abs(x / width) ** (1 / 0.9)
        yy = (y - 1.615 - 0.041 * xx**2) / 0.147
        ny = np.sign(yy) * np.abs(yy) ** (1 / 0.86)
        nz = np.sqrt(np.maximum(0.01, 1 - xx * xx - ny * ny))
        return (
            0.270 + depth * nz**0.83 - 0.015 * np.exp(-((x / 0.025) ** 2)) * nz + 0.002
        )

    for side in (-1, 1):
        if animal == "rabbit":
            continue
        xs = side * np.array([0.044, 0.060, 0.080, 0.094])
        ys = np.array([1.610, 1.627, 1.633, 1.634])
        seam(
            m,
            "Visor nostril satin stitches",
            "iris thread" if animal == "dragon" else "shadow",
            np.column_stack(
                (xs, ys, front(xs, ys) - (0.0025 if animal == "dragon" else 0))
            ).tolist(),
            0.005,
        )
        if animal == "dragon":
            sweep(
                m,
                "Felt milk teeth",
                "Felt",
                [
                    (side * 0.245, 1.504, 0.329, 0.037, 0.021),
                    (side * 0.255, 1.456, 0.347, 0.039, 0.022),
                    (side * 0.270, 1.405, 0.355, 0.027, 0.019),
                    (side * 0.286, 1.369, 0.355, 0.004, 0.005),
                ],
                nu=16,
                nv=15,
            )
        if animal == "snake":
            fang_x = side * 0.265
            sweep(
                m,
                "Rolled snake fangs",
                "cream",
                [
                    (fang_x, 1.523, 0.372, 0.043, 0.026),
                    (fang_x, 1.495, 0.395, 0.039, 0.027),
                    (fang_x + side * 0.011, 1.441, 0.412, 0.023, 0.019),
                    (fang_x + side * 0.015, 1.381, 0.418, 0.003, 0.004),
                ],
                nu=14,
                nv=13,
            )
    if animal == "rabbit":
        textile(m, "Rose satin", "e3adb7")
        # Two satin-stitched lobes meet at the pointed tip of the pink nose.
        outline = interpolate(
            [
                (0, 1.656),
                (0.036, 1.665),
                (0.070, 1.663),
                (0.046, 1.651),
                (0.020, 1.641),
                (0, 1.628),
                (-0.021, 1.641),
                (-0.050, 1.651),
                (-0.070, 1.659),
                (-0.036, 1.664),
                (0, 1.656),
            ],
            43,
        )
        r = np.linspace(0.001, 1, 7)[:, None]
        px = outline[:, 0] * r
        py = 1.649 + (outline[:, 1] - 1.649) * r
        pz = front(px, py) + 0.0050 + 0.004 * (1 - r**2)
        grid(m, "Embroidered nose", "Rose satin", np.stack((px, py, pz), -1), flip=True)
        ys = np.linspace(1.636, 1.492, 11)
        pts = np.column_stack((np.zeros_like(ys), ys, front(np.zeros_like(ys), ys)))
        seam(m, "Central muzzle stitches", "Rose satin", pts.tolist(), 0.004)
        sweep(
            m,
            "Single cotton tooth",
            "white",
            [
                (0.004, 1.504, 0.424, 0.038, 0.022),
                (0.006, 1.479, 0.439, 0.044, 0.022),
                (0.007, 1.451, 0.441, 0.043, 0.020),
                (0.006, 1.438, 0.438, 0.033, 0.018),
                (0.005, 1.432, 0.432, 0.005, 0.005),
            ],
            nu=18,
            nv=16,
        )


def muzzle(m, animal):
    if animal in ("rabbit", "snake", "dragon"):
        stuffed_visor(m, animal)
    elif animal == "tiger":
        for side in (-1, 1):
            ellipsoid(
                m,
                "Cushioned muzzle",
                "cream",
                (side * 0.116, 1.623, 0.275),
                (0.195, 0.101, 0.133),
                tilt=side * 0.17,
            )
        lapel(
            m,
            "Embroidered muzzle nose",
            "black",
            [
                (-0.053, 1.706, 0.357),
                (0.053, 1.706, 0.357),
                (0.029, 1.682, 0.383),
                (0, 1.664, 0.395),
                (-0.029, 1.682, 0.383),
            ],
        )
    elif animal == "horse":
        ellipsoid(m, "Horse blaze", "white", (0, 1.714, 0.218), (0.093, 0.111, 0.091))
        ellipsoid(
            m,
            "Long white horse nose",
            "white",
            (0, 1.60, 0.337),
            (0.384, 0.157, 0.216),
            nu=32,
            nv=22,
        )
        for s in [-1, 1]:
            seam(
                m,
                "Embroidered nostrils",
                "shadow",
                [
                    (s * 0.100, 1.621, 0.543),
                    (s * 0.12, 1.627, 0.538),
                    (s * 0.138, 1.624, 0.533),
                ],
                0.0055,
            )


def rabbit_bib(m, tmp):
    # A continuous, longer-pile bib lies over the short minky of the suit.
    # Give the sewn edge a rounded section and let the nap spill over it.
    def fleece_shape(angle, radius):
        hem = 1 + radius**3 * (0.018 * np.sin(19 * angle) + 0.009 * np.cos(29 * angle))
        x = radius * np.cos(angle) * (0.30 + 0.023 * np.sin(angle)) * hem
        y = 0.601 + radius * np.sin(angle) * 0.292 * hem
        return x, y

    def nap(x, y):
        sweep = x * 148 + np.sin(y * 33 + 1.5 * np.sin(x * 20)) * 1.6
        clusters = (0.5 + 0.5 * np.sin(sweep + y * 27)) ** 3
        return clusters * (0.46 + 0.54 * np.sin(y * 52 + x * 67) ** 2)

    def fleece_dye(rgb, u, v):
        x, y = fleece_shape(2 * PI * u, v)
        fibres = np.cos(x * 2600 + 14 * np.sin(y * 39 + x * 18))
        shade = 5 * nap(x, y) + 1.8 * fibres
        return rgb + shade[:, :, None]

    cloth = tmp / "rabbit-fleece.jpg"
    dye(cloth, "f3eeeb", 183, fleece_dye, (640, 320))
    textile(m, "Ivory fleece", texture=cloth)
    angle, radius = np.meshgrid(np.linspace(0, 2 * PI, 93), np.linspace(0.002, 1, 32))
    x, y = fleece_shape(angle, radius)
    vertical = np.linspace(-1, 1, 200)
    lower = np.maximum(0, -vertical)
    heights = 0.564 + 0.449 * vertical - 0.086 * lower**2 + 0.085 * lower**3
    h = np.interp(y, heights, vertical)
    spread = 1 + 0.09 * np.exp(-(((h + 0.48) / 0.35) ** 2)) - 0.055 * np.maximum(0, h)
    torso = -0.061 + 0.318 * np.sqrt(
        np.maximum(0.01, 1 - h**2 - (x / (0.362 * spread)) ** 2)
    )
    edge = np.sqrt(np.maximum(0, 1 - radius**6))
    depth = torso - 0.002 + edge * (0.026 + 0.012 * (1 - radius) + 0.006 * nap(x, y))
    grid(m, "Fleece bodice", "Ivory fleece", np.stack((x, y, depth), -1))


def rabbit_paw(m, side):
    # Three draw stitches sink into the toe, each pulling a groove in the
    # surrounding stuffing. Use the same local surface for cloth and thread.
    def paw(x, y, z):
        indent = np.zeros_like(x)
        for toe in (-1, 0, 1):
            distance = (x - toe * (0.34 + 0.12 * y)) / 0.055
            indent += np.exp(-(distance**2) - ((y - 0.52) / 0.33) ** 4)
        px, py = x * 0.137, y * 0.146
        pz = z * (0.085 - 0.010 * indent * np.maximum(0, z))
        yaw = side * 0.38
        px, py = px * cos_tilt - py * sin_tilt, px * sin_tilt + py * cos_tilt
        px, pz = (
            px * np.cos(yaw) + pz * np.sin(yaw),
            -px * np.sin(yaw) + pz * np.cos(yaw),
        )
        return np.stack((px + side * 0.364, py + 0.199, pz + 0.298), axis=-1)

    cos_tilt, sin_tilt = np.cos(-side * 0.20), np.sin(-side * 0.20)
    lon, lat = np.meshgrid(np.linspace(-PI, PI, 45), np.linspace(0.002, PI - 0.002, 25))
    grid(
        m,
        "Padded soles",
        "earpink",
        paw(np.sin(lat) * np.sin(lon), np.cos(lat), np.sin(lat) * np.cos(lon)),
    )
    if "Dusty rose thread" not in m.materials:
        textile(m, "Dusty rose thread", "d5aeb9")
    for toe in (-1, 0, 1):
        for stitch in range(4):
            y = np.linspace(0.35 + stitch * 0.115, 0.444 + stitch * 0.115, 5)
            x = toe * (0.34 + 0.12 * y)
            z = np.sqrt(1 - x**2 - y**2) + 0.022 * np.sin(np.linspace(0, PI, len(x)))
            points = paw(x, y, z)
            thickness = 0.0024 * np.array((0.24, 1, 1, 1, 0.24))
            sweep(
                m,
                "Toe binding",
                "Dusty rose thread",
                np.column_stack((points, thickness, thickness)),
                nu=5,
                nv=4,
            )


def rabbit_ear(m, side):
    stations = [
        (0.27, 1.754, -0.073, 0.035, 0.03),
        (0.34, 1.779, -0.015, 0.101, 0.075),
        (0.426, 1.724, 0.038, 0.139, 0.083),
        (0.513, 1.587, 0.083, 0.146, 0.071),
        (0.595, 1.38, 0.131, 0.169, 0.072),
        (0.663, 1.147, 0.162, 0.157, 0.064),
        (0.704, 0.994, 0.183, 0.102, 0.048),
        (0.747, 0.906, 0.197, 0.024, 0.014),
        (0.753, 0.894, 0.194, 0.002, 0.002),
    ]
    knots = interpolate(stations, 37)
    center = knots[:, :3].copy()
    center[:, 0] *= side
    tangent = np.gradient(center, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    width = np.cross([0, 0, 1.0], tangent)
    width /= np.linalg.norm(width, axis=1, keepdims=True)
    depth = np.cross(tangent, width)
    t = np.linspace(0, 1, len(knots))[:, None]
    center[:, 1] += side * 0.025 * t.ravel() ** 1.3
    center[:, 2] += side * 0.023 * np.sin(PI * t.ravel())

    def shell(angle, portion):
        cross = np.cos(angle)
        front = np.sin(angle)
        cup = 0.031 * np.maximum(0, front) ** 2 * np.sin(PI * portion) ** 0.85
        twist = side * (0.15 + 0.56 * portion + 0.12 * np.sin(PI * portion * 2))
        crease = np.exp(-(((portion - 0.24 - 0.052 * side * cross) / 0.064) ** 2))
        u = knots[:, 3:4] * cross
        v = knots[:, 4:5] * front * (1 - 0.29 * crease) - cup
        return (
            center[:, None, :]
            + width[:, None, :] * (u * np.cos(twist) - v * np.sin(twist))[:, :, None]
            + depth[:, None, :] * (v * np.cos(twist) + u * np.sin(twist))[:, :, None]
        )

    # The white outer face rolls forward over the rose lining. Both cloth
    # panels share the perimeter so the seam can be inspected from either side.
    lining_center = PI / 2 + side * (1.35 - 0.52 * np.exp(-(((t - 0.15) / 0.14) ** 2)))
    half = 0.11 + 0.94 * np.maximum(0, np.sin(PI * t)) ** 0.52
    lo, hi = lining_center - half, lining_center + half
    interior = shell(lo + (hi - lo) * np.linspace(0, 1, 15), t)
    outer = shell(hi + (lo + 2 * PI - hi) * np.linspace(0, 1, 31), t)
    grid(m, "Curled rabbit ear", "rabbit", outer, flip=True, closed=False)
    grid(m, "Inset rose ear lining", "earpink", interior, flip=True, closed=False)
    for j in (0, -1):
        seam(m, "Rabbit ear binding", "rabbit", interior[1:-1:2, j].tolist(), 0.0033)


def dragon_fabrics(m, tmp):
    # Sewn ring markings and quilt stitching share UVs with their cloth.
    # Their edges stay in contact even where the tips round off.
    def horn(rgb, u, v):
        for row in (0.245, 0.397, 0.546, 0.684):
            dist = v - row + 0.009 * np.sin(2 * PI * u + row * 8)
            rgb -= np.exp(-((dist / 0.011) ** 4))[:, :, None] * np.array([71, 70, 65])
        return rgb

    def sole(rgb, u, v):
        stripe = np.cos(PI * v)
        for row in (-0.57, 0, 0.57):
            rgb -= np.exp(-(((stripe - row) / 0.042) ** 4))[:, :, None] * np.array(
                [10, 47, 42]
            )
        return rgb

    def fleece(rgb, u, v):
        # Break up the surface into small locks of combed red pile.
        rng = np.random.default_rng(43)
        x = np.arange(u.shape[1])[None, :]
        y = np.arange(u.shape[0])[:, None]
        bend = np.rint(2 * np.sin(6 * PI * v + np.cos(46 * PI * u))).astype(int)
        nap = rng.normal(size=u.shape)
        fibers = sum(np.roll(nap, k, axis=0) for k in range(8))
        return rgb + fibers[y, (x + bend) % u.shape[1], None] * np.array([5, 2, 2])

    for key, base, design, size in [
        ("Ivory horn", "e7e3d7", horn, (192, 288)),
        ("Quilted soles", "fff0de", sole, (192, 192)),
        ("Scarlet fleece", "c52333", fleece, (768, 192)),
    ]:
        path = tmp / (key + ".jpg")
        dye(path, base, 96, design, size)
        textile(m, key, base, path)
    textile(m, "Felt", "faf7ff")
    textile(m, "Apricot thread", "eabfa7")


def dragon_ear(m, s):
    # Single rounded horns swept outwards from the crown.
    profile = [
        (0.236, 1.642, -0.111, 0.067, 0.059),
        (0.292, 1.726, -0.117, 0.098, 0.097),
        (0.368, 1.789, -0.118, 0.100, 0.095),
        (0.451, 1.837, -0.126, 0.089, 0.087),
        (0.520, 1.865, -0.136, 0.079, 0.077),
        (0.558, 1.878, -0.141, 0.055, 0.053),
        (0.578, 1.884, -0.144, 0.0007, 0.0007),
    ]
    sweep(
        m,
        "Curved padded horns",
        "Ivory horn",
        [(s * x, y, z, w, d) for x, y, z, w, d in profile],
        nu=22,
        nv=30,
        gathers=0.021,
    )

    # Cut the ear lining from the same curved cross sections as the rim.
    # The middle dips in while the front edge rolls out toward the viewer.
    t = np.linspace(0, 1, 21)[:, None]
    radius = np.maximum(0.00001, np.sin(PI * t)) ** 0.50

    def shell(angle):
        cross, front = np.cos(angle), np.sin(angle)
        u = 0.108 * radius * cross
        v = 0.077 * radius * front - 0.086 * radius * np.maximum(0, front) ** 2.7
        x = s * (0.389 + 0.268 * t) - 0.52 * u
        y = 1.484 + 0.180 * t + s * 0.853 * u
        z = -0.012 + 0.054 * t + v + s * 0.26 * u
        return np.stack((x, y, z), axis=-1)

    half = 0.44 + 0.71 * radius
    lining = shell(PI / 2 + half * np.linspace(-1, 1, 17))
    outer = shell(3 * PI / 2 + (PI - half) * np.linspace(-1, 1, 19))
    grid(m, "Rolled dragon ears", "dragon", outer, flip=True, closed=False)
    grid(m, "Inset rose ear lining", "earpink", lining, flip=True, closed=False)


def animal_ears(m, animal):
    if animal in ("snake", "jumbo"):
        return
    for s in [-1, 1]:
        if animal == "rabbit":
            rabbit_ear(m, s)
        elif animal == "dragon":
            dragon_ear(m, s)
        else:
            ear = [
                (0.399, 1.568, -0.09, 0.052, 0.050),
                (0.462, 1.652, -0.08, 0.101, 0.082),
                (0.528, 1.702, -0.082, 0.090, 0.066),
                (0.574, 1.731, -0.075, 0.057, 0.049),
                (0.608, 1.745, -0.071, 0.008, 0.01),
            ]
            sweep(
                m,
                "Animal ears",
                "black",
                [(s * x, y, z, w, h) for x, y, z, w, h in ear],
                nu=20,
                nv=17,
            )
            inner = "cream" if animal == "tiger" else "earpink"
            ear = [
                (0.427, 1.59, -0.018, 0.023, 0.015),
                (0.475, 1.664, -0.008, 0.060, 0.031),
                (0.529, 1.698, -0.016, 0.056, 0.019),
                (0.578, 1.728, -0.033, 0.006, 0.004),
            ]
            sweep(
                m,
                "Ear linings",
                inner,
                [(s * x, y, z, w, h) for x, y, z, w, h in ear],
                nu=17,
                nv=16,
            )
            if animal == "tiger":
                ellipsoid(
                    m,
                    "Heart ear backs",
                    "cream",
                    (s * 0.483, 1.666, -0.149),
                    (0.04, 0.031, 0.012),
                    tilt=-s * 0.4,
                )
                ellipsoid(
                    m,
                    "Heart ear backs",
                    "cream",
                    (s * 0.528, 1.687, -0.134),
                    (0.036, 0.030, 0.016),
                    tilt=-s * 0.4,
                )
                lapel(
                    m,
                    "Heart ear backs",
                    "cream",
                    [
                        (s * 0.462, 1.665, -0.154),
                        (s * 0.546, 1.689, -0.135),
                        (s * 0.485, 1.62, -0.151),
                    ],
                    0.003,
                )


def fur_material(m, tmp, tone):
    name = "Pile tufts " + tone
    path = tmp / (name + ".png")
    # Pre-fill the RGB under transparent fibres with the neighbouring dye.
    # Black transparent pixels would make dark dots in the mobile mipmaps.
    dye = {"red": (189, 42, 56), "cream": (240, 234, 232), "midnight": (38, 35, 42)}
    atlas = Image.new("RGBA", (128, 128), (*dye[tone], 0))
    draw = ImageDraw.Draw(atlas)
    rng = np.random.default_rng(151)
    for x in np.linspace(18, 110, 43):
        bend = rng.uniform(-14, 14)
        start = int(rng.uniform(0, 18))
        tip = int(rng.uniform(75, 126))
        if tone == "red":
            shade = int(rng.uniform(150, 210))
            color = (shade, round(shade * 0.22), round(shade * 0.29), 232)
        elif tone == "cream":
            shade = int(rng.uniform(219, 248))
            color = (shade + 6, shade + 1, shade, 232)
        else:
            shade = int(rng.uniform(23, 54))
            color = (shade + 6, shade + 1, shade + 4, 232)
        draw.line(
            [
                (x, start),
                (x + bend * 0.19, tip * 0.36),
                (x + bend * 0.62, tip * 0.76),
                (x + bend, tip),
            ],
            fill=color,
            width=2,
        )
    atlas.save(path, optimize=True)
    m.material(
        name,
        "ffffff",
        roughness=0.98,
        texture=path,
        alpha=True,
        double=True,
        glow=(0.09, 0.004, 0.006) if tone == "red" else None,
    )
    return name


def fringe(m, name, mat, shell, count, length, seed):
    # Fixed ribbons follow the nap over the real crown/tuft surface. Their
    # irregular forked ends break the old solid spikes' silhouette at any yaw.
    rng = np.random.default_rng(seed)
    rows, columns = shell.shape[:2]
    for _ in range(count):
        i, j = rng.integers(1, rows - 1), rng.integers(1, columns - 1)
        base = shell[i, j]
        along = shell[i + 1, j] - shell[i - 1, j]
        across = shell[i, j + 1] - shell[i, j - 1]
        across /= max(1.0e-9, np.linalg.norm(across))
        along /= max(1.0e-9, np.linalg.norm(along))
        normal = np.cross(along, across)
        normal /= max(1.0e-9, np.linalg.norm(normal))
        # Orient via the local cross-section centroid, independent of sweep direction.
        if np.dot(normal, base - shell[i, :-1].mean(axis=0)) < 0:
            normal = -normal
        halfwidth = length * rng.uniform(0.25, 0.58)
        height = length * rng.uniform(0.64, 1.25)
        a = rng.uniform(-0.7, 0.7)
        side = across * math.cos(a) + along * math.sin(a)
        direction = normal * 0.85 + along * rng.uniform(-0.50, 0.32)
        root = base - normal * height * 0.22
        bands = []
        for progress, spread in [(0, 0.82), (0.56, 0.88), (1, 0.14)]:
            center = (
                root
                + direction * height * progress
                + along * (0.12 * height * progress * progress)
            )
            bands.append(
                [center - side * halfwidth * spread, center + side * halfwidth * spread]
            )
        grid(m, name, mat, np.asarray(bands), closed=False)


def details(m, animal, tmp):
    if animal == "jumbo":
        sweep(
            m,
            "Loose crown tuft",
            "hair",
            [
                (-0.301, 1.577, 0.047, 0.044, 0.022),
                (-0.454, 1.560, 0.033, 0.077, 0.044),
                (-0.556, 1.552, 0.072, 0.062, 0.036),
                (-0.672, 1.57, 0.076, 0.006, 0.004),
            ],
            nu=19,
            nv=18,
        )
    if animal == "rabbit":
        lon, lat = np.meshgrid(
            np.linspace(-PI, PI, 59), np.linspace(0.002, PI - 0.002, 32)
        )
        x = np.sin(lat) * np.sin(lon)
        y = np.cos(lat)
        z = np.sin(lat) * np.cos(lon)
        # The rounded fleece cap spreads against the back panel. Overlapping
        # waves lift small tufts along its silhouette without alpha cutouts.
        nap = (
            1
            + 0.026 * np.sin(x * 10 + 1.6 * y) * np.cos(z * 12 - y * 8)
            + 0.018 * np.cos(x * 16 + z * 10) * np.cos(y * 15)
        )
        tail = np.stack(
            (
                0.148 * x * nap,
                0.35 + 0.124 * y * nap,
                -0.381 + 0.147 * z * nap + 0.036 * y * y,
            ),
            -1,
        )
        grid(m, "Cotton tail", "Ivory fleece", tail)
    if animal == "tiger":
        stations = [
            (0, 0.389, -0.284, 0.061, 0.054),
            (0.003, 0.317, -0.365, 0.064, 0.056),
            (0.005, 0.256, -0.439, 0.060, 0.052),
            (0.007, 0.243, -0.508, 0.055, 0.054),
            (0.002, 0.283, -0.577, 0.049, 0.054),
            (0.003, 0.328, -0.604, 0.019, 0.021),
        ]
        sweep(m, "Upturned tiger tail", "tiger", stations, axis=(1, 0, 0), nu=19, nv=25)
        k = interpolate(stations, 51)
        for lo, hi in [(14, 19), (36, 50)]:
            p = k[lo : hi + 1 : 2].copy()
            p[:, 3:] += 0.004
            sweep(m, "Tail stripes", "black", p, axis=(1, 0, 0), nu=19, nv=11)
    if animal == "snake":

        def pattern(rgb, u, v):
            t = u * 2 * PI
            # Spaced sprays of embroidered blossoms along one side of the stuffed snake.
            x = np.cos(t)
            y = np.sin(t)
            z = np.cos(v * 2.7 * PI)
            return brocade(rgb, x, y, z, tail=True)

        p = tmp / "tail.jpg"
        dye(p, COLORS["snake"], 118, pattern)
        textile(m, "Tail brocade", "snake", p)
        sweep(
            m,
            "Long tapered snake tail",
            "Tail brocade",
            [
                (0, 0.276, -0.237, 0.175, 0.148),
                (-0.065, 0.19, -0.468, 0.164, 0.126),
                (-0.140, 0.15, -0.72, 0.143, 0.116),
                (-0.100, 0.115, -0.98, 0.117, 0.088),
                (0.072, 0.081, -1.2, 0.089, 0.065),
                (0.28, 0.062, -1.35, 0.06, 0.047),
                (0.36, 0.046, -1.53, 0.032, 0.029),
                (0.335, 0.030, -1.69, 0.004, 0.004),
            ],
            axis=(0, 1, 0),
            nu=26,
            nv=36,
            gathers=0.035,
            settle=True,
        )
    if animal == "dragon":
        sweep(
            m,
            "Dragon tail",
            "dragon",
            [
                (0, 0.31, -0.265, 0.1, 0.10),
                (0.001, 0.21, -0.358, 0.102, 0.08),
                (0, 0.127, -0.471, 0.093, 0.084),
                (0, 0.085, -0.621, 0.069, 0.058),
                (0, 0.068, -0.776, 0.05, 0.04),
                (0, 0.046, -0.920, 0.022, 0.020),
                (0, 0.042, -0.955, 0.001, 0.001),
            ],
            axis=(0, 1, 0),
            nu=18,
            nv=25,
        )
        for h, z, sz in [
            (1.54, -0.432, 0.113),
            (1.32, -0.495, 0.113),
            (1.10, -0.471, 0.100),
            (0.692, -0.343, 0.087),
            (0.509, -0.374, 0.096),
            (0.296, -0.401, 0.084),
            (0.181, -0.56, 0.076),
            (0.111, -0.73, 0.063),
        ]:
            sweep(
                m,
                "Ochre felt dorsal spines",
                "gold",
                [
                    (0, h + 0.038, z + 0.035, 0.042, 0.024),
                    (0, h + 0.024, z - 0.004, 0.072, 0.037),
                    (0, h + 0.002, z - sz * 0.50, 0.055, 0.035),
                    (0, h - 0.012, z - sz * 0.86, 0.025, 0.021),
                    (0, h - 0.020, z - sz, 0.001, 0.001),
                ],
                axis=(1, 0, 0),
                nu=14,
                nv=12,
            )
    if animal == "horse":
        # The reference has a continuous black brush from the brow to the nape.
        # A stuffed ridge carries short separate fibre clusters along its surface.
        dark_fur = fur_material(m, tmp, "midnight")
        crest = sweep(
            m,
            "Brushed horse mane",
            "mane",
            [
                (0, 1.756, 0.085, 0.026, 0.039),
                (0, 1.867, 0.020, 0.067, 0.122),
                (0.004, 1.94, -0.086, 0.087, 0.172),
                (-0.010, 1.889, -0.212, 0.097, 0.175),
                (0.006, 1.779, -0.337, 0.098, 0.160),
                (0.002, 1.695, -0.425, 0.086, 0.137),
                (0.003, 1.535, -0.491, 0.092, 0.115),
                (-0.006, 1.376, -0.512, 0.078, 0.101),
                (0.003, 1.212, -0.495, 0.069, 0.083),
                (0.005, 1.084, -0.449, 0.055, 0.072),
                (0, 1.029, -0.407, 0.009, 0.011),
            ],
            axis=(1, 0, 0),
            nu=33,
            nv=51,
            gathers=0.10,
        )
        fringe(m, "Horse mane longer pile", dark_fur, crest, 800, 0.078, 92)
        tail = sweep(
            m,
            "Horse tail",
            "mane",
            [
                (0, 0.572, -0.274, 0.051, 0.068),
                (0.012, 0.449, -0.361, 0.087, 0.091),
                (0.005, 0.327, -0.435, 0.095, 0.101),
                (-0.018, 0.222, -0.49, 0.136, 0.129),
                (-0.033, 0.153, -0.518, 0.139, 0.123),
                (-0.045, 0.102, -0.529, 0.063, 0.081),
                (-0.057, 0.09, -0.562, 0.004, 0.005),
            ],
            axis=(1, 0, 0),
            nu=22,
            nv=21,
            gathers=0.089,
        )
        fringe(m, "Brush tail longer pile", dark_fur, tail, 260, 0.049, 93)


def build(animal):
    m = PlushModel()
    m.pattern = animal
    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp)
        tones = {
            **COLORS,
            "skin": "fbdece",
            "earpink": "efd3dc",
            "mane": "24232a",
            "horn": "d9d7c2",
            "hornshadow": "a7a796",
            "hairseam": "50b8c1",
            "iris thread": "663d40",
            "palesun": "f8e8b2",
        }
        for i, (key, value) in enumerate(tones.items()):
            p = tmp / (key + ".jpg")
            dye(p, value, 81 + i, size=(256, 192))
            textile(m, key, value, p)
        if animal == "dragon":
            dragon_fabrics(m, tmp)
        head(m, animal, tmp)
        hair(m, animal)
        body(m, animal, tmp)
        ribbon(m, animal, tmp)
        muzzle(m, animal)
        animal_ears(m, animal)
        details(m, animal, tmp)
        # The exporter embeds referenced textures. Drop unused paint pots first.
        used = {mat for group in m.groups.values() for mat in group}
        m.materials = {k: v for k, v in m.materials.items() if k in used}
        folder = ROOT / "work/model-bases" if animal == "jumbo" else OUT
        folder.mkdir(exist_ok=True, parents=True)
        target = folder / (IDS[animal] + ".glb")
        m.write(
            target,
            title="Miku Fuwapuchi / " + animal,
            credit="Fan-made textile study by Mirena / SEKAI ZERO. Product by SEGA. Design by Sanpachi, Hatsune Miku © Crypton Future Media.",
            metres_per_unit=0.22 if animal != "jumbo" else 0.35,
        )
        print(target.name, target.stat().st_size, flush=True)


if __name__ == "__main__":
    import sys

    for kind in sys.argv[1:] or IDS:
        build(kind)
