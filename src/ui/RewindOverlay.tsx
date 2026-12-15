import { RotateCcw } from 'lucide-react';
import type { RewindSnapshot } from '../types';

export interface RewindOverlayProps {
  active: boolean;
  intensity: number;
  snapshots: RewindSnapshot[];
  lastRestoredLabel: string | null;
}

export function RewindOverlay({
  active,
  intensity,
  snapshots,
  lastRestoredLabel,
}: RewindOverlayProps) {
  const clampedIntensity = Math.max(0, Math.min(1, intensity));
  const showVhsLayer = active || clampedIntensity > 0.03;
  const vhsOpacity = active ? Math.max(0.65, clampedIntensity) : clampedIntensity;
  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;

  return (
    <>
      <style>{`
        @keyframes bsnSpinRewind {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes bsnVhsJitter {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(-2px, 0.5px); }
          50% { transform: translate(2px, -0.5px); }
          75% { transform: translate(-1px, 0px); }
        }
        @keyframes bsnTrackingSweep {
          0% { transform: translateY(-20vh); }
          100% { transform: translateY(115vh); }
        }
        @keyframes bsnRestoredBanner {
          0% { opacity: 0; transform: translate(-50%, -10px) scale(0.96); }
          12% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          78% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -6px) scale(0.98); }
        }
        .bsn-rewind-reel {
          transform-origin: center;
          animation: bsnSpinRewind 0.65s linear infinite;
        }
      `}</style>

      {showVhsLayer && (
        <div
          aria-live={active ? 'assertive' : 'off'}
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 40,
            opacity: vhsOpacity,
            overflow: 'hidden',
          }}
        >
          {/* Analog chromatic vignette & color wash */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 50%, rgba(28, 16, 40, 0.14) 38%, rgba(220, 38, 92, 0.22) 78%, rgba(16, 185, 224, 0.28) 100%)',
              boxShadow:
                'inset 10px 0 36px rgba(244, 63, 94, 0.35), inset -10px 0 36px rgba(56, 189, 248, 0.35)',
            }}
          />

          {/* Horizontal VHS scanlines */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.05) 0px, rgba(255, 255, 255, 0.05) 1px, rgba(0, 0, 0, 0.24) 2px, rgba(0, 0, 0, 0.24) 4px)',
              opacity: 0.72,
            }}
          />

          {/* Sweeping tracking glitch band */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              height: '44px',
              background:
                'linear-gradient(to bottom, transparent, rgba(248, 243, 230, 0.16) 45%, rgba(56, 189, 248, 0.18) 55%, transparent)',
              animation: 'bsnTrackingSweep 1.35s linear infinite',
            }}
          />

          {active && (
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '28px 34px',
              }}
            >
              {/* Top VHS OSD + Spinning Dual Cassette Reels */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  animation: 'bsnVhsJitter 180ms steps(2) infinite',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '20px',
                    letterSpacing: '0.14em',
                    color: '#faf5ea',
                    textShadow: '-2px 0 rgba(244, 63, 94, 0.9), 2px 0 rgba(56, 189, 248, 0.9)',
                  }}
                >
                  ◄◄ REW // TAPE MEMORY
                </div>

                {/* Spinning Dual Cassette Reels SVG */}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '10px 16px',
                    borderRadius: '8px',
                    background: 'rgba(12, 10, 18, 0.84)',
                    border: '1.5px solid rgba(250, 245, 234, 0.72)',
                    boxShadow:
                      '-2px 0 12px rgba(244, 63, 94, 0.35), 2px 0 12px rgba(56, 189, 248, 0.35)',
                  }}
                >
                  <svg
                    width="116"
                    height="50"
                    viewBox="0 0 116 50"
                    aria-hidden="true"
                  >
                    {/* Cassette shell */}
                    <rect
                      x="2"
                      y="2"
                      width="112"
                      height="46"
                      rx="5"
                      fill="#18141f"
                      stroke="#faf5ea"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="18"
                      y="9"
                      width="80"
                      height="24"
                      rx="3"
                      fill="#272030"
                      stroke="rgba(250,245,234,0.45)"
                      strokeWidth="1"
                    />
                    {/* Left reel */}
                    <g className="bsn-rewind-reel" style={{ transformOrigin: '34px 21px' }}>
                      <circle cx="34" cy="21" r="9" fill="#0f0d14" stroke="#faf5ea" strokeWidth="1.4" />
                      <line x1="34" y1="13" x2="34" y2="29" stroke="#f5c26b" strokeWidth="1.6" />
                      <line x1="26" y1="21" x2="42" y2="21" stroke="#f5c26b" strokeWidth="1.6" />
                    </g>
                    {/* Right reel */}
                    <g className="bsn-rewind-reel" style={{ transformOrigin: '82px 21px' }}>
                      <circle cx="82" cy="21" r="9" fill="#0f0d14" stroke="#faf5ea" strokeWidth="1.4" />
                      <line x1="82" y1="13" x2="82" y2="29" stroke="#f5c26b" strokeWidth="1.6" />
                      <line x1="74" y1="21" x2="90" y2="21" stroke="#f5c26b" strokeWidth="1.6" />
                    </g>
                    {/* Tape window */}
                    <rect x="47" y="16" width="22" height="10" rx="2" fill="#0c0a10" stroke="rgba(250,245,234,0.35)" />
                    <line x1="48" y1="21" x2="68" y2="21" stroke="#fca5a5" strokeWidth="1.4" strokeDasharray="3 2" />
                    {/* Bottom trapezoid */}
                    <path d="M 28 48 L 34 38 L 82 38 L 88 48" fill="none" stroke="rgba(250,245,234,0.5)" strokeWidth="1.2" />
                  </svg>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span
                      style={{
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '12px',
                        color: '#fca5a5',
                        letterSpacing: '0.08em',
                      }}
                    >
                      SIDE B · REWINDING
                    </span>
                    <span
                      style={{
                        fontFamily: "'Inter', sans-serif",
                        fontSize: '11px',
                        color: 'rgba(250, 245, 234, 0.78)',
                      }}
                    >
                      {snapshots.length}{' '}
                      {snapshots.length === 1 ? 'checkpoint' : 'checkpoints'} on spool
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Timeline Tick Marks showing available rewind checkpoints */}
              <div
                style={{
                  alignSelf: 'center',
                  width: 'min(680px, 88vw)',
                  padding: '14px 20px',
                  borderRadius: '8px',
                  background: 'rgba(12, 10, 18, 0.84)',
                  border: '1px solid rgba(250, 245, 234, 0.48)',
                  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.6)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '10px',
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '11px',
                      letterSpacing: '0.1em',
                      color: '#f5c26b',
                      textTransform: 'uppercase',
                    }}
                  >
                    {latestSnapshot
                      ? `Target Checkpoint: ${latestSnapshot.label}`
                      : 'Beginning of Tape'}
                  </span>
                  <span
                    style={{
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '11px',
                      color: 'rgba(250, 245, 234, 0.7)',
                    }}
                  >
                    RELEASE [R] TO LOCK
                  </span>
                </div>

                {/* Tape Track + Tick Marks */}
                <div
                  style={{
                    position: 'relative',
                    height: '26px',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: '2px',
                      background:
                        'linear-gradient(to right, rgba(250,245,234,0.2), rgba(244,63,94,0.85), rgba(56,189,248,0.85))',
                    }}
                  />

                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    {snapshots.length === 0 ? (
                      <span
                        style={{
                          width: '10px',
                          height: '18px',
                          borderRadius: '2px',
                          backgroundColor: '#faf5ea',
                        }}
                      />
                    ) : (
                      snapshots.map((snap, index) => {
                        const isTarget = index === snapshots.length - 1;
                        return (
                          <div
                            key={snap.id}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <span
                              style={{
                                width: isTarget ? '6px' : '3px',
                                height: isTarget ? '22px' : '12px',
                                borderRadius: '2px',
                                backgroundColor: isTarget ? '#fca5a5' : '#faf5ea',
                                boxShadow: isTarget
                                  ? '0 0 12px rgba(248, 113, 113, 0.9)'
                                  : 'none',
                              }}
                              title={snap.label}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Brief fading banner when rewind completes */}
      {!active && lastRestoredLabel && (
        <div
          key={lastRestoredLabel}
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '26px',
            left: '50%',
            zIndex: 42,
            pointerEvents: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            padding: '9px 18px',
            borderRadius: '999px',
            background: 'rgba(15, 13, 20, 0.9)',
            border: '1.5px solid rgba(250, 245, 234, 0.72)',
            color: '#faf5ea',
            boxShadow:
              '0 8px 24px rgba(0, 0, 0, 0.52), -2px 0 10px rgba(244, 63, 94, 0.25), 2px 0 10px rgba(56, 189, 248, 0.25)',
            animation: 'bsnRestoredBanner 3.2s ease forwards',
          }}
        >
          <RotateCcw size={15} color="#fca5a5" aria-hidden="true" />
          <span
            style={{
              fontFamily: "'Special Elite', monospace",
              fontSize: '13px',
              letterSpacing: '0.04em',
            }}
          >
            ↺ Rewound to: <strong style={{ color: '#f5c26b' }}>{lastRestoredLabel}</strong>
          </span>
        </div>
      )}
    </>
  );
}

export default RewindOverlay;
