"""Bake contact shading into the portable collectible meshes with Blender's BVH.

After building the figures and Fufu, run:
  blender -b --factory-startup -P scripts/model/bake_collectible_occlusion.py -- public/models/collectibles/*.glb

The gallery has no animated collectible parts. All meshes share one model space
below a uniformly scaled root; this baker intentionally checks that contract.
"""

import json
import struct
import sys
from math import cos, pi, sin, sqrt
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

COMPONENTS = {5121: "<u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
CHANNELS = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}


def bake(path):
    data = path.read_bytes()
    json_size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + json_size])
    blob = bytearray(
        data[28 + json_size : 28 + json_size + doc["buffers"][0]["byteLength"]]
    )
    if any(
        "mesh" in n
        and any(k in n for k in ("scale", "matrix", "rotation", "translation"))
        for n in doc["nodes"]
    ):
        raise ValueError("The model has transformed submeshes: " + path.name)

    def read(index):
        entry = doc["accessors"][index]
        view = doc["bufferViews"][entry["bufferView"]]
        size = CHANNELS[entry["type"]]
        dtype = np.dtype(COMPONENTS[entry["componentType"]])
        return np.ndarray(
            (entry["count"], size),
            dtype=dtype,
            buffer=blob,
            offset=view.get("byteOffset", 0) + entry.get("byteOffset", 0),
            strides=(view.get("byteStride", size * dtype.itemsize), dtype.itemsize),
        ).copy()

    chunks, triangles, primitives = [], [], []
    cursor = 0
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            at = primitive["attributes"]
            xyz = read(at["POSITION"])
            normals = read(at["NORMAL"])
            chunks.append(xyz)
            faces = read(primitive["indices"]).reshape(-1, 3).astype(np.int32)
            if doc["materials"][primitive["material"]].get("alphaMode") != "BLEND":
                triangles.append(faces + cursor)
            primitives.append((at, xyz, normals))
            cursor += len(xyz)
    vertices = np.concatenate(chunks)
    tree = BVHTree.FromPolygons(
        vertices.tolist(), np.concatenate(triangles).tolist(), all_triangles=True
    )
    extent = float(np.max(np.ptp(vertices, axis=0)))
    bias, radius = extent * 0.00085, extent * 0.063
    basis = []
    for i in range(16):
        rr = sqrt((i + 0.5) / 16)
        theta = i * pi * (3 - sqrt(5))
        basis.append((rr * cos(theta), rr * sin(theta), sqrt(1 - rr * rr)))
    colors = {}
    for at, xyz, normals in primitives:
        key = at["POSITION"], at["NORMAL"]
        if key in colors:
            at["COLOR_0"] = colors[key]
            continue
        tint = np.full((len(xyz), 4), 255, dtype=np.uint8)
        for j, (p, n) in enumerate(zip(xyz, normals)):
            normal = Vector(n).normalized()
            if normal.length_squared < 0.90:
                continue
            origin = Vector(p) + normal * bias
            right = normal.orthogonal().normalized()
            up = normal.cross(right)
            obscured = 0.0
            for x, y, z in basis:
                distance = tree.ray_cast(
                    origin, right * x + up * y + normal * z, radius
                )[3]
                if distance is not None:
                    obscured += (1 - distance / radius) ** 1.4
            tint[j, :3] = round(255 * (1 - 0.43 * obscured / len(basis)))
        encoded = tint.tobytes()
        if "COLOR_0" in at:
            acc = doc["accessors"][at["COLOR_0"]]
            view = doc["bufferViews"][acc["bufferView"]]
            if (
                acc.get("name") != "Sculpted contact shading"
                or len(encoded) != view["byteLength"]
            ):
                raise ValueError(
                    "Refusing to overwrite authored vertex color: " + path.name
                )
            off = view["byteOffset"]
            blob[off : off + len(encoded)] = encoded
        else:
            blob.extend(bytes((-len(blob)) % 4))
            offset = len(blob)
            blob.extend(encoded)
            index = len(doc["bufferViews"])
            doc["bufferViews"].append(
                {"buffer": 0, "byteOffset": offset, "byteLength": len(encoded), "target": 34962}
            )
            at["COLOR_0"] = len(doc["accessors"])
            doc["accessors"].append(
                {
                    "name": "Sculpted contact shading",
                    "bufferView": index,
                    "type": "VEC4",
                    "componentType": 5121,
                    "normalized": True,
                    "count": len(xyz),
                }
            )
        colors[key] = at["COLOR_0"]
    doc["buffers"][0]["byteLength"] = len(blob)
    blob.extend(bytes((-len(blob)) % 4))
    header = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    header += b" " * ((-len(header)) % 4)
    out = (
        struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(blob))
        + struct.pack("<I4s", len(header), b"JSON")
        + header
        + struct.pack("<I4s", len(blob), b"BIN\0")
        + blob
    )
    temp = path.with_suffix(".tmp")
    temp.write_bytes(out)
    temp.replace(path)
    print(path.name, len(vertices), "vertices, baked contact shading", flush=True)


if __name__ == "__main__":
    paths = sys.argv[sys.argv.index("--") + 1 :]
    if not paths:
        raise ValueError("Supply collectible GLBs after --")
    for target in paths:
        bake(Path(target))
