mod particles;
mod physics;
mod dsp;

pub use particles::ParticleSim;
pub use physics::PhysicsWorld;
pub use dsp::{generate_guitar_pluck, generate_reverb_ir, generate_tape_saturation_curve};
