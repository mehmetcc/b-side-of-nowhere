import type { TrackId, TrackMetadata } from '../types';

export type ToneProfile =
  | 'acoustic_indie'
  | 'shoegaze'
  | 'garage_punk'
  | 'piano_elegy'
  | 'dark_pulse'
  | 'post_rock';

export interface TrackArrangement {
  id: TrackId;
  bpm: number;
  key: string;
  toneProfile: ToneProfile;
  stepsPerBar: number;
  stepsPerChord: number;
  swing: number;
  padLevel: number;
  leadLevel: number;
  bassLevel: number;
  drumLevel: number;
  delaySend: number;
  filterCutoffHz: number;
  /** Chord voicings (MIDI notes) stepped every `stepsPerChord` steps */
  chords: number[][];
  /** 16th-note step sequence of MIDI notes for arpeggio / lead melody */
  leadMelody: (number | null)[];
  /** 16th-note step sequence of MIDI notes for bassline */
  bassLine: (number | null)[];
  /** 16th-note step velocities (0..1) */
  kick: number[];
  /** 16th-note step velocities (0..1) */
  snare: number[];
  /** 16th-note step velocities (0..1) */
  hihat: number[];
}

export const TRACK_CATALOG: Record<TrackId, TrackMetadata> = {
  october_static: {
    id: 'october_static',
    title: 'October Static',
    artist: 'Harbor & Pine',
    album: 'Cassette Demos (North Pier)',
    year: '2014',
    bpm: 92,
    mood: 'Wistful, Sun-Faded, Bittersweet',
    description:
      'Fingerpicked acoustic guitars through a worn four-track Tascam, smelling of salt air, damp flannel, and unfinished letters.',
    durationLabel: '3:42',
  },
  velvet_feedback: {
    id: 'velvet_feedback',
    title: 'Velvet Feedback',
    artist: 'Glass Marigold',
    album: 'Tape Loops from Room 4B',
    year: '2016',
    bpm: 108,
    mood: 'Dreamy, Hazy, Yearning',
    description:
      'Detuned jazzmaster chords drenched in reverse reverb and neon club haze—the sound of watching someone you used to know from across the room.',
    durationLabel: '4:18',
  },
  burn_the_feedback: {
    id: 'burn_the_feedback',
    title: 'Burn the Feedback',
    artist: 'Static Choir',
    album: 'Live at the Cannery (Bootleg)',
    year: '2015',
    bpm: 152,
    mood: 'Defiant, Urgent, Raw',
    description:
      'Overdriven tube amps pushed past the redline, a racing snare, and two minutes of glorious coastal punk catharsis.',
    durationLabel: '2:54',
  },
  ghost_on_91_7: {
    id: 'ghost_on_91_7',
    title: 'Ghost on 91.7',
    artist: 'Night Ferry',
    album: 'Low-Power FM',
    year: '2013',
    bpm: 112,
    mood: 'Haunted, Nocturnal, Hypnotic',
    description:
      'A dead-of-night college radio transmission pulsing across dark water—cold analog arpeggios and a bassline that refuses to stay buried.',
    durationLabel: '4:05',
  },
  moms_vinyl: {
    id: 'moms_vinyl',
    title: 'Cedar & Gold (B-Side)',
    artist: 'Elena Mercer',
    album: '7" Single — Private Press',
    year: '1989',
    bpm: 82,
    mood: 'Tender, Nostalgic, Fragile',
    description:
      'A warm, crackling private-press 45 recorded before Peyton was born—unhurried acoustic chords and a melody that carries an entire lifetime.',
    durationLabel: '3:19',
  },
  pier_rain_elegy: {
    id: 'pier_rain_elegy',
    title: 'Pier Rain Elegy',
    artist: 'Sloane & The Tidewall',
    album: 'After the Storm',
    year: '2017',
    bpm: 74,
    mood: 'Melancholic, Intimate, Still',
    description:
      'Felt-muted upright piano notes falling like rain onto cold boardwalk planks, suspended over deep harbor sub-harmonics.',
    durationLabel: '4:44',
  },
  needle_in_the_red: {
    id: 'needle_in_the_red',
    title: 'Needle in the Red',
    artist: 'Static Choir',
    album: 'Split Tape w/ Glass Marigold',
    year: '2016',
    bpm: 138,
    mood: 'Fierce, Restless, Electric',
    description:
      'Driven to the edge of tape saturation—relentless tom-heavy propulsion and jagged octave guitars racing the clock.',
    durationLabel: '3:27',
  },
  people_always_leave: {
    id: 'people_always_leave',
    title: 'People Always Leave',
    artist: 'Harbor & Pine',
    album: 'B-Side of Nowhere',
    year: '2018',
    bpm: 96,
    mood: 'Cathartic, Expansive, Luminous',
    description:
      'Shimmering tremolo arpeggios climbing out of quiet heartbreak into a wide-open post-rock horizon as headlights vanish down the coast.',
    durationLabel: '5:12',
  },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---------------------------------------------------------------------------
// Helpers to keep 64-step (4-bar) patterns readable & concise
// ---------------------------------------------------------------------------

/** Repeat a 16-step bar pattern across 4 bars, or flatten 4 explicit bars. */
function bars(
  b1: (number | null)[],
  b2: (number | null)[] = b1,
  b3: (number | null)[] = b1,
  b4: (number | null)[] = b2
): (number | null)[] {
  return [...b1, ...b2, ...b3, ...b4];
}

function drumBars(b1: number[], b2: number[] = b1, b3: number[] = b1, b4: number[] = b2): number[] {
  return [...b1, ...b2, ...b3, ...b4];
}

// MIDI Reference:
// C3=48, D3=50, E3=52, F3=53, F#3=54, G3=55, G#3=56, A3=57, Bb3=58, B3=59
// C4=60, C#4=61, D4=62, Eb4=63, E4=64, F4=65, F#4=66, G4=67, G#4=68, A4=69, Bb4=70, B4=71
// C5=72, C#5=73, D5=74, Eb5=75, E5=76, F5=77, F#5=78, G5=79, G#5=80, A5=81, B5=83

export const TRACK_ARRANGEMENTS: Record<TrackId, TrackArrangement> = {
  // 1. October Static — D major / B minor warm acoustic indie (92 BPM)
  // Progression: Dmaj7 -> Bm7 -> Gmaj7 -> A6
  october_static: {
    id: 'october_static',
    bpm: 92,
    key: 'D major',
    toneProfile: 'acoustic_indie',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.04,
    padLevel: 0.36,
    leadLevel: 0.44,
    bassLevel: 0.42,
    drumLevel: 0.34,
    delaySend: 0.24,
    filterCutoffHz: 5200,
    chords: [
      [50, 57, 62, 66, 73], // Dmaj7
      [47, 54, 59, 62, 69], // Bm7
      [43, 50, 55, 59, 66], // Gmaj7
      [45, 52, 57, 61, 66], // A6
    ],
    leadMelody: bars(
      // Bar 1 (Dmaj7): delicate Travis-picked motif
      [66, null, 69, null, 74, null, 69, null, 73, null, 69, null, 66, null, 62, null],
      // Bar 2 (Bm7)
      [62, null, 66, null, 71, null, 69, null, 66, null, 62, null, 59, null, 62, null],
      // Bar 3 (Gmaj7)
      [66, null, 67, null, 71, null, 74, null, 71, null, 67, null, 66, null, 62, null],
      // Bar 4 (A6): wistful turnaround
      [64, null, 69, null, 73, null, 74, null, 73, null, 69, null, 64, null, 61, null]
    ),
    bassLine: bars(
      [38, null, null, null, null, null, 38, null, 45, null, null, null, 38, null, null, null],
      [35, null, null, null, null, null, 35, null, 42, null, null, null, 35, null, null, null],
      [43, null, null, null, null, null, 43, null, 38, null, null, null, 43, null, null, null],
      [45, null, null, null, null, null, 45, null, 40, null, null, null, 45, null, 43, null]
    ),
    kick: drumBars(
      [0.8, 0, 0, 0, 0, 0, 0.45, 0, 0, 0, 0.7, 0, 0, 0, 0, 0],
      [0.8, 0, 0, 0, 0, 0, 0.45, 0, 0, 0, 0.7, 0, 0, 0, 0.35, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0.58, 0, 0, 0],
      [0, 0, 0, 0, 0.55, 0, 0, 0.2, 0, 0, 0, 0, 0.58, 0, 0.2, 0]
    ),
    hihat: drumBars(
      [0.35, 0, 0.22, 0, 0.35, 0, 0.22, 0, 0.35, 0, 0.22, 0, 0.35, 0, 0.25, 0]
    ),
  },

  // 2. Velvet Feedback — E major dreamy shoegaze (108 BPM)
  // Progression: Emaj7 -> G#m7 -> C#m9 -> Amaj7
  velvet_feedback: {
    id: 'velvet_feedback',
    bpm: 108,
    key: 'E major',
    toneProfile: 'shoegaze',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.0,
    padLevel: 0.52,
    leadLevel: 0.38,
    bassLevel: 0.46,
    drumLevel: 0.42,
    delaySend: 0.48,
    filterCutoffHz: 3900,
    chords: [
      [52, 59, 64, 68, 75], // Emaj7
      [56, 63, 68, 71, 75], // G#m7
      [49, 56, 61, 64, 71, 75], // C#m9
      [45, 52, 57, 61, 68], // Amaj7
    ],
    leadMelody: bars(
      // Soaring glide-guitar upper melody
      [76, null, null, null, 75, null, null, null, 71, null, null, null, 68, null, 71, null],
      [75, null, null, null, 76, null, null, null, 79, null, null, null, 75, null, null, null],
      [76, null, null, null, 73, null, null, null, 71, null, null, null, 68, null, null, null],
      [71, null, null, null, 69, null, null, null, 68, null, null, null, 64, null, 68, null]
    ),
    bassLine: bars(
      [40, null, 40, null, 40, null, 40, null, 40, null, 40, null, 40, null, 44, null],
      [44, null, 44, null, 44, null, 44, null, 44, null, 44, null, 44, null, 47, null],
      [37, null, 37, null, 37, null, 37, null, 37, null, 37, null, 37, null, 40, null],
      [45, null, 45, null, 45, null, 45, null, 45, null, 45, null, 44, null, 42, null]
    ),
    kick: drumBars(
      [0.85, 0, 0, 0.35, 0, 0, 0.65, 0, 0, 0, 0.8, 0, 0, 0, 0, 0],
      [0.85, 0, 0, 0.35, 0, 0, 0.65, 0, 0, 0, 0.8, 0, 0, 0.4, 0, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.75, 0, 0, 0],
      [0, 0, 0, 0, 0.72, 0, 0, 0.25, 0, 0, 0, 0, 0.75, 0, 0.3, 0]
    ),
    hihat: drumBars(
      [0.45, 0.2, 0.4, 0.2, 0.45, 0.2, 0.4, 0.2, 0.45, 0.2, 0.4, 0.2, 0.45, 0.2, 0.5, 0.25]
    ),
  },

  // 3. Burn the Feedback — A minor driving garage punk (152 BPM)
  // Progression: A5 -> C5 -> G5 -> F5 (8th-note power drive)
  burn_the_feedback: {
    id: 'burn_the_feedback',
    bpm: 152,
    key: 'A minor',
    toneProfile: 'garage_punk',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.0,
    padLevel: 0.42,
    leadLevel: 0.48,
    bassLevel: 0.52,
    drumLevel: 0.56,
    delaySend: 0.14,
    filterCutoffHz: 6800,
    chords: [
      [45, 52, 57, 64], // A5
      [48, 55, 60, 67], // C5
      [43, 50, 55, 62], // G5
      [41, 48, 53, 60], // F5
    ],
    leadMelody: bars(
      // Jagged octave punk riff
      [69, null, 69, null, 72, null, 69, null, 76, null, 74, null, 72, null, 69, null],
      [72, null, 72, null, 76, null, 72, null, 79, null, 76, null, 74, null, 72, null],
      [67, null, 67, null, 71, null, 67, null, 74, null, 72, null, 71, null, 67, null],
      [65, null, 65, null, 69, null, 72, null, 76, null, 74, null, 72, null, 69, null]
    ),
    bassLine: bars(
      [33, null, 33, null, 33, null, 33, null, 33, null, 33, null, 33, null, 36, null],
      [36, null, 36, null, 36, null, 36, null, 36, null, 36, null, 36, null, 35, null],
      [31, null, 31, null, 31, null, 31, null, 31, null, 31, null, 31, null, 29, null],
      [29, null, 29, null, 29, null, 29, null, 29, null, 31, null, 33, null, 35, null]
    ),
    kick: drumBars(
      [0.95, 0, 0, 0, 0, 0, 0.75, 0, 0.9, 0, 0.65, 0, 0, 0, 0, 0],
      [0.95, 0, 0, 0, 0, 0, 0.75, 0, 0.9, 0, 0.65, 0, 0, 0, 0.55, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0, 0, 0, 0.95, 0, 0, 0],
      [0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0, 0, 0, 0.95, 0, 0.6, 0.7]
    ),
    hihat: drumBars(
      [0.6, 0, 0.45, 0, 0.6, 0, 0.45, 0, 0.6, 0, 0.45, 0, 0.6, 0, 0.55, 0]
    ),
  },

  // 4. Ghost on 91.7 — F# minor dark pulse / nocturnal FM broadcast (112 BPM)
  // Progression: F#m -> Dmaj7 -> Bm7 -> C#7sus4
  ghost_on_91_7: {
    id: 'ghost_on_91_7',
    bpm: 112,
    key: 'F# minor',
    toneProfile: 'dark_pulse',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.0,
    padLevel: 0.38,
    leadLevel: 0.42,
    bassLevel: 0.5,
    drumLevel: 0.44,
    delaySend: 0.36,
    filterCutoffHz: 3100,
    chords: [
      [54, 57, 61, 66], // F#m
      [50, 57, 61, 66], // Dmaj7
      [47, 54, 59, 62], // Bm7
      [49, 54, 59, 61], // C#7sus4
    ],
    leadMelody: bars(
      // Hypnotic cold analog arpeggio
      [66, null, 73, null, 69, null, 73, null, 66, null, 73, null, 78, null, 73, null],
      [62, null, 69, null, 66, null, 69, null, 62, null, 69, null, 73, null, 69, null],
      [59, null, 66, null, 62, null, 66, null, 59, null, 66, null, 71, null, 66, null],
      [61, null, 66, null, 68, null, 71, null, 68, null, 66, null, 61, null, 64, null]
    ),
    bassLine: bars(
      [42, null, 42, null, null, null, 42, null, 42, null, null, null, 42, null, 45, null],
      [38, null, 38, null, null, null, 38, null, 38, null, null, null, 38, null, 42, null],
      [35, null, 35, null, null, null, 35, null, 35, null, null, null, 35, null, 38, null],
      [37, null, 37, null, null, null, 37, null, 37, null, null, null, 37, null, 40, null]
    ),
    kick: drumBars(
      [0.88, 0, 0, 0, 0.4, 0, 0, 0, 0.85, 0, 0, 0, 0.4, 0, 0, 0],
      [0.88, 0, 0, 0, 0.4, 0, 0, 0, 0.85, 0, 0, 0.4, 0, 0, 0, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0]
    ),
    hihat: drumBars(
      [0.25, 0.3, 0.45, 0.25, 0.25, 0.3, 0.45, 0.25, 0.25, 0.3, 0.45, 0.25, 0.25, 0.3, 0.5, 0.2]
    ),
  },

  // 5. Mom's Vinyl (Cedar & Gold) — G major nostalgic 70s/80s folk ballad (82 BPM)
  // Progression: G -> Em7 -> Cmaj7 -> D6
  moms_vinyl: {
    id: 'moms_vinyl',
    bpm: 82,
    key: 'G major',
    toneProfile: 'acoustic_indie',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.08,
    padLevel: 0.4,
    leadLevel: 0.42,
    bassLevel: 0.38,
    drumLevel: 0.24,
    delaySend: 0.22,
    filterCutoffHz: 4200,
    chords: [
      [43, 50, 55, 59, 67], // G
      [40, 47, 52, 55, 62], // Em7
      [48, 55, 60, 64, 71], // Cmaj7
      [50, 57, 62, 66, 71], // D6
    ],
    leadMelody: bars(
      // Gentle singing vocal-like acoustic figure
      [71, null, null, null, 74, null, 71, null, 67, null, null, null, 62, null, 67, null],
      [67, null, null, null, 71, null, 69, null, 67, null, null, null, 64, null, null, null],
      [64, null, null, null, 67, null, 71, null, 72, null, 71, null, 67, null, 64, null],
      [66, null, null, null, 69, null, null, null, 71, null, 69, null, 66, null, 62, null]
    ),
    bassLine: bars(
      [43, null, null, null, null, null, null, null, 38, null, null, null, 43, null, null, null],
      [40, null, null, null, null, null, null, null, 35, null, null, null, 40, null, null, null],
      [36, null, null, null, null, null, null, null, 43, null, null, null, 36, null, null, null],
      [38, null, null, null, null, null, null, null, 45, null, null, null, 38, null, 42, null]
    ),
    kick: drumBars(
      [0.65, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0.4, 0, 0, 0, 0, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.35, 0, 0, 0, 0, 0, 0, 0, 0.38, 0, 0, 0]
    ),
    hihat: drumBars(
      [0.24, 0, 0.16, 0, 0.24, 0, 0.16, 0, 0.24, 0, 0.16, 0, 0.24, 0, 0.18, 0]
    ),
  },

  // 6. Pier Rain Elegy — C minor sparse felt piano & sub bass (74 BPM)
  // Progression: Cm9 -> Abmaj7 -> Fm9 -> G7sus4
  pier_rain_elegy: {
    id: 'pier_rain_elegy',
    bpm: 74,
    key: 'C minor',
    toneProfile: 'piano_elegy',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.02,
    padLevel: 0.46,
    leadLevel: 0.44,
    bassLevel: 0.4,
    drumLevel: 0.14,
    delaySend: 0.44,
    filterCutoffHz: 3400,
    chords: [
      [48, 55, 60, 62, 63, 70], // Cm9
      [44, 51, 56, 60, 67], // Abmaj7
      [41, 48, 53, 56, 63, 67], // Fm9
      [43, 50, 55, 60, 65], // G7sus4
    ],
    leadMelody: bars(
      // Raindrop piano notes with generous breathing space
      [72, null, null, 74, 75, null, null, null, 70, null, null, null, 67, null, null, null],
      [68, null, null, 72, 75, null, null, null, 74, null, null, null, 72, null, null, null],
      [68, null, null, 67, 65, null, null, null, 67, null, 68, null, 72, null, null, null],
      [70, null, null, 67, 65, null, null, null, 62, null, null, null, null, null, null, null]
    ),
    bassLine: bars(
      [36, null, null, null, null, null, null, null, null, null, null, null, 43, null, null, null],
      [32, null, null, null, null, null, null, null, null, null, null, null, 39, null, null, null],
      [29, null, null, null, null, null, null, null, null, null, null, null, 36, null, null, null],
      [31, null, null, null, null, null, null, null, null, null, null, null, 38, null, null, null]
    ),
    kick: drumBars(
      [0.45, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0]
    ),
    hihat: drumBars(
      [0, 0, 0.14, 0, 0, 0, 0.14, 0, 0, 0, 0.14, 0, 0, 0, 0.14, 0]
    ),
  },

  // 7. Needle in the Red — D minor urgent garage/post-punk tension (138 BPM)
  // Progression: Dm -> Bb -> Gm -> A7
  needle_in_the_red: {
    id: 'needle_in_the_red',
    bpm: 138,
    key: 'D minor',
    toneProfile: 'garage_punk',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.0,
    padLevel: 0.36,
    leadLevel: 0.46,
    bassLevel: 0.5,
    drumLevel: 0.54,
    delaySend: 0.22,
    filterCutoffHz: 6200,
    chords: [
      [50, 57, 62, 65], // Dm
      [46, 53, 58, 62], // Bb
      [43, 50, 55, 58], // Gm
      [45, 52, 57, 61], // A
    ],
    leadMelody: bars(
      // Restless climbing ostinato
      [62, null, 69, null, 65, null, 69, null, 74, null, 72, null, 69, null, 65, null],
      [62, null, 70, null, 65, null, 70, null, 74, null, 72, null, 70, null, 65, null],
      [62, null, 67, null, 70, null, 67, null, 74, null, 72, null, 70, null, 67, null],
      [64, null, 69, null, 73, null, 69, null, 76, null, 74, null, 73, null, 69, null]
    ),
    bassLine: bars(
      [38, null, 38, null, 38, null, 38, null, 38, null, 38, null, 41, null, 40, null],
      [34, null, 34, null, 34, null, 34, null, 34, null, 34, null, 34, null, 36, null],
      [31, null, 31, null, 31, null, 31, null, 31, null, 31, null, 34, null, 36, null],
      [33, null, 33, null, 33, null, 33, null, 33, null, 37, null, 40, null, 37, null]
    ),
    kick: drumBars(
      [0.9, 0, 0, 0.5, 0, 0, 0.75, 0, 0.85, 0, 0, 0.5, 0, 0, 0, 0],
      [0.9, 0, 0, 0.5, 0, 0, 0.75, 0, 0.85, 0, 0.55, 0, 0, 0, 0.65, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0.35, 0],
      [0, 0, 0, 0, 0.88, 0, 0, 0.35, 0, 0, 0, 0, 0.9, 0, 0.65, 0.55]
    ),
    hihat: drumBars(
      [0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.6, 0.3]
    ),
  },

  // 8. People Always Leave — Eb major / C minor luminous post-rock finale (96 BPM)
  // Progression: Cm7 -> Abmaj7 -> Ebmaj7 -> Bb6
  people_always_leave: {
    id: 'people_always_leave',
    bpm: 96,
    key: 'Eb major',
    toneProfile: 'post_rock',
    stepsPerBar: 16,
    stepsPerChord: 16,
    swing: 0.0,
    padLevel: 0.5,
    leadLevel: 0.46,
    bassLevel: 0.46,
    drumLevel: 0.42,
    delaySend: 0.52,
    filterCutoffHz: 5600,
    chords: [
      [48, 55, 60, 63, 70], // Cm7
      [44, 51, 56, 60, 67], // Abmaj7
      [51, 58, 63, 67, 74], // Ebmaj7
      [46, 53, 58, 62, 67], // Bb6
    ],
    leadMelody: bars(
      // Shimmering sixteenth-note post-rock tremolo arpeggio
      [72, 75, 79, 75, 72, 75, 79, 75, 74, 75, 79, 75, 74, 75, 79, 75],
      [72, 75, 79, 75, 72, 75, 79, 75, 74, 75, 80, 75, 74, 75, 79, 75],
      [75, 79, 82, 79, 75, 79, 82, 79, 74, 79, 82, 79, 74, 79, 82, 79],
      [74, 77, 82, 77, 74, 77, 82, 77, 72, 77, 82, 77, 74, 77, 79, 77]
    ),
    bassLine: bars(
      [36, null, null, null, 36, null, null, null, 36, null, 36, null, 43, null, null, null],
      [32, null, null, null, 32, null, null, null, 32, null, 32, null, 39, null, null, null],
      [39, null, null, null, 39, null, null, null, 39, null, 39, null, 43, null, null, null],
      [34, null, null, null, 34, null, null, null, 34, null, 34, null, 36, null, 38, null]
    ),
    kick: drumBars(
      [0.85, 0, 0, 0, 0, 0, 0.55, 0, 0.78, 0, 0, 0, 0, 0, 0.4, 0],
      [0.85, 0, 0, 0, 0, 0, 0.55, 0, 0.78, 0, 0.5, 0, 0, 0, 0.6, 0]
    ),
    snare: drumBars(
      [0, 0, 0, 0, 0.74, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],
      [0, 0, 0, 0, 0.74, 0, 0, 0.25, 0, 0, 0, 0, 0.78, 0, 0.38, 0.3]
    ),
    hihat: drumBars(
      [0.42, 0.18, 0.36, 0.18, 0.42, 0.18, 0.36, 0.18, 0.42, 0.18, 0.36, 0.18, 0.42, 0.18, 0.45, 0.22]
    ),
  },
};
