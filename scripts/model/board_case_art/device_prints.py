"""Register the collection's official Apple/Nintendo front views and Nintendo HK shell prints."""

from pathlib import Path
from urllib.request import urlopen
from io import BytesIO
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parent
source = out.parents[2] / "public" / "devices"


def img(n):
    return Image.open(source / n).convert("RGB")


def crop(i, ref, rect):
    return i.crop(
        tuple(
            round(k * (i.width / ref[0] if j % 2 == 0 else i.height / ref[1]))
            for j, k in enumerate(rect)
        )
    )


def save(i, n):
    i.save(out / n, quality=95, optimize=True, subsampling=0)


def fetch(name, url):
    p = Path("work/board-case") / (name + ".png")
    return (
        Image.open(p)
        if p.exists()
        else Image.open(BytesIO(urlopen(url, timeout=30).read()))
    ).convert("RGB")


def mask(alpha, name):
    a = Image.fromarray(np.clip(alpha, 0, 255).astype("uint8"))
    outimg = Image.new("RGBA", a.size, "white")
    outimg.putalpha(a)
    outimg.save(out / name, optimize=True)


def main():
    ns = img("nintendo-switch-oled.jpg")
    save(crop(ns, (650, 365), (119, 69, 531, 299)), "oled-display.jpg")
    arr = np.asarray(crop(ns, (650, 365), (255, 111, 403, 257)), dtype=float)
    alpha = (arr.min(axis=2) - 223) * 16
    mask(alpha, "oled-insignia.png")
    phone = img("iphone-17-pro-orange.jpg")
    save(crop(phone, (523, 650), (229, 100, 475, 638)), "iphone-display.jpg")
    # Extract the tone-on-tone rear logo by subtracting interpolated anodized-aluminium
    # shading at the two edges. This preserves even the detached leaf and the bite.
    a = np.asarray(crop(phone, (523, 650), (139, 403, 203, 486)), dtype=float)[:, :, 1]
    bg = a[:, :2].mean(axis=1, keepdims=True) * (1 - np.linspace(0, 1, a.shape[1])) + a[
        :, -2:
    ].mean(axis=1, keepdims=True) * np.linspace(0, 1, a.shape[1])
    mask((bg - a - 2.7) * 27, "apple-insignia.png")
    tablet = img("ipad-pro-m5-space-black.jpg")
    save(crop(tablet, (549, 650), (105, 46, 532, 604)), "ipad-display.jpg")
    base = "https://www.nintendo.com/hk/hardware/switch2/"
    front = fetch("ns2-front", base + "specs/assets/img/body_switcher_img01.png")
    scaled = tuple(
        c
        for x, y in [(198.6, 47.7), (198.6, 263.9), (488.7, 363.4), (488.7, 147.0)]
        for c in (x * front.width / 700, y * front.height / 401)
    )
    # Replace the small red tech-spec leader at the left edge with interpolated
    # neighbouring scanlines, leaving the rest of the launch screen untouched.
    screen = np.array(
        front.transform(
            (960, 540), Image.Transform.QUAD, scaled, Image.Resampling.BICUBIC
        )
    )
    for y in range(245, 294):
        fraction = (y - 244) / 50
        screen[y, :63] = screen[244, :63] * (1 - fraction) + screen[294, :63] * fraction
    save(Image.fromarray(screen), "switch2-display.jpg")
    rear = fetch(
        "ns2-reardark", base + "assets/img/modal-more/block-portable-before-back.png"
    )
    symbol = np.asarray(crop(rear, (700, 387), (294, 108, 406, 208)), dtype=float)[
        :, :, 1
    ]
    mask((symbol - 59) * 5, "switch2-insignia.png")
    marks = np.asarray(crop(rear, (700, 387), (80, 102, 100, 276)), dtype=float)[
        :, :, 1
    ]
    mask((53 - marks) * 16, "switch2-regulatory.png")


if __name__ == "__main__":
    main()

if __name__ == "__main__":
    from PIL import ImageDraw, ImageFont

    im = Image.new("RGBA", (512, 256), (255, 255, 255, 0))
    d = ImageDraw.Draw(im)
    for f in (
        "/System/Library/Fonts/Helvetica.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        if Path(f).exists():
            font = ImageFont.truetype(f, 81)
            break
    for k, letter in enumerate("ABXYC"):
        tx = (k % 4) * 128 + 64
        ty = (k // 4) * 128 + 64
        bx = d.textbbox((0, 0), letter, font=font)
        d.text(
            (tx - (bx[0] + bx[2]) / 2, ty - (bx[1] + bx[3]) / 2),
            letter,
            font=font,
            fill="white",
        )
    im.save(out / "joycon-lettering.png", optimize=True)
