import React from 'react';
import { BookOpen, Disc3, Play, RotateCcw, Sliders } from 'lucide-react';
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

  .bson-title-root {
    animation: bsonTitleFloatIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .bson-title-btn {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 13px 18px;
    border: 2px solid rgba(244, 234, 213, 0.72);
    border-radius: 3px;
    background: rgba(20, 16, 17, 0.78);
    color: #f4ead5;
    font-family: 'Special Elite', 'Inter', monospace;
    font-size: 16px;
    letter-spacing: 0.06em;
    text-align: left;
    cursor: pointer;
    box-shadow: 4px 4px 0 rgba(12, 9, 10, 0.85);
    transition:
      transform 160ms ease,
      background-color 160ms ease,
      border-color 160ms ease,
      box-shadow 160ms ease,
      color 160ms ease;
    backdrop-filter: blur(4px);
  }

  .bson-title-btn:hover,
  .bson-title-btn:focus-visible {
    outline: none;
    transform: translate(-2px, -2px);
    background: rgba(34, 26, 25, 0.94);
    border-color: #e8b365;
    color: #fff6e5;
    box-shadow: 6px 6px 0 rgba(12, 9, 10, 0.92);
  }

  .bson-title-btn-primary {
    background: #e8b365;
    border-color: #171314;
    color: #171314;
    font-weight: 700;
    box-shadow: 5px 5px 0 #171314;
  }

  .bson-title-btn-primary:hover,
  .bson-title-btn-primary:focus-visible {
    background: #f2c47d;
    border-color: #171314;
    color: #171314;
    box-shadow: 7px 7px 0 #171314;
  }

  .bson-title-btn-label {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .bson-title-btn-label::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: -3px;
    height: 2px;
    background: currentColor;
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .bson-title-btn:hover .bson-title-btn-label::after,
  .bson-title-btn:focus-visible .bson-title-btn-label::after {
    transform: scaleX(1);
  }

  .bson-title-vinyl-spin {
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

      {/* Left & bottom atmospheric gradient scrim over live 3D Act 1 golden-hour scene */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: [
            'linear-gradient(96deg, rgba(17, 13, 14, 0.90) 0%, rgba(17, 13, 14, 0.72) 34%, rgba(17, 13, 14, 0.24) 64%, rgba(17, 13, 14, 0.0) 100%)',
            'linear-gradient(0deg, rgba(13, 10, 11, 0.92) 0%, rgba(13, 10, 11, 0.45) 22%, rgba(13, 10, 11, 0.0) 50%)',
          ].join(', '),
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
        {/* Tape / broadcast zine stamp */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            alignSelf: 'flex-start',
            padding: '5px 12px',
            marginBottom: '18px',
            background: 'rgba(232, 179, 101, 0.14)',
            border: '1.5px solid rgba(232, 179, 101, 0.58)',
            borderRadius: '2px',
            color: '#e8b365',
            fontFamily: "'Special Elite', monospace",
            fontSize: '12px',
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            transform: 'rotate(-1deg)',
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

        {/* Action buttons */}
        <nav
          aria-label="Main Menu"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '11px',
            width: 'min(320px, 100%)',
          }}
        >
          {hasAutosave && (
            <button
              type="button"
              className="bson-title-btn bson-title-btn-primary"
              onMouseEnter={handleHover}
              onClick={() => triggerAction(onContinue)}
            >
              <span className="bson-title-btn-label">
                <RotateCcw size={17} />
                <span>Continue</span>
              </span>
              <span
                style={{
                  fontFamily: "'Caveat', cursive",
                  fontSize: '16px',
                  opacity: 0.85,
                }}
              >
                Resume tape
              </span>
            </button>
          )}

          <button
            type="button"
            className={`bson-title-btn ${hasAutosave ? '' : 'bson-title-btn-primary'}`}
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onNewGame)}
          >
            <span className="bson-title-btn-label">
              <Play size={17} />
              <span>New Game</span>
            </span>
            <span
              style={{
                fontFamily: "'Caveat', cursive",
                fontSize: '15px',
                opacity: 0.78,
              }}
            >
              Act I · Side A
            </span>
          </button>

          <button
            type="button"
            className="bson-title-btn"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenChapters)}
          >
            <span className="bson-title-btn-label">
              <BookOpen size={17} />
              <span>Chapters</span>
            </span>
            <span
              style={{
                fontFamily: "'Special Elite', monospace",
                fontSize: '12px',
                color: '#d98a2b',
              }}
            >
              5 Acts
            </span>
          </button>

          <button
            type="button"
            className="bson-title-btn"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenJukebox)}
          >
            <span className="bson-title-btn-label">
              <Disc3 size={17} />
              <span>Vinyl Jukebox</span>
            </span>
            <span
              style={{
                fontFamily: "'Special Elite', monospace",
                fontSize: '12px',
                color: '#57a8b5',
              }}
            >
              OST
            </span>
          </button>

          <button
            type="button"
            className="bson-title-btn"
            onMouseEnter={handleHover}
            onClick={() => triggerAction(onOpenSettings)}
          >
            <span className="bson-title-btn-label">
              <Sliders size={17} />
              <span>Settings</span>
            </span>
          </button>
        </nav>
      </div>

      {/* Subtle controls hint strip along the bottom */}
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
          borderTop: '1px solid rgba(244, 234, 213, 0.14)',
          color: 'rgba(244, 234, 213, 0.78)',
          fontFamily: "'Special Elite', monospace",
          fontSize: '12.5px',
          letterSpacing: '0.04em',
          pointerEvents: 'none',
        }}
      >
        <span>
          WASD Move · Drag Orbit · [E] Interact · Hold [R] Rewind · [Tab] Sketchbook
        </span>
        <span
          style={{
            fontFamily: "'Caveat', cursive",
            fontSize: '16px',
            color: 'rgba(232, 179, 101, 0.85)',
          }}
        >
          Play Side B when the town goes quiet.
        </span>
      </footer>
    </div>
  );
};
