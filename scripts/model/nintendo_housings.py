"""Injection moulds and rear controls on the two official Nintendo Pro controllers."""

from itertools import pairwise
from pathlib import Path

import numpy as np
from power_cooler import hose, panel, rounded
from scipy.interpolate import PchipInterpolator
from shapely.geometry import Point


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
        m.material("Graphite face insert", "393b3d", 0.09, 0.52)
        m.material("Fine satin overmould", "303234", 0.035, 0.62)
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
        return [
            ("Seam", np.minimum.reduce([0.48 - abs(edge), face, 36 - y])),
            ("Graphite face insert", np.minimum(edge, face)),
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
