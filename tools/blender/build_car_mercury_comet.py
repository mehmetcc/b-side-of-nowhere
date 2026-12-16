"""Build and export Peyton's hero 1963 Mercury Comet Custom Muscle Coupe.

Run headlessly in Blender 5.2.1 LTS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_car_mercury_comet.py

Outputs:
    - /Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/car_mercury_comet.glb
    - /Users/newton/.gemini/antigravity-cli/brain/8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/car_mercury_comet_sheet.png
"""

from __future__ import annotations

import math
import os
import sys
from typing import Sequence

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import pbr_studio_lib as pbr

# ---------------------------------------------------------------------------
# Output Paths & Hero Proportions (facing -Y in Blender -> +Z in glTF)
# ---------------------------------------------------------------------------

OUT_GLB = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models/car_mercury_comet.glb"
OUT_SHEET = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders/car_mercury_comet_sheet.png"
)

AXLE_FRONT_Y = -1.36
AXLE_REAR_Y = 1.36
WHEEL_Z = 0.325
TIRE_RADIUS = 0.325
TIRE_WIDTH = 0.220
RIM_RADIUS = 0.208
TRACK_HALF_X = 0.785
ARCH_RADIUS = 0.386
SILL_Z = 0.195


# ---------------------------------------------------------------------------
# Mesh & UV Utilities
# ---------------------------------------------------------------------------


def make_obj(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material | Sequence[bpy.types.Material] | None = None,
    parent: bpy.types.Object | None = None,
    smooth: bool = True,
) -> bpy.types.Object:
    """Convert a BMesh into a Blender Object, assign materials, and link to scene."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent

    if mat is not None:
        if isinstance(mat, (list, tuple)):
            for m in mat:
                obj.data.materials.append(m)
        else:
            obj.data.materials.append(mat)
    return obj


def assign_box_uv(bm: bmesh.types.BMesh, scale: float = 1.0) -> None:
    """Assign clean meter-scaled triplanar box UVs to every loop in a BMesh."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)


def add_mirror_x(obj: bpy.types.Object, merge_limit: float = 0.002) -> bpy.types.MirrorModifier:
    """Mirror across local X=0 with clipping and seam welding."""
    mod = obj.modifiers.new(name="MirrorX", type="MIRROR")
    mod.use_axis = (True, False, False)
    mod.use_clip = True
    mod.merge_threshold = merge_limit
    return mod


def add_subsurf_and_normals(
    obj: bpy.types.Object,
    levels: int = 2,
    crease_angle: float | None = None,
) -> bpy.types.SubsurfModifier:
    """Attach Catmull-Clark Subsurf and optional WeightedNormal polish."""
    mod = pbr.add_smooth_subsurf(obj, levels=levels, render_levels=levels, apply_smooth=True)
    if crease_angle is not None and hasattr(mod, "use_creases"):
        mod.use_creases = True
    return mod


def build_lathe_mesh(
    bm: bmesh.types.BMesh,
    profile_xr: Sequence[tuple[float, float]],
    segments: int = 36,
    mat_indices: Sequence[int] | None = None,
    uv_cylindrical_rows: set[int] | None = None,
    uv_v_repeat: float = 3.0,
) -> None:
    """Revolve an (x, r) profile around the local X axis."""
    n_prof = len(profile_xr)
    rings: list[list[bmesh.types.BMVert]] = []
    for s in range(segments):
        ang = (2.0 * math.pi * s) / segments
        ca = math.cos(ang)
        sa = math.sin(ang)
        ring = []
        for x, r in profile_xr:
            ring.append(bm.verts.new((x, r * ca, r * sa)))
        rings.append(ring)

    uv_layer = bm.loops.layers.uv.verify()
    u_coords = [i / max(n_prof - 1, 1) for i in range(n_prof)]

    for s in range(segments):
        s_next = (s + 1) % segments
        v0 = (s / segments) * uv_v_repeat
        v1 = ((s + 1) / segments) * uv_v_repeat
        r0 = rings[s]
        r1 = rings[s_next]
        for j in range(n_prof - 1):
            # Orient outward assuming profile progresses from inner/left to outer/right
            face = bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
            face.smooth = True
            if mat_indices is not None:
                face.material_index = mat_indices[j]
            if uv_cylindrical_rows is not None and j in uv_cylindrical_rows:
                # Map across-tread width to U [0..1] and circumference to V
                face.loops[0][uv_layer].uv = (0.0, v0)
                face.loops[1][uv_layer].uv = (0.0, v1)
                face.loops[2][uv_layer].uv = (1.0, v1)
                face.loops[3][uv_layer].uv = (1.0, v0)
            else:
                face.loops[0][uv_layer].uv = (u_coords[j], v0)
                face.loops[1][uv_layer].uv = (u_coords[j], v1)
                face.loops[2][uv_layer].uv = (u_coords[j + 1], v1)
                face.loops[3][uv_layer].uv = (u_coords[j + 1], v0)


# ---------------------------------------------------------------------------
# Material Palette (1963 Mercury Comet Custom Muscle Coupe)
# ---------------------------------------------------------------------------


def build_materials() -> dict[str, bpy.types.Material]:
    mats: dict[str, bpy.types.Material] = {}

    # Rich metallic cherry/crimson clearcoat (#9e1e22 in sRGB)
    paint_img = pbr.tex_car_paint_flake(
        "CometPaintFlake",
        base_rgb=(0.620, 0.118, 0.133),
        flake_strength=0.065,
        seed=63,
    )
    mats["paint"] = pbr.make_pbr_material(
        "Mat_CometPaint",
        base_color=(0.35, 0.014, 0.017, 1.0),
        metallic=0.55,
        roughness=0.22,
        coat_weight=0.95,
        coat_roughness=0.05,
        color_img=paint_img,
        uv_scale=(3.5, 3.5),
    )

    mats["chrome"] = pbr.make_pbr_material(
        "Mat_Chrome",
        base_color=(0.88, 0.90, 0.92, 1.0),
        metallic=1.0,
        roughness=0.055,
        coat_weight=0.25,
        coat_roughness=0.04,
    )

    mats["alloy"] = pbr.make_pbr_material(
        "Mat_MachinedAlloy",
        base_color=(0.83, 0.85, 0.88, 1.0),
        metallic=0.95,
        roughness=0.13,
    )

    mats["dark_trim"] = pbr.make_pbr_material(
        "Mat_DarkTrim",
        base_color=(0.030, 0.032, 0.035, 1.0),
        metallic=0.08,
        roughness=0.80,
    )

    tread_col, tread_rough = pbr.tex_rubber_tread("CometTireTread", seed=63)
    mats["tire_tread"] = pbr.make_pbr_material(
        "Mat_TireTread",
        base_color=(0.04, 0.04, 0.045, 1.0),
        metallic=0.0,
        roughness=0.78,
        color_img=tread_col,
        rough_img=tread_rough,
        bump_img=tread_rough,
        bump_strength=0.26,
    )

    mats["tire_side"] = pbr.make_pbr_material(
        "Mat_TireSidewall",
        base_color=(0.036, 0.038, 0.042, 1.0),
        metallic=0.0,
        roughness=0.62,
    )

    mats["rotor"] = pbr.make_pbr_material(
        "Mat_BrakeRotor",
        base_color=(0.56, 0.58, 0.61, 1.0),
        metallic=0.92,
        roughness=0.26,
    )

    mats["caliper"] = pbr.make_pbr_material(
        "Mat_BrakeCaliper",
        base_color=(0.62, 0.025, 0.028, 1.0),
        metallic=0.35,
        roughness=0.28,
        coat_weight=0.70,
        coat_roughness=0.08,
    )

    mats["glass"] = pbr.make_pbr_material(
        "Mat_Glass",
        base_color=(0.04, 0.06, 0.075, 1.0),
        metallic=0.0,
        roughness=0.05,
        coat_weight=0.95,
        coat_roughness=0.03,
        alpha=0.38,
        ior=1.50,
    )

    mats["headlight_lens"] = pbr.make_pbr_material(
        "Mat_HeadlightLens",
        base_color=(0.85, 0.90, 0.95, 1.0),
        metallic=0.05,
        roughness=0.06,
        coat_weight=0.95,
        coat_roughness=0.03,
        alpha=0.42,
        ior=1.52,
    )

    mats["headlight_glow"] = pbr.make_pbr_material(
        "Mat_HeadlightGlow",
        base_color=(0.95, 0.88, 0.72, 1.0),
        metallic=0.65,
        roughness=0.16,
        emission_color=(1.0, 0.91, 0.74, 1.0),
        emission_strength=1.15,
    )

    mats["taillight_ruby"] = pbr.make_pbr_material(
        "Mat_TaillightRuby",
        base_color=(0.62, 0.012, 0.018, 1.0),
        metallic=0.15,
        roughness=0.10,
        coat_weight=0.95,
        coat_roughness=0.04,
        emission_color=(0.88, 0.020, 0.024, 1.0),
        emission_strength=1.45,
    )

    mats["reverse_lens"] = pbr.make_pbr_material(
        "Mat_ReverseLens",
        base_color=(0.92, 0.92, 0.88, 1.0),
        metallic=0.0,
        roughness=0.12,
        emission_color=(0.95, 0.95, 0.90, 1.0),
        emission_strength=0.6,
    )

    mats["amber_signal"] = pbr.make_pbr_material(
        "Mat_AmberSignal",
        base_color=(0.86, 0.34, 0.02, 1.0),
        metallic=0.0,
        roughness=0.14,
        coat_weight=0.7,
        emission_color=(0.96, 0.38, 0.02, 1.0),
        emission_strength=1.4,
    )

    leather_col, leather_rough = pbr.tex_leather(
        "CometLeather",
        base_rgb=(0.15, 0.11, 0.10),
        grain_scale=28.0,
        worn=0.22,
        seed=64,
    )
    mats["leather"] = pbr.make_pbr_material(
        "Mat_InteriorLeather",
        base_color=(0.15, 0.11, 0.10, 1.0),
        metallic=0.0,
        roughness=0.52,
        color_img=leather_col,
        rough_img=leather_rough,
        bump_img=leather_rough,
        bump_strength=0.12,
        uv_scale=(2.5, 2.5),
    )

    mats["dash"] = pbr.make_pbr_material(
        "Mat_DashVinyl",
        base_color=(0.045, 0.046, 0.052, 1.0),
        metallic=0.0,
        roughness=0.45,
    )

    mats["carpet"] = pbr.make_pbr_material(
        "Mat_Carpet",
        base_color=(0.028, 0.028, 0.032, 1.0),
        metallic=0.0,
        roughness=0.92,
    )

    mats["white_knob"] = pbr.make_pbr_material(
        "Mat_ShifterKnob",
        base_color=(0.92, 0.90, 0.85, 1.0),
        metallic=0.0,
        roughness=0.16,
        coat_weight=0.8,
    )

    mats["gauge_face"] = pbr.make_pbr_material(
        "Mat_GaugeFace",
        base_color=(0.84, 0.85, 0.80, 1.0),
        metallic=0.0,
        roughness=0.35,
        emission_color=(0.75, 0.85, 0.72, 1.0),
        emission_strength=0.45,
    )

    plate_img = pbr.tex_license_plate(
        "CometLicenseTex",
        text="BSIDE-89",
        bg_rgb=(0.88, 0.86, 0.78),
        fg_rgb=(0.10, 0.14, 0.24),
        header="OREGON",
    )
    mats["plate"] = pbr.make_pbr_material(
        "Mat_LicensePlate",
        base_color=(0.88, 0.86, 0.78, 1.0),
        metallic=0.32,
        roughness=0.38,
        color_img=plate_img,
    )

    return mats


# ---------------------------------------------------------------------------
# Sculpted 1963 Mercury Comet Body Shell (Half-Body BMesh + Subsurf + Creases)
# ---------------------------------------------------------------------------


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / max(edge1 - edge0, 1e-6)))
    return t * t * (3.0 - 2.0 * t)


def _body_stations() -> list[dict]:
    """Generate longitudinal stations along Y from -2.14 (nose) to +2.14 (tail).

    Each station returns the 10-point cross-section (right/left half, X >= 0)
    from bottom inner lip -> wheel arch / sill -> lower flare -> mid spear ->
    beltline ridge -> fender crown -> hood/deck crease -> inner deck -> dome -> X=0.
    """
    dy_arch = math.sqrt(ARCH_RADIUS * ARCH_RADIUS - (SILL_Z - WHEEL_Z) ** 2)
    theta_min = math.asin((SILL_Z - WHEEL_Z) / ARCH_RADIUS)  # ~ -0.343 rad (-19.7 deg)
    theta_max = math.pi - theta_min

    # Collect (y, arch_info) where arch_info is None or (axle_y, theta)
    raw_stations: list[tuple[float, tuple[float, float] | None]] = [
        (-2.14, None),
        (-2.00, None),
        (-1.82, None),
    ]
    n_arch = 9
    for i in range(n_arch):
        t = i / (n_arch - 1)
        th = _lerp(theta_min, theta_max, t)
        y = AXLE_FRONT_Y - ARCH_RADIUS * math.cos(th)
        raw_stations.append((y, (AXLE_FRONT_Y, th)))

    raw_stations.extend([
        (-0.88, None),
        (-0.64, None),  # Cowl / hood rear edge (cabin begins behind here)
        (-0.54, None),
        (-0.22, None),
        (0.22, None),
        (0.64, None),
        (0.90, None),
    ])

    for i in range(n_arch):
        t = i / (n_arch - 1)
        th = _lerp(theta_min, theta_max, t)
        y = AXLE_REAR_Y - ARCH_RADIUS * math.cos(th)
        raw_stations.append((y, (AXLE_REAR_Y, th)))

    raw_stations.extend([
        (1.82, None),
        (2.00, None),
        (2.14, None),
    ])

    stations: list[dict] = []
    for y, arch_info in raw_stations:
        # Base outer width profile (Coke-bottle subtly tucked waist, muscular haunches)
        if y < -1.36:
            # Front taper
            t = _smoothstep(-2.14, -1.55, y)
            x_belt = _lerp(0.815, 0.892, t)
        elif y < 0.25:
            # Gentle waist tuck along door
            t = (y + 1.36) / 1.61
            x_belt = 0.892 - 0.010 * math.sin(t * math.pi)
        elif y < 1.36:
            # Rear haunch flare
            t = _smoothstep(0.25, 1.36, y)
            x_belt = _lerp(0.892, 0.902, t)
        else:
            # Rear taper to rocket tail
            t = _smoothstep(1.36, 2.14, y)
            x_belt = _lerp(0.902, 0.835, t)

        # Beltline height profile (front brow -> door dip -> rear rocket fin crest)
        if y < -1.36:
            t = _smoothstep(-2.14, -1.36, y)
            z_belt = _lerp(0.790, 0.875, t)
        elif y < 0.25:
            t = (y + 1.36) / 1.61
            z_belt = 0.875 - 0.020 * math.sin(t * math.pi * 0.85)
        elif y < 1.36:
            t = _smoothstep(0.25, 1.36, y)
            z_belt = _lerp(0.862, 0.888, t)
        else:
            t = _smoothstep(1.36, 2.14, y)
            z_belt = _lerp(0.888, 0.908, t)  # Subtle Comet rear rocket fin!

        # Fender crown height above beltline
        if y < 0.70:
            z_crown = z_belt + 0.022
        else:
            # Rear fin crown peaks subtly at rear tip
            t_fin = _smoothstep(0.70, 2.14, y)
            z_crown = z_belt + _lerp(0.022, 0.032, t_fin)

        # Bottom sill & wheel-arch cutout math
        arch_flare = 0.0
        if arch_info is not None:
            axle_y, th = arch_info
            z_lip = WHEEL_Z + ARCH_RADIUS * math.sin(th)
            # Smooth outward flare over the upper arch arc
            sin_pos = max(0.0, math.sin(th))
            arch_flare = 0.024 * (sin_pos ** 0.75)
            z_lip = max(SILL_Z, z_lip)
        else:
            if y < -1.722:
                # Front valence sweeps cleanly up behind the front chrome bumper
                t_fr = _smoothstep(-1.722, -2.14, y) ** 0.55
                z_lip = _lerp(SILL_Z, 0.368, t_fr)
            elif y > 1.722:
                # Rear valence sweeps cleanly up behind the rear chrome bumper
                t_rr = _smoothstep(1.722, 2.14, y) ** 0.65
                z_lip = _lerp(SILL_Z, 0.382, t_rr)
            else:
                z_lip = SILL_Z

        # Lateral profile from sill/arch lip up to beltline (tuck front/rear lower valances inside bumpers)
        valance_tuck = 0.038 * _smoothstep(-1.75, -2.14, y) if y < -1.75 else (
            0.032 * _smoothstep(1.75, 2.14, y) if y > 1.75 else 0.0
        )
        x_lip = x_belt - 0.032 + arch_flare - valance_tuck
        x_tuck = x_lip - 0.052
        z_tuck = z_lip + (0.018 if arch_info is not None else 0.008)

        z_lower = max(z_lip + 0.045, 0.365)
        x_lower = x_belt + 0.008 + arch_flare * 0.65

        z_mid = max(z_lower + 0.055, _lerp(z_lower, z_belt, 0.52))
        x_mid = x_belt + 0.016 + arch_flare * 0.25

        # Upper shoulder tucking inward to hood / cockpit / trunk edge
        x_crown = x_belt - 0.048
        x_crease = x_belt - 0.135

        # Hood & trunk deck heights
        if y <= -0.60:
            # Front hood + raised power-dome bulge
            t_hood = _smoothstep(-2.14, -0.64, y)
            z_hood_edge = _lerp(0.790, 0.870, t_hood)
            dome_fade = _smoothstep(-2.14, -1.96, y) * (1.0 - _smoothstep(-0.78, -0.64, y))
            z_hood_mid = z_hood_edge + 0.012
            z_dome_edge = z_hood_edge + 0.018 + 0.034 * dome_fade
            z_center = z_hood_edge + 0.022 + 0.046 * dome_fade
            zone = "hood"
        elif y < 1.15:
            # Open cabin cockpit: sill lip drops slightly inward
            z_hood_edge = z_belt - 0.012
            z_hood_mid = z_hood_edge - 0.045
            z_dome_edge = z_hood_mid
            z_center = z_hood_mid
            zone = "cabin"
        else:
            # Rear trunk deck (sits lower than the Comet rocket fins!)
            t_tr = _smoothstep(1.15, 2.14, y)
            z_hood_edge = _lerp(0.865, 0.822, t_tr)
            z_hood_mid = z_hood_edge + 0.012
            z_dome_edge = z_hood_edge + 0.016
            z_center = z_hood_edge + 0.020
            zone = "trunk"

        # Subtle front nose V-prow & headlight brow overhang at front/rear tips
        y_pts = [y] * 10
        if y <= -2.13:
            # Classic 1963 Comet forward-leaning brow over quad headlights + subtle nose prow
            y_pts = [
                y + 0.045,  # 0 tuck
                y + 0.038,  # 1 lip
                y + 0.028,  # 2 lower
                y + 0.014,  # 3 mid
                y - 0.018,  # 4 belt brow peak!
                y - 0.015,  # 5 crown brow
                y + 0.002,  # 6 hood crease
                y - 0.006,  # 7 hood mid
                y - 0.014,  # 8 dome edge
                y - 0.024,  # 9 center nose prow!
            ]
        elif y >= 2.13:
            # Subtle canted rear rocket fin tips + clean straight trunk lip
            y_pts = [
                y - 0.028,  # 0 tuck
                y - 0.020,  # 1 lip
                y - 0.012,  # 2 lower
                y - 0.004,  # 3 mid
                y + 0.016,  # 4 belt fin tip!
                y + 0.020,  # 5 fin crown tip!
                y + 0.002,  # 6 trunk crease
                y,          # 7 trunk mid
                y,          # 8
                y,          # 9 center tail
            ]

        pts = [
            (x_tuck, y_pts[0], z_tuck),
            (x_lip, y_pts[1], z_lip),
            (x_lower, y_pts[2], z_lower),
            (x_mid, y_pts[3], z_mid),
            (x_belt, y_pts[4], z_belt),
            (x_crown, y_pts[5], z_crown),
            (x_crease, y_pts[6], z_hood_edge),
            (x_crease * 0.68, y_pts[7], z_hood_mid),
            (min(0.24, x_crease * 0.36), y_pts[8], z_dome_edge),
            (0.0, y_pts[9], z_center),
        ]
        stations.append({
            "y": y,
            "zone": zone,
            "is_arch": arch_info is not None,
            "pts": pts,
        })
    return stations


def build_body_shell(parent: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Build the continuous sculpted lower body shell with creases, wheel arches, and recessed fascias."""
    stations = _body_stations()
    bm = bmesh.new()

    # Create vertex grid for each station.
    # For 'cabin' stations, only indices 0..7 exist (7 is inner door-sill drop lip).
    grid: list[list[bmesh.types.BMVert | None]] = []
    for st in stations:
        row: list[bmesh.types.BMVert | None] = [None] * 10
        pts = st["pts"]
        max_j = 8 if st["zone"] == "cabin" else 10
        for j in range(max_j):
            co = pts[j]
            if st["zone"] == "cabin" and j == 7:
                # Tuck inner window sill down slightly inside cabin
                co = (pts[6][0] - 0.025, pts[6][1], pts[6][2] - 0.055)
            row[j] = bm.verts.new(co)
        grid.append(row)

    # Connect adjacent stations into quads
    for i in range(len(stations) - 1):
        r0 = grid[i]
        r1 = grid[i + 1]
        for j in range(9):
            v00, v01 = r0[j], r0[j + 1]
            v10, v11 = r1[j], r1[j + 1]
            if v00 is not None and v01 is not None and v10 is not None and v11 is not None:
                f = bm.faces.new((v00, v10, v11, v01))
                f.smooth = True

    # Bridge cowl wall (last hood station -> first cabin station) and trunk front wall
    hood_end_idx = max(i for i, st in enumerate(stations) if st["zone"] == "hood")
    trunk_start_idx = min(i for i, st in enumerate(stations) if st["zone"] == "trunk")

    # Cowl dash lip recess at hood_end_idx (indices 6..9)
    r_cowl = grid[hood_end_idx]
    cowl_inner = [r_cowl[6]]
    for j in range(7, 10):
        co = r_cowl[j].co
        cowl_inner.append(bm.verts.new((co.x, co.y + 0.08, co.z - 0.055)))
    for k in range(len(cowl_inner) - 1):
        v_a = r_cowl[6 + k]
        v_b = r_cowl[6 + k + 1]
        v_c = cowl_inner[k + 1]
        v_d = cowl_inner[k]
        if v_c != v_d and v_a != v_d:
            f = bm.faces.new((v_a, v_d, v_c, v_b))
            f.smooth = True
        elif k == 0:
            f = bm.faces.new((v_a, v_c, v_b))
            f.smooth = True

    # Trunk front bulkhead recess at trunk_start_idx
    r_tr = grid[trunk_start_idx]
    tr_inner = [r_tr[6]]
    for j in range(7, 10):
        co = r_tr[j].co
        tr_inner.append(bm.verts.new((co.x, co.y - 0.07, co.z - 0.05)))
    for k in range(len(tr_inner) - 1):
        v_a = r_tr[6 + k]
        v_b = r_tr[6 + k + 1]
        v_c = tr_inner[k + 1]
        v_d = tr_inner[k]
        if k == 0:
            f = bm.faces.new((v_a, v_b, v_c))
            f.smooth = True
        else:
            f = bm.faces.new((v_a, v_b, v_c, v_d))
            f.smooth = True

    # Front fascia lip -> clean recessed grille pocket bezel (at station 0)
    r_front = grid[0]
    front_recess = []
    for j in range(1, 10):
        co = r_front[j].co
        inset_x = max(0.0, co.x - 0.045) if j <= 5 else co.x
        inset_z = co.z + 0.020 if j == 1 else (co.z - 0.028 if j >= 5 else co.z)
        front_recess.append(bm.verts.new((inset_x, -2.02, inset_z)))
    for k in range(len(front_recess) - 1):
        f = bm.faces.new((r_front[1 + k], front_recess[k], front_recess[k + 1], r_front[2 + k]))
        f.smooth = True

    # Rear tail fascia lip -> clean recessed taillight/plate pocket bezel (at last station)
    r_rear = grid[-1]
    rear_recess = []
    for j in range(1, 10):
        co = r_rear[j].co
        inset_x = max(0.0, co.x - 0.042) if j <= 5 else co.x
        inset_z = co.z + 0.025 if j == 1 else (co.z - 0.028 if j >= 5 else co.z)
        rear_recess.append(bm.verts.new((inset_x, 2.04, inset_z)))
    for k in range(len(rear_recess) - 1):
        f = bm.faces.new((r_rear[1 + k], r_rear[2 + k], rear_recess[k + 1], rear_recess[k]))
        f.smooth = True

    # Apply crisp Catmull-Clark edge creases for automotive character lines
    crease_layer = bm.edges.layers.float.get("crease_edge")
    if crease_layer is None:
        crease_layer = bm.edges.layers.float.new("crease_edge")

    # Identify key longitudinal vertex rows for creasing
    belt_verts = {st_row[4] for st_row in grid if st_row[4] is not None}
    lip_verts = {st_row[1] for st_row in grid if st_row[1] is not None}
    hood_crease_verts = {st_row[6] for st_row in grid if st_row[6] is not None}
    dome_verts = {
        grid[i][8]
        for i, st in enumerate(stations)
        if st["zone"] == "hood" and grid[i][8] is not None
    }
    front_lip_verts = {v for v in r_front[1:10] if v is not None}
    rear_lip_verts = {v for v in r_rear[1:10] if v is not None}
    front_rec_verts = set(front_recess)
    rear_rec_verts = set(rear_recess)

    for edge in bm.edges:
        v0, v1 = edge.verts
        if v0 in belt_verts and v1 in belt_verts:
            edge[crease_layer] = 0.80
        elif v0 in lip_verts and v1 in lip_verts:
            edge[crease_layer] = 0.74
        elif v0 in hood_crease_verts and v1 in hood_crease_verts:
            edge[crease_layer] = 0.68
        elif v0 in dome_verts and v1 in dome_verts:
            edge[crease_layer] = 0.58
        elif (v0 in front_lip_verts and v1 in front_lip_verts) or (
            v0 in rear_lip_verts and v1 in rear_lip_verts
        ):
            edge[crease_layer] = 0.90
        elif (v0 in front_rec_verts and v1 in front_rec_verts) or (
            v0 in rear_rec_verts and v1 in rear_rec_verts
        ):
            edge[crease_layer] = 0.85

    assign_box_uv(bm, scale=0.65)
    obj = make_obj("CometBodyShell", bm, mats["paint"], parent=parent)
    add_mirror_x(obj)
    add_subsurf_and_normals(obj, levels=2)
    return obj


# ---------------------------------------------------------------------------
# Underbody Pan, Wheel-Arch Tub Liners & Dark Grille/Tail Backing
# ---------------------------------------------------------------------------


def build_underbody_and_liners(parent: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> None:
    """Build opaque dark chassis pan, fender-well tubs, and dark fascia cavities."""
    # 1. Underbody chassis pan
    bm_pan = bmesh.new()
    pan_pts = [
        (0.0, -2.02, 0.23),
        (0.66, -2.02, 0.23),
        (0.70, -1.72, 0.21),
        (0.42, -1.68, 0.21),
        (0.42, -1.04, 0.21),
        (0.75, -0.98, 0.19),
        (0.75, 0.98, 0.19),
        (0.42, 1.04, 0.21),
        (0.42, 1.68, 0.21),
        (0.70, 1.72, 0.21),
        (0.66, 2.02, 0.23),
        (0.0, 2.02, 0.23),
    ]
    # Build as simple solid slab from Y=-2.02..+2.02 stepping around wheels
    bmesh.ops.create_cube(bm_pan, size=1.0)
    bmesh.ops.scale(bm_pan, vec=(1.36, 4.02, 0.06), verts=bm_pan.verts)
    bmesh.ops.translate(bm_pan, vec=(0.0, 0.0, 0.215), verts=bm_pan.verts)
    # Narrow around wheel wells so pan never protrudes into wheel arches
    for v in bm_pan.verts:
        if abs(v.co.x) > 0.44:
            v.co.x = math.copysign(0.44, v.co.x)
    obj_pan = make_obj("CometUnderbody", bm_pan, mats["dark_trim"], parent=parent, smooth=False)
    # Add mid-floor widening between axles
    bm_mid = bmesh.new()
    bmesh.ops.create_cube(bm_mid, size=1.0)
    bmesh.ops.scale(bm_mid, vec=(1.52, 1.92, 0.055), verts=bm_mid.verts)
    bmesh.ops.translate(bm_mid, vec=(0.0, 0.0, 0.205), verts=bm_mid.verts)
    make_obj("CometFloorPan", bm_mid, mats["dark_trim"], parent=parent, smooth=False)

    # 2. Curved dark matte wheel-arch liners (4 tubs closing every wheel well cleanly)
    bm_tub = bmesh.new()
    segs = 20
    r_tub = ARCH_RADIUS - 0.014
    for axle_y in (AXLE_FRONT_Y, AXLE_REAR_Y):
        inner_x = 0.42
        outer_x = 0.875
        ring_in = []
        ring_out = []
        for s in range(segs + 1):
            ang = math.radians(_lerp(-22.0, 202.0, s / segs))
            wy = axle_y - r_tub * math.cos(ang)
            wz = WHEEL_Z + r_tub * math.sin(ang)
            ring_in.append(bm_tub.verts.new((inner_x, wy, wz)))
            ring_out.append(bm_tub.verts.new((outer_x, wy, wz)))
        for s in range(segs):
            f = bm_tub.faces.new((ring_in[s], ring_out[s], ring_out[s + 1], ring_in[s + 1]))
            f.smooth = True
        # Inner vertical closing bulkhead wall at x = inner_x
        center_v = bm_tub.verts.new((inner_x, axle_y, WHEEL_Z - 0.05))
        for s in range(segs):
            f = bm_tub.faces.new((center_v, ring_in[s + 1], ring_in[s]))
            f.smooth = True

    obj_tub = make_obj("CometWheelWellLiners", bm_tub, mats["dark_trim"], parent=parent)
    add_mirror_x(obj_tub)
    add_subsurf_and_normals(obj_tub, levels=1)

    # 3. Recessed front radiator / headlight cavity backing plate & rear tail cove panel
    bm_cav = bmesh.new()
    # Front cavity
    v_f = [
        bm_cav.verts.new((-0.78, -2.025, 0.39)),
        bm_cav.verts.new((0.78, -2.025, 0.39)),
        bm_cav.verts.new((0.77, -2.025, 0.77)),
        bm_cav.verts.new((-0.77, -2.025, 0.77)),
    ]
    bm_cav.faces.new(v_f)
    # Rear tail cove backing (recessed behind triple taillights & BSIDE-89 plate)
    v_r = [
        bm_cav.verts.new((-0.79, 2.045, 0.41)),
        bm_cav.verts.new((-0.78, 2.045, 0.815)),
        bm_cav.verts.new((0.78, 2.045, 0.815)),
        bm_cav.verts.new((0.79, 2.045, 0.41)),
    ]
    bm_cav.faces.new(v_r)
    make_obj("CometFasciaBacking", bm_cav, mats["dark_trim"], parent=parent, smooth=False)


# ---------------------------------------------------------------------------
# Sculpted Cabin Greenhouse, Pillars, Chrome Window Trim & Curved Tinted Glass
# ---------------------------------------------------------------------------


def _make_tapered_pillar(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    w0: float,
    d0: float,
    w1: float,
    d1: float,
    steps: int = 5,
) -> None:
    """Create a smoothly lofted rounded-rectangular pillar between two 3D points."""
    rings = []
    for k in range(steps + 1):
        t = k / steps
        c = p0.lerp(p1, t)
        w = _lerp(w0, w1, t) * 0.5
        d = _lerp(d0, d1, t) * 0.5
        # Slight outward bow along mid-span for automotive curvature
        bow = math.sin(t * math.pi) * 0.015
        c_bowed = c + Vector((bow, 0.0, bow * 0.5))
        ring = [
            bm.verts.new(c_bowed + Vector((-w, -d, 0.0))),
            bm.verts.new(c_bowed + Vector((w, -d, 0.0))),
            bm.verts.new(c_bowed + Vector((w, d, 0.0))),
            bm.verts.new(c_bowed + Vector((-w, d, 0.0))),
        ]
        rings.append(ring)

    for k in range(steps):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(4):
            sn = (s + 1) % 4
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            f.smooth = True
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))


def build_cabin_and_glass(parent: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> None:
    """Build sculpted roof cap, A/B/C pillars, chrome window moldings, and curved tinted glass."""
    # 1A. Painted Roof Cap (dedicated Solidify sheet so pillars don't get double-solidified!)
    bm_roof = bmesh.new()
    roof_ys = [-0.20, -0.02, 0.18, 0.38, 0.58]
    roof_grid = []
    for idx, y in enumerate(roof_ys):
        t = idx / (len(roof_ys) - 1)
        x_rail = _lerp(0.625, 0.640, math.sin(t * math.pi * 0.7))
        z_rail = _lerp(1.285, 1.292, math.sin(t * math.pi))
        z_mid = z_rail + 0.036 + 0.008 * math.sin(t * math.pi)
        z_cen = z_rail + 0.048 + 0.010 * math.sin(t * math.pi)
        row = [
            bm_roof.verts.new((x_rail, y, z_rail)),
            bm_roof.verts.new((x_rail * 0.68, y, z_mid)),
            bm_roof.verts.new((x_rail * 0.34, y, z_cen - 0.004)),
            bm_roof.verts.new((0.0, y, z_cen)),
        ]
        roof_grid.append(row)

    for i in range(len(roof_grid) - 1):
        for j in range(3):
            f = bm_roof.faces.new((
                roof_grid[i][j],
                roof_grid[i + 1][j],
                roof_grid[i + 1][j + 1],
                roof_grid[i][j + 1],
            ))
            f.smooth = True

    crease_layer = bm_roof.edges.layers.float.new("crease_edge")
    rail_verts = {row[0] for row in roof_grid}
    for e in bm_roof.edges:
        if e.verts[0] in rail_verts and e.verts[1] in rail_verts:
            e[crease_layer] = 0.72

    assign_box_uv(bm_roof, scale=0.65)
    roof_obj = make_obj("CometRoofCap", bm_roof, mats["paint"], parent=parent)
    add_mirror_x(roof_obj)
    sol = roof_obj.modifiers.new(name="RoofThickness", type="SOLIDIFY")
    sol.thickness = 0.022
    sol.offset = -1.0
    add_subsurf_and_normals(roof_obj, levels=2)

    # 1B. Sculpted A-Pillars & Sweeping Sail C-Pillars (clean solid meshes, NO Solidify!)
    bm_pil = bmesh.new()
    _make_tapered_pillar(
        bm_pil,
        Vector((0.755, -0.60, 0.855)),
        Vector((0.620, -0.19, 1.285)),
        w0=0.050,
        d0=0.056,
        w1=0.040,
        d1=0.046,
        steps=5,
    )

    c_steps = 6
    c_rings = []
    for k in range(c_steps + 1):
        t = k / c_steps
        x_out = _lerp(0.625, 0.770, t ** 0.85)
        x_in = _lerp(0.545, 0.648, t ** 0.9)
        y_front = _lerp(0.47, 0.96, t)
        y_back = _lerp(0.565, 1.20, t)
        z_top = _lerp(1.276, 0.865, t ** 1.05) + 0.010 * math.sin(t * math.pi)
        z_bot = z_top - 0.030
        ring = [
            bm_pil.verts.new((x_out, y_front, z_bot)),
            bm_pil.verts.new((x_out, y_back, z_top)),
            bm_pil.verts.new((x_in, y_back, z_top)),
            bm_pil.verts.new((x_in, y_front, z_bot)),
        ]
        c_rings.append(ring)
    for k in range(c_steps):
        r0, r1 = c_rings[k], c_rings[k + 1]
        for s in range(4):
            sn = (s + 1) % 4
            f = bm_pil.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            f.smooth = True
    bm_pil.faces.new(tuple(reversed(c_rings[0])))
    bm_pil.faces.new(tuple(c_rings[-1]))

    assign_box_uv(bm_pil, scale=0.65)
    pil_obj = make_obj("CometPillars", bm_pil, mats["paint"], parent=parent)
    add_mirror_x(pil_obj)
    add_subsurf_and_normals(pil_obj, levels=2)

    # 2. Chrome Window Moldings (windshield trim, drip rail, B-pillar divider, vent-wing post, beltline trim)
    bm_trim = bmesh.new()

    def _add_tube_strip(pts_list: Sequence[Vector], radius: float = 0.010) -> None:
        n_seg = 6
        rings = []
        for idx, p in enumerate(pts_list):
            if idx == 0:
                tang = (pts_list[1] - pts_list[0]).normalized()
            elif idx == len(pts_list) - 1:
                tang = (pts_list[-1] - pts_list[-2]).normalized()
            else:
                tang = (pts_list[idx + 1] - pts_list[idx - 1]).normalized()
            up_ref = Vector((0, 0, 1)) if abs(tang.z) < 0.9 else Vector((1, 0, 0))
            n1 = tang.cross(up_ref).normalized()
            n2 = tang.cross(n1).normalized()
            ring = []
            for s in range(n_seg):
                ang = (2.0 * math.pi * s) / n_seg
                off = (n1 * math.cos(ang) + n2 * math.sin(ang)) * radius
                ring.append(bm_trim.verts.new(p + off))
            rings.append(ring)
        for k in range(len(rings) - 1):
            r0, r1 = rings[k], rings[k + 1]
            for s in range(n_seg):
                sn = (s + 1) % n_seg
                f = bm_trim.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.smooth = True

    # Windshield chrome surround (half loop from center cowl -> corner -> A-pillar -> center header)
    _add_tube_strip([
        Vector((0.0, -0.635, 0.872)),
        Vector((0.38, -0.625, 0.868)),
        Vector((0.74, -0.595, 0.862)),
        Vector((0.68, -0.39, 1.08)),
        Vector((0.618, -0.195, 1.285)),
        Vector((0.32, -0.205, 1.320)),
        Vector((0.0, -0.208, 1.330)),
    ], radius=0.010)

    # Roof drip rail & C-pillar outer window molding
    _add_tube_strip([
        Vector((0.625, -0.19, 1.285)),
        Vector((0.638, 0.08, 1.292)),
        Vector((0.642, 0.36, 1.292)),
        Vector((0.632, 0.56, 1.285)),
        Vector((0.695, 0.84, 1.075)),
        Vector((0.755, 1.12, 0.875)),
    ], radius=0.010)

    # Beltline chrome door-sill molding along window base
    _add_tube_strip([
        Vector((0.755, -0.58, 0.858)),
        Vector((0.768, -0.15, 0.850)),
        Vector((0.775, 0.30, 0.852)),
        Vector((0.770, 0.78, 0.865)),
        Vector((0.758, 1.12, 0.875)),
    ], radius=0.011)

    # Rear backlight window chrome surround
    _add_tube_strip([
        Vector((0.0, 0.585, 1.335)),
        Vector((0.30, 0.582, 1.325)),
        Vector((0.555, 0.575, 1.285)),
        Vector((0.610, 0.88, 1.075)),
        Vector((0.645, 1.175, 0.870)),
        Vector((0.32, 1.185, 0.868)),
        Vector((0.0, 1.188, 0.868)),
    ], radius=0.010)

    # Classic 1963 slender chrome B-pillar divider & vent-wing post
    _add_tube_strip([
        Vector((0.748, 0.28, 0.858)),
        Vector((0.688, 0.28, 1.075)),
        Vector((0.638, 0.28, 1.288)),
    ], radius=0.011)
    _add_tube_strip([
        Vector((0.755, -0.34, 0.856)),
        Vector((0.700, -0.27, 1.075)),
        Vector((0.630, -0.18, 1.284)),
    ], radius=0.008)

    trim_obj = make_obj("CometWindowChromeTrim", bm_trim, mats["chrome"], parent=parent)
    add_mirror_x(trim_obj)

    # 3. Curved Tinted Glass (Windshield, Rear Window, Side Windows)
    bm_glass = bmesh.new()

    # Front curved windshield (half-mesh mirrored)
    nx_w, nz_w = 5, 5
    w_grid = []
    for iz in range(nz_w):
        tz = iz / (nz_w - 1)
        row = []
        for ix in range(nx_w):
            tx = ix / (nx_w - 1)
            x_max = _lerp(0.735, 0.612, tz)
            x = tx * x_max
            # Wrap-around curve in Y and crown in Z
            wrap_y = 0.040 * (tx ** 2)
            y = _lerp(-0.630, -0.200, tz) + wrap_y
            z = _lerp(0.865, 1.322, tz) - 0.036 * (tx ** 2) + 0.012 * math.sin(tz * math.pi)
            row.append(bm_glass.verts.new((x, y, z)))
        w_grid.append(row)
    for iz in range(nz_w - 1):
        for ix in range(nx_w - 1):
            f = bm_glass.faces.new((
                w_grid[iz][ix],
                w_grid[iz][ix + 1],
                w_grid[iz + 1][ix + 1],
                w_grid[iz + 1][ix],
            ))
            f.smooth = True

    # Rear curved backlight window
    r_grid = []
    for iz in range(nz_w):
        tz = iz / (nz_w - 1)
        row = []
        for ix in range(nx_w):
            tx = ix / (nx_w - 1)
            x_max = _lerp(0.640, 0.550, tz)
            x = tx * x_max
            wrap_y = -0.025 * (tx ** 2)
            y = _lerp(1.182, 0.585, tz) + wrap_y
            z = _lerp(0.868, 1.328, tz) - 0.038 * (tx ** 2) + 0.014 * math.sin(tz * math.pi)
            row.append(bm_glass.verts.new((x, y, z)))
        r_grid.append(row)
    for iz in range(nz_w - 1):
        for ix in range(nx_w - 1):
            f = bm_glass.faces.new((
                r_grid[iz][ix],
                r_grid[iz + 1][ix],
                r_grid[iz + 1][ix + 1],
                r_grid[iz][ix + 1],
            ))
            f.smooth = True

    # Side door + quarter window glass
    ny_s, nz_s = 7, 4
    s_grid = []
    for iz in range(nz_s):
        tz = iz / (nz_s - 1)
        row = []
        y_start = _lerp(-0.585, -0.185, tz)
        y_end = _lerp(1.105, 0.560, tz)
        for iy in range(ny_s):
            ty = iy / (ny_s - 1)
            y = _lerp(y_start, y_end, ty)
            # Tumblehome inward tilt + slight outward curve
            x = _lerp(0.745, 0.625, tz) + 0.014 * math.sin(ty * math.pi)
            z = _lerp(0.855, 1.286, tz)
            row.append(bm_glass.verts.new((x, y, z)))
        s_grid.append(row)
    for iz in range(nz_s - 1):
        for iy in range(ny_s - 1):
            f = bm_glass.faces.new((
                s_grid[iz][iy],
                s_grid[iz][iy + 1],
                s_grid[iz + 1][iy + 1],
                s_grid[iz + 1][iy],
            ))
            f.smooth = True

    glass_obj = make_obj("CometTintedGlass", bm_glass, mats["glass"], parent=parent)
    add_mirror_x(glass_obj)
    add_subsurf_and_normals(glass_obj, levels=1)


# ---------------------------------------------------------------------------
# Detailed Visible Interior (Dash, 3-Spoke Steering Wheel, Bucket Seats, Shifter)
# ---------------------------------------------------------------------------


def build_interior(parent: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> None:
    """Build visible cabin interior: floor/tunnel, dash, gauges, steering wheel, seats, shifter, mirror."""
    # 1. Interior cabin tub, center transmission tunnel & rear parcel shelf
    bm_tub = bmesh.new()
    # Floor carpet base
    bmesh.ops.create_cube(bm_tub, size=1.0)
    bmesh.ops.scale(bm_tub, vec=(1.36, 1.72, 0.04), verts=bm_tub.verts)
    bmesh.ops.translate(bm_tub, vec=(0.0, 0.22, 0.255), verts=bm_tub.verts)
    # Center transmission tunnel
    bm_tun = bmesh.new()
    bmesh.ops.create_cube(bm_tun, size=1.0)
    bmesh.ops.scale(bm_tun, vec=(0.24, 1.65, 0.19), verts=bm_tun.verts)
    bmesh.ops.translate(bm_tun, vec=(0.0, 0.20, 0.34), verts=bm_tun.verts)
    bmesh.ops.bevel(bm_tun, geom=bm_tun.edges, offset=0.05, segments=2, affect="EDGES")
    # Merge tunnel into tub
    for f in bm_tun.faces:
        verts = [bm_tub.verts.new(v.co) for v in f.verts]
        bm_tub.faces.new(verts).smooth = True
    bm_tun.free()

    # Rear parcel shelf behind back seat
    bm_sh = bmesh.new()
    bmesh.ops.create_cube(bm_sh, size=1.0)
    bmesh.ops.scale(bm_sh, vec=(1.28, 0.40, 0.05), verts=bm_sh.verts)
    bmesh.ops.translate(bm_sh, vec=(0.0, 0.96, 0.81), verts=bm_sh.verts)
    for f in bm_sh.faces:
        verts = [bm_tub.verts.new(v.co) for v in f.verts]
        bm_tub.faces.new(verts).smooth = True
    bm_sh.free()
    make_obj("CometInteriorTub", bm_tub, mats["carpet"], parent=parent)

    # 2. Dashboard cowl + lower dash fascia + chrome trim strip + 3 round gauges
    bm_dash = bmesh.new()
    bmesh.ops.create_cube(bm_dash, size=1.0)
    bmesh.ops.scale(bm_dash, vec=(1.36, 0.34, 0.22), verts=bm_dash.verts)
    bmesh.ops.bevel(bm_dash, geom=bm_dash.edges, offset=0.045, segments=3, affect="EDGES")
    bmesh.ops.translate(bm_dash, vec=(0.0, -0.46, 0.77), verts=bm_dash.verts)
    # Instrument binnacle hood over driver side (+X = left-hand drive facing -Y)
    bm_hood = bmesh.new()
    bmesh.ops.create_cube(bm_hood, size=1.0)
    bmesh.ops.scale(bm_hood, vec=(0.44, 0.26, 0.11), verts=bm_hood.verts)
    bmesh.ops.bevel(bm_hood, geom=bm_hood.edges, offset=0.035, segments=2, affect="EDGES")
    bmesh.ops.translate(bm_hood, vec=(0.35, -0.42, 0.87), verts=bm_hood.verts)
    for f in bm_hood.faces:
        verts = [bm_dash.verts.new(v.co) for v in f.verts]
        bm_dash.faces.new(verts).smooth = True
    bm_hood.free()
    dash_obj = make_obj("CometDashboard", bm_dash, mats["dash"], parent=parent)
    add_subsurf_and_normals(dash_obj, levels=1)

    # 3 recessed instrument gauges in chrome bezels (at driver X = +0.23, +0.35, +0.47)
    bm_gauges = bmesh.new()
    for gx, gr in ((0.24, 0.032), (0.35, 0.042), (0.46, 0.032)):
        # Chrome bezel ring
        res_ring = bmesh.ops.create_cone(
            bm_gauges,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=gr,
            radius2=gr,
            depth=0.024,
            matrix=Matrix.Translation((gx, -0.30, 0.835)) @ Matrix.Rotation(math.radians(82.0), 4, "X"),
        )
        for v in res_ring["verts"]:
            for f in v.link_faces:
                f.material_index = 0
                f.smooth = True
        # Glowing gauge dial face
        res_face = bmesh.ops.create_cone(
            bm_gauges,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=gr * 0.80,
            radius2=gr * 0.80,
            depth=0.008,
            matrix=Matrix.Translation((gx, -0.292, 0.835)) @ Matrix.Rotation(math.radians(82.0), 4, "X"),
        )
        for v in res_face["verts"]:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    # Chrome glovebox trim bar on passenger side (-X)
    bmesh.ops.create_cube(
        bm_gauges,
        size=1.0,
        matrix=Matrix.Translation((-0.34, -0.292, 0.785)) @ Matrix.Diagonal((0.46, 0.016, 0.018, 1.0)),
    )
    make_obj("CometDashGauges", bm_gauges, [mats["chrome"], mats["gauge_face"]], parent=parent)

    # 3. Classic 3-Spoke Chrome & Rim Steering Wheel (Driver side X = +0.35)
    bm_wheel = bmesh.new()
    sw_center = Vector((0.35, -0.18, 0.81))
    sw_tilt = Matrix.Rotation(math.radians(66.0), 4, "X")  # Tilted toward driver
    sw_xform = Matrix.Translation(sw_center) @ sw_tilt

    # Rim torus (R=0.175, r=0.015)
    n_major, n_minor = 32, 10
    R_sw, r_sw = 0.175, 0.015
    t_rings = []
    for i in range(n_major):
        u = (2.0 * math.pi * i) / n_major
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(n_minor):
            v = (2.0 * math.pi * j) / n_minor
            rad = R_sw + r_sw * math.cos(v)
            p_local = Vector((rad * cu, rad * su, r_sw * math.sin(v)))
            ring.append(bm_wheel.verts.new(sw_xform @ p_local))
        t_rings.append(ring)
    for i in range(n_major):
        inext = (i + 1) % n_major
        for j in range(n_minor):
            jnext = (j + 1) % n_minor
            f = bm_wheel.faces.new((
                t_rings[i][j],
                t_rings[inext][j],
                t_rings[inext][jnext],
                t_rings[i][jnext],
            ))
            f.smooth = True
            f.material_index = 0  # Dark leather/bakelite rim

    # Steering column shaft + center horn boss + 3 chrome spokes
    col_mat = sw_xform @ Matrix.Translation((0.0, 0.0, -0.14))
    res_col = bmesh.ops.create_cone(
        bm_wheel,
        cap_ends=True,
        cap_tris=False,
        segments=16,
        radius1=0.028,
        radius2=0.024,
        depth=0.28,
        matrix=col_mat,
    )
    for v in res_col["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            f.smooth = True

    res_boss = bmesh.ops.create_cone(
        bm_wheel,
        cap_ends=True,
        cap_tris=False,
        segments=20,
        radius1=0.044,
        radius2=0.038,
        depth=0.045,
        matrix=sw_xform @ Matrix.Translation((0.0, 0.0, 0.01)),
    )
    for v in res_boss["verts"]:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True

    for ang_deg in (210.0, 330.0, 90.0):
        ang = math.radians(ang_deg)
        spoke_mat = (
            sw_xform
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((R_sw * 0.5, 0.0, -0.008))
            @ Matrix.Diagonal((R_sw * 0.88, 0.020, 0.008, 1.0))
        )
        res_sp = bmesh.ops.create_cube(bm_wheel, size=1.0, matrix=spoke_mat)
        for v in res_sp["verts"]:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    make_obj("CometSteeringWheel", bm_wheel, [mats["dash"], mats["chrome"]], parent=parent)

    # 4. Twin Vintage Leather Bucket Seats with Headrests + Rear Bench Seat
    bm_seats = bmesh.new()

    def _add_bucket_seat(sx: float, sy: float) -> None:
        # Sculpted seat cushion pan
        res_pan = bmesh.ops.create_cube(bm_seats, size=1.0)
        bmesh.ops.scale(bm_seats, vec=(0.46, 0.48, 0.13), verts=res_pan["verts"])
        for v in res_pan["verts"]:
            if abs(v.co.x) > 0.15 and v.co.z > 0.0:
                v.co.z += 0.025
        bev_pan = bmesh.ops.bevel(
            bm_seats,
            geom=list({e for v in res_pan["verts"] for e in v.link_edges}),
            offset=0.045,
            segments=3,
            affect="EDGES",
        )
        pan_verts = [v for v in bev_pan["verts"] if v.is_valid]
        bmesh.ops.translate(bm_seats, vec=(sx, sy, 0.36), verts=pan_verts)

        # Recline backrest
        res_back = bmesh.ops.create_cube(bm_seats, size=1.0)
        bmesh.ops.scale(bm_seats, vec=(0.45, 0.13, 0.54), verts=res_back["verts"])
        for v in res_back["verts"]:
            if abs(v.co.x) > 0.14 and v.co.y < 0.0:
                v.co.y -= 0.028  # Side bolster wrap
        bev_back = bmesh.ops.bevel(
            bm_seats,
            geom=list({e for v in res_back["verts"] for e in v.link_edges}),
            offset=0.042,
            segments=3,
            affect="EDGES",
        )
        back_verts = [v for v in bev_back["verts"] if v.is_valid]
        bmesh.ops.rotate(
            bm_seats,
            cent=(0.0, 0.0, 0.0),
            matrix=Matrix.Rotation(math.radians(17.0), 3, "X"),
            verts=back_verts,
        )
        bmesh.ops.translate(bm_seats, vec=(sx, sy + 0.23, 0.64), verts=back_verts)

        # Vintage headrest
        res_hr = bmesh.ops.create_cube(bm_seats, size=1.0)
        bmesh.ops.scale(bm_seats, vec=(0.24, 0.10, 0.14), verts=res_hr["verts"])
        bev_hr = bmesh.ops.bevel(
            bm_seats,
            geom=list({e for v in res_hr["verts"] for e in v.link_edges}),
            offset=0.032,
            segments=3,
            affect="EDGES",
        )
        hr_verts = [v for v in bev_hr["verts"] if v.is_valid]
        bmesh.ops.rotate(
            bm_seats,
            cent=(0.0, 0.0, 0.0),
            matrix=Matrix.Rotation(math.radians(10.0), 3, "X"),
            verts=hr_verts,
        )
        bmesh.ops.translate(bm_seats, vec=(sx, sy + 0.32, 0.96), verts=hr_verts)

    _add_bucket_seat(0.35, 0.05)   # Driver
    _add_bucket_seat(-0.35, 0.05)  # Passenger

    # Rear bench seat cushion + backrest
    res_rpan = bmesh.ops.create_cube(bm_seats, size=1.0)
    bmesh.ops.scale(bm_seats, vec=(1.22, 0.44, 0.14), verts=res_rpan["verts"])
    bev_rpan = bmesh.ops.bevel(
        bm_seats,
        geom=list({e for v in res_rpan["verts"] for e in v.link_edges}),
        offset=0.04,
        segments=2,
        affect="EDGES",
    )
    bmesh.ops.translate(bm_seats, vec=(0.0, 0.66, 0.35), verts=[v for v in bev_rpan["verts"] if v.is_valid])

    res_rback = bmesh.ops.create_cube(bm_seats, size=1.0)
    bmesh.ops.scale(bm_seats, vec=(1.22, 0.14, 0.44), verts=res_rback["verts"])
    bev_rback = bmesh.ops.bevel(
        bm_seats,
        geom=list({e for v in res_rback["verts"] for e in v.link_edges}),
        offset=0.04,
        segments=2,
        affect="EDGES",
    )
    rback_verts = [v for v in bev_rback["verts"] if v.is_valid]
    bmesh.ops.rotate(
        bm_seats,
        cent=(0.0, 0.0, 0.0),
        matrix=Matrix.Rotation(math.radians(18.0), 3, "X"),
        verts=rback_verts,
    )
    bmesh.ops.translate(bm_seats, vec=(0.0, 0.86, 0.61), verts=rback_verts)

    assign_box_uv(bm_seats, scale=1.2)
    seats_obj = make_obj("CometLeatherSeats", bm_seats, mats["leather"], parent=parent)
    add_subsurf_and_normals(seats_obj, levels=1)

    # 5. Center Floor Gear Shifter (chrome stalk + white cue-ball knob) & Rearview Mirror
    bm_shifter = bmesh.new()
    # Leather boot base
    res_boot = bmesh.ops.create_cone(
        bm_shifter,
        cap_ends=True,
        cap_tris=False,
        segments=16,
        radius1=0.055,
        radius2=0.022,
        depth=0.08,
        matrix=Matrix.Translation((0.0, -0.08, 0.46)),
    )
    for v in res_boot["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            f.smooth = True
    # Chrome angled shifter stalk
    stalk_mat = Matrix.Translation((0.0, -0.05, 0.57)) @ Matrix.Rotation(math.radians(16.0), 4, "X")
    res_st = bmesh.ops.create_cone(
        bm_shifter,
        cap_ends=True,
        cap_tris=False,
        segments=12,
        radius1=0.008,
        radius2=0.007,
        depth=0.20,
        matrix=stalk_mat,
    )
    for v in res_st["verts"]:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True
    # Classic white cue-ball shift knob
    res_kb = bmesh.ops.create_uvsphere(
        bm_shifter,
        u_segments=16,
        v_segments=12,
        radius=0.024,
        matrix=Matrix.Translation((0.0, -0.02, 0.67)),
    )
    for v in res_kb["verts"]:
        for f in v.link_faces:
            f.material_index = 2
            f.smooth = True

    # Interior rearview mirror hanging from windshield header
    res_mir = bmesh.ops.create_cube(
        bm_shifter,
        size=1.0,
        matrix=Matrix.Translation((0.0, -0.25, 1.22)) @ Matrix.Diagonal((0.18, 0.024, 0.052, 1.0)),
    )
    for v in res_mir["verts"]:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True
    res_arm = bmesh.ops.create_cone(
        bm_shifter,
        cap_ends=True,
        cap_tris=False,
        segments=8,
        radius1=0.006,
        radius2=0.006,
        depth=0.08,
        matrix=Matrix.Translation((0.0, -0.23, 1.26)) @ Matrix.Rotation(math.radians(20.0), 4, "X"),
    )
    for v in res_arm["verts"]:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True

    make_obj(
        "CometShifterAndMirror",
        bm_shifter,
        [mats["dash"], mats["chrome"], mats["white_knob"]],
        parent=parent,
    )


# ---------------------------------------------------------------------------
# Front Grille, Quad Headlights, Wraparound Bumpers, Taillights & License Plate
# ---------------------------------------------------------------------------


def build_fascia_and_brightwork(
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Build quad chrome headlights, slatted grille, triple ruby taillights, bumpers, plate, trim."""
    # 1. Front Horizontal Slatted Chrome Grille + Perimeter Bezel + Center Mercury Crest
    bm_grille = bmesh.new()
    # Chrome perimeter bezel framing the recessed front fascia (headlights + grille)
    # Upper and lower horizontal grille header bars
    for bz in (0.535, 0.735):
        n_seg = 11
        rings = []
        for k in range(n_seg):
            tx = k / (n_seg - 1)
            x = tx * 0.785
            y = -2.092 + 0.035 * (tx ** 1.4)
            ring = [
                bm_grille.verts.new((x, y - 0.015, bz - 0.012)),
                bm_grille.verts.new((x, y + 0.020, bz - 0.012)),
                bm_grille.verts.new((x, y + 0.020, bz + 0.012)),
                bm_grille.verts.new((x, y - 0.015, bz + 0.012)),
            ]
            rings.append(ring)
        for k in range(n_seg - 1):
            r0, r1 = rings[k], rings[k + 1]
            for s in range(4):
                sn = (s + 1) % 4
                bm_grille.faces.new((r0[s], r0[sn], r1[sn], r1[s])).smooth = True
        bm_grille.faces.new(tuple(rings[-1]))

    # 5 horizontal bright slats sweeping from center prow X=0 out to X=0.455
    for sz in (0.568, 0.602, 0.635, 0.668, 0.702):
        thick = 0.011 if abs(sz - 0.635) < 0.01 else 0.007
        n_seg = 9
        rings = []
        for k in range(n_seg):
            tx = k / (n_seg - 1)
            x = tx * 0.455
            y = -2.085 + 0.022 * (tx ** 1.3)
            ring = [
                bm_grille.verts.new((x, y - 0.018, sz - thick)),
                bm_grille.verts.new((x, y + 0.012, sz - thick)),
                bm_grille.verts.new((x, y + 0.012, sz + thick)),
                bm_grille.verts.new((x, y - 0.018, sz + thick)),
            ]
            rings.append(ring)
        for k in range(n_seg - 1):
            r0, r1 = rings[k], rings[k + 1]
            for s in range(4):
                sn = (s + 1) % 4
                bm_grille.faces.new((r0[s], r0[sn], r1[sn], r1[s])).smooth = True
        bm_grille.faces.new(tuple(rings[-1]))

    # Vertical grille ribs + center Mercury crest bar + side headlamp divider
    for vx in (0.0, 0.15, 0.30, 0.455, 0.785):
        w = 0.020 if vx == 0.0 else (0.014 if vx in (0.455, 0.785) else 0.006)
        tx = vx / 0.785
        y = -2.088 + 0.032 * (tx ** 1.4)
        bmesh.ops.create_cube(
            bm_grille,
            size=1.0,
            matrix=Matrix.Translation((vx, y, 0.635)) @ Matrix.Diagonal((w, 0.026, 0.200, 1.0)),
        )

    # Rear tail cove chrome upper & lower horizontal bezel frame
    for rbz in (0.618, 0.806):
        bmesh.ops.create_cube(
            bm_grille,
            size=1.0,
            matrix=Matrix.Translation((0.395, 2.084, rbz)) @ Matrix.Diagonal((0.81, 0.024, 0.016, 1.0)),
        )
    bmesh.ops.create_cube(
        bm_grille,
        size=1.0,
        matrix=Matrix.Translation((0.795, 2.084, 0.712)) @ Matrix.Diagonal((0.018, 0.024, 0.195, 1.0)),
    )

    grille_obj = make_obj("CometFrontGrille", bm_grille, mats["chrome"], parent=parent)
    add_mirror_x(grille_obj)

    # 2. Recessed Quad Round Chrome Headlights (2 per side -> 4 total)
    bm_hl = bmesh.new()
    for hx in (0.555, 0.715):
        hy = -2.065 + 0.015 * ((hx - 0.555) / 0.16)
        hz = 0.655
        r_bez = 0.068
        # Chrome bezel torus/ring facing -Y
        n_seg = 24
        prof_bez = [
            (-0.020, r_bez * 0.78),
            (-0.028, r_bez * 0.90),
            (-0.030, r_bez * 1.00),
            (-0.010, r_bez * 1.04),
            (0.016, r_bez * 1.02),
        ]
        # Lathe around Y axis (swap X/Y after lathe)
        rings = []
        for s in range(n_seg):
            ang = (2.0 * math.pi * s) / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            ring = [bm_hl.verts.new((hx + r * ca, hy + dy, hz + r * sa)) for dy, r in prof_bez]
            rings.append(ring)
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            for j in range(len(prof_bez) - 1):
                f = bm_hl.faces.new((rings[s][j], rings[sn][j], rings[sn][j + 1], rings[s][j + 1]))
                f.smooth = True
                f.material_index = 0

        # Warm glowing reflector dish behind lens
        res_glow = bmesh.ops.create_cone(
            bm_hl,
            cap_ends=True,
            cap_tris=False,
            segments=24,
            radius1=r_bez * 0.84,
            radius2=r_bez * 0.55,
            depth=0.024,
            matrix=Matrix.Translation((hx, hy - 0.002, hz)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
        )
        for v in res_glow["verts"]:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

        # Slightly domed glass outer headlight lens
        res_lens = bmesh.ops.create_uvsphere(
            bm_hl,
            u_segments=20,
            v_segments=10,
            radius=r_bez * 0.85,
            matrix=Matrix.Translation((hx, hy - 0.018, hz)) @ Matrix.Diagonal((1.0, 0.22, 1.0, 1.0)),
        )
        for v in res_lens["verts"]:
            for f in v.link_faces:
                f.material_index = 2
                f.smooth = True

    # Lower front amber parking/turn signal lenses
    res_sig = bmesh.ops.create_cube(
        bm_hl,
        size=1.0,
        matrix=Matrix.Translation((0.64, -2.07, 0.45)) @ Matrix.Diagonal((0.12, 0.028, 0.036, 1.0)),
    )
    for v in res_sig["verts"]:
        for f in v.link_faces:
            f.material_index = 3
            f.smooth = True

    hl_obj = make_obj(
        "CometQuadHeadlights",
        bm_hl,
        [mats["chrome"], mats["headlight_glow"], mats["headlight_lens"], mats["amber_signal"]],
        parent=parent,
    )
    add_mirror_x(hl_obj)

    # 3. Triple Round Glowing Ruby Taillights in Chrome Bezels (3 per side -> 6 total!)
    bm_tl = bmesh.new()
    for idx, (tx, tz) in enumerate(((0.515, 0.695), (0.640, 0.698), (0.765, 0.702))):
        ty = 2.075 + idx * 0.006
        r_tl = 0.048
        n_seg = 22
        prof_tl = [
            (0.018, r_tl * 0.76),
            (0.025, r_tl * 0.90),
            (0.026, r_tl * 1.00),
            (0.008, r_tl * 1.04),
            (-0.014, r_tl * 1.02),
        ]
        rings = []
        for s in range(n_seg):
            ang = (2.0 * math.pi * s) / n_seg
            ca, sa = math.cos(ang), math.sin(ang)
            ring = [bm_tl.verts.new((tx + r * ca, ty + dy, tz + r * sa)) for dy, r in prof_tl]
            rings.append(ring)
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            for j in range(len(prof_tl) - 1):
                f = bm_tl.faces.new((rings[s][j], rings[s][j + 1], rings[sn][j + 1], rings[sn][j]))
                f.smooth = True
                f.material_index = 0

        # Glowing ruby taillight lens cone
        res_ruby = bmesh.ops.create_uvsphere(
            bm_tl,
            u_segments=20,
            v_segments=10,
            radius=r_tl * 0.82,
            matrix=Matrix.Translation((tx, ty + 0.014, tz)) @ Matrix.Diagonal((1.0, 0.30, 1.0, 1.0)),
        )
        for v in res_ruby["verts"]:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

        # Innermost lens has classic central white reverse dot
        if idx == 0:
            res_rev = bmesh.ops.create_uvsphere(
                bm_tl,
                u_segments=14,
                v_segments=8,
                radius=r_tl * 0.36,
                matrix=Matrix.Translation((tx, ty + 0.022, tz)) @ Matrix.Diagonal((1.0, 0.28, 1.0, 1.0)),
            )
            for v in res_rev["verts"]:
                for f in v.link_faces:
                    f.material_index = 2
                    f.smooth = True

    tl_obj = make_obj(
        "CometTripleTaillights",
        bm_tl,
        [mats["chrome"], mats["taillight_ruby"], mats["reverse_lens"]],
        parent=parent,
    )
    add_mirror_x(tl_obj)

    # 4. Wraparound Bright Chrome Front & Rear Bumpers with Bumperettes
    def _build_bumper(name: str, is_front: bool) -> None:
        bm_b = bmesh.new()
        sign = -1.0 if is_front else 1.0
        # Sweep from center X=0 out to corner wraparound
        n_u = 12
        # C-channel bumper blade profile
        prof = [
            (0.025, -0.055),
            (-0.012, -0.052),
            (-0.026, -0.028),
            (-0.030, 0.0),
            (-0.026, 0.028),
            (-0.012, 0.052),
            (0.025, 0.055),
        ]
        rings = []
        z_base = 0.385 if is_front else 0.405
        for i in range(n_u):
            t = i / (n_u - 1)
            if t < 0.72:
                # Gently bowed across front/rear face
                s = t / 0.72
                x = s * 0.78
                y = sign * (2.210 - 0.065 * (s ** 1.8))
                nx_dir = 0.25 * s
                ny_dir = sign
            else:
                # Wrap smoothly around fender corner!
                s = (t - 0.72) / 0.28
                ang = s * math.radians(78.0)
                x = 0.78 + 0.095 * math.sin(ang)
                y = sign * (2.145 - 0.21 * s)
                nx_dir = math.sin(ang)
                ny_dir = sign * math.cos(ang)
            tang_dir = Vector((nx_dir, ny_dir, 0.0)).normalized()
            ring = []
            for d_out, dz in prof:
                pos = Vector((x, y, z_base + dz)) - tang_dir * d_out
                ring.append(bm_b.verts.new(pos))
            rings.append(ring)

        for i in range(n_u - 1):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(len(prof) - 1):
                if is_front:
                    f = bm_b.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
                else:
                    f = bm_b.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
                f.smooth = True
        bm_b.faces.new(tuple(rings[-1]))

        # Vertical chrome bumperette (overrider) at X = 0.36
        res_ov = bmesh.ops.create_cube(bm_b, size=1.0)
        bmesh.ops.scale(bm_b, vec=(0.048, 0.058, 0.165), verts=res_ov["verts"])
        bev_ov = bmesh.ops.bevel(
            bm_b,
            geom=list({e for v in res_ov["verts"] for e in v.link_edges}),
            offset=0.012,
            segments=2,
            affect="EDGES",
        )
        y_ov = sign * 2.205
        bmesh.ops.translate(bm_b, vec=(0.36, y_ov, z_base + 0.015), verts=[v for v in bev_ov["verts"] if v.is_valid])

        b_obj = make_obj(name, bm_b, mats["chrome"], parent=parent)
        add_mirror_x(b_obj)
        add_subsurf_and_normals(b_obj, levels=1)

    _build_bumper("CometFrontBumper", is_front=True)
    _build_bumper("CometRearBumper", is_front=False)

    # 5. 'BSIDE-89' OREGON Rear License Plate + Chrome Frame
    bm_pl = bmesh.new()
    pw, ph, pd = 0.305, 0.155, 0.010
    py = 2.092
    pz = 0.545
    # Create plate box with exact [0..1] UVs on rear-facing (+Y) face
    res_pl = bmesh.ops.create_cube(
        bm_pl,
        size=1.0,
        matrix=Matrix.Translation((0.0, py, pz)) @ Matrix.Diagonal((pw, pd, ph, 1.0)),
    )
    uv_layer = bm_pl.loops.layers.uv.verify()
    for v in res_pl["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            f.smooth = False
            if f.normal.y > 0.5:
                for loop in f.loops:
                    co = loop.vert.co
                    u = 1.0 - (co.x + pw * 0.5) / pw  # Facing +Y from behind, -X is left -> +X is right, flip so text reads left-to-right!
                    v_uv = (co.z - (pz - ph * 0.5)) / ph
                    loop[uv_layer].uv = (u, v_uv)
            else:
                for loop in f.loops:
                    loop[uv_layer].uv = (0.02, 0.02)

    # Chrome license plate surround frame
    for fx, fy, fz, sx, sy, sz in (
        (0.0, py + 0.002, pz + ph * 0.5 + 0.006, pw + 0.024, 0.012, 0.012),
        (0.0, py + 0.002, pz - ph * 0.5 - 0.006, pw + 0.024, 0.012, 0.012),
        (-pw * 0.5 - 0.006, py + 0.002, pz, 0.012, 0.012, ph),
        (pw * 0.5 + 0.006, py + 0.002, pz, 0.012, 0.012, ph),
    ):
        res_fr = bmesh.ops.create_cube(
            bm_pl,
            size=1.0,
            matrix=Matrix.Translation((fx, fy, fz)) @ Matrix.Diagonal((sx, sy, sz, 1.0)),
        )
        for v in res_fr["verts"]:
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    make_obj("CometLicensePlate", bm_pl, [mats["plate"], mats["chrome"]], parent=parent, smooth=False)

    # 6. Side Chrome Spear Molding, Door Handles, Bullet Mirrors, Wipers & Dual Exhausts
    bm_det = bmesh.new()

    # Classic '63 Comet side chrome spear molding along mid-body
    spear_ys = [-2.08, -1.78, -1.36, -0.92, -0.40, 0.20, 0.82, 1.36, 1.80, 2.11]
    spear_rings = []
    for y in spear_ys:
        # Match mid-fender X at Z ~ 0.68
        if y < -1.36:
            t = _smoothstep(-2.14, -1.36, y)
            x = _lerp(0.835, 0.908, t)
        elif y < 0.25:
            x = 0.905 - 0.008 * math.sin(((y + 1.36) / 1.61) * math.pi)
        elif y < 1.36:
            x = _lerp(0.905, 0.916, _smoothstep(0.25, 1.36, y))
        else:
            x = _lerp(0.916, 0.852, _smoothstep(1.36, 2.14, y))
        z = _lerp(0.66, 0.72, (y + 2.14) / 4.28)
        r_sp = [
            bm_det.verts.new((x - 0.008, y, z - 0.010)),
            bm_det.verts.new((x + 0.008, y, z - 0.006)),
            bm_det.verts.new((x + 0.008, y, z + 0.006)),
            bm_det.verts.new((x - 0.008, y, z + 0.010)),
        ]
        spear_rings.append(r_sp)
    for k in range(len(spear_rings) - 1):
        r0, r1 = spear_rings[k], spear_rings[k + 1]
        for s in range(4):
            sn = (s + 1) % 4
            bm_det.faces.new((r0[s], r0[sn], r1[sn], r1[s])).smooth = True
    bm_det.faces.new(tuple(reversed(spear_rings[0])))
    bm_det.faces.new(tuple(spear_rings[-1]))

    # Chrome Door Handle at (X=0.885, Y=0.34, Z=0.775)
    res_dh = bmesh.ops.create_cube(bm_det, size=1.0)
    bmesh.ops.scale(bm_det, vec=(0.032, 0.145, 0.024), verts=res_dh["verts"])
    bev_dh = bmesh.ops.bevel(
        bm_det,
        geom=list({e for v in res_dh["verts"] for e in v.link_edges}),
        offset=0.006,
        segments=2,
        affect="EDGES",
    )
    bmesh.ops.translate(bm_det, vec=(0.892, 0.34, 0.775), verts=[v for v in bev_dh["verts"] if v.is_valid])

    # Classic Chrome Bullet Side Mirror on door front (X=0.86, Y=-0.46, Z=0.91)
    # Pedestal stalk
    bmesh.ops.create_cone(
        bm_det,
        cap_ends=True,
        cap_tris=False,
        segments=12,
        radius1=0.016,
        radius2=0.010,
        depth=0.075,
        matrix=Matrix.Translation((0.835, -0.46, 0.90)) @ Matrix.Rotation(math.radians(-35.0), 4, "Y"),
    )
    # Bullet housing
    bmesh.ops.create_cone(
        bm_det,
        cap_ends=True,
        cap_tris=False,
        segments=20,
        radius1=0.044,
        radius2=0.014,
        depth=0.115,
        matrix=Matrix.Translation((0.875, -0.46, 0.945)) @ Matrix.Rotation(math.radians(-90.0), 4, "X"),
    )

    # Dual Chrome Exhaust Pipes peeking out under rear valence (X = ±0.46, Y = 2.02..2.21, Z = 0.24)
    ex_mat = Matrix.Translation((0.46, 2.09, 0.242)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
    bmesh.ops.create_cone(
        bm_det,
        cap_ends=True,
        cap_tris=False,
        segments=18,
        radius1=0.028,
        radius2=0.028,
        depth=0.22,
        matrix=ex_mat,
    )

    # Chrome Windshield Wiper arms
    for wx in (0.14, 0.44):
        bmesh.ops.create_cube(
            bm_det,
            size=1.0,
            matrix=(
                Matrix.Translation((wx, -0.58, 0.895))
                @ Matrix.Rotation(math.radians(18.0), 4, "Z")
                @ Matrix.Diagonal((0.28, 0.010, 0.008, 1.0))
            ),
        )

    # Subtle Hood Chrome Ornament Spear along dome peak
    bmesh.ops.create_cube(
        bm_det,
        size=1.0,
        matrix=Matrix.Translation((0.0, -1.65, 0.880)) @ Matrix.Diagonal((0.022, 0.72, 0.014, 1.0)),
    )

    # Chrome rocker sill molding between wheel arches & rear fin top chrome cap
    bmesh.ops.create_cube(
        bm_det,
        size=1.0,
        matrix=Matrix.Translation((0.865, 0.0, 0.212)) @ Matrix.Diagonal((0.018, 1.94, 0.022, 1.0)),
    )
    bmesh.ops.create_cube(
        bm_det,
        size=1.0,
        matrix=(
            Matrix.Translation((0.808, 1.88, 0.922))
            @ Matrix.Rotation(math.radians(-4.5), 4, "Z")
            @ Matrix.Diagonal((0.016, 0.52, 0.014, 1.0))
        ),
    )

    det_obj = make_obj("CometChromeDetails", bm_det, mats["chrome"], parent=parent)
    add_mirror_x(det_obj)

    # Crisp contoured door shutline seams hugging the Coke-bottle flank (Y=-0.62 and Y=+0.54)
    bm_seam = bmesh.new()
    for sy_seam, x_base in ((-0.62, 0.886), (0.54, 0.890)):
        # Contoured 5-station vertical ribbon following lower->mid->beltline profile
        prof_seam = [
            (x_base - 0.016, 0.225),
            (x_base + 0.008, 0.370),
            (x_base + 0.016, 0.620),
            (x_base + 0.001, 0.855),
        ]
        s_rings = []
        for sx_p, sz_p in prof_seam:
            s_rings.append([
                bm_seam.verts.new((sx_p - 0.006, sy_seam - 0.0025, sz_p)),
                bm_seam.verts.new((sx_p + 0.003, sy_seam - 0.0025, sz_p)),
                bm_seam.verts.new((sx_p + 0.003, sy_seam + 0.0025, sz_p)),
                bm_seam.verts.new((sx_p - 0.006, sy_seam + 0.0025, sz_p)),
            ])
        for k in range(len(s_rings) - 1):
            r0, r1 = s_rings[k], s_rings[k + 1]
            for s in range(4):
                sn = (s + 1) % 4
                bm_seam.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    seam_obj = make_obj("CometDoorSeams", bm_seam, mats["dark_trim"], parent=parent, smooth=False)
    add_mirror_x(seam_obj)


# ---------------------------------------------------------------------------
# 4 Hyper-Detailed Deep-Dish 5-Spoke Chrome Mag Wheels + Tires + Brakes
# ---------------------------------------------------------------------------


def build_wheel_meshes(
    mats: dict[str, bpy.types.Material],
    spoke_phase: float = 0.0,
    suffix: str = "",
) -> tuple[bpy.types.Mesh, bpy.types.Mesh]:
    """Create shared Mesh datablocks for (rotating wheel+tire, stationary brake rotor+caliper).

    Built in local wheel space where +X faces OUTBOARD (so rotating 180 deg around Z mounts
    cleanly on the opposite side). `spoke_phase` rotates spokes inside the mesh so object
    rotation remains strictly 0/pi around Z and bound_box.min_z stays exact!
    """
    # -----------------------------------------------------------------------
    # 1. Tire + Deep-Dish Chrome Rim + 5-Spoke Mag Spider + Hubcap + Lug Nuts
    # -----------------------------------------------------------------------
    bm = bmesh.new()
    hw = TIRE_WIDTH * 0.5  # 0.110
    r_bead = RIM_RADIUS - 0.008  # 0.200
    r_mid = (RIM_RADIUS + TIRE_RADIUS) * 0.5  # 0.2665
    r_sh = TIRE_RADIUS - 0.010  # 0.315

    # Tire profile (inner bead -> inner sidewall -> tread across -> outer sidewall -> outer bead)
    tire_prof = [
        (-0.088, r_bead),      # 0 inner bead
        (-0.104, r_bead + 0.018),
        (-0.114, r_mid),       # 2 inner sidewall bulge
        (-0.106, r_sh),        # 3 inner shoulder
        (-0.092, TIRE_RADIUS - 0.002),  # 4 tread edge (start cylindrical tread UV)
        (-0.045, TIRE_RADIUS),
        (0.0, TIRE_RADIUS + 0.001),
        (0.045, TIRE_RADIUS),
        (0.092, TIRE_RADIUS - 0.002),   # 8 tread end
        (0.106, r_sh),         # 9 outer shoulder
        (0.114, r_mid),        # 10 outer sidewall bulge
        (0.104, r_bead + 0.018),
        (0.088, r_bead),       # 12 outer bead
    ]
    # Mat index: 0 = sidewall, 1 = tread
    tire_mats = [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0]
    tread_rows = {4, 5, 6, 7}
    build_lathe_mesh(
        bm,
        tire_prof,
        segments=40,
        mat_indices=tire_mats,
        uv_cylindrical_rows=tread_rows,
        uv_v_repeat=3.0,
    )

    # Deep-dish polished chrome rim barrel & lip (mat index 2 = chrome)
    rim_prof = [
        (-0.092, RIM_RADIUS - 0.025),
        (-0.096, RIM_RADIUS + 0.004),
        (-0.086, RIM_RADIUS - 0.004),
        (-0.070, RIM_RADIUS - 0.026),
        (0.015, RIM_RADIUS - 0.026),
        (0.032, RIM_RADIUS - 0.012),  # Inner spoke landing shelf
        (0.092, RIM_RADIUS - 0.003),  # Deep dish outer step
        (0.102, RIM_RADIUS + 0.006),  # Rolled outer chrome lip
        (0.105, RIM_RADIUS - 0.004),
        (0.090, RIM_RADIUS - 0.014),
    ]
    rim_mats = [2] * (len(rim_prof) - 1)
    build_lathe_mesh(bm, rim_prof, segments=40, mat_indices=rim_mats)

    # 5 Sculpted Tapered Alloy Mag Spokes (mat index 3 = machined alloy)
    for k in range(5):
        ang = (2.0 * math.pi * k) / 5.0 + spoke_phase
        rot_x = Matrix.Rotation(ang, 4, "X")
        # Build spoke radially along +Z in local frame, then rotate around X
        spoke_stations = [
            (0.056, 0.062, 0.024, 0.014),  # (r, x_center, half_width, half_thick)
            (0.095, 0.056, 0.022, 0.014),
            (0.145, 0.044, 0.018, 0.012),
            (0.188, 0.030, 0.014, 0.010),
        ]
        s_rings = []
        for r_st, x_st, hw_st, ht_st in spoke_stations:
            pts_local = [
                Vector((x_st - ht_st, -hw_st, r_st)),
                Vector((x_st + ht_st * 0.7, -hw_st * 0.85, r_st)),
                Vector((x_st + ht_st * 1.15, 0.0, r_st)),  # Subtle raised center spine
                Vector((x_st + ht_st * 0.7, hw_st * 0.85, r_st)),
                Vector((x_st - ht_st, hw_st, r_st)),
            ]
            s_rings.append([bm.verts.new(rot_x @ p) for p in pts_local])
        for j in range(len(s_rings) - 1):
            r0, r1 = s_rings[j], s_rings[j + 1]
            for s in range(5):
                sn = (s + 1) % 5
                f = bm.faces.new((r0[s], r1[s], r1[sn], r0[sn]))
                f.smooth = True
                f.material_index = 3
        f_cap0 = bm.faces.new(tuple(s_rings[0]))
        f_cap0.material_index = 3
        f_cap1 = bm.faces.new(tuple(reversed(s_rings[-1])))
        f_cap1.material_index = 3

    # Center alloy hub flange behind lug nuts (mat index 3)
    res_hub = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=25,
        radius1=0.088,
        radius2=0.082,
        depth=0.034,
        matrix=Matrix.Translation((0.044, 0.0, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_hub["verts"]:
        for f in v.link_faces:
            f.material_index = 3
            f.smooth = True

    # Chrome Center Spinner Hubcap + 3 Spinner Ears (mat index 2 = chrome)
    res_cap = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=24,
        radius1=0.044,
        radius2=0.026,
        depth=0.036,
        matrix=Matrix.Translation((0.072, 0.0, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_cap["verts"]:
        for f in v.link_faces:
            f.material_index = 2
            f.smooth = True

    for k in range(3):
        ang = (2.0 * math.pi * k) / 3.0
        ear_mat = (
            Matrix.Rotation(ang, 4, "X")
            @ Matrix.Translation((0.082, 0.0, 0.038))
            @ Matrix.Diagonal((0.012, 0.014, 0.036, 1.0))
        )
        res_ear = bmesh.ops.create_cube(bm, size=1.0, matrix=ear_mat)
        for v in res_ear["verts"]:
            for f in v.link_faces:
                f.material_index = 2
                f.smooth = True

    # 5 Chrome Hexagonal Lug Nuts
    for k in range(5):
        ang = (2.0 * math.pi * (k + 0.5)) / 5.0 + spoke_phase
        lug_mat = (
            Matrix.Translation((0.064, 0.066 * math.cos(ang), 0.066 * math.sin(ang)))
            @ Matrix.Rotation(math.radians(90.0), 4, "Y")
        )
        res_lug = bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=6,
            radius1=0.0085,
            radius2=0.0075,
            depth=0.018,
            matrix=lug_mat,
        )
        for v in res_lug["verts"]:
            for f in v.link_faces:
                f.material_index = 2
                f.smooth = False

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    wheel_mesh = bpy.data.meshes.new(f"CometWheelMesh{suffix}")
    bm.to_mesh(wheel_mesh)
    bm.free()
    for poly in wheel_mesh.polygons:
        poly.use_smooth = True
    for m in (mats["tire_side"], mats["tire_tread"], mats["chrome"], mats["alloy"]):
        wheel_mesh.materials.append(m)

    # -----------------------------------------------------------------------
    # 2. Perforated Steel Brake Rotor + Red Caliper (stationary behind spokes)
    # -----------------------------------------------------------------------
    bm_br = bmesh.new()
    # Rotor friction disc
    res_rot = bmesh.ops.create_cone(
        bm_br,
        cap_ends=True,
        cap_tris=False,
        segments=32,
        radius1=0.158,
        radius2=0.158,
        depth=0.020,
        matrix=Matrix.Translation((-0.012, 0.0, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_rot["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            f.smooth = True
    # Dark center brake hat
    res_hat = bmesh.ops.create_cone(
        bm_br,
        cap_ends=True,
        cap_tris=False,
        segments=24,
        radius1=0.088,
        radius2=0.084,
        depth=0.036,
        matrix=Matrix.Translation((-0.002, 0.0, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    for v in res_hat["verts"]:
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True
    # Red sculpted brake caliper at upper-rear quadrant (angle 36 deg, tucked clearly behind spokes)
    cal_mat = (
        Matrix.Rotation(math.radians(36.0), 4, "X")
        @ Matrix.Translation((0.002, 0.0, 0.140))
    )
    res_cal = bmesh.ops.create_cube(bm_br, size=1.0)
    bmesh.ops.scale(bm_br, vec=(0.056, 0.105, 0.070), verts=res_cal["verts"])
    bev_cal = bmesh.ops.bevel(
        bm_br,
        geom=list({e for v in res_cal["verts"] for e in v.link_edges}),
        offset=0.014,
        segments=2,
        affect="EDGES",
    )
    cal_verts = [v for v in bev_cal["verts"] if v.is_valid]
    bmesh.ops.transform(bm_br, matrix=cal_mat, verts=cal_verts)
    for v in cal_verts:
        for f in v.link_faces:
            f.material_index = 2
            f.smooth = True

    bmesh.ops.recalc_face_normals(bm_br, faces=bm_br.faces)
    brake_mesh = bpy.data.meshes.new(f"CometBrakeMesh{suffix}")
    bm_br.to_mesh(brake_mesh)
    bm_br.free()
    for poly in brake_mesh.polygons:
        poly.use_smooth = True
    for m in (mats["rotor"], mats["dark_trim"], mats["caliper"]):
        brake_mesh.materials.append(m)

    return wheel_mesh, brake_mesh


def place_four_wheels(parent: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> None:
    """Instantiate all 4 deep-dish 5-spoke wheels and brakes flush in the wheel arches."""
    wheel_front, brake_mesh = build_wheel_meshes(mats, spoke_phase=0.0, suffix="_Front")
    wheel_rear, _ = build_wheel_meshes(mats, spoke_phase=0.28, suffix="_Rear")
    corners = [
        ("FL", +TRACK_HALF_X, AXLE_FRONT_Y, 0.0, wheel_front),
        ("FR", -TRACK_HALF_X, AXLE_FRONT_Y, math.pi, wheel_front),
        ("RL", +TRACK_HALF_X, AXLE_REAR_Y, 0.0, wheel_rear),
        ("RR", -TRACK_HALF_X, AXLE_REAR_Y, math.pi, wheel_rear),
    ]
    for label, wx, wy, rot_z, w_mesh in corners:
        w_obj = bpy.data.objects.new(f"CometWheel_{label}", w_mesh)
        w_obj.parent = parent
        w_obj.location = (wx, wy, WHEEL_Z)
        w_obj.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")
        bpy.context.scene.collection.objects.link(w_obj)

        b_obj = bpy.data.objects.new(f"CometBrake_{label}", brake_mesh)
        b_obj.parent = parent
        b_obj.location = (wx, wy, WHEEL_Z)
        b_obj.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")
        bpy.context.scene.collection.objects.link(b_obj)


# ---------------------------------------------------------------------------
# Main Build, Grounding, Export & Turnaround Render
# ---------------------------------------------------------------------------


def build_mercury_comet() -> bpy.types.Object:
    pbr.clear_scene()
    mats = build_materials()

    root = bpy.data.objects.new("MercuryComet1963", None)
    bpy.context.scene.collection.objects.link(root)

    build_body_shell(root, mats)
    build_underbody_and_liners(root, mats)
    build_cabin_and_glass(root, mats)
    build_interior(root, mats)
    build_fascia_and_brightwork(root, mats)
    place_four_wheels(root, mats)

    shifted = pbr.ground_hierarchy_to_z0([root])
    print(f"[build_car_mercury_comet] Grounded hierarchy by delta_z={-shifted:.5f}m")

    # Report evaluated bounding box dimensions
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    bmin = Vector((math.inf, math.inf, math.inf))
    bmax = Vector((-math.inf, -math.inf, -math.inf))
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        eo = obj.evaluated_get(deps)
        mw = eo.matrix_world
        for corner in eo.bound_box:
            wc = mw @ Vector(corner)
            bmin.x, bmin.y, bmin.z = min(bmin.x, wc.x), min(bmin.y, wc.y), min(bmin.z, wc.z)
            bmax.x, bmax.y, bmax.z = max(bmax.x, wc.x), max(bmax.y, wc.y), max(bmax.z, wc.z)

    ext = bmax - bmin
    print(
        f"[build_car_mercury_comet] BBox: width={ext.x:.3f}m, length={ext.y:.3f}m, "
        f"height={ext.z:.3f}m | z=[{bmin.z:.4f}, {bmax.z:.4f}]"
    )
    return root


def main() -> None:
    root = build_mercury_comet()
    stats = pbr.export_clean_glb(OUT_GLB, export_animations=False)
    if stats["size_mb"] >= 4.0:
        raise RuntimeError(f"Exported GLB exceeds 4 MB budget: {stats['size_mb']:.3f} MB")

    sheet_path = pbr.render_turnaround_sheet(OUT_SHEET, target_objs=[root])
    print(f"[build_car_mercury_comet] Rendered turnaround sheet: {sheet_path}")


if __name__ == "__main__":
    main()
