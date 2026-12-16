"""Build and export Elena (Peyton's late musician mother) via human_rig_lib.

Run headlessly in Blender 5.2.1 LTS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_char_elena.py

Outputs:
    - /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_elena.glb
    - /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_elena_sheet.png
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import human_rig_lib as hrl


ELENA_CFG = {
    "name": "Elena",
    "target_height": 1.68,
    "body_type": "female_soft",
    "skin_color": 0xE4CDC4,
    "eye_color": 0x466D56,
    "lip_color": 0xC0746E,
    "freckle_strength": 0.10,
    "eyeliner": 0.24,
    "hair_style": "chignon_tendrils",
    "hair_color": 0xA36438,
    "hair_accent": 0xC88D52,
    "shirt_style": "vneck",
    "shirt_color": 0xA27470,
    "shirt_accent": 0x75553B,
    "jacket_style": "vintage_cardigan",
    "jacket_color": 0xDFD4BE,
    "jacket_accent": 0x725036,
    "pants_style": "pleated_skirt",
    "pants_color": 0x49403B,
    "tights_color": 0x2A2422,
    "boot_style": "oxfords",
    "boot_color": 0x4E372B,
    "sole_color": 0x241A15,
    "include_sway": False,
    "subsurf_levels": 2,
    "export_path": "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/char_elena.glb",
    "render_sheet_path": (
        "/Users/newton/.gemini/antigravity-cli/brain/"
        "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/char_elena_sheet.png"
    ),
}


def _skull_pt(az_deg: float, elev_deg: float, rad_off: float = 0.005) -> Vector:
    """Place a point on the canonical skull dome (0=-Y front, +90=+X left, 180=+Y back)."""
    az = math.radians(az_deg)
    el = math.radians(elev_deg)
    rx = 0.077 + rad_off
    ry = 0.095 + rad_off
    rz = 0.106 + rad_off
    return Vector((
        rx * math.cos(el) * math.sin(az),
        -0.004 - ry * math.cos(el) * math.cos(az),
        1.646 + rz * math.sin(el),
    ))


def _tuck_ears(body_obj: bpy.types.Object) -> None:
    """Subtly refine ear flare on Elena_Body so ears rest naturally near the head."""
    mesh = body_obj.data
    for v in mesh.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        if abs(x) > 0.075 and -0.015 < y < 0.048 and 1.595 < z < 1.685:
            sign = 1.0 if x > 0.0 else -1.0
            excess = abs(x) - 0.075
            v.co.x = sign * (0.075 + excess * 0.42)
            v.co.y += 0.003
    mesh.update()


def _rebuild_elena_chignon_hair(
    hair_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    prof: dict[str, float],
) -> None:
    """Replace Elena_Hair with a smooth swept-back chignon, coiled bun, and delicate tendrils."""
    hc = Vector((0.0, -0.004, 1.646))
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 1. Smooth fitted hair dome shell tucked cleanly into hairline (zero forehead triangles)
    n_az = 32
    ring_defs = [
        # (elev_front, elev_side, elev_back, rad_off)
        (25.0, 4.0, -22.0, -0.002),
        (36.0, 18.0, -4.0, +0.010),
        (52.0, 38.0, 22.0, +0.013),
        (68.0, 58.0, 48.0, +0.011),
        (83.0, 79.0, 75.0, +0.009),
    ]
    shell_rings: list[list[bmesh.types.BMVert]] = []
    for r_idx, (ef, es, eb, roff) in enumerate(ring_defs):
        ring = []
        for k in range(n_az):
            az_deg = -180.0 + 360.0 * k / n_az
            ca = math.cos(math.radians(az_deg))
            if ca >= 0.0:
                el = es + (ef - es) * (ca ** 1.45)
            else:
                el = es + (eb - es) * ((-ca) ** 1.30)
            # Gentle widow's-peak / temple softness on hairline
            if r_idx == 0 and 0.30 < ca < 0.85:
                el += 3.5
            wave = 0.0012 * math.cos(math.radians(az_deg) * 10.0) if 0 < r_idx < 4 else 0.0
            ring.append(bm.verts.new(_skull_pt(az_deg, el, roff + wave)))
        shell_rings.append(ring)

    shell_faces = hrl._loft_rings(bm, shell_rings, closed_u=True)
    shell_faces.append(hrl._cap_ring_fan(bm, shell_rings[-1], _skull_pt(0.0, 90.0, 0.008), flip=False))
    for f in shell_faces:
        f.material_index = 0
        for loop in f.loops:
            co = loop.vert.co
            ang = math.atan2(co.x, -co.y)
            v_u = max(0.0, min(1.0, 1.0 - (co.y + 0.095) / 0.195))
            loop[uv_layer].uv = (ang / (2.0 * math.pi) + 0.5, v_u)

    # 2. Swept-back ribbon strands flowing smoothly UP & OVER the skull into the chignon
    bun_anchor = Vector((0.0, 0.104, 1.616))
    n_swept = 26
    for i in range(n_swept):
        az = -170.0 + (340.0 * i / max(1, n_swept - 1))
        if abs(az) < 7.0:
            az = 8.0 if az >= 0.0 else -8.0

        ca = math.cos(math.radians(az))
        sign = 1.0 if az >= 0.0 else -1.0

        if ca > 0.2:
            # Front/temple strands sweep up over the crown and curve back along the sides
            el0 = 27.0 if abs(az) < 42.0 else 14.0
            root = _skull_pt(az, el0, 0.001)
            p1 = _skull_pt(az + sign * 18.0, 56.0 + 12.0 * ca, 0.0135)
            p2 = _skull_pt(sign * (128.0 + 25.0 * (1.0 - ca)), 46.0, 0.0145)
            p3 = _skull_pt(sign * 168.0, 12.0, 0.013)
            pts = [root, p1, p2, p3, bun_anchor]
        elif ca > -0.55:
            # Side strands sweep smoothly back toward the chignon
            root = _skull_pt(az, 8.0, 0.001)
            p1 = _skull_pt(sign * (abs(az) + (165.0 - abs(az)) * 0.42), 20.0, 0.0135)
            p2 = _skull_pt(sign * 168.0, 10.0, 0.013)
            pts = [root, p1, p2, bun_anchor]
        else:
            # Nape strands sweep upward into the chignon underside
            root = _skull_pt(az, -18.0, 0.001)
            p1 = _skull_pt(az * 0.96, -2.0, 0.012)
            pts = [root, p1, bun_anchor]

        mat_i = 1 if i % 4 == 0 else 0
        hrl._add_hair_strand(
            bm,
            uv_layer,
            pts,
            width=0.016,
            thickness=0.0024,
            head_center=hc,
            mat_idx=mat_i,
            steps=12,
            root_taper=0.10,
            tip_taper=0.04,
        )

    # 3. Sculpted coiled chignon bun at the back of the head
    bun_c = Vector((0.0, 0.114, 1.613))
    # Inner supportive bun core
    core_mat = Matrix.Translation(bun_c) @ Matrix.Diagonal((0.036, 0.024, 0.032, 1.0))
    res_core = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0, matrix=core_mat)
    for v in res_core["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.6)

    # Layered braided/twisted hair coils wrapping the chignon
    for ci in range(12):
        a0 = 2.0 * math.pi * ci / 12.0
        pts_c = []
        for k in range(5):
            ak = a0 + k * 0.62
            r_x = 0.038 - k * 0.0025
            r_z = 0.033 - k * 0.0020
            pts_c.append(
                bun_c
                + Vector((
                    math.cos(ak) * r_x,
                    0.012 + 0.008 * math.sin(k * 0.8),
                    math.sin(ak) * r_z,
                ))
            )
        hrl._add_hair_strand(
            bm,
            uv_layer,
            pts_c,
            width=0.014,
            thickness=0.0055,
            head_center=hc,
            mat_idx=(1 if ci % 3 == 0 else 0),
            steps=10,
            root_taper=0.30,
            tip_taper=0.14,
        )

    # 4. Soft delicate face-framing tendrils tucked cleanly along temples & cheeks
    for s in (+1.0, -1.0):
        for ti in range(3):
            r_t = Vector((s * (0.056 + ti * 0.004), -0.052 + ti * 0.009, 1.662))
            m_t = Vector((s * (0.064 + ti * 0.003), -0.056 + ti * 0.008, 1.602))
            e_t = Vector((s * (0.055 + ti * 0.004), -0.044 + ti * 0.010, 1.546 - ti * 0.010))
            hrl._add_hair_strand(
                bm,
                uv_layer,
                [r_t, m_t, e_t],
                width=0.0068,
                thickness=0.0020,
                head_center=hc,
                mat_idx=(1 if ti == 1 else 0),
                steps=9,
                root_taper=0.12,
                tip_taper=0.02,
            )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(hair_obj.data)
    bm.free()
    hair_obj.data.update()
    for poly in hair_obj.data.polygons:
        poly.use_smooth = True

    hair_obj.vertex_groups.clear()
    hrl._skin_mesh_to_armature(hair_obj, arm_obj, prof, lock_to_head=True)


def _rebuild_cardigan_buttons(
    jacket_obj: bpy.types.Object,
    acc_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    prof: dict[str, float],
) -> None:
    """Place sculpted wooden disc buttons flush along Elena's cardigan front placket."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    ev_jacket = jacket_obj.evaluated_get(depsgraph)
    ev_mesh = ev_jacket.to_mesh()
    inv_arm = arm_obj.matrix_world.inverted()

    # Transform evaluated jacket verts/normals into armature local space
    placket_pts: list[tuple[Vector, Vector]] = []
    for v in ev_mesh.vertices:
        wco = ev_jacket.matrix_world @ v.co
        lco = inv_arm @ wco
        if 0.020 < lco.x < 0.075 and lco.y < -0.075 and 0.94 < lco.z < 1.28:
            wnorm = (ev_jacket.matrix_world.to_3x3() @ v.normal).normalized()
            lnorm = (inv_arm.to_3x3() @ wnorm).normalized()
            if lnorm.y < -0.25:
                placket_pts.append((lco, lnorm))

    ev_jacket.to_mesh_clear()

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    for bz in (1.23, 1.15, 1.07, 0.99):
        # Find nearest front placket vertex near x ~ 0.052 at height bz
        target = Vector((0.052, -0.15, bz))
        if placket_pts:
            best_co, best_n = min(
                placket_pts,
                key=lambda item: (item[0] - target).length_squared + 4.0 * ((item[0].z - bz) ** 2),
            )
            pos = best_co + best_n * 0.0022
            rot = Vector((0.0, 0.0, 1.0)).rotation_difference(best_n).to_matrix().to_4x4()
        else:
            pos = Vector((0.052, -prof["waist_ry"] - 0.045, bz))
            rot = Vector((0.0, 0.0, 1.0)).rotation_difference(Vector((0.15, -1.0, 0.0)).normalized()).to_matrix().to_4x4()

        btn_mat = Matrix.Translation(pos) @ rot
        res = bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=14,
            radius1=0.0078,
            radius2=0.0072,
            depth=0.0042,
            matrix=btn_mat,
        )
        for v in res["verts"]:
            for f in v.link_faces:
                f.material_index = 1  # jacket_accent (warm wood 0x725036)

    for f in bm.faces:
        for loop in f.loops:
            loop[uv_layer].uv = (loop.vert.co.x * 4.0 + 0.5, loop.vert.co.z * 4.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(acc_obj.data)
    bm.free()
    acc_obj.data.update()
    for poly in acc_obj.data.polygons:
        poly.use_smooth = True

    acc_obj.vertex_groups.clear()
    hrl._skin_mesh_to_armature(acc_obj, arm_obj, prof, lock_to_head=False)


def main() -> None:
    """Build Elena, refine hair/ears/cardigan buttons, export GLB, and render turnaround sheet."""
    cfg = dict(ELENA_CFG)
    export_path = cfg.pop("export_path")
    render_sheet_path = cfg.pop("render_sheet_path")
    cfg["export_path"] = None
    cfg["render_sheet_path"] = None

    res = hrl.build_human_character(cfg)
    arm_obj = res["armature"]
    prof = hrl._body_profile(cfg["body_type"])

    mesh_by_name = {m.name: m for m in res["meshes"]}
    body_obj = mesh_by_name.get("Elena_Body")
    hair_obj = mesh_by_name.get("Elena_Hair")
    jacket_obj = mesh_by_name.get("Elena_Jacket")
    acc_obj = mesh_by_name.get("Elena_Accessories")

    if body_obj is not None:
        _tuck_ears(body_obj)
    if hair_obj is not None:
        _rebuild_elena_chignon_hair(hair_obj, arm_obj, prof)
    if jacket_obj is not None and acc_obj is not None:
        _rebuild_cardigan_buttons(jacket_obj, acc_obj, arm_obj, prof)

    # Re-ground strictly to world Z = 0.0 after refinements
    hrl.ground_hierarchy_to_z0([arm_obj])

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for mesh_obj in res["meshes"]:
        ev = mesh_obj.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)

    export_stats = hrl.export_clean_glb(export_path, export_animations=True)

    # Compute head close-up center in world space for turnaround portrait
    scale_f = arm_obj.scale.z
    head_z = (1.646 * scale_f) + arm_obj.location.z
    sheet_path = hrl.render_turnaround_sheet(
        render_sheet_path,
        target_objs=[arm_obj],
        close_up_center=(0.0, -0.02, head_z),
        close_up_dist=0.52,
    )

    glb_size = os.path.getsize(export_path)
    print(f"[Elena] Actions: {res['actions']}")
    print(f"[Elena] Grounded bounds: min_z={min_z:.6f}, max_z={max_z:.6f}, height={max_z - min_z:.4f}m")
    print(f"[Elena] Export stats: {export_stats}")
    print(f"[Elena] GLB file size: {glb_size:,} bytes ({glb_size / (1024 * 1024):.3f} MB)")
    print(f"[Elena] Render sheet: {sheet_path}")


if __name__ == "__main__":
    main()
