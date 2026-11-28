"""Separate the printed surfaces from the manufacturer's orthographic ROG gallery views.

Usage: python3 scripts/model/prepare-astral-prints.py /path/to/reference-cache
Pillow is required. Source images are cached outside the published model. Front and
rear UV images are upright as viewed in the gallery (I/O bracket at left on both).
Illustration and product markings as printed on the card: Art by Hanasa © CFM.
Product photography: ASUS ROG.
"""

from io import BytesIO
from pathlib import Path
from sys import argv
from urllib.request import Request, urlopen

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUTPUT = Path(__file__).resolve().parent / "textures"
SOURCES = {
    "back": "C0B92DF4-34D9-4163-A289-2C0A87D9D7FB",
    "front": "44231A0F-7C2A-4644-9A83-A19AA5CB6297",
    "side": "AFFA1D30-787F-4473-A70A-3074541EA0F6",
}
GALLERY = "https://rog.asus.com/graphics-cards/graphics-cards/rog-astral/rog-astral-rtx5080-o16g-hatsune-miku-edition/gallery/"


def source(name, cache):
    target = cache / (name + ".png")
    if not target.is_file():
        url = "https://dlcdnwebimgs.asus.com/gain/" + SOURCES[name]
        request = Request(
            url, headers={"User-Agent": "ROG-gallery-texture-reference/1.0"}
        )
        with urlopen(request, timeout=30) as response:
            payload = response.read()
        with Image.open(BytesIO(payload)) as original:
            original.save(target)
    with Image.open(target) as original:
        if original.size != (2400, 2400):
            raise ValueError(f"{target}: expected 2400 × 2400 orthographic source")
        return original.convert("RGBA")


def mask(size, mode="black"):
    return Image.new("L", size, mode)


def polygon(size, points):
    alpha = mask(size)
    ImageDraw.Draw(alpha).polygon(points, fill=255)
    return alpha


def cropped_print(image, alpha):
    result = image.copy()
    result.putalpha(ImageChops.multiply(image.getchannel("A"), alpha))
    return result


def output(image, name, maximum):
    image.thumbnail(maximum, Image.Resampling.LANCZOS)
    # Premultiplication clears RGB outside the silhouette and avoids colored seams
    # under linear texture sampling at low mip levels.
    image = image.convert("RGBa").convert("RGBA")
    image.save(OUTPUT / name, optimize=True)


def native_print(source_image, reference_alpha, source_bounds):
    # The stencil was traced in a reduced orthographic preview. Sample the ink
    # directly from the original pixels; interpolation only affects its boundary.
    native = source_image.crop(source_bounds)
    stencil = reference_alpha.resize(native.size, Image.Resampling.LANCZOS)
    return cropped_print(native, stencil)


def backplate(back):
    # Work in a registered reference frame where screw positions and the two metal
    # rail outlines can be checked before mapping it to the fabricated card.
    ref = back.crop((100, 730, 2340, 1610)).resize(
        (1875, 737), Image.Resampling.LANCZOS
    )
    scale = 1.5
    alpha = mask(ref.size)
    draw = ImageDraw.Draw(alpha)

    def points(coords):
        return [(round(x * scale), round(y * scale)) for x, y in coords]

    def box(x0, y0, x1, y1):
        return tuple(round(n * scale) for n in (x0, y0, x1, y1))

    outline = [
        (6, 34),
        (34, 8),
        (1218, 8),
        (1248, 39),
        (1248, 457),
        (1225, 486),
        (864, 486),
        (856, 475),
        (856, 438),
        (852, 433),
        (785, 433),
        (778, 440),
        (778, 474),
        (772, 483),
        (718, 486),
        (32, 486),
        (6, 458),
    ]
    draw.polygon(points(outline), fill=255)
    # Physical rear fan, ventilation windows, die cutout and X retainer have their
    # own geometry and must not be painted over the rotating or recessed parts.
    draw.ellipse(box(838, 65, 1209, 431), fill=0)
    draw.polygon(
        points(
            [
                (1151, 56),
                (1179, 35),
                (1202, 56),
                (1207, 135),
                (1193, 113),
                (1175, 91),
                (1149, 72),
            ]
        ),
        fill=0,
    )
    draw.polygon(
        points(
            [
                (1186, 424),
                (1198, 394),
                (1210, 371),
                (1208, 430),
                (1191, 449),
                (1154, 450),
                (1168, 440),
            ]
        ),
        fill=0,
    )
    draw.polygon(
        points(
            [
                (285, 98),
                (327, 98),
                (346, 137),
                (423, 137),
                (444, 99),
                (484, 99),
                (459, 166),
                (459, 289),
                (484, 359),
                (440, 360),
                (422, 321),
                (346, 321),
                (326, 360),
                (285, 360),
                (309, 292),
                (309, 166),
            ]
        ),
        fill=0,
    )
    for x, y, r in [
        (30, 457, 9),
        (136, 30, 5),
        (555, 30, 5),
        (804, 30, 5),
        (275, 457, 5),
        (560, 457, 5),
        (805, 136, 14),
        (805, 326, 14),
        (1220, 37, 13),
        (1220, 458, 13),
    ]:
        draw.ellipse(box(x - r, y - r, x + r, y + r), fill=0)
    # Only the source frame itself is present at the photograph boundary.
    stencil = alpha.filter(ImageFilter.GaussianBlur(0.48)).crop(box(5, 6, 1250, 487))
    result = native_print(back, stencil, (110, 741, 2340, 1602))
    output(result, "backplate.png", result.size)


def frontprint(front):
    ref = front.crop((112, 638, 2328, 1500)).resize(
        (1250, 486), Image.Resampling.LANCZOS
    )
    alpha = mask(ref.size)
    draw = ImageDraw.Draw(alpha)
    # Artwork whose dark label has a printed edge.
    draw.polygon([(375, 62), (477, 62), (493, 79), (389, 79)], fill=255)
    # Gaps in the calibrated masks reveal the modeled rail, screw seats and fins.
    # Keep the pink annulus, including the fine black glyphs within the pink ink.
    pink = mask(ref.size)
    for y in range(ref.height):
        for x in range(ref.width):
            r, g, b, _ = ref.getpixel((x, y))
            circle = ((x - 1023) / 1.0) ** 2 + ((y - 241) / 1.0) ** 2
            rail = x >= 712 and (y < 63 or x > 1172 or y > 351 and x > 1117)
            ring = 178**2 < circle < 228**2 and x > 816
            if (rail or ring) and r > 65 and r > g * 1.7 and b > g * 1.45:
                pink.putpixel((x, y), 255)
            caption = 55 <= x <= 509 and 439 <= y <= 457
            if caption and (g - r > 13 or b - r > 14):
                alpha.putpixel((x, y), 255)
    # Fill small internal breaks in the annular glyphs; retain source colors there.
    ring_zone = mask(ref.size)
    ImageDraw.Draw(ring_zone).ellipse((814, 30, 1233, 451), fill=255)
    ring_fill = ImageChops.multiply(
        pink.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9)),
        ring_zone,
    )
    alpha = ImageChops.lighter(alpha, ImageChops.lighter(pink, ring_fill))
    # Angular turquoise line work beside the right fan.
    graphic = polygon(
        ref.size,
        [
            (743, 349),
            (756, 329),
            (795, 308),
            (813, 376),
            (894, 436),
            (958, 456),
            (793, 460),
            (729, 384),
        ],
    )
    selected = mask(ref.size)
    for y in range(307, 461):
        for x in range(720, 961):
            r, g, b, _ = ref.getpixel((x, y))
            if g > 105 and g - r > 51 and b - r > 42 and (g + b) / 2 - r > 69:
                selected.putpixel((x, y), 255)
    alpha = ImageChops.lighter(alpha, ImageChops.multiply(graphic, selected))
    native_bounds = (119, 642, 2326, 1493)
    stencil = alpha.crop((4, 2, 1249, 482))
    result = native_print(front, stencil, native_bounds)
    # Determine the small lower-rail letters at native pitch too. The dot-matrix
    # legend and illustration credit are only several source pixels high.
    caption_box = (90, 773, 898, 808)
    r, g, b, _ = result.crop(caption_box).split()
    teal = ImageChops.lighter(
        ImageChops.subtract(g, r).point(lambda value: 255 if value > 13 else 0),
        ImageChops.subtract(b, r).point(lambda value: 255 if value > 14 else 0),
    )
    native_alpha = result.getchannel("A")
    native_alpha.paste(teal, caption_box)
    result.putalpha(native_alpha)
    output(result, "front-print.png", result.size)


def hub(front, x, name):
    # Keep the printed face. Anodized rim and raised hub are separate 3D meshes.
    y = 1068
    radius = 96
    texture = front.crop((x - radius, y - radius, x + radius, y + radius))
    alpha = mask(texture.size)
    ImageDraw.Draw(alpha).ellipse((0, 0, 2 * radius - 1, 2 * radius - 1), fill=255)
    output(
        cropped_print(texture, alpha.filter(ImageFilter.GaussianBlur(0.45))),
        name,
        (192, 192),
    )


def sideprint(side):
    # The underside of this strip is the front-fan face; its top faces the fin stack.
    ref = side.crop((177, 1264, 2310, 1396)).resize(
        (1600, 99), Image.Resampling.LANCZOS
    )
    alpha = polygon(
        ref.size, [(0, 7), (784, 7), (871, 89), (899, 89), (899, 96), (0, 96)]
    )
    right = polygon(ref.size, [(812, 1), (1578, 1), (1574, 32), (845, 32)])
    result = native_print(
        side, ImageChops.lighter(alpha, right), (177, 1264, 2310, 1396)
    )
    output(result, "side-rail.png", result.size)


def main():
    if len(argv) != 2:
        raise SystemExit("Usage: python3 prepare-astral-prints.py REFERENCE_CACHE")
    cache = Path(argv[1])
    cache.mkdir(exist_ok=True, parents=True)
    OUTPUT.mkdir(exist_ok=True, parents=True)
    front = source("front", cache)
    backplate(source("back", cache))
    frontprint(front)
    hub(front, 484, "hub-rog.png")
    hub(front, 1925, "hub-01.png")
    sideprint(source("side", cache))


if __name__ == "__main__":
    main()
