import React, { useEffect } from 'react';
import { ArrowLeft, Disc3, Play, Radio, X } from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { TRACK_CATALOG } from '../audio/tracks';
import { getActScript } from '../story/acts';
import type { ActId } from '../types';

export interface ChapterSelectProps {
  onSelectAct: (act: ActId) => void;
  onClose: () => void;
}

interface ActVisualTheme {
  roman: string;
  sideLabel: string;
  gradient: string;
  accent: string;
  tilt: string;
  locationTag: string;
}

const ACT_IDS: ActId[] = [1, 2, 3, 4, 5];

const ACT_THEMES: Record<ActId, ActVisualTheme> = {
  1: {
    roman: 'I',
    sideLabel: 'SIDE A · TRACK 01',
    gradient: 'linear-gradient(135deg, #683c24 0%, #d98a2b 58%, #f0c27b 100%)',
    accent: '#e8b365',
    tilt: '-1.1deg',
    locationTag: 'Mercer Driveway · 5:40 PM',
  },
  2: {
    roman: 'II',
    sideLabel: 'SIDE A · TRACK 02',
    gradient: 'linear-gradient(135deg, #1f172b 0%, #40325c 52%, #57a8b5 100%)',
    accent: '#5bc0cb',
    tilt: '0.8deg',
    locationTag: 'The Static Room · 9:30 PM',
  },
  3: {
    roman: 'III',
    sideLabel: 'SIDE B · TRACK 03',
    gradient: 'linear-gradient(135deg, #141c2b 0%, #233b4d 58%, #57a8b5 100%)',
    accent: '#8aa4d6',
    tilt: '-0.7deg',
    locationTag: 'Pinehaven Pier · 11:15 PM',
  },
  4: {
    roman: 'IV',
    sideLabel: 'SIDE B · TRACK 04',
    gradient: 'linear-gradient(135deg, #2b1015 0%, #7d1f29 58%, #c93b42 100%)',
    accent: '#e3646b',
    tilt: '1.1deg',
    locationTag: 'KPINE 91.7 FM · 12:45 AM',
  },
  5: {
    roman: 'V',
    sideLabel: 'HIDDEN TRACK · FINALE',
    gradient: 'linear-gradient(135deg, #181a24 0%, #373046 52%, #d98a2b 100%)',
    accent: '#f0be74',
    tilt: '-0.9deg',
    locationTag: 'Memory Corridor → Rooftop',
  },
};

const CHAPTER_STYLES = `
  .bson-chapter-card {
    position: relative;
    display: flex;
    flex-direction: column;
    background: #f4ead5;
    color: #171314;
    border: 2.5px solid #171314;
    border-radius: 3px;
    padding: 12px 12px 16px;
    box-shadow: 6px 7px 0 #0b090a;
    text-align: left;
    cursor: pointer;
    transition:
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1),
      border-color 180ms ease;
  }

  .bson-chapter-card:hover,
  .bson-chapter-card:focus-visible {
    outline: none;
    transform: rotate(0deg) translateY(-6px) scale(1.015) !important;
    box-shadow: 10px 12px 0 #0b090a;
    border-color: #d98a2b;
  }

  .bson-chapter-play-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: #171314;
    color: #f4ead5;
    border-radius: 2px;
    font-family: 'Special Elite', monospace;
    font-size: 12px;
    letter-spacing: 0.05em;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .bson-chapter-card:hover .bson-chapter-play-pill,
  .bson-chapter-card:focus-visible .bson-chapter-play-pill {
    background: #d98a2b;
    color: #171314;
  }
`;

export const ChapterSelect: React.FC<ChapterSelectProps> = ({ onSelectAct, onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioEngine.playSfx('ink_click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chapter Select"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 55,
        display: 'flex',
        flexDirection: 'column',
        background:
          'radial-gradient(circle at 20% 15%, rgba(217, 138, 43, 0.16), transparent 45%), radial-gradient(circle at 80% 80%, rgba(87, 168, 181, 0.14), transparent 48%), rgba(14, 11, 12, 0.92)',
        backdropFilter: 'blur(7px)',
        overflowY: 'auto',
      }}
    >
      <style>{CHAPTER_STYLES}</style>

      {/* Header bar */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          padding: '22px clamp(20px, 4vw, 56px) 16px',
          borderBottom: '1px solid rgba(244, 234, 213, 0.14)',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontFamily: "'Special Elite', monospace",
              fontSize: '12px',
              letterSpacing: '0.14em',
              color: '#e8b365',
              textTransform: 'uppercase',
            }}
          >
            <Radio size={14} />
            <span>Tape Anthology · Five Acts</span>
          </div>
          <h2
            style={{
              margin: '4px 0 0',
              fontFamily: "'Permanent Marker', cursive",
              fontSize: 'clamp(28px, 3.6vw, 40px)',
              color: '#f4ead5',
              lineHeight: 1.05,
            }}
          >
            Chapter Select
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            audioEngine.playSfx('ink_click');
            onClose();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            background: '#f4ead5',
            color: '#171314',
            border: '2px solid #171314',
            borderRadius: '3px',
            fontFamily: "'Special Elite', monospace",
            fontSize: '14px',
            cursor: 'pointer',
            boxShadow: '4px 4px 0 #090708',
          }}
        >
          <ArrowLeft size={15} />
          <span>Back</span>
          <X size={14} />
        </button>
      </header>

      {/* Polaroid / Cassette Grid */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))',
          gap: '26px',
          padding: '28px clamp(20px, 4vw, 56px) 44px',
          alignItems: 'stretch',
        }}
      >
        {ACT_IDS.map((actId) => {
          const script = getActScript(actId);
          const theme = ACT_THEMES[actId];
          const track = TRACK_CATALOG[script.defaultTrack];

          return (
            <button
              key={actId}
              type="button"
              className="bson-chapter-card"
              style={{ transform: `rotate(${theme.tilt})` }}
              onMouseEnter={() => audioEngine.playSfx('chalk_hover')}
              onClick={() => {
                void audioEngine.unlock();
                audioEngine.playSfx('walkman_click');
                onSelectAct(actId);
              }}
            >
              {/* Masking tape strip across top edge */}
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: '-10px',
                  left: '50%',
                  transform: 'translateX(-50%) rotate(-1.5deg)',
                  width: '84px',
                  height: '20px',
                  background: 'rgba(232, 206, 152, 0.85)',
                  border: '1px solid rgba(23, 19, 20, 0.28)',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.18)',
                }}
              />

              {/* Polaroid / cassette artwork frame */}
              <div
                style={{
                  position: 'relative',
                  height: '132px',
                  border: '2px solid #171314',
                  borderRadius: '2px',
                  background: theme.gradient,
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  overflow: 'hidden',
                }}
              >
                {/* Cassette spool circles backdrop */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 220 90"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0.22,
                  }}
                >
                  <circle cx="64" cy="48" r="24" fill="none" stroke="#f4ead5" strokeWidth="2.5" />
                  <circle cx="64" cy="48" r="8" fill="none" stroke="#f4ead5" strokeWidth="2" />
                  <circle cx="156" cy="48" r="24" fill="none" stroke="#f4ead5" strokeWidth="2.5" />
                  <circle cx="156" cy="48" r="8" fill="none" stroke="#f4ead5" strokeWidth="2" />
                  <line x1="64" y1="24" x2="156" y2="24" stroke="#f4ead5" strokeWidth="1.5" />
                  <line x1="64" y1="72" x2="156" y2="72" stroke="#f4ead5" strokeWidth="1.5" />
                </svg>

                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    style={{
                      padding: '3px 8px',
                      background: 'rgba(18, 14, 15, 0.85)',
                      color: theme.accent,
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '11px',
                      letterSpacing: '0.08em',
                      borderRadius: '2px',
                    }}
                  >
                    {theme.sideLabel}
                  </span>

                  <span
                    style={{
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '26px',
                      lineHeight: 1,
                      color: '#f4ead5',
                      textShadow: '2px 2px 0 #140f10',
                    }}
                  >
                    ACT {theme.roman}
                  </span>
                </div>

                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '11px',
                    color: 'rgba(244, 234, 213, 0.92)',
                  }}
                >
                  <span>{theme.locationTag}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Disc3 size={12} />
                    {track.title}
                  </span>
                </div>
              </div>

              {/* Handwritten polaroid caption body */}
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '14px 4px 2px',
                  gap: '8px',
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '20px',
                      lineHeight: 1.15,
                      color: '#171314',
                    }}
                  >
                    {script.title}
                  </h3>
                  <div
                    style={{
                      marginTop: '3px',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '12px',
                      color: '#5a4a3f',
                    }}
                  >
                    {script.subtitle}
                  </div>
                </div>

                <p
                  style={{
                    margin: '4px 0 0',
                    flex: 1,
                    fontFamily: "'Caveat', cursive",
                    fontSize: '19px',
                    lineHeight: 1.25,
                    color: '#312622',
                  }}
                >
                  {script.epigraph}
                </p>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '10px',
                    paddingTop: '10px',
                    borderTop: '1.5px dashed rgba(23, 19, 20, 0.25)',
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '11px',
                      color: '#6b584b',
                    }}
                  >
                    {track.bpm} BPM · {track.durationLabel}
                  </span>
                  <span className="bson-chapter-play-pill">
                    <Play size={12} />
                    <span>Drop Needle</span>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
