"""Prepare the official, product-specific printed details. Run once before building.
The raw original ROG China gallery renders are acquired in an ignored work directory.
"""

import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name("display_storage_art")
CACHE = ROOT / "work/miku-display"
MONITOR = "https://dlcdnwebimgs.asus.com.cn/gain/"
SSD = MONITOR
ARION_PAIR = "DEF8BD3A-821A-4512-90ED-607E8DB4FCBD"


def gallery(name, url):
    path = CACHE / f"{name}.png"
    if not path.exists():
        path.write_bytes(
            urllib.request.urlopen(
                urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}),
                timeout=40,
            ).read()
        )
    return Image.open(path).convert("RGB")


def crop(img, bounds, size=None):
    factor = img.width / 640
    native = img.crop(tuple(round(v * factor) for v in bounds))
    return native if size is None else native.resize(size, Image.Resampling.LANCZOS)


def perspective(img, corners, size):
    # Top left, bottom left, bottom right, top right, in gallery thumbnail coordinates.
    factor = img.width / 640
    pts = tuple(v * factor for p in corners for v in p)
    return img.transform(size, Image.Transform.QUAD, pts, Image.Resampling.BICUBIC)


def save(img, name):
    img.save(OUT / name, quality=92, optimize=True, subsampling=0)


def main():
    OUT.mkdir(exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    face = gallery("cnm0", MONITOR + "3E815048-F2A1-4BF7-BD89-7DD5BE76CA95")
    reverse = gallery("cnm1", MONITOR + "0259E08A-9015-41FE-AF88-69E35EF4E070")
    # Preserve the domestic dual-character screen at source density.
    save(crop(face, (31, 132, 608, 456)), "xg27-duo-screen.jpg")
    icon = np.array(crop(face, (304, 458, 336, 476), (128, 72)))
    alpha = np.clip(
        (icon[:, :, 1].astype(float) - icon[:, :, 0] - 8) * 5, 0, 255
    ).astype("uint8")
    rgba = Image.new("RGBA", (128, 72), "#44c4b4")
    rgba.putalpha(Image.fromarray(alpha))
    rgba.save(OUT / "xg27-chin.png")
    mast = np.array(crop(reverse, (307, 237, 338, 324), (118, 340)))
    alpha = np.clip((mast[:, :, 0].astype(float) - 75) * 3.6, 0, 255).astype("uint8")
    rgba = Image.new("RGBA", (118, 340), "#c7d3c6")
    rgba.putalpha(Image.fromarray(alpha))
    rgba.save(OUT / "xg27-mast.png")
    back = crop(reverse, (23, 99, 613, 449))
    sample_width = round(45 * back.width / 1536)
    ar = np.array(back)
    for row in range(ar.shape[0]):
        y = row / back.height * 350 + 99
        # Fill the pivot disk and the pictured mast only. Keep the embossed outer fields.
        radius = 94
        half = (max(0, radius**2 - (y - 260) ** 2)) ** 0.5
        if y > 211:
            half = max(half, 38)
        if half < 0.1:
            continue
        left, right = 320 - half, 320 + half
        x0, x1 = [round((x - 23) / 590 * back.width) for x in (left, right)]
        samples = np.concatenate(
            (
                ar[row, max(0, x0 - sample_width) : x0],
                ar[row, x1 + 1 : x1 + 1 + sample_width],
            )
        )
        neutral = np.median(samples.min(axis=1))
        ar[row, x0:x1] = [neutral, neutral, neutral + 1]
    save(Image.fromarray(ar), "xg27-back.jpg")
    top = gallery("cnm7", MONITOR + "D83F8ADE-D1A7-43DA-8E7E-AA92B84610CD")
    base = Image.new("RGB", (640, 480), "#343439")
    strip = crop(top, (250, 264.7, 382.6, 286.6), (558, 88)).rotate(180)
    base.paste(strip, (41, 368))
    save(base, "xg27-base.jpg")
    storage = gallery("cna2", SSD + ARION_PAIR)
    save(
        perspective(
            storage, [(119, 180), (119, 581), (273, 568), (273, 166)], (578, 1504)
        ),
        "arion-01.jpg",
    )
    save(
        perspective(
            storage, [(359, 117), (359, 526), (516, 541), (516, 133)], (589, 1530)
        ),
        "arion-miku.jpg",
    )
    save(
        perspective(
            storage, [(146, 138), (125, 163), (269, 150), (259, 133)], (320, 76)
        ),
        "arion-prism.jpg",
    )
    # The China overview, unlike the shared global gallery, depicts both chibi characters on the strap.
    cn = "https://dlcdnwebimgs.asus.com.cn/files/media/202507/45fe2a7b-a2f2-43d3-9e2f-7d8cc57e9db7/"
    full = Image.new("RGB", (790, 954))
    for i in range(3):
        path = CACHE / f"cnar-{16 + i}.jpg"
        if not path.exists():
            path.write_bytes(
                urllib.request.urlopen(cn + f"{17 + i}.jpg", timeout=30).read()
            )
        full.paste(Image.open(path).convert("RGB"), (0, 318 * i))
    save(
        full.crop((204, 530, 247, 674)).resize((172, 576), Image.Resampling.LANCZOS),
        "arion-strap-front.jpg",
    )
    # The mainland reverse of the strap is not pictured. Give the reverse a plain woven finish.


if __name__ == "__main__":
    main()
