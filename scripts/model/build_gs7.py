"""Build the ROG GS7 mainland lenticular edition from the official side elevations.

Run with numpy, Pillow and shapely>=2.1. Product geometry is estimated from
photography. The GLB includes both printed lenticular frames as material variants.
"""

from pathlib import Path
from urllib.request import urlopen
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Point, Polygon, box as rect
from shapely import union_all

from gltf_mesh import Model, box, chamfer_box, decal, plate, xz_top

ROOT = Path(__file__).resolve().parents[2]
ART = Path(__file__).with_name("router-art")
GALLERY = "https://dlcdnwebimgs.asus.com.cn/gain/"
DETAIL = "https://dlcdnwebimgs.asus.com.cn/files/media/202507/606b7a23-bac3-47a2-9e24-cbf37fa7fbe5/"
m = Model()


def load_image(url):
    return Image.open(BytesIO(urlopen(url, timeout=40).read())).convert("RGB")


def prints():
    ART.mkdir(exist_ok=True)
    if all(
        (ART / (name + ".jpg")).is_file()
        for name in ["face", "miku", "roji", "reverse"]
    ):
        return
    front = load_image(GALLERY + "64362ECF-230C-478B-B28F-7A1400BCFBC6")
    front.crop((276, 85, 511, 739)).save(ART / "face.jpg", quality=94)
    reverse = load_image(GALLERY + "2FCB4F41-B9D2-4983-8D0F-8AE6C70989D4")
    # Gallery returns an 800 × 768 image for this right-side elevation.
    reverse.crop((169, 135, 679, 705)).save(ART / "reverse.jpg", quality=94)
    side = load_image(GALLERY + "3DCB87DC-E135-452C-B5AC-E0FB20A9D3B1").resize(
        (820, 820), Image.Resampling.LANCZOS
    )
    side.crop((193, 144, 718, 734)).save(ART / "miku.jpg", quality=96)
    stack = Image.new("RGB", (790, 2262))
    stack.paste(load_image(DETAIL + "GS7_03.jpg"))
    stack.paste(load_image(DETAIL + "GS7_04.jpg"), (0, 1131))
    roji = stack.crop((0, 977, 790, 1365))
    # Four corners register the alternate artwork onto the physical diagonal card.
    a, b = [], []
    for (x, y), (u, v) in zip(
        [(213, 622), (674, 161), (692, 325), (306, 707)],
        [(115, 40), (736, 40), (642, 165), (116, 165)],
    ):
        a.extend(
            [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        )
        b.extend([u, v])
    coeff = np.linalg.solve(a, b)
    alternate = roji.transform(
        (820, 820), Image.Transform.PERSPECTIVE, coeff, Image.Resampling.BICUBIC
    )
    mask = Image.new("L", (820, 820))
    ImageDraw.Draw(mask).polygon(
        [(213, 622), (674, 161), (692, 161), (692, 325), (306, 707), (213, 707)],
        fill=255,
    )
    side.paste(alternate, mask=mask.filter(ImageFilter.GaussianBlur(0.5)))
    side.crop((193, 144, 718, 734)).save(ART / "roji.jpg", quality=96)


def build():
    prints()
    dark = m.material("Graphite injection moulding", "292c31", 0.13, 0.5)
    edge = m.material("Polished graphite chamfers", "454a50", 0.48, 0.29)
    black = m.material("Recessed shell", "111417", 0.20, 0.54)
    metal = m.material("Jack shielding", "686c72", 0.72, 0.35)
    gold = m.material("Contact springs", "c6a664", 0.64, 0.37)
    pink = m.material("ROG magenta", "ed287b", 0.12, 0.34)
    teal = m.material("Status turquoise", "39dbd4", 0.08, 0.34, glow=[0.08, 0.32, 0.28])

    def texture(name, file):
        return m.material(name, "ffffff", 0.04, 0.57, ART / f"{file}.jpg")

    mint = texture("Lenticular print - Hatsune Miku", "miku")
    scarlet = texture("Lenticular print - RO Ji", "roji")

    def group(n, mat):
        return m.groups[n][mat]

    # X spans the broad side, Y is vertical; the front status strip faces -X.
    left = lambda u, v, d: (-d, v, u)
    right = lambda u, v, d: (d, v, -u)
    rear = lambda u, v, d: (-u, v, -d)
    profile = chamfer_box(-1.00, -1.045, 1.00, 1.045, 0.035)
    # Recess the two banks of vents so an oblique view sees the grille's
    # thickness, the centre spine and shadowed internal heat spreaders.
    roof_cut = rect(-0.878, 0.976, 0.917, 1.052)
    plate(group("Outer enclosure", dark), profile.difference(roof_cut), -0.436, 0.436)
    tray = rect(-0.878, -0.436, 0.917, 0.436)
    holes = []
    for x in np.linspace(-0.828, 0.866, 55):
        for z0, z1 in [(-0.333, -0.017), (0.017, 0.333)]:
            holes.append(chamfer_box(x - 0.009, z0, x + 0.009, z1, 0.005))
    plate(
        group("Top punched cooling deck", edge),
        tray.difference(union_all(holes)),
        1.026,
        1.045,
        xz_top,
    )
    plate(group("Dark intake plenum", black), tray, 0.975, 0.984, xz_top)
    for z in (0.105, 0.23, -0.105, -0.23):
        box(
            group("Heat spreader crests", metal),
            -0.87,
            0.983,
            z - 0.005,
            0.91,
            1.002,
            z + 0.005,
        )
    for sign in (-1, 1):
        box(
            group("Vented cover return", edge),
            -0.878,
            0.975,
            sign * 0.427 - 0.009,
            0.917,
            1.032,
            sign * 0.427 + 0.009,
        )
    for axes in [lambda x, y, z: (x, y, z), rear]:
        plate(
            group("Stepped side surround", edge),
            profile.buffer(-0.006),
            0.435,
            0.459,
            axes,
        )
        plate(
            group("Deckled cover bevel", black),
            profile.buffer(-0.027),
            0.459,
            0.479,
            axes,
        )

    def panel(n, mat, axes, x0, y0, x1, y1, d):
        decal(
            group(n, mat),
            [axes(x0, y1, d), axes(x0, y0, d), axes(x1, y0, d), axes(x1, y1, d)],
        )

    panel(
        "Optical side window",
        mint,
        lambda x, y, z: (x, y, z),
        -0.91,
        -0.990,
        0.95,
        0.991,
        0.480,
    )
    m.variants = {mint: {"RO Ji": scarlet, "Hatsune Miku": mint}}
    panel(
        "Screened dual silhouette",
        texture("Dual silhouette and cooling grille", "reverse"),
        rear,
        -0.94,
        -0.985,
        0.90,
        0.98,
        0.480,
    )
    nose = chamfer_box(-0.435, -1.043, 0.434, 1.041, 0.041)
    plate(group("Front fascia bevel", edge), nose, 0.982, 1.012, left)
    plate(group("Front status plate", dark), nose.buffer(-0.014), 1.012, 1.02, left)
    panel(
        "Pixel character pair and ROG insignia",
        texture("Front pixel signatures", "face"),
        left,
        -0.404,
        -1.007,
        0.347,
        0.994,
        1.0205,
    )
    for i in range(4):
        plate(
            group("Indicator light bars", teal),
            rect(0.338, -0.628 + i * 0.084, 0.377, -0.622 + i * 0.084),
            1.019,
            1.024,
            left,
        )
    # Rear grill and connector openings follow the mainland rear elevation (4+5 ports).
    grille = chamfer_box(-0.430, -1.04, 0.430, 1.04, 0.035)
    cutouts = [
        rect(-0.373 + i * 0.044, -0.986, -0.35 + i * 0.044, 0.988) for i in range(18)
    ]
    plate(
        group("Rear vertical cooling louvers", edge),
        grille.difference(union_all(cutouts)),
        0.99,
        1.005,
        right,
    )
    plate(
        group("Connector and intake backing", black),
        grille.buffer(-0.012),
        0.964,
        0.980,
        right,
    )

    def jack(u, v):
        outer = chamfer_box(u - 0.061, v - 0.062, u + 0.061, v + 0.062, 0.007)
        inner = Polygon(
            [
                (u - 0.046, v - 0.024),
                (u - 0.024, v - 0.024),
                (u - 0.024, v - 0.042),
                (u + 0.024, v - 0.042),
                (u + 0.024, v - 0.024),
                (u + 0.046, v - 0.024),
                (u + 0.046, v + 0.041),
                (u - 0.046, v + 0.041),
            ]
        )
        plate(
            group("RJ45 metal cages", metal),
            outer.difference(inner),
            1.005,
            1.018,
            right,
        )
        plate(group("RJ45 wells", black), inner, 0.995, 1.009, right)
        for i in range(8):
            c = u - 0.037 + i * 0.010
            plate(
                group("Ethernet jack contacts", gold),
                rect(c, v + 0.018, c + 0.004, v + 0.038),
                1.009,
                1.011,
                right,
            )
        plate(
            group("Link indicators", teal),
            rect(u - 0.052, v + 0.048, u - 0.033, v + 0.054),
            1.017,
            1.019,
            right,
        )

    for col, rows in enumerate([4, 5]):
        for row in range(rows):
            jack(-0.12 + col * 0.141, 0.164 - row * 0.145)
    for cy, r, mat in [(-0.714, 0.052, edge), (-0.846, 0.052, metal)]:
        ring = Point(0.021, cy).buffer(r, quad_segs=18)
        plate(
            group("Power switch and DC barrel", mat),
            ring.difference(ring.buffer(-0.012)),
            1.003,
            1.021,
            right,
        )
        plate(group("Socket recesses", black), ring.buffer(-0.012), 1.003, 1.014, right)
    usb = rect(-0.047, -0.617, 0.091, -0.567)
    plate(
        group("USB Type A socket", metal),
        usb.difference(usb.buffer(-0.008)),
        1.002,
        1.022,
        right,
    )
    plate(
        group("USB tongue", dark),
        rect(-0.037, -0.594, 0.083, -0.583),
        1.007,
        1.017,
        right,
    )
    plate(
        group("Rear collaboration tag", pink),
        rect(-0.218, -0.94, -0.181, -0.631),
        1.003,
        1.012,
        right,
    )
    for x in [-0.80, 0.80]:
        for z in [-0.323, 0.323]:
            box(
                group("Rubber feet", black),
                x - 0.112,
                -1.069,
                z - 0.058,
                x + 0.112,
                -1.039,
                z + 0.058,
            )
    # The rear USB connector has a floating insert and four exposed springs.
    for x in np.linspace(-0.021, 0.066, 4):
        plate(
            group("Gold USB spring pads", gold),
            rect(x - 0.006, -0.596, x + 0.006, -0.592),
            1.011,
            1.0176,
            right,
        )
    # Model the inner DC electrode separately from the outer socket.
    plate(
        group("DC centre electrode", metal),
        Point(0.021, -0.846).buffer(0.010),
        1.012,
        1.025,
        right,
    )
    trim = profile.buffer(-0.032)
    for axes in [lambda x, y, z: (x, y, z), rear]:
        plate(
            group("Polished twin cover reveals", edge),
            trim.difference(trim.buffer(-0.008)),
            0.478,
            0.481,
            axes,
        )
    m.write(
        ROOT / "public/models/miku-gs7.glb",
        title="ROG GS7 · RO姬 × 初音未来",
        credit="Geometry: SEKAI ZERO. Product and printed graphics: ASUS ROG China. Hatsune Miku: Crypton Future Media. Dimensions estimated from product imagery.",
    )


if __name__ == "__main__":
    build()
