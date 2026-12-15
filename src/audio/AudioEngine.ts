import type { AmbientId, SfxId, TrackId } from '../types';
import { createNoiseBuffer, createVinylCrackleBuffer, playSynthesizedSfx } from './sfx';
import { TRACK_ARRANGEMENTS, midiToFreq, type ToneProfile, type TrackArrangement } from './tracks';

type WindowWithWebkitAudio = typeof globalThis & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

interface VolumeState {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

interface ActiveTrackSlot {
  trackId: TrackId;
  arrangement: TrackArrangement;
  bus: GainNode;
  stepIndex: number;
  nextStepTime: number;
}

interface AmbientCleanup {
  stop: (fadeSeconds: number) => void;
}

const LOOKAHEAD_SECONDS = 0.12;
const SCHEDULER_INTERVAL_MS = 25;
const CROSSFADE_SECONDS = 0.6;
const AMBIENT_CROSSFADE_SECONDS = 0.85;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as WindowWithWebkitAudio;
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function createSoftClipCurve(drive = 2.6): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicSignalGain: GainNode | null = null;
  private musicSignalFilter: BiquadFilterNode | null = null;
  private warmLowpass: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private delaySendGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private crackleBuffer: AudioBuffer | null = null;
  private punkDriveCurve: Float32Array<ArrayBuffer> | null = null;

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private activeSlot: ActiveTrackSlot | null = null;
  private fadingSlots: ActiveTrackSlot[] = [];
  private currentTrack: TrackId | null = null;

  private currentAmbient: AmbientId = 'silence';
  private activeAmbient: AmbientCleanup | null = null;

  private rewindCleanup: (() => void) | null = null;
  private isRewinding = false;

  private staticClarity = 1;
  private staticBedCleanup: { setClarity: (c: number) => void; stop: () => void } | null = null;

  private beatEnergy = 0;
  private lastStepAt = 0;

  private volumes: VolumeState = {
    master: 0.85,
    music: 0.78,
    sfx: 0.85,
    muted: false,
  };

  /**
   * Lazily initializes and resumes the WebAudio context and core mixing buses.
   * Safe no-op in SSR / Node or environments lacking WebAudio.
   */
  public async unlock(): Promise<void> {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.setupAudioGraph(this.ctx);
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Autoplay policies may keep context suspended until next user gesture.
      }
    }

    // Start any pending music or ambient requested before unlock
    if (this.currentTrack && !this.activeSlot) {
      this.startTrackSlot(this.currentTrack, 0.35);
    }
    if (this.currentAmbient !== 'silence' && !this.activeAmbient) {
      this.startAmbientBed(this.currentAmbient);
    }
    this.applyStaticMix(this.staticClarity);
  }

  private setupAudioGraph(ctx: AudioContext): void {
    const now = ctx.currentTime;

    this.noiseBuffer = createNoiseBuffer(ctx, 2.5);
    this.crackleBuffer = createVinylCrackleBuffer(ctx, 3.5);
    this.punkDriveCurve = createSoftClipCurve(3.4);

    // Master bus
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.volumes.muted ? 0 : this.volumes.master, now);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Subtle warm tape low-pass on music bus
    const warmLowpass = ctx.createBiquadFilter();
    warmLowpass.type = 'lowpass';
    warmLowpass.frequency.setValueAtTime(14500, now);
    warmLowpass.Q.setValueAtTime(0.65, now);
    warmLowpass.connect(masterGain);
    this.warmLowpass = warmLowpass;

    // Radio tuning signal filter + gain (for Act 3/4 static mix)
    const musicSignalFilter = ctx.createBiquadFilter();
    musicSignalFilter.type = 'lowpass';
    musicSignalFilter.frequency.setValueAtTime(18000, now);
    musicSignalFilter.Q.setValueAtTime(0.8, now);
    musicSignalFilter.connect(warmLowpass);
    this.musicSignalFilter = musicSignalFilter;

    const musicSignalGain = ctx.createGain();
    musicSignalGain.gain.setValueAtTime(1, now);
    musicSignalGain.connect(musicSignalFilter);
    this.musicSignalGain = musicSignalGain;

    // Music bus
    const musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(this.volumes.music, now);
    musicGain.connect(musicSignalGain);
    this.musicGain = musicGain;

    // Warm stereo delay / reverb send routed into musicSignalGain
    const delaySendGain = ctx.createGain();
    delaySendGain.gain.setValueAtTime(0.45, now);
    this.delaySendGain = delaySendGain;

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.285, now);
    delayR.delayTime.setValueAtTime(0.415, now);

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.setValueAtTime(0.27, now);
    fbR.gain.setValueAtTime(0.25, now);

    const dampL = ctx.createBiquadFilter();
    const dampR = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampR.type = 'lowpass';
    dampL.frequency.setValueAtTime(2400, now);
    dampR.frequency.setValueAtTime(2100, now);

    delaySendGain.connect(delayL);
    delaySendGain.connect(delayR);

    delayL.connect(dampL);
    dampL.connect(fbL);
    fbL.connect(delayR);

    delayR.connect(dampR);
    dampR.connect(fbR);
    fbR.connect(delayL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      panL.pan.setValueAtTime(-0.55, now);
      panR.pan.setValueAtTime(0.55, now);
      dampL.connect(panL);
      dampR.connect(panR);
      panL.connect(musicGain);
      panR.connect(musicGain);
    } else {
      dampL.connect(musicGain);
      dampR.connect(musicGain);
    }

    // Ambient bus
    const ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(0.75, now);
    ambientGain.connect(masterGain);
    this.ambientGain = ambientGain;

    // SFX bus
    const sfxGain = ctx.createGain();
    sfxGain.gain.setValueAtTime(this.volumes.sfx, now);
    sfxGain.connect(masterGain);
    this.sfxGain = sfxGain;
  }

  public playTrack(trackId: TrackId): void {
    if (this.currentTrack === trackId && this.activeSlot) {
      return;
    }

    this.currentTrack = trackId;
    if (!this.ctx || !this.musicGain) {
      return;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    this.startTrackSlot(trackId, CROSSFADE_SECONDS);
  }

  public stopMusic(): void {
    this.currentTrack = null;
    if (!this.ctx) {
      this.activeSlot = null;
      return;
    }

    if (this.activeSlot) {
      this.fadeOutSlot(this.activeSlot, 0.45);
      this.activeSlot = null;
    }
  }

  public getCurrentTrack(): TrackId | null {
    return this.currentTrack;
  }

  private startTrackSlot(trackId: TrackId, fadeSeconds: number): void {
    const ctx = this.ctx;
    const musicGain = this.musicGain;
    if (!ctx || !musicGain) return;

    if (this.activeSlot) {
      this.fadeOutSlot(this.activeSlot, fadeSeconds);
      this.activeSlot = null;
    }

    const arrangement = TRACK_ARRANGEMENTS[trackId];
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(1, now + Math.max(0.05, fadeSeconds));
    bus.connect(musicGain);

    this.activeSlot = {
      trackId,
      arrangement,
      bus,
      stepIndex: 0,
      nextStepTime: now + 0.04,
    };

    if (this.warmLowpass) {
      this.warmLowpass.frequency.setTargetAtTime(
        Math.max(2400, arrangement.filterCutoffHz * 2.2),
        now,
        0.15
      );
    }

    this.ensureSchedulerRunning();
  }

  private fadeOutSlot(slot: ActiveTrackSlot, fadeSeconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    slot.bus.gain.cancelScheduledValues(now);
    slot.bus.gain.setValueAtTime(Math.max(0.0001, slot.bus.gain.value), now);
    slot.bus.gain.linearRampToValueAtTime(0.0001, now + fadeSeconds);
    this.fadingSlots.push(slot);

    setTimeout(() => {
      try {
        slot.bus.disconnect();
      } catch {
        // Already disconnected during dispose
      }
      this.fadingSlots = this.fadingSlots.filter((s) => s !== slot);
      if (!this.activeSlot && this.fadingSlots.length === 0) {
        this.stopSchedulerIfIdle();
      }
    }, Math.ceil((fadeSeconds + 0.15) * 1000));
  }

  private ensureSchedulerRunning(): void {
    if (this.schedulerTimer !== null) return;
    this.schedulerTimer = setInterval(() => {
      this.tickScheduler();
    }, SCHEDULER_INTERVAL_MS);
  }

  private stopSchedulerIfIdle(): void {
    if (!this.activeSlot && this.fadingSlots.length === 0 && this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private tickScheduler(): void {
    const ctx = this.ctx;
    const slot = this.activeSlot;
    if (!ctx || !slot) {
      this.stopSchedulerIfIdle();
      return;
    }

    if (ctx.state === 'suspended') return;

    const horizon = ctx.currentTime + LOOKAHEAD_SECONDS;
    const arr = slot.arrangement;
    const secondsPer16th = 60 / arr.bpm / 4;

    // Guard against long background tab pauses causing catch-up floods
    if (slot.nextStepTime < ctx.currentTime - 0.35) {
      slot.nextStepTime = ctx.currentTime + 0.02;
    }

    while (slot.nextStepTime < horizon) {
      const isOffbeat = slot.stepIndex % 2 === 1;
      const swingOffset = isOffbeat ? secondsPer16th * arr.swing : 0;
      this.scheduleStep(ctx, slot, slot.stepIndex, slot.nextStepTime + swingOffset, secondsPer16th);

      slot.stepIndex = (slot.stepIndex + 1) % (arr.chords.length * arr.stepsPerChord);
      slot.nextStepTime += secondsPer16th;
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    slot: ActiveTrackSlot,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const arr = slot.arrangement;
    const bus = slot.bus;

    let hitDrumOrDownbeat = false;
    let hitMelodicAccent = false;

    // 1. Chord / Pad trigger on chord boundaries
    if (arr.padLevel > 0 && step % arr.stepsPerChord === 0) {
      const chordIndex = Math.floor(step / arr.stepsPerChord) % arr.chords.length;
      const chordNotes = arr.chords[chordIndex];
      const chordDuration = stepDur * arr.stepsPerChord;
      this.triggerChord(ctx, bus, arr, chordNotes, time, chordDuration);
      hitDrumOrDownbeat = true;
    }

    // 2. Lead / Arpeggio note
    const leadNote = arr.leadMelody[step % arr.leadMelody.length];
    if (leadNote !== null && leadNote !== undefined && arr.leadLevel > 0) {
      this.triggerLeadNote(ctx, bus, arr, leadNote, time, stepDur);
      hitMelodicAccent = true;
    }

    // 3. Bass note
    const bassNote = arr.bassLine[step % arr.bassLine.length];
    if (bassNote !== null && bassNote !== undefined && arr.bassLevel > 0) {
      this.triggerBassNote(ctx, bus, arr, bassNote, time, stepDur);
      if (step % 4 === 0) {
        hitMelodicAccent = true;
      }
    }

    // 4. Drums
    if (arr.drumLevel > 0) {
      const kickVel = arr.kick[step % arr.kick.length] ?? 0;
      if (kickVel > 0) {
        this.triggerKick(ctx, bus, time, kickVel * arr.drumLevel);
        hitDrumOrDownbeat = true;
      }

      const snareVel = arr.snare[step % arr.snare.length] ?? 0;
      if (snareVel > 0) {
        this.triggerSnare(ctx, bus, time, snareVel * arr.drumLevel);
        hitDrumOrDownbeat = true;
      }

      const hatVel = arr.hihat[step % arr.hihat.length] ?? 0;
      if (hatVel > 0) {
        this.triggerHihat(ctx, bus, time, hatVel * arr.drumLevel);
      }
    }

    if (hitDrumOrDownbeat || hitMelodicAccent) {
      const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this.lastStepAt > 0) {
        const dt = Math.max(0, (perfNow - this.lastStepAt) / 1000);
        this.beatEnergy *= Math.exp(-dt * 6.5);
      }
      this.lastStepAt = perfNow;
      const boost = hitDrumOrDownbeat ? 0.55 : 0.28;
      this.beatEnergy = Math.min(1, this.beatEnergy + boost);
    }
  }

  private connectWithStereoAndDelay(
    ctx: AudioContext,
    source: AudioNode,
    bus: GainNode,
    panValue: number,
    delayAmount: number
  ): void {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panValue, ctx.currentTime);
      source.connect(panner);
      panner.connect(bus);
      if (this.delaySendGain && delayAmount > 0) {
        const send = ctx.createGain();
        send.gain.setValueAtTime(delayAmount, ctx.currentTime);
        panner.connect(send);
        send.connect(this.delaySendGain);
      }
    } else {
      source.connect(bus);
      if (this.delaySendGain && delayAmount > 0) {
        const send = ctx.createGain();
        send.gain.setValueAtTime(delayAmount, ctx.currentTime);
        source.connect(send);
        send.connect(this.delaySendGain);
      }
    }
  }

  private triggerChord(
    ctx: AudioContext,
    bus: GainNode,
    arr: TrackArrangement,
    midiNotes: number[],
    time: number,
    duration: number
  ): void {
    const profile: ToneProfile = arr.toneProfile;

    midiNotes.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const isStrummed = profile === 'acoustic_indie' || profile === 'piano_elegy';
      const noteTime = time + (isStrummed ? idx * 0.018 : 0);
      const noteDur =
        profile === 'garage_punk' ? Math.min(duration * 0.55, 0.36) : duration * 0.96;

      const env = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';

      const osc = ctx.createOscillator();

      switch (profile) {
        case 'acoustic_indie': {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, noteTime);
          filter.frequency.setValueAtTime(arr.filterCutoffHz * 0.85, noteTime);
          filter.frequency.exponentialRampToValueAtTime(950, noteTime + noteDur);
          const peak = (arr.padLevel / midiNotes.length) * 0.52;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.012);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
        case 'shoegaze': {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, noteTime);
          osc.detune.setValueAtTime(idx % 2 === 0 ? -9 : 9, noteTime);
          filter.frequency.setValueAtTime(arr.filterCutoffHz * 0.45, noteTime);
          filter.frequency.linearRampToValueAtTime(arr.filterCutoffHz * 0.8, noteTime + noteDur * 0.45);
          filter.frequency.exponentialRampToValueAtTime(800, noteTime + noteDur);
          const peak = (arr.padLevel / midiNotes.length) * 0.36;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.24);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
        case 'garage_punk': {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, noteTime);
          osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, noteTime);
          filter.frequency.setValueAtTime(arr.filterCutoffHz, noteTime);
          const peak = (arr.padLevel / midiNotes.length) * 0.44;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.006);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
        case 'piano_elegy': {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, noteTime);
          filter.frequency.setValueAtTime(2200, noteTime);
          filter.frequency.exponentialRampToValueAtTime(620, noteTime + noteDur);
          const peak = (arr.padLevel / midiNotes.length) * 0.5;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
        case 'dark_pulse': {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, noteTime);
          osc.detune.setValueAtTime(idx % 2 === 0 ? -6 : 6, noteTime);
          filter.frequency.setValueAtTime(1100, noteTime);
          filter.frequency.linearRampToValueAtTime(2100, noteTime + noteDur * 0.5);
          filter.frequency.exponentialRampToValueAtTime(750, noteTime + noteDur);
          const peak = (arr.padLevel / midiNotes.length) * 0.34;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.14);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
        case 'post_rock': {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, noteTime);
          osc.detune.setValueAtTime(idx % 2 === 0 ? -7 : 7, noteTime);
          filter.frequency.setValueAtTime(1400, noteTime);
          filter.frequency.linearRampToValueAtTime(arr.filterCutoffHz * 0.85, noteTime + noteDur * 0.6);
          filter.frequency.exponentialRampToValueAtTime(950, noteTime + noteDur);
          const peak = (arr.padLevel / midiNotes.length) * 0.45;
          env.gain.setValueAtTime(0.0001, noteTime);
          env.gain.linearRampToValueAtTime(peak, noteTime + 0.28);
          env.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);
          break;
        }
      }

      osc.connect(filter);

      if (profile === 'garage_punk' && this.punkDriveCurve) {
        const shaper = ctx.createWaveShaper();
        shaper.curve = this.punkDriveCurve;
        filter.connect(shaper);
        shaper.connect(env);
      } else {
        filter.connect(env);
      }

      const panSpread = ((idx / Math.max(1, midiNotes.length - 1)) - 0.5) * 0.55;
      this.connectWithStereoAndDelay(ctx, env, bus, panSpread, arr.delaySend * 0.35);

      osc.start(noteTime);
      osc.stop(noteTime + noteDur + 0.04);
    });
  }

  private triggerLeadNote(
    ctx: AudioContext,
    bus: GainNode,
    arr: TrackArrangement,
    midi: number,
    time: number,
    stepDur: number
  ): void {
    const freq = midiToFreq(midi);
    const profile = arr.toneProfile;
    const noteDur =
      profile === 'shoegaze' || profile === 'post_rock'
        ? stepDur * 2.6
        : profile === 'piano_elegy'
          ? stepDur * 3.4
          : stepDur * 1.65;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    filter.type = 'lowpass';
    osc.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);

    let peak = arr.leadLevel * 0.26;
    let attack = 0.01;

    switch (profile) {
      case 'acoustic_indie':
        osc.type = 'triangle';
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2, time);
        filter.frequency.setValueAtTime(3600, time);
        filter.frequency.exponentialRampToValueAtTime(1100, time + noteDur);
        attack = 0.008;
        break;
      case 'shoegaze':
        osc.type = 'sawtooth';
        osc2.type = 'triangle';
        osc.detune.setValueAtTime(-8, time);
        osc2.detune.setValueAtTime(8, time);
        filter.frequency.setValueAtTime(2400, time);
        filter.frequency.exponentialRampToValueAtTime(900, time + noteDur);
        attack = 0.035;
        peak *= 0.85;
        break;
      case 'garage_punk':
        osc.type = 'sawtooth';
        osc2.type = 'square';
        osc2.detune.setValueAtTime(5, time);
        filter.frequency.setValueAtTime(4200, time);
        filter.frequency.exponentialRampToValueAtTime(1600, time + noteDur);
        attack = 0.004;
        peak *= 0.78;
        break;
      case 'piano_elegy':
        osc.type = 'triangle';
        osc2.type = 'sine';
        osc2.detune.setValueAtTime(2, time);
        filter.frequency.setValueAtTime(2100, time);
        filter.frequency.exponentialRampToValueAtTime(550, time + noteDur);
        attack = 0.012;
        peak *= 0.92;
        break;
      case 'dark_pulse':
        osc.type = 'square';
        osc2.type = 'sawtooth';
        osc2.detune.setValueAtTime(-6, time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2600, time);
        filter.frequency.exponentialRampToValueAtTime(620, time + noteDur);
        filter.Q.setValueAtTime(2.4, time);
        attack = 0.006;
        peak *= 0.74;
        break;
      case 'post_rock':
        osc.type = 'triangle';
        osc2.type = 'sawtooth';
        osc.detune.setValueAtTime(-5, time);
        osc2.detune.setValueAtTime(5, time);
        filter.frequency.setValueAtTime(3800, time);
        filter.frequency.exponentialRampToValueAtTime(1350, time + noteDur);
        attack = 0.012;
        peak *= 0.88;
        break;
    }

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.38, time);

    osc.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);

    if (profile === 'garage_punk' && this.punkDriveCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.punkDriveCurve;
      filter.connect(shaper);
      shaper.connect(env);
    } else {
      filter.connect(env);
    }

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, time + noteDur);

    const pan = profile === 'post_rock' ? Math.sin(time * 1.4) * 0.35 : 0.16;
    this.connectWithStereoAndDelay(ctx, env, bus, pan, arr.delaySend * 0.65);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + noteDur + 0.04);
    osc2.stop(time + noteDur + 0.04);
  }

  private triggerBassNote(
    ctx: AudioContext,
    bus: GainNode,
    arr: TrackArrangement,
    midi: number,
    time: number,
    stepDur: number
  ): void {
    const freq = midiToFreq(midi);
    const noteDur =
      arr.toneProfile === 'piano_elegy' || arr.toneProfile === 'acoustic_indie'
        ? stepDur * 3.5
        : stepDur * 1.85;

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, time);

    const grit = ctx.createOscillator();
    grit.type = arr.toneProfile === 'garage_punk' ? 'sawtooth' : 'sine';
    grit.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      arr.toneProfile === 'garage_punk' ? 920 : 480,
      time
    );
    filter.frequency.exponentialRampToValueAtTime(190, time + noteDur);

    const env = ctx.createGain();
    const peak = arr.bassLevel * 0.38;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + noteDur);

    const gritGain = ctx.createGain();
    gritGain.gain.setValueAtTime(0.42, time);

    sub.connect(filter);
    grit.connect(gritGain);
    gritGain.connect(filter);
    filter.connect(env);
    env.connect(bus);

    sub.start(time);
    grit.start(time);
    sub.stop(time + noteDur + 0.03);
    grit.stop(time + noteDur + 0.03);
  }

  private triggerKick(ctx: AudioContext, bus: GainNode, time: number, level: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level * 0.65, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(env);
    env.connect(bus);

    osc.start(time);
    osc.stop(time + 0.24);
  }

  private triggerSnare(ctx: AudioContext, bus: GainNode, time: number, level: number): void {
    // Drum body tone
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, time);
    body.frequency.exponentialRampToValueAtTime(98, time + 0.08);

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, time);
    bodyEnv.gain.linearRampToValueAtTime(level * 0.26, time + 0.003);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

    body.connect(bodyEnv);
    bodyEnv.connect(bus);
    body.start(time);
    body.stop(time + 0.13);

    // Snare wires noise
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1150, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(level * 0.34, time + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

      noise.connect(filter);
      filter.connect(env);
      env.connect(bus);
      noise.start(time, Math.random() * 0.5, 0.18);
      noise.stop(time + 0.19);
    }
  }

  private triggerHihat(ctx: AudioContext, bus: GainNode, time: number, level: number): void {
    if (!this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(level * 0.16, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    noise.connect(filter);
    filter.connect(env);
    env.connect(bus);
    noise.start(time, Math.random() * 0.8, 0.07);
    noise.stop(time + 0.08);
  }

  public playAmbient(ambientId: AmbientId): void {
    if (this.currentAmbient === ambientId && (ambientId === 'silence' || this.activeAmbient)) {
      return;
    }

    this.currentAmbient = ambientId;

    if (!this.ctx || !this.ambientGain) {
      return;
    }

    if (this.activeAmbient) {
      this.activeAmbient.stop(AMBIENT_CROSSFADE_SECONDS);
      this.activeAmbient = null;
    }

    if (ambientId !== 'silence') {
      this.startAmbientBed(ambientId);
    }
  }

  private startAmbientBed(ambientId: Exclude<AmbientId, 'silence'>): void {
    const ctx = this.ctx;
    const ambientGain = this.ambientGain;
    const noiseBuffer = this.noiseBuffer;
    const crackleBuffer = this.crackleBuffer;
    if (!ctx || !ambientGain || !noiseBuffer) return;

    const now = ctx.currentTime;
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(1, now + AMBIENT_CROSSFADE_SECONDS);
    bedGain.connect(ambientGain);

    const stopCallbacks: Array<() => void> = [];

    const addNoiseLayer = (opts: {
      filterType: BiquadFilterType;
      freq: number;
      q?: number;
      gain: number;
      lfoRate?: number;
      lfoDepth?: number;
      useCrackle?: boolean;
    }): void => {
      const src = ctx.createBufferSource();
      src.buffer = opts.useCrackle && crackleBuffer ? crackleBuffer : noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      filter.frequency.setValueAtTime(opts.freq, now);
      if (opts.q !== undefined) {
        filter.Q.setValueAtTime(opts.q, now);
      }

      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(opts.gain, now);

      src.connect(filter);
      filter.connect(layerGain);
      layerGain.connect(bedGain);
      src.start(now);

      let lfo: OscillatorNode | null = null;
      if (opts.lfoRate && opts.lfoDepth) {
        lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(opts.lfoRate, now);
        const lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(opts.lfoDepth, now);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start(now);
      }

      stopCallbacks.push(() => {
        try {
          src.stop();
          lfo?.stop();
        } catch {
          // Already stopped
        }
      });
    };

    switch (ambientId) {
      case 'autumn_wind': {
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 420,
          q: 1.6,
          gain: 0.16,
          lfoRate: 0.14,
          lfoDepth: 190,
        });
        addNoiseLayer({
          filterType: 'highpass',
          freq: 2600,
          gain: 0.025,
          lfoRate: 0.22,
          lfoDepth: 650,
        });
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 2400,
          q: 0.7,
          gain: 0.045,
          useCrackle: true,
        });
        break;
      }

      case 'club_murmur': {
        addNoiseLayer({
          filterType: 'lowpass',
          freq: 380,
          q: 0.9,
          gain: 0.2,
          lfoRate: 0.32,
          lfoDepth: 85,
        });
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 920,
          q: 1.2,
          gain: 0.065,
          lfoRate: 0.48,
          lfoDepth: 160,
        });
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 2200,
          q: 0.7,
          gain: 0.04,
          useCrackle: true,
        });
        break;
      }

      case 'coastal_rain': {
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 1450,
          q: 0.65,
          gain: 0.16,
        });
        addNoiseLayer({
          filterType: 'lowpass',
          freq: 320,
          q: 0.8,
          gain: 0.18,
          lfoRate: 0.16,
          lfoDepth: 130,
        });
        addNoiseLayer({
          filterType: 'highpass',
          freq: 3400,
          gain: 0.035,
          useCrackle: true,
        });
        break;
      }

      case 'radio_static': {
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 1850,
          q: 1.1,
          gain: 0.14,
          lfoRate: 0.42,
          lfoDepth: 340,
        });
        addNoiseLayer({
          filterType: 'highpass',
          freq: 2800,
          gain: 0.08,
          useCrackle: true,
        });
        // Subtle 60Hz transformer hum
        const hum = ctx.createOscillator();
        hum.type = 'sine';
        hum.frequency.setValueAtTime(60, now);
        const humGain = ctx.createGain();
        humGain.gain.setValueAtTime(0.03, now);
        hum.connect(humGain);
        humGain.connect(bedGain);
        hum.start(now);
        stopCallbacks.push(() => {
          try {
            hum.stop();
          } catch {
            // Already stopped
          }
        });
        break;
      }

      case 'storm_rooftop': {
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 1700,
          q: 0.6,
          gain: 0.21,
        });
        addNoiseLayer({
          filterType: 'bandpass',
          freq: 360,
          q: 2.1,
          gain: 0.22,
          lfoRate: 0.19,
          lfoDepth: 170,
        });
        addNoiseLayer({
          filterType: 'lowpass',
          freq: 160,
          gain: 0.2,
          lfoRate: 0.09,
          lfoDepth: 55,
        });
        addNoiseLayer({
          filterType: 'highpass',
          freq: 3000,
          gain: 0.03,
          useCrackle: true,
        });
        break;
      }
    }

    this.activeAmbient = {
      stop: (fadeSeconds: number) => {
        const stopAt = ctx.currentTime;
        bedGain.gain.cancelScheduledValues(stopAt);
        bedGain.gain.setValueAtTime(Math.max(0.0001, bedGain.gain.value), stopAt);
        bedGain.gain.linearRampToValueAtTime(0.0001, stopAt + fadeSeconds);
        setTimeout(() => {
          stopCallbacks.forEach((fn) => fn());
          try {
            bedGain.disconnect();
          } catch {
            // Already disconnected
          }
        }, Math.ceil((fadeSeconds + 0.1) * 1000));
      },
    };
  }

  public playSfx(sfxId: SfxId): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    playSynthesizedSfx(this.ctx, this.sfxGain, sfxId, this.noiseBuffer ?? undefined);
  }

  public startRewindLoop(): void {
    if (this.isRewinding) return;
    this.isRewinding = true;

    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const loopGain = ctx.createGain();
    loopGain.gain.setValueAtTime(0.0001, now);
    loopGain.gain.linearRampToValueAtTime(0.24, now + 0.12);
    loopGain.connect(sfxGain);

    // Tape motor whir
    const motorOsc = ctx.createOscillator();
    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(165, now);

    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'bandpass';
    motorFilter.frequency.setValueAtTime(420, now);
    motorFilter.Q.setValueAtTime(2.6, now);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.28, now);

    motorOsc.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(loopGain);

    // Reverse tape warble sweep
    const warbleOsc = ctx.createOscillator();
    warbleOsc.type = 'triangle';
    warbleOsc.frequency.setValueAtTime(520, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(11.5, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(165, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(warbleOsc.frequency);
    lfoDepth.connect(motorFilter.frequency);

    const warbleGain = ctx.createGain();
    warbleGain.gain.setValueAtTime(0.22, now);
    warbleOsc.connect(warbleGain);
    warbleGain.connect(loopGain);

    // Tape hiss flutter
    let hissSrc: AudioBufferSourceNode | null = null;
    if (this.noiseBuffer) {
      hissSrc = ctx.createBufferSource();
      hissSrc.buffer = this.noiseBuffer;
      hissSrc.loop = true;

      const hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.setValueAtTime(2100, now);
      hissFilter.Q.setValueAtTime(1.5, now);

      const hissGain = ctx.createGain();
      hissGain.gain.setValueAtTime(0.32, now);

      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(loopGain);
      hissSrc.start(now);
    }

    motorOsc.start(now);
    warbleOsc.start(now);
    lfo.start(now);

    this.rewindCleanup = () => {
      const stopAt = ctx.currentTime;
      loopGain.gain.cancelScheduledValues(stopAt);
      loopGain.gain.setValueAtTime(Math.max(0.0001, loopGain.gain.value), stopAt);
      loopGain.gain.linearRampToValueAtTime(0.0001, stopAt + 0.14);
      setTimeout(() => {
        try {
          motorOsc.stop();
          warbleOsc.stop();
          lfo.stop();
          hissSrc?.stop();
          loopGain.disconnect();
        } catch {
          // Already stopped
        }
      }, 170);
    };
  }

  public stopRewindLoop(): void {
    this.isRewinding = false;
    if (this.rewindCleanup) {
      this.rewindCleanup();
      this.rewindCleanup = null;
    }
  }

  /**
   * Controls radio frequency tuning clarity (Act 3/4 minigame):
   * 0 = heavy radio static & narrow muffled signal,
   * 1 = crystal-clear acoustic signal with zero tuning static.
   */
  public setStaticMix(clarity01: number): void {
    this.staticClarity = clamp01(clarity01);
    this.applyStaticMix(this.staticClarity);
  }

  private applyStaticMix(clarity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    if (this.musicSignalGain && this.musicSignalFilter) {
      const signalGain = 0.24 + clarity * 0.76;
      const cutoff = 1100 + Math.pow(clarity, 2) * 16900;
      this.musicSignalGain.gain.setTargetAtTime(signalGain, now, 0.04);
      this.musicSignalFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
    }

    if (clarity < 0.995) {
      if (!this.staticBedCleanup) {
        this.staticBedCleanup = this.createStaticTuningBed(ctx);
      }
      this.staticBedCleanup.setClarity(clarity);
    } else if (this.staticBedCleanup) {
      this.staticBedCleanup.stop();
      this.staticBedCleanup = null;
    }
  }

  private createStaticTuningBed(
    ctx: AudioContext
  ): { setClarity: (c: number) => void; stop: () => void } {
    const target = this.ambientGain ?? this.masterGain;
    if (!target || !this.noiseBuffer) {
      return { setClarity: () => {}, stop: () => {} };
    }

    const now = ctx.currentTime;
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.connect(target);

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    noiseSrc.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1950, now);
    filter.Q.setValueAtTime(0.95, now);

    // Faint heterodyne radio carrier whistle when off-station
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(1420, now);
    const carrierGain = ctx.createGain();
    carrierGain.gain.setValueAtTime(0.025, now);

    noiseSrc.connect(filter);
    filter.connect(bedGain);
    carrier.connect(carrierGain);
    carrierGain.connect(bedGain);

    noiseSrc.start(now);
    carrier.start(now);

    return {
      setClarity: (c: number) => {
        const t = ctx.currentTime;
        const staticLevel = Math.pow(1 - c, 1.35) * 0.34;
        bedGain.gain.setTargetAtTime(staticLevel, t, 0.04);
        carrier.frequency.setTargetAtTime(1180 + (1 - c) * 920, t, 0.05);
      },
      stop: () => {
        const t = ctx.currentTime;
        bedGain.gain.setTargetAtTime(0.0001, t, 0.05);
        setTimeout(() => {
          try {
            noiseSrc.stop();
            carrier.stop();
            bedGain.disconnect();
          } catch {
            // Already stopped
          }
        }, 160);
      },
    };
  }

  public setVolumes(opts: {
    master?: number;
    music?: number;
    sfx?: number;
    muted?: boolean;
  }): void {
    if (opts.master !== undefined) this.volumes.master = clamp01(opts.master);
    if (opts.music !== undefined) this.volumes.music = clamp01(opts.music);
    if (opts.sfx !== undefined) this.volumes.sfx = clamp01(opts.sfx);
    if (opts.muted !== undefined) this.volumes.muted = opts.muted;

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    if (this.masterGain) {
      const targetMaster = this.volumes.muted ? 0 : this.volumes.master;
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.03);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.volumes.music, now, 0.03);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.03);
    }
  }

  public getBeatEnergy(): number {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!this.ctx || this.ctx.state !== 'running' || this.volumes.muted) {
      return 0.15 + 0.1 * Math.sin(now * 0.004);
    }

    if (this.lastStepAt > 0) {
      const dt = Math.max(0, (now - this.lastStepAt) / 1000);
      this.beatEnergy *= Math.exp(-dt * 6.5);
    }
    this.lastStepAt = now;
    return clamp01(this.beatEnergy);
  }

  public dispose(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    this.stopRewindLoop();

    if (this.activeAmbient) {
      this.activeAmbient.stop(0.02);
      this.activeAmbient = null;
    }

    if (this.staticBedCleanup) {
      this.staticBedCleanup.stop();
      this.staticBedCleanup = null;
    }

    if (this.activeSlot) {
      try {
        this.activeSlot.bus.disconnect();
      } catch {
        // Ignore
      }
      this.activeSlot = null;
    }

    this.fadingSlots.forEach((slot) => {
      try {
        slot.bus.disconnect();
      } catch {
        // Ignore
      }
    });
    this.fadingSlots = [];

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      void ctxToClose.close().catch(() => {});
    }

    this.masterGain = null;
    this.musicGain = null;
    this.musicSignalGain = null;
    this.musicSignalFilter = null;
    this.warmLowpass = null;
    this.ambientGain = null;
    this.sfxGain = null;
    this.delaySendGain = null;
    this.noiseBuffer = null;
    this.crackleBuffer = null;
    this.punkDriveCurve = null;
    this.currentTrack = null;
    this.currentAmbient = 'silence';
    this.staticClarity = 1;
    this.beatEnergy = 0;
    this.lastStepAt = 0;
  }
}

export const audioEngine = new AudioEngine();
