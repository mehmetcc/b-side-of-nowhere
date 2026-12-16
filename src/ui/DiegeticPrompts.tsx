import type { CSSProperties } from 'react';
import type { HotspotAction, ProjectedHotspot } from '../types';

export interface DiegeticPromptsProps {
  hotspots: ProjectedHotspot[];
  onInteract: (id: string) => void;
}

function getActionVerb(action: HotspotAction, isMomentOfCalm: boolean): string {
  if (isMomentOfCalm) return 'BREATHE';
  return action;
}

function getOrganicTilt(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return ((Math.abs(hash) % 5) - 2) * 0.55;
}

export function DiegeticPrompts({ hotspots, onInteract }: DiegeticPromptsProps) {
  const visibleSpots = hotspots.filter((spot) => spot.visible);

  if (visibleSpots.length === 0) {
    return null;
  }

  return (
    <div className="bsn-chalk-layer" aria-label="Interactive scene prompts">
      <style>{`
        .bsn-chalk-layer {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 20;
          overflow: hidden;
        }

        @keyframes bsnChalkFloat {
          0%, 100% {
            transform: translate(-50%, -100%) rotate(var(--bsn-tilt, 0deg)) translateY(0px);
          }
          50% {
            transform: translate(-50%, -100%) rotate(var(--bsn-tilt, 0deg)) translateY(-3px);
          }
        }

        @keyframes bsnChalkRingPulse {
          0%, 100% { opacity: 0.95; }
          50% { opacity: 0.55; }
        }

        .bsn-chalk-btn {
          position: absolute;
          pointer-events: auto;
          background: transparent;
          border: none;
          padding: 0;
          margin: 0;
          cursor: pointer;
          outline: none;
          width: 220px;
          height: 108px;
          transform: translate(-50%, -100%) rotate(var(--bsn-tilt, 0deg));
          transition: opacity 220ms ease;
        }

        .bsn-chalk-btn.is-nearest {
          animation: bsnChalkFloat 3.4s ease-in-out infinite;
          z-index: 25;
        }

        /* Hand-drawn chalk ring, centered on the 3D anchor. */
        .bsn-chalk-ring {
          position: absolute;
          left: 50%;
          bottom: 0;
          width: 22px;
          height: 22px;
          transform: translate(-50%, 50%);
          overflow: visible;
          pointer-events: none;
          opacity: 0.55;
          transition: opacity 220ms ease, filter 220ms ease;
        }

        .bsn-chalk-btn:focus-visible .bsn-chalk-ring {
          outline: 2px dashed rgba(250, 245, 234, 0.7);
          outline-offset: 5px;
        }

        .bsn-chalk-btn.is-nearest .bsn-chalk-ring,
        .bsn-chalk-btn:hover .bsn-chalk-ring,
        .bsn-chalk-btn:focus-visible .bsn-chalk-ring {
          opacity: 1;
          filter: drop-shadow(0 0 6px rgba(250, 245, 234, 0.55));
        }

        .bsn-chalk-btn.is-nearest .bsn-chalk-ring {
          animation: bsnChalkRingPulse 2.6s ease-in-out infinite;
        }

        /* Curved hand-drawn leader line from ring up to the floating text. */
        .bsn-chalk-leader {
          position: absolute;
          left: 50%;
          bottom: 12px;
          width: 48px;
          height: 54px;
          transform: translateX(-50%);
          overflow: visible;
          pointer-events: none;
          opacity: 0;
          visibility: hidden;
          transition: opacity 200ms ease, visibility 200ms ease;
        }

        /* Crisp floating white chalk text. */
        .bsn-chalk-label {
          position: absolute;
          top: 0;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          pointer-events: none;
          white-space: nowrap;
          opacity: 0;
          visibility: hidden;
          transition: opacity 200ms ease, visibility 200ms ease;
        }

        .bsn-chalk-label-row {
          display: inline-flex;
          align-items: baseline;
          gap: 7px;
        }

        .bsn-chalk-key,
        .bsn-chalk-verb {
          font-family: 'Special Elite', 'Courier New', monospace;
          font-size: 11px;
          line-height: 1;
          letter-spacing: 0.18em;
          text-shadow: 0 2px 8px rgba(0, 0, 0, 0.92);
        }

        .bsn-chalk-key {
          letter-spacing: 0.06em;
        }

        .bsn-chalk-text {
          font-family: 'Caveat', 'Segoe Script', cursive;
          font-size: 25px;
          font-weight: 700;
          line-height: 1;
          letter-spacing: 0.01em;
          color: #faf5ea;
          text-shadow: 0 2px 8px rgba(0, 0, 0, 0.92);
        }

        .bsn-chalk-underline {
          align-self: stretch;
          height: 12px;
          margin-top: 2px;
          overflow: visible;
          pointer-events: none;
        }

        /* Quiet faint label for in-range but non-nearest hotspots. */
        .bsn-chalk-quiet {
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          margin-top: 16px;
          font-family: 'Caveat', cursive;
          font-size: 14px;
          line-height: 1;
          letter-spacing: 0.04em;
          color: #faf5ea;
          opacity: 0.48;
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
          white-space: nowrap;
          pointer-events: none;
          transition: opacity 200ms ease, visibility 200ms ease;
        }

        .bsn-chalk-quiet::after {
          content: attr(data-label);
        }

        .bsn-chalk-btn.is-nearest .bsn-chalk-label,
        .bsn-chalk-btn.is-nearest .bsn-chalk-leader,
        .bsn-chalk-btn:hover .bsn-chalk-label,
        .bsn-chalk-btn:hover .bsn-chalk-leader,
        .bsn-chalk-btn:focus-visible .bsn-chalk-label,
        .bsn-chalk-btn:focus-visible .bsn-chalk-leader {
          opacity: 1;
          visibility: visible;
        }

        .bsn-chalk-btn.is-nearest .bsn-chalk-quiet,
        .bsn-chalk-btn:hover .bsn-chalk-quiet,
        .bsn-chalk-btn:focus-visible .bsn-chalk-quiet {
          opacity: 0;
          visibility: hidden;
        }
      `}</style>

      {visibleSpots.map((spot) => {
        const tilt = getOrganicTilt(spot.id);
        const keyLabel = 'E';
        const verb = getActionVerb(spot.action, spot.isMomentOfCalm);
        const accentColor = spot.isMomentOfCalm
          ? '#f5c26b'
          : spot.isExit
            ? '#93c5fd'
            : '#faf5ea';

        const opacity = spot.isNearest
          ? 1
          : Math.max(0.6, 1 - Math.max(0, spot.distance - 2) * 0.05);

        const buttonStyle: CSSProperties & Record<'--bsn-tilt', string> = {
          left: `${Math.round(spot.screenX)}px`,
          top: `${Math.round(spot.screenY)}px`,
          opacity,
          zIndex: spot.isNearest ? 26 : 21,
          '--bsn-tilt': `${tilt}deg`,
        };

        return (
          <button
            key={spot.id}
            type="button"
            className={`bsn-chalk-btn${spot.isNearest ? ' is-nearest' : ''}${
              spot.isMomentOfCalm ? ' is-calm' : ''
            }`}
            style={buttonStyle}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onInteract(spot.id);
            }}
            aria-label={`${verb}: ${spot.label}`}
          >
            <span className="bsn-chalk-label">
              <span className="bsn-chalk-label-row">
                <span className="bsn-chalk-key" style={{ color: accentColor }}>
                  [{keyLabel}]
                </span>
                <span className="bsn-chalk-verb" style={{ color: accentColor }}>
                  {verb}
                </span>
              </span>
              <span className="bsn-chalk-text">{spot.label}</span>
              <svg
                className="bsn-chalk-underline"
                viewBox="0 0 160 12"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 4 7 Q 42 2, 82 6 T 156 5"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                <path
                  d="M 16 10 Q 75 7, 144 9"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="1.1"
                  strokeLinecap="round"
                  strokeDasharray="5 4"
                  opacity="0.6"
                />
              </svg>
            </span>

            <svg className="bsn-chalk-leader" viewBox="0 0 48 54" aria-hidden="true">
              <path
                d="M 24 52 C 16 40, 32 28, 24 4"
                fill="none"
                stroke={accentColor}
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.85"
              />
              <path
                d="M 24 52 C 30 38, 18 28, 25 6"
                fill="none"
                stroke={accentColor}
                strokeWidth="0.9"
                strokeLinecap="round"
                strokeDasharray="5 5"
                opacity="0.5"
              />
            </svg>

            <svg className="bsn-chalk-ring" viewBox="0 0 22 22" aria-hidden="true">
              <circle
                cx="11"
                cy="11"
                r="8.6"
                fill="none"
                stroke={accentColor}
                strokeWidth="1.5"
                strokeDasharray="6.5 4.5"
                strokeLinecap="round"
              />
              <circle
                cx="11"
                cy="11"
                r="8.6"
                fill="none"
                stroke={accentColor}
                strokeWidth="0.8"
                strokeDasharray="2 6"
                strokeLinecap="round"
                opacity="0.5"
                transform="rotate(-8 11 11)"
              />
            </svg>

            {!spot.isNearest && (
              <span className="bsn-chalk-quiet" data-label={spot.label} aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export default DiegeticPrompts;
