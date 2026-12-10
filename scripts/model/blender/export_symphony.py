"""Export the packed Symphony statuette with the gallery's vertex colors.

blender -b artwork/blender/miku-symphony.blend -P scripts/model/blender/export_symphony.py
An optional output path may be supplied after --. The modelling scene stays on disk.
"""

import sys
from pathlib import Path

import bpy


def export(output):
    scene = bpy.context.scene
    if (
        "Portrait_face" not in scene.objects
        or "78 rpm black shellac record" not in scene.objects
    ):
        raise ValueError("Open artwork/blender/miku-symphony.blend before exporting.")

    # Evaluate in a background process so that the editable bevels, reliefs and
    # curves in the saved model remain intact.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in scene.objects:
        if obj.type in ("MESH", "CURVE"):
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    # Keep the web mesh in metres with a single frame of reference, including
    # the curves on the drawer and the separately fitted hair accessories.
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for obj in bpy.context.selected_objects:
        mesh = obj.data
        if mesh.color_attributes:
            continue
        color = mesh.color_attributes.new(
            name="Color", type="BYTE_COLOR", domain="POINT"
        )
        values = []
        normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
        for vertex in mesh.vertices:
            normal = (normal_matrix @ vertex.normal).normalized()
            fill = max(-0.7, 0.67 * normal.z - 0.23 * normal.y - 0.1 * normal.x)
            shade = 0.895 + 0.085 * fill
            values.extend((shade, 0.99 * shade, 0.979 * shade, 1))
        color.data.foreach_set("color", values)
        mesh.color_attributes.active_color = color

    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_selection=True,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_materials="EXPORT",
    )


if __name__ == "__main__":
    destination = (
        Path(__file__).resolve().parents[3]
        / "public/models/collectibles/figure-016.glb"
    )
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1 :]
        if len(args) != 1:
            raise ValueError("Pass a single output GLB path after --.")
        destination = Path(args[0]).resolve()
    export(destination)
