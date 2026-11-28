"""Prepare the controller silkscreens and repeatable moulded surface finishes."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name("controller_art")
OUT.mkdir(exist_ok=True)
FONT = next(
    f
    for f in [
        Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ]
    if f.exists()
)
rng = np.random.default_rng(506)

# Build a shared monochrome legends atlas; the material tint supplies each ink colour.
atlas = Image.new("RGBA", (1024, 512))
d = ImageDraw.Draw(atlas)
glyphs = (
    "A",
    "B",
    "X",
    "Y",
    "+",
    "−",
    "⌂",
    "○",
    "C",
    "☰",
    "▣",
    "↑",
    "L",
    "R",
    "ZL",
    "ZR",
    "LB",
    "RB",
    "LT",
    "RT",
    "GL",
    "GR",
    "M1",
    "M2",
    "M3",
    "M4",
    "START",
    "BACK",
    "⎙",
    "●",
    "SYNC",
    "USB",
)
for i, val in enumerate(glyphs):
    cx = i % 8 * 128 + 64
    cy = i // 8 * 128 + 64
    f = ImageFont.truetype(
        str(FONT), int(84 if len(val) == 1 else 61 if len(val) == 2 else 33)
    )
    if val == "⌂":
        d.polygon(
            [
                (cx - 41, cy + 1),
                (cx, cy - 36),
                (cx + 41, cy + 1),
                (cx + 30, cy + 1),
                (cx + 30, cy + 32),
                (cx - 29, cy + 32),
                (cx - 29, cy + 1),
            ],
            fill="white",
        )
        d.rectangle((cx - 9, cy + 8, cx + 9, cy + 32), fill=(0, 0, 0, 0))
    elif val == "☰":
        for y in (-18, 0, 18):
            d.rounded_rectangle(
                (cx - 32, cy + y - 3, cx + 32, cy + y + 3), radius=2, fill="white"
            )
    elif val == "⎙":
        d.rounded_rectangle(
            (cx - 36, cy - 13, cx + 36, cy + 26), radius=5, outline="white", width=6
        )
        d.line(
            [
                (cx, cy + 5),
                (cx, cy - 30),
                (cx - 13, cy - 18),
                (cx, cy - 31),
                (cx + 13, cy - 18),
            ],
            fill="white",
            width=6,
        )
    elif val == "▣":
        d.rectangle((cx - 30, cy - 22, cx + 11, cy + 9), outline="white", width=5)
        d.rectangle((cx - 12, cy - 7, cx + 31, cy + 24), outline="white", width=5)
    else:
        bbox = d.textbbox((0, 0), val, font=f)
        d.text(
            (cx - (bbox[0] + bbox[2]) / 2, cy - (bbox[1] + bbox[3]) / 2),
            val,
            font=f,
            fill="white",
        )
atlas.save(OUT / "legends.png", optimize=True)
# Film remains slightly translucent pink above the lower tinted part of the Flydigi shell.
src = (
    Image.open(ROOT / "public/controllers/apex4-yae-miko.webp")
    .convert("RGB")
    .crop((152, 235, 652, 583))
)
base = Image.new("RGB", src.size, (224, 168, 178))
zones = [
    [
        (392, 121),
        (413, 112),
        (435, 108),
        (453, 114),
        (480, 165),
        (493, 232),
        (455, 257),
        (427, 265),
        (400, 238),
    ],
    [(31, 155), (94, 158), (121, 130), (129, 152), (93, 210), (89, 235), (26, 244)],
    [(9, 246), (80, 269), (52, 316), (24, 306), (6, 299)],
    [(432, 267), (491, 244), (490, 299), (471, 315), (447, 321)],
]
mask = Image.new("L", src.size)
draw = ImageDraw.Draw(mask)
for polygon in zones:
    draw.polygon(polygon, fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(2.4))
base.paste(ImageEnhance.Contrast(src).enhance(1.12), mask=mask)
base.resize((900, 626), Image.Resampling.LANCZOS).save(
    OUT / "yae-front.jpg", quality=96
)


# Nintendo's mark consists of dissimilar left/right Joy-Con symbols.
def nintendo(two):
    im = Image.new("RGBA", (360, 240))
    p = ImageDraw.Draw(im)
    ink = (255, 255, 255, 255)
    x = 62 if two else 113
    y = 8
    p.rounded_rectangle((x, y, x + 60, y + 98), radius=24, outline=ink, width=7)
    p.rectangle((x + 48, y, x + 60, y + 98), fill=ink)
    p.ellipse((x + 14, y + 18, x + 35, y + 39), fill=ink)
    p.rounded_rectangle((x + 69, y, x + 129, y + 98), radius=24, fill=ink)
    p.rectangle((x + 69, y, x + 81, y + 98), fill=ink)
    p.ellipse((x + 90, y + 45, x + 110, y + 65), fill=(0, 0, 0, 0))
    if two:
        p.text((x + 143, -31), "2", font=ImageFont.truetype(str(FONT), 142), fill=ink)
    for label, size, cy in [("N I N T E N D O", 27, 133), ("S W I T C H", 38, 173)]:
        f = ImageFont.truetype(str(FONT), size)
        bbox = p.textbbox((0, 0), label, font=f)
        p.text(((360 - bbox[2]) / 2, cy), label, font=f, fill=ink, anchor="lt")
    im.save(OUT / ("switch2-mark.png" if two else "switch-mark.png"), optimize=True)


nintendo(False)
nintendo(True)
xbox = (
    Image.open(ROOT / "public/controllers/xbox-carbon-black.webp")
    .convert("RGB")
    .crop((378, 217, 422, 263))
)
xbox.resize((120, 120), Image.Resampling.LANCZOS).save(
    OUT / "xbox-guide.jpg", quality=95
)
# Fine cast stipple is confined to the grip surfaces. Avoid a flat colour on the entire casting.
for name, color in [
    ("carbon", (41, 43, 46)),
    ("ns1", (44, 47, 51)),
    ("ns2", (40, 42, 45)),
    ("pink", (208, 148, 158)),
]:
    n = 512
    pix = np.asarray(color).reshape(1, 1, 3) + rng.normal(0, 0.85, (n, n, 1))
    tex = Image.fromarray(np.clip(pix, 0, 255).astype("uint8"))
    draw = ImageDraw.Draw(tex)
    for row in range(88):
        for col in range(88):
            i = col * 6 + (3 if row % 2 else 0)
            j = row * 6
            shade = tuple(int(v * 0.96) for v in color)
            draw.ellipse((i, j, i + 1, j + 1), fill=shade)
    tex.save(OUT / (name + "-grip.jpg"), quality=88)
