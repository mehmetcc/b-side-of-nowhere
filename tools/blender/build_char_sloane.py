"""Build and export Sloane Vance (char_sloane.glb) using human_rig_lib."""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import human_rig_lib  # noqa: E402
from pbr_studio_lib import add_smooth_subsurf, export_clean_glb, make_pbr_material, render_turnaround_sheet  # noqa: E402


SLOANE_CONFIG = {
    "name": "Sloane",
    "target_height": 1.69,
    "body_type": "female_slim",
    "skin_color": 0xE2C2B2,
    "eye_color": 0x4B5842,
    "lip_color": 0xB4625E,
    "freckle_strength": 0.18,
    "eyeliner": 0.28,
    "hair_style": "sleek_bob_bangs",
    "hair_color": 0x7D2F21,
    "hair_accent": 0x5E2015,
    "shirt_style": "tshirt",
    "shirt_color": 0x222229,
    "shirt_accent": 0xB48638,
    "jacket_style": "cardigan_headphones",
    "jacket_color": 0xC98D26,
    "jacket_accent": 0x24262C,
    "pants_style": "pleated_skirt",
    "pants_color": 0x5C232B,
    "tights_color": 0x1E1D23,
    "boot_style": "ankle_boots",
    "boot_color": 0x2B1D19,
    "sole_color": 0x15100E,
    "include_sway": False,
    "subsurf_levels": 2,
    "export_path": "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_sloane.glb",
    "render_sheet_path": "/Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_sloane_sheet.png",
}


def _eval_catmull_rom(pts: list[Vector], samples_per_seg: int = 8) -> list[Vector]:
    """Sample a smooth Catmull-Rom spline through control points."""
    out: list[Vector] = []
    padded = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2, t3 = t * t, t * t * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pos)
    out.append(pts[-1].copy())
    return out


def _build_bvh_for_meshes(objs: list[bpy.types.Object], depsgraph: bpy.types.Depsgraph) -> list[BVHTree]:
    """Build local-space BVH trees for collision/clearance queries against garment and body meshes."""
    trees: list[BVHTree] = []
    for obj in objs:
        if obj is None or obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        trees.append(BVHTree.FromObject(eval_obj, depsgraph))
    return trees


def _front_surface_point(trees: list[BVHTree], x: float, z: float, fallback_y: float = -0.11) -> tuple[Vector, Vector]:
    """Raycast from front (-Y) toward +Y to find the outermost garment/body point at (x, z)."""
    best_y = None
    best_loc = Vector((x, fallback_y, z))
    best_norm = Vector((0.0, -1.0, 0.0))
    origin = Vector((x, -0.45, z))
    direction = Vector((0.0, 1.0, 0.0))
    for tree in trees:
        loc, norm, _idx, _dist = tree.ray_cast(origin, direction, 0.50)
        if loc is not None and (best_y is None or loc.y < best_y):
            best_y = loc.y
            best_loc = loc.copy()
            best_norm = norm.normalized() if norm.length > 1e-5 else Vector((0.0, -1.0, 0.0))
    return best_loc, best_norm


def _add_swept_tube(
    bm: bmesh.types.BMesh,
    pts: list[Vector],
    rx: float,
    ry: float,
    segs: int,
    mat_idx: int,
    cap_ends: bool = True,
) -> None:
    """Sweep an elliptical cross-section along a polyline."""
    rings: list[list[bmesh.types.BMVert]] = []
    prev_n = Vector((0.0, -1.0, 0.0))
    for idx, pt in enumerate(pts):
        p_prev = pts[max(0, idx - 1)]
        p_next = pts[min(len(pts) - 1, idx + 1)]
        tang = (p_next - p_prev)
        if tang.length < 1e-6:
            tang = Vector((0.0, 0.0, 1.0))
        tang.normalize()
        n = prev_n - tang * prev_n.dot(tang)
        if n.length < 1e-5:
            ref = Vector((0.0, 0.0, 1.0)) if abs(tang.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            n = ref - tang * ref.dot(tang)
        n.normalize()
        prev_n = n
        b = tang.cross(n).normalized()
        ring = [
            bm.verts.new(
                pt
                + b * (math.cos(2.0 * math.pi * k / segs) * rx)
                + n * (math.sin(2.0 * math.pi * k / segs) * ry)
            )
            for k in range(segs)
        ]
        rings.append(ring)

    for r0, r1 in zip(rings[:-1], rings[1:]):
        for k in range(segs):
            kn = (k + 1) % segs
            f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
            f.material_index = mat_idx

    if cap_ends and len(rings) >= 2:
        for ring, center, flip in ((rings[0], pts[0], True), (rings[-1], pts[-1], False)):
            c_v = bm.verts.new(center)
            for k in range(segs):
                kn = (k + 1) % segs
                verts = (ring[kn], ring[k], c_v) if flip else (ring[k], ring[kn], c_v)
                f = bm.faces.new(verts)
                f.material_index = mat_idx


def _add_lathe_profile(
    bm: bmesh.types.BMesh,
    xform: Matrix,
    profile: list[tuple[float, float]],
    segs: int,
    mat_idx: int,
) -> None:
    """Create a smooth closed lathe surface around local Z from (radius, z) profile points."""
    rings: list[list[bmesh.types.BMVert]] = []
    for r, z in profile:
        if r <= 1e-5:
            rings.append([bm.verts.new(xform @ Vector((0.0, 0.0, z)))])
        else:
            rings.append([
                bm.verts.new(
                    xform @ Vector((math.cos(2.0 * math.pi * k / segs) * r, math.sin(2.0 * math.pi * k / segs) * r, z))
                )
                for k in range(segs)
            ])

    for r0, r1 in zip(rings[:-1], rings[1:]):
        if len(r0) == 1 and len(r1) == segs:
            for k in range(segs):
                kn = (k + 1) % segs
                f = bm.faces.new((r0[0], r1[k], r1[kn]))
                f.material_index = mat_idx
        elif len(r0) == segs and len(r1) == 1:
            for k in range(segs):
                kn = (k + 1) % segs
                f = bm.faces.new((r0[k], r1[0], r0[kn]))
                f.material_index = mat_idx
        elif len(r0) == segs and len(r1) == segs:
            for k in range(segs):
                kn = (k + 1) % segs
                f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                f.material_index = mat_idx


def _rebuild_sloane_accessories(result: dict) -> None:
    """Replace Sloane's clipped accessories with surface-seated copper/black headphones & buttons."""
    arm_obj = result["armature"]
    mats = result["materials"]
    prof = human_rig_lib._body_profile(SLOANE_CONFIG["body_type"])

    old_acc = next((m for m in result["meshes"] if m.name.endswith("_Accessories")), None)
    jacket_obj = next((m for m in result["meshes"] if m.name.endswith("_Jacket")), None)
    shirt_obj = next((m for m in result["meshes"] if m.name.endswith("_Shirt")), None)
    body_obj = next((m for m in result["meshes"] if m.name.endswith("_Body")), None)

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    surface_trees = _build_bvh_for_meshes([jacket_obj, shirt_obj, body_obj], depsgraph)

    # Dedicated warm brushed copper material for Sloane's studio headphones
    mat_copper = make_pbr_material(
        "Sloane_CopperMat",
        base_color=(0.74, 0.39, 0.22, 1.0),
        metallic=0.90,
        roughness=0.26,
    )
    mats["copper"] = mat_copper
    mats_used = [mats["jacket"], mats["jacket_accent"], mat_copper, mats["strap"]]

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 1. Cardigan buttons seated cleanly on the front cardigan placket
    for bz in (1.19, 1.11, 1.03, 0.95):
        hit_p, hit_n = _front_surface_point(surface_trees, 0.026, bz, fallback_y=-0.105)
        btn_pos = hit_p + hit_n * 0.003
        rot = Vector((0.0, 0.0, 1.0)).rotation_difference(hit_n).to_matrix().to_4x4()
        btn_xf = Matrix.Translation(btn_pos) @ rot
        _add_lathe_profile(
            bm,
            btn_xf,
            profile=[
                (0.0, -0.0022),
                (0.0068, -0.0022),
                (0.0076, -0.0005),
                (0.0074, 0.0014),
                (0.0056, 0.0024),
                (0.0, 0.0026),
            ],
            segs=14,
            mat_idx=1,
        )

    # 2. Copper/black studio headphones resting visibly around neck & upper chest
    cup_anchors: list[Vector] = []
    for side in (+1, -1):
        cx = side * 0.072
        cz = 1.320
        hit_p, _hit_n = _front_surface_point(surface_trees, cx, cz, fallback_y=-0.125)
        # Seat cushion cleanly outside jacket surface with zero clipping
        cup_center = Vector((cx, hit_p.y - 0.015, cz))
        # Local +Z points outward/forward from chest; -Z rests against upper chest
        cup_rot = Euler((math.radians(74.0), 0.0, side * math.radians(-18.0)), "XYZ").to_matrix().to_4x4()
        cup_xf = Matrix.Translation(cup_center) @ cup_rot

        # Thick plush black ear cushion resting toward chest/collar
        _add_lathe_profile(
            bm,
            cup_xf,
            profile=[
                (0.018, -0.011),
                (0.032, -0.012),
                (0.039, -0.005),
                (0.039, 0.004),
                (0.033, 0.008),
                (0.018, 0.005),
            ],
            segs=24,
            mat_idx=1,
        )
        # Matte black studio cup housing
        _add_lathe_profile(
            bm,
            cup_xf,
            profile=[
                (0.034, 0.006),
                (0.037, 0.011),
                (0.035, 0.022),
                (0.029, 0.028),
                (0.0, 0.029),
            ],
            segs=24,
            mat_idx=3,
        )
        # Brushed copper outer trim ring & center cap
        _add_lathe_profile(
            bm,
            cup_xf,
            profile=[
                (0.024, 0.026),
                (0.030, 0.027),
                (0.029, 0.031),
                (0.022, 0.032),
                (0.0, 0.0325),
            ],
            segs=24,
            mat_idx=2,
        )

        # Copper swivel yoke from cup housing up toward collar/headband
        yoke_top = Vector((side * 0.084, hit_p.y + 0.015, 1.384))
        cup_anchors.append(yoke_top)
        for fork_off in (-0.014, 0.014):
            cup_rim = cup_xf @ Vector((0.0, fork_off, 0.018))
            mid_fork = cup_rim.lerp(yoke_top, 0.55) + Vector((side * 0.010, -0.004, 0.006))
            _add_swept_tube(bm, [cup_rim, mid_fork, yoke_top], rx=0.0032, ry=0.0032, segs=8, mat_idx=2, cap_ends=True)

        # Copper adjustment ferrule at headband end
        _add_swept_tube(
            bm,
            [yoke_top, yoke_top + Vector((side * 0.004, 0.016, 0.016))],
            rx=0.0065,
            ry=0.0055,
            segs=10,
            mat_idx=2,
            cap_ends=True,
        )

    # Smooth padded headband arcing around back/sides of neck outside cardigan collar
    l_end, r_end = cup_anchors[0], cup_anchors[1]
    hb_ctrl = [
        l_end + Vector((0.004, 0.014, 0.014)),
        Vector((0.092, -0.048, 1.422)),
        Vector((0.072, 0.034, 1.448)),
        Vector((0.000, 0.068, 1.454)),
        Vector((-0.072, 0.034, 1.448)),
        Vector((-0.092, -0.048, 1.422)),
        r_end + Vector((-0.004, 0.014, 0.014)),
    ]
    hb_samples = _eval_catmull_rom(hb_ctrl, samples_per_seg=6)
    # Push any headband sample outward from neck/collar if closer than 8mm to surface
    neck_axis = Vector((0.0, 0.0, 1.42))
    cleared_hb: list[Vector] = []
    for pt in hb_samples:
        p = pt.copy()
        for tree in surface_trees:
            c_loc, c_norm, _idx, c_dist = tree.find_nearest(p, 0.025)
            if c_loc is not None and c_dist < 0.011:
                out_dir = (p - neck_axis)
                out_dir.z *= 0.25
                if out_dir.length > 1e-5:
                    out_dir.normalize()
                    p = c_loc + out_dir * 0.012
        cleared_hb.append(p)

    _add_swept_tube(bm, cleared_hb, rx=0.012, ry=0.0065, segs=12, mat_idx=3, cap_ends=True)

    for f in bm.faces:
        for loop in f.loops:
            loop[uv_layer].uv = (loop.vert.co.x * 2.0 + 0.5, loop.vert.co.z * 2.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Replace mesh data on existing Sloane_Accessories object or create new one
    if old_acc is not None:
        acc_obj = old_acc
        old_mesh = acc_obj.data
        new_mesh = bpy.data.meshes.new(f"{SLOANE_CONFIG['name']}_AccessoriesMesh")
        for m in mats_used:
            new_mesh.materials.append(m)
        bm.to_mesh(new_mesh)
        bm.free()
        for poly in new_mesh.polygons:
            poly.use_smooth = True
        acc_obj.data = new_mesh
        if old_mesh.users == 0:
            bpy.data.meshes.remove(old_mesh)
        acc_obj.vertex_groups.clear()
        acc_obj.modifiers.clear()
        add_smooth_subsurf(acc_obj, levels=1, render_levels=1)
    else:
        acc_obj = human_rig_lib._create_mesh_object(f"{SLOANE_CONFIG['name']}_Accessories", bm, mats_used)
        add_smooth_subsurf(acc_obj, levels=1, render_levels=1)
        result["meshes"].append(acc_obj)

    human_rig_lib._skin_mesh_to_armature(acc_obj, arm_obj, prof, lock_to_head=False)


def _soften_hair_crown_uv_seam(result: dict) -> None:
    """Blend the bob crown cap UVs smoothly into root-to-tip hair range so there is no hard rim."""
    hair_obj = next((m for m in result["meshes"] if m.name.endswith("_Hair")), None)
    if hair_obj is None:
        return
    mesh = hair_obj.data
    uv_layer = mesh.uv_layers.active
    if uv_layer is None:
        return
    for poly in mesh.polygons:
        is_cap = all(
            abs(uv_layer.data[li].uv[0] - 0.5) < 1e-4 and abs(uv_layer.data[li].uv[1] - 0.85) < 1e-4
            for li in poly.loop_indices
        )
        if is_cap:
            for li in poly.loop_indices:
                v_co = mesh.vertices[mesh.loops[li].vertex_index].co
                # Smoothly map crown cap from rich mid-auburn (0.45) at apex down toward 0.65 at hairline
                v_t = max(0.45, min(0.68, 0.68 - (v_co.z - 1.70) * 3.5))
                uv_layer.data[li].uv = (0.5, v_t)


def main() -> None:
    """Build Sloane Vance, refine studio headphones & buttons, verify grounding, and export GLB."""
    build_cfg = dict(SLOANE_CONFIG)
    build_cfg["export_path"] = None
    build_cfg["render_sheet_path"] = None

    result = human_rig_lib.build_human_character(build_cfg)
    _rebuild_sloane_accessories(result)
    _soften_hair_crown_uv_seam(result)

    arm_obj = result["armature"]
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for mesh_obj in result["meshes"]:
        eval_obj = mesh_obj.evaluated_get(depsgraph)
        mw = eval_obj.matrix_world
        for corner in eval_obj.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)

    export_stats = export_clean_glb(SLOANE_CONFIG["export_path"], export_animations=True)
    head_z = max_z - 0.14 * (max_z - min_z) / 1.69
    sheet_path = render_turnaround_sheet(
        SLOANE_CONFIG["render_sheet_path"],
        target_objs=[arm_obj],
        close_up_center=(0.0, -0.02, head_z),
        close_up_dist=0.52,
    )

    print(f"[Sloane] height={max_z - min_z:.4f}m min_z={min_z:.6f} max_z={max_z:.4f}")
    print(f"[Sloane] actions={result['actions']}")
    print(f"[Sloane] export_stats={export_stats}")
    print(f"[Sloane] render_sheet={sheet_path}")


if __name__ == "__main__":
    main()
