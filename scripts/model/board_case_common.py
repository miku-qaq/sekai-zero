"""Common planar geometry for life-size museum replicas. Coordinates are millimetres."""

from pathlib import Path
import math
import numpy as np
from shapely.geometry import Point, Polygon, box as rectangle, LineString
from shapely.ops import unary_union
from gltf_mesh import Model, plate, box, chamfer_box, xy

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public" / "models"
ART = HERE / "board_case_art"


def rounded(x0, y0, x1, y1, r):
    return rectangle(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=6)


def rounded_block(mesh, x0, y0, x1, y1, z0, z1, r, axes=xy):
    plate(mesh, rounded(x0, y0, x1, y1, r), z0, z1, axes)


def line(mesh, a, b, radius, n=10):
    """Closed cylinder between arbitrary endpoints with separate smooth body normals."""
    a = np.array(a)
    b = np.array(b)
    axis = b - a
    axis = axis / np.linalg.norm(axis)
    ref = np.array((1, 0, 0)) if abs(axis[0]) < 0.85 else np.array((0, 1, 0))
    u = np.cross(axis, ref)
    u /= np.linalg.norm(u)
    v = np.cross(axis, u)
    for i in range(n):
        t = i * math.tau / n
        s = (i + 1) * math.tau / n
        p = u * math.cos(t) + v * math.sin(t)
        q = u * math.cos(s) + v * math.sin(s)
        A, B, C, D = a + radius * p, a + radius * q, b + radius * q, b + radius * p
        mesh.triangle((A, B, C), (p, q, q))
        mesh.triangle((A, C, D), (p, q, p))
        mesh.triangle((a, B, A))
        mesh.triangle((b, D, C))


def draw_quad(mesh, pts, uvs=((0, 0), (0, 1), (1, 1), (1, 0))):
    for ids in ((0, 1, 2), (0, 2, 3)):
        mesh.triangle([pts[i] for i in ids], uvs=[uvs[i] for i in ids])


def palette(model, entries):
    return {n: model.material(n, *v) for n, v in entries.items()}


def screw(mesh, center, z, radius=1.7, axes=xy):
    """Recessed cross in a low domed cylindrical head."""
    x, y = center
    body = Point(x, y).buffer(radius, quad_segs=5)
    cut = rectangle(
        x - radius * 0.69, y - radius * 0.16, x + radius * 0.69, y + radius * 0.16
    ).union(
        rectangle(
            x - radius * 0.16, y - radius * 0.69, x + radius * 0.16, y + radius * 0.69
        )
    )
    plate(mesh, body.difference(cut), z, z + 0.35, axes)


def back(u, v, w):
    return -u, v, -w


def left(u, v, w):
    return -w, v, u


def right(u, v, w):
    return w, v, -u


def top(u, v, w):
    return u, w, -v


def bottom(u, v, w):
    return u, -w, v


def contour(x0, y0, x1, y1, r, steps=13, power=2.25):
    """Continuous-corner outline, counterclockwise with identical topology at each height."""
    corners = [
        (x1 - r, y1 - r, 0),
        (x0 + r, y1 - r, 90),
        (x0 + r, y0 + r, 180),
        (x1 - r, y0 + r, 270),
    ]
    points = []
    for x, y, start in corners:
        for i in range(steps + 1):
            t = math.radians(start + 90 * i / steps)
            c = math.cos(t)
            s = math.sin(t)
            points.append(
                (
                    x + r * math.copysign(abs(c) ** (2 / power), c),
                    y + r * math.copysign(abs(s) ** (2 / power), s),
                )
            )
    return points


def bevel_rect(mesh, x0, y0, x1, y1, r, profile, axes=xy, holes=None, rear_window=None):
    """Sweep a measured perimeter section. Each profile entry is (depth, margin)."""
    rings = [
        contour(x0 + d, y0 + d, x1 - d, y1 - d, max(0.1, r - d)) for z, d in profile
    ]
    for j, ((za, da), (zb, db)) in enumerate(zip(profile, profile[1:])):
        a = rings[j]
        b = rings[j + 1]
        for i in range(len(a)):
            k = (i + 1) % len(a)
            if holes and abs(da) < 1e-6 and abs(db) < 1e-6 and abs(za - zb) > 0.01:
                if (
                    abs(a[i][1] - y0) < 0.0001
                    and abs(a[k][1] - y0) < 0.0001
                    and "bottom" in holes
                ):
                    continue
                if (
                    abs(a[i][1] - y1) < 0.0001
                    and abs(a[k][1] - y1) < 0.0001
                    and "top" in holes
                ):
                    continue
            mesh.quad(
                axes(*a[i], za), axes(*a[k], za), axes(*b[k], zb), axes(*b[i], zb)
            )
    plate(mesh, Polygon(rings[-1]), profile[-1][0], profile[-1][0], axes)
    # Back winding is inverted using the same profile outline.
    lo = profile[0][0]
    mirror = lambda x, y, w: axes(-x, y, -w)
    from shapely.affinity import scale

    rear_face = scale(Polygon(rings[0]), xfact=-1, yfact=1, origin=(0, 0))
    if rear_window is not None:
        rear_face = rear_face.difference(rear_window)
    plate(mesh, rear_face, -lo, -lo, mirror)


def flatprint(mesh, shape, z, axes=xy, flip=False):
    l, b, r, t = shape.bounds
    plate(
        mesh,
        shape,
        z,
        z,
        axes,
        lambda x, y: (
            (r - x) / (r - l) if flip else (x - l) / (r - l),
            (t - y) / (t - b),
        ),
    )


def side_cutout(mesh, shape, openings, outer, axes, depth=1.0):
    """One-sided shell face plus real inner walls. Opens into the device shell."""
    surface = shape.difference(unary_union(openings))
    plate(mesh, surface, outer, outer, axes)
    for hole in openings:
        coords = list(hole.exterior.coords)
        for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
            mesh.quad(
                axes(x1, y1, outer),
                axes(x2, y2, outer),
                axes(x2, y2, outer - depth),
                axes(x1, y1, outer - depth),
            )


def turn(mesh, cx, cy, profile, axes=xy, segments=64):
    from gltf_mesh import lathe

    class Surface:
        def triangle(self, points, normals):
            o = np.array(axes(0, 0, 0))
            mesh.triangle(
                [axes(*p) for p in points], [np.array(axes(*n)) - o for n in normals]
            )

    lathe(Surface(), cx, cy, profile, segments=segments)
