"""Build and export Cole Vance (char_cole.glb) using human_rig_lib."""

from __future__ import annotations

import math
import os
import sys

import bpy
from mathutils import Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from human_rig_lib import build_human_character  # noqa: E402


def _measure_world_bounds_z(meshes: list[bpy.types.Object]) -> tuple[float, float]:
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


def build_cole_cfg(subsurf_levels: int = 2) -> dict:
    """Return the character configuration dictionary for Cole Vance."""
    return {
        "name": "Cole",
        "target_height": 1.81,
        "body_type": "male_broad",
        "skin_color": 0xDCA88A,
        "eye_color": 0x52463A,
        "stubble": 0.55,
        "eyeliner": 0.08,
        "hair_style": "swept_short_beard",
        "hair_color": 0x4C4F56,
        "hair_accent": 0xA6ACB4,
        "shirt_style": "flannel",
        "shirt_color": 0x8C2424,
        "shirt_accent": 0x1F191B,
        "jacket_style": "leather_vest_flannel",
        "jacket_color": 0x6D422A,
        "jacket_accent": 0x3C2317,
        "pants_style": "cargo",
        "pants_color": 0x364A60,
        "boot_style": "work_boots",
        "boot_color": 0x5A3922,
        "sole_color": 0x1C1714,
        "include_sway": False,
        "subsurf_levels": subsurf_levels,
        "seed": 107,
        "export_path": "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_cole.glb",
        "render_sheet_path": (
            "/Users/newton/.gemini/antigravity-cli/brain/"
            "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_cole_sheet.png"
        ),
    }


def main() -> None:
    cfg = build_cole_cfg(subsurf_levels=2)
    res = build_human_character(cfg)
    size_mb = res["export_stats"]["size_mb"]

    if size_mb > 2.5:
        print(f"[build_char_cole] GLB {size_mb:.3f} MB > 2.5 MB; rebuilding with subsurf_levels=1")
        cfg = build_cole_cfg(subsurf_levels=1)
        res = build_human_character(cfg)
        size_mb = res["export_stats"]["size_mb"]

    min_z, max_z = _measure_world_bounds_z(res["meshes"])
    print(
        f"[build_char_cole] Cole built | subsurf={cfg['subsurf_levels']} | "
        f"min_z={min_z:.5f} | max_z={max_z:.5f} | height={res['height']:.4f}m | "
        f"actions={res['actions']} | size={size_mb:.3f} MB | "
        f"tris={res['export_stats']['triangles']:,}"
    )


if __name__ == "__main__":
    main()
