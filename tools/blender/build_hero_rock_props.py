"""Build and export 3 iconic rock-and-roll hero props in Blender 5.2.1 LTS:
1. prop_electric_guitar.glb  (Distressed cherry-sunburst offset indie guitar)
2. prop_turntable.glb        (1970s walnut plinth hi-fi vinyl turntable)
3. prop_four_track.glb       (Vintage 4-track analog cassette multitrack deck)

Run headlessly:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python \
        /Users/newton/Desktop/Projects/b-side-of-nowhere/tools/blender/build_hero_rock_props.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import pbr_studio_lib as pbr

OUT_MODELS_DIR = "/Users/newton/Desktop/Projects/b-side-of-nowhere/public/models"
OUT_RENDERS_DIR = (
    "/Users/newton/.gemini/antigravity-cli/brain/"
    "8b5ef140-ebba-4ecb-a948-08c85cb4e26a/scratch/renders"
)


# ---------------------------------------------------------------------------
# Shared Geometry & Spline Utilities
# ---------------------------------------------------------------------------


def _link_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material | None = None,
    parent: bpy.types.Object | None = None,
    smooth: bool = True,
) -> bpy.types.Object:
    """Finalize a BMesh into a scene Mesh object with optional material and parent."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def _add_bevel(
    obj: bpy.types.Object,
    width: float,
    segments: int = 2,
    angle_limit_deg: float = 35.0,
) -> bpy.types.BevelModifier:
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = float(width)
    mod.segments = int(segments)
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_limit_deg)
    mod.harden_normals = False
    return mod


def _add_uv_planar_xz(
    bm: bmesh.types.BMesh,
    center_xz: tuple[float, float],
    size_xz: tuple[float, float],
) -> None:
    """Assign normalized planar (X, Z) UVs to all loops in a BMesh."""
    uv_layer = bm.loops.layers.uv.verify()
    cx, cz = center_xz
    sx, sz = size_xz
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.x - cx) / sx + 0.5
            v = (co.z - cz) / sz + 0.5
            loop[uv_layer].uv = (u, v)


def _add_uv_planar_xy(
    bm: bmesh.types.BMesh,
    center_xy: tuple[float, float],
    size_xy: tuple[float, float],
) -> None:
    """Assign normalized planar (X, Y) UVs to all loops in a BMesh."""
    uv_layer = bm.loops.layers.uv.verify()
    cx, cy = center_xy
    sx, sy = size_xy
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.x - cx) / sx + 0.5
            v = (co.y - cy) / sy + 0.5
            loop[uv_layer].uv = (u, v)


def _catmull_rom_closed(
    ctrl_pts: list[tuple[float, float]],
    samples_per_seg: int = 4,
) -> list[tuple[float, float]]:
    """Sample a closed 2D Catmull-Rom spline through control points."""
    n = len(ctrl_pts)
    pts = [Vector((p[0], p[1])) for p in ctrl_pts]
    out: list[tuple[float, float]] = []
    for i in range(n):
        p0 = pts[(i - 1) % n]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n]
        for s in range(samples_per_seg):
            t = s / float(samples_per_seg)
            t2 = t * t
            t3 = t2 * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append((float(pos.x), float(pos.y)))
    return out


def _point_in_poly_2d(px: float, py: float, poly: list[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon test."""
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def _min_dist_to_poly_2d(px: float, py: float, poly: list[tuple[float, float]]) -> float:
    """Minimum Euclidean distance from (px, py) to polygon edges."""
    p = Vector((px, py))
    best = 1e9
    n = len(poly)
    for i in range(n):
        a = Vector(poly[i])
        b = Vector(poly[(i + 1) % n])
        ab = b - a
        denom = ab.length_squared
        t = 0.0 if denom < 1e-12 else max(0.0, min(1.0, (p - a).dot(ab) / denom))
        d = (p - (a + ab * t)).length
        if d < best:
            best = d
    return float(best)


def _inward_normals_2d(poly: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Compute inward 2D unit normals for a CCW closed polygon."""
    n = len(poly)
    area = 0.0
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        area += x0 * y1 - x1 * y0
    sign = 1.0 if area >= 0.0 else -1.0

    normals = []
    for i in range(n):
        p_prev = Vector(poly[(i - 1) % n])
        p_curr = Vector(poly[i])
        p_next = Vector(poly[(i + 1) % n])
        t1 = (p_curr - p_prev).normalized()
        t2 = (p_next - p_curr).normalized()
        tang = t1 + t2
        if tang.length < 1e-6:
            tang = t2
        else:
            tang.normalize()
        # Left normal of CCW tangent points inward
        inw = Vector((-tang.y * sign, tang.x * sign))
        normals.append((float(inw.x), float(inw.y)))
    return normals


def _build_extruded_contour_xz(
    poly_xz: list[tuple[float, float]],
    half_thick: float,
    roundover_r: float = 0.005,
    interior_step: float = 0.022,
    sculpt_fn=None,
) -> bmesh.types.BMesh:
    """Build a watertight, subsurf-safe extruded 2D silhouette along Y with smooth
    quad roundover rings and Constrained Delaunay interior caps.
    """
    n = len(poly_xz)
    inw = _inward_normals_2d(poly_xz)

    # Shrunk inner boundary for flat front/back cap CDT
    inner_poly = [
        (poly_xz[i][0] + inw[i][0] * roundover_r, poly_xz[i][1] + inw[i][1] * roundover_r)
        for i in range(n)
    ]

    # Sample interior Steiner grid points for clean ergonomic sculpting & CDT
    xs = [p[0] for p in inner_poly]
    zs = [p[1] for p in inner_poly]
    min_x, max_x = min(xs), max(xs)
    min_z, max_z = min(zs), max(zs)

    steiner: list[tuple[float, float]] = []
    if interior_step > 0.0:
        gx = min_x + interior_step * 0.5
        while gx < max_x:
            gz = min_z + interior_step * 0.5
            while gz < max_z:
                if _point_in_poly_2d(gx, gz, inner_poly):
                    if _min_dist_to_poly_2d(gx, gz, inner_poly) > interior_step * 0.42:
                        steiner.append((gx, gz))
                gz += interior_step
            gx += interior_step

    cdt_in_verts = [Vector(p) for p in inner_poly] + [Vector(p) for p in steiner]
    cdt_in_edges = [(i, (i + 1) % n) for i in range(n)]
    cdt_verts, _, cdt_faces, orig_verts, _, _ = delaunay_2d_cdt(
        cdt_in_verts, cdt_in_edges, [], 1, 1e-5, True
    )

    # Map original boundary vertex indices 0..n-1 to CDT output indices
    orig_to_cdt: dict[int, int] = {}
    for cdt_idx, o_list in enumerate(orig_verts):
        for o_idx in o_list:
            if o_idx < n:
                orig_to_cdt[o_idx] = cdt_idx

    bm = bmesh.new()

    # 7 cross-section rings from front cap (-half_thick) around edge to back cap (+half_thick)
    # Profile offsets: (y_coord, inward_inset)
    r = roundover_r
    ht = half_thick
    ring_profiles = [
        (-ht, r),
        (-ht + r * 0.22, r * 0.42),
        (-ht + r * 0.78, r * 0.06),
        (0.0, 0.0),
        (ht - r * 0.78, r * 0.06),
        (ht - r * 0.22, r * 0.42),
        (ht, r),
    ]

    ring_verts: list[list[bmesh.types.BMVert]] = []
    for y_val, inset in ring_profiles:
        row = []
        for i in range(n):
            px = poly_xz[i][0] + inw[i][0] * inset
            pz = poly_xz[i][1] + inw[i][1] * inset
            py = y_val
            if sculpt_fn is not None:
                py = sculpt_fn(px, py, pz)
            row.append(bm.verts.new((px, py, pz)))
        ring_verts.append(row)

    # Bridge the 6 quad strips along the rounded side perimeter
    for r_idx in range(len(ring_verts) - 1):
        r_a = ring_verts[r_idx]
        r_b = ring_verts[r_idx + 1]
        for i in range(n):
            i_next = (i + 1) % n
            bm.faces.new((r_a[i], r_b[i], r_b[i_next], r_a[i_next]))

    # Create interior cap vertices and faces for front (-ht) and back (+ht)
    for cap_sign, edge_ring in ((-1.0, ring_verts[0]), (1.0, ring_verts[-1])):
        y_cap = cap_sign * ht
        cdt_bm_verts: list[bmesh.types.BMVert] = []
        cdt_to_edge: dict[int, bmesh.types.BMVert] = {
            orig_to_cdt[i]: edge_ring[i] for i in range(n) if i in orig_to_cdt
        }
        for cdt_idx, v2 in enumerate(cdt_verts):
            if cdt_idx in cdt_to_edge:
                cdt_bm_verts.append(cdt_to_edge[cdt_idx])
            else:
                py = y_cap
                if sculpt_fn is not None:
                    py = sculpt_fn(float(v2.x), py, float(v2.y))
                cdt_bm_verts.append(bm.verts.new((float(v2.x), py, float(v2.y))))

        for f in cdt_faces:
            verts = [cdt_bm_verts[idx] for idx in f]
            if cap_sign < 0.0:
                verts = list(reversed(verts))
            try:
                bm.faces.new(verts)
            except ValueError:
                pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _make_tube_along_points(
    bm: bmesh.types.BMesh,
    points: list[Vector],
    radii: float | list[float],
    segments: int = 12,
    cap_ends: bool = True,
) -> None:
    """Sweep a circular cross-section tube along a 3D polyline inside an existing BMesh."""
    num_pts = len(points)
    if num_pts < 2:
        return

    rings: list[list[bmesh.types.BMVert]] = []
    prev_n = None
    for idx, p in enumerate(points):
        if idx == 0:
            tang = (points[1] - points[0]).normalized()
        elif idx == num_pts - 1:
            tang = (points[-1] - points[-2]).normalized()
        else:
            tang = (points[idx + 1] - points[idx - 1]).normalized()

        if prev_n is None:
            ref = Vector((0.0, 0.0, 1.0)) if abs(tang.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            n_vec = tang.cross(ref).normalized()
        else:
            n_vec = (prev_n - tang * prev_n.dot(tang))
            if n_vec.length < 1e-6:
                ref = Vector((0.0, 0.0, 1.0)) if abs(tang.z) < 0.9 else Vector((1.0, 0.0, 0.0))
                n_vec = tang.cross(ref).normalized()
            else:
                n_vec.normalize()
        prev_n = n_vec
        b_vec = tang.cross(n_vec).normalized()

        r = radii[idx] if isinstance(radii, list) else float(radii)
        ring = []
        for s in range(segments):
            ang = (2.0 * math.pi * s) / segments
            pt = p + (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * r
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    for i in range(num_pts - 1):
        ra, rb = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def _make_knurled_knob_bm(
    radius: float,
    height: float,
    flutes: int = 24,
    skirt_radius: float = 0.0,
    skirt_height: float = 0.0,
) -> bmesh.types.BMesh:
    """Create a finely fluted / knurled cylindrical control knob with chamfered top."""
    bm = bmesh.new()
    segs = flutes * 2

    def _add_ring(z: float, r_outer: float, r_inner: float | None = None) -> list[bmesh.types.BMVert]:
        ring = []
        for i in range(segs):
            ang = (2.0 * math.pi * i) / segs
            r = r_outer if (r_inner is None or i % 2 == 0) else r_inner
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        return ring

    rings = []
    if skirt_radius > radius and skirt_height > 0.0:
        rings.append(_add_ring(0.0, skirt_radius))
        rings.append(_add_ring(skirt_height, skirt_radius))
        rings.append(_add_ring(skirt_height, radius, radius * 0.94))
    else:
        rings.append(_add_ring(0.0, radius, radius * 0.94))

    rings.append(_add_ring(height * 0.86, radius, radius * 0.94))
    rings.append(_add_ring(height * 0.95, radius * 0.88))
    rings.append(_add_ring(height, radius * 0.72))

    for r_idx in range(len(rings) - 1):
        ra, rb = rings[r_idx], rings[r_idx + 1]
        for i in range(segs):
            inext = (i + 1) % segs
            bm.faces.new((ra[i], ra[inext], rb[inext], rb[i]))

    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _make_box_bm(
    size_xyz: tuple[float, float, float],
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size_xyz
    cx, cy, cz = center
    for v in bm.verts:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz
    return bm


# ---------------------------------------------------------------------------
# Procedural Texture Generators Specific to Rock Hero Props
# ---------------------------------------------------------------------------


def tex_cherry_sunburst_guitar(name: str = "GuitarSunburst") -> tuple[bpy.types.Image, bpy.types.Image]:
    """Generate cherry-sunburst lacquer color + distressed wear roughness map."""
    # Base tonewood sunburst via pbr_studio_lib
    base_col_img, base_rough_img = pbr.tex_wood_lacquer(
        f"{name}_Base",
        center_rgb=(0.84, 0.30, 0.04),
        edge_rgb=(0.11, 0.015, 0.015),
        seed=33,
    )
    sz = 512
    buf_c = np.empty(sz * sz * 4, dtype=np.float32)
    base_col_img.pixels.foreach_get(buf_c)
    rgb = np.flipud(buf_c.reshape((sz, sz, 4)))[..., :3].copy()

    buf_r = np.empty(sz * sz * 4, dtype=np.float32)
    base_rough_img.pixels.foreach_get(buf_r)
    rough = np.flipud(buf_r.reshape((sz, sz, 4)))[..., 0].copy()

    # Remove temporary base images so GLB stays compact
    bpy.data.images.remove(base_col_img, do_unlink=True)
    bpy.data.images.remove(base_rough_img, do_unlink=True)

    u, v = pbr._uv_grid(sz)
    # Brighter warm amber-cherry center fading to deep oxblood edge
    r = np.sqrt(((u - 0.5) / 0.42) ** 2 + ((v - 0.5) / 0.44) ** 2)
    amber_boost = np.exp(-(r / 0.34) ** 2)
    rgb = pbr._mix_rgb(rgb, np.array([0.92, 0.40, 0.06], dtype=np.float32), amber_boost * 0.48)
    cherry_ring = np.exp(-((r - 0.54) / 0.16) ** 2)
    rgb = pbr._mix_rgb(rgb, np.array([0.56, 0.045, 0.025], dtype=np.float32), cherry_ring * 0.65)

    # Organic distressed forearm contour wear hugging the lower-left edge + subtle pick scuff
    wear_noise = pbr._fbm(u, v, base_freq=10, octaves=4, seed=91)
    edge_dist = np.abs(r - 0.78)
    arm_arc = np.exp(-(edge_dist / 0.07) ** 2) * pbr._smoothstep(0.32, 0.14, u) * pbr._smoothstep(0.45, 0.28, v) * pbr._smoothstep(0.12, 0.24, v)
    arm_wear = pbr._smoothstep(0.54, 0.78, wear_noise + arm_arc * 0.52) * arm_arc
    alder_wood = np.array([0.74, 0.55, 0.34], dtype=np.float32) * (
        0.88 + 0.22 * pbr._fbm(u * 1.5, v * 0.3, base_freq=24, octaves=2, seed=19)[..., None]
    )
    rgb = pbr._mix_rgb(rgb, alder_wood, arm_wear * 0.88)
    rough = rough * (1.0 - arm_wear * 0.68) + 0.54 * (arm_wear * 0.68)

    # Fine lacquer checking / micro swirl marks
    micro = pbr._fbm(u, v, base_freq=32, octaves=2, seed=77)
    rough = np.clip(rough + (micro - 0.5) * 0.04, 0.06, 0.65)

    col_img = pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB")
    rgh_img = pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(rough), colorspace="Non-Color")
    return col_img, rgh_img


def tex_rosewood_fretboard(name: str = "Rosewood") -> tuple[bpy.types.Image, bpy.types.Image]:
    u, v = pbr._uv_grid(512)
    warp = pbr._fbm(u * 1.2, v * 0.2, base_freq=6, octaves=3, seed=55)
    streaks = pbr._fbm(u * 4.0 + 0.15 * warp, v * 0.12, base_freq=28, octaves=3, seed=57)
    pores = pbr._fbm(u * 6.0, v * 0.4, base_freq=64, octaves=2, seed=59)

    dark = np.array([0.07, 0.030, 0.020], dtype=np.float32)
    warm = np.array([0.21, 0.095, 0.055], dtype=np.float32)
    rgb = pbr._mix_rgb(dark[None, None, :], warm[None, None, :], streaks)
    rgb *= 1.0 - 0.35 * pbr._smoothstep(0.65, 0.90, pores)[..., None]
    rough = np.clip(0.46 + 0.18 * pores, 0.34, 0.72)
    return (
        pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB"),
        pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(rough), colorspace="Non-Color"),
    )


def tex_maple_wood(name: str = "VintageMaple") -> tuple[bpy.types.Image, bpy.types.Image]:
    u, v = pbr._uv_grid(512)
    warp = pbr._fbm(u * 1.5, v * 0.25, base_freq=6, octaves=3, seed=61)
    grain = 0.5 + 0.5 * np.sin((u * 16.0 + warp * 4.0) * math.pi)
    fine = pbr._fbm(u * 3.0, v * 0.2, base_freq=36, octaves=2, seed=63)
    c_light = np.array([0.78, 0.57, 0.31], dtype=np.float32)
    c_dark = np.array([0.62, 0.41, 0.19], dtype=np.float32)
    rgb = pbr._mix_rgb(c_dark[None, None, :], c_light[None, None, :], 0.65 * grain + 0.35 * fine)
    rough = np.clip(0.24 + 0.08 * (1.0 - grain), 0.16, 0.38)
    return (
        pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB"),
        pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(rough), colorspace="Non-Color"),
    )


def tex_brushed_metal(
    name: str,
    base_rgb: tuple[float, float, float] = (0.76, 0.77, 0.79),
    base_rough: float = 0.28,
    seed: int = 80,
) -> tuple[bpy.types.Image, bpy.types.Image]:
    u, v = pbr._uv_grid(512)
    # Fine horizontal brushed striations
    brush = pbr._fbm(u * 0.12, v * 12.0, base_freq=32, octaves=3, seed=seed)
    mottle = pbr._fbm(u, v, base_freq=6, octaves=2, seed=seed + 3)
    base = np.array(base_rgb, dtype=np.float32)
    rgb = base[None, None, :] * (0.90 + 0.16 * brush[..., None]) * (0.96 + 0.08 * mottle[..., None])
    rough = np.clip(base_rough + (0.5 - brush) * 0.10, 0.12, 0.65)
    return (
        pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB"),
        pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(rough), colorspace="Non-Color"),
    )


def tex_vinyl_lp(name: str = "VinylLP") -> tuple[bpy.types.Image, bpy.types.Image, bpy.types.Image]:
    """12-inch grooved black vinyl LP with track bands and vintage coral/cream center label."""
    sz = 512
    u, v = pbr._uv_grid(sz)
    dx = u - 0.5
    dy = v - 0.5
    r = np.sqrt(dx * dx + dy * dy) * 2.0  # 0 at center, 1.0 at LP outer edge (r=150mm)
    theta = np.arctan2(dy, dx)

    # Vinyl base color & anisotropic-feel groove glint
    groove_wave = 0.5 + 0.5 * np.sin(r * 220.0 * math.pi)
    fine_groove = 0.5 + 0.5 * np.sin(r * 520.0 * math.pi)
    # 5 wider smooth track-gap bands between songs
    track_gaps = np.zeros_like(r)
    for rg in (0.46, 0.58, 0.70, 0.82, 0.92):
        track_gaps = np.maximum(track_gaps, np.exp(-((r - rg) / 0.008) ** 2))

    # Subtle radial light sheen ("bowtie" vinyl reflection hint baked gently + roughness contrast)
    sheen = 0.045 * (np.cos(2.0 * theta - 0.7) ** 2) * (1.0 - track_gaps)
    vinyl_col = np.array([0.022, 0.023, 0.026], dtype=np.float32)[None, None, :] + sheen[..., None]
    vinyl_col += 0.010 * groove_wave[..., None] * (1.0 - track_gaps[..., None])

    vinyl_rough = 0.22 + 0.14 * groove_wave * (1.0 - track_gaps) - 0.08 * track_gaps
    vinyl_bump = 0.5 + 0.42 * (groove_wave * 0.65 + fine_groove * 0.35 - 0.5) * (1.0 - track_gaps)

    # Vintage coral & cream center paper label (r <= 0.335, ~100mm diameter)
    lbl_mask = 1.0 - pbr._smoothstep(0.328, 0.336, r)
    coral = np.array([0.84, 0.31, 0.21], dtype=np.float32)
    cream = np.array([0.94, 0.89, 0.78], dtype=np.float32)
    ink = np.array([0.10, 0.09, 0.08], dtype=np.float32)

    # Upper half coral, lower half cream, thin dividing rings
    paper_grain = pbr._fbm(u, v, base_freq=28, octaves=3, seed=105)
    lbl_col = np.where((v > 0.50)[..., None], coral[None, None, :], cream[None, None, :])
    ring_line = np.exp(-((r - 0.305) / 0.004) ** 2) + np.exp(-((r - 0.12) / 0.003) ** 2)
    lbl_col = pbr._mix_rgb(lbl_col, ink, np.clip(ring_line, 0.0, 1.0))
    lbl_col *= 0.94 + 0.10 * paper_grain[..., None]

    # Crisp label typography
    t_top = pbr._bitmap_string_mask(u, v, "B-SIDE", (0.41, 0.59), (0.56, 0.61), spacing=1)
    t_bot = pbr._bitmap_string_mask(u, v, "33 RPM", (0.41, 0.59), (0.39, 0.43), spacing=1)
    lbl_col = pbr._mix_rgb(lbl_col, cream, t_top * 0.92)
    lbl_col = pbr._mix_rgb(lbl_col, ink, t_bot * 0.85)

    rgb = pbr._mix_rgb(vinyl_col, lbl_col, lbl_mask)
    rough = vinyl_rough * (1.0 - lbl_mask) + 0.78 * lbl_mask
    bump = vinyl_bump * (1.0 - lbl_mask) + 0.5 * lbl_mask

    return (
        pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB"),
        pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(np.clip(rough, 0.08, 0.95)), colorspace="Non-Color"),
        pbr.make_image(f"{name}_Bump", pbr._gray_to_rgba_u8(np.clip(bump, 0.0, 1.0)), colorspace="Non-Color"),
    )


def tex_vu_meter(name: str = "VUMeter") -> bpy.types.Image:
    """Backlit warm-amber analog VU meter scale (-20 to +3 dB with red overload arc)."""
    u, v = pbr._uv_grid(512)
    # Warm backlit amber glow (brighter near bottom/center lamp)
    lamp_dist = np.sqrt((u - 0.5) ** 2 + ((v - 0.18) * 1.1) ** 2)
    bg_amber = np.array([0.96, 0.68, 0.24], dtype=np.float32)
    bg_edge = np.array([0.58, 0.34, 0.10], dtype=np.float32)
    rgb = pbr._mix_rgb(bg_amber[None, None, :], bg_edge[None, None, :], pbr._smoothstep(0.15, 0.68, lamp_dist))

    # Arc centered below bottom edge at (0.5, -0.10)
    dx = u - 0.5
    dy = v + 0.10
    rad = np.sqrt(dx * dx + dy * dy)
    ang = np.degrees(np.arctan2(dx, dy))  # -45 deg left to +45 deg right

    in_arc_span = (ang >= -38.0) & (ang <= 38.0)
    arc_line = np.exp(-((rad - 0.62) / 0.008) ** 2) * in_arc_span.astype(np.float32)
    arc_red = np.exp(-((rad - 0.635) / 0.014) ** 2) * ((ang >= 13.0) & (ang <= 38.0)).astype(np.float32)

    # Scale tick marks along arc
    ticks = np.zeros_like(u)
    for t_ang in (-36, -26, -16, -7, 2, 12, 20, 28, 36):
        t_mask = np.exp(-((ang - t_ang) / 0.9) ** 2) * ((rad >= 0.58) & (rad <= 0.66)).astype(np.float32)
        ticks = np.maximum(ticks, t_mask)

    ink = np.array([0.07, 0.05, 0.04], dtype=np.float32)
    red = np.array([0.82, 0.10, 0.08], dtype=np.float32)

    vu_txt = pbr._bitmap_string_mask(u, v, "VU", (0.43, 0.57), (0.28, 0.39), spacing=1)
    db_txt = pbr._bitmap_string_mask(u, v, "-20  0 +3", (0.14, 0.86), (0.64, 0.72), spacing=1)

    rgb = pbr._mix_rgb(rgb, ink, np.clip(arc_line * ((ang < 13.0).astype(np.float32)) + ticks * ((ang < 13.0).astype(np.float32)) + vu_txt + db_txt, 0.0, 1.0))
    rgb = pbr._mix_rgb(rgb, red, np.clip(arc_red + ticks * ((ang >= 13.0).astype(np.float32)), 0.0, 1.0))

    return pbr.make_image(name, pbr._to_rgba_u8(rgb), colorspace="sRGB")


def tex_portastudio_deck(
    name: str,
    deck_x_span: tuple[float, float],
    deck_y_span: tuple[float, float],
    strip_xs: list[float],
    knob_ys: list[float],
    fader_y_span: tuple[float, float],
) -> tuple[bpy.types.Image, bpy.types.Image]:
    """Silkscreened brushed slate Tascam Portastudio top panel aligned to control coords."""
    u, v = pbr._uv_grid(512)
    brush = pbr._fbm(u * 0.15, v * 10.0, base_freq=32, octaves=3, seed=112)
    slate = np.array([0.13, 0.145, 0.175], dtype=np.float32)
    rgb = slate[None, None, :] * (0.90 + 0.18 * brush[..., None])

    x0, x1 = deck_x_span
    y0, y1 = deck_y_span
    wx = x0 + u * (x1 - x0)
    wy = y0 + v * (y1 - y0)

    silk = np.zeros_like(u)
    blue_accent = np.zeros_like(u)

    # Channel strip vertical divider lines & fader dB tick marks
    for idx, sx in enumerate(strip_xs):
        # Divider line halfway to next strip
        if idx < len(strip_xs) - 1:
            div_x = 0.5 * (sx + strip_xs[idx + 1])
            in_y = (wy > -0.135) & (wy < 0.088)
            silk = np.maximum(silk, np.exp(-((wx - div_x) / 0.0007) ** 2) * in_y.astype(np.float32) * 0.55)

        # Rotary knob tick rings
        for ky in knob_ys:
            d = np.sqrt((wx - sx) ** 2 + (wy - ky) ** 2)
            ang = np.arctan2(wx - sx, wy - ky)
            ring = np.exp(-((d - 0.0115) / 0.0008) ** 2) * (np.abs(ang) < 2.35).astype(np.float32)
            silk = np.maximum(silk, ring * 0.75)

        # Fader scale tick marks left & right of fader slot
        fy0, fy1 = fader_y_span
        for step in range(9):
            ty = fy0 + (fy1 - fy0) * (step / 8.0)
            t_mask = (
                (np.abs(wy - ty) < 0.0007)
                & (np.abs(wx - sx) > 0.004)
                & (np.abs(wx - sx) < 0.011)
            ).astype(np.float32)
            if step in (6, 7):
                blue_accent = np.maximum(blue_accent, t_mask * 0.9)
            else:
                silk = np.maximum(silk, t_mask * 0.8)

    # Header bar silkscreen across upper rear (clearly above Gain knobs & VU hood)
    hdr = pbr._bitmap_string_mask(u, v, "PORTASTUDIO 424", (0.56, 0.94), (0.935, 0.980), spacing=1)
    ch_lbl = pbr._bitmap_string_mask(u, v, "1   2   3   4   M", (0.08, 0.64), (0.935, 0.975), spacing=1)
    silk = np.maximum(silk * 1.15, np.maximum(hdr, ch_lbl))

    rgb = pbr._mix_rgb(rgb, np.array([0.84, 0.85, 0.86], dtype=np.float32), np.clip(silk, 0.0, 1.0))
    rgb = pbr._mix_rgb(rgb, np.array([0.22, 0.62, 0.88], dtype=np.float32), np.clip(blue_accent, 0.0, 1.0))

    rough = np.clip(0.34 + (0.5 - brush) * 0.08 - 0.06 * silk, 0.22, 0.55)
    return (
        pbr.make_image(f"{name}_Color", pbr._to_rgba_u8(rgb), colorspace="sRGB"),
        pbr.make_image(f"{name}_Roughness", pbr._gray_to_rgba_u8(rough), colorspace="Non-Color"),
    )


def tex_cassette_label(name: str = "CassetteLabel") -> bpy.types.Image:
    u, v = pbr._uv_grid(256)
    cream = np.array([0.91, 0.84, 0.68], dtype=np.float32)
    amber = np.array([0.86, 0.44, 0.12], dtype=np.float32)
    dark = np.array([0.12, 0.11, 0.10], dtype=np.float32)

    rgb = np.broadcast_to(cream[None, None, :], (256, 256, 3)).copy()
    stripe = ((v > 0.62) & (v < 0.78)).astype(np.float32)
    rgb = pbr._mix_rgb(rgb, amber, stripe)
    txt = pbr._bitmap_string_mask(u, v, "DEMO 04", (0.12, 0.88), (0.80, 0.93), spacing=1)
    rgb = pbr._mix_rgb(rgb, dark, txt)
    return pbr.make_image(name, pbr._to_rgba_u8(rgb), colorspace="sRGB")


# ---------------------------------------------------------------------------
# PROP 1: Distressed Cherry-Sunburst Offset Indie Electric Guitar
# ---------------------------------------------------------------------------


def build_electric_guitar() -> None:
    pbr.clear_scene()
    root = bpy.data.objects.new("ElectricGuitar_Root", None)
    bpy.context.scene.collection.objects.link(root)

    # Materials
    sun_c, sun_r = tex_cherry_sunburst_guitar()
    mat_body = pbr.make_pbr_material(
        "Guitar_SunburstBody",
        metallic=0.0,
        roughness=0.14,
        coat_weight=0.88,
        coat_roughness=0.06,
        color_img=sun_c,
        rough_img=sun_r,
    )
    mat_pg_top = pbr.make_pbr_material(
        "Guitar_PickguardCream",
        base_color=(0.86, 0.81, 0.68, 1.0),
        roughness=0.28,
        coat_weight=0.35,
    )
    mat_pg_ply = pbr.make_pbr_material(
        "Guitar_PickguardBlackPly",
        base_color=(0.03, 0.03, 0.035, 1.0),
        roughness=0.35,
    )
    chrome_c, chrome_r = pbr.tex_brushed_metal if hasattr(pbr, "tex_brushed_metal") else (None, None)
    del chrome_c, chrome_r
    mat_chrome = pbr.make_pbr_material(
        "Guitar_Chrome",
        base_color=(0.88, 0.89, 0.91, 1.0),
        metallic=0.98,
        roughness=0.11,
    )
    mat_nickel = pbr.make_pbr_material(
        "Guitar_NickelStrings",
        base_color=(0.78, 0.80, 0.83, 1.0),
        metallic=0.96,
        roughness=0.18,
    )
    rw_c, rw_r = tex_rosewood_fretboard()
    mat_rosewood = pbr.make_pbr_material(
        "Guitar_Rosewood",
        roughness=0.45,
        color_img=rw_c,
        rough_img=rw_r,
    )
    mp_c, mp_r = tex_maple_wood()
    mat_maple = pbr.make_pbr_material(
        "Guitar_MapleNeck",
        roughness=0.24,
        coat_weight=0.55,
        coat_roughness=0.10,
        color_img=mp_c,
        rough_img=mp_r,
    )
    mat_pearl = pbr.make_pbr_material(
        "Guitar_PearlInlay",
        base_color=(0.90, 0.89, 0.84, 1.0),
        metallic=0.15,
        roughness=0.18,
        coat_weight=0.7,
    )
    mat_bone = pbr.make_pbr_material(
        "Guitar_BoneCream",
        base_color=(0.89, 0.84, 0.72, 1.0),
        roughness=0.34,
    )

    # 1. Sculpted Double-Cutaway Offset Jazzmaster/Tele-Hybrid Body
    body_ctrl = [
        (0.000, 0.362),
        (-0.028, 0.364),
        (-0.048, 0.398),
        (-0.088, 0.442),
        (-0.114, 0.452),
        (-0.135, 0.428),
        (-0.145, 0.360),
        (-0.123, 0.298),   # Offset bass waist (higher Z)
        (-0.148, 0.225),
        (-0.174, 0.145),   # Widest lower bass bout
        (-0.155, 0.068),
        (-0.095, 0.023),
        (-0.015, 0.015),
        (0.068, 0.022),
        (0.140, 0.064),
        (0.168, 0.136),    # Lower treble bout
        (0.144, 0.202),
        (0.115, 0.252),    # Offset treble waist (lower Z)
        (0.134, 0.320),
        (0.128, 0.386),
        (0.104, 0.405),    # Shorter treble horn
        (0.072, 0.376),
        (0.036, 0.354),
        (0.028, 0.362),
    ]
    body_poly = _catmull_rom_closed(body_ctrl, samples_per_seg=3)

    def _sculpt_body_y(px: float, py: float, pz: float) -> float:
        # Forearm bevel on front (-Y) bass lower bout (px < -0.055, pz < 0.24)
        if py < -0.004:
            t_x = max(0.0, min(1.0, (-0.052 - px) / 0.115))
            t_z = max(0.0, min(1.0, 1.0 - abs(pz - 0.130) / 0.125))
            arm_bevel = (t_x ** 1.45) * (t_z ** 1.2)
            py += arm_bevel * 0.0155
        # Belly cut scoop on back (+Y) bass waist/upper-bout (-0.15 < px < 0.03, 0.11 < pz < 0.36)
        if py > 0.004:
            bx = max(0.0, min(1.0, 1.0 - abs(px + 0.062) / 0.095))
            bz = max(0.0, min(1.0, 1.0 - abs(pz - 0.240) / 0.135))
            belly = (bx ** 1.3) * (bz ** 1.3)
            py -= belly * 0.0150
        return py

    bm_body = _build_extruded_contour_xz(
        body_poly, half_thick=0.022, roundover_r=0.006, interior_step=0.022, sculpt_fn=_sculpt_body_y
    )
    _add_uv_planar_xz(bm_body, center_xz=(0.0, 0.220), size_xz=(0.380, 0.460))
    body_obj = _link_mesh("Guitar_Body", bm_body, mat_body, root, smooth=True)
    pbr.add_smooth_subsurf(body_obj, levels=2, render_levels=2)

    # 2. Cream 3-Ply Bevelled Pickguard (crisp black middle ply + cream top) + Mounting Screws
    pg_ctrl = [
        (-0.030, 0.352),
        (-0.055, 0.376),
        (-0.096, 0.415),
        (-0.118, 0.412),
        (-0.122, 0.365),
        (-0.100, 0.298),
        (-0.088, 0.232),
        (-0.068, 0.165),
        (-0.042, 0.150),
        (0.038, 0.148),
        (0.062, 0.115),
        (0.056, 0.072),
        (0.112, 0.065),
        (0.145, 0.115),
        (0.122, 0.190),
        (0.098, 0.248),
        (0.114, 0.312),
        (0.106, 0.368),
        (0.086, 0.372),
        (0.054, 0.342),
        (0.029, 0.342),
        (0.029, 0.320),
        (-0.029, 0.320),
    ]
    pg_poly = _catmull_rom_closed(pg_ctrl, samples_per_seg=3)
    bm_pg_blk = _build_extruded_contour_xz(pg_poly, half_thick=0.0014, roundover_r=0.0005, interior_step=0.028)
    for v in bm_pg_blk.verts:
        v.co.y -= 0.0230
    _link_mesh("Guitar_PickguardPly", bm_pg_blk, mat_pg_ply, root, smooth=True)

    # Cream top layer slightly inset by 1.2mm so the black bevel ply peeks cleanly around perimeter
    pg_inw = _inward_normals_2d(pg_poly)
    pg_top_poly = [(pg_poly[i][0] + pg_inw[i][0] * 0.0012, pg_poly[i][1] + pg_inw[i][1] * 0.0012) for i in range(len(pg_poly))]
    bm_pg = _build_extruded_contour_xz(pg_top_poly, half_thick=0.0011, roundover_r=0.0006, interior_step=0.028)
    for v in bm_pg.verts:
        v.co.y -= 0.0242
    _link_mesh("Guitar_Pickguard", bm_pg, mat_pg_top, root, smooth=True)

    # Pickguard tiny chrome screws
    bm_pg_screws = bmesh.new()
    screw_pts = [
        (-0.104, 0.398), (-0.112, 0.345), (-0.092, 0.275), (-0.064, 0.180),
        (0.050, 0.130), (0.098, 0.078), (0.132, 0.128), (0.102, 0.268), (0.096, 0.355),
    ]
    for sx, sz in screw_pts:
        m = Matrix.Translation((sx, -0.0255, sz)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
        bmesh.ops.create_cone(bm_pg_screws, cap_ends=True, cap_tris=False, segments=10, radius1=0.0022, radius2=0.0015, depth=0.0014, matrix=m)
    _link_mesh("Guitar_PickguardScrews", bm_pg_screws, mat_chrome, root, smooth=True)

    # 3. Maple Neck (C-profile) + 4-Bolt Chrome Neck Plate
    bm_neck = bmesh.new()
    neck_zs = [0.358, 0.388, 0.420, 0.490, 0.580, 0.680, 0.785]
    neck_rings = []
    for z in neck_zs:
        t = max(0.0, min(1.0, (0.785 - z) / (0.785 - 0.328)))
        hw = 0.0215 + 0.0065 * t  # half width 21.5mm at nut -> 28mm at heel
        # Back profile depth (C-shape)
        depth = 0.0155 + 0.0030 * t
        if z <= 0.415:
            # Flat heel block seating into body pocket
            depth = 0.0215
        ring = []
        # 12 verts around C-profile cross section (flat at Y=-0.022, curved out to +Y)
        pts_xy = [
            (-hw, -0.022),
            (-hw * 0.96, -0.022 + depth * 0.38),
            (-hw * 0.72, -0.022 + depth * 0.78),
            (-hw * 0.35, -0.022 + depth * 0.96),
            (0.0, -0.022 + depth),
            (hw * 0.35, -0.022 + depth * 0.96),
            (hw * 0.72, -0.022 + depth * 0.78),
            (hw * 0.96, -0.022 + depth * 0.38),
            (hw, -0.022),
        ]
        for px, py in pts_xy:
            ring.append(bm_neck.verts.new((px, py, z)))
        neck_rings.append(ring)

    for i in range(len(neck_rings) - 1):
        ra, rb = neck_rings[i], neck_rings[i + 1]
        m_len = len(ra)
        for s in range(m_len):
            sn = (s + 1) % m_len
            bm_neck.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
    bm_neck.faces.new(list(reversed(neck_rings[0])))
    bm_neck.faces.new(neck_rings[-1])
    _add_uv_planar_xz(bm_neck, center_xz=(0.0, 0.58), size_xz=(0.08, 0.45))
    neck_obj = _link_mesh("Guitar_Neck", bm_neck, mat_maple, root, smooth=True)
    pbr.add_smooth_subsurf(neck_obj, levels=1, render_levels=1)

    # Rear chrome neck plate + 4 screws
    bm_plate = _make_box_bm((0.052, 0.003, 0.064), center=(0.0, 0.0225, 0.392))
    plate_obj = _link_mesh("Guitar_NeckPlate", bm_plate, mat_chrome, root, smooth=True)
    _add_bevel(plate_obj, 0.0012, segments=2)

    bm_plate_scr = bmesh.new()
    for sx in (-0.018, 0.018):
        for sz in (0.368, 0.416):
            m = Matrix.Translation((sx, 0.0245, sz)) @ Matrix.Rotation(math.radians(-90.0), 4, "X")
            bmesh.ops.create_cone(bm_plate_scr, cap_ends=True, cap_tris=False, segments=10, radius1=0.0028, radius2=0.0020, depth=0.0018, matrix=m)
    _link_mesh("Guitar_NeckPlateScrews", bm_plate_scr, mat_chrome, root, smooth=True)

    # 4. Sculpted Offset 6-in-Line Headstock + 6 Chrome Tuning Pegs
    hs_ctrl = [
        (-0.0215, 0.785),
        (-0.036, 0.805),
        (-0.039, 0.865),
        (-0.044, 0.935),
        (-0.032, 0.972),
        (-0.006, 0.980),
        (0.018, 0.968),
        (0.026, 0.938),
        (0.016, 0.895),
        (0.014, 0.840),
        (0.0215, 0.785),
    ]
    hs_poly = _catmull_rom_closed(hs_ctrl, samples_per_seg=3)
    bm_hs = _build_extruded_contour_xz(hs_poly, half_thick=0.0072, roundover_r=0.0024, interior_step=0.015)
    for v in bm_hs.verts:
        # Step headstock face back slightly from fretboard plane (Fender style)
        t_trans = max(0.0, min(1.0, (v.co.z - 0.785) / 0.022))
        v.co.y += -0.0145 + t_trans * 0.0055
    _add_uv_planar_xz(bm_hs, center_xz=(-0.01, 0.88), size_xz=(0.09, 0.21))
    hs_obj = _link_mesh("Guitar_Headstock", bm_hs, mat_maple, root, smooth=True)
    pbr.add_smooth_subsurf(hs_obj, levels=1, render_levels=1)

    # 6 Chrome Tuning Machines (posts, ferrules, rear housings, oval tuning buttons)
    bm_tuners = bmesh.new()
    tuner_positions = [
        (-0.0185, 0.818),
        (-0.0205, 0.844),
        (-0.0225, 0.870),
        (-0.0245, 0.896),
        (-0.0265, 0.922),
        (-0.0285, 0.948),
    ]
    for tx, tz in tuner_positions:
        # Front ferrule + string post
        m_post = Matrix.Translation((tx, -0.0225, tz)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
        bmesh.ops.create_cone(bm_tuners, cap_ends=True, cap_tris=False, segments=14, radius1=0.0031, radius2=0.0029, depth=0.012, matrix=m_post)
        bmesh.ops.create_cone(bm_tuners, cap_ends=True, cap_tris=False, segments=14, radius1=0.0046, radius2=0.0044, depth=0.0025, matrix=Matrix.Translation((tx, -0.017, tz)) @ Matrix.Rotation(math.radians(90.0), 4, "X"))
        # Rear gear housing
        m_gear = Matrix.Translation((tx, -0.001, tz)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
        bmesh.ops.create_cone(bm_tuners, cap_ends=True, cap_tris=False, segments=12, radius1=0.0062, radius2=0.0062, depth=0.007, matrix=m_gear)
        # Shaft + oval tuning button extending left (-X)
        m_shaft = Matrix.Translation((tx - 0.014, -0.001, tz)) @ Matrix.Rotation(math.radians(90.0), 4, "Y")
        bmesh.ops.create_cone(bm_tuners, cap_ends=True, cap_tris=False, segments=10, radius1=0.0018, radius2=0.0018, depth=0.024, matrix=m_shaft)
        # Oval vintage Kluson button (tall along Z, thin along Y)
        m_btn = Matrix.Translation((tx - 0.026, -0.001, tz)) @ Matrix.Diagonal((0.011, 0.0042, 0.0085, 1.0))
        bmesh.ops.create_icosphere(bm_tuners, subdivisions=2, radius=1.0, matrix=m_btn)

    # Butterfly string tree on treble strings
    bmesh.ops.create_cube(bm_tuners, size=1.0, matrix=Matrix.Translation((0.006, -0.022, 0.840)) @ Matrix.Diagonal((0.010, 0.002, 0.005, 1.0)))
    _link_mesh("Guitar_Tuners", bm_tuners, mat_chrome, root, smooth=True)

    # 5. Rosewood Fretboard (9.5" radius arc) + Fret Wires + Pearl Block Inlays + Bone Nut
    bm_fb = bmesh.new()
    fb_zs = [0.328 + (0.785 - 0.328) * (k / 24.0) for k in range(25)]
    fb_rings = []
    for z in fb_zs:
        t = (0.785 - z) / (0.785 - 0.328)
        hw = 0.0215 + 0.0065 * t
        ring = []
        # Bottom flat edge at Y=-0.022
        ring.append(bm_fb.verts.new((-hw, -0.022, z)))
        # Top curved radius across 5 points
        for k in range(5):
            u_x = -hw + (2.0 * hw) * (k / 4.0)
            arc = 0.0016 * (1.0 - (u_x / hw) ** 2)
            ring.append(bm_fb.verts.new((u_x, -0.0272 - arc, z)))
        ring.append(bm_fb.verts.new((hw, -0.022, z)))
        fb_rings.append(ring)

    for i in range(len(fb_rings) - 1):
        ra, rb = fb_rings[i], fb_rings[i + 1]
        m_len = len(ra)
        for s in range(m_len):
            sn = (s + 1) % m_len
            bm_fb.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
    bm_fb.faces.new(list(reversed(fb_rings[0])))
    bm_fb.faces.new(fb_rings[-1])
    _add_uv_planar_xz(bm_fb, center_xz=(0.0, 0.55), size_xz=(0.06, 0.46))
    fb_obj = _link_mesh("Guitar_Fretboard", bm_fb, mat_rosewood, root, smooth=True)
    _add_bevel(fb_obj, 0.0005, segments=1)

    # Bone Nut at Z = 0.785
    bm_nut = _make_box_bm((0.043, 0.0065, 0.0038), center=(0.0, -0.0268, 0.7868))
    nut_obj = _link_mesh("Guitar_Nut", bm_nut, mat_bone, root, smooth=True)
    _add_bevel(nut_obj, 0.0006, segments=2)

    # 21 Fret Wires + 9 Pearloid Block Inlays
    scale_len = 0.648
    nut_z = 0.785
    fret_zs = [nut_z - scale_len * (1.0 - 2.0 ** (-n / 12.0)) for n in range(1, 22)]

    bm_frets = bmesh.new()
    for fz in fret_zs:
        t = (nut_z - fz) / (nut_z - 0.328)
        hw = 0.0213 + 0.0064 * t
        pts = [Vector((-hw + (2.0 * hw) * (k / 6.0), -0.0276 - 0.0016 * (1.0 - (-1.0 + 2.0 * k / 6.0) ** 2), fz)) for k in range(7)]
        _make_tube_along_points(bm_frets, pts, radii=0.0009, segments=8, cap_ends=True)
    _link_mesh("Guitar_Frets", bm_frets, mat_chrome, root, smooth=True)

    bm_inlays = bmesh.new()
    inlay_frets = [1, 3, 5, 7, 9, 12, 15, 17, 19]
    for fn in inlay_frets:
        z_hi = nut_z if fn == 1 else fret_zs[fn - 2]
        z_lo = fret_zs[fn - 1]
        zc = 0.5 * (z_hi + z_lo)
        bh = (z_hi - z_lo) * 0.56
        t = (nut_z - zc) / (nut_z - 0.328)
        bw = (0.0215 + 0.0065 * t) * 1.05
        bmesh.ops.create_cube(
            bm_inlays,
            size=1.0,
            matrix=Matrix.Translation((0.0, -0.0285, zc)) @ Matrix.Diagonal((bw, 0.0016, bh, 1.0)),
        )
    inlay_obj = _link_mesh("Guitar_Inlays", bm_inlays, mat_pearl, root, smooth=True)
    _add_bevel(inlay_obj, 0.0004, segments=1)

    # 6. Twin Chrome Soapbar/Humbucker Pickups with Pole Pieces
    bm_pu_rings = bmesh.new()
    bm_pu_cov = bmesh.new()
    bm_pu_poles = bmesh.new()
    for pz, tilt_deg in ((0.292, 0.0), (0.178, -3.5)):
        rot_m = Matrix.Translation((0.0, -0.0265, pz)) @ Matrix.Rotation(math.radians(tilt_deg), 4, "Y")
        # Cream mounting ring
        bmesh.ops.create_cube(bm_pu_rings, size=1.0, matrix=rot_m @ Matrix.Diagonal((0.088, 0.0055, 0.044, 1.0)))
        # Chrome pickup cover
        bmesh.ops.create_cube(bm_pu_cov, size=1.0, matrix=rot_m @ Matrix.Translation((0.0, -0.0045, 0.0)) @ Matrix.Diagonal((0.072, 0.0085, 0.036, 1.0)))
        # 6 chrome pole pieces
        for p_idx in range(6):
            px = -0.0245 + p_idx * 0.0098
            pm = rot_m @ Matrix.Translation((px, -0.0092, 0.006)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
            bmesh.ops.create_cone(bm_pu_poles, cap_ends=True, cap_tris=False, segments=10, radius1=0.0023, radius2=0.0023, depth=0.0022, matrix=pm)

    pu_ring_obj = _link_mesh("Guitar_PickupRings", bm_pu_rings, mat_pg_top, root, smooth=True)
    _add_bevel(pu_ring_obj, 0.001, segments=2)
    pu_cov_obj = _link_mesh("Guitar_PickupCovers", bm_pu_cov, mat_chrome, root, smooth=True)
    _add_bevel(pu_cov_obj, 0.0018, segments=2)
    _link_mesh("Guitar_PolePieces", bm_pu_poles, mat_chrome, root, smooth=True)

    # 7. Tune-o-matic Bridge + Offset Vibrato Tailpiece + Whammy Arm
    bm_hw = bmesh.new()
    # Bridge base bar + 6 individual saddles + 2 thumbwheels at Z = 0.137
    bridge_m = Matrix.Translation((0.0, -0.028, 0.137)) @ Matrix.Rotation(math.radians(-2.5), 4, "Y")
    bmesh.ops.create_cube(bm_hw, size=1.0, matrix=bridge_m @ Matrix.Diagonal((0.078, 0.009, 0.014, 1.0)))
    for s_idx in range(6):
        sx = -0.0255 + s_idx * 0.0102
        bmesh.ops.create_cube(bm_hw, size=1.0, matrix=bridge_m @ Matrix.Translation((sx, -0.006, 0.0)) @ Matrix.Diagonal((0.0075, 0.006, 0.009, 1.0)))
    for post_x in (-0.037, 0.037):
        pm = bridge_m @ Matrix.Translation((post_x, 0.002, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
        bmesh.ops.create_cone(bm_hw, cap_ends=True, cap_tris=False, segments=14, radius1=0.0065, radius2=0.0065, depth=0.004, matrix=pm)

    # Floating vibrato tailpiece plate at Z = 0.072
    bmesh.ops.create_cube(bm_hw, size=1.0, matrix=Matrix.Translation((0.0, -0.0235, 0.072)) @ Matrix.Diagonal((0.086, 0.0035, 0.056, 1.0)))
    # String anchor bar + collet boss
    bmesh.ops.create_cone(
        bm_hw, cap_ends=True, cap_tris=False, segments=12, radius1=0.0045, radius2=0.0045, depth=0.068,
        matrix=Matrix.Translation((0.0, -0.027, 0.082)) @ Matrix.Rotation(math.radians(90.0), 4, "Y"),
    )
    bmesh.ops.create_cone(
        bm_hw, cap_ends=True, cap_tris=False, segments=12, radius1=0.0055, radius2=0.0055, depth=0.008,
        matrix=Matrix.Translation((0.031, -0.027, 0.064)) @ Matrix.Rotation(math.radians(90.0), 4, "X"),
    )
    # Whammy arm tube sweeping gracefully away from knobs toward lower bridge
    whammy_pts = [
        Vector((0.031, -0.028, 0.064)),
        Vector((0.032, -0.048, 0.066)),
        Vector((0.042, -0.056, 0.095)),
        Vector((0.056, -0.054, 0.138)),
        Vector((0.066, -0.047, 0.168)),
    ]
    _make_tube_along_points(bm_hw, whammy_pts, radii=0.0026, segments=10, cap_ends=True)

    # Output jack plate & collar
    jm = Matrix.Translation((0.114, -0.0255, 0.075)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
    bmesh.ops.create_cone(bm_hw, cap_ends=True, cap_tris=False, segments=16, radius1=0.011, radius2=0.011, depth=0.003, matrix=jm)
    bmesh.ops.create_cone(bm_hw, cap_ends=True, cap_tris=False, segments=12, radius1=0.0055, radius2=0.0055, depth=0.006, matrix=jm @ Matrix.Translation((0.0, 0.0, 0.003)))

    # 3-way Toggle switch on upper bass horn (classic Jazzmaster placement, clear of whammy arm!)
    sm = Matrix.Translation((-0.096, -0.0265, 0.382)) @ Matrix.Rotation(math.radians(90.0), 4, "X")
    bmesh.ops.create_cone(bm_hw, cap_ends=True, cap_tris=False, segments=14, radius1=0.0068, radius2=0.0068, depth=0.004, matrix=sm)
    bmesh.ops.create_cone(bm_hw, cap_ends=True, cap_tris=False, segments=10, radius1=0.0018, radius2=0.0024, depth=0.014, matrix=Matrix.Translation((-0.096, -0.034, 0.384)) @ Matrix.Rotation(math.radians(78.0), 4, "X"))

    # Strap buttons (bottom rests at Z=0!)
    bmesh.ops.create_cone(
        bm_hw, cap_ends=True, cap_tris=False, segments=14, radius1=0.0072, radius2=0.0055, depth=0.014,
        matrix=Matrix.Translation((0.0, 0.0, 0.008)),
    )
    bmesh.ops.create_cone(
        bm_hw, cap_ends=True, cap_tris=False, segments=14, radius1=0.0068, radius2=0.0050, depth=0.012,
        matrix=Matrix.Translation((-0.116, 0.0, 0.453)) @ Matrix.Rotation(math.radians(22.0), 4, "Y"),
    )

    hw_obj = _link_mesh("Guitar_BridgeHardware", bm_hw, mat_chrome, root, smooth=True)
    _add_bevel(hw_obj, 0.0008, segments=1)

    # Cream plastic tips (whammy tip + upper-horn toggle tip)
    bm_tips = bmesh.new()
    bmesh.ops.create_cone(
        bm_tips, cap_ends=True, cap_tris=False, segments=12, radius1=0.0038, radius2=0.0045, depth=0.022,
        matrix=Matrix.Translation((0.068, -0.046, 0.174)) @ Matrix.Rotation(math.radians(-18.0), 4, "Y"),
    )
    bmesh.ops.create_icosphere(
        bm_tips, subdivisions=2, radius=0.0045,
        matrix=Matrix.Translation((-0.096, -0.042, 0.387)) @ Matrix.Diagonal((1.0, 1.3, 1.0, 1.0)),
    )
    _link_mesh("Guitar_PlasticTips", bm_tips, mat_bone, root, smooth=True)

    # 8. Two Knurled Chrome Tone/Volume Knobs (crisp flat-shaded knurl flutes)
    for idx, (kx, kz) in enumerate(((0.078, 0.132), (0.102, 0.096))):
        bm_k = _make_knurled_knob_bm(radius=0.0095, height=0.014, flutes=22)
        k_obj = _link_mesh(f"Guitar_Knob_{idx}", bm_k, mat_chrome, root, smooth=False)
        k_obj.location = (kx, -0.025, kz)
        k_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    # 9. Six Thin Tensioned Metal Strings
    bm_str = bmesh.new()
    for s_idx in range(6):
        frac = s_idx / 5.0
        sx_bridge = -0.0255 + s_idx * 0.0102
        sx_nut = -0.0175 + s_idx * 0.0070
        tx_post, tz_post = tuner_positions[s_idx]
        # Bass strings slightly thicker than treble strings
        r_str = 0.00062 - 0.00024 * frac
        pts = [
            Vector((sx_bridge, -0.0275, 0.080)),
            Vector((sx_bridge, -0.0365, 0.137)),
            Vector((sx_nut, -0.0308, 0.785)),
            Vector((tx_post, -0.0250, tz_post)),
        ]
        _make_tube_along_points(bm_str, pts, radii=r_str, segments=6, cap_ends=False)
    _link_mesh("Guitar_Strings", bm_str, mat_nickel, root, smooth=True)

    pbr.ground_hierarchy_to_z0([root])

    out_glb = os.path.join(OUT_MODELS_DIR, "prop_electric_guitar.glb")
    out_png = os.path.join(OUT_RENDERS_DIR, "prop_electric_guitar_sheet.png")
    pbr.export_clean_glb(out_glb, export_animations=False)
    pbr.render_turnaround_sheet(
        out_png,
        target_objs=[root],
        close_up_center=(0.0, -0.02, 0.21),
        close_up_dist=0.46,
    )


# ---------------------------------------------------------------------------
# PROP 2: 1970s Walnut Plinth Hi-Fi Vinyl Turntable
# ---------------------------------------------------------------------------


def build_turntable() -> None:
    pbr.clear_scene()
    root = bpy.data.objects.new("Turntable_Root", None)
    bpy.context.scene.collection.objects.link(root)

    # Materials
    wal_c, wal_r = pbr.tex_wood_lacquer(
        "Turntable_Walnut",
        center_rgb=(0.48, 0.26, 0.11),
        edge_rgb=(0.24, 0.11, 0.045),
        seed=44,
    )
    mat_walnut = pbr.make_pbr_material(
        "Turntable_WalnutMat",
        roughness=0.22,
        coat_weight=0.65,
        coat_roughness=0.08,
        color_img=wal_c,
        rough_img=wal_r,
    )
    alu_c, alu_r = tex_brushed_metal("Turntable_Alu", base_rgb=(0.76, 0.77, 0.79), base_rough=0.26, seed=81)
    mat_alu = pbr.make_pbr_material(
        "Turntable_BrushedAlu",
        metallic=0.92,
        roughness=0.26,
        color_img=alu_c,
        rough_img=alu_r,
    )
    mat_chrome = pbr.make_pbr_material(
        "Turntable_Chrome",
        base_color=(0.90, 0.91, 0.93, 1.0),
        metallic=0.98,
        roughness=0.10,
    )
    mat_rubber = pbr.make_pbr_material(
        "Turntable_Rubber",
        base_color=(0.035, 0.036, 0.040, 1.0),
        roughness=0.82,
    )
    mat_dark_metal = pbr.make_pbr_material(
        "Turntable_DarkAnodized",
        base_color=(0.075, 0.080, 0.090, 1.0),
        metallic=0.80,
        roughness=0.38,
    )
    lp_c, lp_r, lp_b = tex_vinyl_lp("Turntable_LP")
    mat_vinyl = pbr.make_pbr_material(
        "Turntable_VinylLP",
        metallic=0.0,
        roughness=0.24,
        coat_weight=0.45,
        coat_roughness=0.14,
        color_img=lp_c,
        rough_img=lp_r,
        bump_img=lp_b,
        bump_strength=0.12,
    )
    mat_strobe = pbr.make_pbr_material(
        "Turntable_StrobeLamp",
        base_color=(1.0, 0.22, 0.06, 1.0),
        roughness=0.15,
        emission_color=(1.0, 0.25, 0.06, 1.0),
        emission_strength=4.2,
    )
    mat_cartridge = pbr.make_pbr_material(
        "Turntable_CartridgeGold",
        base_color=(0.14, 0.42, 0.30, 1.0),
        metallic=0.75,
        roughness=0.28,
    )
    mat_acrylic = pbr.make_pbr_material(
        "Turntable_SmokedAcrylic",
        base_color=(0.14, 0.16, 0.20, 1.0),
        metallic=0.0,
        roughness=0.06,
        coat_weight=0.95,
        coat_roughness=0.03,
        alpha=0.34,
    )

    # 1. Damped Rubber Isolation Feet (Z = 0.000 .. 0.017)
    bm_feet_rub = bmesh.new()
    bm_feet_alu = bmesh.new()
    for fx in (-0.184, 0.184):
        for fy in (-0.138, 0.138):
            bmesh.ops.create_cone(
                bm_feet_rub, cap_ends=True, cap_tris=False, segments=24, radius1=0.023, radius2=0.026, depth=0.010,
                matrix=Matrix.Translation((fx, fy, 0.005)),
            )
            bmesh.ops.create_cone(
                bm_feet_alu, cap_ends=True, cap_tris=False, segments=24, radius1=0.026, radius2=0.025, depth=0.007,
                matrix=Matrix.Translation((fx, fy, 0.0135)),
            )
    _link_mesh("Turntable_FeetRubber", bm_feet_rub, mat_rubber, root, smooth=True)
    feet_alu_obj = _link_mesh("Turntable_FeetCollar", bm_feet_alu, mat_alu, root, smooth=True)
    _add_bevel(feet_alu_obj, 0.001, segments=2)

    # 2. Bevelled Walnut Plinth (0.450m x 0.360m x 0.056m, Z=0.016..0.072)
    bm_plinth = _make_box_bm((0.450, 0.360, 0.056), center=(0.0, 0.0, 0.044))
    _add_uv_planar_xy(bm_plinth, center_xy=(0.0, 0.0), size_xy=(0.450, 0.360))
    plinth_obj = _link_mesh("Turntable_WalnutPlinth", bm_plinth, mat_walnut, root, smooth=True)
    _add_bevel(plinth_obj, 0.005, segments=3)
    pbr.add_smooth_subsurf(plinth_obj, levels=1, render_levels=1)

    # Front badge plate
    bm_badge = _make_box_bm((0.052, 0.003, 0.011), center=(-0.165, -0.1805, 0.044))
    badge_obj = _link_mesh("Turntable_Badge", bm_badge, mat_chrome, root, smooth=True)
    _add_bevel(badge_obj, 0.0006, segments=1)

    # 3. Brushed Aluminum Top Deck (0.416m x 0.326m)
    bm_deck = _make_box_bm((0.416, 0.326, 0.006), center=(0.0, 0.0, 0.073))
    _add_uv_planar_xy(bm_deck, center_xy=(0.0, 0.0), size_xy=(0.416, 0.326))
    deck_obj = _link_mesh("Turntable_TopDeck", bm_deck, mat_alu, root, smooth=True)
    _add_bevel(deck_obj, 0.0018, segments=2)

    # 4. Machined Aluminum Platter + Stroboscope Rim + Rubber Mat + Chrome Spindle
    plat_cx, plat_cy = -0.045, 0.004
    bm_plat = bmesh.new()
    bmesh.ops.create_cone(
        bm_plat, cap_ends=True, cap_tris=False, segments=64, radius1=0.155, radius2=0.151, depth=0.017,
        matrix=Matrix.Translation((plat_cx, plat_cy, 0.0845)),
    )
    _add_uv_planar_xy(bm_plat, center_xy=(plat_cx, plat_cy), size_xy=(0.31, 0.31))
    plat_obj = _link_mesh("Turntable_Platter", bm_plat, mat_alu, root, smooth=True)
    _add_bevel(plat_obj, 0.0015, segments=2)

    # Dark strobe rim band + 2 rows of 48 machined aluminum strobe dots
    bm_strobe_band = bmesh.new()
    bmesh.ops.create_cone(
        bm_strobe_band, cap_ends=False, cap_tris=False, segments=64, radius1=0.1542, radius2=0.1520, depth=0.010,
        matrix=Matrix.Translation((plat_cx, plat_cy, 0.083)),
    )
    _link_mesh("Turntable_StrobeBand", bm_strobe_band, mat_dark_metal, root, smooth=True)

    bm_dots = bmesh.new()
    for row_idx, rz in enumerate((0.0805, 0.0855)):
        r_dot = 0.1536 if row_idx == 0 else 0.1524
        count = 48 if row_idx == 0 else 36
        for i in range(count):
            ang = (2.0 * math.pi * i) / count
            dx = plat_cx + math.cos(ang) * r_dot
            dy = plat_cy + math.sin(ang) * r_dot
            m = Matrix.Translation((dx, dy, rz)) @ Matrix.Rotation(ang, 4, "Z") @ Matrix.Diagonal((0.0016, 0.0028, 0.0022, 1.0))
            bmesh.ops.create_cube(bm_dots, size=1.0, matrix=m)
    _link_mesh("Turntable_StrobeDots", bm_dots, mat_chrome, root, smooth=True)

    # Rubber platter mat & chrome center spindle
    bm_mat = bmesh.new()
    bmesh.ops.create_cone(
        bm_mat, cap_ends=True, cap_tris=False, segments=64, radius1=0.148, radius2=0.148, depth=0.003,
        matrix=Matrix.Translation((plat_cx, plat_cy, 0.0945)),
    )
    mat_obj = _link_mesh("Turntable_PlatterMat", bm_mat, mat_rubber, root, smooth=True)
    _add_bevel(mat_obj, 0.0008, segments=1)

    bm_spindle = bmesh.new()
    bmesh.ops.create_cone(
        bm_spindle, cap_ends=True, cap_tris=False, segments=16, radius1=0.0036, radius2=0.0034, depth=0.016,
        matrix=Matrix.Translation((plat_cx, plat_cy, 0.104)),
    )
    _link_mesh("Turntable_Spindle", bm_spindle, mat_chrome, root, smooth=True)

    # 5. Textured 12-Inch Vinyl LP with Vintage Coral/Cream Label
    bm_lp = bmesh.new()
    bmesh.ops.create_cone(
        bm_lp, cap_ends=True, cap_tris=False, segments=64, radius1=0.150, radius2=0.150, depth=0.0022,
        matrix=Matrix.Translation((plat_cx, plat_cy, 0.0972)),
    )
    _add_uv_planar_xy(bm_lp, center_xy=(plat_cx, plat_cy), size_xy=(0.300, 0.300))
    lp_obj = _link_mesh("Turntable_VinylLP", bm_lp, mat_vinyl, root, smooth=True)
    _add_bevel(lp_obj, 0.0004, segments=1)

    # 6. Strobe Lamp Tower + Glowing Dot, Start/Stop & Speed Buttons, Pitch Slider
    bm_ctrl = bmesh.new()
    # Strobe tower housing at (-0.188, -0.118)
    bmesh.ops.create_cone(
        bm_ctrl, cap_ends=True, cap_tris=False, segments=16, radius1=0.0085, radius2=0.0075, depth=0.015,
        matrix=Matrix.Translation((-0.188, -0.118, 0.083)),
    )
    # Start/Stop button & 33/45 speed buttons
    bmesh.ops.create_cube(bm_ctrl, size=1.0, matrix=Matrix.Translation((-0.182, -0.145, 0.078)) @ Matrix.Diagonal((0.026, 0.016, 0.005, 1.0)))
    bmesh.ops.create_cube(bm_ctrl, size=1.0, matrix=Matrix.Translation((-0.152, -0.145, 0.078)) @ Matrix.Diagonal((0.014, 0.014, 0.004, 1.0)))
    bmesh.ops.create_cube(bm_ctrl, size=1.0, matrix=Matrix.Translation((-0.135, -0.145, 0.078)) @ Matrix.Diagonal((0.014, 0.014, 0.004, 1.0)))
    ctrl_obj = _link_mesh("Turntable_DeckButtons", bm_ctrl, mat_alu, root, smooth=True)
    _add_bevel(ctrl_obj, 0.001, segments=1)

    # Strobe glowing orange-red indicator lens aimed at platter rim
    bm_st_glow = bmesh.new()
    bmesh.ops.create_icosphere(
        bm_st_glow, subdivisions=2, radius=0.0042,
        matrix=Matrix.Translation((-0.182, -0.112, 0.086)),
    )
    _link_mesh("Turntable_StrobeGlow", bm_st_glow, mat_strobe, root, smooth=True)

    # Pitch Slider recessed bay + sculpted fader cap (+0.172, -0.075)
    bm_pitch_slot = _make_box_bm((0.024, 0.105, 0.003), center=(0.172, -0.075, 0.0762))
    _link_mesh("Turntable_PitchPlate", bm_pitch_slot, mat_dark_metal, root, smooth=True)

    bm_pitch_cap = _make_box_bm((0.018, 0.014, 0.011), center=(0.172, -0.068, 0.082))
    pitch_cap_obj = _link_mesh("Turntable_PitchCap", bm_pitch_cap, mat_alu, root, smooth=True)
    _add_bevel(pitch_cap_obj, 0.0015, segments=2)

    # 7. Sculpted S-Shaped Brushed Chrome Tonearm + Gimbal + Counterweight + Headshell + Cartridge
    piv_x, piv_y, piv_z = 0.162, 0.095, 0.112
    bm_gimbal = bmesh.new()
    # Stepped circular base collar
    bmesh.ops.create_cone(bm_gimbal, cap_ends=True, cap_tris=False, segments=32, radius1=0.034, radius2=0.032, depth=0.006, matrix=Matrix.Translation((piv_x, piv_y, 0.079)))
    bmesh.ops.create_cone(bm_gimbal, cap_ends=True, cap_tris=False, segments=24, radius1=0.018, radius2=0.018, depth=0.022, matrix=Matrix.Translation((piv_x, piv_y, 0.092)))
    # Gimbal yoke arms
    bmesh.ops.create_cube(bm_gimbal, size=1.0, matrix=Matrix.Translation((piv_x, piv_y, 0.108)) @ Matrix.Diagonal((0.026, 0.016, 0.014, 1.0)))
    # Anti-skate dial
    bmesh.ops.create_cone(bm_gimbal, cap_ends=True, cap_tris=False, segments=18, radius1=0.009, radius2=0.009, depth=0.007, matrix=Matrix.Translation((piv_x + 0.024, piv_y - 0.016, 0.081)))
    # Tonearm rest post + cue lever
    bmesh.ops.create_cone(bm_gimbal, cap_ends=True, cap_tris=False, segments=12, radius1=0.003, radius2=0.003, depth=0.028, matrix=Matrix.Translation((0.128, 0.028, 0.090)))
    bmesh.ops.create_cube(bm_gimbal, size=1.0, matrix=Matrix.Translation((0.128, 0.028, 0.104)) @ Matrix.Diagonal((0.012, 0.006, 0.005, 1.0)))
    gimbal_obj = _link_mesh("Turntable_TonearmGimbal", bm_gimbal, mat_dark_metal, root, smooth=True)
    _add_bevel(gimbal_obj, 0.001, segments=1)

    # S-shaped chrome tonearm tube + counterweight collar
    bm_arm = bmesh.new()
    arm_pts = [
        Vector((piv_x + 0.006, piv_y + 0.044, piv_z + 0.002)),   # Counterweight tail
        Vector((piv_x, piv_y, piv_z + 0.002)),                   # Gimbal pivot
        Vector((0.155, 0.055, piv_z + 0.001)),
        Vector((0.145, 0.018, piv_z)),
        Vector((0.130, -0.018, piv_z - 0.002)),
        Vector((0.108, -0.048, piv_z - 0.004)),
        Vector((0.086, -0.072, piv_z - 0.006)),                  # Headshell mount collar
    ]
    _make_tube_along_points(bm_arm, arm_pts, radii=0.0038, segments=14, cap_ends=True)
    # Rear counterweight cylinder
    cw_dir = (arm_pts[1] - arm_pts[0]).normalized()
    cw_rot = cw_dir.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm_arm, cap_ends=True, cap_tris=False, segments=24, radius1=0.0135, radius2=0.0135, depth=0.024,
        matrix=Matrix.Translation((piv_x + 0.004, piv_y + 0.032, piv_z + 0.002)) @ cw_rot,
    )
    _link_mesh("Turntable_Tonearm", bm_arm, mat_chrome, root, smooth=True)

    # Headshell + finger lift + cartridge + stylus poised over outer groove
    hs_pos = Vector((0.072, -0.085, 0.104))
    hs_rot = Matrix.Rotation(math.radians(-42.0), 4, "Z")
    bm_hs = bmesh.new()
    bmesh.ops.create_cube(bm_hs, size=1.0, matrix=Matrix.Translation(hs_pos) @ hs_rot @ Matrix.Diagonal((0.016, 0.032, 0.0035, 1.0)))
    # Finger lift hook
    bmesh.ops.create_cube(bm_hs, size=1.0, matrix=Matrix.Translation(hs_pos + Vector((0.011, -0.006, 0.002))) @ hs_rot @ Matrix.Diagonal((0.014, 0.003, 0.002, 1.0)))
    hs_obj = _link_mesh("Turntable_Headshell", bm_hs, mat_dark_metal, root, smooth=True)
    _add_bevel(hs_obj, 0.0008, segments=1)

    bm_cart = bmesh.new()
    bmesh.ops.create_cube(bm_cart, size=1.0, matrix=Matrix.Translation(hs_pos + Vector((0.0, 0.0, -0.0045))) @ hs_rot @ Matrix.Diagonal((0.012, 0.018, 0.007, 1.0)))
    cart_obj = _link_mesh("Turntable_Cartridge", bm_cart, mat_cartridge, root, smooth=True)
    _add_bevel(cart_obj, 0.0008, segments=1)

    bm_stylus = bmesh.new()
    _make_tube_along_points(
        bm_stylus,
        [hs_pos + Vector((-0.002, -0.002, -0.006)), hs_pos + Vector((-0.006, -0.007, -0.008))],
        radii=0.0006,
        segments=6,
    )
    _link_mesh("Turntable_Stylus", bm_stylus, mat_chrome, root, smooth=True)

    # 8. Rear Hinges + Smoked-Acrylic Dust Cover Propped Open at 38 Degrees
    hinge_y = 0.174
    hinge_z = 0.078
    bm_hinges = bmesh.new()
    for hx in (-0.145, 0.145):
        bmesh.ops.create_cube(bm_hinges, size=1.0, matrix=Matrix.Translation((hx, hinge_y + 0.002, hinge_z + 0.004)) @ Matrix.Diagonal((0.034, 0.014, 0.022, 1.0)))
    hinge_obj = _link_mesh("Turntable_Hinges", bm_hinges, mat_dark_metal, root, smooth=True)
    _add_bevel(hinge_obj, 0.001, segments=1)

    # Dust cover pivot at rear edge (0, hinge_y, hinge_z)
    cover_pivot = bpy.data.objects.new("Turntable_DustCoverPivot", None)
    bpy.context.scene.collection.objects.link(cover_pivot)
    cover_pivot.parent = root
    cover_pivot.location = (0.0, hinge_y, hinge_z)
    # Negative X rotation lifts the front (-Y) edge UP (+Z) by 38 degrees!
    cover_pivot.rotation_euler = (math.radians(-38.0), 0.0, 0.0)

    # Open-bottom hollow acrylic tray in pivot-local space (extends from Y=0 to Y=-0.344, Z=0 to Z=+0.058)
    bm_cov = bmesh.new()
    w, d, h = 0.434, 0.344, 0.058
    t = 0.0036
    # Top sheet
    bmesh.ops.create_cube(bm_cov, size=1.0, matrix=Matrix.Translation((0.0, -d * 0.5, h - t * 0.5)) @ Matrix.Diagonal((w, d, t, 1.0)))
    # Front wall
    bmesh.ops.create_cube(bm_cov, size=1.0, matrix=Matrix.Translation((0.0, -d + t * 0.5, (h - t) * 0.5)) @ Matrix.Diagonal((w, t, h - t, 1.0)))
    # Rear wall
    bmesh.ops.create_cube(bm_cov, size=1.0, matrix=Matrix.Translation((0.0, -t * 0.5, (h - t) * 0.5)) @ Matrix.Diagonal((w, t, h - t, 1.0)))
    # Left wall
    bmesh.ops.create_cube(bm_cov, size=1.0, matrix=Matrix.Translation((-w * 0.5 + t * 0.5, -d * 0.5, (h - t) * 0.5)) @ Matrix.Diagonal((t, d - 2 * t, h - t, 1.0)))
    # Right wall
    bmesh.ops.create_cube(bm_cov, size=1.0, matrix=Matrix.Translation((w * 0.5 - t * 0.5, -d * 0.5, (h - t) * 0.5)) @ Matrix.Diagonal((t, d - 2 * t, h - t, 1.0)))
    bmesh.ops.remove_doubles(bm_cov, verts=bm_cov.verts, dist=1e-4)

    cov_obj = _link_mesh("Turntable_DustCover", bm_cov, mat_acrylic, cover_pivot, smooth=True)
    _add_bevel(cov_obj, 0.0022, segments=2)

    pbr.ground_hierarchy_to_z0([root])

    out_glb = os.path.join(OUT_MODELS_DIR, "prop_turntable.glb")
    out_png = os.path.join(OUT_RENDERS_DIR, "prop_turntable_sheet.png")
    pbr.export_clean_glb(out_glb, export_animations=False)
    pbr.render_turnaround_sheet(
        out_png,
        target_objs=[root],
        close_up_center=(0.04, -0.02, 0.11),
        close_up_dist=0.38,
    )


# ---------------------------------------------------------------------------
# PROP 3: Vintage 4-Track Analog Cassette Multitrack Deck (Tascam Style)
# ---------------------------------------------------------------------------


def build_four_track() -> None:
    pbr.clear_scene()
    root = bpy.data.objects.new("FourTrack_Root", None)
    bpy.context.scene.collection.objects.link(root)

    # Sloped top deck parameters
    # Front-to-rear slope angle theta around +X: +Y rises in +Z
    deck_theta = math.radians(13.0)
    deck_pivot = bpy.data.objects.new("FourTrack_DeckSlope", None)
    bpy.context.scene.collection.objects.link(deck_pivot)
    deck_pivot.parent = root
    deck_pivot.location = (0.0, 0.0, 0.056)
    deck_pivot.rotation_euler = (deck_theta, 0.0, 0.0)

    # Controls layout in deck-local coordinates
    strip_xs = [-0.158, -0.108, -0.058, -0.008, 0.042]
    knob_ys = [0.068, 0.042, 0.016, -0.010, -0.036]
    fader_y0, fader_y1 = -0.126, -0.058

    # Materials
    deck_c, deck_r = tex_portastudio_deck(
        "FourTrack_Panel",
        deck_x_span=(-0.200, 0.200),
        deck_y_span=(-0.145, 0.105),
        strip_xs=strip_xs,
        knob_ys=knob_ys,
        fader_y_span=(fader_y0, fader_y1),
    )
    mat_deck = pbr.make_pbr_material(
        "FourTrack_SlopedDeck",
        metallic=0.65,
        roughness=0.34,
        color_img=deck_c,
        rough_img=deck_r,
    )
    chassis_c, chassis_r = tex_brushed_metal("FourTrack_Chassis", base_rgb=(0.16, 0.175, 0.21), base_rough=0.38, seed=120)
    mat_chassis = pbr.make_pbr_material(
        "FourTrack_ChassisMat",
        metallic=0.72,
        roughness=0.38,
        color_img=chassis_c,
        rough_img=chassis_r,
    )
    mat_cheek = pbr.make_pbr_material(
        "FourTrack_SideCheek",
        base_color=(0.06, 0.065, 0.075, 1.0),
        roughness=0.52,
    )
    mat_rubber = pbr.make_pbr_material(
        "FourTrack_Rubber",
        base_color=(0.03, 0.032, 0.035, 1.0),
        roughness=0.84,
    )
    mat_chrome = pbr.make_pbr_material(
        "FourTrack_Chrome",
        base_color=(0.88, 0.89, 0.91, 1.0),
        metallic=0.96,
        roughness=0.14,
    )
    mat_knob_skirt = pbr.make_pbr_material(
        "FourTrack_KnobSkirt",
        base_color=(0.07, 0.072, 0.080, 1.0),
        roughness=0.45,
    )
    mat_cap_teal = pbr.make_pbr_material("FourTrack_CapTeal", base_color=(0.12, 0.52, 0.66, 1.0), roughness=0.32)
    mat_cap_amber = pbr.make_pbr_material("FourTrack_CapAmber", base_color=(0.84, 0.42, 0.10, 1.0), roughness=0.32)
    mat_cap_cream = pbr.make_pbr_material("FourTrack_CapCream", base_color=(0.86, 0.84, 0.78, 1.0), roughness=0.34)
    mat_cap_red = pbr.make_pbr_material("FourTrack_CapRed", base_color=(0.74, 0.09, 0.08, 1.0), roughness=0.30)
    mat_cassette_shell = pbr.make_pbr_material(
        "FourTrack_CassetteShell",
        base_color=(0.10, 0.09, 0.08, 1.0),
        roughness=0.22,
        coat_weight=0.55,
    )
    cass_lbl_img = tex_cassette_label()
    mat_cass_lbl = pbr.make_pbr_material(
        "FourTrack_CassetteLabel",
        roughness=0.68,
        color_img=cass_lbl_img,
    )
    mat_tape = pbr.make_pbr_material("FourTrack_MagneticTape", base_color=(0.18, 0.09, 0.04, 1.0), roughness=0.36)
    vu_img = tex_vu_meter()
    mat_vu = pbr.make_pbr_material(
        "FourTrack_VUMeter",
        roughness=0.30,
        color_img=vu_img,
        emission_color=(1.0, 0.70, 0.25, 1.0),
        emission_strength=1.4,
    )
    # Link VU image to emission color as well so the scale lines stay dark against glowing amber!
    bsdf_vu = pbr.get_bsdf(mat_vu)
    tex_vu_node = next(n for n in mat_vu.node_tree.nodes if n.type == "TEX_IMAGE")
    mat_vu.node_tree.links.new(tex_vu_node.outputs["Color"], bsdf_vu.inputs["Emission Color"])

    mat_glass = pbr.make_pbr_material(
        "FourTrack_GlassLens",
        base_color=(0.16, 0.18, 0.22, 1.0),
        roughness=0.08,
        coat_weight=0.80,
        coat_roughness=0.05,
        alpha=0.16,
    )
    mat_led_green = pbr.make_pbr_material(
        "FourTrack_LEDGreen",
        base_color=(0.12, 0.90, 0.28, 1.0),
        roughness=0.2,
        emission_color=(0.12, 0.95, 0.28, 1.0),
        emission_strength=3.5,
    )

    # 1. Rubber Feet (Z = 0.000 .. 0.008)
    bm_feet = bmesh.new()
    for fx in (-0.185, 0.185):
        for fy in (-0.125, 0.125):
            bmesh.ops.create_cone(
                bm_feet, cap_ends=True, cap_tris=False, segments=18, radius1=0.015, radius2=0.017, depth=0.008,
                matrix=Matrix.Translation((fx, fy, 0.004)),
            )
    _link_mesh("FourTrack_Feet", bm_feet, mat_rubber, root, smooth=True)

    # 2. Wedged Sloped Brushed Slate Chassis + Bevelled Side Cheeks
    # Cross-section profile in (Y, Z) extruded along X from -0.200 to +0.200
    wedge_yz = [
        (-0.150, 0.008),
        (-0.150, 0.023),
        (0.095, 0.080),
        (0.104, 0.088),
        (0.150, 0.094),
        (0.150, 0.008),
    ]
    bm_ch = bmesh.new()
    v_left = [bm_ch.verts.new((-0.200, py, pz)) for py, pz in wedge_yz]
    v_right = [bm_ch.verts.new((0.200, py, pz)) for py, pz in wedge_yz]
    m_len = len(wedge_yz)
    for i in range(m_len):
        inext = (i + 1) % m_len
        bm_ch.faces.new((v_left[i], v_right[i], v_right[inext], v_left[inext]))
    bm_ch.faces.new(list(reversed(v_left)))
    bm_ch.faces.new(v_right)
    _add_uv_planar_xy(bm_ch, center_xy=(0.0, 0.0), size_xy=(0.400, 0.300))
    ch_obj = _link_mesh("FourTrack_Chassis", bm_ch, mat_chassis, root, smooth=True)
    _add_bevel(ch_obj, 0.003, segments=2)

    # Side cheeks (X = +-0.206)
    bm_cheeks = bmesh.new()
    for sx in (-0.205, 0.205):
        v_l = [bm_cheeks.verts.new((sx - 0.006, py, pz)) for py, pz in wedge_yz]
        v_r = [bm_cheeks.verts.new((sx + 0.006, py, pz)) for py, pz in wedge_yz]
        for i in range(m_len):
            inext = (i + 1) % m_len
            bm_cheeks.faces.new((v_l[i], v_r[i], v_r[inext], v_l[inext]))
        bm_cheeks.faces.new(list(reversed(v_l)))
        bm_cheeks.faces.new(v_r)
    cheek_obj = _link_mesh("FourTrack_SideCheeks", bm_cheeks, mat_cheek, root, smooth=True)
    _add_bevel(cheek_obj, 0.0022, segments=2)

    # Top silkscreened faceplate panel lying flush on deck_pivot
    bm_panel = _make_box_bm((0.398, 0.248, 0.002), center=(0.0, -0.020, 0.0005))
    _add_uv_planar_xy(bm_panel, center_xy=(0.0, -0.020), size_xy=(0.400, 0.250))
    panel_obj = _link_mesh("FourTrack_Faceplate", bm_panel, mat_deck, deck_pivot, smooth=True)
    _add_bevel(panel_obj, 0.0006, segments=1)

    # 3. 4 Channel Strips + Master Strip (Knobs + Fader Tracks + Sliding Fader Caps)
    bm_skirts = bmesh.new()
    bm_caps_teal = bmesh.new()
    bm_caps_amber = bmesh.new()
    bm_caps_cream = bmesh.new()
    bm_caps_red = bmesh.new()
    bm_fader_slots = bmesh.new()

    def _append_bm(dst: bmesh.types.BMesh, src: bmesh.types.BMesh, mat_xf: Matrix) -> None:
        vmap = {}
        for v in src.verts:
            vmap[v] = dst.verts.new(mat_xf @ v.co)
        for f in src.faces:
            dst.faces.new([vmap[v] for v in f.verts])
        src.free()

    # Channel rotary knobs
    knob_angles = [
        [15, -20, 35, 10, -15],
        [-30, 40, -10, 45, 25],
        [20, 15, -25, -40, 0],
        [-10, -35, 20, 30, -30],
        [45, 10, -15],  # Master strip 3 knobs
    ]
    for s_idx, sx in enumerate(strip_xs):
        ys_here = knob_ys if s_idx < 4 else [0.068, 0.036, 0.004]
        for k_idx, ky in enumerate(ys_here):
            ang_z = math.radians(knob_angles[s_idx][k_idx])
            m_k = Matrix.Translation((sx, ky, 0.0015)) @ Matrix.Rotation(ang_z, 4, "Z")
            # Skirt
            _append_bm(bm_skirts, _make_knurled_knob_bm(radius=0.0078, height=0.0085, flutes=16), m_k)
            # Colored top pointer cap
            cap_bm = _make_box_bm((0.0022, 0.0068, 0.0022), center=(0.0, 0.0022, 0.0095))
            if s_idx == 4:
                _append_bm(bm_caps_red if k_idx == 0 else bm_caps_cream, cap_bm, m_k)
            elif k_idx in (1, 2):
                _append_bm(bm_caps_teal, cap_bm, m_k)
            elif k_idx == 3:
                _append_bm(bm_caps_amber, cap_bm, m_k)
            else:
                _append_bm(bm_caps_cream, cap_bm, m_k)

        # Fader recessed dark slot
        bmesh.ops.create_cube(
            bm_fader_slots, size=1.0,
            matrix=Matrix.Translation((sx, 0.5 * (fader_y0 + fader_y1), 0.0018)) @ Matrix.Diagonal((0.0055, (fader_y1 - fader_y0), 0.002, 1.0)),
        )

    _link_mesh("FourTrack_KnobSkirts", bm_skirts, mat_knob_skirt, deck_pivot, smooth=True)
    _link_mesh("FourTrack_KnobCapsTeal", bm_caps_teal, mat_cap_teal, deck_pivot, smooth=True)
    _link_mesh("FourTrack_KnobCapsAmber", bm_caps_amber, mat_cap_amber, deck_pivot, smooth=True)
    _link_mesh("FourTrack_KnobCapsCream", bm_caps_cream, mat_cap_cream, deck_pivot, smooth=True)
    _link_mesh("FourTrack_KnobCapsRed", bm_caps_red, mat_cap_red, deck_pivot, smooth=True)
    _link_mesh("FourTrack_FaderSlots", bm_fader_slots, mat_rubber, deck_pivot, smooth=True)

    # Sculpted concave sliding fader caps at varied musical levels
    fader_levels = [0.72, 0.56, 0.84, 0.42, 0.78]
    bm_fader_ch = bmesh.new()
    bm_fader_m = bmesh.new()
    for s_idx, sx in enumerate(strip_xs):
        fy = fader_y0 + (fader_y1 - fader_y0) * fader_levels[s_idx]
        target_bm = bm_fader_m if s_idx == 4 else bm_fader_ch
        # Concave saddle shape: base block + front/rear lips
        bmesh.ops.create_cube(target_bm, size=1.0, matrix=Matrix.Translation((sx, fy, 0.0065)) @ Matrix.Diagonal((0.012, 0.017, 0.008, 1.0)))
        bmesh.ops.create_cube(target_bm, size=1.0, matrix=Matrix.Translation((sx, fy - 0.0065, 0.0108)) @ Matrix.Diagonal((0.012, 0.004, 0.0025, 1.0)))
        bmesh.ops.create_cube(target_bm, size=1.0, matrix=Matrix.Translation((sx, fy + 0.0065, 0.0108)) @ Matrix.Diagonal((0.012, 0.004, 0.0025, 1.0)))
    f_ch_obj = _link_mesh("FourTrack_FaderCaps", bm_fader_ch, mat_cap_cream, deck_pivot, smooth=True)
    _add_bevel(f_ch_obj, 0.0009, segments=2)
    f_m_obj = _link_mesh("FourTrack_MasterFaderCap", bm_fader_m, mat_cap_red, deck_pivot, smooth=True)
    _add_bevel(f_m_obj, 0.0009, segments=2)

    # 4. Two Backlit Warm-Amber Analog VU Meters with Needle Indicators
    meter_hood = bpy.data.objects.new("FourTrack_MeterHood", None)
    bpy.context.scene.collection.objects.link(meter_hood)
    meter_hood.parent = deck_pivot
    meter_hood.location = (0.132, 0.068, 0.008)
    # Tilted slightly steeper toward the viewer for easy reading
    meter_hood.rotation_euler = (math.radians(16.0), 0.0, 0.0)

    bm_m_bezel = bmesh.new()
    bmesh.ops.create_cube(bm_m_bezel, size=1.0, matrix=Matrix.Translation((0.0, 0.0, 0.004)) @ Matrix.Diagonal((0.124, 0.044, 0.018, 1.0)))
    bezel_obj = _link_mesh("FourTrack_MeterBezel", bm_m_bezel, mat_cheek, meter_hood, smooth=True)
    _add_bevel(bezel_obj, 0.002, segments=2)

    bm_m_faces = bmesh.new()
    bm_needles = bmesh.new()
    bm_m_glass = bmesh.new()
    for m_idx, (mx, needle_deg) in enumerate(((-0.030, -10.0), (0.030, 14.0))):
        # Backlit VU face plane
        f_verts = [
            bm_m_faces.verts.new((mx - 0.025, -0.016, 0.0132)),
            bm_m_faces.verts.new((mx + 0.025, -0.016, 0.0132)),
            bm_m_faces.verts.new((mx + 0.025, 0.016, 0.0132)),
            bm_m_faces.verts.new((mx - 0.025, 0.016, 0.0132)),
        ]
        face = bm_m_faces.faces.new(f_verts)
        uv_l = bm_m_faces.loops.layers.uv.verify()
        uvs = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))
        for lp, uv_c in zip(face.loops, uvs):
            lp[uv_l].uv = uv_c

        # 3D physical indicator needle pivoted at bottom center of meter
        nm = Matrix.Translation((mx, -0.012, 0.0142)) @ Matrix.Rotation(math.radians(-needle_deg), 4, "Z")
        bmesh.ops.create_cube(bm_needles, size=1.0, matrix=nm @ Matrix.Translation((0.0, 0.013, 0.0)) @ Matrix.Diagonal((0.0010, 0.024, 0.0008, 1.0)))
        # Clear glass lens above needle
        bmesh.ops.create_cube(bm_m_glass, size=1.0, matrix=Matrix.Translation((mx, 0.0, 0.0155)) @ Matrix.Diagonal((0.050, 0.032, 0.0012, 1.0)))

    _link_mesh("FourTrack_VUFaces", bm_m_faces, mat_vu, meter_hood, smooth=False)
    _link_mesh("FourTrack_VUNeedles", bm_needles, mat_cap_red, meter_hood, smooth=True)
    _link_mesh("FourTrack_VUGlass", bm_m_glass, mat_glass, meter_hood, smooth=True)

    # 5. Dark Tilted Cassette Well + Miniature Chrome/Amber Cassette + Transport Buttons
    well_cx, well_cy = 0.132, -0.022
    # Recessed dark cassette bay border & floor
    bm_well = bmesh.new()
    # Floor recessed below deck
    bmesh.ops.create_cube(bm_well, size=1.0, matrix=Matrix.Translation((well_cx, well_cy, -0.006)) @ Matrix.Diagonal((0.114, 0.076, 0.004, 1.0)))
    # Raised outer bezel frame around cassette door
    for bx, by, sx, sy in (
        (well_cx, well_cy - 0.041, 0.122, 0.006),
        (well_cx, well_cy + 0.041, 0.122, 0.006),
        (well_cx - 0.058, well_cy, 0.006, 0.076),
        (well_cx + 0.058, well_cy, 0.006, 0.076),
    ):
        bmesh.ops.create_cube(bm_well, size=1.0, matrix=Matrix.Translation((bx, by, 0.004)) @ Matrix.Diagonal((sx, sy, 0.007, 1.0)))
    well_obj = _link_mesh("FourTrack_CassetteWell", bm_well, mat_rubber, deck_pivot, smooth=True)
    _add_bevel(well_obj, 0.001, segments=1)

    # Miniature Chrome/Amber Cassette seated inside well
    bm_cass = _make_box_bm((0.100, 0.064, 0.009), center=(well_cx, well_cy, 0.0015))
    cass_obj = _link_mesh("FourTrack_CassetteShell", bm_cass, mat_cassette_shell, deck_pivot, smooth=True)
    _add_bevel(cass_obj, 0.0012, segments=2)

    # Cassette printed amber/cream label
    bm_clbl = _make_box_bm((0.084, 0.040, 0.0008), center=(well_cx, well_cy + 0.004, 0.0063))
    _add_uv_planar_xy(bm_clbl, center_xy=(well_cx, well_cy + 0.004), size_xy=(0.084, 0.040))
    _link_mesh("FourTrack_CassetteLabel", bm_clbl, mat_cass_lbl, deck_pivot, smooth=False)

    # Twin cassette tape reels + dark magnetic tape spools visible in window
    bm_reels = bmesh.new()
    bm_tape = bmesh.new()
    for rx, tape_r in ((well_cx - 0.023, 0.015), (well_cx + 0.023, 0.011)):
        bmesh.ops.create_cone(
            bm_reels, cap_ends=True, cap_tris=False, segments=18, radius1=0.0075, radius2=0.0075, depth=0.0096,
            matrix=Matrix.Translation((rx, well_cy + 0.003, 0.0025)),
        )
        bmesh.ops.create_cone(
            bm_tape, cap_ends=True, cap_tris=False, segments=24, radius1=tape_r, radius2=tape_r, depth=0.0070,
            matrix=Matrix.Translation((rx, well_cy + 0.003, 0.0020)),
        )
    _link_mesh("FourTrack_CassetteReels", bm_reels, mat_cap_cream, deck_pivot, smooth=True)
    _link_mesh("FourTrack_CassetteTape", bm_tape, mat_tape, deck_pivot, smooth=True)

    # Smoked clear cassette door window over top
    bm_door = _make_box_bm((0.112, 0.074, 0.0022), center=(well_cx, well_cy, 0.0085))
    door_obj = _link_mesh("FourTrack_CassetteDoor", bm_door, mat_glass, deck_pivot, smooth=True)
    _add_bevel(door_obj, 0.0008, segments=1)

    # 6 Tactile Transport Keys (REC, PLAY, REW, FF, STOP, PAUSE)
    bm_tr_keys = bmesh.new()
    bm_tr_rec = bmesh.new()
    for k_idx in range(6):
        kx = 0.082 + k_idx * 0.020
        target = bm_tr_rec if k_idx == 0 else bm_tr_keys
        bmesh.ops.create_cube(
            target, size=1.0,
            matrix=Matrix.Translation((kx, -0.098, 0.006)) @ Matrix.Rotation(math.radians(-6.0), 4, "X") @ Matrix.Diagonal((0.017, 0.024, 0.011, 1.0)),
        )
    tr_obj = _link_mesh("FourTrack_TransportKeys", bm_tr_keys, mat_chassis, deck_pivot, smooth=True)
    _add_bevel(tr_obj, 0.0012, segments=2)
    rec_obj = _link_mesh("FourTrack_RecKey", bm_tr_rec, mat_cap_red, deck_pivot, smooth=True)
    _add_bevel(rec_obj, 0.0012, segments=2)

    # Glowing green PLAY LED indicator
    bm_led = bmesh.new()
    bmesh.ops.create_icosphere(bm_led, subdivisions=2, radius=0.0025, matrix=Matrix.Translation((0.102, -0.078, 0.003)))
    _link_mesh("FourTrack_PlayLED", bm_led, mat_led_green, deck_pivot, smooth=True)

    # 6. 1/4" Phone / XLR Jack Collars Along Upper Rear Deck
    bm_jacks_ch = bmesh.new()
    bm_jacks_hole = bmesh.new()
    jack_xs = [-0.158, -0.108, -0.058, -0.008, 0.042, 0.090, 0.138, 0.172]
    for j_idx, jx in enumerate(jack_xs):
        jy = 0.124
        jz = 0.094
        is_xlr = j_idx in (4, 5)
        r_nut = 0.0102 if is_xlr else 0.0072
        r_hole = 0.0068 if is_xlr else 0.0034
        segs = 20 if is_xlr else 6  # Hex nuts for 1/4" jacks!
        bmesh.ops.create_cone(
            bm_jacks_ch, cap_ends=True, cap_tris=False, segments=segs, radius1=r_nut, radius2=r_nut, depth=0.005,
            matrix=Matrix.Translation((jx, jy, jz)),
        )
        bmesh.ops.create_cone(
            bm_jacks_ch, cap_ends=True, cap_tris=False, segments=16, radius1=r_nut * 0.72, radius2=r_nut * 0.72, depth=0.006,
            matrix=Matrix.Translation((jx, jy, jz + 0.0035)),
        )
        bmesh.ops.create_cone(
            bm_jacks_hole, cap_ends=True, cap_tris=False, segments=14, radius1=r_hole, radius2=r_hole, depth=0.0025,
            matrix=Matrix.Translation((jx, jy, jz + 0.0065)),
        )
    _link_mesh("FourTrack_JackCollars", bm_jacks_ch, mat_chrome, root, smooth=True)
    _link_mesh("FourTrack_JackBores", bm_jacks_hole, mat_rubber, root, smooth=True)

    pbr.ground_hierarchy_to_z0([root])

    out_glb = os.path.join(OUT_MODELS_DIR, "prop_four_track.glb")
    out_png = os.path.join(OUT_RENDERS_DIR, "prop_four_track_sheet.png")
    pbr.export_clean_glb(out_glb, export_animations=False)
    pbr.render_turnaround_sheet(
        out_png,
        target_objs=[root],
        close_up_center=(0.04, -0.02, 0.07),
        close_up_dist=0.38,
    )


def main() -> None:
    os.makedirs(OUT_MODELS_DIR, exist_ok=True)
    os.makedirs(OUT_RENDERS_DIR, exist_ok=True)
    build_electric_guitar()
    build_turntable()
    build_four_track()
    print("[build_hero_rock_props] All 3 hero rock props built, exported, and rendered.")


if __name__ == "__main__":
    main()
