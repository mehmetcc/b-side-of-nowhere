"""Studio-quality sculpted, rigged, and animated human character generator for Blender 5.2.1 LTS.

Exports ``build_human_character(cfg: dict) -> dict`` which constructs:
- A continuous, Catmull-Clark Subsurfed anatomical body mesh (ankles -> legs ->
  pelvis -> torso -> shoulders -> A-pose arms -> palms + 4 fingers + thumb ->
  neck -> sculpted head/face with nose, lips, chin, ears, recessed eye sockets).
- Glossy 3D eyeball spheres + lash rims seated behind sculpted almond eyelids,
  matching ``pbr_studio_lib.tex_human_face_and_skin`` frontal UV landmarks.
- Layered draped clothing shells (pants/pleated skirt, shirt/hoodie/tie/flannel,
  outer jacket/vest/cardigan/trench coat + accessories, sculpted footwear)
  with ``SOLIDIFY`` + ``SUBSURF``.
- Curved, tapered strand-lock hair meshes (and beard locks where configured)
  mapped root-to-tip for ``pbr_studio_lib.tex_hair_strands``.
- 19-bone Mixamo-named humanoid armature with smooth multi-bone Gaussian
  skinning (max 4 influences per vertex) and NLA-stashed ``Idle``,
  ``Walking``, and optional ``Sway`` actions ready for glTF/Three.js export.
"""

from __future__ import annotations

import math
import os
import random
import sys
from typing import Any, Optional

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from pbr_studio_lib import (  # noqa: E402
    add_smooth_subsurf,
    clear_scene,
    export_clean_glb,
    ground_hierarchy_to_z0,
    make_image,
    make_pbr_material,
    render_turnaround_sheet,
    tex_denim,
    tex_flannel_plaid,
    tex_hair_strands,
    tex_human_face_and_skin,
    tex_knit_sweater,
    tex_leather,
    tex_wool_suit,
)

# Canonical construction height before uniform scaling to cfg['target_height']
_CANON_H = 1.75

# Exact Mixamo bone names expected by src/art/characters.ts & characterAnimations.ts
MIXAMO_BONE_NAMES = (
    "mixamorigHips",
    "mixamorigSpine",
    "mixamorigSpine1",
    "mixamorigNeck",
    "mixamorigHead",
    "mixamorigLeftShoulder",
    "mixamorigLeftArm",
    "mixamorigLeftForeArm",
    "mixamorigLeftHand",
    "mixamorigRightShoulder",
    "mixamorigRightArm",
    "mixamorigRightForeArm",
    "mixamorigRightHand",
    "mixamorigLeftUpLeg",
    "mixamorigLeftLeg",
    "mixamorigLeftFoot",
    "mixamorigRightUpLeg",
    "mixamorigRightLeg",
    "mixamorigRightFoot",
)

# Non-uniform angular spacing around 24-column torso/head rings (radians from -Y front)
# Col 0 = front center (0 deg), 1 = nostril/inner-eye (11.5 deg), 2 = eye-center (24 deg),
# 3 = outer-eye/cheek (38 deg), 4 = temple/jaw (54 deg), 5 = pre-ear (71 deg), 6 = +X side (90 deg)
_HEAD_ANGLES_24 = [
    math.radians(a)
    for a in (
        0.0,
        11.5,
        24.0,
        38.0,
        54.0,
        71.0,
        90.0,
        108.0,
        126.0,
        144.0,
        162.0,
        171.0,
        180.0,
        189.0,
        198.0,
        216.0,
        234.0,
        252.0,
        270.0,
        289.0,
        306.0,
        322.0,
        336.0,
        348.5,
    )
]


# ---------------------------------------------------------------------------
# Color & Proportion Helpers
# ---------------------------------------------------------------------------


def _to_srgb_rgb(color: Any, fallback: tuple[float, float, float] = (0.5, 0.5, 0.5)) -> tuple[float, float, float]:
    """Normalize hex int or RGB/RGBA tuple into sRGB float 3-tuple (0..1)."""
    if color is None:
        return fallback
    if isinstance(color, int):
        r = ((color >> 16) & 0xFF) / 255.0
        g = ((color >> 8) & 0xFF) / 255.0
        b = (color & 0xFF) / 255.0
        return (r, g, b)
    if isinstance(color, (tuple, list)) and len(color) >= 3:
        vals = [float(color[0]), float(color[1]), float(color[2])]
        if max(vals) > 1.0:
            vals = [v / 255.0 for v in vals]
        return (
            max(0.0, min(1.0, vals[0])),
            max(0.0, min(1.0, vals[1])),
            max(0.0, min(1.0, vals[2])),
        )
    return fallback


def _srgb_chan_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def _srgb_to_linear_rgba(rgb: tuple[float, float, float], alpha: float = 1.0) -> tuple[float, float, float, float]:
    return (
        _srgb_chan_to_linear(rgb[0]),
        _srgb_chan_to_linear(rgb[1]),
        _srgb_chan_to_linear(rgb[2]),
        float(alpha),
    )


def _scale_rgb(rgb: tuple[float, float, float], factor: float, add: float = 0.0) -> tuple[float, float, float]:
    return (
        max(0.0, min(1.0, rgb[0] * factor + add)),
        max(0.0, min(1.0, rgb[1] * factor + add)),
        max(0.0, min(1.0, rgb[2] * factor + add)),
    )


def _body_profile(body_type: str) -> dict[str, float]:
    """Return canonical anatomical dimensions (at H = 1.75m) for each body_type."""
    profiles = {
        "female_slim": {
            "hip_x": 0.090,
            "hip_rx": 0.164,
            "hip_ry": 0.106,
            "glute_y": 0.018,
            "waist_rx": 0.114,
            "waist_ry": 0.082,
            "rib_rx": 0.136,
            "rib_ry": 0.095,
            "chest_rx": 0.148,
            "chest_ry": 0.105,
            "bust_proj": 0.022,
            "shoulder_x": 0.172,
            "thigh_scale": 0.94,
            "calf_scale": 0.92,
            "arm_scale": 0.88,
            "neck_rx": 0.044,
            "neck_ry": 0.047,
            "jaw_width": 0.88,
            "brow_proj": 0.002,
            "chin_proj": 0.000,
        },
        "female_soft": {
            "hip_x": 0.096,
            "hip_rx": 0.180,
            "hip_ry": 0.116,
            "glute_y": 0.024,
            "waist_rx": 0.126,
            "waist_ry": 0.090,
            "rib_rx": 0.142,
            "rib_ry": 0.102,
            "chest_rx": 0.154,
            "chest_ry": 0.112,
            "bust_proj": 0.028,
            "shoulder_x": 0.176,
            "thigh_scale": 1.04,
            "calf_scale": 0.98,
            "arm_scale": 0.94,
            "neck_rx": 0.045,
            "neck_ry": 0.048,
            "jaw_width": 0.90,
            "brow_proj": 0.001,
            "chin_proj": 0.000,
        },
        "male_lean": {
            "hip_x": 0.092,
            "hip_rx": 0.158,
            "hip_ry": 0.102,
            "glute_y": 0.012,
            "waist_rx": 0.136,
            "waist_ry": 0.094,
            "rib_rx": 0.156,
            "rib_ry": 0.108,
            "chest_rx": 0.172,
            "chest_ry": 0.114,
            "bust_proj": 0.008,
            "shoulder_x": 0.204,
            "thigh_scale": 1.00,
            "calf_scale": 1.00,
            "arm_scale": 1.03,
            "neck_rx": 0.052,
            "neck_ry": 0.055,
            "jaw_width": 1.02,
            "brow_proj": 0.006,
            "chin_proj": 0.004,
        },
        "male_broad": {
            "hip_x": 0.098,
            "hip_rx": 0.172,
            "hip_ry": 0.112,
            "glute_y": 0.014,
            "waist_rx": 0.154,
            "waist_ry": 0.106,
            "rib_rx": 0.174,
            "rib_ry": 0.120,
            "chest_rx": 0.192,
            "chest_ry": 0.128,
            "bust_proj": 0.012,
            "shoulder_x": 0.226,
            "thigh_scale": 1.12,
            "calf_scale": 1.08,
            "arm_scale": 1.16,
            "neck_rx": 0.062,
            "neck_ry": 0.063,
            "jaw_width": 1.06,
            "brow_proj": 0.009,
            "chin_proj": 0.005,
        },
    }
    return profiles.get(body_type, profiles["female_slim"])


def _normalize_cfg(cfg: dict) -> dict:
    """Fill defaults and normalize colors in configuration dictionary."""
    out = dict(cfg)
    out.setdefault("name", "Character")
    out.setdefault("target_height", 1.72)
    out.setdefault("body_type", "female_slim")
    out.setdefault("hair_style", "wavy_curls_shoulder")
    out.setdefault("pants_style", "jeans")
    out.setdefault("shirt_style", "crewneck")
    out.setdefault("jacket_style", "moto_leather")
    out.setdefault("boot_style", "combat_boots")
    out.setdefault("include_sway", False)
    out.setdefault("subsurf_levels", 1)
    out.setdefault("seed", 42)
    out.setdefault("freckle_strength", 0.08)
    out.setdefault("stubble", 0.0)
    out.setdefault("eyeliner", 0.22)
    out.setdefault("emissive_strength", 0.0)

    skin_rgb = _to_srgb_rgb(out.get("skin_color"), (0.85, 0.72, 0.62))
    hair_rgb = _to_srgb_rgb(out.get("hair_color"), (0.35, 0.22, 0.14))
    out["skin_rgb"] = skin_rgb
    out["hair_rgb"] = hair_rgb
    out["hair_accent_rgb"] = (
        _to_srgb_rgb(out.get("hair_accent"))
        if out.get("hair_accent") is not None
        else _scale_rgb(hair_rgb, 0.82, 0.03)
    )
    out["eye_rgb"] = _to_srgb_rgb(out.get("eye_color"), (0.28, 0.38, 0.48))
    out["lip_rgb"] = (
        _to_srgb_rgb(out.get("lip_color"))
        if out.get("lip_color") is not None
        else (
            min(1.0, skin_rgb[0] * 0.86 + 0.12),
            skin_rgb[1] * 0.62 + 0.04,
            skin_rgb[2] * 0.60 + 0.04,
        )
    )
    out["pants_rgb"] = _to_srgb_rgb(out.get("pants_color"), (0.14, 0.16, 0.22))
    out["tights_rgb"] = (
        _to_srgb_rgb(out.get("tights_color")) if out.get("tights_color") is not None else None
    )
    out["shirt_rgb"] = _to_srgb_rgb(out.get("shirt_color"), (0.40, 0.14, 0.18))
    out["shirt_accent_rgb"] = _to_srgb_rgb(out.get("shirt_accent"), (0.10, 0.10, 0.12))
    out["jacket_rgb"] = _to_srgb_rgb(out.get("jacket_color"), (0.12, 0.11, 0.13))
    out["jacket_accent_rgb"] = (
        _to_srgb_rgb(out.get("jacket_accent"))
        if out.get("jacket_accent") is not None
        else (0.86, 0.82, 0.74)
    )
    out["boot_rgb"] = _to_srgb_rgb(out.get("boot_color"), (0.10, 0.09, 0.10))
    out["sole_rgb"] = _to_srgb_rgb(out.get("sole_color"), (0.06, 0.06, 0.07))
    out["emissive_rgb"] = (
        _to_srgb_rgb(out.get("emissive_tint"))
        if out.get("emissive_tint") is not None
        else None
    )

    if out["hair_style"] == "swept_short_beard" and out["stubble"] == 0.0:
        out["stubble"] = 0.45

    return out


# ---------------------------------------------------------------------------
# Procedural Eyeball Texture & Character Materials
# ---------------------------------------------------------------------------


def _make_eyeball_texture(name: str, iris_rgb: tuple[float, float, float]) -> bpy.types.Image:
    """Create a 256x256 sclera + limbal ring + radial iris + pupil texture."""
    size = 256
    lin = np.linspace(0.0, 1.0, size, dtype=np.float32)
    u, v = np.meshgrid(lin, lin, indexing="xy")
    dx = u - 0.5
    dy = v - 0.5
    r = np.sqrt(dx * dx + dy * dy)
    theta = np.arctan2(dy, dx)

    sclera = np.array([0.93, 0.91, 0.89], dtype=np.float32)
    rgb = np.broadcast_to(sclera[None, None, :], (size, size, 3)).copy()

    # Subtle sclera shading at outer corners & upper lid AO
    ao = np.clip(1.0 - 0.25 * np.exp(-((v - 0.72) ** 2) / 0.04) - 0.20 * (r / 0.5) ** 2, 0.60, 1.0)
    rgb *= ao[..., None]

    iris = np.array(iris_rgb, dtype=np.float32)
    iris_r = 0.240
    pupil_r = 0.105
    fibers = 0.84 + 0.30 * np.sin(theta * 28.0 + 0.7 * np.sin(theta * 7.0)) * 0.5

    def _sstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
        t = np.clip((x - e0) / max(1e-6, e1 - e0), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    iris_mask = 1.0 - _sstep(iris_r - 0.016, iris_r + 0.010, r)
    limbal = _sstep(iris_r - 0.048, iris_r - 0.016, r) * iris_mask
    pupil_mask = 1.0 - _sstep(pupil_r - 0.012, pupil_r + 0.008, r)

    iris_shaded = iris[None, None, :] * fibers[..., None] * (0.80 + 0.34 * _sstep(pupil_r, iris_r * 0.75, r)[..., None])
    iris_shaded = iris_shaded * (1.0 - limbal[..., None] * 0.78) + (iris * 0.22)[None, None, :] * (limbal[..., None] * 0.78)

    rgb = rgb * (1.0 - iris_mask[..., None]) + iris_shaded * iris_mask[..., None]
    rgb = rgb * (1.0 - pupil_mask[..., None]) + np.array([0.025, 0.025, 0.032], dtype=np.float32)[None, None, :] * pupil_mask[..., None]

    # Subtle catchlight glint
    glint = np.exp(-(((dx - 0.055) / 0.026) ** 2 + ((dy - 0.060) / 0.026) ** 2))
    rgb = rgb * (1.0 - np.clip(glint[..., None] * 0.75, 0.0, 0.85)) + np.array([1.0, 0.99, 0.96], dtype=np.float32)[None, None, :] * np.clip(glint[..., None] * 0.75, 0.0, 0.85)

    rgba = np.empty((size, size, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(np.round(rgb * 255.0), 0, 255).astype(np.uint8)
    rgba[..., 3] = 255
    return make_image(name, rgba, colorspace="sRGB")


def _build_character_materials(cfg: dict) -> dict[str, bpy.types.Material]:
    """Construct all character PBR materials using pbr_studio_lib procedural textures."""
    prefix = cfg["name"]
    seed = int(cfg["seed"])
    em_col = _srgb_to_linear_rgba(cfg["emissive_rgb"]) if cfg["emissive_rgb"] else None
    em_str = float(cfg.get("emissive_strength", 0.0))

    # 1. Unified Face & Body Skin
    brow_rgb = _scale_rgb(cfg["hair_rgb"], 0.65, 0.04)
    skin_c, skin_r = tex_human_face_and_skin(
        name=f"{prefix}_Skin",
        skin_rgb=cfg["skin_rgb"],
        lip_rgb=cfg["lip_rgb"],
        eyebrow_rgb=brow_rgb,
        iris_rgb=cfg["eye_rgb"],
        freckle_strength=float(cfg["freckle_strength"]),
        stubble=float(cfg["stubble"]),
        eyeliner=float(cfg["eyeliner"]),
        seed=seed + 10,
    )
    mat_skin = make_pbr_material(
        f"{prefix}_SkinMat",
        base_color=_srgb_to_linear_rgba(cfg["skin_rgb"]),
        roughness=0.58,
        subsurface=0.14,
        color_img=skin_c,
        rough_img=skin_r,
        emission_color=em_col,
        emission_strength=em_str * 0.5,
    )

    # 2. Glossy Eyeballs & Lash Rim
    eye_img = _make_eyeball_texture(f"{prefix}_EyeTex", cfg["eye_rgb"])
    mat_eye = make_pbr_material(
        f"{prefix}_EyeMat",
        base_color=(0.95, 0.95, 0.95, 1.0),
        roughness=0.05,
        coat_weight=1.0,
        coat_roughness=0.03,
        color_img=eye_img,
    )
    lash_rgb = _scale_rgb(brow_rgb, 0.35)
    mat_lash = make_pbr_material(
        f"{prefix}_LashMat",
        base_color=_srgb_to_linear_rgba(lash_rgb),
        roughness=0.52,
    )

    # 3. Hair (primary + optional accent)
    hair_tip = _scale_rgb(cfg["hair_rgb"], 1.12, 0.02)
    hair_c, hair_r = tex_hair_strands(
        f"{prefix}_Hair",
        root_rgb=_scale_rgb(cfg["hair_rgb"], 0.78),
        tip_rgb=hair_tip,
        seed=seed + 25,
    )
    mat_hair = make_pbr_material(
        f"{prefix}_HairMat",
        base_color=_srgb_to_linear_rgba(cfg["hair_rgb"]),
        roughness=0.40,
        coat_weight=0.18,
        coat_roughness=0.28,
        color_img=hair_c,
        rough_img=hair_r,
        bump_img=hair_r,
        bump_strength=0.10,
        emission_color=em_col,
        emission_strength=em_str * 0.4,
    )

    ha_c, ha_r = tex_hair_strands(
        f"{prefix}_HairAccent",
        root_rgb=cfg["hair_rgb"],
        tip_rgb=cfg["hair_accent_rgb"],
        seed=seed + 29,
    )
    mat_hair_accent = make_pbr_material(
        f"{prefix}_HairAccentMat",
        base_color=_srgb_to_linear_rgba(cfg["hair_accent_rgb"]),
        roughness=0.42,
        coat_weight=0.16,
        coat_roughness=0.30,
        color_img=ha_c,
        rough_img=ha_r,
        bump_img=ha_r,
        bump_strength=0.09,
        emission_color=em_col,
        emission_strength=em_str * 0.4,
    )

    # 4. Pants / Skirt / Tights
    pants_style = cfg["pants_style"]
    if pants_style in ("trousers", "pleated_skirt"):
        p_c, p_r = tex_wool_suit(
            f"{prefix}_Pants",
            base_rgb=cfg["pants_rgb"],
            herringbone=(pants_style == "trousers"),
            seed=seed + 31,
        )
        p_bump = 0.08
    else:
        p_c, p_r = tex_denim(
            f"{prefix}_Pants",
            base_rgb=cfg["pants_rgb"],
            wash=0.22 if pants_style == "jeans" else 0.12,
            seed=seed + 31,
        )
        p_bump = 0.10
    mat_pants = make_pbr_material(
        f"{prefix}_PantsMat",
        base_color=_srgb_to_linear_rgba(cfg["pants_rgb"]),
        roughness=0.80,
        color_img=p_c,
        rough_img=p_r,
        bump_img=p_r,
        bump_strength=p_bump,
        uv_scale=(2.0, 2.0),
        emission_color=em_col,
        emission_strength=em_str * 0.35,
    )

    tights_rgb = cfg["tights_rgb"] if cfg["tights_rgb"] is not None else cfg["skin_rgb"]
    mat_tights = (
        make_pbr_material(
            f"{prefix}_TightsMat",
            base_color=_srgb_to_linear_rgba(tights_rgb),
            roughness=0.76,
        )
        if cfg["tights_rgb"] is not None
        else mat_skin
    )

    # 5. Inner Shirt / Hoodie / Flannel / Collared
    shirt_style = cfg["shirt_style"]
    if shirt_style == "flannel":
        s_c, s_r = tex_flannel_plaid(
            f"{prefix}_Shirt",
            base_rgb=cfg["shirt_rgb"],
            stripe_rgb=cfg["shirt_accent_rgb"],
            accent_rgb=(0.90, 0.88, 0.84),
            seed=seed + 41,
        )
        s_uv = (2.2, 2.2)
    elif shirt_style in ("hoodie", "crewneck", "vneck"):
        s_c, s_r = tex_knit_sweater(
            f"{prefix}_Shirt",
            base_rgb=cfg["shirt_rgb"],
            seed=seed + 41,
        )
        s_uv = (2.0, 2.0)
    else:
        s_c, s_r = tex_wool_suit(
            f"{prefix}_Shirt",
            base_rgb=cfg["shirt_rgb"],
            herringbone=False,
            seed=seed + 41,
        )
        s_uv = (2.5, 2.5)
    mat_shirt = make_pbr_material(
        f"{prefix}_ShirtMat",
        base_color=_srgb_to_linear_rgba(cfg["shirt_rgb"]),
        roughness=0.82,
        color_img=s_c,
        rough_img=s_r,
        bump_img=s_r,
        bump_strength=0.08,
        uv_scale=s_uv,
        emission_color=em_col,
        emission_strength=em_str * 0.35,
    )
    mat_shirt_accent = make_pbr_material(
        f"{prefix}_ShirtAccentMat",
        base_color=_srgb_to_linear_rgba(cfg["shirt_accent_rgb"]),
        roughness=0.62,
    )

    # 6. Outer Jacket / Vest / Cardigan / Trench Coat
    j_style = cfg["jacket_style"]
    if j_style in ("moto_leather", "leather_vest_flannel"):
        j_c, j_r = tex_leather(
            f"{prefix}_Jacket",
            base_rgb=cfg["jacket_rgb"],
            grain_scale=22.0,
            worn=0.28,
            seed=seed + 51,
        )
        j_uv = (2.0, 2.0)
        j_bump = 0.14
        j_coat = 0.14
    elif j_style in ("denim_vest_hoodie", "oversized_denim"):
        j_c, j_r = tex_denim(
            f"{prefix}_Jacket",
            base_rgb=cfg["jacket_rgb"],
            wash=0.26,
            seed=seed + 51,
        )
        j_uv = (2.0, 2.0)
        j_bump = 0.11
        j_coat = 0.0
    elif j_style in ("cardigan_headphones", "vintage_cardigan"):
        j_c, j_r = tex_knit_sweater(
            f"{prefix}_Jacket",
            base_rgb=cfg["jacket_rgb"],
            seed=seed + 51,
        )
        j_uv = (2.2, 2.2)
        j_bump = 0.14
        j_coat = 0.0
    else:
        j_c, j_r = tex_wool_suit(
            f"{prefix}_Jacket",
            base_rgb=cfg["jacket_rgb"],
            herringbone=True,
            seed=seed + 51,
        )
        j_uv = (2.4, 2.4)
        j_bump = 0.09
        j_coat = 0.0

    mat_jacket = make_pbr_material(
        f"{prefix}_JacketMat",
        base_color=_srgb_to_linear_rgba(cfg["jacket_rgb"]),
        roughness=0.58 if j_coat > 0 else 0.82,
        coat_weight=j_coat,
        coat_roughness=0.35,
        color_img=j_c,
        rough_img=j_r,
        bump_img=j_r,
        bump_strength=j_bump,
        uv_scale=j_uv,
        emission_color=em_col,
        emission_strength=em_str * 0.45,
    )

    # Jacket accent (sherpa fleece / patches / headphone pads)
    ja_c, ja_r = tex_knit_sweater(
        f"{prefix}_JacketAccent",
        base_rgb=cfg["jacket_accent_rgb"],
        seed=seed + 59,
    )
    mat_jacket_accent = make_pbr_material(
        f"{prefix}_JacketAccentMat",
        base_color=_srgb_to_linear_rgba(cfg["jacket_accent_rgb"]),
        roughness=0.88,
        color_img=ja_c,
        rough_img=ja_r,
        bump_img=ja_r,
        bump_strength=0.16,
        uv_scale=(3.0, 3.0),
    )

    # Brushed hardware metal (zippers, buckles, buttons, lapel pin, watch)
    mat_metal = make_pbr_material(
        f"{prefix}_MetalMat",
        base_color=(0.68, 0.66, 0.62, 1.0),
        metallic=0.92,
        roughness=0.28,
    )

    # Dark strap/headphone polymer/leather
    strap_c, strap_r = tex_leather(f"{prefix}_Strap", (0.10, 0.09, 0.09), grain_scale=26.0, worn=0.2, seed=seed + 61)
    mat_strap = make_pbr_material(
        f"{prefix}_StrapMat",
        base_color=(0.04, 0.035, 0.035, 1.0),
        roughness=0.48,
        color_img=strap_c,
        rough_img=strap_r,
    )

    # 7. Boots & Sole
    b_c, b_r = tex_leather(
        f"{prefix}_Boot",
        base_rgb=cfg["boot_rgb"],
        grain_scale=24.0,
        worn=0.24,
        seed=seed + 71,
    )
    mat_boot = make_pbr_material(
        f"{prefix}_BootMat",
        base_color=_srgb_to_linear_rgba(cfg["boot_rgb"]),
        roughness=0.54,
        coat_weight=0.10,
        coat_roughness=0.32,
        color_img=b_c,
        rough_img=b_r,
        bump_img=b_r,
        bump_strength=0.12,
        uv_scale=(2.0, 2.0),
    )
    mat_sole = make_pbr_material(
        f"{prefix}_SoleMat",
        base_color=_srgb_to_linear_rgba(cfg["sole_rgb"]),
        roughness=0.84,
    )

    return {
        "skin": mat_skin,
        "eye": mat_eye,
        "lash": mat_lash,
        "hair": mat_hair,
        "hair_accent": mat_hair_accent,
        "pants": mat_pants,
        "tights": mat_tights,
        "shirt": mat_shirt,
        "shirt_accent": mat_shirt_accent,
        "jacket": mat_jacket,
        "jacket_accent": mat_jacket_accent,
        "metal": mat_metal,
        "strap": mat_strap,
        "boot": mat_boot,
        "sole": mat_sole,
    }


# ---------------------------------------------------------------------------
# Mesh Utility Primitives (Manifold Lofting & Smooth Curves)
# ---------------------------------------------------------------------------


def _loft_rings(bm: bmesh.types.BMesh, rings: list[list[bmesh.types.BMVert]], closed_u: bool = True) -> list[bmesh.types.BMFace]:
    """Bridge consecutive vertex rings with quad faces."""
    faces: list[bmesh.types.BMFace] = []
    for r0, r1 in zip(rings[:-1], rings[1:]):
        n = len(r0)
        limit = n if closed_u else n - 1
        for i in range(limit):
            j = (i + 1) % n
            faces.append(bm.faces.new((r0[i], r0[j], r1[j], r1[i])))
    return faces


def _cap_ring_fan(bm: bmesh.types.BMesh, ring: list[bmesh.types.BMVert], center_co: Vector, flip: bool = False) -> bmesh.types.BMFace:
    """Cap an open vertex ring via a center pole vertex."""
    vc = bm.verts.new(center_co)
    n = len(ring)
    last_f = None
    for i in range(n):
        j = (i + 1) % n
        if flip:
            last_f = bm.faces.new((ring[j], ring[i], vc))
        else:
            last_f = bm.faces.new((ring[i], ring[j], vc))
    return last_f


def _make_ellipse_ring(
    bm: bmesh.types.BMesh,
    center: Vector,
    rx: float,
    ry: float,
    n: int,
    angles: Optional[list[float]] = None,
    y_bias_fn=None,
) -> list[bmesh.types.BMVert]:
    """Create an anatomical elliptical vertex ring facing -Y at angle=0 (CCW viewed from +Z)."""
    verts: list[bmesh.types.BMVert] = []
    for k in range(n):
        th = angles[k] if angles is not None else (2.0 * math.pi * k / n)
        # th=0 -> front (-Y), th=pi/2 -> +X (left), th=pi -> +Y (back), th=3pi/2 -> -X (right)
        x = center.x + rx * math.sin(th)
        y = center.y - ry * math.cos(th)
        z = center.z
        if y_bias_fn is not None:
            dx, dy, dz = y_bias_fn(th, k)
            x += dx
            y += dy
            z += dz
        verts.append(bm.verts.new((x, y, z)))
    return verts


def _create_mesh_object(name: str, bm: bmesh.types.BMesh, materials: list[bpy.types.Material]) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# Unified Sculpted Anatomical Body + Head + Hands
# ---------------------------------------------------------------------------


def _build_leg_rings(
    bm: bmesh.types.BMesh,
    side: int,
    prof: dict[str, float],
    inset: float = 0.0,
) -> list[list[bmesh.types.BMVert]]:
    """Build 12-vertex anatomical leg rings from foot inside boot up to upper thigh.

    ``side``: +1 for Left (+X), -1 for Right (-X).
    Ring index convention (k=0..11):
      - When side == +1 (Left): k=6 is inner (-X), k=3 is front (-Y), k=0 is outer (+X), k=9 is back (+Y).
      - Wait: to match our 24-vert pelvis crotch saddle cleanly:
        On Left (+1): k=0 is +X (outer), k=3 is -Y (front), k=6 is -X (inner), k=9 is +Y (back).
        On Right (-1): k=0 is +X (inner), k=3 is -Y (front), k=6 is -X (outer), k=9 is +Y (back).
    """
    hip_x = prof["hip_x"]
    ts = prof["thigh_scale"]
    cs = prof["calf_scale"]

    # Cross-sections: (z, x_center, y_center, rx, ry)
    specs = [
        (0.032, side * hip_x * 0.92, -0.020, 0.032 * cs, 0.055),  # Foot stub inside boot
        (0.085, side * hip_x * 0.92, 0.010, 0.033 * cs, 0.040),   # Ankle
        (0.185, side * hip_x * 0.92, 0.012, 0.039 * cs, 0.045),   # Lower shin
        (0.330, side * hip_x * 0.93, 0.016, 0.051 * cs, 0.056 * cs),  # Calf belly
        (0.435, side * hip_x * 0.94, 0.004, 0.045 * cs, 0.049),   # Below knee
        (0.485, side * hip_x * 0.95, -0.006, 0.049 * ts, 0.054),  # Knee / patella
        (0.565, side * hip_x * 0.96, -0.002, 0.060 * ts, 0.064 * ts),  # Lower thigh
        (0.690, side * hip_x * 0.97, 0.002, 0.072 * ts, 0.077 * ts),   # Mid thigh
        (0.815, side * hip_x * 0.95, 0.004, 0.078 * ts, 0.083 * ts),   # Upper thigh
    ]

    rings: list[list[bmesh.types.BMVert]] = []
    for z, cx, cy, rx, ry in specs:
        rx_i = max(0.014, rx - inset)
        ry_i = max(0.014, ry - inset)
        ring: list[bmesh.types.BMVert] = []
        for k in range(12):
            # k=0 -> +X, k=3 -> -Y, k=6 -> -X, k=9 -> +Y (CCW viewed from +Z: 0 -> 9 -> 6 -> 3!)
            # Wait: CCW from +Z is +X (0) -> +Y (pi/2) -> -X (pi) -> -Y (3pi/2)
            # We want k=3 to be -Y, k=9 to be +Y, so th = -k * 2pi/12 -> k=0:+X, k=3:-Y, k=6:-X, k=9:+Y
            # Wait: for _loft_rings(r0, r1) with outward normals when r0 is below r1:
            # CCW around +Z is (0 -> 9 -> 6 -> 3), i.e., th = +k * 2pi/12 gives k=0:+X, k=3:+Y, k=6:-X, k=9:-Y.
            # Let's use th = +k * 2pi/12 so CCW from +Z:
            # k=0: +X, k=3: +Y (back), k=6: -X, k=9: -Y (front)!
            th = 2.0 * math.pi * k / 12.0
            vx = cx + rx_i * math.cos(th)
            vy = cy + ry_i * math.sin(th)
            # Subtle patella forward bump at knee (z ~ 0.485, front -Y => sin(th) < -0.5)
            if abs(z - 0.485) < 0.02 and math.sin(th) < -0.5:
                vy -= 0.006
            ring.append(bm.verts.new((vx, vy, z)))
        rings.append(ring)
    return rings


def _build_arm_and_hand(
    bm: bmesh.types.BMesh,
    side: int,
    socket_ring_10: list[bmesh.types.BMVert],
    prof: dict[str, float],
    shoulder_pos: Vector,
    elbow_pos: Vector,
    wrist_pos: Vector,
) -> None:
    """Loft a continuous 10-vertex arm tube from torso socket through elbow & wrist into a sculpted palm + 4 fingers + thumb."""
    arm_s = prof["arm_scale"]

    # Arm centerline waypoints from shoulder socket -> deltoid -> upper arm -> elbow -> forearm -> wrist
    deltoid_pos = shoulder_pos.lerp(elbow_pos, 0.25) + Vector((0.0, 0.0, -0.006))
    mid_upper = shoulder_pos.lerp(elbow_pos, 0.56)
    mid_fore = elbow_pos.lerp(wrist_pos, 0.48)

    arm_stations = [
        (deltoid_pos, 0.037 * arm_s, 0.039 * arm_s),
        (mid_upper, 0.039 * arm_s, 0.041 * arm_s),
        (elbow_pos, 0.034 * arm_s, 0.036 * arm_s),
        (mid_fore, 0.033 * arm_s, 0.035 * arm_s),
        (wrist_pos, 0.023 * arm_s, 0.028 * arm_s),
    ]

    # Align ring local frame with socket_ring_10 orientation:
    # Compute socket centroid & basis so vertex 0..9 matches without twist
    sock_center = sum((v.co for v in socket_ring_10), Vector()) / len(socket_ring_10)
    # Reference direction for vertex 0 of socket_ring_10
    arm_dir_0 = (deltoid_pos - sock_center).normalized()
    ref_u0 = (socket_ring_10[0].co - sock_center)
    ref_u0 = (ref_u0 - arm_dir_0 * ref_u0.dot(arm_dir_0)).normalized()
    # Determine winding sign around arm_dir_0
    ref_u2 = (socket_ring_10[2].co - sock_center)
    ref_u2 = (ref_u2 - arm_dir_0 * ref_u2.dot(arm_dir_0)).normalized()
    wind = 1.0 if arm_dir_0.cross(ref_u0).dot(ref_u2) >= 0.0 else -1.0

    # Find phase angle offset of each socket vertex around arm_dir_0
    ref_v0 = (arm_dir_0.cross(ref_u0) * wind).normalized()
    sock_angles = []
    for v in socket_ring_10:
        d = v.co - sock_center
        sock_angles.append(math.atan2(d.dot(ref_v0), d.dot(ref_u0)))

    arm_rings: list[list[bmesh.types.BMVert]] = [socket_ring_10]
    prev_pos = sock_center
    cur_u = ref_u0
    cur_t = arm_dir_0

    for idx, (pos, r_vert, r_fwd) in enumerate(arm_stations):
        nxt_pos = arm_stations[idx + 1][0] if idx + 1 < len(arm_stations) else (wrist_pos + (wrist_pos - elbow_pos).normalized() * 0.06)
        t_dir = (nxt_pos - prev_pos).normalized()
        rot_q = cur_t.rotation_difference(t_dir)
        cur_u = (rot_q @ cur_u).normalized()
        cur_v = (t_dir.cross(cur_u) * wind).normalized()
        cur_t = t_dir

        # Rotate wrist slightly so palm faces inward toward thigh (dorsal outward, palmar inward)
        ring: list[bmesh.types.BMVert] = []
        for th in sock_angles:
            # r_vert along dorsal/ventral, r_fwd along front(-Y)/back(+Y)
            local = cur_u * (math.cos(th) * r_vert) + cur_v * (math.sin(th) * r_fwd)
            ring.append(bm.verts.new(pos + local))
        arm_rings.append(ring)
        prev_pos = pos

    _loft_rings(bm, arm_rings, closed_u=True)

    # --- Sculpted Palm + 4 Separated Fingers + Opposed Thumb ---
    wrist_ring = arm_rings[-1]
    hand_fwd = (wrist_pos - elbow_pos).normalized()
    # Define clean anatomical hand basis:
    # palm_in = inward toward body (-side*X, slightly -Y)
    # palm_thumb = forward (-Y, slightly +side*X) -> index/thumb edge
    # palm_out = -palm_in (dorsal back of hand)
    palm_thumb = Vector((0.0, -1.0, 0.0))
    palm_thumb = (palm_thumb - hand_fwd * palm_thumb.dot(hand_fwd)).normalized()
    palm_dorsal = (hand_fwd.cross(palm_thumb) * (-side)).normalized()
    # Wait: ensure palm_dorsal points outward (+side*X):
    if palm_dorsal.x * side < 0.0:
        palm_dorsal = -palm_dorsal

    # Match wrist_ring vertex ordering cleanly onto a palm base ring via closest alignment
    # Instead of guessing sock_angles alignment, remap wrist_ring to canonical angles around hand_fwd
    # Create a short transition ring at palm_base (10 verts ordered cleanly) and bridge!
    hand_len = 0.082
    palm_w = 0.038 * arm_s
    palm_t = 0.014 * arm_s

    # Build a 10-vert ring around wrist_pos -> bridge to wrist_ring? Even cleaner:
    # Sort wrist_ring angles around hand_fwd starting from dorsal->thumb->palmar->pinky
    wrist_angles = []
    for v in wrist_ring:
        d = v.co - wrist_pos
        ang = math.atan2(d.dot(palm_thumb), d.dot(palm_dorsal))
        wrist_angles.append(ang)

    # Create palm mid ring (10 verts matching wrist_ring angles, widened & flattened)
    palm_mid_pos = wrist_pos + hand_fwd * (hand_len * 0.48)
    palm_end_pos = wrist_pos + hand_fwd * hand_len

    palm_mid_ring: list[bmesh.types.BMVert] = []
    palm_knuckle_ring: list[bmesh.types.BMVert] = []
    for ang in wrist_angles:
        c = math.cos(ang)
        s = math.sin(ang)
        # Flatten along dorsal/palmar (c), widen along thumb/pinky (s)
        p_mid = palm_mid_pos + palm_dorsal * (c * palm_t * 1.15) + palm_thumb * (s * palm_w * 0.92)
        p_end = palm_end_pos + palm_dorsal * (c * palm_t * 0.92) + palm_thumb * (s * palm_w * 1.02)
        palm_mid_ring.append(bm.verts.new(p_mid))
        palm_knuckle_ring.append(bm.verts.new(p_end))

    _loft_rings(bm, [wrist_ring, palm_mid_ring, palm_knuckle_ring], closed_u=True)

    # Cap distal palm cleanly into a rounded knuckle pad, then attach 4 sculpted fingers + 1 opposed thumb!
    #Wait: to keep the mesh 100% continuous & manifold (zero floating fingers!),
    # reorder palm_knuckle_ring by angle so we can build a clean 4-quad distal palm face strip!
    ordered = sorted(range(10), key=lambda i: wrist_angles[i])
    # In ordered[0..9]:
    # ang ~ 0 is dorsal, +pi/2 is thumb/index, +-pi is palmar, -pi/2 is pinky.
    # Let's build an explicit 4x1 grid of 10 verts at palm_end_pos + 0.008*hand_fwd?
    # Actually, simpler & 100% manifold: cap palm_knuckle_ring with a rounded knuckle ridge (4 quads spanning dorsal<->palmar!)
    # Check: a 10-vert ring has 5 dorsal-ish verts and 5 palmar-ish verts!
    # Pick indices closest to angles:
    def _pick_at(target_ang: float) -> int:
        best_i = 0
        best_d = 999.0
        for i, a in enumerate(wrist_angles):
            da = abs((a - target_ang + math.pi) % (2.0 * math.pi) - math.pi)
            if da < best_d:
                best_d = da
                best_i = i
        return best_i

    # Build a clean 10-vert -> 4-finger-column bridge using exact ordered cycle of palm_knuckle_ring:
    # Rotate `ordered` so ordered[0] is closest to dorsal-thumb (+pi/4)
    start_pos_idx = ordered.index(_pick_at(math.pi * 0.5))
    cyc = ordered[start_pos_idx:] + ordered[:start_pos_idx]
    # cyc[0] = index/thumb side (+pi/2)
    # cyc[1,2,3,4] = dorsal side (index -> pinky)
    # cyc[5] = pinky side (-pi/2)
    # cyc[6,7,8,9] = palmar side (pinky -> index)
    # Connect pairs across the palm tip: (cyc[1]..cyc[9]), (cyc[2]..cyc[8]), (cyc[3]..cyc[7]), (cyc[4]..cyc[6])!
    # That partitions the 10-gon into 5 clean quads across the distal palm:
    tip_quads = [
        (cyc[0], cyc[1], cyc[9]),              # triangle at index edge? Make it quad by adding 1 edge or 4 quads + 2 side tris -> actually 4 quads if cyc[0], cyc[1], cyc[2], cyc[9] etc.!
    ]
    # Wait: a 10-gon splits cleanly into 4 quads! Look:
    # Q0: (cyc[0], cyc[1], cyc[8], cyc[9])  -> wait: cyc[0]-cyc[1], cyc[9]-cyc[0] are 2 boundary edges, plus cyc[8]-cyc[9] = 3 boundary edges!
    # Q1: (cyc[1], cyc[2], cyc[7], cyc[8])  -> 2 boundary edges (cyc[1]-cyc[2], cyc[7]-cyc[8])
    # Q2: (cyc[2], cyc[3], cyc[6], cyc[7])  -> 2 boundary edges (cyc[2]-cyc[3], cyc[6]-cyc[7])
    # Q3: (cyc[3], cyc[4], cyc[5], cyc[6])  -> 3 boundary edges (cyc[3]-cyc[4], cyc[4]-cyc[5], cyc[5]-cyc[6])
    # Check total boundary edges: 3 + 2 + 2 + 3 = 10 edges!! ALL QUADS!! ZERO TRIANGLES!!
    finger_sockets = [
        bm.faces.new((palm_knuckle_ring[cyc[0]], palm_knuckle_ring[cyc[1]], palm_knuckle_ring[cyc[8]], palm_knuckle_ring[cyc[9]])),
        bm.faces.new((palm_knuckle_ring[cyc[1]], palm_knuckle_ring[cyc[2]], palm_knuckle_ring[cyc[7]], palm_knuckle_ring[cyc[8]])),
        bm.faces.new((palm_knuckle_ring[cyc[2]], palm_knuckle_ring[cyc[3]], palm_knuckle_ring[cyc[6]], palm_knuckle_ring[cyc[7]])),
        bm.faces.new((palm_knuckle_ring[cyc[3]], palm_knuckle_ring[cyc[4]], palm_knuckle_ring[cyc[5]], palm_knuckle_ring[cyc[6]])),
    ]

    # Extrude 4 separated fingers cleanly:
    # First extrude each finger socket slightly into a shrunk base (creating inter-digital web clearance!)
    finger_specs = [
        (0.068, 0.0082, 0.04, 0.14),   # Index
        (0.075, 0.0084, 0.00, 0.17),   # Middle
        (0.070, 0.0079, -0.04, 0.20),  # Ring
        (0.056, 0.0070, -0.09, 0.24),  # Pinky
    ]
    for f_face, (f_len, f_rad, splay, curl) in zip(finger_sockets, finger_specs):
        # Extrude face individually so each finger has its own independent 4-sided tube!
        cur_f = f_face
        seg_fracs = (0.42, 0.32, 0.26)
        seg_scales = (0.76, 0.88, 0.72)
        f_dir = (hand_fwd + palm_thumb * splay).normalized()
        for s_idx, (frac, sc) in enumerate(zip(seg_fracs, seg_scales)):
            # Slight natural inward finger curl toward palm (-palm_dorsal)
            seg_dir = (f_dir - palm_dorsal * (curl * (s_idx + 1) * 0.55)).normalized()
            res = bmesh.ops.extrude_discrete_faces(bm, faces=[cur_f])
            new_face = res["faces"][0]
            f_center = new_face.calc_center_median()
            # Project onto clean scaled cross-section around f_center
            step_vec = seg_dir * (f_len * frac)
            for v in new_face.verts:
                off = v.co - f_center
                if s_idx == 0:
                    # Shrink first knuckle base to 72% so adjacent fingers have real air gap!
                    off *= 0.70
                else:
                    off *= sc
                v.co = f_center + off + step_vec
            cur_f = new_face

    # Extrude opposed Thumb from the radial/thumb-side quad on palm_mid -> palm_knuckle:
    # Find the quad between cyc[9]->cyc[0] on palm_mid..palm_knuckle
    thumb_quad = None
    v_a = palm_knuckle_ring[cyc[0]]
    v_b = palm_knuckle_ring[cyc[9]]
    for f in v_a.link_faces:
        if v_b in f.verts and f not in finger_sockets:
            thumb_quad = f
            break
    if thumb_quad is not None:
        cur_tf = thumb_quad
        thumb_dir_base = (hand_fwd * 0.68 + palm_thumb * 0.65 - palm_dorsal * 0.34).normalized()
        for t_idx, (t_len, t_sc) in enumerate(((0.026, 0.68), (0.022, 0.84), (0.018, 0.68))):
            res = bmesh.ops.extrude_discrete_faces(bm, faces=[cur_tf])
            nf = res["faces"][0]
            fc = nf.calc_center_median()
            t_dir = (thumb_dir_base - palm_dorsal * (0.14 * t_idx)).normalized()
            for v in nf.verts:
                v.co = fc + (v.co - fc) * t_sc + t_dir * t_len
            cur_tf = nf


def _add_sculpted_ear(
    bm: bmesh.types.BMesh,
    ear_quads: list[bmesh.types.BMFace],
    side: int,
) -> None:
    """Extrude and sculpt a realistic pinna ear from lateral head quads."""
    if not ear_quads:
        return
    # Merge the 2 ear quads into one clean base face if adjacent, or extrude region
    res = bmesh.ops.extrude_face_region(bm, geom=ear_quads)
    ext_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    ext_faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
    if not ext_verts:
        return
    center = sum((v.co for v in ext_verts), Vector()) / len(ext_verts)
    for v in ext_verts:
        rel = v.co - center
        # Flare ear outward (+/- X) and sweep slightly back (+Y)
        v.co.x += side * 0.012
        v.co.y += 0.008 + rel.y * 0.15
        v.co.z = center.z + rel.z * 0.92
    # Second outer helix ridge step
    res2 = bmesh.ops.extrude_face_region(bm, geom=ext_faces)
    ext2_verts = [g for g in res2["geom"] if isinstance(g, bmesh.types.BMVert)]
    for v in ext2_verts:
        rel = v.co - center
        v.co.x += side * 0.005
        v.co.y += 0.005
        v.co.z = center.z + rel.z * 0.72
    # Slight concha indentation on middle back vertices
    bmesh.ops.delete(bm, geom=ear_quads, context="FACES_ONLY")


def _build_body_mesh(cfg: dict, prof: dict[str, float], mat_skin: bpy.types.Material) -> tuple[bpy.types.Object, dict[str, Vector]]:
    """Construct the continuous sculpted anatomical body + head + hands mesh.

    Returns ``(body_obj, landmarks)`` where ``landmarks`` contains canonical joint
    and facial feature positions for clothing, hair, eyeballs, and armature alignment.
    """
    bm = bmesh.new()
    hip_x = prof["hip_x"]

    # 1. Build Left (+1) and Right (-1) continuous 12-vert legs
    leg_l = _build_leg_rings(bm, +1, prof)
    leg_r = _build_leg_rings(bm, -1, prof)
    _loft_rings(bm, leg_l, closed_u=True)
    _loft_rings(bm, leg_r, closed_u=True)
    # Cap bottom foot stubs inside boots
    _cap_ring_fan(bm, leg_l[0], Vector((hip_x * 0.92, -0.030, 0.025)), flip=True)
    _cap_ring_fan(bm, leg_r[0], Vector((-hip_x * 0.92, -0.030, 0.025)), flip=True)

    # 2. Manifold 24-vertex Pelvis Crotch Saddle bridging leg_l[-1] and leg_r[-1]
    L = leg_l[-1]  # k=0:+X, k=3:+Y(back), k=6:-X(inner), k=9:-Y(front)
    R = leg_r[-1]  # k=0:+X(inner), k=3:+Y(back), k=6:-X(outer), k=9:-Y(front)
    p_front = bm.verts.new((0.0, -0.056, 0.858))
    p_mid = bm.verts.new((0.0, 0.002, 0.848))
    p_back = bm.verts.new((0.0, 0.062, 0.858))

    # Left inner quads: L[9]=front -> L[6]=inner -> L[3]=back?
    # Check index direction: on L, inner side (-X) is L[5], L[6], L[7] (back-inner is L[5], mid-inner L[6], front-inner L[7])
    # Wait: th = 2pi*k/12 -> k=5 (150 deg, -X +Y), k=6 (180 deg, -X), k=7 (210 deg, -X -Y)!
    # On R, inner side (+X) is R[11] (330 deg, +X -Y), R[0] (0 deg, +X), R[1] (30 deg, +X +Y)!
    bm.faces.new((L[7], L[6], p_mid, p_front))
    bm.faces.new((L[6], L[5], p_back, p_mid))
    bm.faces.new((p_front, p_mid, R[0], R[11]))
    bm.faces.new((p_mid, p_back, R[1], R[0]))

    # Resulting 24-vertex boundary loop ordered so index 0=front(-Y), 6=+X(left), 12=+Y(back), 18=-X(right):
    # Check winding: from front (0) -> +X (6) -> +Y (12) -> -X (18) is CCW viewed from +Z!
    # Trace boundary:
    # 0: p_front
    # 1..5: L[7], L[8], L[9], L[10], L[11] (front-left -> -Y -> outer-front-left)
    # 6: L[0] (+X outer left)
    # 7..11: L[1], L[2], L[3], L[4], L[5] (back-left -> +Y -> back-inner-left)
    # 12: p_back
    # 13..17: R[1], R[2], R[3], R[4], R[5] (back-inner-right -> +Y -> back-right)
    # 18: R[6] (-X outer right)
    # 19..23: R[7], R[8], R[9], R[10], R[11] (front-right -> -Y -> front-inner-right)
    pelvis_base_ring = [
        p_front,
        L[7], L[8], L[9], L[10], L[11],
        L[0],
        L[1], L[2], L[3], L[4], L[5],
        p_back,
        R[1], R[2], R[3], R[4], R[5],
        R[6],
        R[7], R[8], R[9], R[10], R[11],
    ]

    # 3. Torso Rings (24 verts each, using _HEAD_ANGLES_24 alignment: 0=-Y front, 6=+X, 12=+Y, 18=-X)
    def _torso_ring(z: float, cy: float, rx: float, ry: float, mode: str = "normal") -> list[bmesh.types.BMVert]:
        def _sculpt(th: float, k: int) -> tuple[float, float, float]:
            dx = dy = dz = 0.0
            # Front (-Y: cos(th) > 0), Back (+Y: cos(th) < 0)
            front_w = max(0.0, math.cos(th))
            back_w = max(0.0, -math.cos(th))
            if mode == "hip":
                # Gluteal fullness in back + subtle hip curve
                dy += back_w ** 1.4 * prof["glute_y"]
                dy -= front_w ** 2 * 0.005
            elif mode == "chest":
                # Bust / pectoral contour centered around +/- 35 deg on front
                pect = math.exp(-((abs(math.sin(th)) - 0.52) / 0.34) ** 2) * (front_w ** 1.3)
                dy -= pect * prof["bust_proj"]
                # Subtle shoulder blade contour in back
                scap = math.exp(-((abs(math.sin(th)) - 0.45) / 0.32) ** 2) * (back_w ** 1.5)
                dy += scap * 0.008
                # Sternum groove at front center
                dy += math.exp(-(math.sin(th) / 0.18) ** 2) * front_w * 0.006
            elif mode == "shoulder":
                # Clavicle line forward, natural trapezius-to-acromion downward slope
                dy -= front_w * 0.004
                lat = max(0.0, (abs(math.sin(th)) - 0.52) / 0.48)
                dz += (1.0 - abs(math.sin(th))) * 0.004 - 0.012 * (lat ** 1.3)
            return (dx, dy, dz)

        return _make_ellipse_ring(bm, Vector((0.0, cy, z)), rx, ry, 24, _HEAD_ANGLES_24, _sculpt)

    r_hip_low = _torso_ring(0.905, 0.004, prof["hip_rx"], prof["hip_ry"], "hip")
    r_hip_mid = _torso_ring(0.965, 0.005, prof["hip_rx"] * 0.96, prof["hip_ry"] * 0.95, "hip")
    r_waist = _torso_ring(1.055, 0.002, prof["waist_rx"], prof["waist_ry"])
    r_rib = _torso_ring(1.155, 0.000, prof["rib_rx"], prof["rib_ry"])
    r_chest = _torso_ring(1.255, -0.004, prof["chest_rx"], prof["chest_ry"], "chest")

    # 4 rings across shoulder socket zone with natural sloped shoulders
    r_sh_bot = _torso_ring(1.310, -0.004, prof["chest_rx"] * 0.94, prof["chest_ry"] * 0.87, "chest")
    r_sh_m1 = _torso_ring(1.340, -0.004, prof["shoulder_x"] * 0.82, prof["chest_ry"] * 0.81, "shoulder")
    r_sh_m2 = _torso_ring(1.368, -0.004, prof["shoulder_x"] * 0.83, prof["chest_ry"] * 0.76, "shoulder")
    r_sh_top = _torso_ring(1.396, -0.005, prof["shoulder_x"] * 0.73, prof["chest_ry"] * 0.69, "shoulder")
    r_trap = _torso_ring(1.434, -0.005, prof["neck_rx"] * 1.55, prof["neck_ry"] * 1.22)

    # Loft lower torso (pelvis -> sh_bot)
    _loft_rings(bm, [pelvis_base_ring, r_hip_low, r_hip_mid, r_waist, r_rib, r_chest, r_sh_bot], closed_u=True)

    # Loft shoulder zone WITH 10-vert arm openings at Left (k=5,6,7) and Right (k=17,18,19):
    # Skip torso wall quads where i in {5, 6} or i in {17, 18} across the 3 vertical spans [sh_bot..sh_top]
    sh_rings = [r_sh_bot, r_sh_m1, r_sh_m2, r_sh_top]
    for r0, r1 in zip(sh_rings[:-1], sh_rings[1:]):
        for i in range(24):
            if i in (5, 6, 17, 18):
                continue
            j = (i + 1) % 24
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    # Loft upper shoulder -> trapezius -> neck base
    _loft_rings(bm, [r_sh_top, r_trap], closed_u=True)

    # Extract 10-vertex Left & Right arm socket loops:
    # Left (+X): bottom [5,6,7], up back [m1[7], m2[7], top[7]], top [6,5], down front [m2[5], m1[5]]
    left_arm_socket = [
        r_sh_bot[5], r_sh_bot[6], r_sh_bot[7],
        r_sh_m1[7], r_sh_m2[7], r_sh_top[7],
        r_sh_top[6], r_sh_top[5],
        r_sh_m2[5], r_sh_m1[5],
    ]
    # Right (-X): bottom [19,18,17], up front [m1[17], m2[17], top[17]], top [18,19], down back [m2[19], m1[19]]
    right_arm_socket = [
        r_sh_bot[19], r_sh_bot[18], r_sh_bot[17],
        r_sh_m1[17], r_sh_m2[17], r_sh_top[17],
        r_sh_top[18], r_sh_top[19],
        r_sh_m2[19], r_sh_m1[19],
    ]

    # Build A-pose arms (~44 deg downward) & sculpted hands
    sh_x = prof["shoulder_x"]
    sh_z = 1.370
    arm_upper_len = 0.275
    arm_fore_len = 0.250
    a_pose_ang = math.radians(44.0)
    ca, sa = math.cos(a_pose_ang), math.sin(a_pose_ang)

    l_sh = Vector((sh_x, 0.004, sh_z))
    l_elb = Vector((sh_x + ca * arm_upper_len, 0.014, sh_z - sa * arm_upper_len))
    l_wri = Vector((l_elb.x + ca * arm_fore_len * 0.96, -0.012, l_elb.z - sa * arm_fore_len * 1.03))

    r_sh = Vector((-sh_x, 0.004, sh_z))
    r_elb = Vector((-l_elb.x, l_elb.y, l_elb.z))
    r_wri = Vector((-l_wri.x, l_wri.y, l_wri.z))

    _build_arm_and_hand(bm, +1, left_arm_socket, prof, l_sh, l_elb, l_wri)
    _build_arm_and_hand(bm, -1, right_arm_socket, prof, r_sh, r_elb, r_wri)

    # 4. Continuous Neck & Sculpted Human Head (24-vert rings up to crown)
    nrx, nry = prof["neck_rx"], prof["neck_ry"]
    jw = prof["jaw_width"]
    brow_p = prof["brow_proj"]
    chin_p = prof["chin_proj"]

    # Head center y = -0.008, cranium rx=0.077, ry=0.095
    # Shortened chin-to-mouth (~20% tighter), tapered jaw, defined cheekbones & brow
    head_specs = [
        # (z, cy, rx, ry, mode)
        (1.466, -0.006, nrx * 1.05, nry * 1.03, "neck"),
        (1.508, -0.008, nrx * 0.97, nry * 0.97, "neck"),
        (1.538, -0.005, nrx * 0.98, nry * 1.02, "submental"),
        (1.554, -0.011, 0.050 * jw, 0.068, "chin"),
        (1.570, -0.010, 0.058 * jw, 0.075, "lower_lip"),
        (1.584, -0.009, 0.064 * jw, 0.080, "lip_line"),
        (1.598, -0.008, 0.068, 0.084, "upper_lip"),
        (1.613, -0.007, 0.072, 0.088, "nose_tip"),
        (1.630, -0.006, 0.075, 0.091, "nose_bridge"),
        (1.643, -0.005, 0.076, 0.092, "eye_low"),
        (1.652, -0.005, 0.076, 0.092, "eye_high"),
        (1.666, -0.005, 0.075, 0.092, "brow"),
        (1.689, -0.004, 0.074, 0.091, "forehead"),
        (1.714, -0.002, 0.067, 0.084, "cranium"),
        (1.736, 0.002, 0.048, 0.064, "cranium"),
        (1.748, 0.005, 0.024, 0.034, "cranium"),
    ]

    head_rings: list[list[bmesh.types.BMVert]] = [r_trap]
    for z_h, cy_h, rx_h, ry_h, mode in head_specs:
        def _face_sculpt(th: float, k: int, m=mode) -> tuple[float, float, float]:
            dx = dy = dz = 0.0
            sym_k = k if k <= 12 else 24 - k
            s_sign = 1.0 if k <= 12 else -1.0
            if m == "submental":
                if sym_k == 0:
                    dy -= 0.003
                elif sym_k in (1, 2):
                    dy -= 0.002
            elif m == "chin":
                if sym_k == 0:
                    dy -= 0.013 + chin_p
                elif sym_k == 1:
                    dy -= 0.010 + chin_p * 0.65
                elif sym_k == 2:
                    dy -= 0.004
                elif sym_k == 3:
                    dy += 0.002
                elif sym_k == 4:
                    dx -= s_sign * 0.002
            elif m == "lower_lip":
                if sym_k == 0:
                    dy -= 0.013
                elif sym_k == 1:
                    dy -= 0.009
                    dx += s_sign * 0.003
                elif sym_k == 2:
                    dy -= 0.003
                elif sym_k == 3:
                    dy += 0.002  # subtle buccal hollow below cheekbone
            elif m == "lip_line":
                if sym_k == 0:
                    dy -= 0.014
                elif sym_k == 1:
                    dy -= 0.008
                    dx += s_sign * 0.004
                elif sym_k == 3:
                    dy += 0.002
            elif m == "upper_lip":
                if sym_k == 0:
                    dy -= 0.015
                elif sym_k == 1:
                    dy -= 0.009
            elif m == "nose_tip":
                if sym_k == 0:
                    dy -= 0.027
                elif sym_k == 1:
                    dy -= 0.012
                    dx += s_sign * 0.002
                elif sym_k == 2:
                    dy -= 0.008  # malar cheek fullness
                elif sym_k == 3:
                    dy -= 0.004
            elif m == "nose_bridge":
                if sym_k == 0:
                    dy -= 0.018
                elif sym_k == 1:
                    dy -= 0.002
                elif sym_k == 2:
                    dy -= 0.006  # zygomatic cheekbone
                elif sym_k == 3:
                    dy -= 0.007  # lateral zygomatic arch
            elif m in ("eye_low", "eye_high"):
                if sym_k == 0:
                    dy -= 0.013
                elif sym_k == 1:
                    dx += s_sign * 0.001
                    dy += 0.004
                elif sym_k == 2:
                    dx -= s_sign * 0.002
                    dy += 0.008  # deepened orbital socket
                elif sym_k == 3:
                    dx -= s_sign * 0.003
                    dy += 0.003
            elif m == "brow":
                if sym_k <= 2:
                    dy -= 0.012 + brow_p
                elif sym_k == 3:
                    dy -= 0.007 + brow_p * 0.6
            elif m == "forehead":
                if sym_k <= 2:
                    dy -= 0.005
            if 9 <= sym_k <= 12 and m in ("nose_bridge", "eye_low", "eye_high", "brow"):
                dy += 0.007
            return (dx, dy, dz)

        head_rings.append(_make_ellipse_ring(bm, Vector((0.0, cy_h, z_h)), rx_h, ry_h, 24, _HEAD_ANGLES_24, _face_sculpt))

    _loft_rings(bm, head_rings, closed_u=True)
    _cap_ring_fan(bm, head_rings[-1], Vector((0.0, 0.005, 1.752)), flip=False)

    # 5. Sculpt Real Almond Eye Apertures + Recessed Eyelids around Left (k=1..3) and Right (k=21..23)
    # Locate the two quads spanning eye_low (idx 10 in head_rings) -> eye_high (idx 11 in head_rings)
    r_eye_low = head_rings[10]
    r_eye_high = head_rings[11]

    def _open_almond_eye(k_in: int, k_mid: int, k_out: int, side_sign: int) -> None:
        v_in_l, v_mid_l, v_out_l = r_eye_low[k_in], r_eye_low[k_mid], r_eye_low[k_out]
        v_in_h, v_mid_h, v_out_h = r_eye_high[k_in], r_eye_high[k_mid], r_eye_high[k_out]
        mid_edge = bm.edges.get((v_mid_l, v_mid_h))
        if mid_edge is None:
            return
        adj_faces = list(mid_edge.link_faces)
        if len(adj_faces) != 2:
            return
        bmesh.ops.dissolve_edges(bm, edges=[mid_edge], use_verts=False)
        hex_face = next((f for f in v_in_l.link_faces if v_out_h in f.verts), None)
        if hex_face is None:
            return
        bmesh.ops.inset_individual(bm, faces=[hex_face], thickness=0.0020, depth=-0.003)
        eye_cx = side_sign * 0.0285
        eye_cy = -0.0785
        eye_cz = 1.6465
        for v in hex_face.verts:
            dx = v.co.x - eye_cx
            dz = v.co.z - eye_cz
            if abs(dx) < 0.006:
                # Top lid rests gently across upper iris rim; lower lid cradles iris bottom
                if dz >= 0.0:
                    v.co.z = eye_cz + 0.0038
                    v.co.y = eye_cy - 0.0114
                else:
                    v.co.z = eye_cz - 0.0038
                    v.co.y = eye_cy - 0.0108
            else:
                v.co.x = eye_cx + (0.0112 if dx > 0 else -0.0112)
                v.co.z = eye_cz + (0.0005 if (dx * side_sign) > 0 else -0.0004)
                v.co.y = eye_cy - 0.0070
        bmesh.ops.delete(bm, geom=[hex_face], context="FACES_ONLY")

    _open_almond_eye(1, 2, 3, +1)
    _open_almond_eye(23, 22, 21, -1)

    # 6. Sculpted Ears on Left (k=5..7) and Right (k=17..19) at nose_tip..eye_low height
    ear_r0, ear_r1, ear_r2 = head_rings[8], head_rings[9], head_rings[10]
    for k_pair in ((5, 6), (18, 19)):
        s_dir = 1 if k_pair[0] < 12 else -1
        q_list = []
        for ra, rb in ((ear_r0, ear_r1), (ear_r1, ear_r2)):
            for ka, kb in ((k_pair[0], k_pair[1]),):
                f = bm.faces.get((ra[ka], ra[kb], rb[kb], rb[ka]))
                if f is not None:
                    q_list.append(f)
        _add_sculpted_ear(bm, q_list, s_dir)

    # 7. Frontal Projection UV Map on Front Face + Seamless Border Skin UV Elsewhere
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Calibrated so:
    # (u=0.50, v=0.50) = nose bridge (x=0, z=1.6305)
    # (u=0.39, v=0.56) & (u=0.61, v=0.56) = eyes (x=+/-0.0285, z=1.6465)
    # (u=0.50, v=0.34) = lips (x=0, z=1.589)
    uv_scale_m = 0.2591
    for face in bm.faces:
        fc = face.calc_center_median()
        is_front_face = (fc.y < -0.025) and (1.540 <= fc.z <= 1.715) and (abs(fc.x) <= 0.068)
        for loop in face.loops:
            co = loop.vert.co
            if is_front_face:
                u = 0.50 + co.x / uv_scale_m
                v = 0.56 + (co.z - 1.6465) / uv_scale_m
                # Clamp cleanly inside texture range
                u = max(0.02, min(0.98, u))
                v = max(0.02, min(0.98, v))
            else:
                # Pure skin border zone in tex_human_face_and_skin (face_env == 0)
                u, v = 0.06, 0.94
            loop[uv_layer].uv = (u, v)

    body_obj = _create_mesh_object(f"{cfg['name']}_Body", bm, [mat_skin])
    add_smooth_subsurf(body_obj, levels=int(cfg["subsurf_levels"]), render_levels=int(cfg["subsurf_levels"]))

    landmarks = {
        "l_sh": l_sh,
        "l_elb": l_elb,
        "l_wri": l_wri,
        "r_sh": r_sh,
        "r_elb": r_elb,
        "r_wri": r_wri,
        "eye_l": Vector((0.0285, -0.0785, 1.6465)),
        "eye_r": Vector((-0.0285, -0.0785, 1.6465)),
        "head_center": Vector((0.0, -0.005, 1.640)),
    }
    return body_obj, landmarks


# ---------------------------------------------------------------------------
# Eyeballs & Eyelash Rim Mesh
# ---------------------------------------------------------------------------


def _build_eyes_mesh(
    cfg: dict,
    landmarks: dict[str, Vector],
    mat_eye: bpy.types.Material,
    mat_lash: bpy.types.Material,
) -> bpy.types.Object:
    """Create glossy 3D eyeballs + curved upper lash rim arcs seated inside eye sockets."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    eye_r = 0.0124

    for side_key in ("eye_l", "eye_r"):
        center = landmarks[side_key]
        # UV sphere oriented so -Y pole faces front for crisp centered iris/pupil UVs
        res = bmesh.ops.create_uvsphere(
            bm,
            u_segments=20,
            v_segments=14,
            radius=eye_r,
            matrix=Matrix.Translation(center) @ Euler((math.radians(90.0), 0.0, 0.0), "XYZ").to_matrix().to_4x4(),
        )
        sphere_verts = res["verts"]
        sphere_faces = {f for v in sphere_verts for f in v.link_faces}
        for f in sphere_faces:
            f.material_index = 0
            for loop in f.loops:
                d = loop.vert.co - center
                # Frontal planar projection onto iris/sclera UV (0.5, 0.5)
                if d.y < 0.0:
                    u = 0.5 + (d.x / (eye_r * 2.15))
                    v = 0.5 + (d.z / (eye_r * 2.15))
                else:
                    u, v = 0.08, 0.08
                loop[uv_layer].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, v)))

        # Defined curved upper eyelash rim hugging upper eyelid edge
        lash_pts = []
        for i in range(9):
            t = -1.0 + 2.0 * i / 8.0
            lx = center.x + t * 0.0124
            lz = center.z + 0.0046 * (1.0 - t * t) + 0.0005
            ly = center.y - 0.0116 * math.sqrt(max(0.15, 1.0 - 0.65 * t * t))
            lash_pts.append(Vector((lx, ly, lz)))

        lash_rings: list[list[bmesh.types.BMVert]] = []
        for idx, pt in enumerate(lash_pts):
            rad = 0.0016 * (1.0 - 0.55 * abs(idx - 4) / 4.0)
            ring = []
            for k in range(4):
                ang = 2.0 * math.pi * k / 4.0
                ring.append(bm.verts.new(pt + Vector((0.0, math.cos(ang) * rad, math.sin(ang) * rad))))
            lash_rings.append(ring)
        lash_faces = _loft_rings(bm, lash_rings, closed_u=True)
        for f in lash_faces:
            f.material_index = 1

        # Sculpted subtle 3D eyebrow arch framing the upper brow ridge
        s_side = 1.0 if side_key == "eye_l" else -1.0
        brow_pts = []
        for i in range(9):
            u = i / 8.0  # 0 = medial, 1 = lateral tail
            bx = s_side * (0.014 + u * 0.028)
            bz = 1.6635 + 0.0042 * math.sin(u * math.pi * 0.85) - 0.0012 * u
            by = -0.095 + 0.016 * (u ** 1.7)
            brow_pts.append(Vector((bx, by, bz)))
        brow_rings = []
        for idx, pt in enumerate(brow_pts):
            u = idx / 8.0
            rad_z = 0.0019 * (1.0 - 0.62 * (u ** 1.3))
            rad_y = 0.0014 * (1.0 - 0.55 * u)
            ring = []
            for k in range(4):
                ang = 2.0 * math.pi * k / 4.0
                ring.append(bm.verts.new(pt + Vector((0.0, math.cos(ang) * rad_y, math.sin(ang) * rad_z))))
            brow_rings.append(ring)
        for f in _loft_rings(bm, brow_rings, closed_u=True):
            f.material_index = 1

    eyes_obj = _create_mesh_object(f"{cfg['name']}_Eyes", bm, [mat_eye, mat_lash])
    add_smooth_subsurf(eyes_obj, levels=1, render_levels=1)
    return eyes_obj


# ---------------------------------------------------------------------------
# Layered Draped Clothing (SOLIDIFY + SUBSURF)
# ---------------------------------------------------------------------------


def _assign_cylindrical_uvs(bm: bmesh.types.BMesh, center_x: float = 0.0, z_min: float = 0.0, z_span: float = 1.0) -> None:
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            ang = math.atan2(co.y, co.x - center_x)
            u = (ang + math.pi) / (2.0 * math.pi)
            v = (co.z - z_min) / max(0.05, z_span)
            loop[uv_layer].uv = (u, v)


def _add_garment_modifiers(obj: bpy.types.Object, thickness: float, subsurf_levels: int) -> None:
    sol = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1.0
    sol.use_rim = True
    sol.use_even_offset = False
    add_smooth_subsurf(obj, levels=subsurf_levels, render_levels=subsurf_levels)


def _build_pants_or_skirt(
    cfg: dict,
    prof: dict[str, float],
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build tailored jeans/trousers/cargo OR accordion-pleated skirt (+ optional tights)."""
    style = cfg["pants_style"]
    boot_style = cfg["boot_style"]
    subsurf_lvl = int(cfg["subsurf_levels"])
    hip_x = prof["hip_x"]
    ts = prof["thigh_scale"]
    cs = prof["calf_scale"]

    boot_top_z = {
        "combat_boots": 0.185,
        "work_boots": 0.155,
        "ankle_boots": 0.125,
        "hightops": 0.105,
        "oxfords": 0.072,
    }.get(boot_style, 0.14)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    if style == "pleated_skirt":
        # Fitted waistband (z=0.985..1.035) + 48-vert 24-pleat draped skirt down to z=0.585
        n_sk = 48
        rings: list[list[bmesh.types.BMVert]] = []
        skirt_specs = [
            (1.035, prof["waist_rx"] + 0.008, prof["waist_ry"] + 0.008, 0.000),
            (0.990, prof["hip_rx"] * 0.88 + 0.010, prof["hip_ry"] * 0.88 + 0.010, 0.002),
            (0.915, prof["hip_rx"] + 0.016, prof["hip_ry"] + 0.020, 0.006),
            (0.805, prof["hip_rx"] + 0.032, prof["hip_ry"] + 0.036, 0.010),
            (0.695, prof["hip_rx"] + 0.050, prof["hip_ry"] + 0.052, 0.013),
            (0.585, prof["hip_rx"] + 0.068, prof["hip_ry"] + 0.068, 0.015),
        ]
        for z, rx, ry, pleat_amp in skirt_specs:
            ring = []
            for k in range(n_sk):
                th = 2.0 * math.pi * k / n_sk
                pleat = pleat_amp * (1.0 if k % 2 == 0 else -1.0)
                px = (rx + pleat) * math.sin(th)
                py = -(ry + pleat) * math.cos(th) + (0.012 if z < 0.95 else 0.002)
                ring.append(bm.verts.new((px, py, z)))
            rings.append(ring)
        _loft_rings(bm, rings, closed_u=True)
        for face in bm.faces:
            face.material_index = 0
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5, (co.z - 0.58) / 0.46)

        # Optional tights legs below skirt down to boot shaft
        mats_used = [mats["pants"]]
        if cfg["tights_rgb"] is not None:
            mats_used.append(mats["tights"])
            for side in (+1, -1):
                t_rings = []
                t_specs = [
                    (0.700, side * hip_x * 0.97, 0.002, 0.074 * ts, 0.079 * ts),
                    (0.565, side * hip_x * 0.96, -0.002, 0.062 * ts, 0.066 * ts),
                    (0.485, side * hip_x * 0.95, -0.006, 0.051 * ts, 0.056),
                    (0.330, side * hip_x * 0.93, 0.016, 0.053 * cs, 0.058 * cs),
                    (max(0.065, boot_top_z - 0.03), side * hip_x * 0.92, 0.010, 0.036 * cs, 0.043),
                ]
                for z_t, cx_t, cy_t, rx_t, ry_t in t_specs:
                    t_rings.append(_make_ellipse_ring(bm, Vector((cx_t, cy_t, z_t)), rx_t, ry_t, 12))
                t_faces = _loft_rings(bm, t_rings, closed_u=True)
                for f in t_faces:
                    f.material_index = 1

        obj = _create_mesh_object(f"{cfg['name']}_Pants", bm, mats_used)
        _add_garment_modifiers(obj, thickness=0.0035, subsurf_levels=subsurf_lvl)
        return obj

    # Tailored Pants / Trousers / Cargo:
    # Build two 12-vert pant legs from above boot cuff up to crotch + 24-vert pelvis up to waistband!
    pant_bottom_z = max(0.065, boot_top_z - 0.025) if boot_style != "oxfords" else 0.088
    ease = 0.011 if style == "jeans" else (0.015 if style == "trousers" else 0.018)

    def _pant_leg(side: int) -> list[list[bmesh.types.BMVert]]:
        specs = [
            (pant_bottom_z, side * hip_x * 0.92, 0.010, 0.044 * cs + ease * 0.65, 0.049 + ease * 0.65),  # Tapered cuff over boot
            (0.240, side * hip_x * 0.92, 0.013, 0.049 * cs + ease * 0.8, 0.054 + ease * 0.8),
            (0.350, side * hip_x * 0.93, 0.015, 0.056 * cs + ease * 0.9, 0.061 * cs + ease * 0.9),
            (0.485, side * hip_x * 0.95, -0.005, 0.056 * ts + ease, 0.061 + ease),  # Knee
            (0.620, side * hip_x * 0.96, 0.000, 0.068 * ts + ease, 0.073 * ts + ease),
            (0.790, side * hip_x * 0.95, 0.004, 0.082 * ts + ease * 0.8, 0.087 * ts + ease * 0.8),
        ]
        rings = []
        for z, cx, cy, rx, ry in specs:
            ring = []
            # Subtle fabric drape crease at knee (0.485) and ankle cuff
            crease = 0.003 if abs(z - 0.485) < 0.03 or abs(z - pant_bottom_z) < 0.02 else 0.0
            for k in range(12):
                th = 2.0 * math.pi * k / 12.0
                wave = crease * math.sin(th * 3.0)
                ring.append(bm.verts.new((cx + (rx + wave) * math.cos(th), cy + (ry + wave) * math.sin(th), z)))
            rings.append(ring)
        return rings

    p_l = _pant_leg(+1)
    p_r = _pant_leg(-1)
    _loft_rings(bm, p_l, closed_u=True)
    _loft_rings(bm, p_r, closed_u=True)

    L = p_l[-1]
    R = p_r[-1]
    pf = bm.verts.new((0.0, -0.066, 0.840))
    pm = bm.verts.new((0.0, 0.002, 0.830))
    pb = bm.verts.new((0.0, 0.072, 0.840))
    bm.faces.new((L[7], L[6], pm, pf))
    bm.faces.new((L[6], L[5], pb, pm))
    bm.faces.new((pf, pm, R[0], R[11]))
    bm.faces.new((pm, pb, R[1], R[0]))

    pelvis_pant = [
        pf, L[7], L[8], L[9], L[10], L[11], L[0], L[1], L[2], L[3], L[4], L[5],
        pb, R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], R[9], R[10], R[11],
    ]
    r_hip = _make_ellipse_ring(
        bm, Vector((0.0, 0.006, 0.915)),
        prof["hip_rx"] + 0.011, prof["hip_ry"] + 0.014, 24, _HEAD_ANGLES_24,
        lambda th, k: (0.0, (max(0.0, -math.cos(th)) ** 1.4) * prof["glute_y"], 0.0),
    )
    r_w_bot = _make_ellipse_ring(bm, Vector((0.0, 0.004, 0.990)), prof["waist_rx"] + 0.013, prof["waist_ry"] + 0.013, 24, _HEAD_ANGLES_24)
    r_w_top = _make_ellipse_ring(bm, Vector((0.0, 0.003, 1.035)), prof["waist_rx"] + 0.010, prof["waist_ry"] + 0.010, 24, _HEAD_ANGLES_24)
    _loft_rings(bm, [pelvis_pant, r_hip, r_w_bot, r_w_top], closed_u=True)

    # Side cargo pockets if cargo
    if style == "cargo":
        for side in (+1, -1):
            bmesh.ops.create_cube(
                bm,
                size=1.0,
                matrix=Matrix.Translation((side * (hip_x + 0.072 * ts + ease), 0.005, 0.65))
                @ Matrix.Diagonal((0.022, 0.088, 0.115, 1.0)),
            )

    _assign_cylindrical_uvs(bm, center_x=0.0, z_min=pant_bottom_z, z_span=1.035 - pant_bottom_z)
    obj = _create_mesh_object(f"{cfg['name']}_Pants", bm, [mats["pants"]])
    _add_garment_modifiers(obj, thickness=0.004, subsurf_levels=subsurf_lvl)
    return obj


def _build_shirt(
    cfg: dict,
    prof: dict[str, float],
    landmarks: dict[str, Vector],
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build layered inner shirt / hoodie / flannel / collared dress shirt + tie."""
    style = cfg["shirt_style"]
    subsurf_lvl = int(cfg["subsurf_levels"])
    arm_s = prof["arm_scale"]
    bm = bmesh.new()

    ease = 0.008 if style in ("hoodie", "flannel") else 0.005
    # Neckline Z drop at front center for V-neck / collared
    v_drop = 0.075 if style == "vneck" else (0.042 if style == "collared_tie" else 0.018)

    def _s_ring(z: float, cy: float, rx: float, ry: float, drop_scale: float = 0.0, sh_slope: float = 0.0) -> list[bmesh.types.BMVert]:
        def _fn(th: float, k: int) -> tuple[float, float, float]:
            front = max(0.0, math.cos(th))
            pect = math.exp(-((abs(math.sin(th)) - 0.52) / 0.34) ** 2) * (front ** 1.3)
            dy = -pect * prof["bust_proj"] * 0.9
            lat = max(0.0, (abs(math.sin(th)) - 0.52) / 0.48)
            dz = -drop_scale * (front ** 2.2) - sh_slope * (lat ** 1.3)
            return (0.0, dy, dz)
        return _make_ellipse_ring(bm, Vector((0.0, cy, z)), rx + ease, ry + ease, 24, _HEAD_ANGLES_24, _fn)

    r_hem = _s_ring(0.955, 0.004, prof["hip_rx"] * 0.94, prof["hip_ry"] * 0.94)
    r_waist = _s_ring(1.055, 0.002, prof["waist_rx"] + 0.007, prof["waist_ry"] + 0.007)
    r_rib = _s_ring(1.160, 0.000, prof["rib_rx"] + 0.005, prof["rib_ry"] + 0.005)
    r_chest = _s_ring(1.255, -0.004, prof["chest_rx"] + 0.005, prof["chest_ry"] + 0.005)
    r_sh_bot = _s_ring(1.312, -0.004, prof["chest_rx"] * 0.96, prof["chest_ry"] * 0.90, sh_slope=0.004)
    r_sh_m1 = _s_ring(1.342, -0.004, prof["shoulder_x"] * 0.86, prof["chest_ry"] * 0.84, sh_slope=0.008)
    r_sh_m2 = _s_ring(1.372, -0.004, prof["shoulder_x"] * 0.87, prof["chest_ry"] * 0.79, sh_slope=0.012)
    r_sh_top = _s_ring(1.402, -0.005, prof["shoulder_x"] * 0.76, prof["chest_ry"] * 0.72, v_drop * 0.4, sh_slope=0.012)
    r_collar = _s_ring(1.434, -0.005, prof["neck_rx"] * 1.46, prof["neck_ry"] * 1.24, v_drop)

    _loft_rings(bm, [r_hem, r_waist, r_rib, r_chest, r_sh_bot], closed_u=True)
    sh_rings = [r_sh_bot, r_sh_m1, r_sh_m2, r_sh_top]
    for r0, r1 in zip(sh_rings[:-1], sh_rings[1:]):
        for i in range(24):
            if i in (5, 6, 17, 18):
                continue
            j = (i + 1) % 24
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    _loft_rings(bm, [r_sh_top, r_collar], closed_u=True)

    # Sleeves (short for tshirt, rolled mid-forearm for flannel, full wrist for others)
    for side in (+1, -1):
        sh_p = landmarks["l_sh" if side > 0 else "r_sh"]
        elb_p = landmarks["l_elb" if side > 0 else "r_elb"]
        wri_p = landmarks["l_wri" if side > 0 else "r_wri"]
        if side > 0:
            sock = [r_sh_bot[5], r_sh_bot[6], r_sh_bot[7], r_sh_m1[7], r_sh_m2[7], r_sh_top[7], r_sh_top[6], r_sh_top[5], r_sh_m2[5], r_sh_m1[5]]
        else:
            sock = [r_sh_bot[19], r_sh_bot[18], r_sh_bot[17], r_sh_m1[17], r_sh_m2[17], r_sh_top[17], r_sh_top[18], r_sh_top[19], r_sh_m2[19], r_sh_m1[19]]

        deltoid_p = sh_p.lerp(elb_p, 0.24) + Vector((0.0, 0.0, -0.005))
        if style == "tshirt":
            sl_pts = [
                (deltoid_p, 0.045 * arm_s + ease),
                (sh_p.lerp(elb_p, 0.56), 0.043 * arm_s + ease),
            ]
        elif style == "flannel":
            sl_pts = [
                (deltoid_p, 0.046 * arm_s + ease),
                (sh_p.lerp(elb_p, 0.58), 0.044 * arm_s + ease),
                (elb_p, 0.040 * arm_s + ease),
                (elb_p.lerp(wri_p, 0.42), 0.041 * arm_s + ease + 0.005),  # Rolled cuff flare!
            ]
        else:
            sl_pts = [
                (deltoid_p, 0.045 * arm_s + ease),
                (sh_p.lerp(elb_p, 0.58), 0.043 * arm_s + ease),
                (elb_p, 0.039 * arm_s + ease),
                (elb_p.lerp(wri_p, 0.52), 0.037 * arm_s + ease),
                (elb_p.lerp(wri_p, 0.94), 0.031 * arm_s + ease * 0.7),
            ]

        sc_c = sum((v.co for v in sock), Vector()) / len(sock)
        t0 = (sl_pts[0][0] - sc_c).normalized()
        u0 = (sock[0].co - sc_c)
        u0 = (u0 - t0 * u0.dot(t0)).normalized()
        u2 = (sock[2].co - sc_c)
        u2 = (u2 - t0 * u2.dot(t0)).normalized()
        wind = 1.0 if t0.cross(u0).dot(u2) >= 0.0 else -1.0
        v0 = (t0.cross(u0) * wind).normalized()
        s_angs = [math.atan2((v.co - sc_c).dot(v0), (v.co - sc_c).dot(u0)) for v in sock]

        sl_rings = [sock]
        prev = sc_c
        cur_t, cur_u = t0, u0
        for idx, (pt, rad) in enumerate(sl_pts):
            nxt = sl_pts[idx + 1][0] if idx + 1 < len(sl_pts) else pt + (pt - prev).normalized() * 0.05
            td = (nxt - prev).normalized()
            cur_u = (cur_t.rotation_difference(td) @ cur_u).normalized()
            cur_v = (td.cross(cur_u) * wind).normalized()
            cur_t = td
            sl_rings.append([bm.verts.new(pt + cur_u * (math.cos(a) * rad) + cur_v * (math.sin(a) * rad)) for a in s_angs])
            prev = pt
        _loft_rings(bm, sl_rings, closed_u=True)

    for f in bm.faces:
        f.material_index = 0

    # Hoodie draped cowl + drawstrings
    mats_used = [mats["shirt"], mats["shirt_accent"]]
    if style == "hoodie":
        hood_rings = [
            _make_ellipse_ring(bm, Vector((0.0, 0.008, 1.430)), prof["neck_rx"] * 1.55, prof["neck_ry"] * 1.45, 16),
            _make_ellipse_ring(bm, Vector((0.0, 0.032, 1.475)), prof["neck_rx"] * 1.75, prof["neck_ry"] * 1.95, 16),
            _make_ellipse_ring(bm, Vector((0.0, 0.058, 1.452)), prof["neck_rx"] * 1.45, prof["neck_ry"] * 1.65, 16),
        ]
        hf = _loft_rings(bm, hood_rings, closed_u=True)
        for f in hf:
            f.material_index = 0
        # Drawstrings hanging on chest
        for sx in (-0.022, 0.022):
            ds_rings = [
                _make_ellipse_ring(bm, Vector((sx, -prof["chest_ry"] - 0.010, 1.40 - i * 0.045)), 0.0035, 0.0035, 6)
                for i in range(4)
            ]
            for f in _loft_rings(bm, ds_rings, closed_u=True):
                f.material_index = 1

    # Collared dress shirt + slim tie (Julian)
    if style == "collared_tie":
        # Tailored open-front dress shirt collar hugging neck & opening around tie knot
        open_c = _HEAD_ANGLES_24[1:24]
        c_rings = [
            _make_ellipse_ring(bm, Vector((0.0, -0.005, 1.425)), prof["neck_rx"] * 1.28, prof["neck_ry"] * 1.18, len(open_c), open_c),
            _make_ellipse_ring(bm, Vector((0.0, -0.006, 1.468)), prof["neck_rx"] * 1.12, prof["neck_ry"] * 1.10, len(open_c), open_c),
            _make_ellipse_ring(bm, Vector((0.0, -0.008, 1.444)), prof["neck_rx"] * 1.34, prof["neck_ry"] * 1.24, len(open_c), open_c),
        ]
        for f in _loft_rings(bm, c_rings, closed_u=False):
            f.material_index = 0
        # Sculpted slim tie (knot tucked at throat + tapered blade down front chest)
        tie_y = -prof["chest_ry"] - 0.012
        tie_specs = [
            (1.425, tie_y + 0.036, 0.014, 0.007),
            (1.392, tie_y + 0.014, 0.011, 0.005),
            (1.260, tie_y - 0.002, 0.021, 0.004),
            (1.110, tie_y + 0.008, 0.024, 0.004),
            (1.075, tie_y + 0.010, 0.004, 0.002),
        ]
        t_rings = [_make_ellipse_ring(bm, Vector((0.0, ty, tz)), rx_t, ry_t, 6) for tz, ty, rx_t, ry_t in tie_specs]
        for f in _loft_rings(bm, t_rings, closed_u=True):
            f.material_index = 1

    _assign_cylindrical_uvs(bm, center_x=0.0, z_min=0.95, z_span=0.50)
    obj = _create_mesh_object(f"{cfg['name']}_Shirt", bm, mats_used)
    _add_garment_modifiers(obj, thickness=0.0035, subsurf_levels=subsurf_lvl)
    return obj


def _build_jacket(
    cfg: dict,
    prof: dict[str, float],
    landmarks: dict[str, Vector],
    mats: dict[str, bpy.types.Material],
) -> tuple[Optional[bpy.types.Object], Optional[bpy.types.Object]]:
    """Build draped open-front outer jacket / vest / cardigan / trench coat + separate solid accessories."""
    style = cfg["jacket_style"]
    if not style or style == "none":
        return None, None

    subsurf_lvl = int(cfg["subsurf_levels"])
    arm_s = prof["arm_scale"]
    bm = bmesh.new()

    is_vest = style in ("denim_vest_hoodie", "leather_vest_flannel")
    is_trench = style == "trench_coat"
    is_oversized = style == "oversized_denim"
    is_cardigan = style in ("cardigan_headphones", "vintage_cardigan")

    ease = 0.018 if is_oversized else (0.015 if is_trench else 0.013)
    hem_z = 0.560 if is_trench else (0.855 if is_cardigan else 0.945)

    open_angles = _HEAD_ANGLES_24[1:24]

    def _j_ring(z: float, cy: float, rx: float, ry: float, flare: float = 0.0, sh_slope: float = 0.0) -> list[bmesh.types.BMVert]:
        def _fn(th: float, k_idx: int) -> tuple[float, float, float]:
            front = max(0.0, math.cos(th))
            pect = math.exp(-((abs(math.sin(th)) - 0.52) / 0.34) ** 2) * (front ** 1.3)
            dy = -pect * prof["bust_proj"] * 0.75
            if k_idx in (0, len(open_angles) - 1):
                dy -= 0.006
            # Natural trapezius-to-acromion shoulder slope downward on lateral flanks
            lat = max(0.0, (abs(math.sin(th)) - 0.52) / 0.48)
            dz = -sh_slope * (lat ** 1.3)
            return (0.0, dy, dz)
        return _make_ellipse_ring(bm, Vector((0.0, cy, z)), rx + ease + flare, ry + ease + flare, len(open_angles), open_angles, _fn)

    rings: list[list[bmesh.types.BMVert]] = []
    if is_trench:
        rings.append(_j_ring(hem_z, 0.012, prof["hip_rx"] + 0.048, prof["hip_ry"] + 0.045))
        rings.append(_j_ring(0.760, 0.008, prof["hip_rx"] + 0.025, prof["hip_ry"] + 0.025))
    elif is_cardigan:
        rings.append(_j_ring(hem_z, 0.006, prof["hip_rx"] + 0.012, prof["hip_ry"] + 0.012))

    rings.append(_j_ring(0.945 if not is_trench else 0.920, 0.004, prof["hip_rx"] * 0.96, prof["hip_ry"] * 0.96))
    rings.append(_j_ring(1.055, 0.002, prof["waist_rx"] + (0.014 if is_oversized else 0.006), prof["waist_ry"] + 0.008))
    rings.append(_j_ring(1.165, 0.000, prof["rib_rx"] + 0.008, prof["rib_ry"] + 0.008))
    rings.append(_j_ring(1.260, -0.004, prof["chest_rx"] + 0.008, prof["chest_ry"] + 0.008))

    r_bot = _j_ring(1.312, -0.004, prof["chest_rx"] * 1.00 + 0.006, prof["chest_ry"] * 0.96 + 0.006, sh_slope=0.004)
    r_m1 = _j_ring(1.344, -0.004, prof["shoulder_x"] * 0.91 + 0.006, prof["chest_ry"] * 0.91 + 0.006, sh_slope=0.008)
    r_m2 = _j_ring(1.375, -0.004, prof["shoulder_x"] * 0.92 + 0.006, prof["chest_ry"] * 0.86 + 0.006, sh_slope=0.012)
    r_top = _j_ring(1.406, -0.005, prof["shoulder_x"] * 0.80 + 0.006, prof["chest_ry"] * 0.78 + 0.006, sh_slope=0.012)
    r_neck = _j_ring(1.434, -0.005, prof["neck_rx"] * 1.32, prof["neck_ry"] * 1.18)

    rings.append(r_bot)
    _loft_rings(bm, rings, closed_u=False)

    sh_rings = [r_bot, r_m1, r_m2, r_top]
    for r0, r1 in zip(sh_rings[:-1], sh_rings[1:]):
        for i in range(len(open_angles) - 1):
            if i in (4, 5, 16, 17):
                continue
            bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
    _loft_rings(bm, [r_top, r_neck], closed_u=False)

    if not is_vest:
        for side in (+1, -1):
            sh_p = landmarks["l_sh" if side > 0 else "r_sh"]
            elb_p = landmarks["l_elb" if side > 0 else "r_elb"]
            wri_p = landmarks["l_wri" if side > 0 else "r_wri"]
            if side > 0:
                sock = [r_bot[4], r_bot[5], r_bot[6], r_m1[6], r_m2[6], r_top[6], r_top[5], r_top[4], r_m2[4], r_m1[4]]
            else:
                sock = [r_bot[18], r_bot[17], r_bot[16], r_m1[16], r_m2[16], r_top[16], r_top[17], r_top[18], r_m2[18], r_m1[18]]

            deltoid_j = sh_p.lerp(elb_p, 0.24) + Vector((0.0, 0.0, -0.004))
            sl_pts = [
                (deltoid_j, 0.050 * arm_s + ease * 0.90),
                (sh_p.lerp(elb_p, 0.58), 0.045 * arm_s + ease * 0.85),
                (elb_p, 0.042 * arm_s + ease * 0.85),
                (elb_p.lerp(wri_p, 0.52), 0.040 * arm_s + ease * 0.85),
                (elb_p.lerp(wri_p, 0.90), 0.035 * arm_s + ease * 0.70),
            ]
            sc_c = sum((v.co for v in sock), Vector()) / len(sock)
            t0 = (sl_pts[0][0] - sc_c).normalized()
            u0 = (sock[0].co - sc_c)
            u0 = (u0 - t0 * u0.dot(t0)).normalized()
            u2 = (sock[2].co - sc_c)
            u2 = (u2 - t0 * u2.dot(t0)).normalized()
            wind = 1.0 if t0.cross(u0).dot(u2) >= 0.0 else -1.0
            v0 = (t0.cross(u0) * wind).normalized()
            s_angs = [math.atan2((v.co - sc_c).dot(v0), (v.co - sc_c).dot(u0)) for v in sock]

            sl_rings = [sock]
            prev = sc_c
            cur_t, cur_u = t0, u0
            for idx, (pt, rad) in enumerate(sl_pts):
                nxt = sl_pts[idx + 1][0] if idx + 1 < len(sl_pts) else pt + (pt - prev).normalized() * 0.05
                td = (nxt - prev).normalized()
                cur_u = (cur_t.rotation_difference(td) @ cur_u).normalized()
                cur_v = (td.cross(cur_u) * wind).normalized()
                cur_t = td
                sl_rings.append([bm.verts.new(pt + cur_u * (math.cos(a) * rad) + cur_v * (math.sin(a) * rad)) for a in s_angs])
                prev = pt
            _loft_rings(bm, sl_rings, closed_u=True)

    for f in bm.faces:
        f.material_index = 0

    # --- Sculpted Folded Collar Band & Notched Chest Lapels ---
    mats_used = [mats["jacket"], mats["jacket_accent"], mats["metal"], mats["strap"]]
    lapel_mat_idx = 1 if style == "oversized_denim" else 0
    if style in ("moto_leather", "trench_coat", "oversized_denim", "casual_jacket", "denim_vest_hoodie", "leather_vest_flannel"):
        # Crisp folded collar standing slightly up at back of neck & rolling outward over shoulders/front
        c_stand = _make_ellipse_ring(bm, Vector((0.0, -0.003, 1.466)), prof["neck_rx"] * 1.30 + ease * 0.3, prof["neck_ry"] * 1.18 + ease * 0.3, len(open_angles), open_angles)
        c_fold = _make_ellipse_ring(
            bm, Vector((0.0, 0.005, 1.430)),
            prof["neck_rx"] * 1.80 + ease, prof["neck_ry"] * 1.62 + ease,
            len(open_angles), open_angles,
            lambda th, ki: (0.0, -0.015 if ki in (0, 1, len(open_angles) - 2, len(open_angles) - 1) else 0.0, -0.010 * max(0.0, math.cos(th))),
        )
        for f in _loft_rings(bm, [r_neck, c_stand, c_fold], closed_u=False):
            f.material_index = lapel_mat_idx

    # Wide tailored notched lapels resting neatly against upper chest
    for side in (+1, -1):
        lap_pts = [
            Vector((side * 0.046, -0.056, 1.425)),
            Vector((side * 0.072, -prof["chest_ry"] * 0.85 - ease - 0.006, 1.385)),
            Vector((side * 0.082, -prof["chest_ry"] - ease - 0.012, 1.312)),
            Vector((side * 0.058, -prof["chest_ry"] - ease - 0.010, 1.242)),
            Vector((side * 0.036, -prof["chest_ry"] - ease - 0.006, 1.180)),
        ]
        lap_rings = []
        for idx, pt in enumerate(lap_pts):
            w = 0.032 if idx in (1, 2) else (0.022 if idx == 3 else 0.014)
            r = [
                bm.verts.new(pt + Vector((-side * w * 0.45, 0.003, 0.0))),
                bm.verts.new(pt + Vector((side * w, -0.006, 0.0))),
            ]
            lap_rings.append(r)
        lf = _loft_rings(bm, lap_rings, closed_u=False)
        for f in lf:
            f.material_index = lapel_mat_idx

    _assign_cylindrical_uvs(bm, center_x=0.0, z_min=hem_z, z_span=1.45 - hem_z)
    jacket_obj = _create_mesh_object(f"{cfg['name']}_Jacket", bm, mats_used)
    _add_garment_modifiers(jacket_obj, thickness=0.005, subsurf_levels=subsurf_lvl)

    # --- Solid 3D Hardware & Accessories (separate object WITHOUT Solidify so zero spikes!) ---
    bm_acc = bmesh.new()
    uv_acc = bm_acc.loops.layers.uv.new("UVMap")
    chest_front_y = -prof["chest_ry"] - ease - prof["bust_proj"] * 0.65

    if style == "moto_leather":
        zip_rings = [
            _make_ellipse_ring(bm_acc, Vector((0.032 + i * 0.005, chest_front_y - 0.004, 1.28 - i * 0.058)), 0.004, 0.0025, 6)
            for i in range(6)
        ]
        for f in _loft_rings(bm_acc, zip_rings, closed_u=True):
            f.material_index = 2
        belt_rx = prof["hip_rx"] * 0.94 + ease + 0.006
        belt_ry = prof["hip_ry"] * 0.94 + ease + 0.006
        belt_r0 = _make_ellipse_ring(bm_acc, Vector((0.0, 0.003, 0.955)), belt_rx, belt_ry, 22)
        belt_r1 = _make_ellipse_ring(bm_acc, Vector((0.0, 0.003, 0.985)), belt_rx, belt_ry, 22)
        for f in _loft_rings(bm_acc, [belt_r0, belt_r1], closed_u=True):
            f.material_index = 0
        res_b = bmesh.ops.create_cube(bm_acc, size=1.0, matrix=Matrix.Translation((0.0, -belt_ry - 0.004, 0.970)) @ Matrix.Diagonal((0.036, 0.010, 0.030, 1.0)))
        for v in res_b["verts"]:
            for f in v.link_faces:
                f.material_index = 2

    elif style == "denim_vest_hoodie":
        for px, pz, pw in ((0.065, 1.24, 0.042), (-0.068, 1.19, 0.044)):
            res_p = bmesh.ops.create_cube(bm_acc, size=1.0, matrix=Matrix.Translation((px, chest_front_y - 0.005, pz)) @ Matrix.Diagonal((pw, 0.006, 0.032, 1.0)))
            for v in res_p["verts"]:
                for f in v.link_faces:
                    f.material_index = 1
        strap_pts = [
            Vector((0.085, -prof["chest_ry"] - 0.008, 1.40)),
            Vector((0.035, chest_front_y - 0.012, 1.27)),
            Vector((-0.035, -prof["rib_ry"] - ease - 0.010, 1.13)),
            Vector((-0.105, -prof["waist_ry"] - ease - 0.008, 0.98)),
            Vector((-0.115, 0.055, 0.99)),
            Vector((0.010, prof["rib_ry"] + ease + 0.014, 1.19)),
            Vector((0.085, 0.070, 1.38)),
        ]
        s_rings = []
        for idx, pt in enumerate(strap_pts):
            nxt = strap_pts[(idx + 1) % len(strap_pts)]
            td = (nxt - pt).normalized()
            n_out = Vector((pt.x, pt.y, 0.0)).normalized()
            side_v = td.cross(n_out).normalized()
            s_rings.append([
                bm_acc.verts.new(pt - side_v * 0.018 - n_out * 0.003),
                bm_acc.verts.new(pt + side_v * 0.018 - n_out * 0.003),
                bm_acc.verts.new(pt + side_v * 0.018 + n_out * 0.005),
                bm_acc.verts.new(pt - side_v * 0.018 + n_out * 0.005),
            ])
        for f in _loft_rings(bm_acc, s_rings + [s_rings[0]], closed_u=True):
            f.material_index = 3

    elif style == "cardigan_headphones":
        for bz in (1.18, 1.10, 1.02, 0.94):
            res_btn = bmesh.ops.create_uvsphere(bm_acc, u_segments=10, v_segments=6, radius=0.007, matrix=Matrix.Translation((0.036, -prof["waist_ry"] - ease - 0.012, bz)))
            for v in res_btn["verts"]:
                for f in v.link_faces:
                    f.material_index = 1
        # Smooth swept studio headphones resting visibly on collar/upper chest!
        hb_ctrl = [
            Vector((0.062, -0.122, 1.345)),
            Vector((0.078, -0.042, 1.420)),
            Vector((0.056, 0.038, 1.448)),
            Vector((0.000, 0.056, 1.454)),
            Vector((-0.056, 0.038, 1.448)),
            Vector((-0.078, -0.042, 1.420)),
            Vector((-0.062, -0.122, 1.345)),
        ]
        hb_samples = _eval_catmull_rom(hb_ctrl, 16)
        hb_rings = []
        neck_c = Vector((0.0, 0.0, 1.41))
        for idx, pt in enumerate(hb_samples):
            tang = (hb_samples[min(len(hb_samples) - 1, idx + 1)] - hb_samples[max(0, idx - 1)]).normalized()
            out_n = (pt - neck_c)
            out_n = (out_n - tang * out_n.dot(tang)).normalized()
            side_b = tang.cross(out_n).normalized()
            hb_rings.append([
                bm_acc.verts.new(pt + side_b * (math.cos(2 * math.pi * k / 8) * 0.011) + out_n * (math.sin(2 * math.pi * k / 8) * 0.006))
                for k in range(8)
            ])
        for f in _loft_rings(bm_acc, hb_rings, closed_u=True):
            f.material_index = 3
        _cap_ring_fan(bm_acc, hb_rings[0], hb_samples[0], flip=True).material_index = 3
        _cap_ring_fan(bm_acc, hb_rings[-1], hb_samples[-1], flip=False).material_index = 3

        for side in (+1, -1):
            cup_m = Matrix.Translation((side * 0.058, -0.132, 1.332)) @ Euler((0.45, side * 0.25, 0.0), "XYZ").to_matrix().to_4x4()
            res_cup = bmesh.ops.create_cone(bm_acc, cap_ends=True, cap_tris=False, segments=16, radius1=0.036, radius2=0.031, depth=0.026, matrix=cup_m)
            for v in res_cup["verts"]:
                for f in v.link_faces:
                    f.material_index = 3
            res_rim = bmesh.ops.create_cone(bm_acc, cap_ends=True, cap_tris=False, segments=16, radius1=0.025, radius2=0.025, depth=0.030, matrix=cup_m)
            for v in res_rim["verts"]:
                for f in v.link_faces:
                    f.material_index = 2

    elif style == "trench_coat":
        b_r0 = _make_ellipse_ring(bm_acc, Vector((0.0, 0.002, 1.030)), prof["waist_rx"] + ease + 0.014, prof["waist_ry"] + ease + 0.014, 22)
        b_r1 = _make_ellipse_ring(bm_acc, Vector((0.0, 0.002, 1.068)), prof["waist_rx"] + ease + 0.014, prof["waist_ry"] + ease + 0.014, 22)
        for f in _loft_rings(bm_acc, [b_r0, b_r1], closed_u=True):
            f.material_index = 0
        res_bk = bmesh.ops.create_cube(bm_acc, size=1.0, matrix=Matrix.Translation((0.0, -prof["waist_ry"] - ease - 0.016, 1.049)) @ Matrix.Diagonal((0.044, 0.012, 0.044, 1.0)))
        for v in res_bk["verts"]:
            for f in v.link_faces:
                f.material_index = 2
        res_pin = bmesh.ops.create_uvsphere(bm_acc, u_segments=8, v_segments=6, radius=0.006, matrix=Matrix.Translation((0.068, chest_front_y - 0.020, 1.320)))
        for v in res_pin["verts"]:
            for f in v.link_faces:
                f.material_index = 2
        lw = landmarks["l_wri"]
        le = landmarks["l_elb"]
        w_dir = (lw - le).normalized()
        w_pos = lw.lerp(le, 0.07)
        w_mat = Matrix.Translation(w_pos) @ Vector((0, 0, 1)).rotation_difference(w_dir).to_matrix().to_4x4()
        res_w = bmesh.ops.create_cone(bm_acc, cap_ends=True, cap_tris=False, segments=14, radius1=0.032, radius2=0.032, depth=0.016, matrix=w_mat)
        for v in res_w["verts"]:
            for f in v.link_faces:
                f.material_index = 2

    elif style in ("vintage_cardigan", "leather_vest_flannel"):
        for bz in (1.24, 1.15, 1.06, 0.97):
            res_btn = bmesh.ops.create_uvsphere(bm_acc, u_segments=8, v_segments=6, radius=0.0065, matrix=Matrix.Translation((0.032, -prof["waist_ry"] - ease - 0.012, bz)))
            for v in res_btn["verts"]:
                for f in v.link_faces:
                    f.material_index = 2 if style == "leather_vest_flannel" else 1

    acc_obj = None
    if len(bm_acc.faces) > 0:
        for f in bm_acc.faces:
            for loop in f.loops:
                loop[uv_acc].uv = (loop.vert.co.x * 2.0 + 0.5, loop.vert.co.z * 2.0)
        acc_obj = _create_mesh_object(f"{cfg['name']}_Accessories", bm_acc, mats_used)
        add_smooth_subsurf(acc_obj, levels=1, render_levels=1)
    else:
        bm_acc.free()

    return jacket_obj, acc_obj


def _build_boots(
    cfg: dict,
    prof: dict[str, float],
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build sculpted anatomical footwear grounded cleanly at Z = 0.0."""
    style = cfg["boot_style"]
    subsurf_lvl = int(cfg["subsurf_levels"])
    hip_x = prof["hip_x"]
    cs = prof["calf_scale"]

    shaft_h = {
        "combat_boots": 0.195,
        "work_boots": 0.165,
        "ankle_boots": 0.135,
        "hightops": 0.115,
        "oxfords": 0.076,
    }.get(style, 0.145)
    sole_h = 0.024 if style in ("combat_boots", "work_boots", "hightops") else 0.018

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    for side in (+1, -1):
        cx = side * hip_x * 0.92
        # 1. Lugged Rubber Sole (Z = 0.000 .. sole_h)
        sole_bot = _make_ellipse_ring(bm, Vector((cx, -0.050, 0.000)), 0.044 * cs, 0.122, 16)
        sole_top = _make_ellipse_ring(bm, Vector((cx, -0.050, sole_h)), 0.046 * cs, 0.125, 16)
        sf_list = _loft_rings(bm, [sole_bot, sole_top], closed_u=True)
        sf_list.append(_cap_ring_fan(bm, sole_bot, Vector((cx, -0.050, 0.000)), flip=True))
        sf_list.append(_cap_ring_fan(bm, sole_top, Vector((cx, -0.050, sole_h)), flip=False))
        for f in sf_list:
            f.material_index = 1

        # 2. Sculpted Boot Upper (Vamp + Rounded Toe Box + Heel Counter + Shaft)
        # Lofted vertically from sole_h -> instep -> ankle -> boot shaft top
        upper_specs = [
            (sole_h - 0.002, -0.048, 0.045 * cs, 0.122),
            (sole_h + 0.025, -0.040, 0.043 * cs, 0.112),
            (sole_h + 0.052, -0.016, 0.039 * cs, 0.078),
            (min(shaft_h, 0.095), 0.008, 0.038 * cs, 0.049),
        ]
        if shaft_h > 0.105:
            upper_specs.append((shaft_h, 0.011, 0.042 * cs, 0.051))

        u_rings = [_make_ellipse_ring(bm, Vector((cx, cy_u, z_u)), rx_u, ry_u, 16) for z_u, cy_u, rx_u, ry_u in upper_specs]
        uf_list = _loft_rings(bm, u_rings, closed_u=True)
        uf_list.append(_cap_ring_fan(bm, u_rings[0], Vector((cx, -0.048, sole_h - 0.002)), flip=True))
        # Open-ish tucked collar top (capped cleanly inside pant leg/ankle)
        uf_list.append(_cap_ring_fan(bm, u_rings[-1], Vector((cx, upper_specs[-1][1], shaft_h - 0.012)), flip=False))
        for f in uf_list:
            f.material_index = 0

        # Lace crossbars on front vamp for laced boots/hightops
        if style in ("combat_boots", "work_boots", "hightops", "oxfords"):
            n_laces = 4 if style != "oxfords" else 2
            for li in range(n_laces):
                lz = sole_h + 0.048 + li * 0.016
                ly = -0.068 + li * 0.014
                res_l = bmesh.ops.create_cube(
                    bm,
                    size=1.0,
                    matrix=Matrix.Translation((cx, ly, lz)) @ Matrix.Diagonal((0.030 * cs, 0.008, 0.005, 1.0)),
                )
                for v in res_l["verts"]:
                    for f in v.link_faces:
                        f.material_index = 1 if style == "hightops" else 0

    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * 3.0 + 0.5, co.z * 3.0 + co.y * 2.0)

    obj = _create_mesh_object(f"{cfg['name']}_Boots", bm, [mats["boot"], mats["sole"]])
    add_smooth_subsurf(obj, levels=subsurf_lvl, render_levels=subsurf_lvl)
    return obj


# ---------------------------------------------------------------------------
# Curved Tapered Hair Strand Locks + Beard
# ---------------------------------------------------------------------------


def _eval_catmull_rom(pts: list[Vector], steps: int) -> list[Vector]:
    """Evaluate smooth Catmull-Rom spline through control points."""
    if len(pts) < 2:
        return list(pts)
    padded = [pts[0] + (pts[0] - pts[1])] + list(pts) + [pts[-1] + (pts[-1] - pts[-2])]
    out: list[Vector] = []
    n_seg = len(pts) - 1
    for s in range(steps):
        u_tot = (s / max(1, steps - 1)) * n_seg
        idx = min(n_seg - 1, int(u_tot))
        t = u_tot - idx
        p0, p1, p2, p3 = padded[idx], padded[idx + 1], padded[idx + 2], padded[idx + 3]
        t2, t3 = t * t, t * t * t
        pos = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
        out.append(pos)
    return out


def _add_hair_strand(
    bm: bmesh.types.BMesh,
    uv_layer,
    ctrl_pts: list[Vector],
    width: float,
    thickness: float,
    head_center: Vector,
    mat_idx: int = 0,
    steps: int = 12,
    root_taper: float = 0.08,
    tip_taper: float = 0.015,
) -> None:
    """Swept flat tapered hair ribbon lock with tucked root and sharp point tip (v=1.0 root -> v=0.0 tip)."""
    samples = _eval_catmull_rom(ctrl_pts, steps)
    if len(samples) < 2:
        return

    n_sec = 6
    rings: list[list[bmesh.types.BMVert]] = []
    for i, pt in enumerate(samples):
        t = i / (len(samples) - 1)  # 0 at root, 1 at tip
        if i == 0:
            taper = root_taper
        elif i == len(samples) - 1:
            taper = tip_taper
        else:
            # Smooth swell from tucked root (t=0) to body (t~0.35) then fine taper to sharp point (t=1)
            swell = math.sin(min(1.0, t * 2.6) * math.pi * 0.5)
            tail = (1.0 - t) ** 1.35
            taper = max(tip_taper, root_taper + (1.0 - root_taper) * swell * tail * 1.35)
            taper = min(1.0, taper)

        if i == 0:
            tang = (samples[1] - samples[0]).normalized()
        elif i == len(samples) - 1:
            tang = (samples[-1] - samples[-2]).normalized()
        else:
            tang = (samples[i + 1] - samples[i - 1]).normalized()

        out_n = (pt - head_center)
        out_n = out_n - tang * out_n.dot(tang)
        if out_n.length < 1e-4:
            out_n = Vector((0.0, -1.0, 0.0)).cross(tang)
        out_n.normalize()
        side_b = tang.cross(out_n).normalized()

        rw = width * taper
        rt = thickness * taper
        ring = []
        for k in range(n_sec):
            ang = 2.0 * math.pi * k / n_sec
            off = side_b * (math.cos(ang) * rw) + out_n * (math.sin(ang) * rt)
            ring.append(bm.verts.new(pt + off))
        rings.append(ring)

    faces = _loft_rings(bm, rings, closed_u=True)
    f_root = _cap_ring_fan(bm, rings[0], samples[0], flip=True)
    f_tip = _cap_ring_fan(bm, rings[-1], samples[-1] + (samples[-1] - samples[-2]).normalized() * 0.005, flip=False)
    all_f = faces + [f_root, f_tip]
    for f in all_f:
        f.material_index = mat_idx

    ring_v_map = {v: 1.0 - (idx / (len(rings) - 1)) for idx, r in enumerate(rings) for v in r}
    ring_u_map = {v: (k / n_sec) for r in rings for k, v in enumerate(r)}
    for f in all_f:
        for loop in f.loops:
            vv = ring_v_map.get(loop.vert, 0.5)
            uu = ring_u_map.get(loop.vert, 0.5)
            loop[uv_layer].uv = (uu, vv)


def _add_contoured_beard(bm: bmesh.types.BMesh, uv_layer, prof: dict[str, float]) -> None:
    """Build a smooth fitted contoured jaw-beard + mustache shell matching the sculpted chin/jaw."""
    jw = prof["jaw_width"]
    chin_p = prof["chin_proj"]

    # 4 vertical contour rows (top cheek feather -> mid cheek/lip -> jawline crest -> submental feather)
    # 21 columns across t in [-1.0, +1.0] from right sideburn (-X) across chin (0) to left sideburn (+X)
    n_cols = 21
    rows: list[list[bmesh.types.BMVert]] = []
    # (row_idx, v_uv, z_chin, z_side, y_off, x_scale)
    row_specs = [
        (0, 1.00, 1.568, 1.618, -0.0025, 0.99),  # Feathered top edge tucked slightly into skin
        (1, 0.65, 1.562, 1.600, +0.0032, 1.03),  # Cheek / lower-lip fullness
        (2, 0.30, 1.551, 1.580, +0.0038, 1.04),  # Mandibular jawline crest
        (3, 0.00, 1.540, 1.566, -0.0025, 0.97),  # Feathered bottom edge tucked under jaw
    ]
    for _, v_uv, z_c, z_s, r_off, x_sc in row_specs:
        row: list[bmesh.types.BMVert] = []
        for ci in range(n_cols):
            t = -1.0 + 2.0 * ci / (n_cols - 1)  # -1..+1
            at = abs(t)
            # Match head_specs jaw ellipse at chin/lower_lip + chin projection
            ang = t * math.radians(82.0)
            rx = (0.056 * jw + 0.012 * (at ** 1.4)) * x_sc
            ry = 0.074 + 0.010 * (at ** 1.2)
            x = rx * math.sin(ang)
            y = -0.010 - ry * math.cos(ang) - (0.013 + chin_p) * ((1.0 - at) ** 2.2)
            # Push outward/inward along radial normal
            n2 = Vector((x, y + 0.010, 0.0)).normalized()
            # Feather side edges at t = +/- 1 inward slightly too
            edge_tuck = r_off - 0.004 * (at ** 4.0)
            x += n2.x * edge_tuck
            y += n2.y * edge_tuck
            z = z_c + (z_s - z_c) * (at ** 1.65)
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)

    b_faces = _loft_rings(bm, rows, closed_u=False)
    for f in b_faces:
        f.material_index = 0
        for loop in f.loops:
            co = loop.vert.co
            u_b = 0.5 + co.x / 0.14
            v_b = max(0.0, min(1.0, (co.z - 1.538) / 0.08))
            loop[uv_layer].uv = (u_b, v_b)

    # Smooth contoured Mustache shell strictly outside upper lip, tapering smoothly at corners
    m_rows: list[list[bmesh.types.BMVert]] = []
    m_specs = [
        (1.600, -0.0010),
        (1.596, +0.0038),
        (1.592, -0.0010),
    ]
    for r_m_idx, (z_m, y_off) in enumerate(m_specs):
        row_m: list[bmesh.types.BMVert] = []
        for ci in range(11):
            t = -1.0 + 2.0 * ci / 10.0
            at = abs(t)
            mx = t * 0.023
            arch = 0.007 * (t * t)
            z_pinch = 0.0018 * (at ** 1.6) * (1.0 if r_m_idx == 0 else (-1.0 if r_m_idx == 2 else 0.0))
            my = -0.105 + 0.015 * (t * t) - (y_off * max(0.0, 1.0 - 0.85 * (at ** 1.5)))
            mz = z_m - arch - z_pinch
            row_m.append(bm.verts.new((mx, my, mz)))
        m_rows.append(row_m)
    for f in _loft_rings(bm, m_rows, closed_u=False):
        f.material_index = 0
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (0.5 + co.x / 0.06, max(0.0, min(1.0, (co.z - 1.584) / 0.02)))


def _build_hair_mesh(
    cfg: dict,
    landmarks: dict[str, Vector],
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build smooth fitted hair-mass volume shell + flat sharp-tapered strand ribbons (+ contoured beard)."""
    style = cfg["hair_style"]
    rng = random.Random(int(cfg["seed"]) + 700)
    hc = landmarks["head_center"]
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Helper to place point on skull dome
    def _skull_pt(az_deg: float, elev_deg: float, rad_off: float = 0.005) -> Vector:
        az = math.radians(az_deg)  # 0 = -Y front, +90 = +X left, 180 = +Y back
        el = math.radians(elev_deg)
        rx = 0.077 + rad_off
        ry = 0.095 + rad_off
        rz = 0.106 + rad_off
        return Vector((
            rx * math.cos(el) * math.sin(az),
            -0.004 - ry * math.cos(el) * math.cos(az),
            1.646 + rz * math.sin(el),
        ))

    # 1. Fitted Hair-Mass Volume Shell (sculpted cleanly to each style, feathered at hairline so ZERO comb teeth!)
    def _build_hair_shell(
        is_short_swept: bool = False,
        bob_hem_z: Optional[float] = None,
        long_drop: float = 0.0,
    ) -> None:
        n_az = 28
        # Rings from hairline/temple/nape up to crown, or crown down to hem!
        if is_short_swept:
            # 6 rings: tucked hairline -> front sweep crest -> mid crown -> upper crown -> dome -> center
            ring_defs = [
                # (elev_front, elev_side, elev_back, rad_off, v_uv)
                (21.0, 2.0, -24.0, -0.002, 1.00),  # Natural lower forehead hairline tucked into skin
                (31.0, 15.0, -6.0, +0.011, 0.78),  # Swept-back pompadour volume lift
                (48.0, 36.0, 22.0, +0.014, 0.52),
                (66.0, 56.0, 48.0, +0.012, 0.30),
                (82.0, 78.0, 74.0, +0.009, 0.12),
            ]
            s_rings = []
            for r_idx, (ef, es, eb, roff, v_uv) in enumerate(ring_defs):
                ring = []
                for k in range(n_az):
                    az_deg = -180.0 + 360.0 * k / n_az
                    ca = math.cos(math.radians(az_deg))  # +1 front, -1 back
                    if ca >= 0.0:
                        el = es + (ef - es) * (ca ** 1.4)
                    else:
                        el = es + (eb - es) * ((-ca) ** 1.3)
                    # Subtle organic wave ridges along swept hair
                    wave = 0.0022 * math.cos(math.radians(az_deg) * 12.0) if 0 < r_idx < 4 else 0.0
                    # Gentle arch at temple corners (az ~ +/- 42 deg)
                    if r_idx == 0 and 0.35 < ca < 0.85:
                        el += 4.5
                    ring.append(bm.verts.new(_skull_pt(az_deg, el, roff + wave)))
                s_rings.append(ring)
            faces = _loft_rings(bm, s_rings, closed_u=True)
            faces.append(_cap_ring_fan(bm, s_rings[-1], _skull_pt(0.0, 90.0, 0.008), flip=False))
            for f in faces:
                f.material_index = 0
                for loop in f.loops:
                    co = loop.vert.co
                    ang = math.atan2(co.x, -co.y)
                    v_u = max(0.0, min(1.0, 1.0 - (co.y + 0.095) / 0.195))
                    loop[uv_layer].uv = (ang / (2.0 * math.pi) + 0.5, v_u)
            return

        # Long / Shoulder / Bob Volume Shell:
        if bob_hem_z is not None:
            # Closed sleek crown cap + side/back bob shell (zero crown gap!)
            bob_cap_rings = []
            for elev, roff in ((86.0, 0.010), (68.0, 0.013), (44.0, 0.014)):
                ring = [bm.verts.new(_skull_pt(-180.0 + 360.0 * k / 24, elev, roff)) for k in range(24)]
                bob_cap_rings.append(ring)
            cf = _loft_rings(bm, bob_cap_rings, closed_u=True)
            cf.append(_cap_ring_fan(bm, bob_cap_rings[0], _skull_pt(0.0, 90.0, 0.010), flip=True))
            for f in cf:
                f.material_index = 0
                for loop in f.loops:
                    loop[uv_layer].uv = (0.5, 0.85)

        face_gap_top = 2.0
        face_gap_temple = 28.0 if bob_hem_z is not None else 36.0
        n_arc = 25
        arc_top = [face_gap_top + (360.0 - 2.0 * face_gap_top) * k / (n_arc - 1) for k in range(n_arc)]
        arc_mid = [10.0 + (360.0 - 20.0) * k / (n_arc - 1) for k in range(n_arc)]
        arc_az = [face_gap_temple + (360.0 - 2.0 * face_gap_temple) * k / (n_arc - 1) for k in range(n_arc)]

        crown_verts = []
        for az_d in arc_top:
            if bob_hem_z is None:
                # Smooth continuous C1 dome curve along center part from back crown (180) -> apex (90/270) -> front hairline (0/360)
                dist_from_back = abs(az_d - 180.0)  # 0 at back, 90 at apex, 178 at front
                if dist_from_back >= 90.0:
                    el_p = 90.0 - 52.0 * ((dist_from_back - 90.0) / 88.0)
                    pt_p = _skull_pt(0.0, el_p, 0.011)
                else:
                    el_p = 90.0 - 50.0 * ((90.0 - dist_from_back) / 90.0)
                    pt_p = _skull_pt(180.0, el_p, 0.011)
                pt_p.x = 0.001 * (1.0 if az_d < 180.0 else -1.0)
                crown_verts.append(bm.verts.new(pt_p))
            else:
                crown_verts.append(bm.verts.new(_skull_pt(az_d, 44.0, 0.014)))

        mid_crown = [bm.verts.new(_skull_pt(az_d, 38.0, 0.013)) for az_d in arc_mid]
        temple_ring = [bm.verts.new(_skull_pt(az_d, 10.0, 0.015)) for az_d in arc_az]

        shell_rings = [crown_verts, mid_crown, temple_ring]
        if bob_hem_z is not None:
            hem_ring = []
            for k, az_d in enumerate(arc_az):
                az_r = math.radians(az_d)
                # Taper front edges smoothly back toward jaw
                r_x = 0.082 if abs(az_d - 180.0) < 130.0 else 0.074
                r_y = 0.090 if abs(az_d - 180.0) < 120.0 else 0.078
                hem_ring.append(bm.verts.new((math.sin(az_r) * r_x, -math.cos(az_r) * r_y + 0.008, bob_hem_z)))
            shell_rings.append(hem_ring)
        elif long_drop > 0.0:
            for frac, splay_x, wave_s in ((0.55, 0.105, 1.0), (1.00, 0.112, -0.8)):
                d_ring = []
                for k, az_d in enumerate(arc_az):
                    az_r = math.radians(az_d)
                    w = 0.006 * wave_s * math.sin(k * 1.1)
                    px = math.sin(az_r) * (splay_x + w)
                    py = -math.cos(az_r) * (0.096 if abs(az_d - 180.0) < 95.0 else 0.048) + 0.018
                    pz = temple_ring[k].co.z - long_drop * frac
                    d_ring.append(bm.verts.new((px, py, pz)))
                shell_rings.append(d_ring)

        s_faces = _loft_rings(bm, shell_rings, closed_u=False)
        for f in s_faces:
            f.material_index = 0
            for loop in f.loops:
                co = loop.vert.co
                v_u = max(0.0, min(1.0, (co.z - (bob_hem_z or (1.64 - long_drop))) / max(0.12, 1.75 - (bob_hem_z or (1.64 - long_drop)))))
                loop[uv_layer].uv = (math.atan2(co.x, -co.y) / (2.0 * math.pi) + 0.5, v_u)

    # 2. Style-Specific Hair Shells + Flat Sharp-Tapered Ribbon Overlays
    if style in ("wavy_curls_shoulder", "long_cascading_waves", "crowd_wavy"):
        drop_len = 0.35 if style == "long_cascading_waves" else 0.24
        _build_hair_shell(is_short_swept=False, bob_hem_z=None, long_drop=drop_len)
        n_locks = 44 if style != "crowd_wavy" else 26
        for i in range(n_locks):
            az = 24.0 + (312.0 * i / max(1, n_locks - 1)) + rng.uniform(-2.5, 2.5)
            if az > 180.0:
                az -= 360.0
            part_x = 0.002 if az > 0 else -0.002
            root_y = -0.068 + 0.110 * (abs(az) / 180.0)
            root = Vector((part_x, root_y, 1.744 - 0.014 * max(0.0, 1.0 - abs(az) / 55.0)))
            p_crown = _skull_pt(az, 46.0 + rng.uniform(-5, 5), 0.011)
            az_temple = az if abs(az) > 40.0 else (42.0 if az > 0 else -42.0)
            p_temple = _skull_pt(az_temple, 12.0 + rng.uniform(-4, 4), 0.014)
            az_rad = math.radians(az_temple)
            splay = 0.110 if abs(az_temple) < 110 else 0.102
            w_amp = 0.014 * (1.0 if i % 2 == 0 else -1.0)
            p_mid = Vector((
                math.sin(az_rad) * splay + w_amp,
                -math.cos(az_rad) * (0.095 if abs(az_temple) > 85 else 0.052) + 0.016,
                p_temple.z - drop_len * 0.55,
            ))
            p_tip = Vector((
                math.sin(az_rad) * (splay + 0.008) - w_amp * 0.7,
                -math.cos(az_rad) * (0.104 if abs(az_temple) > 85 else 0.044) + 0.022,
                p_temple.z - drop_len - rng.uniform(0.0, 0.03),
            ))
            mat_i = 1 if (style == "long_cascading_waves" and i % 6 == 0) else 0
            _add_hair_strand(bm, uv_layer, [root, p_crown, p_temple, p_mid, p_tip], 0.021, 0.0032, hc, mat_idx=mat_i, steps=14, root_taper=0.08, tip_taper=0.015)

    elif style == "tousled_punk_tips":
        _build_hair_shell(is_short_swept=True)
        for i in range(38):
            az = (360.0 * i / 38.0) + rng.uniform(-5, 5)
            if az > 180.0:
                az -= 360.0
            is_bang = abs(az) < 42.0
            root = _skull_pt(az, rng.uniform(48.0, 74.0), -0.002)
            el_mid = 30.0 if is_bang else rng.uniform(14.0, 42.0)
            p1 = _skull_pt(az + rng.uniform(-8, 8), el_mid, 0.014)
            az_r = math.radians(az + rng.uniform(-10, 10))
            if is_bang:
                p2 = Vector((math.sin(az_r) * 0.050, -0.095, 1.668 + rng.uniform(-0.004, 0.008)))
            else:
                flare = rng.uniform(0.026, 0.046)
                p2 = p1 + Vector((math.sin(az_r) * flare, -math.cos(az_r) * flare, rng.uniform(-0.030, 0.022)))
            mat_i = 1 if (i % 3 == 0) else 0
            _add_hair_strand(bm, uv_layer, [root, p1, p2], 0.016, 0.0030, hc, mat_idx=mat_i, steps=9, root_taper=0.08, tip_taper=0.015)

    elif style == "sleek_bob_bangs":
        _build_hair_shell(is_short_swept=False, bob_hem_z=1.548)
        # Soft feathered arched bangs hugging forehead smoothly & blending into temple sides
        bang_rows = []
        n_bc = 15
        for elev_b, roff_b in ((46.0, 0.013), (32.0, 0.012), (20.0, 0.010), (12.5, 0.007)):
            brow_row = []
            for bi in range(n_bc):
                t = -1.0 + 2.0 * bi / (n_bc - 1)
                az_b = t * 38.0
                pt_b = _skull_pt(az_b, elev_b, roff_b)
                if elev_b < 15.0:
                    pt_b.z += 0.014 * (t ** 2) + (0.002 if bi % 2 == 1 else 0.0)
                brow_row.append(bm.verts.new(pt_b))
            bang_rows.append(brow_row)
        for f in _loft_rings(bm, bang_rows, closed_u=False):
            f.material_index = 0
            for loop in f.loops:
                loop[uv_layer].uv = (0.5 + loop.vert.co.x * 5.0, max(0.0, min(1.0, (loop.vert.co.z - 1.670) / 0.060)))
        for bi in range(11):
            t = -0.88 + 1.76 * bi / 10.0
            az_b = t * 35.0
            r_b = _skull_pt(az_b, 38.0, 0.009)
            m_b = _skull_pt(az_b, 20.0, 0.011)
            e_b = _skull_pt(az_b, 9.0, 0.009)
            e_b.z += 0.013 * (t ** 2) + rng.uniform(-0.003, 0.002)
            _add_hair_strand(bm, uv_layer, [r_b, m_b, e_b], 0.011, 0.0020, hc, mat_idx=0, steps=7, root_taper=0.08, tip_taper=0.012)

        for i in range(28):
            az = 32.0 + (296.0 * i / 27.0)
            if az > 180.0:
                az -= 360.0
            root = Vector((0.0, rng.uniform(-0.02, 0.02), 1.750))
            p_cr = _skull_pt(az, 46.0, 0.011)
            p_cheek = _skull_pt(az, 0.0, 0.016)
            az_r = math.radians(az)
            p_end = Vector((math.sin(az_r) * 0.080, -math.cos(az_r) * 0.086 + 0.008, 1.538))
            _add_hair_strand(bm, uv_layer, [root, p_cr, p_cheek, p_end], 0.020, 0.0028, hc, mat_idx=0, steps=11, root_taper=0.08, tip_taper=0.015)

    elif style in ("swept_short_beard", "slick_back_silver", "crowd_short"):
        # Smooth sculpted swept-back hair-mass shell (ZERO comb teeth on forehead!)
        _build_hair_shell(is_short_swept=True)
        # Flat swept-back ribbons whose roots tuck INSIDE the forehead/temple shell
        n_top = 30 if style != "crowd_short" else 18
        for i in range(n_top):
            az = (360.0 * i / n_top)
            if az > 180.0:
                az -= 360.0
            if abs(az) < 50.0:
                # Root tucked -0.003 inside hairline shell -> rises over pompadour -> tapers smoothly back
                root = _skull_pt(az, 30.0, -0.003)
                p1 = _skull_pt(az * 0.85, 56.0, 0.013)
                p2 = _skull_pt(az * 0.5 + (145.0 if az >= 0 else -145.0), 68.0, 0.011)
                p3 = _skull_pt(az * 0.3 + (170.0 if az >= 0 else -170.0), 32.0, 0.005)
                _add_hair_strand(bm, uv_layer, [root, p1, p2, p3], 0.018, 0.0024, hc, mat_idx=0, steps=11, root_taper=0.08, tip_taper=0.015)
            else:
                root = _skull_pt(az, 46.0, -0.002)
                p1 = _skull_pt(az + (14.0 if az > 0 else -14.0), 18.0, 0.011)
                p2 = _skull_pt(az + (22.0 if az > 0 else -22.0), -12.0, 0.003)
                mat_i = 1 if (style == "slick_back_silver" and 48.0 < abs(az) < 110.0 and i % 2 == 0) else 0
                _add_hair_strand(bm, uv_layer, [root, p1, p2], 0.018, 0.0024, hc, mat_idx=mat_i, steps=9, root_taper=0.08, tip_taper=0.015)

        if style == "swept_short_beard":
            _add_contoured_beard(bm, uv_layer, _body_profile(cfg["body_type"]))

    elif style == "chignon_tendrils":
        _build_hair_shell(is_short_swept=True)
        for i in range(22):
            az = (360.0 * i / 22.0)
            if az > 180.0:
                az -= 360.0
            root = _skull_pt(az, 42.0 if abs(az) < 45 else 28.0, -0.002)
            mid = _skull_pt(180.0 + (az - 180.0) * 0.35 if abs(az) > 40 else az * 1.4, 30.0, 0.011)
            bun = Vector((0.0, 0.098, 1.622))
            mat_i = 1 if i % 5 == 0 else 0
            _add_hair_strand(bm, uv_layer, [root, mid, bun], 0.018, 0.0026, hc, mat_idx=mat_i, steps=9, root_taper=0.08, tip_taper=0.015)
        bun_c = Vector((0.0, 0.112, 1.622))
        for ci in range(10):
            a0 = 2.0 * math.pi * ci / 10.0
            pts_c = [
                bun_c + Vector((math.cos(a0 + k * 0.65) * 0.036, math.sin(a0 + k * 0.65) * 0.018, math.sin(a0 + k * 0.65) * 0.032))
                for k in range(4)
            ]
            _add_hair_strand(bm, uv_layer, pts_c, 0.014, 0.004, hc, mat_idx=(1 if ci % 3 == 0 else 0), steps=8, root_taper=0.25, tip_taper=0.05)
        for s in (+1, -1):
            for ti in range(3):
                r_t = Vector((s * (0.056 + ti * 0.006), -0.055 + ti * 0.012, 1.675))
                m_t = Vector((s * (0.068 + ti * 0.004), -0.058 + ti * 0.010, 1.605))
                e_t = Vector((s * (0.058 + ti * 0.005), -0.048 + ti * 0.012, 1.545 - ti * 0.012))
                _add_hair_strand(bm, uv_layer, [r_t, m_t, e_t], 0.009, 0.0022, hc, mat_idx=1 if ti == 1 else 0, steps=8, root_taper=0.08, tip_taper=0.015)

    obj = _create_mesh_object(f"{cfg['name']}_Hair", bm, [mats["hair"], mats["hair_accent"]])
    add_smooth_subsurf(obj, levels=1, render_levels=1)
    return obj


# ---------------------------------------------------------------------------
# Humanoid Armature, Smooth Multi-Bone Skinning & Baked Animations
# ---------------------------------------------------------------------------


def _build_armature(cfg: dict, prof: dict[str, float], landmarks: dict[str, Vector]) -> bpy.types.Object:
    """Create the 19-bone Mixamo-named humanoid armature aligned to sculpted joints."""
    arm_data = bpy.data.armatures.new(f"{cfg['name']}_Armature")
    arm_obj = bpy.data.objects.new(f"{cfg['name']}_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj

    hip_x = prof["hip_x"]
    l_sh, l_elb, l_wri = landmarks["l_sh"], landmarks["l_elb"], landmarks["l_wri"]
    r_sh, r_elb, r_wri = landmarks["r_sh"], landmarks["r_elb"], landmarks["r_wri"]

    l_hand_tip = l_wri + (l_wri - l_elb).normalized() * 0.095
    r_hand_tip = r_wri + (r_wri - r_elb).normalized() * 0.095

    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def _add_bone(name: str, head: Vector, tail: Vector, parent: Optional[bpy.types.EditBone] = None, connect: bool = False) -> bpy.types.EditBone:
        b = eb.new(name)
        b.head = head
        b.tail = tail
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        b.align_roll(Vector((0.0, -1.0, 0.0)))
        return b

    hips = _add_bone("mixamorigHips", Vector((0.0, 0.004, 0.905)), Vector((0.0, 0.004, 1.010)))
    spine = _add_bone("mixamorigSpine", Vector((0.0, 0.004, 1.010)), Vector((0.0, 0.000, 1.165)), hips, True)
    spine1 = _add_bone("mixamorigSpine1", Vector((0.0, 0.000, 1.165)), Vector((0.0, -0.004, 1.385)), spine, True)
    neck = _add_bone("mixamorigNeck", Vector((0.0, -0.004, 1.385)), Vector((0.0, -0.008, 1.520)), spine1, True)
    _add_bone("mixamorigHead", Vector((0.0, -0.008, 1.520)), Vector((0.0, -0.010, 1.710)), neck, True)

    # Left Arm (+X)
    l_clav = _add_bone("mixamorigLeftShoulder", Vector((0.045, 0.004, 1.355)), l_sh, spine1, False)
    l_arm = _add_bone("mixamorigLeftArm", l_sh, l_elb, l_clav, True)
    l_fore = _add_bone("mixamorigLeftForeArm", l_elb, l_wri, l_arm, True)
    _add_bone("mixamorigLeftHand", l_wri, l_hand_tip, l_fore, True)

    # Right Arm (-X)
    r_clav = _add_bone("mixamorigRightShoulder", Vector((-0.045, 0.004, 1.355)), r_sh, spine1, False)
    r_arm = _add_bone("mixamorigRightArm", r_sh, r_elb, r_clav, True)
    r_fore = _add_bone("mixamorigRightForeArm", r_elb, r_wri, r_arm, True)
    _add_bone("mixamorigRightHand", r_wri, r_hand_tip, r_fore, True)

    # Left Leg (+X)
    l_up = _add_bone("mixamorigLeftUpLeg", Vector((hip_x * 0.95, 0.002, 0.875)), Vector((hip_x * 0.95, -0.005, 0.485)), hips, False)
    l_leg = _add_bone("mixamorigLeftLeg", Vector((hip_x * 0.95, -0.005, 0.485)), Vector((hip_x * 0.92, 0.010, 0.085)), l_up, True)
    _add_bone("mixamorigLeftFoot", Vector((hip_x * 0.92, 0.010, 0.085)), Vector((hip_x * 0.92, -0.115, 0.024)), l_leg, True)

    # Right Leg (-X)
    r_up = _add_bone("mixamorigRightUpLeg", Vector((-hip_x * 0.95, 0.002, 0.875)), Vector((-hip_x * 0.95, -0.005, 0.485)), hips, False)
    r_leg = _add_bone("mixamorigRightLeg", Vector((-hip_x * 0.95, -0.005, 0.485)), Vector((-hip_x * 0.92, 0.010, 0.085)), r_up, True)
    _add_bone("mixamorigRightFoot", Vector((-hip_x * 0.92, 0.010, 0.085)), Vector((-hip_x * 0.92, -0.115, 0.024)), r_leg, True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def _point_to_segment_dist(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    proj = a + ab * t
    return (p - proj).length


def _skin_mesh_to_armature(
    mesh_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    prof: dict[str, float],
    lock_to_head: bool = False,
) -> None:
    """Parent mesh to armature and assign smooth Gaussian multi-bone weights (max 4 influences)."""
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    vgroups = {bname: mesh_obj.vertex_groups.new(name=bname) for bname in MIXAMO_BONE_NAMES}
    if lock_to_head:
        all_idx = list(range(len(mesh_obj.data.vertices)))
        if all_idx:
            vgroups["mixamorigHead"].add(all_idx, 1.0, "REPLACE")
        return

    # Extract rest bone segments & effective Gaussian falloff sigmas
    bone_segs: dict[str, tuple[Vector, Vector, float]] = {}
    sigmas = {
        "mixamorigHips": 0.13,
        "mixamorigSpine": 0.13,
        "mixamorigSpine1": 0.14,
        "mixamorigNeck": 0.075,
        "mixamorigHead": 0.15,
        "mixamorigLeftShoulder": 0.085,
        "mixamorigLeftArm": 0.095,
        "mixamorigLeftForeArm": 0.085,
        "mixamorigLeftHand": 0.095,
        "mixamorigRightShoulder": 0.085,
        "mixamorigRightArm": 0.095,
        "mixamorigRightForeArm": 0.085,
        "mixamorigRightHand": 0.095,
        "mixamorigLeftUpLeg": 0.13,
        "mixamorigLeftLeg": 0.11,
        "mixamorigLeftFoot": 0.11,
        "mixamorigRightUpLeg": 0.13,
        "mixamorigRightLeg": 0.11,
        "mixamorigRightFoot": 0.11,
    }
    for b in arm_obj.data.bones:
        bone_segs[b.name] = (b.head_local.copy(), b.tail_local.copy(), sigmas.get(b.name, 0.10))

    sh_x = prof["shoulder_x"]
    is_skirt = "Pants" in mesh_obj.name and len(mesh_obj.data.polygons) > 0 and mesh_obj.data.name.endswith("_Pants")
    is_hair = "Hair" in mesh_obj.name

    for v in mesh_obj.data.vertices:
        p = v.co
        if is_hair:
            if p.z >= 1.54:
                vgroups["mixamorigHead"].add([v.index], 1.0, "REPLACE")
            elif p.z >= 1.44:
                w_h = max(0.0, min(1.0, (p.z - 1.44) / 0.10))
                vgroups["mixamorigHead"].add([v.index], w_h, "REPLACE")
                vgroups["mixamorigNeck"].add([v.index], 1.0 - w_h, "REPLACE")
            else:
                vgroups["mixamorigSpine1"].add([v.index], 0.35, "REPLACE")
                vgroups["mixamorigNeck"].add([v.index], 0.65, "REPLACE")
            continue

        # Anatomical region gating prevents cross-limb bleed and arm-to-ribcage bleed
        candidates: list[str]
        chest_rx = prof["chest_rx"]
        if p.z > 1.530:
            candidates = ["mixamorigHead", "mixamorigNeck"]
        elif p.z > 1.430 and abs(p.x) < sh_x * 0.68:
            candidates = ["mixamorigHead", "mixamorigNeck", "mixamorigSpine1"]
        elif p.x > max(sh_x * 0.96, chest_rx + 0.032) and p.z > 0.75:
            candidates = ["mixamorigLeftShoulder", "mixamorigLeftArm", "mixamorigLeftForeArm", "mixamorigLeftHand"]
            if p.x < sh_x * 1.18 and p.z > 1.28:
                candidates.append("mixamorigSpine1")
        elif p.x < -max(sh_x * 0.96, chest_rx + 0.032) and p.z > 0.75:
            candidates = ["mixamorigRightShoulder", "mixamorigRightArm", "mixamorigRightForeArm", "mixamorigRightHand"]
            if p.x > -sh_x * 1.18 and p.z > 1.28:
                candidates.append("mixamorigSpine1")
        elif p.z < 0.855:
            # Below crotch: keep left/right legs cleanly isolated unless skirt center
            if is_skirt and abs(p.x) < 0.035:
                candidates = ["mixamorigHips", "mixamorigLeftUpLeg", "mixamorigRightUpLeg"]
            elif p.x >= 0.0:
                candidates = ["mixamorigHips", "mixamorigLeftUpLeg", "mixamorigLeftLeg", "mixamorigLeftFoot"]
            else:
                candidates = ["mixamorigHips", "mixamorigRightUpLeg", "mixamorigRightLeg", "mixamorigRightFoot"]
        else:
            # Pelvis & Torso (never bleed ForeArm/Hand onto torso!)
            candidates = ["mixamorigHips", "mixamorigSpine", "mixamorigSpine1"]
            if p.z < 0.96:
                candidates.extend(["mixamorigLeftUpLeg", "mixamorigRightUpLeg"])
            if p.z > 1.28:
                candidates.extend(["mixamorigLeftShoulder", "mixamorigRightShoulder", "mixamorigNeck"])
                if abs(p.x) > sh_x * 0.80:
                    candidates.append("mixamorigLeftArm" if p.x > 0 else "mixamorigRightArm")

        weights: list[tuple[str, float]] = []
        for bname in candidates:
            a, b, sig = bone_segs[bname]
            d = _point_to_segment_dist(p, a, b)
            w = math.exp(-((d / sig) ** 2))
            if w > 1e-4:
                weights.append((bname, w))

        if not weights:
            weights = [("mixamorigHips", 1.0)]

        # Keep top 4 influences (glTF 4-bone limit) and normalize
        weights.sort(key=lambda item: item[1], reverse=True)
        weights = weights[:4]
        tot = sum(w for _, w in weights)
        for bname, w in weights:
            vgroups[bname].add([v.index], w / tot, "REPLACE")


# ---------------------------------------------------------------------------
# Natural Baked Animations (Idle, Walking, optional Sway)
# ---------------------------------------------------------------------------


def _bake_animations(arm_obj: bpy.types.Object, include_sway: bool = False) -> list[str]:
    """Bake seamless looping Idle, Walking, and optional Sway NLA tracks at 24 fps."""
    arm_obj.animation_data_create()
    bpy.context.scene.render.fps = 24

    # Precompute rest orientations in armature space for exact global-axis deltas
    rest_quats: dict[str, Quaternion] = {}
    parent_names: dict[str, Optional[str]] = {}
    for b in arm_obj.data.bones:
        rest_quats[b.name] = b.matrix_local.to_quaternion()
        parent_names[b.name] = b.parent.name if b.parent else None

    topo_order = list(MIXAMO_BONE_NAMES)

    def _apply_armature_deltas(
        pose_deltas: dict[str, Euler],
        hips_loc: Vector,
        frame: int,
    ) -> None:
        anim_quats: dict[str, Quaternion] = {}
        for bname in topo_order:
            pb = arm_obj.pose.bones[bname]
            pb.rotation_mode = "QUATERNION"
            delta_e = pose_deltas.get(bname)
            q_delta = delta_e.to_quaternion() if delta_e is not None else Quaternion()
            q_desired = q_delta @ rest_quats[bname]
            anim_quats[bname] = q_desired

            pname = parent_names[bname]
            if pname is None:
                q_rel = rest_quats[bname]
                q_parent_anim = Quaternion()
            else:
                q_rel = rest_quats[pname].inverted() @ rest_quats[bname]
                q_parent_anim = anim_quats[pname]

            pb.rotation_quaternion = (q_parent_anim @ q_rel).inverted() @ q_desired
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
            if bname == "mixamorigHips":
                pb.location = hips_loc
                pb.keyframe_insert(data_path="location", frame=frame)

    def _stash_action(name: str, frame_count: int, eval_pose_fn) -> None:
        act = bpy.data.actions.new(name=name)
        arm_obj.animation_data.action = act
        # Sample evenly so seamless loop start == end
        step = 2 if frame_count <= 32 else 4
        frames = list(range(1, frame_count + 1, step))
        if frames[-1] != frame_count:
            frames.append(frame_count)
        for f in frames:
            u = (f - 1) / max(1, frame_count - 1)  # 0.0 -> 1.0 exact cycle
            deltas, hloc = eval_pose_fn(u)
            _apply_armature_deltas(deltas, hloc, f)
        trk = arm_obj.animation_data.nla_tracks.new()
        trk.name = name
        strip = trk.strips.new(name, 1, act)
        strip.action_frame_start = 1
        strip.action_frame_end = frame_count
        arm_obj.animation_data.action = None

    # 1. Idle (96 frames = 4.0s seamless loop: relaxed hanging arms, soft breath, weight shift)
    def _idle_pose(u: float) -> tuple[dict[str, Euler], Vector]:
        p = u * 2.0 * math.pi
        breath = math.sin(p * 2.0)
        sway = math.sin(p)
        # Drop arms from 44 deg A-pose down ~41 deg (+Y for Left, -Y for Right) to natural relaxed hang
        deltas = {
            "mixamorigHips": Euler((0.0, sway * 0.014, sway * 0.018), "XYZ"),
            "mixamorigSpine": Euler((breath * 0.018, -sway * 0.012, -sway * 0.012), "XYZ"),
            "mixamorigSpine1": Euler((breath * 0.024, 0.0, sway * 0.015), "XYZ"),
            "mixamorigNeck": Euler((-breath * 0.012, 0.0, -sway * 0.012), "XYZ"),
            "mixamorigHead": Euler((-breath * 0.015 + math.sin(p) * 0.012, math.cos(p) * 0.010, sway * 0.018), "XYZ"),
            "mixamorigLeftShoulder": Euler((0.0, 0.06, 0.0), "XYZ"),
            "mixamorigLeftArm": Euler((0.03 + breath * 0.015, 0.72 + breath * 0.012, 0.0), "XYZ"),
            "mixamorigLeftForeArm": Euler((-0.20 - breath * 0.02, 0.76, -0.06), "XYZ"),
            "mixamorigLeftHand": Euler((-0.18, 0.78, -0.08), "XYZ"),
            "mixamorigRightShoulder": Euler((0.0, -0.06, 0.0), "XYZ"),
            "mixamorigRightArm": Euler((0.03 + breath * 0.015, -0.72 - breath * 0.012, 0.0), "XYZ"),
            "mixamorigRightForeArm": Euler((-0.20 - breath * 0.02, -0.76, 0.06), "XYZ"),
            "mixamorigRightHand": Euler((-0.18, -0.78, 0.08), "XYZ"),
        }
        return deltas, Vector((sway * 0.006, 0.0, breath * 0.003))

    # 2. Walking (28 frames = 1.167s seamless stride cycle)
    def _walk_pose(u: float) -> tuple[dict[str, Euler], Vector]:
        p = u * 2.0 * math.pi
        # Left leg swings forward at p=pi/2 (-X pitch = forward!), back at p=3pi/2
        l_swing = math.sin(p)
        r_swing = math.sin(p + math.pi)
        bob = abs(math.sin(p)) * 0.024 - 0.010

        # Asymmetric knee bend: deeper during swing recovery, near straight at heel strike
        l_knee = max(0.04, 0.58 * max(0.0, -math.cos(p)) + 0.08)
        r_knee = max(0.04, 0.58 * max(0.0, -math.cos(p + math.pi)) + 0.08)
        l_ankle = -0.18 * math.cos(p)
        r_ankle = -0.18 * math.cos(p + math.pi)

        deltas = {
            "mixamorigHips": Euler((0.03, l_swing * 0.035, -l_swing * 0.075), "XYZ"),
            "mixamorigSpine": Euler((0.02, -l_swing * 0.020, l_swing * 0.045), "XYZ"),
            "mixamorigSpine1": Euler((0.02, -l_swing * 0.020, l_swing * 0.065), "XYZ"),
            "mixamorigNeck": Euler((-0.02, 0.0, -l_swing * 0.025), "XYZ"),
            "mixamorigHead": Euler((-0.02, 0.0, -l_swing * 0.020), "XYZ"),
            "mixamorigLeftUpLeg": Euler((-l_swing * 0.44, 0.0, 0.0), "XYZ"),
            "mixamorigLeftLeg": Euler((l_knee - l_swing * 0.25, 0.0, 0.0), "XYZ"),
            "mixamorigLeftFoot": Euler((l_ankle, 0.0, 0.0), "XYZ"),
            "mixamorigRightUpLeg": Euler((-r_swing * 0.44, 0.0, 0.0), "XYZ"),
            "mixamorigRightLeg": Euler((r_knee - r_swing * 0.25, 0.0, 0.0), "XYZ"),
            "mixamorigRightFoot": Euler((r_ankle, 0.0, 0.0), "XYZ"),
            # Opposite arm swing (Right forward when Left leg forward)
            "mixamorigLeftShoulder": Euler((0.0, 0.04, l_swing * 0.05), "XYZ"),
            "mixamorigLeftArm": Euler((-r_swing * 0.36, 0.68, 0.02), "XYZ"),
            "mixamorigLeftForeArm": Euler((-r_swing * 0.48 - 0.26, 0.72, 0.02), "XYZ"),
            "mixamorigLeftHand": Euler((-r_swing * 0.48 - 0.22, 0.72, 0.0), "XYZ"),
            "mixamorigRightShoulder": Euler((0.0, -0.04, -l_swing * 0.05), "XYZ"),
            "mixamorigRightArm": Euler((-l_swing * 0.36, -0.68, -0.02), "XYZ"),
            "mixamorigRightForeArm": Euler((-l_swing * 0.48 - 0.26, -0.72, -0.02), "XYZ"),
            "mixamorigRightHand": Euler((-l_swing * 0.48 - 0.22, -0.72, 0.0), "XYZ"),
        }
        return deltas, Vector((0.0, 0.0, bob))

    _stash_action("Idle", 96, _idle_pose)
    _stash_action("Walking", 28, _walk_pose)
    names = ["Idle", "Walking"]

    if include_sway:
        def _sway_pose(u: float) -> tuple[dict[str, Euler], Vector]:
            p = u * 2.0 * math.pi
            nod = math.sin(p * 2.0)
            groov = math.sin(p)
            deltas = {
                "mixamorigHips": Euler((0.0, groov * 0.04, groov * 0.05), "XYZ"),
                "mixamorigSpine": Euler((0.03 + nod * 0.04, groov * 0.04, -groov * 0.03), "XYZ"),
                "mixamorigSpine1": Euler((nod * 0.05, groov * 0.03, groov * 0.04), "XYZ"),
                "mixamorigHead": Euler((nod * 0.09, groov * 0.03, -groov * 0.03), "XYZ"),
                "mixamorigLeftArm": Euler((-0.15 + nod * 0.08, 0.65, 0.02), "XYZ"),
                "mixamorigLeftForeArm": Euler((-0.42 + nod * 0.12, 0.68, 0.04), "XYZ"),
                "mixamorigLeftHand": Euler((-0.38 + nod * 0.12, 0.68, 0.04), "XYZ"),
                "mixamorigRightArm": Euler((-0.15 + nod * 0.08, -0.65, -0.02), "XYZ"),
                "mixamorigRightForeArm": Euler((-0.42 + nod * 0.12, -0.68, -0.04), "XYZ"),
                "mixamorigRightHand": Euler((-0.38 + nod * 0.12, -0.68, -0.04), "XYZ"),
            }
            return deltas, Vector((groov * 0.015, 0.0, abs(nod) * 0.012))

        _stash_action("Sway", 60, _sway_pose)
        names.append("Sway")

    # Keep Idle active at frame 1 so turnaround renders in relaxed Idle while NLA holds all clips
    bpy.context.scene.frame_set(1)
    idle_act = bpy.data.actions.get("Idle")
    arm_obj.animation_data.action = idle_act
    bpy.context.view_layer.update()

    return names


# ---------------------------------------------------------------------------
# Public Entry Point
# ---------------------------------------------------------------------------


def build_human_character(cfg: dict) -> dict:
    """Build a complete sculpted, clothed, hair-locked, rigged, and animated human character.

    Args:
        cfg: Character configuration dictionary. Keys include ``name``, ``target_height``,
            ``body_type``, ``skin_color``, ``eye_color``, ``hair_color``, ``hair_accent``,
            ``hair_style``, ``pants_style``, ``pants_color``, ``tights_color``,
            ``shirt_style``, ``shirt_color``, ``shirt_accent``, ``jacket_style``,
            ``jacket_color``, ``jacket_accent``, ``boot_style``, ``boot_color``,
            ``sole_color``, ``include_sway``, ``export_path``, ``render_sheet_path``.

    Returns:
        Dictionary with ``armature``, ``meshes``, ``materials``, ``actions``,
        ``height``, and optional ``export_stats`` / ``render_sheet_path``.
    """
    c = _normalize_cfg(cfg)
    clear_scene()

    prof = _body_profile(c["body_type"])
    mats = _build_character_materials(c)

    body_obj, landmarks = _build_body_mesh(c, prof, mats["skin"])
    eyes_obj = _build_eyes_mesh(c, landmarks, mats["eye"], mats["lash"])
    pants_obj = _build_pants_or_skirt(c, prof, mats)
    shirt_obj = _build_shirt(c, prof, landmarks, mats)
    jacket_obj, acc_obj = _build_jacket(c, prof, landmarks, mats)
    boots_obj = _build_boots(c, prof, mats)
    hair_obj = _build_hair_mesh(c, landmarks, mats)

    arm_obj = _build_armature(c, prof, landmarks)

    meshes = [m for m in (body_obj, eyes_obj, pants_obj, shirt_obj, jacket_obj, acc_obj, boots_obj, hair_obj) if m is not None]

    _skin_mesh_to_armature(body_obj, arm_obj, prof, lock_to_head=False)
    _skin_mesh_to_armature(eyes_obj, arm_obj, prof, lock_to_head=True)
    _skin_mesh_to_armature(pants_obj, arm_obj, prof, lock_to_head=False)
    _skin_mesh_to_armature(shirt_obj, arm_obj, prof, lock_to_head=False)
    if jacket_obj is not None:
        _skin_mesh_to_armature(jacket_obj, arm_obj, prof, lock_to_head=False)
    if acc_obj is not None:
        _skin_mesh_to_armature(acc_obj, arm_obj, prof, lock_to_head=False)
    _skin_mesh_to_armature(boots_obj, arm_obj, prof, lock_to_head=False)
    _skin_mesh_to_armature(hair_obj, arm_obj, prof, lock_to_head=False)

    # Scale armature root uniformly to exact target_height and bake transform on Armature?
    # Keep uniform scale on Armature or apply scale cleanly so Mixamo animations match meters!
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z, max_z = math.inf, -math.inf
    for m in meshes:
        ev = m.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)

    cur_h = max(0.1, max_z - min_z)
    scale_f = float(c["target_height"]) / cur_h
    arm_obj.scale = (scale_f, scale_f, scale_f)
    bpy.context.view_layer.update()

    # Bake Idle / Walking / optional Sway actions onto NLA tracks
    action_names = _bake_animations(arm_obj, include_sway=bool(c["include_sway"]))

    # Ground hierarchy strictly to world Z = 0.0
    ground_hierarchy_to_z0([arm_obj])

    # Recompute exact final height & head close-up center
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    f_min_z, f_max_z = math.inf, -math.inf
    for m in meshes:
        ev = m.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wz = (mw @ Vector(corner)).z
            f_min_z = min(f_min_z, wz)
            f_max_z = max(f_max_z, wz)

    result: dict[str, Any] = {
        "armature": arm_obj,
        "meshes": meshes,
        "materials": mats,
        "actions": action_names,
        "height": f_max_z - f_min_z,
    }

    if c.get("export_path"):
        result["export_stats"] = export_clean_glb(c["export_path"], export_animations=True)

    if c.get("render_sheet_path"):
        head_z = (landmarks["head_center"].z * scale_f) + arm_obj.location.z
        result["render_sheet_path"] = render_turnaround_sheet(
            c["render_sheet_path"],
            target_objs=[arm_obj],
            close_up_center=(0.0, -0.02, head_z),
            close_up_dist=0.52,
        )

    return result
