import { Disc3, Sparkles } from 'lucide-react';
import { TRACK_CATALOG } from '../audio/tracks';
import type { MomentOfCalmScript } from '../types';

export interface MomentOfCalmOverlayProps {
  script: MomentOfCalmScript | null;
  elapsedSeconds: number;
  onExit: () => void;
}

interface ActiveLineState {
  index: number;
  text: string;
  opacity: number;
}

function getTimedLine(script: MomentOfCalmScript, elapsedSeconds: number): ActiveLineState | null {
  const { lines, durationSeconds } = script;
  if (lines.length === 0) {
    return null;
  }

  const leadIn = 0.45;
  const effectiveDuration = Math.max(lines.length * 2, durationSeconds - leadIn);
  const segmentLength = effectiveDuration / lines.length;
  const t = Math.max(0, elapsedSeconds - leadIn);

  const rawIndex = Math.floor(t / segmentLength);
  const index = Math.min(lines.length - 1, Math.max(0, rawIndex));
  const localTime = t - index * segmentLength;
  const isFinalLine = index === lines.length - 1;

  const fadeInSeconds = Math.min(1.0, segmentLength * 0.28);
  const fadeOutSeconds = Math.min(0.9, segmentLength * 0.25);

  let opacity = 1;
  if (elapsedSeconds < leadIn) {
    opacity = Math.max(0, elapsedSeconds / leadIn) * 0.25;
  } else if (localTime < fadeInSeconds) {
    opacity = Math.max(0, Math.min(1, localTime / fadeInSeconds));
  } else if (!isFinalLine && localTime > segmentLength - fadeOutSeconds) {
    opacity = Math.max(0, Math.min(1, (segmentLength - localTime) / fadeOutSeconds));
  } else if (isFinalLine && elapsedSeconds > durationSeconds) {
    opacity = 0.92;
  }

  return {
    index,
    text: lines[index],
    opacity,
  };
}

export function MomentOfCalmOverlay({
  script,
  elapsedSeconds,
  onExit,
}: MomentOfCalmOverlayProps) {
  if (!script) {
    return null;
  }

  const track = TRACK_CATALOG[script.trackId];
  const activeLine = getTimedLine(script, elapsedSeconds);
  const progress = Math.max(0, Math.min(1, elapsedSeconds / Math.max(1, script.durationSeconds)));
  const isComplete = elapsedSeconds >= script.durationSeconds;

  return (
    <div
      role="dialog"
      aria-label={`Moment of Calm: ${script.title}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 35,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <style>{`
        @keyframes bsnLetterboxTop {
          from { transform: translateY(-100%); }
          to { transform: translateY(0); }
        }
        @keyframes bsnLetterboxBottom {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        @keyframes bsnSpinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .bsn-calm-bar-top {
          height: clamp(68px, 12.8vh, 136px);
          background: #07060a;
          border-bottom: 1px solid rgba(250, 245, 234, 0.14);
          animation: bsnLetterboxTop 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .bsn-calm-bar-bottom {
          height: clamp(68px, 12.8vh, 136px);
          background: #07060a;
          border-top: 1px solid rgba(250, 245, 234, 0.14);
          animation: bsnLetterboxBottom 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .bsn-calm-stand-btn {
          pointer-events: auto;
          cursor: pointer;
          transition: transform 160ms ease, background-color 160ms ease, border-color 160ms ease;
        }
        .bsn-calm-stand-btn:hover {
          transform: translateY(-1px);
          border-color: #faf5ea;
          background: rgba(250, 245, 234, 0.14);
        }
        .bsn-calm-stand-btn:focus-visible {
          outline: 2px solid #f5c26b;
          outline-offset: 3px;
        }
      `}</style>

      {/* Top 2.39:1 Letterbox Bar */}
      <div
        className="bsn-calm-bar-top"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 28px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Sparkles size={15} color="#f5c26b" aria-hidden="true" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span
              style={{
                fontFamily: "'Special Elite', monospace",
                fontSize: '10px',
                letterSpacing: '0.14em',
                color: '#f5c26b',
                textTransform: 'uppercase',
              }}
            >
              Moment of Calm
            </span>
            <span
              style={{
                fontFamily: "'Caveat', cursive",
                fontSize: '21px',
                fontWeight: 700,
                color: '#faf5ea',
                lineHeight: 1.05,
              }}
            >
              {script.title}
            </span>
          </div>
        </div>

        {/* Current Track Badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '7px 14px',
            borderRadius: '999px',
            background: 'rgba(250, 245, 234, 0.06)',
            border: '1px solid rgba(245, 194, 107, 0.34)',
          }}
        >
          <Disc3
            size={16}
            color="#f5c26b"
            style={{ animation: 'bsnSpinSlow 6s linear infinite' }}
            aria-hidden="true"
          />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
            <span
              style={{
                fontFamily: "'Inter', sans-serif",
                fontSize: '12px',
                fontWeight: 600,
                color: '#faf5ea',
              }}
            >
              {track.title}
            </span>
            <span
              style={{
                fontFamily: "'Special Elite', monospace",
                fontSize: '10px',
                color: 'rgba(250, 245, 234, 0.68)',
              }}
            >
              {track.artist} · {track.bpm} BPM
            </span>
          </div>
        </div>
      </div>

      {/* Center / Lower-Third Poetic Monologue Area */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          alignItems: 'center',
          padding: '24px 32px 28px',
        }}
      >
        {activeLine && (
          <div
            style={{
              maxWidth: '760px',
              width: '100%',
              padding: '18px 26px',
              borderRadius: '10px',
              background:
                'radial-gradient(ellipse at center, rgba(9, 8, 14, 0.72) 0%, rgba(9, 8, 14, 0.42) 72%, rgba(9, 8, 14, 0) 100%)',
              textAlign: 'center',
              opacity: activeLine.opacity,
              transition: 'opacity 220ms linear',
            }}
          >
            <p
              style={{
                margin: 0,
                fontFamily: "'Caveat', cursive",
                fontSize: 'clamp(22px, 2.4vw, 29px)',
                fontWeight: 500,
                lineHeight: 1.32,
                color: '#faf5ea',
                textShadow: '0 2px 10px rgba(0, 0, 0, 0.92)',
              }}
            >
              “{activeLine.text}”
            </p>
          </div>
        )}
      </div>

      {/* Bottom 2.39:1 Letterbox Bar */}
      <div
        className="bsn-calm-bar-bottom"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 28px',
          gap: '16px',
        }}
      >
        {/* Line progress dots + whisper bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} aria-hidden="true">
            {script.lines.map((_, idx) => {
              const isCurrent = activeLine?.index === idx;
              const isPast = activeLine ? idx < activeLine.index : false;
              return (
                <span
                  key={idx}
                  style={{
                    width: isCurrent ? '16px' : '6px',
                    height: '6px',
                    borderRadius: '999px',
                    backgroundColor: isCurrent
                      ? '#f5c26b'
                      : isPast
                        ? 'rgba(250, 245, 234, 0.55)'
                        : 'rgba(250, 245, 234, 0.22)',
                    transition: 'width 260ms ease, background-color 260ms ease',
                  }}
                />
              );
            })}
          </div>
          <div
            style={{
              width: '84px',
              height: '2px',
              background: 'rgba(250, 245, 234, 0.16)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
            aria-hidden="true"
          >
            <div
              style={{
                width: `${Math.round(progress * 100)}%`,
                height: '100%',
                background: '#f5c26b',
                transition: 'width 200ms linear',
              }}
            />
          </div>
        </div>

        <button
          type="button"
          className="bsn-calm-stand-btn"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onExit();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            padding: '9px 16px',
            borderRadius: '6px',
            background: isComplete
              ? 'rgba(245, 194, 107, 0.16)'
              : 'rgba(250, 245, 234, 0.08)',
            border: isComplete
              ? '1.5px solid #f5c26b'
              : '1.5px solid rgba(250, 245, 234, 0.45)',
            color: '#faf5ea',
            fontFamily: "'Inter', sans-serif",
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          <span
            style={{
              padding: '2px 7px',
              borderRadius: '3px',
              backgroundColor: isComplete ? '#f5c26b' : '#faf5ea',
              color: '#0b090f',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.07em',
            }}
          >
            SPACE
          </span>
          <span>Stand Up</span>
        </button>
      </div>
    </div>
  );
}

export default MomentOfCalmOverlay;
