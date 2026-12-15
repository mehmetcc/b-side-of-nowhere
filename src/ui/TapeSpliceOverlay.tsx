import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Radio, Scissors, SlidersHorizontal, X } from 'lucide-react';

export interface TapeSpliceOverlayProps {
  onFrequencyChange: (clarity01: number) => void;
  onComplete: (success: boolean) => void;
  onCancel: () => void;
}

const MIN_FREQ = 88.0;
const MAX_FREQ = 108.0;
const TARGET_FREQ = 91.7;
const TUNING_TOLERANCE = 0.3;

interface SpliceTrackDef {
  id: string;
  label: string;
  detail: string;
  angleOffset: string;
}

const SPLICE_TRACKS: SpliceTrackDef[] = [
  {
    id: 'leader',
    label: 'Track 1 · Leader Cut',
    detail: 'Match 45° diagonal razor seam on splicing block',
    angleOffset: '-14deg',
  },
  {
    id: 'capstan',
    label: 'Track 2 · Capstan Tension',
    detail: 'Seat brown oxide ribbon tight across pinch roller',
    angleOffset: '11deg',
  },
  {
    id: 'bside',
    label: 'Track 4 · B-Side Bias',
    detail: 'Flip reverse-channel head to reveal hidden voice',
    angleOffset: '-18deg',
  },
];

function computeClarity(freq: number): number {
  const dist = Math.abs(freq - TARGET_FREQ);
  const linear = Math.max(0, Math.min(1, 1 - dist / 4.2));
  return Number(Math.pow(linear, 1.55).toFixed(3));
}

export const TapeSpliceOverlay: React.FC<TapeSpliceOverlayProps> = ({
  onFrequencyChange,
  onComplete,
  onCancel,
}) => {
  const [frequency, setFrequency] = useState<number>(100.8);
  const [alignedSplices, setAlignedSplices] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);

  const clarity = useMemo(() => computeClarity(frequency), [frequency]);
  const isTuned = Math.abs(frequency - TARGET_FREQ) <= TUNING_TOLERANCE;
  const allSplicesAligned = alignedSplices[0] && alignedSplices[1] && alignedSplices[2];
  const isDecoded = isTuned && allSplicesAligned;

  useEffect(() => {
    onFrequencyChange(clarity);
  }, [clarity, onFrequencyChange]);

  useEffect(() => {
    return () => {
      onFrequencyChange(1);
    };
  }, [onFrequencyChange]);

  const toggleSplice = useCallback((index: 0 | 1 | 2) => {
    setAlignedSplices((prev) => {
      const next: [boolean, boolean, boolean] = [prev[0], prev[1], prev[2]];
      next[index] = !next[index];
      return next;
    });
  }, []);

  const handleFinish = useCallback(() => {
    if (!isDecoded) return;
    onFrequencyChange(1);
    onComplete(true);
  }, [isDecoded, onComplete, onFrequencyChange]);

  const handleCancel = useCallback(() => {
    onFrequencyChange(1);
    onCancel();
  }, [onCancel, onFrequencyChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && isDecoded) {
        e.preventDefault();
        handleFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCancel, handleFinish, isDecoded]);

  const dialPercent = ((frequency - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * 100;
  const targetPercent = ((TARGET_FREQ - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)) * 100;

  const waveformPath = useMemo(() => {
    const points: string[] = [];
    const steps = 44;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * 320;
      const t = i / steps;
      const cleanWave = Math.sin(t * Math.PI * 6) * 14 * (0.4 + clarity * 0.6);
      const jitterSeed = Math.sin(i * 19.7 + frequency * 7.3) * Math.cos(i * 5.1);
      const staticNoise = jitterSeed * (1 - clarity) * 20;
      const y = 26 + cleanWave + staticNoise;
      points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return points.join(' ');
  }, [clarity, frequency]);

  return (
    <div
      className="modal-backdrop"
      style={{
        background:
          'radial-gradient(circle at 50% 40%, rgba(20, 48, 56, 0.78) 0%, rgba(9, 11, 17, 0.92) 75%)',
      }}
    >
      <div className="dark-zine-panel minigame-panel animate-float-in zine-scroll">
        <div className="minigame-header" style={{ borderBottomColor: 'rgba(87, 184, 196, 0.22)' }}>
          <div className="minigame-title-group">
            <div
              className="minigame-icon-box"
              style={{
                background: 'rgba(18, 56, 66, 0.65)',
                borderColor: 'rgba(87, 184, 196, 0.5)',
                color: '#7fe2ee',
              }}
            >
              <Radio size={24} />
            </div>
            <div>
              <div
                className="font-typewriter"
                style={{ fontSize: '0.72rem', letterSpacing: '0.1em', color: '#7fe2ee' }}
              >
                ACT III · TASCAM 4-TRACK &amp; FM TUNER
              </div>
              <h2 className="font-marker" style={{ margin: '2px 0 0', fontSize: '1.55rem' }}>
                Splice the Ribbon &amp; Lock 91.7 FM
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancel}
            className="zine-btn zine-btn--sm"
            aria-label="Step back from 4-track"
          >
            <X size={15} />
            <span>STEP BACK [ESC]</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Cassette Reels + Signal Oscilloscope */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '16px',
              padding: '14px',
              borderRadius: '4px',
              border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(0,0,0,0.45)',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', gap: '18px' }}>
              {[0, 1].map((reelIdx) => (
                <div
                  key={reelIdx}
                  className={isTuned || allSplicesAligned ? 'vinyl-disc--spinning' : ''}
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '9999px',
                    border: '2px solid rgba(230, 166, 76, 0.45)',
                    background: '#17131a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '9999px',
                      border: '2px dashed rgba(230, 166, 76, 0.75)',
                      background: '#272027',
                    }}
                  />
                </div>
              ))}
            </div>

            <div>
              <div
                className="font-typewriter"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.74rem',
                  marginBottom: '6px',
                }}
              >
                <span style={{ color: '#9ee8f2' }}>SIGNAL CLARITY</span>
                <span style={{ color: isTuned ? '#6ee7b7' : '#e6a64c' }}>
                  {Math.round(clarity * 100)}% {isTuned ? '· CARRIER LOCKED' : '· STATIC'}
                </span>
              </div>
              <svg
                viewBox="0 0 320 52"
                style={{
                  width: '100%',
                  height: '56px',
                  borderRadius: '4px',
                  border: '1px solid rgba(87,184,196,0.25)',
                  background: '#090b10',
                  display: 'block',
                }}
                aria-hidden="true"
              >
                <line x1="0" y1="26" x2="320" y2="26" stroke="rgba(87,184,196,0.18)" />
                <path
                  d={waveformPath}
                  fill="none"
                  stroke={isTuned ? '#6ee7b7' : '#57b8c4'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Analog Frequency Dial Slider (88.0 - 108.0 MHz) */}
          <div className="pulse-meter-box">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '10px',
                gap: '12px',
              }}
            >
              <label
                htmlFor="fm-dial-slider"
                className="font-typewriter"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.78rem',
                  letterSpacing: '0.08em',
                  color: '#f5d287',
                  textTransform: 'uppercase',
                }}
              >
                <SlidersHorizontal size={16} />
                <span>KPINE Analog Frequency Dial</span>
              </label>
              <div
                className="font-typewriter"
                style={{
                  padding: '4px 12px',
                  borderRadius: '3px',
                  border: '1px solid rgba(230, 166, 76, 0.35)',
                  background: '#0c0a0f',
                  color: '#e6a64c',
                  fontSize: '1rem',
                }}
              >
                {frequency.toFixed(1)} MHz
              </div>
            </div>

            <div className="tuner-scale">
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${targetPercent}%`,
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingBottom: '2px',
                }}
              >
                <div style={{ width: '2px', height: '12px', background: '#6ee7b7' }} />
                <span className="font-typewriter" style={{ fontSize: '0.6rem', color: '#6ee7b7' }}>
                  91.7
                </span>
              </div>

              <div
                style={{
                  position: 'absolute',
                  top: '2px',
                  bottom: '2px',
                  left: `${dialPercent}%`,
                  width: '4px',
                  transform: 'translateX(-50%)',
                  borderRadius: '999px',
                  background: '#f43f5e',
                  boxShadow: '0 0 10px rgba(244, 63, 94, 0.9)',
                }}
              />
            </div>

            <input
              id="fm-dial-slider"
              type="range"
              min={MIN_FREQ}
              max={MAX_FREQ}
              step={0.1}
              value={frequency}
              onChange={(e) => setFrequency(parseFloat(e.target.value))}
              className="analog-slider"
              aria-label="FM frequency dial in MHz"
            />
            <div
              className="font-typewriter"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: '6px',
                fontSize: '0.7rem',
                color: 'rgba(244,236,220,0.58)',
              }}
            >
              <span>88.0 MHz</span>
              <span>Target: 91.7 FM</span>
              <span>108.0 MHz</span>
            </div>
          </div>

          {/* 3 Magnetic Tape-Reel Splice Alignment Toggles */}
          <div>
            <div
              className="font-typewriter"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.76rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'rgba(244,236,220,0.82)',
                marginBottom: '10px',
              }}
            >
              <Scissors size={15} color="#e6a64c" />
              <span>Magnetic Tape-Reel Splice Alignments</span>
            </div>

            <div className="splice-grid">
              {SPLICE_TRACKS.map((track, idx) => {
                const slotIndex = idx as 0 | 1 | 2;
                const aligned = alignedSplices[slotIndex];
                const oppositeAngle = track.angleOffset.startsWith('-')
                  ? track.angleOffset.slice(1)
                  : `-${track.angleOffset}`;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => toggleSplice(slotIndex)}
                    aria-pressed={aligned}
                    className={`splice-card ${aligned ? 'splice-card--aligned' : ''}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        marginBottom: '8px',
                      }}
                    >
                      <span className="font-typewriter" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                        {track.label}
                      </span>
                      <span
                        className="font-typewriter"
                        style={{
                          fontSize: '0.64rem',
                          padding: '2px 6px',
                          borderRadius: '2px',
                          background: aligned ? 'rgba(110,231,183,0.18)' : 'rgba(244,63,94,0.2)',
                          color: aligned ? '#6ee7b7' : '#fda4af',
                        }}
                      >
                        {aligned ? 'ALIGNED' : 'SEVERED'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '22px',
                        padding: '0 8px',
                        borderRadius: '3px',
                        background: '#08070b',
                        marginBottom: '8px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '8px',
                          flex: 1,
                          background: '#8f5239',
                          borderRadius: '2px 0 0 2px',
                          transition: 'transform 0.2s ease',
                          transform: aligned ? 'rotate(0deg)' : `rotate(${track.angleOffset})`,
                        }}
                      />
                      <div
                        style={{
                          width: '4px',
                          height: '14px',
                          margin: '0 2px',
                          background: aligned ? '#6ee7b7' : 'rgba(251, 113, 133, 0.7)',
                        }}
                      />
                      <div
                        style={{
                          height: '8px',
                          flex: 1,
                          background: '#8f5239',
                          borderRadius: '0 2px 2px 0',
                          transition: 'transform 0.2s ease',
                          transform: aligned ? 'rotate(0deg)' : `rotate(${oppositeAngle})`,
                        }}
                      />
                    </div>

                    <p style={{ margin: 0, fontSize: '0.72rem', lineHeight: 1.35, color: 'rgba(244,236,220,0.72)' }}>
                      {track.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Decoded Message Reveal */}
          {isDecoded ? (
            <div className="torn-paper animate-float-in" style={{ padding: '18px 20px' }}>
              <div
                className="font-typewriter"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '0.74rem',
                  letterSpacing: '0.08em',
                  color: '#065f46',
                  marginBottom: '6px',
                }}
              >
                <CheckCircle2 size={16} />
                <span>B-SIDE SIGNAL LOCKED · 91.7 FM</span>
              </div>
              <p
                className="font-hand"
                style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700, color: '#1e191c' }}
              >
                &ldquo;The master is in the KPINE red vault... code 1984...&rdquo;
              </p>
              <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#453b3d' }}>
                Beneath the static, Mara&rsquo;s voice breaks through clear as glass. Snap the
                cassette home and play Track 4.
              </p>
              <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={handleFinish} className="zine-btn zine-btn--primary">
                  <span>PLAY DECODED B-SIDE [SPACE]</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className="font-typewriter"
              style={{
                padding: '10px 14px',
                borderRadius: '3px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(0,0,0,0.3)',
                fontSize: '0.76rem',
                color: 'rgba(244,236,220,0.78)',
              }}
            >
              {!isTuned && !allSplicesAligned
                ? 'Sweep the dial to 91.7 FM and align all three magnetic splice seams.'
                : !isTuned
                  ? 'Splices aligned! Dial the FM needle onto 91.7 MHz to clear the static.'
                  : '91.7 FM locked! Align the remaining severed tape seams to decode Track 4.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
