import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight, Rewind } from 'lucide-react';
import type {
  CharacterId,
  DialogueNode,
  DialogueOption,
  SpeakerMood,
} from '../types';
import { CHARACTER_BIOS } from '../story/lore/charactersBio';

export interface DialogueOverlayProps {
  node: DialogueNode;
  availableOptions: DialogueOption[];
  canRewind: boolean;
  onAdvance: () => void;
  onChooseOption: (optionId: string) => void;
  onHoldRewindStart: () => void;
  onHoldRewindEnd: () => void;
}

type SpeakerKey = CharacterId | 'narrator';

interface SpeakerVisualTheme {
  name: string;
  accent: string;
}

const BIO_BY_ID = new Map(CHARACTER_BIOS.map((bio) => [bio.id, bio]));

function buildSpeakerThemeMap(): Record<SpeakerKey, SpeakerVisualTheme> {
  const getColor = (id: Exclude<CharacterId, 'peyton'>, fallback: string): string =>
    BIO_BY_ID.get(id)?.themeColor ?? fallback;
  const getName = (id: Exclude<CharacterId, 'peyton'>, fallback: string): string =>
    BIO_BY_ID.get(id)?.name ?? fallback;

  return {
    peyton: { name: 'Peyton', accent: '#d87066' },
    jude: { name: getName('jude', 'Jude'), accent: getColor('jude', '#6b92c4') },
    sloane: { name: getName('sloane', 'Sloane'), accent: getColor('sloane', '#d99b38') },
    cole: { name: getName('cole', 'Cole'), accent: getColor('cole', '#c47747') },
    mara: { name: getName('mara', 'Mara Vance'), accent: getColor('mara', '#57a8b5') },
    julian: { name: getName('julian', 'Julian Cross'), accent: getColor('julian', '#9aaec7') },
    elena: { name: getName('elena', 'Elena Mercer'), accent: getColor('elena', '#e8b365') },
    narrator: { name: 'Field Note', accent: '#b7afa3' },
  };
}

const SPEAKER_THEMES = buildSpeakerThemeMap();

const MOOD_ACCENT: Record<SpeakerMood, string> = {
  neutral: '#b7afa3',
  guarded: '#9db8d8',
  warm: '#f2c16b',
  vulnerable: '#d8a6b6',
  angry: '#f07c64',
  ghostly: '#73d8e2',
  desperate: '#f59c62',
};

/** Spatial offsets that give choices a hand-scattered "chalk cluster" feel. */
const CHOICE_POSES = [
  { transform: 'translateY(0px) rotate(-0.6deg)' },
  { transform: 'translateY(10px) rotate(0.7deg)' },
  { transform: 'translateY(0px) rotate(0.5deg)' },
  { transform: 'translateY(10px) rotate(-0.5deg)' },
];

const OVERLAY_STYLES = `
@keyframes bsideDialogueFadeIn {
  0% {
    opacity: 0;
    transform: translateY(6px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes bsidePromptNudge {
  0%, 100% {
    transform: translateX(0);
    opacity: 0.78;
  }
  50% {
    transform: translateX(4px);
    opacity: 1;
  }
}

@keyframes bsideInsightGlow {
  0%, 100% {
    text-shadow:
      0 0 8px rgba(87, 208, 222, 0.55),
      0 0 18px rgba(87, 208, 222, 0.3);
    opacity: 0.86;
  }
  50% {
    text-shadow:
      0 0 12px rgba(132, 238, 246, 0.85),
      0 0 26px rgba(87, 208, 222, 0.5);
    opacity: 1;
  }
}

@keyframes bsideMajorHalo {
  0%, 100% {
    text-shadow:
      0 0 6px rgba(214, 48, 49, 0.35),
      0 0 16px rgba(178, 34, 34, 0.22);
  }
  50% {
    text-shadow:
      0 0 10px rgba(220, 60, 60, 0.6),
      0 0 24px rgba(178, 34, 34, 0.38);
  }
}

.bside-dialogue-root {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  pointer-events: none;
  padding: 150px 28px 30px;
  display: flex;
  justify-content: center;
  background: linear-gradient(
    to top,
    rgba(10, 8, 12, 0.88) 0%,
    rgba(10, 8, 12, 0.58) 65%,
    transparent 100%
  );
  font-family: var(--font-sans, 'Inter', -apple-system, BlinkMacSystemFont, sans-serif);
}

.bside-dialogue-shell {
  width: 100%;
  max-width: 940px;
  pointer-events: auto;
  position: relative;
}

.bside-dialogue-shell--clickable {
  cursor: pointer;
}

.bside-dialogue-top-layout {
  display: flex;
  align-items: flex-end;
  gap: 24px;
}

/* ---------- Left-pinned taped Polaroid painted portrait ---------- */

.bside-dialogue-portrait {
  position: relative;
  flex-shrink: 0;
  width: 96px;
  padding: 6px 6px 24px;
  background: linear-gradient(168deg, #f6efe0 0%, #e6d7bb 100%);
  border-radius: 3px;
  transform: rotate(-2deg);
  box-shadow: 0 16px 34px rgba(0, 0, 0, 0.55);
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bside-dialogue-portrait:hover {
  transform: rotate(-1deg) translateY(-3px);
}

.bside-dialogue-portrait-tape {
  position: absolute;
  top: -9px;
  left: 50%;
  width: 40px;
  height: 15px;
  transform: translateX(-50%) rotate(2.6deg);
  background: linear-gradient(180deg, rgba(236, 222, 190, 0.92), rgba(214, 196, 156, 0.7));
  border-left: 1px dashed rgba(60, 48, 34, 0.3);
  border-right: 1px dashed rgba(60, 48, 34, 0.3);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.16);
  pointer-events: none;
}

.bside-dialogue-portrait-frame {
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 2px;
  border: 1px solid rgba(28, 22, 26, 0.4);
  background: #1d171c;
}

.bside-dialogue-portrait-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 18%;
}

.bside-dialogue-portrait-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-marker, 'Permanent Marker', cursive);
  font-size: 2rem;
  color: #f6efe2;
}

/* ---------- Speaker name & subtitle dialogue ---------- */

.bside-dialogue-main-col {
  flex: 1;
  min-width: 0;
  padding-bottom: 8px;
}

.bside-speaker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 8px;
}

.bside-speaker-name {
  position: relative;
  padding-bottom: 4px;
  font-family: var(--font-marker, 'Permanent Marker', cursive);
  font-size: 1.32rem;
  letter-spacing: 0.04em;
  line-height: 1;
  color: #f6f0e3;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
}

.bside-speaker-name::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 2.5px;
  border-radius: 2px;
  background: var(--bside-accent, #d87066);
  opacity: 0.85;
  transform: rotate(-0.4deg);
  box-shadow: 0 0 10px var(--bside-accent, #d87066);
}

.bside-epilogue-mark {
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #f0c98a;
  opacity: 0.9;
}

.bside-dialogue-text-wrap {
  animation: bsideDialogueFadeIn 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bside-dialogue-text {
  margin: 0;
  font-size: clamp(1.06rem, 1.6vw, 1.32rem);
  line-height: 1.5;
  font-weight: 500;
  color: #fbf7ee;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
  letter-spacing: 0.006em;
  max-width: 60ch;
}

.bside-dialogue-text--narrator {
  font-style: italic;
  color: #e9e2d4;
}

/* ---------- Inline rewind prompt ---------- */

.bside-rewind-prompt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 2px 0;
  background: none;
  border: none;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.78rem;
  letter-spacing: 0.05em;
  color: #9fe8f0;
  opacity: 0.68;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  text-shadow: 0 0 12px rgba(87, 198, 214, 0.4);
  transition: opacity 160ms ease, color 160ms ease, transform 120ms ease;
}

.bside-rewind-prompt:hover,
.bside-rewind-prompt:focus-visible {
  outline: none;
  opacity: 1;
  transform: translateY(-1px);
}

.bside-rewind-prompt--holding {
  color: #ffe6ad;
  opacity: 1;
  text-shadow: 0 0 16px rgba(96, 224, 236, 0.6), 0 0 10px rgba(242, 193, 107, 0.5);
  transform: scale(0.98);
}

/* ---------- Spatial Life-is-Strange choice cluster ---------- */

.bside-choices-cluster {
  margin-top: 26px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 44px;
  row-gap: 26px;
}

.bside-choices-cluster--single-col {
  grid-template-columns: minmax(0, 1fr);
}

.bside-choice-btn {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  background: none;
  border: none;
  text-align: left;
  font-family: inherit;
  color: #f5efe3;
  cursor: pointer;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bside-choice-btn:hover,
.bside-choice-btn:focus-visible {
  outline: none;
  transform: translateY(-2px);
}

.bside-choice-line {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.bside-choice-tag {
  flex-shrink: 0;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #b4ac9d;
}

.bside-choice-label {
  font-size: 1.02rem;
  line-height: 1.38;
  font-weight: 500;
  color: #f7f1e6;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

/* Hand-drawn white chalk underline arc, revealed on hover */
.bside-choice-arc {
  display: block;
  width: 100%;
  height: 10px;
  margin-top: 5px;
  opacity: 0;
  transition: opacity 180ms ease;
}

.bside-choice-arc path {
  stroke: rgba(248, 244, 232, 0.85);
  stroke-width: 2;
  fill: none;
  stroke-linecap: round;
  stroke-dasharray: 160;
  stroke-dashoffset: 160;
  transition: stroke-dashoffset 440ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bside-choice-btn:hover .bside-choice-arc,
.bside-choice-btn:focus-visible .bside-choice-arc {
  opacity: 1;
}

.bside-choice-btn:hover .bside-choice-arc path,
.bside-choice-btn:focus-visible .bside-choice-arc path {
  stroke-dashoffset: 0;
}

.bside-choice-indicators {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 9px;
}

.bside-choice-insight {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #c6f7fb;
  animation: bsideInsightGlow 2.6s ease-in-out infinite;
}

.bside-choice-major {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #ffc9a8;
}

/* Warm crimson halo washes over the whole major choice */
.bside-choice-btn--major {
  animation: bsideMajorHalo 2.8s ease-in-out infinite;
}

.bside-choice-btn--major .bside-choice-label {
  color: #ffe7d2;
}

.bside-choice-hint {
  margin: 8px 0 0;
  font-family: var(--font-hand, 'Caveat', cursive);
  font-size: 1.04rem;
  line-height: 1.2;
  color: #cbc1ad;
}

/* ---------- Continue prompt ---------- */

.bside-footer-row {
  margin-top: 20px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.bside-continue-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 2px;
  background: none;
  border: none;
  color: #ddd3c2;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.82rem;
  letter-spacing: 0.06em;
  opacity: 0.82;
  cursor: pointer;
  transition: opacity 140ms ease, color 140ms ease, transform 120ms ease;
}

.bside-continue-btn:hover,
.bside-continue-btn:focus-visible {
  outline: none;
  opacity: 1;
  color: #f5ede0;
  transform: translateY(-1px);
}

.bside-continue-chevron {
  animation: bsidePromptNudge 1.4s ease-in-out infinite;
}

@media (max-width: 680px) {
  .bside-dialogue-root {
    padding: 120px 16px 20px;
  }

  .bside-dialogue-top-layout {
    gap: 16px;
  }

  .bside-dialogue-portrait {
    width: 74px;
    padding: 4px 4px 16px;
  }

  .bside-speaker-name {
    font-size: 1.18rem;
  }

  .bside-choices-cluster {
    grid-template-columns: minmax(0, 1fr);
    column-gap: 0;
    row-gap: 20px;
  }
}
`;

export function DialogueOverlay({
  node,
  availableOptions,
  canRewind,
  onAdvance,
  onChooseOption,
  onHoldRewindStart,
  onHoldRewindEnd,
}: DialogueOverlayProps): React.ReactElement {
  const [holdingRewind, setHoldingRewind] = useState(false);
  const [portraitLoadFailed, setPortraitLoadFailed] = useState(false);
  const holdingRef = useRef(false);

  useEffect(() => {
    setPortraitLoadFailed(false);
  }, [node.speaker]);

  const speakerTheme = useMemo(
    () => SPEAKER_THEMES[node.speaker] ?? SPEAKER_THEMES.narrator,
    [node.speaker],
  );

  const speakerDisplayName = node.speakerLabel ?? speakerTheme.name;
  const moodAccent = MOOD_ACCENT[node.mood ?? 'neutral'];
  const hasOptions = availableOptions.length > 0;
  const useSingleColumn = availableOptions.length === 1;

  const endRewindHold = useCallback(() => {
    if (!holdingRef.current) {
      return;
    }
    holdingRef.current = false;
    setHoldingRewind(false);
    onHoldRewindEnd();
  }, [onHoldRewindEnd]);

  const startRewindHold = useCallback(() => {
    if (!canRewind || holdingRef.current) {
      return;
    }
    holdingRef.current = true;
    setHoldingRewind(true);
    onHoldRewindStart();
  }, [canRewind, onHoldRewindStart]);

  useEffect(() => {
    if (!canRewind && holdingRef.current) {
      endRewindHold();
    }
  }, [canRewind, endRewindHold]);

  useEffect(() => {
    const handleWindowBlur = (): void => {
      endRewindHold();
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      if (holdingRef.current) {
        holdingRef.current = false;
        onHoldRewindEnd();
      }
    };
  }, [endRewindHold, onHoldRewindEnd]);

  const handleShellClick = useCallback(() => {
    if (!hasOptions) {
      onAdvance();
    }
  }, [hasOptions, onAdvance]);

  const handleContinueClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      onAdvance();
    },
    [onAdvance],
  );

  const handleRewindKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        startRewindHold();
      }
    },
    [startRewindHold],
  );

  const handleRewindKeyUp = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        endRewindHold();
      }
    },
    [endRewindHold],
  );

  const showPortrait = node.speaker !== 'narrator';
  const portraitSrc = showPortrait ? `./art/portrait_${node.speaker}.jpg` : null;

  return (
    <div
      className="bside-dialogue-root dialogue-overlay"
      role="region"
      aria-label="Dialogue"
    >
      <style>{OVERLAY_STYLES}</style>

      <div
        className={`bside-dialogue-shell${
          !hasOptions ? ' bside-dialogue-shell--clickable' : ''
        }`}
        onClick={handleShellClick}
      >
        <div className="bside-dialogue-top-layout">
          {showPortrait && portraitSrc && (
            <div className="bside-dialogue-portrait dialogue-portrait-polaroid">
              <span className="bside-dialogue-portrait-tape" aria-hidden="true" />
              <div className="bside-dialogue-portrait-frame">
                {!portraitLoadFailed ? (
                  <img
                    src={portraitSrc}
                    alt={`${speakerDisplayName} portrait`}
                    className="bside-dialogue-portrait-img"
                    onError={() => setPortraitLoadFailed(true)}
                  />
                ) : (
                  <div
                    className="bside-dialogue-portrait-fallback"
                    style={{ background: speakerTheme.accent }}
                    aria-hidden="true"
                  >
                    {speakerDisplayName.charAt(0)}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="bside-dialogue-main-col">
            <div className="bside-speaker-row">
              <span
                className="bside-speaker-name"
                style={{ '--bside-accent': moodAccent } as React.CSSProperties}
              >
                {speakerDisplayName}
              </span>

              {node.isEpilogue && (
                <span className="bside-epilogue-mark">Epilogue</span>
              )}

              {canRewind && (
                <button
                  type="button"
                  className={`bside-rewind-prompt${
                    holdingRewind ? ' bside-rewind-prompt--holding' : ''
                  }`}
                  onClick={(event) => event.stopPropagation()}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    startRewindHold();
                  }}
                  onPointerUp={(event) => {
                    event.stopPropagation();
                    endRewindHold();
                  }}
                  onPointerLeave={endRewindHold}
                  onPointerCancel={endRewindHold}
                  onKeyDown={handleRewindKeyDown}
                  onKeyUp={handleRewindKeyUp}
                  aria-pressed={holdingRewind}
                  title="Hold R (or hold this prompt) to rewind time"
                >
                  <Rewind size={13} strokeWidth={2.4} aria-hidden />
                  <span>↺ Hold [R] to Rewind</span>
                </button>
              )}
            </div>

            <div key={node.id} className="bside-dialogue-text-wrap">
              <p
                className={`bside-dialogue-text${
                  node.speaker === 'narrator' ? ' bside-dialogue-text--narrator' : ''
                }`}
              >
                {node.text}
              </p>
            </div>
          </div>
        </div>

        {hasOptions ? (
          <div
            className={`bside-choices-cluster${
              useSingleColumn ? ' bside-choices-cluster--single-col' : ''
            }`}
            role="group"
            aria-label="Dialogue choices"
          >
            {availableOptions.map((opt, index) => {
              const pose = CHOICE_POSES[index % CHOICE_POSES.length];
              const spansFullWidth =
                availableOptions.length === 3 && index === availableOptions.length - 1;
              const buttonClasses = ['bside-choice-btn'];
              if (opt.isRewindInsight) {
                buttonClasses.push('bside-choice-btn--insight');
              }
              if (opt.isMajorChoice) {
                buttonClasses.push('bside-choice-btn--major');
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  className={buttonClasses.join(' ')}
                  style={{
                    ...pose,
                    ...(spansFullWidth ? { gridColumn: '1 / -1' } : {}),
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    onChooseOption(opt.id);
                  }}
                >
                  <span className="bside-choice-line">
                    <span className="bside-choice-tag">[{index + 1}]</span>
                    <span className="bside-choice-label">{opt.text}</span>
                  </span>

                  <svg
                    className="bside-choice-arc"
                    viewBox="0 0 100 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M1,9 C 18,3 34,11 50,6 C 66,1 82,10 99,4" />
                  </svg>

                  {(opt.isRewindInsight || opt.isMajorChoice) && (
                    <span className="bside-choice-indicators">
                      {opt.isRewindInsight && (
                        <span className="bside-choice-insight">
                          <Rewind size={12} strokeWidth={2.4} aria-hidden />
                          <span>↺ Rewind Insight</span>
                        </span>
                      )}
                      {opt.isMajorChoice && (
                        <span className="bside-choice-major">
                          <AlertTriangle size={12} strokeWidth={2.4} aria-hidden />
                          <span>Major Choice</span>
                        </span>
                      )}
                    </span>
                  )}

                  {opt.consequenceHint && (
                    <span className="bside-choice-hint">{opt.consequenceHint}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bside-footer-row">
            <button
              type="button"
              className="bside-continue-btn"
              onClick={handleContinueClick}
            >
              <span>[SPACE / CLICK] Continue</span>
              <ChevronRight
                size={15}
                strokeWidth={2.4}
                className="bside-continue-chevron"
                aria-hidden
              />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default DialogueOverlay;
