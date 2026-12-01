"""Closed, fluted paintable locks with a twisting lens section and a tapered edge."""

from math import pi

import numpy as np
from build_figures_shapes import smooth, unit
from PIL import Image


def hair_finish(f, ends, middle=None, *, root=None):
    """Paint longitudinal dye and fine sectioning into an embedded UV swatch."""
    root = root or f.hair
    key = "Hair glaze " + root + ends + (middle or "")
    if key in f.model.materials:
        return key

    def rgb(value):
        return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)], dtype=float)

    v, u = np.mgrid[0:192, 0:128] / np.array([191, 127])[:, None, None]
    weight = np.clip((v - 0.27) / 0.66, 0, 1)
    weight = (weight * weight * (3 - 2 * weight))[..., None]
    rgb_map = rgb(root) * (1 - weight) + rgb(ends) * weight
    if middle:
        ti = np.exp(-(((v - 0.55) / 0.185) ** 2))[..., None] * 0.83
        rgb_map = rgb_map * (1 - ti) + rgb(middle) * ti
    angle = (u + 0.011 * np.sin(v * 2 * pi)) * 2 * pi
    streaks = 0.017 * np.cos(9 * angle + 0.27 * np.sin(v * 7)) + 0.009 * np.cos(
        18 * angle - 0.85 * v
    )
    pigment = rgb_map * (1 + streaks[..., None])
    path = f.temp / (key.replace(" ", "_") + ".png")
    Image.fromarray(np.rint(np.clip(pigment, 0, 255)).astype("uint8")).save(path)
    return f.model.material(key, "ffffff", roughness=0.38, texture=path)


def ribbon(f, name, mat, controls, radii, *, roll=0, camber=0.48, steps=5):
    """The broad axis follows the stroke in elevation; roll opens the silhouette in profile."""
    path = smooth(controls, steps)
    tangent = unit(np.gradient(path, axis=0))
    width = unit(np.cross(tangent, [0, 0, 1]))
    # Every authored curve has a non-zero tangent in elevation.
    front = unit(np.cross(tangent, width))
    frac = np.linspace(0, 1, len(path))
    twist = roll * np.sin(frac * pi * 0.90) + 0.11 * np.sin(2 * pi * frac)
    across = width * np.cos(twist)[:, None] + front * np.sin(twist)[:, None]
    up = unit(np.cross(tangent, across))
    radius = np.interp(frac, np.linspace(0, 1, len(radii)), radii)
    sides = 20
    theta = np.arange(sides) * 2 * pi / sides
    cs, ss = np.cos(theta), np.sin(theta)
    # A swept ridge and an offset valley break the cylindrical highlight. The
    # rounded narrow edges and convex underside remain solid at oblique angles.
    crown = (
        camber
        * ss
        * (1 + 0.27 * np.cos(3 * theta - 0.6) + 0.11 * np.cos(7 * theta + 0.34))
    )
    rings = path[:, None, :] + radius[:, None, None] * (
        across[:, None, :] * cs[None, :, None] + up[:, None, :] * crown[None, :, None]
    )
    du = np.roll(rings, -1, 1) - np.roll(rings, 1, 1)
    dv = np.gradient(rings, axis=0)
    normals = unit(np.cross(du, dv))
    rings = np.concatenate([rings, rings[:, :1]], axis=1)
    normals = np.concatenate([normals, normals[:, :1]], axis=1)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, sides + 1), frac), axis=-1)
    mesh = f.model.groups[name][mat]
    offset = len(mesh.vertices)
    mesh.vertices.extend(
        np.concatenate((rings, normals, uv), axis=2).reshape(-1, 8).tolist()
    )
    for i in range(len(path) - 1):
        a = offset + i * (sides + 1)
        for j in range(sides):
            p = a + j
            q = p + sides + 1
            mesh.indices.extend([p, p + 1, q + 1, p, q + 1, q])
    # A beveled neck under the hair tie and a tiny tip seal the section for
    # downloaded models viewed from below.
    for row, direction in [(0, -1), (-1, 1)]:
        c = len(mesh.vertices)
        mesh.vertices.append([*path[row], *(direction * tangent[row]), 0.5, frac[row]])
        start = offset + (row % len(path)) * (sides + 1)
        for j in range(sides):
            a, b = start + j, start + j + 1
            mesh.indices.extend([c, b, a] if direction == -1 else [c, a, b])


def cluster(f, name, material, spine, width, *, fan=0.32, roll=0.6, depth=0.48, hand=1):
    """One folded mass with two interlaced sections that part at different lengths."""
    p = np.asarray(spine, dtype=float)
    t = np.linspace(0, 1, len(p))
    tangent = unit(np.gradient(p, axis=0))
    cross = unit(np.cross(tangent, [0, 0, 1]))
    # Controls for an individual trailing tip. Splits happen well above the
    # hem so the viewer can read negative space both in front and in profile.
    for k, (bias, strength) in enumerate(((0, 1), (-1, 0.54), (1, 0.43))):
        fall = np.clip((t - 0.42) / 0.58, 0, 1)
        spread = bias * fan * (0.20 * np.sin(t * pi) + fall**1.22)
        rise = np.sin((t * 1.32 + 0.11 * k) * pi) * width * 0.18 * bias * t
        points = p + cross * (spread + rise)[:, None]
        points[:, 2] += (
            bias * fan * (0.58 * np.sin(t * pi * 1.3) + 0.52 * fall) + bias * 0.05 * t
        )
        points[-2:, 0] += hand * bias * np.array([0.26, 0.58]) * fan
        points[-2:, 1] += np.array([0.085, 0.21]) * bias * (fan / 0.32)
        widths = (
            width
            * strength
            * np.interp(
                t,
                [0, 0.11, 0.36, 0.57, 0.73, 0.9, 1],
                [0.34, 0.57, 0.93, 1, 0.79, 0.38, 0.012],
            )
        )
        ribbon(f, name, material, points, widths, roll=roll + bias * 0.42, camber=depth)
