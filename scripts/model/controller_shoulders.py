"""Individually fitted shoulder switches. Coordinates are in mm, +Y points at USB."""

from dataclasses import dataclass

import numpy as np
from gltf_mesh import decal
from scipy.ndimage import map_coordinates
from shapely import contains_xy, distance, points, union_all
from shapely.geometry import Polygon
from skimage.measure import marching_cubes


@dataclass(frozen=True)
class ShoulderProfile:
    bumper: tuple
    trigger: tuple
    # Shoulder crown (y at x=44), outward sweep, trigger lip, lever pivot and travel.
    crown: float
    sweep: float
    lip: float
    pivot_yz: tuple
    travel: float
    bumper_colour: str
    cap_colour: str


PROFILES = {
    "xbox-carbon-black": ShoulderProfile(
        (
            (19, 7),
            (23, 13),
            (35, 15),
            (50, 13),
            (58, 9),
            (62, 2.3),
            (58, 1.9),
            (48, 4),
            (32, 4.7),
            (23, 4.8),
        ),
        (
            (30.7, 2.5),
            (41, 3.1),
            (51, 2.1),
            (58.1, 0.6),
            (60, -4),
            (58.9, -12),
            (56.8, -21.5),
            (54, -25),
            (48.5, -24.4),
            (41, -19.8),
            (37, -12),
            (33, -4.4),
        ),
        49.4,
        0.40,
        3.8,
        (42.4, -0.3),
        -16,
        "323539",
        "35373a",
    ),
    "switch-pro": ShoulderProfile(
        (
            (22.5, 7),
            (26.2, 11.7),
            (37, 13.4),
            (49.4, 11.7),
            (58, 8.1),
            (62.2, 2.6),
            (59.5, 1.8),
            (51.3, 3.6),
            (38, 4.5),
            (27, 4.3),
        ),
        (
            (30.6, 1.6),
            (39, 2.6),
            (50, 2.1),
            (58.5, 0.4),
            (61.6, -4.2),
            (60.2, -11.5),
            (55.6, -18.5),
            (49.2, -20.6),
            (40.4, -19.3),
            (35.3, -16.2),
            (32.6, -9.6),
        ),
        49,
        0.40,
        2.5,
        (42.2, -0.8),
        -5.5,
        "47494e",
        "4e5055",
    ),
    "switch2-pro": ShoulderProfile(
        (
            (20.9, 12.4),
            (22.0, 13.2),
            (35, 13.1),
            (45, 12.7),
            (52, 10.8),
            (56.3, 8.2),
            (58.0, 5.3),
            (57.3, 4.2),
            (44, 3.0),
            (29, 2.1),
            (25.7, 2.9),
            (23.4, 6.9),
        ),
        (
            (29.4, -2.3),
            (31.2, -1.0),
            (44, 0.2),
            (56.6, 1.3),
            (57.7, 0.8),
            (57.3, -4.4),
            (54.9, -10.6),
            (51, -15.2),
            (44.2, -16.7),
            (36.2, -16.8),
            (34.1, -14.0),
            (31.9, -9.3),
        ),
        49.2,
        0.41,
        2.2,
        (42.2, -0.6),
        -5,
        "dedfe2",
        "cdd0d3",
    ),
    "apex4-yae-miko": ShoulderProfile(
        (
            (25.5, 8),
            (28.8, 13.2),
            (39, 14.6),
            (51.5, 12.5),
            (59, 8.7),
            (62.7, 3.5),
            (60.8, 1.8),
            (52.6, 3.9),
            (41, 4.9),
            (30.1, 4.9),
        ),
        (
            (34.1, 2.2),
            (41.8, 3.1),
            (50.5, 2.1),
            (58.6, 0.3),
            (61.6, -3.1),
            (60.2, -11.6),
            (57.7, -19.2),
            (56, -23.6),
            (52.1, -24.4),
            (45.4, -21.6),
            (40.7, -16.2),
            (37, -7),
        ),
        54,
        0.46,
        3.4,
        (46, -0.4),
        -15,
        "dbaab8",
        "f4c3d4",
    ),
}


def outline_polygon(stations):
    """Interpolate the traced XZ perimeter, including the narrow inboard shoulder."""
    keys = np.asarray(stations)
    path = []
    for i in range(len(keys)):
        a, b, c, d = [keys[j % len(keys)] for j in range(i - 1, i + 3)]
        for t in np.linspace(0, 1, 8, endpoint=False):
            path.append(
                (
                    2 * b
                    + (-a + c) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (-a + 3 * b - 3 * c + d) * t * t * t
                )
                / 2
            )
    return Polygon(path)


class Keycap:
    def __init__(self, profile, lever):
        self.profile = profile
        self.lever = lever
        self.polygon = outline_polygon(profile.trigger if lever else profile.bumper)
        self.bevel = 1.5 if lever else 1.2
        self.depth = 8.7 if lever else 8.1
        self.clearance = (10.4 if profile.travel < -10 else 6.8) if lever else 1.2
        self.grid_step = 0.40
        self.distance_grid = self.sample_outline(self.polygon)
        self.mouth = self.polygon
        if lever:
            rim = np.array(self.polygon.exterior.coords)
            xs, zs = rim.T
            py, pz = profile.pivot_yz
            shapes = [self.polygon]
            for angle in np.linspace(0, np.radians(profile.travel), 6)[1:]:
                for inset in (0.7, self.depth):
                    ys = self.face(xs, zs) - inset
                    moved_z = pz + np.sin(angle) * (ys - py) + np.cos(angle) * (zs - pz)
                    shapes.append(Polygon(np.column_stack((xs, moved_z))).buffer(0))
            self.mouth = union_all(shapes).buffer(0.9).buffer(-0.9)
        self.mouth_grid = self.sample_outline(self.mouth)

    def sample_outline(self, polygon):
        xs, zs = np.mgrid[0 : 86 : self.grid_step, -40 : 33 : self.grid_step]
        distances = distance(points(xs, zs), polygon.exterior)
        return np.where(contains_xy(polygon, xs, zs), -distances, distances)

    def silhouette(self, x, z, mouth=False):
        x, z = np.broadcast_arrays(np.abs(x), z)
        coords = np.stack(
            (x.ravel() / self.grid_step, (z.ravel() + 40) / self.grid_step)
        )
        grid = self.mouth_grid if mouth else self.distance_grid
        return map_coordinates(grid, coords, order=1, mode="constant", cval=35).reshape(
            x.shape
        )

    def xbox_patch(self, x, z):
        # Taper the stippled contact patch towards the heel of the lever.
        centre = 45.5 - 0.30 * z
        return (((np.abs(x) - centre) / 6.8) ** 4 + ((z + 8.1) / 11.7) ** 4) ** 0.25

    def face(self, x, z):
        """Rounded cross-shoulder sweep and a shallow index-finger saddle."""
        dx = np.abs(x) - 44
        p = self.profile
        crown = p.crown - p.sweep * dx - 0.012 * dx * dx
        if not self.lever:
            return crown - 0.18 * (z - 7) - 0.028 * (z - 7) ** 2
        inset = 0
        if self.profile is PROFILES["xbox-carbon-black"]:
            inset = 0.29 * np.clip((1.07 - self.xbox_patch(x, z)) / 0.14, 0, 1)
        # The fingertip follows a diagonal across the cap towards the grip.
        # A hollow behind the bumper and a kicked-up heel form two tangent
        # transitions, both sampled again by the moving socket envelope.
        depth = 1.05 if p.travel < -10 else 0.68
        hollow = depth * np.exp(
            -(((dx - 2 + 0.24 * z) / 7.6) ** 2) - ((z + 8) / 5.4) ** 2
        )
        return (
            crown
            - hollow
            + p.lip
            + 0.13 * z
            - 0.014 * (z + 6) ** 2
            + 1.43 * np.exp(-(((z + 16) / 4.5) ** 2))
            - 0.003 * (dx - 1) ** 2
            - inset
        )

    def field(self, x, y, z):
        # Fillet the tactile face and the sidewall in one smooth surface.
        side = self.silhouette(x, z) + self.bevel
        depth = y - self.face(x, z)
        ends = np.maximum(depth, -self.depth - depth) + self.bevel
        return (
            np.hypot(np.maximum(side, 0), np.maximum(ends, 0))
            + np.minimum(np.maximum(side, ends), 0)
            - self.bevel
        )

    def pocket(self, x, y, z):
        # The side wall follows one projected curve all the way to the floor; the
        # floor itself sits behind the extreme press. This avoids overlapping notches.
        # The long analogue levers sweep the back corner several millimetres
        # deeper than their front lip. Keep the floor behind that corner.
        floor = self.face(x, z) - self.depth - self.clearance
        return np.maximum(self.silhouette(x, z, mouth=True) - 1.72, floor - y)

    def cradle(self, x, y, z):
        # The rear casting rises around the free end of the lever; a bare cutout in
        # the original flat body left the outer tip visibly suspended over a gouge.
        depth = self.face(x, z) - y
        # Keep the full cup enclosed by the casting. Begin the taper where the
        # socket floor ends and blend the outside down into the palm grip.
        side = self.silhouette(x, z, mouth=True) - 3.35
        side += 0.47 * np.maximum(depth - self.depth - self.clearance - 1.8, 0)
        if self.lever:
            side += 0.55 * np.clip((-z - 5) / 8, 0, 1)
        upper = 3.5 - depth
        bevel = 1.7
        c, d = side + bevel, upper + bevel
        return (
            np.hypot(np.maximum(c, 0), np.maximum(d, 0))
            + np.minimum(np.maximum(c, d), 0)
            - bevel
        )

    def socket_lip(self, model, side, node, material):
        # Sweep the continuous socket wall up to the moulded edge. The inner side
        # follows the complete travel envelope, leaving clearance under depression.
        curve = self.mouth.exterior
        at = np.linspace(0, curve.length, 196, endpoint=False)
        contour = np.array([curve.interpolate(a).coords[0] for a in at])
        tangents = np.roll(contour, -1, axis=0) - np.roll(contour, 1, axis=0)
        tangents /= np.linalg.norm(tangents, axis=1, keepdims=True)
        outward = tangents[:, [1, 0]] * [1, -1]
        if not curve.is_ccw:
            outward *= -1
        # Integrate the outer flange into the casing. A rolled edge replaces the
        # visible voxel steps of the coarse case surface at the shoulder opening.
        floor = -self.depth - self.clearance - 0.45
        profile = [
            (1.58, floor - 1.35),
            (2.18, floor - 0.85),
            (3.48, -6.1),
            (3.44, -4.65),
            (3.05, -3.35),
            (2.47, -2.82),
            (1.79, -2.54),
            (1.40, -2.69),
            (1.14, -3.11),
            (1.05, -3.7),
            (1.05, floor + 0.9),
            (0.91, floor + 0.30),
            (0.45, floor),
        ]
        rings = []
        for width, depth in profile:
            if self.profile is PROFILES["switch2-pro"]:
                # The light shoulder surround has a narrow reveal. Tuck the
                # inner return inwards, while keeping the flange over the cut.
                width -= 0.38 * np.clip((2.5 - width) / 1.4, 0, 1)
                depth += 0.45 * np.clip((depth + 6.1) / 2.3, 0, 1)
            if self.lever:
                # Narrow the flange at the free edge. Here the backing joins the
                # lower casting, as opposed to an exposed guard around the cap.
                heel = np.clip((-contour[:, 1] - 5) / 8, 0, 1)
                width = width - 0.16 * max(0, width - 1.05) * heel[:, None]
                depth = depth - 0.15 * heel
            xs, zs = (contour + outward * width).T
            rings.append(np.column_stack((side * xs, self.face(xs, zs) + depth, zs)))
        rings = np.array(rings)
        du = np.roll(rings, -1, axis=1) - np.roll(rings, 1, axis=1)
        dv = np.gradient(rings, axis=0)
        normals = np.cross(du, dv)
        clockwise = normals[5, :, 1].mean() < 0
        if clockwise:
            normals *= -1
        normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-7)
        lip = model.groups[node][material]
        underside = model.groups[node]["Lower casting"]
        for j in range(len(profile) - 1):
            mesh = underside if j < 3 else lip
            if self.profile is PROFILES["switch2-pro"]:
                if 1 <= j < 3:
                    mesh = lip
                if j >= 7:
                    mesh = model.groups[node]["Seam"]
            for i in range(len(at)):
                k = (i + 1) % len(at)
                for tri in (
                    ((j, i), (j, k), (j + 1, k)),
                    ((j, i), (j + 1, k), (j + 1, i)),
                ):
                    tri = tri[::-1] if clockwise else tri
                    mesh.triangle([rings[t] for t in tri], [normals[t] for t in tri])

        # Close both sides of the socket: the opening must show shaded plastic,
        # including at the heel where the original case curves away underneath.
        for end, facing in ((0, -1), (-1, 1)):
            mesh = underside if end == 0 else lip
            if self.profile is PROFILES["switch2-pro"]:
                mesh = underside
            endring = rings[end]
            centre = endring.mean(axis=0)
            centre[1] = self.face(centre[0], centre[2]) + profile[end][1]
            for i, a in enumerate(endring):
                b = endring[(i + 1) % len(endring)]
                if np.cross(a - centre, b - centre)[1] * facing < 0:
                    a, b = b, a
                mesh.triangle([centre, a, b])

    def mesh(self, model, side, node, material, pivot, core=False):
        # March one accurately sampled half, then reflect the mesh and winding at export.
        xmin, zmin, xmax, zmax = self.polygon.bounds
        step = 0.61 if self.profile is PROFILES["switch2-pro"] else 0.86
        axes = [
            np.arange(lo, hi + step, step)
            for lo, hi in ((xmin - 1.8, xmax + 1.8), (19, 65), (zmin - 1.8, zmax + 1.8))
        ]
        xx, yy, zz = np.meshgrid(*axes, indexing="ij", sparse=True)
        field = self.field(xx, yy, zz)
        if core:
            # The tinted transparent cap on the Yae edition reveals the moulded web underneath.
            # Leave the rim clear, with the inner piece widening toward the crown.
            web = np.abs(xx - (47.9 - 0.17 * zz)) - (4.3 + 0.15 * (zz + 19))
            field = np.maximum(field + 2, web)
        verts, faces, _, _ = marching_cubes(field, 0, allow_degenerate=False)
        normals = np.array(
            [map_coordinates(a, verts.T, order=1) for a in np.gradient(field, step)]
        ).T
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-6)
        pos = verts * step + np.array([a[0] for a in axes])
        pos[:, 0] *= side
        normals[:, 0] *= side
        pos -= pivot
        mesh = model.groups[node][material]
        if side < 0:
            faces = faces[:, ::-1]
        for ids in faces:
            mesh.triangle(pos[ids], normals[ids])

    def print_legend(self, model, node, material, glyph, glyphs, x, z, pivot, size):
        """Subdivide the ink over the crown, reading upright from the player's side."""
        idx = glyphs.index(glyph)
        cell = np.array([idx % 8 / 8, idx // 8 / 4])
        for i in range(6):
            for j in range(4):
                positions, texcoords = [], []
                for u, v in (
                    (i / 6, j / 4),
                    (i / 6, (j + 1) / 4),
                    ((i + 1) / 6, (j + 1) / 4),
                    ((i + 1) / 6, j / 4),
                ):
                    xx = x + (u - 0.5) * size
                    zz = z + (v - 0.5) * size
                    positions.append(
                        np.array([xx, self.face(xx, zz) + 0.065, zz]) - pivot
                    )
                    texcoords.append(cell + np.array([u / 8, v / 4]))
                decal(model.groups[node][material], positions, texcoords)

    def add_xbox_grip(self, model, node, material, side, pivot):
        """Staggered moulded dots terminate before the edge fillet."""
        mesh = model.groups[node][material]
        for row, z in enumerate(np.arange(-24, 16, 1.48)):
            for x in np.arange(20 + row % 2 * 0.86, 63, 1.72):
                if self.silhouette(x, z) > -2.1:
                    continue
                if self.lever and self.xbox_patch(x, z) > 0.94:
                    continue
                if not self.lever and not (24 < x < 43 and 7 < z < 11.6):
                    continue
                radius = 0.33

                def point(dx, dz, relief, *, x=x, z=z):
                    xx, zz = side * x + dx, z + dz
                    return np.array([xx, self.face(xx, zz) + relief, zz]) - pivot

                center = point(0, 0, 0.15)
                rim = [
                    point(radius * np.cos(a), radius * np.sin(a), -0.025)
                    for a in np.linspace(0, -2 * np.pi, 6, endpoint=False)
                ]
                for a, b in zip(rim, rim[1:] + rim[:1]):
                    mesh.triangle([center, a, b])


class ShoulderSet:
    def __init__(self, variant):
        self.variant = variant
        self.profile = PROFILES[variant]
        self.bumper = Keycap(self.profile, False)
        self.trigger = Keycap(self.profile, True)

    def pocket(self, x, y, z):
        return np.minimum(self.bumper.pocket(x, y, z), self.trigger.pocket(x, y, z))

    def blend_cradle(self, field, x, y, z):
        def blend(a, b, radius):
            return (
                np.minimum(a, b)
                - 0.25 * radius * np.maximum(1 - np.abs(a - b) / radius, 0) ** 2
            )

        seat = blend(self.bumper.cradle(x, y, z), self.trigger.cradle(x, y, z), 2.4)
        return blend(field, seat, 4.0)

    def add_keys(self, model, glyphs):
        p = self.profile
        xbox = self.variant.startswith("xbox")
        nintendo = self.variant.startswith("switch")
        model.material("Shoulder key satin", p.bumper_colour, 0.06, 0.42)
        model.material("Trigger face satin", p.cap_colour, 0.07, 0.44)
        socket_colour = (
            "dbdddf"
            if self.variant == "switch2-pro"
            else "b18594"
            if self.variant == "apex4-yae-miko"
            else "35373a"
        )
        model.material("Moulded shoulder socket", socket_colour, 0.06, 0.49)
        if self.variant == "apex4-yae-miko":
            model.material("Cherry resin core", "a6697d", 0.16, 0.31)
            cap = model.materials["Trigger face satin"][0]
            cap["alphaMode"] = "BLEND"
            cap["pbrMetallicRoughness"]["baseColorFactor"][3] = 0.58
            cap["pbrMetallicRoughness"]["roughnessFactor"] = 0.2
        for sign, side in ((-1, "left"), (1, "right")):
            for key, prefix, material in (
                (self.bumper, "bumper", "Shoulder key satin"),
                (self.trigger, "trigger", "Trigger face satin"),
            ):
                if nintendo:
                    label = ("Z" if key.lever else "") + ("L" if sign < 0 else "R")
                else:
                    label = ("L" if sign < 0 else "R") + ("T" if key.lever else "B")
                node = f"{prefix}-{side}"
                pivot = np.array([sign * 45, *p.pivot_yz]) if key.lever else np.zeros(3)
                if key.lever:
                    model.transforms[node] = {
                        "translation": pivot.tolist(),
                        "extras": {"pressDegrees": p.travel, "buttonLabel": label},
                    }
                key.socket_lip(
                    model, sign, f"shoulder-socket-{side}", "Moulded shoulder socket"
                )
                key.mesh(model, sign, node, material, pivot)
                x, z = (46.8, -7.2) if key.lever else (40.2, 8.6)
                ink = "Shoulder print" if self.variant == "switch2-pro" else "Pad ink"
                if xbox:
                    key.add_xbox_grip(model, node, material, sign, pivot)
                if self.variant == "apex4-yae-miko" and key.lever:
                    key.mesh(model, sign, node, "Cherry resin core", pivot, core=True)
                if nintendo:
                    key.print_legend(
                        model,
                        node,
                        ink,
                        label,
                        glyphs,
                        sign * x,
                        z,
                        pivot,
                        8 if key.lever else 6.8,
                    )
