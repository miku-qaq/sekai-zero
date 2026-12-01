"""Indexed lofts and curved sculpting strokes for the figure miniatures (front = +Z)."""

from math import pi

import numpy as np
from gltf_mesh import Model
from PIL import Image


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def mix(a, b, t):
    return "".join(
        f"{round((1 - t) * int(a[i : i + 2], 16) + t * int(b[i : i + 2], 16)):02x}"
        for i in (0, 2, 4)
    )


def smooth(points, parts=3):
    p = np.asarray(points, dtype=float)
    extended = np.concatenate(([p[0]], p, [p[-1]]))
    values = []
    for i in range(len(p) - 1):
        a, b, c, d = extended[i : i + 4]
        for t in np.arange(parts) / parts:
            values.append(
                0.5
                * (
                    (2 * b)
                    + (-a + c) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (-a + 3 * b - 3 * c + d) * t**3
                )
            )
    return np.asarray([*values, p[-1]])


class Sculpt:
    def __init__(self):
        self.model = Model()
        self.materials = {}

    def material(self, color, metallic=0):
        key = (color, metallic)
        if key not in self.materials:
            self.materials[key] = self.model.material(
                color + ("-satin" if metallic else ""),
                color,
                metallic,
                0.34 if metallic else 0.59,
            )
        return self.materials[key]

    def surface(self, group, mat, rings, reverse=False, uv=None, closed=True):
        points = np.asarray(rings)
        height, width = points.shape[:2]
        cols = np.arange(width if closed else width - 1)
        j = (cols + 1) % width
        i = np.arange(height - 1)[:, None] * width
        faces = np.stack(
            np.broadcast_arrays(i + cols, i + j, i + width + j, i + width + cols),
            axis=-1,
        ).reshape(-1, 4)
        faces = np.concatenate((faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]))
        if reverse:
            faces = faces[:, ::-1]
        xyz = points.reshape(-1, 3)
        normals = np.zeros_like(xyz)
        weighted = np.cross(
            xyz[faces[:, 1]] - xyz[faces[:, 0]], xyz[faces[:, 2]] - xyz[faces[:, 0]]
        )
        for k in range(3):
            np.add.at(normals, faces[:, k], weighted)
        out = self.model.groups[group][mat]
        offset = len(out.vertices)
        columns = [xyz, unit(normals)]
        if uv is not None:
            columns.append(uv.reshape(-1, 2))
        out.vertices.extend(np.concatenate(columns, axis=1).tolist())
        out.indices.extend((faces.flatten() + offset).tolist())

    def loft(self, g, c, levels, fold=0, waves=12, angle=0, n=36, metal=0):
        """Each row gives height, x/z radii, centre x/z and optional hem amplitude."""
        ang = np.arange(n) * 2 * pi / n
        rings = []
        for row in levels:
            y, rx, rz, *more = row
            x, z, wave = (more + [0, 0, 0])[:3]
            f = 1 + fold * np.cos(waves * ang + angle) * (
                rx / max(r[1] for r in levels)
            )
            rings.append(
                np.array(
                    [
                        x + rx * np.sin(ang) * f,
                        y + wave * np.cos(waves * ang + angle),
                        z + rz * np.cos(ang) * f,
                    ]
                ).T
            )
        self.surface(g, self.material(c, metal), rings)

    def orb(self, g, c, center, radii, n=16, rows=10, metal=0):
        x, y, z = center
        rx, ry, rz = radii
        a = np.linspace(-pi / 2 + 0.002, pi / 2 - 0.002, rows + 1)
        self.loft(
            g,
            c,
            [(y + ry * np.sin(t), rx * np.cos(t), rz * np.cos(t), x, z) for t in a],
            n=n,
            metal=metal,
        )

    def stroke(
        self,
        g,
        c,
        path,
        width,
        depth=None,
        *,
        n=10,
        steps=3,
        ref=(1, 0, 0),
        metal=0,
        tip=None,
    ):
        """A Catmull-Rom centreline carrying an elliptical section and transported frame."""
        p = smooth(path, steps)
        tang = unit(np.gradient(p, axis=0))
        ref = np.array(ref, dtype=float)
        if abs(ref @ tang[0]) > 0.94:
            ref = np.eye(3)[np.argmin(abs(tang[0]))]
        u = []
        for t in tang:
            ref = unit(ref - t * np.dot(ref, t))
            u.append(ref)
        u = np.array(u)
        v = np.cross(tang, u)

        def radii(val):
            control = np.broadcast_to(val, (len(path),))
            return np.interp(np.arange(len(p)) / steps, np.arange(len(path)), control)[
                :, None, None
            ]

        theta = np.arange(n) * 2 * pi / n
        rings = (
            p[:, None, :]
            + u[:, None, :] * radii(width) * np.cos(theta)[None, :, None]
            + v[:, None, :]
            * radii(depth if depth is not None else width)
            * np.sin(theta)[None, :, None]
        )
        if tip:
            # Paint continuously along the full length, using a tiny embedded ramp shared by matching locks.
            name = "Hair gradient " + c + " " + tip
            if name not in self.model.materials:
                texture = self.temp / ("ramp-" + c + "-" + tip + ".png")
                ramp = Image.new("RGB", (2, 96))
                for y in range(96):
                    t = max(0, min(1, (y / 95 - 0.29) / 0.67))
                    pigment = mix(c, tip, t * t * (3 - 2 * t))
                    rgb = tuple(bytes.fromhex(pigment))
                    for x in range(2):
                        ramp.putpixel((x, y), rgb)
                ramp.save(texture)
                self.model.material(name, "ffffff", roughness=0.51, texture=texture)
            texcoords = np.empty((*rings.shape[:2], 2))
            texcoords[:, :, 0] = 0.5
            texcoords[:, :, 1] = np.linspace(0, 1, len(rings))[:, None]
            self.surface(g, name, rings, uv=texcoords)
        else:
            self.surface(g, self.material(c, metal), rings)
        if np.max(radii(width)) > 0.055 and not np.allclose(p[0], p[-1]):
            for idx, end, tone in ((0, True, c), (-1, False, tip or c)):
                cap = np.array([rings[idx], p[idx] + 0.001 * (rings[idx] - p[idx])])
                self.surface(g, self.material(tone, metal), cap, reverse=end)

    def loop(self, g, c, center, e1, e2, r, metal=0, n=42):
        center, e1, e2 = map(np.asarray, (center, e1, e2))
        t = np.linspace(0, 2 * pi, n + 1)
        curve = center + np.outer(np.cos(t), e1) + np.outer(np.sin(t), e2)
        tangent = unit(-np.outer(np.sin(t), e1) + np.outer(np.cos(t), e2))
        axle = unit(np.cross(e1, e2))
        radial = np.cross(tangent, axle)
        a = np.arange(16 if r > 0.1 else 8) * 2 * pi / (16 if r > 0.1 else 8)
        rings = curve[:, None, :] + r * (
            radial[:, None, :] * np.cos(a)[None, :, None]
            - axle[None, None, :] * np.sin(a)[None, :, None]
        )
        self.surface(g, self.material(c, metal), rings)

    def panel(self, g, c, points, thickness=0.024, metal=0):
        """A raised, beveled plate with front and back faces (polygon in any plane)."""
        pts = np.asarray(points, float)
        mid = pts.mean(axis=0)
        normal = unit(
            np.sum(np.cross(pts - mid, np.roll(pts, -1, axis=0) - mid), axis=0)
        )
        if normal[2] < 0:
            pts = pts[::-1]
            normal = -normal
        rings = [
            mid + (pts - mid) * 0.005 - normal * thickness,
            pts - normal * thickness,
            pts,
            mid + (0.94 * (pts - mid)) + normal * thickness * 0.5,
            mid + (0.005 * (pts - mid)) + normal * thickness,
        ]
        self.surface(g, self.material(c, metal), rings, reverse=False)

    def lock(self, g, c, path, radii, highlight=None, depth=0.43, tip=None):
        self.stroke(
            g, c, path, radii, [r * depth for r in radii], n=12, steps=5, tip=tip
        )
        if highlight:
            pts = np.array(path, float)
            pts[:, 2] += np.array(radii) * depth * 0.91
            pts[:, 0] -= np.array(radii) * 0.17
            self.stroke(
                g, highlight, pts, np.maximum(0.001, np.array(radii) * 0.095), n=6
            )
