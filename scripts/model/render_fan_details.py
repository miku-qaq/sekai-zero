"""Render the gallery's cooling detail plates with Blender in background mode.

blender -b -t 6 --python-exit-code 1 -P scripts/model/render_fan_details.py -- astral-miku
The Blender glTF importer rotates the Y-up exhibits into its Z-up coordinate system.
Camera and light placement are relative to the actual rotor diameter.
"""

import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "public" / "models"
# Each WebP is encoded from the same lossless 4K render.
ENCODE_WEBP = """
import sharp from 'sharp';
const [input, output] = process.argv.slice(1);
for (const [suffix, width, quality] of [['', 960, 91], ['-1920', 1920, 93], ['-4k', 3840, 96]]) {
  await sharp(input).resize({width, kernel: 'lanczos3'}).webp({quality, effort: 5, smartSubsample: true}).toFile(output + suffix + '.webp');
}
"""
# Anchor, camera direction in Blender space, width in fan diameters, offset in diameters.
SHOTS = {
    "astral-miku": ("rotor-front-right", (0.26, -1, 0.28), 1.88, (-0.25, 0, 0)),
    "miku-helios": ("rotor-intake-middle", (0.17, -1, 0.22), 1.64, (0, 0, 0.05)),
    "miku-ryuo": ("ARGB rotor 2", (-0.15, -1, 0.22), 1.92, (0.08, 0, 0)),
    "miku-thor": ("Intake_135mm_rotor", (0.16, -0.28, 1), 1.72, (0, 0, 0)),
    "device-nintendo-switch": (
        "Cooling blower rotor",
        (0.13, 1, 0.18),
        3.05,
        (0, 0, 0.42),
    ),
    "device-nintendo-switch-2": (
        "Cooling blower rotor",
        (0.13, 1, 0.18),
        3.05,
        (0, 0, 0.42),
    ),
}


def area(scene, center, distance, offset, scale, power, color):
    lamp = bpy.data.lights.new("Studio softbox", "AREA")
    lamp.shape = "DISK"
    lamp.size = scale * distance
    lamp.energy = power * distance**2
    lamp.color = color
    obj = bpy.data.objects.new(lamp.name, lamp)
    scene.collection.objects.link(obj)
    obj.location = center + distance * offset
    obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()


def render(slug):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MODELS / f"{slug}.glb"))
    scene = bpy.context.scene
    scene.frame_set(0)
    name, direction, framing, shift = SHOTS[slug]
    rotor = scene.objects[name]
    for obj in scene.objects:
        if obj.get("fanCover"):
            obj.hide_render = True

    extent = max(rotor.dimensions)
    center = rotor.matrix_world.translation + Vector(shift) * extent
    toward = Vector(direction).normalized()
    camera = bpy.data.cameras.new("Detail camera")
    camera.type = "ORTHO"
    camera.ortho_scale = framing * extent
    camera.clip_start = extent * 0.015
    camera.clip_end = extent * 30
    camera_obj = bpy.data.objects.new(camera.name, camera)
    scene.collection.objects.link(camera_obj)
    camera_obj.location = center + toward * extent * 5
    orientation = (-toward).to_track_quat("-Z", "Y")
    camera_obj.rotation_euler = orientation.to_euler()
    scene.camera = camera_obj

    right = orientation @ Vector((1, 0, 0))
    up = orientation @ Vector((0, 1, 0))
    area(
        scene,
        center,
        extent,
        3 * up - 2 * right + 3 * toward,
        3.8,
        430,
        (1, 0.93, 0.86),
    )
    area(scene, center, extent, up + 3 * right + 2 * toward, 3, 250, (0.79, 0.91, 1))
    area(scene, center, extent, -2 * up - right + 2 * toward, 2.5, 145, (0.85, 1, 0.95))
    world = bpy.data.worlds.new("Soft grey studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (
        0.58,
        0.67,
        0.68,
        1,
    )
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.48
    scene.world = world

    scene.view_settings.exposure = -0.28
    scene.render.engine = "CYCLES"
    backend = os.environ.get("BLENDER_CYCLES_BACKEND")
    if backend:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = backend
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == backend
        if any(device.use for device in prefs.devices):
            scene.cycles.device = "GPU"
    scene.cycles.samples = 64
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.filter_width = 1.2
    scene.render.resolution_x, scene.render.resolution_y = 3840, 2160
    scene.render.resolution_percentage = 100
    with TemporaryDirectory() as tmp:
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGB"
        scene.render.filepath = str(Path(tmp) / "master.png")
        bpy.ops.render.render(write_still=True)
        subprocess.run(
            ["node", "--input-type=module", "-e", ENCODE_WEBP, scene.render.filepath,
             str(MODELS / f"{slug}-cooling")],
            cwd=ROOT, check=True,
        )


if __name__ == "__main__":
    slugs = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(SHOTS)
    for slug in slugs:
        render(slug)
