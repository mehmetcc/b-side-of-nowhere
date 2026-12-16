//! Audio synthesis & DSP routines exposed to WebAudio.
//!
//! Everything here is dependency-free (only `wasm_bindgen`) and returns plain
//! `Vec<f32>` buffers that `wasm-bindgen` marshals to JavaScript `Float32Array`s.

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

/// Karplus-Strong physical string synthesis.
///
/// * `freq_hz`     — fundamental frequency of the plucked string.
/// * `sample_rate` — output sample rate in Hz.
/// * `duration_sec`— length of the rendered buffer in seconds.
/// * `brightness`  — 0..1 tone control; higher = brighter (less averaging).
/// * `decay`       — per-sample attenuation, clamped to 0.985..0.9985.
#[wasm_bindgen]
pub fn generate_guitar_pluck(
    freq_hz: f32,
    sample_rate: u32,
    duration_sec: f32,
    brightness: f32,
    decay: f32,
) -> Vec<f32> {
    let sr = sample_rate.max(1) as f32;
    let freq = freq_hz.max(1.0);

    // Delay-line length = one period of the fundamental (minimum 2 samples).
    let mut period = (sr / freq).round() as usize;
    if period < 2 {
        period = 2;
    }

    let total_samples = (sr * duration_sec.max(0.0)) as usize;
    if total_samples == 0 {
        return Vec::new();
    }

    let brightness = brightness.clamp(0.0, 1.0);
    let decay = decay.clamp(0.985, 0.9985);

    // Initial excitation: deterministic noise burst.
    let mut state: u32 = 0x1234_5678;
    let mut delay_line: Vec<f32> = Vec::with_capacity(period);
    for _ in 0..period {
        state = xorshift32(state);
        let r = (state as f32) / (u32::MAX as f32);
        delay_line.push(r * 2.0 - 1.0);
    }

    // Warm pick-pluck low-pass (one-pole) across the excitation.
    let mut lp = 0.0f32;
    for sample in delay_line.iter_mut() {
        lp += 0.35 * (*sample - lp);
        *sample = lp;
    }

    // Subtle octave harmonic: amplitude-modulate the burst at 2x fundamental.
    for (i, sample) in delay_line.iter_mut().enumerate() {
        let phase = std::f32::consts::TAU * 2.0 * (i as f32) / (period as f32);
        *sample *= 1.0 + 0.15 * phase.cos();
    }

    // Karplus-Strong loop with two-point averaging (brightness) + decay.
    let mut output: Vec<f32> = Vec::with_capacity(total_samples);
    let mut idx = 0usize;
    let mut peak = 0.0f32;
    for _ in 0..total_samples {
        let current = delay_line[idx];
        let next = delay_line[(idx + 1) % period];
        let averaged = 0.5 * (current + next);
        let filtered = brightness * current + (1.0 - brightness) * averaged;
        delay_line[idx] = decay * filtered;

        output.push(current);
        let abs = current.abs();
        if abs > peak {
            peak = abs;
        }
        idx = (idx + 1) % period;
    }

    // Soft peak normalization toward ~0.92 (gain capped to avoid blow-up).
    if peak > 1e-6 {
        let scale = (0.92 / peak).min(8.0);
        for sample in output.iter_mut() {
            *sample *= scale;
        }
    }

    output
}

/// Stereo impulse response for a WebAudio `ConvolverNode`.
///
/// Returns a planar two-channel buffer of length `frames * 2`: the first half
/// is the Left channel and the second half is the Right channel.
///
/// * `sample_rate` — output sample rate in Hz.
/// * `duration_sec`— IR length in seconds.
/// * `decay`       — RT60-style decay time in seconds (clamped 0.05..30).
/// * `stereo_seed` — seed for the decorrelated L/R noise tails.
#[wasm_bindgen]
pub fn generate_reverb_ir(
    sample_rate: u32,
    duration_sec: f32,
    decay: f32,
    stereo_seed: u32,
) -> Vec<f32> {
    let sr = sample_rate.max(1) as f32;
    let frames = (sr * duration_sec.max(0.0)) as usize;
    if frames == 0 {
        return Vec::new();
    }

    let mut ir: Vec<f32> = vec![0.0; frames * 2];

    // RT60-style exponential decay rate: -60 dB at `decay` seconds.
    let decay_time = decay.clamp(0.05, 30.0);
    let decay_rate = 6.9078 / decay_time;

    // Early studio/club reflections: (delay seconds, gain).
    let reflections_l: [(f32, f32); 8] = [
        (0.004, 0.70),
        (0.009, -0.50),
        (0.015, 0.42),
        (0.023, -0.35),
        (0.033, 0.30),
        (0.045, -0.25),
        (0.059, 0.20),
        (0.075, -0.16),
    ];
    let reflections_r: [(f32, f32); 8] = [
        (0.006, 0.65),
        (0.011, -0.48),
        (0.018, 0.40),
        (0.026, -0.33),
        (0.036, 0.29),
        (0.049, -0.24),
        (0.063, 0.19),
        (0.081, -0.15),
    ];

    for (delay, gain) in reflections_l.iter().copied() {
        let idx = (delay * sr) as usize;
        if idx < frames {
            ir[idx] += gain;
        }
    }
    for (delay, gain) in reflections_r.iter().copied() {
        let idx = (delay * sr) as usize;
        if idx < frames {
            ir[frames + idx] += gain;
        }
    }

    // Exponentially decaying, low-pass filtered noise tail (diffuse field).
    let mut state_l = stereo_seed.wrapping_add(0x9E37_79B9);
    let mut state_r = stereo_seed.wrapping_add(0x85EB_CA6B);
    let mut lp_l = 0.0f32;
    let mut lp_r = 0.0f32;

    for i in 0..frames {
        let t = i as f32 / sr;
        let env = (-decay_rate * t).exp();
        // Cutoff lowers as the tail decays -> warmer, darker late reverb.
        let alpha = 0.15 + 0.85 * env;

        state_l = xorshift32(state_l);
        state_r = xorshift32(state_r);
        let noise_l = ((state_l as f32) / (u32::MAX as f32)) * 2.0 - 1.0;
        let noise_r = ((state_r as f32) / (u32::MAX as f32)) * 2.0 - 1.0;

        lp_l += alpha * (noise_l - lp_l);
        lp_r += alpha * (noise_r - lp_r);

        ir[i] += lp_l * env;
        ir[frames + i] += lp_r * env;
    }

    // Soft peak normalization across both channels.
    let mut peak = 0.0f32;
    for sample in ir.iter() {
        let abs = sample.abs();
        if abs > peak {
            peak = abs;
        }
    }
    if peak > 1e-6 {
        let scale = 0.95 / peak;
        for sample in ir.iter_mut() {
            *sample *= scale;
        }
    }

    ir
}

/// Warm asymmetric analog-cassette waveshaper transfer curve.
///
/// Returns `samples` output values mapping the input range [-1, 1] to
/// [-1, 1]. The positive excursion saturates slightly harder than the negative
/// one, producing the even-order harmonics that read as "warmth".
///
/// * `samples` — number of curve points (input domain is sampled evenly).
/// * `drive`   — saturation amount, clamped to 0.1..50.
#[wasm_bindgen]
pub fn generate_tape_saturation_curve(samples: usize, drive: f32) -> Vec<f32> {
    if samples == 0 {
        return Vec::new();
    }

    let drive = drive.clamp(0.1, 50.0);
    let mut curve: Vec<f32> = Vec::with_capacity(samples);

    for i in 0..samples {
        let x = if samples == 1 {
            0.0
        } else {
            -1.0 + 2.0 * (i as f32) / ((samples - 1) as f32)
        };
        curve.push(tape_saturate(x, drive));
    }

    curve
}

/// Asymmetric tanh soft-clip normalized to pass through (-1, -1) and (1, 1).
fn tape_saturate(x: f32, drive: f32) -> f32 {
    let asymmetry = 0.18;
    let k = if x >= 0.0 {
        drive * (1.0 + asymmetry)
    } else {
        drive * (1.0 - asymmetry)
    };
    (k * x).tanh() / k.tanh()
}
