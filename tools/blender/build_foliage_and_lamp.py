"""Build studio-grade coastal autumn trees and vintage harbor streetlamp for B-Side of Nowhere.

Generates and exports:
  - public/models/tree_autumn_1.glb  (~6.2m tall gnarled coastal autumn maple/oak)
  - public/models/tree_autumn_2.glb  (~5.4m tall windswept coastal autumn tree)
  - public/models/street_lamp.glb    (~4.1m tall vintage coastal cast-iron harbor streetlamp)

And renders Cycles 4-angle turnaround contact sheets for visual QA.

Run headlessly:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_foliage_and_lamp.py
"""

from __future__ import annotations

import math
import os
import random
import sys
from typing import Callable, Optional, Sequence

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import pbr_studio_lib as studio

PROJECT_ROOT = os.path.abspath(os.path.join(THIS_DIR, "..", ".."))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
RENDERS_DIR = "/Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders"


# ---------------------------------------------------------------------------
# Procedural Texture Helpers (Bark Bump, Cast Iron, Alpha Leaf-Spray Clusters)
# ---------------------------------------------------------------------------


def make_bark_bump_image(name: str, seed: int = 31) -> bpy.types.Image:
    """High-contrast fissured bark height map matching tex_bark ridge structure."""
    size = 512
    u, v = studio._uv_grid(size)
    warp = studio._fbm(u, v * 0.35, base_freq=8, octaves=3, seed=seed)
    ridges = studio._fbm(u + 0.08 * (warp - 0.5), v * 0.22, base_freq=16, octaves=4, seed=seed + 11)
    detail = studio._fbm(u, v, base_freq=32, octaves=3, seed=seed + 29)
    height = studio._smoothstep(0.24, 0.76, ridges * 0.78 + detail * 0.22)
    return studio.make_image(name, studio._gray_to_rgba_u8(height), colorspace="Non-Color")


def make_cast_iron_textures(
    name: str,
    seed: int = 77,
) -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    """Weathered dark coastal cast-iron albedo, roughness (~0.45 avg), and sand-cast bump."""
    size = 512
    u, v = studio._uv_grid(size)

    cast_grain = studio._fbm(u, v, base_freq=36, octaves=3, seed=seed)
    weathered = studio._fbm(u, v, base_freq=6, octaves=4, seed=seed + 9)
    streaks = studio._fbm(u * 2.5, v * 0.5, base_freq=10, octaves=3, seed=seed + 19)

    base_iron = np.array([0.052, 0.056, 0.063], dtype=np.float32)
    rust_speck = np.array([0.16, 0.075, 0.042], dtype=np.float32)
    salt_sheen = np.array([0.13, 0.14, 0.15], dtype=np.float32)

    rgb = base_iron[None, None, :] * (0.85 + 0.30 * cast_grain[..., None])
    rust_mask = studio._smoothstep(0.68, 0.88, weathered * 0.7 + streaks * 0.3)
    rgb = studio._mix_rgb(rgb, rust_speck, rust_mask * 0.28)
    salt_mask = studio._smoothstep(0.74, 0.94, streaks * 0.65 + cast_grain * 0.35)
    rgb = studio._mix_rgb(rgb, salt_sheen, salt_mask * 0.18)

    # Centered cleanly around 0.45 roughness
    rough = 0.45 + 0.11 * (cast_grain - 0.5) + 0.08 * rust_mask - 0.05 * (1.0 - weathered)
    rough = np.clip(rough, 0.30, 0.64)

    height = np.clip(0.5 + 0.38 * (cast_grain - 0.5) + 0.12 * (weathered - 0.5), 0.0, 1.0)

    c_img = studio.make_image(f"{name}_Color", studio._to_rgba_u8(rgb), colorspace="sRGB")
    r_img = studio.make_image(f"{name}_Rough", studio._gray_to_rgba_u8(rough), colorspace="Non-Color")
    b_img = studio.make_image(f"{name}_Bump", studio._gray_to_rgba_u8(height), colorspace="Non-Color")
    return c_img, r_img, b_img


def _maple_leaf_sdf(
    lx: np.ndarray,
    ly: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Evaluate a realistic 5-lobed maple leaf silhouette and central vein field.

    Local coordinates (lx, ly) span roughly [-1, 1] with stem at bottom (ly ~ -0.9).
    Returns (inside_mask [0..1], vein_mask [0..1]).
    """
    # Shift center slightly up from stem attachment
    cx = lx
    cy = ly + 0.08
    r = np.sqrt(cx * cx + cy * cy) + 1e-6
    theta = np.arctan2(cx, cy)  # 0 at top tip (+Y), +-pi/2 at side lobes, +-pi at stem

    # 5-lobed maple angular envelope: strong center lobe (0), two mid-lobes (+-56 deg), two basal lobes (+-112 deg)
    abs_t = np.abs(theta)
    lobe_main = np.exp(-((abs_t / 0.34) ** 2)) * 0.94
    lobe_mid = np.exp(-(((abs_t - 0.96) / 0.30) ** 2)) * 0.84
    lobe_base = np.exp(-(((abs_t - 1.88) / 0.28) ** 2)) * 0.54
    # Fine serration teeth along leaf margin
    serration = 0.045 * np.cos(abs_t * 26.0) * studio._smoothstep(0.25, 0.65, r)
    # Stem notch at bottom
    notch = np.exp(-(((abs_t - math.pi) / 0.45) ** 2)) * 0.48
    max_r = np.maximum(0.22, lobe_main + lobe_mid + lobe_base + serration - notch)

    leaf_mask = 1.0 - studio._smoothstep(max_r - 0.045, max_r + 0.025, r)

    # Petiole stem at bottom
    stem = (
        (np.abs(lx) < 0.038)
        & (ly < -0.15)
        & (ly > -1.05)
    ).astype(np.float32)
    mask = np.maximum(leaf_mask, stem)

    # Palm-vein ribs radiating along the 5 lobes
    v_main = np.exp(-((np.abs(theta) * r / 0.032) ** 2)) * (cy > -0.15)
    v_mid = np.exp(-((np.abs(abs_t - 0.96) * r / 0.028) ** 2)) * (r > 0.08)
    v_base = np.exp(-((np.abs(abs_t - 1.88) * r / 0.024) ** 2)) * (r > 0.08)
    veins = np.clip(v_main + v_mid * 0.85 + v_base * 0.65, 0.0, 1.0) * leaf_mask
    return mask, veins


def make_autumn_leaf_spray_rgba(
    name: str,
    palette: Sequence[tuple[float, float, float]],
    twig_rgb: tuple[float, float, float] = (0.20, 0.13, 0.08),
    seed: int = 44,
) -> bpy.types.Image:
    """Generate a crisp 512x512 RGBA autumn maple leaf-spray cluster with branching twigs."""
    size = 512
    u, v = studio._uv_grid(size)
    rng = np.random.default_rng(seed)

    rgb = np.zeros((size, size, 3), dtype=np.float32)
    alpha = np.zeros((size, size), dtype=np.float32)

    # Fine branching twig skeleton behind leaves
    # Main central twig + 4 side twiglets
    twig_mask = np.zeros((size, size), dtype=np.float32)
    twig_segments = [
        ((0.50, 0.04), (0.50, 0.72), 0.011),
        ((0.50, 0.24), (0.24, 0.48), 0.008),
        ((0.50, 0.34), (0.76, 0.56), 0.008),
        ((0.50, 0.50), (0.28, 0.76), 0.007),
        ((0.50, 0.54), (0.72, 0.80), 0.007),
    ]
    for (x0, y0), (x1, y1), rad in twig_segments:
        vx, vy = x1 - x0, y1 - y0
        seg_len2 = vx * vx + vy * vy
        t = np.clip(((u - x0) * vx + (v - y0) * vy) / max(seg_len2, 1e-6), 0.0, 1.0)
        px = x0 + t * vx
        py = y0 + t * vy
        d = np.sqrt((u - px) ** 2 + (v - py) ** 2)
        taper_rad = rad * (1.0 - 0.55 * t)
        seg_m = 1.0 - studio._smoothstep(taper_rad - 0.003, taper_rad + 0.003, d)
        twig_mask = np.maximum(twig_mask, seg_m)

    twig_col = np.array(twig_rgb, dtype=np.float32)
    rgb = studio._mix_rgb(rgb, twig_col[None, None, :], twig_mask)
    alpha = np.maximum(alpha, twig_mask)

    # Stamp 36 overlapping varied maple leaves filling the spray cleanly with natural lacy edges
    leaf_noise = studio._fbm(u, v, base_freq=18, octaves=3, seed=seed + 5)

    # Pre-plan balanced leaf positions spanning out to ~0.36 radius so sprays interlock richly
    leaf_specs = []
    # Outer lacy perimeter (16 leaves)
    for i in range(16):
        ang = (i / 16.0) * math.pi * 2.0 + rng.uniform(-0.16, 0.16)
        dist = rng.uniform(0.24, 0.36)
        cx = 0.50 + math.cos(ang) * dist
        cy = 0.50 + math.sin(ang) * dist
        rot = ang - math.pi * 0.5 + rng.uniform(-0.40, 0.40)
        sc = rng.uniform(0.115, 0.165)
        leaf_specs.append((cx, cy, rot, sc))
    # Mid ring (12 larger leaves)
    for i in range(12):
        ang = (i / 12.0) * math.pi * 2.0 + 0.22 + rng.uniform(-0.22, 0.22)
        dist = rng.uniform(0.11, 0.23)
        cx = 0.50 + math.cos(ang) * dist
        cy = 0.50 + math.sin(ang) * dist
        rot = ang - math.pi * 0.5 + rng.uniform(-0.55, 0.55)
        sc = rng.uniform(0.140, 0.195)
        leaf_specs.append((cx, cy, rot, sc))
    # Inner core leaves (8 leaves)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0 + rng.uniform(-0.35, 0.35)
        dist = rng.uniform(0.01, 0.11)
        cx = 0.50 + math.cos(ang) * dist
        cy = 0.50 + math.sin(ang) * dist
        rot = rng.uniform(-math.pi, math.pi)
        sc = rng.uniform(0.135, 0.190)
        leaf_specs.append((cx, cy, rot, sc))

    for idx, (cx, cy, rot, sc) in enumerate(leaf_specs):
        ca = math.cos(-rot)
        sa = math.sin(-rot)
        du = (u - cx) / sc
        dv = (v - cy) / sc
        lx = du * ca - dv * sa
        ly = du * sa + dv * ca

        # Quick bounding box skip optimization not needed in numpy 512x512 (~24x fast)
        mask, veins = _maple_leaf_sdf(lx, ly)
        # Soft edge mask
        col_a = np.array(palette[idx % len(palette)], dtype=np.float32)
        col_b = np.array(palette[(idx + 1) % len(palette)], dtype=np.float32)

        grad = np.clip((ly + 0.8) * 0.55 + (leaf_noise - 0.5) * 0.45, 0.0, 1.0)
        leaf_col = col_a[None, None, :] * (1.0 - grad[..., None]) + col_b[None, None, :] * grad[..., None]
        # Subtle warm/dark depth shading per overlap layer + crisp lighter/darker veins
        layer_shade = 0.82 + 0.26 * (idx / max(len(leaf_specs) - 1, 1))
        leaf_col *= layer_shade
        leaf_col = studio._mix_rgb(leaf_col, leaf_col * 0.65 + 0.10, veins * 0.55)

        # Darken slightly under newly overlaid leaves for crisp ambient occlusion
        rgb *= (1.0 - 0.22 * mask[..., None])
        rgb = studio._mix_rgb(rgb, leaf_col, mask)
        alpha = np.maximum(alpha, mask)

    # Premultiply color slightly toward warm amber in zero-alpha pixels to prevent dark fringe mipmap bleeding
    safe_bg = np.array(palette[0], dtype=np.float32) * 0.85
    rgb = np.where(alpha[..., None] > 0.05, rgb, safe_bg[None, None, :])
    alpha_bin = np.where(alpha > 0.25, 1.0, 0.0).astype(np.float32)
    return studio.make_image(name, studio._to_rgba_u8(rgb, alpha=alpha_bin), colorspace="sRGB")


def make_alpha_masked_foliage_material(
    name: str,
    rgba_img: bpy.types.Image,
    roughness: float = 0.78,
    subsurface: float = 0.16,
    alpha_cutoff: float = 0.45,
) -> bpy.types.Material:
    """Create a glTF alphaMode='MASK' + Cycles cutout foliage material."""
    mat = studio.make_pbr_material(
        name,
        metallic=0.0,
        roughness=roughness,
        subsurface=subsurface,
        color_img=rgba_img,
    )
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = studio.get_bsdf(mat)
    tex_node = next(n for n in nodes if n.type == "TEX_IMAGE")

    gt = nodes.new("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    gt.location = (-120, -80)
    gt.inputs[1].default_value = float(alpha_cutoff)
    links.new(tex_node.outputs["Alpha"], gt.inputs[0])
    links.new(gt.outputs["Value"], bsdf.inputs["Alpha"])

    mat.use_backface_culling = False
    return mat


# ---------------------------------------------------------------------------
# Mesh & Spline Geometry Builders
# ---------------------------------------------------------------------------


def _eval_catmull_rom(pts: Sequence[Vector], t: float) -> Vector:
    """Evaluate open Catmull-Rom spline at normalized t in [0, 1]."""
    n = len(pts)
    if n == 1:
        return pts[0].copy()
    if n == 2:
        return pts[0].lerp(pts[1], t)

    scaled = max(0.0, min(1.0, t)) * (n - 1)
    idx = min(int(math.floor(scaled)), n - 2)
    u = scaled - idx

    p0 = pts[max(idx - 1, 0)]
    p1 = pts[idx]
    p2 = pts[idx + 1]
    p3 = pts[min(idx + 2, n - 1)]

    u2 = u * u
    u3 = u2 * u
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * u
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
    )


def _parallel_transport_frames(
    points: Sequence[Vector],
) -> list[tuple[Vector, Vector, Vector]]:
    """Compute twist-free Bishop frames (tangent, normal, binormal) along a polyline."""
    n = len(points)
    tangents: list[Vector] = []
    for i in range(n):
        if i == 0:
            t = (points[1] - points[0]).normalized()
        elif i == n - 1:
            t = (points[-1] - points[-2]).normalized()
        else:
            t = (points[i + 1] - points[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t)

    up_ref = Vector((1.0, 0.0, 0.0)) if abs(tangents[0].z) > 0.92 else Vector((0.0, 0.0, 1.0))
    n0 = tangents[0].cross(up_ref).normalized()
    b0 = tangents[0].cross(n0).normalized()
    frames = [(tangents[0], n0, b0)]

    for i in range(1, n):
        t_prev, n_prev, _ = frames[-1]
        t_curr = tangents[i]
        rot_axis = t_prev.cross(t_curr)
        if rot_axis.length > 1e-6:
            rot_axis.normalize()
            angle = math.acos(max(-1.0, min(1.0, t_prev.dot(t_curr))))
            rot_mat = Matrix.Rotation(angle, 3, rot_axis)
            n_curr = (rot_mat @ n_prev).normalized()
        else:
            n_curr = n_prev.copy()
        b_curr = t_curr.cross(n_curr).normalized()
        frames.append((t_curr, n_curr, b_curr))

    return frames


def add_swept_branch_to_bmesh(
    bm: bmesh.types.BMesh,
    uv_layer,
    ctrl_pts: Sequence[Vector],
    r_start: float,
    r_end: float,
    steps: int = 18,
    sides: int = 12,
    root_flare: float = 0.0,
    root_lobes: int = 5,
    gnarl_amp: float = 0.06,
    twist_rate: float = 1.8,
    uv_u_scale: float = 1.0,
    uv_v_scale: float = 0.55,
    cap_start: bool = True,
    cap_end: bool = True,
    seed: int = 1,
) -> None:
    """Sweep a tapered, bark-fluted organic tube along a Catmull-Rom spline into bm."""
    rng = random.Random(seed)
    phase_a = rng.uniform(0.0, math.tau)
    phase_b = rng.uniform(0.0, math.tau)

    samples = [_eval_catmull_rom(ctrl_pts, i / steps) for i in range(steps + 1)]
    frames = _parallel_transport_frames(samples)

    arc_lens = [0.0]
    for i in range(1, len(samples)):
        arc_lens.append(arc_lens[-1] + (samples[i] - samples[i - 1]).length)

    rings: list[list[bmesh.types.BMVert]] = []
    for i, (pt, (_, n_vec, b_vec)) in enumerate(zip(samples, frames)):
        t = i / steps
        # Smooth organic taper with slight swell near base
        base_r = r_start * ((1.0 - t) ** 0.78) + r_end * (t ** 0.85)
        if t < 0.22 and root_flare > 0.0:
            flare_t = ((0.22 - t) / 0.22) ** 1.65
        else:
            flare_t = 0.0

        ring_verts: list[bmesh.types.BMVert] = []
        for j in range(sides):
            theta = (j / sides) * math.tau
            # Organic buttress root flutes at bottom + subtle bark rib gnarl along length
            lobe_wave = 0.5 + 0.5 * math.cos(root_lobes * theta + twist_rate * t + phase_a)
            gnarl = gnarl_amp * math.sin(3.0 * theta + 4.0 * t + phase_b)
            r = base_r * (1.0 + flare_t * root_flare * (0.28 + 0.92 * (lobe_wave ** 1.4)) + gnarl)
            offset = (n_vec * math.cos(theta) + b_vec * math.sin(theta)) * r
            v = bm.verts.new(pt + offset)
            ring_verts.append(v)
        rings.append(ring_verts)

    for i in range(steps):
        v0 = arc_lens[i] * uv_v_scale
        v1 = arc_lens[i + 1] * uv_v_scale
        for j in range(sides):
            jn = (j + 1) % sides
            u0 = (j / sides) * uv_u_scale
            u1 = ((j + 1) / sides) * uv_u_scale
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    if cap_start and r_start > 0.002:
        f_start = bm.faces.new(list(reversed(rings[0])))
        f_start.smooth = True
    if cap_end and r_end > 0.0015:
        f_end = bm.faces.new(rings[-1])
        f_end.smooth = True


def add_displaced_leaf_core_to_bmesh(
    bm: bmesh.types.BMesh,
    uv_layer,
    center: Vector,
    radii: tuple[float, float, float],
    rot_euler: Euler,
    subdivisions: int = 2,
    disp_amp: float = 0.24,
    seed: int = 1,
) -> None:
    """Create an organic, wind-flattened, noise-displaced inner canopy puff (no bare sphere!)."""
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=subdivisions, radius=1.0)
    rng = random.Random(seed)
    pa = rng.uniform(0.0, math.tau)
    pb = rng.uniform(0.0, math.tau)
    pc = rng.uniform(0.0, math.tau)

    rot_mat = rot_euler.to_matrix()
    rx, ry, rz = radii

    for v in tmp.verts:
        p = v.co.copy()
        # Multi-frequency organic irregularity so silhouettes never look spherical
        w1 = math.sin(p.x * 3.1 + pa) * math.cos(p.y * 2.9 + pb) * math.sin(p.z * 3.3 + pc)
        w2 = math.sin(p.x * 6.4 - pb) * math.sin(p.y * 5.8 + pc)
        disp = 1.0 + disp_amp * (0.72 * w1 + 0.28 * w2)
        # Flatten underside slightly for natural shaded canopy shelf
        z_scale = rz * (0.72 if p.z < 0.0 else 1.0)
        local = Vector((p.x * rx * disp, p.y * ry * disp, p.z * z_scale * disp))
        v.co = center + (rot_mat @ local)

    vert_map = {}
    for v in tmp.verts:
        vert_map[v] = bm.verts.new(v.co)

    for f in tmp.faces:
        nf = bm.faces.new([vert_map[v] for v in f.verts])
        nf.smooth = True
        for loop in nf.loops:
            rel = loop.vert.co - center
            u = 0.5 + 0.5 * math.atan2(rel.y, rel.x) / math.pi
            vv = 0.5 + 0.5 * max(-1.0, min(1.0, rel.z / max(rz, 0.1)))
            loop[uv_layer].uv = (u, vv)

    tmp.free()


def add_curved_leaf_cluster_to_bmesh(
    bm: bmesh.types.BMesh,
    uv_layer,
    center: Vector,
    radius: float,
    tilt_euler: Euler,
    seed: int = 1,
) -> None:
    """Add 3 intersecting curved/cupped 2x2 leaf-spray cards to form a volumetric foliage tuft."""
    rng = random.Random(seed)
    base_rot = tilt_euler.to_matrix()

    # Three planes with distinct yaw/pitch tilts so the cluster has full 3D silhouette from every angle
    plane_orientations = [
        Euler((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), rng.uniform(0.0, math.tau)), "XYZ"),
        Euler((math.radians(52.0) + rng.uniform(-0.25, 0.25), rng.uniform(-0.35, 0.35), rng.uniform(0.0, math.tau)), "XYZ"),
        Euler((math.radians(-50.0) + rng.uniform(-0.25, 0.25), math.radians(48.0), rng.uniform(0.0, math.tau)), "XYZ"),
    ]

    grid_n = 2  # 2x2 quads -> cupped organic dome without excessive tris
    for card_idx, card_euler in enumerate(plane_orientations):
        card_rot = base_rot @ card_euler.to_matrix()
        sc = radius * rng.uniform(0.90, 1.12)
        dome = radius * (0.20 + 0.08 * (card_idx % 2))
        offset_jitter = Vector((
            rng.uniform(-0.12, 0.12) * radius,
            rng.uniform(-0.12, 0.12) * radius,
            rng.uniform(-0.08, 0.10) * radius,
        ))

        grid_verts: list[list[bmesh.types.BMVert]] = []
        for iy in range(grid_n + 1):
            row: list[bmesh.types.BMVert] = []
            fy = (iy / grid_n) * 2.0 - 1.0  # -1..1
            for ix in range(grid_n + 1):
                fx = (ix / grid_n) * 2.0 - 1.0
                # Cupped outward curvature along card normal + subtle wave
                z_cup = dome * (1.0 - 0.72 * (fx * fx + fy * fy))
                local = Vector((fx * sc, fy * sc, z_cup))
                world_co = center + offset_jitter + (card_rot @ local)
                row.append(bm.verts.new(world_co))
            grid_verts.append(row)

        for iy in range(grid_n):
            for ix in range(grid_n):
                u0, u1 = ix / grid_n, (ix + 1) / grid_n
                v0, v1 = iy / grid_n, (iy + 1) / grid_n
                f = bm.faces.new((
                    grid_verts[iy][ix],
                    grid_verts[iy][ix + 1],
                    grid_verts[iy + 1][ix + 1],
                    grid_verts[iy + 1][ix],
                ))
                f.smooth = True
                for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    loop[uv_layer].uv = uv


def _finalize_bmesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material,
    collection: bpy.types.Collection,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# Tree Builder (Coastal Autumn Maple/Oak & Windswept Coastal Autumn Tree)
# ---------------------------------------------------------------------------


def build_coastal_autumn_tree(
    variant: int,
    out_glb: str,
    sheet_png: str,
) -> dict:
    """Build tree_autumn_1 (variant=1, ~6.2m) or tree_autumn_2 (variant=2, ~5.4m)."""
    studio.clear_scene()
    scene = bpy.context.scene
    col = scene.collection
    rng = random.Random(1000 + variant * 313)

    # Materials: deeply fissured coastal bark + multi-tone autumn core & alpha-cutout maple leaf sprays
    bark_col_img, bark_rough_img = studio.tex_bark(
        f"Tree{variant}_Bark",
        dark_rgb=(0.13, 0.095, 0.070) if variant == 1 else (0.14, 0.105, 0.080),
        light_rgb=(0.27, 0.205, 0.145) if variant == 1 else (0.29, 0.225, 0.165),
        seed=31 + variant * 7,
    )
    bark_bump_img = make_bark_bump_image(f"Tree{variant}_Bark_Bump", seed=31 + variant * 7)
    bark_mat = studio.make_pbr_material(
        f"Tree{variant}_BarkMat",
        roughness=0.88,
        color_img=bark_col_img,
        rough_img=bark_rough_img,
        bump_img=bark_bump_img,
        bump_strength=0.45,
        uv_scale=(2.0, 2.2),
    )

    if variant == 1:
        # Gnarled coastal autumn maple/oak: burnt amber, copper-orange, ochre gold, crimson
        core_img = studio.tex_autumn_leaves(
            "Tree1_LeafCore",
            rgb1=(0.48, 0.15, 0.05),
            rgb2=(0.68, 0.28, 0.07),
            seed=51,
        )
        spray_img_gold = make_autumn_leaf_spray_rgba(
            "Tree1_SprayGold",
            palette=[
                (0.95, 0.66, 0.14),  # bright ochre gold
                (0.88, 0.44, 0.10),  # sunlit copper
                (0.92, 0.56, 0.12),  # warm amber-gold
                (0.80, 0.31, 0.08),  # burnt orange
            ],
            seed=59,
        )
        spray_img_warm = make_autumn_leaf_spray_rgba(
            "Tree1_SprayWarm",
            palette=[
                (0.84, 0.34, 0.08),  # copper-orange
                (0.90, 0.54, 0.12),  # ochre gold
                (0.74, 0.22, 0.07),  # burnt amber
                (0.64, 0.15, 0.09),  # deep crimson
            ],
            seed=61,
        )
        spray_img_crimson = make_autumn_leaf_spray_rgba(
            "Tree1_SprayCrimson",
            palette=[
                (0.65, 0.14, 0.08),  # crimson
                (0.78, 0.28, 0.07),  # burnt amber
                (0.86, 0.45, 0.10),  # warm amber
                (0.54, 0.12, 0.08),  # deep russet
            ],
            seed=67,
        )
    else:
        # Windswept coastal autumn tree: deeper crimson-russet, copper, golden-amber tips
        core_img = studio.tex_autumn_leaves(
            "Tree2_LeafCore",
            rgb1=(0.44, 0.12, 0.06),
            rgb2=(0.64, 0.24, 0.07),
            seed=83,
        )
        spray_img_gold = make_autumn_leaf_spray_rgba(
            "Tree2_SprayGold",
            palette=[
                (0.92, 0.58, 0.13),  # ochre gold
                (0.84, 0.36, 0.09),  # copper-orange
                (0.88, 0.48, 0.11),  # golden amber
                (0.72, 0.22, 0.08),  # burnt sienna
            ],
            seed=89,
        )
        spray_img_warm = make_autumn_leaf_spray_rgba(
            "Tree2_SprayCopper",
            palette=[
                (0.82, 0.32, 0.08),  # copper
                (0.88, 0.50, 0.12),  # ochre gold
                (0.68, 0.18, 0.09),  # crimson-amber
                (0.76, 0.26, 0.07),  # burnt sienna
            ],
            seed=91,
        )
        spray_img_crimson = make_autumn_leaf_spray_rgba(
            "Tree2_SprayRusset",
            palette=[
                (0.60, 0.13, 0.08),  # deep crimson
                (0.72, 0.22, 0.08),  # burnt copper
                (0.82, 0.42, 0.10),  # amber gold
                (0.52, 0.11, 0.08),  # russet
            ],
            seed=97,
        )

    core_mat = studio.make_pbr_material(
        f"Tree{variant}_LeafCoreMat",
        roughness=0.90,
        subsurface=0.10,
        color_img=core_img,
        uv_scale=(2.0, 2.0),
    )
    spray_gold_mat = make_alpha_masked_foliage_material(f"Tree{variant}_LeafSprayGoldMat", spray_img_gold, alpha_cutoff=0.40)
    spray_warm_mat = make_alpha_masked_foliage_material(f"Tree{variant}_LeafSprayWarmMat", spray_img_warm, alpha_cutoff=0.40)
    spray_crim_mat = make_alpha_masked_foliage_material(f"Tree{variant}_LeafSprayCrimsonMat", spray_img_crimson, alpha_cutoff=0.40)

    # 1. Build Trunk, Buttress Surface Roots, Primary & Secondary Branches
    bm_wood = bmesh.new()
    uv_wood = bm_wood.loops.layers.uv.new("UVMap")

    canopy_anchors: list[tuple[Vector, float, Vector]] = []  # (pos, cluster_radius, wind_dir)

    if variant == 1:
        # ~6.2m tall gnarled coastal autumn maple/oak
        trunk_pts = [
            Vector((0.0, 0.0, 0.0)),
            Vector((-0.05, 0.02, 0.65)),
            Vector((-0.14, -0.06, 1.45)),
            Vector((-0.06, -0.10, 2.25)),
            Vector((0.08, -0.04, 3.05)),
        ]
        add_swept_branch_to_bmesh(
            bm_wood, uv_wood, trunk_pts,
            r_start=0.33, r_end=0.14, steps=22, sides=16,
            root_flare=0.58, root_lobes=6, gnarl_amp=0.07, twist_rate=2.2,
            uv_u_scale=2.0, uv_v_scale=0.5, cap_start=True, cap_end=True, seed=101,
        )

        # 6 sweeping surface buttress roots clutching Z=0
        for r_idx in range(6):
            ang = (r_idx / 6.0) * math.tau + rng.uniform(-0.22, 0.22)
            dx, dy = math.cos(ang), math.sin(ang)
            r_len = rng.uniform(0.75, 1.12)
            root_pts = [
                Vector((dx * 0.14, dy * 0.14, 0.34)),
                Vector((dx * (r_len * 0.45), dy * (r_len * 0.45), 0.12)),
                Vector((dx * (r_len * 0.80), dy * (r_len * 0.80), 0.03)),
                Vector((dx * r_len, dy * r_len, 0.00)),
            ]
            add_swept_branch_to_bmesh(
                bm_wood, uv_wood, root_pts,
                r_start=0.13, r_end=0.028, steps=10, sides=9,
                root_flare=0.0, gnarl_amp=0.05, uv_u_scale=1.0, uv_v_scale=0.7,
                cap_start=False, cap_end=True, seed=110 + r_idx,
            )

        # 5 gnarled primary boughs branching asymmetrically
        primary_specs = [
            # (pts, r0, r1, crown_radius)
            ([Vector((-0.07, -0.08, 2.05)), Vector((-0.65, -0.45, 2.75)), Vector((-1.42, -0.88, 3.42)), Vector((-1.92, -1.15, 3.92))], 0.145, 0.042, 1.25),
            ([Vector((-0.02, -0.08, 2.28)), Vector((0.68, -0.58, 2.95)), Vector((1.48, -0.96, 3.65)), Vector((2.02, -1.18, 4.18))], 0.135, 0.038, 1.22),
            ([Vector((0.03, -0.04, 2.55)), Vector((0.72, 0.56, 3.35)), Vector((1.38, 1.05, 4.12)), Vector((1.75, 1.32, 4.68))], 0.130, 0.036, 1.18),
            ([Vector((-0.02, 0.01, 2.60)), Vector((-0.68, 0.62, 3.45)), Vector((-1.25, 1.08, 4.25)), Vector((-1.58, 1.38, 4.78))], 0.125, 0.035, 1.15),
            ([Vector((0.06, -0.04, 2.92)), Vector((0.18, -0.10, 3.85)), Vector((0.36, -0.22, 4.68)), Vector((0.48, -0.28, 5.22))], 0.128, 0.036, 1.28),
        ]
        wind_dir = Vector((0.32, -0.22, 0.08)).normalized()
    else:
        # ~5.4m tall windswept coastal autumn tree (marked gale-sculpted lean toward +X/-Y)
        trunk_pts = [
            Vector((-0.18, 0.06, 0.0)),
            Vector((-0.10, 0.04, 0.55)),
            Vector((0.12, -0.04, 1.22)),
            Vector((0.38, -0.14, 1.92)),
            Vector((0.64, -0.22, 2.58)),
        ]
        add_swept_branch_to_bmesh(
            bm_wood, uv_wood, trunk_pts,
            r_start=0.28, r_end=0.115, steps=20, sides=14,
            root_flare=0.62, root_lobes=5, gnarl_amp=0.08, twist_rate=2.6,
            uv_u_scale=2.0, uv_v_scale=0.5, cap_start=True, cap_end=True, seed=201,
        )

        # 5 asymmetrical tension-roots bracing against the ocean wind on -X/+Y side
        for r_idx in range(5):
            ang = (r_idx / 5.0) * math.tau + 0.4 + rng.uniform(-0.18, 0.18)
            dx, dy = math.cos(ang), math.sin(ang)
            # Longer windward anchor roots on -X side
            wind_bonus = 1.28 if dx < 0 else 0.88
            r_len = rng.uniform(0.72, 1.02) * wind_bonus
            root_pts = [
                Vector((-0.16 + dx * 0.12, 0.05 + dy * 0.12, 0.30)),
                Vector((-0.16 + dx * (r_len * 0.48), 0.05 + dy * (r_len * 0.48), 0.11)),
                Vector((-0.16 + dx * (r_len * 0.82), 0.05 + dy * (r_len * 0.82), 0.025)),
                Vector((-0.16 + dx * r_len, 0.05 + dy * r_len, 0.00)),
            ]
            add_swept_branch_to_bmesh(
                bm_wood, uv_wood, root_pts,
                r_start=0.115, r_end=0.024, steps=10, sides=8,
                gnarl_amp=0.06, uv_u_scale=1.0, uv_v_scale=0.7,
                cap_start=False, cap_end=True, seed=210 + r_idx,
            )

        # Wind-pruned bare sea-facing stub on -X side for character
        stub_pts = [
            Vector((0.22, -0.08, 1.48)),
            Vector((-0.24, 0.12, 1.72)),
            Vector((-0.58, 0.24, 1.88)),
        ]
        add_swept_branch_to_bmesh(
            bm_wood, uv_wood, stub_pts,
            r_start=0.068, r_end=0.015, steps=10, sides=8,
            gnarl_amp=0.10, seed=225,
        )

        primary_specs = [
            # Sweeping downwind limbs streaming toward +X / -Y
            ([Vector((0.36, -0.14, 1.88)), Vector((0.98, -0.52, 2.38)), Vector((1.65, -0.82, 2.75)), Vector((2.18, -0.96, 3.05))], 0.12, 0.032, 1.08),
            ([Vector((0.46, -0.16, 2.15)), Vector((0.95, 0.38, 2.78)), Vector((1.55, 0.72, 3.22)), Vector((2.05, 0.86, 3.56))], 0.11, 0.030, 1.02),
            ([Vector((0.54, -0.18, 2.38)), Vector((0.32, -0.68, 3.08)), Vector((0.68, -1.04, 3.65)), Vector((1.12, -1.16, 4.02))], 0.105, 0.028, 0.96),
            ([Vector((0.60, -0.20, 2.48)), Vector((0.88, -0.18, 3.35)), Vector((1.28, -0.26, 4.08)), Vector((1.66, -0.34, 4.52))], 0.115, 0.030, 1.12),
        ]
        wind_dir = Vector((0.75, -0.35, 0.12)).normalized()

    # Build primary boughs + spawn 3 secondary branches off each
    for b_idx, (pts, r0, r1, crown_r) in enumerate(primary_specs):
        add_swept_branch_to_bmesh(
            bm_wood, uv_wood, pts,
            r_start=r0, r_end=r1, steps=16, sides=10,
            gnarl_amp=0.07, twist_rate=1.6, uv_u_scale=1.2, uv_v_scale=0.65,
            cap_start=False, cap_end=True, seed=300 + b_idx * 17,
        )
        # Main terminal canopy anchor at bough tip
        tip = pts[-1]
        canopy_anchors.append((tip, crown_r, wind_dir))

        # Spawn 3 secondary limbs per primary bough
        for s_idx in range(3):
            t_attach = 0.42 + 0.22 * s_idx
            base_pt = _eval_catmull_rom(pts, t_attach)
            b_dir = (pts[-1] - pts[0]).normalized()
            side_ang = (s_idx - 1) * 0.95 + rng.uniform(-0.25, 0.25)
            rot_z = Matrix.Rotation(side_ang, 3, Vector((0.0, 0.0, 1.0)))
            lat_dir = (rot_z @ Vector((b_dir.x, b_dir.y, 0.0))).normalized()
            if lat_dir.length < 1e-4:
                lat_dir = Vector((1.0, 0.0, 0.0))
            sub_len = crown_r * rng.uniform(0.75, 1.05)
            mid_pt = base_pt + (lat_dir * 0.55 + Vector((0.0, 0.0, 0.36)) + wind_dir * 0.22) * (sub_len * 0.55)
            end_pt = base_pt + (lat_dir * 0.85 + Vector((0.0, 0.0, 0.56)) + wind_dir * 0.35) * sub_len

            r_sub0 = max(0.025, (r0 * (1.0 - t_attach) + r1 * t_attach) * 0.72)
            add_swept_branch_to_bmesh(
                bm_wood, uv_wood, [base_pt, mid_pt, end_pt],
                r_start=r_sub0, r_end=0.015, steps=10, sides=7,
                gnarl_amp=0.05, uv_u_scale=1.0, uv_v_scale=0.8,
                cap_start=False, cap_end=True, seed=400 + b_idx * 31 + s_idx,
            )
            canopy_anchors.append((end_pt, crown_r * rng.uniform(0.72, 0.92), wind_dir))

    # Add upper-crown central sub-boughs for tree_autumn_1 so crown dome is rich and layered
    if variant == 1:
        upper_boughs = [
            ([Vector((0.28, -0.18, 4.10)), Vector((-0.25, -0.62, 4.78)), Vector((-0.55, -0.82, 5.25))], 0.068, 0.020, 1.02),
            ([Vector((0.32, -0.18, 4.25)), Vector((0.88, -0.12, 4.92)), Vector((1.18, 0.05, 5.38))], 0.065, 0.020, 0.98),
            ([Vector((0.38, -0.22, 4.52)), Vector((0.22, 0.35, 5.18)), Vector((0.12, 0.58, 5.62))], 0.062, 0.018, 1.04),
        ]
        for u_idx, (upts, ur0, ur1, ucr) in enumerate(upper_boughs):
            add_swept_branch_to_bmesh(
                bm_wood, uv_wood, upts,
                r_start=ur0, r_end=ur1, steps=12, sides=8,
                gnarl_amp=0.05, cap_start=False, cap_end=True, seed=550 + u_idx,
            )
            canopy_anchors.append((upts[-1], ucr, wind_dir))

    trunk_obj = _finalize_bmesh_object(f"Tree{variant}_TrunkAndBranches", bm_wood, bark_mat, col)

    # 2. Build Subtle Interior Shadow Core + Lush Volumetric Alpha-Cutout Maple Leaf-Spray Canopy
    bm_core = bmesh.new()
    uv_core = bm_core.loops.layers.uv.new("UVMap")

    bm_spray_gold = bmesh.new()
    uv_spray_gold = bm_spray_gold.loops.layers.uv.new("UVMap")

    bm_spray_warm = bmesh.new()
    uv_spray_warm = bm_spray_warm.loops.layers.uv.new("UVMap")

    bm_spray_crim = bmesh.new()
    uv_spray_crim = bm_spray_crim.loops.layers.uv.new("UVMap")

    crown_center = sum((pos for pos, _, _ in canopy_anchors), Vector((0.0, 0.0, 0.0))) / max(len(canopy_anchors), 1)

    for a_idx, (anchor_pos, cluster_r, wdir) in enumerate(canopy_anchors):
        # Compact shaded interior shadow-core tucked inside branch forks (never exposed as outer pillow!)
        rx = cluster_r * rng.uniform(0.36, 0.48)
        ry = cluster_r * rng.uniform(0.34, 0.46)
        rz = cluster_r * rng.uniform(0.24, 0.34)
        lobe_rot = Euler((
            rng.uniform(-0.22, 0.22),
            rng.uniform(-0.25, 0.25),
            rng.uniform(0.0, math.tau),
        ), "XYZ")
        core_pos = anchor_pos + wdir * (cluster_r * 0.10)
        add_displaced_leaf_core_to_bmesh(
            bm_core, uv_core, core_pos,
            radii=(rx, ry, rz), rot_euler=lobe_rot,
            subdivisions=2, disp_amp=0.34, seed=600 + a_idx * 13,
        )

        # 10-12 lush curved alpha-cutout maple leaf-spray clusters enveloping and breaking out past the boughs
        n_tufts = 12 if cluster_r > 1.05 else 10
        for t_idx in range(n_tufts):
            # Golden-angle Fibonacci distribution on oblate bough cluster for natural volumetric fill
            golden = t_idx * 2.3999632 + a_idx * 0.7
            frac = (t_idx + 0.5) / n_tufts
            el = math.asin(max(-0.55, min(0.92, -0.35 + 1.20 * frac)))
            shell_r = cluster_r * rng.uniform(0.45, 0.92)
            radial = Vector((
                math.cos(golden) * math.cos(el) * shell_r * 1.05,
                math.sin(golden) * math.cos(el) * shell_r * 0.98,
                math.sin(el) * shell_r * 0.64,
            ))
            tuft_pos = core_pos + radial + wdir * rng.uniform(0.05, 0.26)
            tuft_r = cluster_r * rng.uniform(0.56, 0.78)
            tuft_rot = Euler((
                rng.uniform(-0.7, 0.7),
                rng.uniform(-0.7, 0.7),
                golden + rng.uniform(-0.5, 0.5),
            ), "XYZ")

            # Height & sun-exposure gradient: upper crown gold/copper -> mid copper/amber -> underside crimson
            rel_z = tuft_pos.z - core_pos.z
            if rel_z > cluster_r * 0.18 and rng.random() < 0.58:
                add_curved_leaf_cluster_to_bmesh(bm_spray_gold, uv_spray_gold, tuft_pos, tuft_r, tuft_rot, seed=650 + a_idx * 31 + t_idx)
            elif rel_z > -cluster_r * 0.10 and rng.random() < 0.65:
                add_curved_leaf_cluster_to_bmesh(bm_spray_warm, uv_spray_warm, tuft_pos, tuft_r, tuft_rot, seed=750 + a_idx * 31 + t_idx)
            else:
                add_curved_leaf_cluster_to_bmesh(bm_spray_crim, uv_spray_crim, tuft_pos, tuft_r, tuft_rot, seed=850 + a_idx * 31 + t_idx)

    core_obj = _finalize_bmesh_object(f"Tree{variant}_CanopyCore", bm_core, core_mat, col)
    gold_obj = _finalize_bmesh_object(f"Tree{variant}_LeafSpraysGold", bm_spray_gold, spray_gold_mat, col)
    warm_obj = _finalize_bmesh_object(f"Tree{variant}_LeafSpraysWarm", bm_spray_warm, spray_warm_mat, col)
    crim_obj = _finalize_bmesh_object(f"Tree{variant}_LeafSpraysCrimson", bm_spray_crim, spray_crim_mat, col)

    # Spherize foliage spray normals softly outward from crown center for lush, seamless botanical shading
    for fobj in (gold_obj, warm_obj, crim_obj):
        fmesh = fobj.data
        if len(fmesh.vertices) > 0:
            v_norms = [
                (v.co - crown_center).normalized() if (v.co - crown_center).length > 1e-4 else Vector((0.0, 0.0, 1.0))
                for v in fmesh.vertices
            ]
            fmesh.normals_split_custom_set_from_vertices(v_norms)

    tree_objs = [trunk_obj, core_obj, gold_obj, warm_obj, crim_obj]

    # Ground at Z=0 and normalize exact target height (~6.2m for tree 1, ~5.4m for tree 2)
    target_h = 6.2 if variant == 1 else 5.4
    studio.ground_hierarchy_to_z0(tree_objs)

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    max_z = -math.inf
    for o in tree_objs:
        eo = o.evaluated_get(depsgraph)
        mw = eo.matrix_world
        for corner in eo.bound_box:
            max_z = max(max_z, (mw @ Vector(corner)).z)
    if max_z > 0.1:
        scale_f = target_h / max_z
        for o in tree_objs:
            o.scale = (scale_f, scale_f, scale_f)
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            o.select_set(False)

    studio.ground_hierarchy_to_z0(tree_objs)

    # Render Cycles turnaround sheet & export GLB
    studio.render_turnaround_sheet(sheet_png, target_objs=tree_objs)
    stats = studio.export_clean_glb(out_glb, export_animations=False)
    print(f"[Tree {variant}] Height target={target_h:.2f}m | Exported {stats['size_mb']:.3f} MB ({stats['triangles']:,} tris)")
    return stats


# ---------------------------------------------------------------------------
# Vintage Coastal Cast-Iron Harbor Streetlamp Builder (~4.1m tall)
# ---------------------------------------------------------------------------


def _add_lathe_profile_to_bmesh(
    bm: bmesh.types.BMesh,
    uv_layer,
    profile_rz: Sequence[tuple[float, float]],
    sides: int = 24,
    center: Vector = Vector((0.0, 0.0, 0.0)),
    cap_bottom: bool = True,
    cap_top: bool = True,
    uv_u_scale: float = 1.0,
    uv_v_scale: float = 0.5,
) -> None:
    """Revolve a (radius, z) profile around the Z axis centered at `center`."""
    rings: list[list[bmesh.types.BMVert]] = []
    v_coords = [0.0]
    for i in range(1, len(profile_rz)):
        dr = profile_rz[i][0] - profile_rz[i - 1][0]
        dz = profile_rz[i][1] - profile_rz[i - 1][1]
        v_coords.append(v_coords[-1] + math.hypot(dr, dz))

    for r, z in profile_rz:
        ring = []
        for j in range(sides):
            ang = (j / sides) * math.tau + (math.pi / sides if sides == 8 else 0.0)
            v = bm.verts.new(center + Vector((r * math.cos(ang), r * math.sin(ang), z)))
            ring.append(v)
        rings.append(ring)

    for i in range(len(profile_rz) - 1):
        v0 = v_coords[i] * uv_v_scale
        v1 = v_coords[i + 1] * uv_v_scale
        for j in range(sides):
            jn = (j + 1) % sides
            u0 = (j / sides) * uv_u_scale
            u1 = ((j + 1) / sides) * uv_u_scale
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = (sides > 8)
            for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv_layer].uv = uv

    if cap_bottom and profile_rz[0][0] > 1e-4:
        fb = bm.faces.new(list(reversed(rings[0])))
        fb.smooth = False
    if cap_top and profile_rz[-1][0] > 1e-4:
        ft = bm.faces.new(rings[-1])
        ft.smooth = False


def _add_fluted_column_to_bmesh(
    bm: bmesh.types.BMesh,
    uv_layer,
    z0: float,
    z1: float,
    r0: float,
    r1: float,
    n_flutes: int = 12,
    samples_per_flute: int = 4,
    z_steps: int = 16,
) -> None:
    """Build a tapered column with concave architectural flutes and smooth end caps."""
    sides = n_flutes * samples_per_flute
    rings: list[list[bmesh.types.BMVert]] = []

    for iz in range(z_steps + 1):
        t = iz / z_steps
        z = z0 + (z1 - z0) * t
        base_r = r0 + (r1 - r0) * t
        # Fade flutes smoothly at bottom & top collars
        flute_env = studio._smoothstep(0.02, 0.11, t) * (1.0 - studio._smoothstep(0.89, 0.98, t))
        flute_depth = base_r * 0.085 * flute_env

        ring = []
        for j in range(sides):
            ang = (j / sides) * math.tau
            phase = ((j % samples_per_flute) / samples_per_flute) * math.tau
            # Concave flute channel separated by narrow flat fillets
            flute_wave = max(0.0, -math.cos(phase))
            r = base_r - flute_depth * (flute_wave ** 0.85)
            ring.append(bm.verts.new(Vector((r * math.cos(ang), r * math.sin(ang), z))))
        rings.append(ring)

    for iz in range(z_steps):
        v0 = (iz / z_steps) * 2.0
        v1 = ((iz + 1) / z_steps) * 2.0
        for j in range(sides):
            jn = (j + 1) % sides
            u0 = (j / sides) * 2.0
            u1 = ((j + 1) / sides) * 2.0
            f = bm.faces.new((rings[iz][j], rings[iz][jn], rings[iz + 1][jn], rings[iz + 1][j]))
            f.smooth = True
            for loop, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv_layer].uv = uv


def _add_rect_scroll_tube(
    bm: bmesh.types.BMesh,
    uv_layer,
    ctrl_pts: Sequence[Vector],
    half_w: float,
    half_h: float,
    steps: int = 24,
) -> None:
    """Sweep a beveled 8-sided wrought-iron bar along a Catmull-Rom curve for scrollwork."""
    samples = [_eval_catmull_rom(ctrl_pts, i / steps) for i in range(steps + 1)]
    # Keep cross-section aligned cleanly to world X (width) and Z/normal (height)
    chamfer = 0.28
    local_profile = [
        (half_w * (1.0 - chamfer), half_h),
        (half_w, half_h * (1.0 - chamfer)),
        (half_w, -half_h * (1.0 - chamfer)),
        (half_w * (1.0 - chamfer), -half_h),
        (-half_w * (1.0 - chamfer), -half_h),
        (-half_w, -half_h * (1.0 - chamfer)),
        (-half_w, half_h * (1.0 - chamfer)),
        (-half_w * (1.0 - chamfer), half_h),
    ]
    sides = len(local_profile)
    rings: list[list[bmesh.types.BMVert]] = []

    for i, pt in enumerate(samples):
        if i == 0:
            tan = (samples[1] - samples[0]).normalized()
        elif i == len(samples) - 1:
            tan = (samples[-1] - samples[-2]).normalized()
        else:
            tan = (samples[i + 1] - samples[i - 1]).normalized()
        # Curve lies in YZ plane (X=0), so world X is always binormal!
        right = Vector((1.0, 0.0, 0.0))
        up = right.cross(tan).normalized()
        ring = []
        for px, py in local_profile:
            ring.append(bm.verts.new(pt + right * px + up * py))
        rings.append(ring)

    for i in range(steps):
        v0 = i / steps
        v1 = (i + 1) / steps
        for j in range(sides):
            jn = (j + 1) % sides
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            for loop, uv in zip(f.loops, ((j / sides, v0), (jn / sides, v0), (jn / sides, v1), (j / sides, v1))):
                loop[uv_layer].uv = uv

    bm.faces.new(list(reversed(rings[0]))).smooth = True
    bm.faces.new(rings[-1]).smooth = True


def build_street_lamp(out_glb: str, sheet_png: str) -> dict:
    """Build ~4.1m tall vintage coastal cast-iron harbor streetlamp facing -Y (glTF +Z)."""
    studio.clear_scene()
    scene = bpy.context.scene
    col = scene.collection

    # 1. Materials
    iron_c, iron_r, iron_b = make_cast_iron_textures("HarborIron", seed=77)
    iron_mat = studio.make_pbr_material(
        "CastIron_Weathered",
        metallic=0.72,
        roughness=0.45,
        color_img=iron_c,
        rough_img=iron_r,
        bump_img=iron_b,
        bump_strength=0.14,
        uv_scale=(2.0, 2.0),
    )

    brass_mat = studio.make_pbr_material(
        "AgedBrass_Socket",
        base_color=(0.56, 0.42, 0.19, 1.0),
        metallic=0.88,
        roughness=0.34,
    )

    glass_mat = studio.make_pbr_material(
        "Lantern_ClearGlass",
        base_color=(0.82, 0.90, 0.94, 1.0),
        metallic=0.0,
        roughness=0.06,
        coat_weight=0.75,
        coat_roughness=0.04,
        alpha=0.26,
        transmission=0.92,
        ior=1.51,
    )

    bulb_glass_mat = studio.make_pbr_material(
        "Bulb_WarmGlow",
        base_color=(1.0, 0.82, 0.48, 1.0),
        metallic=0.0,
        roughness=0.10,
        alpha=0.42,
        transmission=0.72,
        ior=1.48,
        emission_color=(1.0, 0.72, 0.30, 1.0),
        emission_strength=1.8,
    )

    filament_mat = studio.make_pbr_material(
        "Bulb_Filament",
        base_color=(1.0, 0.90, 0.62, 1.0),
        metallic=0.0,
        roughness=0.2,
        emission_color=(1.0, 0.78, 0.36, 1.0),
        emission_strength=26.0,
    )

    # 2. Cast-Iron Body (Pedestal + Fluted Column + Gooseneck + Scrolls + Lantern Frame)
    bm_iron = bmesh.new()
    uv_iron = bm_iron.loops.layers.uv.new("UVMap")

    # A. Stepped Octagonal Cast-Iron Pedestal Base (Z = 0.00 .. 0.94m)
    oct_profile = [
        (0.285, 0.000),
        (0.285, 0.065),
        (0.268, 0.088),
        (0.245, 0.105),
        (0.238, 0.155),
        (0.205, 0.195),
        (0.188, 0.220),
        (0.184, 0.245),
        (0.172, 0.260),  # Recessed octagonal dado start
        (0.160, 0.710),  # Tapered octagonal dado top
        (0.184, 0.735),
        (0.192, 0.770),
        (0.176, 0.810),
        (0.145, 0.855),
        (0.132, 0.910),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, oct_profile, sides=8, uv_u_scale=2.0, uv_v_scale=1.0)

    # Raised octagonal relief ribs + corner anchor bolts on plinth
    for k in range(8):
        ang = (k / 8.0) * math.tau
        # Corner mounting lugs on every other face
        if k % 2 == 0:
            bx = 0.252 * math.cos(ang)
            by = 0.252 * math.sin(ang)
            bolt_prof = [(0.022, 0.065), (0.022, 0.095), (0.014, 0.102)]
            _add_lathe_profile_to_bmesh(
                bm_iron, uv_iron, bolt_prof, sides=6,
                center=Vector((bx, by, 0.0)), cap_bottom=False, cap_top=True,
            )

        # Raised vertical corner pilasters framing the 8 recessed dado panels
        pil_ang = ang + math.pi / 8.0
        px0, py0 = 0.178 * math.cos(pil_ang), 0.178 * math.sin(pil_ang)
        px1, py1 = 0.166 * math.cos(pil_ang), 0.166 * math.sin(pil_ang)
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron,
            [Vector((px0, py0, 0.255)), Vector((px1, py1, 0.715))],
            r_start=0.015, r_end=0.013, steps=4, sides=6, gnarl_amp=0.0,
        )

    # B. Decorative Capital Transition + Fluted Tapered Column (Z = 0.90 .. 3.30m)
    lower_collar = [
        (0.138, 0.895),
        (0.152, 0.920),
        (0.142, 0.950),
        (0.120, 0.975),
        (0.114, 1.005),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, lower_collar, sides=24, cap_bottom=False, cap_top=False)

    _add_fluted_column_to_bmesh(bm_iron, uv_iron, z0=1.00, z1=3.16, r0=0.112, r1=0.068, n_flutes=12, z_steps=18)

    # Mid-column decorative collar ring (Z = 2.08 .. 2.20m)
    mid_collar = [
        (0.092, 2.075),
        (0.114, 2.095),
        (0.120, 2.125),
        (0.114, 2.155),
        (0.090, 2.175),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, mid_collar, sides=24, cap_bottom=True, cap_top=True)

    # Upper column Corinthian/coastal capital + post finial (Z = 3.12 .. 3.68m)
    upper_cap = [
        (0.068, 3.120),
        (0.088, 3.145),
        (0.074, 3.175),
        (0.106, 3.225),
        (0.116, 3.255),
        (0.105, 3.285),
        (0.072, 3.310),
        (0.056, 3.350),
        (0.070, 3.410),
        (0.064, 3.470),
        (0.036, 3.530),
        (0.026, 3.585),
        (0.010, 3.645),
        (0.002, 3.675),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, upper_cap, sides=24, cap_bottom=False, cap_top=True)

    # C. Ornate Curved Gooseneck Arm (reaching forward toward -Y -> glTF +Z!)
    # Arm exits post at Z=3.18, sweeps up to crest Z=4.065, curls down to lantern suspension at Y=-1.18, Z=3.86
    gooseneck_pts = [
        Vector((0.0, -0.04, 3.18)),
        Vector((0.0, -0.22, 3.52)),
        Vector((0.0, -0.46, 3.92)),
        Vector((0.0, -0.74, 4.06)),
        Vector((0.0, -1.00, 4.02)),
        Vector((0.0, -1.16, 3.92)),
        Vector((0.0, -1.18, 3.83)),
    ]
    add_swept_branch_to_bmesh(
        bm_iron, uv_iron, gooseneck_pts,
        r_start=0.050, r_end=0.032, steps=28, sides=16,
        gnarl_amp=0.0, uv_u_scale=1.5, uv_v_scale=1.0,
        cap_start=True, cap_end=True, seed=1,
    )

    # Decorative cast-iron crest spike on top of gooseneck arch (brings total height cleanly to ~4.10m)
    crest_prof = [
        (0.020, 4.055),
        (0.024, 4.072),
        (0.012, 4.092),
        (0.003, 4.105),
    ]
    _add_lathe_profile_to_bmesh(
        bm_iron, uv_iron, crest_prof, sides=12,
        center=Vector((0.0, -0.74, 0.0)), cap_bottom=True, cap_top=True,
    )

    # Two decorative collars along the gooseneck arm
    for t_col, r_col in ((0.24, 0.055), (0.78, 0.044)):
        p_col = _eval_catmull_rom(gooseneck_pts, t_col)
        # Small toroidal collar ring
        bpy_ring = []
        p_next = _eval_catmull_rom(gooseneck_pts, min(1.0, t_col + 0.02))
        tan = (p_next - p_col).normalized()
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron, [p_col - tan * 0.018, p_col + tan * 0.018],
            r_start=r_col, r_end=r_col, steps=2, sides=16, gnarl_amp=0.0,
        )

    # Wrought-iron S-scroll strut brace + inner volute curls
    scroll_strut = [
        Vector((0.0, -0.07, 2.66)),
        Vector((0.0, -0.24, 2.86)),
        Vector((0.0, -0.34, 3.24)),
        Vector((0.0, -0.52, 3.68)),
        Vector((0.0, -0.60, 3.94)),
    ]
    _add_rect_scroll_tube(bm_iron, uv_iron, scroll_strut, half_w=0.013, half_h=0.018, steps=24)

    # Lower volute spiral under the gooseneck bracket
    lower_volute = [
        Vector((0.0, -0.10, 2.94)),
        Vector((0.0, -0.28, 3.00)),
        Vector((0.0, -0.33, 3.16)),
        Vector((0.0, -0.23, 3.25)),
        Vector((0.0, -0.16, 3.17)),
        Vector((0.0, -0.21, 3.09)),
    ]
    _add_rect_scroll_tube(bm_iron, uv_iron, lower_volute, half_w=0.010, half_h=0.014, steps=22)

    # Upper inner C-volute tucked inside the crook of the gooseneck
    upper_volute = [
        Vector((0.0, -0.52, 3.74)),
        Vector((0.0, -0.78, 3.66)),
        Vector((0.0, -0.94, 3.80)),
        Vector((0.0, -0.84, 3.95)),
        Vector((0.0, -0.70, 3.88)),
        Vector((0.0, -0.75, 3.78)),
    ]
    _add_rect_scroll_tube(bm_iron, uv_iron, upper_volute, half_w=0.009, half_h=0.013, steps=22)

    # D. Hexagonal Lantern Housing Frame (centered at X=0, Y=-1.18)
    lantern_center = Vector((0.0, -1.18, 0.0))

    # Top suspension bell + tiered hexagonal lantern roof cupola (Z = 3.68 .. 3.88m)
    cupola_prof = [
        (0.195, 3.675),  # Eaves outer rim
        (0.218, 3.688),
        (0.205, 3.706),
        (0.135, 3.758),
        (0.088, 3.778),
        (0.072, 3.808),
        (0.082, 3.822),
        (0.048, 3.848),
        (0.036, 3.865),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, cupola_prof, sides=6, center=lantern_center, cap_bottom=True, cap_top=True)

    # Bottom hexagonal lantern base cup + hanging pendant finial (Z = 3.16 .. 3.31m)
    bottom_cup = [
        (0.005, 3.165),
        (0.024, 3.195),
        (0.016, 3.218),
        (0.045, 3.242),
        (0.118, 3.268),
        (0.140, 3.285),
        (0.132, 3.305),
    ]
    _add_lathe_profile_to_bmesh(bm_iron, uv_iron, bottom_cup, sides=6, center=lantern_center, cap_bottom=True, cap_top=True)

    # 6 slanted hexagonal corner mullions + upper/lower frame rings
    r_bot = 0.126
    r_top = 0.190
    z_bot = 3.295
    z_top = 3.680
    for k in range(6):
        ang = (k / 6.0) * math.tau
        ang_next = ((k + 1) / 6.0) * math.tau
        p_b = lantern_center + Vector((r_bot * math.cos(ang), r_bot * math.sin(ang), z_bot))
        p_t = lantern_center + Vector((r_top * math.cos(ang), r_top * math.sin(ang), z_top))
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron, [p_b, p_t],
            r_start=0.011, r_end=0.012, steps=3, sides=6, gnarl_amp=0.0,
        )
        # Decorative small finial horn on each roof eave corner
        p_horn = p_t + Vector((0.020 * math.cos(ang), 0.020 * math.sin(ang), 0.034))
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron, [p_t, p_horn],
            r_start=0.010, r_end=0.003, steps=2, sides=6, gnarl_amp=0.0,
        )
        # Horizontal lower & upper sash bar along hex edge
        p_b2 = lantern_center + Vector((r_bot * math.cos(ang_next), r_bot * math.sin(ang_next), z_bot))
        p_t2 = lantern_center + Vector((r_top * math.cos(ang_next), r_top * math.sin(ang_next), z_top))
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron, [p_b, p_b2], r_start=0.009, r_end=0.009, steps=1, sides=6, gnarl_amp=0.0,
        )
        add_swept_branch_to_bmesh(
            bm_iron, uv_iron, [p_t, p_t2], r_start=0.010, r_end=0.010, steps=1, sides=6, gnarl_amp=0.0,
        )

    iron_obj = _finalize_bmesh_object("StreetLamp_CastIron", bm_iron, iron_mat, col)

    # 3. 6 Real Clear Glass Panes inside the Hexagonal Lantern Frame
    bm_glass = bmesh.new()
    uv_glass = bm_glass.loops.layers.uv.new("UVMap")
    r_gb = 0.118
    r_gt = 0.180
    z_gb = 3.302
    z_gt = 3.672
    pane_thick = 0.0045
    for k in range(6):
        a0 = (k / 6.0) * math.tau + 0.045
        a1 = ((k + 1) / 6.0) * math.tau - 0.045
        mid_a = 0.5 * (a0 + a1)
        out_n = Vector((math.cos(mid_a), math.sin(mid_a), 0.0))

        v_outer = [
            bm_glass.verts.new(lantern_center + Vector((r_gb * math.cos(a0), r_gb * math.sin(a0), z_gb))),
            bm_glass.verts.new(lantern_center + Vector((r_gb * math.cos(a1), r_gb * math.sin(a1), z_gb))),
            bm_glass.verts.new(lantern_center + Vector((r_gt * math.cos(a1), r_gt * math.sin(a1), z_gt))),
            bm_glass.verts.new(lantern_center + Vector((r_gt * math.cos(a0), r_gt * math.sin(a0), z_gt))),
        ]
        v_inner = [
            bm_glass.verts.new(v.co - out_n * pane_thick) for v in v_outer
        ]
        # Outer face, inner face, and 4 thin beveled edge faces
        f_out = bm_glass.faces.new(v_outer)
        f_in = bm_glass.faces.new(list(reversed(v_inner)))
        for f in (f_out, f_in):
            f.smooth = False
            for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                loop[uv_glass].uv = uv
        for i in range(4):
            inext = (i + 1) % 4
            fe = bm_glass.faces.new((v_outer[i], v_inner[i], v_inner[inext], v_outer[inext]))
            fe.smooth = False

    glass_obj = _finalize_bmesh_object("StreetLamp_GlassPanes", bm_glass, glass_mat, col)

    # 4. Aged Brass Bulb Socket + Edison Teardrop Bulb + Glowing Filament
    bm_brass = bmesh.new()
    uv_brass = bm_brass.loops.layers.uv.new("UVMap")
    socket_prof = [
        (0.026, 3.600),
        (0.028, 3.625),
        (0.024, 3.655),
        (0.032, 3.680),
        (0.018, 3.700),
    ]
    _add_lathe_profile_to_bmesh(bm_brass, uv_brass, socket_prof, sides=16, center=lantern_center)
    brass_obj = _finalize_bmesh_object("StreetLamp_BrassSocket", bm_brass, brass_mat, col)

    bm_bulb = bmesh.new()
    uv_bulb = bm_bulb.loops.layers.uv.new("UVMap")
    bulb_prof = [
        (0.002, 3.474),
        (0.015, 3.477),
        (0.028, 3.485),
        (0.039, 3.497),
        (0.048, 3.512),
        (0.052, 3.528),
        (0.053, 3.543),
        (0.050, 3.558),
        (0.043, 3.572),
        (0.034, 3.584),
        (0.027, 3.596),
        (0.023, 3.608),
        (0.022, 3.618),
    ]
    _add_lathe_profile_to_bmesh(bm_bulb, uv_bulb, bulb_prof, sides=24, center=lantern_center, cap_bottom=True, cap_top=True)
    bulb_obj = _finalize_bmesh_object("StreetLamp_GlowingBulb", bm_bulb, bulb_glass_mat, col)

    bm_fil = bmesh.new()
    uv_fil = bm_fil.loops.layers.uv.new("UVMap")
    fil_pts = [
        lantern_center + Vector((0.0, 0.0, 3.595)),
        lantern_center + Vector((0.016, 0.006, 3.555)),
        lantern_center + Vector((0.012, -0.014, 3.520)),
        lantern_center + Vector((-0.014, -0.008, 3.515)),
        lantern_center + Vector((-0.016, 0.012, 3.550)),
        lantern_center + Vector((0.0, 0.0, 3.595)),
    ]
    add_swept_branch_to_bmesh(
        bm_fil, uv_fil, fil_pts, r_start=0.0045, r_end=0.0045, steps=16, sides=6, gnarl_amp=0.0,
    )
    fil_obj = _finalize_bmesh_object("StreetLamp_Filament", bm_fil, filament_mat, col)

    lamp_objs = [iron_obj, glass_obj, brass_obj, bulb_obj, fil_obj]
    studio.ground_hierarchy_to_z0(lamp_objs)

    # Render turnaround sheet (with bottom-right close-up focused on the gooseneck & glass lantern!)
    studio.render_turnaround_sheet(
        sheet_png,
        target_objs=lamp_objs,
        close_up_center=(0.0, -0.78, 3.58),
        close_up_dist=1.45,
    )
    stats = studio.export_clean_glb(out_glb, export_animations=False)
    print(f"[StreetLamp] Exported {stats['size_mb']:.3f} MB ({stats['triangles']:,} tris)")
    return stats


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------


def main() -> None:
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(RENDERS_DIR, exist_ok=True)

    build_coastal_autumn_tree(
        variant=1,
        out_glb=os.path.join(MODELS_DIR, "tree_autumn_1.glb"),
        sheet_png=os.path.join(RENDERS_DIR, "tree_autumn_1_sheet.png"),
    )
    build_coastal_autumn_tree(
        variant=2,
        out_glb=os.path.join(MODELS_DIR, "tree_autumn_2.glb"),
        sheet_png=os.path.join(RENDERS_DIR, "tree_autumn_2_sheet.png"),
    )
    build_street_lamp(
        out_glb=os.path.join(MODELS_DIR, "street_lamp.glb"),
        sheet_png=os.path.join(RENDERS_DIR, "street_lamp_sheet.png"),
    )


if __name__ == "__main__":
    main()
