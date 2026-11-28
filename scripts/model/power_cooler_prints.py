"""Prepare original printed surfaces for the Thor III and Ryuo IV CN gallery models.

Source images are the ASUS ROG product galleries. The CN promotional images show
the two-character OLED and AMOLED presets. The generated prints are embedded in GLB.
"""

from pathlib import Path
from io import BytesIO
from urllib.request import urlopen
import json

import numpy as np
from PIL import Image, ImageDraw
from shapely import union_all
from shapely.geometry import box

OUT = Path(__file__).with_name("power_cooler_art")
OUT.mkdir(exist_ok=True)
CACHE = Path("work/power-cooler")
SOURCES = {
    "thor1": "5AA3F0CA-F49B-4CBF-9798-DE96B3A687D6",
    "thor2": "E4608043-5FB9-4B11-8807-E2B218DC531E",
    "thor3": "CDCF3D1E-4F44-4789-AB3F-64701828B8F8",
    "thor4": "10EA5A05-A2DD-4C7B-B638-64DB9E0D3D81",
    "ryuo2": "D1CE851B-1FDE-4936-AF87-958F546E180A",
    "ryuo7": "A912CA90-46DF-4710-AB53-6F5BC51E26C0",
    "ryuo8": "5420B9C7-EA3D-4B05-9D49-337694D72DC0",
}
CN = {
    "thor-cn-4": "202508/6ee49836-298d-49a1-9028-53a435da6bc1/PS_05.jpg",
    "ryuo-cn-6": "202507/d08f0a64-1124-427a-9563-824a2f1ef20a/7.jpg",
}


def source(name):
    if name in CN:
        path = CACHE / f"{name}.jpg"
        url = "https://dlcdnwebimgs.asus.com.cn/files/media/" + CN[name]
    else:
        path = CACHE / f"{name}.png"
        url = "https://dlcdnwebimgs.asus.com/gain/" + SOURCES[name]
    return Image.open(
        path if path.exists() else BytesIO(urlopen(url, timeout=35).read())
    )


def trim(name, width):
    img = source(name)
    img = img.crop(img.getbbox()).convert("RGB")
    return img.resize(
        (width, round(img.height * width / img.width)), Image.Resampling.LANCZOS
    )


def save(img, name):
    img.save(OUT / (name + ".jpg"), quality=94, subsampling=0, optimize=True)


for name in ("thor1", "thor2"):
    im = trim(name, 1120)
    if name == "thor1":
        # The detachable module sits in the recess and contains its own luminous face.
        ImageDraw.Draw(im).polygon(
            [(98, 221), (591, 221), (721, 337), (229, 337)], fill="#070809"
        )
    save(im, name)
ports = trim("thor4", 980)
# Only the labelling and silkscreen are needed underneath the extruded actual connectors.
for x0, y0, x1, y1 in [
    (120, 96, 416, 175),
    (120, 187, 416, 265),
    (467, 96, 610, 172),
    (467, 185, 610, 259),
    (71, 277, 101, 347),
    (120, 277, 211, 347),
    (254, 277, 285, 351),
    (335, 277, 631, 350),
]:
    ImageDraw.Draw(ports).rectangle(
        tuple(round(i * 1.4) for i in (x0, y0, x1, y1)), fill=(36, 35, 37)
    )
save(ports, "thor-port-labels")
# Rectify the two heads from the angled OLED, removing the marketing callout line.
im = source("thor-cn-4").convert("L")
heads = im.transform(
    (196, 72),
    Image.Transform.QUAD,
    (221, 695, 221, 728, 311, 755, 311, 722),
    Image.Resampling.BICUBIC,
)
heads = heads.point(lambda a: min(255, max(0, (a - 78) * 1.65)))
display = Image.new("RGB", (600, 106), "#020405")
display.paste(Image.merge("RGB", (heads, heads, heads)), (202, 17))
save(display, "thor-dual-oled")
save(source("ryuo-cn-6").convert("RGB").crop((46, 209, 757, 548)), "ryuo-duo")
hub = trim("ryuo8", 1136)
save(hub.crop((392, 395, 679, 682)), "ryuo-hub-eye")
# The rotating diffuser carries a soft lamp gradient; the hub emblems are
# distinct decals. Only the actual impeller surfaces sample this field.
y, x = np.mgrid[-1:1:128j, -1:1:128j]
mix = np.clip((x - 0.16 * y + 0.65) / 1.30, 0, 1)
mix = (mix * mix * (3 - 2 * mix))[:, :, None]
pearl = np.exp(-(((x - 0.12 * y) / 0.25) ** 2))[:, :, None]
color = (1 - mix) * [73, 219, 226] + mix * [246, 119, 199]
diffusion = color * (1 - 0.42 * pearl) + np.array([236, 222, 255]) * 0.42 * pearl
save(Image.fromarray(np.uint8(diffusion)), "ryuo-led-diffusion")
# The outer fan hubs repeat 01, as seen in the front-on triple fan gallery view.
outer_hub = source("ryuo2")
outer_hub = outer_hub.crop(outer_hub.getbbox()).convert("RGB")
w, h = outer_hub.size
save(
    outer_hub.crop(
        (int(w * 82 / 700), int(h * 77 / 398), int(w * 127 / 700), int(h * 121 / 398))
    ).resize((168, 168)),
    "ryuo-hub-01",
)
# Only the engraved ROG word on the copper contact plate; screws are actual mesh.
pad = trim("ryuo7", 1400)
mark = pad.transform(
    (190, 310),
    Image.Transform.QUAD,
    (1107, 225, 1105, 521, 1256, 522, 1257, 226),
    Image.Resampling.BICUBIC,
)
save(mark, "ryuo-copper-etch")
# Trace the graphite ink on the guard bars, keeping the turquoise islands inside
# the eye. Regular dark air gaps are narrower than the morphological opening.
im = np.asarray(trim("thor3", 640), dtype=float)
mask = ((im[:, :, 1] - im[:, :, 0]) > 34) & (im[:, :, 1] > 96)
h, w = mask.shape
rows = []
for y in range(12, h - 13):
    inside = ~mask[y, 26 : w - 25]
    events = np.diff(np.r_[False, inside, False].astype(int))
    rows.extend(
        box(a + 26, y, b + 26, y + 1)
        for a, b in zip(np.flatnonzero(events == 1), np.flatnonzero(events == -1))
    )
united = union_all(rows)
radius = 1.77 * w / 190
eye = max(united.geoms, key=lambda g: g.area).buffer(-radius).buffer(radius)


def coordinates(ring):
    return [
        [round((x / w - 0.5) * 190, 2), round((0.5 - y / h) * 150, 2)]
        for x, y in ring.coords
    ]


parts = eye.geoms if eye.geom_type == "MultiPolygon" else [eye]
out = []
for part in parts:
    poly = part.simplify(0.65, preserve_topology=True)
    if poly.area > 8:
        out.append(
            {
                "outline": coordinates(poly.exterior),
                "islands": [coordinates(ring) for ring in poly.interiors],
            }
        )
(OUT / "thor-grille.json").write_text(json.dumps(out, separators=(",", ":")))
