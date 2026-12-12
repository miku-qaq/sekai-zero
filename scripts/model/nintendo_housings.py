"""Injection moulds and rear controls on the two official Nintendo Pro controllers."""

from itertools import pairwise
from pathlib import Path

import numpy as np
from gltf_mesh import decal, lathe, xz_top
from headphone_shapes import grid
from power_cooler import hose, panel, rounded
from scipy.interpolate import PchipInterpolator
from shapely.geometry import MultiLineString, Point
from shapely.geometry.polygon import orient


def handle_join(x, y, back=False):
    # The replaceable rubberised handles climb the shoulder at the outer corners.
    heights = [-54, -26, -18, -7, 8, 20, 38, 50]
    widths = [25, 30, 36, 44, 54, 62, 76, 82]
    if back:
        widths = [25, 30, 34, 39, 50, 64, 76, 82]
    return abs(x) - np.interp(y, heights, widths)


# Meridian of the second-generation face insert, traced from its front elevation.
_FACE_EDGE = PchipInterpolator(
    [0, 22, 29, 34, 40, 46, 51, 55, 58, 60, 62, 64, 76],
    [-18.2, -18.2, -18.1, -17.3, -14.5, -8.7, -1.2, 7, 15.7, 24, 33, 42, 50],
)
_FACE_SLOPE = _FACE_EDGE.derivative()


def faceplate_edge(x, y):
    # The perpendicular distance keeps a constant-width seam around the steep sides.
    width = np.clip(abs(x), 0, 76)
    return (y - _FACE_EDGE(width)) / np.hypot(1, _FACE_SLOPE(width))


def key_well(x, y):
    transversal = abs(x) - 44 - (y + 9) * 0.35
    return np.exp(-((transversal / 7.9) ** 4) - ((y + 9) / 11.1) ** 4)


def materials(controller):
    m = controller.m
    if controller.two:
        m.material("Graphite face insert", "44474a", 0.09, 0.48)
        m.material("Fine satin overmould", "35373a", 0.035, 0.59)
        m.material("Thumb rubber", "414347", 0.02, 0.61)
        m.material("Sliding collar", "b8bcc0", 0.22, 0.32)
        m.material("Silver print", "babec1", 0.08, 0.4)
        atlas = Path(__file__).with_name("controller_art") / "legends.png"
        m.material("Carbon print", "080a0d", 0.04, 0.48, atlas, alpha=True)
        m.material("Shoulder print", "848890", 0.06, 0.47, atlas, alpha=True)
    else:
        m.material("Smoke tinted polycarbonate", "585a5b", 0.025, 0.27)
        smoke, _ = m.materials["Smoke tinted polycarbonate"]
        smoke.update(alphaMode="BLEND")
        smoke["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.61
        m.material("Inner charcoal liner", "292b2c", 0.025, 0.58)
        m.material("Injection mould ribs", "414342", 0.04, 0.49)


def surfaces(controller, pos, normals):
    x, y, z = pos.T
    if controller.two:
        edge = faceplate_edge(x, y)
        face = (normals[:, 2] - 0.4) * 25
        parting = z - (controller.front(x, y) + controller.rear(x, y)) * 0.5
        return [
            # Clip the two sides separately. A whole triangle may span the
            # narrow joint without having any vertices inside the joint.
            ("Graphite face insert", np.minimum(edge - 0.19, face)),
            ("Recess", np.minimum.reduce([edge + 0.19, face, 36 - y])),
            ("Fine satin overmould", parting - 0.14),
            ("Seam", np.minimum(parting + 0.14, 36 - y)),
            ("Fine satin overmould", np.ones(len(y))),
        ]
    front_weight = np.clip((z + 9) / 20, 0, 1)
    join = handle_join(x, y) * front_weight + handle_join(x, y, True) * (
        1 - front_weight
    )
    return [
        ("Seam", 0.30 - abs(join)),
        ("Pebble mould grip", join),
        ("Smoke tinted polycarbonate", np.ones(len(y))),
    ]


def beneath_shell(controller):
    n = "Internal ribs visible through the smoked housing"
    # Raised ribs and socket bosses sit between the core and the clear outer skin.
    for side in (-1, 1):
        for pattern in (
            [(8, -15), (8, -10), (14, -6), (14, 4), (20, 11)],
            [(19, 10), (23, 16), (24, 25), (28, 29)],
            [(26, -15), (29, -10), (35, -9), (43, -1)],
            [(31, 35), (36, 31), (41, 32), (48, 28)],
            [(8, 32), (10, 27), (13, 26), (17, 28)],
        ):
            path = [
                (side * x, y, controller.front(side * x, y) - 1.18) for x, y in pattern
            ]
            hose(controller.m, n, "Injection mould ribs", path, 0.34, 8)
        for x, y, r in [(29, -9.1, 1.8), (29, 28, 2.1), (7.5, 31.5, 1.4)]:
            ring = Point(side * x, y).buffer(r, quad_segs=10)
            controller.surface(
                n,
                "Injection mould ribs",
                ring.difference(ring.buffer(-0.49)),
                -1.49,
                -0.83,
            )


def rear_mark(controller):
    n = "Rear moulded manufacturer mark"
    mat = "Nintendo raised lettering"
    controller.m.material(mat, "252628" if controller.two else "525454", 0.06, 0.52)
    y = 13.0 if controller.two else 11.2
    # The authentic wordmark and capsule share the same low-relief mould finish.
    texture = Path(__file__).with_name("controller_art") / "nintendo-relief.png"
    name = "Nintendo relief transfer"
    controller.m.material(
        name, "242526" if controller.two else "55575a", 0.04, 0.52, texture, alpha=True
    )
    capsule = rounded(-14.8, y - 3.1, 14.8, y + 3.1, 3.0)
    controller.surface(
        n, mat, capsule.difference(capsule.buffer(-0.48)), 0.035, 0.22, True
    )
    controller.lens(
        n,
        name,
        0,
        y,
        0.26,
        21.8,
        4,
        axes=lambda u, v, d: (-u, v, controller.rear(-u, v) - d),
    )


def paddle_ring(controller, center, border, scale, lift):
    xy = center + scale * (border - center)
    x, y = xy.T
    z = controller.rear(x, y) - lift
    dx = (controller.rear(x + 0.05, y) - controller.rear(x - 0.05, y)) / 0.10
    dy = (controller.rear(x, y + 0.05) - controller.rear(x, y - 0.05)) / 0.10
    normals = np.column_stack([dx, dy, -np.ones(len(xy))])
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    return np.column_stack([xy, z]), normals


def secondary_keys(controller, spline):
    n = "Inset GL and GR rear paddles"
    keys = [
        (42, -19),
        (46, -16.5),
        (51.3, -11.7),
        (52, -6.8),
        (50.7, 0.4),
        (48.8, 3.9),
        (46.5, 4.3),
        (43.4, 2.6),
        (39.6, -3),
        (36.7, -10.2),
        (36.9, -12.6),
        (39.8, -15.2),
    ]
    for side in (-1, 1):
        key = spline([(side * x, y) for x, y in keys], 4)
        # Each cross-section rolls over the lip and stays flush to the curved grip.
        border = np.asarray(key.exterior.coords[:-1])
        center = np.asarray(key.centroid.coords[0])
        if key.exterior.is_ccw:
            border = border[::-1]

        sections = [
            (1.061, 0.10),
            (1.042, 0.22),
            (1.006, 0.20),
            (1.0, 0.32),
            (0.962, 0.57),
            (0.915, 0.72),
            (0.73, 0.81),
            (0.49, 0.88),
            (0.24, 0.92),
            (0, 0.93),
        ]
        for i, ((s0, h0), (s1, h1)) in enumerate(pairwise(sections)):
            outer, no = paddle_ring(controller, center, border, s0, h0)
            inner, ni = paddle_ring(controller, center, border, s1, h1)
            mat = "Seam" if i < 3 else "Fine satin overmould"
            prim = controller.m.groups[n][mat]
            for j in range(len(border)):
                k = (j + 1) % len(border)
                prim.triangle([outer[j], outer[k], inner[k]], [no[j], no[k], ni[k]])
                if s1:
                    prim.triangle([outer[j], inner[k], inner[j]], [no[j], ni[k], ni[j]])

        controller.lens(
            n,
            "Black ink",
            -center[0],
            center[1],
            1.00,
            3.15,
            2.1,
            "GL" if side < 0 else "GR",
            axes=lambda u, v, d: (-u, v, controller.rear(-u, v) - d),
        )


def jack(controller):
    wall = lambda u, v, d: (u, -d, v)
    n = "Recessed four pole audio jack"
    for out, inner, start, end, mat in [
        (2.72, 1.91, 20.25, 21.26, "Lower casting"),
        (1.94, 1.72, 17.25, 21.28, "Rim"),
        (1.73, 1.53, 15.9, 20.6, "Recess"),
    ]:
        ring = Point(0, 1.8).buffer(out, quad_segs=14)
        bore = Point(0, 1.8).buffer(inner, quad_segs=14)
        panel(controller.m, n, mat, ring.difference(bore), start, end, wall)
    panel(
        controller.m,
        n,
        "Recess",
        Point(0, 1.8).buffer(1.68, quad_segs=12),
        15.4,
        16,
        wall,
    )


def switch2_stick(controller, center, cap):
    x, y = center
    z = controller.front(x, y)
    gx = controller.front(x + 0.5, y) - controller.front(x - 0.5, y)
    gy = controller.front(x, y + 0.5) - controller.front(x, y - 0.5)
    parts = controller.m.groups["Offset analogue sticks"]
    # A flared seat follows the face panel. Keep the bearing and shaft vertical.
    cap(
        parts["Graphite face insert"],
        x,
        y,
        z,
        [
            (0, -0.75),
            (13.7, -0.75),
            (13.45, 0.12),
            (13.12, 0.54),
            (12.55, 1.17),
            (11.82, 1.72),
            (11.38, 1.93),
            (10.82, 2.0),
            (10.41, 1.88),
            (10.17, 1.52),
            (10.06, 0.46),
            (0, 0.42),
        ],
        slope=(gx, gy),
    )
    cap(
        parts["Glossy well"],
        x,
        y,
        z,
        [
            (0, 0.35),
            (10.38, 0.35),
            (10.26, 1.4),
            (9.62, 2.21),
            (8.4, 3.4),
            (6, 4.04),
            (0, 4.08),
        ],
    )
    cap(
        parts["Sliding collar"],
        x,
        y,
        z,
        [
            (0, 1.8),
            (8.86, 1.8),
            (8.22, 3.35),
            (7.12, 4.87),
            (6.2, 6.2),
            (6.03, 7.58),
            (0, 7.6),
        ],
    )
    # Two separately rounded concentric lips and a shallow thumb recess.
    cap(
        parts["Thumb rubber"],
        x,
        y,
        z,
        [
            (0, 6.9),
            (6.45, 6.9),
            (7.81, 7.12),
            (8.39, 7.42),
            (8.77, 7.91),
            (8.87, 8.73),
            (8.83, 9.3),
            (8.53, 9.93),
            (8.29, 10.12),
            (8.13, 10.14),
            (8, 9.84),
            (7.88, 10.09),
            (7.55, 10.41),
            (7.04, 10.52),
            (6.66, 10.46),
            (6.44, 10.24),
            (6.27, 9.78),
            (6.15, 9.66),
            (5.97, 9.95),
            (5.66, 10.08),
            (4.77, 9.97),
            (3.48, 9.79),
            (1.7, 9.66),
            (0, 9.6),
        ],
        segments=84,
    )
    lathe(
        parts["Steel"], x, y, [(8.23, z + 10.13), (8.11, z + 10.20), (7.92, z + 10.16)]
    )


def switch2_pad(controller, cross, x, y):
    n = "Directional control"
    cross = cross.buffer(0.52).buffer(-0.52).simplify(0.025)
    controller.surface(n, "Recess", cross.buffer(0.84), -0.2, 1)
    # A continuous dished crown rolls over all four arms of the rocker.
    outline = np.array(orient(cross.segmentize(0.84)).exterior.coords[:-1])
    dx, dy = (outline - [x, y]).T

    def crown(u, v):
        return controller.front(x + u, y + v) + 2.07 + 0.013 * (u * u + v * v)

    rings = []
    for scale, drop in [
        (0, 0),
        (0.25, 0),
        (0.5, 0),
        (0.75, 0),
        (0.88, 0),
        (0.935, 0),
        (0.975, 0.14),
        (0.995, 0.41),
        (1, 0.67),
        (1, 2.4),
    ]:
        u, v = scale * dx, scale * dy
        rings.append(np.column_stack([x + u, y + v, crown(u, v) - drop]))
    grid(controller.m.groups[n]["ABS button"], rings)
    for angle in np.arange(4) * np.pi / 2:
        c, s = np.cos(angle), np.sin(angle)
        points = []
        for a, b in [(-0.88, 6.83), (0.88, 6.83), (0, 8.44)]:
            u, v = a * c - b * s, a * s + b * c
            points.append((x + u, y + v, crown(u, v) + 0.076))
        controller.m.groups[n]["Silver print"].triangle(points)


def switch2_system_keys(controller):
    n = "System and capture keys"
    for x, key in [(-18, "−"), (18, "+")]:
        controller.round_key(n, x, 30.6, 3.32, key, "Carbon print", 1.55)
    controller.round_key(n, 8.9, 19.3, 3.45, "⌂", "Carbon print", 1.52)
    for x, y in [(-9.1, 19.3), (0, -11.4)]:
        pad = rounded(x - 2.98, y - 2.98, x + 2.98, y + 2.98, 0.74)
        controller.surface(n, "Recess", pad.buffer(0.37), -0.15, 0.9)
        controller.surface(n, "ABS button", pad, 0.82, 1.61)
        if x:
            ring = Point(x, y).buffer(2.18, quad_segs=12)
            controller.surface(n, "Seam", ring, 1.61, 1.69)
            controller.surface(n, "Thumb rubber", ring.buffer(-0.22), 1.68, 1.80)
        else:
            controller.lens(
                n,
                "Carbon print",
                x,
                y,
                1.69,
                6.4,
                6.4,
                "C",
                axes=lambda u, v, d: (u, v, controller.front(u, v) + d),
            )

    # Split the transparent wordmark into short strips, following the shoulder
    # roll. A planar decal clips into the shell below the Switch 2 emblem.
    def seat(u, v):
        x, y = (u - 0.5) * 30, 42.6 - 20 * v
        rim = max(0, 8.2 - controller.outline.exterior.distance(Point(x, y)))
        return x, y, controller.front(x, y) + 0.115 - 8.2 + np.sqrt(8.2**2 - rim**2)

    for left, right in pairwise(np.linspace(0, 1, 11)):
        for top, bottom in pairwise(np.linspace(0, 1, 17)):
            uv = [(left, top), (left, bottom), (right, bottom), (right, top)]
            decal(
                controller.m.groups[n]["Nintendo Switch logo"],
                [seat(u, v) for u, v in uv],
                uv,
            )


def switch2_top(controller, node):
    def part(mat, shape, h):
        panel(controller.m, node, mat, shape, 47.3, h, xz_top)

    for x in (-6, -2, 2, 6):
        window = rounded(x - 0.72, -7.48, x + 0.72, -6.03, 0.18)
        part("Steel", window, 48.28)
        part("Thumb rubber", window.buffer(-0.13), 48.32)
    sync = Point(-11, 1).buffer(1.95, quad_segs=12)
    part("Rim", sync, 48.32)
    part("Trigger", sync.buffer(-0.32), 48.62)
    part("Rim", Point(11, 1).buffer(0.7), 48.31)


def switch2_letter(controller, node, x, y, height, glyph, seated):
    # Thin screen-printed legends with a rounded B; the general-purpose atlas
    # is deliberately heavier, for the recessed keys on other controllers.
    top = [
        (0.27 + 1.09 * np.cos(t), 0.98 + 0.97 * np.sin(t))
        for t in np.linspace(np.pi / 2, -np.pi / 2, 13)
    ]
    bottom = [
        (0.27 + 1.23 * np.cos(t), -0.97 + 0.98 * np.sin(t))
        for t in np.linspace(np.pi / 2, -np.pi / 2, 13)
    ]
    paths = {
        "A": [
            [(-1.56, -1.95), (0, 1.95), (1.56, -1.95)],
            [(-1.02, -0.69), (1.02, -0.69)],
        ],
        "X": [[(-1.4, -1.95), (1.4, 1.95)], [(1.4, -1.95), (-1.4, 1.95)]],
        "B": [
            [(-1.24, 1.95), *top, (-1.24, 0.01), *bottom, (-1.24, -1.95), (-1.24, 1.95)]
        ],
        "Y": [[(-1.59, 1.95), (0, -0.18), (1.59, 1.95)], [(0, -0.18), (0, -1.95)]],
    }
    strokes = MultiLineString(
        [[(x + a, y + b) for a, b in path] for path in paths[glyph]]
    )
    panel(
        controller.m,
        node,
        "Silver print",
        strokes.buffer(0.17, quad_segs=3),
        height - 0.055,
        height,
        seated,
    )
