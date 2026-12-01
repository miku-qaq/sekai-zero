"""Shiro's two-tone inflatable float, including the print, weld and clear top skin."""

from math import cos, pi, sin

import numpy as np
from PIL import Image, ImageDraw

# Glyphs in the short name on the reference ring. Their strokes form the print
# directly in UV space without depending on the operating system's fonts.
LETTERS = {
    "S": [
        [
            (1, 0.06),
            (0.70, 0),
            (0.18, 0.03),
            (0, 0.23),
            (0.12, 0.43),
            (0.82, 0.59),
            (1, 0.77),
            (0.86, 0.96),
            (0.12, 1),
            (0, 0.90),
        ]
    ],
    "H": [[(0.05, 0), (0.05, 1)], [(0.96, 0), (0.96, 1)], [(0.05, 0.48), (0.96, 0.48)]],
    "I": [[(0.1, 0), (0.9, 0)], [(0.50, 0), (0.5, 1)], [(0.1, 1), (0.9, 1)]],
    "R": [
        [
            (0.05, 1),
            (0.05, 0),
            (0.70, 0),
            (0.98, 0.13),
            (0.95, 0.36),
            (0.7, 0.48),
            (0.05, 0.48),
        ],
        [(0.48, 0.48), (1, 1)],
    ],
    "O": [
        [
            (0.5, 0),
            (0.82, 0.035),
            (0.98, 0.22),
            (0.98, 0.78),
            (0.8, 0.965),
            (0.50, 1),
            (0.16, 0.955),
            (0.015, 0.76),
            (0.015, 0.22),
            (0.17, 0.05),
            (0.50, 0),
        ]
    ],
}


def ring_ink(f):
    width, height = 1280, 240
    im = Image.new("RGB", (width, height), "#6756a8")
    draw = ImageDraw.Draw(im)
    for y in range(height):
        t = y / (height - 1)
        color = (int(99 + 23 * t), int(81 + 24 * t), int(170 + 23 * t))
        draw.line((0, y, width, y), fill=color)
    for u in (-320, 320, 960):
        for j, glyph in enumerate("SHIRO"):
            for path in LETTERS[glyph]:
                points = [(u + 231 + j * 39 + x * 28, 75 + y * 86) for x, y in path]
                draw.line(points, fill="#f3d7a3", width=5, joint="curve")
        for x in (u + 194, u + 455):
            draw.polygon(
                [
                    (x, 94),
                    (x + 7, 114),
                    (x + 18, 119),
                    (x + 7, 124),
                    (x, 144),
                    (x - 7, 124),
                    (x - 18, 119),
                    (x - 7, 114),
                ],
                fill="#dfcebb",
            )
    for x in range(-20, width, 40):
        draw.arc((x, 173, x + 43, 215), 0, 180, fill="#d6bcdb", width=3)
    path = f.temp / "float-ink.png"
    im.save(path)
    return f.model.material(
        "Gilded violet float print", "ffffff", 0.14, 0.25, texture=path
    )


def swim_float(f):
    p = np.array([0, 1.39, -0.045])
    ink = ring_ink(f)
    clear = f.model.material("Clear wisteria PVC", "cdbef4", 0.05, 0.16)
    data = f.model.materials[clear][0]
    data.update(alphaMode="BLEND", doubleSided=False)
    data["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.28

    def point(a, b, inflate=1):
        # Flatten the lower contact patch. The front is slightly compressed
        # under the figure and the sealed sidewall has shallow scallops.
        wav = 0.008 * cos(20 * a + 0.5) * max(0, cos(b))
        r = 0.204 * inflate
        return p + [
            (0.64 + (r + wav) * cos(b)) * sin(a),
            max(-0.159, (0.188 - 0.019 * cos(a)) * inflate * sin(b))
            + 0.011 * cos(2 * a),
            (0.50 + (r + wav) * cos(b)) * cos(a),
        ]

    a = np.linspace(-pi, pi, 121)

    def band(name, material, b0, b1, inflate, texture=False):
        b = np.linspace(b0, b1, max(8, round((b1 - b0) * 10)))
        grid = np.array([[point(x, y, inflate) for x in a] for y in b])
        u, v = np.meshgrid(np.linspace(0, 1, len(a)), np.linspace(1, 0, len(b)))
        f.surface(
            name,
            material,
            grid,
            uv=np.stack((u, v), axis=-1) if texture else None,
            closed=False,
        )

    band("Lavender pearl lower chamber", f.material("d1bedc", 0.1), -pi / 2, -0.10, 1)
    band("Scroll printed sidewall", ink, -0.105, 0.95, 0.992, True)
    band("Inflated upper wall", f.material("7966b0", 0.1), 0.94, pi * 1.5, 0.984)
    band("Glossy transparent outer sleeve", clear, -0.18, pi * 1.49, 1.026)
    seam = np.array([point(x, -0.06, 1.031) for x in a])
    f.stroke("Thermal rim weld", "d2b6db", seam, 0.0075, n=8, steps=1)
    cap = point(-1.32, 0.58, 1.045)
    f.orb("Recessed air valve", "8874af", cap, (0.026, 0.018, 0.025), n=16, rows=8)
    f.orb(
        "Air valve plug",
        "c7b1d3",
        cap + [-0.004, 0.009, 0.007],
        (0.016, 0.010, 0.013),
        n=14,
        rows=6,
    )
