"""Sewn-panel UVs and physically scaled nap for the six SEGA plush studies."""

import io
import json
import struct

import numpy as np
from gltf_mesh import Model
from PIL import Image, ImageDraw, ImageFilter


def pile_normal_tile():
    """A seamless tile of overlapping, inclined velvet staples above the backing knit."""
    width = 256
    rng = np.random.default_rng(82)
    height = Image.new("L", (width, width), 104)
    draw = ImageDraw.Draw(height)
    for _ in range(2700):
        x, y = rng.integers(0, width, 2)
        tilt = 0.36 * np.sin(2 * np.pi * x / width) + 0.24 * np.cos(
            2 * np.pi * y / width
        )
        dx = rng.uniform(-2.6, 2.6) + tilt * 8
        dy = rng.uniform(3.5, 11)
        value = int(rng.integers(50, 194))
        for tx in (x - width, x, x + width):
            for ty in (y - width, y, y + width):
                if -14 < tx < width + 14 and -14 < ty < width + 14:
                    draw.line(
                        [
                            (tx, ty),
                            (tx + dx * 0.30 - 0.4, ty + dy * 0.58),
                            (tx + dx, ty + dy),
                        ],
                        fill=value,
                        width=1 if dy < 7 else 2,
                    )
    h = np.asarray(height.filter(ImageFilter.GaussianBlur(0.58)), dtype=float) / 255
    du = np.roll(h, 1, axis=1) - np.roll(h, -1, axis=1)
    dv = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    normal = np.stack((du * 3.1, dv * 3.1, np.ones_like(h)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    out = io.BytesIO()
    Image.fromarray(np.uint8((normal + 1) * 127.5)).save(
        out, format="PNG", optimize=True
    )
    return out.getvalue()


class PlushModel(Model):
    def __init__(self):
        super().__init__()
        self.fabric_panels = {}

    def record_panel(self, name, material, points, normals):
        # Measure the cut panels in object space so that a small fang and a large
        # hood do not display the same number of fabric tiles across their widths.
        nu = points.shape[1]
        arc = np.mean(np.linalg.norm(np.diff(points, axis=1), axis=2), axis=0)
        length = np.mean(np.linalg.norm(np.diff(points, axis=0), axis=2), axis=1)
        across = np.r_[0, np.cumsum(arc)]
        down = np.r_[0, np.cumsum(length)]
        period = 0.25
        cols = max(1, round(across[-1] / period))
        u, v = np.meshgrid(across * cols / max(across[-1], 1.0e-12), down / period)
        texcoords = np.column_stack((u.ravel(), v.ravel()))
        tangent = np.gradient(points, axis=1)
        tangent[:, -1] = tangent[:, 0] = (tangent[:, 0] + tangent[:, -1]) * 0.5
        n = normals.reshape(points.shape)
        tangent -= n * np.sum(tangent * n, axis=-1, keepdims=True)
        tiny = np.linalg.norm(tangent, axis=-1) < 1e-9
        if tiny.any():
            spare = np.eye(3)[np.argmin(np.abs(n[tiny]), axis=-1)]
            tangent[tiny] = np.cross(n[tiny], spare)
        tangent /= np.maximum(1.0e-12, np.linalg.norm(tangent, axis=-1, keepdims=True))
        handed = np.sum(np.cross(n, tangent) * np.gradient(points, axis=0), axis=-1)
        tangent = np.column_stack(
            (tangent.reshape((-1, 3)), np.where(handed.ravel() < 0, -1, 1))
        )
        assert len(texcoords) == len(tangent) == nu * points.shape[0]
        self.fabric_panels.setdefault((name, material), []).append((texcoords, tangent))

    def write(self, output, **meta):
        # Extend the repository's GLB export with the second fabric UV channel.
        # Phase and frequency of the normal weave are independent of the dyed pattern.
        super().write(output, **meta)
        data = output.read_bytes()
        json_size = struct.unpack_from("<I", data, 12)[0]
        doc = json.loads(data[20 : 20 + json_size])
        blob = bytearray(data[28 + json_size :])

        def view(raw, target=None):
            blob.extend(bytes((-len(blob)) % 4))
            section = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw)}
            if target is not None:
                section["target"] = target
            blob.extend(raw)
            doc["bufferViews"].append(section)
            return len(doc["bufferViews"]) - 1

        def attr(array, kind):
            doc["accessors"].append(
                {
                    "bufferView": view(array.astype("<f4").tobytes(), 34962),
                    "componentType": 5126,
                    "count": len(array),
                    "type": kind,
                }
            )
            return len(doc["accessors"]) - 1

        image = len(doc["images"])
        doc["images"].append(
            {
                "name": "Directional minky pile",
                "mimeType": "image/png",
                "bufferView": view(pile_normal_tile()),
            }
        )
        sampler = len(doc["samplers"])
        doc["samplers"].append(
            {"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}
        )
        normal = len(doc["textures"])
        doc["textures"].append({"source": image, "sampler": sampler})
        for mesh in doc["meshes"]:
            for prim in mesh["primitives"]:
                mat = doc["materials"][prim["material"]]["name"]
                if mat.startswith("Pile tufts"):
                    continue
                panels = self.fabric_panels[(mesh["name"], mat)]
                uv, tangent = (np.concatenate(v) for v in zip(*panels))
                prim["attributes"]["TEXCOORD_1"] = attr(uv, "VEC2")
                prim["attributes"]["TANGENT"] = attr(tangent, "VEC4")
        doc["extensionsUsed"] = ["KHR_materials_sheen"]
        for material in doc["materials"]:
            if material["name"].startswith("Pile tufts"):
                continue
            dark = material["name"] in {"black", "horse", "mane", "sole", "shadow"}
            material["normalTexture"] = {
                "index": normal,
                "texCoord": 1,
                "scale": 0.50 if material["name"] == "Skin embroidery" else 0.78,
            }
            material["extensions"] = {
                "KHR_materials_sheen": {
                    "sheenColorFactor": [0.12, 0.13, 0.145]
                    if dark
                    else [0.21, 0.21, 0.19],
                    "sheenRoughnessFactor": 0.87,
                }
            }
        blob.extend(bytes((-len(blob)) % 4))
        doc["buffers"][0]["byteLength"] = len(blob)
        manifest = json.dumps(
            doc, separators=(",", ":"), ensure_ascii=False, allow_nan=False
        ).encode()
        manifest += b" " * ((-len(manifest)) % 4)
        output.write_bytes(
            struct.pack(
                "<4sIIII",
                b"glTF",
                2,
                28 + len(blob) + len(manifest),
                len(manifest),
                0x4E4F534A,
            )
            + manifest
            + struct.pack("<II", len(blob), 0x004E4942)
            + blob
        )
