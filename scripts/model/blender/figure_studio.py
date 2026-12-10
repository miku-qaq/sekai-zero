"""Photograph static gallery meshes in a scale-independent Cycles studio.

    blender -b --factory-startup --python-exit-code 1 -P scripts/model/blender/figure_studio.py -- public/portraits public/models/collectibles/figure-007.glb

Pass --projects-only after the separator to save packed editable Blender scenes instead.
A sweep, bounce cards and lens setting are camera equipment, never exported meshes.
"""

from math import cos, pi, sin, radians
from pathlib import Path
import sys
import os

import bpy
import numpy as np
from mathutils import Vector


# Angles preserve the open side of the pose, not the axis of the support.
ANGLES = {
    1: -10,
    2: 9,
    4: 9,
    5: -9,
    6: -12,
    7: -3,
    8: 12,
    9: -8,
    10: -9,
    11: 8,
    12: -10,
    13: -7,
    14: -6,
    15: 8,
    16: 6,
    17: -8,
}


def bounds(objects):
    """Measure evaluated vertices. A long diagonal prop's AABB badly overstates its width."""
    graph = bpy.context.evaluated_depsgraph_get()
    chunks = []
    for obj in objects:
        obj = obj.evaluated_get(graph)
        verts = obj.data.vertices
        coords = np.empty(len(verts) * 3, dtype=np.float32)
        verts.foreach_get("co", coords)
        matrix = np.asarray(obj.matrix_world)
        chunks.append(coords.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3])
    xyz = np.concatenate(chunks)
    return xyz, (xyz.min(axis=0) + xyz.max(axis=0)) * 0.5, float(np.ptp(xyz[:, 2]))


def finish_paint(objects):
    # The rays in Cycles already calculate occlusion. Exclude only the baked
    # gallery multiplier while keeping the mapped face and hair colours.
    for o in objects:
        for material in o.data.materials:
            if not material or not material.node_tree:
                continue
            nodes = material.node_tree.nodes
            p = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
            if p is None:
                continue
            base = p.inputs["Base Color"]
            for link in list(base.links):
                mix = link.from_node
                if mix.type != "MIX":
                    continue
                inputs = [v for v in mix.inputs if v.type == "RGBA"]
                if not any(
                    v.is_linked
                    and v.links[0].from_node.type in ("VERTEX_COLOR", "ATTRIBUTE")
                    for v in inputs
                ):
                    continue
                color = next(
                    v
                    for v in inputs
                    if not v.is_linked
                    or v.links[0].from_node.type not in ("VERTEX_COLOR", "ATTRIBUTE")
                )
                material.node_tree.links.remove(link)
                if color.is_linked:
                    material.node_tree.links.new(color.links[0].from_socket, base)
                else:
                    base.default_value = color.default_value
            name = material.name.lower()
            if "skin and painted" in name or name.startswith(
                ("ffe2d2", "arms · warm", "ffe5d5")
            ):
                p.inputs["Roughness"].default_value = 0.58
                p.inputs["Specular IOR Level"].default_value = 0.22
                p.inputs["Subsurface Weight"].default_value = 0.055
                p.inputs["Subsurface Scale"].default_value = 0.00034
            elif "glazed painted" in name:
                p.inputs["Roughness"].default_value = 0.26
                p.inputs["Coat Weight"].default_value = 0.17
                p.inputs["Coat Roughness"].default_value = 0.14
            elif "acrylic" in name:
                p.inputs["Metallic"].default_value = 0
                p.inputs["Transmission Weight"].default_value = 0.84
                p.inputs["IOR"].default_value = 1.49
                p.inputs["Alpha"].default_value = 1
                p.inputs["Roughness"].default_value = 0.09
            elif "hair glaze" in name:
                p.inputs["Coat Weight"].default_value = 0.11
                p.inputs["Coat Roughness"].default_value = 0.39


def photograph(scene, studio, objects, edition):
    bpy.context.view_layer.update()
    xyz, center, height = bounds(objects)
    focus = Vector(center)
    scale = height / 0.250

    def mount(data, offset):
        ob = bpy.data.objects.new(data.name, data)
        studio.objects.link(ob)
        ob.location = focus + Vector(offset) * scale
        ob.rotation_euler = (focus - ob.location).to_track_quat("-Z", "Y").to_euler()
        return ob

    for name, offset, color, watts, width, length in [
        ("Key · silk", (-0.24, -0.34, 0.31), (1.0, 0.87, 0.80), 3.50, 0.19, 0.26),
        (
            "Fill · cool bounce",
            (0.24, -0.31, 0.09),
            (0.79, 0.88, 1.0),
            0.72,
            0.29,
            0.40,
        ),
        ("Rim · tall strip", (0.24, 0.14, 0.22), (0.77, 0.91, 1.0), 3.38, 0.08, 0.31),
        ("Hair · silk", (-0.11, 0.07, 0.37), (1.0, 0.84, 0.79), 1.15, 0.18, 0.13),
        (
            "Front · catchlight",
            (-0.065, -0.30, 0.055),
            (1.0, 0.96, 0.95),
            0.32,
            0.052,
            0.19,
        ),
    ]:
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.shape = "RECTANGLE"
        lamp.size, lamp.size_y = width * scale, length * scale
        lamp.energy, lamp.color = watts * scale**2, color
        mount(lamp, offset)
    world = bpy.data.worlds.new("Neutral sweep")
    scene.world = world
    world.use_nodes = True
    env = world.node_tree.nodes.get("Background")
    env.inputs["Color"].default_value = (0.80, 0.84, 0.95, 1)
    env.inputs["Strength"].default_value = 0.15
    # The unbroken curve keeps the horizon out of the shot. A contact
    # shadow still forms under the real plinth and any clear supports.
    profile = [(-1.0, 0.0), (0.13, 0.0)]
    for j in range(1, 49):
        a = pi * j / 96
        profile.append((0.13 + 0.14 * sin(a), 0.14 * (1 - cos(a))))
    profile.append((0.27, 1.0))
    paper = bpy.data.meshes.new("Studio sweep")
    paper.from_pydata(
        [
            (x * scale + center[0], y * scale + center[1], xyz[:, 2].min() + z * scale)
            for y, z in profile
            for x in (-1, 1)
        ],
        [],
        [(i, i + 1, i + 3, i + 2) for i in range(0, 2 * len(profile) - 2, 2)],
    )
    for face in paper.polygons:
        face.use_smooth = True
    mat = bpy.data.materials.new("Matte seamless paper")
    mat.use_nodes = True
    papercolor = (
        (0.16, 0.19, 0.25)
        if edition in (5, 7, 12, 14, 17)
        else (0.27, 0.25, 0.29)
        if edition in (1, 2, 6, 10, 15, 16)
        else (0.24, 0.23, 0.31)
    )
    p = mat.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*papercolor, 1)
    p.inputs["Roughness"].default_value = 0.88
    paper.materials.append(mat)
    backdrop = bpy.data.objects.new("Cyclorama · render only", paper)
    studio.objects.link(backdrop)
    backdrop.hide_set(True)

    yaw = radians(ANGLES[edition])
    camera = mount(
        bpy.data.cameras.new("Studio · 110 mm"), (sin(yaw), -cos(yaw), 0.090)
    )
    scene.camera = camera
    camera.data.lens = 110
    camera.data.sensor_fit = "VERTICAL"
    camera.data.sensor_height = 36
    camera.data.clip_start = 0.005
    # Fit the perspective projection, including footplate depth and wide ribbons.
    transform = np.array(camera.rotation_euler.to_matrix())
    local = (xyz - center) @ transform
    field = 36 / (2 * camera.data.lens)
    distance = 0
    for _ in range(3):
        distance = max(
            np.max(local[:, 2] + np.abs(local[:, 0]) / (field * 0.8 * 0.925)),
            np.max(local[:, 2] + np.abs(local[:, 1]) / (field * 0.895)),
        )
        proj = local[:, :2] / (distance - local[:, 2, None])
        shift = (proj.min(axis=0) + proj.max(axis=0)) * 0.5 * distance
        local[:, :2] -= shift
        center += transform[:, :2] @ shift
    camera.location = Vector(center + transform[:, 2] * distance)
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "MILLIMETERS"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.transmission_bounces = 5
    scene.cycles.sample_clamp_indirect = 4
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 2000
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.exposure = -0.76
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 94
    return focus, height


def save_project(scene, objects, path):
    """Organise the native project without flattening distinct painted components."""
    groups = []
    for label in (
        "01 · Hair and ornaments",
        "02 · Portrait and ears",
        "03 · Pose and hands",
        "04 · Outfit and shoes",
        "05 · Accessories and display base",
    ):
        coll = bpy.data.collections.new(label)
        scene.collection.children.link(coll)
        groups.append(coll)
    for obj in objects:
        label = obj.name.lower()
        group = 3
        if any(
            k in label
            for k in (
                "hair",
                "wisps",
                "tress",
                "fringe",
                "crown",
                "barrette",
                "locks",
                "pigtail",
                "sideburn",
                "plait",
                "braid",
                "beret",
                "bonnet",
                "brim",
                "ribbon tip",
                "ringlet",
                "tail curl",
                "ponytail",
            )
        ):
            group = 0
        elif any(
            k in label
            for k in (
                "portrait",
                "eyelid",
                "eyes",
                "lashes",
                "lash",
                "lip edge",
                "earring",
                "ear ",
                "ears",
                "neck",
            )
        ):
            group = 1
        elif any(
            k in label
            for k in (
                "palms",
                "legs",
                "leg sculpture",
                "upper arm",
                "finger",
                "wrist",
                "knuckle",
                "thumb",
                "nail bed",
                "forearm",
                "torso",
                "calf",
            )
        ):
            group = 2
        elif any(
            k in label
            for k in (
                "plinth",
                "stone",
                "suitcase",
                "post",
                "brick",
                "travel trunk",
                "staff",
                "broom",
                "tuft",
                "grass",
                "base",
                "lantern",
                "umbrella",
                "paving",
                "case band",
                "clasp",
                "crystal",
                "handle",
                "foliage",
                "pennant",
                "flag",
                "sceptre",
                "feather tip",
            )
        ):
            group = 4
        for collection in list(obj.users_collection):
            collection.objects.unlink(obj)
        groups[group].objects.link(obj)
    for collection in list(bpy.data.collections):
        if not collection.objects and not collection.children:
            bpy.data.collections.remove(collection)
    _, center, height = bounds(objects)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = "MATERIAL"
            space.clip_start = 0.0005
            space.region_3d.view_location = Vector(center)
            space.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
            space.region_3d.view_distance = height * 2.1
            space.region_3d.view_perspective = "ORTHO"
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = scene.objects["Portrait_face"]
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.filepath = "//" + path.stem + ".webp"
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def render(destination, filename, projects):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(filename))
    scene = bpy.context.scene
    studio = bpy.data.collections.new("Studio")
    scene.collection.children.link(studio)
    objects = [o for o in scene.objects if o.type == "MESH"]
    finish_paint(objects)
    photograph(scene, studio, objects, int(filename.stem[-3:]))
    if projects:
        save_project(scene, objects, destination / (filename.stem + ".blend"))
        return
    scene.render.resolution_percentage = int(os.environ.get("STUDIO_PERCENT", "100"))
    scene.cycles.samples = int(os.environ.get("STUDIO_SAMPLES", "24"))
    scene.render.filepath = str(destination / (filename.stem + ".webp"))
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    projects = args[0] == "--projects-only"
    folder, *files = [Path(a).resolve() for a in args[int(projects) :]]
    folder.mkdir(parents=True, exist_ok=True)
    for file in files:
        render(folder, file, projects)
