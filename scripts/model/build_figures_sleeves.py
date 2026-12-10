"""Tailored sailor blouse sleeves, gathered on the inside of each bent elbow."""

from math import pi

import numpy as np
from build_figures_angel_costume import moonstone
from build_figures_shapes import smooth, unit


def sailor_sleeve(f, shoulder, elbow, wrist, side):
    satin = moonstone(f)
    upper, lower = elbow - shoulder, wrist - elbow
    along = unit(lower)
    # Cut back the inside of the turn. A circular sweep through the elbow would
    # bunch onto itself and hide the diagonal fold stretching over the olecranon.
    control = [
        shoulder - [side * 0.105, 0.004, 0],
        shoulder - [side * 0.046, 0.001, 0],
        shoulder + upper * 0.095,
        shoulder + upper * 0.35 - [0, 0.022, 0],
        shoulder + upper * 0.60 - [0, 0.044, 0],
        elbow - upper * 0.22 - [0, 0.029, 0],
        elbow - upper * 0.055 + lower * 0.057 - [0, 0.018, 0],
        elbow + lower * 0.20,
        elbow + lower * 0.36,
        elbow + lower * 0.54,
        elbow + lower * 0.68,
        wrist - along * 0.085,
        wrist - along * 0.058,
        wrist - along * 0.040,
    ]
    radius = [
        0.074,
        0.087,
        0.101,
        0.116,
        0.121,
        0.111,
        0.113,
        0.116,
        0.121,
        0.116,
        0.110,
        0.096,
        0.081,
        0.061,
    ]
    path = smooth(control, 7)
    widths = smooth(radius, 7)
    tangent = unit(np.gradient(path, axis=0))
    # Transport the weave round the bend, keeping the folds on the same selvage.
    inside = unit(along - unit(upper))
    axis = unit(np.cross(upper, lower))
    across = unit(np.cross(tangent, axis))
    if across[42] @ inside < 0:
        across *= -1
    depth = np.cross(tangent, across)
    theta = np.arange(48) * 2 * pi / 48
    c, s = np.cos(theta), np.sin(theta)
    rows = []
    for j, (center, r) in enumerate(zip(path, widths)):
        u = j / 7
        elbow_falloff = np.exp(-(((u - 6) / 1.64) ** 2))
        gather = np.exp(-(((u - 11.9) / 1.53) ** 2))
        pleat = np.exp(-(((u - 3.7) / 1.8) ** 2))
        # Deep folds converge on the crook; the outside is stretched taut.
        pinch = np.maximum(c, 0) ** 1.6
        line = u - 6 + 0.44 * s + 0.15 * np.sin(2 * theta)
        seam = np.exp(-(((line - 0.6) / 0.24) ** 2)) + np.exp(
            -(((line + 0.55) / 0.30) ** 2)
        )
        shoulder_gathers = np.sin(5 * theta + 1.7 * u) + 0.41 * np.sin(
            8 * theta - 1.7 * u
        )
        wrist_gathers = np.cos(7 * theta - 0.33 * u) + 0.52 * np.sin(
            4 * theta + 0.89 * u
        )
        radius = (
            r * (1 + 0.038 * np.cos(3 * theta + 0.36 * u))
            + 0.007 * shoulder_gathers * pleat
            + (0.009 if side < 0 else 0.005)
            * np.cos(6.6 * (u + 0.52 * s + 0.1 * c))
            * pleat
            + 0.003
            * np.cos(6.3 * (u - 0.62 * c + 0.2 * s))
            * np.exp(-(((u - 10.8) / 1.5) ** 2))
            + 0.009 * wrist_gathers * gather
            - 0.052 * pinch * elbow_falloff
            - 0.008 * (0.22 + 0.78 * pinch) * seam
            + 0.005 * elbow_falloff * np.cos(5.7 * line)
            + 0.0045 * np.sin(5.0 * theta + 1.2 * u)
        )
        rows.append(
            center
            + (radius * c)[:, None] * across[j]
            + (0.91 * radius * s)[:, None] * depth[j]
        )
    # Blend the outside of the elbow across the sharp bend of the pattern.
    rows = np.array(rows)
    blend = 0.23 * np.exp(-(((np.arange(1, len(rows) - 1) / 7 - 6) / 1.30) ** 2))
    for _ in range(5):
        rows[1:-1] += blend[:, None, None] * (rows[2:] + rows[:-2] - 2 * rows[1:-1])
    f.surface("Bias cut sailor sleeves", satin, rows)
    # Topstitch the actual inset yoke and elbow. Keep the seams attached to the
    # gathered satin all the way round the bent arm.
    for i in (18, 19):
        arc = rows[i]
        f.stroke(
            "Pearl sleeve yoke",
            "e8efff" if i == 18 else "8195ae",
            np.vstack((arc, arc[0])),
            0.0032 if i == 18 else 0.0023,
            steps=1,
            n=7,
            metal=0.25,
        )
    outside = np.argmax((rows[44] - path[44]) @ np.array([side, 0.2, 0.3]))
    f.stroke(
        "Satin sleeve cord",
        "d2e4ff",
        rows[19:84, outside],
        0.0034,
        n=7,
        steps=1,
        metal=0.24,
    )
    # Folded cuffs have an inside wall and a turned lip. Two colored bands are
    # strips of the same continuous facing, so the joins have no floating rings.
    cuff = f.model.material("Angel satin cuff", "f3f5ff", 0.16, 0.33)
    trim = f.model.material("Angel violet cuff piping", "688198", 0.23, 0.35)
    loft = [
        (-0.060, 0.067),
        (-0.055, 0.075),
        (-0.052, 0.077),
        (-0.047, 0.077),
        (-0.041, 0.076),
        (-0.026, 0.073),
        (-0.020, 0.072),
        (-0.009, 0.071),
        (-0.006, 0.068),
        (-0.005, 0.061),
        (-0.009, 0.052),
        (-0.043, 0.048),
    ]
    perimeter = c[:, None] * across[-1] + 0.89 * s[:, None] * depth[-1]
    rings = [wrist + along * t + size * perimeter for t, size in loft]
    outside = np.argmax(perimeter @ np.array([0.13 * side, 0.41, 1]))
    outward = unit(perimeter[outside])
    stud = rings[5][outside] + 0.002 * outward
    f.stroke(
        "Cuff pearl snaps",
        "c09a76",
        [stud - outward * 0.005, stud + outward * 0.005],
        [0.012, 0.011],
        n=16,
        metal=0.57,
    )
    f.orb(
        "Cuff pearl snaps",
        "fff2ed",
        stud + outward * 0.006,
        (0.008, 0.008, 0.008),
        n=12,
        rows=8,
        metal=0.23,
    )
    for lo, hi, mat in [
        (0, 3, cuff),
        (3, 4, trim),
        (4, 5, cuff),
        (5, 6, trim),
        (6, 11, cuff),
    ]:
        f.surface("Twin striped turned cuffs", mat, rings[lo : hi + 1])
    # The wrist runs beneath the piping and emerges from the dark cuff lining.
    f.stroke(
        "Cuff lining",
        "8b82ac",
        [wrist - along * 0.054, wrist - along * 0.032],
        [0.057, 0.051],
        n=24,
    )
    f.stroke(
        "Exposed wrists",
        "ffe2d2",
        [wrist - along * 0.059, wrist - along * 0.025, wrist, wrist + along * 0.012],
        [0.044, 0.041, 0.037, 0.031],
        [0.038, 0.033, 0.032, 0.027],
        n=20,
        ref=across[-1],
    )
