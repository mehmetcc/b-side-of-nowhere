"""Build Mara's hero 1974 Coastal Camper Van (split-nose camper bus at Pinehaven Pier)
and export to GLB + 4-angle Cycles turnaround sheet.

Run headlessly via:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_car_vintage_van.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import pbr_studio_lib as pbr

OUT_GLB = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/car_vintage_van.glb"
OUT_SHEET = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/car_vintage_van_sheet.png"
)

# ---------------------------------------------------------------------------
# Master Parametric Dimensions (Blender Z-up, facing -Y)
# ---------------------------------------------------------------------------

WHEEL_RADIUS = 0.340
WHEEL_WIDTH = 0.210
FRONT_AXLE_Y = -1.240
REAR_AXLE_Y = 1.220
TRACK_HALF_X = 0.765
ARCH_RADIUS = 0.405

BELTLINE_Z = 1.000
ROCKER_Z = 0.255
HEADER_Z = 1.660
DRIP_Z = 1.770
ROOF_PEAK_Z = 1.980
HALF_WIDTH = 0.890  # 1.78m total width


def _clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = _clamp((x - edge0) / (edge1 - edge0 + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def x_scale_for_z(z: float) -> float:
    """Vertical cross-section profile factor relative to HALF_WIDTH (0.89m)."""
    pts = (
        (0.24, 0.865),
        (0.32, 0.935),
        (0.46, 0.985),
        (0.68, 1.000),
        (0.95, 1.000),
        (1.00, 0.982),  # subtle tucked beltline crease
        (1.05, 0.994),
        (1.36, 0.952),
        (1.66, 0.902),
        (1.77, 0.874),  # rain gutter / roof eaves
    )
    if z <= pts[0][0]:
        return pts[0][1]
    if z >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        z0, s0 = pts[i]
        z1, s1 = pts[i + 1]
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return s0 + (s1 - s0) * t
    return 1.0


def front_y_at(nx: float, z: float) -> float:
    """Y coordinate on the curved split-nose front face (nx in [-1, 1])."""
    # Longitudinal nose profile at centerline (nx = 0)
    if z <= 1.00:
        # Lower apron curves out proudly to z=0.80 then tucks slightly into beltline
        pts = (
            (0.25, -1.960),
            (0.36, -2.040),
            (0.55, -2.095),
            (0.80, -2.122),
            (1.00, -2.095),
        )
    else:
        # Raked split windshield -> forehead visor brow -> roof transition
        pts = (
            (1.00, -2.095),
            (1.08, -2.045),
            (1.38, -1.840),
            (1.66, -1.630),
            (1.77, -1.535),
            (1.86, -1.390),
            (1.94, -1.160),
        )
    y_center = pts[-1][1]
    if z <= pts[0][0]:
        y_center = pts[0][1]
    else:
        for i in range(len(pts) - 1):
            z0, y0 = pts[i]
            z1, y1 = pts[i + 1]
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0)
                y_center = y0 + (y1 - y0) * t
                break

    # Wrap-around curvature from centerline to front corners
    curve_back = 0.135 * (nx * nx) + 0.045 * (abs(nx) ** 4)
    if z > 1.00:
        # Windshield sweeps slightly deeper at corners
        curve_back *= 1.0 + 0.18 * _clamp((z - 1.00) / 0.70, 0.0, 1.0)
    return y_center + curve_back


def rear_y_at(nx: float, z: float) -> float:
    """Y coordinate on the gently rounded rear tail (nx in [-1, 1])."""
    if z <= 1.00:
        pts = (
            (0.25, 1.985),
            (0.40, 2.045),
            (0.68, 2.078),
            (1.00, 2.075),
        )
    else:
        pts = (
            (1.00, 2.075),
            (1.12, 2.062),
            (1.66, 1.985),
            (1.77, 1.950),
            (1.88, 1.855),
            (1.94, 1.700),
        )
    y_center = pts[-1][1]
    if z <= pts[0][0]:
        y_center = pts[0][1]
    else:
        for i in range(len(pts) - 1):
            z0, y0 = pts[i]
            z1, y1 = pts[i + 1]
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0)
                y_center = y0 + (y1 - y0) * t
                break

    curve_fwd = 0.085 * (nx * nx) + 0.035 * (abs(nx) ** 4)
    return y_center - curve_fwd


def side_x_at(y: float, z: float) -> float:
    """Half-width X along the side flanks, tapering smoothly at nose and tail corners."""
    w = HALF_WIDTH * x_scale_for_z(z)
    # Subtle corner plan-view rounding at front & rear
    if y < -1.55:
        t = _smoothstep(-1.55, -2.02, y)
        w *= 1.0 - 0.075 * t
    elif y > 1.55:
        t = _smoothstep(1.55, 2.00, y)
        w *= 1.0 - 0.060 * t
    return w


def arch_bottom_z(y: float) -> float:
    """Bottom Z height along side sill, curving cleanly over front and rear wheel arches."""
    for ay in (FRONT_AXLE_Y, REAR_AXLE_Y):
        dy = y - ay
        if abs(dy) < ARCH_RADIUS - 1e-4:
            return 0.340 + math.sqrt(max(0.0, ARCH_RADIUS * ARCH_RADIUS - dy * dy))
    return ROCKER_Z


def roof_dome_z(x: float, y: float) -> float:
    """Parabolic domed roof height between drip rails (z~1.77) and center crown (z~1.98)."""
    w_eaves = max(side_x_at(y, DRIP_Z), 0.25)
    nx = _clamp(abs(x) / w_eaves, 0.0, 1.0)
    crown = ROOF_PEAK_Z - DRIP_Z
    # Longitudinal crown drop near forehead and tail
    y_drop = 0.0
    if y < -1.15:
        y_drop = 0.055 * _smoothstep(-1.15, -1.52, y)
    elif y > 1.50:
        y_drop = 0.050 * _smoothstep(1.50, 1.94, y)
    return DRIP_Z + (crown - y_drop) * (1.0 - nx ** 2.15)


# ---------------------------------------------------------------------------
# Mesh & Object Helpers
# ---------------------------------------------------------------------------


def make_mesh_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material | None = None, parent=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def set_crease(mesh: bpy.types.Mesh, edges, value: float) -> None:
    attr = mesh.attributes.get("crease_edge")
    if attr is None:
        attr = mesh.attributes.new(name="crease_edge", type="FLOAT", domain="EDGE")
    for e in edges:
        attr.data[e.index].value = value


def add_tube_along_points(
    name: str,
    points: list[tuple[float, float, float]],
    radius: float,
    mat: bpy.types.Material,
    parent=None,
    segments: int = 12,
    closed: bool = False,
    subsurf_levels: int = 1,
) -> bpy.types.Object:
    """Create a smooth tubular mesh along a 3D polyline using parallel-transport frames."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    n = len(pts)
    rings = []

    prev_t = None
    prev_n = None
    for i in range(n):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        else:
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == n - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()

        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            n_vec = t.cross(ref).normalized()
        else:
            rot = prev_t.rotation_difference(t)
            n_vec = (rot @ prev_n).normalized()
            n_vec = (n_vec - t * n_vec.dot(t)).normalized()
        b_vec = t.cross(n_vec).normalized()
        prev_t = t
        prev_n = n_vec

        ring = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            pos = pts[i] + (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * radius
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    ring_count = n if closed else n - 1
    for i in range(ring_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % n]
        for s in range(segments):
            s_next = (s + 1) % segments
            bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))

    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    obj = make_mesh_obj(name, bm, mat, parent=parent)
    if subsurf_levels > 0:
        pbr.add_smooth_subsurf(obj, levels=subsurf_levels, render_levels=subsurf_levels)
    return obj


# ---------------------------------------------------------------------------
# Procedural Textures & Materials
# ---------------------------------------------------------------------------


def build_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}

    # 1. Coastal Teal (#437572) via tex_coastal_patina + delicate rocker/wheel-lip rust patina
    teal_base_img = pbr.tex_coastal_patina(
        "CoastalTeal_Base",
        base_rgb=(0.263, 0.459, 0.447),
        rust_rgb=(0.36, 0.15, 0.08),
        rust_amount=0.11,
        seed=74,
    )
    # Read pixel buffer to modulate subtle rocker/wheel-lip salt & rust along v < 0.24
    sz = teal_base_img.size[0]
    buf = np.empty(sz * sz * 4, dtype=np.float32)
    teal_base_img.pixels.foreach_get(buf)
    arr = np.flipud(buf.reshape((sz, sz, 4))).copy()  # top-to-bottom RGB[0..1]

    u, v = pbr._uv_grid(sz)
    # Keep upper 75% clean coastal teal (#437572); concentrate salt & rust patina around rockers/wheel lips (v < 0.24)
    rocker_zone = 1.0 - pbr._smoothstep(0.03, 0.23, v)
    patina_noise = pbr._fbm(u, v, base_freq=11, octaves=4, seed=91)
    fine_noise = pbr._fbm(u, v, base_freq=26, octaves=3, seed=93)
    rust_bloom = pbr._smoothstep(0.46, 0.76, patina_noise * 0.7 + fine_noise * 0.3) * rocker_zone
    salt_dust = pbr._smoothstep(0.52, 0.84, pbr._fbm(u * 2.0, v, base_freq=14, octaves=3, seed=92)) * (
        1.0 - pbr._smoothstep(0.05, 0.32, v)
    )

    # Clean faded coastal teal (#437572) base with subtle vertical rain-wash variation
    teal_srgb = np.array([0.263, 0.459, 0.447], dtype=np.float32)
    wash = pbr._fbm(u * 2.2, v * 0.5, base_freq=6, octaves=3, seed=75)
    clean_teal = teal_srgb[None, None, :] * (0.93 + 0.13 * wash[..., None]) + 0.025 * pbr._smoothstep(0.4, 0.85, wash)[..., None]

    rust_col = np.array([0.34, 0.14, 0.07], dtype=np.float32)
    salt_col = np.array([0.72, 0.75, 0.74], dtype=np.float32)
    # Blend only tiny hint of base patina on upper panel, full coastal patina on rockers/lips
    rgb = pbr._mix_rgb(clean_teal, arr[..., :3], 0.12 + 0.55 * rocker_zone)
    rgb = pbr._mix_rgb(rgb, rust_col, rust_bloom * 0.72)
    rgb = pbr._mix_rgb(rgb, salt_col, salt_dust * 0.24)

    rough = 0.34 + 0.07 * wash + 0.46 * rust_bloom + 0.18 * salt_dust
    teal_color = pbr.make_image("CoastalTeal_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB")
    teal_rough = pbr.make_image(
        "CoastalTeal_Rough",
        pbr._gray_to_rgba_u8(np.clip(rough, 0.25, 0.90)),
        colorspace="Non-Color",
    )
    bpy.data.images.remove(teal_base_img, do_unlink=True)

    mats["teal"] = pbr.make_pbr_material(
        "Mat_CoastalTeal",
        metallic=0.04,
        roughness=0.38,
        coat_weight=0.35,
        coat_roughness=0.22,
        color_img=teal_color,
        rough_img=teal_rough,
        bump_img=teal_rough,
        bump_strength=0.06,
    )

    # 2. Sun-Bleached Vintage Cream (#e0d7c3)
    cream_img = pbr.tex_coastal_patina(
        "VintageCream_Color",
        base_rgb=(0.878, 0.843, 0.765),
        rust_rgb=(0.56, 0.44, 0.30),
        rust_amount=0.025,
        seed=19,
    )
    mats["cream"] = pbr.make_pbr_material(
        "Mat_VintageCream",
        metallic=0.02,
        roughness=0.34,
        coat_weight=0.38,
        coat_roughness=0.18,
        color_img=cream_img,
    )

    # 3. Chrome & Brushed Aluminum
    mats["chrome"] = pbr.make_pbr_material(
        "Mat_Chrome",
        base_color=(0.88, 0.90, 0.92, 1.0),
        metallic=1.0,
        roughness=0.06,
        coat_weight=0.25,
        coat_roughness=0.04,
    )
    mats["aluminum"] = pbr.make_pbr_material(
        "Mat_BrushedAluminum",
        base_color=(0.72, 0.74, 0.76, 1.0),
        metallic=0.92,
        roughness=0.26,
    )

    # 4. Rubber Trim, Underbody, Wheel-Wells
    mats["rubber"] = pbr.make_pbr_material(
        "Mat_RubberGasket",
        base_color=(0.028, 0.030, 0.034, 1.0),
        metallic=0.0,
        roughness=0.72,
    )
    mats["underbody"] = pbr.make_pbr_material(
        "Mat_UnderbodyDark",
        base_color=(0.022, 0.024, 0.026, 1.0),
        metallic=0.15,
        roughness=0.82,
    )

    # 5. Tire Tread & Whitewall & Painted Cream Rim
    tire_col, tire_rgh = pbr.tex_rubber_tread("VanTireTread", seed=40)
    mats["tire"] = pbr.make_pbr_material(
        "Mat_TireTread",
        metallic=0.0,
        roughness=0.78,
        color_img=tire_col,
        rough_img=tire_rgh,
        bump_img=tire_rgh,
        bump_strength=0.24,
        uv_scale=(1.0, 3.0),
    )
    mats["whitewall"] = pbr.make_pbr_material(
        "Mat_Whitewall",
        base_color=(0.78, 0.75, 0.67, 1.0),
        metallic=0.0,
        roughness=0.52,
    )
    mats["wheel_cream"] = pbr.make_pbr_material(
        "Mat_WheelCream",
        base_color=(0.74, 0.68, 0.55, 1.0),
        metallic=0.05,
        roughness=0.34,
        coat_weight=0.30,
        coat_roughness=0.18,
    )

    # 6. Tinted Safety Glass & Headlight/Taillight Optics
    mats["glass"] = pbr.make_pbr_material(
        "Mat_TintedGlass",
        base_color=(0.62, 0.74, 0.72, 1.0),
        metallic=0.0,
        roughness=0.05,
        coat_weight=0.85,
        coat_roughness=0.03,
        ior=1.52,
        alpha=0.28,
    )
    mats["mirror_glass"] = pbr.make_pbr_material(
        "Mat_MirrorGlass",
        base_color=(0.86, 0.88, 0.90, 1.0),
        metallic=1.0,
        roughness=0.02,
    )
    mats["headlight_lens"] = pbr.make_pbr_material(
        "Mat_HeadlightLens",
        base_color=(0.94, 0.96, 0.98, 1.0),
        metallic=0.0,
        roughness=0.04,
        coat_weight=0.90,
        coat_roughness=0.02,
        ior=1.50,
        alpha=0.22,
    )
    mats["reflector"] = pbr.make_pbr_material(
        "Mat_Reflector",
        base_color=(0.90, 0.88, 0.84, 1.0),
        metallic=1.0,
        roughness=0.10,
    )
    mats["bulb_warm"] = pbr.make_pbr_material(
        "Mat_BulbWarm",
        base_color=(1.0, 0.92, 0.74, 1.0),
        roughness=0.15,
        emission_color=(1.0, 0.88, 0.62, 1.0),
        emission_strength=1.4,
    )
    mats["amber_lens"] = pbr.make_pbr_material(
        "Mat_AmberLens",
        base_color=(0.92, 0.34, 0.01, 1.0),
        roughness=0.14,
        coat_weight=0.70,
        coat_roughness=0.05,
        emission_color=(0.95, 0.38, 0.02, 1.0),
        emission_strength=0.18,
    )
    mats["ruby_lens"] = pbr.make_pbr_material(
        "Mat_RubyLens",
        base_color=(0.56, 0.015, 0.025, 1.0),
        roughness=0.12,
        coat_weight=0.75,
        coat_roughness=0.04,
        emission_color=(0.65, 0.02, 0.03, 1.0),
        emission_strength=0.15,
    )

    # 7. License Plate 917-MAR PACIFIC
    plate_img = pbr.tex_license_plate(
        "Plate_917MAR",
        text="917-MAR",
        bg_rgb=(0.94, 0.91, 0.82),
        fg_rgb=(0.07, 0.15, 0.28),
        header="PACIFIC",
    )
    mats["plate"] = pbr.make_pbr_material(
        "Mat_LicensePlate",
        metallic=0.35,
        roughness=0.34,
        coat_weight=0.22,
        color_img=plate_img,
    )

    # 8. Roof Rack Wood Slats, Canvas Tarp, Leather Straps, Guitar Case
    wood_col, wood_rgh = pbr.tex_wood_lacquer(
        "RackWood",
        center_rgb=(0.54, 0.32, 0.15),
        edge_rgb=(0.28, 0.14, 0.06),
        seed=30,
    )
    mats["wood"] = pbr.make_pbr_material(
        "Mat_RackWood",
        roughness=0.28,
        coat_weight=0.25,
        color_img=wood_col,
        rough_img=wood_rgh,
        bump_img=wood_rgh,
        bump_strength=0.08,
    )
    canvas_col, canvas_rgh = pbr.tex_wool_suit(
        "CanvasTarp",
        base_rgb=(0.37, 0.39, 0.29),
        herringbone=False,
        seed=55,
    )
    mats["canvas"] = pbr.make_pbr_material(
        "Mat_CanvasTarp",
        roughness=0.86,
        color_img=canvas_col,
        rough_img=canvas_rgh,
        bump_img=canvas_rgh,
        bump_strength=0.14,
        uv_scale=(2.0, 2.0),
    )
    gcase_col, gcase_rgh = pbr.tex_leather(
        "GuitarCase",
        base_rgb=(0.26, 0.14, 0.07),
        grain_scale=28.0,
        worn=0.35,
        seed=61,
    )
    mats["guitar_case"] = pbr.make_pbr_material(
        "Mat_GuitarCase",
        roughness=0.58,
        color_img=gcase_col,
        rough_img=gcase_rgh,
        bump_img=gcase_rgh,
        bump_strength=0.16,
    )
    strap_col, strap_rgh = pbr.tex_leather(
        "LeatherStrap",
        base_rgb=(0.13, 0.06, 0.03),
        grain_scale=18.0,
        worn=0.25,
        seed=62,
    )
    mats["strap"] = pbr.make_pbr_material(
        "Mat_LeatherStrap",
        roughness=0.52,
        color_img=strap_col,
        rough_img=strap_rgh,
    )
    mats["brass"] = pbr.make_pbr_material(
        "Mat_AgedBrass",
        base_color=(0.70, 0.50, 0.18, 1.0),
        metallic=0.95,
        roughness=0.26,
    )

    # 9. Interior Materials
    plaid_col, plaid_rgh = pbr.tex_flannel_plaid(
        "CamperPlaid",
        base_rgb=(0.70, 0.54, 0.32),
        stripe_rgb=(0.22, 0.42, 0.40),
        accent_rgb=(0.64, 0.24, 0.14),
        seed=77,
    )
    mats["plaid"] = pbr.make_pbr_material(
        "Mat_CamperPlaid",
        roughness=0.84,
        color_img=plaid_col,
        rough_img=plaid_rgh,
        uv_scale=(3.0, 3.0),
    )
    vinyl_col, vinyl_rgh = pbr.tex_leather(
        "TanVinyl",
        base_rgb=(0.50, 0.32, 0.18),
        grain_scale=30.0,
        worn=0.15,
        seed=78,
    )
    mats["tan_vinyl"] = pbr.make_pbr_material(
        "Mat_TanVinyl",
        roughness=0.48,
        color_img=vinyl_col,
        rough_img=vinyl_rgh,
    )
    mats["ivory"] = pbr.make_pbr_material(
        "Mat_IvoryBakelite",
        base_color=(0.76, 0.72, 0.62, 1.0),
        roughness=0.20,
        coat_weight=0.45,
    )
    mats["interior_wall"] = pbr.make_pbr_material(
        "Mat_InteriorWall",
        base_color=(0.58, 0.54, 0.46, 1.0),
        roughness=0.75,
    )
    mats["dash_dark"] = pbr.make_pbr_material(
        "Mat_DashDark",
        base_color=(0.08, 0.09, 0.10, 1.0),
        roughness=0.58,
    )
    mats["gauge_face"] = pbr.make_pbr_material(
        "Mat_GaugeFace",
        base_color=(0.82, 0.80, 0.72, 1.0),
        roughness=0.25,
        emission_color=(0.95, 0.86, 0.65, 1.0),
        emission_strength=0.18,
    )
    mats["charm_teal"] = pbr.make_pbr_material(
        "Mat_CharmTeal",
        base_color=(0.18, 0.56, 0.54, 1.0),
        roughness=0.45,
    )

    return mats


# ---------------------------------------------------------------------------
# Lower Body Shell (Teal + Flared Wheel Arches + Recessed Headlights + Ribs)
# ---------------------------------------------------------------------------


def _perimeter_stations() -> list[tuple[str, float, float]]:
    """Return ordered CCW perimeter stations: (zone, param_a, param_b).

    - Front arc: ('F', nx in [-1, 1], 0.0)
    - Left side (+X): ('L', y, 0.0)
    - Rear arc: ('R', nx in [1, -1], 0.0)
    - Right side (-X): ('S', y, 0.0)
    """
    pts: list[tuple[str, float, float]] = []

    # Front arc: x goes from -1 -> +1 (dense around headlight centers nx=+-0.64)
    front_nxs = [
        -1.00, -0.88, -0.78, -0.70, -0.64, -0.58, -0.50, -0.38, -0.24, -0.12,
        0.00,
        0.12, 0.24, 0.38, 0.50, 0.58, 0.64, 0.70, 0.78, 0.88, 1.00,
    ]
    for nx in front_nxs:
        pts.append(("F", nx, 0.0))

    # Build one side's Y stations from front corner (-1.92) to rear corner (+1.92)
    def _side_ys() -> list[float]:
        ys = [-1.90, -1.78, -1.68]
        # Front wheel arch: 13 angular steps from front (-1.645) to rear (-0.835)
        for k in range(13):
            ang = math.pi * k / 12.0
            ys.append(FRONT_AXLE_Y - ARCH_RADIUS * math.cos(ang))
        # Mid body between arches (includes B-pillar at -0.80, cargo door seam at +0.44)
        ys.extend([-0.74, -0.55, -0.35, -0.15, 0.05, 0.25, 0.44, 0.62, 0.78])
        # Rear wheel arch: 13 angular steps from front (+0.815) to rear (+1.625)
        for k in range(13):
            ang = math.pi * k / 12.0
            ys.append(REAR_AXLE_Y - ARCH_RADIUS * math.cos(ang))
        ys.extend([1.72, 1.82, 1.92])
        return ys

    side_ys = _side_ys()
    # Left side (+X) going front -> rear
    for y in side_ys:
        pts.append(("L", y, 0.0))

    # Rear arc: nx goes +1 -> -1
    rear_nxs = [-nx for nx in front_nxs]
    for nx in rear_nxs:
        pts.append(("R", nx, 0.0))

    # Right side (-X) going rear -> front
    for y in reversed(side_ys):
        pts.append(("S", y, 0.0))

    return pts


def _eval_station_xy(zone: str, param: float, z: float) -> tuple[float, float]:
    if zone == "F":
        nx = param
        y = front_y_at(nx, z)
        x = nx * side_x_at(y, z)
        return x, y
    if zone == "R":
        nx = param
        y = rear_y_at(nx, z)
        x = nx * side_x_at(y, z)
        return x, y

    # Side flanks ("L" = +X, "S" = -X): rake front A-pillar & rear D-pillar smoothly above beltline!
    y = param
    if z > BELTLINE_Z:
        if y < -1.26:
            delta_f = front_y_at(1.0, z) - front_y_at(1.0, BELTLINE_Z)
            w_f = _smoothstep(-1.26, -1.86, y)
            y += delta_f * w_f
        elif y > 1.50:
            delta_r = rear_y_at(1.0, z) - rear_y_at(1.0, BELTLINE_Z)
            w_r = _smoothstep(1.50, 1.90, y)
            y += delta_r * w_r

    if zone == "L":
        return side_x_at(y, z), y
    return -side_x_at(y, z), y


def _in_wheel_arch(y: float) -> bool:
    return (abs(y - FRONT_AXLE_Y) < ARCH_RADIUS - 0.015) or (abs(y - REAR_AXLE_Y) < ARCH_RADIUS - 0.015)


def build_lower_body(mats: dict[str, bpy.types.Material], root) -> bpy.types.Object:
    """Build the sculpted lower coastal-teal body shell with flared wheel arches,
    horizontal embossed ribs, door shut-lines, and dark wheel-well inner tubs."""
    stations = _perimeter_stations()
    n_perim = len(stations)

    # Ring fractions t in [0..1] from bottom z_bot(s) to BELTLINE_Z (1.00)
    # Rings include tightly spaced heights for horizontal embossed body ribs!
    t_rings = [0.00, 0.06, 0.16, 0.30, 0.38, 0.44, 0.50, 0.58, 0.66, 0.78, 0.90, 0.96, 1.00]
    n_rings = len(t_rings)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    grid_verts = []
    ring_meta = []  # store (z, x, y, zone, param) for UV and crease lookup

    for r_idx, t in enumerate(t_rings):
        row = []
        row_meta = []
        for s_idx, (zone, param, _) in enumerate(stations):
            if zone in ("L", "S"):
                z_bot = arch_bottom_z(param)
            else:
                z_bot = ROCKER_Z

            z = z_bot + (BELTLINE_Z - z_bot) * t
            x, y = _eval_station_xy(zone, param, z)

            # Flared rolled wheel arch lip on lower two rings inside arch span
            if zone in ("L", "S") and _in_wheel_arch(y):
                sign_x = 1.0 if zone == "L" else -1.0
                if r_idx == 0:
                    x += sign_x * 0.022
                elif r_idx == 1:
                    x += sign_x * 0.016

            # Recessed circular headlight buckets on curved front nose (nx=+-0.64, z=0.675)
            if zone == "F":
                for h_sign in (-1.0, 1.0):
                    hx_ref = h_sign * 0.64 * side_x_at(front_y_at(h_sign * 0.64, 0.675), 0.675)
                    d_hl = math.sqrt((x - hx_ref) ** 2 + (z - 0.675) ** 2)
                    if d_hl < 0.125:
                        pocket = 1.0 - _smoothstep(0.060, 0.125, d_hl)
                        y += 0.042 * pocket

            # Horizontal embossed body ribs along straight side panels
            if zone in ("L", "S") and not _in_wheel_arch(y):
                sign_x = 1.0 if zone == "L" else -1.0
                if -0.76 <= y <= 0.78 or 1.66 <= y <= 1.88:
                    # Two subtle horizontal stamped ribs around z ~ 0.53 and z ~ 0.68
                    if abs(z - 0.53) < 0.032:
                        x += sign_x * 0.008 * (1.0 - abs(z - 0.53) / 0.032)
                    elif abs(z - 0.69) < 0.032:
                        x += sign_x * 0.007 * (1.0 - abs(z - 0.69) / 0.032)

            # Subtle recessed door shut-line channels on cab B-pillar (-0.74) & cargo door (+0.44)
            if zone in ("L", "S") and t > 0.08:
                sign_x = 1.0 if zone == "L" else -1.0
                if abs(y - (-0.74)) < 0.008:
                    x -= sign_x * 0.006
                if zone == "S" and abs(y - 0.44) < 0.008:
                    x -= sign_x * 0.006

            v = bm.verts.new((x, y, z))
            row.append(v)
            row_meta.append((z, x, y, zone, param))
        grid_verts.append(row)
        ring_meta.append(row_meta)

    teal_faces = []
    for r in range(n_rings - 1):
        for s in range(n_perim):
            s_next = (s + 1) % n_perim
            v00 = grid_verts[r][s]
            v10 = grid_verts[r][s_next]
            v11 = grid_verts[r + 1][s_next]
            v01 = grid_verts[r + 1][s]
            f = bm.faces.new((v00, v10, v11, v01))
            f.material_index = 0
            teal_faces.append(f)

    # Extrude wheel-arch bottom edges inward (-0.28m in X) to create dark sealed wheel wells!
    under_faces = []
    for side_zone, sign_x in (("L", 1.0), ("S", -1.0)):
        for ay in (FRONT_AXLE_Y, REAR_AXLE_Y):
            arch_indices = [
                i for i, (z, p, _) in enumerate(stations)
                if z == side_zone and abs(p - ay) <= ARCH_RADIUS + 0.01
            ]
            if not arch_indices:
                continue
            # Sort indices along perimeter order carefully (wrap-safe)
            # Build inner wheel-well arc vertices
            inner_rim = []
            outer_rim = [grid_verts[0][i] for i in arch_indices]
            for v_out in outer_rim:
                inner_rim.append(bm.verts.new((v_out.co.x - sign_x * 0.28, v_out.co.y, v_out.co.z)))

            for k in range(len(outer_rim) - 1):
                f = bm.faces.new((outer_rim[k], inner_rim[k], inner_rim[k + 1], outer_rim[k + 1]))
                f.material_index = 1
                under_faces.append(f)

            # Cap the inner wheel well face
            inner_center = bm.verts.new((outer_rim[0].co.x - sign_x * 0.28, ay, 0.36))
            for k in range(len(inner_rim) - 1):
                f = bm.faces.new((inner_rim[k], inner_center, inner_rim[k + 1]))
                f.material_index = 1
                under_faces.append(f)

    # Seal bottom underbody pan across rocker sills so low angles are 100% solid
    left_rocker = [i for i, (z, p, _) in enumerate(stations) if z == "L" and not _in_wheel_arch(p)]
    right_rocker = [i for i, (z, p, _) in enumerate(stations) if z == "S" and not _in_wheel_arch(p)]
    floor_verts_l = [grid_verts[0][i] for i in left_rocker]
    floor_verts_r = [grid_verts[0][i] for i in right_rocker]
    # Pair by nearest Y
    for k in range(len(floor_verts_l) - 1):
        v_l0 = floor_verts_l[k]
        v_l1 = floor_verts_l[k + 1]
        # Skip spanning across wheel arch gap
        if abs(v_l1.co.y - v_l0.co.y) > 0.35:
            continue
        v_r0 = min(floor_verts_r, key=lambda v: abs(v.co.y - v_l0.co.y))
        v_r1 = min(floor_verts_r, key=lambda v: abs(v.co.y - v_l1.co.y))
        if v_r0 != v_r1:
            f = bm.faces.new((v_l0, v_l1, v_r1, v_r0))
            f.material_index = 1
            under_faces.append(f)

    # Assign clean cylindrical/height UVs so v=0 is rocker/wheel-lip and v=1 is beltline
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            u_coord = (math.atan2(co.x, co.y) / (2.0 * math.pi) + 0.5) * 3.0
            v_coord = _clamp((co.z - ROCKER_Z) / (BELTLINE_Z - ROCKER_Z), 0.0, 1.0)
            loop[uv_layer].uv = (u_coord, v_coord)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Van_LowerBody")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new("Van_LowerBody", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = root
    obj.data.materials.append(mats["teal"])
    obj.data.materials.append(mats["underbody"])

    # Subtle crease along beltline top edge and wheel arch outer lip
    belt_edges = [
        e for e in mesh.edges
        if abs(mesh.vertices[e.vertices[0]].co.z - BELTLINE_Z) < 0.008
        and abs(mesh.vertices[e.vertices[1]].co.z - BELTLINE_Z) < 0.008
    ]
    set_crease(mesh, belt_edges, 0.55)

    pbr.add_smooth_subsurf(obj, levels=2, render_levels=2)
    return obj


# ---------------------------------------------------------------------------
# Upper Greenhouse + Roof Dome + Real Punched Windows (Cream)
# ---------------------------------------------------------------------------


def _upper_perimeter_with_bays() -> tuple[list[tuple[str, float, float]], set[int]]:
    """Return ordered perimeter stations for the upper greenhouse & which spans are PILLARS.

    Spans between station i and (i+1)%N that are in `pillar_spans` get vertical pillar quads
    bridged from window sill (1.06) to header (1.66). Open spans become real window cutouts!
    """
    # Stations: (zone, param, extra)
    pts: list[tuple[str, float, float]] = []
    pillar_spans: set[int] = set()

    def add_pt(zone: str, param: float, is_pillar_after: bool) -> None:
        idx = len(pts)
        pts.append((zone, param, 0.0))
        if is_pillar_after:
            pillar_spans.add(idx)

    # Front face (-X -> +X): A-pillar R -> Right Windshield -> Center Divider -> Left Windshield -> A-pillar L
    add_pt("F", -1.00, True)   # FR corner A-pillar
    add_pt("F", -0.84, False)  # Right windshield outer edge
    add_pt("F", -0.56, False)
    add_pt("F", -0.28, False)
    add_pt("F", -0.04, True)   # Center windshield divider pillar!
    add_pt("F", 0.04, False)   # Left windshield inner edge
    add_pt("F", 0.28, False)
    add_pt("F", 0.56, False)
    add_pt("F", 0.84, True)    # FL corner A-pillar
    add_pt("F", 1.00, True)    # FL corner wrap

    # Left side (+X, front -> rear): A-pillar corner -> Cab window -> B-pillar -> Mid -> C-pillar -> RearQ -> D-pillar
    add_pt("L", -1.84, True)   # FL A-pillar side flank
    add_pt("L", -1.64, False)  # Cab window front
    add_pt("L", -1.25, False)
    add_pt("L", -0.86, True)   # B-pillar!
    add_pt("L", -0.74, False)  # Mid window front
    add_pt("L", -0.35, False)
    add_pt("L", 0.02, False)
    add_pt("L", 0.36, True)    # C-pillar!
    add_pt("L", 0.48, False)   # Rear quarter window front
    add_pt("L", 0.88, False)
    add_pt("L", 1.26, False)
    add_pt("L", 1.58, True)    # RL D-pillar side flank
    add_pt("L", 1.88, True)    # RL rear corner

    # Rear face (+X -> -X): D-pillar RL -> Rear Hatch window -> D-pillar RR (symmetric 6 stations)
    add_pt("R", 0.82, False)   # Rear hatch window left
    add_pt("R", 0.46, False)
    add_pt("R", 0.14, False)
    add_pt("R", -0.14, False)
    add_pt("R", -0.46, False)
    add_pt("R", -0.82, True)   # RR corner D-pillar

    # Right side (-X, rear -> front): exact mirror of left side
    add_pt("S", 1.88, True)    # RR rear corner D-pillar
    add_pt("S", 1.58, False)   # Rear quarter window rear
    add_pt("S", 1.26, False)
    add_pt("S", 0.88, False)
    add_pt("S", 0.48, True)    # C-pillar!
    add_pt("S", 0.36, False)   # Mid cargo window rear
    add_pt("S", 0.02, False)
    add_pt("S", -0.35, False)
    add_pt("S", -0.74, True)   # B-pillar!
    add_pt("S", -0.86, False)  # Cab window rear
    add_pt("S", -1.25, False)
    add_pt("S", -1.64, True)   # FR A-pillar side flank
    add_pt("S", -1.84, True)   # connects back to ("F", -1.00)

    return pts, pillar_spans


def build_upper_greenhouse(mats: dict[str, bpy.types.Material], root) -> tuple[bpy.types.Object, list[list[Vector]]]:
    """Build the upper cream greenhouse + domed roof + real open window bays with jambs.

    Returns (obj, window_loops) where each window_loop is a 3D polygon loop of the window frame.
    """
    pts, pillar_spans = _upper_perimeter_with_bays()
    n = len(pts)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 1. Lower window-sill band: Z = 1.000, 1.030, 1.070
    sill_zs = [BELTLINE_Z, 1.030, 1.075]
    sill_rings = []
    for z in sill_zs:
        ring = []
        for zone, param, _ in pts:
            x, y = _eval_station_xy(zone, param, z)
            ring.append(bm.verts.new((x, y, z)))
        sill_rings.append(ring)

    for r in range(len(sill_zs) - 1):
        for i in range(n):
            inext = (i + 1) % n
            bm.faces.new((sill_rings[r][i], sill_rings[r][inext], sill_rings[r + 1][inext], sill_rings[r + 1][i]))

    # 2. Upper window-header band: Z = 1.655, 1.715, 1.770 (drip rail)
    hdr_zs = [1.655, 1.715, DRIP_Z]
    hdr_rings = []
    for z in hdr_zs:
        ring = []
        for zone, param, _ in pts:
            x, y = _eval_station_xy(zone, param, z)
            ring.append(bm.verts.new((x, y, z)))
        hdr_rings.append(ring)

    for r in range(len(hdr_zs) - 1):
        for i in range(n):
            inext = (i + 1) % n
            bm.faces.new((hdr_rings[r][i], hdr_rings[r][inext], hdr_rings[r + 1][inext], hdr_rings[r + 1][i]))

    # 3. Pillar columns bridging sill_rings[-1] (z=1.075) -> hdr_rings[0] (z=1.655)
    # Use 3 intermediate vertical rings for smooth curved A-pillar rake and side tumblehome
    mid_fracs = [0.25, 0.50, 0.75]
    pillar_mid_verts: dict[int, list[bmesh.types.BMVert]] = {}

    # Collect vertices needed for pillar boundary columns
    needed_cols = set()
    for i in pillar_spans:
        needed_cols.add(i)
        needed_cols.add((i + 1) % n)

    for col in sorted(needed_cols):
        zone, param, _ = pts[col]
        col_list = [sill_rings[-1][col]]
        for f in mid_fracs:
            z = 1.075 + (1.655 - 1.075) * f
            x, y = _eval_station_xy(zone, param, z)
            col_list.append(bm.verts.new((x, y, z)))
        col_list.append(hdr_rings[0][col])
        pillar_mid_verts[col] = col_list

    for i in sorted(pillar_spans):
        inext = (i + 1) % n
        c0 = pillar_mid_verts[i]
        c1 = pillar_mid_verts[inext]
        for k in range(len(c0) - 1):
            bm.faces.new((c0[k], c1[k], c1[k + 1], c0[k + 1]))

    # 4. Identify contiguous window bays, build inward 2.4 cm sheet-metal window jambs,
    #    and record outer perimeter coordinates for gaskets + glass!
    window_loops: list[list[Vector]] = []
    # Find open spans (i not in pillar_spans)
    visited = set()
    for start in range(n):
        if start in pillar_spans or start in visited:
            continue
        # Walk backward to true start of contiguous open bay
        s = start
        while (s - 1) % n not in pillar_spans and (s - 1) % n != start:
            s = (s - 1) % n
        bay_spans = []
        cur = s
        while cur not in pillar_spans and cur not in visited:
            visited.add(cur)
            bay_spans.append(cur)
            cur = (cur + 1) % n

        # Ordered boundary verts around this window opening (CCW from outside)
        # Bottom edge: s -> end (sill_rings[-1]), Right pillar: upward, Top edge: end -> s (hdr_rings[0]), Left pillar: downward
        end_col = (bay_spans[-1] + 1) % n
        start_col = bay_spans[0]
        loop_verts = []
        for idx in bay_spans:
            loop_verts.append(sill_rings[-1][idx])
        loop_verts.append(sill_rings[-1][end_col])
        for v in pillar_mid_verts[end_col][1:-1]:
            loop_verts.append(v)
        loop_verts.append(hdr_rings[0][end_col])
        for idx in reversed(bay_spans):
            loop_verts.append(hdr_rings[0][idx])
        for v in reversed(pillar_mid_verts[start_col][1:-1]):
            loop_verts.append(v)

        window_loops.append([v.co.copy() for v in loop_verts])

        # Extrude inward 2.4 cm toward vehicle centerline for real window jamb thickness
        win_center = sum((v.co for v in loop_verts), Vector((0, 0, 0))) / len(loop_verts)
        inward_dir = Vector((-win_center.x, -win_center.y * 0.45, 0.0)).normalized()
        jamb_verts = [bm.verts.new(v.co + inward_dir * 0.024) for v in loop_verts]
        m = len(loop_verts)
        for k in range(m):
            kn = (k + 1) % m
            bm.faces.new((loop_verts[k], loop_verts[kn], jamb_verts[kn], jamb_verts[k]))

    # 5. Silky-smooth Domed Roof Cap via concentric elliptical inset rings from hdr_rings[-1]
    #    No narrow centerline poles or protruding front brow!
    outer_loop = hdr_rings[-1]
    y_spine_f = -1.08
    y_spine_r = 1.56
    dome_us = [0.18, 0.38, 0.58, 0.76, 0.90]
    dome_rings = [outer_loop]
    for u in dome_us:
        z_ring = DRIP_Z + (ROOF_PEAK_Z - DRIP_Z) * math.sin(u * math.pi * 0.5)
        u_y = 1.0 - (1.0 - u) ** 1.45
        ring = []
        for v_out in outer_loop:
            xo, yo = v_out.co.x, v_out.co.y
            xn = xo * (1.0 - u)
            if yo < y_spine_f:
                yn = yo + (y_spine_f - yo) * u_y
            elif yo > y_spine_r:
                yn = yo + (y_spine_r - yo) * u_y
            else:
                yn = yo
            ring.append(bm.verts.new((xn, yn, z_ring)))
        dome_rings.append(ring)

    for r in range(len(dome_rings) - 1):
        r0 = dome_rings[r]
        r1 = dome_rings[r + 1]
        for i in range(n):
            inext = (i + 1) % n
            bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))

    # Cap the final inner oval loop cleanly with an all-quad bridge across centerline X=0!
    # Notice pts is strictly bilaterally symmetric around front-center (idx 4/5) and rear-center (idx 25/26):
    # Right half (indices 4 down to 0, then 41 down to 26) <-> Left half (indices 5 up to 25)!
    inner_loop = dome_rings[-1]
    # Walk from front-center outward along left (+X) vs right (-X) to rear-center:
    # Left half: 5..25 (21 verts), Right half: 4,3,2,1,0, 41,40,...,26 (21 verts)
    left_chain = [inner_loop[i] for i in range(5, 26)]
    right_chain = [inner_loop[i] for i in (4, 3, 2, 1, 0)] + [inner_loop[i] for i in range(n - 1, 25, -1)]
    for k in range(len(left_chain) - 1):
        bm.faces.new((right_chain[k], left_chain[k], left_chain[k + 1], right_chain[k + 1]))

    # Subtle rain gutter drip rail lip around sides & rear (fades cleanly at front forehead!)
    gutter_outer = []
    for i, v in enumerate(outer_loop):
        zone, param, _ = pts[i]
        rad_xy = Vector((v.co.x, v.co.y, 0.0))
        if rad_xy.length > 1e-4:
            rad_xy.normalize()
        # Keep sides/rear crisp drip rail (13mm), fade down on front forehead so no duckbill
        if zone == "F":
            out_amt = 0.005 * abs(param)
        else:
            out_amt = 0.013
        gutter_outer.append(bm.verts.new((v.co.x + rad_xy.x * out_amt, v.co.y + rad_xy.y * out_amt, v.co.z - 0.003)))
    for i in range(n):
        inext = (i + 1) % n
        bm.faces.new((outer_loop[i], outer_loop[inext], gutter_outer[inext], gutter_outer[i]))

    # UV unwrap smoothly
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            u_coord = (math.atan2(co.x, co.y) / (2.0 * math.pi) + 0.5) * 3.0
            v_coord = _clamp((co.z - BELTLINE_Z) / (ROOF_PEAK_Z - BELTLINE_Z), 0.0, 1.0)
            loop[uv_layer].uv = (u_coord, v_coord)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Van_UpperGreenhouse")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new("Van_UpperGreenhouse", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = root
    obj.data.materials.append(mats["cream"])

    # Mild crease on beltline and drip rail edges so silhouette stays crisp under Subsurf
    crease_edges = []
    for e in mesh.edges:
        z0 = mesh.vertices[e.vertices[0]].co.z
        z1 = mesh.vertices[e.vertices[1]].co.z
        if (abs(z0 - BELTLINE_Z) < 0.008 and abs(z1 - BELTLINE_Z) < 0.008) or (
            abs(z0 - DRIP_Z) < 0.008 and abs(z1 - DRIP_Z) < 0.008
        ):
            crease_edges.append(e)
    set_crease(mesh, crease_edges, 0.50)

    pbr.add_smooth_subsurf(obj, levels=2, render_levels=2)
    return obj, window_loops


# ---------------------------------------------------------------------------
# Window Gaskets & Tinted Glass Panes + Sliding Vent Dividers
# ---------------------------------------------------------------------------


def build_windows_and_gaskets(
    window_loops: list[list[Vector]],
    mats: dict[str, bpy.types.Material],
    root,
) -> None:
    """Create black rubber gaskets and curved tinted glass panes inside every window bay."""
    bm_gasket = bmesh.new()
    bm_glass = bmesh.new()

    for loop_pts in window_loops:
        m = len(loop_pts)
        center = sum(loop_pts, Vector((0, 0, 0))) / m
        inward_dir = Vector((-center.x, -center.y * 0.45, 0.0)).normalized()

        # Rubber gasket collar: outer rim hugging jamb, inner rim offset toward window center
        outer_front = []
        outer_back = []
        inner_front = []
        inner_back = []
        for p in loop_pts:
            to_c = (center - p).normalized()
            p_mid = p + inward_dir * 0.008
            outer_front.append(bm_gasket.verts.new(p_mid - inward_dir * 0.011))
            outer_back.append(bm_gasket.verts.new(p_mid + inward_dir * 0.014))
            inner_front.append(bm_gasket.verts.new(p_mid - inward_dir * 0.009 + to_c * 0.022))
            inner_back.append(bm_gasket.verts.new(p_mid + inward_dir * 0.012 + to_c * 0.022))

        for k in range(m):
            kn = (k + 1) % m
            bm_gasket.faces.new((outer_front[k], outer_front[kn], inner_front[kn], inner_front[k]))
            bm_gasket.faces.new((inner_back[k], inner_back[kn], outer_back[kn], outer_back[k]))
            bm_gasket.faces.new((inner_front[k], inner_front[kn], inner_back[kn], inner_back[k]))

        # Curved glass pane sitting neatly inside the gasket groove
        glass_rim = [bm_glass.verts.new(p + inward_dir * 0.010 + (center - p).normalized() * 0.018) for p in loop_pts]
        # Give gentle convex surface curve via center vertex slightly pushed outward
        glass_c = bm_glass.verts.new(center + inward_dir * 0.004)
        for k in range(m):
            kn = (k + 1) % m
            bm_glass.faces.new((glass_rim[k], glass_rim[kn], glass_c))

    gasket_obj = make_mesh_obj("Van_WindowGaskets", bm_gasket, mats["rubber"], parent=root)
    pbr.add_smooth_subsurf(gasket_obj, levels=1, render_levels=1)

    glass_obj = make_mesh_obj("Van_WindowGlass", bm_glass, mats["glass"], parent=root)
    pbr.add_smooth_subsurf(glass_obj, levels=1, render_levels=1)

    # Cab door sliding quarter-vent chrome/rubber divider bars (left & right doors, raked cleanly behind A-pillar)
    for sign_x in (1.0, -1.0):
        pts_bar = []
        for f in range(5):
            z = 1.075 + (1.655 - 1.075) * (f / 4.0)
            y = -1.36 + 0.14 * (f / 4.0)
            x = sign_x * (side_x_at(y, z) - 0.014)
            pts_bar.append((x, y, z))
        add_tube_along_points(
            f"Van_CabVentBar_{'L' if sign_x > 0 else 'R'}",
            pts_bar,
            radius=0.0075,
            mat=mats["chrome"],
            parent=root,
            segments=8,
            subsurf_levels=0,
        )

    # Mid camper window horizontal sliding bar on driver side (+X)
    pts_mid = []
    for f in range(5):
        y = -0.74 + (0.36 - (-0.74)) * (f / 4.0)
        z = 1.38
        x = side_x_at(y, z) - 0.014
        pts_mid.append((x, y, z))
    add_tube_along_points(
        "Van_MidSliderBar_L",
        pts_mid,
        radius=0.007,
        mat=mats["aluminum"],
        parent=root,
        segments=8,
        subsurf_levels=0,
    )


# ---------------------------------------------------------------------------
# Nose Details: Sculpted V-Chevron, Chrome Emblem, Recessed Headlights,
# Turn Indicators, Wipers, License Plate, Beltline Trim, Taillights, Louvers
# ---------------------------------------------------------------------------


def build_front_v_chevron_and_emblem(mats: dict[str, bpy.types.Material], root) -> None:
    """Raised sculpted V-chevron nose panel + chrome round front emblem."""
    # V-chevron spans from beltline corners (nx = +-0.52, z = 1.00) down to nose apex (nx = 0, z = 0.44)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Sample horizontal rows from apex z=0.45 up to beltline z=1.00
    rows_z = [0.45, 0.54, 0.64, 0.74, 0.84, 0.93, 1.00]
    cols_u = [-1.0, -0.65, -0.32, 0.0, 0.32, 0.65, 1.0]

    front_grid = []
    back_grid = []
    for r_i, z in enumerate(rows_z):
        t = (z - 0.45) / (1.00 - 0.45)
        max_nx = 0.08 + 0.44 * (t ** 0.88)
        f_row = []
        b_row = []
        for u in cols_u:
            nx = u * max_nx
            y_surf = front_y_at(nx, z)
            x_surf = nx * side_x_at(y_surf, z)
            # Proud sheet-metal press (~1.3cm forward in center, tapering softly at edges)
            edge_taper = 1.0 - 0.35 * (u * u)
            proud = 0.014 * edge_taper
            f_row.append(bm.verts.new((x_surf, y_surf - proud, z)))
            b_row.append(bm.verts.new((x_surf, y_surf + 0.004, z)))
        front_grid.append(f_row)
        back_grid.append(b_row)

    nr = len(rows_z)
    nc = len(cols_u)
    for r in range(nr - 1):
        for c in range(nc - 1):
            bm.faces.new((front_grid[r][c], front_grid[r][c + 1], front_grid[r + 1][c + 1], front_grid[r + 1][c]))
            bm.faces.new((back_grid[r][c + 1], back_grid[r][c], back_grid[r + 1][c], back_grid[r + 1][c + 1]))

    # Stitch outer rim of V-chevron
    for c in range(nc - 1):
        bm.faces.new((back_grid[0][c], back_grid[0][c + 1], front_grid[0][c + 1], front_grid[0][c]))
        bm.faces.new((front_grid[-1][c], front_grid[-1][c + 1], back_grid[-1][c + 1], back_grid[-1][c]))
    for r in range(nr - 1):
        bm.faces.new((front_grid[r][0], front_grid[r + 1][0], back_grid[r + 1][0], back_grid[r][0]))
        bm.faces.new((back_grid[r][-1], back_grid[r + 1][-1], front_grid[r + 1][-1], front_grid[r][-1]))

    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x + 0.5, (co.z - 0.45) / 0.55)

    v_obj = make_mesh_obj("Van_NoseVChevron", bm, mats["cream"], parent=root)
    pbr.add_smooth_subsurf(v_obj, levels=2, render_levels=2)

    # Raised chrome V-molding trim outlining the chevron
    v_trim_pts = []
    for k in range(13):
        u = -1.0 + 2.0 * (k / 12.0)
        z = 0.45 + 0.55 * abs(u)
        t = (z - 0.45) / 0.55
        max_nx = 0.08 + 0.44 * (t ** 0.88)
        nx = math.copysign(max_nx, u) if abs(u) > 0.05 else u * max_nx
        y_s = front_y_at(nx, z) - 0.011
        x_s = nx * side_x_at(y_s, z)
        v_trim_pts.append((x_s, y_s, z))
    add_tube_along_points("Van_NoseVTrim", v_trim_pts, radius=0.0065, mat=mats["chrome"], parent=root, segments=8)

    # Chrome Round Front Emblem at (x=0, z=0.80)
    em_z = 0.80
    em_y = front_y_at(0.0, em_z) - 0.018
    em_r = 0.112

    bm_em = bmesh.new()
    bmesh.ops.create_cone(
        bm_em,
        cap_ends=True,
        cap_tris=False,
        segments=32,
        radius1=em_r,
        radius2=em_r,
        depth=0.012,
        matrix=Matrix.Translation((0.0, em_y + 0.005, em_z)) @ Matrix.Rotation(math.radians(90), 4, "X"),
    )
    em_back = make_mesh_obj("Van_EmblemBacking", bm_em, mats["cream"], parent=root)
    pbr.add_smooth_subsurf(em_back, levels=1, render_levels=1)

    # Outer chrome ring
    ring_pts = []
    for k in range(32):
        ang = 2.0 * math.pi * k / 32.0
        ring_pts.append((em_r * math.cos(ang), em_y - 0.004, em_z + em_r * math.sin(ang)))
    add_tube_along_points("Van_EmblemRing", ring_pts, radius=0.009, mat=mats["chrome"], parent=root, segments=10, closed=True)

    # Iconic coastal W/wave crest bars inside the chrome emblem
    crest_paths = [
        [(-0.072, em_y - 0.005, em_z + 0.055), (-0.032, em_y - 0.005, em_z - 0.015), (0.0, em_y - 0.005, em_z + 0.030), (0.032, em_y - 0.005, em_z - 0.015), (0.072, em_y - 0.005, em_z + 0.055)],
        [(-0.055, em_y - 0.005, em_z - 0.025), (0.0, em_y - 0.005, em_z - 0.072), (0.055, em_y - 0.005, em_z - 0.025)],
    ]
    for idx, cpts in enumerate(crest_paths):
        add_tube_along_points(f"Van_EmblemBar_{idx}", cpts, radius=0.007, mat=mats["chrome"], parent=root, segments=8)


def build_headlights_and_indicators(mats: dict[str, bpy.types.Material], root) -> None:
    """Build recessed twin chrome-ring round headlights + amber lower turn indicators."""
    for side_label, sign_x in (("L", 1.0), ("R", -1.0)):
        nx = sign_x * 0.64
        hz = 0.675
        hy = front_y_at(nx, hz)
        hx = nx * side_x_at(hy, hz)
        # Toe-out slight normal orientation matching nose curve (~15 deg)
        toe_ang = -sign_x * math.radians(15.0)
        rot_m = Matrix.Rotation(toe_ang, 4, "Z")
        pos = Vector((hx, hy - 0.006, hz))

        # 1. Chrome outer bezel ring + recessed housing collar
        bm_bez = bmesh.new()
        segs = 28
        r_outer = 0.116
        r_inner = 0.094
        ring_front_out = []
        ring_front_in = []
        ring_back_out = []
        ring_back_in = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ca, sa = math.cos(a), math.sin(a)
            p_fo = rot_m @ Vector((r_outer * ca, -0.016, r_outer * sa)) + pos
            p_fi = rot_m @ Vector((r_inner * ca, -0.022, r_inner * sa)) + pos
            p_bo = rot_m @ Vector((r_outer * 1.03 * ca, 0.026, r_outer * 1.03 * sa)) + pos
            p_bi = rot_m @ Vector((r_inner * 0.96 * ca, 0.026, r_inner * 0.96 * sa)) + pos
            ring_front_out.append(bm_bez.verts.new(p_fo))
            ring_front_in.append(bm_bez.verts.new(p_fi))
            ring_back_out.append(bm_bez.verts.new(p_bo))
            ring_back_in.append(bm_bez.verts.new(p_bi))
        for s in range(segs):
            sn = (s + 1) % segs
            bm_bez.faces.new((ring_front_out[s], ring_front_out[sn], ring_front_in[sn], ring_front_in[s]))
            bm_bez.faces.new((ring_back_out[s], ring_back_out[sn], ring_front_out[sn], ring_front_out[s]))
            bm_bez.faces.new((ring_front_in[s], ring_front_in[sn], ring_back_in[sn], ring_back_in[s]))
        bez_obj = make_mesh_obj(f"Van_HeadlightBezel_{side_label}", bm_bez, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(bez_obj, levels=1, render_levels=1)

        # 2. Recessed parabolic chrome reflector bowl (opaque behind glass so teal body doesn't show through)
        bm_ref = bmesh.new()
        r_steps = [0.093, 0.072, 0.045, 0.020]
        y_steps = [-0.002, 0.012, 0.022, 0.026]
        ref_rings = []
        for rr, yy in zip(r_steps, y_steps):
            ring = []
            for s in range(segs):
                a = 2.0 * math.pi * s / segs
                p = rot_m @ Vector((rr * math.cos(a), yy, rr * math.sin(a))) + pos
                ring.append(bm_ref.verts.new(p))
            ref_rings.append(ring)
        for ri in range(len(ref_rings) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                bm_ref.faces.new((ref_rings[ri][s], ref_rings[ri][sn], ref_rings[ri + 1][sn], ref_rings[ri + 1][s]))
        c_v = bm_ref.verts.new(rot_m @ Vector((0.0, 0.028, 0.0)) + pos)
        for s in range(segs):
            sn = (s + 1) % segs
            bm_ref.faces.new((ref_rings[-1][s], ref_rings[-1][sn], c_v))
        ref_obj = make_mesh_obj(f"Van_HeadlightReflector_{side_label}", bm_ref, mats["reflector"], parent=root)
        pbr.add_smooth_subsurf(ref_obj, levels=1, render_levels=1)

        # 3. Warm incandescent bulb capsule at center of reflector
        bm_bulb = bmesh.new()
        bmesh.ops.create_uvsphere(bm_bulb, u_segments=14, v_segments=10, radius=0.018)
        for v in bm_bulb.verts:
            v.co = rot_m @ (v.co + Vector((0.0, 0.010, 0.0))) + pos
        make_mesh_obj(f"Van_HeadlightBulb_{side_label}", bm_bulb, mats["bulb_warm"], parent=root)

        # 4. Curved clear glass headlight lens
        bm_lens = bmesh.new()
        lens_ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            lens_ring.append(bm_lens.verts.new(rot_m @ Vector((0.092 * math.cos(a), -0.014, 0.092 * math.sin(a))) + pos))
        lens_mid = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            lens_mid.append(bm_lens.verts.new(rot_m @ Vector((0.048 * math.cos(a), -0.022, 0.048 * math.sin(a))) + pos))
        lens_c = bm_lens.verts.new(rot_m @ Vector((0.0, -0.026, 0.0)) + pos)
        for s in range(segs):
            sn = (s + 1) % segs
            bm_lens.faces.new((lens_ring[s], lens_ring[sn], lens_mid[sn], lens_mid[s]))
            bm_lens.faces.new((lens_mid[s], lens_mid[sn], lens_c))
        lens_obj = make_mesh_obj(f"Van_HeadlightLens_{side_label}", bm_lens, mats["headlight_lens"], parent=root)
        pbr.add_smooth_subsurf(lens_obj, levels=1, render_levels=1)

        # 5. Amber lower turn indicator (x = +-0.62, z = 0.45)
        tz = 0.455
        tnx = sign_x * 0.64
        ty = front_y_at(tnx, tz)
        tx = tnx * side_x_at(ty, tz)
        tpos = Vector((tx, ty - 0.004, tz))

        bm_tb = bmesh.new()
        bmesh.ops.create_cone(
            bm_tb,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=0.046,
            radius2=0.042,
            depth=0.022,
            matrix=Matrix.Translation(tpos) @ rot_m @ Matrix.Rotation(math.radians(90), 4, "X"),
        )
        tb_obj = make_mesh_obj(f"Van_TurnBezel_{side_label}", bm_tb, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(tb_obj, levels=1, render_levels=1)

        bm_tl = bmesh.new()
        bmesh.ops.create_uvsphere(bm_tl, u_segments=16, v_segments=12, radius=0.036)
        for v in bm_tl.verts:
            v.co.y *= 0.65
            v.co.x *= 1.15
            v.co = (rot_m @ v.co) + tpos + (rot_m @ Vector((0.0, -0.010, 0.0)))
        tl_obj = make_mesh_obj(f"Van_TurnLens_{side_label}", bm_tl, mats["amber_lens"], parent=root)
        pbr.add_smooth_subsurf(tl_obj, levels=1, render_levels=1)


def build_bumpers(mats: dict[str, bpy.types.Material], root) -> None:
    """Build curved wraparound front & rear chrome blade bumpers with over-riders & brackets."""
    for label, is_front in (("Front", True), ("Rear", False)):
        bm = bmesh.new()
        n_span = 25
        # Cross-section profile of classic stamped blade bumper (8 pts around C-profile)
        prof = [
            (0.015, 0.055),
            (-0.022, 0.052),
            (-0.038, 0.025),
            (-0.038, -0.025),
            (-0.022, -0.052),
            (0.015, -0.055),
            (0.015, -0.044),
            (0.015, 0.044),
        ]
        rings = []
        for i in range(n_span):
            u = -1.0 + 2.0 * (i / (n_span - 1))  # -1..+1
            x = u * 0.875
            if is_front:
                y_base = -2.175 + 0.140 * (u * u) + 0.125 * (abs(u) ** 5)
            else:
                y_base = 2.155 - 0.125 * (u * u) - 0.125 * (abs(u) ** 5)
            z_base = 0.365
            # Slight wraparound yaw angle at ends
            yaw = math.atan(0.32 * u) * (1.0 if is_front else -1.0)
            rot = Matrix.Rotation(yaw, 4, "Z")
            taper = 1.0 - 0.18 * (abs(u) ** 4)
            ring = []
            for dy, dz in prof:
                loc = Vector((0.0, dy if is_front else -dy, dz * taper))
                ring.append(bm.verts.new(Vector((x, y_base, z_base)) + (rot @ loc)))
            rings.append(ring)

        np_len = len(prof)
        for i in range(n_span - 1):
            for p in range(np_len):
                pn = (p + 1) % np_len
                bm.faces.new((rings[i][p], rings[i][pn], rings[i + 1][pn], rings[i + 1][p]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

        b_obj = make_mesh_obj(f"Van_Bumper_{label}", bm, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(b_obj, levels=1, render_levels=1)

        # Twin vertical chrome over-riders + rubber impact cushions + mounting brackets
        for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
            ox = sign_x * 0.45
            u = ox / 0.875
            oy = (-2.175 + 0.140 * u * u) if is_front else (2.155 - 0.125 * u * u)
            dir_y = -1.0 if is_front else 1.0

            bm_ov = bmesh.new()
            bmesh.ops.create_cube(bm_ov, size=1.0)
            for v in bm_ov.verts:
                v.co.x *= 0.052
                v.co.y *= 0.075
                v.co.z *= 0.215
                v.co += Vector((ox, oy + dir_y * 0.025, 0.395))
            ov_obj = make_mesh_obj(f"Van_BumperGuard_{label}_{side_s}", bm_ov, mats["chrome"], parent=root)
            pbr.add_smooth_subsurf(ov_obj, levels=2, render_levels=2)

            # Rubber impact pad on over-rider face
            bm_rp = bmesh.new()
            bmesh.ops.create_cube(bm_rp, size=1.0)
            for v in bm_rp.verts:
                v.co.x *= 0.036
                v.co.y *= 0.024
                v.co.z *= 0.165
                v.co += Vector((ox, oy + dir_y * 0.058, 0.395))
            rp_obj = make_mesh_obj(f"Van_BumperPad_{label}_{side_s}", bm_rp, mats["rubber"], parent=root)
            pbr.add_smooth_subsurf(rp_obj, levels=1, render_levels=1)

            # Steel mounting bracket connecting bumper cleanly to chassis valance
            bm_br = bmesh.new()
            bmesh.ops.create_cube(bm_br, size=1.0)
            for v in bm_br.verts:
                v.co.x *= 0.040
                v.co.y *= 0.240
                v.co.z *= 0.030
                v.co += Vector((ox, oy - dir_y * 0.11, 0.365))
            make_mesh_obj(f"Van_BumperBracket_{label}_{side_s}", bm_br, mats["underbody"], parent=root)


def build_exterior_trim_and_rear(mats: dict[str, bpy.types.Material], root) -> None:
    """Build beltline molding, wipers, mirrors, door handles, taillights, louvers, license plate, tailpipe."""
    # 1. Chrome Beltline Molding Strip along L, R, and Rear at Z=1.00 (terminating at V-chevron corners)
    for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
        pts_m = []
        # Start from V-chevron edge at front corner (nx=0.52) around to rear center
        for nx in (0.52, 0.68, 0.84, 0.98):
            y_s = front_y_at(sign_x * nx, BELTLINE_Z)
            x_s = sign_x * nx * side_x_at(y_s, BELTLINE_Z)
            pts_m.append((x_s * 1.004, y_s - 0.004, BELTLINE_Z))
        for y in (-1.80, -1.30, -0.80, -0.25, 0.35, 0.90, 1.45, 1.85):
            pts_m.append((sign_x * (side_x_at(y, BELTLINE_Z) + 0.005), y, BELTLINE_Z))
        for nx in (0.94, 0.72, 0.45, 0.18, 0.0):
            y_s = rear_y_at(sign_x * nx, BELTLINE_Z)
            x_s = sign_x * nx * side_x_at(y_s, BELTLINE_Z)
            pts_m.append((x_s * 1.004, y_s + 0.005, BELTLINE_Z))
        add_tube_along_points(f"Van_BeltMolding_{side_s}", pts_m, radius=0.008, mat=mats["chrome"], parent=root, segments=8)

    # 2. Slender Chrome Windshield Wipers (2 arms + rubber blades resting at lower windshield edge)
    for idx, nx_pivot in enumerate((-0.44, 0.12)):
        pz = 1.035
        py = front_y_at(nx_pivot, pz) - 0.012
        px = nx_pivot * side_x_at(py, pz)
        # Pivot boss
        bm_p = bmesh.new()
        bmesh.ops.create_cone(
            bm_p, cap_ends=True, segments=12, radius1=0.012, radius2=0.010, depth=0.018,
            matrix=Matrix.Translation((px, py, pz)) @ Matrix.Rotation(math.radians(65), 4, "X"),
        )
        make_mesh_obj(f"Van_WiperPivot_{idx}", bm_p, mats["chrome"], parent=root)

        # Wiper arm curving diagonally across bottom of windshield
        arm_pts = []
        for k in range(5):
            f = k / 4.0
            nx = nx_pivot + 0.32 * f
            z = 1.045 + 0.135 * f
            y = front_y_at(nx, z) - 0.016
            x = nx * side_x_at(y, z)
            arm_pts.append((x, y, z))
        add_tube_along_points(f"Van_WiperArm_{idx}", arm_pts, radius=0.0045, mat=mats["chrome"], parent=root, segments=6, subsurf_levels=0)

        # Rubber wiper blade
        blade_pts = []
        for k in range(4):
            f = k / 3.0
            nx = nx_pivot + 0.16 + 0.30 * f
            z = 1.13 + 0.065 * f
            y = front_y_at(nx, z) - 0.012
            x = nx * side_x_at(y, z)
            blade_pts.append((x, y, z))
        add_tube_along_points(f"Van_WiperBlade_{idx}", blade_pts, radius=0.0055, mat=mats["rubber"], parent=root, segments=6, subsurf_levels=0)

    # 3. Side Mirrors on Curved Chrome Arms + Door Handles
    for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
        # Door hinge mount on A-pillar below window sill
        my = -1.62
        mz = 1.04
        mx = sign_x * side_x_at(my, mz)
        arm_pts = [
            (mx - sign_x * 0.005, my, mz),
            (mx + sign_x * 0.065, my - 0.015, mz + 0.045),
            (mx + sign_x * 0.105, my - 0.025, mz + 0.110),
            (mx + sign_x * 0.112, my - 0.025, mz + 0.145),
        ]
        add_tube_along_points(f"Van_MirrorArm_{side_s}", arm_pts, radius=0.007, mat=mats["chrome"], parent=root, segments=8)

        # Chrome mirror head + reflective mirror face
        m_pos = Vector((mx + sign_x * 0.116, my - 0.020, mz + 0.170))
        bm_mh = bmesh.new()
        bmesh.ops.create_cube(bm_mh, size=1.0)
        for v in bm_mh.verts:
            v.co.x *= 0.125
            v.co.y *= 0.038
            v.co.z *= 0.088
            v.co += m_pos
        mh_obj = make_mesh_obj(f"Van_MirrorHousing_{side_s}", bm_mh, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(mh_obj, levels=2, render_levels=2)

        bm_mg = bmesh.new()
        bmesh.ops.create_cube(bm_mg, size=1.0)
        for v in bm_mg.verts:
            v.co.x *= 0.105
            v.co.y *= 0.008
            v.co.z *= 0.070
            v.co += m_pos + Vector((0.0, 0.018, 0.0))
        make_mesh_obj(f"Van_MirrorFace_{side_s}", bm_mg, mats["mirror_glass"], parent=root)

        # Front Cab Chrome Door Handle (just below beltline near B-pillar)
        hy = -0.82
        hz = 0.91
        hx = sign_x * (side_x_at(hy, hz) + 0.010)
        h_pts = [
            (hx - sign_x * 0.015, hy - 0.055, hz),
            (hx + sign_x * 0.014, hy - 0.045, hz),
            (hx + sign_x * 0.014, hy + 0.045, hz),
            (hx - sign_x * 0.015, hy + 0.055, hz),
        ]
        add_tube_along_points(f"Van_DoorHandle_{side_s}", h_pts, radius=0.009, mat=mats["chrome"], parent=root, segments=8)

    # Passenger-side (-X) Sliding Cargo Door Handle
    cy = 0.36
    cz = 0.91
    cx = -(side_x_at(cy, cz) + 0.010)
    add_tube_along_points(
        "Van_CargoHandle_R",
        [
            (cx + 0.015, cy - 0.045, cz),
            (cx - 0.014, cy - 0.035, cz),
            (cx - 0.014, cy + 0.035, cz),
            (cx + 0.015, cy + 0.045, cz),
        ],
        radius=0.0085,
        mat=mats["chrome"],
        parent=root,
        segments=8,
    )

    # 4. Stamped Rear Engine Cooling Louvers (left & right upper rear quarter flanks)
    for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
        for l_idx in range(6):
            lz = 0.66 + l_idx * 0.038
            ly0, ly1 = 1.68, 1.90
            lx0 = sign_x * (side_x_at(ly0, lz) + 0.005)
            lx1 = sign_x * (side_x_at(ly1, lz) + 0.005)
            add_tube_along_points(
                f"Van_Louver_{side_s}_{l_idx}",
                [(lx0, ly0, lz), (lx1, ly1, lz - 0.006)],
                radius=0.0055,
                mat=mats["teal"],
                parent=root,
                segments=6,
                subsurf_levels=0,
            )

    # 5. Ruby Taillights + Amber Top / Reverse Indicator Segment
    for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
        tnx = sign_x * 0.78
        tz = 0.62
        ty = rear_y_at(tnx, tz)
        tx = tnx * side_x_at(ty, tz)
        yaw = sign_x * math.radians(14.0)
        rot_t = Matrix.Rotation(yaw, 4, "Z")
        tpos = Vector((tx, ty + 0.014, tz))

        # Chrome bezel housing
        bm_tb = bmesh.new()
        bmesh.ops.create_cube(bm_tb, size=1.0)
        for v in bm_tb.verts:
            v.co.x *= 0.072
            v.co.y *= 0.032
            v.co.z *= 0.165
            v.co = (rot_t @ v.co) + tpos
        tb_obj = make_mesh_obj(f"Van_TailBezel_{side_s}", bm_tb, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(tb_obj, levels=2, render_levels=2)

        # Ruby main tail/brake lens
        bm_rl = bmesh.new()
        bmesh.ops.create_cube(bm_rl, size=1.0)
        for v in bm_rl.verts:
            v.co.x *= 0.050
            v.co.y *= 0.022
            v.co.z *= 0.105
            v.co = (rot_t @ (v.co + Vector((0.0, 0.012, -0.020)))) + tpos
        rl_obj = make_mesh_obj(f"Van_TailRuby_{side_s}", bm_rl, mats["ruby_lens"], parent=root)
        pbr.add_smooth_subsurf(rl_obj, levels=2, render_levels=2)

        # Amber top turn lens
        bm_al = bmesh.new()
        bmesh.ops.create_cube(bm_al, size=1.0)
        for v in bm_al.verts:
            v.co.x *= 0.048
            v.co.y *= 0.020
            v.co.z *= 0.040
            v.co = (rot_t @ (v.co + Vector((0.0, 0.012, 0.048)))) + tpos
        al_obj = make_mesh_obj(f"Van_TailAmber_{side_s}", bm_al, mats["amber_lens"], parent=root)
        pbr.add_smooth_subsurf(al_obj, levels=2, render_levels=2)

    # 6. Rear Engine Hatch Seam Frame, Chrome Hatch Handle, and 917-MAR PACIFIC License Plate
    # Hatch shut-line arch & chrome T-handle
    hz = 0.78
    hy = rear_y_at(0.0, hz) + 0.005
    hatch_pts = [
        (-0.50, rear_y_at(-0.56, 0.48) + 0.004, 0.48),
        (-0.50, rear_y_at(-0.56, 0.90) + 0.004, 0.90),
        (0.50, rear_y_at(0.56, 0.90) + 0.004, 0.90),
        (0.50, rear_y_at(0.56, 0.48) + 0.004, 0.48),
    ]
    add_tube_along_points("Van_EngineHatchSeam", hatch_pts, radius=0.004, mat=mats["underbody"], parent=root, segments=6, subsurf_levels=0)

    # Chrome license plate light brow & handle
    bm_hb = bmesh.new()
    bmesh.ops.create_cube(bm_hb, size=1.0)
    for v in bm_hb.verts:
        v.co.x *= 0.160
        v.co.y *= 0.030
        v.co.z *= 0.026
        v.co += Vector((0.0, rear_y_at(0.0, 0.90) + 0.016, 0.90))
    hb_obj = make_mesh_obj("Van_HatchLightBrow", bm_hb, mats["chrome"], parent=root)
    pbr.add_smooth_subsurf(hb_obj, levels=1, render_levels=1)

    # 917-MAR PACIFIC License Plate (31cm x 16cm)
    bm_pl = bmesh.new()
    uv_pl = bm_pl.loops.layers.uv.new("UVMap")
    pw, ph, pd = 0.155, 0.080, 0.006
    p_y = rear_y_at(0.0, 0.78) + 0.006
    # Front plate quad facing +Y
    v0 = bm_pl.verts.new((-pw, p_y + pd, hz - ph))
    v1 = bm_pl.verts.new((pw, p_y + pd, hz - ph))
    v2 = bm_pl.verts.new((pw, p_y + pd, hz + ph))
    v3 = bm_pl.verts.new((-pw, p_y + pd, hz + ph))
    b0 = bm_pl.verts.new((-pw, p_y - 0.002, hz - ph))
    b1 = bm_pl.verts.new((pw, p_y - 0.002, hz - ph))
    b2 = bm_pl.verts.new((pw, p_y - 0.002, hz + ph))
    b3 = bm_pl.verts.new((-pw, p_y - 0.002, hz + ph))

    f_front = bm_pl.faces.new((v1, v0, v3, v2))
    f_front.material_index = 0
    for f_side in (
        bm_pl.faces.new((v0, v1, b1, b0)),
        bm_pl.faces.new((v1, v2, b2, b1)),
        bm_pl.faces.new((v2, v3, b3, b2)),
        bm_pl.faces.new((v3, v0, b0, b3)),
    ):
        f_side.material_index = 1

    uvs_front = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv_val in zip(f_front.loops, uvs_front):
        loop[uv_pl].uv = uv_val

    pl_obj = make_mesh_obj("Van_LicensePlate_Rear", bm_pl, mats["plate"], parent=root)
    pl_obj.data.materials.append(mats["chrome"])

    # Matching Front Plate on front bumper center
    bm_fpl = bmesh.new()
    uv_fpl = bm_fpl.loops.layers.uv.new("UVMap")
    fy_p = -2.208
    fz_p = 0.365
    fv0 = bm_fpl.verts.new((-pw, fy_p, fz_p - ph))
    fv1 = bm_fpl.verts.new((pw, fy_p, fz_p - ph))
    fv2 = bm_fpl.verts.new((pw, fy_p, fz_p + ph))
    fv3 = bm_fpl.verts.new((-pw, fy_p, fz_p + ph))
    fb0 = bm_fpl.verts.new((-pw, fy_p + 0.010, fz_p - ph))
    fb1 = bm_fpl.verts.new((pw, fy_p + 0.010, fz_p - ph))
    fb2 = bm_fpl.verts.new((pw, fy_p + 0.010, fz_p + ph))
    fb3 = bm_fpl.verts.new((-pw, fy_p + 0.010, fz_p + ph))
    ff_front = bm_fpl.faces.new((fv0, fv1, fv2, fv3))
    ff_front.material_index = 0
    for f_side in (
        bm_fpl.faces.new((fv1, fv0, fb0, fb1)),
        bm_fpl.faces.new((fv2, fv1, fb1, fb2)),
        bm_fpl.faces.new((fv3, fv2, fb2, fb3)),
        bm_fpl.faces.new((fv0, fv3, fb3, fb0)),
    ):
        f_side.material_index = 1
    for loop, uv_val in zip(ff_front.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_fpl].uv = uv_val
    fpl_obj = make_mesh_obj("Van_LicensePlate_Front", bm_fpl, mats["plate"], parent=root)
    fpl_obj.data.materials.append(mats["chrome"])

    # 7. Curved Steel Exhaust Tailpipe peeking from left rear valance
    add_tube_along_points(
        "Van_ExhaustPipe",
        [(0.34, 1.75, 0.25), (0.36, 1.98, 0.23), (0.38, 2.13, 0.215)],
        radius=0.022,
        mat=mats["aluminum"],
        parent=root,
        segments=12,
    )


# ---------------------------------------------------------------------------
# Visible Interior (Seats, Angled Steering Wheel, Dash Pod, Mirror Charm, Camper)
# ---------------------------------------------------------------------------


def build_interior(mats: dict[str, bpy.types.Material], root) -> None:
    """Build detailed visible cab & camper interior through tinted glass."""
    # 1. Cabin floor pan & inner side trim panels + headliner ceiling
    bm_cab = bmesh.new()
    # Floor pan
    bmesh.ops.create_cube(bm_cab, size=1.0)
    for v in bm_cab.verts:
        v.co.x *= 1.50
        v.co.y *= 3.55
        v.co.z *= 0.04
        v.co += Vector((0.0, 0.05, 0.42))
    make_mesh_obj("Van_InteriorFloor", bm_cab, mats["underbody"], parent=root)

    # Rear camper cabinet & plaid bench-bed behind driver seat (+X side)
    bm_kit = bmesh.new()
    bmesh.ops.create_cube(bm_kit, size=1.0)
    for v in bm_kit.verts:
        v.co.x *= 0.42
        v.co.y *= 1.95
        v.co.z *= 0.56
        v.co += Vector((0.52, 0.65, 0.72))
    kit_obj = make_mesh_obj("Van_CamperCabinet", bm_kit, mats["wood"], parent=root)
    pbr.add_smooth_subsurf(kit_obj, levels=1, render_levels=1)

    bm_bed = bmesh.new()
    bmesh.ops.create_cube(bm_bed, size=1.0)
    for v in bm_bed.verts:
        v.co.x *= 0.92
        v.co.y *= 1.45
        v.co.z *= 0.18
        v.co += Vector((-0.24, 0.95, 0.66))
    bed_obj = make_mesh_obj("Van_CamperBench", bm_bed, mats["plaid"], parent=root)
    pbr.add_smooth_subsurf(bed_obj, levels=1, render_levels=1)

    # 2. Front Bucket/Bench Cab Seats (Driver +X, Passenger -X)
    for side_s, sx in (("Driver", 0.40), ("Pass", -0.40)):
        # Seat cushion (tan vinyl sides + plaid center)
        bm_sc = bmesh.new()
        bmesh.ops.create_cube(bm_sc, size=1.0)
        for v in bm_sc.verts:
            v.co.x *= 0.48
            v.co.y *= 0.46
            v.co.z *= 0.14
            v.co += Vector((sx, -1.32, 0.74))
        sc_obj = make_mesh_obj(f"Van_SeatCushion_{side_s}", bm_sc, mats["tan_vinyl"], parent=root)
        pbr.add_smooth_subsurf(sc_obj, levels=2, render_levels=2)

        # Plaid seat insert pad
        bm_sp = bmesh.new()
        bmesh.ops.create_cube(bm_sp, size=1.0)
        for v in bm_sp.verts:
            v.co.x *= 0.34
            v.co.y *= 0.38
            v.co.z *= 0.04
            v.co += Vector((sx, -1.32, 0.805))
        sp_obj = make_mesh_obj(f"Van_SeatPlaid_{side_s}", bm_sp, mats["plaid"], parent=root)
        pbr.add_smooth_subsurf(sp_obj, levels=1, render_levels=1)

        # Contoured backrest tilted back ~12 deg
        bm_sb = bmesh.new()
        bmesh.ops.create_cube(bm_sb, size=1.0)
        rot_sb = Matrix.Rotation(math.radians(-12.0), 4, "X")
        for v in bm_sb.verts:
            v.co.x *= 0.46
            v.co.y *= 0.12
            v.co.z *= 0.52
            v.co = (rot_sb @ v.co) + Vector((sx, -1.06, 1.03))
        sb_obj = make_mesh_obj(f"Van_SeatBack_{side_s}", bm_sb, mats["tan_vinyl"], parent=root)
        pbr.add_smooth_subsurf(sb_obj, levels=2, render_levels=2)

        # Headrest
        bm_hr = bmesh.new()
        bmesh.ops.create_cube(bm_hr, size=1.0)
        for v in bm_hr.verts:
            v.co.x *= 0.24
            v.co.y *= 0.08
            v.co.z *= 0.14
            v.co = (rot_sb @ v.co) + Vector((sx, -0.99, 1.35))
        hr_obj = make_mesh_obj(f"Van_SeatHeadrest_{side_s}", bm_hr, mats["tan_vinyl"], parent=root)
        pbr.add_smooth_subsurf(hr_obj, levels=2, render_levels=2)

    # 3. Sculpted Vintage Dashboard + Speedometer Gauge Pod
    bm_dash = bmesh.new()
    bmesh.ops.create_cube(bm_dash, size=1.0)
    for v in bm_dash.verts:
        v.co.x *= 1.54
        v.co.y *= 0.32
        v.co.z *= 0.16
        # Gentle nose curve matching windshield base
        v.co.y += 0.10 * ((v.co.x / 0.77) ** 2)
        v.co += Vector((0.0, -1.86, 0.96))
    dash_obj = make_mesh_obj("Van_Dashboard", bm_dash, mats["dash_dark"], parent=root)
    pbr.add_smooth_subsurf(dash_obj, levels=2, render_levels=2)

    # Gauge Pod Binnacle in front of driver (+X = 0.40)
    bm_pod = bmesh.new()
    bmesh.ops.create_cone(
        bm_pod, cap_ends=True, segments=20, radius1=0.115, radius2=0.105, depth=0.14,
        matrix=Matrix.Translation((0.40, -1.78, 1.04)) @ Matrix.Rotation(math.radians(72), 4, "X"),
    )
    pod_obj = make_mesh_obj("Van_GaugePod", bm_pod, mats["dash_dark"], parent=root)
    pbr.add_smooth_subsurf(pod_obj, levels=1, render_levels=1)

    bm_dial = bmesh.new()
    bmesh.ops.create_cone(
        bm_dial, cap_ends=True, segments=20, radius1=0.075, radius2=0.075, depth=0.015,
        matrix=Matrix.Translation((0.40, -1.71, 1.02)) @ Matrix.Rotation(math.radians(72), 4, "X"),
    )
    make_mesh_obj("Van_SpeedoDial", bm_dial, mats["gauge_face"], parent=root)

    # 4. Large Angled Vintage Bus Steering Wheel (+X = 0.40)
    # Steep column rising from floor (y=-1.75, z=0.52) to wheel hub (y=-1.55, z=1.08)
    hub_pos = Vector((0.40, -1.55, 1.08))
    add_tube_along_points(
        "Van_SteeringColumn",
        [(0.40, -1.75, 0.52), (0.40, -1.56, 1.06)],
        radius=0.022,
        mat=mats["dash_dark"],
        parent=root,
        segments=10,
        subsurf_levels=0,
    )
    # Classic bus steering wheel plane tilted ~32 deg from horizontal!
    wheel_rot = Matrix.Rotation(math.radians(32.0), 4, "X")
    sw_r = 0.215
    sw_pts = []
    for k in range(28):
        a = 2.0 * math.pi * k / 28.0
        p = (wheel_rot @ Vector((sw_r * math.cos(a), sw_r * math.sin(a), 0.0))) + hub_pos
        sw_pts.append(tuple(p))
    add_tube_along_points("Van_SteeringWheelRim", sw_pts, radius=0.015, mat=mats["ivory"], parent=root, segments=10, closed=True)

    # 2 horizontal + 1 bottom chrome spokes & ivory horn cap
    for a_deg in (0.0, 180.0, 270.0):
        a = math.radians(a_deg)
        p_end = (wheel_rot @ Vector((sw_r * math.cos(a), sw_r * math.sin(a), 0.0))) + hub_pos
        add_tube_along_points(
            f"Van_SteeringSpoke_{int(a_deg)}",
            [tuple(hub_pos), tuple(p_end)],
            radius=0.008,
            mat=mats["ivory"],
            parent=root,
            segments=8,
            subsurf_levels=0,
        )
    bm_hb = bmesh.new()
    bmesh.ops.create_cone(
        bm_hb, cap_ends=True, segments=16, radius1=0.042, radius2=0.036, depth=0.030,
        matrix=Matrix.Translation(hub_pos) @ wheel_rot,
    )
    make_mesh_obj("Van_SteeringHornCap", bm_hb, mats["chrome"], parent=root)

    # Tall Vintage Gear Shifter with Ivory Knob between seats
    add_tube_along_points(
        "Van_GearShifter",
        [(0.0, -1.52, 0.44), (0.0, -1.48, 0.72), (0.02, -1.44, 0.86)],
        radius=0.008,
        mat=mats["chrome"],
        parent=root,
        segments=8,
        subsurf_levels=0,
    )
    bm_gk = bmesh.new()
    bmesh.ops.create_uvsphere(bm_gk, u_segments=12, v_segments=8, radius=0.022)
    for v in bm_gk.verts:
        v.co += Vector((0.02, -1.44, 0.875))
    make_mesh_obj("Van_GearKnob", bm_gk, mats["ivory"], parent=root)

    # 5. Interior Rearview Mirror + Hanging Dreamcatcher / Cassette Charm!
    mir_pos = Vector((0.0, -1.68, 1.56))
    add_tube_along_points(
        "Van_InteriorMirrorStalk",
        [(0.0, -1.64, 1.65), tuple(mir_pos)],
        radius=0.006,
        mat=mats["chrome"],
        parent=root,
        segments=6,
        subsurf_levels=0,
    )
    bm_im = bmesh.new()
    bmesh.ops.create_cube(bm_im, size=1.0)
    for v in bm_im.verts:
        v.co.x *= 0.165
        v.co.y *= 0.025
        v.co.z *= 0.046
        v.co += mir_pos
    im_obj = make_mesh_obj("Van_InteriorMirror", bm_im, mats["dash_dark"], parent=root)
    pbr.add_smooth_subsurf(im_obj, levels=1, render_levels=1)

    # Hanging Dreamcatcher hoop + feather charms dangling cleanly into right windshield pane
    dc_center = Vector((-0.11, -1.68, 1.43))
    add_tube_along_points(
        "Van_CharmCord",
        [(0.0, -1.68, 1.54), tuple(dc_center + Vector((0, 0, 0.042)))],
        radius=0.0025,
        mat=mats["strap"],
        parent=root,
        segments=6,
        subsurf_levels=0,
    )
    dc_pts = [
        (dc_center.x + 0.042 * math.cos(2 * math.pi * k / 20), dc_center.y, dc_center.z + 0.042 * math.sin(2 * math.pi * k / 20))
        for k in range(20)
    ]
    add_tube_along_points("Van_DreamcatcherHoop", dc_pts, radius=0.0045, mat=mats["charm_teal"], parent=root, segments=6, closed=True)
    for fx_off, fz_len in ((-0.022, 0.065), (0.0, 0.085), (0.022, 0.065)):
        fx = dc_center.x + fx_off
        add_tube_along_points(
            f"Van_CharmFeather_{fx_off:.2f}",
            [(fx, dc_center.y, dc_center.z - 0.04), (dc_center.x + fx_off * 1.15, dc_center.y, dc_center.z - 0.04 - fz_len)],
            radius=0.0045,
            mat=mats["ivory"] if fx_off == 0.0 else mats["charm_teal"],
            parent=root,
            segments=6,
            subsurf_levels=0,
        )


# ---------------------------------------------------------------------------
# Detailed Roof Rack (Curved Rails, Gutter Clamps, Wood Slats, Tarp, Guitar Case)
# ---------------------------------------------------------------------------


def build_roof_rack_and_cargo(mats: dict[str, bpy.types.Material], root) -> None:
    """Build tubular aluminum roof rack hugging rain gutters, oiled wooden slats,
    strapped canvas tarp roll, and vintage hard-shell acoustic guitar case."""
    y_f, y_r = -1.04, 1.54
    hw = 0.655
    z_low = 1.985
    z_high = 2.065

    # 1. Closed perimeter lower & upper curved aluminum rack rails
    def _rect_loop(z_val: float, r_c: float = 0.14) -> list[tuple[float, float, float]]:
        pts = []
        # Rounded corners CCW
        corners = [
            (hw - r_c, y_f + r_c, -math.pi * 0.5, 0.0),
            (hw - r_c, y_r - r_c, 0.0, math.pi * 0.5),
            (-hw + r_c, y_r - r_c, math.pi * 0.5, math.pi),
            (-hw + r_c, y_f + r_c, math.pi, math.pi * 1.5),
        ]
        for cx, cy, a0, a1 in corners:
            for k in range(6):
                a = a0 + (a1 - a0) * (k / 5.0)
                pts.append((cx + r_c * math.cos(a), cy + r_c * math.sin(a), z_val))
        return pts

    add_tube_along_points("Rack_LowerRail", _rect_loop(z_low), radius=0.012, mat=mats["aluminum"], parent=root, segments=10, closed=True)
    # Upper rail leaves rear loading gap or full wraparound side+front basket! Let's do full wraparound classic bus basket
    add_tube_along_points("Rack_UpperRail", _rect_loop(z_high), radius=0.012, mat=mats["aluminum"], parent=root, segments=10, closed=True)

    # Vertical stanchion posts connecting lower & upper rails
    for px, py in ((-hw, -0.82), (-hw, 0.25), (-hw, 1.32), (hw, -0.82), (hw, 0.25), (hw, 1.32), (-0.32, y_f), (0.32, y_f), (-0.32, y_r), (0.32, y_r)):
        add_tube_along_points(
            f"Rack_Post_{px:.2f}_{py:.2f}",
            [(px, py, z_low), (px, py, z_high)],
            radius=0.009,
            mat=mats["aluminum"],
            parent=root,
            segments=8,
            subsurf_levels=0,
        )

    # 2. 6 Gutter-Hugging Mounting Clamps (3 per side) curving cleanly down into rain gutters!
    for side_s, sign_x in (("L", 1.0), ("R", -1.0)):
        for cy in (-0.82, 0.25, 1.32):
            x_gutter = sign_x * (side_x_at(cy, DRIP_Z) + 0.008)
            clamp_pts = [
                (sign_x * hw, cy, z_low),
                (sign_x * (hw + 0.065), cy, z_low - 0.045),
                (x_gutter, cy, DRIP_Z + 0.045),
                (x_gutter, cy, DRIP_Z - 0.002),
            ]
            add_tube_along_points(
                f"Rack_ClampLeg_{side_s}_{cy:.2f}",
                clamp_pts,
                radius=0.011,
                mat=mats["aluminum"],
                parent=root,
                segments=8,
            )
            # Rubber gutter pad clamp shoe
            bm_sh = bmesh.new()
            bmesh.ops.create_cube(bm_sh, size=1.0)
            for v in bm_sh.verts:
                v.co.x *= 0.028
                v.co.y *= 0.065
                v.co.z *= 0.032
                v.co += Vector((x_gutter, cy, DRIP_Z + 0.004))
            sh_obj = make_mesh_obj(f"Rack_GutterShoe_{side_s}_{cy:.2f}", bm_sh, mats["rubber"], parent=root)
            pbr.add_smooth_subsurf(sh_obj, levels=1, render_levels=1)

    # 3. Cross-bars + 7 Oiled Wooden Slats spanning the rack
    for c_y in (-0.82, -0.28, 0.25, 0.78, 1.32):
        add_tube_along_points(
            f"Rack_Crossbar_{c_y:.2f}",
            [(-hw, c_y, z_low - 0.005), (hw, c_y, z_low - 0.005)],
            radius=0.009,
            mat=mats["aluminum"],
            parent=root,
            segments=8,
            subsurf_levels=0,
        )

    for s_idx in range(7):
        sx = -0.525 + s_idx * 0.175
        bm_sl = bmesh.new()
        uv_sl = bm_sl.loops.layers.uv.new("UVMap")
        bmesh.ops.create_cube(bm_sl, size=1.0)
        for v in bm_sl.verts:
            v.co.x *= 0.095
            v.co.y *= (y_r - y_f - 0.16)
            v.co.z *= 0.018
            v.co += Vector((sx, 0.5 * (y_f + y_r), z_low + 0.010))
        for f in bm_sl.faces:
            for loop in f.loops:
                loop[uv_sl].uv = ((loop.vert.co.x - sx) * 8.0 + 0.5, (loop.vert.co.y - y_f) / 2.4)
        sl_obj = make_mesh_obj(f"Rack_WoodSlat_{s_idx}", bm_sl, mats["wood"], parent=root)
        pbr.add_smooth_subsurf(sl_obj, levels=1, render_levels=1)

    z_deck = z_low + 0.020

    # 4. Strapped Canvas Tarp Roll on -X side of rack
    tarp_x = -0.30
    tarp_r = 0.108
    tarp_z = z_deck + tarp_r - 0.006
    bm_tp = bmesh.new()
    uv_tp = bm_tp.loops.layers.uv.new("UVMap")
    n_len = 16
    n_circ = 18
    rng = np.random.default_rng(108)
    tp_rings = []
    for i in range(n_len):
        ty = -0.55 + 1.65 * (i / (n_len - 1))
        # Slight pinch where the 2 tie straps cinch the tarp roll!
        cinch = 1.0 - 0.11 * math.exp(-((ty + 0.12) / 0.08) ** 2) - 0.11 * math.exp(-((ty - 0.68) / 0.08) ** 2)
        ring = []
        for s in range(n_circ):
            a = 2.0 * math.pi * s / n_circ
            wrinkle = 1.0 + 0.045 * math.sin(a * 3.0 + i * 0.7) + 0.025 * (rng.random() - 0.5)
            rx = tarp_r * cinch * wrinkle * math.cos(a)
            rz = tarp_r * 0.88 * cinch * wrinkle * math.sin(a)
            ring.append(bm_tp.verts.new((tarp_x + rx, ty, tarp_z + rz)))
        tp_rings.append(ring)
    for i in range(n_len - 1):
        for s in range(n_circ):
            sn = (s + 1) % n_circ
            bm_tp.faces.new((tp_rings[i][s], tp_rings[i][sn], tp_rings[i + 1][sn], tp_rings[i + 1][s]))
    c0 = bm_tp.verts.new((tarp_x, -0.57, tarp_z))
    c1 = bm_tp.verts.new((tarp_x, 1.12, tarp_z))
    for s in range(n_circ):
        sn = (s + 1) % n_circ
        bm_tp.faces.new((tp_rings[0][sn], tp_rings[0][s], c0))
        bm_tp.faces.new((tp_rings[-1][s], tp_rings[-1][sn], c1))
    for f in bm_tp.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_tp].uv = ((co.y + 0.55) / 1.65, math.atan2(co.z - tarp_z, co.x - tarp_x) / (2.0 * math.pi) + 0.5)
    tp_obj = make_mesh_obj("Rack_CanvasTarpRoll", bm_tp, mats["canvas"], parent=root)
    pbr.add_smooth_subsurf(tp_obj, levels=1, render_levels=1)

    # Leather tie-down straps + brass buckles around canvas tarp
    for sy in (-0.12, 0.68):
        strap_pts = []
        for s in range(18):
            a = 2.0 * math.pi * s / 18.0
            strap_pts.append((tarp_x + tarp_r * 0.94 * math.cos(a), sy, tarp_z + tarp_r * 0.82 * math.sin(a)))
        add_tube_along_points(f"Rack_TarpStrap_{sy:.2f}", strap_pts, radius=0.0085, mat=mats["strap"], parent=root, segments=8, closed=True)
        bm_bk = bmesh.new()
        bmesh.ops.create_cube(bm_bk, size=1.0)
        for v in bm_bk.verts:
            v.co.x *= 0.024
            v.co.y *= 0.028
            v.co.z *= 0.016
            v.co += Vector((tarp_x + 0.04, sy, tarp_z + tarp_r * 0.80))
        make_mesh_obj(f"Rack_TarpBuckle_{sy:.2f}", bm_bk, mats["brass"], parent=root)

    # 5. Vintage Hard-Shell Acoustic Guitar Case on +X side of rack (camera hero side!)
    gc_x = 0.25
    gc_y_c = 0.25
    # Acoustic guitar silhouette profile in (y_local, half_width_x):
    # Neck head (-0.54) -> neck (-0.15) -> upper bout (+0.04) -> waist (+0.18) -> lower bout (+0.36) -> tail (+0.52)
    profile_y_w = [
        (-0.54, 0.065),
        (-0.44, 0.085),
        (-0.22, 0.075),
        (-0.10, 0.145),
        (0.02, 0.165),
        (0.14, 0.132),  # waist!
        (0.26, 0.205),  # lower bout!
        (0.40, 0.202),
        (0.49, 0.145),
        (0.54, 0.060),
    ]
    bm_gc = bmesh.new()
    uv_gc = bm_gc.loops.layers.uv.new("UVMap")
    case_h = 0.135
    bot_rings = []
    mid_rings = []
    top_rings = []
    for ly, hw_gc in profile_y_w:
        # 10 points around cross section? Let's build left & right perimeter loop!
        pass

    # Build closed smooth guitar-case perimeter by walking right edge (-0.54 -> +0.54) then left edge (+0.54 -> -0.54)
    perim_xy = []
    for ly, hw_gc in profile_y_w:
        perim_xy.append((gc_x + hw_gc, gc_y_c + ly))
    for ly, hw_gc in reversed(profile_y_w):
        perim_xy.append((gc_x - hw_gc, gc_y_c + ly))

    m_p = len(perim_xy)
    z0, z1, z2, z3 = z_deck, z_deck + 0.022, z_deck + case_h - 0.022, z_deck + case_h
    r0 = [bm_gc.verts.new((px, py, z0)) for px, py in perim_xy]
    r1 = [bm_gc.verts.new((px * 1.0 + 0.0, py, z1)) for px, py in perim_xy]
    # Lid seam lip slightly proud
    r2 = [bm_gc.verts.new((px, py, z2)) for px, py in perim_xy]
    r3 = [bm_gc.verts.new((gc_x + (px - gc_x) * 0.90, py, z3)) for px, py in perim_xy]

    for k in range(m_p):
        kn = (k + 1) % m_p
        bm_gc.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
        bm_gc.faces.new((r1[k], r1[kn], r2[kn], r2[k]))
        bm_gc.faces.new((r2[k], r2[kn], r3[kn], r3[k]))

    # Cap bottom and arched top lid
    bot_c = bm_gc.verts.new((gc_x, gc_y_c, z0))
    top_c = bm_gc.verts.new((gc_x, gc_y_c, z3 + 0.015))
    for k in range(m_p):
        kn = (k + 1) % m_p
        bm_gc.faces.new((r0[kn], r0[k], bot_c))
        bm_gc.faces.new((r3[k], r3[kn], top_c))

    for f in bm_gc.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_gc].uv = ((co.x - gc_x) * 2.5 + 0.5, (co.y - gc_y_c) + 0.5)
    gc_obj = make_mesh_obj("Rack_GuitarCase", bm_gc, mats["guitar_case"], parent=root)
    pbr.add_smooth_subsurf(gc_obj, levels=1, render_levels=1)

    # Brass latches & stitched leather handle on guitar case (+X visible side) + 2 tie-down straps
    for lx_off, ly_off in ((0.162, 0.00), (0.140, 0.14), (0.205, 0.33)):
        bm_lt = bmesh.new()
        bmesh.ops.create_cube(bm_lt, size=1.0)
        for v in bm_lt.verts:
            v.co.x *= 0.018
            v.co.y *= 0.030
            v.co.z *= 0.028
            v.co += Vector((gc_x + lx_off, gc_y_c + ly_off, z_deck + case_h * 0.64))
        make_mesh_obj(f"Rack_GuitarLatch_{ly_off:.2f}", bm_lt, mats["brass"], parent=root)

    add_tube_along_points(
        "Rack_GuitarHandle",
        [
            (gc_x + 0.140, gc_y_c + 0.06, z_deck + case_h * 0.45),
            (gc_x + 0.168, gc_y_c + 0.09, z_deck + case_h * 0.45),
            (gc_x + 0.168, gc_y_c + 0.19, z_deck + case_h * 0.45),
            (gc_x + 0.140, gc_y_c + 0.22, z_deck + case_h * 0.45),
        ],
        radius=0.007,
        mat=mats["strap"],
        parent=root,
        segments=8,
    )

    for sy, half_w in ((0.18, 0.16), (0.58, 0.21)):
        add_tube_along_points(
            f"Rack_CaseStrap_{sy:.2f}",
            [
                (gc_x - half_w, sy, z_deck),
                (gc_x - half_w, sy, z_deck + case_h + 0.01),
                (gc_x + half_w, sy, z_deck + case_h + 0.01),
                (gc_x + half_w, sy, z_deck),
            ],
            radius=0.008,
            mat=mats["strap"],
            parent=root,
            segments=8,
        )


# ---------------------------------------------------------------------------
# 4 Realistic Vintage Steel Wheels + Whitewall Tires + Chrome Moon Hubcaps
# ---------------------------------------------------------------------------


def build_wheels(mats: dict[str, bpy.types.Material], root) -> None:
    """Build 4 vintage treaded whitewall tires with cream steel wheels & domed chrome hubcaps."""
    wheel_specs = [
        ("FL", TRACK_HALF_X, FRONT_AXLE_Y, 1.0),
        ("FR", -TRACK_HALF_X, FRONT_AXLE_Y, -1.0),
        ("RL", TRACK_HALF_X, REAR_AXLE_Y, 1.0),
        ("RR", -TRACK_HALF_X, REAR_AXLE_Y, -1.0),
    ]

    # Front & Rear axle tie tubes underneath so low angles look mechanically real
    for lbl, ay in (("Front", FRONT_AXLE_Y), ("Rear", REAR_AXLE_Y)):
        add_tube_along_points(
            f"Van_Axle_{lbl}",
            [(-TRACK_HALF_X + 0.12, ay, WHEEL_RADIUS), (TRACK_HALF_X - 0.12, ay, WHEEL_RADIUS)],
            radius=0.032,
            mat=mats["underbody"],
            parent=root,
            segments=10,
            subsurf_levels=0,
        )

    for label, wx, wy, sign_x in wheel_specs:
        wz = WHEEL_RADIUS  # 0.340 -> bottom at exact Z = 0.0!
        center = Vector((wx, wy, wz))

        # 1. Tire carcass (treaded rubber profile revolved around X axis)
        # Profile in (x_local, r_local), where +sign_x is OUTER side of wheel
        hw = WHEEL_WIDTH * 0.5
        tire_prof = [
            (-hw * 0.85, 0.195),
            (-hw * 1.02, 0.255),
            (-hw * 0.94, 0.320),
            (-hw * 0.78, 0.339),
            (0.0, 0.340),
            (hw * 0.78, 0.339),
            (hw * 0.94, 0.320),
            (hw * 1.02, 0.255),
            (hw * 0.85, 0.195),
        ]
        bm_t = bmesh.new()
        uv_t = bm_t.loops.layers.uv.new("UVMap")
        n_ang = 36
        rings = []
        for k in range(n_ang):
            a = 2.0 * math.pi * k / n_ang
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for xl, rl in tire_prof:
                ring.append(bm_t.verts.new((wx + xl * sign_x, wy + rl * ca, wz + rl * sa)))
            rings.append(ring)

        np_len = len(tire_prof)
        for k in range(n_ang):
            kn = (k + 1) % n_ang
            v0 = k / n_ang
            v1 = (k + 1) / n_ang
            for p in range(np_len - 1):
                u0 = p / (np_len - 1)
                u1 = (p + 1) / (np_len - 1)
                f = bm_t.faces.new((rings[k][p], rings[k][p + 1], rings[kn][p + 1], rings[kn][p]))
                for loop, uv_val in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    loop[uv_t].uv = uv_val

        t_obj = make_mesh_obj(f"Van_Tire_{label}", bm_t, mats["tire"], parent=root)
        pbr.add_smooth_subsurf(t_obj, levels=1, render_levels=1)

        # 2. Vintage Whitewall Ring on outer sidewall
        bm_ww = bmesh.new()
        ww_inner, ww_outer = [], []
        for k in range(n_ang):
            a = 2.0 * math.pi * k / n_ang
            ca, sa = math.cos(a), math.sin(a)
            ww_inner.append(bm_ww.verts.new((wx + sign_x * (hw * 0.94), wy + 0.205 * ca, wz + 0.205 * sa)))
            ww_outer.append(bm_ww.verts.new((wx + sign_x * (hw * 1.03), wy + 0.268 * ca, wz + 0.268 * sa)))
        for k in range(n_ang):
            kn = (k + 1) % n_ang
            if sign_x > 0:
                bm_ww.faces.new((ww_inner[k], ww_outer[k], ww_outer[kn], ww_inner[kn]))
            else:
                bm_ww.faces.new((ww_inner[k], ww_inner[kn], ww_outer[kn], ww_outer[k]))
        ww_obj = make_mesh_obj(f"Van_Whitewall_{label}", bm_ww, mats["whitewall"], parent=root)
        pbr.add_smooth_subsurf(ww_obj, levels=1, render_levels=1)

        # 3. Painted Cream Steel Wheel Dish (stepped stamped rim profile)
        rim_prof = [
            (-hw * 0.75, 0.198),
            (hw * 0.88, 0.202),
            (hw * 0.92, 0.188),
            (hw * 0.72, 0.165),
            (hw * 0.56, 0.135),
            (hw * 0.62, 0.100),
            (hw * 0.52, 0.045),
        ]
        bm_rm = bmesh.new()
        r_rings = []
        for k in range(n_ang):
            a = 2.0 * math.pi * k / n_ang
            ca, sa = math.cos(a), math.sin(a)
            ring = [bm_rm.verts.new((wx + xl * sign_x, wy + rl * ca, wz + rl * sa)) for xl, rl in rim_prof]
            r_rings.append(ring)
        for k in range(n_ang):
            kn = (k + 1) % n_ang
            for p in range(len(rim_prof) - 1):
                bm_rm.faces.new((r_rings[k][p], r_rings[k][p + 1], r_rings[kn][p + 1], r_rings[kn][p]))
        rm_obj = make_mesh_obj(f"Van_SteelRim_{label}", bm_rm, mats["wheel_cream"], parent=root)
        pbr.add_smooth_subsurf(rm_obj, levels=1, render_levels=1)

        # 4. Domed Chrome Moon Hubcap
        hub_prof = [
            (hw * 0.62, 0.118),
            (hw * 0.85, 0.112),
            (hw * 1.06, 0.088),
            (hw * 1.18, 0.050),
            (hw * 1.22, 0.015),
        ]
        bm_hb = bmesh.new()
        h_rings = []
        for k in range(28):
            a = 2.0 * math.pi * k / 28.0
            ca, sa = math.cos(a), math.sin(a)
            h_rings.append([bm_hb.verts.new((wx + xl * sign_x, wy + rl * ca, wz + rl * sa)) for xl, rl in hub_prof])
        for k in range(28):
            kn = (k + 1) % 28
            for p in range(len(hub_prof) - 1):
                bm_hb.faces.new((h_rings[k][p], h_rings[k][p + 1], h_rings[kn][p + 1], h_rings[kn][p]))
        cap_c = bm_hb.verts.new((wx + sign_x * hw * 1.225, wy, wz))
        for k in range(28):
            kn = (k + 1) % 28
            bm_hb.faces.new((h_rings[k][-1], cap_c, h_rings[kn][-1]))
        hb_obj = make_mesh_obj(f"Van_MoonHubcap_{label}", bm_hb, mats["chrome"], parent=root)
        pbr.add_smooth_subsurf(hb_obj, levels=1, render_levels=1)


# ---------------------------------------------------------------------------
# Main Assembly, Grounding, GLB Export & Turnaround Verification
# ---------------------------------------------------------------------------


def build_vintage_van() -> bpy.types.Object:
    pbr.clear_scene()
    mats = build_materials()

    root = bpy.data.objects.new("CoastalCamperVan_1974", None)
    bpy.context.scene.collection.objects.link(root)

    build_lower_body(mats, root)
    _, window_loops = build_upper_greenhouse(mats, root)
    build_windows_and_gaskets(window_loops, mats, root)
    build_front_v_chevron_and_emblem(mats, root)
    build_headlights_and_indicators(mats, root)
    build_bumpers(mats, root)
    build_exterior_trim_and_rear(mats, root)
    build_interior(mats, root)
    build_roof_rack_and_cargo(mats, root)
    build_wheels(mats, root)

    # Ground entire hierarchy cleanly so world min_z == 0.0
    shift_z = pbr.ground_hierarchy_to_z0([root])
    print(f"[build_vintage_van] Grounded hierarchy (initial min_z={shift_z:.5f}m)")

    # Print bounding box verification
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bmin = Vector((math.inf, math.inf, math.inf))
    bmax = Vector((-math.inf, -math.inf, -math.inf))
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(depsgraph)
        mw = ev.matrix_world
        for corner in ev.bound_box:
            wc = mw @ Vector(corner)
            bmin.x = min(bmin.x, wc.x)
            bmin.y = min(bmin.y, wc.y)
            bmin.z = min(bmin.z, wc.z)
            bmax.x = max(bmax.x, wc.x)
            bmax.y = max(bmax.y, wc.y)
            bmax.z = max(bmax.z, wc.z)
    ext = bmax - bmin
    print(
        f"[build_vintage_van] Bounds X:[{bmin.x:.3f}, {bmax.x:.3f}] (W={ext.x:.3f}m) | "
        f"Y:[{bmin.y:.3f}, {bmax.y:.3f}] (L={ext.y:.3f}m) | "
        f"Z:[{bmin.z:.4f}, {bmax.z:.3f}] (H={ext.z:.3f}m)"
    )

    return root


def main() -> None:
    root = build_vintage_van()
    stats = pbr.export_clean_glb(OUT_GLB, export_animations=False)
    if stats["size_mb"] >= 4.0:
        raise RuntimeError(f"Exported GLB exceeds 4 MB limit: {stats['size_mb']:.3f} MB")

    pbr.render_turnaround_sheet(OUT_SHEET, target_objs=[root], close_up_center=None)
    print(f"[build_vintage_van] Rendered turnaround sheet -> {OUT_SHEET}")


if __name__ == "__main__":
    main()
