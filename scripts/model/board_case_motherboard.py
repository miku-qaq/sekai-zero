"""ROG China X870E-H Gaming WiFi7 S, using the product's own printed faces."""

from board_case_common import *
from shapely.affinity import scale, translate
from gltf_mesh import lathe


def build():
    m = Model()
    palette(
        m,
        {
            "PCB edge": ("36312c", 0.16, 0.55),
            "Anodized graphite": ("373942", 0.65, 0.36),
            "Black polymer": ("1c1c23", 0.1, 0.45),
            "Socket alloy": ("c3bfc0", 0.76, 0.27),
            "Ferrite": ("454750", 0.37, 0.46),
            "Solder": ("c4bbb0", 0.62, 0.4),
            "Copper contacts": ("b99c63", 0.69, 0.33),
            "Socket cavity": ("10131a", 0.05, 0.69),
        },
    )
    front = m.material(
        "China edition board and heatsink prints",
        "ffffff",
        0.07,
        0.55,
        ART / "board-front.jpg",
    )
    rear = m.material(
        "China edition rear solder mask and art",
        "ffffff",
        0.10,
        0.60,
        ART / "board-back.jpg",
    )
    io = m.material("Rear I/O silkscreen", "ffffff", 0.16, 0.48, ART / "ports.jpg")

    def mesh(g, mat):
        return m.groups[g][mat]

    px = lambda x: (x - 451.8) * 0.354
    py = lambda y: (468.5 - y) * 0.354

    def poly(points):
        return Polygon([(px(x), py(y)) for x, y in points])

    def rect(x0, y0, x1, y1, r=0):
        return (
            rounded(px(x0), py(y1), px(x1), py(y0), r)
            if r
            else rectangle(px(x0), py(y1), px(x1), py(y0))
        )

    uv = lambda x, y: ((x / 0.354 + 451.8) / 800, (468.5 - y / 0.354) / 900)

    def block(n, s, z0, z1, mat="Anodized graphite", art=True):
        plate(mesh(n, mat), s, z0, z1)
        if art:
            plate(mesh(n, front), s, z1 + 0.025, z1 + 0.025, uv=uv)

    holes = [
        (135, 61),
        (574, 57),
        (778, 61),
        (135, 502),
        (574, 502),
        (778, 502),
        (135, 852),
        (574, 852),
        (778, 852),
    ]
    pcb = rect(108, 38, 797, 898, 0.65).difference(
        unary_union([Point(px(x), py(y)).buffer(1.65, quad_segs=8) for x, y in holes])
    )
    block("ATX multilayer PCB and nine mounting holes", pcb, -0.8, 0.8, "PCB edge")
    rearUV = lambda x, y: ((x + 122) / 244 * 0.976, (152.5 - y) / 305)
    bshape = scale(pcb, xfact=-1, yfact=1, origin=(0, 0))
    plate(
        mesh("Factory rear silk with both character silhouettes", rear),
        bshape,
        0.84,
        0.84,
        back,
        rearUV,
    )

    def backshape(x0, y0, x1, y1, r):
        return rounded(
            x0 / 780 * 244 - 122,
            152.5 - y1 / 987 * 305,
            x1 / 780 * 244 - 122,
            152.5 - y0 / 987 * 305,
            r,
        )

    retention = backshape(264, 145, 470, 475, 3.8)
    for a, b, c, d in [
        (324, 265, 406, 352),
        (428, 225, 445, 266),
        (290, 358, 309, 400),
        (374, 186, 391, 233),
        (375, 380, 390, 428),
    ]:
        retention = retention.difference(backshape(a, b, c, d, 1.6))
    plate(mesh("AM5 steel rear support", "Socket alloy"), retention, 0.84, 3.1, back)
    plate(mesh("AM5 steel rear support", rear), retention, 3.14, 3.14, back, rearUV)
    # Component heights are visual estimates inferred from the gallery's oblique views.
    cover = poly(
        [(84, 3), (145, 3), (296, 151), (301, 452), (158, 452), (158, 474), (83, 474)]
    )
    block("Raised RO Ji and Miku I/O shroud", cover, 8, 40)
    for i in range(11):
        x = 86 + i * 6
        block(
            "I/O cover lower diagonal ventilation",
            poly(
                [
                    (x, 364 + i * 3),
                    (x + 2, 365 + i * 3),
                    (x + 2, 401 + i * 3),
                    (x, 398 + i * 3),
                ]
            ),
            40,
            40.75,
            "Black polymer",
            False,
        )
    # Chokes and capacitors stand behind the heatsinks and around the socket.
    for i in range(12):
        y = 170 + i * 21
        block("Vcore power stages", rect(348, y, 363, y + 14, 1), 0.85, 6.0, "Ferrite")
    for i in range(10):
        x = 333 + i * 23
        block(
            "Upper VRM power stages", rect(x, 134, x + 16, 151, 1), 0.85, 5.5, "Ferrite"
        )
    block(
        "VRM upper heatsink | ROG MIKU 01",
        poly(
            [
                (246, 62),
                (333, 62),
                (336, 36),
                (503, 36),
                (528, 62),
                (558, 62),
                (595, 99),
                (596, 133),
                (310, 133),
            ]
        ),
        6,
        26,
    )
    for i in range(7):
        block(
            "Vertical VRM cooling fins",
            rect(302 + i * 4.6, 150, 304 + i * 4.6, 451),
            3.5,
            23 - i * 0.25,
            "Anodized graphite",
            False,
        )
    block(
        "AM5 socket substrate", rect(385, 184, 555, 404, 3), 0.82, 4.0, "Black polymer"
    )
    block(
        "LGA1718 retention frame",
        rect(396, 195, 549, 402, 3).difference(rect(415, 240, 527, 356, 4)),
        3.9,
        7,
        "Socket alloy",
    )
    block(
        "Exposed socket contact field",
        rect(415, 239, 527, 356, 4),
        3.91,
        5.0,
        "Copper contacts",
    )
    # Recessed island and staggered contacts inside the AM5 socket. The small
    # gold facets face the release lever, so the field catches the light in rows.
    block(
        "LGA pin bed around the decoupling island",
        rect(415, 239, 527, 356, 3),
        5.01,
        5.19,
        "Socket cavity",
        False,
    )
    pads = mesh("Socket spring contact rows", "Copper contacts")
    for row in range(44):
        for col in range(42):
            if 13 <= col < 29 and 12 <= row < 32:
                continue
            x, y = px(417.5 + col * 2.58 + row % 2 * 0.52), py(241.5 + row * 2.58)
            pads.quad(
                (x - 0.27, y - 0.23, 5.21),
                (x + 0.23, y - 0.23, 5.38),
                (x + 0.27, y + 0.23, 5.43),
                (x - 0.23, y + 0.23, 5.24),
            )
    for x in range(455, 492, 9):
        for y in range(277, 325, 8):
            block(
                "Socket ceramic decouplers",
                rect(x, y, x + 5, y + 3),
                5.19,
                5.67,
                "Ferrite",
                False,
            )
            for u in (x, x + 4):
                block(
                    "Socket solder fillets",
                    rect(u, y, u + 1, y + 3),
                    5.20,
                    5.75,
                    "Solder",
                    False,
                )
    for y in (150, 407):
        block(
            "Cooler retention rails",
            rect(377, y, 567, y + 34, 2.7),
            0.81,
            9,
            "Black polymer",
        )
    for a, b in [
        ((553, 390), (557, 241)),
        ((557, 241), (575, 227)),
        ((575, 227), (571, 212)),
    ]:
        line(
            mesh("AM5 socket release lever", "Socket alloy"),
            (px(a[0]), py(a[1]), 7.7),
            (px(b[0]), py(b[1]), 7.7),
            0.78,
        )

    def contacts(n, xs, ys, width, height, z):
        contacts = mesh(n, "Copper contacts")
        for x in xs:
            for y in ys:
                contacts.quad(
                    (px(x), py(y + height), z),
                    (px(x + width), py(y + height), z),
                    (px(x + width), py(y), z),
                    (px(x), py(y), z),
                )

    for x in (620, 646, 672, 698):
        slot = rect(x, 106, x + 18, 491, 1)
        opening = rect(x + 5.8, 114, x + 12, 482, 0.38)
        block(
            "Four DDR5 DIMM sockets",
            slot.difference(opening),
            0.81,
            10.4,
            "Black polymer",
        )
        block("DIMM socket contact beds", opening, 0.82, 5.3, "Socket cavity", False)
        contacts(
            "DDR5 individually spaced contacts",
            [x + 6.1, x + 10.1],
            np.arange(116, 479, 2.54),
            1.32,
            1.2,
            5.34,
        )
        for y in (98, 479):
            block(
                "DDR5 end latches",
                rect(x - 2, y, x + 20, y + 17, 0.8),
                3.4,
                11.2,
                "Black polymer",
            )
        block("DDR5 key", rect(x + 4, 292, x + 15, 298), 3, 10, "Black polymer")
    for x, y, w, h, cols, rows in [
        (225, 42, 52, 21, 4, 2),
        (279, 42, 52, 21, 4, 2),
        (766, 174, 25, 146, 2, 12),
        (770, 413, 20, 64, 2, 9),
    ]:
        outline = rect(x, y, x + w, y + h, 0.8)
        apertures = []
        for i in range(cols):
            for j in range(rows):
                dx = w / cols
                dy = h / rows
                apertures.append(
                    rect(
                        x + i * dx + 2,
                        y + j * dy + 2,
                        x + (i + 1) * dx - 2,
                        y + (j + 1) * dy - 2,
                        0.3,
                    )
                )
        block(
            "EPS, ATX and internal USB headers",
            outline.difference(unary_union(apertures)),
            0.85,
            10.1,
            "Black polymer",
        )
    for y in (547, 835):
        slot = rect(221, y, 480, y + 23, 0.7)
        opening = rect(229, y + 7, 470, y + 15, 0.35)
        block(
            "PCIe x16 slots and keyed channels",
            slot.difference(opening),
            0.85,
            10.9,
            "Anodized graphite" if y < 600 else "Black polymer",
        )
        block("PCIe contact channel", opening, 0.85, 6, "Socket cavity", False)
        contacts(
            "PCIe individually spaced contacts",
            np.arange(230, 470, 2.79),
            [y + 7.6, y + 12.1],
            1.17,
            1.42,
            6.04,
        )
        block(
            "PCIe eject latches",
            rect(485, y - 6, 522, y + 18, 1.2),
            1,
            9.0,
            "Black polymer",
        )
    block(
        "M.2 heatsink | pixel duo",
        poly([(180, 466), (526, 466), (526, 534), (248, 534), (180, 520)]),
        2,
        12,
    )
    block("Q-release button", rect(523, 467, 550, 534, 1.2), 1, 11, "Black polymer")
    # Lower armor divides into the dark upper module and two diagonally split illustrated covers.
    block(
        "Diagonal M.2 heatsink upper segment",
        poly([(191, 580), (471, 580), (561, 671), (186, 671), (186, 586)]),
        2.3,
        10.7,
    )
    block(
        "Lower M.2 plates with turquoise waveform",
        poly(
            [
                (187, 677),
                (566, 677),
                (646, 756),
                (770, 756),
                (770, 816),
                (201, 816),
                (186, 802),
            ]
        ),
        2.1,
        10.6,
    )
    block(
        "Chipset heatsink | Hatsune Miku portrait",
        poly([(480, 580), (794, 580), (794, 750), (650, 750)]),
        2.3,
        12,
    )
    block(
        "Audio isolation shielding",
        rect(119, 655, 175, 710, 1.2),
        0.9,
        7,
        "Socket alloy",
    )
    for x, y in [
        (159, 792),
        (158, 814),
        (158, 837),
        (731, 74),
        (732, 94),
        (752, 308),
        (752, 335),
        (351, 183),
        (351, 209),
        (351, 239),
        (351, 268),
        (351, 303),
        (351, 336),
        (351, 366),
        (351, 394),
    ]:
        shape = Point(px(x), py(y)).buffer(2.5, quad_segs=6)
        block("Electrolytic capacitors", shape, 0.9, 6.5, "Ferrite", False)
        lathe(
            mesh("Rolled aluminium capacitor shoulders", "Socket alloy"),
            px(x),
            py(y),
            [(2.48, 6.25), (2.51, 6.54), (2.34, 6.86), (2.15, 6.92), (0, 6.92)],
            24,
        )
        cx, cy = px(x), py(y)
        for dy in (-0.15, 0.15):
            line(
                mesh("Pressure relief crease", "Socket cavity"),
                (cx - 1.28, cy + dy - 0.46, 6.94),
                (cx + 1.28, cy + dy + 0.46, 6.94),
                0.059,
                6,
            )
    for x, y in [
        (393, 168),
        (550, 168),
        (393, 426),
        (550, 426),
        (408, 216),
        (531, 216),
        (408, 382),
        (531, 382),
    ]:
        screw(mesh("Torx fasteners", "Socket alloy"), (px(x), py(y)), 9.0, 1.8)

    # Orthographic rear I/O drawing spans the long side of the integrated metal box.
    def ioaxes(u, v, w):
        return (-w, 151 - u, v)

    def panelrect(x0, y0, x1, y1, r=0):
        vals = (
            x0 / 900 * 155,
            1 + (273 - y1) / 273 * 43,
            x1 / 900 * 155,
            1 + (273 - y0) / 273 * 43,
        )
        return rounded(*vals, r) if r else rectangle(*vals)

    ports = [
        (82, 83, 151, 114),
        (82, 132, 151, 164),
        (278, 83, 346, 114),
        (278, 132, 346, 164),
        (405, 83, 472, 114),
        (405, 132, 472, 164),
        (520, 57, 593, 91),
        (520, 106, 593, 140),
        (520, 153, 593, 187),
        (520, 203, 593, 236),
        (626, 154, 696, 187),
        (619, 77, 707, 135),
        (77, 207, 162, 239),
        (281, 209, 346, 235),
        (407, 209, 474, 235),
        (625, 209, 695, 235),
        (810, 191, 856, 237),
    ]
    apertures = [panelrect(*p, 1.1) for p in ports]
    for x, y in [(754, 69), (755, 200), (832, 80), (832, 145)]:
        apertures.append(
            Point(x / 900 * 155, 1 + (273 - y) / 273 * 43).buffer(1.9, quad_segs=8)
        )
    shell = panelrect(4, 2, 897, 270, 1).difference(unary_union(apertures))
    plate(
        mesh("Integrated side I/O cutouts", "Socket alloy"), shell, 129.6, 130.7, ioaxes
    )
    io_uv = lambda u, v: (u / 155, 1 - (v - 1) / 43)
    plate(mesh("Port labels and outlines", io), shell, 130.73, 130.73, ioaxes, io_uv)
    for hole in apertures:
        plate(
            mesh("Recessed I/O port housings", "Socket cavity"),
            hole,
            126.9,
            127.1,
            ioaxes,
        )
        plate(
            mesh("USB tongues, HDMI, network and audio jacks", io),
            hole,
            127.13,
            127.13,
            ioaxes,
            io_uv,
        )
    for u, v in [
        (31, 70),
        (35, 67),
        (-19, 90),
        (29, 31),
        (-77, -41),
        (-63, -23),
        (-49, -9),
        (60, -38),
        (-23, -95),
        (67, 66),
        (72, 56),
        (-0.5, -80),
        (13, 112),
        (50, 21),
        (86, 35),
    ]:
        housing = rounded(u - 0.85, v - 0.52, u + 0.85, v + 0.52, 0.16)
        plate(mesh("Rear mounted SMD packages", "Ferrite"), housing, 0.86, 1.14, back)
        for off in (-0.83, 0.63):
            plate(
                mesh("Soldered end terminations", "Solder"),
                rectangle(u + off, v - 0.47, u + off + 0.21, v + 0.47),
                1.12,
                1.17,
                back,
            )
    m.write(
        OUT / "miku-x870e.glb",
        title="ROG STRIX X870E-H GAMING WIFI7 S HATSUNE MIKU",
        credit="ASUS Republic of Gamers China gallery, product design and printed art. Art by Hanasa © CFM. Museum geometry by SEKAI / 00.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    build()
