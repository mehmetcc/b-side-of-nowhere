import type { SfxId } from '../types';

export type SurfaceKind = 'wood' | 'asphalt' | 'grass' | 'pier' | 'concrete';

/**
 * Creates a mono AudioBuffer filled with shaped white/warm noise
 * for rain, wind, vinyl crackle, static, and percussive transients.
 */
export function createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const safeSeconds = Math.max(0.05, seconds);
  const length = Math.max(1, Math.floor(ctx.sampleRate * safeSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Gentle pink-leaning tilt mixed with white for organic analog texture
    b0 = 0.85 * b0 + white * 0.15;
    b1 = 0.45 * b1 + white * 0.55;
    data[i] = Math.max(-1, Math.min(1, white * 0.62 + b1 * 0.25 + b0 * 0.18));
  }

  return buffer;
}

/**
 * Creates a sparse crackle buffer for subtle vinyl & cassette tape warmth.
 */
export function createVinylCrackleBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
  const safeSeconds = Math.max(0.5, seconds);
  const length = Math.max(1, Math.floor(ctx.sampleRate * safeSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let decay = 0;
  for (let i = 0; i < length; i++) {
    if (Math.random() < 0.0014) {
      decay = (Math.random() * 0.7 + 0.3) * (Math.random() < 0.5 ? 1 : -1);
    } else {
      decay *= 0.91;
    }
    const dust = (Math.random() * 2 - 1) * 0.018;
    data[i] = Math.max(-1, Math.min(1, decay * 0.55 + dust));
  }

  return buffer;
}

function playNoiseBurst(
  ctx: AudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  opts: {
    startTime: number;
    duration: number;
    gain: number;
    filterType?: BiquadFilterType;
    frequency?: number;
    frequencyEnd?: number;
    q?: number;
    attack?: number;
    offset?: number;
  }
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const maxOffset = Math.max(0, noiseBuffer.duration - opts.duration - 0.01);
  const offset = opts.offset ?? (maxOffset > 0 ? Math.random() * maxOffset : 0);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.frequency ?? 1800, opts.startTime);
  if (opts.frequencyEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.frequencyEnd),
      opts.startTime + opts.duration
    );
  }
  filter.Q.setValueAtTime(opts.q ?? 1.2, opts.startTime);

  const env = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.005, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.startTime);
  env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(destination);

  src.start(opts.startTime, offset, opts.duration + 0.02);
  src.stop(opts.startTime + opts.duration + 0.03);
}

function playTone(
  ctx: AudioContext,
  destination: AudioNode,
  opts: {
    startTime: number;
    duration: number;
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    gain: number;
    attack?: number;
    detune?: number;
  }
): void {
  const osc = ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freqStart, opts.startTime);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.freqEnd),
      opts.startTime + opts.duration
    );
  }
  if (opts.detune !== undefined) {
    osc.detune.setValueAtTime(opts.detune, opts.startTime);
  }

  const env = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.005, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.startTime);
  env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(env);
  env.connect(destination);

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

/**
 * Synthesizes crisp, atmospheric WebAudio sound effects for every SfxId.
 */
export function playSynthesizedSfx(
  ctx: AudioContext,
  destination: AudioNode,
  sfxId: SfxId,
  sharedNoiseBuffer?: AudioBuffer
): void {
  const now = ctx.currentTime;
  const noise = sharedNoiseBuffer ?? createNoiseBuffer(ctx, 1.5);

  switch (sfxId) {
    case 'chalk_hover': {
      // Soft chalk-on-sketchbook whisper
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.045,
        gain: 0.075,
        filterType: 'bandpass',
        frequency: 3100,
        frequencyEnd: 2400,
        q: 2.2,
        attack: 0.008,
      });
      return;
    }

    case 'ink_click': {
      // Tactile nib-and-paper confirmation click
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.055,
        type: 'triangle',
        freqStart: 980,
        freqEnd: 260,
        gain: 0.18,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.022,
        gain: 0.09,
        filterType: 'highpass',
        frequency: 2600,
        q: 1.4,
        attack: 0.001,
      });
      return;
    }

    case 'page_turn': {
      // Sweeping sketchbook paper brush
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.24,
        gain: 0.16,
        filterType: 'bandpass',
        frequency: 850,
        frequencyEnd: 2500,
        q: 1.1,
        attack: 0.045,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.06,
        duration: 0.16,
        gain: 0.09,
        filterType: 'highpass',
        frequency: 3200,
        q: 0.9,
        attack: 0.03,
      });
      return;
    }

    case 'consequence_chime': {
      // Warm resonant indie chord swell (Dmaj9: D4, A4, E5, F#5)
      const chordFilter = ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.setValueAtTime(1400, now);
      chordFilter.frequency.exponentialRampToValueAtTime(3400, now + 0.35);
      chordFilter.frequency.exponentialRampToValueAtTime(1100, now + 2.1);
      chordFilter.Q.setValueAtTime(0.8, now);
      chordFilter.connect(destination);

      const notes = [293.66, 440.0, 659.25, 739.99];
      notes.forEach((freq, idx) => {
        const stagger = idx * 0.045;
        playTone(ctx, chordFilter, {
          startTime: now + stagger,
          duration: 1.85,
          type: 'triangle',
          freqStart: freq,
          gain: 0.11 - idx * 0.012,
          attack: 0.09,
          detune: idx % 2 === 0 ? -5 : 5,
        });
        playTone(ctx, chordFilter, {
          startTime: now + stagger,
          duration: 2.0,
          type: 'sine',
          freqStart: freq * 0.5,
          gain: 0.06,
          attack: 0.12,
          detune: 3,
        });
      });
      return;
    }

    case 'walkman_click': {
      // Mechanical cassette deck latch: plastic snap + spring clack
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.025,
        gain: 0.24,
        filterType: 'bandpass',
        frequency: 1950,
        q: 2.8,
        attack: 0.001,
      });
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.04,
        type: 'square',
        freqStart: 220,
        freqEnd: 95,
        gain: 0.11,
        attack: 0.001,
      });
      // Secondary latch settle 32ms later
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.032,
        duration: 0.028,
        gain: 0.18,
        filterType: 'bandpass',
        frequency: 2700,
        q: 3.1,
        attack: 0.001,
      });
      return;
    }

    case 'rewind_start': {
      // Cassette latch + upward tape transport spin-up
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.03,
        gain: 0.2,
        filterType: 'bandpass',
        frequency: 1700,
        q: 2.5,
        attack: 0.001,
      });
      playTone(ctx, destination, {
        startTime: now + 0.015,
        duration: 0.32,
        type: 'sawtooth',
        freqStart: 140,
        freqEnd: 780,
        gain: 0.09,
        attack: 0.03,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.02,
        duration: 0.3,
        gain: 0.14,
        filterType: 'bandpass',
        frequency: 600,
        frequencyEnd: 2900,
        q: 2.2,
        attack: 0.04,
      });
      return;
    }

    case 'rewind_stop': {
      // Tape transport brake deceleration + firm stop clunk
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.2,
        type: 'triangle',
        freqStart: 620,
        freqEnd: 110,
        gain: 0.14,
        attack: 0.005,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.12,
        duration: 0.04,
        gain: 0.24,
        filterType: 'bandpass',
        frequency: 1350,
        q: 2.0,
        attack: 0.002,
      });
      playTone(ctx, destination, {
        startTime: now + 0.12,
        duration: 0.065,
        type: 'sine',
        freqStart: 145,
        freqEnd: 58,
        gain: 0.22,
        attack: 0.001,
      });
      return;
    }

    case 'glass_shatter': {
      // Staggered crystalline bottle/pane shards
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.18,
        gain: 0.28,
        filterType: 'highpass',
        frequency: 2600,
        q: 0.8,
        attack: 0.002,
      });
      const shardFreqs = [2850, 3920, 4780, 3340, 5600, 4210];
      shardFreqs.forEach((freq, i) => {
        const t = now + i * 0.032 + Math.random() * 0.015;
        playTone(ctx, destination, {
          startTime: t,
          duration: 0.14 + Math.random() * 0.08,
          type: 'sine',
          freqStart: freq,
          freqEnd: freq * 0.92,
          gain: 0.075,
          attack: 0.002,
        });
        playNoiseBurst(ctx, destination, noise, {
          startTime: t,
          duration: 0.065,
          gain: 0.11,
          filterType: 'bandpass',
          frequency: freq,
          q: 4.5,
          attack: 0.001,
        });
      });
      return;
    }

    case 'amp_spark': {
      // Tube amp 60Hz pop + electric arc snap
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.22,
        type: 'sawtooth',
        freqStart: 120,
        freqEnd: 58,
        gain: 0.14,
        attack: 0.002,
      });
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.038;
        playNoiseBurst(ctx, destination, noise, {
          startTime: t,
          duration: 0.035,
          gain: 0.22 - i * 0.03,
          filterType: 'bandpass',
          frequency: 3400 - i * 450,
          q: 3.8,
          attack: 0.001,
        });
      }
      return;
    }

    case 'footstep': {
      // Muted boot step on damp boardwalk/gravel
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.085,
        type: 'sine',
        freqStart: 118,
        freqEnd: 46,
        gain: 0.24,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.07,
        gain: 0.13,
        filterType: 'bandpass',
        frequency: 1100,
        frequencyEnd: 650,
        q: 1.0,
        attack: 0.004,
      });
      return;
    }

    case 'lightning_crack': {
      // Sharp atmospheric snap + deep rolling coastal thunder
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.14,
        gain: 0.34,
        filterType: 'highpass',
        frequency: 1800,
        q: 0.7,
        attack: 0.001,
      });
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.04,
        duration: 1.45,
        gain: 0.36,
        filterType: 'lowpass',
        frequency: 460,
        frequencyEnd: 85,
        q: 1.1,
        attack: 0.03,
      });
      playTone(ctx, destination, {
        startTime: now + 0.05,
        duration: 1.1,
        type: 'triangle',
        freqStart: 78,
        freqEnd: 34,
        gain: 0.18,
        attack: 0.04,
      });
      return;
    }

    case 'tape_splice': {
      // Razor-blade snip + adhesive splicing tape press
      playNoiseBurst(ctx, destination, noise, {
        startTime: now,
        duration: 0.022,
        gain: 0.22,
        filterType: 'highpass',
        frequency: 4200,
        q: 1.6,
        attack: 0.001,
      });
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.03,
        type: 'triangle',
        freqStart: 2200,
        freqEnd: 900,
        gain: 0.09,
        attack: 0.001,
      });
      // Tape press adhesion flutter
      playNoiseBurst(ctx, destination, noise, {
        startTime: now + 0.085,
        duration: 0.11,
        gain: 0.12,
        filterType: 'bandpass',
        frequency: 1450,
        frequencyEnd: 2100,
        q: 2.0,
        attack: 0.015,
      });
      return;
    }
  }
}

/**
 * Synthesizes a single, genuinely surface-distinct footstep.
 *
 * Each surface gets its own layered body (tonal thud), contact transient
 * (filtered noise), and texture, so walking across a room, a street, a lawn,
 * a wet pier, or a studio floor reads as a different physical material.
 */
export function playSurfaceFootstep(
  ctx: AudioContext,
  destination: AudioNode,
  surface: SurfaceKind,
  noiseBuffer: AudioBuffer
): void {
  const now = ctx.currentTime;

  switch (surface) {
    case 'wood': {
      // Hollow, warm wooden board thud — resonant low body + soft mid knock
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.1,
        type: 'sine',
        freqStart: 150,
        freqEnd: 68,
        gain: 0.26,
        attack: 0.003,
      });
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.05,
        type: 'triangle',
        freqStart: 430,
        freqEnd: 250,
        gain: 0.07,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.05,
        gain: 0.1,
        filterType: 'bandpass',
        frequency: 920,
        frequencyEnd: 520,
        q: 1.2,
        attack: 0.002,
      });
      return;
    }

    case 'asphalt': {
      // Gritty asphalt scuff — low thump + drawn-out high-frequency grit
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.08,
        type: 'sine',
        freqStart: 95,
        freqEnd: 48,
        gain: 0.2,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.13,
        gain: 0.16,
        filterType: 'bandpass',
        frequency: 3200,
        frequencyEnd: 1700,
        q: 1.0,
        attack: 0.006,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.05,
        gain: 0.05,
        filterType: 'highpass',
        frequency: 5200,
        q: 0.8,
        attack: 0.002,
      });
      return;
    }

    case 'grass': {
      // Soft, dry autumn-leaf rustle — faint thud, airy rising rustle
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.06,
        type: 'sine',
        freqStart: 130,
        freqEnd: 78,
        gain: 0.06,
        attack: 0.004,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.2,
        gain: 0.14,
        filterType: 'bandpass',
        frequency: 2300,
        frequencyEnd: 3600,
        q: 0.8,
        attack: 0.05,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.12,
        gain: 0.06,
        filterType: 'bandpass',
        frequency: 680,
        q: 0.9,
        attack: 0.04,
      });
      return;
    }

    case 'pier': {
      // Damp, wet pier-plank splash-tap — wet slap + woody thud + bright drip
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.09,
        type: 'sine',
        freqStart: 118,
        freqEnd: 52,
        gain: 0.24,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.06,
        gain: 0.13,
        filterType: 'bandpass',
        frequency: 1650,
        frequencyEnd: 880,
        q: 1.4,
        attack: 0.002,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.022,
        gain: 0.06,
        filterType: 'highpass',
        frequency: 3100,
        q: 1.0,
        attack: 0.001,
      });
      return;
    }

    case 'concrete': {
      // Crisp studio concrete tap — bright, short transient with fast decay
      playTone(ctx, destination, {
        startTime: now,
        duration: 0.05,
        type: 'sine',
        freqStart: 185,
        freqEnd: 92,
        gain: 0.2,
        attack: 0.001,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.03,
        gain: 0.13,
        filterType: 'bandpass',
        frequency: 4600,
        q: 2.2,
        attack: 0.001,
      });
      playNoiseBurst(ctx, destination, noiseBuffer, {
        startTime: now,
        duration: 0.015,
        gain: 0.05,
        filterType: 'highpass',
        frequency: 6800,
        q: 1.0,
        attack: 0.001,
      });
      return;
    }
  }
}
