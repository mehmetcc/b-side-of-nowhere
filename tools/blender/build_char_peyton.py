"""Build and export Peyton Sawyer (19yo indie guitarist/sketcher) as char_peyton.glb.

Run headlessly in Blender 5.2.1 LTS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_char_peyton.py

Outputs:
    - /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_peyton.glb
    - /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_peyton_sheet.png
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

from human_rig_lib import build_human_character

OUT_GLB = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_peyton.glb"
OUT_SHEET = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_peyton_sheet.png"
)

PEYTON_CFG = {
    "name": "Peyton",
    "target_height": 1.67,
    "body_type": "female_slim",
    "skin_color": 0xEBD0BC,
    "eye_color": 0x3A6E54,
    "lip_color": 0xC47B74,
    "freckle_strength": 0.12,
    "eyeliner": 0.38,
    "hair_style": "wavy_curls_shoulder",
    "hair_color": 0xD4AE5C,
    "hair_accent": 0xB28438,
    "shirt_style": "crewneck",
    "shirt_color": 0x5E1824,
    "shirt_accent": 0x161418,
    "jacket_style": "moto_leather",
    "jacket_color": 0x1B191E,
    "jacket_accent": 0xC8CED6,
    "pants_style": "jeans",
    "pants_color": 0x1D2330,
    "boot_style": "combat_boots",
    "boot_color": 0x151317,
    "sole_color": 0x0D0C0F,
    "include_sway": False,
    "subsurf_levels": 2,
    "export_path": OUT_GLB,
    "render_sheet_path": OUT_SHEET,
}


def main() -> None:
    """Build Peyton Sawyer, verify grounding and bounds, and report export stats."""
    result = build_human_character(PEYTON_CFG)

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for mesh_obj in result["meshes"]:
        ev = mesh_obj.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)

    stats = result.get("export_stats", {})
    size_bytes = os.path.getsize(OUT_GLB) if os.path.exists(OUT_GLB) else 0
    print("=== PEYTON BUILD SUMMARY ===")
    print(f"Height (m): {result['height']:.4f}")
    print(f"World Z bounds: min_z={min_z:.6f}, max_z={max_z:.6f}")
    print(f"Actions: {result['actions']}")
    print(f"Export stats: {stats}")
    print(f"GLB size: {size_bytes / (1024 * 1024):.3f} MB ({size_bytes} bytes)")
    print(f"Turnaround sheet: {result.get('render_sheet_path')}")


if __name__ == "__main__":
    main()
