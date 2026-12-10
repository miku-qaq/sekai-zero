"""Pose a finished figure in one continuous field so sleeves, jewelry and skin stay together."""

from math import cos, radians, sin

import numpy as np
from build_figures_shapes import unit

# Waist roll, turn toward the viewer, forward pitch, head tilt and gaze.
# Feet remain at the edition's original supports. For seated pieces the
# upper body turns from the seat, not from the ground.
POSES = {
    1: (-8, -8, 5, 4, 12),
    2: (3, 8, -3, -6, -8),
    4: (-15, 18, 7, 6, -16),
    5: (-7, -11, 4, 7, 9),
    6: (-7, -18, -7, 11, 20),
    7: (7, -12, 2, -14, 10),
    8: (6, 14, -3, -7, -15),
    9: (-8, -14, 7, 9, 17),
    10: (4, 19, -3, 2, -14),
    11: (-20, 15, 10, 9, -12),
    12: (17, -15, 10, -12, 14),
    13: (7, -11, 4, -1, 12),
    14: (2, -12, -1, -6, 24),
    15: (4, -11, 1, -7, 15),
    17: (-7, 14, 5, 3, -8),
}


def attitude(tilt, turn, pitch=0):
    r, y, p = map(radians, (tilt, turn, pitch))
    return (
        np.array([[cos(r), -sin(r), 0], [sin(r), cos(r), 0], [0, 0, 1]])
        @ np.array([[cos(y), 0, sin(y)], [0, 1, 0], [-sin(y), 0, cos(y)]])
        @ np.array([[1, 0, 0], [0, cos(p), -sin(p)], [0, sin(p), cos(p)]])
    )


def pose(f):
    tilt, turn, pitch, roll, gaze = POSES[f.num]
    body = attitude(tilt, turn, pitch)
    head = attitude(roll, gaze, -2 if f.num in (1, 5, 7, 8, 13, 15, 17) else 2)
    waist = np.array([0, 1.59, 0])
    neck = np.array([0, 2.46, 0])
    # Keep rigid platforms, seated supports and props on the ground.
    supports = {
        "Beveled display plinth",
        "Plinth inlay",
        "Weathered stones",
        "Broom display posts",
        "Display support",
        "Broom handle",
        "Broom twigs",
        "Broom brush cover",
        "Broom ribbon",
        "Broom binding",
        "Travel trunk",
        "Suitcase bands",
        "Travel trunk handle",
        "Roadside grass",
    }
    if f.num == 15:
        # Each bird holds its flag in a single rigid assembly above its post.
        supports.update(
            {
                "Paddock coats",
                "Paddock hoods",
                "Paddock mascots",
                "Canary bills",
                "Mascot eyes",
                "Paddock pins",
                "Mascot wings",
                "Waving pennants",
                "Waving banner pole",
                "Race banner",
            }
        )
    cranium = {
        "Portrait_face",
        "Convex painted eyes",
        "Sculpted upper eyelids",
        "Lacquered lash tips",
        "Smiling lip edge",
        "Enamel bow barrettes",
        "Polished barrette rims",
        "Hat talisman",
        "Cherry charms",
        "Carved ear helix",
        "Ear concha",
        "Ruby earrings",
        "Long elven ears",
        "Hand stitched beret edge",
        "Beret stalk",
        "Crown and nape",
        "Combed crown",
        "Wind combed fringe",
        "Parting wisps",
        "Temple curls",
        "Undercut side locks",
        "Elven ear inner fold",
        "Gilded halo",
        "Aureole tracery",
        "Arched halo windows",
        "Milled felt brim",
        "Rolled brim binding",
        "Contrasting underbrim",
        "Woven hatband",
        "Creased crown",
        "Magenta fascinator",
        "Black geometric halo",
        "Halo points",
        "Spring beret",
        "Golden crown",
        "Crown points",
        "Crown turquoise",
        "Flyaway lock",
        "White race beret",
        "Enamel fastener rims",
        "Tie cushion",
        "Twin-tail clasps",
    }
    loose = (
        "locks",
        "twin-tail",
        "tied lengths",
        "flyaway",
        "wave crests",
        "candy ribbon",
        "plait",
        "nape ties",
        "outer strands",
        "pastel fan",
        "cheek curls",
        "hair ornaments",
        "gathered sections",
        "kimono tresses",
    )
    hand_props = (
        "flagstaff",
        "racing pennant",
        "checkered flag",
        "staff",
        "umbrella",
        "blade",
        "ceremonial",
        "scythe",
        "crescent",
        "staff crystal",
        "grip detail",
        "washi",
        "parasol",
        "canopy",
        "bamboo",
        "blade grip",
    )

    # The lower locks of a long hairstyle respond to the shoulder more than
    # the face. Use analytic tangents for the blended portion of the neck.
    def field(a, origin, rotation, low, high, *, around_head=False):
        v = a[:, :3] - origin
        diff = v @ (rotation - np.eye(3)).T
        if around_head:
            # A long pigtail can travel horizontally for most of its length.
            # Let go of the pose gradually as it leaves the head in any direction.
            radial = a[:, :3] - [0, 2.846, -0.08]
            weight = high - np.linalg.norm(radial, axis=1)
            direction = -unit(radial)
        else:
            weight = a[:, 1] - low
            direction = np.array([0, 1, 0])
        w = np.clip(weight / (high - low), 0, 1)
        slope = 6 * w * (1 - w) / (high - low)
        w = (w * w * (3 - 2 * w))[:, None]
        jac = np.eye(3) + w[:, :, None] * (rotation - np.eye(3))
        jac += diff[:, :, None] * (slope[:, None] * direction)[:, None, :]
        a[:, :3] += w * diff
        # Cross products of tangent columns give the cofactor matrix for normals.
        a[:, 3:6] = unit(
            np.einsum(
                "ijk,ik->ij",
                np.cross(np.roll(jac, -1, axis=2), np.roll(jac, 1, axis=2), axis=1),
                a[:, 3:6],
            )
        )

    for name, materials in f.model.groups.items():
        if name in supports:
            continue
        for part in materials.values():
            if not part.vertices:
                continue
            a = np.asarray(part.vertices)
            if f.num == 6 and (
                a[:, 1].max() < 1.78
                or "float" in name.lower()
                or "vinyl" in name.lower()
            ):
                continue
            flowing = name not in cranium and any(k in name.lower() for k in loose)
            if name in cranium or (
                name in ("Flower petals", "Flower centres")
                and f.num in (9, 17)
                and a[:, 1].min() > 2.8
            ):
                a[:, :3] = (a[:, :3] - neck) @ head.T + neck
                a[:, 3:6] = a[:, 3:6] @ head.T
            elif flowing:
                field(a, neck, head, 0.37, 1.66, around_head=True)
            elif name == "Neck":
                field(a, neck, head, 2.24, 2.58)
            if flowing:
                field(a, waist, body, 0.48, 2.63)
            elif a[:, 1].min() < 1.71 and not any(
                k in name.lower() for k in hand_props
            ):
                field(a, waist, body, 1.22, 1.71)
            else:
                a[:, :3] = (a[:, :3] - waist) @ body.T + waist
                a[:, 3:6] = a[:, 3:6] @ body.T
            part.vertices = a.tolist()
