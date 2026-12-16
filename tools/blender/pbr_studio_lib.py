"""Studio-grade Blender 5.2.1 LTS PBR material, vectorized texture, geometry,
turnaround rendering, and glTF/GLB export library for B-Side of Nowhere.

Designed for headless execution via:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python <script.py>
"""

from __future__ import annotations

import math
import os
import struct
import tempfile
import zlib
from typing import Iterable, Optional, Sequence

import bpy
import numpy as np
from mathutils import Vector

# ---------------------------------------------------------------------------
# Scene & Shader Node Helpers
# ---------------------------------------------------------------------------


def clear_scene() -> None:
    """Clear all objects, meshes, materials, images, cameras, lights, actions, and armatures."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    collections_to_clear = (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.actions,
        bpy.data.armatures,
        bpy.data.curves,
        bpy.data.node_groups,
    )
    for data_block in collections_to_clear:
        for item in list(data_block):
            data_block.remove(item, do_unlink=True)


def get_bsdf(mat: bpy.types.Material) -> bpy.types.ShaderNodeBsdfPrincipled:
    """Look up the Principled BSDF node by type (never by localized name)."""
    if mat.node_tree is None:
        mat.use_nodes = True
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def set_bsdf_input(bsdf: bpy.types.Node, name: str, value) -> None:
    """Set a Principled BSDF input socket safely, promoting 3-tuple colors to RGBA."""
    if name not in bsdf.inputs:
        raise KeyError(f"Principled BSDF input '{name}' not found.")
    sock = bsdf.inputs[name]
    if sock.type == "RGBA" and isinstance(value, (tuple, list)) and len(value) == 3:
        value = (float(value[0]), float(value[1]), float(value[2]), 1.0)
    sock.default_value = value


def make_image(
    name: str,
    rgba_u8: np.ndarray,
    colorspace: str = "sRGB",
) -> bpy.types.Image:
    """Create and pack a Blender image from an HxWx4 uint8 NumPy array."""
    arr = np.asarray(rgba_u8)
    if arr.ndim != 3 or arr.shape[2] not in (3, 4):
        raise ValueError(f"Expected HxWx4 (or HxWx3) uint8 array, got {arr.shape}")
    if arr.shape[2] == 3:
        alpha = np.full((arr.shape[0], arr.shape[1], 1), 255, dtype=np.uint8)
        arr = np.concatenate([arr, alpha], axis=2)
    if arr.dtype != np.uint8:
        arr = np.clip(arr, 0, 255).astype(np.uint8)

    h, w, _ = arr.shape
    existing = bpy.data.images.get(name)
    if existing is not None:
        bpy.data.images.remove(existing, do_unlink=True)

    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace

    # Blender pixel buffer is bottom-to-top float32 [0..1]
    flipped = np.flipud(arr).astype(np.float32) / 255.0
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


def make_pbr_material(
    name: str,
    base_color=(0.5, 0.5, 0.5, 1.0),
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.1,
    subsurface: float = 0.0,
    alpha: float = 1.0,
    emission_color=None,
    emission_strength: float = 0.0,
    color_img: Optional[bpy.types.Image] = None,
    rough_img: Optional[bpy.types.Image] = None,
    bump_img: Optional[bpy.types.Image] = None,
    bump_strength: float = 0.18,
    transmission: float = 0.0,
    ior: float = 1.45,
    uv_scale: tuple[float, float] = (1.0, 1.0),
) -> bpy.types.Material:
    """Create a Principled BSDF material with optional UV-scaled image maps."""
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)

    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = get_bsdf(mat)

    safe_roughness = max(0.08, float(roughness))
    safe_coat_roughness = max(0.08, float(coat_roughness))
    set_bsdf_input(bsdf, "Base Color", base_color)
    set_bsdf_input(bsdf, "Metallic", float(metallic))
    set_bsdf_input(bsdf, "Roughness", safe_roughness)
    set_bsdf_input(bsdf, "Coat Weight", float(coat_weight))
    set_bsdf_input(bsdf, "Coat Roughness", safe_coat_roughness)
    set_bsdf_input(bsdf, "Subsurface Weight", float(subsurface))
    if subsurface > 0.0 and "Subsurface Scale" in bsdf.inputs:
        set_bsdf_input(bsdf, "Subsurface Scale", 0.015)
    set_bsdf_input(bsdf, "Alpha", float(alpha))
    set_bsdf_input(bsdf, "Transmission Weight", float(transmission))
    set_bsdf_input(bsdf, "IOR", float(ior))

    if emission_color is not None or emission_strength > 0.0:
        ec = emission_color if emission_color is not None else base_color
        set_bsdf_input(bsdf, "Emission Color", ec)
        set_bsdf_input(bsdf, "Emission Strength", float(emission_strength))

    if any(img is not None for img in (color_img, rough_img, bump_img)):
        tex_coord = nodes.new("ShaderNodeTexCoord")
        tex_coord.location = (-850, 0)
        mapping = nodes.new("ShaderNodeMapping")
        mapping.location = (-650, 0)
        mapping.inputs["Scale"].default_value = (float(uv_scale[0]), float(uv_scale[1]), 1.0)
        links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

        if color_img is not None:
            color_img.colorspace_settings.name = "sRGB"
            tex_c = nodes.new("ShaderNodeTexImage")
            tex_c.location = (-380, 260)
            tex_c.image = color_img
            links.new(mapping.outputs["Vector"], tex_c.inputs["Vector"])
            links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

        if rough_img is not None:
            rough_img.colorspace_settings.name = "Non-Color"
            tex_r = nodes.new("ShaderNodeTexImage")
            tex_r.location = (-380, 0)
            tex_r.image = rough_img
            links.new(mapping.outputs["Vector"], tex_r.inputs["Vector"])
            links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

        if bump_img is not None:
            bump_img.colorspace_settings.name = "Non-Color"
            tex_b = nodes.new("ShaderNodeTexImage")
            tex_b.location = (-460, -260)
            tex_b.image = bump_img
            bump = nodes.new("ShaderNodeBump")
            bump.location = (-180, -240)
            bump.inputs["Strength"].default_value = float(bump_strength)
            bump.inputs["Distance"].default_value = 0.01
            links.new(mapping.outputs["Vector"], tex_b.inputs["Vector"])
            links.new(tex_b.outputs["Color"], bump.inputs["Height"])
            links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    mat.use_backface_culling = False
    if alpha < 0.999:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

    return mat


# ---------------------------------------------------------------------------
# Vectorized NumPy Noise & Procedural Texture Building Blocks
# ---------------------------------------------------------------------------

_TEX_SIZE = 512


def _uv_grid(size: int = _TEX_SIZE) -> tuple[np.ndarray, np.ndarray]:
    """Return (u, v) grids where u goes 0->1 left-to-right and v goes 1->0 top-to-bottom.

    Matches Blender UV orientation after `make_image`'s `np.flipud`.
    """
    u = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)[None, :]
    v = np.linspace(1.0, 0.0, size, endpoint=False, dtype=np.float32)[:, None]
    u = np.broadcast_to(u, (size, size)).copy()
    v = np.broadcast_to(v, (size, size)).copy()
    return u, v


def _periodic_value_noise(
    u: np.ndarray,
    v: np.ndarray,
    freq: int,
    rng: np.random.Generator,
) -> np.ndarray:
    """Fast vectorized tileable 2D value noise in [0, 1]."""
    freq = max(2, int(freq))
    grid = rng.random((freq, freq), dtype=np.float32)

    x = (u * freq) % freq
    y = (v * freq) % freq
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    x1 = (x0 + 1) % freq
    y1 = (y0 + 1) % freq

    fx = x - x0
    fy = y - y0
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)

    c00 = grid[y0, x0]
    c10 = grid[y0, x1]
    c01 = grid[y1, x0]
    c11 = grid[y1, x1]

    nx0 = c00 + sx * (c10 - c00)
    nx1 = c01 + sx * (c11 - c01)
    return nx0 + sy * (nx1 - nx0)


def _fbm(
    u: np.ndarray,
    v: np.ndarray,
    base_freq: int = 8,
    octaves: int = 4,
    seed: int = 0,
    persistence: float = 0.5,
) -> np.ndarray:
    """Tileable multi-octave fractal noise normalized to [0, 1]."""
    rng = np.random.default_rng(seed)
    total = np.zeros_like(u, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    freq = int(base_freq)
    for _ in range(octaves):
        total += amp * _periodic_value_noise(u, v, freq, rng)
        norm += amp
        amp *= persistence
        freq *= 2
    return total / max(norm, 1e-6)


def _smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _to_rgba_u8(rgb: np.ndarray, alpha: Optional[np.ndarray] = None) -> np.ndarray:
    """Convert float32 HxWx3 RGB in [0, 1] (+ optional alpha) to HxWx4 uint8."""
    rgb_c = np.clip(rgb, 0.0, 1.0)
    if alpha is None:
        a = np.full(rgb_c.shape[:2] + (1,), 255.0, dtype=np.float32)
    else:
        a = np.clip(alpha, 0.0, 1.0)[..., None] * 255.0
    rgba = np.concatenate([rgb_c * 255.0, a], axis=-1)
    return np.clip(np.rint(rgba), 0, 255).astype(np.uint8)


def _gray_to_rgba_u8(gray: np.ndarray) -> np.ndarray:
    """Convert HxW float32 [0, 1] grayscale map to HxWx4 uint8."""
    g = np.clip(np.rint(np.clip(gray, 0.0, 1.0) * 255.0), 0, 255).astype(np.uint8)
    a = np.full_like(g, 255, dtype=np.uint8)
    return np.stack([g, g, g, a], axis=-1)


def _mix_rgb(a_rgb: np.ndarray, b_rgb: np.ndarray, factor: np.ndarray) -> np.ndarray:
    f = np.clip(factor, 0.0, 1.0)[..., None]
    return a_rgb * (1.0 - f) + b_rgb * f


# ---------------------------------------------------------------------------
# 5x7 Bitmap Font Matrix for Crisp License Plate Rendering
# ---------------------------------------------------------------------------

_FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
    "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def _bitmap_string_mask(
    u: np.ndarray,
    v: np.ndarray,
    text: str,
    u_bounds: tuple[float, float],
    v_bounds: tuple[float, float],
    spacing: int = 1,
) -> np.ndarray:
    """Rasterize an ASCII string via 5x7 font matrix into a float32 mask on (u, v)."""
    clean = (text or " ").upper()
    glyphs = []
    spacer = np.zeros((7, spacing), dtype=np.float32)
    for idx, ch in enumerate(clean):
        rows = _FONT_5X7.get(ch, _FONT_5X7[" "])
        g = np.array([[1.0 if c == "1" else 0.0 for c in row] for row in rows], dtype=np.float32)
        glyphs.append(g)
        if idx < len(clean) - 1:
            glyphs.append(spacer)
    bitmap = np.hstack(glyphs)
    bh, bw = bitmap.shape

    u0, u1 = u_bounds
    v0, v1 = v_bounds
    in_box = (u >= u0) & (u < u1) & (v > v0) & (v <= v1)

    gx = np.clip(np.floor((u - u0) / max(u1 - u0, 1e-6) * bw).astype(np.int32), 0, bw - 1)
    # Row 0 of bitmap is top (v1), row bh-1 is bottom (v0)
    gy = np.clip(np.floor((v1 - v) / max(v1 - v0, 1e-6) * bh).astype(np.int32), 0, bh - 1)
    return np.where(in_box, bitmap[gy, gx], 0.0).astype(np.float32)


# ---------------------------------------------------------------------------
# High-Res (512x512) Vectorized NumPy Texture Generators
# ---------------------------------------------------------------------------


def tex_car_paint_flake(
    name: str,
    base_rgb: tuple[float, float, float],
    flake_strength: float = 0.08,
    seed: int = 1,
) -> bpy.types.Image:
    """Metallic automotive paint with fine micro-flake sparkle and subtle depth mottling."""
    u, v = _uv_grid(_TEX_SIZE)
    rng = np.random.default_rng(seed)
    base = np.array(base_rgb, dtype=np.float32)

    depth_fbm = _fbm(u, v, base_freq=4, octaves=3, seed=seed)
    flakes_raw = rng.random((_TEX_SIZE, _TEX_SIZE), dtype=np.float32)
    bright_flake = _smoothstep(0.84, 0.995, flakes_raw)
    dark_flake = _smoothstep(0.14, 0.0, flakes_raw)
    cool_tint = rng.random((_TEX_SIZE, _TEX_SIZE), dtype=np.float32) - 0.5

    rgb = np.broadcast_to(base[None, None, :], (_TEX_SIZE, _TEX_SIZE, 3)).copy()
    rgb *= 0.94 + 0.10 * depth_fbm[..., None]
    rgb += flake_strength * (bright_flake[..., None] * 1.15 - dark_flake[..., None] * 0.45)
    rgb[..., 0] -= flake_strength * 0.12 * cool_tint * bright_flake
    rgb[..., 2] += flake_strength * 0.18 * cool_tint * bright_flake

    return make_image(name, _to_rgba_u8(rgb), colorspace="sRGB")


def tex_coastal_patina(
    name: str,
    base_rgb: tuple[float, float, float],
    rust_rgb: tuple[float, float, float] = (0.34, 0.14, 0.08),
    rust_amount: float = 0.18,
    seed: int = 2,
) -> bpy.types.Image:
    """Sun-faded coastal paint with salt-air oxidation, rust blooms, and rain streaks."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)
    rust = np.array(rust_rgb, dtype=np.float32)

    macro = _fbm(u, v, base_freq=5, octaves=5, seed=seed)
    micro = _fbm(u, v, base_freq=28, octaves=3, seed=seed + 11)
    streaks = _fbm(u * 3.0, v * 0.45, base_freq=10, octaves=4, seed=seed + 23)

    fade = _smoothstep(0.35, 0.85, macro)
    faded_paint = base * (0.90 + 0.14 * micro[..., None]) + fade[..., None] * np.array([0.07, 0.06, 0.05], dtype=np.float32)

    thresh = max(0.05, 1.0 - np.clip(rust_amount * 2.1, 0.05, 0.85))
    rust_field = 0.65 * macro + 0.25 * streaks + 0.10 * micro
    rust_mask = _smoothstep(thresh - 0.08, thresh + 0.10, rust_field)
    edge_ring = _smoothstep(thresh - 0.11, thresh - 0.02, rust_field) * (1.0 - rust_mask)

    rust_var = rust * (0.72 + 0.56 * micro[..., None])
    rgb = _mix_rgb(faded_paint, rust_var, rust_mask)
    rgb = _mix_rgb(rgb, rust * 0.45, edge_ring * 0.65)
    # Subtle salt-spray chalkiness
    salt = _smoothstep(0.72, 0.94, streaks * 0.7 + micro * 0.3) * 0.12
    rgb = _mix_rgb(rgb, np.array([0.78, 0.80, 0.82], dtype=np.float32), salt)

    return make_image(name, _to_rgba_u8(rgb), colorspace="sRGB")


def tex_license_plate(
    name: str,
    text: str,
    bg_rgb: tuple[float, float, float] = (0.88, 0.86, 0.78),
    fg_rgb: tuple[float, float, float] = (0.10, 0.14, 0.24),
    header: str = "OREGON",
) -> bpy.types.Image:
    """Crisp stamped aluminum license plate with 5x7 bitmap typography and coastal wear."""
    u, v = _uv_grid(_TEX_SIZE)
    bg = np.array(bg_rgb, dtype=np.float32)
    fg = np.array(fg_rgb, dtype=np.float32)

    # Subtle coastal gradient (sky tint top, warm pine/sand horizon strip)
    grad = _smoothstep(0.2, 0.95, v)
    plate_bg = bg * (0.94 + 0.08 * grad[..., None])
    horizon_band = np.exp(-((v - 0.24) / 0.09) ** 2)
    plate_bg = _mix_rgb(plate_bg, bg * np.array([0.76, 0.84, 0.78], dtype=np.float32), horizon_band * 0.35)

    # Brushed metal + grime
    grime = _fbm(u, v, base_freq=8, octaves=4, seed=71)
    plate_bg *= 0.94 + 0.08 * grime[..., None]

    # Embossed outer border
    border_outer = (u > 0.025) & (u < 0.975) & (v > 0.04) & (v < 0.96)
    border_inner = (u > 0.048) & (u < 0.952) & (v > 0.08) & (v < 0.92)
    border_mask = (border_outer & ~border_inner).astype(np.float32)

    # Header & main code masks
    hdr_len = max(len(header), 1)
    hdr_half_w = min(0.32, 0.032 * hdr_len)
    hdr_mask = _bitmap_string_mask(u, v, header, (0.5 - hdr_half_w, 0.5 + hdr_half_w), (0.74, 0.87), spacing=1)

    txt_len = max(len(text), 1)
    txt_half_w = min(0.41, 0.062 * txt_len)
    txt_mask = _bitmap_string_mask(u, v, text, (0.5 - txt_half_w, 0.5 + txt_half_w), (0.20, 0.64), spacing=1)

    # Subtle emboss drop-shadow offset down-right by 2 px
    txt_shadow = np.roll(txt_mask, shift=(3, 3), axis=(0, 1)) * (1.0 - txt_mask)
    paint_mask = np.clip(txt_mask + hdr_mask + border_mask, 0.0, 1.0)

    rgb = _mix_rgb(plate_bg, bg * 0.52, txt_shadow * 0.55)
    rgb = _mix_rgb(rgb, fg, paint_mask)

    # Two mounting bolt holes at top corners
    for bx, by in ((0.16, 0.88), (0.84, 0.88)):
        d = np.sqrt(((u - bx) * 1.0) ** 2 + ((v - by) * 0.55) ** 2)
        hole = 1.0 - _smoothstep(0.014, 0.020, d)
        rim = _smoothstep(0.014, 0.020, d) * (1.0 - _smoothstep(0.022, 0.030, d))
        rgb = _mix_rgb(rgb, np.array([0.08, 0.09, 0.10], dtype=np.float32), hole)
        rgb = _mix_rgb(rgb, np.array([0.55, 0.56, 0.58], dtype=np.float32), rim * 0.7)

    return make_image(name, _to_rgba_u8(rgb), colorspace="sRGB")


def tex_human_face_and_skin(
    name: str,
    skin_rgb: tuple[float, float, float],
    lip_rgb: tuple[float, float, float],
    eyebrow_rgb: tuple[float, float, float],
    iris_rgb: tuple[float, float, float],
    freckle_strength: float = 0.1,
    stubble: float = 0.0,
    eyeliner: float = 0.25,
    seed: int = 10,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Generate painterly/photoreal front-head skin color and roughness maps.

    Seamless border zone (u < 0.18 or u > 0.82 or v < 0.12 or v > 0.88) matches
    `skin_rgb` cleanly for neck/ears/body continuity.
    """
    u, v = _uv_grid(_TEX_SIZE)
    skin = np.array(skin_rgb, dtype=np.float32)
    lip = np.array(lip_rgb, dtype=np.float32)
    brow = np.array(eyebrow_rgb, dtype=np.float32)
    iris = np.array(iris_rgb, dtype=np.float32)

    # Seamless face envelope: 1.0 in central face, smoothly 0.0 by u<0.18 / u>0.82 / v<0.12 / v>0.88
    env_u = _smoothstep(0.18, 0.26, u) * (1.0 - _smoothstep(0.74, 0.82, u))
    env_v = _smoothstep(0.12, 0.20, v) * (1.0 - _smoothstep(0.80, 0.88, v))
    face_env = env_u * env_v

    # Micro skin pores & organic warmth
    pores = _fbm(u, v, base_freq=36, octaves=3, seed=seed)
    mottle = _fbm(u, v, base_freq=8, octaves=3, seed=seed + 5)

    rgb = np.broadcast_to(skin[None, None, :], (_TEX_SIZE, _TEX_SIZE, 3)).copy()
    rough = np.full((_TEX_SIZE, _TEX_SIZE), 0.58, dtype=np.float32)

    # Apply subtle micro-variation attenuated smoothly to 0 at UV edges so seams stay invisible
    skin_var = (0.96 + 0.06 * mottle + 0.03 * (pores - 0.5))
    rgb *= 1.0 + face_env[..., None] * (skin_var[..., None] - 1.0)
    rough += face_env * (0.05 * (pores - 0.5))

    # Cheek warmth blush & forehead/nose specular lift
    cheek_l = np.exp(-(((u - 0.345) / 0.075) ** 2 + ((v - 0.455) / 0.055) ** 2))
    cheek_r = np.exp(-(((u - 0.655) / 0.075) ** 2 + ((v - 0.455) / 0.055) ** 2))
    cheek = (cheek_l + cheek_r) * face_env
    blush_col = np.clip(skin * np.array([1.08, 0.80, 0.78], dtype=np.float32) + np.array([0.08, 0.0, 0.0]), 0.0, 1.0)
    rgb = _mix_rgb(rgb, blush_col, cheek * 0.28)
    rough = np.minimum(rough, 0.58 - 0.12 * cheek)

    # Subtle under-eye & temple soft ambient shading
    temple_shadow = (
        np.exp(-(((u - 0.27) / 0.05) ** 2 + ((v - 0.58) / 0.09) ** 2))
        + np.exp(-(((u - 0.73) / 0.05) ** 2 + ((v - 0.58) / 0.09) ** 2))
    ) * face_env
    rgb = _mix_rgb(rgb, skin * 0.84, temple_shadow * 0.22)

    # Nose bridge highlight & subtle side-bridge / nostril shadow (u=0.5, v=0.45..0.55)
    nose_hi = np.exp(-(((u - 0.5) / 0.017) ** 2 + ((v - 0.50) / 0.065) ** 2)) * face_env
    nose_tip = np.exp(-(((u - 0.5) / 0.024) ** 2 + ((v - 0.445) / 0.022) ** 2)) * face_env
    nose_side = (
        np.exp(-(((u - 0.470) / 0.014) ** 2 + ((v - 0.485) / 0.055) ** 2))
        + np.exp(-(((u - 0.530) / 0.014) ** 2 + ((v - 0.485) / 0.055) ** 2))
    ) * face_env
    nostrils = (
        np.exp(-(((u - 0.478) / 0.009) ** 2 + ((v - 0.432) / 0.008) ** 2))
        + np.exp(-(((u - 0.522) / 0.009) ** 2 + ((v - 0.432) / 0.008) ** 2))
    ) * face_env
    rgb = _mix_rgb(rgb, np.clip(skin * 1.12 + 0.04, 0.0, 1.0), np.clip(nose_hi * 0.32 + nose_tip * 0.28, 0.0, 0.45))
    rgb = _mix_rgb(rgb, skin * 0.78, nose_side * 0.28)
    rgb = _mix_rgb(rgb, skin * 0.46, nostrils * 0.55)
    rough -= 0.16 * np.clip(nose_hi + nose_tip, 0.0, 1.0)

    # Optional faint freckles across nose bridge & upper cheeks
    if freckle_strength > 0.0:
        rng = np.random.default_rng(seed + 99)
        f_noise = _periodic_value_noise(u, v, 96, rng) * 0.6 + _periodic_value_noise(u, v, 144, rng) * 0.4
        f_dots = _smoothstep(0.76, 0.90, f_noise)
        f_zone = (
            np.exp(-(((u - 0.5) / 0.16) ** 2 + ((v - 0.485) / 0.045) ** 2))
            * face_env
        )
        freckle_col = skin * np.array([0.62, 0.46, 0.36], dtype=np.float32)
        rgb = _mix_rgb(rgb, freckle_col, f_dots * f_zone * np.clip(freckle_strength, 0.0, 1.0) * 0.85)

    # Optional jaw / upper-lip stubble
    if stubble > 0.0:
        rng_s = np.random.default_rng(seed + 131)
        stipple = _periodic_value_noise(u, v, 160, rng_s)
        jaw_zone = (
            _smoothstep(0.16, 0.23, v)
            * (1.0 - _smoothstep(0.36, 0.43, v))
            * _smoothstep(0.28, 0.36, u)
            * (1.0 - _smoothstep(0.64, 0.72, u))
            * face_env
        )
        # Keep around lips cleaner except mustache/chin
        lip_clear = np.exp(-(((u - 0.5) / 0.055) ** 2 + ((v - 0.34) / 0.022) ** 2))
        jaw_zone = jaw_zone * (1.0 - 0.85 * lip_clear)
        stubble_col = skin * 0.54 + brow * 0.18
        stubble_mask = jaw_zone * (0.45 + 0.55 * _smoothstep(0.45, 0.82, stipple))
        rgb = _mix_rgb(rgb, stubble_col, stubble_mask * np.clip(stubble, 0.0, 1.0) * 0.52)
        rough += stubble_mask * np.clip(stubble, 0.0, 1.0) * 0.14

    # Eyes centered at (0.39, 0.56) and (0.61, 0.56)
    for ex in (0.39, 0.61):
        ey = 0.56
        dx = u - ex
        # Mirror inner/outer tilt slightly toward nose bridge
        sign = 1.0 if ex < 0.5 else -1.0
        half_w = 0.044
        nx = np.clip(dx / half_w, -1.5, 1.5)
        upper_y = ey + 0.0175 * np.maximum(0.0, 1.0 - nx * nx) - 0.002 * sign * nx
        lower_y = ey - 0.0135 * np.maximum(0.0, 1.0 - nx * nx) - 0.001 * sign * nx

        in_x = np.abs(nx) <= 1.0
        eye_open = _smoothstep(-0.0025, 0.0025, v - lower_y) * _smoothstep(-0.0025, 0.0025, upper_y - v) * in_x.astype(np.float32)

        # Warm upper eyelid crease & socket shadow
        crease_y = upper_y + 0.013
        crease = np.exp(-((v - crease_y) / 0.0038) ** 2) * _smoothstep(1.15, 0.75, np.abs(nx))
        lid_shade = _smoothstep(-0.004, 0.018, upper_y - v + 0.015) * _smoothstep(1.2, 0.6, np.abs(nx)) * (1.0 - eye_open)
        rgb = _mix_rgb(rgb, skin * 0.74, lid_shade * 0.25)
        rgb = _mix_rgb(rgb, skin * 0.58, crease * 0.42)

        # Sclera with ambient top-lid shadow & soft medial pink corner
        sclera = np.array([0.93, 0.91, 0.89], dtype=np.float32)
        top_ao = 1.0 - 0.28 * np.exp(-np.maximum(0.0, upper_y - v) / 0.006)
        inner_corner = np.exp(-(((dx - sign * 0.038) / 0.010) ** 2 + ((v - ey) / 0.007) ** 2))
        eye_col = sclera[None, None, :] * top_ao[..., None]
        eye_col = _mix_rgb(eye_col, np.array([0.78, 0.50, 0.48], dtype=np.float32), inner_corner * 0.55)

        # Iris + limbal ring + radial fibers + pupil + specular catchlight
        r = np.sqrt(dx * dx + (v - (ey + 0.001)) ** 2)
        theta = np.arctan2(v - (ey + 0.001), dx)
        fibers = 0.85 + 0.30 * np.sin(theta * 28.0 + 0.6 * np.sin(theta * 7.0)) * 0.5
        iris_r = 0.0175
        pupil_r = 0.0078

        iris_mask = 1.0 - _smoothstep(iris_r - 0.0015, iris_r + 0.0010, r)
        limbal = _smoothstep(iris_r - 0.0042, iris_r - 0.0018, r) * iris_mask
        pupil_mask = 1.0 - _smoothstep(pupil_r - 0.0010, pupil_r + 0.0008, r)

        iris_shaded = iris[None, None, :] * fibers[..., None] * (0.78 + 0.35 * _smoothstep(pupil_r, iris_r * 0.75, r)[..., None])
        iris_shaded = _mix_rgb(iris_shaded, iris * 0.28, limbal * 0.82)
        eye_col = _mix_rgb(eye_col, iris_shaded, iris_mask)
        eye_col = _mix_rgb(eye_col, np.array([0.03, 0.03, 0.04], dtype=np.float32), pupil_mask)

        # Crisp specular glint (upper-right of iris)
        glint = np.exp(-(((dx - 0.0045) / 0.0024) ** 2 + ((v - (ey + 0.0055)) / 0.0024) ** 2))
        eye_col = _mix_rgb(eye_col, np.array([1.0, 0.99, 0.97], dtype=np.float32), np.clip(glint * 1.1, 0.0, 1.0))

        rgb = _mix_rgb(rgb, eye_col, eye_open)
        rough = rough * (1.0 - eye_open) + 0.08 * eye_open

        # Upper lash line / eyeliner & subtle lower lash line
        lash_w = 0.0022 + 0.0032 * np.clip(eyeliner, 0.0, 1.0)
        upper_lash = np.exp(-((v - (upper_y + 0.0006)) / lash_w) ** 2) * _smoothstep(1.08, 0.85, np.abs(nx))
        lower_lash = np.exp(-((v - (lower_y - 0.0006)) / (lash_w * 0.65)) ** 2) * _smoothstep(1.02, 0.78, np.abs(nx))
        lash_col = brow * 0.22 + np.array([0.04, 0.03, 0.03], dtype=np.float32)
        rgb = _mix_rgb(rgb, lash_col, np.clip(upper_lash * 0.92 + lower_lash * 0.38, 0.0, 0.95))

    # Natural tapered eyebrows at v ~ 0.625
    strand_noise = _fbm(u * 3.2, v * 0.8, base_freq=80, octaves=2, seed=seed + 17)
    for bx in (0.39, 0.61):
        sign = 1.0 if bx < 0.5 else -1.0  # +1 left eye, -1 right eye; medial is toward 0.5
        dx = u - bx
        # t goes -1 (medial) -> +1 (lateral)
        t = -sign * (dx / 0.056)
        arch_y = 0.625 + 0.010 * (1.0 - np.clip(t, -1.0, 1.0) ** 2) - 0.004 * t
        # Thicker medially, tapering cleanly to a fine lateral tail
        half_thick = 0.0066 * np.clip(1.05 - 0.58 * np.maximum(0.0, t), 0.16, 1.12)
        in_len = _smoothstep(-1.02, -0.78, t) * (1.0 - _smoothstep(0.75, 1.02, t))
        brow_band = np.exp(-((v - arch_y) / half_thick) ** 2) * in_len
        brow_hair = brow_band * (0.58 + 0.42 * _smoothstep(0.24, 0.72, strand_noise))
        rgb = _mix_rgb(rgb, brow * (0.82 + 0.30 * strand_noise[..., None]), brow_hair * 0.92)
        rough += brow_hair * 0.14

    # Softly shaded natural upper/lower lips centered at (0.5, 0.34)
    lx = (u - 0.5) / 0.056
    in_lip_x = np.abs(lx) <= 1.08
    # Cupid's bow on upper lip, fuller rounded lower lip
    cupid = 0.0045 * np.cos(lx * math.pi * 2.0) * np.exp(-lx * lx * 3.0)
    upper_lip_top = 0.343 + 0.0145 * np.maximum(0.0, 1.0 - lx * lx) + cupid
    lip_part = 0.340 + 0.002 * np.cos(lx * math.pi)
    lower_lip_bot = 0.340 - 0.0215 * np.maximum(0.0, 1.0 - (lx * 0.95) ** 2)

    upper_mask = _smoothstep(-0.003, 0.003, v - lip_part) * _smoothstep(-0.003, 0.003, upper_lip_top - v) * in_lip_x
    lower_mask = _smoothstep(-0.003, 0.003, v - lower_lip_bot) * _smoothstep(-0.003, 0.003, lip_part - v) * in_lip_x
    lip_mask = np.clip(upper_mask + lower_mask, 0.0, 1.0) * face_env

    # Upper lip slightly darker/cooler, lower lip has soft center highlight + subtle under-lip shadow
    lip_col = np.where(upper_mask[..., None] > 0.3, lip[None, None, :] * 0.85, lip[None, None, :] * 1.04)
    lower_hl = np.exp(-((lx / 0.40) ** 2 + ((v - 0.329) / 0.0075) ** 2))
    lip_col = _mix_rgb(lip_col, np.clip(lip * 1.24 + 0.08, 0.0, 1.0), lower_hl * 0.42)
    part_line = np.exp(-((v - lip_part) / 0.0018) ** 2) * _smoothstep(1.02, 0.72, np.abs(lx)) * face_env
    under_lip_shadow = np.exp(-((lx / 0.55) ** 2 + ((v - 0.312) / 0.007) ** 2)) * (1.0 - lip_mask) * face_env
    rgb = _mix_rgb(rgb, skin * 0.82, under_lip_shadow * 0.25)
    rgb = _mix_rgb(rgb, lip_col, lip_mask * 0.86)
    rgb = _mix_rgb(rgb, lip * 0.38, part_line * 0.72)
    rough = rough * (1.0 - lip_mask * 0.7) + 0.28 * (lip_mask * 0.7)

    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.05, 0.98)), colorspace="Non-Color")
    return color_img, rough_img


def tex_leather(
    name: str,
    base_rgb: tuple[float, float, float],
    grain_scale: float = 24.0,
    worn: float = 0.25,
    seed: int = 20,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Pebbled leather grain with crease burnishing and worn scuff variation."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)

    freq = max(6, int(round(grain_scale)))
    rng = np.random.default_rng(seed)
    n1 = _periodic_value_noise(u, v, freq, rng)
    n2 = _periodic_value_noise(u + 0.31 / freq, v + 0.17 / freq, freq * 2, rng)
    # Rounded pebble domes from high-pass cellular-like ridges
    pebble = 1.0 - np.abs(n1 * 2.0 - 1.0)
    pebble = np.power(np.clip(pebble * 0.72 + n2 * 0.28, 0.0, 1.0), 0.65)

    wear_fbm = _fbm(u, v, base_freq=4, octaves=4, seed=seed + 7)
    wear_mask = _smoothstep(0.55 - worn * 0.35, 0.85, wear_fbm) * np.clip(worn, 0.0, 1.0)

    rgb = base[None, None, :] * (0.76 + 0.32 * pebble[..., None])
    worn_col = np.clip(base * 1.24 + np.array([0.05, 0.04, 0.03], dtype=np.float32), 0.0, 1.0)
    rgb = _mix_rgb(rgb, worn_col, wear_mask * 0.65)

    rough = 0.62 - 0.16 * pebble - 0.18 * wear_mask
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.18, 0.92)), colorspace="Non-Color")
    return color_img, rough_img


def tex_denim(
    name: str,
    base_rgb: tuple[float, float, float],
    wash: float = 0.22,
    seed: int = 21,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Diagonal 2x1 indigo twill denim weave with stone-wash fading."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)

    px = u * _TEX_SIZE
    py = v * _TEX_SIZE
    # 2x1 diagonal twill ridge
    twill = 0.5 + 0.5 * np.sin((px + py) * (2.0 * math.pi / 4.5))
    warp = 0.5 + 0.5 * np.sin(px * (2.0 * math.pi / 3.0))
    weft = 0.5 + 0.5 * np.sin(py * (2.0 * math.pi / 3.0))
    thread = 0.55 * twill + 0.25 * warp + 0.20 * weft

    wash_fbm = _fbm(u, v, base_freq=5, octaves=4, seed=seed)
    wash_mask = _smoothstep(0.35, 0.82, wash_fbm) * np.clip(wash, 0.0, 1.0)

    weft_col = np.clip(base * 0.45 + np.array([0.42, 0.44, 0.48], dtype=np.float32), 0.0, 1.0)
    rgb = _mix_rgb(base * 0.78, weft_col, np.power(thread, 1.6) * 0.48)
    rgb = _mix_rgb(rgb, np.clip(rgb * 1.25 + 0.12, 0.0, 1.0), wash_mask * 0.62)

    rough = 0.86 - 0.12 * thread - 0.06 * wash_mask
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.50, 0.96)), colorspace="Non-Color")
    return color_img, rough_img


def tex_flannel_plaid(
    name: str,
    base_rgb: tuple[float, float, float],
    stripe_rgb: tuple[float, float, float],
    accent_rgb: tuple[float, float, float] = (0.08, 0.08, 0.09),
    seed: int = 22,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Brushed cotton flannel plaid with intersecting twill bands."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)
    stripe = np.array(stripe_rgb, dtype=np.float32)
    accent = np.array(accent_rgb, dtype=np.float32)

    def _band_profile(coord: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        t = (coord * 4.0) % 1.0
        wide = ((t >= 0.12) & (t < 0.46)).astype(np.float32)
        thin = (((t >= 0.62) & (t < 0.69)) | ((t >= 0.75) & (t < 0.82))).astype(np.float32)
        return wide, thin

    wu, tu = _band_profile(u)
    wv, tv = _band_profile(v)

    # Woven horizontal and vertical threads
    h_col = _mix_rgb(base[None, None, :], stripe[None, None, :], wu)
    h_col = _mix_rgb(h_col, accent[None, None, :], tu)

    v_col = _mix_rgb(base[None, None, :], stripe[None, None, :], wv)
    v_col = _mix_rgb(v_col, accent[None, None, :], tv)

    twill = 0.5 + 0.35 * np.sin((u + v) * _TEX_SIZE * (2.0 * math.pi / 4.0))
    rgb = h_col * (1.0 - twill[..., None]) + v_col * twill[..., None]

    fuzz = _fbm(u, v, base_freq=32, octaves=3, seed=seed)
    rgb *= 0.88 + 0.22 * fuzz[..., None]

    rough = 0.84 + 0.10 * (1.0 - fuzz)
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.65, 0.98)), colorspace="Non-Color")
    return color_img, rough_img


def tex_knit_sweater(
    name: str,
    base_rgb: tuple[float, float, float],
    seed: int = 23,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Chunky stockinette V-stitch knit sweater fabric with yarn fuzz."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)

    cols = 28.0
    rows = 32.0
    cu = (u * cols) % 1.0
    # Chevron V-stitch offset
    v_shift = 0.35 * np.abs(cu - 0.5)
    cv = (v * rows + v_shift) % 1.0

    # Stitch ridge height (high in middle of each loop leg, recessed between wales)
    wale = np.sin(cu * math.pi)
    course = np.sin(cv * math.pi)
    stitch = np.clip(0.35 + 0.65 * np.power(np.clip(wale * course, 0.0, 1.0), 0.55), 0.0, 1.0)

    fuzz = _fbm(u, v, base_freq=24, octaves=3, seed=seed)
    rgb = base[None, None, :] * (0.64 + 0.48 * stitch[..., None]) * (0.90 + 0.18 * fuzz[..., None])

    rough = 0.92 - 0.12 * stitch
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.72, 0.98)), colorspace="Non-Color")
    return color_img, rough_img


def tex_wool_suit(
    name: str,
    base_rgb: tuple[float, float, float],
    herringbone: bool = True,
    seed: int = 24,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Tailored worsted wool suiting with optional alternating herringbone chevron."""
    u, v = _uv_grid(_TEX_SIZE)
    base = np.array(base_rgb, dtype=np.float32)

    px = u * _TEX_SIZE
    py = v * _TEX_SIZE
    if herringbone:
        stripe_idx = np.floor(u * 24.0) % 2.0
        direction = np.where(stripe_idx == 0.0, 1.0, -1.0)
        weave = 0.5 + 0.5 * np.sin((px * direction + py) * (2.0 * math.pi / 5.0))
    else:
        weave = 0.5 + 0.5 * np.sin((px + py) * (2.0 * math.pi / 4.0))

    mottle = _fbm(u, v, base_freq=18, octaves=3, seed=seed)
    rgb = base[None, None, :] * (0.86 + 0.22 * weave[..., None]) * (0.93 + 0.14 * mottle[..., None])

    rough = 0.84 - 0.10 * weave
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.65, 0.96)), colorspace="Non-Color")
    return color_img, rough_img


def tex_hair_strands(
    name: str,
    root_rgb: tuple[float, float, float],
    tip_rgb: tuple[float, float, float],
    seed: int = 25,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Anisotropic hair strands with root-to-tip tonal gradient and specular variation."""
    u, v = _uv_grid(_TEX_SIZE)
    root = np.array(root_rgb, dtype=np.float32)
    tip = np.array(tip_rgb, dtype=np.float32)

    wave = _fbm(u * 1.5, v * 0.25, base_freq=10, octaves=3, seed=seed)
    strands = _fbm(u + 0.025 * (wave - 0.5), v * 0.08, base_freq=64, octaves=3, seed=seed + 3)
    fine = _fbm(u + 0.015 * (wave - 0.5), v * 0.12, base_freq=128, octaves=2, seed=seed + 9)

    grad = _smoothstep(0.15, 0.90, 1.0 - v)  # 0 at root (v=1), 1 at tip (v=0)
    base_col = _mix_rgb(root[None, None, :], tip[None, None, :], grad)
    shade = 0.68 + 0.56 * (0.65 * strands + 0.35 * fine)
    rgb = base_col * shade[..., None]

    # Slightly glossier along mid-length specular band
    sheen_band = np.exp(-((v - 0.55) / 0.22) ** 2)
    rough = 0.48 - 0.16 * strands - 0.10 * sheen_band
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.18, 0.68)), colorspace="Non-Color")
    return color_img, rough_img


def tex_wood_lacquer(
    name: str,
    center_rgb: tuple[float, float, float],
    edge_rgb: tuple[float, float, float],
    seed: int = 30,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Sunburst lacquered tonewood with elongated grain cathedrals and glossy finish."""
    u, v = _uv_grid(_TEX_SIZE)
    center = np.array(center_rgb, dtype=np.float32)
    edge = np.array(edge_rgb, dtype=np.float32)

    warp = _fbm(u * 0.6, v * 0.3, base_freq=6, octaves=3, seed=seed)
    rings = np.sin((u * 18.0 + warp * 5.2) * math.pi) * 0.5 + 0.5
    pores = _fbm(u * 2.0, v * 0.25, base_freq=48, octaves=2, seed=seed + 4)

    grain = 0.72 * rings + 0.28 * pores
    r = np.sqrt(((u - 0.5) / 0.44) ** 2 + ((v - 0.5) / 0.46) ** 2)
    burst = _smoothstep(0.32, 0.96, r)

    wood_col = _mix_rgb(center[None, None, :], edge[None, None, :], burst)
    rgb = wood_col * (0.78 + 0.34 * grain[..., None])

    rough = 0.16 + 0.08 * (1.0 - rings)
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.08, 0.35)), colorspace="Non-Color")
    return color_img, rough_img


def tex_bark(
    name: str,
    dark_rgb: tuple[float, float, float] = (0.14, 0.10, 0.07),
    light_rgb: tuple[float, float, float] = (0.28, 0.21, 0.15),
    seed: int = 31,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Deeply fissured Pacific Northwest conifer bark with lichen flecks."""
    u, v = _uv_grid(_TEX_SIZE)
    dark = np.array(dark_rgb, dtype=np.float32)
    light = np.array(light_rgb, dtype=np.float32)

    warp = _fbm(u, v * 0.35, base_freq=8, octaves=3, seed=seed)
    ridges = _fbm(u + 0.08 * (warp - 0.5), v * 0.22, base_freq=16, octaves=4, seed=seed + 11)
    detail = _fbm(u, v, base_freq=32, octaves=3, seed=seed + 29)

    plate = _smoothstep(0.32, 0.68, ridges * 0.8 + detail * 0.2)
    rgb = _mix_rgb(dark[None, None, :], light[None, None, :], plate)
    # Subtle coastal moss/lichen on raised plates
    lichen = _smoothstep(0.76, 0.92, detail * 0.65 + warp * 0.35) * plate
    rgb = _mix_rgb(rgb, np.array([0.22, 0.28, 0.17], dtype=np.float32), lichen * 0.45)

    rough = 0.95 - 0.18 * plate
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.68, 0.98)), colorspace="Non-Color")
    return color_img, rough_img


def tex_autumn_leaves(
    name: str,
    rgb1: tuple[float, float, float] = (0.76, 0.28, 0.08),
    rgb2: tuple[float, float, float] = (0.88, 0.56, 0.12),
    seed: int = 32,
) -> bpy.types.Image:
    """Rich mottled autumn canopy foliage texture with warm crimson and amber variation."""
    u, v = _uv_grid(_TEX_SIZE)
    c1 = np.array(rgb1, dtype=np.float32)
    c2 = np.array(rgb2, dtype=np.float32)
    c3 = np.clip(c1 * np.array([0.72, 0.35, 0.30], dtype=np.float32), 0.0, 1.0)

    clump = _fbm(u, v, base_freq=6, octaves=4, seed=seed)
    leaf_cell = _fbm(u, v, base_freq=24, octaves=3, seed=seed + 13)
    vein = np.abs(_periodic_value_noise(u, v, 32, np.random.default_rng(seed + 41)) - 0.5) * 2.0

    rgb = _mix_rgb(c1[None, None, :], c2[None, None, :], _smoothstep(0.25, 0.78, clump))
    rgb = _mix_rgb(rgb, c3[None, None, :], _smoothstep(0.60, 0.88, leaf_cell) * 0.55)
    rgb *= 0.80 + 0.34 * vein[..., None]
    return make_image(name, _to_rgba_u8(rgb), colorspace="sRGB")


def tex_rubber_tread(
    name: str,
    seed: int = 40,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Vulcanized tire rubber with chevron lug tread grooves and road-dust valleys."""
    u, v = _uv_grid(_TEX_SIZE)

    # Circumferential rib channels + V-chevron sipes
    center_groove = _smoothstep(0.015, 0.032, np.abs(u - 0.5))
    shoulder_groove = _smoothstep(0.014, 0.028, np.abs(np.abs(u - 0.5) - 0.22))
    chevron_phase = (v * 20.0 + np.abs(u - 0.5) * 10.0) % 1.0
    lug_groove = _smoothstep(0.14, 0.24, chevron_phase) * (1.0 - _smoothstep(0.84, 0.94, chevron_phase))

    block_mask = center_groove * shoulder_groove * lug_groove
    grit = _fbm(u, v, base_freq=28, octaves=3, seed=seed)

    tread_col = np.array([0.048, 0.050, 0.054], dtype=np.float32) * (0.86 + 0.28 * grit[..., None])
    valley_col = np.array([0.025, 0.026, 0.028], dtype=np.float32) + 0.035 * grit[..., None]
    rgb = _mix_rgb(valley_col, tread_col, block_mask)

    rough = 0.86 - 0.24 * block_mask + 0.06 * (grit - 0.5)
    color_img = make_image(f"{name}_Color", _to_rgba_u8(rgb), colorspace="sRGB")
    rough_img = make_image(f"{name}_Roughness", _gray_to_rgba_u8(np.clip(rough, 0.45, 0.96)), colorspace="Non-Color")
    return color_img, rough_img


# ---------------------------------------------------------------------------
# Geometry, Grounding, Turnaround Rendering & glTF Export
# ---------------------------------------------------------------------------


def add_smooth_subsurf(
    obj: bpy.types.Object,
    levels: int = 2,
    render_levels: int = 2,
    apply_smooth: bool = True,
) -> bpy.types.SubsurfModifier:
    """Attach a Catmull-Clark Subdivision Surface modifier and enable smooth shading."""
    if apply_smooth and obj.type == "MESH" and obj.data is not None:
        for poly in obj.data.polygons:
            poly.use_smooth = True

    mod = obj.modifiers.get("Subdivision")
    if mod is None:
        mod = obj.modifiers.new(name="Subdivision", type="SUBSURF")
    mod.subdivision_type = "CATMULL_CLARK"
    mod.levels = int(levels)
    mod.render_levels = int(render_levels)
    return mod


def _iter_hierarchy_meshes(root_objs: Optional[Iterable[bpy.types.Object]]) -> list[bpy.types.Object]:
    if root_objs is None:
        return [o for o in bpy.context.scene.objects if o.type == "MESH"]
    roots = list(root_objs)
    seen = set()
    result = []
    stack = list(roots)
    while stack:
        obj = stack.pop()
        if obj.name in seen:
            continue
        seen.add(obj.name)
        if obj.type == "MESH":
            result.append(obj)
        stack.extend(obj.children)
    return result


def ground_hierarchy_to_z0(root_objs: Optional[Iterable[bpy.types.Object]] = None) -> float:
    """Shift top-level objects vertically so world min_z of target MESH objects sits at z=0.0."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    meshes = _iter_hierarchy_meshes(root_objs)
    if not meshes:
        return 0.0

    min_z = math.inf
    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        mesh_data = eval_obj.data
        if not mesh_data or len(mesh_data.vertices) == 0:
            continue
        mw = eval_obj.matrix_world
        for corner in eval_obj.bound_box:
            wz = (mw @ Vector(corner)).z
            if wz < min_z:
                min_z = wz

    if not math.isfinite(min_z):
        return 0.0

    if root_objs is None:
        top_objs = [o for o in bpy.context.scene.objects if o.parent is None]
    else:
        roots_set = set(root_objs)
        top_objs = [o for o in roots_set if o.parent is None or o.parent not in roots_set]

    for obj in top_objs:
        obj.location.z -= min_z

    bpy.context.view_layer.update()
    return float(min_z)


def export_clean_glb(filepath: str, export_animations: bool = True) -> dict:
    """Pack all textures, export a clean Y-up GLB under 4 MB, and report stats."""
    abs_path = os.path.abspath(filepath)
    parent = os.path.dirname(abs_path)
    if parent:
        os.makedirs(parent, exist_ok=True)

    for img in bpy.data.images:
        if img.size[0] > 0 and img.size[1] > 0 and img.packed_file is None:
            try:
                img.pack()
            except RuntimeError:
                pass

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_verts = 0
    total_tris = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        if mesh is not None:
            total_verts += len(mesh.vertices)
            mesh.calc_loop_triangles()
            total_tris += len(mesh.loop_triangles)
            eval_obj.to_mesh_clear()

    bpy.ops.export_scene.gltf(
        filepath=abs_path,
        export_format="GLB",
        export_image_format="JPEG",
        export_jpeg_quality=85,
        export_yup=True,
        export_animations=export_animations,
        export_skins=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )

    size_mb = os.path.getsize(abs_path) / (1024.0 * 1024.0)
    print(
        f"[export_clean_glb] {abs_path} | {size_mb:.3f} MB | "
        f"{total_verts:,} verts | {total_tris:,} tris"
    )
    return {
        "filepath": abs_path,
        "size_mb": size_mb,
        "vertices": total_verts,
        "triangles": total_tris,
    }


def _write_rgba_png(filepath: str, rgba_u8: np.ndarray) -> None:
    """Write an HxWx4 uint8 array as a standard PNG using pure-Python zlib."""
    h, w, c = rgba_u8.shape
    assert c == 4
    raw_rows = b"".join(b"\x00" + rgba_u8[y].tobytes() for y in range(h))
    compressed = zlib.compress(raw_rows, level=6)

    def _chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", compressed)
        + _chunk(b"IEND", b"")
    )
    with open(filepath, "wb") as f:
        f.write(png_bytes)


def _look_at(obj: bpy.types.Object, eye: Vector, target: Vector) -> None:
    obj.location = eye
    direction = (target - eye).normalized()
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _configure_cycles_device(scene: bpy.types.Scene) -> None:
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons.get("cycles")
    if prefs is not None:
        cp = prefs.preferences
        try:
            cp.get_devices()
            for dev in cp.devices:
                if dev.type in ("METAL", "CUDA", "OPTIX", "HIP") and dev.use:
                    scene.cycles.device = "GPU"
                    return
        except Exception:
            pass
    scene.cycles.device = "CPU"


def render_turnaround_sheet(
    out_png: str,
    target_objs: Optional[Sequence[bpy.types.Object]] = None,
    close_up_center: Optional[Sequence[float]] = None,
    close_up_dist: float = 0.55,
) -> str:
    """Render a 1024x1024 4-angle Cycles turnaround sheet without polluting the scene."""
    abs_out = os.path.abspath(out_png)
    os.makedirs(os.path.dirname(abs_out), exist_ok=True)

    scene = bpy.context.scene
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    meshes = _iter_hierarchy_meshes(target_objs)
    if not meshes:
        raise RuntimeError("render_turnaround_sheet found no MESH objects to frame.")

    bmin = Vector((math.inf, math.inf, math.inf))
    bmax = Vector((-math.inf, -math.inf, -math.inf))
    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        mw = eval_obj.matrix_world
        for corner in eval_obj.bound_box:
            wc = mw @ Vector(corner)
            bmin.x = min(bmin.x, wc.x)
            bmin.y = min(bmin.y, wc.y)
            bmin.z = min(bmin.z, wc.z)
            bmax.x = max(bmax.x, wc.x)
            bmax.y = max(bmax.y, wc.y)
            bmax.z = max(bmax.z, wc.z)

    center = (bmin + bmax) * 0.5
    extent = bmax - bmin
    radius = max(extent.length * 0.5, 0.25)

    # Save previous render & world state
    prev_cam = scene.camera
    prev_engine = scene.render.engine
    prev_rx = scene.render.resolution_x
    prev_ry = scene.render.resolution_y
    prev_pct = scene.render.resolution_percentage
    prev_fmt = scene.render.image_settings.file_format
    prev_color_mode = scene.render.image_settings.color_mode
    prev_samples = scene.cycles.samples
    prev_denoise = scene.cycles.use_denoising

    temp_objs: list[bpy.types.Object] = []
    temp_data: list = []
    prev_world = scene.world

    try:
        _configure_cycles_device(scene)
        scene.render.resolution_x = 512
        scene.render.resolution_y = 512
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGBA"

        # Studio world
        studio_world = bpy.data.worlds.new("_StudioTurnaroundWorld")
        temp_data.append(studio_world)
        scene.world = studio_world
        if studio_world.node_tree is None:
            studio_world.use_nodes = True
        bg_node = next((n for n in studio_world.node_tree.nodes if n.type == "BACKGROUND"), None)
        if bg_node is not None:
            bg_node.inputs["Color"].default_value = (0.055, 0.062, 0.076, 1.0)
            bg_node.inputs["Strength"].default_value = 0.85

        # Studio backdrop floor (#1c1e24 in sRGB ~ 0.0117 linear)
        floor_size = max(radius * 9.0, 12.0)
        bpy.ops.mesh.primitive_circle_add(
            vertices=64,
            radius=floor_size,
            fill_type="NGON",
            location=(center.x, center.y, bmin.z - 0.002),
        )
        floor_obj = bpy.context.active_object
        floor_obj.name = "_StudioFloor"
        temp_objs.append(floor_obj)
        temp_data.append(floor_obj.data)
        floor_mat = make_pbr_material(
            "_StudioFloorMat",
            base_color=(0.014, 0.016, 0.022, 1.0),
            roughness=0.88,
            metallic=0.0,
        )
        temp_data.append(floor_mat)
        floor_obj.data.materials.append(floor_mat)

        # Three-point golden-hour key + cool coastal rim + soft fill
        def _add_area_light(lname: str, energy: float, color, size: float, pos: Vector) -> None:
            ldata = bpy.data.lights.new(name=lname, type="AREA")
            ldata.energy = energy
            ldata.color = color
            ldata.size = size
            lobj = bpy.data.objects.new(name=lname, object_data=ldata)
            scene.collection.objects.link(lobj)
            _look_at(lobj, pos, center)
            temp_objs.append(lobj)
            temp_data.append(ldata)

        light_scale = (radius / 1.5) ** 2
        _add_area_light(
            "_StudioKey",
            energy=340.0 * light_scale,
            color=(1.0, 0.88, 0.72),
            size=radius * 1.9,
            pos=center + Vector((radius * 2.2, -radius * 2.6, radius * 2.0)),
        )
        _add_area_light(
            "_StudioRim",
            energy=240.0 * light_scale,
            color=(0.62, 0.80, 1.0),
            size=radius * 1.6,
            pos=center + Vector((-radius * 2.4, radius * 2.5, radius * 1.7)),
        )
        _add_area_light(
            "_StudioFill",
            energy=140.0 * light_scale,
            color=(0.84, 0.90, 0.98),
            size=radius * 2.8,
            pos=center + Vector((-radius * 2.6, -radius * 2.0, radius * 0.9)),
        )

        # Turnaround camera
        cam_data = bpy.data.cameras.new("_StudioCam")
        cam_data.lens = 50.0
        cam_obj = bpy.data.objects.new("_StudioCam", cam_data)
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj
        temp_objs.append(cam_obj)
        temp_data.append(cam_data)

        # Framing distance based on 50mm lens (~39.6 deg vertical FOV)
        fov_half = math.atan(0.5 * 36.0 / 50.0)
        dist = (radius * 1.18) / math.sin(fov_half)

        views = [
            # Top-Left: Front (-Y -> +Y)
            (center + Vector((0.0, -dist, radius * 0.18)), center),
            # Top-Right: 3/4 Front-Right
            (
                center
                + Vector((dist * math.sin(math.radians(40.0)), -dist * math.cos(math.radians(40.0)), dist * 0.34)),
                center,
            ),
            # Bottom-Left: Right Side (+X -> -X)
            (center + Vector((dist, 0.0, radius * 0.16)), center),
        ]

        if close_up_center is not None:
            cu_target = Vector(close_up_center)
            cu_eye = cu_target + Vector((close_up_dist * 0.28, -close_up_dist * 0.96, close_up_dist * 0.14))
            views.append((cu_eye, cu_target))
        else:
            # Bottom-Right: Rear (+Y -> -Y)
            views.append((center + Vector((0.0, dist, radius * 0.22)), center))

        tiles: list[np.ndarray] = []
        with tempfile.TemporaryDirectory() as tmpdir:
            for idx, (eye, tgt) in enumerate(views):
                _look_at(cam_obj, eye, tgt)
                tile_path = os.path.join(tmpdir, f"tile_{idx}.png")
                scene.render.filepath = tile_path
                bpy.ops.render.render(write_still=True)

                img = bpy.data.images.load(tile_path, check_existing=False)
                # Read raw sRGB-encoded PNG values directly without linearizing
                img.colorspace_settings.name = "Non-Color"
                buf = np.empty(512 * 512 * 4, dtype=np.float32)
                img.pixels.foreach_get(buf)
                bpy.data.images.remove(img, do_unlink=True)

                arr = np.flipud(buf.reshape((512, 512, 4)))
                tiles.append(np.clip(np.rint(arr * 255.0), 0, 255).astype(np.uint8))

        sheet = np.zeros((1024, 1024, 4), dtype=np.uint8)
        sheet[0:512, 0:512] = tiles[0]
        sheet[0:512, 512:1024] = tiles[1]
        sheet[512:1024, 0:512] = tiles[2]
        sheet[512:1024, 512:1024] = tiles[3]

        # Subtle 2px divider crosshairs (#2b2f3a)
        divider = np.array([43, 47, 58, 255], dtype=np.uint8)
        sheet[511:513, :, :] = divider
        sheet[:, 511:513, :] = divider

        _write_rgba_png(abs_out, sheet)
    finally:
        for obj in temp_objs:
            if obj.name in bpy.data.objects:
                bpy.data.objects.remove(obj, do_unlink=True)
        for item in temp_data:
            if item is None:
                continue
            try:
                if isinstance(item, bpy.types.Mesh) and item.name in bpy.data.meshes:
                    bpy.data.meshes.remove(item, do_unlink=True)
                elif isinstance(item, bpy.types.Material) and item.name in bpy.data.materials:
                    bpy.data.materials.remove(item, do_unlink=True)
                elif isinstance(item, bpy.types.Light) and item.name in bpy.data.lights:
                    bpy.data.lights.remove(item, do_unlink=True)
                elif isinstance(item, bpy.types.Camera) and item.name in bpy.data.cameras:
                    bpy.data.cameras.remove(item, do_unlink=True)
                elif isinstance(item, bpy.types.World) and item.name in bpy.data.worlds:
                    bpy.data.worlds.remove(item, do_unlink=True)
            except ReferenceError:
                pass

        scene.world = prev_world
        scene.camera = prev_cam
        scene.render.engine = prev_engine
        scene.render.resolution_x = prev_rx
        scene.render.resolution_y = prev_ry
        scene.render.resolution_percentage = prev_pct
        scene.render.image_settings.file_format = prev_fmt
        scene.render.image_settings.color_mode = prev_color_mode
        scene.cycles.samples = prev_samples
        scene.cycles.use_denoising = prev_denoise

    return abs_out
