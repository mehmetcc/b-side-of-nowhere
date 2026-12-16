"""Decimate and optimize all exported WebGL GLB assets for smooth 60 FPS rendering.

Uses Blender's Collapse Decimate modifier (preserving UVs, materials, vertex
weights/armatures, and all NLA animation actions), keeping finer detail on faces/eyes
and cutting 130k+ poly bodies/vehicles down by ~6x-10x, then runs sanitize_glbs.py
to guarantee zero WebGL fp16 NaN hazards.
"""

from __future__ import annotations

import os
import sys

import bpy

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from sanitize_glbs import patch_glb_file


TARGETS = {
    "char_peyton.glb": 14000,
    "char_jude.glb": 14000,
    "char_sloane.glb": 14000,
    "char_cole.glb": 14000,
    "char_mara.glb": 14000,
    "char_julian.glb": 14000,
    "char_elena.glb": 14000,
    "char_crowd_m.glb": 5500,
    "char_crowd_f.glb": 5500,
    "car_mercury_comet.glb": 22000,
    "car_vintage_van.glb": 22000,
    "prop_electric_guitar.glb": 7500,
    "prop_turntable.glb": 6000,
    "prop_four_track.glb": 6500,
    "tree_autumn_1.glb": 6000,
    "tree_autumn_2.glb": 6000,
}


def total_tris(meshes) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in meshes:
        ev = obj.evaluated_get(depsgraph)
        me = ev.to_mesh()
        total += sum(max(1, len(p.vertices) - 2) for p in me.polygons)
        ev.to_mesh_clear()
    return total


def optimize_glb(filepath: str, target_tris: int) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=filepath)

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    before = total_tris(meshes)
    if before <= target_tris:
        print(f"[SKIP] {os.path.basename(filepath)}: {before} tris <= {target_tris}")
        return

    global_ratio = target_tris / float(before)

    # Protect eyes/lashed sockets & delicate accessories with higher ratio so faces stay crisp
    for obj in meshes:
        mesh_tris = sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
        if mesh_tris < 120:
            continue
        lname = obj.name.lower()
        if "eye" in lname or "lash" in lname or "lens" in lname or "plate" in lname:
            ratio = max(0.55, min(1.0, global_ratio * 2.5))
        elif "head" in lname or "body" in lname:
            ratio = max(0.14, min(0.85, global_ratio * 1.45))
        elif "hair" in lname:
            ratio = max(0.09, min(0.8, global_ratio * 0.95))
        else:
            ratio = max(0.07, min(0.85, global_ratio * 0.92))

        if ratio >= 0.96:
            continue

        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

        mod = obj.modifiers.new(name="WebGL_Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

        # Ensure smooth shading remains clean after decimate
        for p in obj.data.polygons:
            p.use_smooth = True

    bpy.context.view_layer.update()
    after = total_tris(meshes)

    for img in bpy.data.images:
        if img.source == "GENERATED" or not img.packed_file:
            try:
                img.pack()
            except Exception:
                pass

    has_anims = len(bpy.data.actions) > 0 or any(o.type == "ARMATURE" for o in bpy.data.objects)

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_image_format="JPEG",
        export_jpeg_quality=82,
        export_yup=True,
        export_apply=False,
        export_animations=has_anims,
        export_skins=True,
        export_draco_mesh_compression_enable=False,
    )

    patches = patch_glb_file(filepath)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(
        f"[OPT] {os.path.basename(filepath)}: {before} -> {after} tris | {size_kb:.0f} KB | patches={patches} | anims={len(bpy.data.actions)}"
    )


def main() -> None:
    models_dir = os.path.abspath(
        os.path.join(_THIS_DIR, "..", "..", "public", "models")
    )
    for fname, target in TARGETS.items():
        fpath = os.path.join(models_dir, fname)
        if os.path.exists(fpath):
            optimize_glb(fpath, target)


if __name__ == "__main__":
    main()
