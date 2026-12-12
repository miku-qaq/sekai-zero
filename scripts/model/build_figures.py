"""Generate the gallery's hand-authored, reference-inspired character miniatures.

Run with the same NumPy, Shapely 2.1+ and Pillow environment as build_astral.py.
An optional list of catalog numbers limits regeneration to the selected miniatures.
Run bake_collectible_occlusion.py with Blender on the result before rendering posters.
The POP UP PARADE base is staged under work/model-bases. Finish it with
blender/angel_portrait.py, which also bakes the contact shading.
The default batch skips the independently sculpted Symphony #016. Export that
piece from artwork/blender/miku-symphony.blend with scripts/model/blender/export_symphony.py.
Passing 16 explicitly rebuilds its procedural prototype instead.
"""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from build_figures_aegis_costumes import detail_aegis
from build_figures_character import Figure
from build_figures_concert import bow_at_waist, concert, shrine
from build_figures_hair import tresses
from build_figures_lantern import lantern_garden
from build_figures_mantles import refine as refine_mantles
from build_figures_movement import pose
from build_figures_props import EDITIONS
from build_figures_tailoring import cloak, uniform, waist_to_head
from build_figures_twins import refine as refine_twins
from build_figures_wings import refine as refine_wings
from build_figures_yoneyama import aureole, shrine_costume

TITLES = {
    1: "Racing Miku 2024",
    2: "Hatsune Miku feat. Mai Yoneyama",
    4: "Jibril: Great War",
    5: "Kanade Tachibana: Coreful",
    6: "Shiro: Aqua Float Girls",
    7: "OMGkawaiiAngel: POP UP PARADE",
    8: "Elaina: Witch Outfit",
    9: "Hu Tao: Fragrance in Thaw",
    10: "Hatsune Miku: The Land of the Eternal",
    11: "Pyra",
    12: "Mythra",
    13: "Roxy Migurdia",
    14: "Frieren: The Magic of the Eventide Glow",
    15: "Racing Miku 2023",
    16: "Hatsune Miku Symphony: 5th Anniversary",
    17: "Sakura Miku: Hanami Outfit",
}
ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "public/models/collectibles"

# Nominal catalogue heights, with the exact products linked in content/figures.ts.
# 005 is FigureChoice's estimate. TAITO gives a single size for 006 and 008,
# used here as their display height. The native Symphony includes its music box.
HEIGHT_MM = {
    1: 274,
    2: 340,
    4: 310,
    5: 180,
    6: 100,
    7: 170,
    8: 200,
    9: 270,
    10: 250,
    11: 210,
    12: 210,
    13: 245,
    14: 215,
    15: 240,
    16: 340,
    17: 280,
}


def build(number, temporary, directory=None):
    f = Figure(number, temporary)
    if number == 2:
        f.pose = (
            *f.pose[:2],
            ((-0.42, 2.11, 0.06), (-0.27, 2.54, 0.16)),
            ((0.36, 1.90, 0.04), (0.32, 1.59, 0.14)),
        )
    elif number == 16:
        f.pose = (
            *f.pose[:2],
            ((-0.57, 2.11, -0.10), (-0.82, 2.03, -0.15)),
            ((0.28, 1.95, -0.26), (0.08, 1.81, -0.37)),
        )
    f.stance()
    f.garments()
    f.head()
    tresses(f)
    EDITIONS[number](f)
    if number == 2:
        shrine(f)
        shrine_costume(f)
    elif number == 9:
        lantern_garden(f)
    elif number in (11, 12):
        detail_aegis(f)
    elif number == 16:
        concert(f)
    if number in (1, 8, 9, 10, 13):
        cloak(f)
    uniform(f)
    # Fit ornaments to the unposed surfaces before the common proportion pass.
    refine_mantles(f)
    refine_twins(f)
    refine_wings(f)
    waist_to_head(f)
    if number == 16:
        bow_at_waist(f)
    if number != 16:
        pose(f)
    if number == 2:
        # Keep the circular metalwork rigid through the body proportion pass.
        aureole(f)
    # Set one common origin without disturbing the named portrait geometry used by the close-up camera.
    all_parts = [p for group in f.model.groups.values() for p in group.values()]
    ymin = min(row[1] for p in all_parts for row in p.vertices)
    height = max(row[1] for p in all_parts for row in p.vertices) - ymin
    for p in all_parts:
        for row in p.vertices:
            row[1] -= ymin
    folder = directory or DEST
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"figure-{number:03d}.glb"
    f.model.write(
        dest,
        title=TITLES[number],
        credit="SEKAI ZERO original stylised digital miniature. Character and physical figure designs belong to their respective creators.",
        metres_per_unit=HEIGHT_MM[number] / (height * 1000),
    )
    print(dest.name, f"{dest.stat().st_size / 1048576:.2f} MiB", flush=True)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument(
        "numbers", nargs="*", type=int, help="Catalog number, excluding 003 (a plush)."
    )
    numbers = args.parse_args().numbers or [n for n in TITLES if n != 16]
    if any(n not in TITLES for n in numbers):
        args.error("An unknown figure was requested.")
    with TemporaryDirectory() as tmp:
        for n in numbers:
            build(n, tmp, ROOT / "work/model-bases" if n == 7 else DEST)
