use wasm_bindgen::prelude::*;

/// Orders a min/max pair so that `min <= max` always holds, guarding against
/// inverted inputs that would otherwise panic `f32::clamp`.
#[inline]
fn ordered(a: f32, b: f32) -> (f32, f32) {
    if a <= b {
        (a, b)
    } else {
        (b, a)
    }
}

/// An axis-aligned rectangle in the XZ plane, used as a static collider.
#[derive(Clone, Copy)]
struct Aabb {
    min_x: f32,
    max_x: f32,
    min_z: f32,
    max_z: f32,
}

impl Aabb {
    #[inline]
    fn new(min_x: f32, max_x: f32, min_z: f32, max_z: f32) -> Self {
        let (min_x, max_x) = ordered(min_x, max_x);
        let (min_z, max_z) = ordered(min_z, max_z);
        Self {
            min_x,
            max_x,
            min_z,
            max_z,
        }
    }

    /// Whether the point `(x, z)` lies inside (or on) the rectangle.
    #[inline]
    fn contains(&self, x: f32, z: f32) -> bool {
        x >= self.min_x && x <= self.max_x && z >= self.min_z && z <= self.max_z
    }
}

/// Keeps a circle's center inside the world bounds, accounting for its radius.
/// Degenerate bounds (smaller than the circle) resolve to the midpoint instead
/// of panicking.
fn clamp_to_bounds(px: f32, pz: f32, bounds: [f32; 4], radius: f32) -> (f32, f32) {
    let lo_x = bounds[0] + radius;
    let hi_x = bounds[1] - radius;
    let x = if lo_x <= hi_x {
        px.clamp(lo_x, hi_x)
    } else {
        (bounds[0] + bounds[1]) * 0.5
    };

    let lo_z = bounds[2] + radius;
    let hi_z = bounds[3] - radius;
    let z = if lo_z <= hi_z {
        pz.clamp(lo_z, hi_z)
    } else {
        (bounds[2] + bounds[3]) * 0.5
    };

    (x, z)
}

/// Slab intersection of the segment `[origin, origin + direction]` (with the
/// fraction `t` in `0.0..=1.0`) against an axis-aligned box. Returns the entry
/// fraction, or `f32::INFINITY` when the segment misses.
#[allow(clippy::too_many_arguments)]
fn slab_intersect(
    ox: f32,
    oy: f32,
    oz: f32,
    dx: f32,
    dy: f32,
    dz: f32,
    min_x: f32,
    max_x: f32,
    min_y: f32,
    max_y: f32,
    min_z: f32,
    max_z: f32,
) -> f32 {
    let mut t_min = 0.0_f32;
    let mut t_max = 1.0_f32;

    // X slab.
    if dx.abs() < 1e-9 {
        if ox < min_x || ox > max_x {
            return f32::INFINITY;
        }
    } else {
        let mut t1 = (min_x - ox) / dx;
        let mut t2 = (max_x - ox) / dx;
        if t1 > t2 {
            let tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if t1 > t_min {
            t_min = t1;
        }
        if t2 < t_max {
            t_max = t2;
        }
        if t_min > t_max {
            return f32::INFINITY;
        }
    }

    // Y slab.
    if dy.abs() < 1e-9 {
        if oy < min_y || oy > max_y {
            return f32::INFINITY;
        }
    } else {
        let mut t1 = (min_y - oy) / dy;
        let mut t2 = (max_y - oy) / dy;
        if t1 > t2 {
            let tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if t1 > t_min {
            t_min = t1;
        }
        if t2 < t_max {
            t_max = t2;
        }
        if t_min > t_max {
            return f32::INFINITY;
        }
    }

    // Z slab.
    if dz.abs() < 1e-9 {
        if oz < min_z || oz > max_z {
            return f32::INFINITY;
        }
    } else {
        let mut t1 = (min_z - oz) / dz;
        let mut t2 = (max_z - oz) / dz;
        if t1 > t2 {
            let tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if t1 > t_min {
            t_min = t1;
        }
        if t2 < t_max {
            t_max = t2;
        }
        if t_min > t_max {
            return f32::INFINITY;
        }
    }

    t_min
}

/// 3D character collision sliding + spring-arm camera occlusion.
#[wasm_bindgen]
pub struct PhysicsWorld {
    /// World bounds: `[min_x, max_x, min_z, max_z]`.
    bounds: [f32; 4],
    colliders: Vec<Aabb>,
}

#[wasm_bindgen]
impl PhysicsWorld {
    #[wasm_bindgen(constructor)]
    pub fn new() -> PhysicsWorld {
        PhysicsWorld {
            bounds: [-100.0, 100.0, -100.0, 100.0],
            colliders: Vec::new(),
        }
    }

    pub fn set_bounds(&mut self, min_x: f32, max_x: f32, min_z: f32, max_z: f32) {
        let (min_x, max_x) = ordered(min_x, max_x);
        let (min_z, max_z) = ordered(min_z, max_z);
        self.bounds = [min_x, max_x, min_z, max_z];
    }

    pub fn clear_colliders(&mut self) {
        self.colliders.clear();
    }

    pub fn add_collider(&mut self, min_x: f32, max_x: f32, min_z: f32, max_z: f32) {
        self.colliders
            .push(Aabb::new(min_x, max_x, min_z, max_z));
    }

    /// Resolves a circle (the character's XZ footprint) against every collider
    /// AABB and the world bounds, returning `[x, z]`.
    pub fn resolve_circle_movement(&self, x: f32, z: f32, radius: f32) -> Vec<f32> {
        let (mut px, mut pz) = clamp_to_bounds(x, z, self.bounds, radius);

        let r2 = radius * radius;

        // Two passes smooth out overlaps that involve multiple colliders
        // (corners, closely packed walls).
        for _ in 0..2 {
            for aabb in &self.colliders {
                // Closest point on the collider to the circle center.
                let cx = px.clamp(aabb.min_x, aabb.max_x);
                let cz = pz.clamp(aabb.min_z, aabb.max_z);

                let dx = px - cx;
                let dz = pz - cz;
                let dist_sq = dx * dx + dz * dz;

                if dist_sq >= r2 {
                    continue;
                }

                if dist_sq > 1e-9 {
                    // Overlapping an edge/corner: push out along the normal.
                    let dist = dist_sq.sqrt();
                    let push = radius - dist;
                    px += (dx / dist) * push;
                    pz += (dz / dist) * push;
                } else {
                    // Center is inside the collider: escape via the nearest face.
                    let dl = px - aabb.min_x;
                    let dr = aabb.max_x - px;
                    let db = pz - aabb.min_z;
                    let dt = aabb.max_z - pz;
                    let nearest = dl.min(dr).min(db).min(dt);
                    if nearest == dl {
                        px = aabb.min_x - radius;
                    } else if nearest == dr {
                        px = aabb.max_x + radius;
                    } else if nearest == db {
                        pz = aabb.min_z - radius;
                    } else {
                        pz = aabb.max_z + radius;
                    }
                }
            }

            let (cx, cz) = clamp_to_bounds(px, pz, self.bounds, radius);
            px = cx;
            pz = cz;
        }

        vec![px, pz]
    }

    /// Casts a segment from the look origin (player head) to the desired camera
    /// position and returns the closest occlusion fraction, clamped to
    /// `[0.22, 1.0]`. Returns `1.0` when the camera is unobstructed.
    pub fn raycast_camera(
        &self,
        ox: f32,
        oy: f32,
        oz: f32,
        tx: f32,
        ty: f32,
        tz: f32,
        margin: f32,
    ) -> f32 {
        let dx = tx - ox;
        let dy = ty - oy;
        let dz = tz - oz;

        let mut closest_t = f32::INFINITY;

        for aabb in &self.colliders {
            // Skip colliders that already contain the player origin so standing
            // in/against geometry never collapses the camera.
            if aabb.contains(ox, oz) {
                continue;
            }

            let t = slab_intersect(
                ox,
                oy,
                oz,
                dx,
                dy,
                dz,
                aabb.min_x - margin,
                aabb.max_x + margin,
                0.0,
                3.4,
                aabb.min_z - margin,
                aabb.max_z + margin,
            );

            if t < closest_t {
                closest_t = t;
            }
        }

        closest_t.clamp(0.22, 1.0)
    }
}
