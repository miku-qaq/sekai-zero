"""Self-built exterior models for the four recorded headphones. Run with the model venv."""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import Point

from gltf_mesh import Model, decal
from headphone_shapes import (
    XYZ,
    capsule,
    cubic,
    ellipsoid,
    grid,
    planar,
    section,
    signpow,
    tube,
    unit,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/models"
ART = Path(__file__).with_name("headphone_art")


def label_asset():
    ART.mkdir(exist_ok=True)
    path = ART / "sony-wordmark.png"
    if path.is_file():
        return path
    im = Image.new("RGBA", (300, 70))
    draw = ImageDraw.Draw(im)
    fonts = [
        "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    ]
    font = ImageFont.truetype(next(p for p in fonts if Path(p).is_file()), 62)
    draw.text((150, 35), "SONY", font=font, anchor="mm", fill="#d2bca3", stroke_width=0)
    im = im.crop(im.getchannel("A").getbbox())
    im.save(path)
    return path


def overhead(kind):
    apple = kind == "max"
    xm6 = kind == "xm6"
    m = Model()

    def mat(n, c, metal=0, rough=0.47, **kw):
        return m.material(n, c, metal, rough, **kw)

    def part(n, material):
        return m.groups[n][material]

    body = mat(
        "Midnight anodised aluminium" if apple else "Matte touch shell",
        "39414f" if apple else "303031" if xm6 else "c2bfb6",
        0.7 if apple else 0.04,
        0.35 if apple else 0.53,
    )
    edge = mat(
        "Inset perimeter and seam",
        "272c35" if apple else "242424" if xm6 else "a7a69f",
        0.18,
        0.44,
    )
    pad = mat(
        "Removable acoustic cushion",
        "34353c" if apple else "222223" if xm6 else "c2bfb7",
        0,
        0.87 if apple else 0.69,
    )
    pad_trim = mat(
        "Textile cushion binding",
        "42434a" if apple else "303031" if xm6 else "b2afa8",
        0,
        0.82,
    )
    lining = mat(
        "Acoustic scrim", "282a30" if apple else "29292a" if xm6 else "a4a39c", 0, 0.93
    )
    mesh_thread = mat(
        "Acoustic knit", "42464e" if apple else "373738" if xm6 else "b7b3ab", 0, 0.9
    )
    holes = mat("Vent mesh", "16191e" if apple or xm6 else "656663", 0.2, 0.83)
    rail = mat(
        "Polished steel slider",
        "737f89" if apple else "48494a" if xm6 else "c0beb7",
        0.74,
        0.25,
    )
    band = mat(
        "Headband cover",
        "252830" if apple else "29292a" if xm6 else "c8c5bc",
        0.02,
        0.79,
    )
    if apple:
        marker = mat("Direction markers", "686c76", 0, 0.75)
        optic = mat("Sensor window", "16181b", 0.21, 0.20)
    if not apple:
        logo = mat(
            "Warm silver SONY lettering",
            "ffffff",
            0.3,
            0.5,
            texture=label_asset(),
            alpha=True,
        )
    theta = np.linspace(-1.53, 1.53, 71)
    radius = 74 if apple else 79 if xm6 else 77
    top = 91.7 if apple else 100
    yc = top - radius
    if apple:
        # The two sprung rails fork around a broad, suspended knit panel. As the
        # arch approaches each telescoping arm its branches curl into one stem.
        panel_end = 1.18
        fork_end = 1.35

        def span(t):
            x = min(1, max(0, (fork_end - abs(t)) / 0.82))
            return 18.4 * x * x * (3 - 2 * x)

        def canopy(t, across):
            half_width = span(t)
            sag = 11.6 * half_width / 18.4 * (1 - across * across)
            return np.array([
                (radius - sag) * sin(t),
                yc + (radius - sag) * cos(t),
                across * half_width,
            ])

        rail_t = np.linspace(-fork_end, fork_end, 89)
        for side in [-1, 1]:
            tube(
                part("Forked spring rail", band),
                [canopy(t, side) for t in rail_t],
                [3.05 + 1.4 * (1 - span(t) / 18.4) for t in rail_t],
                [2.85 + 1.15 * (1 - span(t) / 18.4) for t in rail_t],
                segments=18,
            )
            stem_t = np.linspace(fork_end, 1.53, 13) * side
            tube(
                part("Moulded suspension stem", band),
                [canopy(t, 1) for t in stem_t], 4.48, 4.02, segments=18,
            )

        # Two diagonal yarn families cross over and under one another. The
        # diamond apertures are open from either side, even at close range.
        grid_t = np.linspace(-panel_end, panel_end, 137)
        pitch = grid_t[1] - grid_t[0]
        for direction, yarn in [(-1, band), (1, mesh_thread)]:
            for row, t in enumerate(grid_t):
                stitch = []
                for column, across in enumerate(np.linspace(-1, 1, 17)):
                    offset = direction * across * 4 * pitch
                    angle = t + offset
                    if abs(angle) > panel_end:
                        continue
                    point = canopy(angle, across)
                    lift = direction * 0.14 * cos((row + column) * pi)
                    point += np.array([sin(angle), cos(angle), 0]) * lift
                    stitch.append(point)
                if len(stitch) >= 2:
                    tube(part("Bias knit canopy", yarn), stitch, 0.31, 0.29,
                         reference=(0, 1, 0), segments=5)
        for side in [-1, 1]:
            t = side * panel_end
            tube(
                part("Bound canopy hem", band),
                [canopy(t, v) for v in np.linspace(-1, 1, 19)],
                1.1, 1.1, reference=(0, 1, 0), segments=10,
            )
    else:
        width = 12.7 if xm6 else 8
        depth = 5.4 if xm6 else 5.7
        arch = [[radius * sin(t), yc + radius * cos(t), 0] for t in theta]
        widths = width * (0.66 + 0.34 * np.cos(theta))
        tube(
            part("Continuous padded headband", band),
            arch,
            widths,
            depth * (0.86 + 0.14 * np.cos(theta)),
            segments=28,
            exponent=0.84 if xm6 else 0.95,
        )
        for side in [-1, 1]:
            seam = [
                [radius * sin(t) * 0.987, yc + radius * cos(t) * 0.987, s * (w - 0.45)]
                for t, w, s in zip(theta, widths, [side] * len(theta))
            ]
            tube(part("Headband piping", pad_trim), seam, 0.30, 0.42, segments=6)
    for side in [-1, 1]:
        letter = "R" if side < 0 else "L"

        def obj(name, material):
            return part(f"{letter} · {name}", material)

        tilt = (21 if apple else 13 if xm6 else 14) * pi / 180
        v = np.array([side * sin(tilt), cos(tilt), 0])
        n = np.array([side * cos(tilt), -sin(tilt), 0])
        u = np.array([0.0, 0.0, -side])
        # A small yaw represents the worn head position while exposing the opposite inner cushion.
        yaw = (5 if apple else 9) * side * pi / 180
        R = np.array([[cos(yaw), 0, sin(yaw)], [0, 1, 0], [-sin(yaw), 0, cos(yaw)]])
        u, v, n = [R @ k for k in (u, v, n)]
        ctr = np.array([side * (54.7 if apple else 61), -44 if apple else -47, 0])

        def pos(a, b, c):
            return ctr + u * a + v * b + n * c

        ru = 40.9 if apple else 41 if xm6 else 40
        rv = 47.5 if apple else 49 if xm6 else 50
        exp = 0.65 if apple else 0.89 if xm6 else 0.93
        skew = 0.002 if apple else 0.065 if xm6 else 0.09
        prof = [
            (0, 0, 18.4),
            (0.3, 0.3, 18.25),
            (0.56, 0.56, 17.4),
            (0.76, 0.76, 15.7),
            (0.90, 0.9, 13.0),
            (0.962, 0.962, 9.2),
            (0.99, 0.99, 5.5),
            (1, 1, 1.8),
            (0.995, 0.995, -1.2),
        ]
        if not apple:
            # XM5's flatter central touch disk flows through a long bevel. XM6 has a rounder shoulder.
            prof = (
                [
                    (0, 0, 19),
                    (0.39, 0.39, 19),
                    (0.61, 0.61, 18.8),
                    (0.69, 0.70, 18.5),
                    (0.73, 0.76, 17.4),
                    (0.87, 0.88, 12.5),
                    (0.96, 0.96, 7.4),
                    (1, 1, 2),
                    (0.995, 0.995, -1.8),
                ]
                if not xm6
                else [
                    (0, 0, 18.8),
                    (0.35, 0.35, 18.8),
                    (0.61, 0.61, 18.5),
                    (0.72, 0.73, 17.4),
                    (0.84, 0.84, 14.7),
                    (0.965, 0.965, 7.6),
                    (1, 1, 2),
                    (0.99, 0.99, -2),
                ]
            )
        section(
            obj("Sculpted outer cup", body),
            pos,
            [(ru * a, rv * b, w) for a, b, w in prof],
            exp,
            skew,
        )
        section(
            obj("Housing division", edge),
            pos,
            [
                (ru * 0.987, rv * 0.987, -1.2),
                (ru, rv, -1.9),
                (ru * 0.986, rv * 0.986, -3),
            ],
            exp,
            skew,
        )
        # Pad rolls inward to a physically open ear cavity. The cloth driver screen lies at the back.
        inner_u = 23 if apple else 22.4
        inner_v = 31 if apple else 31
        padprof = [
            (ru * 0.95, rv * 0.96, -2.7),
            (ru, rv, -3.7),
            (ru * 1.008, rv, -6),
            (ru * 0.995, rv * 0.989, -12),
            (ru * 0.957, rv * 0.962, -17.6),
            (ru * 0.87, rv * 0.90, -21),
            (inner_u + 4, inner_v + 4, -22.5),
            (inner_u + 1, inner_v + 1, -21.4),
            (inner_u, inner_v, -19),
            (inner_u - 0.2, inner_v, -14),
            (inner_u - 0.6, inner_v - 1, -7),
        ]
        section(obj("Rolled ear cushion", pad), pos, padprof, exp, skew * 0.8)
        section(
            obj("Cushion outer welt", pad_trim),
            pos,
            [(ru, rv, -4), (ru * 1.013, rv * 1.006, -4.5), (ru * 1.006, rv, -5.25)],
            exp,
            skew,
        )
        if apple:
            # Knit seams sink into the cushion as they pass around the rounded outer edge.
            for angle in np.linspace(0, 2 * pi, 104, endpoint=False):
                strip = []
                for k, (r, h, w) in enumerate(padprof[2:8]):
                    a = angle + k * 0.0025
                    strip.append(
                        pos(
                            (r + 0.04) * signpow(cos(a), exp),
                            (h + 0.04) * signpow(sin(a), exp),
                            w,
                        )
                    )
                tube(
                    obj("Cushion textile ribs", mesh_thread),
                    strip,
                    0.12,
                    0.12,
                    reference=n,
                    segments=4,
                )
        section(
            obj("Recessed driver cloth", lining),
            pos,
            [
                (inner_u + 2.4, inner_v + 2.4, -6.4),
                (inner_u * 0.75, inner_v * 0.75, -6.7),
                (inner_u * 0.35, inner_v * 0.35, -7),
                (0, 0, -7.1),
            ],
            exp,
            skew * 0.8,
        )
        for y in np.arange(-24, 24, 2):
            extent = inner_u * 0.9 * np.sqrt(max(0, 1 - (y / (inner_v * 0.91)) ** 2))
            if extent > 1:
                tube(
                    obj("Inner acoustic weave", mesh_thread),
                    [pos(-extent, y, -7.2), pos(0, y, -7.5), pos(extent, y, -7.2)],
                    0.105,
                    0.10,
                    reference=n,
                    segments=4,
                )
        if apple:
            # Distinguishing R / L inside the acoustic mesh.
            paths = (
                ([(-3, 5), (-3, -5), (3, -5)],)
                if letter == "L"
                else (
                    [(-3, -5), (-3, 5), (1, 5), (3, 3), (3, 1), (1, -1), (-3, -1)],
                    [(0, -1), (4, -5)],
                )
            )
            for path in paths:
                tube(
                    obj("Woven side mark", marker),
                    [pos(-a, b, -7.7) for a, b in path],
                    0.48,
                    0.5,
                    reference=n,
                    segments=6,
                )
        # Upper hinges are at the outer front of the cups, independently from their padded surfaces.
        q = np.array([side * radius * sin(1.53), yc + radius * cos(1.53), 0])
        mount = pos(0, rv * 0.82, 7 if apple else 13)
        if apple:
            transition = np.array([side * 74.4, 18, 0])
            tube(
                obj("Headband lower shroud", band), [q, transition], 4.5, 4, segments=18
            )
            tube(
                obj("Exposed telescoping steel rod", rail),
                cubic(
                    transition,
                    transition + [0, -4, 0],
                    mount + [0, 15, 0],
                    mount + [0, 3, 0],
                ),
                2.35,
                2.35,
                segments=18,
            )
            ellipsoid(
                obj("Swivelling bearing", edge),
                mount,
                XYZ,
                [5.5, 5.5, 5.5],
                segments=26,
                belts=12,
            )
            if letter == "R":
                # Crown on top/rear and an oblong listening-mode pushbutton on the opposing top shoulder.
                crown = pos(16, rv * 0.91, 7)
                tube(
                    obj("Digital Crown knurled knob", body),
                    [crown, crown + v * 3.0],
                    5.7,
                    5.7,
                    reference=u,
                    segments=42,
                )
                for a in np.linspace(0, 2 * pi, 34, endpoint=False):
                    k = crown + 5.63 * (u * cos(a) + n * sin(a))
                    tube(
                        obj("Digital Crown milling", edge),
                        [k + v * 0.4, k + v * 2.65],
                        0.19,
                        0.19,
                        reference=u,
                        segments=4,
                    )
                button = pos(-14, rv * 0.93, 6)
                planar(
                    obj("Listening-mode button", body),
                    capsule(-5.2, -2, 5.2, 2, 1.8),
                    button,
                    u,
                    n * -1,
                    1.05,
                )
        else:
            s1 = np.array([side * radius * 0.994, 11 if xm6 else 10, 0])
            tube(obj("Metal slider tube", rail), [q, s1], 3.1, 3.3, segments=18)
            if xm6:
                hinge = np.array([side * (radius + 0.5), 4.2, 0])
                tube(
                    obj("Folding hinge barrel", rail),
                    [hinge + [0, 0, -5], hinge + [0, 0, 5]],
                    3.95,
                    3.95,
                    reference=[1, 0, 0],
                    segments=28,
                )
                tube(
                    obj("Reinforced hinge bridge", body),
                    cubic(s1, s1 + [0, -3, 0], hinge + [side * 0.9, -1.4, 0], mount),
                    5,
                    3.6,
                    segments=18,
                    exponent=0.67,
                )
                for t in [-1, 1]:
                    dot = hinge + [0, 0, t * 5.1]
                    planar(
                        obj("Hinge axle end", edge),
                        Point(0, 0).buffer(1.8),
                        dot,
                        [1, 0, 0],
                        [0, t, 0],
                    )
            else:
                tube(
                    obj("Stepless slider swivel", body),
                    cubic(s1, s1 + [0, -3, 0], mount + [side * 2.8, 4, 0], mount),
                    4.4,
                    3.8,
                    segments=18,
                    exponent=0.78,
                )
            # Printed wordmark sits on the little swivel column, facing the outside of each cup.
            center = (s1 + mount) / 2 + n * 4.65
            us = u * 5.8
            vs = v * 1.28
            decal(
                obj("Pivot SONY mark", logo),
                [
                    center - us + vs,
                    center - us - vs,
                    center + us - vs,
                    center + us + vs,
                ],
            )
        # small microphone ports follow the compound outer shell on its perimeter.
        for k, (a, h) in enumerate(
            [(-0.73, 0.58), (0.73, 0.58), (-0.75, -0.58), (0.75, -0.58)]
        ):
            p = pos(a * ru, h * rv, 10 if apple else 9.2)
            outward = unit(n * 0.7 + u * a * 0.66 + v * h * 0.66)
            axis = unit(u - a * 0.55 * outward)
            axis = unit(axis - outward * np.dot(axis, outward))
            cross = unit(np.cross(outward, axis))
            aperture = capsule(-2.65, -0.7, 2.65, 0.7, 0.62)
            planar(
                obj("Acoustic microphone ports", holes), aperture, p, axis, cross, 0.16
            )
        # The bottom rim controls follow the physical units, right USB-C and left analogue jack.
        base = pos(0, -rv * 0.988, 1.5)
        if letter == "R":
            oval = capsule(-4.7, -1.72, 4.7, 1.72, 1.5)
            planar(
                obj("USB-C charging socket", edge), oval.buffer(0.4), base, u, n, 0.2
            )
            planar(obj("USB-C receptacle", holes), oval, base - v * 0.24, u, n, 0.27)
            planar(
                obj("USB-C tongue", rail),
                capsule(-2.9, -0.35, 2.9, 0.35, 0.27),
                base - v * 0.58,
                u,
                n,
                0.08,
            )
        elif not apple:
            planar(
                obj("3.5 mm jack", holes), Point(0, 0).buffer(2.05), base, u, n, 0.23
            )
            for i in [-1, 1]:
                bp = pos(i * 11, -rv * 0.958, 1.4)
                shp = (
                    Point(0, 0).buffer(2.7)
                    if xm6 and i < 0
                    else capsule(-3.8, -1.32, 3.8, 1.32, 1.1)
                )
                planar(obj("Power and NC-AMB controls", edge), shp, bp, u, n, 0.66)
        if apple:
            centre = pos(11, 15, -7.5)
            planar(
                obj("Wear sensor", optic), Point(0, 0).buffer(2.3), centre, u, -v, 0.24
            )
    title = {
        "xm5": "Sony WH-1000XM5 · Platinum Silver",
        "xm6": "Sony WH-1000XM6 · Black",
        "max": "Apple AirPods Max 2 · Midnight",
    }[kind]
    filename = {
        "xm5": "headphone-sony-wh-1000xm5",
        "xm6": "headphone-sony-wh-1000xm6",
        "max": "device-airpods-max-2",
    }[kind]
    if apple:
        # Match Apple's measured overall envelope with cushions installed.
        vertices = np.array(
            [
                v[:3]
                for group in m.groups.values()
                for prim in group.values()
                for v in prim.vertices
            ]
        )
        scale = (np.array([168.6, 187.3, 83.4]) / np.ptp(vertices, axis=0)).tolist()
        for group in m.groups:
            m.transforms[group] = {"scale": scale}
    m.write(
        OUT / (filename + ".glb"),
        title=title,
        credit="Original, hand-parameterized fan exhibit by SEKAI / 00. Product design: "
        + ("Apple." if apple else "Sony."),
        metres_per_unit=0.001,
    )


def airpods_pro():
    from shapely.geometry import Polygon
    from gltf_mesh import plate

    m = Model()

    def mat(n, c, metal=0, rough=0.47):
        return m.material(n, c, metal, rough)

    def mesh(n, ma):
        return m.groups[n][ma]

    porcelain = mat("Gloss white polycarbonate", "f1f2f6", 0.035, 0.21)
    trim = mat("Pearlescent case lip", "e9e9ed", 0.06, 0.31)
    inner = mat("Charging-well ceramic", "dddee4", 0.05, 0.32)
    silicone = mat("Soft white silicone ear tips", "eeedf0", 0, 0.61)
    meshblack = mat("Dark acoustic screen", "222428", 0.22, 0.57)
    wire = mat("Microphone grille wires", "53555a", 0.50, 0.42)
    alloy = mat("Polished charge contacts", "c1c1c4", 0.8, 0.24)
    hinge = mat("Bead-blasted hinge", "a4a5aa", 0.67, 0.39)
    black = mat("Socket interior", "34353b", 0.14, 0.68)
    textmat = mat("Direction marks", "a2a3a7", 0, 0.58)
    led = mat("Green charge indicator", "5bd78b", 0.02, 0.42)
    top = -5

    # On the unopened object the base plus 14.7 mm lid equals Apple's 47.2 mm published height.
    def body_map(a, b, w):
        return (a, top + w, -b)

    section(
        mesh("MagSafe lower housing", porcelain),
        body_map,
        [
            (31.1, 10.9, 0),
            (31.1, 10.9, -3),
            (31.0, 10.85, -18),
            (30.7, 10.64, -22),
            (29.8, 10.2, -25.7),
            (28.25, 9.47, -28.6),
            (25.8, 8.6, -30.75),
            (22.4, 7.5, -32.05),
            (18.4, 6, -32.5),
            (0, 0, -32.5),
        ],
        0.52,
        segments=96,
    )
    ang = 109 * pi / 180

    def lid(x, y, z):
        return np.array(
            [
                x,
                top + y * cos(ang) + (z + 9.2) * sin(ang),
                -9.2 - y * sin(ang) + (z + 9.2) * cos(ang),
            ]
        )

    def lid_map(a, b, w):
        return lid(a, w, -b)

    section(
        mesh("Open lid · curved outside", porcelain),
        lid_map,
        [
            (0, 0, 14.7),
            (18, 5, 14.5),
            (24, 7.3, 13.9),
            (27.6, 9.0, 12.1),
            (29.8, 10, 9.2),
            (30.7, 10.6, 6),
            (31.1, 10.88, 2.3),
            (31.1, 10.9, 0.3),
        ],
        0.52,
        segments=96,
    )

    def profile(w, h, exp=0.56):
        return [
            (w * signpow(cos(a), exp), h * signpow(sin(a), exp))
            for a in np.linspace(0, 2 * pi, 96, endpoint=False)
        ]

    perimeter = Polygon(profile(31.1, 10.9, 0.52))
    # Cut genuine paired pockets from both horizontal faces; wall sections converge on the charging contacts.
    holeset = []
    for side in [-1, 1]:
        contour = [
            (side * 15.0 + x * (1 + 0.09 * z / 7.7), z)
            for x, z in profile(12, 7.6, 0.72)
        ]
        holeset.append(Polygon(contour))
    cut = perimeter
    for shape in holeset:
        cut = cut.difference(shape)
    plate(
        mesh("Case mouth and latch lip", trim),
        cut,
        0,
        0.2,
        axes=lambda x, z, d: (x, top + d, -z),
    )
    plate(
        mesh("Lid inside lip", trim), cut, -0.3, 0, axes=lambda x, z, d: lid(x, -d, z)
    )
    for side, shape in zip([-1, 1], holeset):
        name = "L" if side < 0 else "R"
        for inlid in [False, True]:
            rows = []
            for s, w in (
                [
                    (1, 0.18),
                    (1, -0.7),
                    (0.97, -2.2),
                    (0.81, -5),
                    (0.49, -8.1),
                    (0.29, -13),
                    (0.24, -21),
                    (0.02, -22),
                ]
                if not inlid
                else [
                    (1, 0),
                    (0.99, 1),
                    (0.94, 3),
                    (0.75, 5.4),
                    (0.4, 7.0),
                    (0.01, 7.3),
                ]
            ):
                row = []
                for x, z in list(shape.exterior.coords)[:-1]:
                    x = side * 15 + (x - side * 15) * s
                    z = z * s
                    row.append(lid(x, w, z) if inlid else (x, top + w, -z))
                rows.append(row)
            grid(
                mesh(
                    name + " · " + ("lid recess" if inlid else "charging well"), inner
                ),
                rows,
                reverse=True,
                cap=False,
            )
        for z in [-1, 1]:
            ellipsoid(
                mesh(name + " · case contacts", alloy),
                (side * 15, top - 21, z),
                XYZ,
                (0.9, 0.45, 0.5),
                segments=16,
                belts=6,
            )
    # Five metal knuckles interlock the two shell parts at the rear.
    for i, (a, b) in enumerate(
        [(-13, -6.8), (-6.6, -2.3), (-2.1, 2.1), (2.3, 6.6), (6.8, 13)]
    ):
        tube(
            mesh("Hinge knuckles", hinge if i % 2 else alloy),
            [(a, top - 0.2, -9.5), (b, top - 0.2, -9.5)],
            1.23,
            1.23,
            segments=20,
        )
    ledpos = np.array([0, top - 6.5, 10.92])
    planar(
        mesh("Status LED", led),
        Point(0, 0).buffer(0.69),
        ledpos,
        (1, 0, 0),
        (0, 1, 0),
        0.065,
    )
    bottom = np.array([0, top - 32.5, 0])
    bx, by = [1, 0, 0], [0, 0, 1]
    port = capsule(-4.55, -1.55, 4.55, 1.55, 1.4)
    planar(mesh("USB-C surround", alloy), port.buffer(0.3), bottom, bx, by, 0.08)
    planar(mesh("USB-C receptacle", black), port, bottom - [0, 0.1, 0], bx, by, 0.09)
    planar(
        mesh("USB-C tongue", alloy),
        capsule(-2.9, -0.25, 2.9, 0.25, 0.22),
        bottom - [0, 0.22, 0],
        bx,
        by,
        0.06,
    )
    for x in [-14, -12.1, -10.2, 10.2, 12.1, 14]:
        planar(
            mesh("Case speaker grille", black),
            Point(0, 0).buffer(0.45),
            [x, top - 32.5, 0],
            bx,
            by,
            0.10,
        )
    # Flush lanyard eyelets pierce the case's right edge.
    for y in [-14, -19.1]:
        planar(
            mesh("Lanyard attachments", alloy),
            capsule(-1.7, -2.1, 1.7, 2.1, 1.5),
            [31.06, y, 0],
            [0, 0, -1],
            [0, 1, 0],
            0.11,
        )
        planar(
            mesh("Lanyard eye interiors", black),
            capsule(-0.9, -1.35, 0.9, 1.35, 0.8),
            [31.19, y, 0],
            [0, 0, -1],
            [0, 1, 0],
            0.06,
        )
    for side in [-1, 1]:
        letter = "L" if side < 0 else "R"

        def obj(label, ma):
            return mesh(letter + " · " + label, ma)

        # Each loose bud is posed independently, its oval nozzle looking inward and forward.
        c = np.array([side * 16, 25 if side > 0 else 10, 1.8])
        n = unit([-side * 0.69, -0.18, 0.70])
        u = unit(np.cross([0, 1, 0], n))
        v = unit(np.cross(n, u))

        def pos(x, y, w):
            return c + u * x + v * y + n * w

        shell_profile = [
            (0, 0, 8.6),
            (5.2, 5.2, 7.7),
            (7.6, 7.6, 5.6),
            (8.9, 8.5, 2.1),
            (9.05, 8.35, -1.1),
            (8.6, 8.1, -3.8),
            (7.1, 7.2, -6.4),
            (4.5, 5.0, -8.0),
            (0, 0, -9.15),
        ]
        section(
            obj("Freeform earbud shell", porcelain),
            pos,
            shell_profile,
            0.93,
            segments=60,
        )
        # The drive nozzle is a raised elliptical flange supporting a bell-shaped, truly open silicone tip.
        section(
            obj("Nozzle attachment collar", trim),
            pos,
            [(4.8, 4.45, 7.1), (5.0, 4.65, 8.25), (4.6, 4.25, 9.35)],
            0.96,
            reverse=True,
            segments=48,
        )
        section(
            obj("Hollow silicone bell", silicone),
            pos,
            [
                (4.85, 4.5, 7.4),
                (6.0, 5.7, 7.65),
                (6.9, 6.55, 8.55),
                (7.15, 6.75, 10.0),
                (6.85, 6.40, 11.8),
                (5.7, 5.2, 13.15),
                (4.4, 4.0, 13.9),
                (3.3, 3.05, 13.9),
                (2.75, 2.62, 13.3),
                (2.60, 2.42, 12.25),
                (2.62, 2.46, 10.0),
            ],
            0.94,
            reverse=True,
            segments=54,
        )
        section(
            obj("Recessed nozzle mesh", meshblack),
            pos,
            [(0, 0, 10.03), (2.64, 2.46, 10.04)],
            1,
            segments=42,
        )
        for y in np.arange(-2.15, 2.16, 0.28):
            ex = 2.5 * np.sqrt(max(0, 1 - (y / 2.46) ** 2))
            tube(
                obj("Nozzle wire grille", wire),
                [pos(-ex, y, 10.1), pos(ex, y, 10.1)],
                0.045,
                0.045,
                reference=n,
                segments=4,
            )
        for x in np.arange(-2.28, 2.29, 0.31):
            ey = 2.4 * np.sqrt(max(0, 1 - (x / 2.64) ** 2))
            tube(
                obj("Nozzle wire grille", wire),
                [pos(x, -ey, 10.15), pos(x, ey, 10.15)],
                0.045,
                0.045,
                reference=n,
                segments=4,
            )
        # Smooth stems widen into the housing and flatten towards the polished charging pads.
        bottom = c + np.array([side * 1.7, -22.1, -2.6])
        start = c + np.array([side * 1.25, -1.8, -2.8])
        steps = np.linspace(0, 1, 22)
        path = cubic(
            start,
            start + [side * 0.5, -5.5, -0.6],
            bottom + [0, 6.2, 0],
            bottom,
            n=len(steps),
        )
        width = np.interp(
            steps, [0, 0.18, 0.65, 0.90, 0.96, 1], [4, 3.43, 3.28, 3.21, 3.18, 2.65]
        )
        tube(
            obj("Touch control stem", porcelain),
            path,
            width * 1.05,
            width,
            segments=36,
            exponent=0.76,
        )
        ellipsoid(
            obj("Stem contact face", alloy),
            bottom + [0, -0.10, 0],
            XYZ,
            [2.65, 0.77, 2.25],
            segments=36,
            belts=12,
        )
        # Top exterior vent and rear heart-rate/skin sensor insets on the compound bulb.
        for i, (aa, bb, w, rw, rh) in enumerate(
            [
                (side * 0.67, 0.73, 0.6, 2.24, 1.36),
                (-side * 0.67, 0.70, -3.2, 1.63, 1.09),
            ]
        ):
            # Lay the inlay on the same curved parameterization as the earbud surface.
            profile = np.array(list(reversed(shell_profile)))
            rows = []
            for radius in np.linspace(0, 1, 5):
                ring = []
                for a in np.linspace(0, 2 * pi, 40, endpoint=False):
                    angle = np.arctan2(bb, aa) + radius * sin(a) * rh / 8.6
                    along = w + rw * radius * cos(a)
                    rx = np.interp(along, profile[:, 2], profile[:, 0])
                    ry = np.interp(along, profile[:, 2], profile[:, 1])
                    ring.append(
                        pos(
                            (rx + 0.085) * signpow(cos(angle), 0.93),
                            (ry + 0.085) * signpow(sin(angle), 0.93),
                            along,
                        )
                    )
                rows.append(ring)
            grid(
                obj("Acoustic vent" if not i else "Skin sensor", meshblack),
                rows,
                reverse=True,
            )
        signpos = bottom + [0, 5.0, 3.52]
        paths = (
            ([(-0.65, 0.95), (-0.65, -0.95), (0.60, -0.95)],)
            if side < 0
            else (
                [
                    (-0.65, -0.95),
                    (-0.65, 0.95),
                    (0.25, 0.95),
                    (0.62, 0.60),
                    (0.62, 0.17),
                    (0.24, -0.13),
                    (-0.64, -0.13),
                ],
                [(0.04, -0.13), (0.69, -0.95)],
            )
        )
        for p in paths:
            tube(
                obj("L/R stem print", textmat),
                [signpos + [a, b, 0] for a, b in p],
                0.085,
                0.085,
                reference=(0, 0, 1),
                segments=5,
            )
    m.write(
        OUT / "device-airpods-pro-3.glb",
        title="Apple AirPods Pro 3 · MagSafe charging case",
        credit="Original fan-modeled exterior by SEKAI / 00. Product design: Apple.",
        metres_per_unit=0.001,
    )


if __name__ == "__main__":
    for kind in ["max", "xm5", "xm6"]:
        overhead(kind)
    airpods_pro()
