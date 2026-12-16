import React from 'react';
import { Disc3 } from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';

export interface TitleScreenProps {
  hasAutosave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenChapters: () => void;
  onOpenJukebox: () => void;
  onOpenSettings: () => void;
}

const TITLE_STYLES = `
  @keyframes bsonTitleFloatIn {
    0% {
      opacity: 0;
      transform: translateY(16px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes bsonVinylSpinSlow {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  @keyframes bsonMarkerSpin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  .bson-title-root {
    animation: bsonTitleFloatIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .bson-title-link {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    width: 100%;
    padding: 5px 0;
    background: transparent;
    border: none;
    color: #f4ead5;
    font-family: 'Special Elite', 'Inter', monospace;
    font-size: 19px;
    letter-spacing: 0.05em;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color 180ms ease;
  }

  .bson-title-link:hover,
  .bson-title-link:focus-visible {
    outline: none;
    color: #fff6e5;
  }

  .bson-title-link-primary {
    font-size: 21px;
  }

  .bson-title-link-primary .bson-title-text {
    color: #f2c47d;
  }

  .bson-title-link-label {
    display: inline-flex;
    align-items: center;
    gap: 11px;
  }

  .bson-title-marker {
    display: inline-flex;
    align-items: center;
    color: rgba(232, 179, 101, 0.48);
    transform-box: fill-box;
    transform-origin: center;
    transition: color 200ms ease;
  }

  .bson-title-link:hover .bson-title-marker,
  .bson-title-link:focus-visible .bson-title-marker {
    color: #e8b365;
    animation: bsonMarkerSpin 1.8s linear infinite;
  }

  .bson-title-text {
    position: relative;
  }

  .bson-title-text::after {
    content: '';
    position: absolute;
    left: -2px;
    right: -2px;
    bottom: -5px;
    height: 7px;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 10' preserveAspectRatio='none'%3E%3Cpath d='M2 6.5 C 46 2, 98 9, 146 3.5 S 192 5, 198 6' fill='none' stroke='%23e8b365' stroke-width='3.2' stroke-linecap='round'/%3E%3Cpath d='M12 8.5 C 62 5, 118 9.5, 182 5.5' fill='none' stroke='%23e8b365' stroke-width='1.4' stroke-linecap='round' opacity='0.5'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: left bottom;
    background-size: 100% 100%;
    clip-path: inset(0 100% 0 0);
    filter: drop-shadow(0 0 3px rgba(232, 179, 101, 0.35));
    transition: clip-path 240ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .bson-title-link:hover .bson-title-text::after,
  .bson-title-link:focus-visible .bson-title-text::after {
    clip-path: inset(0 0 0 0);
  }

  .bson-title-link-hint {
    font-family: 'Caveat', cursive;
    font-size: 16px;
    letter-spacing: 0;
    color: rgba(223, 210, 186, 0.72);
    transition: color 180ms ease;
  }

  .bson-title-link:hover .bson-title-link-hint,
  .bson-title-link:focus-visible .bson-title-link-hint {
    color: rgba(223, 210, 186, 0.95);
  }

  .bson-title-vinyl-spin {
    transform-box: fill-box;
    transform-origin: center;
    animation: bsonVinylSpinSlow 14s linear infinite;
  }
`;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasAutosave,
  onNewGame,
  onContinue,
  onOpenChapters,
  onOpenJukebox,
  onOpenSettings,
}) => {
  const handleHover = (): void => {
    audioEngine.playSfx('chalk_hover');
  };

  const triggerAction = (fn: () => void): void => {
    void audioEngine.unlock();
    audioEngine.playSfx('ink_click');
    fn();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
    >
      <style>{TITLE_STYLES}</style>

      {/* Warm left-side film gradient scrim over the live golden-hour Act 1 viewport */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(90deg, rgba(14,10,10,0.72) 0%, rgba(14,10,10,0.34) 48%, transparent 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Main left column */}
      <div
        className="bson-title-root"
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '44px clamp(24px, 5vw, 68px) 20px',
          maxWidth: '520px',
          pointerEvents: 'auto',
        }}
      >
        {/* Broadcast zine stamp */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            alignSelf: 'flex-start',
            marginBottom: '18px',
            color: '#e8b365',
            fontFamily: "'Special Elite', monospace",
            fontSize: '12px',
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            transform: 'rotate(-0.6deg)',
            textShadow: '0 2px 8px rgba(0, 0, 0, 0.6)',
          }}
        >
          <Disc3 size={14} className="bson-title-vinyl-spin" />
          <span>KPINE 91.7 FM · Pinehaven, OR</span>
        </div>

        {/* Expressive hand-lettered game title */}
        <h1
          style={{
            margin: 0,
            fontFamily: "'Permanent Marker', 'Caveat', cursive",
            fontSize: 'clamp(42px, 5.8vw, 72px)',
            lineHeight: 0.96,
            letterSpacing: '0.02em',
            color: '#f6ebd4',
            textShadow: '4px 5px 0 #140f10, 0 0 28px rgba(232, 179, 101, 0.25)',
            transform: 'rotate(-1.4deg)',
            transformOrigin: 'left center',
          }}
        >
          B-SIDE OF NOWHERE
        </h1>

        {/* Hand-drawn ink underline SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 18"
          style={{
            width: 'min(330px, 84%)',
            height: '16px',
            marginTop: '6px',
            marginBottom: '12px',
            overflow: 'visible',
          }}
        >
          <path
            d="M4 10 C 82 3, 210 15, 354 6"
            fill="none"
            stroke="#e8b365"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M16 14 C 110 9, 225 16, 330 11"
            fill="none"
            stroke="#57a8b5"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.82"
          />
        </svg>

        {/* Poetic subtitle */}
        <p
          style={{
            margin: '0 0 28px',
            fontFamily: "'Caveat', cursive",
            fontSize: 'clamp(22px, 2.4vw, 28px)',
            lineHeight: 1.2,
            color: '#dfd2ba',
            textShadow: '0 2px 10px rgba(0, 0, 0, 0.75)',
          }}
        >
          &ldquo;Five Acts of Static, Vinyl &amp; Things We Never Said&rdquo;
        </p>

        {/* Borderless menu links */}
        <nav
          aria-label="Main Menu"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            width: 'min(340px, 100%)',
          }}
        >
          {hasAutosave && (
            <button
              type="button"
              className="bson-title-link bson-title-link-primary"
              onMouseEnter={handleHover}
              onClick={() => triggerAction(onContinue)}
            >
              <span className="bson-title-link-label">
                <span className="bson-title-marker" aria-hidden="true">
                  <Disc3 size={16} />
                </span>
                <span className="bson-title-text">Continue</span>
              </span>
              <span className="bson-title-link-hint">Resume tape</span>
            </button>
          )}

          <button
            type="button"
            className={`bson-title-link ${hasAutosave ? '' : 'bson-title-link-primary'}`}
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onNewGame)}
          >
            <span className="bson-title-link-label">
              <span className="bson-title-marker" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <span className="bson-title-text">New Game</span>
            </span>
            <span className="bson-title-link-hint">Act I · Side A</span>
          </button>

          <button
            type="button"
            className="bson-title-link"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenChapters)}
          >
            <span className="bson-title-link-label">
              <span className="bson-title-marker" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <span className="bson-title-text">Chapters</span>
            </span>
            <span className="bson-title-link-hint">5 Acts</span>
          </button>

          <button
            type="button"
            className="bson-title-link"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenJukebox)}
          >
            <span className="bson-title-link-label">
              <span className="bson-title-marker" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <span className="bson-title-text">Walkman Crate</span>
            </span>
            <span className="bson-title-link-hint">OST</span>
          </button>

          <button
            type="button"
            className="bson-title-link"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenSettings)}
          >
            <span className="bson-title-link-label">
              <span className="bson-title-marker" aria-hidden="true">
                <Disc3 size={16} />
              </span>
              <span className="bson-title-text">Settings</span>
            </span>
          </button>
        </nav>
      </div>

      {/* Whisper-light cinema keybind legend */}
      <footer
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '14px clamp(24px, 5vw, 68px) 20px',
          borderTop: '1px solid rgba(244, 234, 213, 0.10)',
          color: 'rgba(244, 234, 213, 0.62)',
          fontFamily: "'Special Elite', monospace",
          fontSize: '12.5px',
          letterSpacing: '0.04em',
          pointerEvents: 'none',
        }}
      >
        <span>
          WASD Move · Q/C Orbit · E Interact · Hold R Rewind · F Sketch · P Pedalboard · Tab Journal
        </span>
        <span
          style={{
            fontFamily: "'Caveat', cursive",
            fontSize: '16px',
            color: 'rgba(232, 179, 101, 0.72)',
          }}
        >
          Play Side B when the town goes quiet.
        </span>
      </footer>
    </div>
  );
};
