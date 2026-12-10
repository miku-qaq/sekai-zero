"""Apple iPhone 17 Pro and 13-inch iPad Pro M5. Millimetre coordinates from Apple's engineering sheets.
https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-17-pro.pdf
https://developer.apple.com/download/files/accessories/dimensional-drawings/ipad-pro-13-inch-m5.pdf
"""

from board_case_common import *


def build(is_phone):
    m = Model()
    width, height, depth = (71.9, 150, 8.75) if is_phone else (215.5, 281.6, 5.1)
    x, y, h = width / 2, height / 2, depth / 2
    finish = "ef9258" if is_phone else "424147"
    palette(
        m,
        {
            "Bead-blasted aluminium": (finish, 0.65, 0.31),
            "Polished chamfer": ("edac7c" if is_phone else "636268", 0.75, 0.25),
            "Enclosure seams": ("a66a48" if is_phone else "29292c", 0.25, 0.56),
            "Display glass": ("08090d", 0.05, 0.13),
            "Soft gasket": ("16151a", 0.16, 0.47),
            "Port interior": ("151516", 0.13, 0.65),
            "Connector alloy": ("817f81", 0.62, 0.34),
            "Optical bezel": ("13141a", 0.57, 0.25),
            "Coated lens glass": ("151b31", 0.31, 0.10),
            "Glass reflection": ("404961", 0.3, 0.18),
            "Flash diffuser": ("ede7c7", 0.03, 0.48),
            "Lens collar": ("e79863" if is_phone else "37363e", 0.72, 0.25),
            "Contact gold": ("b69a6c", 0.62, 0.32),
            "Rear panel": ("fc9657" if is_phone else "414045", 0.23, 0.45),
        },
    )
    screen = m.material(
        "Factory display artwork",
        "ffffff",
        0,
        0.55,
        ART / ("iphone-display.jpg" if is_phone else "ipad-display.jpg"),
    )
    logo = m.material(
        "Apple insignia",
        "d97a43" if is_phone else "17171b",
        0.48,
        0.27,
        ART / "apple-insignia.png",
        alpha=True,
    )

    def mesh(n, mat):
        return m.groups[n][mat]

    def body(n, mat, shape, z0, z1, axes=xy):
        plate(mesh(n, mat), shape, z0, z1, axes)

    def disc(n, mat, cx, cy, r, z0, z1, axes=back, steps=12):
        body(n, mat, Point(cx, cy).buffer(r, quad_segs=steps), z0, z1, axes)

    m.material("Blued lens retaining ring", "303544", 0.64, 0.23)
    m.material("Matte optical baffle", "11121a", 0.10, 0.53)
    m.material("Violet-coated inner element", "383445", 0.38, 0.14)
    sapphire = m.material("Clear sapphire cover", "c4d7ed", 0.02, 0.11)
    cover = m.materials[sapphire][0]
    cover["alphaMode"] = "BLEND"
    cover["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.075

    def optics(cx, cy, radius, top_z, depth, pupil):
        # Independent curved optical elements under a clear cover. The wider
        # stops taper down into the barrel, leaving parallax at an oblique angle.
        def revolve(group, material, rings):
            turn(
                mesh(group, material),
                cx,
                cy,
                [(radius * r, top_z - depth * d) for r, d in rings],
                back,
                segments=72,
            )

        revolve(
            "Lens window retaining lip",
            "Blued lens retaining ring",
            [(1, 0.16), (0.997, 0.04), (0.972, 0), (0.928, 0.015), (0.906, 0.21)],
        )
        revolve(
            "Light-trap rings",
            "Matte optical baffle",
            [
                (0.915, 0.15),
                (0.89, 0.31),
                (0.84, 0.32),
                (0.82, 0.47),
                (0.77, 0.48),
                (0.745, 0.61),
                (0.65, 0.68),
            ],
        )
        revolve(
            "Outer optical element",
            "Coated lens glass",
            [(0.76, 0.50), (0.71, 0.42), (0.62, 0.37), (0.50, 0.34), (pupil, 0.37)],
        )
        revolve(
            "Iris surround",
            "Violet-coated inner element",
            [(pupil + 0.066, 0.41), (pupil + 0.026, 0.49), (pupil, 0.64)],
        )
        revolve(
            "Dark camera pupil",
            "Matte optical baffle",
            [(pupil, 0.64), (pupil * 0.78, 0.80), (0, 0.86)],
        )
        revolve(
            "Sapphire objective cover",
            sapphire,
            [(0.93, 0.055), (0.81, 0.041), (0.62, 0.027), (0.40, 0.016), (0, 0.014)],
        )

    radius = 13.2 if is_phone else 13.6
    flat = h - (1.49 if is_phone else 0.44)
    profile = [
        (-h, 1.8 if is_phone else 0.56),
        (-h + 0.12, 1.05 if is_phone else 0.3),
        (-flat - 0.18, 0.13),
        (-flat, 0),
        (flat, 0),
        (flat + 0.18, 0.13),
        (h - 0.12, 0.8 if is_phone else 0.3),
        (h, 1.43 if is_phone else 0.55),
    ]
    bevel_rect(
        mesh("Continuous-corner unibody", "Bead-blasted aluminium"),
        -x,
        -y,
        x,
        y,
        radius,
        profile,
        holes=("top", "bottom"),
    )
    # The central, planar portion of both short edge walls is pierced all the way into
    # dark acoustic ducts. Raised buttons, USB tongue and captive screw heads are separate meshes.
    for is_bottom in (True, False):
        axes = bottom if is_bottom else top
        apertures = []
        usb = rounded(-4.5, -1.55, 4.5, 1.55, 1.5)
        if is_bottom:
            apertures.append(usb)
        if is_phone:
            if is_bottom:
                for offset in [
                    -19.6,
                    -17.3,
                    -15.0,
                    -12.7,
                    10.8,
                    13.1,
                    15.4,
                    17.7,
                    20.0,
                ]:
                    apertures.append(Point(offset, -0.15).buffer(0.55, quad_segs=6))
                for offset in (-8.1, 8.1):
                    disc(
                        "Pentalobe fasteners",
                        "Connector alloy",
                        offset,
                        0,
                        0.69,
                        y - 0.07,
                        y + 0.02,
                        axes,
                    )
                    disc(
                        "Pentalobe recesses",
                        "Port interior",
                        offset,
                        0,
                        0.22,
                        y + 0.025,
                        y + 0.03,
                        axes,
                        3,
                    )
        else:
            for center in (-54.5, 54.5):
                for j in range(20):
                    apertures.append(
                        Point(center + (j - 9.5) * 1.95, 0).buffer(0.50, quad_segs=5)
                    )
            if not is_bottom:
                apertures.append(Point(0, 0).buffer(0.39, quad_segs=6))
        side_cutout(
            mesh("Machined edge perforations", "Bead-blasted aluminium"),
            rectangle(-x + radius, -flat, x - radius, flat),
            apertures,
            y,
            axes,
        )
        for aperture in apertures:
            plate(
                mesh("Acoustic and USB cavities", "Port interior"),
                aperture,
                y - 1.0,
                y - 1.0,
                axes,
            )
        if is_bottom:
            body(
                "USB-C center tongue",
                "Connector alloy",
                rounded(-3.09, -0.34, 3.09, 0.34, 0.26),
                y - 0.93,
                y - 0.55,
                axes,
            )
            # The shadowed socket has a folded spring shell and a fine row
            # of contacts bonded to both faces of the mid-plate.
            body(
                "USB-C formed sleeve",
                "Connector alloy",
                usb.buffer(-0.025).difference(usb.buffer(-0.19)),
                y - 0.97,
                y - 0.085,
                axes,
            )
            for pin in range(12):
                cx = (pin - 5.5) * 0.47
                for depth_offset in (-0.35, 0.35):
                    body(
                        "USB-C terminal contacts",
                        "Contact gold",
                        rectangle(
                            cx - 0.085,
                            depth_offset - 0.018,
                            cx + 0.085,
                            depth_offset + 0.018,
                        ),
                        y - 0.94,
                        y - 0.58,
                        axes,
                    )
    aw, ah = (66.57, 144.73) if is_phone else (199.5, 265.7)
    glass = (
        Polygon(contour(-x + 1.30, -y + 1.3, x - 1.3, y - 1.3, radius - 1.22))
        if is_phone
        else Polygon(contour(-x + 0.57, -y + 0.57, x - 0.57, y - 0.57, radius - 0.58))
    )
    body("Precision fit front glass", "Display glass", glass, h - 0.03, h + 0.04)
    active = Polygon(
        contour(-aw / 2, -ah / 2, aw / 2, ah / 2, 10.15 if is_phone else 8.55)
    )
    flatprint(mesh("OLED display image", screen), active, h + 0.065)
    # The supplied iPhone wallpaper includes the pill; the black lens and sensor sit on top of it.
    if is_phone:
        body(
            "Dynamic Island sensor mask",
            "Display glass",
            rounded(-10.3, y - 11.25, 10.3, y - 6.13, 2.5),
            h + 0.07,
            h + 0.095,
        )
        disc(
            "TrueDepth camera coating",
            "Coated lens glass",
            7.05,
            y - 8.7,
            0.76,
            h + 0.10,
            h + 0.11,
            xy,
        )
        body(
            "Receiver slot",
            "Port interior",
            rounded(-6.9, y - 2.30, 6.9, y - 1.92, 0.17),
            h + 0.055,
            h + 0.07,
        )
    else:
        for dy, r, mat in [
            (0, 1.62, "Coated lens glass"),
            (8, 0.80, "Optical bezel"),
            (-11, 0.71, "Coated lens glass"),
            (-17.8, 0.58, "Optical bezel"),
        ]:
            disc(
                "Landscape TrueDepth array",
                mat,
                x - 4.02,
                dy,
                r,
                h + 0.05,
                h + 0.08,
                xy,
            )

    def key(n, axes, normal, y0, y1, key_depth, mat):
        # The local long axis is Y on both side walls, with the short axis along Z.
        shape = rounded(-key_depth / 2, y0, key_depth / 2, y1, key_depth * 0.47)
        body(n, "Soft gasket", shape.buffer(0.17), normal - 0.01, normal + 0.12, axes)
        rise = 0.39 if is_phone else 0.28
        if "Camera Control" in n:
            # Flush sapphire touch strip has a metal surround and a separate glass insert.
            body(n, "Lens collar", shape, normal + 0.04, normal + 0.16, axes)
            body(
                n, "Rear panel", shape.buffer(-0.26), normal + 0.15, normal + 0.18, axes
            )
        else:
            bevel_rect(
                mesh(n, mat),
                -key_depth / 2,
                y0,
                key_depth / 2,
                y1,
                key_depth * 0.47,
                [
                    (normal + 0.10, 0.15),
                    (normal + 0.15, 0.01),
                    (normal + rise, 0.015),
                    (normal + rise + 0.10, 0.10),
                    (normal + rise + 0.15, 0.22),
                ],
                axes,
            )

    if is_phone:
        key(
            "Action button", left, x, y - 37.65, y - 31.1, 2.7, "Bead-blasted aluminium"
        )
        key("Volume up", left, x, y - 53.9, y - 42.8, 2.7, "Bead-blasted aluminium")
        key("Volume down", left, x, y - 68.6, y - 57.5, 2.7, "Bead-blasted aluminium")
        key("Side button", right, x, y - 63.7, y - 46.2, 2.8, "Bead-blasted aluminium")
        key(
            "Recessed Camera Control sapphire",
            right,
            x,
            y - 123.0,
            y - 106.1,
            2.6,
            "Polished chamfer",
        )
        for axes in (left, right):
            for yy in (y - 15, -y + 15):
                body(
                    "Antenna breaks",
                    "Enclosure seams",
                    rectangle(-flat + 0.08, yy - 0.45, flat - 0.08, yy + 0.45),
                    x,
                    x + 0.01,
                    axes,
                )
        # Rear unibody includes the broad top plateau and a separately inset Ceramic Shield panel.
        glassback = Polygon(contour(-x + 3.25, -y + 3.15, x - 3.25, y - 48.6, 8.1))
        body(
            "Rear Ceramic Shield insert",
            "Enclosure seams",
            glassback.buffer(0.14),
            h,
            h + 0.055,
            back,
        )
        body(
            "Cosmic Orange rear glass",
            "Rear panel",
            glassback,
            h + 0.055,
            h + 0.1,
            back,
        )
        bevel_rect(
            mesh("Wide aluminium camera plateau", "Bead-blasted aluminium"),
            -x + 1.8,
            y - 46.5,
            x - 1.8,
            y - 2.2,
            12.0,
            [
                (h - 0.02, 0),
                (h + 0.55, 0.22),
                (h + 1.5, 0.67),
                (h + 2.12, 1.27),
                (h + 2.55, 2.28),
            ],
            back,
        )
        cameras = [
            (-x + 14.37, y - 14.37),
            (-x + 14.37, y - 33.61),
            (-x + 32.38, y - 23.98),
        ]
        base = h + 2.55
        for i, (cx, cy) in enumerate(cameras):
            turn(
                mesh("Machined lens collars", "Lens collar"),
                cx,
                cy,
                [
                    (7.95, base - 0.18),
                    (8.1, base + 0.03),
                    (7.93, base + 0.8),
                    (7.52, base + 1.58),
                    (7.29, base + 1.83),
                ],
                back,
            )
            # Three optical stops have different apparent diameters.
            optics(cx, cy, 7.36, base + 1.91, 1.64, (0.43, 0.33, 0.36)[i])
        sx = -x + 58.03
        disc(
            "True Tone flash bezel",
            "Lens collar",
            sx,
            y - 13.82,
            3.17,
            base,
            base + 0.21,
        )
        disc(
            "True Tone flash diffuser",
            "Flash diffuser",
            sx,
            y - 13.82,
            2.87,
            base + 0.21,
            base + 0.25,
        )
        for r in (0.78, 1.12, 1.49, 1.86, 2.24, 2.60):
            turn(
                mesh("Flash diffuser Fresnel grooves", "Flash diffuser"),
                sx,
                y - 13.82,
                [(r - 0.10, base + 0.25), (r, base + 0.34), (r + 0.055, base + 0.251)],
                back,
                segments=64,
            )
        disc(
            "LiDAR sensor surround",
            "Optical bezel",
            sx,
            y - 34.16,
            3.32,
            base,
            base + 0.15,
        )
        disc(
            "LiDAR sensor glass",
            "Coated lens glass",
            sx,
            y - 34.16,
            2.8,
            base + 0.15,
            base + 0.18,
        )
        disc("Rear microphone", "Port interior", sx, y - 23.98, 0.54, base, base + 0.1)
        stamp = rectangle(-8.55, -30.3, 8.55, -8.8)
        flatprint(mesh("Tone-on-tone maker mark", logo), stamp, h + 0.13, back)
    else:
        key(
            "Volume buttons",
            right,
            x,
            y - 24.04,
            y - 14.70,
            1.9,
            "Bead-blasted aluminium",
        )
        key(
            "Volume buttons",
            right,
            x,
            y - 36.58,
            y - 27.01,
            1.9,
            "Bead-blasted aluminium",
        )
        body(
            "Top button",
            "Polished chamfer",
            rounded(x - 32.1, -1.42, x - 19.4, 1.42, 1.3),
            y - 0.01,
            y + 0.34,
            top,
        )
        body(
            "Magnetic Pencil charging surface",
            "Enclosure seams",
            rounded(-1.27, -17.1, 1.27, 17.1, 1.19),
            x - 0.01,
            x + 0.025,
            right,
        )
        stamp = rectangle(-14.1, -17.95, 14.1, 17.95)
        flatprint(mesh("Polished Apple insignia", logo), stamp, h + 0.03, back)
        # Back-camera turret and grouped sensors per sheet 2 of the M5 accessory drawing.
        bevel_rect(
            mesh("Camera turret", "Polished chamfer"),
            -x + 6.4,
            y - 34.1,
            -x + 36,
            y - 6.3,
            8.7,
            [(h - 0.02, 0), (h + 0.48, 0.22), (h + 1.18, 0.68), (h + 1.58, 1.17)],
            back,
        )
        base = h + 1.62
        body(
            "Camera island glass",
            "Rear panel",
            rounded(-x + 7.67, y - 32.98, -x + 34.77, y - 7.62, 6.9),
            base - 0.08,
            base,
            back,
        )
        cx, cy = -x + 14.8, y - 14.7
        turn(
            mesh("Main rear camera anodized bezel", "Optical bezel"),
            cx,
            cy,
            [
                (5.45, base - 0.02),
                (5.48, base + 0.21),
                (5.17, base + 0.63),
                (4.50, base + 0.74),
                (4.41, base + 0.67),
            ],
            back,
        )
        optics(cx, cy, 4.54, base + 0.86, 0.65, 0.39)
        for u, v, r, mat in [
            (14.8, 26.1, 4.2, "Coated lens glass"),
            (27.4, 12.2, 1.63, "Optical bezel"),
            (27.4, 20.6, 2.88, "Flash diffuser"),
            (27.4, 28.25, 0.64, "Port interior"),
        ]:
            disc(
                "LiDAR, flash, ambient light sensor and microphone",
                mat,
                -x + u,
                y - v,
                r,
                base,
                base + 0.05,
            )
        for j in (-1, 0, 1):
            disc(
                "Smart Connector insulators",
                "Enclosure seams",
                j * 5.27,
                -y + 12,
                0.9,
                h,
                h + 0.04,
            )
            disc(
                "Smart Connector electrical contacts",
                "Contact gold",
                j * 5.27,
                -y + 12,
                0.71,
                h + 0.04,
                h + 0.066,
            )
    name = "device-iphone-17-pro" if is_phone else "device-ipad-pro-m5"
    m.write(
        OUT / (name + ".glb"),
        title="iPhone 17 Pro | Cosmic Orange"
        if is_phone
        else "iPad Pro 13-inch (M5) | Space Black",
        credit="Product design and display photography: Apple. Dimensions based on Apple accessory engineering drawings. Fan-made geometry: SEKAI / 00.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    build(True)
    build(False)
