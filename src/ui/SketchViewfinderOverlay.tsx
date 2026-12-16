import { Aperture, PenLine, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface SketchViewfinderOverlayProps {
  actTitle: string;
  zoom: number;
  captureFlash: boolean;
  capturedCount: number;
  onAdjustZoom: (delta: number) => void;
  onCapture: () => void;
  onClose: () => void;
}

/**
 * Peyton's [F] Charcoal Sketch Viewfinder — a Life is Strange camera mode,
 * reimagined as Peyton's charcoal sketchbook framing. The whole frame is
 * pointer-transparent so mouse-drag / aim passes straight through to the
 * 3D scene; only the clean bottom controls bar is interactive.
 */

const CROP_INSET = 3.2;
const CROP_ARM = 7.5;
const ZOOM_STEP = 0.15;

const RULE_THIRDS = [33.33, 66.67];
const INTERSECTIONS: Array<[number, number]> = [
  [33.33, 33.33],
  [66.67, 33.33],
  [33.33, 66.67],
  [66.67, 66.67],
];

// Chalk-white hand-sketched corner crop brackets (gentle pencil S-curves).
const CROP_BRACKETS: string[] = [
  // top-left
  `M ${CROP_INSET} ${CROP_INSET + 0.1} C ${CROP_INSET + 2.4} ${CROP_INSET - 0.3} ${CROP_INSET + 4.8} ${CROP_INSET + 0.4} ${CROP_INSET + CROP_ARM} ${CROP_INSET}`,
  `M ${CROP_INSET + 0.1} ${CROP_INSET} C ${CROP_INSET - 0.3} ${CROP_INSET + 2.4} ${CROP_INSET + 0.4} ${CROP_INSET + 4.8} ${CROP_INSET} ${CROP_INSET + CROP_ARM}`,
  // top-right
  `M ${100 - CROP_INSET} ${CROP_INSET + 0.1} C ${100 - CROP_INSET - 2.4} ${CROP_INSET - 0.3} ${100 - CROP_INSET - 4.8} ${CROP_INSET + 0.4} ${100 - CROP_INSET - CROP_ARM} ${CROP_INSET}`,
  `M ${100 - CROP_INSET - 0.1} ${CROP_INSET} C ${100 - CROP_INSET + 0.3} ${CROP_INSET + 2.4} ${100 - CROP_INSET - 0.4} ${CROP_INSET + 4.8} ${100 - CROP_INSET} ${CROP_INSET + CROP_ARM}`,
  // bottom-left
  `M ${CROP_INSET} ${100 - CROP_INSET - 0.1} C ${CROP_INSET + 2.4} ${100 - CROP_INSET + 0.3} ${CROP_INSET + 4.8} ${100 - CROP_INSET - 0.4} ${CROP_INSET + CROP_ARM} ${100 - CROP_INSET}`,
  `M ${CROP_INSET + 0.1} ${100 - CROP_INSET} C ${CROP_INSET - 0.3} ${100 - CROP_INSET - 2.4} ${CROP_INSET + 0.4} ${100 - CROP_INSET - 4.8} ${CROP_INSET} ${100 - CROP_INSET - CROP_ARM}`,
  // bottom-right
  `M ${100 - CROP_INSET} ${100 - CROP_INSET - 0.1} C ${100 - CROP_INSET - 2.4} ${100 - CROP_INSET + 0.3} ${100 - CROP_INSET - 4.8} ${100 - CROP_INSET - 0.4} ${100 - CROP_INSET - CROP_ARM} ${100 - CROP_INSET}`,
  `M ${100 - CROP_INSET - 0.1} ${100 - CROP_INSET} C ${100 - CROP_INSET + 0.3} ${100 - CROP_INSET - 2.4} ${100 - CROP_INSET - 0.4} ${100 - CROP_INSET - 4.8} ${100 - CROP_INSET} ${100 - CROP_INSET - CROP_ARM}`,
];

function formatFocal(zoom: number): string {
  return zoom.toFixed(1);
}

export function SketchViewfinderOverlay({
  actTitle,
  zoom,
  captureFlash,
  capturedCount,
  onAdjustZoom,
  onCapture,
  onClose,
}: SketchViewfinderOverlayProps) {
  return (
    <div
      role="region"
      aria-label="Charcoal sketch viewfinder"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <style>{`
        @keyframes bsnVfFlash {
          0% { opacity: 0; }
          14% { opacity: 0.92; }
          100% { opacity: 0; }
        }
        @keyframes bsnVfFadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .bsn-vf-sketch line,
        .bsn-vf-sketch path,
        .bsn-vf-sketch circle {
          vector-effect: non-scaling-stroke;
        }
        .bsn-vf-flash {
          position: absolute;
          inset: 0;
          pointer-events: none;
          mix-blend-mode: screen;
          background: radial-gradient(
            circle at 50% 48%,
            #fffdf6 0%,
            #f6eeda 46%,
            #ece2cd 74%,
            #e3d7bd 100%
          );
          animation: bsnVfFlash 0.34s ease-out forwards;
        }
        .bsn-vf-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          border-radius: 7px;
          border: 1px solid rgba(250, 244, 235, 0.28);
          background: rgba(250, 244, 235, 0.04);
          color: #f4ecdc;
          font-family: 'Special Elite', 'Courier New', monospace;
          font-size: 12px;
          letter-spacing: 0.04em;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
        }
        .bsn-vf-btn:hover {
          background: rgba(250, 244, 235, 0.12);
          border-color: rgba(250, 244, 235, 0.5);
          transform: translateY(-1px);
        }
        .bsn-vf-btn:active {
          transform: translateY(0);
        }
        .bsn-vf-btn--primary {
          background: #f4ecdc;
          border-color: #f4ecdc;
          color: #1e191c;
          font-weight: 700;
        }
        .bsn-vf-btn--primary:hover {
          background: #fff7e6;
          border-color: #fff7e6;
        }
      `}</style>

      {/* Charcoal-edge vignette framing the sketchbook lens */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 48%, rgba(12, 9, 14, 0) 55%, rgba(12, 9, 14, 0.42) 100%)',
          boxShadow: 'inset 0 0 160px rgba(10, 7, 12, 0.55)',
        }}
      />

      {/* Delicate white-chalk rule-of-thirds grid + hand-sketched crop brackets */}
      <svg
        className="bsn-vf-sketch"
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      >
        {/* Rule-of-thirds chalk hairlines */}
        <g stroke="rgba(250, 244, 235, 0.2)" strokeWidth="1" strokeLinecap="round">
          {RULE_THIRDS.map((x) => (
            <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="100" />
          ))}
          {RULE_THIRDS.map((y) => (
            <line key={`h-${y}`} x1="0" y1={y} x2="100" y2={y} />
          ))}
        </g>

        {/* Chalk crosshair ticks at each rule-of-thirds intersection */}
        <g stroke="rgba(250, 244, 235, 0.5)" strokeWidth="1.1" strokeLinecap="round">
          {INTERSECTIONS.map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <line x1={x - 1.4} y1={y} x2={x + 1.4} y2={y} />
              <line x1={x} y1={y - 1.4} x2={x} y2={y + 1.4} />
            </g>
          ))}
        </g>

        {/* Hand-sketched corner crop brackets */}
        <g fill="none" stroke="rgba(250, 244, 235, 0.85)" strokeWidth="1.6" strokeLinecap="round">
          {CROP_BRACKETS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        {/* Faint ghost pass for a double-stroked pencil feel */}
        <g
          fill="none"
          stroke="rgba(250, 244, 235, 0.28)"
          strokeWidth="1.1"
          strokeLinecap="round"
          transform="translate(0.32 -0.24)"
        >
          {CROP_BRACKETS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      </svg>

      {/* Top-left whisper label */}
      <div
        style={{
          position: 'absolute',
          top: '18px',
          left: '20px',
          display: 'inline-flex',
          alignItems: 'baseline',
          gap: '7px',
          padding: '6px 11px',
          borderRadius: '6px',
          background: 'rgba(15, 13, 19, 0.52)',
          border: '1px dashed rgba(250, 244, 235, 0.2)',
          fontFamily: "'Special Elite', 'Courier New', monospace",
          fontSize: '12px',
          letterSpacing: '0.09em',
          color: 'rgba(244, 236, 220, 0.78)',
          textShadow: '0 0 12px rgba(250, 244, 235, 0.35)',
          animation: 'bsnVfFadeIn 0.3s ease-out',
        }}
      >
        <span style={{ color: '#f4ecdc', fontWeight: 700 }}>CHARCOAL VIEWFINDER</span>
        <span style={{ opacity: 0.55 }}>·</span>
        <span style={{ color: '#e6a64c' }}>{actTitle}</span>
        <span style={{ opacity: 0.55 }}>·</span>
        <span style={{ color: '#f4ecdc' }}>
          {capturedCount} SKETCHED
        </span>
      </div>

      {/* Quick white-cream paper flash */}
      {captureFlash && <div className="bsn-vf-flash" key={capturedCount} aria-hidden="true" />}

      {/* Bottom minimal controls bar */}
      <div
        style={{
          position: 'absolute',
          bottom: '22px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 7,
          pointerEvents: 'auto',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          maxWidth: 'min(760px, 94vw)',
          padding: '10px 14px',
          borderRadius: '12px',
          background: 'rgba(15, 13, 19, 0.82)',
          border: '1px solid rgba(250, 244, 235, 0.22)',
          boxShadow: '0 14px 38px rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          animation: 'bsnVfFadeIn 0.3s ease-out',
        }}
      >
        <button
          type="button"
          className="bsn-vf-btn"
          onClick={() => onAdjustZoom(-ZOOM_STEP)}
          aria-label="Zoom out"
        >
          <ZoomOut size={14} aria-hidden="true" />
          <span>Zoom −</span>
        </button>

        {/* Focal indicator */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 11px',
            borderRadius: '7px',
            border: '1px solid rgba(250, 244, 235, 0.16)',
            background: 'rgba(250, 244, 235, 0.03)',
            fontFamily: "'Special Elite', 'Courier New', monospace",
            fontSize: '12px',
            letterSpacing: '0.06em',
            color: '#f4ecdc',
            minWidth: '86px',
            justifyContent: 'center',
          }}
        >
          <Aperture size={13} color="#e6a64c" aria-hidden="true" />
          <span>
            FOCAL <strong style={{ color: '#e6a64c' }}>{formatFocal(zoom)}</strong>
          </span>
        </span>

        <button
          type="button"
          className="bsn-vf-btn"
          onClick={() => onAdjustZoom(ZOOM_STEP)}
          aria-label="Zoom in"
        >
          <ZoomIn size={14} aria-hidden="true" />
          <span>Zoom +</span>
        </button>

        <span
          aria-hidden="true"
          style={{
            width: '1px',
            height: '24px',
            margin: '0 4px',
            background: 'rgba(250, 244, 235, 0.18)',
          }}
        />

        <button type="button" className="bsn-vf-btn bsn-vf-btn--primary" onClick={onCapture}>
          <PenLine size={14} aria-hidden="true" />
          <span>[SPACE / CLICK] Draw Sketch</span>
        </button>

        <button type="button" className="bsn-vf-btn" onClick={onClose} aria-label="Put sketchbook away">
          <X size={14} aria-hidden="true" />
          <span>[F / ESC] Put Sketchbook Away</span>
        </button>
      </div>
    </div>
  );
}

export default SketchViewfinderOverlay;
