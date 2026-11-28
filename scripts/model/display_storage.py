"""Procedural millimetre-scale ROG XG27ACMEG-R and Strix Arion display models.
Rebuild with numpy, Shapely 2.1 and the accompanying display_storage_art textures.
"""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box as rectangle

from gltf_mesh import Model, box, chamfer_box, decal, lathe, plate, xz_top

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


def monitor():
    m = Model()

    def part(group, mat):
        return m.groups[group][mat]

    def mat(name, color, metal=0, rough=0.45, **kw):
        return m.material(name, color, metal, rough, **kw)

    ink = mat("Satin graphite chassis", "303136", 0.32)
    black = mat("Carbon trim", "191b20", 0.15)
    edge = mat("Gunmetal moulding", "46494c", 0.45)
    dark = mat("Port and vent interior", "111217", 0.12, 0.75)
    rubber = mat("Anti-slip silicone", "27282a", 0, 0.92)
    teal = mat("Miku teal powdercoat", "38baaa", 0.38, 0.34)
    mint = mat("Chamfer highlight", "70ddc6", 0.46, 0.32)
    magenta = mat("Anodised pink accent", "b41571", 0.44, 0.32)
    silver = mat("Connector shield", "a9acb1", 0.72, 0.31)
    glint = mat("Stand guide graduation", "bed8d1", 0.32)
    screen = mat(
        "Duo screen artwork by Hanasa",
        "ffffff",
        0.01,
        0.73,
        texture=ART / "xg27-duo-screen.jpg",
    )
    reverse = mat(
        "Rear case factory moulding and Aura graphics",
        "ffffff",
        0.30,
        0.47,
        texture=ART / "xg27-back.jpg",
    )
    chin = mat(
        "Teal ROG chin emblem",
        "ffffff",
        0.25,
        0.46,
        texture=ART / "xg27-chin.png",
        alpha=True,
    )
    mast_logo = mat(
        "Printed mast eye and lettering",
        "ffffff",
        0.18,
        0.46,
        texture=ART / "xg27-mast.png",
        alpha=True,
    )
    base_art = mat(
        "Footplate graphics", "ffffff", 0.26, 0.52, texture=ART / "xg27-base.jpg"
    )
    # The front enclosure is thin at the perimeter; the bowed acoustic shell is tessellated separately.
    bezel = rounded(-307, -115.5, 307, 251.5, 4)
    plate(part("Perimeter chassis", ink), bezel, 30, 48)
    plate(part("Edge moulding", edge), bezel.buffer(-0.7), 46.9, 48.6)
    plate(
        part("Recessed glass border", black),
        rounded(-304, -98, 304, 249, 2.4),
        48.1,
        49,
    )
    decal(
        part("27 inch anti-glare active display", screen),
        [
            (-298.37, 243.6, 49.06),
            (-298.37, -92.06, 49.06),
            (298.37, -92.06, 49.06),
            (298.37, 243.6, 49.06),
        ],
    )
    plate(
        part("Bottom bezel", ink),
        Polygon(
            [
                (-306, -96.1),
                (306, -96.1),
                (306, -109),
                (301, -114.8),
                (-301, -114.8),
                (-306, -109),
            ]
        ),
        47.2,
        49.6,
    )
    decal(
        part("Centered front signature", chin),
        [
            (-15, -96.4, 49.63),
            (-15, -113.25, 49.63),
            (15, -113.25, 49.63),
            (15, -96.4, 49.63),
        ],
    )

    # Back -Z. Replace a section of the lower bow with a stepped recess for downward-facing connectors.
    def depth(x, y):
        return 30 - 68 * (max(0, 1 - (abs(x) / 307) ** 2) ** 0.86) * (
            max(0, 1 - (abs(y - 68) / 183.5) ** 2) ** 1.4
        )

    def zback(x, y):
        z = depth(x, y)
        if y < -52:
            zx = max(0, min(1, (145 - abs(x)) / 13))
            z += zx * min(25, max(0, 30 - z))
        return z

    def uv(x, y):
        return ((307 - x) / 614, (251.5 - y) / 367)

    xs = sorted(
        set(np.linspace(-306, 306, 39).tolist() + [-145.0, -132.0, 132.0, 145.0])
    )
    ys = sorted(set(np.linspace(-114.5, 250.5, 27).tolist() + [-52.02, -51.94]))
    rear = part("Compound-curved rear panel", reverse)
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            xy = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
            pts = [(x, y, zback(x, y)) for x, y in xy]
            normals = []
            for x, y in xy:
                dx = (zback(x + 0.1, y) - zback(x - 0.1, y)) / 0.2
                dy = (zback(x, y + 0.1) - zback(x, y - 0.1)) / 0.2
                v = np.array([dx, dy, -1.0])
                normals.append(v / np.linalg.norm(v))
            for inds in [(0, 1, 2), (0, 2, 3)]:
                rear.triangle(
                    [pts[i] for i in inds],
                    [normals[i] for i in inds],
                    [uv(*xy[i]) for i in inds],
                )
    for x in range(-286, 287, 4):
        plate(
            part("Top exhaust louvres", dark),
            rounded(x, -37.0, x + 1.7, -30.8, 0.6),
            250.9,
            251.56,
            axes=xz_top,
        )
    # Raised diagonal lightpipe follows the varying curvature leading to the hub.
    stripe = part("Turquoise rear lightpipe", teal)
    points = []
    for t in np.linspace(0, 1, 85):
        x, y = 235 - 497 * t, 249 - 362 * t
        points.append(
            [
                (x - 1.25, y + 1.72, depth(x, y) - 0.45),
                (x + 1.25, y - 1.72, depth(x, y) - 0.45),
            ]
        )
    for a, b in zip(points, points[1:]):
        stripe.quad(a[0], b[0], b[1], a[1])
    # Circular swivel bearing, contrasting segments and radial cooling gates.
    cy = 68
    lathe(
        part("Pivot carrier", black),
        0,
        cy,
        [
            (0, -32),
            (71, -32),
            (90, -30),
            (93, -34),
            (93, -37),
            (85, -42),
            (68, -45),
            (0, -45),
        ],
        100,
    )

    def arc(mesh, inner, outer, start, stop, z):
        ps = []
        for a in np.linspace(start * pi / 180, stop * pi / 180, 45):
            ps.append(
                (
                    (inner * cos(a), cy + inner * sin(a), z),
                    (outer * cos(a), cy + outer * sin(a), z),
                )
            )
        for a, b in zip(ps, ps[1:]):
            mesh.quad(a[0], b[0], b[1], a[1])

    for a, b, material in [(37, 206, magenta), (208, 395, teal)]:
        arc(part("Two-colour rotation collar", material), 61, 83, a, b, -45.4)
        arc(
            part("Bright collar bevel", mint if material == teal else magenta),
            81,
            82.3,
            a,
            b,
            -45.55,
        )
    for i in range(82):
        a = i * 2 * pi / 82
        pts = [
            (r * cos(a + da), cy + r * sin(a + da))
            for r, da in [(86, -0.011), (92, -0.012), (92, 0.012), (86, 0.011)]
        ]
        plate(part("Radial air slots", dark), Polygon(pts), -42, -40)
    lathe(
        part("Tilt axis", edge),
        0,
        cy,
        [(0, -37), (58, -37), (60, -41), (59, -48), (46, -52), (35, -60), (0, -60)],
        72,
    )
    # Octagonal mast encloses the metal telescoping slider. Cable pass-through cuts the entire pillar.
    mast = chamfer_box(-32, -237, 32, 131, 5)
    pass_through = rounded(-14, -186, 14, -137, 3.5)
    plate(
        part("Height-adjustable mint mast", teal),
        mast.difference(pass_through),
        -81,
        -48,
    )
    side = Polygon(
        [(-31, -233), (-28, -237), (-23, -237), (-23, 131), (-27, 131), (-31, 127)]
    )
    for sign in [1, -1]:
        plate(
            part("Pillar edge facets", mint),
            affinity.scale(side, xfact=sign, origin=(0, 0)),
            -81.3,
            -80.5,
        )
    plate(
        part("Cable opening bevel", mint),
        pass_through.buffer(1.25).difference(pass_through),
        -81.6,
        -80.7,
    )
    decal(
        part("Pillar ROG insignia", mast_logo),
        [(14, 111, -81.65), (14, 24, -81.65), (-14, 24, -81.65), (-14, 111, -81.65)],
    )
    for y in [-124, -114]:
        plate(
            part("Height indicator slots", black),
            rounded(-14, y, 14, y + 5, 1),
            -81.8,
            -80.1,
        )
    for i in range(7):
        box(
            part("Mast index graduations", glint),
            -8 + i * 2.8,
            -119.5,
            -82,
            -7 + i * 2.8,
            -118.6,
            -81.1,
        )
    plate(part("Sliding track", edge), chamfer_box(-19, -103, 19, 110, 4), -49, -43)
    plate(
        part("Mast top cap", magenta),
        chamfer_box(-32, -1, 32, 7, 2),
        128.5,
        132,
        axes=lambda x, z, y: (x, y, -77 - z),
    )
    plate(
        part("Threaded tripod socket", dark),
        Point(0, 64).buffer(4.2),
        131.95,
        132.15,
        axes=xz_top,
    )
    # Flat compact foot, four anti-slip pads and a phone groove front of the mast.
    footprint = Polygon(
        [
            (-113, -70),
            (-98, -92),
            (93, -92),
            (113, -72),
            (103, 82),
            (89, 94),
            (-90, 94),
            (-104, 82),
        ]
    )
    plate(part("Bevelled footplate", ink), footprint, -246.5, -239, axes=xz_top)
    plate(part("Foot rim", edge), footprint.buffer(-1.4), -239.2, -237.5, axes=xz_top)
    print_region = footprint.buffer(-4)
    plate(
        part("Silkscreened stand artwork", base_art),
        print_region,
        -237.47,
        -237.47,
        axes=xz_top,
        uv=lambda x, y: ((x + 113) / 226, (94 - y) / 186),
    )
    for x in [-83, 83]:
        for zz in [-67, 68]:
            plate(
                part("Corner bumper feet", rubber),
                rounded(x - 9, zz - 8, x + 9, zz + 8, 3),
                -251.5,
                -246,
                axes=xz_top,
            )
    slot = rounded(-52, -72, 56, -54, 3)
    plate(part("Integrated phone cradle", black), slot, -237.4, -236.2, axes=xz_top)
    for z in [-73, -53]:
        plate(
            part("Phone cradle lips", edge),
            rounded(-53, z, 57, z + 2, 1),
            -237.4,
            -234.5,
            axes=xz_top,
        )
    # Rear-facing OSD and monitor I/O, mirrored against front elevation.
    for i in range(4):
        y = -67 + i * 20
        x = 274
        z = zback(x, y) - 1
        shape = Polygon(
            [(x - 9, y + 3), (x + 9, y - 3), (x + 9, y + 6), (x - 9, y + 12)]
        )
        plate(part("Four raised OSD keys", teal), shape, z - 2.7, z + 0.8)
    lathe(
        part("Five-way OSD joystick", black),
        273,
        12,
        [
            (0, depth(273, 12) - 5),
            (4.5, depth(273, 12) - 5),
            (5.5, depth(273, 12)),
            (0, depth(273, 12) + 1),
        ],
        28,
    )
    # Socket cross-sections in the underside XY plane. The shields and contacts sit inside dark ports.
    underside = lambda x, z, y: (x, -y, z)
    # local positive extrusion faces downward
    for x, w, h, r in [
        (-71, 15.2, 6.6, 1),
        (-34, 16.5, 5.5, 0.6),
        (5, 10, 4.1, 1.8),
        (39, 4.8, 4.8, 2.2),
        (76, 7, 7, 3),
    ]:
        zz = zback(x, -51.94) + 9
        aperture = rounded(x - w / 2, zz - h / 2, x + w / 2, zz + h / 2, r)
        rim = aperture.buffer(0.7).difference(aperture)
        plate(
            part("Recessed rear connector shields", silver),
            rim,
            52.05,
            52.5,
            axes=underside,
        )
        plate(
            part("Recessed connector sockets", dark),
            aperture,
            51.95,
            52.25,
            axes=underside,
        )
        if x in [-71, -34, 5]:
            plate(
                part("Modular connector tongues", edge),
                rounded(x - w * 0.32, zz - 0.55, x + w * 0.32, zz + 0.55, 0.35),
                52.2,
                52.55,
                axes=underside,
            )
    m.write(
        MODELS / "miku-xg27.glb",
        title="ROG Strix XG27ACMEG-R | RO姬 × 初音未来",
        credit=CREDIT,
        metres_per_unit=0.001,
    )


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
    monitor()
    arion()
