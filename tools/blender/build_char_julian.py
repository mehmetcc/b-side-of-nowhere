"""Build and export Julian Cross (cold corporate radio executive) in Blender 5.2.1 LTS.

Outputs:
    - /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_julian.glb
    - /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_julian_sheet.png

Run headlessly:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_char_julian.py
"""

from __future__ import annotations

import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import human_rig_lib as hrl


EXPORT_PATH = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_julian.glb"
RENDER_SHEET_PATH = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_julian_sheet.png"
)


def _compute_world_z_bounds(meshes: list[bpy.types.Object]) -> tuple[float, float]:
    """Return world-space (min_z, max_z) across all evaluated character meshes."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for mesh_obj in meshes:
        ev = mesh_obj.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)
    return min_z, max_z


def build_julian(subsurf_levels: int = 2) -> dict:
    """Build Julian Cross using human_rig_lib.build_human_character."""
    cfg = {
        "name": "Julian",
        "target_height": 1.82,
        "body_type": "male_lean",
        "skin_color": 0xD8B49E,
        "eye_color": 0x4C6278,
        "stubble": 0.08,
        "eyeliner": 0.10,
        "hair_style": "slick_back_silver",
        "hair_color": 0x17181F,
        "hair_accent": 0x7C828E,
        "shirt_style": "collared_tie",
        "shirt_color": 0xD8DCE2,
        "shirt_accent": 0x16171D,
        "jacket_style": "trench_coat",
        "jacket_color": 0x23252D,
        "jacket_accent": 0xC8D0DA,
        "pants_style": "trousers",
        "pants_color": 0x1D1F26,
        "boot_style": "oxfords",
        "boot_color": 0x121317,
        "sole_color": 0x0A0B0D,
        "include_sway": False,
        "subsurf_levels": subsurf_levels,
        "export_path": EXPORT_PATH,
        "render_sheet_path": RENDER_SHEET_PATH,
    }
    return hrl.build_human_character(cfg)


def main() -> None:
    result = build_julian(subsurf_levels=2)
    stats = result.get("export_stats", {})
    size_mb = float(stats.get("size_mb", 0.0))

    if size_mb > 2.5:
        print(
            f"[build_char_julian] GLB size {size_mb:.3f} MB > 2.5 MB; "
            "rebuilding with subsurf_levels=1..."
        )
        result = build_julian(subsurf_levels=1)
        stats = result.get("export_stats", {})
        size_mb = float(stats.get("size_mb", 0.0))

    min_z, max_z = _compute_world_z_bounds(result["meshes"])
    print(
        "[build_char_julian] Summary | "
        f"height={result['height']:.4f}m | min_z={min_z:.5f} | max_z={max_z:.5f} | "
        f"actions={result['actions']} | size_mb={size_mb:.3f} | "
        f"verts={stats.get('vertices', 0):,} | tris={stats.get('triangles', 0):,} | "
        f"sheet={result.get('render_sheet_path')}"
    )


if __name__ == "__main__":
    main()
