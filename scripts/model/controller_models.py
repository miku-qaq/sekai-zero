"""Build four separately sculpted controllers. Authoring uses NumPy, Shapely, SciPy and scikit-image."""

import math
from pathlib import Path
from dataclasses import dataclass

import numpy as np
from scipy.ndimage import map_coordinates
from shapely import contains_xy, distance, points, union_all
from shapely.affinity import rotate, scale
from shapely.geometry import LineString, Point, Polygon, box as rect
from skimage.measure import marching_cubes

import nintendo_housings as nintendo
from controller_shoulders import ShoulderSet
from gltf_mesh import Model, decal, lathe, plate, xy, xz_top
from power_cooler import hose, rounded, screw, panel, graphic


ART = Path(__file__).with_name("controller_art")
OUT = Path(__file__).resolve().parents[2] / "public/models"
GLYPHS = (
    "A",
    "B",
    "X",
    "Y",
    "+",
    "−",
    "⌂",
    "○",
    "C",
    "☰",
    "▣",
    "↑",
    "L",
    "R",
    "ZL",
    "ZR",
    "LB",
    "RB",
    "LT",
    "RT",
    "GL",
    "GR",
    "M1",
    "M2",
    "M3",
    "M4",
    "START",
    "BACK",
    "⎙",
    "●",
    "SYNC",
    "USB",
)
TAU = 2 * math.pi


@dataclass
class Variant:
    key: str
    title: str
    max_width: float
    max_height: float
    outline: list
    grip_name: str
    upper: str
    lower: str
    key_colour: str
    stick_l: tuple
    stick_r: tuple
    dpad: tuple
    abxy: tuple


VARIANTS = [
    Variant(
        "xbox-carbon-black",
        "Xbox Wireless Controller · Carbon Black",
        153,
        103,
        [
            (0, 48),
            (43, 48),
            (54, 45),
            (59, 40),
            (64, 27),
            (71, 4),
            (76, -22),
            (76, -38),
            (73, -46),
            (67, -50),
            (60, -50),
            (52, -43),
            (39, -27),
            (31, -22),
            (17, -21),
            (0, -21),
        ],
        "carbon",
        "35373a",
        "26282a",
        "222429",
        (-39.8, 24.1),
        (19.7, 1.0),
        (-19.8, -0.5),
        (39.5, 23),
    ),
    Variant(
        "switch-pro",
        "Nintendo Switch Pro Controller · HAC-013",
        152,
        106,
        [
            (0, 47),
            (34, 47),
            (47, 46),
            (56, 42),
            (62, 36),
            (66, 21),
            (70, 2),
            (75, -26),
            (74, -41),
            (70, -49),
            (61, -53),
            (52, -51),
            (45, -44),
            (35, -26),
            (28, -22),
            (15, -22),
            (0, -22),
        ],
        "ns1",
        "363940",
        "24272b",
        "292b2e",
        (-41, 21.8),
        (20.8, -0.5),
        (-22.2, -1.8),
        (40.9, 22.2),
    ),
    Variant(
        "switch2-pro",
        "Nintendo Switch 2 Pro Controller · BEE-008",
        148,
        105,
        [
            (0, 48),
            (35, 47.8),
            (48, 45),
            (56.5, 40),
            (61.5, 32),
            (65, 16),
            (69, -6),
            (73.4, -29),
            (73.5, -41),
            (69, -49),
            (62, -52),
            (55, -51),
            (49, -45),
            (41, -29),
            (36, -22),
            (30, -21),
            (0, -21),
        ],
        "ns2",
        "3c3e42",
        "25272b",
        "36383d",
        (-39.5, 20.2),
        (17.8, -1.5),
        (-21.1, -0.4),
        (38.6, 20.1),
    ),
    Variant(
        "apex4-yae-miko",
        "Flydigi Apex 4 · Yae Miko: Astute Amusement",
        156,
        107,
        [
            (0, 52),
            (31, 52),
            (45, 50),
            (53, 47),
            (60, 40),
            (66, 26),
            (73, 1),
            (77.3, -19),
            (77.7, -35),
            (75.5, -45),
            (68, -50),
            (60, -52),
            (54, -48),
            (42, -31),
            (33, -22.5),
            (24, -21.5),
            (0, -21.5),
        ],
        "pink",
        "e0a9b4",
        "d59cab",
        "f6e5e2",
        (-40.5, 27.8),
        (21.5, 5.7),
        (-21.2, 4.1),
        (41.1, 26.7),
    ),
]


def spline(keys, sub=5):
    a = np.array(keys, dtype=float)
    curve = []
    for i in range(len(a)):
        p0, p1, p2, p3 = [a[j % len(a)] for j in range(i - 1, i + 3)]
        for t in np.linspace(0, 1, sub, endpoint=False):
            curve.append(
                0.5
                * (
                    (2 * p1)
                    + (-p0 + p2) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                    + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
                )
            )
    return Polygon(curve).buffer(0)


def thumb_cap(mesh, x, y, z, profile, *, slope=(0.0, 0.0), segments=72):
    # Average the meridian tangents on the soft rubber so a light reflection
    # travels continuously across the lip and down into the concave top.
    curve = np.asarray(profile)
    delta = np.diff(curve, axis=0)
    delta /= np.linalg.norm(delta, axis=1)[:, None]
    tangent = np.vstack((delta[0], delta[:-1] + delta[1:], delta[-1]))
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    tangent[0], tangent[-1] = (1, 0), (-1, 0)

    def sample(row, angle):
        r, h = curve[row]
        dr, dh = tangent[row]
        cs, sn = math.cos(angle), math.sin(angle)
        # Transform normals by the inverse transpose of the seating shear.
        gx, gy = slope
        normal = np.array([dh * cs + gx * dr, dh * sn + gy * dr, -dr])
        point = x + r * cs, y + r * sn, z + h + r * (gx * cs + gy * sn)
        return point, normal / np.linalg.norm(normal)

    for row in range(len(curve) - 1):
        for i in range(segments):
            a, b = i * TAU / segments, (i + 1) * TAU / segments
            strip = [
                sample(row, a),
                sample(row, b),
                sample(row + 1, b),
                sample(row + 1, a),
            ]
            for indices in [(0, 1, 2), (0, 2, 3)]:
                if (row == 0 and indices[1] == 1) or (
                    row == len(curve) - 2 and indices[1] == 2
                ):
                    continue
                pts, normals = zip(*(strip[j] for j in indices))
                mesh.triangle(pts, normals)


class Controller:
    def __init__(self, v):
        self.v = v
        self.m = Model()
        self.xbox = v.key.startswith("xbox")
        self.nin = "switch" in v.key
        self.two = "switch2" in v.key
        self.fly = "apex" in v.key
        self.outline = spline(
            v.outline + [(-x, y) for x, y in reversed(v.outline[1:-1])]
        )
        grip = ART / f"{v.grip_name}-grip.jpg"
        for name, col, metal, rough in [
            ("Upper casting", v.upper, 0.12, 0.40),
            ("Lower casting", v.lower, 0.10, 0.47),
            ("ABS button", v.key_colour, 0.17, 0.31),
            ("Rim", "a16891" if self.fly else "545960", 0.25, 0.32),
            ("Seam", "a16d7b" if self.fly else "16191d", 0.08, 0.45),
            ("Elastomer", "e8adb7" if self.fly else "2a2c30", 0.03, 0.69),
            ("Glossy well", "74509c" if self.fly else "16191d", 0.24, 0.18),
            ("Secondary plastic", "efd1d4" if self.fly else "34363a", 0.14, 0.34),
            (
                "Trigger",
                "e4a8b9" if self.fly else "dbdddf" if self.two else "292c30",
                0.20,
                0.32,
            ),
            ("Steel", "986e86" if self.fly else "61646b", 0.66, 0.31),
            ("Recess", "694957" if self.fly else "090d11", 0.08, 0.48),
            ("Contact", "be9a62", 0.75, 0.3),
        ]:
            self.m.material(name, col, metal, rough)
        self.m.material("Pebble mould grip", "ffffff", 0.055, 0.59, grip)
        if self.fly:
            self.m.material(
                "Yae Miko transfer", "ffffff", 0.12, 0.34, ART / "yae-front.jpg"
            )
            self.m.material("Violet LED", "edb6ff", 0.06, 0.24, glow=(0.16, 0.06, 0.20))
        if self.nin:
            nintendo.materials(self)
            file = "switch2-mark.png" if self.two else "switch-mark.png"
            self.m.material(
                "Nintendo Switch logo",
                "141619" if self.two else "acadac",
                0.09,
                0.41,
                ART / file,
                alpha=True,
            )
        if self.xbox:
            self.m.material("Graphite directional dish", "414347", 0.22, 0.38)
            self.m.material(
                "Xbox guide lens", "ffffff", 0.08, 0.32, ART / "xbox-guide.jpg"
            )
        for name, col in [
            ("Pad ink", "8d6372" if self.fly else "929598" if self.nin else "bcc0c4"),
            ("Black ink", "32333a"),
            ("Red ink", "e55755"),
            ("Yellow ink", "eed451"),
            ("Blue ink", "54b7e1"),
            ("Green ink", "a3cb54"),
        ]:
            self.m.material(name, col, 0.07, 0.36, ART / "legends.png", alpha=True)
        self.shoulders = ShoulderSet(v.key)
        self.body()

    def front(self, x, y):
        horn = np.exp(-(((abs(x) - 62) / 18.0) ** 2) - ((y + 29) / 23.0) ** 2)
        surface = (
            16.6
            + 2.3 * (1 - (x / 81.0) ** 2)
            + 0.041 * y
            - 0.00105 * (y - 7) ** 2
            - 3.2 * (x / 78.0) ** 2
            - (5.3 if self.xbox else 4.75) * horn
            + 1.55 * np.exp(-(((abs(x) - 55) / 10.8) ** 2) - ((y + 6) / 22) ** 2)
        )

        if self.two:
            edge = nintendo.faceplate_edge(x, y)
            fade = np.clip((39 - y) / 6, 0, 1)
            surface += fade * (
                0.54 * np.tanh(edge / 2) - 0.62 * np.exp(-((edge / 1.4) ** 2))
            )
        elif self.nin:
            surface -= 0.48 * np.exp(-((nintendo.handle_join(x, y) / 1.16) ** 2))
        return surface

    def rear(self, x, y):
        grip = np.exp(-(((abs(x) - 54) / 23.0) ** 2) - ((y + 16) / 46.0) ** 2)
        heel = np.exp(-(((abs(x) - 61.5) / 14.0) ** 2) - ((y + 35) / 14.5) ** 2)
        # The underside turns under the heel of the hand rather than ending
        # in the same constant-depth roll as the bridge between the grips.
        surface = -10.2 - 16.9 * grip - 2.25 * heel - 0.048 * np.maximum(y, 0)
        if self.two:
            surface += 1.45 * nintendo.key_well(x, y)
        elif self.nin:
            surface += 0.39 * np.exp(-((nintendo.handle_join(x, y, True) / 1.15) ** 2))
        return surface

    def body(self):
        # A signed-distance solid rolls the independently traced outline over into the palm grips.
        # Closely sample the cutouts along the top, while leaving broad primary surfaces lighter.
        xa = np.arange(-84, 84.1, 1.04)
        ya = np.r_[np.arange(-58, 21, 2.05), np.arange(21, 60, 0.66)]
        za = np.arange(-32, 25, 0.96)
        xx, yy = np.meshgrid(xa, ya, indexing="ij")
        dist = distance(points(xx, yy), self.outline.boundary)
        dist = np.where(contains_xy(self.outline, xx, yy), dist, -dist)
        a = (-dist + 8.2)[:, :, None]
        b = (
            np.maximum(
                za[None, None, :] - self.front(xx, yy)[:, :, None],
                self.rear(xx, yy)[:, :, None] - za[None, None, :],
            )
            + 8.2
        )
        field = (
            np.hypot(np.maximum(a, 0), np.maximum(b, 0))
            + np.minimum(np.maximum(a, b), 0)
            - 8.2
        )
        # Cut the two shoulder assemblies into the casting before extracting the skin.
        field = self.shoulders.blend_cradle(
            field, xx[:, :, None], yy[:, :, None], za[None, None, :]
        )
        pocket = self.shoulders.pocket(
            xx[:, :, None], yy[:, :, None], za[None, None, :]
        )
        # Smoothly roll the casting under the flange. A hard field intersection
        # leaves a ring of staircase-shaped highlights beside the moving key.
        rounding = np.clip(0.5 + 0.5 * (field + pocket) / 0.92, 0, 1)
        field = (
            (-pocket) * (1 - rounding)
            + field * rounding
            + 0.92 * rounding * (1 - rounding)
        )
        if self.xbox:
            # Cut the USB-C receiver before extracting the upper housing. Width,
            # depth and the rounded ends leave room for its independent metal sleeve.
            half_straight = np.maximum(np.abs(xx[:, :, None]) - 3.05, 0)
            socket = np.hypot(half_straight, za[None, None, :] + 1.0) - 2.12
            field = np.maximum(field, -np.maximum(socket, 40.5 - yy[:, :, None]))
        if self.two:
            socket = np.hypot(xx[:, :, None], za[None, None, :] - 1.8) - 1.95
            field = np.maximum(field, -np.maximum(socket, yy[:, :, None] + 15.5))
        v, faces, _, _ = marching_cubes(field, 0, allow_degenerate=False)
        gr = np.gradient(field, xa, ya, za)
        norm = np.array([map_coordinates(axis, v.T, order=1) for axis in gr]).T
        norm /= np.maximum(np.linalg.norm(norm, axis=1)[:, None], 1.0e-7)
        pos = np.column_stack(
            [
                np.interp(coords, np.arange(len(axis)), axis)
                for coords, axis in zip(v.T, (xa, ya, za))
            ]
        )
        if self.xbox:
            # The sharp socket cut must not pull the surrounding flat housing
            # normals into a faceted halo. Recover the uncut wall gradient
            # beyond the sleeve, where the upper roll has a vertical tangent.
            x, y, z = pos.T
            radius = np.hypot(np.maximum(np.abs(x) - 3.05, 0), z + 1)
            outer = (
                (y > 47.6) & (np.abs(x) < 8) & (np.abs(z + 1) < 4.5) & (radius > 2.2)
            )
            gradients = np.gradient(-dist, xa, ya)
            wall = np.column_stack(
                [map_coordinates(g, v[outer, :2].T, order=1) for g in gradients]
            )
            norm[outer, :2] = wall / np.linalg.norm(wall, axis=1, keepdims=True)
            norm[outer, 2] = 0
        # Split triangles on paint boundaries, otherwise larger shoulder facets leave sawteeth.
        rules = []
        if self.two:
            threshold = 41.3 - 0.22 * np.maximum(np.abs(pos[:, 0]) - 20, 0)
            threshold += np.clip((pos[:, 2] - 7) * 0.80, 0, 6.8)
            rules.append(
                ("Trigger", np.minimum(pos[:, 1] - threshold, pos[:, 2] + 11.8))
            )
        if self.fly:
            rules.append(("Yae Miko transfer", norm[:, 2] - 0.55))
        if self.nin:
            rules.extend(nintendo.surfaces(self, pos, norm))
        else:
            rules.extend(
                [
                    ("Pebble mould grip", -0.38 - norm[:, 2]),
                    ("Upper casting", norm[:, 2] - 0.38),
                ]
            )
        values = np.column_stack([pos, norm, *(values for _, values in rules)])
        skins = [skin for skin, _ in rules] + ["Lower casting"]
        group = self.m.groups["Sculpted housing and grip shells"]

        def paint(polygon, rule=0):
            while rule < len(rules):
                signed = polygon[:, 6 + rule]
                if signed.min() >= 0:
                    break
                if signed.max() <= 0:
                    rule += 1
                    continue
                inside, outside = [], []
                for i, a in enumerate(polygon):
                    j = (i + 1) % len(polygon)
                    (inside if signed[i] >= 0 else outside).append(a)
                    if (signed[i] >= 0) != (signed[j] >= 0):
                        cross = a + (polygon[j] - a) * signed[i] / (
                            signed[i] - signed[j]
                        )
                        cross[6 + rule] = 0
                        inside.append(cross)
                        outside.append(cross)
                paint(np.array(outside), rule + 1)
                polygon = np.array(inside)
                break
            skin = skins[rule]
            for i in range(2, len(polygon)):
                pts = polygon[[0, i - 1, i], :3]
                ns = polygon[[0, i - 1, i], 3:6]
                geometric = np.cross(pts[1] - pts[0], pts[2] - pts[0])
                face_length = np.linalg.norm(geometric)
                if face_length < 1e-8:
                    continue
                if np.dot(geometric, ns.mean(axis=0)) < 0:
                    pts, ns = pts[::-1], ns[::-1]
                    geometric = -geometric
                lengths = np.linalg.norm(ns, axis=1, keepdims=True)
                ns = np.where(
                    lengths > 1e-7,
                    ns / np.maximum(lengths, 1e-7),
                    geometric / face_length,
                )
                uv = None
                if skin == "Yae Miko transfer":
                    uv = [((x + 78) / 156, (53 - y) / 107) for x, y, _ in pts]
                elif skin == "Pebble mould grip":
                    uv = [((x + 83) / 166, (56 - y) / 112) for x, y, _ in pts]
                group[skin].triangle(pts, ns, uv)
                if self.nin and not self.two:
                    thickness = 0.25 + 1.40 * np.clip(
                        (abs(ns[:, 2:3]) - 0.18) / 0.66, 0, 1
                    )
                    group["Inner charcoal liner"].triangle(pts - ns * thickness, ns)

        for ids in faces:
            paint(values[ids])
        # Injection mould join around both horns and the shoulder bridge.
        a = list(self.outline.exterior.coords)[:-1]
        z = 1.4 if self.nin else 0.35
        seam = np.array([(x, y, z + 1.8 * (1 - abs(x) / 82)) for x, y in [*a, a[0]]])
        visible = (self.shoulders.pocket(*seam.T) > 1.05) & (seam[:, 1] < 36)
        segment = []
        for point, keep in zip(seam, visible):
            if keep:
                segment.append(point)
            elif segment:
                if len(segment) > 1:
                    hose(self.m, "Housing seam", "Seam", segment, 0.25, 6)
                segment = []
        if len(segment) > 1:
            hose(self.m, "Housing seam", "Seam", segment, 0.25, 6)

    def surface(self, label, mat, shape, d0, d1, back=False, rolled=False):
        def axes(x, y, d):
            if back:
                return x, y, self.rear(x, y) - d
            z = self.front(x, y)
            if rolled:
                # The pearl transfer and moulding continue over the softly rolled
                # nose. Their top edge previously hovered above the shoulder bridge.
                edge = min(self.outline.exterior.distance(Point(x, y)), 8.2)
                z -= 8.2 - math.sqrt(max(0, 8.2**2 - (8.2 - edge) ** 2))
            return x, y, z + d

        if back:
            # Mirror local U to keep the reverse face outward and the labels readable from behind.
            mirrored = scale(shape, xfact=-1, yfact=1, origin=(0, 0))
            panel(self.m, label, mat, mirrored, d0, d1, lambda x, y, d: axes(-x, y, d))
        else:
            panel(self.m, label, mat, shape, d0, d1, axes)

    def lens(self, node, art, x, y, z, w, h, atlas=None, axes=xy):
        pts = [
            axes(x - w / 2, y + h / 2, z),
            axes(x - w / 2, y - h / 2, z),
            axes(x + w / 2, y - h / 2, z),
            axes(x + w / 2, y + h / 2, z),
        ]
        if atlas is None:
            decal(self.m.groups[node][art], pts)
        else:
            i = GLYPHS.index(atlas)
            u = i % 8 / 8
            v = i // 8 / 4
            decal(
                self.m.groups[node][art],
                pts,
                [(u, v), (u, v + 0.25), (u + 0.125, v + 0.25), (u + 0.125, v)],
            )

    def stick(self, center):
        x, y = center
        z = self.front(x, y)
        n = "Offset analogue sticks"
        sizes = [
            (0, z - 0.2),
            (12.5, z - 0.2),
            (13, z + 0.55),
            (11.1, z + 2),
            (10, z + 2.1),
            (8, z + 0.65),
            (0, z + 0.65),
        ]
        lathe(self.m.groups[n]["Rim" if self.fly else "Upper casting"], x, y, sizes, 56)
        lathe(
            self.m.groups[n]["Glossy well"],
            x,
            y,
            [
                (0, z + 0.65),
                (10.3, z + 0.65),
                (10.4, z + 1.8),
                (8.4, z + 3.5),
                (6.0, z + 3.8),
                (0, z + 3.75),
            ],
            56,
        )
        lathe(
            self.m.groups[n]["Secondary plastic"],
            x,
            y,
            [(0, z + 2), (5.5, z + 2), (4.8, z + 7), (6.5, z + 8), (0, z + 8)],
            48,
        )
        r = 9.55 if self.fly else 8.9
        # A bearing ring and inner return keep the gimbal visually distinct
        # from the inclined upper housing at grazing angles.
        lathe(
            self.m.groups[n]["Rim" if self.fly else "Seam"],
            x,
            y,
            [
                (10.85, z + 1.84),
                (10.77, z + 2.14),
                (10.46, z + 2.25),
                (10.22, z + 2.09),
                (9.95, z + 1.99),
            ],
            64,
        )
        if self.xbox:
            # The Carbon Black cap has a shallow thumb bowl and a rounded
            # knurled crown. Follow its curved profile to seat each moulded rib.
            profile = [
                (0, 7),
                (6.9, 7),
                (8.05, 7.38),
                (8.63, 8.00),
                (8.87, 8.63),
                (8.84, 9.55),
                (8.54, 10.28),
                (8.02, 10.85),
                (7.48, 11.12),
                (6.88, 11.15),
                (6.28, 10.91),
                (5.75, 10.42),
                (5.12, 9.98),
                (4.1, 9.55),
                (2.80, 9.22),
                (1.3, 9.03),
                (0, 8.99),
            ]
            thumb_cap(self.m.groups[n]["Elastomer"], x, y, z, profile)
            for i in range(72):
                t = i * TAU / 72
                ridge = [
                    (
                        x + radius * math.cos(t + turn),
                        y + radius * math.sin(t + turn),
                        z + height,
                    )
                    for radius, height, turn in [
                        (8.84, 9.55, 0),
                        (8.54, 10.28, 0.013),
                        (8.02, 10.85, 0.028),
                        (7.48, 11.12, 0.041),
                    ]
                ]
                hose(self.m, n, "Elastomer", ridge, 0.09, 4)
            return
        # The Nintendo bowls have broad rounded rims. Flydigi's replaceable
        # cap has a taller lip and a deeper, narrower central dish.
        well = 9.38 if self.fly else 9.92 if self.two else 10.08
        profile = [
            (0, 7.1),
            (r - 1.85, 7.1),
            (r - 0.89, 7.42),
            (r - 0.23, 8.02),
            (r, 8.75),
            (r, 9.58),
            (r - 0.14, 10.09),
            (r - 0.51, 10.72),
            (r - 1.21, 11.12),
            (r - 1.92, 11.16),
            (r - 2.64, 10.92),
            (r - 3.46, 0.5 * (well + 10.92)),
            (r - 4.65, well + 0.18),
            (1.8, well + 0.04),
            (0, well),
        ]
        thumb_cap(self.m.groups[n]["Elastomer"], x, y, z, profile)
        ribs = 64 if self.two else 48 if self.nin else 58
        for i in range(ribs):
            path = []
            for j, (radius, height) in enumerate(profile[4:9]):
                angle = i * TAU / ribs + (0.013 if self.fly else 0.005) * j
                path.append(
                    (
                        x + radius * math.cos(angle),
                        y + radius * math.sin(angle),
                        z + height,
                    )
                )
            hose(self.m, n, "Elastomer", path, 0.085 if self.two else 0.115, 4)

    def round_key(
        self, node, x, y, r, legend=None, ink="Pad ink", h=2.2, style="ABS button"
    ):
        z = self.front(x, y)
        gx = self.front(x + 0.5, y) - self.front(x - 0.5, y)
        gy = self.front(x, y + 0.5) - self.front(x, y - 0.5)

        # Seat the key and its seal on the same tangent as the sloping faceplate.
        def seated(u, v, w):
            return u, v, w + gx * (u - x) + gy * (v - y)

        thumb_cap(
            self.m.groups[node]["Seam"],
            x,
            y,
            z,
            [
                (0, -0.25),
                (r + 0.72, -0.25),
                (r + 0.81, 0.13),
                (r + 0.65, 0.44),
                (r + 0.37, 0.66),
                (r + 0.15, 0.64),
                (r + 0.02, 0.46),
                (0, 0.45),
            ],
            slope=(gx, gy),
            segments=40,
        )
        thumb_cap(
            self.m.groups[node][style],
            x,
            y,
            z,
            [
                (0, 0.41),
                (r - 0.08, 0.41),
                (r, 0.64),
                (r, h - 0.25),
                (r - 0.07, h + 0.14),
                (r - 0.29, h + 0.46),
                (r - 0.62, h + 0.70),
                (r - 1, h + 0.82),
                (r * 0.45, h + 0.88),
                (0, h + 0.89),
            ],
            slope=(gx, gy),
            segments=48,
        )
        if legend:
            self.lens(
                node, ink, x, y, z + h + 0.948, r * 1.67, r * 1.67, legend, axes=seated
            )

    def xbox_dish(self, x, y, z):
        # One dished moulding. The central square and eight surrounding
        # facets share their boundary heights, including the four diagonal corners.
        group = self.m.groups["Directional control"]
        radius, arm = 12.0, 3.85
        lathe(
            group["Seam"],
            x,
            y,
            [
                (0, z - 0.15),
                (12.82, z - 0.15),
                (13.05, z + 0.72),
                (12.73, z + 1.16),
                (12.27, z + 1.24),
                (0, z + 1.24),
            ],
            72,
        )
        disk = Point(0, 0).buffer(radius, quad_segs=24)
        spans = [-radius - 1, -arm, arm, radius + 1]

        def level(a, b):
            return z + 1.97 + 0.245 * (max(abs(a) - arm, 0) + max(abs(b) - arm, 0))

        mesh = group["Graphite directional dish"]
        for left, right in zip(spans, spans[1:]):
            for low, high in zip(spans, spans[1:]):
                face = disk.intersection(rect(left, low, right, high))
                plate(
                    mesh, face, 0, 0, axes=lambda a, b, _: (x + a, y + b, level(a, b))
                )
        outline = list(disk.exterior.coords)
        # Shapely's buffered circle runs clockwise. Reverse to face outwards.
        if not disk.exterior.is_ccw:
            outline.reverse()
        for (ax, ay), (bx, by) in zip(outline, outline[1:]):
            top_a, top_b = level(ax, ay), level(bx, by)
            mesh.quad(
                (x + ax * 0.986, y + ay * 0.986, z + 1.22),
                (x + bx * 0.986, y + by * 0.986, z + 1.22),
                (x + bx * 1.008, y + by * 1.008, top_b - 0.24),
                (x + ax * 1.008, y + ay * 1.008, top_a - 0.24),
            )
            mesh.quad(
                (x + ax * 1.008, y + ay * 1.008, top_a - 0.24),
                (x + bx * 1.008, y + by * 1.008, top_b - 0.24),
                (x + bx, y + by, top_b),
                (x + ax, y + ay, top_a),
            )

    def keys(self):
        for stick in [self.v.stick_l, self.v.stick_r]:
            self.stick(stick)
        x, y = self.v.abxy
        s = 11.65 if self.nin else 10.4
        for (dx, dy), leg in zip(
            [(0, s), (s, 0), (0, -s), (-s, 0)], "XABY" if self.nin else "YBAX"
        ):
            ink = (
                {"A": "Green ink", "B": "Red ink", "X": "Blue ink", "Y": "Yellow ink"}[
                    leg
                ]
                if self.xbox
                else "Pad ink"
            )
            self.round_key(
                "Four action keys",
                x + dx,
                y + dy,
                5.5 if self.nin else 5.1,
                leg,
                ink,
                h=2.55,
            )
        x, y = self.v.dpad
        z = self.front(x, y)
        name = "Directional control"
        if self.xbox:
            self.xbox_dish(x, y, z)
        if self.fly:
            r = 13.3
            lathe(
                self.m.groups[name]["Seam"],
                x,
                y,
                [
                    (0, z),
                    (r, z),
                    (r + 0.4, z + 0.9),
                    (r - 0.46, z + 1.42),
                    (0, z + 1.42),
                ],
                40,
            )
            # Individual angled facets form Flydigi's pale segmented pad.
            for a in range(8):
                verts = []
                for t in np.linspace((a - 0.5) * TAU / 8, (a + 0.5) * TAU / 8, 5):
                    verts.append(
                        (
                            x + math.cos(t) * (r - 0.9),
                            y + math.sin(t) * (r - 0.9),
                            z + 2.9 + (a % 2) * 0.7,
                        )
                    )
                center = (x, y, z + 2.3)
                mesh = self.m.groups[name]["ABS button"]
                for p, q in zip(verts, verts[1:]):
                    mesh.triangle([center, p, q])
        arm = 3.35 if self.nin else 3.95
        length = 11.35 if self.nin else 12.6
        cross = union_all(
            [
                rounded(x - arm, y - length, x + arm, y + length, 0.56),
                rounded(x - length, y - arm, x + length, y + arm, 0.56),
            ]
        )
        if self.nin:
            self.surface(name, "Seam", cross.buffer(0.73), 0.0, 1.18)
        if not self.xbox:
            self.surface(name, "ABS button", cross, 1.12, 3.65 if self.nin else 3.85)
        if self.nin:
            mesh = self.m.groups[name]["Rim"]
            for j in range(4):
                triangle = rotate(
                    Polygon([(x - 1, y + 7.5), (x + 1, y + 7.5), (x, y + 9.1)]),
                    j * 90,
                    origin=(x, y),
                )
                self.surface(name, "Rim", triangle, 3.72, 3.72)
        if self.xbox:
            self.round_key("Guide and system keys", 0, 37, 5.9)
            graphic(
                self.m,
                "Guide and system keys",
                "Xbox guide lens",
                Point(0, 37).buffer(5.30, quad_segs=14),
                self.front(0, 37) + 3.14,
                (-5.5, 31.5, 5.5, 42.5),
            )
            for x, key in [(-11.1, "▣"), (11.1, "☰")]:
                self.round_key("Guide and system keys", x, 23.5, 3.51, key)
            self.surface(
                "Guide and system keys",
                "Secondary plastic",
                rounded(-4.4, 12.5, 4.4, 17.6, 2),
                0.55,
                2.2,
            )
            self.lens(
                "Guide and system keys",
                "Pad ink",
                0,
                15.05,
                self.front(0, 15.05) + 2.24,
                5.05,
                5.05,
                "⎙",
            )
        if self.nin:
            node = "System and capture keys"
            for a, key in [(-18, "−"), (18, "+")]:
                self.round_key(
                    node,
                    a,
                    30.6,
                    3.45,
                    key,
                    "Black ink" if self.two else "Pad ink",
                    1.6,
                )
            self.round_key(node, 8.9, 19.3, 3.45, "⌂", "Black ink", 1.5)
            for x, y, key in [(-9.1, 19.3, "○")] + (
                [(0, -11.4, "C")] if self.two else []
            ):
                self.surface(
                    node,
                    "Seam",
                    rounded(x - 3.35, y - 3.35, x + 3.35, y + 3.35, 0.87),
                    0,
                    1.05,
                )
                self.surface(
                    node,
                    "Secondary plastic",
                    rounded(x - 3.0, y - 3.0, x + 3.0, y + 3.0, 0.67),
                    1.0,
                    1.7,
                )
                self.lens(
                    node, "Black ink", x, y, self.front(x, y) + 1.78, 4.8, 4.8, key
                )
            axes = lambda x, y, d: (x, y, self.front(x, y) + d)
            self.lens(node, "Nintendo Switch logo", 0, 34.9, 0.2, 20.8, 15.7, axes=axes)
        if self.fly:
            self.fly_face()

    def fly_face(self):
        name = "Yae Miko rose, display and detachable faceplate"
        # The warm grey centre separates the two pink outer wings.
        self.m.material("Smoke rose pearl", "c7a4a7", 0.21, 0.4)
        center = spline(
            [
                (-45, -18),
                (-40, -10),
                (-31, 2),
                (-22, 12),
                (-12, 22),
                (12, 22),
                (22, 12),
                (31, 2),
                (40, -10),
                (45, -18),
                (31, -17.3),
                (0, -17.9),
                (-31, -17.3),
            ],
            5,
        )
        self.surface(name, "Smoke rose pearl", center, 0.12, 0.3)
        # Top plated insert carrying a cherry blossom, START and BACK.
        p = spline(
            [
                (-31, 49),
                (0, 50),
                (31, 49),
                (32, 45),
                (13, 22),
                (8, 18),
                (-8, 18),
                (-13, 22),
                (-31, 44),
            ],
            6,
        )
        self.surface(name, "Rim", p.buffer(0.5), 0.02, 0.5, rolled=True)
        self.surface(name, "Secondary plastic", p, 0.46, 0.89, rolled=True)
        for x, a, key in [(-20, 39, "BACK"), (20, -39, "START")]:
            shape = rotate(
                rounded(x - 2.1, 38.5, x + 2.1, 48.1, 1.95), a, origin=(x, 43.3)
            )
            self.surface(name, "ABS button", shape, 0.84, 2.65, rolled=True)
        for i in range(5):
            petal = rotate(
                scale(
                    Point(0, 42.1).buffer(1.37),
                    xfact=0.83,
                    yfact=1.50,
                    origin=(0, 42.1),
                ),
                i * 72,
                origin=(0, 39.8),
            )
            self.surface(name, "Rim", petal, 0.92, 0.95, rolled=True)
        for x, key in [(-5.8, "○"), (5.8, "⌂")]:
            self.surface(
                name,
                "ABS button",
                rounded(x - 4.5, -15.2, x + 4.5, -12, 1.45),
                0.15,
                1.45,
            )
            self.lens(
                name, "Pad ink", x, -13.6, self.front(x, -13.6) + 1.49, 3.1, 3.1, key
            )
        for x, sgn in [(-67, 1), (67, -1)]:
            out = LineString(
                [(x - 8, -24.7 + sgn * 2.5), (x + 8, -24.7 - sgn * 2.5)]
            ).buffer(0.69)
            self.surface(name, "Violet LED", out, 0.3, 0.42)

    def shoulder(self):
        self.shoulders.add_keys(self.m, GLYPHS)
        # USB-C receptacle and pairing switch worked into the upper edge.
        socket = "Upper edge controls and receptacle"
        yp = 50.8 if self.fly else 47.8
        if self.xbox:
            opening = rounded(-4.26, -0.51, 4.26, 2.51, 1.48)
            sleeve = opening.buffer(0.27)
            panel(self.m, socket, "Recess", sleeve, 40.75, 41.28, xz_top)
            panel(
                self.m,
                socket,
                "Steel",
                sleeve.difference(opening),
                41.10,
                yp + 0.50,
                xz_top,
            )
            flange = rounded(-5.43, -1.27, 5.43, 3.27, 2.17)
            panel(
                self.m,
                socket,
                "Lower casting",
                flange.difference(sleeve),
                yp - 0.27,
                yp + 0.46,
                xz_top,
            )
            tongue = rounded(-3.15, 0.64, 3.15, 1.36, 0.34)
            panel(self.m, socket, "Secondary plastic", tongue, 41.22, 46.49, xz_top)
            for pin in range(12):
                u = (pin - 5.5) * 0.48
                for v in [0.625, 1.368]:
                    contact = rect(u - 0.10, v - 0.012, u + 0.10, v + 0.012)
                    panel(self.m, socket, "Contact", contact, 43.6, 46.15, xz_top)
        else:
            for w, h, d0, d1, c in [
                (9.2, 4.4, yp - 0.9, yp + 0.55, "Rim"),
                (7.7, 3.12, yp + 0.56, yp + 0.6, "Recess"),
                (5.65, 0.72, yp + 0.61, yp + 0.84, "Steel"),
            ]:
                panel(
                    self.m,
                    socket,
                    c,
                    rounded(-w / 2, 1 - h / 2, w / 2, 1 + h / 2, min(h * 0.40, 1.5)),
                    d0,
                    d1,
                    xz_top,
                )
        panel(
            self.m,
            socket,
            "ABS button",
            rounded(7, -0.5, 11.5, 2.2, 0.95),
            yp - 0.3,
            yp + 0.7,
            xz_top,
        )
        if self.two:
            for i in range(4):
                panel(
                    self.m,
                    socket,
                    "Rim",
                    rounded(-20 + i * 2.3, 0.1, -19 + i * 2.3, 1.25, 0.25),
                    yp - 0.3,
                    yp + 0.67,
                    xz_top,
                )

    def underside(self):
        n = "Rear service and grip details"
        if self.xbox:
            battery = spline(
                [
                    (-30, 32),
                    (0, 33.8),
                    (30, 32),
                    (31, 27),
                    (25.7, 1.3),
                    (21, -0.4),
                    (-21, -0.4),
                    (-26, 1.3),
                    (-31, 27),
                ]
            )
            self.surface(n, "Seam", battery.buffer(0.43), 0.05, 0.56, True)
            self.surface(n, "Lower casting", battery, 0.54, 1.04, True)
            for i in range(3):
                self.surface(
                    n,
                    "Secondary plastic",
                    rounded(-4.1, 24.3 + i * 1.06, 4.1, 24.7 + i * 1.06, 0.16),
                    1.06,
                    1.26,
                    True,
                )
        if self.nin:
            nintendo.rear_mark(self)
            if self.two:
                nintendo.secondary_keys(self, spline)
                nintendo.jack(self)
            else:
                nintendo.beneath_shell(self)
                low = lambda u, v, d: (u, -d, v)
                for i in range(4):
                    x = -5.55 + 3.7 * i
                    panel(
                        self.m,
                        n,
                        "Secondary plastic",
                        rounded(x - 0.75, 0.8, x + 0.75, 2.55, 0.3),
                        21.76,
                        22.2,
                        low,
                    )
            return
        if self.fly:
            for s in (-1, 1):
                locs = [(s * 42, -8.0, 2.9, 5.3), (s * 17, -9.4, 4.6, 4.25)]
                for idx, (x, y, w, h) in enumerate(locs):
                    shape = rotate(
                        rounded(x - w, y - h, x + w, y + h, min(2.6, w - 0.2)),
                        s * (23 if idx == 0 else 3.5),
                        origin=(x, y),
                    )
                    self.surface(n, "Seam", shape.buffer(0.5), 0.05, 0.71, True)
                    self.surface(n, "Secondary plastic", shape, 0.7, 1.47, True)
            self.surface(n, "Seam", rounded(-20, -1.6, 20, 22, 0.85), 0.04, 0.4, True)
            self.surface(
                n,
                "Lower casting",
                rounded(-19.7, -1.35, 19.7, 21.65, 0.67),
                0.38,
                0.66,
                True,
            )
            self.surface(n, "Recess", Point(0, -9).buffer(2), 0.1, 0.48, True)
        for x, y in [(-48, 29), (48, 29), (-60, -36), (60, -36)]:
            axes = lambda u, v, d: (-u, v, self.rear(-u, v) - d)
            screw(self.m, n, -x, y, 0.33, 1.42, axes, "Rim")
        # At the lower bridge the jack faces toward the two grips. First-gen Nintendo has no jack.
        if self.xbox:
            low = lambda u, v, d: (u, -d, v)
            y = 21.3
            for radius, d, mat in [(2.9, y + 0.08, "Rim"), (2.04, y + 0.22, "Recess")]:
                panel(
                    self.m,
                    n,
                    mat,
                    Point(0, 1.8).buffer(radius, quad_segs=8),
                    y - 0.4,
                    d,
                    low,
                )
            panel(
                self.m,
                n,
                "Recess",
                rounded(7, -0.6, 16, 3.8, 0.86),
                y - 0.2,
                y + 0.27,
                low,
            )

    def save(self):
        self.keys()
        self.shoulder()
        self.underside()
        credit = (
            "Hardware and branding by Microsoft."
            if self.xbox
            else "Hardware and branding by Nintendo."
            if self.nin
            else "Hardware by Flydigi. Yae Miko and Genshin Impact artwork © HoYoverse. Applied print excerpt from the collection product photograph."
        )
        self.m.write(
            OUT / ("controller-" + self.v.key + ".glb"),
            title=self.v.title,
            credit="SEKAI / 00 fan-made exhibit geometry. " + credit,
            metres_per_unit=0.001,
        )


if __name__ == "__main__":
    for variant in VARIANTS:
        Controller(variant).save()
