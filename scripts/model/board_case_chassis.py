"""Helios II Hatsune Miku edition. Actual CN graphics registered to individually modelled panels."""

from board_case_common import *
from fan_geometry import axial_blades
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
            "Rotor": ("34383c", 0.09, 0.43),
            "Rotor boss": ("292c30", 0.09, 0.54),
            "Fan frame polymer": ("202328", 0.08, 0.52),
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

    def physical_fan(rotor, label, cx, cy, z, view=None):
        # The mainland specification lists four 140 x 28 mm fans. All four
        # intakes face +Z and their motor struts face -Z, including the rear
        # fan seen through the left-hand window.
        frame_name = "Stationary 140 mm fan frames"
        corners = [(cx + x, cy + y) for x in (-62.25, 62.25) for y in (-62.25, 62.25)]
        screw_bores = unary_union(
            [Point(x, y).buffer(2.2, quad_segs=6) for x, y in corners]
        )
        flange = rounded(cx - 70, cy - 70, cx + 70, cy + 70, 4.5)
        center = Point(cx, cy)
        flange = flange.difference(center.buffer(67.5, quad_segs=32)).difference(
            screw_bores
        )
        for lo, hi in [(0, 3.4), (24.6, 28)]:
            slab(frame_name, "Fan frame polymer", flange, z + lo, z + hi)
        turn(
            mesh(frame_name, "Fan frame polymer"),
            cx,
            cy,
            [
                (68.4, z + 2),
                (68.4, z + 25),
                (67.4, z + 27.8),
                (66.2, z + 27.8),
                (64.7, z + 24),
                (64.5, z + 18),
                (64.5, z + 7),
                (65.6, z + 2.3),
                (67.2, z + 0.45),
                (68.4, z + 2),
            ],
            segments=96,
        )

        for x, y in corners:
            post = Point(x, y).buffer(5.3, quad_segs=8).difference(screw_bores)
            slab(frame_name, "Fan frame polymer", post, z + 3.4, z + 24.6)
            # Corner pads and steel cross-head fasteners are separate from the rotor.
            pad = rounded(x - 5.7, y - 5.7, x + 5.7, y + 5.7, 2.1).difference(
                screw_bores
            )
            slab("Fan vibration isolators", "Rubber and wire", pad, z + 27.9, z + 28.5)
            screw(
                mesh("Fan mounting fasteners", "Machined fasteners"),
                (x, y),
                z + 28.42,
                2.95,
            )
            screw(
                mesh("Fan mounting fasteners", "Machined fasteners"),
                (x, y),
                z - 0.24,
                2.95,
            )
        # Offset stationary struts terminate at the motor housing. One doubles
        # as a channel for the lead to the corner cable exit.
        motor = mesh("Fixed fan motors and support struts", "Fan frame polymer")
        turn(
            motor,
            cx,
            cy,
            [
                (0, z + 1.4),
                (17, z + 1.4),
                (19.8, z + 3.2),
                (19.5, z + 6.2),
                (16, z + 8),
                (0, z + 8),
            ],
        )
        for i in range(4):
            a = i * math.pi / 2 + 0.58

            def arm(radius, offset):
                return (
                    cx + radius * math.cos(a) - offset * math.sin(a),
                    cy + radius * math.sin(a) + offset * math.cos(a),
                )

            spoke = Polygon(
                [
                    arm(15, -3.4),
                    arm(38, -2.7),
                    arm(67, 4.3),
                    arm(67, 8.0),
                    arm(35, 1.7),
                    arm(15, 2.1),
                ]
            )
            plate(motor, spoke, z + 1.6, z + 4.4)
            if i == 1:
                for offset in (-0.65, 0.65):
                    wire = LineString(
                        [arm(17, offset), arm(36, offset), arm(65, offset + 5.0)]
                    )
                    slab(
                        "Motor power leads",
                        "Rubber and wire",
                        wire.buffer(0.52),
                        z + 1.0,
                        z + 1.7,
                    )

        # The small axial clearance between the blades and stationary shroud
        # remains clear as the local pivot rotates through a full revolution.
        m.transforms[rotor] = {"translation": [cx, cy, z + 14]}
        m.fan_rotor(rotor, axis="z", direction=-1, label=label, view=view)

        def section(span, chord):
            radius = 18.3 + 45.75 * span
            width = (
                (0.73 + 0.07 * math.sin(math.pi * span) - 0.07 * span) * math.tau / 9
            )
            sweep = 0.14 + 0.56 * span**1.32 + width * (chord - 0.5)
            crown = (3.7 - 1.2 * span) * math.sin(math.pi * chord**0.73)
            height = (
                1.2
                + 1.4 * math.sin(math.pi * span)
                + (12.6 - 4.6 * span) * (0.50 - chord)
                + crown
            )
            return radius, sweep, height, (1.15 - 0.36 * span) * (1 - 0.64 * chord)

        axial_blades(
            mesh(rotor, "Rotor"), 9, 1, section, radial_steps=10, chord_steps=9
        )
        turn(
            mesh(rotor, "Rotor boss"),
            0,
            0,
            [
                (0, -5.6),
                (15, -5.6),
                (18.6, -4.2),
                (20.7, -1.2),
                (21.3, 6.0),
                (20.6, 8.3),
                (19.1, 9.3),
                (17.1, 9.65),
                (0, 9.65),
            ],
            segments=80,
        )
        turn(
            mesh(rotor, "Rotor"),
            0,
            0,
            [(18.2, 9.45), (18.45, 9.55), (18.4, 9.72), (18.19, 9.60)],
            segments=72,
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
    # The removable front print and its metal substrate share the same
    # visibility switch in the fan-inspection view. Side uprights stay fitted.
    for n in (
        "Machined diagonal intake fascia",
        "Front panel with single Hatsune Miku print",
    ):
        m.transforms[n] = {"extras": {"fanCover": True}}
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
    front_rotors = ["rotor-intake-top", "rotor-intake-middle", "rotor-intake-bottom"]
    for name, label, y in zip(front_rotors, ("前·上", "前·中", "前·下"), (140, 0, -140)):
        physical_fan(name, label, 0, y, 224)
    physical_fan("rotor-exhaust-rear", "后置", -40, 122, -281.5, view=(0, math.pi, 0))
    m.fan_view((0.055, 0.10, 0), front_rotors)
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
        # The panel seats on a rubber reveal. Its folded border, rubber seal,
        # retaining bosses and upper release are visible through both windows.
        slab(
            "Anodised window reveal",
            "Machined fasteners",
            o.difference(o.buffer(-1.85)),
            118.1,
            119.4,
            axes,
        )
        for y in (-224, 201):
            for x in (r.bounds[0] + 9, r.bounds[2] - 9):
                ring = Point(x, y).buffer(4.65, quad_segs=7)
                slab(
                    "Elastomer glass mounts",
                    "Rubber and wire",
                    ring,
                    119.45,
                    121.3,
                    axes,
                )
                screw(
                    mesh("Countersunk panel retainers", "Machined fasteners"),
                    (x, y),
                    121.4,
                    2.95,
                    axes,
                )
        tab = rounded(-39, 210.5, 39, 222.5, 3.5)
        slab("Recessed upper pull", "Machined fasteners", tab, 119.5, 120.9, axes)
        slab(
            "Release finger recess",
            "Rubber and wire",
            tab.buffer(-1.7),
            120.9,
            121.2,
            axes,
        )
        for x in range(-22, 25, 6):
            slab(
                "Panel grip fluting",
                "Matte powder coat",
                rounded(x, 214, x + 2, 219, 0.7),
                121.2,
                122.15,
                axes,
            )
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
    for i, hole in enumerate(cutouts):
        slab("Recessed USB ports", "Rubber and wire", hole, 230, 232, top)
        slab(
            "Stamped USB shields",
            "Machined fasteners",
            hole.difference(hole.buffer(-0.39)),
            231,
            236.12,
            top,
        )
        cx, cy = hole.centroid.coords[0]
        half_width = 4.7 if i < 4 else 2.8
        slab(
            "Recessed USB connector tongues",
            "Turquoise alloy",
            rounded(cx - half_width, cy - 0.42, cx + half_width, cy + 0.42, 0.26),
            231.8,
            235.4,
            top,
        )
        for u in np.linspace(cx - half_width + 0.9, cx + half_width - 0.9, 4):
            slab(
                "Connector springs",
                "Machined fasteners",
                rectangle(u - 0.17, cy - 0.52, u + 0.17, cy - 0.18),
                233.7,
                235.43,
                top,
            )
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
            for edge in (-0.945, 0.945):
                # Raised bound edges and individual oblique bartacks on 40 mm webbing.
                line(
                    mesh("Folded strap piping", color),
                    point(a, edge, 0.22),
                    point(b, edge, 0.22),
                    0.74,
                    6,
                )
                for f in (0.04, 0.53):
                    line(
                        mesh("Strap running stitch", "Back of metal pressings"),
                        point(a + f / 24, edge * 0.945, 0.44),
                        point(a + (f + 0.265) / 24, edge * 0.961, 0.44),
                        0.28,
                        5,
                    )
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
