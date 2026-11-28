"""Small glTF 2.0 mesh writer for the Astral exhibit. Vertex positions use scene units."""
from collections import defaultdict
from pathlib import Path
import json
import math
import struct

import numpy as np
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient


class Primitive:
    def __init__(self):
        self.vertices = []
        self.indices = []
        self.lookup = {}

    def vertex(self, point, normal, uv):
        key = tuple(round(float(v), 6) for v in (*point, *normal, *uv))
        if key not in self.lookup:
            self.lookup[key] = len(self.vertices)
            self.vertices.append(key)
        return self.lookup[key]

    def triangle(self, points, normals=None, uvs=None):
        a, b, c = points
        if normals is None:
            norm = np.cross(np.subtract(b, a), np.subtract(c, a))
            length = np.linalg.norm(norm)
            if length < 1e-12:
                return
            normals = [norm / length] * 3
        uv = uvs if uvs is not None else [()] * 3
        self.indices.extend(self.vertex(p, n, u) for p, n, u in zip(points, normals, uv))

    def quad(self, a, b, c, d):
        self.triangle((a, b, c))
        self.triangle((a, c, d))


class Model:
    def __init__(self):
        self.groups = defaultdict(lambda: defaultdict(Primitive))
        self.transforms = {}
        self.variants = {}
        self.materials = {}
        self.rotors = {}
        self.fan_camera = None

    def fan_rotor(self, node, axis="z", direction=1, *, label=None, view=None):
        """Register a rotor whose vertices are authored around its own bearing."""
        if axis not in ("x", "y", "z") or direction not in (-1, 1):
            raise ValueError(f"Invalid rotation for {node}")
        self.rotors[node] = (axis, direction, label, view)

    def fan_view(self, angles, rotors=None, *, enclosed=False):
        """Define the inspection angle and optional subset visible together."""
        self.fan_camera = (list(angles), rotors, enclosed)

    def material(self, name, color, metal=0.0, roughness=0.45, texture=None,
                 alpha=False, glow=None, double=False):
        def linear(channel):
            v = int(channel, 16) / 255
            return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
        rgb = [linear(color[i:i + 2]) for i in (0, 2, 4)]
        pbr = {"baseColorFactor": [*rgb, 1], "metallicFactor": metal, "roughnessFactor": roughness}
        data = {"name": name, "pbrMetallicRoughness": pbr}
        if alpha:
            data.update(alphaMode="MASK", alphaCutoff=0.35)
        if glow:
            data["emissiveFactor"] = glow
        if double:
            data["doubleSided"] = True
        self.materials[name] = data, texture
        return name

    def write(self, output, *, title="ROG Astral RTX 5080 Hatsune Miku Edition",
              credit="Product design & gallery imagery: ASUS ROG. Printed artwork: Art by Hanasa © CFM. Fan-made exhibit geometry: SEKAI / 00.",
              metres_per_unit=0.1):
        blob = bytearray()
        doc = {"asset": {"version": "2.0", "generator": "SEKAI / 00 hardware collection",
                         "copyright": credit},
               "scene": 0, "scenes": [{"name": title, "nodes": []}],
               "nodes": [], "meshes": [], "accessors": [], "bufferViews": [], "materials": []}

        def view(data, target=None):
            blob.extend(bytes((-len(blob)) % 4))
            index = len(doc["bufferViews"])
            entry = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
            if target:
                entry["target"] = target
            doc["bufferViews"].append(entry)
            blob.extend(data)
            return index

        def accessor(data, component, typ, target, bounds=False):
            dtype = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[component]
            arr = np.ascontiguousarray(data, dtype=dtype)
            acc = {"bufferView": view(arr.tobytes(), target), "componentType": component,
                   "count": len(arr), "type": typ}
            if bounds:
                acc.update(min=np.atleast_1d(arr.min(axis=0)).tolist(),
                           max=np.atleast_1d(arr.max(axis=0)).tolist())
            doc["accessors"].append(acc)
            return len(doc["accessors"]) - 1

        texture_ids = {}
        mat_ids = {}
        for name, (data, path) in self.materials.items():
            if path:
                path = Path(path)
                if path not in texture_ids:
                    images = doc.setdefault("images", [])
                    textures = doc.setdefault("textures", [])
                    mime = "image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "image/png"
                    index = len(images)
                    images.append({"name": path.stem, "mimeType": mime, "bufferView": view(path.read_bytes())})
                    textures.append({"source": index, "sampler": 0})
                    texture_ids[path] = index
                data["pbrMetallicRoughness"]["baseColorTexture"] = {"index": texture_ids[path]}
            mat_ids[name] = len(doc["materials"])
            doc["materials"].append(data)
        if texture_ids:
            doc["samplers"] = [{"minFilter": 9987, "magFilter": 9729, "wrapS": 33071, "wrapT": 33071}]

        if self.variants:
            variant_names = list(dict.fromkeys(n for choices in self.variants.values() for n in choices))
            doc["extensionsUsed"] = ["KHR_materials_variants"]
            doc["extensions"] = {"KHR_materials_variants": {"variants": [{"name": n} for n in variant_names]}}

        for name, primitives in self.groups.items():
            mesh = {"name": name, "primitives": []}
            for material, primitive in primitives.items():
                if not primitive.indices:
                    continue
                verts = np.array(primitive.vertices)
                attributes = {"POSITION": accessor(verts[:, :3], 5126, "VEC3", 34962, True),
                              "NORMAL": accessor(verts[:, 3:6], 5126, "VEC3", 34962)}
                if verts.shape[1] == 8:
                    attributes["TEXCOORD_0"] = accessor(verts[:, 6:], 5126, "VEC2", 34962)
                component = 5123 if len(verts) < 65536 else 5125
                mesh["primitives"].append({"attributes": attributes, "material": mat_ids[material],
                                           "indices": accessor(primitive.indices, component, "SCALAR", 34963)})
                if material in self.variants:
                    mappings = [{"material": mat_ids[target], "variants": [variant_names.index(choice)]}
                                for choice, target in self.variants[material].items()]
                    mesh["primitives"][-1]["extensions"] = {"KHR_materials_variants": {"mappings": mappings}}
            node = {"name": name, "mesh": len(doc["meshes"]), **self.transforms.get(name, {})}
            doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
            doc["nodes"].append(node)
            doc["meshes"].append(mesh)
        if self.rotors:
            # Quaternion interpolation follows the short arc. Quarter-turn keys
            # give an unambiguous full revolution and a seamless loop at two seconds.
            times = accessor([0, .5, 1, 1.5, 2], 5126, "SCALAR", None, True)
            samplers, channels = [], []
            indices = {node["name"]: index for index, node in enumerate(doc["nodes"])}
            for name, (axis, direction, label, rotor_view) in self.rotors.items():
                node_index = indices[name]
                extras = doc["nodes"][node_index].setdefault("extras", {})
                if label:
                    extras["fanLabel"] = label
                if rotor_view:
                    extras["fanAngle"] = list(rotor_view)
                selection = self.fan_camera[1] if self.fan_camera else None
                if selection is None or name in selection:
                    extras["fanFocus"] = True
                rest = doc["nodes"][node_index].get("rotation", [0, 0, 0, 1])
                vector, scalar = np.array(rest[:3]), rest[3]
                bearing = np.eye(3)["xyz".index(axis)] * direction
                rotations = []
                for step in range(5):
                    half = step * math.pi / 4
                    v, w = bearing * math.sin(half), math.cos(half)
                    # rest × spin keeps rear-facing/side-facing motor mounts in place.
                    rotations.append([*(scalar*v + w*vector + np.cross(vector, v)),
                                      scalar*w - np.dot(vector, v)])
                output_keys = accessor(rotations, 5126, "VEC4", None)
                channels.append({"sampler": len(samplers),
                                 "target": {"node": node_index, "path": "rotation"}})
                samplers.append({"input": times, "output": output_keys, "interpolation": "LINEAR"})
            doc["animations"] = [{"name": "Fans", "channels": channels, "samplers": samplers}]
        # Work in decimetres while authoring; glTF exports real-world metres.
        root = {"name": title, "scale": [metres_per_unit] * 3,
                "children": doc["scenes"][0]["nodes"]}
        if self.fan_camera:
            root["extras"] = {"fanView": self.fan_camera[0], "fanEnclosed": self.fan_camera[2]}
        doc["scenes"][0]["nodes"] = [len(doc["nodes"])]
        doc["nodes"].append(root)
        blob.extend(bytes((-len(blob)) % 4))
        doc["buffers"] = [{"byteLength": len(blob)}]
        meta = json.dumps(doc, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
        meta += b" " * ((-len(meta)) % 4)
        output.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(meta) + len(blob), len(meta),
                                       0x4E4F534A) + meta +
                           struct.pack("<II", len(blob), 0x004E4942) + blob)


def xy(x, y, z):
    return x, y, z


def xz_top(x, z, y):
    return x, y, -z


def yz_left(y, z, x):
    return -x, y, -z


def plate(mesh, shape, bottom, top, axes=xy, uv=None):
    """Extrude a planar shape, including every hole, preserving the supplied face orientation."""
    if shape.is_empty:
        return
    if shape.geom_type in ("GeometryCollection", "MultiPolygon"):
        for child in shape.geoms:
            if child.geom_type in ("Polygon", "MultiPolygon"):
                plate(mesh, child, bottom, top, axes, uv)
        return
    shape = orient(shape, sign=1)
    for tri in constrained_delaunay_triangles(shape).geoms:
        coords = list(orient(tri, sign=1).exterior.coords)[:3]
        mesh.triangle([axes(x, y, top) for x, y in coords],
                      uvs=[uv(x, y) for x, y in coords] if uv else None)
        if top != bottom:
            mesh.triangle([axes(x, y, bottom) for x, y in reversed(coords)],
                          uvs=[uv(x, y) for x, y in reversed(coords)] if uv else None)
    if top == bottom:
        return
    for ring in [shape.exterior, *shape.interiors]:
        coords = list(ring.coords)
        for (ax, ay), (bx, by) in zip(coords, coords[1:]):
            mesh.quad(axes(ax, ay, bottom), axes(bx, by, bottom),
                      axes(bx, by, top), axes(ax, ay, top))


def chamfer_box(x0, y0, x1, y1, c):
    return Polygon([(x0+c,y0),(x1-c,y0),(x1,y0+c),(x1,y1-c),
                    (x1-c,y1),(x0+c,y1),(x0,y1-c),(x0,y0+c)])


def box(mesh, x0, y0, z0, x1, y1, z1):
    a, b, c, d = (x0,y0,z0), (x1,y0,z0), (x1,y1,z0), (x0,y1,z0)
    e, f, g, h = (x0,y0,z1), (x1,y0,z1), (x1,y1,z1), (x0,y1,z1)
    for face in [(d,c,b,a),(e,f,g,h),(a,b,f,e),(b,c,g,f),(c,d,h,g),(d,a,e,h)]:
        mesh.quad(*face)


def lathe(mesh, cx, cy, profile, segments=80):
    """Spin a radius/height cross-section. Traverse it from the bottom outward and then inward."""
    for (r0,z0),(r1,z1) in zip(profile,profile[1:]):
        dr, dz = r1-r0,z1-z0
        length = math.hypot(dr,dz)
        if not length:
            continue
        for i in range(segments):
            a, b = 2*math.pi*i/segments,2*math.pi*(i+1)/segments
            polar = [(a,r0,z0),(b,r0,z0),(b,r1,z1),(a,r1,z1)]
            pts = [(cx+r*math.cos(t),cy+r*math.sin(t),z) for t,r,z in polar]
            normals = [(dz*math.cos(t)/length,dz*math.sin(t)/length,-dr/length) for t,_,_ in polar]
            for indices in [(0,1,2),(0,2,3)]:
                if (r0 == 0 and indices == (0,1,2)) or (r1 == 0 and indices == (0,2,3)):
                    continue
                mesh.triangle([pts[j] for j in indices],[normals[j] for j in indices])


def decal(mesh, points, coords=((0,0),(0,1),(1,1),(1,0))):
    for ids in [(0,1,2),(0,2,3)]:
        mesh.triangle([points[i] for i in ids],uvs=[coords[i] for i in ids])
