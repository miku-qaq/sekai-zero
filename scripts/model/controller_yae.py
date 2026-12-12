"""Moulded face details for the Flydigi Apex 4 Yae Miko edition, in mm."""

from functools import lru_cache
import math

import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, box
from shapely.geometry.polygon import orient

from gltf_mesh import lathe
from power_cooler import rounded


def unit(vector):
    return vector / np.linalg.norm(vector)


class Faceplate:
    def __init__(self, controller):
        self.controller = controller
        self.skin = lru_cache(maxsize=16384)(self._skin)
        self.normal = lru_cache(maxsize=16384)(self._normal)
        self.group = controller.m.groups[
            "Yae Miko rose, display and detachable faceplate"
        ]

    def _skin(self, x, y):
        roll = 8.2
        edge = min(self.controller.outline.exterior.distance(Point(x, y)), roll)
        return (
            self.controller.front(x, y) - roll + math.sqrt(roll**2 - (roll - edge) ** 2)
        )

    def _normal(self, x, y):
        delta = 0.04
        return unit(
            np.array(
                [
                    self.skin(x - delta, y) - self.skin(x + delta, y),
                    self.skin(x, y - delta) - self.skin(x, y + delta),
                    2 * delta,
                ]
            )
        )

    def mould(self, material, shape, bottom, top, spacing=2.0):
        # Retain interior samples of the rolled housing under broad inlays.
        # Triangulating only the outline leaves the centre below the casting.
        mesh = self.group[material]
        shape = orient(shape, sign=1)
        left, low, right, high = shape.bounds
        for x in np.arange(left, right, spacing):
            for y in np.arange(low, high, spacing):
                cell = shape.intersection(box(x, y, x + spacing, y + spacing))
                for tri in constrained_delaunay_triangles(cell).geoms:
                    points = list(orient(tri, sign=1).exterior.coords)[:3]
                    mesh.triangle(
                        [(a, b, self.skin(a, b) + top) for a, b in points],
                        [self.normal(a, b) for a, b in points],
                    )
        # The back sits against the housing. Only the rim is exposed.
        for ring in [shape.exterior, *shape.interiors]:
            coords = list(ring.segmentize(spacing).coords)
            for (a, b), (c, d) in zip(coords, coords[1:]):
                za, zc = self.skin(a, b), self.skin(c, d)
                mesh.quad(
                    (a, b, za + bottom),
                    (c, d, zc + bottom),
                    (c, d, zc + top),
                    (a, b, za + top),
                )

    def key_label(self, index, x, y, angle):
        # Subdivide the pad print as it runs over the curved nose.
        t = math.radians(angle)
        mesh = self.group["Legend rose"]

        def sample(i, j):
            u = (i / 6 - 0.5) * 7.0
            v = (j / 4 - 0.5) * 5.9
            a = x + math.cos(t) * u - math.sin(t) * v
            b = y + math.sin(t) * u + math.cos(t) * v
            uv = ((index % 8 + i / 6) / 8, (index // 8 + 1 - j / 4) / 4)
            return (a, b, self.skin(a, b) + 2.55), self.normal(a, b), uv

        for i in range(6):
            for j in range(4):
                corners = [
                    sample(i, j),
                    sample(i + 1, j),
                    sample(i + 1, j + 1),
                    sample(i, j + 1),
                ]
                for face in [(0, 1, 2), (0, 2, 3)]:
                    pts, normals, uvs = zip(*(corners[k] for k in face))
                    mesh.triangle(pts, normals, uvs)


def directional_rocker(controller, x, y, z):
    # The pale circular rocker and its raised cross share one continuous skin.
    # Following the face tangent keeps the four tips level with the retainer.
    group = controller.m.groups["Directional control"]
    mesh = group["Porcelain pink controls"]
    radius = 13.0
    gx = controller.front(x + 0.5, y) - controller.front(x - 0.5, y)
    gy = controller.front(x, y + 0.5) - controller.front(x, y - 0.5)
    # Seal and a rounded sidewall tuck the rocker into the plate.
    lathe(
        group["Seam"],
        x,
        y,
        [
            (0, z + 0.1),
            (13.43, z + 0.1),
            (13.63, z + 0.62),
            (13.34, z + 1.2),
            (0, z + 1.2),
        ],
        80,
    )

    def crown(u, v):
        transition = np.clip((min(abs(u), abs(v)) - 3.62) / 0.88, 0, 1)
        cross = 1 - transition * transition * (3 - 2 * transition)
        return 2.46 + 1.28 * cross + 0.38 * ((u * u + v * v) / radius**2)

    def sample(u, v, drop=0, edge_slope=0):
        h = crown(u, v)
        dx = (crown(u + 0.04, v) - crown(u - 0.04, v)) / 0.08
        dy = (crown(u, v + 0.04) - crown(u, v - 0.04)) / 0.08
        r = math.hypot(u, v)
        slope = edge_slope / r if r else 0
        normal = unit(np.array([slope * u - dx - gx, slope * v - dy - gy, 1.0]))
        return (x + u, y + v, z + gx * u + gy * v + h + drop), normal

    # Give the straight flank of each arm its own parallel edge loops.
    # A polar grid alone repeatedly crosses the narrow bevel obliquely.
    face_radius = radius - 0.56
    disk = Point(0, 0).buffer(face_radius, quad_segs=36)
    steps = [
        0,
        1.5,
        3.0,
        3.6,
        3.74,
        3.93,
        4.15,
        4.36,
        4.53,
        4.68,
        5.3,
        6.5,
        8.0,
        9.7,
        11.0,
        12.1,
        face_radius,
    ]
    axis = [-v for v in steps[:0:-1]] + steps
    outline = set()
    for a, b in zip(axis, axis[1:]):
        for c, d in zip(axis, axis[1:]):
            patch = disk.intersection(box(a, c, b, d))
            for tri in constrained_delaunay_triangles(patch).geoms:
                coords = list(orient(tri, sign=1).exterior.coords)[:3]
                pts, normals = zip(*(sample(u, v) for u, v in coords))
                mesh.triangle(pts, normals)
                for uv in coords:
                    if disk.exterior.distance(Point(uv)) < 1e-8:
                        outline.add(uv)
    rim = sorted(outline, key=lambda p: math.atan2(p[1], p[0]))
    wall = []
    for r, drop, tilt in [
        (radius - 0.42, -1.90, 4.0),
        (radius - 0.10, -1.50, 8.0),
        (radius, -0.52, 4.0),
        (radius - 0.07, -0.22, 1.4),
        (radius - 0.28, -0.055, 0.34),
        (face_radius, 0, 0),
    ]:
        wall.append(
            [
                sample(a * r / face_radius, b * r / face_radius, drop, tilt)
                for a, b in rim
            ]
        )
    for lower, upper in zip(wall, wall[1:]):
        for i in range(len(rim)):
            j = (i + 1) % len(rim)
            for face in [
                (lower[i], lower[j], upper[j]),
                (lower[i], upper[j], upper[i]),
            ]:
                pts, normals = zip(*face)
                mesh.triangle(pts, normals)


def front_details(controller, spline, atlas, glyphs):
    model = controller.m
    model.material("Smoked rose centre", "c6acb0", 0.12, 0.42)
    model.material("Blush pearl inlay", "f1cdd2", 0.19, 0.34)
    model.material("Blossom ink", "bf94a2", 0.16, 0.42)
    model.material("Legend rose", "987880", 0.05, 0.43, atlas, alpha=True)
    surface = Faceplate(controller)
    central = spline(
        [
            (-44, -19),
            (-38, -8),
            (-29, 3),
            (-21, 13),
            (-11, 22),
            (11, 22),
            (21, 13),
            (29, 3),
            (38, -8),
            (44, -19),
            (32, -18.3),
            (0, -18.9),
            (-32, -18.3),
        ],
        5,
    )
    surface.mould("Smoked rose centre", central, 0.10, 0.40)

    panel = spline(
        [
            (-29, 49),
            (0, 50.2),
            (29, 49),
            (31, 47.4),
            (30.6, 44.6),
            (13, 22),
            (8, 18.2),
            (-8, 18.2),
            (-13, 22),
            (-30.6, 44.6),
            (-31, 47.4),
        ],
        5,
    )
    surface.mould("Seam", panel.buffer(0.30), 0.12, 0.62, 1.8)
    surface.mould("Blush pearl inlay", panel, 0.56, 0.89, 1.7)

    for x, angle, label in [(-20, 39, "BACK"), (20, -39, "START")]:
        key = rotate(
            rounded(x - 2.18, 38.55, x + 2.18, 48.05, 2.02), angle, origin=(x, 43.30)
        )
        surface.mould("Seam", key.buffer(0.33), 0.90, 1.10, 1.15)
        surface.mould("Porcelain pink controls", key, 1.02, 2.49, 0.85)
        surface.key_label(glyphs.index(label), x, 43.3, angle + (-90 if x < 0 else 90))

    # The small split at the tip is characteristic of a cherry blossom.
    petal = spline(
        [
            (-0.15, 40.35),
            (-0.94, 41.35),
            (-1.17, 42.75),
            (-0.63, 43.78),
            (0, 43.28),
            (0.63, 43.78),
            (1.17, 42.75),
            (0.94, 41.35),
            (0.15, 40.35),
        ],
        3,
    )
    for i in range(5):
        surface.mould(
            "Blossom ink", rotate(petal, i * 72, origin=(0, 39.95)), 0.90, 0.98
        )
    surface.mould("Blossom ink", Point(0, 39.95).buffer(0.59), 0.90, 0.98)

    for x, key in [(-5.8, "○"), (5.8, "⌂")]:
        shape = rounded(x - 4.5, -15.2, x + 4.5, -12, 1.45)
        surface.mould("Seam", shape.buffer(0.28), 0.40, 0.64)
        surface.mould("Porcelain pink controls", shape, 0.60, 1.50)
        controller.lens(
            "Yae Miko rose, display and detachable faceplate",
            "Pad ink",
            x,
            -13.6,
            1.56,
            3,
            3,
            key,
            axes=lambda a, b, h: (a, b, surface.skin(a, b) + h),
        )

    for side in [-1, 1]:
        rail = LineString(
            [(side * 73.1, -24.15), (side * 65.6, -27.0), (side * 57.4, -30.4)]
        )
        light = rail.buffer(0.57, quad_segs=6).intersection(
            controller.outline.buffer(-1.8)
        )
        surface.mould("Violet LED", light, 0.10, 0.32, 0.9)
