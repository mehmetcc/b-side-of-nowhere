import React, { useCallback, useEffect, useRef } from 'react';
import { Disc3 } from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import type { ActId } from '../types';

export interface ActTransitionCardProps {
  act: ActId;
  title: string;
  subtitle: string;
  epigraph: string;
  onDismiss: () => void;
}

const ROMAN_ACTS: Record<ActId, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
};

const ACT_CARD_ACCENTS: Record<ActId, { primary: string; glow: string; side: string }> = {
  1: {
    primary: '#e8b365',
    glow: 'rgba(217, 138, 43, 0.22)',
    side: 'SIDE A · GOLDEN HOUR',
  },
  2: {
    primary: '#5bc0cb',
    glow: 'rgba(91, 192, 203, 0.2)',
    side: 'SIDE A · NEON STATIC',
  },
  3: {
    primary: '#8aa4d6',
    glow: 'rgba(138, 164, 214, 0.22)',
    side: 'SIDE B · COASTAL RAIN',
  },
  4: {
    primary: '#e05860',
    glow: 'rgba(201, 59, 66, 0.24)',
    side: 'SIDE B · RED SAFELIGHT',
  },
  5: {
    primary: '#f0be74',
    glow: 'rgba(232, 179, 101, 0.25)',
    side: 'HIDDEN TRACK · STORM ROOFTOP',
  },
};

const TRANSITION_STYLES = `
  @keyframes bsonInkCardFadeIn {
    0% {
      opacity: 0;
    }
    100% {
      opacity: 1;
    }
  }

  @keyframes bsonInkCardRise {
    0% {
      opacity: 0;
      transform: translateY(18px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes bsonPromptPulse {
    0%, 100% {
      opacity: 0.55;
    }
    50% {
      opacity: 1;
    }
  }

  .bson-actcard-backdrop {
    animation: bsonInkCardFadeIn 0.75s ease-out both;
  }

  .bson-actcard-body {
    animation: bsonInkCardRise 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.14s both;
  }

  .bson-actcard-prompt {
    animation: bsonPromptPulse 2.4s ease-in-out infinite;
  }
`;

export const ActTransitionCard: React.FC<ActTransitionCardProps> = ({
  act,
  title,
  subtitle,
  epigraph,
  onDismiss,
}) => {
  const dismissedRef = useRef(false);
  const accent = ACT_CARD_ACCENTS[act];

  const triggerDismiss = useCallback((): void => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    void audioEngine.unlock();
    audioEngine.playSfx('page_turn');
    onDismiss();
  }, [onDismiss]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerDismiss]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Act ${act}: ${title}. Click or press Space or Enter to begin.`}
      className="bson-actcard-backdrop"
      onClick={triggerDismiss}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 24px',
        cursor: 'pointer',
        userSelect: 'none',
        background: `
          radial-gradient(ellipse at 50% 44%, ${accent.glow} 0%, rgba(15, 12, 13, 0.94) 60%, #090708 100%)
        `,
        color: '#f4ead5',
      }}
    >
      <style>{TRANSITION_STYLES}</style>

      {/* Painterly ink frame lines */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '20px',
          border: '1px solid rgba(244, 234, 213, 0.14)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="bson-actcard-body"
        style={{
          position: 'relative',
          maxWidth: '720px',
          width: '100%',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {/* Act badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 14px',
            border: `1.5px solid ${accent.primary}`,
            borderRadius: '2px',
            background: 'rgba(18, 14, 15, 0.72)',
            color: accent.primary,
            fontFamily: "'Special Elite', monospace",
            fontSize: '13px',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            marginBottom: '20px',
          }}
        >
          <Disc3 size={14} />
          <span>
            ACT {ROMAN_ACTS[act]} · {accent.side}
          </span>
        </div>

        {/* Act Title */}
        <h1
          style={{
            margin: 0,
            fontFamily: "'Permanent Marker', 'Caveat', cursive",
            fontSize: 'clamp(36px, 5.8vw, 64px)',
            lineHeight: 1.06,
            color: '#f6ebd4',
            textShadow: '4px 5px 0 #0a0809',
            transform: 'rotate(-0.8deg)',
          }}
        >
          {title}
        </h1>

        {/* Subtitle */}
        <p
          style={{
            margin: '12px 0 0',
            fontFamily: "'Special Elite', monospace",
            fontSize: 'clamp(14px, 1.8vw, 17px)',
            letterSpacing: '0.07em',
            color: accent.primary,
          }}
        >
          {subtitle}
        </p>

        {/* Ink rule divider */}
        <svg
          aria-hidden="true"
          viewBox="0 0 280 14"
          style={{
            width: '240px',
            height: '14px',
            margin: '26px 0 22px',
          }}
        >
          <path
            d="M4 7 Q 70 2, 140 7 T 276 7"
            fill="none"
            stroke="rgba(244, 234, 213, 0.42)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>

        {/* Poetic rock epigraph */}
        <blockquote
          style={{
            margin: 0,
            maxWidth: '600px',
            fontFamily: "'Caveat', cursive",
            fontSize: 'clamp(24px, 2.8vw, 31px)',
            lineHeight: 1.32,
            color: '#e5d8bf',
            textShadow: '0 2px 12px rgba(0, 0, 0, 0.7)',
          }}
        >
          {epigraph}
        </blockquote>
      </div>

      {/* Dismiss prompt */}
      <div
        className="bson-actcard-prompt"
        style={{
          position: 'absolute',
          bottom: '34px',
          fontFamily: "'Special Elite', monospace",
          fontSize: '13px',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'rgba(244, 234, 213, 0.8)',
        }}
      >
        Click anywhere or press Space / Enter to begin
      </div>
    </div>
  );
};
