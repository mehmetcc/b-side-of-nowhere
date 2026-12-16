//! GPU-facing particle simulation for the "B-Side of Nowhere" vignettes.
//!
//! One flat `Vec<f32>` per attribute keeps the data layout marshal-friendly for
//! `wasm-bindgen`: positions and velocities are interleaved x/y/z triplets and
//! phases are one scalar per particle. Modes 0..4 select a distinct ambience.

use wasm_bindgen::prelude::*;

/// Deterministic xorshift32 PRNG. Never returns 0 from a nonzero seed, and
/// recovers from a 0 input so a 0 seed can't stall the sequence.
fn xorshift32(mut state: u32) -> u32 {
    if state == 0 {
        state = 0x9E37_79B9;
    }
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    state
}

/// Particle budget per mode. Kept modest so the flat buffers stay tiny and the
/// per-frame step stays within the wasm budget.
fn mode_count(mode: u8) -> usize {
    match mode {
        0 => 512,  // leaves
        1 => 1024, // club haze
        2 => 768,  // coastal rain
        3 => 512,  // darkroom dust
        _ => 1536, // storm finale
    }
}

/// Ambient particle system. Positions/velocities are world-space and follow the
/// anchor passed to `step`, so the whole effect glides along with the player.
#[wasm_bindgen]
pub struct ParticleSim {
    mode: u8,
    rng_state: u32,
    /// Rewind-effect spin factor, clamped to a sane range. Positive values add
    /// a tangential swirl and accelerate phase so the world reads as "spinning
    /// backward" during the tape-rewind transition.
    rewind_spin: f32,
    /// Interleaved x/y/z world-space positions.
    positions: Vec<f32>,
    /// Interleaved x/y/z velocities.
    velocities: Vec<f32>,
    /// One scalar phase per particle (seed / age / shader input).
    phases: Vec<f32>,
    count: usize,
}

#[wasm_bindgen]
impl ParticleSim {
    #[wasm_bindgen(constructor)]
    pub fn new() -> ParticleSim {
        let mut sim = ParticleSim {
            mode: 0,
            rng_state: 0x1234_5678,
            rewind_spin: 0.0,
            positions: Vec::new(),
            velocities: Vec::new(),
            phases: Vec::new(),
            count: 0,
        };
        sim.set_mode(0);
        sim
    }

    /// Selects the ambience and re-spawns the whole field.
    /// `0` leaves, `1` club haze, `2` coastal rain, `3` darkroom dust,
    /// `4` storm finale. Anything else clamps to `4`.
    pub fn set_mode(&mut self, mode: u8) {
        let mode = mode.min(4);
        self.mode = mode;
        let count = mode_count(mode);
        self.count = count;
        self.positions = vec![0.0; count * 3];
        self.velocities = vec![0.0; count * 3];
        self.phases = vec![0.0; count];

        // Seed the field around the origin; `step` pulls it onto the anchor.
        for i in 0..count {
            self.respawn(i, 0.0, 0.0, 0.0);
        }
    }

    /// Sets the rewind spin factor, clamped to `-4.0..=4.0`.
    pub fn set_rewind_spin(&mut self, spin: f32) {
        self.rewind_spin = spin.clamp(-4.0, 4.0);
    }

    /// Advances the simulation. `dt` is seconds since the last frame (clamped),
    /// `elapsed` is total scene time in seconds, and the anchor is the point the
    /// field orbits (usually the player/camera).
    pub fn step(&mut self, dt: f32, elapsed: f32, anchor_x: f32, anchor_y: f32, anchor_z: f32) {
        let dt = dt.clamp(0.0, 0.1);
        if self.count == 0 {
            return;
        }

        let mode = self.mode;
        let spin = self.rewind_spin;
        let radius = self.spawn_radius();

        for i in 0..self.count {
            let base = i * 3;
            let mut x = self.positions[base];
            let mut y = self.positions[base + 1];
            let mut z = self.positions[base + 2];
            let mut vx = self.velocities[base];
            let mut vy = self.velocities[base + 1];
            let mut vz = self.velocities[base + 2];
            let phase = self.phases[i];
            let mut new_phase = phase;

            match mode {
                0 => {
                    // Leaves: slow terminal fall with horizontal sway.
                    vy = (vy - 1.1 * dt).max(-1.4);
                    let sway = (elapsed * 1.4 + phase).sin() * 0.9;
                    vx = vx * (1.0 - 2.0 * dt) + sway * dt * 1.5;
                    vz = vz * (1.0 - 2.0 * dt) + (elapsed * 0.9 + phase).cos() * 0.6 * dt;
                    new_phase += dt * (0.7 + spin * 2.0);
                }
                1 => {
                    // Club haze: buoyant drift toward a slowly rotating flow.
                    let sx = (elapsed * 0.6 + phase).sin() * 0.25;
                    let sz = (elapsed * 0.6 + phase).cos() * 0.25;
                    vx += (sx - vx) * dt * 0.6;
                    vz += (sz - vz) * dt * 0.6;
                    vy += (0.04 - vy) * dt * 0.6 + (elapsed * 0.5 + phase).sin() * 0.06 * dt;
                    new_phase += dt * (0.2 + spin * 3.0);
                }
                2 => {
                    // Coastal rain: straight fast fall with a gusting crosswind.
                    let gust = (elapsed * 1.1 + phase).sin() * 0.7;
                    vx = 0.4 * vx + gust * 0.3;
                    vz = 0.4 * vz + (elapsed * 0.8 + phase).cos() * 0.5;
                    vy = -11.0 + phase.sin() * 1.5;
                    new_phase += dt * 8.0;
                }
                3 => {
                    // Darkroom dust: near-stationary Brownian shimmer.
                    vx = vx * (1.0 - 3.0 * dt) + self.rand_range(-1.0, 1.0) * 0.25 * dt;
                    vy = vy * (1.0 - 3.0 * dt) + self.rand_range(-1.0, 1.0) * 0.2 * dt;
                    vz = vz * (1.0 - 3.0 * dt) + self.rand_range(-1.0, 1.0) * 0.25 * dt;
                    new_phase += dt * (0.4 + spin * 1.5);
                }
                _ => {
                    // Storm finale: fast turbulent wind sweeping around the anchor.
                    let dir = elapsed * 0.9 + phase;
                    vx = dir.sin() * 4.0 + self.rand_range(-1.0, 1.0) * 2.0 * dt;
                    vz = dir.cos() * 4.0 + self.rand_range(-1.0, 1.0) * 2.0 * dt;
                    vy = (elapsed * 3.0 + phase).sin() * 2.0 + self.rand_range(-0.5, 0.5);
                    new_phase += dt * 12.0;
                }
            }

            // Rewind spin: tangential swirl in the horizontal plane around the
            // anchor, so the field visibly corkscrews during a rewind.
            if spin != 0.0 {
                let dx = x - anchor_x;
                let dz = z - anchor_z;
                vx += -dz * spin * dt * 0.5;
                vz += dx * spin * dt * 0.5;
            }

            x += vx * dt;
            y += vy * dt;
            z += vz * dt;

            // Wrap/respawn relative to the anchor so the field never thins out.
            let dx = x - anchor_x;
            let dy = y - anchor_y;
            let dz = z - anchor_z;
            let horiz_sq = dx * dx + dz * dz;
            let needs_respawn = match mode {
                2 => y < anchor_y - 0.2 || horiz_sq > radius * radius,
                _ => horiz_sq > radius * radius || dy.abs() > radius,
            };

            if needs_respawn {
                self.respawn(i, anchor_x, anchor_y, anchor_z);
            } else {
                self.positions[base] = x;
                self.positions[base + 1] = y;
                self.positions[base + 2] = z;
                self.velocities[base] = vx;
                self.velocities[base + 1] = vy;
                self.velocities[base + 2] = vz;
                self.phases[i] = new_phase;
            }
        }
    }

    /// Total number of floats in the positions buffer (`count * 3`).
    pub fn positions_len(&self) -> usize {
        self.positions.len()
    }

    /// Number of active particles.
    pub fn count(&self) -> usize {
        self.count
    }

    /// Copies the interleaved x/y/z positions into the caller's buffer,
    /// copying up to `out.len()` floats.
    pub fn copy_positions(&self, out: &mut [f32]) {
        let n = out.len().min(self.positions.len());
        out[..n].copy_from_slice(&self.positions[..n]);
    }
}

impl ParticleSim {
    /// Horizontal field radius for the current mode.
    fn spawn_radius(&self) -> f32 {
        match self.mode {
            0 => 14.0, // leaves
            1 => 10.0, // club haze
            2 => 16.0, // coastal rain
            3 => 8.0,  // darkroom dust
            _ => 24.0, // storm finale
        }
    }

    /// Random point in a horizontal disk plus a mode-specific vertical band,
    /// expressed as an offset from the anchor.
    fn local_offset(&mut self) -> (f32, f32, f32) {
        let radius = self.spawn_radius();
        let angle = self.rand_range(0.0, std::f32::consts::TAU);
        let radial = radius * self.rand_f32().sqrt();
        let x = radial * angle.cos();
        let z = radial * angle.sin();

        let (y_min, y_max) = match self.mode {
            0 => (-2.0, 10.0), // leaves start high
            1 => (-1.0, 5.0),  // haze hovers low
            2 => (6.0, 14.0),  // rain drops from above
            3 => (-1.0, 3.0),  // dust floats at chest height
            _ => (-2.0, 8.0),  // storm fills a tall column
        };
        let y = self.rand_range(y_min, y_max);

        (x, y, z)
    }

    /// Mode-appropriate spawn velocity.
    fn initial_velocity(&mut self) -> (f32, f32, f32) {
        match self.mode {
            0 => (
                self.rand_range(-0.4, 0.4),
                self.rand_range(-0.8, -0.1),
                self.rand_range(-0.4, 0.4),
            ),
            1 => (
                self.rand_range(-0.05, 0.05),
                self.rand_range(-0.05, 0.1),
                self.rand_range(-0.05, 0.05),
            ),
            2 => (
                self.rand_range(-0.6, 0.6),
                self.rand_range(-14.0, -8.0),
                self.rand_range(-0.6, 0.6),
            ),
            3 => (0.0, 0.0, 0.0),
            _ => (
                self.rand_range(-3.0, 3.0),
                self.rand_range(-1.0, 1.0),
                self.rand_range(-3.0, 3.0),
            ),
        }
    }

    /// (Re)spawns particle `i` around the anchor with fresh position, velocity
    /// and phase.
    fn respawn(&mut self, i: usize, anchor_x: f32, anchor_y: f32, anchor_z: f32) {
        let base = i * 3;
        let (ox, oy, oz) = self.local_offset();
        self.positions[base] = anchor_x + ox;
        self.positions[base + 1] = anchor_y + oy;
        self.positions[base + 2] = anchor_z + oz;

        let (vx, vy, vz) = self.initial_velocity();
        self.velocities[base] = vx;
        self.velocities[base + 1] = vy;
        self.velocities[base + 2] = vz;

        self.phases[i] = self.rand_range(0.0, std::f32::consts::TAU);
    }

    /// Uniform float in `[0, 1)`.
    fn rand_f32(&mut self) -> f32 {
        self.rng_state = xorshift32(self.rng_state);
        (self.rng_state as f32) / (u32::MAX as f32)
    }

    /// Uniform float in `[lo, hi]`.
    fn rand_range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.rand_f32()
    }
}
