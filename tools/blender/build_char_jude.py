"""Build and export Jude Mercer (19yo troubled indie-punk guitarist) in Blender 5.2.1 LTS.

Outputs:
- /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_jude.glb
- /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_jude_sheet.png

Run headlessly:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_char_jude.py
"""

from __future__ import annotations

from collections import deque
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import human_rig_lib as hrl


EXPORT_PATH = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_jude.glb"
RENDER_SHEET_PATH = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_jude_sheet.png"
)

JUDE_CONFIG = {
    "name": "Jude",
    "target_height": 1.78,
    "body_type": "male_lean",
    "skin_color": 0xCF9E7E,
    "eye_color": 0x3B4858,
    "eyeliner": 0.14,
    "stubble": 0.18,
    "hair_style": "tousled_punk_tips",
    "hair_color": 0x1D1C22,
    "hair_accent": 0xE0CF9A,
    "shirt_style": "hoodie",
    "shirt_color": 0x2A2C32,
    "shirt_accent": 0x1E2024,
    "jacket_style": "denim_vest_hoodie",
    "jacket_color": 0x46668A,
    "jacket_accent": 0xCBD0D8,
    "pants_style": "jeans",
    "pants_color": 0x354358,
    "boot_style": "hightops",
    "boot_color": 0x25262C,
    "sole_color": 0xD9D2C3,
    "include_sway": False,
    "subsurf_levels": 2,
    # Export and render are executed after the Jude-specific hair-drape pass.
    "export_path": None,
    "render_sheet_path": None,
}


def _connected_islands(bm: bmesh.types.BMesh) -> list[list[bmesh.types.BMVert]]:
    """Return connected vertex islands in the given BMesh."""
    visited: set[int] = set()
    islands: list[list[bmesh.types.BMVert]] = []
    for v in bm.verts:
        if v.index in visited:
            continue
        comp: list[bmesh.types.BMVert] = []
        queue = deque([v])
        visited.add(v.index)
        while queue:
            cur = queue.popleft()
            comp.append(cur)
            for e in cur.link_edges:
                nb = e.other_vert(cur)
                if nb.index not in visited:
                    visited.add(nb.index)
                    queue.append(nb)
        islands.append(comp)
    return islands


def _strand_hop_params(island: list[bmesh.types.BMVert], uv_layer) -> dict[int, float]:
    """Compute normalized root-to-tip parameter t in [0, 1] for each vertex in a strand island."""
    # Find the root end using UV v (1.0 at root, 0.0 at tip) with highest-Z fallback.
    best_root = max(
        island,
        key=lambda v: (
            max((loop[uv_layer].uv.y for loop in v.link_loops), default=0.0),
            v.co.z,
        ),
    )
    # Walk from the cap/ring vertex closest to root; if best_root is in ring 0, hop=0 at root cap.
    cap_candidates = [v for v in island if len(v.link_edges) == 6]
    if cap_candidates:
        root_vert = max(
            cap_candidates,
            key=lambda v: (
                sum(nb.co.z for e in v.link_edges for nb in [e.other_vert(v)]) / 6.0,
                -(v.co - best_root.co).length,
            ),
        )
    else:
        root_vert = best_root

    hops: dict[int, int] = {root_vert.index: 0}
    queue = deque([root_vert])
    while queue:
        cur = queue.popleft()
        cur_d = hops[cur.index]
        for e in cur.link_edges:
            nb = e.other_vert(cur)
            if nb.index not in hops:
                hops[nb.index] = cur_d + 1
                queue.append(nb)

    max_hop = max(1, max(hops.values()))
    return {vid: h / max_hop for vid, h in hops.items()}


def _drape_jude_hair(hair_obj: bpy.types.Object) -> None:
    """Soften lateral fin flare and clear brow clipping on Jude_Hair strand locks."""
    bm = bmesh.new()
    bm.from_mesh(hair_obj.data)
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    uv_layer = bm.loops.layers.uv.verify()

    islands = _connected_islands(bm)
    if not islands:
        bm.free()
        return

    # Largest connected component is the skull hair-mass volume shell; keep it intact.
    shell_island = max(islands, key=len)
    shell_id = id(shell_island)

    head_xy = Vector((0.0, -0.004))

    for island in islands:
        if id(island) == shell_id or len(island) < 8:
            continue

        t_map = _strand_hop_params(island, uv_layer)
        tip_verts = [v for v in island if t_map.get(v.index, 0.0) >= 0.85]
        tip_center = (
            sum((v.co for v in tip_verts), Vector((0.0, 0.0, 0.0))) / len(tip_verts)
            if tip_verts
            else island[0].co.copy()
        )
        root_verts = [v for v in island if t_map.get(v.index, 1.0) <= 0.15]
        root_center = (
            sum((v.co for v in root_verts), Vector((0.0, 0.0, 0.0))) / len(root_verts)
            if root_verts
            else island[0].co.copy()
        )

        is_forehead_bang = tip_center.y < -0.068 and abs(tip_center.x) < 0.072

        for v in island:
            t = t_map.get(v.index, 0.0)
            if t <= 0.05:
                continue

            co = v.co
            if is_forehead_bang:
                # Lift bangs cleanly in front of the brow ridge (y ~ -0.103) so sharp tips aren't sliced off,
                # and give them a slight tousled downward sweep framing the forehead.
                w_fwd = math.sin(min(1.0, t * 1.15) * math.pi * 0.5)
                co.y -= 0.0135 * (t ** 1.15) + 0.0025 * w_fwd
                co.z -= 0.0075 * (t ** 1.45)
                sweep_dir = 1.0 if root_center.x >= -0.005 else -0.65
                co.x += 0.0045 * sweep_dir * (t ** 1.4)
            else:
                # Gently droop lateral/back locks downward and curve outer flare inward toward temples/cheek.
                if abs(co.x) > 0.088:
                    sign_x = 1.0 if co.x >= 0.0 else -1.0
                    excess = abs(co.x) - 0.088
                    co.x -= sign_x * excess * (0.78 * (t ** 0.95))

                # Pull tips slightly inward toward the skull perimeter if still wide at temple/ear height
                xy = Vector((co.x, co.y)) - head_xy
                if xy.length > 0.088:
                    excess_r = xy.length - 0.088
                    co.x -= (xy.x / xy.length) * excess_r * (0.55 * (t ** 1.1))
                    co.y -= (xy.y / xy.length) * excess_r * (0.40 * (t ** 1.1))

                # Progressive downward gravity drape so lateral locks curve down past temples/ears
                # instead of jutting horizontally outward.
                high_side_bonus = max(0.0, (tip_center.z - 1.655) * 0.45)
                droop = (0.028 + high_side_bonus) * (t ** 1.35)
                co.z -= droop

    bm.normal_update()
    bm.to_mesh(hair_obj.data)
    bm.free()
    hair_obj.data.update()


def _compute_world_z_bounds(meshes: list[bpy.types.Object]) -> tuple[float, float]:
    """Return evaluated world-space (min_z, max_z) across all character meshes."""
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


def _build_and_finalize(subsurf_levels: int) -> dict:
    cfg = dict(JUDE_CONFIG)
    cfg["subsurf_levels"] = subsurf_levels
    result = hrl.build_human_character(cfg)

    hair_obj = next((m for m in result["meshes"] if m.name.endswith("_Hair")), None)
    if hair_obj is not None:
        _drape_jude_hair(hair_obj)

    bpy.context.view_layer.update()
    arm_obj = result["armature"]
    hrl.ground_hierarchy_to_z0([arm_obj])
    min_z, max_z = _compute_world_z_bounds(result["meshes"])
    result["height"] = max_z - min_z
    result["world_z"] = (min_z, max_z)
    result["export_stats"] = hrl.export_clean_glb(EXPORT_PATH, export_animations=True)
    return result


def main() -> None:
    result = _build_and_finalize(subsurf_levels=int(JUDE_CONFIG["subsurf_levels"]))
    export_stats = result["export_stats"]
    size_mb = float(export_stats.get("size_mb", 0.0))

    # Fallback to subsurf_levels=1 if exported GLB exceeds 2.5 MB
    if size_mb > 2.5 and JUDE_CONFIG["subsurf_levels"] > 1:
        print(
            f"[Jude] Export size {size_mb:.2f} MB > 2.5 MB with subsurf_levels=2; "
            "rebuilding with subsurf_levels=1..."
        )
        result = _build_and_finalize(subsurf_levels=1)
        export_stats = result["export_stats"]

    min_z, max_z = result["world_z"]
    head_z = max_z - 0.135
    render_sheet = hrl.render_turnaround_sheet(
        RENDER_SHEET_PATH,
        target_objs=[result["armature"]],
        close_up_center=(0.0, -0.02, head_z),
        close_up_dist=0.52,
    )

    print(
        f"[Jude] Built character: height={result['height']:.4f}m, "
        f"world_z=({min_z:.5f}, {max_z:.5f}), "
        f"actions={result['actions']}, "
        f"export_stats={export_stats}, "
        f"render_sheet={render_sheet}"
    )


if __name__ == "__main__":
    main()
