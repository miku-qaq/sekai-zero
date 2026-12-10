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

    v, u = np.mgrid[0:256, 0:256] / 255
    weight = np.clip((v - 0.27) / 0.66, 0, 1)
    weight = (weight * weight * (3 - 2 * weight))[..., None]
    rgb_map = rgb(root) * (1 - weight) + rgb(ends) * weight
    if middle:
        ti = np.exp(-(((v - 0.55) / 0.185) ** 2))[..., None] * 0.83
        rgb_map = rgb_map * (1 - ti) + rgb(middle) * ti
    angle = (u + 0.011 * np.sin(v * 2 * pi)) * 2 * pi
    # The parting and lower contour have deeper dye. A broken reflective band
    # across the filaments avoids the constant specular stripe of polished vinyl.
    streaks = (
        0.017 * np.cos(9 * angle + 0.27 * np.sin(v * 7))
        + 0.010 * np.cos(20 * angle - 0.85 * v)
        + 0.008 * np.cos(45 * angle + np.sin(v * 4.2))
    )
    pigment = rgb_map * (1 + streaks[..., None])
    ridge = 0.487 + 0.015 * np.sin(7 * angle) + 0.009 * np.sin(23 * angle)
    sheen = 0.125 * np.exp(-(((v - ridge) / 0.044) ** 2))
    sheen += 0.044 * np.exp(-(((v - ridge - 0.077) / 0.009) ** 2))
    contrast = (0.68 + 0.32 * np.cos(12 * angle)) * abs(np.sin(angle))
    pigment += (np.array([240, 245, 255]) - pigment) * (sheen * contrast)[..., None]
    path = f.temp / (key.replace(" ", "_") + ".png")
    Image.fromarray(np.rint(np.clip(pigment, 0, 255)).astype("uint8")).save(path)
    return f.model.material(key, "ffffff", roughness=0.44, texture=path)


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
    radius = np.maximum(smooth(radii, steps), 0.0007)
    sides = 20
    theta = np.arange(sides) * 2 * pi / sides
    cs, ss = np.cos(theta), np.sin(theta)
    # A swept ridge and an offset valley break the cylindrical highlight. The
    # rounded narrow edges and convex underside remain solid at oblique angles.
    crown = (
        camber
        * ss
        * (1 + 0.19 * np.cos(3 * theta - 0.6) + 0.060 * np.cos(7 * theta + 0.34))
    )
    rings = path[:, None, :] + radius[:, None, None] * (
        across[:, None, :] * cs[None, :, None] + up[:, None, :] * crown[None, :, None]
    )
    swept_surface(f, name, mat, rings, path)


def swept_surface(f, name, mat, rings, path):
    """Close the profiled sections and average the normals across their UV seam."""
    sides = rings.shape[1]
    frac = np.linspace(0, 1, len(path))
    tangent = unit(np.gradient(path, axis=0))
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
    # A moving offset along the raw curve normal produces spikes where a
    # tail curls back on itself. At the turn, separate the tips in silhouette
    # and in depth with smooth offsets in the head frame instead.
    for bias, strength in ((0, 1), (-1, 0.53), (1, 0.40)):
        fall = np.clip((t - 0.38) / 0.62, 0, 1)
        delta = fall * fall * (3 - 2 * fall)
        wave = np.sin(pi * t * 1.34)
        points = p.copy()
        points[:, 0] += (
            hand * bias * fan * (0.27 * wave + 0.29 * delta + 0.41 * np.sin(fall * pi))
        )
        points[:, 1] += bias * fan * (0.19 * np.sin(t * pi * 1.76) + 0.66 * delta)
        points[:, 2] += bias * fan * (0.42 * wave + 0.90 * delta)
        points[-1, 1] += fan * bias * 0.21
        points[-1, 0] += hand * fan * bias * 0.059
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


def _forelock(f, mat, path, width, bias, *, slim=False):
    """Wrap a tapered, split section around the curved forehead."""
    points = smooth(path, 5)
    t = np.linspace(0, 1, len(points))
    tangent = unit(np.gradient(points, axis=0))
    radial = unit((points - [0, 2.72, -0.02]) / [0.34, 0.53, 0.31])
    side = unit(np.cross(radial, tangent))
    normal = np.cross(tangent, side)
    span = np.maximum(smooth(width, 5), 0.00065)
    angle = np.arange(12 if slim else 20) * 2 * pi / (12 if slim else 20)
    lateral = np.cos(angle)
    rounding = np.sin(angle)
    valley = 0.4 * np.exp(-(((lateral - bias * 0.44) / 0.18) ** 2))
    depth = span * (0.42 if slim else 0.285)
    curve = np.sin(t * pi) ** 2
    crest = (1 - valley[None, :] * curve[:, None]) * rounding[None, :]
    camber = crest * depth[:, None] - (span[:, None] * lateral) ** 2 / 0.70
    rings = (
        points[:, None, :]
        + side[:, None, :] * (span[:, None] * lateral)[:, :, None]
        + normal[:, None, :] * camber[:, :, None]
    )
    name = "Parting wisps" if slim else "Wind combed fringe"
    swept_surface(f, name, mat, rings, points)


def fringe(f, starts, bends, ends):
    """Stagger two layers over each forehead, shaping the hairline around the eyes."""
    if f.num == 7:
        from build_figures_angel_hair import angel_fringe

        angel_fringe(f)
        return

    # Part, wind at the hem, cheek-lock length, and the rise/fall of each
    # individual section. The gaps expose different brow and temple contours.
    part, drift, length, cut = {
        1: (-0.042, -0.025, 0.172, [8, -1, -9, -22, 2, 8, -8]),
        2: (0.030, 0.031, 0.218, [1, 18, 25, 9, -3, 0, -22]),
        4: (0.102, -0.066, 0.213, [-4, 4, 15, 13, 7, -6, 8]),
        5: (-0.027, 0.010, 0.302, [4, 2, -1, 5, -5, 2, 0, -7]),
        6: (-0.044, -0.042, 0.236, [-13, -6, 12, -24, 16, -3, -20]),
        8: (0.043, 0.036, 0.260, [-6, -2, -12, -24, 13, 11, -17]),
        9: (-0.083, 0.025, 0.211, [-4, 0, 9, -18, -6, 6, -8]),
        10: (-0.082, 0.047, 0.223, [-5, 5, 8, -9, -8, 8, -15]),
        11: (0.142, -0.054, 0.173, [-12, -8, 7, -21, 1, 4, -18]),
        12: (0.038, 0.036, 0.341, [6, 15, 16, -6, 20, 14, 12]),
        13: (0.121, -0.053, 0.281, [-2, 4, -7, -5, 7, -12, 1]),
        14: (0.005, -0.004, 0.218, [10, 15, 18, 22, 17, 11, -2]),
        15: (0.026, 0.012, 0.211, [-6, 5, -16, -22, 1, 2, -8]),
        16: (0.052, -0.031, 0.176, [18, 18, -1, -48, 32, -36, 8]),
        17: (-0.039, 0.020, 0.193, [-13, 23, 3, -46, 22, 11, -21]),
    }[f.num]
    mat = hair_finish(f, mix(f.hair, "fff0f4", 0.18), root=mix(f.hair, "483452", 0.10))
    silk = hair_finish(f, mix(f.hair, "fff9f8", 0.29), root=mix(f.hair, "fbecd7", 0.04))
    for i, (u, bend, bottom, lift) in enumerate(
        zip(starts, bends, ends, cut, strict=True)
    ):
        side = 1 if u > part else -1
        phase = np.sin(i * 1.73 + f.num * 0.57)
        w = 0.059 + 0.008 * phase
        offset = bend + drift * (1 - 0.7 * abs(u) / 0.24)
        end_x = np.clip(u + offset, -0.286, 0.286)
        y = 2.748 + bottom + 0.001 * lift - 0.016 * abs(u) / 0.24
        y = max(y, 2.812 - 0.119 * (abs(abs(end_x) - 0.12) / 0.12) ** 1.6)
        # A closed high part over the brow for Frieren, a steep curved sweep
        # for Pyra, and Kanade's closely spaced, straighter cut.
        if f.num == 14 and i in (3, 4):
            end_x = -0.116 if i == 3 else 0.126
            y = 2.843 if i == 3 else 2.827
        if f.num == 5:
            w *= 0.89
            end_x = u + 0.007 * phase
        if f.num in (16, 17):
            if i == 3:
                end_x, y = (-0.049, 2.716) if f.num == 16 else (0.009, 2.722)
                w *= 1.13
            elif i == 4:
                end_x, y = 0.076, 2.811
        x = np.array(
            [
                part * 0.54 + u * 0.22,
                part * 0.28 + u * 0.67 - bend * 0.26,
                u - bend * 0.18,
                u + 0.24 * offset,
                end_x - offset * 0.39,
                end_x,
            ]
        )
        level = np.array(
            [3.109, 3.061, 2.988, 2.939 + 0.19 * (y - 2.81), y + 0.32 * (2.947 - y), y]
        )
        z = np.array([0.083, 0.207, 0.280, 0.308, 0.317, 0.296])
        if f.num == 16 and i in (3, 4):
            x = np.array(
                [0.053, 0.035, 0.022, 0.012, -0.012, -0.052]
                if i == 3
                else [0.05, 0.093, 0.127, 0.136, 0.119, 0.087]
            )
            z += [0.012, 0.015, 0.023, 0.025, 0.020, 0.009]
        z *= np.sqrt(np.maximum(0.1, 1 - (x / 0.368) ** 2))
        z += np.array([0, 0, 0.003, 0.009, 0.009, 0.006]) * phase
        path = np.stack([x, level, z], axis=1)
        tip = 0.016 if f.num == 5 else 0.0011
        _forelock(f, mat, path, [0.01, w * 0.82, w, w * 0.90, w * 0.57, tip], side)
        if i % 2 or abs(u) < 0.06:
            notch = path.copy()
            notch[:, 0] += side * np.array([0, 0.019, 0.025, 0.030, 0.033, 0.029])
            notch[:, 2] += np.array([0, 0.008, 0.014, 0.014, 0.009, 0.001])
            notch[-1, 1] += 0.017 * phase - 0.008
            notch[-1, 1] = max(
                notch[-1, 1], 2.798 - 1.38 * abs(abs(notch[-1, 0]) - 0.126)
            )
            _forelock(
                f,
                silk,
                notch,
                [0.005, 0.010, 0.016, 0.016, 0.009, 0.0008],
                -side,
                slim=True,
            )

    for s in (-1, 1):
        curl = 0.044 * s if f.num in (4, 6, 9, 12, 17) else -0.041 * s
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
        if f.num in (16, 17):
            cheek[-2:, 0] = s * np.array([0.256, 0.169 if s < 0 else 0.206])
            cheek[-2:, 2] = [0.194, 0.212]
        if f.num == 14:
            # The short wisps curl in front of the cheek, exposing the long earrings.
            cheek[2:, 0] = s * np.array([0.278, 0.272, 0.241, 0.177])
            cheek[2:, 1] = [2.815, 2.718, 2.622, 2.577]
            cheek[2:, 2] = [0.189, 0.192, 0.201, 0.219]
        cheek[-2:, 0] += drift * np.array([0.45, 0.65])
        cheek[-2:, 1] += drift * s * np.array([0.52, 0.82])
        ribbon(
            f,
            "Temple curls",
            mat,
            cheek,
            [0.043, 0.071, 0.061, 0.046, 0.027, 0.0014],
            roll=-s * 0.38,
            camber=0.39,
        )
        fine = cheek.copy()
        fine[:, 0] -= s * np.array([0.0, 0.029, 0.042, 0.041, 0.038, 0.036])
        fine[:, 2] += [0, 0.012, 0.011, 0.016, 0.022, 0.023]
        fine[-2:, 1] += [0.013, 0.040]
        ribbon(
            f,
            "Parting wisps",
            silk,
            fine,
            [0.004, 0.017, 0.016, 0.011, 0.008, 0.0009],
            roll=-s * 0.28,
            camber=0.39,
            steps=4,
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
