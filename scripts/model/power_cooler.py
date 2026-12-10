"""Build Thor and the Ryuo base in millimetres.

Run scripts/model/blender/ryuo_cooler.py on work/model-bases/miku-ryuo.glb
to finish the curved display, radiator and fan assembly in Blender.
"""

import json
import math
from pathlib import Path

import numpy as np
from shapely import union_all
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box as rect

from fan_geometry import axial_blades
from gltf_mesh import Model, box, chamfer_box, decal, lathe, plate, xy, xz_top

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/models"
ART = Path(__file__).with_name("power_cooler_art")
TAU = 2 * math.pi
right = lambda u, v, d: (d, v, -u)
left = lambda u, v, d: (-d, v, u)
back = lambda u, v, d: (-u, v, -d)


def rounded(x0, y0, x1, y1, r):
    return rect(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=5)


def panel(m, node, mat, poly, z0, z1, axes=xy):
    plate(m.groups[node][mat], poly, z0, z1, axes)


def graphic(m, node, mat, shape, z, bounds, axes=xy):
    x0, y0, x1, y1 = bounds
    plate(
        m.groups[node][mat],
        shape,
        z,
        z,
        axes,
        lambda x, y: ((x - x0) / (x1 - x0), (y1 - y) / (y1 - y0)),
    )


def printmat(m, name, file, metal=0, rough=0.45):
    return m.material(name, "ffffff", metal, rough, ART / file)


def screw(m, node, x, y, z, r, axes=xy, cap="Steel"):
    ring = Point(x, y).buffer(r, quad_segs=6)
    panel(m, node, cap, ring, z - 0.56, z + 0.16, axes)
    cross = union_all(
        [
            rounded(x - r * 0.63, y - r * 0.13, x + r * 0.63, y + r * 0.13, r * 0.10),
            rounded(x - r * 0.13, y - r * 0.63, x + r * 0.13, y + r * 0.63, r * 0.10),
        ]
    )
    panel(m, node, "Recess", rotate(cross, 27, origin=(x, y)), z + 0.18, z + 0.18, axes)


def hose(m, node, mat, points, r, segments=14):
    """Sweep a circular cross section along a polyline with a parallel-transport frame."""
    a = np.array(points, dtype=float)
    tangent = np.gradient(a, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    seed = np.eye(3)[np.argmin(np.abs(tangent[0]))]
    old = np.cross(tangent[0], seed)
    old /= np.linalg.norm(old)
    rings = []
    normals = []
    for p, t in zip(a, tangent):
        v = old - t * np.dot(old, t)
        v /= np.linalg.norm(v)
        w = np.cross(t, v)
        old = v
        ring = [
            math.cos(j * TAU / segments) * v + math.sin(j * TAU / segments) * w
            for j in range(segments)
        ]
        normals.append(ring)
        rings.append([p + r * n for n in ring])
    mesh = m.groups[node][mat]
    for i in range(len(a) - 1):
        for j in range(segments):
            k = (j + 1) % segments
            vs = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]]
            ns = [normals[i][j], normals[i][k], normals[i + 1][k], normals[i + 1][j]]
            for ix in [(0, 1, 2), (0, 2, 3)]:
                mesh.triangle([vs[k] for k in ix], [ns[k] for k in ix])
    return a, normals


def bezier(a, b, c, d, n):
    return [
        (1 - t) ** 3 * np.array(a)
        + 3 * t * (1 - t) ** 2 * np.array(b)
        + 3 * (1 - t) * t * t * np.array(c)
        + t**3 * np.array(d)
        for t in np.linspace(0, 1, n)
    ]


def rotor(
    m,
    node,
    origin,
    radius,
    blade,
    hub,
    blade_count,
    *,
    top=False,
    hub_art=None,
    label=None,
):
    """A closed, swept airfoil with smooth faces and a finite-thickness rim."""
    m.transforms[node] = {"translation": list(origin)}
    if top:
        m.transforms[node]["rotation"] = [-math.sqrt(0.5), 0, 0, math.sqrt(0.5)]
    m.fan_rotor(node, axis="z", direction=1, label=label)
    hub_radius = (0.30 if hub_art else 0.335) * radius

    def section(radial, chord):
        mid = chord - 0.5
        r = (
            hub_radius
            - 1
            + (radius - hub_radius + 0.4) * radial
            - (0.25 + 2.8 * radial**3) * (2 * mid) ** 4
        )
        sweep = 0.13 * radial + (0.51 if hub_art else 0.40) * radial**2
        width = (
            TAU
            / blade_count
            * (0.90 - 0.28 * radial + 0.15 * math.sin(math.pi * radial))
        )
        camber = (0.8 + 0.95 * math.sin(math.pi * radial)) * (1 - (2 * mid) ** 2)
        height = 1.35 * math.sin(math.pi * radial) + (8.5 - 2.4 * radial) * mid + camber
        thickness = 0.16 + (0.50 - 0.275 * radial) * (1 - (2 * mid) ** 2)
        return r, sweep + width * mid, height, thickness

    def lightfield(point):
        return 0.5 + point[0] / (2 * radius), 0.5 - point[1] / (2 * radius)

    axial_blades(
        m.groups[node][blade],
        blade_count,
        1,
        section,
        uv=lightfield if hub_art else None,
    )
    profile = [
        (0, -5),
        (hub_radius - 1.4, -5),
        (hub_radius, -3.7),
        (hub_radius, 3.7),
        (hub_radius - 0.65, 4.9),
        (hub_radius - 1.8, 5.7),
    ]
    if hub_art:
        profile.append((0, 5.7))
    else:
        profile.extend([(3.12, 5.7), (2.45, 5.15), (2.10, 4.65), (0, 4.65)])
    lathe(m.groups[node][hub], 0, 0, profile, 72)
    if hub_art:
        r = hub_radius - 1.95
        graphic(
            m, node, hub_art, Point(0, 0).buffer(r, quad_segs=18), 5.76, (-r, -r, r, r)
        )


def material_set():
    m = Model()
    for name, color, metal, rough in [
        ("Galvanized chassis", "272a31", 0.6, 0.34),
        ("Graphite polymer", "272a33", 0.19, 0.39),
        ("Recess", "090d13", 0.17, 0.5),
        ("Steel", "606672", 0.8, 0.27),
        ("Sockets", "181c23", 0.12, 0.36),
        ("Contacts", "b79f73", 0.84, 0.24),
        ("Anodized turquoise", "54d5d2", 0.60, 0.32),
        ("Aqua lip", "72e0df", 0.42, 0.26),
        ("Dark teal", "167f85", 0.58, 0.32),
        ("Rose", "ef5199", 0.43, 0.29),
        ("Raw copper", "dca47b", 0.66, 0.28),
        ("Black chrome", "333941", 0.67, 0.23),
    ]:
        m.material(name, color, metal, rough)
    return m


def thor():
    m = material_set()
    n = "Rolled steel housing"
    # The housing core stops below the grille; a black intake well exposes the physical impeller.
    outer = chamfer_box(-94, -74, 94, 74, 1)
    panel(m, n, "Galvanized chassis", outer, -43, -41, xz_top)
    for axes in [xy, back]:
        panel(
            m,
            n,
            "Graphite polymer",
            chamfer_box(-95, -43, 95, 43, 1.2),
            72.3,
            74.5,
            axes,
        )
    panel(m, n, "Galvanized chassis", chamfer_box(-75, -43, 75, 43, 1), 92, 94.8, right)
    panel(m, n, "Recess", outer, 12.8, 13.4, xz_top)
    intake = "135 mm intake shroud and motor spider"
    duct = rounded(-70.1, -70.1, 70.1, 70.1, 5).difference(
        Point(0, 0).buffer(68.3, quad_segs=30)
    )
    panel(m, intake, "Graphite polymer", duct, 23.4, 38.7, xz_top)
    for i in range(16):
        x = -60 + i * 7.8
        panel(m, n, "Black chrome", rect(x, -46, x + 1.1, 43), 13.4, 18.8, xz_top)
    bearing = Point(0, 0).buffer(18.3, quad_segs=14)
    fingers = [
        rotate(
            LineString([(12, 5), (37, 21), (53, 51)]).buffer(2.55, cap_style="flat"),
            a,
            origin=(0, 0),
        )
        for a in (0, 90, 180, 270)
    ]
    panel(
        m,
        intake,
        "Graphite polymer",
        union_all([bearing, *fingers]),
        22.6,
        25.1,
        xz_top,
    )
    panel(m, intake, "Sockets", bearing.buffer(-3), 25.1, 27.3, xz_top)
    m.material("Satin black impeller", "353940", 0.15, 0.35)
    rotor(
        m,
        "Intake_135mm_rotor",
        (0, 32, 0),
        67.5,
        "Satin black impeller",
        "Sockets",
        7,
        top=True,
    )
    grille = "Laser cut eye-pattern intake grille"
    outline = chamfer_box(-94.7, -74.7, 94.7, 74.7, 1.2)
    field = Polygon(
        [
            (-84.9, -64.6),
            (36.4, -64.6),
            (85.4, -26),
            (85.4, 69.35),
            (-57.4, 69.35),
            (-84.9, 47),
        ]
    )
    # The eye is printed across uninterrupted guard bars. The dark gaps in the
    # gallery top view cannot all be interpreted as physical holes.
    slope, pitch, bar_offset = 0.7845, 6.15, -1.96
    slot_radius = 1.65
    limit = field.buffer(-slot_radius)
    vents = []
    for i in range(-25, 26):
        v = bar_offset + pitch * (i + 0.5)
        centreline = LineString(
            [(-200, v - 200 * slope), (200, v + 200 * slope)]
        ).intersection(limit)
        if not centreline.is_empty:
            vents.append(centreline.buffer(slot_radius, quad_segs=5))
    guard = outline.difference(union_all(vents))
    artwork = json.loads((ART / "thor-grille.json").read_text())
    eye_ink = union_all([Polygon(p["outline"], p["islands"]) for p in artwork])
    edge_trim = Polygon([(53.5, -74.7), (94.7, -74.7), (94.7, -42.3)])
    # The guard is pressed down around each aperture. A wall and a slim
    # bevel connect the turquoise face to its recessed steel cut edges.
    inner_guard = outline.difference(union_all([cut.buffer(-0.26) for cut in vents]))
    panel(m, grille, "Graphite polymer", inner_guard, 40.6, 42.11, xz_top)
    panel(m, grille, "Black chrome", guard, 42.11, 42.6, xz_top)
    for x in (-87, 87):
        for z in (-67, 67):
            screw(m, "Intake grille mounting bosses", x, z, 42.97, 1.85, xz_top)
    panel(
        m,
        grille,
        "Anodized turquoise",
        guard.difference(eye_ink.union(edge_trim)),
        42.6,
        42.70,
        xz_top,
    )
    # Rose corner insert and the printed <<01>> bezel legend.
    corner = Polygon([(73.4, -74.6), (94.6, -74.6), (94.6, -58.1)])
    panel(m, grille, "Rose", corner, 42.61, 42.76, xz_top)
    badge = chamfer_box(-15, -3.6, 15, 3.6, 0.9)
    marking = LineString(
        [(-3, -1.85), (-3, 1.85), (-0.3, 1.85), (-0.3, -1.85), (-3, -1.85)]
    ).buffer(0.42)
    marking = marking.union(
        LineString([(0.8, 0.85), (2, 1.85), (2, -1.85)]).buffer(0.44)
    )
    for sense in (-1, 1):
        for dx in (5, 7.5):
            marking = marking.union(
                LineString(
                    [(sense * dx, -1.65), (sense * (dx + 1.6), 0), (sense * dx, 1.65)]
                ).buffer(0.4)
            )
    marking = marking.union(badge.difference(badge.buffer(-0.37)))
    marking = translate(
        rotate(marking, math.degrees(math.atan(slope)), origin=(0, 0)), 68.4, -50.8
    )
    panel(m, grille, "Rose", marking, 42.73, 42.73, xz_top)
    for s, axes, file in [
        ("Visible OLED rail", xy, "thor1.jpg"),
        ("Reverse 01 rail", back, "thor2.jpg"),
    ]:
        g = chamfer_box(-94.5, -42.4, 94.5, 42.4, 1)
        graphic(
            m,
            s,
            printmat(m, s + " print", file, 0.21),
            g,
            74.65,
            (-94.5, -42.4, 94.5, 42.4),
            axes,
        )

    def front_pixel(x, y):
        return (-94.5 + x * 189 / 700, 42.4 - y * 84.8 / 324)

    def shape(coords):
        return (
            Polygon([front_pixel(x, y) for x, y in coords])
            .buffer(1.1, quad_segs=5)
            .buffer(-1.1, quad_segs=5)
        )

    oled = shape([(54, 133), (368, 133), (457, 209), (450, 216), (139, 216), (54, 143)])
    panel(m, "Magnetic OLED module", "Rose", oled, 74.7, 75.7)
    panel(m, "Magnetic OLED module", "Recess", oled.buffer(-0.8), 75.69, 76.18)
    x0, y1 = front_pixel(107, 141)
    x1, y0 = front_pixel(405, 207)
    graphic(
        m,
        "RO Ji and Hatsune Miku pixel display",
        printmat(m, "Dual character OLED", "thor-dual-oled.jpg", 0.04, 0.25),
        oled.buffer(-1),
        76.21,
        (x0, y0, x1, y1),
    )
    p = "Modular harness connectors"
    port_face = chamfer_box(-74.4, -42.5, 74.4, 42.5, 0.7)
    graphic(
        m,
        p,
        printmat(m, "Connector legends", "thor-port-labels.jpg", 0.18),
        port_face,
        94.9,
        (-74.4, -42.5, 74.4, 42.5),
        right,
    )

    def connector(px, py, columns, spacing=4.10, rows=2, edge="Sockets"):
        x = (px / 700 - 0.5) * 148.8
        y = (0.5 - py / 409) * 85
        width = columns * spacing + 1.25
        height = rows * spacing + 1.6
        outer = rounded(
            x - width / 2, y - height / 2, x + width / 2, y + height / 2, 0.55
        )
        holes = []
        for j in range(rows):
            for i in range(columns):
                xx = x + (i - (columns - 1) / 2) * spacing
                yy = y + (j - (rows - 1) / 2) * spacing
                holes.append(
                    chamfer_box(
                        xx - spacing * 0.365,
                        yy - spacing * 0.365,
                        xx + spacing * 0.365,
                        yy + spacing * 0.365,
                        spacing * (0.12 if (i + j) % 2 else 0.035),
                    )
                )
                panel(
                    m,
                    p,
                    "Contacts",
                    rect(xx - 0.36, yy - 0.36, xx + 0.36, yy + 0.36),
                    95.14,
                    96.03,
                    right,
                )
        panel(m, p, edge, outer.difference(union_all(holes)), 95.1, 97.1, right)
        panel(
            m,
            p,
            "Sockets",
            rect(x - 1.45, y - height / 2 - 1.5, x + 1.45, y - height / 2),
            95.2,
            96.65,
            right,
        )

    for y in (119, 210):
        for x in (165, 268, 371):
            connector(x, y, 4)
        for x in (502, 568):
            connector(x, y, 3)
    for x, cols, sp in [
        (86, 1, 4.1),
        (167, 6, 2.85),
        (270, 1, 4.1),
        (427, 9, 4.1),
        (581, 5, 4.1),
    ]:
        connector(x, 303, cols, sp, 2, "Rose" if x == 270 else "Sockets")
    for px, py in [(76, 80), (246, 52), (600, 52), (643, 74), (441, 233)]:
        screw(m, p, (px / 700 - 0.5) * 148.8, (0.5 - py / 409) * 85, 95.15, 1.7, right)
    exhaust = "Honeycomb exhaust and AC inlet"
    shell = chamfer_box(-74.9, -42.8, 74.9, 42.8, 0.9)
    holes = []
    avoid = [rect(-5, -12, 69, 18), rect(-5, -20, 65, -11)]
    for j in range(15):
        for i in range(37):
            xx = -64 + i * 3.52 + (j % 2) * 1.76
            yy = -37 + j * 4.09
            if xx < 66 and not any(a.covers(Point(xx, yy)) for a in avoid):
                holes.append(Point(xx, yy).buffer(1.67, quad_segs=2))
    panel(
        m,
        exhaust,
        "Graphite polymer",
        shell.difference(union_all(holes)),
        92.5,
        94.8,
        left,
    )
    # A second, offset fin plane gives the punched rear field depth.
    panel(m, exhaust, "Recess", shell, 85.5, 86.5, left)
    for x in np.arange(-66, 66, 4.7):
        panel(
            m,
            "Exhaust heat exchanger",
            "Black chrome",
            rect(x, -37, x + 1.35, 23),
            86.4,
            90.9,
            left,
        )
    panel(
        m, exhaust, "Anodized turquoise", rect(-74.6, 24.8, 74.6, 42.6), 94.8, 95, left
    )
    panel(m, exhaust, "Sockets", rounded(17, -12, 67, 16, 1.8), 94.83, 96, left)
    inlet = chamfer_box(36, -9, 64.5, 13, 2.2)
    cavity = Polygon(
        [(39, -6), (62, -6), (62, 5.4), (57.2, 10.4), (43.8, 10.4), (39, 5.4)]
    )
    panel(m, exhaust, "Graphite polymer", inlet.difference(cavity), 96, 97.35, left)
    for x, y in [(43, -0.2), (50.5, 5.2), (58, -0.2)]:
        panel(
            m,
            exhaust,
            "Contacts",
            rect(x - 0.48, y - 2.05, x + 0.48, y + 2.05),
            96.2,
            97.5,
            left,
        )
    for x, wy in [(6, 8.5), (26.6, 9.5)]:
        panel(
            m,
            exhaust,
            "Sockets",
            rounded(x - 6.15, 2 - wy, x + 6.15, 2 + wy, 0.95),
            95.15,
            97.2,
            left,
        )

        # Convex rocker with a dipped centre, pressed rim and inlaid power mark.
        def rocker(u, v, d):
            return left(u, v, d + 0.12 * (v - 2) + 0.022 * (v - 2) ** 2)

        cap = rounded(x - 4.6, 3 - wy, x + 4.6, 1 + wy, 0.65)
        for y in np.linspace(3 - wy, 1 + wy, 9):
            strip = cap.intersection(rect(x - 5, y, x + 5, y + (2 * wy - 2) / 8))
            if strip.area > 0.001:
                panel(m, exhaust, "Black chrome", strip, 97.01, 98.52, rocker)
        ring = Point(x, -1.3).buffer(1.39, quad_segs=8)
        panel(
            m,
            "Inlaid rocker legends",
            "Steel",
            ring.difference(ring.buffer(-0.35)),
            98.54,
            98.66,
            rocker,
        )
        panel(
            m,
            "Inlaid rocker legends",
            "Steel",
            rect(x - 0.22, 4.35, x + 0.22, 7.32),
            98.54,
            98.66,
            rocker,
        )
    for x, y in [(-57, 33), (57, 33), (-68, -38), (69, -38), (8, -38)]:
        screw(m, exhaust, x, y, 95.15, 2.8, left)
    for x, y in [(-84, -63), (84, -63), (-84, 63), (84, 63)]:
        screw(
            m,
            "Underside assembly fasteners",
            x,
            y,
            43.04,
            2.35,
            lambda u, v, d: (u, -d, v),
        )
    m.fan_view((1.38, 0.06, 0))
    m.write(
        OUT / "miku-thor.glb",
        title="ROG Thor 1200W Platinum III RO姬 × 初音未来",
        credit="Exhibit geometry by SEKAI / 00. Industrial design, product gallery details and dual character OLED by ASUS ROG. Hatsune Miku © Crypton Future Media, INC.",
        metres_per_unit=0.001,
    )


def matrix_window(m, node, cx, side, index):
    # A slim matrix faces outward on the top edge of each daisy-chained fan.
    panel(
        m,
        node,
        "Recess",
        chamfer_box(cx - 42, -23.7, cx + 42, -6.9, 1.7),
        side + 0.01,
        side + 0.35,
        xz_top,
    )
    pitch = 2.55
    if index == 1:
        letters = [
            ["10001", "11011", "10101", "10001", "10001"],
            ["111", "010", "010", "010", "111"],
            ["10001", "10010", "11100", "10010", "10001"],
            ["10001", "10001", "10001", "10001", "01110"],
        ]
        rows = ["0".join(letter[row] for letter in letters) for row in range(5)]
    else:
        heights = [2, 3, 4, 3, 2, 4, 5, 3, 2, 4, 3, 2, 3, 5, 4, 2, 3, 4, 2, 3, 5, 3, 2]
        if index == 2:
            heights.reverse()
        rows = ["".join("1" if h >= 5 - y else "0" for h in heights) for y in range(5)]
    for j, row in enumerate(rows):
        for i, char in enumerate(row):
            if char == "1":
                x = cx + (i - (len(row) - 1) / 2) * pitch
                v = -15.4 + (2 - j) * pitch
                panel(
                    m,
                    node,
                    "Dot matrix pixels",
                    rect(x - 1.02, v - 1.02, x + 1.02, v + 1.02),
                    side + 0.38,
                    side + 0.38,
                    xz_top,
                )
    for sign in (-1, 1):
        for v in (-19.3, -15.4, -11.5):
            for dx in (46.5, 50.3, 54.1):
                dot = Point(cx + sign * dx, v).buffer(0.72, quad_segs=3)
                panel(m, node, "Recess", dot, side + 0.04, side + 0.04, xz_top)


def ryuo():
    m = material_set()
    m.material("FEP textile", "44bbbb", 0.12, 0.7)
    m.material("Fine woven yarn", "8ad9d5", 0.09, 0.62)
    blade = m.material(
        "Frosted ARGB impeller",
        "ffffff",
        0.07,
        0.4,
        ART / "ryuo-led-diffusion.jpg",
        glow=[0.025, 0.023, 0.035],
    )
    m.material("Dot matrix pixels", "65e8e1", 0.05, 0.36, glow=[0.09, 0.37, 0.36])
    eye = printmat(m, "Centre fan emblem", "ryuo-hub-eye.jpg", 0.16, 0.3)
    digits = printmat(m, "Outer fan emblems", "ryuo-hub-01.jpg", 0.16, 0.3)
    cy = 73
    # Radiator position leaves the pump and its coolant passage visible below the assembly.
    left_edge = -222
    rad_x = left_edge + 197
    outer = rounded(left_edge, cy - 60, left_edge + 394, cy + 60, 3.0)
    aperture = rect(rad_x - 177, cy - 53, rad_x + 177, cy + 53)
    rad = "394 mm aluminium heat exchanger"
    panel(m, rad, "Galvanized chassis", outer.difference(aperture), -24, 3)
    # Each channel and folded louvre stands away from its neighbours on both sides.
    bank = "Coolant channels and louver fins"
    for y in np.linspace(cy - 52, cy + 52, 15):
        box(
            m.groups[bank]["Graphite polymer"],
            rad_x - 176.8,
            y - 0.78,
            -22,
            rad_x + 176.8,
            y + 0.78,
            1.1,
        )
    mesh = m.groups[bank]["Black chrome"]
    for row in range(14):
        y0 = cy - 52 + 104 / 14 * row + 0.65
        y1 = y0 + 104 / 14 - 1.3
        for i in range(110):
            x0 = rad_x - 176 + i * 3.2
            for a, b in [((x0, y0), (x0 + 1.6, y1)), ((x0 + 1.6, y1), (x0 + 3.2, y0))]:
                for z in (-20.0, -4.0):
                    mesh.quad(
                        (a[0], a[1], z - 1.8),
                        (b[0], b[1], z - 1.8),
                        (b[0], b[1], z),
                        (a[0], a[1], z),
                    )
    for j, fcx in enumerate((rad_x - 120, rad_x, rad_x + 120)):
        node = f"120 mm fan {j + 1} housing"
        square = chamfer_box(fcx - 59.7, cy - 59.8, fcx + 59.7, cy + 59.8, 4.5)
        bore = Point(fcx, cy).buffer(56.7, quad_segs=25)
        panel(m, node, "Graphite polymer", square.difference(bore), 3, 27.5)
        ring = (
            Point(fcx, cy)
            .buffer(57.1, quad_segs=25)
            .difference(Point(fcx, cy).buffer(55.4, quad_segs=25))
        )
        panel(m, node, "Black chrome", ring, 21, 28.05)
        for angle in (0, 90, 180, 270):
            local = Polygon(
                [(58, 52), (52, 58), (35, 58), (32, 55), (56, 31), (58, 34)]
            )
            axis = (0, 0)
            corner = translate(rotate(local, angle, origin=axis), fcx, cy)
            fast = translate(rotate(Point(52.5, 52.5), angle, origin=axis), fcx, cy)
            pad, stripe = (
                ("Aqua lip", "Rose") if angle % 180 == 0 else ("Rose", "Aqua lip")
            )
            relief = union_all(
                [
                    LineString([(40.0, 55.1), (47, 55.1)]).buffer(0.80),
                    LineString([(55.1, 40.0), (55.1, 47)]).buffer(0.80),
                ]
            )
            relief = translate(rotate(relief, angle, origin=axis), fcx, cy)
            panel(
                m,
                node,
                pad,
                corner.difference(fast.buffer(3.2)).difference(relief),
                26.9,
                28,
            )
            panel(m, node, stripe, relief, 27.52, 27.63)
            screw(m, node, fast.x, fast.y, 27.85, 2.48)
            # Inner fan support spokes are visible through the blades when the assembly turns over.
            spoke = LineString(
                [(fcx + 13, cy + 7), (fcx + 33, cy + 16), (fcx + 50, cy + 44)]
            ).buffer(2.2, cap_style="flat")
            panel(m, node, "Sockets", rotate(spoke, angle, origin=(fcx, cy)), 3.1, 5.8)
        seat = Point(fcx, cy).buffer(14.1, quad_segs=14)
        panel(m, node, "Sockets", seat, 4.3, 13.2)
        panel(m, node, "Black chrome", seat.buffer(-3.2), 13, 16)
        matrix_window(m, node, fcx, cy + 59.8, j)
        rotor(
            m,
            f"ARGB rotor {j + 1}",
            (fcx, cy, 20),
            55,
            blade,
            "Graphite polymer",
            7,
            hub_art=eye if j == 1 else digits,
            label=("左扇", "中扇", "右扇")[j],
        )
    # A curved emissive face wraps around the right edge of a real pump housing.
    cx, py = 62, -70
    block = "Pump, cold plate and retention bracket"
    pump_shape = rounded(cx - 42, py - 42, cx + 42, py + 42, 13)
    panel(m, block, "Graphite polymer", pump_shape, -59, -11)
    panel(m, block, "Sockets", pump_shape.buffer(-2), -64, -58.9)
    plate_shape = chamfer_box(cx - 28, py - 31, cx + 28, py + 31, 5.0)
    panel(m, block, "Raw copper", plate_shape, -66, -63.8)
    rear = lambda u, v, d: (2 * cx - u, v, -d)
    graphic(
        m,
        block,
        printmat(m, "Copper contact engraving", "ryuo-copper-etch.jpg", 0.6, 0.33),
        rounded(cx - 11, py - 19.4, cx + 11, py + 19.4, 0.42),
        66.05,
        (cx - 11, py - 19.4, cx + 11, py + 19.4),
        rear,
    )
    for sx in (-1, 1):
        for sy in (-1, 1):
            xx = cx + sx * 39
            yy = py + sy * 39
            arm = LineString([(cx + sx * 26, py + sy * 26), (xx, yy)]).buffer(5.8)
            panel(
                m,
                block,
                "Black chrome",
                arm.difference(Point(xx, yy).buffer(2.8)),
                -64.3,
                -61.4,
            )
            screw(m, block, cx + sx * 11.4, py + sy * 26.5, 66.1, 1.7, rear)
            screw(m, block, cx + sx * 23.1, py + sy * 16, 66.1, 1.7, rear)
        screw(m, block, cx + sx * 24, py, 66.1, 1.7, rear)
    for x in range(-30, 31, 6):
        box(
            m.groups[block]["Sockets"], cx + x, py - 39, -52, cx + x + 2.7, py + 39, -14
        )
    screen = "Curved 6.67-inch AMOLED"
    # Follow the actual glass backing closely through the front-to-side bend.
    path = [(cx - 63.4, 46.7), (cx - 61, 50.55), (cx - 58.8, 51.15), (cx + 48, 51.15)]
    for t in np.linspace(math.pi / 2, 0, 28)[1:]:
        path.append((cx + 48 + 17.6 * math.cos(t), 33.55 + 17.6 * math.sin(t)))
    path += [(cx + 65.6, -3.2)]
    outline = path + [(cx + 64, -8), (cx + 60, -12), (cx - 58, -12), (cx - 64, -6)]
    cross = Polygon([(x, -z) for x, z in outline])
    panel(m, screen, "Graphite polymer", cross.buffer(-0.5), py - 49, py + 49, xz_top)
    for y in (py - 51.5, py + 47.8):
        panel(m, screen, "Dark teal", cross.buffer(0.8), y, y + 4.4, xz_top)
        panel(m, screen, "Aqua lip", cross.buffer(0.9), y + 1.15, y + 4.15, xz_top)

    def glass_surface(path, y0, y1, material, offset=0):
        distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        mesh = m.groups[screen][material]
        for i, ((x0, z0), (x1, z1)) in enumerate(zip(path, path[1:])):
            # Keep both faces together across the broad front of the screen.
            a, b = np.interp(
                distances[i : i + 2], [0, distances[3], distances[-1]], [0, 0.84, 1]
            )
            uv = ((a, 0), (a, 1), (b, 1), (b, 0))
            decal(
                mesh,
                [
                    (x0, y1, z0 + offset),
                    (x0, y0, z0 + offset),
                    (x1, y0, z1 + offset),
                    (x1, y1, z1 + offset),
                ],
                uv,
            )

    # Just the AMOLED glass spans the wrap; use a textured black margin in artwork on all sides.
    screen_print = printmat(
        m, "CN preset — RO Ji and Hatsune Miku", "ryuo-duo.jpg", 0.01, 0.24
    )
    glass_surface(path, py - 42.5, py + 42.5, screen_print, 0.03)
    # Thin light gasket on the front, vent louvres on the rear.
    for y in (py - 45.7, py + 45.6):
        hose(m, screen, "Black chrome", [(x, y, z - 0.15) for x, z in path], 0.8, 7)
    for i in range(15):
        box(
            m.groups[screen]["Recess"],
            cx - 53 + i * 3.1,
            py - 29,
            -12.7,
            cx - 51 + i * 3.1,
            py + 29,
            -11.9,
        )
    # Two separate sleeved hoses with real swept elbows, ferrules and crossed helical threads.
    for j in range(2):
        start = (169, cy + 32 - j * 60, -10)
        mid = (223 + j * 12, -72 + j * 7, 6 + j * 6)
        end = (cx + 5 + j * 14, py - 33, -37 + j * 9)
        p = bezier(start, (193, cy + 23 - j * 60, -7), (241 + j * 12, -34, 4), mid, 35)
        p += bezier(
            mid,
            (215 + j * 14, -153 - j * 4, 9),
            (cx + 16 + j * 19, -159 - j * 6, -32),
            end,
            44,
        )[1:]
        a, ns = hose(m, "Paired sleeved coolant lines", "FEP textile", p, 5.35, 18)
        n = np.array(ns)
        for spin in (-1, 1):
            # Shallow cords twist at opposite pitch and catch highlights like braided yarn.
            for k in range(3):
                line = []
                for i, point in enumerate(a):
                    t = spin * i * 0.79 + k * TAU / 3
                    line.append(
                        point + 5.28 * (math.cos(t) * n[i, 0] + math.sin(t) * n[i, 4])
                    )
                hose(m, "Turquoise braid", "Fine woven yarn", line, 0.28, 5)
        for points in (a[:4], a[-5:]):
            hose(m, "Compression collars", "Graphite polymer", points, 6.9, 18)
            for v in range(0, len(points) - 1, 2):
                hose(
                    m,
                    "Compression collars",
                    "Black chrome",
                    points[v : v + 2],
                    7.16,
                    18,
                )
    wire = bezier(
        (cx - 48, py - 3, -13),
        (cx - 100, py + 7, -25),
        (cx - 30, py + 41, -65),
        (cx + 6, py + 30, -45),
        36,
    )
    hose(m, "Pump power harness", "Recess", wire, 1.7, 10)
    # Recenter the complete displayed configuration including the curved tubing.
    for name in m.groups:
        trs = m.transforms.setdefault(name, {})
        t = trs.get("translation", [0, 0, 0])
        trs["translation"] = [t[0] - 4, t[1] + 0.4, t[2] + 6.2]
    m.fan_view((0.33, -0.10, 0))
    base = ROOT / "work/model-bases/miku-ryuo.glb"
    base.parent.mkdir(parents=True, exist_ok=True)
    m.write(
        base,
        title="ROG Ryuo IV 360 ARGB RO姬 × 初音未来",
        credit="Exhibit geometry by SEKAI / 00. Industrial design, gallery emblems and dual character AMOLED art from ASUS ROG China. Hatsune Miku © Crypton Future Media, INC.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    thor()
    ryuo()
