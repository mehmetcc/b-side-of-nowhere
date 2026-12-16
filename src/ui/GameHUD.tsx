import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import { TRACK_CATALOG } from '../audio/tracks';
import type { ActId, TrackId } from '../types';

export interface GameHUDProps {
  act: ActId;
  actTitle: string;
  objective: string;
  canRewind: boolean;
  rewindCount: number;
  currentTrack: TrackId | null;
  onTriggerRewindHoldStart: () => void;
  onTriggerRewindHoldEnd: () => void;
  onOpenSketchbook: () => void;
  onOpenPause: () => void;
  /** Optional: whether the sketch viewfinder is currently available to open. */
  canSketch?: boolean;
  /** Optional: opens the sketch viewfinder overlay. */
  onOpenSketchViewfinder?: () => void;
  /** Optional: opens the pedalboard. */
  onOpenPedalboard?: () => void;
  /** Optional: number of currently-active pedals, shown as a small badge. */
  pedalboardActiveCount?: number;
}

const ROMAN_ACTS: Record<ActId, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
};

const EQ_BAR_WEIGHTS = [0.68, 0.96, 0.82, 1.0, 0.64];
const EQ_BAR_PHASES = [0.0, 1.15, 2.35, 3.5, 4.7];
const EQ_BAR_REST_HEIGHTS = [0.42, 0.72, 0.56, 0.84, 0.48];

const SPIRAL_TURNS = 2.4;
const SPIRAL_STEPS = 128;
const SPIRAL_CENTER = 20;
const SPIRAL_MAX_RADIUS = 19;

function buildSpiralPath(): string {
  const totalAngle = SPIRAL_TURNS * Math.PI * 2;
  let d = '';
  for (let i = 0; i <= SPIRAL_STEPS; i += 1) {
    const t = i / SPIRAL_STEPS;
    const theta = t * totalAngle;
    const r = 0.6 + t * (SPIRAL_MAX_RADIUS - 0.6);
    const x = SPIRAL_CENTER + r * Math.cos(theta);
    const y = SPIRAL_CENTER + r * Math.sin(theta);
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return d.trim();
}

function readBeatEnergy(): number {
  const engine = audioEngine as typeof audioEngine & {
    getBeatEnergy?: () => number;
  };
  if (typeof engine.getBeatEnergy === 'function') {
    const val = engine.getBeatEnergy();
    if (Number.isFinite(val)) {
      return Math.max(0, Math.min(1, val));
    }
  }
  return 0;
}

export function GameHUD({
  act,
  actTitle,
  objective,
  canRewind,
  rewindCount,
  currentTrack,
  onTriggerRewindHoldStart,
  onTriggerRewindHoldEnd,
  onOpenSketchbook,
  onOpenPause,
  canSketch = false,
  onOpenSketchViewfinder,
  onOpenPedalboard,
  pedalboardActiveCount = 0,
}: GameHUDProps) {
  const [isHoldingRewind, setIsHoldingRewind] = useState(false);
  const holdingRef = useRef(false);
  const eqBarRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const spiralPath = useMemo(() => buildSpiralPath(), []);

  const endHold = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingRewind(false);
    onTriggerRewindHoldEnd();
  }, [onTriggerRewindHoldEnd]);

  const startHold = useCallback(() => {
    if (!canRewind || holdingRef.current) return;
    holdingRef.current = true;
    setIsHoldingRewind(true);
    onTriggerRewindHoldStart();
  }, [canRewind, onTriggerRewindHoldStart]);

  useEffect(() => {
    if (!canRewind && holdingRef.current) {
      endHold();
    }
  }, [canRewind, endHold]);

  useEffect(() => {
    const handleBlur = () => endHold();
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      if (holdingRef.current) {
        holdingRef.current = false;
        onTriggerRewindHoldEnd();
      }
    };
  }, [endHold, onTriggerRewindHoldEnd]);

  const track = currentTrack ? TRACK_CATALOG[currentTrack] : null;
  const trackBpm = track?.bpm ?? 96;

  useEffect(() => {
    if (!track || typeof requestAnimationFrame !== 'function') {
      return;
    }

    let rafId = 0;
    const beatHz = Math.max(0.8, trackBpm / 60);

    const animateEq = (nowMs: number) => {
      const t = nowMs * 0.001;
      const energy = readBeatEnergy();

      for (let i = 0; i < EQ_BAR_WEIGHTS.length; i += 1) {
        const bar = eqBarRefs.current[i];
        if (!bar) continue;

        const wave =
          0.5 + 0.5 * Math.sin(t * beatHz * Math.PI * 1.1 + EQ_BAR_PHASES[i]);
        const secondary =
          0.5 + 0.5 * Math.cos(t * (2.4 + i * 0.55) + EQ_BAR_PHASES[i] * 0.7);
        const idleLevel = 0.24 + (wave * 0.24 + secondary * 0.14) * EQ_BAR_WEIGHTS[i];
        const energyBoost = energy * (0.45 + 0.35 * wave) * EQ_BAR_WEIGHTS[i];
        const scale = Math.max(0.2, Math.min(1, idleLevel + energyBoost));

        bar.style.transform = `scaleY(${scale.toFixed(3)})`;
        bar.style.opacity = `${(0.66 + scale * 0.34).toFixed(2)}`;
      }

      rafId = requestAnimationFrame(animateEq);
    };

    rafId = requestAnimationFrame(animateEq);
    return () => cancelAnimationFrame(rafId);
  }, [track, trackBpm]);

  const rewindClass = [
    'bsn-rewind',
    canRewind ? 'bsn-rewind--armed' : '',
    isHoldingRewind ? 'bsn-rewind--holding' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="bsn-hud-root">
      <style>{`
        @keyframes bsnSpiralSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .bsn-hud-root {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 30;
          padding: 20px 26px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .bsn-hud-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
        }
        .bsn-hud-row-bottom {
          align-items: flex-end;
        }
        .bsn-hud-interactive {
          pointer-events: auto;
        }

        /* ---- Top-left: whisper-light ink wash, no borders ---- */
        .bsn-act-wash {
          position: relative;
          display: flex;
          align-items: flex-start;
          gap: 14px;
          max-width: 470px;
          padding: 10px 18px 12px;
          border-radius: 14px;
          background: radial-gradient(
            150% 135% at 12% 0%,
            rgba(243, 238, 227, 0.11) 0%,
            rgba(243, 238, 227, 0.03) 58%,
            transparent 100%
          );
        }
        .bsn-act-numeral {
          font-family: 'Caveat', cursive;
          font-weight: 700;
          font-size: 47px;
          line-height: 0.82;
          color: #f3ecdd;
          text-shadow:
            0 2px 3px rgba(0, 0, 0, 0.85),
            0 0 22px rgba(0, 0, 0, 0.45);
        }
        .bsn-act-meta {
          display: flex;
          flex-direction: column;
          gap: 3px;
          padding-top: 4px;
        }
        .bsn-act-title {
          font-family: 'Special Elite', monospace;
          font-size: 10px;
          letter-spacing: 0.17em;
          text-transform: uppercase;
          color: rgba(243, 236, 221, 0.55);
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
        }
        .bsn-objective {
          font-family: 'Caveat', cursive;
          font-size: 20px;
          font-weight: 600;
          line-height: 1.15;
          color: rgba(248, 244, 234, 0.92);
          text-shadow:
            0 1px 3px rgba(0, 0, 0, 0.8),
            0 0 16px rgba(0, 0, 0, 0.35);
        }

        /* ---- Top-right: Life is Strange spiral rewind ---- */
        .bsn-rewind {
          display: inline-flex;
          align-items: center;
          gap: 11px;
          padding: 6px 8px;
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .bsn-rewind:disabled {
          cursor: default;
        }
        .bsn-rewind:focus-visible {
          outline: 2px solid #f5c26b;
          outline-offset: 4px;
          border-radius: 8px;
        }
        .bsn-rewind-spiral-svg {
          width: 42px;
          height: 42px;
          display: block;
          transform-origin: 50% 50%;
        }
        .bsn-rewind-spiral-path {
          stroke: rgba(248, 243, 230, 0.26);
          transition: stroke 200ms ease;
        }
        .bsn-rewind--armed .bsn-rewind-spiral-path {
          stroke: url(#bsn-rewind-grad);
        }
        .bsn-rewind--armed .bsn-rewind-spiral-svg {
          filter: drop-shadow(0 0 5px rgba(245, 194, 107, 0.5));
          animation: bsnSpiralSpin 16s linear infinite;
        }
        .bsn-rewind--holding .bsn-rewind-spiral-svg {
          animation: bsnSpiralSpin 0.8s linear infinite reverse;
          filter: drop-shadow(0 0 9px rgba(217, 72, 72, 0.65));
        }
        .bsn-rewind-labels {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 2px;
        }
        .bsn-rewind-hold {
          font-family: 'Special Elite', monospace;
          font-size: 11px;
          letter-spacing: 0.15em;
          color: rgba(248, 243, 230, 0.38);
          transition: color 200ms ease, text-shadow 200ms ease;
        }
        .bsn-rewind--armed .bsn-rewind-hold {
          color: #ffe9b0;
          text-shadow: 0 0 12px rgba(245, 194, 107, 0.55);
        }
        .bsn-rewind-count {
          font-family: 'Inter', sans-serif;
          font-size: 9px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: rgba(248, 243, 230, 0.32);
          transition: color 200ms ease;
        }
        .bsn-rewind--armed .bsn-rewind-count {
          color: rgba(245, 194, 107, 0.85);
        }

        /* ---- Bottom-left: low-profile Walkman tape strip ---- */
        .bsn-tape-strip {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          padding: 6px 13px 6px 11px;
          border-radius: 8px;
          background: linear-gradient(
            180deg,
            rgba(14, 12, 18, 0.42) 0%,
            rgba(14, 12, 18, 0.24) 100%
          );
          backdrop-filter: blur(3px);
        }
        .bsn-tape-label {
          font-family: 'Special Elite', monospace;
          font-size: 9px;
          letter-spacing: 0.19em;
          text-transform: uppercase;
          color: rgba(245, 194, 107, 0.72);
        }
        .bsn-tape-track {
          display: flex;
          flex-direction: column;
          line-height: 1.15;
        }
        .bsn-tape-title {
          font-family: 'Inter', sans-serif;
          font-size: 12px;
          font-weight: 600;
          color: #faf5ea;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.7);
        }
        .bsn-tape-artist {
          font-family: 'Inter', sans-serif;
          font-size: 10px;
          color: rgba(248, 243, 230, 0.56);
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.7);
        }
        .bsn-eq-strip {
          display: flex;
          align-items: flex-end;
          gap: 2.5px;
          height: 16px;
        }
        .bsn-eq-bar {
          width: 3px;
          height: 16px;
          border-radius: 2px;
          background: linear-gradient(180deg, #ffe39b 0%, #f5c26b 55%, #d95d4a 100%);
          transform-origin: bottom;
          will-change: transform, opacity;
          box-shadow: 0 0 6px rgba(245, 194, 107, 0.35);
        }

        /* ---- Bottom-right: borderless cinema corner whispers ---- */
        .bsn-whispers {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .bsn-whisper {
          display: inline-flex;
          align-items: baseline;
          gap: 6px;
          padding: 5px 7px;
          background: transparent;
          border: none;
          cursor: pointer;
          transition: opacity 140ms ease;
        }
        .bsn-whisper:disabled {
          cursor: default;
          opacity: 0.32;
        }
        .bsn-whisper:focus-visible {
          outline: 2px solid #f5c26b;
          outline-offset: 2px;
          border-radius: 6px;
        }
        .bsn-whisper-key {
          font-family: 'Special Elite', monospace;
          font-size: 10px;
          letter-spacing: 0.06em;
          color: rgba(248, 243, 230, 0.42);
          transition: color 140ms ease, text-shadow 140ms ease;
        }
        .bsn-whisper-label {
          font-family: 'Caveat', cursive;
          font-size: 17px;
          font-weight: 600;
          line-height: 1;
          color: rgba(248, 243, 230, 0.64);
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
          transition: color 140ms ease, text-shadow 140ms ease;
        }
        .bsn-whisper:hover:not(:disabled) .bsn-whisper-key,
        .bsn-whisper:hover:not(:disabled) .bsn-whisper-label {
          color: #f5c26b;
          text-shadow: 0 0 13px rgba(245, 194, 107, 0.7);
        }
        .bsn-whisper-badge {
          font-family: 'Inter', sans-serif;
          font-size: 9px;
          font-weight: 700;
          line-height: 1;
          padding: 2.5px 5px;
          border-radius: 999px;
          background: rgba(245, 194, 107, 0.18);
          color: #f5c26b;
        }
      `}</style>

      {/* Top Row: Act numeral + objective (Left) · Spiral rewind (Right) */}
      <div className="bsn-hud-row">
        {/* Top-left: handwritten Act numeral + subtle objective on a whisper-light ink wash */}
        <div className="bsn-act-wash">
          <span className="bsn-act-numeral" aria-hidden="true">
            {ROMAN_ACTS[act]}
          </span>
          <div className="bsn-act-meta">
            <span className="bsn-act-title">
              Act {ROMAN_ACTS[act]} · {actTitle}
            </span>
            <span className="bsn-objective">{objective}</span>
          </div>
        </div>

        {/* Top-right: Life is Strange spiral rewind indicator */}
        <div className="bsn-hud-interactive">
          <button
            type="button"
            disabled={!canRewind}
            className={rewindClass}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!canRewind) return;
              if (e.currentTarget.setPointerCapture) {
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture failures in synthetic test environments
                }
              }
              startHold();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              endHold();
            }}
            onPointerCancel={() => endHold()}
            onLostPointerCapture={() => endHold()}
            onKeyDown={(e) => {
              if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
                e.preventDefault();
                startHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.code === 'Space' || e.code === 'Enter') {
                e.preventDefault();
                endHold();
              }
            }}
            aria-label={
              canRewind
                ? `Hold R or press and hold to rewind tape. Rewinds used: ${rewindCount}`
                : 'No rewind checkpoint available yet'
            }
          >
            <svg
              className="bsn-rewind-spiral-svg"
              viewBox="0 0 40 40"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="bsn-rewind-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffe39b" />
                  <stop offset="55%" stopColor="#f5c26b" />
                  <stop offset="100%" stopColor="#d95d4a" />
                </linearGradient>
              </defs>
              <path
                d={spiralPath}
                className="bsn-rewind-spiral-path"
                fill="none"
                strokeLinecap="round"
                strokeWidth="2.4"
              />
            </svg>
            <span className="bsn-rewind-labels">
              <span className="bsn-rewind-hold">HOLD [R]</span>
              <span className="bsn-rewind-count">
                {canRewind
                  ? rewindCount === 0
                    ? 'TAPE INTACT'
                    : `${rewindCount}× REWIND${rewindCount === 1 ? '' : 'S'}`
                  : 'NO TAPE'}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Row: Walkman tape strip (Left) · Corner whispers (Right) */}
      <div className="bsn-hud-row bsn-hud-row-bottom">
        {/* Bottom-left: low-profile Walkman tape strip with live EQ */}
        <div>
          {track && (
            <div
              className="bsn-tape-strip"
              aria-label={`Now playing ${track.title} by ${track.artist}`}
            >
              <span className="bsn-tape-label">Walkman</span>

              <div className="bsn-eq-strip" aria-hidden="true">
                {EQ_BAR_REST_HEIGHTS.map((restScale, idx) => (
                  <span
                    key={idx}
                    ref={(el) => {
                      eqBarRefs.current[idx] = el;
                    }}
                    className="bsn-eq-bar"
                    style={{ transform: `scaleY(${restScale})` }}
                  />
                ))}
              </div>

              <div className="bsn-tape-track">
                <span className="bsn-tape-title">{track.title}</span>
                <span className="bsn-tape-artist">— {track.artist}</span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom-right: borderless cinema corner whispers */}
        <div className="bsn-hud-interactive bsn-whispers">
          {onOpenSketchViewfinder && (
            <button
              type="button"
              className="bsn-whisper"
              disabled={!canSketch}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenSketchViewfinder?.();
              }}
            >
              <span className="bsn-whisper-key">[F]</span>
              <span className="bsn-whisper-label">Sketch</span>
            </button>
          )}

          {onOpenPedalboard && (
            <button
              type="button"
              className="bsn-whisper"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenPedalboard?.();
              }}
            >
              <span className="bsn-whisper-key">[P]</span>
              <span className="bsn-whisper-label">Pedals</span>
              {pedalboardActiveCount > 0 && (
                <span className="bsn-whisper-badge">{pedalboardActiveCount}</span>
              )}
            </button>
          )}

          <button
            type="button"
            className="bsn-whisper"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenSketchbook();
            }}
          >
            <span className="bsn-whisper-key">[TAB]</span>
            <span className="bsn-whisper-label">Journal</span>
          </button>

          <button
            type="button"
            className="bsn-whisper"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenPause();
            }}
          >
            <span className="bsn-whisper-key">[ESC]</span>
            <span className="bsn-whisper-label">Pause</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default GameHUD;
