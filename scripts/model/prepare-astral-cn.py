"""Register the two printed characters of the mainland Astral card on its modeled backplate.

Run after prepare-astral-prints.py, optionally passing a reference-cache directory.
Mainland overview panels 7 and 10 define the printed layout. The lower strip in
the straight-on image is occluded by a second card. Two registered editions of
the campaign illustration supply original higher-resolution character detail.
All retaining holes, fan apertures and the large right-hand fan remain geometric.
"""

import hashlib
import sys
from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

BASE = "https://dlcdnwebimgs.asus.com.cn/files/media/202507/f3ec70dc-f5a6-412b-9fbb-4ef0bfdeda45/"
TEXTURES = Path(__file__).with_name("textures")


def cached_source(path, url, digest, referer):
    if path.is_file():
        data = path.read_bytes()
    else:
        request = Request(
            url, headers={"User-Agent": "Mozilla/5.0", "Referer": referer}
        )
        with urlopen(request, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected source bytes for {path.name}")
    if not path.is_file():
        path.write_bytes(data)
    with Image.open(BytesIO(data)) as image:
        return image.convert("RGB")


def panel(number, cache):
    digests = {
        7: "8186ca8bf3e8a73e81bd8e0fcd81d9216831445b88375188cc38b9be3b6092ef",
        10: "9d4ae8dede3f67c8ffd54e04e81d35a3a12cd60abd7d1d3832317816d1babe46",
    }
    name = f"{number}.jpg"
    return cached_source(
        cache / name, BASE + name, digests[number], "https://rog.asus.com.cn/"
    )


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


# The two 5333×3333 Hanasa / ROG campaign artworks show the same figures on
# different backgrounds. Their published attribution and original post are in
# https://www.bilibili.com/opus/1135770836956872736 and
# https://weibo.com/1737755501/PAAEFz9wY. Each figure was registered separately
# against the actual mainland card (117–139 SIFT inliers per registration).
# Matrix coefficients map source pixels to the card's 1600×618 reference UV.
ART_FILES = (
    (
        "057f2eb0b3e8ebd22b64e832990c183c14408092",
        "f62f6ff9f0ebbbc458047074849638a8ecc991a85d332f1a78b629ffffae9dc7",
    ),
    (
        "ea3b4e381e46bca093d329ae3ce734c314408092",
        "cbf28834d5f7799a7c4e9e049cdf729047606039644851944a15d7447a10d531",
    ),
)
FIGURES = (
    (
        (53, 35, 552, 597),
        ((0.184900, 0.000995, -150.331), (-0.000998, 0.184990, -59.583)),
        ((0.185626, 0.011502, -41.998), (-0.012267, 0.186223, -36.454)),
    ),
    (
        (507, 30, 1053, 594),
        ((0.188757, 0.001589, 245.890), (-0.001435, 0.188118, -95.334)),
        ((0.183820, -0.005439, 148.148), (0.005804, 0.183261, -115.242)),
    ),
)


def artwork(asset_id, digest, cache):
    name = asset_id + ".jpg"
    image = cached_source(
        cache / name,
        "https://i0.hdslb.com/bfs/new_dyn/" + name,
        digest,
        "https://www.bilibili.com/",
    )
    if image.size != (5333, 3333):
        raise ValueError(f"Unexpected artwork dimensions for {asset_id}")
    return image


def registered_region(image, matrix, bounds, size):
    # Pull just the subregion needed for this figure. Input art has ~5.3 pixels
    # for each reference pixel; use a Lanczos reduction before affine filtering.
    small = image.resize((2667, 1667), Image.Resampling.LANCZOS)
    source_to_reference = np.vstack((matrix, (0, 0, 1)))
    left, top, right, bottom = bounds
    output_to_reference = np.array(
        [
            [(right - left) / size[0], 0, left],
            [0, (bottom - top) / size[1], top],
            [0, 0, 1],
        ]
    )
    inverse = (
        np.diag([small.width / image.width, small.height / image.height, 1])
        @ np.linalg.inv(source_to_reference)
        @ output_to_reference
    )
    return small.transform(
        size, Image.Transform.AFFINE, inverse[:2].flatten(), Image.Resampling.BICUBIC
    )


def color_array(image):
    return np.asarray(image, dtype=np.float32)


def refine_characters(card, cache):
    artwork_a, artwork_b = (
        artwork(asset_id, digest, cache) for asset_id, digest in ART_FILES
    )
    scale = card.width / 1600
    for bounds, first, second in FIGURES:
        local = tuple(round(x * scale) for x in bounds)
        original = card.crop(local)
        a = registered_region(artwork_a, first, bounds, original.size)
        b = registered_region(artwork_b, second, bounds, original.size)
        # Consensus excludes both wallpaper backgrounds and material hidden by
        # the bracket. The actual card print independently gates the result.
        lowpass = ImageFilter.GaussianBlur(2.2 * scale)
        primary, alternate, product = [
            color_array(i.filter(lowpass)) for i in (a, b, original)
        ]
        pair_error = np.max(abs(primary - alternate), axis=2)
        card_error = np.max(abs(primary - product), axis=2)
        weight = np.clip((60 - pair_error) / 37, 0, 1) * np.clip(
            (83 - card_error) / 46, 0, 1
        )
        matte = Image.fromarray((weight * 255).astype("uint8"))
        matte = matte.filter(ImageFilter.MinFilter(3)).filter(
            ImageFilter.GaussianBlur(0.7 * scale)
        )
        # Taper the boundary of each registered region into the hardware plate.
        feather = Image.new("L", original.size)
        ImageDraw.Draw(feather).rectangle(
            (8, 8, original.width - 9, original.height - 9), fill=255
        )
        matte = ImageChops.multiply(
            matte, feather.filter(ImageFilter.GaussianBlur(4 * scale))
        )
        # The source restores ink edges and fine image structure. The low-frequency
        # colour of the actual card controls the original lighting / metallic tint.
        broad = ImageFilter.GaussianBlur(7 * scale)
        corrected = (
            color_array(a)
            + color_array(original.filter(broad))
            - color_array(a.filter(broad))
        )
        restored = Image.fromarray(np.clip(corrected, 0, 255).astype("uint8"))
        card.paste(restored, local, matte)


def main():
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("work/astral-hd")
    cache.mkdir(exist_ok=True, parents=True)
    source = panel(7, cache)
    lower = register_lower(panel(10, cache))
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
    refine_characters(composite, cache)
    composite.putalpha(base.getchannel("A"))
    composite.save(TEXTURES / "backplate-cn.png", optimize=True)


if __name__ == "__main__":
    main()
