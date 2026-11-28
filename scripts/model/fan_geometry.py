"""Loft a closed, smoothly shaded axial fan blade in the rotor's local XY plane."""

import math

import numpy as np


def axial_blades(
    mesh, count, hand, section, radial_steps=11, chord_steps=10, *, uv=None
):
    """Sample the supplied blade section from hub to tip.

    section(span, chord) returns radius, unsigned angular sweep, camber height
    and half-thickness. A cosine chord distribution resolves the turned leading
    edge and the thin trailing edge. Optional uv(point) maps local coordinates
    on the rotating blade to a printed surface or diffuser texture.
    """
    around = 2 * chord_steps
    samples = np.empty((radial_steps + 1, around, 3))
    for u in range(radial_steps + 1):
        for j in range(around):
            angle = math.tau * j / around
            chord = (1 - math.cos(angle)) / 2
            radius, sweep, height, thickness = section(u / radial_steps, chord)
            phi = hand * sweep
            samples[u, j] = (
                radius * math.cos(phi),
                radius * math.sin(phi),
                height + thickness * math.sin(angle),
            )

    span_tangent = np.gradient(samples, axis=0)
    chord_tangent = np.roll(samples, -1, axis=1) - np.roll(samples, 1, axis=1)
    normals = hand * np.cross(span_tangent, chord_tangent)
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)

    def emit(points, normals=None):
        mesh.triangle(points, normals, [uv(point) for point in points] if uv else None)

    for blade in range(count):
        angle = math.tau * blade / count
        c, s = math.cos(angle), math.sin(angle)
        rotation = np.array(((c, s, 0), (-s, c, 0), (0, 0, 1)))
        positions = samples @ rotation
        shading = normals @ rotation

        for u in range(radial_steps):
            for j in range(around):
                k = (j + 1) % around
                a, b, c, d = (u, j), (u + 1, j), (u + 1, k), (u, k)
                for face in ((a, b, c), (a, c, d)):
                    indices = face if hand > 0 else face[::-1]
                    emit([positions[i] for i in indices], [shading[i] for i in indices])

        # Span endpoints close the blade at its socket and at the tip.
        for u, orientation in ((0, -1), (radial_steps, 1)):
            for j in range(chord_steps):
                k = j + 1
                upper_l, upper_r = positions[u, j], positions[u, k]
                lower_l, lower_r = positions[u, -j], positions[u, -k]
                radial = (upper_l + upper_r) * orientation
                radial[2] = 0
                for a, b, c in (
                    (upper_l, lower_l, lower_r),
                    (upper_l, lower_r, upper_r),
                ):
                    if np.dot(np.cross(b - a, c - a), radial) < 0:
                        b, c = c, b
                    emit((a, b, c))
