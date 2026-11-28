"""Prepare the ROG Strix Arion enclosure and strap prints. Run once before building.
The raw original ROG China gallery renders are acquired in an ignored work directory.
"""

import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name("display_storage_art")
CACHE = ROOT / "work/miku-display"
SSD = "https://dlcdnwebimgs.asus.com.cn/gain/"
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
