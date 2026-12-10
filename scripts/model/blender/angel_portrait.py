"""Finish the static POP UP PARADE figure in Blender, then export the gallery copy.

Build the base with build_figures.py 7, then run in Blender's background mode:
    blender -b --factory-startup --python-exit-code 1 -P scripts/model/blender/angel_portrait.py -- work/model-bases/figure-007.glb artwork/blender/kangel.blend public/models/collectibles/figure-007.glb
"""

from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Vector

base, native, output = [
    Path(arg).resolve() for arg in sys.argv[sys.argv.index("--") + 1 :]
]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(base))
scene = bpy.context.scene
figure = next(o for o in scene.objects if o.type == "EMPTY")
scene.unit_settings.system = "METRIC"
scene.unit_settings.length_unit = "MILLIMETERS"
scene.name = "Mirena · OMGkawaiiAngel"
collections = []
for label in (
    "01 · Pearl bob and enamel barrettes",
    "02 · Portrait and eye paint",
    "03 · Spiral ribbons",
    "04 · Hands, nails and wrists",
    "05 · Sailor jacket and champagne bow",
    "06 · Pleats, heart transfers and shoes",
    "07 · Glitter acrylic disc",
    "08 · Portrait studio",
):
    group = bpy.data.collections.new(label)
    scene.collection.children.link(group)
    collections.append(group)


def section(name):
    name = name.lower()
    if "spun candy" in name or "opal ribbon" in name:
        return 2
    if any(
        word in name
        for word in ("crown", "wisps", "fringe", "barrette", "locks", "curls", "glints")
    ):
        return 0
    if any(
        word in name
        for word in ("portrait", "ear ", "neck", "eyelid", "eyes", "lash", "lip edge")
    ):
        return 1
    if any(
        word in name for word in ("palm", "thumb", "wrist", "nail", "finger", "knuckle")
    ):
        return 3
    if "plinth" in name:
        return 6
    if any(
        word in name
        for word in (
            "leg sculpture",
            "platform",
            "strap",
            "janes",
            "ankle",
            "shoe",
            "heart enamel",
            "heart decal",
            "heart catchlight",
            "hem facing",
            "pleats",
        )
    ):
        return 5
    return 4


def smooth_shell(obj):
    # Rejoin the triangulated pattern into quads before fairing. Keep UV seams,
    # fabric borders, split cuffs and the thin edges of the satin intact.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.join_triangles(
        bm,
        faces=list(bm.faces),
        cmp_uvs=True,
        cmp_materials=True,
        angle_face_threshold=0.74,
        angle_shape_threshold=0.55,
    )
    bm.to_mesh(obj.data)
    bm.free()
    subd = obj.modifiers.new("Fair the folded fabric", "SUBSURF")
    subd.levels = subd.render_levels = 1
    subd.boundary_smooth = "PRESERVE_CORNERS"
    subd.uv_smooth = "PRESERVE_BOUNDARIES"


for obj in list(scene.objects):
    if obj.type != "MESH":
        continue
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collections[section(obj.name)].objects.link(obj)
    if obj.name in {
        "Bias cut sailor sleeves",
        "Pearl sailor blouse",
        "Folded satin loops",
        "Satin bow knot",
        "Pearl Mary Janes",
        "Leg sculpture",
        "Articulated palms",
        "Crown and nape",
        "Wind combed fringe",
        "Temple curls",
    }:
        smooth_shell(obj)

# Two different specular layers distinguish the pressed collar and the pearl
# coating from the soft skin. The same material values travel with the GLB.
for material in bpy.data.materials:
    if not material.node_tree:
        continue
    principal = next(
        (n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None
    )
    if principal is None:
        continue
    name = material.name
    if name in {
        "Angel moonstone lamé",
        "Pearl sailor satin",
        "Sky satin pleats",
        "Champagne satin",
    }:
        principal.inputs["Coat Weight"].default_value = 0.25
        principal.inputs["Coat Roughness"].default_value = 0.30
    elif name in {"Rose opal satin", "Sky opal satin"}:
        principal.inputs["Coat Weight"].default_value = 0.16
        principal.inputs["Coat Roughness"].default_value = 0.26
    elif name == "Glazed painted eyes":
        principal.inputs["Coat Weight"].default_value = 0.12
        principal.inputs["Coat Roughness"].default_value = 0.22


def confetti():
    # The flakes are inset at two depths in the clear acrylic, visible on both sides.
    pad = bpy.data.objects["Beveled display plinth"]
    center = sum((Vector(c) for c in pad.bound_box), Vector()) / 8
    radius = (pad.bound_box[6][0] - pad.bound_box[0][0]) * 0.47
    random = Random(39)
    verts, faces, materials = [], [], []
    for i in range(240):
        angle = random.random() * 2 * pi
        r = radius * sqrt(random.random())
        point = center + Vector(
            (r * sin(angle), r * cos(angle), 0.017 if i % 2 else 0.026)
        )
        size = random.uniform(0.002, 0.006)
        first = len(verts)
        for j in range(6):
            a = angle + pi * j / 3
            verts.append(point + Vector((cos(a), sin(a), 0.25 * sin(a))) * size)
        faces.append(tuple(range(first, first + 6)))
        materials.append(i % 3)
    mesh = bpy.data.meshes.new("Cast acrylic · suspended flakes")
    mesh.from_pydata(verts, [], faces)
    for label, color in (
        ("Peach", (1, 0.58, 0.71)),
        ("Ice", (0.52, 0.87, 1)),
        ("Opal", (0.97, 0.91, 1)),
    ):
        mat = bpy.data.materials.new("Inlay · " + label)
        mat.use_nodes = True
        p = mat.node_tree.nodes.get("Principled BSDF")
        p.inputs["Base Color"].default_value = (*color, 1)
        p.inputs["Metallic"].default_value = 0.47
        p.inputs["Roughness"].default_value = 0.21
        mesh.materials.append(mat)
    for face, slot in zip(mesh.polygons, materials):
        face.material_index = slot
    glitter = bpy.data.objects.new("Prismatic flakes", mesh)
    glitter.parent = figure
    collections[6].objects.link(glitter)


confetti()
bpy.context.view_layer.update()
bounds = [
    obj.matrix_world @ Vector(corner)
    for obj in scene.objects
    if obj.type == "MESH"
    for corner in obj.bound_box
]
low = Vector(min(p[i] for p in bounds) for i in range(3))
high = Vector(max(p[i] for p in bounds) for i in range(3))
focus = (low + high) * 0.5


def studio_object(data, offset):
    obj = bpy.data.objects.new(data.name, data)
    collections[7].objects.link(obj)
    obj.location = focus + Vector(offset)
    obj.rotation_euler = (focus - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


for name, position, color, power, width in [
    ("Key · silk", (-0.27, -0.29, 0.32), (1.0, 0.88, 0.83), 2.85, 0.34),
    ("Fill · lilac", (0.22, -0.25, 0.09), (0.80, 0.86, 1.0), 0.92, 0.30),
    ("Edge · cool", (0.18, 0.19, 0.27), (0.65, 0.87, 1.0), 3.7, 0.22),
]:
    light = bpy.data.lights.new(name, "AREA")
    light.shape = "DISK"
    light.size, light.energy, light.color = width, power, color
    studio_object(light, position)
scene.camera = studio_object(
    bpy.data.cameras.new("Portrait · 90 mm"), (0.048, -0.73, 0.077)
)
scene.camera.data.lens = 90
scene.camera.data.clip_start = 0.005
scene.world = bpy.data.worlds.new("Pastel cyclorama")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get("Background")
sky.inputs["Color"].default_value = (0.87, 0.81, 0.96, 1)
sky.inputs["Strength"].default_value = 0.42

# A seamless paper sweep catches the shadow of the footplate in the studio
# render. Only the sculpture itself is included in the web edition.
profile = [(-1.0, 0.0), (0.10, 0.0)]
for i in range(1, 33):
    a = i * pi / 64
    profile.append((0.10 + 0.15 * sin(a), 0.15 * (1 - cos(a))))
profile.append((0.25, 1.0))
paper = bpy.data.meshes.new("Paper sweep")
paper.from_pydata(
    [(x, y, low.z + z) for y, z in profile for x in (-1, 1)],
    [],
    [(i, i + 1, i + 3, i + 2) for i in range(0, 2 * (len(profile) - 1), 2)],
)
for poly in paper.polygons:
    poly.use_smooth = True
mat = bpy.data.materials.new("Orchid paper")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (
    0.63,
    0.54,
    0.78,
    1,
)
paper.materials.append(mat)
backdrop = bpy.data.objects.new("Cyclorama · render only", paper)
collections[7].objects.link(backdrop)
backdrop.hide_set(True)
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 1440
scene.render.resolution_y = 1800
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.type = "MATERIAL"
            view.shading.studiolight_rotate_z = 0.52
            view.clip_start = 0.0005
            view.region_3d.view_rotation = Vector((0.07, -1, 0.09)).to_track_quat(
                "Z", "Y"
            )
            view.region_3d.view_location = focus
            view.region_3d.view_distance = (high.z - low.z) * 2.24
            view.region_3d.view_perspective = "ORTHO"

bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = bpy.data.objects["Portrait_face"]
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(native), compress=True)
for obj in [figure, *figure.children_recursive]:
    obj.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(output),
    export_format="GLB",
    export_apply=True,
    use_selection=True,
    export_vertex_color="NONE",
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_materials="EXPORT",
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from bake_collectible_occlusion import bake

bake(output)
