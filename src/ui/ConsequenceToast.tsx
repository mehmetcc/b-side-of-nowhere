export interface ConsequenceToastProps {
  message: string | null;
}

export function ConsequenceToast({ message }: ConsequenceToastProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      key={message}
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: '112px',
        left: '24px',
        zIndex: 45,
        pointerEvents: 'none',
        maxWidth: '370px',
      }}
    >
      <style>{`
        @keyframes bsnToastSlideIn {
          0% { opacity: 0; transform: translateX(-18px) rotate(-1.5deg); }
          100% { opacity: 1; transform: translateX(0) rotate(-0.6deg); }
        }
        @keyframes bsnMothWingLeft {
          0%, 100% { transform: scaleX(1) rotate(0deg); }
          50% { transform: scaleX(0.76) rotate(-7deg); }
        }
        @keyframes bsnMothWingRight {
          0%, 100% { transform: scaleX(1) rotate(0deg); }
          50% { transform: scaleX(0.76) rotate(7deg); }
        }
        .bsn-consequence-card {
          animation: bsnToastSlideIn 320ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .bsn-moth-left {
          transform-origin: 28px 26px;
          animation: bsnMothWingLeft 1.15s ease-in-out infinite;
        }
        .bsn-moth-right {
          transform-origin: 28px 26px;
          animation: bsnMothWingRight 1.15s ease-in-out infinite;
        }
      `}</style>

      <div
        className="bsn-consequence-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '11px 16px 12px 12px',
          borderRadius: '4px 10px 6px 8px',
          background: 'linear-gradient(145deg, rgba(16, 13, 21, 0.94) 0%, rgba(28, 18, 26, 0.94) 100%)',
          border: '1.5px solid rgba(250, 245, 234, 0.78)',
          boxShadow: '0 10px 26px rgba(0, 0, 0, 0.58), 3px 3px 0 rgba(12, 10, 16, 0.95)',
          backdropFilter: 'blur(6px)',
        }}
      >
        {/* Animated Ink Vinyl-Moth SVG */}
        <svg
          width="52"
          height="48"
          viewBox="0 0 56 52"
          style={{ flexShrink: 0 }}
          aria-hidden="true"
        >
          {/* Left wing */}
          <g className="bsn-moth-left">
            <path
              d="M 27 23 C 19 10, 5 9, 4 21 C 3 28, 12 31, 22 29 C 14 34, 10 41, 18 44 C 24 46, 26 37, 27 31 Z"
              fill="#faf5ea"
              stroke="#141118"
              strokeWidth="1.5"
            />
            <circle cx="15" cy="21" r="4" fill="#141118" />
            <circle cx="15" cy="21" r="1.6" fill="#d94848" />
          </g>

          {/* Right wing */}
          <g className="bsn-moth-right">
            <path
              d="M 29 23 C 37 10, 51 9, 52 21 C 53 28, 44 31, 34 29 C 42 34, 46 41, 38 44 C 32 46, 30 37, 29 31 Z"
              fill="#faf5ea"
              stroke="#141118"
              strokeWidth="1.5"
            />
            <circle cx="41" cy="21" r="4" fill="#141118" />
            <circle cx="41" cy="21" r="1.6" fill="#d94848" />
          </g>

          {/* Vinyl body + spindle head */}
          <circle cx="28" cy="26" r="7.5" fill="#141118" stroke="#f5c26b" strokeWidth="1.2" />
          <circle cx="28" cy="26" r="4.6" fill="none" stroke="rgba(250,245,234,0.45)" strokeWidth="0.7" />
          <circle cx="28" cy="26" r="1.8" fill="#d94848" />
          <ellipse cx="28" cy="36" rx="2.6" ry="7.5" fill="#faf5ea" stroke="#141118" strokeWidth="1.2" />
          {/* Antennae */}
          <path d="M 26 19 Q 22 11 18 9" fill="none" stroke="#f5c26b" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M 30 19 Q 34 11 38 9" fill="none" stroke="#f5c26b" strokeWidth="1.3" strokeLinecap="round" />
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span
            style={{
              fontFamily: "'Caveat', cursive",
              fontSize: '20px',
              fontWeight: 700,
              fontStyle: 'italic',
              lineHeight: 1.05,
              color: '#faf5ea',
              textShadow: '0 1px 4px rgba(0, 0, 0, 0.75)',
            }}
          >
            This action will have consequences...
          </span>
          <span
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '12px',
              fontWeight: 500,
              lineHeight: 1.35,
              color: '#f5c26b',
            }}
          >
            {message}
          </span>
        </div>
      </div>
    </div>
  );
}

export default ConsequenceToast;
