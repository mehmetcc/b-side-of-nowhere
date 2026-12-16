import initWasm, {
  ParticleSim,
  PhysicsWorld,
  generate_guitar_pluck,
  generate_reverb_ir,
  generate_tape_saturation_curve,
} from '../wasm/bson_sim';

export type { ParticleSim, PhysicsWorld } from '../wasm/bson_sim';

/**
 * Guard for non-browser runtimes (Node/Vitest). Without a DOM or a
 * WebAssembly implementation we can never initialize the module, so every
 * entry point below must short-circuit to `false`/`null` without throwing.
 */
const isBrowser = typeof window !== 'undefined' && typeof WebAssembly !== 'undefined';

let wasmReady = false;
let initPromise: Promise<boolean> | null = null;

/**
 * Initializes the wasm module exactly once and caches the resulting promise.
 * Subsequent calls return the same promise. In non-browser runtimes (or when
 * initialization fails) this resolves to `false` instead of throwing.
 */
export function initWasmSim(): Promise<boolean> {
  if (initPromise === null) {
    initPromise = (async (): Promise<boolean> => {
      if (!isBrowser) {
        return false;
      }
      try {
        await initWasm();
        wasmReady = true;
        return true;
      } catch {
        wasmReady = false;
        return false;
      }
    })();
  }
  return initPromise;
}

/**
 * True once `initWasmSim()` has resolved successfully.
 */
export function isWasmReady(): boolean {
  return wasmReady;
}

/**
 * Creates a wasm-backed ambient particle field. Returns `null` when the wasm
 * module has not finished (or failed) initializing. `mode` selects the
 * ambience: `0` leaves, `1` club haze, `2` coastal rain, `3` darkroom dust,
 * `4` storm finale (anything else clamps to `4`).
 */
export function createWasmParticleSim(mode: number): ParticleSim | null {
  if (!wasmReady) {
    return null;
  }
  try {
    const sim = new ParticleSim();
    sim.set_mode(mode);
    return sim;
  } catch {
    return null;
  }
}

/**
 * Creates a wasm-backed physics world for character collision sliding and
 * spring-arm camera occlusion. Returns `null` when wasm is not ready.
 */
export function createWasmPhysicsWorld(): PhysicsWorld | null {
  if (!wasmReady) {
    return null;
  }
  try {
    return new PhysicsWorld();
  } catch {
    return null;
  }
}

/**
 * Synthesizes a Karplus-Strong guitar pluck via wasm. Returns `null` when
 * wasm is not ready or synthesis fails.
 */
export function synthWasmGuitarPluck(
  freqHz: number,
  sampleRate: number,
  durationSec: number,
  brightness: number,
  decay: number,
): Float32Array | null {
  if (!wasmReady) {
    return null;
  }
  try {
    return generate_guitar_pluck(freqHz, sampleRate, durationSec, brightness, decay);
  } catch {
    return null;
  }
}

/**
 * Synthesizes a stereo reverb impulse response via wasm. Returns a planar
 * two-channel buffer (left half then right half) suitable for a
 * `ConvolverNode`, or `null` when wasm is not ready.
 */
export function synthWasmReverbIR(
  sampleRate: number,
  durationSec: number,
  decay: number,
  stereoSeed: number,
): Float32Array | null {
  if (!wasmReady) {
    return null;
  }
  try {
    return generate_reverb_ir(sampleRate, durationSec, decay, stereoSeed);
  } catch {
    return null;
  }
}

/**
 * Builds an asymmetric analog-cassette waveshaper transfer curve via wasm.
 * Returns `samples` values mapping [-1, 1] to [-1, 1], or `null` when wasm
 * is not ready.
 */
export function synthWasmTapeCurve(samples: number, drive: number): Float32Array | null {
  if (!wasmReady) {
    return null;
  }
  try {
    return generate_tape_saturation_curve(samples, drive);
  } catch {
    return null;
  }
}
