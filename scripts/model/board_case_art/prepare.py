"""Derive print atlases from official ASUS China gallery orthographic photos. Run inside project's modelling venv."""

from io import BytesIO
from pathlib import Path
from re import findall
from urllib.request import Request, urlopen

from PIL import Image

OUT = Path(__file__).resolve().parent
CN = "https://rog.asus.com.cn/"
BOARD = (
    CN
    + "motherboards/rog-strix/rog-strix-x870e-h-gaming-wifi7-s-hatsune-miku-edition/gallery/"
)
CHASSIS = CN + "cases/rog-strix-helios-ii-hatsune-miku-edition/gallery/"


def get(url):
    return urlopen(
        Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=50
    ).read()


def picture(page, number, cache):
    path = Path("work/board-case") / cache
    if path.exists():
        return Image.open(path).convert("RGBA")
    ids = list(
        dict.fromkeys(
            findall(
                r'<img src="(https://dlcdnwebimgs.asus.com.cn/gain/[0-9A-F-]+)/w1000/h732" alt="ROG',
                get(page).decode(),
            )
        )
    )
    image = Image.open(BytesIO(get(ids[number]))).convert("RGBA")
    return image.crop(image.getbbox())


def save(im, name, size, bg="#1b1c20"):
    canvas = Image.new("RGBA", im.size, bg)
    canvas.alpha_composite(im)
    rgb = canvas.convert("RGB")
    if size is not None:
        rgb = rgb.resize(size, Image.Resampling.LANCZOS)
    rgb.save(OUT / name, quality=93, optimize=True, subsampling=0)


if __name__ == "__main__":
    # Keep each PCB face and connector legend at the native, tightly cropped
    # gallery resolution. Their silk-screened letters are only a few pixels wide.
    for page, i, cache, name, size in [
        (BOARD, 0, "board-cngallery-0.png", "board-front.jpg", None),
        (BOARD, 4, "board-cngallery-4.png", "board-back.jpg", None),
        (BOARD, 8, "board-cngallery-8.png", "ports.jpg", None),
        (CHASSIS, 4, "helios-cngallery-4.png", "chassis-front.jpg", (920, 2044)),
    ]:
        save(picture(page, i, cache), name, size)
    # The China-market specification diagram provides a square-on view of the
    # entire dual-character print, including Miku's outer twin-tail.
    orthographic = "https://dlcdnwebimgs.asus.com.cn/files/media/202507/674416c8-4769-4a9b-8f76-f8a95239030b/16.jpg"
    local = Path("work/board-case/poster16.jpg")
    im = Image.open(local if local.exists() else BytesIO(get(orthographic))).convert(
        "RGBA"
    )
    save(im.crop((194, 516, 549, 589)), "chassis-psu-print.jpg", (710, 146))
    im = picture(CHASSIS, 1, "helios-cngallery-1.png")
    for name, points in [
        ("chassis-strap-pink", [(179, 67), (199, 181), (240, 197), (215, 79)]),
        ("chassis-strap-teal", [(353, 98), (391, 242), (434, 258), (390, 110)]),
    ]:
        quad = tuple(
            c for x, y in points for c in (x * im.width / 635, y * im.height / 650)
        )
        stamp = im.transform(
            (100, 366), Image.Transform.QUAD, quad, Image.Resampling.BICUBIC
        )
        save(stamp, name + ".jpg", stamp.size)
    from PIL import ImageDraw

    fil = Image.new("RGBA", (512, 1024), (172, 177, 179, 255))
    draw = ImageDraw.Draw(fil)
    for row in range(171):
        for col in range(87):
            x = col * 6 + row % 2 * 3
            y = row * 6
            draw.ellipse((x, y, x + 3, y + 3), fill=(0, 0, 0, 0))
    fil.save(OUT / "chassis-filter.png", optimize=True)
    # The conventional right service hatch and GPU support prints are common to both
    # versions. Orthographic angles supplement the Chinese 3/4 shots only for these panels.
    sources = {
        5: "FEEEB784-981C-4408-BE6D-42B68D852378",
        6: "DFF60129-149B-41B2-B999-9EB6405C5528",
    }

    def global_photo(i):
        p = Path("work/board-case") / f"helios-{i}.png"
        if p.exists():
            return Image.open(p).convert("RGBA")
        im = Image.open(
            BytesIO(get("https://dlcdnwebimgs.asus.com/gain/" + sources[i]))
        ).convert("RGBA")
        return im.crop(im.getbbox())

    def region(im, reference, bounds):
        return im.crop(
            tuple(
                round(
                    v
                    * (
                        im.width / reference[0]
                        if j % 2 == 0
                        else im.height / reference[1]
                    )
                )
                for j, v in enumerate(bounds)
            )
        )

    side = global_photo(5)
    save(region(side, (526, 550), (67, 70, 337, 490)), "chassis-cable.jpg", (540, 840))
    side = global_photo(6)
    save(
        region(side, (522, 550), (289, 125, 361, 243)),
        "chassis-support.jpg",
        (180, 295),
    )
    save(
        region(side, (522, 550), (478, 28, 519, 517)),
        "chassis-side-upright.jpg",
        (120, 1360),
    )
