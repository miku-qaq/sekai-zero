"""Register the two printed characters of the mainland Astral card on its modeled backplate.

Run after prepare-astral-prints.py. Use mainland overview panels 7 and 10
(the lower strip of the straight-on image is occluded by the second card).
All retaining holes, fan apertures and the large right-hand fan remain geometric.
"""

from pathlib import Path
from urllib.request import urlopen
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE = "https://dlcdnwebimgs.asus.com.cn/files/media/202507/f3ec70dc-f5a6-412b-9fbb-4ef0bfdeda45/"
TEXTURES = Path(__file__).with_name("textures")


def panel(number):
    return Image.open(
        BytesIO(urlopen(BASE + f"{number}.jpg", timeout=40).read())
    ).convert("RGB")


def register_lower(photo):
    # Corresponding mounting screws and the four corners of the GPU retention frame.
    straight = [
        (73, 490),
        (440, 338),
        (440, 427),
        (205, 327),
        (277, 327),
        (205, 438),
        (277, 438),
    ]
    oblique = [
        (41, 153),
        (501, 145),
        (472, 200),
        (256, 88),
        (329, 102),
        (209, 153),
        (284, 168),
    ]
    matrix, values = [], []
    for (x, y), (u, v) in zip(straight, oblique):
        matrix += [
            [x, y, 1, 0, 0, 0, -u * x, -u * y],
            [0, 0, 0, x, y, 1, -v * x, -v * y],
        ]
        values += [u, v]
    coeff = np.linalg.lstsq(matrix, values, rcond=None)[0]
    return photo.transform(
        (790, 623), Image.Transform.PERSPECTIVE, coeff, Image.Resampling.BICUBIC
    )


def main():
    source = panel(7)
    lower = register_lower(panel(10))
    transition = Image.new("L", source.size)
    ImageDraw.Draw(transition).rectangle((0, 474, 790, 623), fill=255)
    source.paste(lower, mask=transition.filter(ImageFilter.GaussianBlur(1.2)))
    base = Image.open(TEXTURES / "backplate.png").convert("RGBA")
    # Calibrate to the fan-side screws. The clean global orthographic image supplies
    # the common finer edge printing and Miku portrait. Mainland artwork replaces
    # the full left panel, including its small logos along the lower edge.
    width, height = base.size
    art = source.transform(
        base.size,
        Image.Transform.EXTENT,
        (61.7, 276.6, 650.8, 503.8),
        Image.Resampling.BICUBIC,
    )
    patch = Image.new("L", base.size)
    footprint = [
        (25, 15),
        (483, 15),
        (457, 50),
        (437, 90),
        (437, 157),
        (460, 199),
        (416, 226),
        (405, 248),
        (178, 248),
        (24, 248),
    ]
    ImageDraw.Draw(patch).polygon(
        [(x * width / 680, y * height / 263) for x, y in footprint], fill=255
    )
    composite = Image.composite(
        art, base.convert("RGB"), patch.filter(ImageFilter.GaussianBlur(5.0))
    )
    composite.putalpha(base.getchannel("A"))
    composite.save(TEXTURES / "backplate-cn.png", optimize=True)


if __name__ == "__main__":
    main()
