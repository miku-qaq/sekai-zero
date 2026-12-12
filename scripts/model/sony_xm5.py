"""Padded headband and its sliding sockets on the platinum-silver WH-1000XM5."""

from math import cos, pi, sin

import numpy as np
from PIL import Image

from headphone_shapes import grid, signpow, tube, unit


def driver_scrim(model, letter, pos, u, v, n, art_dir):
    """Fine plain weave over a dished baffle, tucked beneath the earpad."""
    texture = art_dir / "xm5-driver-cloth.png"
    if not texture.exists():
        y, x = np.mgrid[0:544, 0:400]
        warp = x / 6.45 + 0.09 * np.sin(y / 49) + 0.035 * np.sin(y / 13)
        weft = y / 6.65 + 0.13 * np.sin(x / 58)
        raised_warp = np.cos(2 * pi * warp)
        raised_weft = np.cos(2 * pi * weft)
        crossing = 0.5 + 0.5 * np.cos(pi * warp) * np.cos(pi * weft)
        yarn = crossing * raised_warp + (1 - crossing) * raised_weft
        fibre = 1.4 * np.sin(2 * pi * (1.9 * warp + 0.32 * weft))
        rgb = np.array([156, 153, 144]) + (13 * yarn + fibre)[..., None]
        weave = Image.fromarray(np.rint(rgb).astype(np.uint8))
        weave.quantize(colors=64, dither=Image.Dither.NONE).save(texture, optimize=True)
    material = model.material(
        "Platinum woven acoustic cloth", "ffffff", roughness=0.96, texture=texture
    )
    mesh = model.groups[letter + " · Dished acoustic scrim"][material]
    ring_count, slices = 12, 96
    width, height = 25.2, 34.3
    rings = []
    for radius in np.linspace(0, 1, ring_count + 1):
        ring = []
        for a in np.linspace(0, 2 * pi, slices, endpoint=False):
            x, y = width * radius * cos(a), height * radius * sin(a)
            z = -5.8 - 1.9 * radius**2
            normal = unit(-n - 3.8 * (x / width**2 * u + y / height**2 * v))
            uv = (0.5 + x / (2 * width), 0.5 - y / (2 * height))
            ring.append((pos(x - 0.8, y + 0.4, z), normal, uv))
        rings.append(ring)
    for row in range(ring_count):
        inner, outer = rings[row : row + 2]
        for j in range(slices):
            k = (j + 1) % slices
            mesh.triangle(*zip(inner[j], outer[k], outer[j]))
            if row:
                mesh.triangle(*zip(inner[j], inner[k], outer[k]))


def headband(model, radius, centre_y, cover, binding, housing, gasket):
    # Cross-sections follow the same arc all the way through the cuff. Sharing
    # that last section keeps the moulding flush with the padded wrap.
    angles = np.linspace(0, 2 * pi, 56, endpoint=False)
    across = signpow(np.cos(angles), 0.79)
    thickness = signpow(np.sin(angles), 0.80)
    forward = np.array([0, 0, 1.0])

    def frame(t):
        radial = np.array([sin(t), cos(t), 0.0])
        centre = np.array([0, centre_y, 0]) + radius * radial
        width = 7.5 + 2.5 * cos(t) ** 1.4
        outer = 4.9 + 0.8 * cos(t)
        inner = 4.9 + 1.75 * cos(t) ** 1.6
        return centre, radial, width, outer, inner

    def section(centre, radial, width, outer, inner):
        depth = thickness * np.where(thickness > 0, outer, inner)
        return centre + width * across[:, None] * forward + depth[:, None] * radial

    angles_band = np.linspace(-1.53, 1.53, 97)
    frames = [frame(t) for t in angles_band]
    grid(model.groups["Padded headband wrap"][cover], [section(*f) for f in frames])
    # Binding sits in the crease between the upper wrap and the inner cushion.
    phi = -0.16
    for side in (-1, 1):
        seam = [
            c
            + width * side * signpow(cos(phi), 0.79) * forward
            + inner * signpow(sin(phi), 0.8) * radial
            for c, radial, width, _, inner in frames
        ]
        tube(model.groups["Turned leather binding"][binding], seam, 0.24, segments=8)

    right_ink = model.material("Warm red right-side print", "be654c", roughness=0.68)
    left_ink = model.material("Grey left-side print", "726e63", roughness=0.68)
    for side in (-1, 1):
        letter = "R" if side < 0 else "L"
        centre, radial, width, outer, inner = frame(side * 1.53)
        down = np.array([side * cos(1.53), -sin(1.53), 0])
        cuff = model.groups[letter + " · Rounded slider socket"][housing]
        seam = model.groups[letter + " · Socket parting line"][binding]
        lining = model.groups[letter + " · Recessed slider seal"][gasket]
        lip = section(centre, radial, width, outer, inner)
        start = section(
            centre + 0.24 * down, radial, width - 0.04, outer - 0.04, inner - 0.04
        )
        grid(seam, [lip, start], reverse=side < 0)
        profile = [
            (0.24, width - 0.04, outer - 0.04),
            (1.5, width - 0.04, outer - 0.06),
            (3.9, 7.05, 4.77),
            (5.1, 6.59, 4.57),
            (5.9, 5.93, 4.32),
            (6.35, 5.06, 3.98),
            (6.45, 4.22, 3.62),
        ]
        rows = [section(centre + d * down, radial, w, h, h) for d, w, h in profile]
        rows[0] = start
        grid(cuff, rows, reverse=side < 0)
        grid(
            lining,
            [rows[-1], section(centre + 6.12 * down, radial, 3.55, 3.24, 3.24)],
            reverse=side < 0,
        )

        up, normal = -down, -radial
        horizontal = np.cross(up, normal)
        distances, widths, heights = np.asarray(profile).T

        def ink_point(x, y):
            distance = 2.7 - y
            width_here = np.interp(distance, distances, widths)
            height_here = np.interp(distance, distances, heights)
            surface_depth = (
                height_here * (1 - (abs(x) / width_here) ** (2 / 0.79)) ** 0.40
            )
            return (
                centre
                + distance * down
                + x * horizontal
                + (surface_depth + 0.038) * normal
            )

        print_mesh = model.groups[letter + " · Side identification"][
            right_ink if side < 0 else left_ink
        ]
        circle = np.linspace(0, 2 * pi, 41)
        paths = [[(1.42 * cos(a), 1.42 * sin(a)) for a in circle]]
        if side < 0:
            paths.extend(
                [
                    [
                        (-0.43, -0.83),
                        (-0.43, 0.83),
                        (0.22, 0.83),
                        (0.55, 0.54),
                        (0.55, 0.22),
                        (0.24, 0.0),
                        (-0.43, 0.0),
                    ],
                    [(0.06, 0.0), (0.59, -0.81)],
                ]
            )
        else:
            paths.append([(-0.36, 0.82), (-0.36, -0.81), (0.52, -0.81)])
        for path in paths:
            tube(
                print_mesh,
                [ink_point(x, y) for x, y in path],
                0.055,
                0.102,
                reference=normal,
                segments=6,
            )
