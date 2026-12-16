"""Build and export Mara (Peyton's missing guitarist sister/soulmate).

Run headlessly in Blender 5.2.1 LTS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_char_mara.py

Outputs:
    - /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_mara.glb
    - /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_mara_sheet.png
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

from human_rig_lib import build_human_character  # noqa: E402

EXPORT_PATH = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_mara.glb"
RENDER_SHEET_PATH = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_mara_sheet.png"
)


def build_mara_config(subsurf_levels: int = 2) -> dict:
    """Return Mara's canonical character configuration."""
    return {
        "name": "Mara",
        "target_height": 1.68,
        "body_type": "female_slim",
        "skin_color": 0xB27A5C,
        "eye_color": 0x3A2E26,
        "lip_color": 0xA65C58,
        "eyeliner": 0.36,
        "freckle_strength": 0.06,
        "hair_style": "long_cascading_waves",
        "hair_color": 0x1B1E2A,
        "hair_accent": 0x2E3548,
        "shirt_style": "crewneck",
        "shirt_color": 0xD2D6DC,
        "shirt_accent": 0x6BA0AB,
        "jacket_style": "oversized_denim",
        "jacket_color": 0x4B808C,
        "jacket_accent": 0xDCD2BE,
        "pants_style": "jeans",
        "pants_color": 0x2E3846,
        "boot_style": "combat_boots",
        "boot_color": 0x21242B,
        "sole_color": 0x14161B,
        "include_sway": False,
        "subsurf_levels": subsurf_levels,
        "export_path": EXPORT_PATH,
        "render_sheet_path": RENDER_SHEET_PATH,
    }


def _measure_world_z_bounds(meshes: list[bpy.types.Object]) -> tuple[float, float]:
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for obj in meshes:
        ev = obj.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)
    return min_z, max_z


def main() -> None:
    cfg = build_mara_config(subsurf_levels=2)
    result = build_human_character(cfg)

    stats = result.get("export_stats", {})
    size_mb = float(stats.get("size_mb", 0.0))
    if size_mb > 2.5:
        print(
            f"[build_char_mara] GLB {size_mb:.3f} MB exceeds 2.5 MB; "
            "rebuilding with subsurf_levels=1..."
        )
        cfg = build_mara_config(subsurf_levels=1)
        result = build_human_character(cfg)
        stats = result.get("export_stats", {})

    min_z, max_z = _measure_world_z_bounds(result["meshes"])
    print(
        f"[build_char_mara] Done: height={result['height']:.4f}m, "
        f"z_bounds=({min_z:.5f}, {max_z:.5f}), "
        f"actions={result['actions']}, "
        f"size_mb={stats.get('size_mb', 0.0):.3f}, "
        f"verts={stats.get('vertices', 0):,}, "
        f"tris={stats.get('triangles', 0):,}"
    )


if __name__ == "__main__":
    main()
