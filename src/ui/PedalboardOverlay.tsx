import React, { useEffect } from 'react';
import { Gauge, Radio, Waves, X } from 'lucide-react';

export interface PedalboardOverlayProps {
  state: { fuzz: boolean; chorus: boolean; tremolo: boolean };
  onToggle: (pedal: 'fuzz' | 'chorus' | 'tremolo') => void;
  onClose: () => void;
}

type PedalId = 'fuzz' | 'chorus' | 'tremolo';

interface PedalDef {
  id: PedalId;
  brand: string;
  name: string;
  hint: string;
  led: string;
  face: [string, string, string];
  knobCount: number;
  icon: React.ReactNode;
}

const PEDALS: PedalDef[] = [
  {
    id: 'fuzz',
    brand: 'OVERDRIVE',
    name: 'FUZZ',
    hint: 'Saturated, asymmetric breakup',
    led: '#ff5a63',
    face: ['#5c1519', '#8c2228', '#33090d'],
    knobCount: 3,
    icon: <Gauge size={15} />,
  },
  {
    id: 'chorus',
    brand: '91.7',
    name: 'CHORUS',
    hint: 'Seaside pitch shimmer',
    led: '#57e2f0',
    face: ['#0d3a43', '#1a5b66', '#06242b'],
    knobCount: 2,
    icon: <Radio size={15} />,
  },
  {
    id: 'tremolo',
    brand: 'PIER',
    name: 'TREMOLO',
    hint: 'Lighthouse pulse',
    led: '#ffb84d',
    face: ['#5c3c12', '#8a5c1f', '#382407'],
    knobCount: 2,
    icon: <Waves size={15} />,
  },
];

const PEDALBOARD_STYLES = `
  @keyframes pb-board-enter {
    from { opacity: 0; transform: translateY(14px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes pb-led-pulse {
    0%, 100% { opacity: 1; filter: brightness(1); }
    50% { opacity: 0.72; filter: brightness(1.35); }
  }
  .pb-outer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 34;
    pointer-events: none;
    display: flex;
    justify-content: center;
    padding: 0 16px 18px;
  }
  .pb-board {
    pointer-events: auto;
    position: relative;
    width: min(760px, 100%);
    border-radius: 10px;
    padding: 14px 16px 16px;
    animation: pb-board-enter 0.3s cubic-bezier(0.22, 1, 0.36, 1);
    background:
      repeating-linear-gradient(
        92deg,
        rgba(255, 255, 255, 0.045) 0px,
        rgba(255, 255, 255, 0.045) 1px,
        rgba(0, 0, 0, 0.06) 2px,
        rgba(0, 0, 0, 0.06) 3px
      ),
      linear-gradient(180deg, #5b4630 0%, #4a3826 55%, #3a2b1d 100%);
    border: 1px solid rgba(0, 0, 0, 0.65);
    box-shadow:
      0 18px 46px rgba(8, 5, 10, 0.66),
      0 3px 10px rgba(8, 5, 10, 0.5),
      inset 0 1px 0 rgba(255, 236, 200, 0.22),
      inset 0 -2px 0 rgba(0, 0, 0, 0.4);
  }
  .pb-rail {
    position: absolute;
    left: 0;
    right: 0;
    height: 6px;
    background: linear-gradient(180deg, #8d8576 0%, #6f675a 45%, #3f392f 100%);
    border: 1px solid rgba(0, 0, 0, 0.55);
  }
  .pb-rail--top { top: 0; border-radius: 9px 9px 0 0; }
  .pb-rail--bottom { bottom: 0; border-radius: 0 0 9px 9px; }
  .pb-screw {
    position: absolute;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #d8d2c4 0%, #8a8374 55%, #4c463c 100%);
    box-shadow: 0 1px 1px rgba(0, 0, 0, 0.7), inset 0 -1px 1px rgba(0, 0, 0, 0.5);
  }
  .pb-screw::after {
    content: '';
    position: absolute;
    left: 2px;
    top: 0px;
    width: 1.5px;
    height: 6px;
    background: rgba(20, 16, 12, 0.55);
    transform: rotate(38deg);
  }
  .pb-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 2px 4px 12px;
  }
  .pb-title {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 11px;
    letter-spacing: 0.14em;
    color: #e8d5ae;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  }
  .pb-title strong {
    color: #f4c879;
    font-weight: 400;
  }
  .pb-power {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10px;
    letter-spacing: 0.08em;
    color: #d8c39a;
  }
  .pb-power-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #57e2a0;
    box-shadow: 0 0 8px rgba(87, 226, 160, 0.85);
    animation: pb-led-pulse 2.4s ease-in-out infinite;
  }
  .pb-pedals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }
  .pb-pedal {
    position: relative;
    border: none;
    cursor: pointer;
    text-align: left;
    padding: 0;
    background: transparent;
    -webkit-tap-highlight-color: transparent;
  }
  .pb-enclosure {
    position: relative;
    border-radius: 7px;
    padding: 13px 13px 15px;
    background:
      repeating-linear-gradient(
        100deg,
        rgba(255, 255, 255, 0.05) 0px,
        rgba(255, 255, 255, 0.05) 1px,
        rgba(0, 0, 0, 0.05) 2px,
        rgba(0, 0, 0, 0.05) 3px
      ),
      linear-gradient(160deg, var(--face-1) 0%, var(--face-2) 48%, var(--face-3) 100%);
    border: 1px solid rgba(0, 0, 0, 0.6);
    box-shadow:
      0 5px 12px rgba(0, 0, 0, 0.5),
      inset 0 1px 0 rgba(255, 255, 255, 0.28),
      inset 0 -3px 0 rgba(0, 0, 0, 0.35),
      inset 0 0 0 2px rgba(0, 0, 0, 0.12);
    transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.18s ease;
  }
  .pb-pedal:hover .pb-enclosure {
    filter: brightness(1.08);
    transform: translateY(-1px);
  }
  .pb-pedal:active .pb-enclosure {
    transform: translateY(1px);
  }
  .pb-pedal--engaged .pb-enclosure {
    box-shadow:
      0 5px 14px rgba(0, 0, 0, 0.55),
      inset 0 1px 0 rgba(255, 255, 255, 0.3),
      inset 0 -3px 0 rgba(0, 0, 0, 0.35),
      inset 0 0 0 2px rgba(0, 0, 0, 0.12),
      0 0 0 2px var(--led);
  }
  .pb-led-row {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 10px;
  }
  .pb-led {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #231b1c;
    border: 1px solid rgba(0, 0, 0, 0.7);
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.7);
    transition: background-color 0.15s ease, box-shadow 0.15s ease;
  }
  .pb-pedal--engaged .pb-led {
    background: var(--led);
    box-shadow: 0 0 10px var(--led), 0 0 3px var(--led), inset 0 0 2px rgba(255, 255, 255, 0.7);
    animation: pb-led-pulse 1.6s ease-in-out infinite;
  }
  .pb-led-label {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 9px;
    letter-spacing: 0.1em;
    color: rgba(244, 233, 205, 0.55);
    transition: color 0.15s ease;
  }
  .pb-pedal--engaged .pb-led-label {
    color: #fff3d8;
  }
  .pb-name {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.06em;
    line-height: 1.05;
    color: #f6ecd8;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  }
  .pb-name-row {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .pb-name-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 3px;
    flex-shrink: 0;
    background: rgba(0, 0, 0, 0.28);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: #f4c879;
  }
  .pb-name-sub {
    display: block;
    font-size: 9.5px;
    font-weight: 400;
    letter-spacing: 0.16em;
    color: rgba(244, 233, 205, 0.72);
    margin-top: 2px;
  }
  .pb-hint {
    margin: 8px 0 0;
    font-family: 'Inter', system-ui, sans-serif;
    font-size: 10px;
    line-height: 1.35;
    color: rgba(244, 233, 205, 0.62);
  }
  .pb-controls {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-top: 11px;
  }
  .pb-knobs {
    display: flex;
    gap: 7px;
  }
  .pb-knob {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #e9e2d3 0%, #a89e8b 48%, #5a5246 100%);
    border: 1px solid rgba(0, 0, 0, 0.7);
    box-shadow: 0 2px 3px rgba(0, 0, 0, 0.6), inset 0 1px 1px rgba(255, 255, 255, 0.5);
    position: relative;
  }
  .pb-knob::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 2px;
    width: 2px;
    height: 6px;
    margin-left: -1px;
    border-radius: 1px;
    background: #241d16;
    transform-origin: 50% 100%;
  }
  .pb-footswitch {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    cursor: pointer;
    padding: 0;
    background:
      radial-gradient(circle at 35% 28%, rgba(255, 255, 255, 0.85) 0%, #c9c2b4 22%, #8d8576 60%, #4c463c 100%);
    border: 1px solid rgba(0, 0, 0, 0.75);
    box-shadow:
      0 4px 8px rgba(0, 0, 0, 0.65),
      inset 0 2px 3px rgba(255, 255, 255, 0.75),
      inset 0 -3px 4px rgba(0, 0, 0, 0.4);
    transition: transform 0.1s ease, box-shadow 0.1s ease;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .pb-footswitch:active {
    transform: translateY(2px);
    box-shadow:
      0 2px 3px rgba(0, 0, 0, 0.65),
      inset 0 1px 2px rgba(255, 255, 255, 0.6),
      inset 0 -2px 3px rgba(0, 0, 0, 0.4);
  }
  .pb-pedal--engaged .pb-footswitch {
    box-shadow:
      0 3px 6px rgba(0, 0, 0, 0.6),
      inset 0 2px 3px rgba(255, 255, 255, 0.7),
      inset 0 -2px 3px rgba(0, 0, 0, 0.35),
      0 0 0 3px var(--led);
  }
  .pb-footswitch-ring {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid rgba(30, 25, 22, 0.55);
    background: radial-gradient(circle at 40% 35%, #b7ae9f 0%, #6f675a 100%);
  }
  .pb-pedal--engaged .pb-footswitch-ring {
    background: radial-gradient(circle at 40% 35%, #fff7e4 0%, var(--led) 55%, #7c7a3e 100%);
  }
  .pb-close-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding: 12px 4px 0;
  }
  .pb-close {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 7px 13px;
    border-radius: 4px;
    border: 1px solid rgba(0, 0, 0, 0.6);
    background: linear-gradient(180deg, #3a3329 0%, #2a251d 100%);
    color: #e8d5ae;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10.5px;
    letter-spacing: 0.1em;
    cursor: pointer;
    box-shadow: inset 0 1px 0 rgba(255, 236, 200, 0.16);
    transition: background-color 0.14s ease, transform 0.12s ease;
  }
  .pb-close:hover {
    background: linear-gradient(180deg, #4a4134 0%, #342e24 100%);
    transform: translateY(-1px);
  }
  .pb-close kbd {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 9.5px;
    padding: 1px 5px;
    border-radius: 3px;
    background: #e8b365;
    color: #231b12;
    border: 1px solid rgba(0, 0, 0, 0.5);
  }
  @media (max-width: 560px) {
    .pb-pedals { gap: 9px; }
    .pb-enclosure { padding: 10px 10px 12px; }
    .pb-footswitch { width: 42px; height: 42px; }
    .pb-hint { display: none; }
    .pb-name { font-size: 11.5px; }
  }
`;

export const PedalboardOverlay: React.FC<PedalboardOverlayProps> = ({
  state,
  onToggle,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="pb-outer" role="dialog" aria-label="Guitar Pedalboard">
      <style>{PEDALBOARD_STYLES}</style>

      <div className="pb-board">
        <div className="pb-rail pb-rail--top" />
        <div className="pb-rail pb-rail--bottom" />
        <span className="pb-screw" style={{ top: 10, left: 10 }} />
        <span className="pb-screw" style={{ top: 10, right: 10 }} />
        <span className="pb-screw" style={{ bottom: 10, left: 10 }} />
        <span className="pb-screw" style={{ bottom: 10, right: 10 }} />

        <div className="pb-header">
          <div className="pb-title">
            <strong>THE B-SIDE RIG</strong> — STOMPBOX BOARD
          </div>
          <div className="pb-power">
            <span className="pb-power-dot" />
            <span>9V POWER ON</span>
          </div>
        </div>

        <div className="pb-pedals">
          {PEDALS.map((pedal) => {
            const engaged = state[pedal.id];
            const faceStyle = {
              '--face-1': pedal.face[0],
              '--face-2': pedal.face[1],
              '--face-3': pedal.face[2],
              '--led': pedal.led,
            } as React.CSSProperties;

            return (
              <button
                key={pedal.id}
                type="button"
                className={`pb-pedal ${engaged ? 'pb-pedal--engaged' : ''}`}
                onClick={() => onToggle(pedal.id)}
                aria-pressed={engaged}
                aria-label={`${pedal.brand} ${pedal.name} pedal: ${engaged ? 'on' : 'off'}`}
              >
                <div className="pb-enclosure" style={faceStyle}>
                  <div className="pb-led-row">
                    <span className="pb-led" aria-hidden="true" />
                    <span className="pb-led-label">{engaged ? 'ON' : 'OFF'}</span>
                  </div>

                  <div className="pb-name">
                    <span className="pb-name-row">
                      <span className="pb-name-icon">{pedal.icon}</span>
                      <span>
                        {pedal.brand}
                        <span className="pb-name-sub">{pedal.name}</span>
                      </span>
                    </span>
                  </div>

                  <p className="pb-hint">{pedal.hint}</p>

                  <div className="pb-controls">
                    <div className="pb-knobs" aria-hidden="true">
                      {Array.from({ length: pedal.knobCount }).map((_, i) => (
                        <span key={i} className="pb-knob" />
                      ))}
                    </div>
                    <span className="pb-footswitch" aria-hidden="true">
                      <span className="pb-footswitch-ring" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pb-close-row">
          <button type="button" className="pb-close" onClick={onClose}>
            <X size={13} aria-hidden="true" />
            <span>Close</span>
            <kbd>P</kbd>
            <kbd>ESC</kbd>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PedalboardOverlay;
