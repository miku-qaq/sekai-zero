"""Procedural millimetre-scale model of the ROG Strix Arion SSD enclosure.
Rebuild with numpy, Shapely 2.1 and the accompanying display_storage_art textures.
"""

from pathlib import Path

import numpy as np
from gltf_mesh import Model, box, chamfer_box, decal, lathe, plate
from shapely import affinity
from shapely.geometry import LineString, Polygon
from shapely.geometry import box as rectangle

ROOT = Path(__file__).resolve().parents[2]
ART = Path(__file__).with_name("display_storage_art")
MODELS = ROOT / "public/models"
CREDIT = "Fan-modeled exhibit by SEKAI / 00. Hardware design and gallery imagery: ASUS ROG. Art by Hanasa, © Crypton Future Media, INC. www.piapro.net."


def rounded(x0, y0, x1, y1, r):
    return rectangle(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=5)


def lead(mesh, points, width, z0, z1, axes=None):
    line = LineString(points).buffer(
        width / 2, cap_style="round", join_style="round", quad_segs=3
    )
    plate(mesh, line, z0, z1, **({"axes": axes} if axes else {}))


def arion():
    m = Model()

    def part(group, mat):
        return m.groups[group][mat]

    def mat(name, color, metal=0, rough=0.45, **kw):
        return m.material(name, color, metal, rough, **kw)

    pearl = mat("Moonlight White anodised aluminium", "eceeea", 0.57, 0.34)
    snow = mat("Pearl bevel", "f9f9f6", 0.5, 0.28)
    silver = mat("Machined metal lip", "abb2b4", 0.73, 0.29)
    black = mat("Recess shadow", "292b34", 0.22, 0.69)
    gun = mat("Bead-blasted spring hardware", "bcc4c6", 0.69, 0.32)
    pink = mat("Cerise ink", "e51f87", 0.15, 0.36)
    teal = mat("Protective teal TPU", "37cdb5", 0.05, 0.59)
    jade = mat("TPU rib highlights", "69e1ca", 0.05, 0.52)
    fabric = mat("Mint woven strap", "55c8ba", 0, 0.87)
    thread = mat("Sewn ivory binding", "e6f0e9", 0, 0.8)

    def printmat(name, filename, metal=0.22):
        return mat(name, "ffffff", metal, 0.42, texture=ART / filename)

    face = printmat("01 / equalizer printed front", "arion-01.jpg")
    portrait = printmat("Hanasa / Hatsune Miku etched back", "arion-miku.jpg")
    prism = printmat("Aura window pattern", "arion-prism.jpg")
    strap1 = printmat("Jacquard front lettering", "arion-strap-front.jpg", 0)
    # Native enclosure measures 124.5 × 47.7 × 10.9. Bumper and R-hook increase the exhibit envelope.
    pts = [
        (-23.85, -53.2),
        (-5.8, -62.25),
        (5.8, -62.25),
        (23.85, -53.1),
        (23.85, 53.5),
        (19.3, 61),
        (16, 62.25),
        (-10, 62.25),
        (-12, 61.2),
        (-23.85, 49),
    ]
    body = Polygon(pts)
    lumen = Polygon([(-18.8, 51.5), (-10.7, 58.8), (16.9, 58.8), (19.4, 53.9)])
    body = body.difference(lumen)
    plate(part("Machined chassis", pearl), body, -4.5, 4.5)
    plate(part("Bevelled front and rear lips", snow), body.buffer(-0.45), 4.5, 5.25)
    plate(part("Bevelled front and rear lips", snow), body.buffer(-0.48), -5.25, -4.5)
    plate(
        part("Polished carry slot wall", silver),
        lumen.buffer(0.6).difference(lumen),
        -4.8,
        4.87,
    )
    lens = Polygon([(-19.7, 46.9), (-13, 52), (17.7, 54), (20.2, 49.6)])
    for z in [5.31, -5.31]:
        plate(part("Prismatic light window surround", silver), lens.buffer(0.6), z, z)
        plate(
            part("Aura light window", prism),
            lens,
            z + (0.03 if z > 0 else -0.03),
            z + (0.03 if z > 0 else -0.03),
            uv=lambda x, y: ((x + 20) / 40, (54 - y) / 7),
        )
    skin = Polygon(
        [
            (-20.3, -50.8),
            (-3.2, -58.5),
            (-1.8, -58.5),
            (20.7, -50.2),
            (20.7, 45),
            (-20.3, 45),
        ]
    )
    for z, material in [(5.45, face), (-5.45, portrait)]:
        outward = 1 if z > 0 else -1
        plate(
            part("Recessed access-cover seam", silver),
            skin.buffer(0.48),
            z - outward * 0.14,
            z - outward * 0.1,
        )
        transform = (
            (lambda x, y, z: (x, y, z)) if z > 0 else (lambda x, y, z: (-x, y, -z))
        )
        shape = skin if z > 0 else affinity.scale(skin, xfact=-1, origin=(0, 0))
        plate(
            part("Front print" if z > 0 else "Rear print", material),
            shape,
            abs(z),
            abs(z),
            axes=transform,
            uv=lambda x, y: ((x + 20.3) / 41, (45 - y) / 104),
        )
    # Bumper hugs the outer sidewalls and leaves interruptions for USB and release access.
    enlarged = body.exterior.buffer(2.25, join_style="round", quad_segs=3)
    ring = enlarged.difference(Polygon(pts).buffer(-0.1))
    port_cut = rectangle(-5.4, -66, 5.4, -60)
    mid = ring.difference(port_cut)
    plate(part("Impact sleeve", teal), mid, -2.3, 2.3)
    for z, w in [(-5.55, -2.3), (2.3, 5.55)]:
        plate(part("Protective sleeve edges", teal), ring, z, w)
    for z in [5.51, -5.64]:
        lip = ring.buffer(-0.38).difference(ring.buffer(-0.85))
        plate(part("Soft protective lip", jade), lip, z, z + 0.12)

    # The TPU has a cut-through socket window on the terminal face of the housing.
    def port_axes(t, z, d):
        return (t, -62.25 - d, z)

    usbc = rounded(-4.8, -1.9, 4.8, 1.9, 1.7)
    plate(
        part("USB-C metal opening", silver),
        usbc.buffer(0.36),
        0.20,
        0.53,
        axes=port_axes,
    )
    plate(part("USB-C dark cavity", black), usbc, 0.53, 0.58, axes=port_axes)
    plate(
        part("USB-C centre tongue", gun),
        rounded(-3.25, -0.36, 3.25, 0.36, 0.27),
        0.59,
        0.66,
        axes=port_axes,
    )
    # Side ribs wrap the soft sleeve. Vary the end widths to follow the bevels.
    for side in [-1, 1]:

        def wall(u, v, d):
            return side * d, u, side * v

        for y in np.linspace(-43, 42, 24):
            pad = Polygon(
                [
                    (y - 0.63, -3.95),
                    (y + 0.55, -3.95),
                    (y + 1.9, 3.95),
                    (y + 0.65, 3.95),
                ]
            )
            plate(part("Sidewall grip ribs", jade), pad, 26.00, 26.54, wall)
    contacts = mat("Hard gold spring fingers", "c5a25c", 0.68, 0.32)
    for side in [-1, 1]:
        for x in np.linspace(-2.8, 2.8, 12):
            center = side * 0.354
            plate(
                part("USB-C reversible contacts", contacts),
                rectangle(x - 0.12, center - 0.055, x + 0.12, center + 0.055),
                0.63,
                0.684,
                axes=port_axes,
            )
    # Bumper front carry eye + buckle attached to a folded, piped webbing strap.
    eye = Polygon([(-12, 60.3), (-9, 65.4), (16.3, 65.4), (19.6, 60.3)]).difference(
        chamfer_box(-8.5, 61.5, 15, 64.1, 0.7)
    )
    plate(part("Sleeve lanyard eye", teal), eye, -3.1, 3.1)
    web = rounded(-5.4, 63.5, 13.2, 123.3, 1.5)
    plate(part("Double-layer fabric wrist tab", thread), web, -1.52, 1.52)
    core = rounded(-4.25, 64.2, 12.05, 122.4, 0.6)
    plate(part("Woven mint webbing", fabric), core, -1.61, 1.61)
    decal(
        part("China-edition RO-Ji and Miku pixel portraits", strap1),
        [(-3.9, 122, 1.63), (-3.9, 65, 1.63), (11.7, 65, 1.63), (11.7, 122, 1.63)],
    )
    for y in np.arange(65, 122, 0.65):
        lead(
            part("Reverse webbing weave", fabric),
            [(-3.8, y), (11.7, y + 0.55)],
            0.16,
            -1.73,
            -1.58,
        )
    for x in [-4.7, 12.4]:
        for y in range(66, 121, 2):
            box(
                part("Webbing edge stitching", thread),
                x - 0.14,
                y,
                1.5,
                x + 0.14,
                y + 1,
                1.62,
            )
    anchor = chamfer_box(-6.9, 121, 14.3, 138, 2).difference(
        chamfer_box(-4.1, 124, 11.8, 135.2, 1.1)
    )
    head = chamfer_box(-7.2, 136.2, 18.5, 158, 3.5).difference(
        chamfer_box(-4.5, 139.2, 15.8, 155.3, 2)
    )
    leg = Polygon(
        [(2.4, 137.4), (5.9, 138.5), (18.1, 124.6), (18.1, 121.2), (15.6, 122.7)]
    )
    metal_shape = anchor.union(head).union(leg)
    plate(part("R-shaped quick clip", gun), metal_shape, -1.45, 1.45)
    plate(part("Clip chamfer faces", snow), metal_shape.buffer(-0.55), 1.45, 1.7)
    lathe(
        part("Spring gate pivot", silver),
        -5.3,
        137.1,
        [(0, 1.4), (1.15, 1.4), (1.15, 1.74), (0.72, 1.9), (0, 1.9)],
        24,
    )
    lead(
        part("Clip gate parting line", black),
        [(-7.1, 140.3), (-4.55, 141.2)],
        0.33,
        1.7,
        1.73,
    )
    for y in [-41, -38, -35]:
        lead(
            part("Bumper pink side marks", pink),
            [(-24.5, y), (-23.9, y + 0.5)],
            0.5,
            5.52,
            5.65,
        )
    # A folded strap curls around the hinge pin and returns below the jacquard.
    for y, sign in [(65, -1), (121.2, 1)]:
        for k in range(19):
            a, b = (np.pi * n / 19 for n in (k, k + 1))

            def end(x, t):
                return x, y + sign * 1.82 * np.sin(t), 1.72 * np.cos(t)

            part("Turned webbing", fabric).quad(
                end(-4.45, a), end(12.15, a), end(12.15, b), end(-4.45, b)
            )
    # Spring pivot and gated latch are separate from the stamped carabiner.
    plate(
        part("Spring gate sleeve", silver),
        rounded(-7.57, 141.1, -4.21, 152.8, 1),
        -1.82,
        1.95,
    )
    for h in np.arange(143.0, 152.0, 1.64):
        lead(
            part("Gate finger knurl", gun),
            [(-7.12, h), (-4.62, h + 0.56)],
            0.37,
            1.90,
            2.08,
        )
    # Center the full hanging assembly; all mesh coordinates authored around the actual enclosure.
    for name in m.groups:
        m.transforms[name] = {"translation": [0, -46.9, 0]}
    m.write(
        MODELS / "miku-arion.glb",
        title="ROG Strix Arion | Hatsune Miku Edition",
        credit=CREDIT,
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    arion()
