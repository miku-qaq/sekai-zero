"""Helios II Hatsune Miku edition. Actual CN graphics registered to individually modelled panels."""

from board_case_common import *
from shapely.affinity import rotate
from PIL import Image


def build():
    m = Model()
    palette(
        m,
        {
            "Turquoise alloy": ("179599", 0.48, 0.32),
            "Back of metal pressings": ("282b30", 0.38, 0.5),
            "Matte powder coat": ("313238", 0.29, 0.58),
            "Pink anodizing": ("d7437b", 0.34, 0.4),
            "Green PCI brackets": ("49c8b8", 0.3, 0.36),
            "Rubber and wire": ("17191c", 0.03, 0.7),
            "Machined fasteners": ("62656c", 0.72, 0.31),
            "Rotor": ("262a2e", 0.15, 0.49),
            "Pink fabric": ("ec5390", 0.0, 0.82),
            "Turquoise fabric": ("49cbc7", 0.0, 0.82),
        },
    )
    glass = m.material("Smoked tempered glass", "8d9a9f", 0.06, 0.12, double=True)
    gl = m.materials[glass][0]
    gl.update(alphaMode="BLEND")
    gl["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.19
    art = m.material(
        "Front panel silkscreen | Miku", "ffffff", 0.10, 0.54, ART / "chassis-front.jpg"
    )
    psuart = m.material(
        "China PSU compartment | RO Ji and Miku silhouettes",
        "ffffff",
        0.07,
        0.50,
        ART / "chassis-psu-print.jpg",
    )
    strapArt = [
        m.material(
            "CN embroidered webbing " + c,
            "ffffff",
            0,
            0.82,
            ART / f"chassis-strap-{c}.jpg",
        )
        for c in ("pink", "teal")
    ]
    sideArt = m.material(
        "Wire management door markings", "ffffff", 0.14, 0.54, ART / "chassis-cable.jpg"
    )
    holderArt = m.material(
        "01 holder marking", "ffffff", 0.08, 0.52, ART / "chassis-support.jpg"
    )
    pillarArt = m.material(
        "Side upright printing", "ffffff", 0.30, 0.44, ART / "chassis-side-upright.jpg"
    )

    def mesh(n, c):
        return m.groups[n][c]

    def slab(n, c, s, z0, z1, axes=xy):
        plate(mesh(n, c), s, z0, z1, axes)

    def cube(n, c, x0, y0, z0, x1, y1, z1):
        box(mesh(n, c), x0, y0, z0, x1, y1, z1)

    def holes_grid(shape, pitch, rad, x0, x1, y0, y1):
        holes = []
        for j, y in enumerate(np.arange(y0, y1, pitch * 0.87)):
            for x in np.arange(x0 + (j % 2) * pitch * 0.5, x1, pitch):
                hole = Point(x, y).buffer(rad, quad_segs=2)
                if shape.contains(hole):
                    holes.append(hole)
        return shape.difference(unary_union(holes))

    def physical_fan(label, cx, cy, z, axes):
        R = 66
        frame = rounded(cx - 70, cy - 70, cx + 70, cy + 70, 5).difference(
            Point(cx, cy).buffer(R, quad_segs=16)
        )
        for x in (cx - 62, cx + 62):
            for y in (cy - 62, cy + 62):
                frame = frame.difference(Point(x, y).buffer(2, quad_segs=4))
        slab(label, "Rubber and wire", frame, z, z + 20, axes)
        for i in range(9):

            def vertex(a, r, h):
                angle = a + i * math.tau / 9
                return axes(cx + r * math.cos(angle), cy + r * math.sin(angle), h)

            steps = 8
            for j in range(steps):
                r = 18 + 45 * j / steps
                s = 18 + 45 * (j + 1) / steps

                def leading(r):
                    return -0.30 * (r / 63) ** 2 + 0.15

                def trailing(r):
                    return leading(r) + 0.79 - 0.22 * (r - 18) / 45

                mesh(label, "Rotor").quad(
                    vertex(leading(r), r, z + 8),
                    vertex(leading(s), s, z + 7),
                    vertex(trailing(s), s, z + 14),
                    vertex(trailing(r), r, z + 15),
                )
        slab(
            label, "Rotor", Point(cx, cy).buffer(21, quad_segs=12), z + 4, z + 16, axes
        )
        for i in range(4):
            a = i * math.pi / 2 + 0.56
            line(
                mesh(label, "Rubber and wire"),
                axes(cx + 19 * math.cos(a), cy + 19 * math.sin(a), z + 2),
                axes(cx + 67 * math.cos(a + 0.27), cy + 67 * math.sin(a + 0.27), z + 2),
                2.1,
                6,
            )

    # Two rails project forward and taper to pointed ends around the floating fascia.
    px = lambda x: (x - 216) * 0.573
    py = lambda y: (500 - y) * 0.565
    fuv = lambda x, y: ((x / 0.573 + 216) / 450, (500 - y / 0.565) / 1000)

    def frontpoly(p):
        return Polygon([(px(x), py(y)) for x, y in p])

    for p in [
        [(0, 4), (17, 0), (66, 43), (65, 969), (24, 998), (2, 992)],
        [(369, 46), (414, 2), (432, 6), (432, 993), (407, 997), (369, 970)],
    ]:
        s = frontpoly(p)
        slab("Faceted front uprights", "Turquoise alloy", s, 241, 291)
        plate(mesh("Upright stripes and product name", art), s, 291.02, 291.02, uv=fuv)
    sidewall = rectangle(242, -257, 290, 264)
    flatprint(
        mesh("Left upright exterior side print", pillarArt), sidewall, 123.96, left
    )
    face = frontpoly([(68, 70), (368, 70), (368, 937), (68, 937)])
    # Find genuine machined apertures from dark runs on the diagonal in the frontal orthophoto.
    atlas = np.asarray(
        Image.open(ART / "chassis-front.jpg").resize((450, 1000)).convert("RGB")
    )
    slots = []
    for intercept in np.arange(-160, 850, 35.5):
        run = []
        for xp in range(89, 345):
            yp = round(xp + intercept)
            dark = 115 < yp < 889 and max(atlas[yp, xp]) < 34
            if dark:
                run.append((xp, yp))
            if (not dark or xp == 344) and run:
                if len(run) > 10:
                    (a, b), (c, d) = run[0], run[-1]
                    slots.append(
                        frontpoly(
                            [(a, b - 3.9), (c, d - 3.9), (c, d + 3.9), (a, b + 3.9)]
                        )
                    )
                run = []
    panel = face.difference(unary_union(slots))
    slab(
        "Machined diagonal intake fascia", "Back of metal pressings", panel, 266, 270.5
    )
    plate(
        mesh("Front panel with single Hatsune Miku print", art),
        panel,
        270.55,
        270.55,
        uv=fuv,
    )
    for x in (-114, 114):
        cube(
            "Tubular chassis rails",
            "Turquoise alloy",
            x - 8,
            -267,
            -292,
            x + 8,
            -244,
            253,
        )
        cube(
            "Tubular chassis rails",
            "Turquoise alloy",
            x - 8,
            225,
            -292,
            x + 8,
            268,
            253,
        )
    for z in (-284, 248):
        cube(
            "Aluminium lower cross members",
            "Turquoise alloy",
            -115,
            -266,
            z - 7,
            115,
            -251,
            z + 7,
        )
        cube(
            "Aluminium upper cross members",
            "Turquoise alloy",
            -115,
            227,
            z - 7,
            115,
            241,
            z + 7,
        )
    for x in (-104, 104):
        for z in (-255, 236):
            cube(
                "Elastomer feet",
                "Rubber and wire",
                x - 17,
                -281,
                z - 17,
                x + 17,
                -265,
                z + 17,
            )
    deck = rounded(-111, -254, 111, 276, 4)
    for x in range(-76, 81, 13):
        for z in (-214, -198, -182, -166, -150, -134, -118):
            deck = deck.difference(rounded(x - 2, z - 4, x + 2, z + 4, 1))
    slab("Chassis floor", "Matte powder coat", deck, -248, -244, top)
    # Rear plate is pierced, with a genuine accessible ATX opening, ten brackets, PSU bay and fan vent.
    rear = chamfer_box(-122, -245, 122, 228, 4)
    fanArea = chamfer_box(-22, 53, 104, 190, 6)
    ioBay = rectangle(-87, 22, -42, 178)
    pcibay = rectangle(-88, -142, 20, 21)
    psuBay = rounded(-75, -237, 82, -157, 4)
    sideVent = chamfer_box(30, -143, 103, 26, 6)
    rear = rear.difference(unary_union([ioBay, pcibay, psuBay, fanArea, sideVent]))
    slab("Backplate and empty PSU aperture", "Matte powder coat", rear, 283, 286, back)
    for zone in [fanArea, sideVent]:
        bounds = zone.bounds
        vent = holes_grid(
            zone, 9.0, 3.45, bounds[0] + 3, bounds[2] - 2, bounds[1] + 3, bounds[3] - 2
        )
        slab("Punched rear honeycomb", "Matte powder coat", vent, 283, 285.5, back)
    for i in range(8):
        y = -139 + i * 20.2
        bracket = chamfer_box(-87, y, 18, y + 13, 2.8)
        for j in range(6):
            x = -80 + j * 15
            bracket = bracket.difference(
                Polygon(
                    [(x, y + 3), (x + 9, y + 3), (x + 14, y + 9.5), (x + 5, y + 9.5)]
                )
            )
        color = [
            "Back of metal pressings",
            "Green PCI brackets",
            "Back of metal pressings",
            "Pink anodizing",
        ][i % 4]
        slab(
            "Eight detachable ventilated expansion covers",
            color,
            bracket,
            285,
            289,
            back,
        )
    physical_fan("Rear exhaust fan", 40, 122, 259, back)
    for y in (-140, 0, 140):
        physical_fan("Three front intake fans", 0, y, 230, xy)
    # Actual motherboard tray and cable routing on the far side of the chamber.
    tray = chamfer_box(-262, -149, 231, 211, 6).difference(
        chamfer_box(-203, 30, -43, 152, 12)
    )
    for z in (-170, -58, 45, 149):
        for y in (-127, 181):
            tray = tray.difference(chamfer_box(z - 28, y - 5, z + 28, y + 5, 3))
    for y in (-90, -20, 50, 120):
        tray = tray.difference(rounded(10, y - 14, 25, y + 14, 3))
    slab("Motherboard and cable tray", "Matte powder coat", tray, -76, -72, left)
    for z in (-208, -72, 43):
        for y in (-111, 19, 166):
            slab(
                "Threaded motherboard standoffs",
                "Machined fasteners",
                Point(z, y).buffer(3, quad_segs=2),
                -72,
                -66,
                left,
            )
    cover = chamfer_box(-229, -222, 67, 202, 8)
    slab("Rear cable management doors", "Matte powder coat", cover, 87, 91, right)
    flatprint(mesh("Rear cable door markings", sideArt), cover, 91.05, right)
    for cy in (-83, -15, 55, 117):
        strap = rounded(-145, cy - 4.0, -114, cy + 4.0, 1.2)
        slab(
            "Hook-and-loop cable routing straps",
            "Rubber and wire",
            strap,
            91.05,
            92.0,
            right,
        )
    for y in (-185, 180):
        screw(
            mesh("Cable management hatch screws", "Machined fasteners"),
            (36, y),
            91.05,
            2.9,
            right,
        )
    for z in (53, 90):
        line(
            mesh("Height-adjustable graphics card support rails", "Machined fasteners"),
            (-45, -143, z),
            (-45, 88, z),
            2.65,
        )
    for z, y in [(57, -100), (89, -60)]:
        cube(
            "GPU support arms", "Green PCI brackets", -74, y, z - 5, -43, y + 5, z + 14
        )
    bracket = chamfer_box(38, 10, 107, 145, 4)
    slab(
        "Graphics support upper shield",
        "Back of metal pressings",
        bracket,
        44,
        50,
        left,
    )
    flatprint(mesh("Card support 01 marking", holderArt), bracket, 50.04, left)
    shell = chamfer_box(-266, -236, 235, -148, 4)
    slab(
        "Power supply shroud underneath left window",
        "Matte powder coat",
        shell,
        109,
        111,
        left,
    )
    plate(
        mesh("Duo power bay screen print", psuart),
        shell,
        111.04,
        111.04,
        left,
        lambda u, v: ((u + 266) / 501, (-148 - v) / 88),
    )
    coverDeck = rounded(-111, -233, 76, 264, 3.8)
    holes = []
    for cx in range(-77, 67, 11):
        for vz in range(-173, 205, 16):
            holes.append(rounded(cx - 2, vz - 4.7, cx + 2, vz + 4.7, 1.36))
    slab(
        "Vented shroud roof",
        "Matte powder coat",
        coverDeck.difference(unary_union(holes)),
        -150,
        -146,
        top,
    )
    # Both windows have black ceramic borders and low-tint glass over a visible interior.
    rim = rounded(-278, -245, 245, 225, 4)
    opening = rounded(-266, -231, 233, 210, 2)
    for axes in (right, left):
        # The +X face's local depth axis is reversed.
        r = rim if axes == left else rounded(-245, -245, 278, 225, 4)
        o = opening if axes == left else rounded(-233, -231, 266, 210, 2)
        slab(
            "Removable window perimeter",
            "Rubber and wire",
            r.difference(o),
            116,
            120,
            axes,
        )
        plate(mesh("Tempered glass sides", glass), o, 118, 118, axes)
    # Roof filter and stamped perforated fan tray. Use a tiled alpha mask for the fine mesh.
    roof = rounded(-99, -210, 99, 273, 5)
    filtermat = m.material(
        "Roof dust filter micro-perforations",
        "323439",
        0.3,
        0.57,
        ART / "chassis-filter.png",
        alpha=True,
        double=True,
    )
    plate(
        mesh("Removable roof dust filter", filtermat),
        roof,
        237,
        237,
        top,
        uv=lambda u, v: ((u + 99) / 198, (v + 210) / 483),
    )
    slab(
        "Roof filter bezel",
        "Matte powder coat",
        roof.difference(roof.buffer(-4)),
        234.0,
        237.2,
        top,
    )
    console = chamfer_box(-91, -252, 91, -202, 5)
    cutouts = [rounded(x - 6, -239, x + 6, -234, 1) for x in (-54, -30, 27, 52)]
    cutouts += [rounded(x - 4, -222, x + 4, -219, 1.4) for x in (-29, 30)]
    slab(
        "Front I/O fascia with six USB ports",
        "Turquoise alloy",
        console.difference(unary_union(cutouts)),
        231,
        236,
        top,
    )
    for hole in cutouts:
        slab("Recessed USB connector tongues", "Rubber and wire", hole, 230, 232, top)
    slab(
        "Power switch",
        "Pink anodizing",
        chamfer_box(-11, -217, 11, -206, 3),
        236,
        239,
        top,
    )
    # Two joined carry straps interleave twice along the roof. Each stripe rises over the roof and folds at its lugs.
    for i, (start, end, color, stamp) in enumerate(
        [
            (-241, -25, "Turquoise fabric", None),
            (-25, -241, "Pink fabric", 0),
            (-23, 194, "Pink fabric", None),
            (194, -23, "Turquoise fabric", 1),
        ]
    ):

        def point(t, v, offset=0):
            return (
                -119 + 238 * t,
                268
                + 5.6 * math.sin(t * math.pi)
                + (3 if stamp != None else 0)
                + offset,
                start + (end - start) * t + v * 20,
            )

        for step in range(24):
            a = step / 24
            b = (step + 1) / 24
            ribbon = mesh("Folded woven carrying straps", color)
            ribbon.quad(point(a, -1), point(a, 1), point(b, 1), point(b, -1))
            ribbon.quad(
                point(a, -1, -2), point(b, -1, -2), point(b, 1, -2), point(a, 1, -2)
            )
            for v in (-1, 1):
                ribbon.quad(point(a, v, -2), point(a, v), point(b, v), point(b, v, -2))
            if stamp != None and 4 <= step < 20:
                u0 = (a - 4 / 24) / (16 / 24)
                u1 = (b - 4 / 24) / (16 / 24)
                draw_quad(
                    mesh("Actual CN woven emblems", strapArt[stamp]),
                    [
                        point(a, -0.91, 0.05),
                        point(a, 0.91, 0.05),
                        point(b, 0.91, 0.05),
                        point(b, -0.91, 0.05),
                    ],
                    [(0, u0), (1, u0), (1, u1), (0, u1)],
                )
        for t in (0, 1):
            x = -119 + 238 * t
            z = start + (end - start) * t
            sign = -1 if t == 0 else 1
            axes = left if sign < 0 else right
            local_z = z if sign < 0 else -z
            tail = rounded(local_z - 20, 234, local_z + 20, 268.4, 1.1)
            slab("Downturned fabric tails", color, tail, 122.1, 123.6, axes)
            cube(
                "Webbing over upper rail",
                color,
                min(x, sign * 123.6),
                266,
                z - 20,
                max(x, sign * 123.6),
                268.4,
                z + 20,
            )
            loop = rounded(local_z - 22.5, 232.0, local_z + 22.5, 240, 3.4)
            slab(
                "Webbing anchor eyelets",
                "Back of metal pressings",
                loop.difference(
                    rounded(local_z - 20.2, 234, local_z + 20.2, 238.8, 1.6)
                ),
                123.6,
                124.4,
                axes,
            )
    m.write(
        OUT / "miku-helios.glb",
        title="ROG STRIX HELIOS II HATSUNE MIKU",
        credit="ASUS Republic of Gamers China product design and gallery print details. Art by Hanasa © CFM. Museum geometry by SEKAI / 00.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    build()
