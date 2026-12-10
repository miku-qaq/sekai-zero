"""Hand-built handhelds in their attached Joy-Con configuration.
https://www.nintendo.com/hk/hardware/detail/switch-oled/index.html
https://www.nintendo.com/hk/hardware/switch2/specs/index.html
https://www.ifixit.com/Guide/Nintendo+Switch+OLED+Model+Fan+Replacement/150096
https://www.ifixit.com/Guide/Nintendo+Switch+2+Fan+Replacement/194217
"""

from board_case_common import *
from shapely.affinity import scale, rotate
from shapely import contains_xy, distance, points
from skimage.measure import marching_cubes
from headphone_shapes import grid, tube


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


def rear_trigger(mesh, outline, upper_y, second):
    """Roll the heel of ZL/ZR down into its seat, following the curved Joy-Con."""
    step = 0.49
    lo_x, lo_y, hi_x, hi_y = outline.bounds
    xs = np.arange(lo_x - 2, hi_x + 2, step)
    ys = np.arange(lo_y - 2, hi_y + 2, step)
    zs = np.arange(6.5, 15.5, step)
    x, y = np.meshgrid(xs, ys, indexing="ij")
    d = distance(points(x, y), outline.boundary)
    d = np.where(contains_xy(outline, x, y), -d, d)
    along = (upper_y - y) / 24.0
    down = np.clip(along, 0, 1)
    outside = 2.0 * (x - lo_x) / (hi_x - lo_x) - 1.0
    # The upper edge is raised and there is a short hollow for the fingertip.
    cap = 13.6 - 2.35 * down**2 - 0.73 * outside**2
    cap -= (0.64 if second else 0.47) * np.exp(-(((down - 0.48) / 0.18) ** 2))
    radius = 1.18 if second else 0.93
    a = d[..., None] + radius
    b = np.maximum(zs - cap[..., None], 8.16 - zs) + radius
    field = (
        np.hypot(np.maximum(a, 0), np.maximum(b, 0))
        + np.minimum(np.maximum(a, b), 0)
        - radius
    )
    verts, faces, normals, _ = marching_cubes(
        field, 0, spacing=(step,) * 3, allow_degenerate=False
    )
    verts += (xs[0], ys[0], zs[0])
    # The scalar field is negative inside, so reverse the sampled gradients.
    verts *= (-1, 1, -1)
    normals *= (1, -1, 1)
    for face in faces:
        pts = verts[face]
        ns = normals[face]
        if np.dot(np.cross(pts[1] - pts[0], pts[2] - pts[0]), ns.mean(axis=0)) < 0:
            pts, ns = pts[::-1], ns[::-1]
        mesh.triangle(pts, ns)


def cooling_assembly(model, second, cx, cy, window, half_height):
    """Local rear section from the iFixit OLED (150096) and Switch 2 (194217) fan guides.

    Use the guide's back-facing x/y coordinates for both generations. Diameters,
    blade pitch, through-thickness dimensions and the interior beyond the fan are
    illustrative. The rear finish is restored by the co-planar cutaway cover.
    """

    def surface(name, material):
        model.transforms.setdefault(name, {}).setdefault("extras", {})[
            "fanInterior"
        ] = True
        return model.groups[name][material]

    def layer(name, material, shape, low, high):
        plate(surface(name, material), shape, low, high, back)

    def circle(x, y, radius):
        return Point(x, y).buffer(radius, quad_segs=24)

    inlet = 16.0 if second else 12.0
    hub = 10.05 if second else 8.7
    outer = inlet + (2.6 if second else 2.0)
    y_exit = half_height - 1.1
    left_edge = cx - inlet * (1.57 if second else 1.78)
    right_edge = cx + inlet * 1.18
    radius = (right_edge - left_edge) / 2
    centre = (left_edge + right_edge) / 2
    sump = circle(centre, cy, radius)
    chamber = sump.union(rectangle(left_edge, cy, right_edge, y_exit - 3.0))
    inlet_cut = circle(cx, cy, inlet)
    layer("Cooling section backing", "Dark inner magnesium", window, -1.0, -0.5)

    layer("Blower motor seat", "Black edge seams", chamber, 0.0, 0.38)
    layer(
        "Blower scroll",
        "Blower polymer",
        chamber.difference(chamber.buffer(-0.9)),
        0.35,
        3.95,
    )
    layer(
        "Stamped blower inlet plate",
        "Pressed aluminium",
        chamber.difference(inlet_cut),
        3.75,
        3.98,
    )
    lip = inlet_cut.buffer(0.34).difference(inlet_cut)
    layer("Drawn inlet lip", "Inside alloy", lip, 3.98, 4.10)

    # The rubber isolated fixing ears and their screws are mounted to the housing.
    mounts = (
        [
            (right_edge + 0.8, cy + 16.5),
            (right_edge + 0.5, cy - 17.2),
            (left_edge - 0.55, cy + 3.8),
        ]
        if second
        else [(right_edge, cy + 13.6), (right_edge, cy - 13.6), (left_edge, cy + 12.0)]
    )
    for x, y in mounts:
        ear = circle(x, y, 2.25)
        layer("Blower fixing ears", "Blower polymer", ear, 2.25, 3.48)
        layer(
            "Motor isolation grommets", "Soft black grip", ear.buffer(-0.42), 3.48, 3.8
        )
        screw(surface("Blower fixing screws", "Inside alloy"), (x, y), 3.80, 1.04, back)

    # The mesh lives in bearing-local coordinates. The rear elevation's basis
    # is a half-turn about Y. Applying that basis to the *node* leaves its pivot
    # fixed while every blade follows a local Z rotation.
    name = "Cooling blower rotor"
    model.transforms[name] = {
        "translation": list(back(cx, cy, 1.9)),
        "rotation": [0, 1, 0, 0],
    }
    model.fan_rotor(name, axis="z", direction=-1)
    model.fan_view((0.05, 3.10, 0), enclosed=True)
    rotor = surface(name, "Graphite impeller")
    turn(
        rotor,
        0,
        0,
        [
            (0, -1.1),
            (outer, -1.08),
            (outer, -0.77),
            (hub, -0.57),
            (hub, 0.68),
            (hub - 0.45, 0.94),
            (hub - 1.4, 1.04),
            (hub - 1.65, 0.92),
            (0, 0.92),
        ],
        segments=80,
    )
    blades = 49 if second else 29
    for index in range(blades):
        phi = math.tau * index / blades

        # Narrow, swept forward-curved vanes. Lift and twist towards the rim.
        def vane(t, flank, roof):
            radius_at_t = hub * 0.98 + (outer - hub * 0.98) * t
            lean = 0.13 * t + 0.11 * t * t + (0.055 * (1 - t) if roof else 0)
            angle = phi - lean + flank * (0.14 if second else 0.19) / radius_at_t
            z = (1.04 + 0.40 * t) if roof else (-0.77 + 0.09 * t)
            return (radius_at_t * math.cos(angle), radius_at_t * math.sin(angle), z)

        for course in range(6):
            a, b = course / 6, (course + 1) / 6
            rotor.quad(
                vane(a, -1, True), vane(b, -1, True), vane(b, 1, True), vane(a, 1, True)
            )
            rotor.quad(
                vane(a, -1, False),
                vane(b, -1, False),
                vane(b, -1, True),
                vane(a, -1, True),
            )
            rotor.quad(
                vane(b, 1, False), vane(a, 1, False), vane(a, 1, True), vane(b, 1, True)
            )
        rotor.quad(
            vane(1, -1, False), vane(1, 1, False), vane(1, 1, True), vane(1, -1, True)
        )
    # Shallow mould marks on the actual black cap give the turning hub visual landmarks.
    for a in (0.34, 2.38, 4.62):
        x, y = hub * 0.46 * math.cos(a), hub * 0.46 * math.sin(a)
        mark = circle(x, y, hub * 0.075)
        plate(
            surface(name, "Black edge seams"),
            mark.difference(mark.buffer(-0.13)),
            0.922,
            0.96,
        )

    # Folded exhaust-fin pack above the fan, with physical air channels.
    span_start, span_end = (-30.5, 20.7) if second else (-38.5, -1.4)
    fin_start_y = y_exit - 4.2
    fin_end_y = y_exit + 0.75
    # The black cavity and the outward-facing tips remain visible through the
    # real exhaust slots when the shell is closed. The full-depth fins are shown
    # when the cutaway opens, so stray subpixel edges never bleed through the lid.
    exterior = model.groups["Cooling section rear cover"]
    throat = rectangle(-span_end - 1.2, -4.0, -span_start + 1.2, 4.0)
    throat_mesh = exterior["Speaker cloth"]
    base = fin_start_y - 0.01
    rim = half_height - 0.8
    plate(throat_mesh, throat, base, base, top)
    path = list(throat.exterior.coords)
    for (xa, ya), (xb, yb) in zip(path, path[1:]):
        throat_mesh.quad(
            top(xb, yb, base), top(xa, ya, base), top(xa, ya, rim), top(xb, yb, rim)
        )
    for x in np.arange(span_start, span_end, 0.82 if second else 0.86):
        plate(
            exterior["Fin alloy"],
            rectangle(-x - 0.19, -2.1, -x, 2.60),
            fin_end_y + 0.01,
            fin_end_y + 0.01,
            top,
        )
        layer(
            "Exhaust fin stack",
            "Fin alloy",
            rectangle(x, fin_start_y, x + 0.19, fin_end_y),
            -2.1,
            2.60,
        )
    layer(
        "Fin rail",
        "Fin alloy",
        rectangle(span_start, fin_start_y - 0.25, span_end, fin_start_y),
        -2.1,
        2.60,
    )
    # A flattened copper pipe follows the left edge of the blower, turns, and
    # lays across the base of the heat exchanger. Only its local section is exposed.
    pipe_path = LineString(
        [
            (left_edge - 6.0, cy - radius - 3.0),
            (left_edge - 5.5, cy + 2.0),
            (left_edge - 3.8, cy + radius * 0.81),
            (left_edge - 1.6, fin_start_y - 5.0),
            (left_edge + 2.2, fin_start_y - 1.7),
            (left_edge + 6.2, fin_start_y - 0.3),
            (right_edge - 1.5, fin_start_y - 0.3),
        ]
    )
    footprint = pipe_path.buffer(2.2 if second else 1.8, quad_segs=5).intersection(
        window
    )
    layer("Flattened copper heat pipe", "Heat-pipe copper", footprint, 4.13, 4.66)
    layer(
        "Rounded copper pipe crown",
        "Burnished copper",
        footprint.buffer(-0.32),
        4.66,
        4.76,
    )

    # Wall thickness exists only inside the digital section. The cover's outer
    # plane matches the surrounding rear plane with no visible decorative seam.
    layer(
        "Section edge of back shell",
        "Matte console polymer",
        window.difference(window.buffer(-0.55)),
        5.50,
        6.83,
    )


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
            "Heat-pipe copper": ("a95d36", 0.66, 0.40),
            "Burnished copper": ("c28156", 0.64, 0.42),
            "Pressed aluminium": ("c3c4c4", 0.58, 0.43),
            "Graphite impeller": ("343537", 0.09, 0.46),
            "Blower polymer": ("25272a", 0.05, 0.61),
            "Fin alloy": ("77797b", 0.53, 0.44),
            "Dark inner magnesium": ("424648", 0.30, 0.57),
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
    # Position in the stripped console, measured in the rear-facing elevation.
    rotor_x, rotor_y = (-0.3, 17.0) if second else (-17.6, 20.6)
    window = (
        rounded(-35.5, -8.9, 24.2, h - 1.9, 2.3)
        if second
        else rounded(-46.4, 1.5, 0.0, h - 1.75, 1.9)
    )
    bevel_rect(
        mesh("Tablet chassis", "Matte console polymer"),
        -half,
        -h,
        half,
        h,
        r,
        structural,
        holes=("top", "bottom"),
        rear_window=window,
    )
    cover_name = "Cooling section rear cover"
    m.transforms[cover_name] = {"extras": {"fanCover": True}}
    slab(cover_name, "Matte console polymer", window, thickness, thickness, back)
    cooling_assembly(m, second, rotor_x, rotor_y, window, h)
    # Air exhaust, cartridge flap, 3.5 mm jack and dock/charging interfaces.
    for hi, ax in [(True, top), (False, bottom)]:
        openings = []
        exhaust_slots = []
        # The upper USB-C on Switch 2 sits to the right of its three exhaust
        # openings. The dock port on both consoles is centred on the underside.
        usb_center = 38.0 if hi and second else 0.0
        usb = rounded(usb_center - 4.75, -1.59, usb_center + 4.75, 1.59, 1.46)
        if not hi or second:
            openings.append(usb)
        if hi:
            jack_x = 50.7 if second else 47.0
            openings.append(Point(jack_x, 0.25).buffer(1.8, quad_segs=12))
            vent_centers = (
                (-12.0, 4.6, 21.4) if second else [3.0 + i * 3.06 for i in range(12)]
            )
            half_width, half_depth = (7.7, 2.25) if second else (0.87, 2.89)
            for x in vent_centers:
                exhaust_slots.append(
                    rounded(
                        x - half_width,
                        -half_depth,
                        x + half_width,
                        half_depth,
                        min(half_width, half_depth) * 0.93,
                    )
                )
            openings.extend(exhaust_slots)
        elif second:
            # Wide intake wells and fine grille apertures at the bottom. The
            # external oval openings are distinct from the smaller speaker slits.
            for side in (-1, 1):
                x = side * 41.0
                grille = rounded(x - 20.3, -2.15, x + 20.3, 2.15, 1.65)
                openings.append(grille)
                pores = []
                for j in range(3):
                    for k in range(27):
                        pos = x - 19.0 + k * 1.44 + (j % 2) * 0.66
                        pores.append(
                            Point(pos, -1.24 + j * 1.20).buffer(0.55, quad_segs=4)
                        )
                plate(
                    mesh("Bottom intake perforated grilles", "Stand trim"),
                    grille.difference(unary_union(pores)),
                    h - 0.66,
                    h - 0.57,
                    ax,
                )
                openings.append(
                    rounded(side * 79.3 - 7.9, 2.0, side * 79.3 + 7.9, 3.22, 0.52)
                )
        else:
            for side in (-1, 1):
                x = side * 41.5
                openings.append(rounded(x - 32.0, -5.47, x + 32.0, -4.28, 0.54))
        side_cutout(
            mesh("Edge surfaces around ports", "Matte console polymer"),
            rectangle(-half + r, -thickness + 0.93, half - r, thickness - 1.1),
            openings,
            h,
            ax,
            1.2,
        )
        for aperture in openings:
            if aperture in exhaust_slots:
                # Through to the metal fin pack; no opaque card painted over the outlet.
                continue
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
                rounded(usb_center - 3.05, -0.39, usb_center + 3.05, 0.39, 0.31),
                h - 1.19,
                h - 0.77,
                ax,
            )
        screw_locations = ([-23.1] if second else [-5.8]) if hi else [-14.2, 14.2]
        for x in screw_locations:
            disk(
                "Console-edge screw ferrules",
                "Black edge seams",
                x,
                -0.1,
                1.64,
                h - 0.018,
                h + 0.018,
                ax,
            )
            screw(
                mesh("Console-edge screws", "Edge rail"), (x, -0.1), h + 0.018, 1.16, ax
            )
        if hi and second:
            disk(
                "Ambient light sensor",
                "Capacitive panel",
                -41.7,
                0,
                1.40,
                h - 0.03,
                h + 0.04,
                top,
            )
            disk(
                "Upper microphone port",
                "Speaker cloth",
                87.6,
                0.1,
                0.61,
                h - 0.04,
                h + 0.05,
                top,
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
        # Continuous normals across the rolled shoulders, including the
        # long side of the handle. Trace the split line in the casting itself.
        actual[3:5] = [
            (-3.72, 0),
            (-1.38, 0),
            (-1.15, 0.16),
            (-0.96, 0.16),
            (-0.76, 0),
            (3.42, 0),
        ]
        shell = [[(*point, z) for point in outline(margin)] for z, margin in actual]
        grid(mesh(n, "Controller casing"), shell, reverse=True)
        grid(
            mesh(n + " mould split", "Black edge seams"),
            [[(*point, z) for point in outline(0.155)] for z in (-1.15, -0.96)],
            reverse=True,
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
        # The fixed key projects over the top edge. Its end follows the
        # exterior corner and narrows as it turns down the outer flank.
        arc = joy_outline(w, half + 0.38, h - 0.13, 2 if second else 1, 0.28)
        path = [(side * (half + 3.9), h - 0.49, 0.38)]
        path.extend((side * x, y, 0.38) for x, y in reversed(arc[:14]) if y > h - 15.7)
        tube(
            mesh(n + " shoulder L/R", "Soft black grip"),
            path,
            np.linspace(3.48, 2.18, len(path)),
            np.linspace(1.79, 1.18, len(path)),
            reference=(0, 0, 1),
            segments=24,
            exponent=0.59,
        )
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
            n + " Z-trigger gasket",
            "Black edge seams",
            rim.buffer(-0.26),
            7.09,
            8.62,
            back,
        )
        rear_trigger(
            mesh(n + " sculpted Z trigger", "Soft black grip"),
            rim.buffer(-0.65),
            h,
            second,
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
        # The light rolls from the rounded edge into the concave thumb bed;
        # a small undercut separates the two moulded rubber pieces.
        lip = [
            (4.03, 10.95),
            (r - 1.44, 11.38),
            (r - 0.62, 11.61),
            (r - 0.18, 12.01),
            (r, 12.51),
            (r + 0.035, 13.67),
            (r - 0.12, 14.28),
            (r - 0.48, 14.72),
            (r - 1, 14.91),
            (r - 1.53, 14.89),
            (r - 2.39, 14.52),
            (r - 4.16, 14.1),
            (1.1, 13.91),
            (0.04, 13.9),
        ]
        angles = np.linspace(0, math.tau, 96, endpoint=False)
        grid(
            mesh("Concave thumb stick caps", "Soft black grip"),
            [
                [(x + rad * math.cos(a), y + rad * math.sin(a), z) for a in angles]
                for rad, z in lip
            ],
            reverse=True,
        )
        disk("Thumb bed", "Soft black grip", x, y, 0.047, 13.89, 13.9)
        turn(
            mesh("Stem shroud separation", "Stick ribs"),
            x,
            y,
            [(r - 3.1, 10.56), (r - 2.94, 10.66), (r - 2.94, 10.89), (r - 3.1, 10.98)],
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
        # Retain the full original UVs on both pieces. Only the small region
        # printed over the fan aperture follows the cover into the cutaway.
        left, base, right, height = symbol.bounds

        def rear_logo_uv(x, y):
            return (x - left) / (right - left), (height - y) / (height - base)

        for node, portion in [
            ("Switch 2 rear silkscreen", symbol.difference(window)),
            (cover_name, symbol.intersection(window)),
        ]:
            plate(
                mesh(node, printmat),
                portion,
                thickness + 0.033,
                thickness + 0.033,
                back,
                rear_logo_uv,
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
        credit="Nintendo product design, display imagery and insignia. Fan-made geometry by SEKAI / 00. Interior cooling cutaway interpreted from iFixit fan replacement photographs; dimensions and impeller geometry approximate.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    build(False)
    build(True)
