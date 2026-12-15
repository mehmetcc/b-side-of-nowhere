import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Disc3, Pause, PenLine, RotateCcw } from 'lucide-react';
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
}: GameHUDProps) {
  const [isHoldingRewind, setIsHoldingRewind] = useState(false);
  const holdingRef = useRef(false);
  const eqBarRefs = useRef<Array<HTMLSpanElement | null>>([]);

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

  return (
    <div className="bsn-hud-root">
      <style>{`
        @keyframes bsnEqBar {
          0%, 100% { transform: scaleY(0.35); }
          50% { transform: scaleY(1); }
        }
        @keyframes bsnRewindPulse {
          0%, 100% { box-shadow: 0 4px 16px rgba(217, 72, 72, 0.25), 2px 2px 0 rgba(12, 10, 16, 0.9); }
          50% { box-shadow: 0 4px 24px rgba(217, 72, 72, 0.55), 2px 2px 0 rgba(12, 10, 16, 0.9); }
        }
        .bsn-hud-root {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 30;
          padding: 18px 24px;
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
        .bsn-hud-btn {
          cursor: pointer;
          transition: transform 140ms ease, background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
        }
        .bsn-hud-btn:hover:not(:disabled) {
          transform: translateY(-1px);
        }
        .bsn-hud-btn:active:not(:disabled) {
          transform: translateY(1px);
        }
        .bsn-hud-btn:focus-visible {
          outline: 2px solid #f5c26b;
          outline-offset: 2px;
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
        }
      `}</style>

      {/* Top Row: Objective Paper Strip (Left) + Cassette Rewind (Right) */}
      <div className="bsn-hud-row">
        {/* Top-left: Act badge + handwritten objective on torn cream paper */}
        <div
          style={{
            position: 'relative',
            maxWidth: '380px',
            transform: 'rotate(-0.85deg)',
            filter: 'drop-shadow(0 6px 14px rgba(10, 8, 14, 0.45))',
          }}
        >
          {/* Masking tape corner accent */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '-8px',
              left: '16px',
              width: '54px',
              height: '16px',
              background: 'rgba(232, 198, 138, 0.78)',
              borderLeft: '1px dashed rgba(90, 68, 42, 0.35)',
              borderRight: '1px dashed rgba(90, 68, 42, 0.35)',
              transform: 'rotate(-4deg)',
              zIndex: 2,
            }}
          />

          <div
            style={{
              position: 'relative',
              background: 'linear-gradient(155deg, #f7efe0 0%, #ede0c8 100%)',
              color: '#1f1916',
              padding: '11px 16px 13px',
              borderRadius: '3px 8px 4px 5px',
              border: '1px solid rgba(60, 44, 30, 0.32)',
              clipPath:
                'polygon(0% 0%, 100% 1%, 99% 84%, 95% 96%, 89% 90%, 82% 98%, 74% 92%, 66% 99%, 57% 91%, 48% 98%, 39% 92%, 29% 99%, 19% 91%, 10% 97%, 3% 90%, 0% 95%)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '4px',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  padding: '2px 7px',
                  borderRadius: '3px',
                  backgroundColor: '#231b18',
                  color: '#f7efe0',
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '10px',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                }}
              >
                Act {ROMAN_ACTS[act]}
              </span>
              <span
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '11px',
                  letterSpacing: '0.04em',
                  color: '#5a4434',
                  textTransform: 'uppercase',
                }}
              >
                {actTitle}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '7px',
              }}
            >
              <PenLine
                size={15}
                strokeWidth={2}
                color="#9e352d"
                style={{ marginTop: '4px', flexShrink: 0 }}
                aria-hidden="true"
              />
              <p
                style={{
                  margin: 0,
                  fontFamily: "'Caveat', cursive",
                  fontSize: '21px',
                  fontWeight: 700,
                  lineHeight: 1.15,
                  color: '#1c1512',
                }}
              >
                {objective}
              </p>
            </div>
          </div>
        </div>

        {/* Top-right: Tactile cassette rewind button */}
        <div className="bsn-hud-interactive">
          <button
            type="button"
            disabled={!canRewind}
            className="bsn-hud-btn"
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
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              padding: '9px 14px',
              borderRadius: '6px',
              border: canRewind
                ? `1.5px solid ${isHoldingRewind ? '#fca5a5' : 'rgba(248, 243, 230, 0.72)'}`
                : '1.5px dashed rgba(248, 243, 230, 0.25)',
              background: isHoldingRewind
                ? 'linear-gradient(135deg, #991b1b 0%, #450a0a 100%)'
                : canRewind
                  ? 'linear-gradient(145deg, rgba(26, 21, 28, 0.92) 0%, rgba(16, 13, 20, 0.94) 100%)'
                  : 'rgba(16, 13, 20, 0.52)',
              color: canRewind ? '#faf5ea' : 'rgba(248, 243, 230, 0.42)',
              cursor: canRewind ? 'pointer' : 'default',
              animation: canRewind ? 'bsnRewindPulse 2.8s ease-in-out infinite' : 'none',
              boxShadow: canRewind
                ? '0 4px 16px rgba(0, 0, 0, 0.48), 2px 2px 0 rgba(12, 10, 16, 0.92)'
                : 'none',
            }}
          >
            {/* Mini cassette spool icon */}
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: canRewind
                  ? 'rgba(217, 72, 72, 0.2)'
                  : 'rgba(255, 255, 255, 0.05)',
                border: `1.5px solid ${canRewind ? '#f87171' : 'rgba(248, 243, 230, 0.2)'}`,
                color: canRewind ? '#fca5a5' : 'rgba(248, 243, 230, 0.35)',
              }}
            >
              <RotateCcw
                size={14}
                strokeWidth={2.4}
                style={{
                  transform: isHoldingRewind ? 'rotate(-140deg)' : 'rotate(0deg)',
                  transition: 'transform 220ms ease',
                }}
                aria-hidden="true"
              />
            </span>

            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <span
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '12px',
                  letterSpacing: '0.07em',
                  color: canRewind ? '#faf5ea' : 'rgba(248, 243, 230, 0.45)',
                }}
              >
                {canRewind ? 'HOLD [R] REWIND' : 'NO TAPE MEMORY'}
              </span>
              <span
                style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '10px',
                  fontWeight: 600,
                  letterSpacing: '0.05em',
                  color: canRewind ? '#fca5a5' : 'rgba(248, 243, 230, 0.3)',
                  textTransform: 'uppercase',
                }}
              >
                {rewindCount === 0
                  ? 'Tape intact'
                  : `${rewindCount} ${rewindCount === 1 ? 'rewind' : 'rewinds'}`}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Row: Walkman Now Playing (Left) + Sketchbook & Menu Buttons (Right) */}
      <div className="bsn-hud-row bsn-hud-row-bottom">
        {/* Bottom-left: Walkman Now Playing cassette pill */}
        <div>
          {track && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 14px',
                borderRadius: '999px',
                background: 'rgba(15, 13, 20, 0.82)',
                border: '1px solid rgba(245, 194, 107, 0.36)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
                backdropFilter: 'blur(6px)',
              }}
              aria-label={`Now playing ${track.title} by ${track.artist}`}
            >
              <Disc3
                size={16}
                color="#f5c26b"
                style={{ flexShrink: 0 }}
                aria-hidden="true"
              />

              <div className="bsn-eq-strip walkman-eq" aria-hidden="true">
                {EQ_BAR_REST_HEIGHTS.map((restScale, idx) => (
                  <span
                    key={idx}
                    ref={(el) => {
                      eqBarRefs.current[idx] = el;
                    }}
                    className="bsn-eq-bar walkman-eq-bar"
                    style={{ transform: `scaleY(${restScale})` }}
                  />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                <span
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '9px',
                    letterSpacing: '0.11em',
                    color: '#f5c26b',
                    textTransform: 'uppercase',
                  }}
                >
                  Walkman · Now Playing
                </span>
                <span
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '12px',
                    fontWeight: 600,
                    color: '#faf5ea',
                  }}
                >
                  {track.title}{' '}
                  <span style={{ fontWeight: 400, color: 'rgba(248, 243, 230, 0.68)' }}>
                    — {track.artist}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom-right: [TAB] Sketchbook & [ESC] Menu */}
        <div
          className="bsn-hud-interactive"
          style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
        >
          <button
            type="button"
            className="bsn-hud-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenSketchbook();
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 13px',
              borderRadius: '6px',
              background: 'rgba(18, 15, 22, 0.86)',
              border: '1.5px solid rgba(248, 243, 230, 0.52)',
              color: '#faf5ea',
              fontFamily: "'Inter', sans-serif",
              fontSize: '12px',
              fontWeight: 600,
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.45)',
              backdropFilter: 'blur(4px)',
            }}
          >
            <span
              style={{
                padding: '2px 6px',
                borderRadius: '3px',
                background: '#f7efe0',
                color: '#19141b',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.06em',
              }}
            >
              TAB
            </span>
            <BookOpen size={14} strokeWidth={2.1} color="#f5c26b" aria-hidden="true" />
            <span>Sketchbook</span>
          </button>

          <button
            type="button"
            className="bsn-hud-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenPause();
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 13px',
              borderRadius: '6px',
              background: 'rgba(18, 15, 22, 0.86)',
              border: '1.5px solid rgba(248, 243, 230, 0.42)',
              color: '#faf5ea',
              fontFamily: "'Inter', sans-serif",
              fontSize: '12px',
              fontWeight: 600,
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.45)',
              backdropFilter: 'blur(4px)',
            }}
          >
            <span
              style={{
                padding: '2px 6px',
                borderRadius: '3px',
                background: 'rgba(248, 243, 230, 0.16)',
                color: '#faf5ea',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.06em',
              }}
            >
              ESC
            </span>
            <Pause size={14} strokeWidth={2.1} aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default GameHUD;
