"""Sculpt SEGA's six seated Miku plushes from the gallery references in content/fufu.ts.

Run with the model environment's NumPy, Pillow and Shapely. The images embedded
in these GLBs are original thread, seam and fabric patterns, drawn at build time.
"""

import math
import tempfile
from pathlib import Path

import numpy as np
from gltf_mesh import Model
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
    "hair": "48bec3",
    "hairshade": "279aa5",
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


def grid(model, node, material, points, *, flip=False):
    """Indexed parametric patch with a joined lighting normal across its UV seam."""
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
    joint = normals[:, 0] + normals[:, -1]
    normals[:, 0] = normals[:, -1] = joint
    normals = normals.reshape(-1, 3)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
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
    luminance = nap * 3.7 + 0.55 * np.sin(
        u * 2 * PI * 183 + 0.75 * np.sin(2 * PI * v * 41)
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
        oval(s * 0.326, 1.128, 0.095, 0.053, (248, 164, 170))
    d = old
    img.paste(blush.filter(ImageFilter.GaussianBlur(size * 0.004)))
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
            x = side * 0.230
            oval(x, 1.239, 0.034, 0.081, (88, 48, 48), lean=side * 0.004)
            for k in range(6):
                y = 1.189 + k * 0.020
                stitch([(x - 0.021, y), (x + 0.018, y + 0.010)], (111, 61, 60), 1)
        for k in [-1, 0, 1]:
            x = side * 0.332 + k * 0.024
            stitch([(x - 0.006, 1.124), (x + 0.009, 1.138)], (237, 143, 148), 2)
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


def head(m, animal, tmp):
    face = tmp / "face.jpg"
    face_art(face, animal)
    textile(m, "Skin embroidery", "white", face)
    ellipsoid(
        m,
        "Portrait_face",
        "Skin embroidery",
        (0, 1.24, 0.018),
        (0.514, 0.465, 0.404),
        nu=52,
        nv=36,
    )
    u, v = np.meshgrid(np.linspace(0, 1, 65), np.linspace(0, 1, 31))
    if animal == "jumbo":
        # The uncostumed plush has a wig cap which stops behind the jaw.
        a = 2 * PI * u
        rim = 1.47 - 0.73 * np.sin(a)
        polar = rim + (PI - 0.002 - rim) * v
        x, y, z = np.sin(polar) * np.cos(a), np.sin(polar) * np.sin(a), np.cos(polar)
    else:
        x, y, z = hood_direction(u, v)
    tone = "hair" if animal == "jumbo" else animal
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
    grid(m, "Hood shell" if animal != "jumbo" else "Hair cap", mat, xyz)
    rim = xyz[0]
    # Turn the opening back into the face fabric. The fold has thickness even
    # under the chin where the two ellipsoids have quite different curvatures.
    inset = rim.copy()
    inset[:, 0] *= 0.90
    inset[:, 1] = 1.24 + (inset[:, 1] - 1.24) * 0.88
    inset[:, 2] = (
        0.018
        + 0.404
        * np.sqrt(
            np.maximum(
                0.014,
                1 - (inset[:, 0] / 0.514) ** 2 - ((inset[:, 1] - 1.24) / 0.465) ** 2,
            )
        )
        - 0.012
    )
    if animal == "jumbo":
        inset = rim + [0, 0, -0.016]
        inset[:, 0] *= 0.984
        inset[:, 1] = 1.24 + (inset[:, 1] - 1.24) * 0.987
    fold = np.stack(
        [
            rim,
            rim * 0.75 + inset * 0.25 + [0, 0, 0.006],
            rim * 0.20 + inset * 0.80,
            inset,
        ]
    )
    grid(m, "Hood turned opening", tone, fold, flip=True)
    if animal != "tiger":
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
    face = 0.018 + 0.405 * np.sqrt(
        np.maximum(0, 1 - (x / 0.525) ** 2 - ((y - 1.24) / 0.485) ** 2)
    )
    z = face + 0.019 + np.maximum(0.001, knots[:, 3:4]) * np.sin(angle)
    xyz = np.stack((x, y, z), -1)
    grid(m, name, "hair", xyz, flip=True)


def hair(m, animal):
    main = animal == "jumbo"
    for s in [-1, 1]:
        spread = 1 if not main else 0.80
        # Flat-bottomed, stuffed, flared tail panels, with a few gathered folds.
        pts = [
            (0.45, 1.56, -0.09, 0.035, 0.038),
            (0.53, 1.54, -0.105, 0.124, 0.108),
            (0.58, 1.38, -0.10, 0.132, 0.128),
            (0.644, 1.10, -0.074, 0.143, 0.14),
            (0.735, 0.82, -0.05, 0.176, 0.161),
            (0.84, 0.57, -0.025, 0.197, 0.173),
            (0.955, 0.33, 0.04, 0.208, 0.205),
            (1.101, 0.194, 0.121, 0.169, 0.203),
            (1.253, 0.119, 0.177, 0.102, 0.145),
            (1.397, 0.057, 0.201, 0.012, 0.019),
        ]
        tuft = sweep(
            m,
            "Twin-tail sewn panels",
            "hair",
            [(s * x * spread, y, z, w, h) for x, y, z, w, h in pts],
            nu=30,
            nv=41,
            gathers=0.107,
            settle=True,
        )
        column = 2 if s == 1 else 13
        stitches = tuft[4:-2:2, column]
        seam(m, "Twin-tail side seams", "hairseam", stitches.tolist(), 0.0032)
        # Side locks frame the small face. Left and right fall at different angles.
        hair_leaf(
            m,
            "Temple locks",
            [
                (s * 0.333, 1.64, 0.089, 0.019),
                (s * 0.421, 1.52, 0.085, 0.036),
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
        hair_leaf(
            m,
            "Crown left part",
            [
                (-0.086, 1.698, 0.045, 0.016),
                (-0.18, 1.621, 0.152, 0.040),
                (-0.295, 1.48, 0.095, 0.042),
                (-0.356, 1.29, 0.060, 0.032),
                (-0.405, 1.065, 0.01, 0.003),
            ],
        )
        hair_leaf(
            m,
            "Crown right part",
            [
                (0.068, 1.70, 0.07, 0.018),
                (0.177, 1.615, 0.15, 0.044),
                (0.28, 1.51, 0.128, 0.044),
                (0.364, 1.375, 0.092, 0.040),
                (0.437, 1.184, 0.007, 0.003),
            ],
        )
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
    ellipsoid(
        m, "Seated body", torso, (0, 0.564, -0.061), (0.362, 0.449, 0.318), nu=32, nv=23
    )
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
        ellipsoid(m, "Belly panel", color, (0, 0.555, 0.140), (0.196, 0.321, 0.138))
        if animal in ("dragon", "snake"):
            for h in [0.36, 0.48, 0.60, 0.72]:
                width = 0.169 * np.sqrt(max(0.04, 1 - ((h - 0.555) / 0.318) ** 2))
                xs = np.linspace(-width, width, 11)
                pts = [
                    (
                        x,
                        h - 0.016 * (1 - (x / width) ** 2),
                        0.142
                        + 0.139
                        * np.sqrt(
                            max(
                                0.025, 1 - (x / 0.198) ** 2 - ((h - 0.555) / 0.321) ** 2
                            )
                        ),
                    )
                    for x in xs
                ]
                seam(m, "Quilted belly", color, pts, 0.0045)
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
        arm = "Skin embroidery" if jumbo else animal
        if jumbo:
            arm = "skin"
        shoulder = [
            (s * 0.19, 0.86, -0.01, 0.074, 0.088),
            (s * 0.269, 0.795, 0.01, 0.108, 0.109),
            (s * 0.347, 0.672, 0.052, 0.107, 0.110),
            (s * 0.43, 0.525, 0.116, 0.101, 0.099),
            (s * 0.493, 0.44, 0.158, 0.081, 0.07),
            (s * 0.516, 0.408, 0.169, 0.013, 0.013),
        ]
        sweep(m, "Sleeves", arm, shoulder, nu=22, nv=22)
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
        ellipsoid(
            m,
            "Bent sitting legs",
            foot,
            (s * 0.252, 0.205, 0.083),
            (0.195, 0.182, 0.25),
            yaw=s * 0.35,
        )
        ellipsoid(
            m,
            "Upright feet",
            foot,
            (s * 0.35, 0.20, 0.218),
            (0.157, 0.171, 0.151),
            tilt=s * -0.24,
            yaw=s * 0.26,
        )
        sole = {
            "jumbo": "hair",
            "tiger": "cream",
            "rabbit": "earpink",
            "snake": "palesun",
            "horse": "sole",
            "dragon": "cream",
        }[animal]
        ellipsoid(
            m,
            "Padded soles",
            sole,
            (s * 0.364, 0.199, 0.298),
            (0.137, 0.146, 0.085),
            tilt=s * -0.20,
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
            for k in [-1, 0, 1]:
                x = s * 0.36 + k * 0.067
                sweep(
                    m,
                    "Felt claws",
                    "cream",
                    [
                        (x, 0.255, 0.325, 0.032, 0.026),
                        (x, 0.236, 0.356, 0.032, 0.029),
                        (x + s * 0.008, 0.199, 0.403, 0.004, 0.004),
                    ],
                    nu=13,
                    nv=10,
                )
        elif animal == "horse":
            for x, y, z, scale in [
                (s * 0.39, 0.21, 0.368, 1),
                (s * 0.492, 0.443, 0.203, 0.60),
            ]:
                pts = [
                    (
                        x + scale * 0.079 * np.cos(t),
                        y + scale * 0.09 * np.sin(t),
                        z + scale * 0.013 * np.sin(t),
                    )
                    for t in np.linspace(0.82 * PI, 2.18 * PI, 17)
                ]
                seam(m, "Satin horseshoe soles", "white", pts, 0.020 * scale)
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


def ribbon(m, animal):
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
        ellipsoid(m, "Ribbon knot", "red", (0, y, -0.296), (0.046, 0.047, 0.036))
    elif animal in ("horse", "dragon", "snake"):
        if animal == "dragon":
            ellipsoid(
                m,
                "Scarf collar",
                "red",
                (0, 0.822, 0.005),
                (0.423, 0.132, 0.313),
                nu=36,
                nv=16,
            )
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
            ellipsoid(
                m, "Collar pompom", "cream", (0, 0.801, 0.306), (0.073, 0.075, 0.063)
            )


def muzzle(m, animal):
    if animal == "jumbo":
        return
    if animal in ("rabbit", "snake", "tiger"):
        for s in [-1, 1]:
            color = "white" if animal != "tiger" else "cream"
            ellipsoid(
                m,
                "Cushioned muzzle",
                color,
                (s * 0.097, 1.626, 0.259),
                (0.163, 0.106, 0.109),
                tilt=s * 0.18,
            )
        if animal == "rabbit":
            ellipsoid(
                m, "Embroidered nose", "pink", (0, 1.67, 0.369), (0.043, 0.017, 0.008)
            )
            seam(
                m,
                "Muzzle stitching",
                "pink",
                [(0, 1.66, 0.372), (0, 1.638, 0.372), (0, 1.60, 0.369)],
                0.006,
            )
            ellipsoid(
                m, "Cotton tooth", "white", (0, 1.544, 0.349), (0.032, 0.040, 0.015)
            )
        elif animal == "tiger":
            lapel(
                m,
                "Embroidered muzzle nose",
                "black",
                [
                    (-0.046, 1.708, 0.344),
                    (0.046, 1.708, 0.344),
                    (0.028, 1.681, 0.365),
                    (0, 1.662, 0.375),
                    (-0.030, 1.681, 0.365),
                ],
            )
        else:
            for s in [-1, 1]:
                seam(
                    m,
                    "Hood nostrils",
                    "shadow",
                    [
                        (s * 0.05, 1.653, 0.368),
                        (s * 0.072, 1.662, 0.37),
                        (s * 0.092, 1.665, 0.370),
                    ],
                    0.005,
                )
                sweep(
                    m,
                    "Folded little fangs",
                    "cream",
                    [
                        (s * 0.231, 1.569, 0.308, 0.020, 0.014),
                        (s * 0.229, 1.535, 0.303, 0.015, 0.012),
                        (s * 0.222, 1.505, 0.303, 0.001, 0.002),
                    ],
                    nu=12,
                    nv=10,
                )
    elif animal == "horse":
        ellipsoid(m, "Horse blaze", "white", (0, 1.714, 0.218), (0.093, 0.111, 0.091))
        ellipsoid(
            m,
            "Long white horse nose",
            "white",
            (0, 1.597, 0.283),
            (0.299, 0.156, 0.170),
            nu=32,
            nv=22,
        )
        for s in [-1, 1]:
            seam(
                m,
                "Embroidered nostrils",
                "shadow",
                [
                    (s * 0.090, 1.621, 0.431),
                    (s * 0.11, 1.627, 0.435),
                    (s * 0.131, 1.624, 0.43),
                ],
                0.0055,
            )
    elif animal == "dragon":
        for s in [-1, 1]:
            ellipsoid(
                m,
                "Dragon snout",
                "dragon",
                (s * 0.106, 1.590, 0.285),
                (0.177, 0.105, 0.127),
                tilt=s * 0.13,
            )
            seam(
                m,
                "Dragon nostrils",
                "shadow",
                [
                    (s * 0.067, 1.628, 0.395),
                    (s * 0.084, 1.64, 0.397),
                    (s * 0.105, 1.64, 0.394),
                ],
                0.006,
            )
            sweep(
                m,
                "Dragon milk teeth",
                "cream",
                [
                    (s * 0.237, 1.551, 0.345, 0.020, 0.019),
                    (s * 0.237, 1.527, 0.342, 0.018, 0.017),
                    (s * 0.23, 1.50, 0.344, 0.002, 0.002),
                ],
                nu=12,
                nv=10,
            )


def animal_ears(m, animal):
    if animal in ("snake", "jumbo"):
        return
    for s in [-1, 1]:
        if animal == "rabbit":
            ear = [
                (0.27, 1.757, -0.05, 0.022, 0.027),
                (0.347, 1.781, -0.02, 0.091, 0.087),
                (0.435, 1.731, 0.027, 0.125, 0.096),
                (0.508, 1.599, 0.090, 0.124, 0.090),
                (0.579, 1.401, 0.123, 0.125, 0.085),
                (0.669, 1.219, 0.15, 0.129, 0.079),
                (0.696, 1.128, 0.15, 0.07, 0.06),
                (0.693, 1.105, 0.15, 0.008, 0.005),
            ]
            sweep(
                m,
                "Floppy rabbit ears",
                "rabbit",
                [(s * x, y, z, w, h) for x, y, z, w, h in ear],
                nu=22,
                nv=28,
            )
            inner = [
                (0.30, 1.755, 0.024, 0.013, 0.007),
                (0.36, 1.765, 0.064, 0.053, 0.018),
                (0.443, 1.69, 0.112, 0.070, 0.020),
                (0.521, 1.521, 0.173, 0.066, 0.018),
                (0.597, 1.367, 0.201, 0.058, 0.014),
                (0.654, 1.219, 0.215, 0.022, 0.011),
                (0.669, 1.199, 0.212, 0.002, 0.002),
            ]
            sweep(
                m,
                "Rose ear lining",
                "earpink",
                [(s * x, y, z, w, h) for x, y, z, w, h in inner],
                nu=18,
                nv=24,
            )
        else:
            shape = "black" if animal in ("tiger", "horse") else "dragon"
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
                shape,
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
            if animal == "dragon":
                # Two stuffed horn branches, with thin transverse bands following each taper.
                for j, pts in enumerate(
                    [
                        [
                            (0.279, 1.698, -0.13, 0.074, 0.071),
                            (0.335, 1.775, -0.154, 0.077, 0.075),
                            (0.409, 1.835, -0.191, 0.066, 0.062),
                            (0.49, 1.868, -0.23, 0.043, 0.049),
                            (0.53, 1.88, -0.246, 0.01, 0.018),
                        ],
                        [
                            (0.383, 1.793, -0.176, 0.058, 0.051),
                            (0.432, 1.805, -0.189, 0.064, 0.058),
                            (0.491, 1.813, -0.182, 0.047, 0.044),
                            (0.52, 1.824, -0.163, 0.013, 0.016),
                        ],
                    ]
                ):
                    knots = [(s * x, y, z, w, h) for x, y, z, w, h in pts]
                    x, y, z = knots[-1][:3]
                    cap = [*knots, (x + s * 0.010, y + 0.004, z, 0.001, 0.001)]
                    sweep(m, "Branched plush horns", "horn", cap, nu=19, nv=20)
                    k = interpolate(knots, 31)
                    for i in [10, 18, 25] if j == 0 else [19]:
                        sec = k[i : i + 2].copy()
                        sec[:, 3:] += 0.0024
                        sweep(m, "Horn seam rings", "hornshadow", sec, nu=19, nv=2)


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
        ellipsoid(m, "Cotton tail", "white", (0, 0.34, -0.365), (0.145, 0.142, 0.149))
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
                (0, 0.19, -0.456, 0.164, 0.126),
                (0.012, 0.141, -0.745, 0.143, 0.116),
                (0.044, 0.105, -1.043, 0.117, 0.088),
                (0.056, 0.078, -1.337, 0.089, 0.065),
                (0.043, 0.055, -1.644, 0.06, 0.047),
                (0.015, 0.036, -1.902, 0.032, 0.029),
                (0.006, 0.019, -2.039, 0.004, 0.004),
            ],
            axis=(0, 1, 0),
            nu=26,
            nv=36,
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
                (0, 0.068, -0.776, 0.035, 0.03),
                (0, 0.06, -0.984, 0.003, 0.004),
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
                    (0, h + 0.05, z + 0.013, 0.049, 0.075),
                    (0, h + 0.01, z - 0.037, 0.042, 0.074),
                    (0, h - 0.040, z - sz, 0.006, 0.008),
                ],
                axis=(1, 0, 0),
                nu=13,
                nv=11,
            )
    if animal == "horse":
        # A strip of overlapping short felt tufts follows the crown all the way down the back.
        centers = [
            (1.79, -0.009),
            (1.826, -0.15),
            (1.744, -0.31),
            (1.623, -0.422),
            (1.458, -0.494),
            (1.296, -0.526),
            (1.134, -0.514),
            (0.999, -0.433),
        ]
        for i, (h, z) in enumerate(centers):
            sweep(
                m,
                "Layered mane",
                "mane",
                [
                    (0, h - 0.065, z + 0.034, 0.057, 0.06),
                    (0, h + 0.009, z - 0.006, 0.092, 0.091),
                    (0.006, h + 0.081, z - 0.048, 0.094, 0.083),
                    (0.006, h + 0.137, z - 0.081, 0.064, 0.067),
                    (-0.012, h + 0.193, z - 0.089, 0.007, 0.010),
                ],
                axis=(1, 0, 0),
                nu=20,
                nv=18,
                gathers=0.074,
            )
        sweep(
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


def build(animal):
    m = Model()
    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp)
        tones = {
            **COLORS,
            "skin": "fbdece",
            "earpink": "ecc5d2",
            "mane": "24232a",
            "horn": "d9d7c2",
            "hornshadow": "a7a796",
            "hairseam": "3baeb3",
            "palesun": "f8e8b2",
        }
        for i, (key, value) in enumerate(tones.items()):
            p = tmp / (key + ".jpg")
            dye(p, value, 81 + i, size=(256, 192))
            textile(m, key, value, p)
        head(m, animal, tmp)
        hair(m, animal)
        body(m, animal, tmp)
        ribbon(m, animal)
        muzzle(m, animal)
        animal_ears(m, animal)
        details(m, animal, tmp)
        # The exporter embeds referenced textures. Drop unused paint pots first.
        used = {mat for group in m.groups.values() for mat in group}
        m.materials = {k: v for k, v in m.materials.items() if k in used}
        OUT.mkdir(exist_ok=True, parents=True)
        target = OUT / (IDS[animal] + ".glb")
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
