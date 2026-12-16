"""Build and export the two hyper-realistic indie-rock concertgoer crowd characters.

Generates:
1. public/models/char_crowd_m.glb
2. public/models/char_crowd_f.glb

And renders 4-angle Cycles turnaround sheets to the scratch renders folder.
Run via:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender/build_char_crowd.py
"""

from __future__ import annotations

import json
import math
import os
import struct
import sys

import bpy
from mathutils import Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_REPO_ROOT = os.path.abspath(os.path.join(_THIS_DIR, "..", ".."))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from human_rig_lib import build_human_character  # noqa: E402
from pbr_studio_lib import export_clean_glb, render_turnaround_sheet  # noqa: E402

_RENDERS_DIR = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders"
)


def _inspect_glb_animations(glb_path: str) -> list[str]:
    """Read the glTF JSON chunk inside a .glb binary and return animation clip names."""
    with open(glb_path, "rb") as f:
        magic, _version, _length = struct.unpack("<III", f.read(12))
        if magic != 0x46546C67:  # 'glTF'
            raise RuntimeError(f"Invalid GLB magic in {glb_path}")
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        if chunk_type != 0x4E4F534A:  # 'JSON'
            raise RuntimeError(f"First GLB chunk is not JSON in {glb_path}")
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))
    return [anim.get("name", "") for anim in gltf.get("animations", [])]


def _closest_point_on_segment(p: Vector, a: Vector, b: Vector) -> tuple[Vector, float]:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-12:
        return a.copy(), 0.0
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    return a + ab * t, t


def _tuck_inner_shirt_sleeves(
    arm_obj: bpy.types.Object,
    shirt_obj: bpy.types.Object,
    radial_scale: float = 0.74,
) -> int:
    """Tuck flannel shirt sleeve vertices radially inside the outer jacket sleeves."""
    bones = arm_obj.data.bones
    segments = [
        (bones["mixamorigLeftArm"].head_local.copy(), bones["mixamorigLeftArm"].tail_local.copy()),
        (bones["mixamorigLeftForeArm"].head_local.copy(), bones["mixamorigLeftForeArm"].tail_local.copy()),
        (bones["mixamorigRightArm"].head_local.copy(), bones["mixamorigRightArm"].tail_local.copy()),
        (bones["mixamorigRightForeArm"].head_local.copy(), bones["mixamorigRightForeArm"].tail_local.copy()),
    ]
    sh_x_min = min(abs(bones["mixamorigLeftArm"].head_local.x), abs(bones["mixamorigRightArm"].head_local.x))

    adjusted = 0
    for v in shirt_obj.data.vertices:
        # Leave torso and shoulder seam untouched; only tuck sleeve cylinder past deltoid
        if abs(v.co.x) <= sh_x_min + 0.012:
            continue
        best_cp = None
        best_dist = math.inf
        for a, b in segments:
            cp, _t = _closest_point_on_segment(v.co, a, b)
            d = (v.co - cp).length
            if d < best_dist:
                best_dist = d
                best_cp = cp
        if best_cp is not None and best_dist < 0.085:
            # Smoothly blend from 1.0 at shoulder seam to radial_scale down the sleeve
            blend = min(1.0, max(0.0, (abs(v.co.x) - (sh_x_min + 0.012)) / 0.045))
            s = 1.0 - blend * (1.0 - radial_scale)
            v.co = best_cp + (v.co - best_cp) * s
            adjusted += 1

    shirt_obj.data.update()
    bpy.context.view_layer.update()
    return adjusted


def main() -> None:
    os.makedirs(_RENDERS_DIR, exist_ok=True)
    models_dir = os.path.join(_REPO_ROOT, "public", "models")
    os.makedirs(models_dir, exist_ok=True)

    specs = [
        {
            "cfg": {
                "name": "CrowdMale",
                "target_height": 1.78,
                "body_type": "male_lean",
                "skin_color": (0.84, 0.69, 0.58),
                "eye_color": (0.34, 0.42, 0.30),
                "hair_color": (0.19, 0.13, 0.09),
                "hair_accent": (0.27, 0.19, 0.13),
                "hair_style": "crowd_short",
                "freckle_strength": 0.08,
                "stubble": 0.30,
                "eyeliner": 0.06,
                "shirt_style": "flannel",
                "shirt_color": (0.48, 0.16, 0.14),       # Oxblood / rust indie flannel
                "shirt_accent": (0.12, 0.13, 0.15),      # Charcoal plaid stripe
                "jacket_style": "casual_jacket",
                "jacket_color": (0.18, 0.21, 0.18),      # Washed dark olive-slate chore jacket
                "jacket_accent": (0.26, 0.28, 0.24),
                "pants_style": "jeans",
                "pants_color": (0.13, 0.17, 0.25),       # Worn dark indigo denim
                "boot_style": "hightops",
                "boot_color": (0.13, 0.13, 0.15),        # Vintage charcoal canvas hightops
                "sole_color": (0.82, 0.80, 0.74),        # Off-white rubber sole & laces
                "include_sway": True,
                "subsurf_levels": 1,
                "seed": 107,
            },
            "tuck_sleeves": True,
            "export_path": os.path.join(models_dir, "char_crowd_m.glb"),
            "render_sheet_path": os.path.join(_RENDERS_DIR, "char_crowd_m_sheet.png"),
        },
        {
            "cfg": {
                "name": "CrowdFemale",
                "target_height": 1.67,
                "body_type": "female_slim",
                "skin_color": (0.87, 0.74, 0.64),
                "eye_color": (0.26, 0.38, 0.48),
                "hair_color": (0.34, 0.18, 0.11),        # Warm auburn-chestnut waves
                "hair_accent": (0.48, 0.27, 0.16),
                "hair_style": "crowd_wavy",
                "freckle_strength": 0.12,
                "stubble": 0.0,
                "eyeliner": 0.28,
                "shirt_style": "tshirt",
                "shirt_color": (0.17, 0.16, 0.19),       # Faded vintage band charcoal tee
                "shirt_accent": (0.68, 0.64, 0.58),
                "jacket_style": "moto_leather",
                "jacket_color": (0.22, 0.14, 0.19),      # Rich deep plum-slate moto leather
                "jacket_accent": (0.30, 0.20, 0.26),
                "pants_style": "jeans",
                "pants_color": (0.11, 0.12, 0.16),       # Washed black-indigo slim denim
                "boot_style": "ankle_boots",
                "boot_color": (0.14, 0.10, 0.09),        # Burnished espresso leather ankle boots
                "sole_color": (0.06, 0.05, 0.05),
                "include_sway": True,
                "subsurf_levels": 1,
                "seed": 214,
            },
            "tuck_sleeves": False,
            "export_path": os.path.join(models_dir, "char_crowd_f.glb"),
            "render_sheet_path": os.path.join(_RENDERS_DIR, "char_crowd_f_sheet.png"),
        },
    ]

    for spec in specs:
        cfg = spec["cfg"]
        res = build_human_character(cfg)
        arm_obj = res["armature"]

        if spec["tuck_sleeves"]:
            shirt_obj = next((m for m in res["meshes"] if m.name.endswith("_Shirt")), None)
            if shirt_obj is not None:
                n_adj = _tuck_inner_shirt_sleeves(arm_obj, shirt_obj, radial_scale=0.74)
                print(f"[build_char_crowd] Tucked {n_adj} sleeve verts on {shirt_obj.name}")

        stats = export_clean_glb(spec["export_path"], export_animations=True)

        # Head close-up target in world space (canonical head_z ~ 1.66 * scale + root.z)
        scale_f = arm_obj.scale.z
        head_z = 1.66 * scale_f + arm_obj.location.z
        render_turnaround_sheet(
            spec["render_sheet_path"],
            target_objs=[arm_obj],
            close_up_center=(0.0, -0.02, head_z),
            close_up_dist=0.52,
        )

        glb_path = stats["filepath"]
        glb_anims = _inspect_glb_animations(glb_path)
        size_mb = stats["size_mb"]
        print(
            f"[build_char_crowd] {cfg['name']}: "
            f"height={res['height']:.3f}m, "
            f"size={size_mb:.3f}MB, "
            f"actions={res['actions']}, "
            f"glb_anims={glb_anims}, "
            f"sheet={spec['render_sheet_path']}"
        )
        for req_anim in ("Idle", "Walking", "Sway"):
            if req_anim not in glb_anims:
                raise RuntimeError(f"Missing required animation '{req_anim}' in {glb_path}")
        if size_mb >= 1.5:
            raise RuntimeError(f"GLB size {size_mb:.3f} MB exceeds 1.5 MB budget for {glb_path}")


if __name__ == "__main__":
    main()
