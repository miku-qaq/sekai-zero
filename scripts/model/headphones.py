"""Self-built exterior models for the four recorded headphones. Run with the model venv."""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import Point

from gltf_mesh import Model, decal
from sony_xm5 import driver_scrim as xm5_scrim, headband as xm5_headband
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
        0.28 if kind == "xm5" else 0.74,
        0.47 if kind == "xm5" else 0.25,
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
            return np.array(
                [
                    (radius - sag) * sin(t),
                    yc + (radius - sag) * cos(t),
                    across * half_width,
                ]
            )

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
                [canopy(t, 1) for t in stem_t],
                4.48,
                4.02,
                segments=18,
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
                    tube(
                        part("Bias knit canopy", yarn),
                        stitch,
                        0.31,
                        0.29,
                        reference=(0, 1, 0),
                        segments=5,
                    )
        for side in [-1, 1]:
            t = side * panel_end
            tube(
                part("Bound canopy hem", band),
                [canopy(t, v) for v in np.linspace(-1, 1, 19)],
                1.1,
                1.1,
                reference=(0, 1, 0),
                segments=10,
            )
    elif xm6:
        width, depth = 12.7, 5.4
        arch = [[radius * sin(t), yc + radius * cos(t), 0] for t in theta]
        widths = width * (0.66 + 0.34 * np.cos(theta))
        tube(
            part("Continuous padded headband", band),
            arch,
            widths,
            depth * (0.86 + 0.14 * np.cos(theta)),
            segments=28,
            exponent=0.84,
        )
        for side in [-1, 1]:
            seam = [
                [radius * sin(t) * 0.987, yc + radius * cos(t) * 0.987, s * (w - 0.45)]
                for t, w, s in zip(theta, widths, [side] * len(theta))
            ]
            tube(part("Headband piping", pad_trim), seam, 0.30, 0.42, segments=6)
    else:
        xm5_headband(m, radius, yc, band, pad_trim, body, edge)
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
        if apple:
            section(
                obj("Sculpted outer cup", body),
                pos,
                [(ru * a, rv * b, w) for a, b, w in prof],
                exp,
                skew,
            )
        else:
            # The touch panel is circular even though the shell below it is oval.
            # The outer mould starts at that same circular tangent and gradually
            # picks up the asymmetric profile of the ear cushion at the socket.
            panel = mat(
                "Touch-control satin finish",
                "262629" if xm6 else "bcbab2",
                0.035,
                0.42 if xm6 else 0.49,
            )
            radius_panel = 27.85 if xm6 else 26.64
            section(
                obj("Circular touch panel", panel),
                pos,
                [
                    (0, 0, 19.12),
                    (radius_panel * 0.75, radius_panel * 0.75, 19.06),
                    (radius_panel - 0.38, radius_panel - 0.38, 18.98),
                    (radius_panel, radius_panel, 18.76),
                ],
                1.0,
                segments=96,
            )
            shell_rows = []
            for ratio, height, mix in [
                (0, 18.76, 0),
                (0.14, 18.14, 0.15),
                (0.37, 15.58, 0.43),
                (0.62, 12.40, 0.68),
                (0.83, 9.34, 0.87),
                (0.96, 6.10, 0.98),
                (1, 2, 1),
                (0.993, -1.8, 1),
            ]:
                row = []
                for a in np.linspace(0, 2 * pi, 96, endpoint=False):
                    angle_exp = 1.0 + mix * (exp - 1.0)
                    sx, sy = signpow(cos(a), angle_exp), signpow(sin(a), angle_exp)
                    rx, ry = (
                        radius_panel + (ru - radius_panel) * ratio,
                        radius_panel + (rv - radius_panel) * ratio,
                    )
                    row.append(pos(rx * sx * (1 + mix * skew * sy), ry * sy, height))
                shell_rows.append(row)
            grid(obj("Sculpted touch surround", body), shell_rows)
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

        def cushion_point(r, h, w, angle):
            # The foam rests on the jaw at the bottom. Its opening sits forward
            # of the shell centre and the leather gathers around the inside lip.
            ca, sa = cos(angle), sin(angle)
            weight = np.clip((-w - 4) / 17, 0, 1)
            push = weight * (1.3 - 2.8 * ca + 1.7 * sa)
            lower = max(0.0, -sa)
            ruched = 0.0
            if not apple:
                count = 21 if xm6 else 16
                wave = (
                    count * angle
                    + 1.3 * sin(3 * angle)
                    + 0.9 * sin(5 * angle)
                    + w * 0.085
                )
                # Shallow, tapering gathers in the compression zone, not a corrugated ring.
                inner_weight = np.exp(-(((r - inner_u - 5.3) / 7) ** 2))
                ruched = (1 + cos(wave)) ** 3 / 8 * inner_weight * (0.40 + 0.94 * lower)
            return pos(
                (r - ruched) * signpow(ca, exp) * (1 + skew * 0.8 * signpow(sa, exp))
                - 1.9 * weight,
                (h - ruched) * signpow(sa, exp) + weight * 0.9,
                w + push + ruched * 0.60,
            )

        angles = np.linspace(0, 2 * pi, 144, endpoint=False)
        grid(
            obj("Contoured memory-foam cushion", pad),
            [[cushion_point(r, h, w, a) for a in angles] for r, h, w in padprof],
        )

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
                    strip.append(cushion_point(r + 0.08, h + 0.08, w, a))
                tube(
                    obj("Cushion textile ribs", mesh_thread),
                    strip,
                    0.12,
                    0.12,
                    reference=n,
                    segments=4,
                )
        if kind == "xm5":
            xm5_scrim(m, letter, pos, u, v, n, ART)
        else:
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
                extent = (
                    inner_u * 0.9 * np.sqrt(max(0, 1 - (y / (inner_v * 0.91)) ** 2))
                )
                if extent > 1:
                    tube(
                        obj("Inner acoustic weave", mesh_thread),
                        [pos(-extent, y, -7.2), pos(0, y, -7.5), pos(extent, y, -7.2)],
                        0.105,
                        0.10,
                        reference=n,
                        segments=4,
                    )
            for column in np.arange(
                -inner_u * 0.83, inner_u * 0.84, 1.35 if apple else 1.65
            ):
                height = (
                    inner_v
                    * 0.84
                    * np.sqrt(max(0.0, 1 - (column / (inner_u * 0.9)) ** 2))
                )
                stitch = [
                    pos(column + 0.055 * sin(t * 8), t * height, -7.72 + 0.18 * t * t)
                    for t in np.linspace(-1, 1, 17)
                ]
                tube(
                    obj("Driver scrim warp", mesh_thread),
                    stitch,
                    0.085,
                    0.065,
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
        mount = pos(0, rv * (0.937 if apple else 0.82), 7 if apple else 13)
        if kind == "xm5":
            # The swivel overlaps the upper shell. Its wordmark follows the
            # exposed outer face all the way down to the flattened toe.
            mount = pos(0, rv * 0.67, 17.2)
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
                (u, v, n),
                [4.55, 3.7, 4.6],
                segments=26,
                belts=12,
            )
            # The telescoping rod ends in two visible steel sleeves over a
            # low elastomer gimbal which follows the upper shoulder of the cup.
            tube(
                obj("Telescoping stop", rail),
                [transition + [0, 0.35, 0], transition + [0, -1.55, 0]],
                3.88,
                3.88,
                segments=36,
            )
            tube(
                obj("Ball joint ferrule", rail),
                [mount + [0, 1.28, 0], mount + [0, 3.85, 0]],
                2.93,
                2.93,
                segments=32,
            )
            if letter == "R":
                # Crown on top/rear and an oblong listening-mode pushbutton on the opposing top shoulder.
                crown = pos(16, rv * 0.965, 6.3)
                tube(
                    obj("Crown compression seal", edge),
                    [crown - v * 1.5, crown + v * 0.25],
                    5.14,
                    5.14,
                    reference=u,
                    segments=40,
                )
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
                button = pos(-14, rv * 0.963, 6)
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
            tube(
                obj("Metal slider tube", rail),
                [q, s1],
                3.1,
                3.3,
                segments=18 if xm6 else 36,
            )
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
                stem = cubic(
                    s1, s1 + [0, -3, 0], hinge + [side * 0.9, -1.4, 0], mount, n=34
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
                stem = cubic(
                    s1, s1 + [0, -3, 0], mount + [side * 2.8, 4, 0], mount, n=34
                )
            if xm6:
                width, depth, power = (
                    np.full(len(stem), 5.0),
                    np.full(len(stem), 3.6),
                    0.67,
                )
            else:
                power = 0.70
                lengths = np.linspace(0, 1, len(stem))
                width = 5.25 * np.interp(
                    lengths, [0, 0.14, 0.90, 0.97, 1], [0.74, 0.86, 1, 0.96, 0.82]
                )
                depth = 3.65 * np.interp(
                    lengths, [0, 0.18, 0.92, 1], [0.92, 1, 1, 0.76]
                )
            tube(
                obj("Pivot stem", body), stem, width, depth, segments=32, exponent=power
            )
            # The lower stem seats in a separate rotating collar. On the XM6
            # the fork leaves a visible gap either side of the transverse pin.
            section(
                obj("Swivel cup ferrule", edge),
                lambda a, b, w: mount + u * a + n * b + v * w,
                [
                    (5.55, 5.05, -2.25),
                    (6.45, 5.60, -1.6),
                    (6.55, 5.7, -0.32),
                    (6.28, 5.42, 0.28),
                    (4.40, 4.10, 0.28),
                ],
                0.79,
                reverse=True,
            )
            if xm6:
                for tip in (-1, 1):
                    a = hinge + [0, 0, tip * 3.8]
                    path = cubic(
                        a,
                        a + [0, 2.5, tip * 0.4],
                        s1 + [0, -1, tip * 4],
                        s1 + [0, 1.5, tip * 3.65],
                        n=12,
                    )
                    tube(
                        obj("Fold clevis cheek", body),
                        path,
                        1.25,
                        2.9,
                        reference=(0, 0, 1),
                        segments=14,
                        exponent=0.74,
                    )
            else:
                section(
                    obj("Stepless slider seal", edge),
                    lambda a, b, w: s1 + u * a + n * b + v * w,
                    [
                        (3.53, 3.30, -0.35),
                        (3.83, 3.70, 0),
                        (3.75, 3.60, 1.05),
                        (3.15, 3.05, 1.28),
                    ],
                    0.85,
                    reverse=True,
                )
            # Wrap the lettering along the pivot itself. A flat label through
            # the middle of the round stem leaves only the S and Y visible.
            axis = unit(np.gradient(stem, axis=0))
            across = unit(XYZ[2] - axis * axis[:, 2:3])
            outward = np.cross(across, axis) * side
            first, last = (18, 31) if xm6 else (8, 28)
            for j in range(first, last):

                def surface(k, x):
                    y = depth[k] * (1 - (abs(x) / width[k]) ** (2 / power)) ** (
                        power / 2
                    )
                    return stem[k] + across[k] * x * side + outward[k] * (y + 0.052)

                start = (j - first) / (last - first)
                end = (j + 1 - first) / (last - first)
                decal(
                    obj("Pivot SONY mark", logo),
                    [
                        surface(j, -0.83),
                        surface(j, 0.83),
                        surface(j + 1, 0.83),
                        surface(j + 1, -0.83),
                    ],
                    [(start, 0), (start, 1), (end, 1), (end, 0)],
                )
        # Acoustic ports lie on the outer shoulder. Use the cup meridian to
        # derive the centre, tangent and local slope of each short grille.
        for i in (-1, 1):
            for j in (-1, 1):
                angle = np.arctan2(j * 0.58, i * 0.73)
                if apple:

                    def sample(a, w):
                        rx, ry = (
                            0.90 + (0.962 - 0.90) * (13.0 - w) / 3.8,
                            0.90 + (0.962 - 0.90) * (13.0 - w) / 3.8,
                        )
                        return pos(
                            ru * rx * signpow(cos(a), exp),
                            rv * ry * signpow(sin(a), exp),
                            w,
                        )

                    w = 10.9
                else:

                    def sample(a, w):
                        blend = (12.4 - w) / 3.06
                        mix = 0.68 + 0.19 * blend
                        frac = 0.62 + 0.21 * blend
                        t = 1.0 + mix * (exp - 1)
                        x = signpow(cos(a), t)
                        y = signpow(sin(a), t)
                        return pos(
                            (radius_panel + (ru - radius_panel) * frac)
                            * x
                            * (1 + mix * skew * y),
                            (radius_panel + (rv - radius_panel) * frac) * y,
                            w,
                        )

                    w = 10.9
                tangent = unit(sample(angle + 0.002, w) - sample(angle - 0.002, w))
                slope = unit(sample(angle, w + 0.01) - sample(angle, w - 0.01))
                normal = unit(np.cross(tangent, slope))
                cross = np.cross(normal, tangent)
                centre = sample(angle, w) + normal * 0.10
                aperture = capsule(-2.65, -0.68, 2.65, 0.68, 0.62)
                planar(
                    obj("Acoustic microphone ports", holes),
                    aperture,
                    centre,
                    tangent,
                    cross,
                    0.11,
                )
                for k in range(-5, 6):
                    point = centre + k * 0.39 * tangent + normal * 0.14
                    tube(
                        obj("Microphone windscreen", mesh_thread),
                        [point - cross * 0.48, point + cross * 0.48],
                        0.058,
                        0.06,
                        reference=normal,
                        segments=5,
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
            # The nozzle rises at an angle from the ear-facing shoulder.
            # Keep shell, sensors, wax guard and tip on one smoothly swept axis.
            turn = np.clip((w + 5.5) / 16.0, 0, 1)
            return (
                c
                + u * (x + side * 1.28 * turn * turn)
                + v * (y + 2.35 * turn * turn)
                + n * w
            )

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
        # A shallow, moulded flat on the outside of the stem is the squeeze
        # surface. Its tapered ends merge back into the stem's elliptical skin.
        squeeze = [
            np.asarray(point) + [side * (2.89 + 0.34 * sin(pi * t)), 0, 0.18]
            for t, point in zip(steps[5:17], path[5:17])
        ]
        pad_width = 0.58 + 0.68 * np.sin(np.linspace(0, pi, len(squeeze)))
        tube(
            obj("Stem squeeze flat", porcelain),
            squeeze,
            pad_width,
            0.50,
            reference=(0, 0, 1),
            segments=16,
            exponent=0.65,
        )
        # Insulating separation across the spring-contact foot.
        line = [
            bottom + [x, -0.82 + 0.05 * x * x, 0] for x in np.linspace(-2.05, 2.05, 13)
        ]
        tube(
            obj("Charging contact insulator", trim),
            line,
            0.15,
            0.10,
            reference=(0, 0, 1),
            segments=7,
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

            def inlay(s, t, lift):
                angle = np.arctan2(bb, aa) + t * rh / 8.6
                along = w + rw * s
                rx = np.interp(along, profile[:, 2], profile[:, 0])
                ry = np.interp(along, profile[:, 2], profile[:, 1])
                return pos(
                    (rx + lift) * signpow(cos(angle), 0.93),
                    (ry + lift) * signpow(sin(angle), 0.93),
                    along,
                )

            rows = [
                [
                    inlay(r * cos(a), r * sin(a), 0.085)
                    for a in np.linspace(0, 2 * pi, 40, endpoint=False)
                ]
                for r in np.linspace(0, 1, 5)
            ]
            grid(
                obj("Acoustic vent" if not i else "Skin sensor", meshblack),
                rows,
                reverse=True,
            )
            if i == 0:
                for t in np.linspace(-0.79, 0.79, 11):
                    half = 0.91 * np.sqrt(1 - t * t)
                    strand = [inlay(s, t, 0.12) for s in np.linspace(-half, half, 9)]
                    tube(
                        obj("Woven vent insert", wire),
                        strand,
                        0.025,
                        0.032,
                        reference=v,
                        segments=4,
                    )
            else:
                lens = [
                    [
                        inlay(
                            0.22 + 0.31 * r * cos(a),
                            0.38 * r * sin(a),
                            0.12 + 0.033 * (1 - r * r),
                        )
                        for a in np.linspace(0, 2 * pi, 24, endpoint=False)
                    ]
                    for r in (0, 0.72, 1)
                ]
                grid(obj("Optical receiver", black), lens, reverse=True)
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
