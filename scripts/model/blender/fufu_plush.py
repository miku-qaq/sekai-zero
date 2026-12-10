"""Tailor the classic jumbo Fuwapuchi in Blender from its embroidered gallery mesh.

The starting embroidery and mesh are available in Git commit 4ee9c26.
Run in Blender background with -- ORIGINAL.glb EDITABLE.blend WEB.glb.
Pattern coordinates are (horizontal, height, forward), in the original doll's scale.
"""

import math
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

PI = math.pi
sin, cos, exp = math.sin, math.cos, math.exp
source, native, web = map(
    lambda p: Path(p).resolve(), sys.argv[sys.argv.index("--") + 1 :]
)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
root = next(o for o in bpy.data.objects if o.type == "EMPTY")
mats = bpy.data.materials
groups = {}
for label in (
    "01  •  Embroidered head",
    "02  •  Minky twin tails",
    "03  •  Tailored uniform",
    "04  •  Seated limbs",
):
    group = bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(group)
    groups[label[:2]] = group


def move(obj, group):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    groups[group].objects.link(obj)


def xyz(point):
    x, h, d = point
    return (x, -d, h)


def remove(*names):
    for name in names:
        bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)


def pattern(name, mat, rows, group, *, wrap=False, seal=False, subdivision=1):
    """Share the control-cage vertices at the selvage; give the UV its own seam."""
    count, width = len(rows), len(rows[0])
    verts = [xyz(p) for row in rows for p in row]
    faces, tex = [], []
    intervals = width if wrap else width - 1
    for r in range(count - 1):
        for j in range(intervals):
            k = (j + 1) % width
            faces.append(
                (r * width + j, r * width + k, (r + 1) * width + k, (r + 1) * width + j)
            )
            tex.append(
                (
                    (j / intervals, r / (count - 1)),
                    ((j + 1) / intervals, r / (count - 1)),
                    ((j + 1) / intervals, (r + 1) / (count - 1)),
                    (j / intervals, (r + 1) / (count - 1)),
                )
            )
    if seal:
        for r, order in ((0, range(width - 1, -1, -1)), (count - 1, range(width))):
            faces.append(tuple(r * width + j for j in order))
            tex.append(
                tuple(
                    (
                        0.5 + 0.46 * cos(j * 2 * PI / width),
                        0.5 + 0.46 * sin(j * 2 * PI / width),
                    )
                    for j in order
                )
            )
    mesh = bpy.data.meshes.new(name + "  |  cutting pattern")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mats[mat])
    for index, label in enumerate(("UVMap", "UVMap.001")):
        uv = mesh.uv_layers.new(name=label)
        for poly, corners in zip(mesh.polygons, tex):
            for loop, (u, v) in zip(poly.loop_indices, corners):
                uv.data[loop].uv = (u * (2 if index else 1), v * (3 if index else 1))
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for p in mesh.polygons:
        p.use_smooth = True
    color = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    color.data.foreach_set("color", np.ones(len(color.data) * 4, dtype=np.float32))
    obj = bpy.data.objects.new(name, mesh)
    groups[group].objects.link(obj)
    obj.parent = root
    if subdivision:
        mod = obj.modifiers.new("Soft sewn edges", "SUBSURF")
        mod.levels = mod.render_levels = subdivision
    triangulate = obj.modifiers.new("N-gon end cap triangulation", "TRIANGULATE")
    triangulate.min_vertices = 5
    return obj


def ribbon(name, mat, centers, group, radius, *, sides=6, subdivision=1):
    rows = []
    centers = np.array(centers)
    for i, p in enumerate(centers):
        t = centers[min(i + 1, len(centers) - 1)] - centers[max(0, i - 1)]
        t /= np.linalg.norm(t)
        ref = (
            np.array((0.0, 0.0, 1.0)) if abs(t[2]) < 0.89 else np.array((1.0, 0.0, 0.0))
        )
        u = np.cross(t, ref)
        u /= np.linalg.norm(u)
        v = np.cross(t, u)
        rows.append(
            [
                p + radius * (u * cos(j * 2 * PI / sides) + v * sin(j * 2 * PI / sides))
                for j in range(sides)
            ]
        )
    return pattern(
        name, mat, rows, group, wrap=True, seal=True, subdivision=subdivision
    )


remove(
    "Twin-tail sewn panels",
    "Twin-tail turned joining edge",
    "Pleated skirt",
    "Skirt hem",
    "Collar",
    "Turquoise necktie",
    "Hair ties",
    "Magenta tie trim",
    "Waistcoat tails",
    "Waistcoat hem",
)
for obj in list(root.children):
    if obj.name in {
        "Portrait_face",
        "Cut felt crown and fringe",
        "Fringe turned under",
        "Loose crown tuft",
        "Hair ties",
        "Magenta tie trim",
        "Headphones",
        "Ear cup pads",
    }:
        move(obj, "01")
    elif obj.name in {
        "Tailored sitting legs",
        "Inside leg seam",
        "Padded soles",
        "Sleeves",
        "Arm warmers",
        "Mitten fingertips",
        "Sleeve mark",
    }:
        move(obj, "04")
    else:
        move(obj, "03")

# The lower extent of the stuffing stays above the shoes. The two ends settle
# to slightly different sides of their seam as they do on a shelf.
stations = np.array(
    [
        # distance down pattern, x, height, depth, width across, thickness
        (0, 0.482, 1.580, -0.224, 0.043, 0.056),
        (0.06, 0.512, 1.505, -0.260, 0.076, 0.102),
        (0.16, 0.538, 1.385, -0.383, 0.112, 0.158),
        (0.30, 0.553, 1.206, -0.515, 0.137, 0.218),
        (0.44, 0.580, 1.024, -0.646, 0.149, 0.313),
        (0.55, 0.606, 0.859, -0.738, 0.156, 0.394),
        (0.66, 0.644, 0.690, -0.836, 0.169, 0.466),
        (0.76, 0.706, 0.544, -0.913, 0.183, 0.498),
        (0.83, 0.761, 0.437, -0.960, 0.192, 0.502),
        (0.89, 0.819, 0.319, -1.00, 0.181, 0.480),
        (0.94, 0.873, 0.219, -1.032, 0.164, 0.404),
        (0.975, 0.925, 0.145, -1.060, 0.121, 0.281),
        (0.993, 0.969, 0.109, -1.075, 0.071, 0.146),
        (1, 1.005, 0.103, -1.084, 0.015, 0.026),
    ]
)
# These short darts pull on the nap at an oblique angle. Each affects only one
# face of the bag, so the back and profile have their own silhouettes.
darts = [
    (0.28, 0.7, 0.043, 0.034, 2.6),
    (0.43, 2.0, 0.031, 0.047, -2.0),
    (0.55, 0.93, 0.048, 0.038, 2.5),
    (0.65, -0.52, 0.047, 0.050, -1.5),
    (0.72, 1.3, 0.056, 0.033, 2.7),
    (0.79, 2.0, 0.039, 0.036, -3.2),
    (0.86, 0.62, 0.042, 0.041, -3.1),
    (0.895, 2.4, 0.039, 0.044, 3.2),
    (0.91, -1.1, 0.034, 0.040, -2.1),
]


def tail_point(t, a, side):
    x, h, d, w, b = [np.interp(t, stations[:, 0], stations[:, i]) for i in range(1, 6)]
    asym = sin(t * PI) * side
    x += 0.014 * asym
    h += 0.017 * asym
    d += 0.019 * asym
    # Cross sections are perpendicular to the pattern's curved spine.
    tilt = 0.085 + 0.50 * t**2 + 0.43 * t**7
    pinch = 0
    for y, az, depth, spread, slant in darts:
        delta = math.atan2(sin(a - az - 0.16 * side), cos(a - az - 0.16 * side))
        u = t - y - 0.030 * slant * delta - 0.009 * side
        strength = exp(-((delta / 0.98) ** 2))
        pinch += strength * (
            exp(-((u / spread) ** 2)) * depth
            - 0.36 * depth * exp(-(((u + spread * 1.25) / (spread * 0.72)) ** 2))
        )
    wr = (1 - 0.038 * sin(3 * a + t * 6 + side) * sin(t * PI)) * (
        1 - 0.055 * cos(5 * a - t * 8) * t
    )
    xx = max(0.005, w * wr - pinch) * cos(a)
    dd = max(0.006, b * wr - pinch) * sin(a)
    return np.array((side * (x + cos(tilt) * xx), h + sin(tilt) * xx, d + dd))


for side, letter in ((-1, "L"), (1, "R")):
    ts = np.unique(np.r_[np.linspace(0, 1, 32), stations[:, 0]])
    angles = np.linspace(-PI, PI, 29)[:-1]
    pattern(
        letter + "  •  Stuffed twin tail",
        "hair",
        [[tail_point(t, a, side) for a in angles] for t in ts],
        "02",
        wrap=True,
        seal=True,
    )
    for edge, a in (("outer", -0.23), ("inner", 2.90)):
        pts = [tail_point(t, a + 0.11 * sin(t * PI * 2 + side), side) for t in ts[1:-1]]
        ribbon(letter + "  •  " + edge + " panel welt", "hairseam", pts, "02", 0.0038)
    # The black/magenta hair ribbon is hollow, turned over at both ends
    # around the gathered tip of the ponytail. The stripe is in the fabric.
    axis = np.array((side * 0.82, 0.44, -0.36))
    axis /= np.linalg.norm(axis)
    u = np.array((0.0, -axis[2], axis[1]))
    u /= np.linalg.norm(u)
    v = np.cross(axis, u)
    center = np.array((side * 0.510, 1.553, -0.222))
    edges = [
        (-0.065, 1),
        (-0.056, 1.045),
        (-0.043, 1.05),
        (-0.026, 1.05),
        (0.018, 1.05),
        (0.047, 1.05),
        (0.060, 1.025),
        (0.066, 0.96),
        (0.064, 0.86),
        (0.051, 0.825),
        (-0.048, 0.825),
        (-0.060, 0.855),
        (-0.065, 0.94),
        (-0.065, 1),
    ]
    hoops = []
    for off, r in edges:
        row = []
        for i in range(32):
            a = i * 2 * PI / 32
            wedge = lambda v: math.copysign(abs(v) ** 0.78, v)
            row.append(
                center
                + axis * off
                + u * 0.132 * r * wedge(cos(a))
                + v * 0.144 * r * wedge(sin(a))
            )
        hoops.append(row)
    loop = pattern(letter + "  •  Striped hair ribbon", "black", hoops, "02", wrap=True)
    loop.data.materials.append(mats["pink"])
    for poly in loop.data.polygons:
        if min(v // 32 for v in poly.vertices) == 3:
            poly.material_index = 1
    # The ear disk itself is pink; the charcoal gathered edge is what shows
    # from the front. The entire ear sits below and forward of the hair bow.
    rings = []
    for i in range(52):
        a = i * 2 * PI / 52
        ring = []
        for j in range(12):
            b = j * 2 * PI / 12
            relief = 0.007 * sin(15 * a + 0.65 * sin(b)) + 0.003 * sin(23 * a + 0.27)
            ring.append(
                (
                    side * (0.541 + (0.050 + relief * 0.71) * sin(b)),
                    1.255 + (0.117 + (0.042 + relief * 0.71) * cos(b)) * cos(a),
                    -0.108 + (0.093 + (0.042 + relief * 0.71) * cos(b)) * sin(a),
                )
            )
        rings.append(ring)
    rings.append(rings[0])
    pattern(
        letter + "  •  Gathered velvet ear cushion",
        "black",
        rings,
        "01",
        wrap=True,
        subdivision=0,
    )
for name in ("Headphones", "Ear cup pads"):
    for v in bpy.data.objects[name].data.vertices:
        side = 1 if v.co.x > 0 else -1
        v.co.y += 0.095
        if name == "Ear cup pads":
            # Restrict the applique to the outward side of the padded ring.
            v.co.x = side * (0.599 + (abs(v.co.x) - 0.545) * 0.21)
            v.co.z = 1.257 + (v.co.z - 1.273) * 0.91
            v.co.y = 0.105 + (v.co.y - 0.105) * 1.03

# Lower the felt around the outside of the cheek into an independent hanging
# point. Preserve the original fringe topology, with the turned underside
# following the identical deformation.
for name in ("Cut felt crown and fringe", "Fringe turned under"):
    for v in bpy.data.objects[name].data.vertices:
        x, d, h = v.co.x, -v.co.y, v.co.z
        a = math.atan2(abs(x), d)
        emphasis = exp(-(((a - 1.11) / 0.36) ** 2))
        lower = np.clip((1.35 - h) / 0.45, 0, 1)
        free = lower**1.5 * emphasis
        if d > 0:
            side = 1 if x >= 0 else -1
            v.co.x += side * (0.215 * free + 0.009 * emphasis)
            v.co.z -= 0.166 * free
            v.co.y += 0.091 * free
        elif d < 0 and h < 1.27:
            follow = np.clip((1.27 - h) / 0.29, 0, 1) ** 1.8 * np.clip(-d / 0.15, 0, 1)
            new_h = h - 0.151 * follow
            old_q = np.clip((h - 1.24) / 0.456, -0.998, 0.998)
            new_q = np.clip((new_h - 1.24) / 0.456, -0.998, 0.998)
            ratio = math.sqrt(
                (1 - abs(new_q) ** (2 / 0.91)) / (1 - abs(old_q) ** (2 / 0.91))
            )
            v.co.x *= ratio + 0.018 * follow
            v.co.y *= ratio**0.77 + 0.023 * follow
            v.co.z = new_h
        v.co.z += 0.038 * max(0.0, (h - 1.30) / 0.53) ** 1.5
# Pull in the mouth at its UVs only; keep the blush, eye embroidery, and nap.
face = bpy.data.objects["Portrait_face"]
uv = face.data.uv_layers[0]
for loop in face.data.loops:
    x, ny, h = face.data.vertices[loop.vertex_index].co
    if ny < -0.20 and abs(x) < 0.27:
        center = exp(-(((h - 1.080) / 0.081) ** 4))
        u = uv.data[loop.index].uv.x
        uv.data[loop.index].uv.x += (u - 0.5) * 0.24 * center * exp(-((x / 0.19) ** 4))

# Underside of the seated stuffing is caught inside the skirt lining.
for v in bpy.data.objects["Seated body"].data.vertices:
    if v.co.z < 0.37:
        v.co.z = 0.37 + (v.co.z - 0.37) * 0.45
# Extend the boot toe and soften the stuffing in each palm; the teal facing
# at each wrist is a separate sewn cuff matching the smaller upper band.
for name in ("Tailored sitting legs", "Padded soles", "Inside leg seam"):
    for v in bpy.data.objects[name].data.vertices:
        forward = -v.co.y
        v.co.y -= 0.110 * np.clip((forward + 0.08) / 0.42, 0, 1) ** 1.1
for v in bpy.data.objects["Mitten fingertips"].data.vertices:
    s = 1 if v.co.x > 0 else -1
    v.co.x = s * (0.584 + (abs(v.co.x) - 0.577) * 1.10)
    v.co.z = 0.340 + (v.co.z - 0.374) * 1.09
    v.co.y = -0.222 + (v.co.y + 0.213) * 1.08
for side, letter in ((-1, "L"), (1, "R")):
    rows = []
    for x, h, d, w in (
        (0.517, 0.465, 0.168, 0.096),
        (0.535, 0.442, 0.178, 0.101),
        (0.549, 0.415, 0.190, 0.102),
        (0.563, 0.384, 0.201, 0.099),
        (0.577, 0.356, 0.211, 0.086),
        (0.579, 0.351, 0.212, 0.078),
    ):
        row = []
        for a in np.arange(20) * 2 * PI / 20:
            row.append(
                (
                    side * (x + w * 0.91 * cos(a)),
                    h + w * 0.48 * cos(a),
                    d + w * 0.96 * sin(a),
                )
            )
        rows.append(row)
    cuff = pattern(letter + "  •  Bound gauntlet cuff", "black", rows, "04", wrap=True)
    cuff.data.materials.append(mats["hair"])
    for poly in cuff.data.polygons:
        if min(v // 20 for v in poly.vertices) >= 2:
            poly.material_index = 1

# Multi-piece fan pleats follow the hip, spreading over the lap and sitting
# lower at centre front. The border occupies the same cage and can't float.
rows = []
for u in (0.0, 0.035, 0.18, 0.44, 0.72, 0.84, 0.91, 0.935, 0.98, 1.0):
    row = []
    for j in range(100):
        a = 2 * PI * j / 100
        wave = 0.67 * cos(10 * a + 0.42) + 0.33 * sin(20 * a + 0.76)
        r = 0.291 + 0.146 * u + 0.038 * wave * u**0.78
        front = max(0.0, cos(a))
        row.append(
            (
                r * sin(a),
                0.449
                - u * (0.257 + 0.030 * front)
                + u * (0.006 * sin(3 * a) + 0.017 * wave),
                -0.054 + (r * (0.795 + 0.18 * front * u)) * cos(a),
            )
        )
    rows.append(row)
skirt = pattern("Seated fan pleats and bound hem", "black", rows, "03", wrap=True)
skirt.data.materials.append(mats["hair"])
for p in skirt.data.polygons:
    if min(v // 100 for v in p.vertices) >= 6:
        p.material_index = 1

# A folded collar and a padded tie are sewn panels, with a thicker rolled
# upper edge, a crease at the knot, and a forward drape across the lap.
for side, letter in ((-1, "L"), (1, "R")):
    collar = []
    sections = (
        (0.030, 0.864, 0.832, 0.250, 0.283),
        (0.064, 0.870, 0.815, 0.242, 0.297),
        (0.114, 0.871, 0.774, 0.224, 0.296),
        (0.148, 0.858, 0.748, 0.215, 0.284),
        (0.169, 0.851, 0.756, 0.205, 0.275),
        (0.201, 0.834, 0.794, 0.192, 0.246),
        (0.211, 0.823, 0.809, 0.193, 0.220),
    )
    for x, hi, lo, back, front in sections:
        collar.append(
            [
                (
                    side * x,
                    (hi + lo) / 2 + (hi - lo) * cos(a) / 2,
                    (front + back) / 2 + (back - front) * cos(a) / 2 + 0.011 * sin(a),
                )
                for a in np.arange(12) * 2 * PI / 12
            ]
        )
    pattern(
        letter + "  •  Turned pointed shirt collar",
        "grey",
        collar,
        "03",
        wrap=True,
        seal=True,
    )
    for i, x in enumerate((0.075, 0.104, 0.135, 0.163, 0.186)):
        X = np.array(sections)
        h = np.interp(x, X[:, 0], X[:, 2]) + 0.011
        d = np.interp(x, X[:, 0], X[:, 4]) + 0.003
        ribbon(
            letter + "  •  Collar tack " + str(i + 1),
            "hair",
            [
                (side * (x - 0.006), h + 0.003, d),
                (side * x, h, d + 0.001),
                (side * (x + 0.006), h + 0.001, d - 0.002),
            ],
            "03",
            0.0048,
            subdivision=0,
        )
tie_stations = [
    (0.799, 0.287, 0.038, 0.007),
    (0.782, 0.278, 0.043, 0.008),
    (0.738, 0.264, 0.059, 0.008),
    (0.657, 0.264, 0.082, 0.009),
    (0.538, 0.274, 0.122, 0.009),
    (0.462, 0.289, 0.146, 0.010),
    (0.446, 0.302, 0.146, 0.009),
    (0.387, 0.331, 0.083, 0.008),
    (0.326, 0.347, 0.008, 0.004),
]


def tie_panel(name, ss):
    rows = []
    for h, d, w, b in ss:
        row = []
        for j in range(20):
            a = j * 2 * PI / 20
            x = w * cos(a)
            depth = d + b * sin(a) + 0.013 * (1 - cos(a) ** 2) + 0.004 * cos(2 * a)
            row.append((x + 0.006 * (0.80 - h), h, depth))
        rows.append(row)
    return pattern(name, "hair", rows, "03", wrap=True, seal=True)


tie_panel("Necktie  •  hanging blade", tie_stations)
tie_panel(
    "Necktie  •  folded Windsor knot",
    [
        (0.864, 0.255, 0.040, 0.008),
        (0.851, 0.265, 0.063, 0.014),
        (0.838, 0.273, 0.070, 0.018),
        (0.811, 0.277, 0.066, 0.017),
        (0.777, 0.278, 0.045, 0.014),
        (0.766, 0.277, 0.040, 0.010),
    ],
)


# The back is a tailored piece, with paired points under the hips and a
# peaked centre opening. Each stitch sits on the same parametric pattern.
def vest_point(a, t, offset=0):
    front = cos(a)
    side_angle = math.acos(min(1.0, abs(front)))
    bottom = np.interp(
        side_angle, [0, 0.42, 0.59, 1.05, 1.57], [0.422, 0.329, 0.314, 0.371, 0.410]
    )
    top = 0.838 - 0.086 * abs(sin(a)) ** 2
    h = top + (bottom - top) * t
    orig_h = (h - 0.37) / 0.45 + 0.37 if h < 0.37 else h
    q = (
        (0.449 - math.sqrt(max(0.01, 0.449**2 - 4 * 0.086 * (orig_h - 0.564))))
        / (2 * 0.086)
        if orig_h < 0.564
        else (orig_h - 0.564) / 0.449
    )
    cross = math.sqrt(max(0.0, 1 - q * q))
    puff = sin(PI * t) * 0.018
    rx = 0.362 * cross * (1 - 0.09 * max(0.0, -q)) + 0.007 + 0.060 * t**3 + puff
    rz = (
        0.318 * cross * (1 + 0.055 * max(0.0, -front) * max(0.0, -q))
        + 0.007
        + 0.062 * t**3
        + puff
    )
    # Front panels turn out over the tie and skirt, the side seam stays flat.
    return np.array(((rx + offset) * sin(a), h, -0.061 + (rz + offset) * cos(a)))


vest = pattern(
    "Waistcoat  •  front and back turned hem",
    "grey",
    [
        [vest_point(2 * PI * j / 80, t) for j in range(80)]
        for t in (0, 0.034, 0.21, 0.46, 0.70, 0.86, 0.95, 0.984, 1)
    ],
    "03",
    wrap=True,
)

# Fit every vertex across the tie to the actual front shirt panel. Its
# thickness continues over the stomach instead of intersecting the garment.
blade = bpy.data.objects["Necktie  •  hanging blade"]
for vert in blade.data.vertices:
    x, ny, h = vert.co
    a = 2 * PI * (vert.index % 20) / 20
    hit, co, n, _ = vest.ray_cast(Vector((x + 0.00001, -0.85, h)), Vector((0, 1, 0)))
    if hit and co.y < 0:
        clearance = 0.015 + 0.006 * sin(a) + max(0.0, 0.49 - h) * 0.10
        vert.co.y = co.y - clearance
    elif h < 0.40:
        vert.co.y = -0.327 - 0.18 * (0.40 - h) - 0.006 * sin(a)


def stitch_line(name, spans, group):
    # Every disconnected piece is a stitch. A single mesh keeps a long line
    # of topstitching in one draw call on the phone.
    pieces = []
    for pts in spans:
        pieces.append(
            ribbon("Running stitch", "hair", pts, group, 0.0053, subdivision=0)
        )
    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = name
    pieces[0].data.name = name
    bpy.ops.object.select_all(action="DESELECT")


stitches = []
for a in np.arange(0, 2 * PI, 2 * PI / 66):
    stitches.append([vest_point(a + off, 0.927, 0.0026) for off in (-0.022, 0, 0.022)])
stitch_line("Waistcoat  •  turquoise running stitch", stitches, "03")
for side, letter in ((-1, "L"), (1, "R")):
    # Small folded collar tabs beneath the nape, visible from the back.
    pts = [
        (side * 0.062, 0.847, -0.251, 0.032),
        (side * 0.080, 0.832, -0.269, 0.043),
        (side * 0.113, 0.810, -0.288, 0.043),
        (side * 0.142, 0.789, -0.303, 0.019),
        (side * 0.147, 0.789, -0.301, 0.004),
    ]
    rows = [
        [
            (x + w * cos(a), h + w * 0.35 * cos(a), d - 0.009 * sin(a))
            for a in np.arange(12) * 2 * PI / 12
        ]
        for x, h, d, w in pts
    ]
    pattern(
        letter + "  •  Folded collar at nape", "hair", rows, "03", wrap=True, seal=True
    )

# An inconspicuous seam divides the back of the cap into its sewn cloth
# panels. Cast to the actual shaped cap to avoid a dangling line in profile.
cap = bpy.data.objects["Cut felt crown and fringe"]
for idx, meridian in enumerate((0.0, -0.91, 0.91)):
    pts = []
    heights = np.linspace(0.86, 1.84, 30) if idx == 0 else np.linspace(1.31, 1.83, 22)
    for h in heights:
        a = meridian * (1.30 - 0.39 * (h - 1.30))
        outward = Vector((sin(a), cos(a), 0))
        start = Vector((0.0007, 0, h)) + outward * 1.2
        found, co, n, _ = cap.ray_cast(start, -outward)
        if found and Vector((co.x, co.y, 0)).dot(outward) > 0.035:
            co += n * 0.0007
            pts.append((co.x, co.z, -co.y))
    if len(pts) > 3:
        ribbon(
            ("Crown centre seam", "L  •  Temple dart", "R  •  Temple dart")[idx],
            "hairseam",
            pts,
            "01",
            0.0025,
        )

# Repack the embedded textiles into power-of-two mip chains. A fresh Blender
# image is loaded after saving so its packed file and viewport match the web.
with tempfile.TemporaryDirectory() as staging:
    for old in list(bpy.data.images):
        if old.name == "Directional minky pile" or not old.packed_file:
            continue
        name = old.name
        original = Path(staging) / (name + "-input.jpg")
        original.write_bytes(old.packed_file.data)
        textile = bpy.data.images.load(str(original), check_existing=False)
        size = (2048, 1024) if name == "face" else (256, 256)
        textile.scale(*size)
        if name in ("hair", "hairseam"):
            rgb = (0.46, 0.98, 1.02) if name == "hair" else (0.50, 0.98, 1.03)
            rgba = np.empty(len(textile.pixels), np.float32)
            textile.pixels.foreach_get(rgba)
            rgba.reshape(-1, 4)[:, :3] *= np.array(rgb, dtype=np.float32)
            textile.pixels.foreach_set(np.clip(rgba, 0, 1))
        target = Path(staging) / (name + ".jpg")
        textile.filepath_raw = str(target)
        textile.file_format = "JPEG"
        textile.save()
        bpy.data.images.remove(textile)
        packed = bpy.data.images.load(str(target), check_existing=False)
        packed.pack()
        old.user_remap(packed)
        bpy.data.images.remove(old)
        packed.name = name
        packed.filepath_raw = "//textiles/" + name + ".jpg"

palette = {
    "hair": (0.09, 0.58, 0.68, 1),
    "hairseam": (0.07, 0.46, 0.53, 1),
    "black": (0.05, 0.055, 0.065, 1),
    "pink": (0.86, 0.17, 0.40, 1),
    "grey": (0.43, 0.44, 0.47, 1),
    "Skin embroidery": (0.96, 0.72, 0.62, 1),
    "skin": (0.96, 0.72, 0.62, 1),
}
for key, value in palette.items():
    mats[key].diffuse_color = value
bpy.context.scene.world = bpy.data.worlds.new("Daylight")
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = "MATERIAL"
            space.shading.studiolight_rotate_z = 0.42
            space.region_3d.view_rotation = Vector((0.24, -2.5, 0.26)).to_track_quat(
                "Z", "Y"
            )
            space.region_3d.view_location = (0, 0, 0.329)
            space.region_3d.view_distance = 1.33
            space.region_3d.view_perspective = "ORTHO"
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = face
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(native), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(web),
    export_apply=True,
    export_tangents=True,
    export_vertex_color="NONE",
    export_materials="EXPORT",
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from bake_collectible_occlusion import bake

bake(web)
