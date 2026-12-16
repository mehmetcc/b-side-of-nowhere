/* @ts-self-types="./bson_sim.d.ts" */

/**
 * Ambient particle system. Positions/velocities are world-space and follow the
 * anchor passed to `step`, so the whole effect glides along with the player.
 */
export class ParticleSim {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ParticleSimFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_particlesim_free(ptr, 0);
    }
    /**
     * Copies the interleaved x/y/z positions into the caller's buffer,
     * copying up to `out.len()` floats.
     * @param {Float32Array} out
     */
    copy_positions(out) {
        var ptr0 = passArrayF32ToWasm0(out, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.particlesim_copy_positions(this.__wbg_ptr, ptr0, len0, out);
    }
    /**
     * Number of active particles.
     * @returns {number}
     */
    count() {
        const ret = wasm.particlesim_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.particlesim_new();
        this.__wbg_ptr = ret;
        ParticleSimFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Total number of floats in the positions buffer (`count * 3`).
     * @returns {number}
     */
    positions_len() {
        const ret = wasm.particlesim_positions_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Selects the ambience and re-spawns the whole field.
     * `0` leaves, `1` club haze, `2` coastal rain, `3` darkroom dust,
     * `4` storm finale. Anything else clamps to `4`.
     * @param {number} mode
     */
    set_mode(mode) {
        wasm.particlesim_set_mode(this.__wbg_ptr, mode);
    }
    /**
     * Sets the rewind spin factor, clamped to `-4.0..=4.0`.
     * @param {number} spin
     */
    set_rewind_spin(spin) {
        wasm.particlesim_set_rewind_spin(this.__wbg_ptr, spin);
    }
    /**
     * Advances the simulation. `dt` is seconds since the last frame (clamped),
     * `elapsed` is total scene time in seconds, and the anchor is the point the
     * field orbits (usually the player/camera).
     * @param {number} dt
     * @param {number} elapsed
     * @param {number} anchor_x
     * @param {number} anchor_y
     * @param {number} anchor_z
     */
    step(dt, elapsed, anchor_x, anchor_y, anchor_z) {
        wasm.particlesim_step(this.__wbg_ptr, dt, elapsed, anchor_x, anchor_y, anchor_z);
    }
}
if (Symbol.dispose) ParticleSim.prototype[Symbol.dispose] = ParticleSim.prototype.free;

/**
 * 3D character collision sliding + spring-arm camera occlusion.
 */
export class PhysicsWorld {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PhysicsWorldFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_physicsworld_free(ptr, 0);
    }
    /**
     * @param {number} min_x
     * @param {number} max_x
     * @param {number} min_z
     * @param {number} max_z
     */
    add_collider(min_x, max_x, min_z, max_z) {
        wasm.physicsworld_add_collider(this.__wbg_ptr, min_x, max_x, min_z, max_z);
    }
    clear_colliders() {
        wasm.physicsworld_clear_colliders(this.__wbg_ptr);
    }
    constructor() {
        const ret = wasm.physicsworld_new();
        this.__wbg_ptr = ret;
        PhysicsWorldFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Casts a segment from the look origin (player head) to the desired camera
     * position and returns the closest occlusion fraction, clamped to
     * `[0.22, 1.0]`. Returns `1.0` when the camera is unobstructed.
     * @param {number} ox
     * @param {number} oy
     * @param {number} oz
     * @param {number} tx
     * @param {number} ty
     * @param {number} tz
     * @param {number} margin
     * @returns {number}
     */
    raycast_camera(ox, oy, oz, tx, ty, tz, margin) {
        const ret = wasm.physicsworld_raycast_camera(this.__wbg_ptr, ox, oy, oz, tx, ty, tz, margin);
        return ret;
    }
    /**
     * Resolves a circle (the character's XZ footprint) against every collider
     * AABB and the world bounds, returning `[x, z]`.
     * @param {number} x
     * @param {number} z
     * @param {number} radius
     * @returns {Float32Array}
     */
    resolve_circle_movement(x, z, radius) {
        const ret = wasm.physicsworld_resolve_circle_movement(this.__wbg_ptr, x, z, radius);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} min_x
     * @param {number} max_x
     * @param {number} min_z
     * @param {number} max_z
     */
    set_bounds(min_x, max_x, min_z, max_z) {
        wasm.physicsworld_set_bounds(this.__wbg_ptr, min_x, max_x, min_z, max_z);
    }
}
if (Symbol.dispose) PhysicsWorld.prototype[Symbol.dispose] = PhysicsWorld.prototype.free;

/**
 * Karplus-Strong physical string synthesis.
 *
 * * `freq_hz`     — fundamental frequency of the plucked string.
 * * `sample_rate` — output sample rate in Hz.
 * * `duration_sec`— length of the rendered buffer in seconds.
 * * `brightness`  — 0..1 tone control; higher = brighter (less averaging).
 * * `decay`       — per-sample attenuation, clamped to 0.985..0.9985.
 * @param {number} freq_hz
 * @param {number} sample_rate
 * @param {number} duration_sec
 * @param {number} brightness
 * @param {number} decay
 * @returns {Float32Array}
 */
export function generate_guitar_pluck(freq_hz, sample_rate, duration_sec, brightness, decay) {
    const ret = wasm.generate_guitar_pluck(freq_hz, sample_rate, duration_sec, brightness, decay);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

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
 * @param {number} sample_rate
 * @param {number} duration_sec
 * @param {number} decay
 * @param {number} stereo_seed
 * @returns {Float32Array}
 */
export function generate_reverb_ir(sample_rate, duration_sec, decay, stereo_seed) {
    const ret = wasm.generate_reverb_ir(sample_rate, duration_sec, decay, stereo_seed);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}

/**
 * Warm asymmetric analog-cassette waveshaper transfer curve.
 *
 * Returns `samples` output values mapping the input range [-1, 1] to
 * [-1, 1]. The positive excursion saturates slightly harder than the negative
 * one, producing the even-order harmonics that read as "warmth".
 *
 * * `samples` — number of curve points (input domain is sampled evenly).
 * * `drive`   — saturation amount, clamped to 0.1..50.
 * @param {number} samples
 * @param {number} drive
 * @returns {Float32Array}
 */
export function generate_tape_saturation_curve(samples, drive) {
    const ret = wasm.generate_tape_saturation_curve(samples, drive);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_680b191e71920dc1: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./bson_sim_bg.js": import0,
    };
}

const ParticleSimFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_particlesim_free(ptr, 1));
const PhysicsWorldFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_physicsworld_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('bson_sim_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
