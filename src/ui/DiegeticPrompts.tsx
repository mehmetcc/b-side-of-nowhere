import type { CSSProperties } from 'react';
import {
  ArrowRight,
  Eye,
  Hand,
  Headphones,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import type { HotspotAction, ProjectedHotspot } from '../types';

export interface DiegeticPromptsProps {
  hotspots: ProjectedHotspot[];
  onInteract: (id: string) => void;
}

function renderActionIcon(action: HotspotAction, isMomentOfCalm: boolean, isExit: boolean) {
  const iconProps = { size: 13, strokeWidth: 2.2, 'aria-hidden': true as const };

  if (isMomentOfCalm) {
    return <Sparkles {...iconProps} />;
  }
  if (isExit) {
    return <ArrowRight {...iconProps} />;
  }

  switch (action) {
    case 'LOOK':
      return <Eye {...iconProps} />;
    case 'TALK':
      return <MessageCircle {...iconProps} />;
    case 'USE':
      return <Hand {...iconProps} />;
    case 'LISTEN':
      return <Headphones {...iconProps} />;
    case 'SIT':
      return <Sparkles {...iconProps} />;
  }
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
        @keyframes bsnChalkFloat {
          0%, 100% {
            transform: translate(-50%, -108%) rotate(var(--bsn-tilt, 0deg)) translateY(0px);
          }
          50% {
            transform: translate(-50%, -108%) rotate(var(--bsn-tilt, 0deg)) translateY(-3px);
          }
        }
        @keyframes bsnChalkDraw {
          from {
            stroke-dashoffset: 180;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        .bsn-chalk-layer {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 20;
          overflow: hidden;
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
          transform: translate(-50%, -108%) rotate(var(--bsn-tilt, 0deg));
          transition: opacity 180ms ease, filter 180ms ease, transform 180ms ease;
        }
        .bsn-chalk-btn.is-nearest {
          animation: bsnChalkFloat 2.8s ease-in-out infinite;
          z-index: 25;
        }
        .bsn-chalk-btn:hover .bsn-chalk-card,
        .bsn-chalk-btn:focus-visible .bsn-chalk-card {
          border-color: #faf5ea;
          background: rgba(15, 13, 20, 0.92);
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55), 3px 3px 0 rgba(250, 245, 234, 0.28);
        }
        .bsn-chalk-btn:focus-visible .bsn-chalk-card {
          outline: 2px solid #f5c26b;
          outline-offset: 3px;
        }
        .bsn-chalk-card {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 7px 12px 8px;
          border-radius: 4px 10px 6px 8px;
          background: rgba(15, 13, 20, 0.72);
          border: 1.5px dashed rgba(248, 243, 230, 0.58);
          color: #f8f3e6;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.42), 2px 2px 0 rgba(10, 8, 14, 0.75);
          backdrop-filter: blur(4px);
          white-space: nowrap;
        }
        .bsn-chalk-btn.is-nearest .bsn-chalk-card {
          padding: 8px 14px 10px;
          background: rgba(14, 12, 18, 0.9);
          border: 2px solid #faf5ea;
          box-shadow:
            0 10px 26px rgba(0, 0, 0, 0.62),
            3px 3px 0 rgba(14, 12, 18, 0.95),
            0 0 18px rgba(248, 243, 230, 0.16);
        }
        .bsn-chalk-btn.is-calm.is-nearest .bsn-chalk-card {
          border-color: #f5c26b;
          box-shadow:
            0 10px 28px rgba(0, 0, 0, 0.65),
            3px 3px 0 rgba(14, 12, 18, 0.95),
            0 0 22px rgba(245, 194, 107, 0.28);
        }
        .bsn-chalk-underline {
          position: absolute;
          left: 8px;
          right: 8px;
          bottom: -7px;
          height: 10px;
          width: calc(100% - 16px);
          pointer-events: none;
          overflow: visible;
        }
        .bsn-chalk-underline path {
          stroke-dasharray: 180;
          stroke-dashoffset: 0;
          animation: bsnChalkDraw 380ms ease-out;
        }
      `}</style>

      {visibleSpots.map((spot) => {
        const tilt = getOrganicTilt(spot.id);
        const keyLabel = spot.isMomentOfCalm ? 'SPACE' : 'E';
        const accentColor = spot.isMomentOfCalm
          ? '#f5c26b'
          : spot.isExit
            ? '#93c5fd'
            : '#faf5ea';

        const opacity = spot.isNearest
          ? 1
          : Math.max(0.54, Math.min(0.88, 1 - (spot.distance - 2) * 0.06));

        const buttonStyle: CSSProperties & Record<'--bsn-tilt', string> = {
          left: `${Math.round(spot.screenX)}px`,
          top: `${Math.round(spot.screenY)}px`,
          opacity,
          '--bsn-tilt': `${tilt}deg`,
          zIndex: spot.isNearest ? 26 : 21,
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
            aria-label={`${getActionVerb(spot.action, spot.isMomentOfCalm)}: ${spot.label}`}
          >
            <span className="bsn-chalk-card">
              {spot.isNearest ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: spot.isMomentOfCalm ? '54px' : '24px',
                    height: '22px',
                    padding: '0 6px',
                    borderRadius: '4px',
                    backgroundColor: accentColor,
                    color: '#141118',
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    boxShadow: '1px 1px 0 rgba(0,0,0,0.45)',
                  }}
                >
                  [{keyLabel}]
                </span>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    border: `1.5px solid ${accentColor}`,
                    opacity: 0.85,
                  }}
                  aria-hidden="true"
                />
              )}

              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  color: accentColor,
                  fontFamily: "'Special Elite', monospace",
                  fontSize: spot.isNearest ? '11px' : '10px',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  opacity: 0.94,
                }}
              >
                {renderActionIcon(spot.action, spot.isMomentOfCalm, spot.isExit)}
                <span>{getActionVerb(spot.action, spot.isMomentOfCalm)}</span>
              </span>

              <span
                style={{
                  width: '1px',
                  height: '14px',
                  backgroundColor: 'rgba(248, 243, 230, 0.28)',
                }}
                aria-hidden="true"
              />

              <span
                style={{
                  fontFamily: spot.isNearest ? "'Caveat', cursive" : "'Inter', sans-serif",
                  fontSize: spot.isNearest ? '20px' : '12px',
                  fontWeight: spot.isNearest ? 700 : 500,
                  lineHeight: 1.05,
                  color: '#faf5ea',
                  textShadow: '0 1px 2px rgba(0, 0, 0, 0.85)',
                }}
              >
                {spot.label}
              </span>

              {spot.isNearest && (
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
                    opacity="0.92"
                  />
                  <path
                    d="M 16 10 Q 75 7, 144 9"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    strokeDasharray="5 4"
                    opacity="0.65"
                  />
                </svg>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default DiegeticPrompts;
