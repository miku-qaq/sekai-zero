"""Closed, fluted paintable locks with a twisting lens section and a tapered edge."""

from math import pi

import numpy as np
from build_figures_shapes import mix, smooth, unit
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


def fringe(f, starts, bends, ends):
    """Layer a scalloped fringe over the forehead and sweep the two temples differently."""
    # Part location, lateral release at the tips, temple length and parting height.
    part, drift, length, lift = {
        1: (-0.04, -0.029, 0.16, 0.017),
        2: (0.02, 0.038, 0.22, 0.044),
        4: (0.12, -0.058, 0.12, 0.001),
        5: (-0.09, 0.012, 0.28, 0.007),
        6: (-0.06, -0.047, 0.22, -0.013),
        7: (0.08, -0.022, 0.09, 0.007),
        8: (0.00, 0.064, 0.22, 0.014),
        9: (-0.07, 0.032, 0.23, -0.007),
        10: (-0.09, 0.058, 0.20, 0.003),
        11: (0.14, -0.054, 0.11, 0.001),
        12: (0.04, 0.044, 0.31, 0.031),
        13: (0.16, -0.035, 0.24, 0.0),
        14: (0.025, -0.008, 0.14, 0.014),
        15: (0.00, 0.023, 0.20, 0.0),
        16: (0.12, -0.043, 0.10, 0.0),
        17: (0.06, -0.031, 0.18, -0.004),
    }[f.num]
    mat = hair_finish(f, mix(f.hair, "fff2ed", 0.12), root=mix(f.hair, "42354b", 0.08))
    for i, (u, curve, bottom) in enumerate(zip(starts, bends, ends)):
        side = 1 if u > part else -1
        phase = np.sin(i * 1.73 + f.num * 0.57)
        w = 0.073 + 0.009 * phase
        offset = curve + drift * (1 - 0.7 * abs(u) / 0.24)
        end_x = np.clip(u + offset, -0.27, 0.27)
        y = 2.738 + bottom + 0.016 * phase + lift - 0.031 * abs(u) / 0.24
        # Preserve the open corner over each eye as a lock sweeps across it.
        y = max(y, 2.806 - 0.105 * (abs(abs(end_x) - 0.12) / 0.12) ** 1.35)
        y = min(y, 2.865)
        tipz = 0.309 * np.cos(end_x / 0.40)
        middle = u + offset * 0.36
        peak = 0.318 * np.cos(middle / 0.40)
        path = np.array(
            [
                (part * 0.57 + 0.26 * u, 3.113, 0.081),
                (
                    part * 0.24 + 0.73 * u - 0.26 * curve,
                    3.062,
                    0.206 * np.cos(u / 0.41),
                ),
                (u - 0.24 * curve, 2.982, 0.291 * np.cos(u / 0.41)),
                (middle, 2.982 + 0.47 * (y - 2.982), peak + 0.010),
                (end_x - 0.46 * offset, y + 0.22 * (2.982 - y), tipz + 0.019),
                (end_x, y, tipz + 0.008),
            ]
        )
        if f.num == 14 and i in (3, 4):
            # Draw the two central sections clear of the neighbouring locks
            # before their tips curl underneath, keeping the part open.
            path[1:, 2] += [0.005, 0.010, 0.016, 0.022, 0.017]
            w *= 0.86
        ribbon(
            f,
            "Wind combed fringe",
            mat,
            path,
            [0.014, w * 0.81, w, w * 0.83, w * 0.38, 0.0015],
            roll=-0.18 * side - 0.10 * phase,
            camber=0.405,
            steps=4,
        )
        if f.num == 14 and i in (3, 4):
            continue
        if i % 2 == 1 or abs(u) < 0.066:
            small = path.copy()
            small[1:, 0] += side * np.array([0.027, 0.042, 0.044, 0.038, 0.022])
            small[1:, 2] += np.array([0.005, 0.010, 0.014, 0.009, 0.005])
            small[-1, 1] += min(0.018 * phase - 0.013, 0.0)
            ribbon(
                f,
                "Parting wisps",
                mat,
                small,
                [0.008, 0.022, 0.022, 0.014, 0.011, 0.001],
                roll=0.36 * side,
                camber=0.5,
                steps=3,
            )
    for s in (-1, 1):
        curl = 0.035 * s if f.num in (4, 6, 7, 9, 12, 17) else -0.04 * s
        cheek = np.array(
            [
                (s * 0.178, 3.027, 0.152),
                (s * 0.254, 2.929, 0.184),
                (s * 0.302, 2.798, 0.179),
                (s * 0.304, 2.679, 0.156),
                (s * 0.277, 2.624 - 0.56 * length, 0.189),
                (s * 0.262 + curl, 2.625 - length, 0.193 + drift * s),
            ]
        )
        ribbon(
            f,
            "Temple curls",
            mat,
            cheek,
            [0.043, 0.071, 0.061, 0.046, 0.027, 0.0014],
            roll=-s * 0.38,
            camber=0.6,
        )
        cheek[:, 0] += s * np.array([0.008, 0.029, 0.04, 0.051, 0.052, 0.067])
        cheek[:, 2] -= [0.009, 0.013, 0.040, 0.054, 0.050, 0.044]
        cheek[-2:, 1] += [0.043, 0.074]
        ribbon(
            f,
            "Undercut side locks",
            mat,
            cheek,
            [0.018, 0.034, 0.039, 0.033, 0.023, 0.001],
            roll=-s * 0.84,
            camber=0.45,
        )
