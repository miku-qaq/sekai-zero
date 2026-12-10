"""Sculpted anime portraits. The convex eyes and eyelids share the face's painted UV space."""

from math import pi

import numpy as np
from build_figures_shapes import mix, smooth
from PIL import Image, ImageDraw

# Eyelid opening, outer-corner lift, iris size, gaze x/y and mouth expression.
# In the product portraits, the KAngel salutes with one eye closed and Shiro looks sideways.
EXPRESSIONS = {
    1: (1.02, -0.13, 0.99, -0.012, 0.00, "laugh"),
    2: (0.82, -0.11, 0.96, -0.015, -0.006, "serene"),
    4: (0.95, -0.22, 0.96, -0.019, -0.006, "smile"),
    5: (0.92, 0.025, 1.03, 0.002, -0.002, "quiet"),
    6: (1.02, 0.10, 1.05, -0.022, 0.006, "parted"),
    7: (1.12, -0.12, 1.01, -0.013, -0.004, "laugh"),
    8: (1.00, -0.075, 1.02, -0.014, 0.006, "smile"),
    9: (0.98, -0.16, 1.03, 0.008, -0.009, "grin"),
    10: (0.79, -0.12, 0.91, -0.021, 0.004, "serene"),
    11: (0.90, -0.15, 0.94, -0.016, -0.006, "smile"),
    12: (0.83, -0.23, 0.91, 0.013, -0.006, "quiet"),
    13: (0.90, -0.105, 0.95, 0.014, -0.008, "quiet"),
    14: (0.71, 0.035, 0.92, 0.012, -0.002, "serene"),
    15: (1.08, -0.15, 1.00, 0.011, -0.005, "laugh"),
    16: (0.68, -0.045, 0.89, 0.023, 0.01, "serene"),
    17: (1.07, -0.085, 1.02, 0.013, -0.009, "laugh"),
}

SKIN = "ffe2d2"
Y = 2.72
UV_WIDTH, UV_HEIGHT = 0.62, 0.754


def eye_contours(number, side):
    """Inner canthus to outer canthus in face UVs, separately shaped upper and lower rims."""
    opening, tilt, *_ = EXPRESSIONS[number]
    t = np.linspace(0.001, 0.999, 33)
    x = 0.066 + 0.254 * t
    axis = 0.516 + (x - 0.19) * tilt * 0.77 - 0.010 * t
    curve = np.sin(t * pi)
    # Upper lid peaks towards the outer third. The lower lid is softer near the tear duct.
    # Rounder openings on the two racing sculpts, a low lid on Frieren.
    arch = {1: 0.62, 5: 0.57, 6: 0.54, 7: 0.66, 14: 0.91, 15: 0.61, 17: 0.56}
    upper = axis - opening * (0.063 + 0.017 * t) * curve ** arch.get(number, 0.74)
    lower = axis + opening * (0.066 - 0.005 * t) * curve**0.73
    if number == 7 and side == 1:
        upper = axis - 0.034 * curve**0.8
        lower = upper
    return 0.5 + side * x, upper, lower


def paint(path, iris, hair, number):
    size = 1024
    yy, xx = np.mgrid[0:size, 0:size] / (size - 1)
    base = np.empty((size, size, 3), float)
    base[:] = list(bytes.fromhex(SKIN))

    def tint(rgb, weight):
        nonlocal base
        weight = np.clip(weight, 0, 1)[..., None]
        base = base * (1 - weight) + np.asarray(list(bytes.fromhex(rgb))) * weight

    # Very light paint along the cheeks, nose and lips complements the molded relief.
    for cx in (0.205, 0.795):
        tint(
            "e68d88",
            0.42 * np.exp(-(((xx - cx) / 0.102) ** 2) - ((yy - 0.605) / 0.049) ** 2),
        )
    tint(
        "da9d90",
        0.14 * np.exp(-(((xx - 0.5) / 0.028) ** 2) - ((yy - 0.626) / 0.025) ** 2),
    )
    tint(
        "db9395",
        0.21 * np.exp(-(((xx - 0.5) / 0.066) ** 2) - ((yy - 0.733) / 0.028) ** 2),
    )
    im = Image.fromarray(base.astype(np.uint8))
    draw = ImageDraw.Draw(im)

    def pts(points):
        return [(round(u * size), round(v * size)) for u, v in points]

    opening, tilt, scale, gaze_x, gaze_y, expression = EXPRESSIONS[number]
    rgb = np.array(list(bytes.fromhex(iris)))
    for side in (-1, 1):
        u, vtop, vbottom = eye_contours(number, side)
        t = np.linspace(0, 1, len(u))
        wink = number == 7 and side == 1
        top = np.column_stack((u, vtop))
        bottom = np.column_stack((u, vbottom))
        if not wink:
            aperture = Image.new("L", im.size)
            ImageDraw.Draw(aperture).polygon(
                pts(np.vstack((top, bottom[::-1]))), fill=255
            )
            cx = 0.5 + side * 0.198 + gaze_x
            cy = 0.507 + gaze_y
            irx = (xx - cx) / (0.084 * scale)
            iry = (yy - cy) / (0.085 * opening)
            r = np.hypot(irx, iry)
            theta = np.arctan2(iry, irx)
            # Soft upper-lid shadow cools the white; no solid black outline around the eye.
            sclera = np.empty((*xx.shape, 3))
            shade = np.clip((0.55 - yy) * opening / 0.11, 0, 1)
            for i, (bright, dark) in enumerate(zip((255, 249, 248), (213, 202, 218))):
                sclera[:, :, i] = bright + (dark - bright) * shade
            tone = np.clip((iry + 1) * 0.50, 0, 1)
            lower_light = np.exp(-(((iry - 0.54) / 0.53) ** 2) - (irx / 0.86) ** 2)
            fiber = (
                0.6 * np.sin(28 * theta + 0.65 * np.sin(8 * theta))
                + 0.4 * np.sin(47 * theta + 3.5 * r)
            ) * np.clip((r - 0.39) / 0.54, 0, 1)
            middle = rgb * 1.00 + np.array((3, 4, 8))
            top_tone = rgb * 0.27 + np.array((19, 12, 31))
            bottom_tone = rgb * 0.59 + np.array((100, 103, 103))
            pigment = top_tone[None, None, :] + (middle - top_tone) * tone[..., None]
            pigment += (bottom_tone - middle) * lower_light[..., None]
            # Paint the reflected lower arc inside the limbic ring. The pearly
            # crescent follows the iris, even in the sideways gaze and half-lids.
            arc = np.exp(-(((r - 0.69) / 0.115) ** 2)) * np.clip(iry * 1.75, 0, 1)
            pigment += arc[..., None] * np.array((43, 57, 68))
            pigment += fiber[..., None] * 15
            limbal = np.clip((r - 0.82) / 0.16, 0, 1)[..., None]
            pigment = pigment * (1 - 0.71 * limbal) + top_tone * 0.71 * limbal
            pupil = np.hypot(irx / 0.36, (iry + 0.115) / 0.57)
            pupil_weight = np.clip((1 - pupil) * 14, 0, 1)[..., None]
            pigment = (
                pigment * (1 - pupil_weight)
                + (0.21 * rgb + [21, 13, 28]) * pupil_weight
            )
            colors = np.where((r < 1)[..., None], pigment, sclera)
            # Pinpricks and broad reflected key follow a single consistent light source.
            eye = Image.fromarray(np.clip(colors, 0, 255).astype(np.uint8))
            ed = ImageDraw.Draw(eye)

            def spot(x, y, rx, ry, color, target=ed, origin=(cx, cy)):
                cx, cy = origin
                target.ellipse(
                    pts([(cx + x - rx, cy + y - ry), (cx + x + rx, cy + y + ry)]),
                    fill=color,
                )

            spot(-0.028, -0.031 * opening, 0.017, 0.014 * opening, "#fffcf9")
            spot(-0.046, -0.012 * opening, 0.005, 0.004 * opening, "#f7fafb")
            spot(0.037, 0.028 * opening, 0.009, 0.006 * opening, "#fff1df")
            spot(0.018, 0.043 * opening, 0.004, 0.003 * opening, "#fff7e8")
            if number == 9:
                for angle in np.arange(5) * 2 * pi / 5:
                    spot(
                        0.01 * np.cos(angle),
                        0.01 * np.sin(angle),
                        0.0065,
                        0.0065,
                        "#ffe9bd",
                    )
            im.paste(eye, mask=aperture)
            lower_weight = 0.001 + 0.0035 * t
            draw.polygon(
                pts(
                    np.vstack(
                        (
                            bottom[3:-2],
                            np.column_stack(
                                (u[3:-2], vbottom[3:-2] + lower_weight[3:-2])
                            )[::-1],
                        )
                    )
                ),
                fill="#ab787c",
            )
        lash_weight = 0.002 + 0.016 * np.sin(pi * t) ** 0.73 + 0.010 * t**2
        lash_base = np.column_stack((u, vtop - 0.001 + lash_weight * 0.19))
        wing = (
            u[-1] + side * 0.019,
            vtop[-1] - 0.027 if not wink else vtop[-1] - 0.018,
        )
        lash_top = np.column_stack((u, vtop - lash_weight))
        lash_color = mix("362034", hair, 0.18)
        draw.polygon(
            pts(np.vstack((lash_base, wing, lash_top[::-1]))), fill="#" + lash_color
        )
        for i in (23, 27, 30):
            root = top[i]
            end = root + [side * 0.014, -0.016 - (i - 24) * 0.001]
            draw.polygon(
                pts([root + [0, -0.003], end, root + [side * 0.016, -0.003]]),
                fill="#" + lash_color,
            )
        crease = vtop - 0.029 - np.sin(t * pi) * 0.008
        draw.line(
            pts(np.column_stack((u[7:-3], crease[7:-3]))), fill="#d9b3ac", width=2
        )
        brow_mid = (
            0.394
            + tilt * 0.40 * (t - 0.5)
            - 0.029 * np.sin(t * pi)
            + (0.016 if wink else 0)
        )
        brow_u = 0.5 + side * (0.092 + 0.205 * t)
        half = 0.0005 + 0.005 * np.sin(pi * t) ** 0.6
        draw.polygon(
            pts(
                np.vstack(
                    (
                        np.column_stack((brow_u, brow_mid - half)),
                        np.column_stack((brow_u, brow_mid + half))[::-1],
                    )
                )
            ),
            fill="#" + mix(hair, "664a51", 0.50),
        )

    # Two soft shadows on the alae leave the tip of the anime nose in light.
    for side in (-1, 1):
        draw.line(
            pts([(0.5 + side * 0.013, 0.625), (0.5 + side * 0.021, 0.623)]),
            fill="#d9a79e",
            width=2,
        )
    if expression == "laugh":
        wide = {1: 0.074, 7: 0.052}.get(number, 0.059)
        high = 0.065 if number == 7 else 0.034
        contour = smooth(
            [
                (0.5 - wide, 0.705),
                (0.48, 0.708),
                (0.524, 0.704),
                (0.5 + wide, 0.696),
                (0.5 + wide * 0.68, 0.716 + high * 0.53),
                (0.511, 0.712 + high),
                (0.485, 0.714 + high * 0.83),
                (0.5 - wide * 0.76, 0.716 + high * 0.25),
                (0.5 - wide, 0.705),
            ],
            5,
        )
        draw.polygon(pts(contour), fill="#945866")
        draw.polygon(
            pts(
                smooth(
                    [
                        (0.5 - wide * 0.58, 0.706),
                        (0.507, 0.707),
                        (0.5 + wide * 0.8, 0.7),
                        (0.521, 0.710),
                        (0.493, 0.712),
                        (0.5 - wide * 0.58, 0.706),
                    ],
                    4,
                )
            ),
            fill="#fff3e7",
        )
        draw.ellipse(
            pts(
                [
                    (0.5 - wide * 0.36, 0.712 + high * 0.56),
                    (0.5 + wide * 0.37, 0.710 + high * 0.97),
                ]
            ),
            fill="#e99a9a",
        )
    elif expression == "parted":
        draw.ellipse(pts([(0.483, 0.721), (0.507, 0.734)]), fill="#af8184")
    else:
        rise = {"quiet": 0.001, "serene": 0.007, "smile": 0.014, "grin": 0.020}[
            expression
        ]
        lip = smooth(
            [
                (0.437, 0.720 - rise * 0.65),
                (0.477, 0.726),
                (0.505, 0.724),
                (0.532, 0.723 - rise * 0.4),
                (0.563, 0.720 - rise),
            ],
            6,
        )
        draw.line(pts(lip), fill="#985f68", width=4 if expression == "quiet" else 5)
    draw.line(
        pts(smooth([(0.481, 0.752), (0.498, 0.755), (0.516, 0.75)], 4)),
        fill="#ffe7da",
        width=3,
    )
    im.resize((768, 768), Image.Resampling.LANCZOS).save(path)


def sculpt_portrait(f):
    youth = {
        1: 0.46,
        2: 0.18,
        4: 0.13,
        5: 0.46,
        6: 0.95,
        7: 0.73,
        8: 0.40,
        9: 0.39,
        10: 0.10,
        11: 0.03,
        12: 0,
        13: 0.54,
        14: 0.18,
        15: 0.43,
        16: 0.05,
        17: 0.65,
    }[f.num]
    # At the jaw, move the underside back into the throat while the front chin stays projected.
    profile = smooth(
        [
            (-0.299, 0.004, 0.008, 0.135),
            (-0.296, 0.039, 0.047, 0.120),
            (-0.282, 0.093, 0.104, 0.084),
            (-0.248, 0.153, 0.158, 0.056),
            (-0.187, 0.222, 0.197, 0.034),
            (-0.112, 0.266, 0.228, 0.020),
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
    profile[:, 1] *= 1 + (0.008 + 0.054 * youth) * np.exp(
        -(((profile[:, 0] + 0.14) / 0.12) ** 2)
    )
    # Keep the neck joint inside the jaw while varying the visible cheek line.
    profile[:, 0] += 0.016 * youth * np.exp(-(((profile[:, 0] + 0.29) / 0.11) ** 2))

    def surface_z(x, h, cosine):
        rz, offset = [np.interp(h, profile[:, 0], profile[:, i]) for i in (2, 3)]
        base = 0.012 + offset + rz * np.sign(cosine) * abs(cosine) ** 0.80

        def bump(cx, cy, wx, wy):
            return np.exp(-(((abs(x) - cx) / wx) ** 2) - ((h - cy) / wy) ** 2)

        # A shallow socket above a full malar plane gives the eyes a supporting cheek,
        # while the nasal bridge and short columella define a readable lateral profile.
        relief = (
            0.010 * bump(0.139, -0.087, 0.081, 0.071)
            - 0.009 * bump(0.128, 0.004, 0.067, 0.056)
            + 0.006 * bump(0.133, 0.061, 0.075, 0.043)
            + (0.017 - 0.004 * youth) * bump(0, -0.035, 0.032, 0.081)
            + (0.017 - 0.005 * youth) * bump(0, -0.079, 0.023, 0.026)
            + 0.003 * bump(0.019, -0.090, 0.014, 0.013)
            + 0.010 * bump(0, -0.155, 0.059, 0.034)
            + 0.004 * bump(0, -0.179, 0.042, 0.015)
            + 0.006 * bump(0, -0.228, 0.081, 0.046)
        )
        return base + np.maximum(0, cosine) ** 4 * relief

    def projected(u, v, depth=0):
        x = (u - 0.5) * UV_WIDTH
        h = (0.50 - v) * UV_HEIGHT
        width = np.interp(h, profile[:, 0], profile[:, 1])
        facing = np.sqrt(np.maximum(0, 1 - (x / width) ** 2))
        return np.stack(
            np.broadcast_arrays(x, Y + h, surface_z(x, h, facing) + depth), axis=-1
        )

    a = np.linspace(0, 2 * pi, 88, endpoint=False)
    # Concentrate rings around the round undercut of the chin and the crown.
    fraction = (1 - np.cos(np.linspace(0, pi, 86))) * 0.5
    heights = profile[0, 0] + fraction * (profile[-1, 0] - profile[0, 0])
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
        roughness=0.71,
    )
    glazed = f.model.material(
        "Glazed painted eyes", "ffffff", texture=path, roughness=0.34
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
                belly = 0.0105 * np.sin(pi * t) ** 0.68 * np.sin(pi * across) ** 0.74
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
        line = projected(u, upper - 0.003, 0.002)
        f.stroke(
            "Sculpted upper eyelids",
            mix("443040", f.hair, 0.16),
            line,
            0.0007 + 0.0025 * np.sin(pi * t) ** 0.6,
            0.00065 + 0.0018 * np.sin(pi * t) ** 0.6,
            n=7,
            steps=1,
            ref=(0, 1, 0),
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
