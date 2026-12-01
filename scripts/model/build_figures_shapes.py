"""Indexed lofts and curved sculpting strokes for the figure miniatures (front = +Z)."""

from math import pi

import numpy as np
from gltf_mesh import Model
from PIL import Image, ImageDraw, ImageFilter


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


def face_paint(path, iris, hair, number):
    """Paint original cel eyes in head-projection coordinates, with supersampled lash and iris masks."""
    size = 768
    im = Image.new("RGB", (size, size), "#ffe2d2")
    blush = Image.new("L", im.size)
    bd = ImageDraw.Draw(blush)

    def coords(p):
        return tuple(round(n * size) for n in p)

    for x in (0.19, 0.81):
        bd.ellipse(coords((x - 0.09, 0.52, x + 0.09, 0.63)), fill=74)
    im.paste("#edaa9e", mask=blush.filter(ImageFilter.GaussianBlur(size * 0.034)))
    d = ImageDraw.Draw(im)
    # Eye height, eyelid tilt and iris breadth distinguish the portraits at normal viewing distance.
    # The cosmetics sit directly on the three-dimensional cheek/orbit surface.
    eye_height, tilt, iris_width, mouth_curve = {
        1: (1.17, -0.025, 0.98, 0.9),
        2: (0.90, -0.11, 0.91, 0.1),
        4: (0.83, -0.20, 0.91, 0.7),
        5: (0.89, 0.088, 1.05, 0.05),
        6: (1.09, -0.14, 1.03, 0.0),
        7: (1.22, -0.013, 1.08, 1),
        8: (1.07, 0.07, 1.01, 0.72),
        9: (0.98, -0.16, 1.00, 0.60),
        10: (0.83, -0.12, 0.87, 0.25),
        11: (0.96, -0.14, 0.93, 0.43),
        12: (0.83, -0.23, 0.91, 0.15),
        13: (0.97, 0.075, 0.98, 0.08),
        14: (0.70, 0.048, 0.91, 0.11),
        15: (1.10, -0.09, 0.99, 0.98),
        16: (0.65, 0.04, 0.84, 0.26),
        17: (1.12, 0.045, 1.06, 0.92),
    }[number]

    def arc(points):
        return [tuple(point) for point in smooth(points, 5)]

    def draw_eye(sign):
        def warp(x, y):
            return 0.5 + sign * x, 0.52 + (y - 0.52) * eye_height + (x - 0.19) * tilt

        def pts(points):
            return [coords(warp(x, y)) for x, y in points]

        mask = Image.new("L", im.size)
        upper = arc(
            [
                (0.083, 0.508),
                (0.123, 0.471),
                (0.190, 0.448),
                (0.252, 0.450),
                (0.296, 0.466),
            ]
        )
        lower = arc(
            [
                (0.296, 0.466),
                (0.28, 0.533),
                (0.250, 0.568),
                (0.198, 0.582),
                (0.150, 0.57),
                (0.112, 0.545),
                (0.083, 0.508),
            ]
        )
        ImageDraw.Draw(mask).polygon(pts(upper + lower), fill=255)
        eye = Image.new("RGB", im.size, "#fffbfc")
        e = ImageDraw.Draw(eye)
        cx, cy = warp(0.200, 0.515)

        def el(dx, dy, rx, ry, color):
            x = cx + dx
            y = cy + dy * eye_height
            rx *= iris_width
            ry *= eye_height
            e.ellipse(coords((x - rx, y - ry, x + rx, y + ry)), fill="#" + color)

        el(0, 0, 0.074, 0.083, mix(iris, "26263c", 0.55))
        el(0, 0.009, 0.066, 0.078, iris)
        for k in range(12):
            t = k / 11
            el(
                0,
                0.013 + 0.024 * t,
                0.06 * (1 - 0.32 * t),
                0.055 * (1 - 0.30 * t),
                mix(iris, "f1dfa2", t * 0.48),
            )
        el(0, -0.012, 0.027, 0.045, mix(iris, "271836", 0.68))
        el(-0.021, -0.041, 0.018, 0.016, "ffffff")
        el(0.029, 0.024, 0.008, 0.009, "fff8df")
        if number == 9:
            for j in range(4):
                a = j * np.pi / 2
                el(0.012 * np.cos(a), 0.012 * np.sin(a), 0.012, 0.009, "ffeeb7")
        im.paste(eye, mask=mask)
        d = ImageDraw.Draw(im)
        lash = arc(
            [
                (0.084, 0.507),
                (0.124, 0.465),
                (0.191, 0.442),
                (0.25, 0.441),
                (0.292, 0.454),
                (0.325, 0.437),
            ]
        )
        lid = arc(
            [
                (0.306, 0.467),
                (0.287, 0.476),
                (0.245, 0.456),
                (0.195, 0.455),
                (0.133, 0.474),
                (0.084, 0.507),
            ]
        )
        d.polygon(pts(lash + lid), fill="#443140")
        d.line(
            pts(arc([(0.14, 0.567), (0.19, 0.582), (0.238, 0.575), (0.269, 0.551)])),
            fill="#926774",
            width=2,
        )
        brow = [(0.125, 0.409), (0.185, 0.392), (0.249, 0.39), (0.287, 0.398)]
        d.line(pts(arc(brow)), fill="#" + mix(hair, "514055", 0.38), width=4)
        for x in (0.283, 0.304, 0.325):
            d.line(pts([(x, 0.575), (x + 0.008, 0.566)]), fill="#ebbaaf", width=2)

    for sign in (-1, 1):
        draw_eye(sign)
    d = ImageDraw.Draw(im)
    d.line(
        [coords((0.496, 0.612)), coords((0.504, 0.618)), coords((0.513, 0.615))],
        fill="#d5aaa0",
        width=2,
    )
    if number in (1, 7, 15):
        d.polygon(
            [
                coords(p)
                for p in [
                    (0.457, 0.688),
                    (0.495, 0.692),
                    (0.548, 0.680),
                    (0.532, 0.718),
                    (0.503, 0.732),
                    (0.475, 0.72),
                ]
            ],
            fill="#ad6f79",
        )
        d.ellipse(coords((0.482, 0.712, 0.526, 0.725)), fill="#eba6a4")
    else:
        y = 0.688
        d.line(
            [
                coords(p)
                for p in arc(
                    [
                        (0.458, y),
                        (0.483, y + 0.004),
                        (0.51, y + 0.004 + mouth_curve * 0.005),
                        (0.54, y - 0.012 * mouth_curve),
                    ]
                )
            ],
            fill="#b77e83",
            width=3,
        )
    im.resize((512, 512), Image.Resampling.LANCZOS).save(path)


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
