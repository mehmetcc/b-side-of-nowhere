/* tslint:disable */
/* eslint-disable */

/**
 * Ambient particle system. Positions/velocities are world-space and follow the
 * anchor passed to `step`, so the whole effect glides along with the player.
 */
export class ParticleSim {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Copies the interleaved x/y/z positions into the caller's buffer,
     * copying up to `out.len()` floats.
     */
    copy_positions(out: Float32Array): void;
    /**
     * Number of active particles.
     */
    count(): number;
    constructor();
    /**
     * Total number of floats in the positions buffer (`count * 3`).
     */
    positions_len(): number;
    /**
     * Selects the ambience and re-spawns the whole field.
     * `0` leaves, `1` club haze, `2` coastal rain, `3` darkroom dust,
     * `4` storm finale. Anything else clamps to `4`.
     */
    set_mode(mode: number): void;
    /**
     * Sets the rewind spin factor, clamped to `-4.0..=4.0`.
     */
    set_rewind_spin(spin: number): void;
    /**
     * Advances the simulation. `dt` is seconds since the last frame (clamped),
     * `elapsed` is total scene time in seconds, and the anchor is the point the
     * field orbits (usually the player/camera).
     */
    step(dt: number, elapsed: number, anchor_x: number, anchor_y: number, anchor_z: number): void;
}

/**
 * 3D character collision sliding + spring-arm camera occlusion.
 */
export class PhysicsWorld {
    free(): void;
    [Symbol.dispose](): void;
    add_collider(min_x: number, max_x: number, min_z: number, max_z: number): void;
    clear_colliders(): void;
    constructor();
    /**
     * Casts a segment from the look origin (player head) to the desired camera
     * position and returns the closest occlusion fraction, clamped to
     * `[0.22, 1.0]`. Returns `1.0` when the camera is unobstructed.
     */
    raycast_camera(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, margin: number): number;
    /**
     * Resolves a circle (the character's XZ footprint) against every collider
     * AABB and the world bounds, returning `[x, z]`.
     */
    resolve_circle_movement(x: number, z: number, radius: number): Float32Array;
    set_bounds(min_x: number, max_x: number, min_z: number, max_z: number): void;
}

/**
 * Karplus-Strong physical string synthesis.
 *
 * * `freq_hz`     — fundamental frequency of the plucked string.
 * * `sample_rate` — output sample rate in Hz.
 * * `duration_sec`— length of the rendered buffer in seconds.
 * * `brightness`  — 0..1 tone control; higher = brighter (less averaging).
 * * `decay`       — per-sample attenuation, clamped to 0.985..0.9985.
 */
export function generate_guitar_pluck(freq_hz: number, sample_rate: number, duration_sec: number, brightness: number, decay: number): Float32Array;

/**
 * Stereo impulse response for a WebAudio `ConvolverNode`.
 *
 * Returns a planar two-channel buffer of length `frames * 2`: the first half
 * is the Left channel and the second half is the Right channel.
 *
 * * `sample_rate` — output sample rate in Hz.
 * * `duration_sec`— IR length in seconds.
 * * `decay`       — RT60-style decay time in seconds (clamped 0.05..30).
 * * `stereo_seed` — seed for the decorrelated L/R noise tails.
 */
export function generate_reverb_ir(sample_rate: number, duration_sec: number, decay: number, stereo_seed: number): Float32Array;

/**
 * Warm asymmetric analog-cassette waveshaper transfer curve.
 *
 * Returns `samples` output values mapping the input range [-1, 1] to
 * [-1, 1]. The positive excursion saturates slightly harder than the negative
 * one, producing the even-order harmonics that read as "warmth".
 *
 * * `samples` — number of curve points (input domain is sampled evenly).
 * * `drive`   — saturation amount, clamped to 0.1..50.
 */
export function generate_tape_saturation_curve(samples: number, drive: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_particlesim_free: (a: number, b: number) => void;
    readonly __wbg_physicsworld_free: (a: number, b: number) => void;
    readonly generate_guitar_pluck: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly generate_reverb_ir: (a: number, b: number, c: number, d: number) => [number, number];
    readonly generate_tape_saturation_curve: (a: number, b: number) => [number, number];
    readonly particlesim_copy_positions: (a: number, b: number, c: number, d: any) => void;
    readonly particlesim_count: (a: number) => number;
    readonly particlesim_new: () => number;
    readonly particlesim_positions_len: (a: number) => number;
    readonly particlesim_set_mode: (a: number, b: number) => void;
    readonly particlesim_set_rewind_spin: (a: number, b: number) => void;
    readonly particlesim_step: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly physicsworld_add_collider: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly physicsworld_clear_colliders: (a: number) => void;
    readonly physicsworld_new: () => number;
    readonly physicsworld_raycast_camera: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly physicsworld_resolve_circle_movement: (a: number, b: number, c: number, d: number) => [number, number];
    readonly physicsworld_set_bounds: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
