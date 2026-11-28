"""Smooth parametric surfaces for the headphone exhibit. Lengths in millimetres."""

from math import cos, pi, sin
import numpy as np
from shapely.geometry import box as rectangle
from gltf_mesh import plate


def unit(v):
    arr = np.asarray(v, dtype=float)
    length = np.linalg.norm(arr, axis=-1, keepdims=True)
    return arr / np.maximum(length, 1e-12)


def grid(mesh, rings, reverse=False, cap=False):
    pts = np.asarray(rings, dtype=float)
    h, n = pts.shape[:2]
    idx = np.arange(h * n).reshape((h, n))
    a, b = idx[:-1], idx[1:]
    c, d = np.roll(b, -1, axis=1), np.roll(a, -1, axis=1)
    faces = np.concatenate(
        (
            np.stack((a, b, c), axis=2).reshape(-1, 3),
            np.stack((a, c, d), axis=2).reshape(-1, 3),
        )
    )
    if reverse:
        faces = faces[:, ::-1]
    points = pts.reshape((-1, 3))
    norm = np.zeros_like(points)
    vecs = np.cross(
        points[faces[:, 1]] - points[faces[:, 0]],
        points[faces[:, 2]] - points[faces[:, 0]],
    )
    good = np.linalg.norm(vecs, axis=1) > 1e-9
    faces, vecs = faces[good], vecs[good]
    for i in range(3):
        np.add.at(norm, faces[:, i], vecs)
    norm = unit(norm)
    for f in faces:
        mesh.triangle(points[f], norm[f])
    if cap:
        for row, rev in [(pts[0], reverse), (pts[-1], not reverse)]:
            centre = row.mean(axis=0)
            for i, j in zip(range(n), np.roll(np.arange(n), -1)):
                mesh.triangle(
                    [centre, row[j], row[i]] if rev else [centre, row[i], row[j]]
                )


def signpow(value, p):
    return np.sign(value) * np.abs(value) ** p


def ellipsoid(mesh, origin, vectors, radii, rot=0, segments=40, belts=20):
    c = np.asarray(origin)
    basis = np.array(vectors)
    theta = np.linspace(0, 2 * pi, segments, endpoint=False) + rot
    rings = []
    for t in np.linspace(-pi / 2, pi / 2, belts + 1):
        coords = (
            np.stack(
                (
                    cos(t) * np.cos(theta),
                    np.full(theta.shape, sin(t)),
                    cos(t) * np.sin(theta),
                ),
                axis=-1,
            )
            * radii
        )
        rings.append(c + coords @ basis)
    grid(mesh, rings, reverse=np.linalg.det(basis) < 0)


XYZ = np.eye(3)


def tube(
    mesh, path, width, thickness=None, reference=(0, 0, 1), segments=12, exponent=1
):
    points = np.asarray(path, dtype=float)
    tang = unit(np.gradient(points, axis=0))
    ref = np.array(reference, dtype=float)
    U = unit(ref - tang * np.sum(tang * ref, axis=1)[:, None])
    V = np.cross(U, tang)
    theta = np.linspace(0, 2 * pi, segments, endpoint=False)
    width = np.broadcast_to(width, len(points))
    thickness = width if thickness is None else np.broadcast_to(thickness, len(points))
    rr = (
        points[:, None, :]
        + U[:, None, :]
        * (width[:, None, None] * signpow(np.cos(theta), exponent)[None, :, None])
        + V[:, None, :]
        * (thickness[:, None, None] * signpow(np.sin(theta), exponent)[None, :, None])
    )
    grid(mesh, rr, cap=True)


def cubic(p0, p1, p2, p3, n=20):
    a, b, c, d = map(np.asarray, (p0, p1, p2, p3))
    return [
        (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
        for t in np.linspace(0, 1, n)
    ]


def section(mesh, mapper, profile, exponent=0.9, skew=0, segments=68, reverse=False):
    theta = np.linspace(0, 2 * pi, segments, endpoint=False)
    a, b = signpow(np.cos(theta), exponent), signpow(np.sin(theta), exponent)
    rows = []
    for p in profile:
        r, h, w, *offset = p
        u = r * a * (1 + skew * b)
        v = h * b + (offset[0] if offset else 0)
        rows.append([mapper(x, y, w) for x, y in zip(u, v)])
    grid(mesh, rows, reverse=reverse)


def capsule(x0, y0, x1, y1, r):
    return rectangle(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=5)


def planar(mesh, shape, centre, U, V, thickness=0.08):
    base = np.array(centre)
    u, v = np.array(U), np.array(V)
    w = unit(np.cross(u, v))
    plate(mesh, shape, 0, thickness, axes=lambda a, b, c: base + a * u + b * v + c * w)
