"""Painted figure faces with a sculpted profile, eye glaze and swept lashes."""

from math import pi

import numpy as np
from build_figures_shapes import mix, smooth
from PIL import Image, ImageDraw

# Half-width of each eye, upper arch, lower bow, outer lift and iris radius.
# Coordinates are in the front UV chart shared by the sculpt and the enamel.
# A low, almost horizontal lid matters as much as the color of Frieren's eyes.
EYES = {
    1: (0.117, 0.067, 0.050, 0.013, 0.084),
    2: (0.115, 0.052, 0.042, 0.016, 0.078),
    4: (0.115, 0.058, 0.046, 0.037, 0.074),
    5: (0.111, 0.064, 0.054, -0.004, 0.082),
    6: (0.121, 0.065, 0.061, -0.017, 0.094),
    7: (0.108, 0.069, 0.059, 0.014, 0.078),
    8: (0.116, 0.062, 0.054, 0.015, 0.083),
    9: (0.119, 0.063, 0.058, 0.022, 0.089),
    10: (0.114, 0.048, 0.042, 0.022, 0.078),
    11: (0.115, 0.054, 0.047, 0.025, 0.076),
    12: (0.119, 0.047, 0.043, 0.035, 0.075),
    13: (0.115, 0.053, 0.052, 0.012, 0.08),
    14: (0.109, 0.048, 0.039, -0.003, 0.063),
    15: (0.123, 0.071, 0.057, 0.019, 0.086),
    16: (0.114, 0.054, 0.045, 0.012, 0.080),
    17: (0.118, 0.068, 0.057, 0.005, 0.087),
}

# The color at the base of the iris reflects the costume as well as the sky.
# Offsets describe the line of sight independently of the lid angle.
PORTRAITS = {
    1: ("72fff0", -0.009, 0.002, "delight"),
    2: ("aef4cf", -0.012, -0.004, "serene"),
    4: ("ffda7c", -0.012, -0.002, "smile"),
    5: ("ffd98c", 0.000, -0.003, "quiet"),
    6: ("ffbb96", -0.013, 0.004, "parted"),
    7: ("99d5eb", 0.009, 0.002, "cheer"),
    8: ("a9caff", -0.009, 0.004, "delight"),
    9: ("ffac6f", 0.006, -0.004, "grin"),
    10: ("95f3c1", -0.014, -0.003, "serene"),
    11: ("ffb267", -0.012, -0.005, "smile"),
    12: ("ffe987", 0.010, -0.005, "quiet"),
    13: ("98c3ff", 0.007, -0.004, "quiet"),
    14: ("ffdc72", 0.001, 0.002, "calm"),
    15: ("78ffed", 0.008, -0.004, "laugh"),
    16: ("c1efb3", 0.006, 0.003, "serene"),
    17: ("ffc7df", 0.002, -0.002, "delight"),
}

SKIN = "ffe2d2"
Y = 2.72
UV_WIDTH, UV_HEIGHT = 0.62, 0.754


def eye_contours(number, side):
    """Go from tear duct to outer corner. Preserve the low shelf of the lower lid."""
    radius, arch, bow, lift, _ = EYES[number]
    t = np.linspace(0.001, 0.999, 49)
    x = 0.193 + radius * (2 * t - 1)
    axis = 0.523 + (0.5 - t) * lift
    bulge = np.sin(t * pi)
    if number == 7 and side == 1:
        # One confident curved stroke, its outer tip turned up.
        wink = 0.538 - 0.037 * bulge**0.86 - t * 0.006
        return 0.5 + side * x, wink, wink
    rounded = number in (1, 5, 6, 7, 8, 15, 17)
    peak = 0.55 if rounded else 0.70
    if number in (2, 10, 14, 16):
        peak = 0.46
    upper = axis - arch * (0.88 + 0.24 * t) * bulge**peak
    lower = axis + bow * (1.10 - 0.20 * t) * bulge**0.64
    return 0.5 + side * x, upper, lower


def rgb(code):
    return np.frombuffer(bytes.fromhex(code), dtype=np.uint8).astype(np.float32)


def lashes(number):
    if number == 14:
        return [(27, 0.014), (34, 0.020), (40, 0.018), (46, 0.011)]
    if number == 7:
        return [(31, 0.013), (40, 0.019), (46, 0.015)]
    if number == 16:
        return [(24, 0.011), (32, 0.014), (39, 0.020), (45, 0.023)]
    if number in (2, 5, 10):
        return [(41, 0.014), (46, 0.019)]
    if number in (4, 11, 12, 13):
        return [(38, 0.016), (44, 0.022)]
    return [(35, 0.020), (41, 0.027), (46, 0.024)]


def iris_enamel(number, iris, x, y):
    """Paint a colored limbus, radial pigment, pupil and two reflected light sources."""
    base = rgb(iris)
    top = base * 0.22 + [16, 11, 36]
    reflection = rgb(PORTRAITS[number][0])
    r = np.hypot(x, y)
    theta = np.arctan2(y, x)
    tone = np.clip((y + 0.67) * 0.80, 0, 1)[..., None]
    paint = top + tone * (base * 1.15 - top)
    crescent = np.exp(-(((r - 0.72) / 0.21) ** 2)) * np.clip(y * 1.60 + 0.27, 0, 1)
    paint = paint + (reflection - paint) * crescent[..., None]
    # Layer two fine radial strokes under an irregular, darker inner ring.
    # Keep the highlights broad enough to survive mipmapping in the viewer.
    phase = theta + 0.016 * np.sin(13 * theta + r * 2)
    fiber = 0.54 * np.sin(65 * phase + 3 * r) + 0.46 * np.sin(97 * phase - 4 * r)
    paint += (fiber * (0.33 + crescent) * 10)[..., None]
    if number in (7, 14):
        upper = rgb("342345" if number == 7 else "123247")
        middle = rgb("64609c" if number == 7 else "087e8a")
        lower = rgb("7fc9e4" if number == 7 else "ffe283")
        ramp = np.clip((y + 0.47) * 1.8, 0, 1)[..., None]
        paint = upper + (middle - upper) * ramp
        amber = np.clip((y - 0.11) * 1.75, 0, 1)[..., None]
        paint += (lower - paint) * amber
        paint = paint + (fiber * 8 * np.clip(1 - r, 0, 1))[..., None]
        top = upper * 0.64
    ring = np.clip((r - 0.85) / 0.14, 0, 1)
    paint += (top - paint) * (0.83 * ring[..., None])
    pupil_width = {4: 0.26, 6: 0.49, 7: 0.385, 14: 0.288}.get(number, 0.395)
    pupil_height = {7: 0.344, 14: 0.254}.get(number, 0.55)
    pupil = np.hypot(x / pupil_width, (y + 0.065) / pupil_height)
    paint += (top * 0.77 - paint) * np.clip((1 - pupil) * 24, 0, 1)[..., None]
    # The lower pupil picks up a thin, translucent arc of bounce light.
    rim = np.exp(-(((pupil - 0.90) / 0.082) ** 2)) * np.clip(y * 2.4, 0, 1)
    paint += rim[..., None] * reflection * 0.38
    inner = np.exp(-((x / 0.74) ** 2) - (((y - 0.36) / 0.48) ** 2))
    paint += inner[..., None] * reflection * 0.13
    # Uneven translucent foils follow the limbal arc under the clear coat.
    # Keep the narrow glints inside the iris so downsampling preserves the lid.
    strokes = np.maximum(0, np.cos(17 * theta + 0.48 * np.sin(5 * theta))) ** 5
    foil = np.exp(-(((r - 0.70) / 0.14) ** 2)) * np.clip(y + 0.18, 0, 1)
    paint += foil[..., None] * (0.12 + 0.38 * strokes[..., None]) * reflection
    if number in (16, 17):
        tone = rgb("65c3bb" if number == 16 else "f577ab")
        paint += (tone - paint) * (0.29 * np.clip((r - 0.36) * 4, 0, 1))[..., None]
    if number == 17:
        # The little five-lobed flower in the Hanami eye is turned towards the light.
        a = np.arctan2(y - 0.30, x + 0.14)
        petal = np.hypot(x + 0.14, y - 0.30) - (0.245 + 0.053 * np.cos(5 * a))
        paint += (rgb("ffe6f5") - paint) * (0.88 * np.clip(-petal * 45, 0, 1))[
            ..., None
        ]
    shade = np.clip(0.13 - y, 0, 1)[..., None]
    sclera = [255, 249, 247] - shade * [41, 50, 34]
    return np.where((r < 1)[..., None], paint, sclera)


def paint(path, iris, hair, number):
    size = 2048
    v, u = np.ogrid[0:size, 0:size]
    yy, xx = v.astype(np.float32) / (size - 1), u.astype(np.float32) / (size - 1)
    base = np.empty((size, size, 3), np.float32)
    base[:] = rgb(SKIN)

    def blush(cx, cy, rx, ry, color, strength):
        weight = np.exp(-(((xx - cx) / rx) ** 2) - ((yy - cy) / ry) ** 2)
        base[:] += (rgb(color) - base) * (strength * weight[..., None])

    blush(0.5, 0.51, 0.43, 0.34, "fff3e9", 0.49)
    cheek_tint = 0.15 if number in (2, 4, 10, 11, 12, 13, 14, 16) else 0.28
    for side in (-1, 1):
        blush(0.5 + side * 0.277, 0.607, 0.116, 0.045, "f48191", cheek_tint)
        blush(0.5 + side * 0.228, 0.476, 0.11, 0.054, "e69284", 0.22)
        blush(0.5 + side * 0.187, 0.441, 0.118, 0.031, "c97a79", 0.19)
        blush(0.5 + side * 0.192, 0.566, 0.105, 0.024, "c86060", 0.11)
        blush(0.5 + side * 0.342, 0.55, 0.107, 0.167, "ea998f", 0.14)
    blush(0.5, 0.633, 0.032, 0.017, "ed9a8b", 0.19)
    blush(0.5, 0.713, 0.070, 0.043, "ed9892", 0.17)
    im = Image.fromarray(np.rint(base).astype(np.uint8))
    base = None  # Release the float workspace before compositing the eye decals.
    draw = ImageDraw.Draw(im)

    def pts(points):
        return [(round(u * size), round(v * size)) for u, v in points]

    def ellipse(center, rx, ry, color):
        x, y = center
        draw.ellipse(pts([(x - rx, y - ry), (x + rx, y + ry)]), fill=color)

    def pen(curve, color, thickness):
        draw.line(
            pts(smooth(curve, 7)),
            fill=color,
            width=round(size * thickness),
            joint="curve",
        )

    _, look, shift, expression = PORTRAITS[number]
    _, rise, fall, lift, iris_width = EYES[number]
    for side in (-1, 1):
        u, upper, lower = eye_contours(number, side)
        t = np.linspace(0, 1, len(u))
        wink = number == 7 and side == 1
        top = np.column_stack((u, upper))
        bottom = np.column_stack((u, lower))
        if not wink:
            cx = 0.5 + side * 0.184 + look
            cy = 0.520 + shift - (rise - fall) * 0.5
            iris_height = {7: 0.071, 14: 0.050}.get(
                number, 0.073 + 0.27 * (rise - 0.052)
            )
            # Calculate the optical detail only inside the local eye rectangle.
            x0, x1 = int(u.min() * size) - 2, int(u.max() * size) + 3
            y0, y1 = int(upper.min() * size) - 2, int(lower.max() * size) + 3
            pix = iris_enamel(
                number,
                iris,
                (xx[:, x0:x1] - cx) / iris_width,
                (yy[y0:y1] - cy) / iris_height,
            )
            eye = Image.fromarray(np.rint(np.clip(pix, 0, 255)).astype(np.uint8))
            aperture = Image.new("L", eye.size)
            mask = [(x - x0, y - y0) for x, y in pts(np.vstack((top, bottom[::-1])))]
            ImageDraw.Draw(aperture).polygon(mask, fill=255)
            im.paste(eye, (x0, y0), aperture)
            if number == 9:
                # Plum blossoms in Hu Tao's pupils.
                for a in np.arange(5) * 2 * pi / 5:
                    ellipse(
                        (cx + 0.012 * np.sin(a), cy - 0.012 * np.cos(a)),
                        0.0078,
                        0.007,
                        "#fff1bc",
                    )
                ellipse((cx, cy), 0.006, 0.005, "#fff9dd")
            glint = {7: 0.75, 14: 0.4, 10: 0.74, 16: 0.86, 17: 1.09}.get(number, 0.85)
            ellipse(
                (cx - 0.033, cy - rise * 0.47), 0.017 * glint, 0.013 * glint, "#fffeff"
            )
            ellipse((cx - 0.052, cy - rise * 0.14), 0.0045, 0.0038, "#fff8fb")
            ellipse((cx + 0.038, cy + fall * 0.51), 0.008, 0.006, "#fff7db")
            ellipse((cx + 0.021, cy + fall * 0.72), 0.0045, 0.003, "#fff9ed")
            if number in (1, 15, 17):
                # An off-centre four-point sparkle stays clear of the pupil.
                origin = [cx + 0.047, cy - 0.006]
                star = np.array(
                    [
                        [0, -15],
                        [3, -3],
                        [13, 0],
                        [3, 3],
                        [0, 15],
                        [-3, 3],
                        [-13, 0],
                        [-3, -3],
                    ]
                )
                draw.polygon(pts(origin + star * 0.001), fill="#fff7f2")
            edge = np.column_stack((u, lower + (0.0015 + 0.0036 * t)))
            draw.polygon(pts(np.vstack((bottom[5:], edge[5:][::-1]))), fill="#a76566")
            pen(bottom[-13:], "#6c4153", 0.0024)
            if number in (7, 14, 16, 17):
                for i in (28, 34, 39, 43):
                    u0, v0 = bottom[i]
                    pen([(u0, v0), (u0 + side * 0.006, v0 + 0.007)], "#874b46", 0.0021)
        weight = 0.001 + 0.012 * np.sin(pi * t) ** 0.64 + 0.007 * t**2
        lash_color = "#" + mix("201322", hair, 0.07)
        if number in (7, 14):
            weight *= 1.32 if number == 7 else 1.15
        inside = np.column_stack((u, upper + weight * 0.22))
        outside = np.column_stack((u, upper - weight))
        wing = (u[-1] + side * (0.053 if number == 14 else 0.031), upper[-1] - 0.025)
        draw.polygon(pts(np.vstack((inside, wing, outside[::-1]))), fill=lash_color)
        for i, length in lashes(number):
            start = top[i] - [0, 0.004]
            tip = start + [side * 0.020, -length]
            draw.polygon(
                pts(
                    [
                        start,
                        start + [side * 0.012, -length * 0.48],
                        tip,
                        start + [side * 0.011, 0],
                    ]
                ),
                fill=lash_color,
            )
        crease = upper - 0.021 - np.sin(t * pi) * 0.006
        pen(np.column_stack((u, crease))[8:-7], "#dfaba2", 0.002)
        brow_mid = (
            0.404 + lift * (0.5 - t) - 0.018 * np.sin(t * pi) + (0.01 if wink else 0)
        )
        brow_u = 0.5 + side * (0.093 + 0.188 * t)
        half = 0.0005 + 0.0048 * np.sin(pi * t) ** 0.68
        if number == 14:
            brow_mid = 0.394 - 0.034 * t - 0.006 * np.sin(pi * t)
            half *= 1.73
        brow = np.vstack(
            (
                np.column_stack((brow_u, brow_mid - half)),
                np.column_stack((brow_u, brow_mid + half))[::-1],
            )
        )
        draw.polygon(
            pts(brow), fill="#" + mix(hair, "664a51", 0.29 if number == 14 else 0.63)
        )
        if number in (1, 5, 6, 8, 9, 15, 17):
            for i in range(3):
                x = 0.5 + side * (0.235 + i * 0.021)
                pen([(x, 0.601), (x - 0.009, 0.612)], "#ed9797", 0.0026)
            ellipse((0.5 + side * 0.291, 0.594), 0.009, 0.0028, "#fff3e3")
    if number not in (7, 14):
        ellipse((0.496, 0.615), 0.0045, 0.0028, "#fff9e9")
    if expression in ("laugh", "delight", "cheer"):
        contour = smile_contour(expression)
        draw.polygon(pts(contour), fill="#d76650" if number == 7 else "#b65860")
        center = contour.mean(axis=0)
        draw.polygon(
            pts(center + (contour - center) * [0.93, 0.92]),
            fill="#db684d" if number == 7 else "#dc6675",
        )
        # Clip the tongue and the tooth edge into the painted aperture.
        lip_mask = Image.new("L", im.size)
        ImageDraw.Draw(lip_mask).polygon(
            pts(center + (contour - center) * 0.88), fill=255
        )
        inside = im.copy()
        smile = ImageDraw.Draw(inside)
        left, top = contour.min(axis=0)
        right, bottom = contour.max(axis=0)
        smile.ellipse(
            pts(
                [
                    (left, center[1] - (0.024 if number == 7 else 0.008)),
                    (right, bottom + 0.035),
                ]
            ),
            fill="#ff9d80" if number == 7 else "#ff9999",
        )
        smile.ellipse(
            pts([(0.478, center[1] - 0.003), (0.51, center[1] + 0.003)]), fill="#ffb1a8"
        )
        if expression == "laugh":
            smile.ellipse(
                pts([(left + 0.006, top - 0.010), (right - 0.005, top + 0.012)]),
                fill="#fff9ef",
            )
        im.paste(inside, mask=lip_mask)
    elif expression == "parted":
        ellipse((0.498, 0.705), 0.012, 0.009, "#a65b65")
        ellipse((0.498, 0.709), 0.009, 0.004, "#ef9798")
    else:
        arc = {
            "quiet": 0.003,
            "serene": 0.010,
            "smile": 0.016,
            "grin": 0.021,
            "calm": 0.002,
        }[expression]
        width = {"calm": 0.041, "grin": 0.078, "smile": 0.063}.get(expression, 0.051)
        mouth = [
            (0.5 - width, 0.710 - arc * 0.7),
            (0.483, 0.709),
            (0.503, 0.711),
            (0.529, 0.710 - arc * 0.35),
            (0.5 + width, 0.710 - arc),
        ]
        if number == 14:
            mouth = [
                (0.455, 0.712),
                (0.473, 0.706),
                (0.502, 0.705),
                (0.528, 0.706),
                (0.544, 0.713),
            ]
        pen(mouth, "#ad6156" if number == 14 else "#974f58", 0.005)
        if number != 14:
            ellipse((0.5 + width, 0.710 - arc), 0.003, 0.0028, "#ab6a67")
    ellipse((0.499, 0.781 if expression == "cheer" else 0.735), 0.013, 0.003, "#fff5e6")
    im.save(path, compress_level=6)


def smile_contour(expression):
    """A rounded open mouth for the wink and a broader arc on the racing figures."""
    wide, high = {
        "cheer": (0.064, 0.105),
        "laugh": (0.082, 0.063),
        "delight": (0.062, 0.053),
    }[expression]
    theta = np.linspace(0, 2 * pi, 64, endpoint=False)
    y = np.sin(theta)
    x = np.cos(theta) * wide * (1 - 0.16 * y)
    top = 0.660 if expression == "cheer" else 0.678
    if expression == "cheer":
        x *= 1 - 0.09 * y
        y = np.where(y < 0, -1 + (y + 1) ** 1.57, y)
    if expression != "cheer":
        y = np.where(y < 0, 0.24 * y - 0.76, 1.76 * y - 0.76)
    return np.column_stack((0.5 + x, top + high * (0.5 + 0.5 * y)))


def sculpt_portrait(f):
    youth = {
        1: 0.46,
        2: 0.18,
        4: 0.13,
        5: 0.46,
        6: 0.95,
        7: 0.30,
        8: 0.40,
        9: 0.39,
        10: 0.10,
        11: 0.03,
        12: 0,
        13: 0.54,
        14: 0.31,
        15: 0.43,
        16: 0.05,
        17: 0.65,
    }[f.num]
    # At the jaw, move the underside back into the throat while the front chin stays projected.
    profile = smooth(
        [
            (-0.296, 0.003, 0.007, 0.153),
            (-0.292, 0.034, 0.044, 0.136),
            (-0.279, 0.079, 0.094, 0.104),
            (-0.249, 0.134, 0.157, 0.064),
            (-0.187, 0.217, 0.201, 0.035),
            (-0.112, 0.262, 0.228, 0.020),
            (-0.012, 0.284, 0.248, 0.008),
            (0.092, 0.294, 0.257, -0.004),
            (0.175, 0.296, 0.251, -0.014),
            (0.24, 0.260, 0.233, -0.019),
            (0.31, 0.205, 0.191, -0.02),
            (0.364, 0.124, 0.124, -0.017),
            (0.389, 0.004, 0.008, -0.011),
        ],
        14,
    )
    profile[:, 1] *= 1 + (-0.023 + 0.087 * youth) * np.exp(
        -(((profile[:, 0] + 0.16) / 0.096) ** 2)
    )
    # Keep the neck joint inside the jaw while varying the visible cheek line.
    profile[:, 0] += 0.016 * youth * np.exp(-(((profile[:, 0] + 0.29) / 0.11) ** 2))

    expression = PORTRAITS[f.num][-1]
    open_smile = expression in ("laugh", "cheer", "delight")

    def surface_z(x, h, cosine):
        rz, offset = [np.interp(h, profile[:, 0], profile[:, i]) for i in (2, 3)]
        flat = 0.77 - 0.16 * np.exp(-(((h + 0.044) / 0.125) ** 2))
        base = 0.012 + offset + rz * np.sign(cosine) * abs(cosine) ** flat

        def bump(cx, cy, wx, wy):
            return np.exp(-(((abs(x) - cx) / wx) ** 2) - ((h - cy) / wy) ** 2)

        # A shallow socket above a full malar plane gives the eyes a supporting cheek,
        # while the nasal bridge and short columella define a readable lateral profile.
        relief = (
            0.008 * bump(0.150, -0.101, 0.105, 0.061)
            - 0.004 * bump(0.127, 0.001, 0.080, 0.048)
            + 0.003 * bump(0.129, 0.061, 0.086, 0.042)
            + (0.009 - 0.003 * youth) * bump(0, -0.035, 0.041, 0.077)
            + (0.007 - 0.002 * youth) * bump(0, -0.080, 0.024, 0.024)
            + 0.006 * bump(0, -0.146, 0.069, 0.036)
            + 0.002 * bump(0, -0.178, 0.053, 0.015)
            + 0.004 * bump(0, -0.221, 0.072, 0.041)
        )
        if open_smile:
            # Recess the aperture in the continuous facial surface. Follow
            # the same tapered outline as the paint, with a raised tongue
            # floor and a deeper, shaded upper lip.
            uv_y = 0.5 - h / UV_HEIGHT
            if expression == "cheer":
                dy = (uv_y - 0.7125) / 0.0525
                upper = np.maximum(0, 1 + dy)
                rounded = np.where(dy < 0, upper ** (1 / 1.57) - 1, dy)
                half = 0.064 * (1 - 0.16 * rounded) * (1 - 0.09 * rounded)
            else:
                height = 0.063 if expression == "laugh" else 0.053
                dy = (uv_y - 0.678) * 2 / height - 1
                rounded = (dy + 0.76) / np.where(dy < -0.76, 0.24, 1.76)
                half = (0.082 if expression == "laugh" else 0.062) * (
                    1 - 0.16 * rounded
                )
            distance = np.hypot(x / (UV_WIDTH * np.maximum(0.025, half)), rounded)
            t = np.clip((1.09 - distance) / 0.42, 0, 1)
            recess = t * t * (3 - 2 * t)
            depth = 0.010 if expression == "cheer" else 0.005
            relief += 0.0016 * np.exp(-(((distance - 1.09) / 0.18) ** 2))
            relief -= depth * recess * (1 - 0.38 * np.clip(dy + 0.4, 0, 1))
        else:
            # A narrow groove preserves the lip line in grazing light.
            relief -= 0.0019 * bump(0, -0.157, 0.034, 0.005)
        return base + np.maximum(0, cosine) ** 4 * relief

    def projected(u, v, depth=0):
        x = (u - 0.5) * UV_WIDTH
        h = (0.50 - v) * UV_HEIGHT
        width = np.interp(h, profile[:, 0], profile[:, 1])
        facing = np.sqrt(np.maximum(0, 1 - (x / width) ** 2))
        return np.stack(
            np.broadcast_arrays(x, Y + h, surface_z(x, h, facing) + depth), axis=-1
        )

    # Put the finer loops on the facial planes and spend fewer on the covered scalp.
    azimuth = np.linspace(0, 2 * pi, 132, endpoint=False)
    a = azimuth - 0.55 * np.sin(azimuth)
    if open_smile:
        fine = np.linspace(-0.36, 0.36, 57)
        a = np.sort(
            np.concatenate((a[(a > 0.37) & (a < 2 * pi - 0.37)], fine % (2 * pi)))
        )
    fraction = (1 - np.cos(np.linspace(0, pi, 91))) * 0.5
    heights = profile[0, 0] + fraction * (profile[-1, 0] - profile[0, 0])
    if open_smile:
        heights = np.sort(
            np.concatenate(
                (
                    heights[(heights < -0.218) | (heights > -0.107)],
                    np.linspace(-0.216, -0.109, 43),
                )
            )
        )
    radii = np.interp(heights, profile[:, 0], profile[:, 1])
    x = radii[:, None] * np.sin(a)
    z = surface_z(x, heights[:, None], np.cos(a))
    y = np.broadcast_to(Y + heights[:, None], x.shape).copy()
    # The mandible rises towards each lower ear. The underside no longer resembles a pointed cone.
    y += (
        0.045
        * np.exp(-(((heights[:, None] + 0.261) / 0.085) ** 2))
        * (1 - np.cos(a))
        * 0.5
    )
    rings = np.stack((x, y, z), axis=-1)
    uv = np.dstack(
        (
            np.clip(0.5 + x / UV_WIDTH, 0.001, 0.999),
            np.clip(0.5 - (y - Y) / UV_HEIGHT, 0.001, 0.999),
        )
    )
    uv[:, np.cos(a) < -0.01, :] = (0.002, 0.65)
    path = f.temp / f"face-{f.num}.png"
    paint(path, f.eye, f.hair, f.num)
    face = f.model.material(
        "Satin porcelain skin and painted features",
        "ffffff",
        texture=path,
        roughness=0.79,
    )
    glazed = f.model.material(
        "Glazed painted eyes", "ffffff", texture=path, roughness=0.30
    )
    f.surface("Portrait_face", face, rings, uv=uv)
    # Close the two poles explicitly. These caps stay visible in low, upward views.
    portrait = f.model.groups["Portrait_face"][face]
    for row, normal in [(0, -1), (len(heights) - 1, 1)]:
        center = len(portrait.vertices)
        portrait.vertices.append([*rings[row].mean(axis=0), 0, normal, 0, 0.002, 0.65])
        start = row * len(a)
        for j in range(len(a)):
            first, second = start + j, start + (j + 1) % len(a)
            if normal == -1:
                first, second = second, first
            portrait.indices.extend([center, first, second])
    for side in (-1, 1):
        u, upper, lower = eye_contours(f.num, side)
        t = np.linspace(0.001, 0.999, len(u))
        if f.num != 7 or side != 1:
            rows, tex = [], []
            for across in np.linspace(0, 1, 12):
                v = lower * (1 - across) + upper * across
                belly = 0.0042 * np.sin(pi * t) ** 0.72 * np.sin(pi * across) ** 0.8
                rows.append(projected(u, v, 0.0017 + belly))
                tex.append(np.column_stack((u, v)))
            f.surface(
                "Convex painted eyes",
                glazed,
                rows,
                uv=np.asarray(tex),
                closed=False,
                reverse=side < 0,
            )
        line = projected(u, upper - 0.004, 0.0028)
        liner = mix("241329", f.hair, 0.075)
        f.stroke(
            "Sculpted upper eyelids",
            liner,
            line,
            0.0007 + 0.0025 * np.sin(pi * t) ** 0.6,
            0.00065 + 0.0018 * np.sin(pi * t) ** 0.6,
            n=10,
            steps=1,
            ref=(0, 1, 0),
        )
        for i, span in lashes(f.num):
            x0, y0 = u[i], upper[i]
            tip = projected(x0 + side * span, y0 - span * 1.06, 0.009)
            mid = projected(x0 + side * span * 0.71, y0 - span * 0.52, 0.006)
            f.stroke(
                "Lacquered lash tips",
                liner,
                [line[i], mid, tip],
                [0.0025, 0.0019, 0.0001],
                [0.0014, 0.0011, 0.0001],
                ref=(0, 1, 0),
                n=7,
                steps=4,
            )
    if expression in ("laugh", "delight"):
        mouth = smile_contour(expression)
        line = projected(*mouth.T, 0.0007)
        f.stroke(
            "Smiling lip edge",
            "c86672",
            np.vstack((line, line[0])),
            0.00083,
            0.00052,
            n=8,
            steps=1,
            ref=(0, 0, 1),
        )
    # A continuous tapered neck, flaring down towards the collarbones.
    f.loft(
        "Neck",
        SKIN,
        [
            (2.23, 0.150, 0.107, 0, -0.012),
            (2.275, 0.122, 0.096, 0, -0.011),
            (2.318, 0.093, 0.084, 0, -0.009),
            (2.394, 0.077, 0.080, 0, -0.011),
            (2.455, 0.080, 0.087, 0, -0.004),
            (2.51, 0.103, 0.095),
        ],
        n=32,
    )
    for side in (-1, 1):
        p = np.array([side * 0.272, 2.676, -0.021])
        forward = np.array([side * 0.54, 0, 0.842])
        along = np.array([side * 0.842, 0, -0.54])
        up = np.array([0, 1, 0])
        edge = np.linspace(0, 2 * pi, 35, endpoint=False)
        perimeter = (
            np.sin(edge)[:, None] * (0.057 + 0.012 * np.cos(edge))[:, None] * along
            + np.cos(edge)[:, None] * 0.085 * up
        )
        rings = [
            p + perimeter * scale + forward * z
            for scale, z in [
                (0.04, -0.004),
                (0.70, 0.001),
                (0.99, 0.014),
                (0.96, 0.029),
                (0.75, 0.036),
                (0.53, 0.023),
                (0.01, 0.020),
            ]
        ]
        f.surface("Carved ear helix", f.material(SKIN), rings, reverse=side > 0)
        f.stroke(
            "Ear concha",
            mix(SKIN, "c18782", 0.36),
            [
                p + 0.023 * forward - 0.044 * up,
                p + 0.025 * forward - 0.010 * along - 0.01 * up,
                p + 0.028 * forward + 0.007 * along + 0.031 * up,
                p + 0.031 * forward + 0.017 * along + 0.047 * up,
            ],
            [0.002, 0.006, 0.007, 0.002],
            n=8,
        )
        if f.num == 14:
            f.stroke(
                "Elven ear inner fold",
                mix(SKIN, "c78e83", 0.44),
                [
                    (side * 0.296, 2.686, 0.030),
                    (side * 0.336, 2.699, 0.022),
                    (side * 0.398, 2.735, -0.003),
                    (side * 0.454, 2.760, -0.036),
                ],
                [0.006, 0.013, 0.006, 0.001],
                n=10,
            )
