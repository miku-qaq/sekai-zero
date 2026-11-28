"""Hand-built handhelds in their attached Joy-Con configuration.
https://www.nintendo.com/hk/hardware/detail/switch-oled/index.html
https://www.nintendo.com/hk/hardware/switch2/specs/index.html
"""

from board_case_common import *
from shapely.affinity import scale, rotate
from shapely.geometry.polygon import orient


def joy_outline(outer, inner, height, s, margin=0):
    """Rounded exterior corners and nearly square rail-facing corners, as on the hardware."""
    x0 = inner + margin
    x1 = outer - margin
    y0 = -height + margin
    y1 = height - margin
    radii = (2.2, 21.8 if s == 2 else 20.0, 21.8 if s == 2 else 20, 2.0)
    points = []
    for x, y, angle, r in [
        (x1, y1, 0, radii[1]),
        (x0, y1, 90, radii[0]),
        (x0, y0, 180, radii[3]),
        (x1, y0, 270, radii[2]),
    ]:
        r = max(0.7, r - margin * 0.55)
        cx = x - r if angle in [0, 270] else x + r
        cy = y - r if angle in [0, 90] else y + r
        for i in range(14):
            a = math.radians(angle + 90 * i / 13)
            c = math.cos(a)
            b = math.sin(a)
            points.append(
                (
                    cx + r * math.copysign(abs(c) ** 0.88, c),
                    cy + r * math.copysign(abs(b) ** 0.88, b),
                )
            )
    return points


def build(second):
    m = Model()
    palette(
        m,
        {
            "Matte console polymer": ("353639", 0.11, 0.51),
            "Black edge seams": ("15161a", 0.05, 0.58),
            "Edge rail": ("4d4f54", 0.57, 0.44),
            "Controller casing": ("35373a" if second else "ebebe8", 0.10, 0.47),
            "Soft black grip": ("28292c", 0.07, 0.65),
            "Button satin": ("3a3b3d", 0.13, 0.43),
            "Stick ribs": ("202124", 0.12, 0.5),
            "Button legends": ("17171a", 0.05, 0.42),
            "Left blue": ("50a9c3", 0.21, 0.38),
            "Right coral": ("eb735a", 0.2, 0.38),
            "Speaker cloth": ("121316", 0.02, 0.8),
            "Inside alloy": ("969797", 0.64, 0.28),
            "Capacitive panel": ("0c0d10", 0.1, 0.16),
            "Stand trim": ("3f4042", 0.16, 0.48),
        },
    )
    display = m.material(
        "Nintendo handheld display artwork",
        "ffffff",
        0,
        0.55,
        ART / ("switch2-display.jpg" if second else "oled-display.jpg"),
    )
    printmat = m.material(
        "Rear logo pad print",
        "8b8c8e" if second else "c4c5c5",
        0,
        0.58,
        ART / ("switch2-insignia.png" if second else "oled-insignia.png"),
        alpha=True,
    )
    letters = m.material(
        "ABXY button legends",
        "afb1b2" if second else "d3d5d6",
        0,
        0.50,
        ART / "joycon-lettering.png",
        alpha=True,
    )
    if second:
        compliance = m.material(
            "Joy-Con 2 factory service markings",
            "242528",
            0,
            0.54,
            ART / "switch2-regulatory.png",
            alpha=True,
        )

    def mesh(n, mat):
        return m.groups[n][mat]

    def slab(n, c, shape, z0, z1, axes=xy):
        plate(mesh(n, c), shape, z0, z1, axes)

    def disk(n, c, cx, cy, r, z0, z1, ax=xy):
        slab(n, c, Point(cx, cy).buffer(r, quad_segs=12), z0, z1, ax)

    W, H, T = (272, 116, 200.2) if second else (242, 102, 175.1)
    w, h, half = W / 2, H / 2, T / 2
    thickness = 13.9 / 2
    # Coordinates registered independently to the official launch front images.
    if second:
        px = lambda v: (v - 324.5) * W / 614
        py = lambda v: (144.5 - v) * H / 259
        sticks = ((60, 82), (589, 148))
        left_cent = (60, 148)
        right_cent = (589, 83)
        misc = ((83, 45), (565, 45), (76, 195), (573, 195))
        dpad_gap = 8.5
        button_r = 4.2
        active_w, active_h = 175.0, 98.46
    else:
        px = lambda v: (v - 324.5) * W / 645
        py = lambda v: (182.5 - v) * H / 270
        sticks = ((49, 117), (600, 192))
        left_cent = (49, 192)
        right_cent = (600, 117)
        misc = ((76, 76), (573, 76), (64, 242), (585, 242))
        dpad_gap = 7.7
        button_r = 3.65
        active_w, active_h = 154.85, 87.10
    r = 2.3
    structural = [
        (-thickness, 1.1),
        (-thickness + 0.35, 0.45),
        (-thickness + 0.93, 0),
        (thickness - 1.1, 0),
        (thickness - 0.3, 0.6),
        (thickness, 1.2),
    ]
    bevel_rect(
        mesh("Tablet chassis", "Matte console polymer"),
        -half,
        -h,
        half,
        h,
        r,
        structural,
        holes=("top", "bottom"),
    )
    # Air exhaust, cartridge flap, 3.5 mm jack and dock/charging interfaces.
    for hi, ax in [(True, top), (False, bottom)]:
        openings = []
        usb = rounded(-4.75, -1.59, 4.75, 1.59, 1.46)
        if not hi or second:
            openings.append(usb)
        if hi:
            jacks = Point(half * 0.50 if second else half * 0.52, 0.25).buffer(
                1.8, quad_segs=12
            )
            openings.append(jacks)
            ventcenters = [-20, -11, -2] if not second else [13, 23, 33]
            if not second:
                ventcenters = [-27 + i * 2.25 for i in range(15)]
            for xx in ventcenters:
                wid = 4.1 if second else 0.72
                openings.append(rounded(xx - wid, -1.75, xx + wid, 2.0, 0.52))
        else:
            for cx in (-half * 0.48, half * 0.48):
                for j in range(8):
                    x = cx + j * 1.45 - 5
                    openings.append(rounded(x - 0.38, -1.0, x + 0.38, 1.2, 0.32))
        side_cutout(
            mesh("Edge surfaces around ports", "Matte console polymer"),
            rectangle(-half + r, -thickness + 0.93, half - r, thickness - 1.1),
            openings,
            h,
            ax,
            1.2,
        )
        for aperture in openings:
            plate(
                mesh("Exhaust and acoustic mesh", "Speaker cloth"),
                aperture,
                h - 1.2,
                h - 1.2,
                ax,
            )
        if not hi or second:
            slab(
                "USB-C center pins",
                "Inside alloy",
                rounded(-3.05, -0.39, 3.05, 0.39, 0.31),
                h - 1.19,
                h - 0.77,
                ax,
            )
    for cx, ww in [(-half * 0.83, 6), (-half * 0.64, 17)]:
        slab(
            "Power and volume rockers",
            "Black edge seams",
            rounded(cx - ww / 2, -2, cx + ww / 2, 1.7, 1.2),
            h - 0.03,
            h + 0.68,
            top,
        )
    slab(
        "Game card door",
        "Black edge seams",
        rounded(half * 0.67, -4.5, half * 0.94, 2.5, 1.6),
        h - 0.08,
        h + 0.08,
        top,
    )
    slab(
        "Game card door",
        "Matte console polymer",
        rounded(half * 0.67 + 0.4, -4.05, half * 0.94 - 0.4, 2.1, 1.15),
        h + 0.08,
        h + 0.13,
        top,
    )
    # Glass is seated in the full tablet assembly, separate from its two detachable controllers.
    glass = rounded(-half + 0.95, -h + 1, half - 0.95, h - 0.95, 1.8)
    slab(
        "Gloss glass bezel",
        "Capacitive panel",
        glass,
        thickness - 0.04,
        thickness + 0.065,
    )
    active = rounded(-active_w / 2, -active_h / 2, active_w / 2, active_h / 2, 0.45)
    flatprint(mesh("Nintendo start screen", display), active, thickness + 0.09)
    for side in (-1, 1):
        # Manufacture a bulbous shell from four bevel sections with a lower seam.
        def outline(d):
            coords = joy_outline(w, half + 0.38, h - 0.13, 2 if second else 1, d)
            return coords if side > 0 else list(reversed([(-x, y) for x, y in coords]))

        actual = [
            (-7.12, 2.3),
            (-6.68, 1.1),
            (-5.42, 0.33),
            (-3.72, 0),
            (3.42, 0),
            (5.63, 0.38),
            (6.67, 1.40),
            (6.91, 2.64),
        ]
        n = ("Right " if side > 0 else "Left ") + ("Joy-Con 2" if second else "Joy-Con")
        for (z0, d0), (z1, d1) in zip(actual, actual[1:]):
            a = outline(d0)
            b = outline(d1)
            for i in range(len(a)):
                j = (i + 1) % len(a)
                mesh(n, "Controller casing").quad(
                    (*a[i], z0), (*a[j], z0), (*b[j], z1), (*b[i], z1)
                )
        slab(
            n,
            "Controller casing",
            Polygon(outline(actual[-1][1])),
            actual[-1][0],
            actual[-1][0],
        )
        slab(
            n,
            "Controller casing",
            scale(Polygon(outline(actual[0][1])), xfact=-1, yfact=1, origin=(0, 0)),
            7.12,
            7.12,
            back,
        )
        # Rail or magnetic coupling insert, the front edge of the joint stays visible in handheld mode.
        sx = side * (half + 0.10)
        slab(
            n + " recessed joint",
            ("Right coral" if side > 0 else "Left blue") if second else "Edge rail",
            rounded(sx - 0.32, -h + 3.4, sx + 0.32, h - 3.4, 0.27),
            -6,
            5.8,
        )
        # Shoulders follow the exterior moulding. Triggers wrap down the rear and stand proud of the enclosure.
        profile = Polygon(outline(0.42))
        rearProf = scale(profile, xfact=-1, yfact=1, origin=(0, 0))
        shoulder = profile.intersection(
            rectangle(-w - 1, h - 14, w + 1, h + 1)
        ).difference(profile.buffer(-2.6))
        slab(n + " shoulder L/R", "Soft black grip", shoulder, -4.33, 5.1)
        zone = rearProf.intersection(rectangle(-w - 1, h - 24, w + 1, h + 0.2))
        rim = zone.difference(rearProf.buffer(-8.4))
        # Leave the separate square eject key exposed next to each trigger.
        inner_strip = rectangle(half - 1, h - 26, half + 8.7, h - 4.8)
        if side > 0:
            inner_strip = scale(inner_strip, xfact=-1, yfact=1, origin=(0, 0))
        rim = rim.difference(inner_strip)
        if second:
            center = -side * (half + 7.0)
            tag = rectangle(center - 2.2, -h + 9, center + 2.2, h - 34)
            flatprint(mesh(n + " rear service markings", compliance), tag, 7.15, back)
        slab(
            n + " sculpted Z trigger",
            "Black edge seams",
            rim.buffer(-0.48),
            7.1,
            12.10,
            back,
        )
        slab(
            n + " Z trigger cap",
            "Soft black grip",
            rim.buffer(-0.98),
            12.10,
            13.50,
            back,
        )
        x = -side * (half + 6.4)
        slab(
            n + " rear release",
            "Soft black grip",
            rounded(x - 3.9, h - 24.1, x + 3.9, h - 17.2, 2.55),
            7.1,
            9.25,
            back,
        )
        for uy in (-h + 7, h - 8):
            screw(
                mesh(n + " fasteners", "Button legends"),
                (-side * (half + 4.7), uy),
                7.05,
                0.89,
                back,
            )
    for i, (sx, sy) in enumerate(sticks):
        x, y = px(sx), py(sy)
        r = 8.8 if second else 7.68
        accent = (
            ("Left blue" if i == 0 else "Right coral") if second else "Black edge seams"
        )
        turn(
            mesh("Analogue stick recess rings", accent),
            x,
            y,
            [
                (0, 6.91),
                (r + 1, 6.91),
                (r + 1, 7.41),
                (r + 0.55, 7.84),
                (r - 0.65, 7.84),
            ],
            segments=60,
        )
        turn(
            mesh("Analogue stick rubber boots", "Black edge seams"),
            x,
            y,
            [
                (r + 0.10, 7.2),
                (r - 0.34, 8.2),
                (r - 2.38, 9.6),
                (r - 3.05, 10.3),
                (r - 3.05, 12),
            ],
            segments=60,
        )
        turn(
            mesh("Concave thumb stick caps", "Soft black grip"),
            x,
            y,
            [
                (4.03, 10.95),
                (r - 0.6, 11.7),
                (r - 0.03, 12.35),
                (r + 0.04, 13.8),
                (r - 0.27, 14.52),
                (r - 1.07, 14.90),
                (r - 2.4, 14.52),
                (r - 4.1, 14.22),
                (0, 14.04),
            ],
            segments=64,
        )
        turn(
            mesh("Thumb stick circular rim", "Stick ribs"),
            x,
            y,
            [(r - 1.1, 14.85), (r - 0.92, 14.92), (r - 0.73, 14.87)],
            segments=64,
        )
    leftxy = (px(left_cent[0]), py(left_cent[1]))
    rightxy = (px(right_cent[0]), py(right_cent[1]))
    for origin, lettered in [(leftxy, False), (rightxy, True)]:
        for j, (dx, dy) in enumerate([(1, 0), (0, -1), (0, 1), (-1, 0)]):
            bx, by = origin[0] + dx * dpad_gap, origin[1] + dy * dpad_gap
            turn(
                mesh("Individual face buttons and D-buttons", "Black edge seams"),
                bx,
                by,
                [(0, 6.89), (button_r + 0.24, 6.89), (button_r + 0.24, 7.23)],
                segments=32,
            )
            turn(
                mesh("Individual face buttons and D-buttons", "Button satin"),
                bx,
                by,
                [
                    (button_r - 0.08, 7.16),
                    (button_r - 0.08, 8.49),
                    (button_r - 0.29, 8.81),
                    (button_r - 0.66, 8.91),
                    (0, 8.91),
                ],
                segments=36,
            )
            if lettered:
                a = button_r * 0.72
                draw_quad(
                    mesh("A B X Y inscriptions", letters),
                    [
                        (bx - a, by + a, 8.93),
                        (bx - a, by - a, 8.93),
                        (bx + a, by - a, 8.93),
                        (bx + a, by + a, 8.93),
                    ],
                    [(j / 4, 0), (j / 4, 0.5), ((j + 1) / 4, 0.5), ((j + 1) / 4, 0)],
                )
            else:
                shape = Polygon(
                    [(bx + 1.18, by), (bx - 0.80, by + 1.14), (bx - 0.80, by - 1.14)]
                )
                shape = rotate(shape, math.degrees(math.atan2(dy, dx)), origin=(bx, by))
                slab("Embossed directional arrows", "Button legends", shape, 8.92, 8.97)
    for i, (sx, sy) in enumerate(misc):
        x, y = px(sx), py(sy)
        if i < 2:
            shape = rounded(x - 2.9, y - 0.89, x + 2.9, y + 0.89, 0.51)
            if i == 1:
                shape = shape.union(rounded(x - 0.9, y - 2.9, x + 0.9, y + 2.9, 0.51))
            slab(
                "Plus and minus keys",
                "Black edge seams",
                shape.buffer(0.19),
                6.91,
                7.08,
            )
            slab("Plus and minus keys", "Button satin", shape, 7.08, 8.14)
        elif i == 2:
            slab(
                "Capture button",
                "Black edge seams",
                rounded(x - 3.03, y - 3.03, x + 3.03, y + 3.03, 0.60),
                6.91,
                7.59,
            )
            disk("Capture glyph", "Button satin", x, y, 1.85, 7.59, 7.63)
        else:
            disk(
                "Home button surround",
                "Inside alloy" if not second else "Black edge seams",
                x,
                y,
                3.95,
                6.91,
                7.19,
            )
            disk("Home button", "Button satin", x, y, 3.35, 7.19, 7.62)
            house = Polygon(
                [
                    (x - 1.70, y),
                    (x, y + 1.68),
                    (x + 1.70, y),
                    (x + 1.17, y),
                    (x + 1.17, y - 1.25),
                    (x - 1.17, y - 1.25),
                    (x - 1.17, y),
                ]
            )
            slab("Home glyph", "Button legends", house, 7.63, 7.68)
            if second:
                cy = py(221)
                a = 2.79
                slab(
                    "GameChat C button",
                    "Button satin",
                    rounded(x - 3.12, cy - 3.12, x + 3.12, cy + 3.12, 0.74),
                    6.91,
                    7.50,
                )
                draw_quad(
                    mesh("C inscription", letters),
                    [
                        (x - a, cy + a, 7.53),
                        (x - a, cy - a, 7.53),
                        (x + a, cy - a, 7.53),
                        (x + a, cy + a, 7.53),
                    ],
                    [(0, 0.5), (0, 1), (0.25, 1), (0.25, 0.5)],
                )
    if second:
        boundary = rounded(-half + 9, -h + 2, half - 9, 0.8, 8.2)
        inner = rounded(-half + 18, -h + 10.1, half - 18, 17.2, 3.3)
        stand = boundary.difference(inner)
        slab(
            "U-shaped kickstand hinge recess",
            "Black edge seams",
            stand.buffer(0.48),
            thickness,
            thickness + 0.16,
            back,
        )
        slab(
            "U-shaped adjustable metal kickstand",
            "Stand trim",
            stand,
            thickness + 0.16,
            thickness + 0.76,
            back,
        )
        for x in (-half + 13, half - 13):
            line(
                mesh("Kickstand pivot axles", "Edge rail"),
                back(x - 3.4, 0.6, 7.04),
                back(x + 3.4, 0.6, 7.04),
                1.1,
                12,
            )
        symbol = rectangle(-22, -19, 22, 20.0)
        flatprint(
            mesh("Switch 2 rear silkscreen", printmat), symbol, thickness + 0.033, back
        )
    else:
        stand = rounded(-half + 1.6, -h + 1.6, half - 1.6, -0.7, 1.9).difference(
            rounded(-4.9, -h - 0.9, 4.9, -h + 6.4, 1.4)
        )
        slab(
            "Wide friction kickstand seam",
            "Black edge seams",
            stand.buffer(0.45),
            thickness,
            thickness + 0.12,
            back,
        )
        slab(
            "Full-width OLED kickstand",
            "Stand trim",
            stand,
            thickness + 0.12,
            thickness + 0.54,
            back,
        )
        for x in (-half + 15, half - 15):
            line(
                mesh("Dual kickstand hinges", "Edge rail"),
                back(x - 4.1, -1.0, 7.02),
                back(x + 4.1, -1.0, 7.02),
                0.81,
                12,
            )
        symbol = rectangle(-12, -34, 12, -10.2)
        flatprint(
            mesh("Nintendo Switch rear silkscreen", printmat),
            symbol,
            thickness + 0.57,
            back,
        )
    name = "device-nintendo-switch-2" if second else "device-nintendo-switch"
    m.write(
        OUT / (name + ".glb"),
        title="Nintendo Switch 2" if second else "Nintendo Switch OLED | White",
        credit="Nintendo product design, display imagery and insignia. Fan-made geometry by SEKAI / 00.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    build(False)
    build(True)
