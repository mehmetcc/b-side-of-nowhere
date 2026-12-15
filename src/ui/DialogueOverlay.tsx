import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChevronRight,
  CloudRain,
  Flame,
  Heart,
  Radio,
  Rewind,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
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
  badgeBg: string;
  badgeText: string;
  washTint: string;
  tiltDeg: string;
}

interface MoodVisualMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}

const BIO_BY_ID = new Map(CHARACTER_BIOS.map((bio) => [bio.id, bio]));

function buildSpeakerThemeMap(): Record<SpeakerKey, SpeakerVisualTheme> {
  const getColor = (id: Exclude<CharacterId, 'peyton'>, fallback: string): string =>
    BIO_BY_ID.get(id)?.themeColor ?? fallback;
  const getName = (id: Exclude<CharacterId, 'peyton'>, fallback: string): string =>
    BIO_BY_ID.get(id)?.name ?? fallback;

  return {
    peyton: {
      name: 'Peyton',
      accent: '#d87066',
      badgeBg: 'linear-gradient(135deg, #7f2933 0%, #5c1b23 100%)',
      badgeText: '#fdf3ea',
      washTint: 'rgba(216, 112, 102, 0.14)',
      tiltDeg: '-1.3deg',
    },
    jude: {
      name: getName('jude', 'Jude'),
      accent: getColor('jude', '#6b92c4'),
      badgeBg: 'linear-gradient(135deg, #355072 0%, #243852 100%)',
      badgeText: '#eef4fc',
      washTint: 'rgba(107, 146, 196, 0.15)',
      tiltDeg: '-0.9deg',
    },
    sloane: {
      name: getName('sloane', 'Sloane'),
      accent: getColor('sloane', '#d99b38'),
      badgeBg: 'linear-gradient(135deg, #875c17 0%, #5e3e0d 100%)',
      badgeText: '#fff6e4',
      washTint: 'rgba(217, 155, 56, 0.15)',
      tiltDeg: '-1.6deg',
    },
    cole: {
      name: getName('cole', 'Cole'),
      accent: getColor('cole', '#c47747'),
      badgeBg: 'linear-gradient(135deg, #6e3c20 0%, #4d2814 100%)',
      badgeText: '#fcf0e6',
      washTint: 'rgba(196, 119, 71, 0.15)',
      tiltDeg: '-0.8deg',
    },
    mara: {
      name: getName('mara', 'Mara Vance'),
      accent: getColor('mara', '#57a8b5'),
      badgeBg: 'linear-gradient(135deg, #245b66 0%, #163e47 100%)',
      badgeText: '#e9fafc',
      washTint: 'rgba(87, 168, 181, 0.16)',
      tiltDeg: '-1.4deg',
    },
    julian: {
      name: getName('julian', 'Julian Cross'),
      accent: getColor('julian', '#9aaec7'),
      badgeBg: 'linear-gradient(135deg, #3b4656 0%, #232a35 100%)',
      badgeText: '#edf2f9',
      washTint: 'rgba(154, 174, 199, 0.14)',
      tiltDeg: '-0.5deg',
    },
    elena: {
      name: getName('elena', 'Elena Mercer'),
      accent: getColor('elena', '#e8b365'),
      badgeBg: 'linear-gradient(135deg, #855a21 0%, #5c3c13 100%)',
      badgeText: '#fff8ea',
      washTint: 'rgba(232, 179, 101, 0.17)',
      tiltDeg: '-1.1deg',
    },
    narrator: {
      name: 'Field Note',
      accent: '#b7afa3',
      badgeBg: 'linear-gradient(135deg, #3c3834 0%, #262321 100%)',
      badgeText: '#ede7dc',
      washTint: 'rgba(183, 175, 163, 0.11)',
      tiltDeg: '-0.7deg',
    },
  };
}

const SPEAKER_THEMES = buildSpeakerThemeMap();

const MOOD_META: Record<Exclude<SpeakerMood, 'neutral'>, MoodVisualMeta> = {
  guarded: {
    label: 'Guarded',
    color: '#9db8d8',
    bg: 'rgba(65, 89, 120, 0.34)',
    border: 'rgba(157, 184, 216, 0.4)',
    Icon: Shield,
  },
  warm: {
    label: 'Warm',
    color: '#f2c16b',
    bg: 'rgba(145, 97, 32, 0.34)',
    border: 'rgba(242, 193, 107, 0.42)',
    Icon: Heart,
  },
  vulnerable: {
    label: 'Vulnerable',
    color: '#d8a6b6',
    bg: 'rgba(115, 62, 82, 0.34)',
    border: 'rgba(216, 166, 182, 0.4)',
    Icon: CloudRain,
  },
  angry: {
    label: 'Heated',
    color: '#f07c64',
    bg: 'rgba(148, 45, 34, 0.38)',
    border: 'rgba(240, 124, 100, 0.48)',
    Icon: Flame,
  },
  ghostly: {
    label: 'Echo / Static',
    color: '#73d8e2',
    bg: 'rgba(32, 106, 117, 0.36)',
    border: 'rgba(115, 216, 226, 0.46)',
    Icon: Radio,
  },
  desperate: {
    label: 'Urgent',
    color: '#f59c62',
    bg: 'rgba(153, 66, 28, 0.4)',
    border: 'rgba(245, 156, 98, 0.5)',
    Icon: Zap,
  },
};

const CHOICE_SHAPES = [
  '8px 18px 10px 14px / 14px 9px 16px 7px',
  '14px 9px 16px 8px / 9px 16px 8px 14px',
  '10px 15px 8px 17px / 15px 8px 14px 9px',
  '16px 10px 14px 9px / 8px 14px 10px 15px',
];

const OVERLAY_STYLES = `
@keyframes bsideDialogueFadeIn {
  0% {
    opacity: 0;
    transform: translateY(5px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes bsideMajorPulse {
  0%, 100% {
    box-shadow:
      0 0 0 1px rgba(242, 163, 74, 0.48),
      0 0 22px rgba(232, 118, 62, 0.22),
      0 8px 20px rgba(0, 0, 0, 0.45);
  }
  50% {
    box-shadow:
      0 0 0 1.5px rgba(248, 192, 106, 0.72),
      0 0 30px rgba(232, 118, 62, 0.36),
      0 10px 24px rgba(0, 0, 0, 0.52);
  }
}

@keyframes bsideInsightShimmer {
  0%, 100% {
    box-shadow:
      0 0 0 1px rgba(92, 222, 232, 0.54),
      0 0 18px rgba(87, 198, 214, 0.24),
      0 0 28px rgba(232, 179, 101, 0.16);
  }
  50% {
    box-shadow:
      0 0 0 1.5px rgba(240, 195, 110, 0.68),
      0 0 24px rgba(87, 198, 214, 0.36),
      0 0 34px rgba(232, 179, 101, 0.26);
  }
}

@keyframes bsidePromptNudge {
  0%, 100% {
    transform: translateX(0);
    opacity: 0.88;
  }
  50% {
    transform: translateX(3px);
    opacity: 1;
  }
}

.bside-dialogue-root {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  pointer-events: none;
  padding: 40px 20px 20px;
  display: flex;
  justify-content: center;
  background: linear-gradient(
    to top,
    rgba(9, 8, 12, 0.88) 0%,
    rgba(9, 8, 12, 0.52) 56%,
    rgba(9, 8, 12, 0) 100%
  );
  font-family: var(--font-sans, 'Inter', -apple-system, BlinkMacSystemFont, sans-serif);
}

.bside-dialogue-shell {
  width: 100%;
  max-width: 900px;
  pointer-events: auto;
  position: relative;
}

.bside-torn-band {
  position: relative;
  border-radius: 10px 14px 9px 12px / 12px 8px 14px 9px;
  background:
    radial-gradient(circle at 14% 18%, rgba(255, 240, 218, 0.06) 0%, transparent 48%),
    radial-gradient(circle at 86% 82%, rgba(87, 168, 181, 0.06) 0%, transparent 45%),
    linear-gradient(158deg, rgba(24, 21, 27, 0.95) 0%, rgba(15, 14, 19, 0.97) 58%, rgba(25, 21, 25, 0.95) 100%);
  border: 1.5px solid rgba(236, 224, 204, 0.22);
  box-shadow:
    0 20px 48px rgba(0, 0, 0, 0.68),
    inset 0 0 36px var(--bside-speaker-wash, rgba(183, 175, 163, 0.11)),
    inset 0 1px 0 rgba(255, 244, 226, 0.1),
    inset 0 -14px 28px rgba(0, 0, 0, 0.35);
  padding: 26px 26px 18px;
  color: #f4eee3;
  transition: border-color 180ms ease;
}

.bside-torn-band--clickable {
  cursor: pointer;
}

.bside-torn-band--clickable:hover {
  border-color: rgba(236, 224, 204, 0.36);
}

.bside-torn-band--epilogue {
  border-color: rgba(232, 179, 101, 0.44);
  box-shadow:
    0 20px 52px rgba(0, 0, 0, 0.72),
    0 0 36px rgba(232, 179, 101, 0.14),
    inset 0 0 36px var(--bside-speaker-wash, rgba(232, 179, 101, 0.17)),
    inset 0 1px 0 rgba(255, 232, 188, 0.16);
}

.bside-torn-edge-top {
  position: absolute;
  top: -7px;
  left: 16px;
  right: 16px;
  height: 8px;
  pointer-events: none;
  opacity: 0.78;
}

.bside-tape-strip {
  position: absolute;
  top: -10px;
  right: 30px;
  width: 68px;
  height: 18px;
  background: linear-gradient(180deg, rgba(232, 216, 176, 0.28), rgba(210, 190, 146, 0.18));
  border-left: 1px dashed rgba(255, 244, 218, 0.26);
  border-right: 1px dashed rgba(255, 244, 218, 0.26);
  transform: rotate(3.2deg);
  pointer-events: none;
  backdrop-filter: blur(2px);
}

.bside-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.bside-dialogue-top-layout {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.bside-dialogue-main-col {
  flex: 1;
  min-width: 0;
}

.bside-dialogue-portrait {
  position: relative;
  flex-shrink: 0;
  width: 84px;
  margin-top: -40px;
  padding: 5px 5px 13px;
  background: linear-gradient(165deg, #f8f1e2 0%, #eadbc0 100%);
  border: 1.5px solid rgba(255, 246, 228, 0.72);
  border-radius: 4px 7px 5px 6px / 6px 4px 7px 5px;
  transform: rotate(-2.4deg);
  transition: box-shadow 220ms ease, border-color 220ms ease, transform 220ms ease;
}

.bside-dialogue-portrait-tape {
  position: absolute;
  top: -7px;
  left: 50%;
  width: 34px;
  height: 12px;
  transform: translateX(-50%) rotate(3deg);
  background: linear-gradient(180deg, rgba(232, 216, 176, 0.85), rgba(210, 190, 146, 0.68));
  border-left: 1px dashed rgba(60, 48, 34, 0.35);
  border-right: 1px dashed rgba(60, 48, 34, 0.35);
  pointer-events: none;
}

.bside-dialogue-portrait-frame {
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 2px;
  border: 1px solid rgba(30, 24, 27, 0.45);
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
  font-size: 1.75rem;
}

.bside-speaker-cluster {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: -36px;
}

.bside-speaker-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 16px 6px;
  border-radius: 5px 11px 6px 9px / 9px 5px 10px 6px;
  font-family: var(--font-marker, 'Permanent Marker', 'Caveat', cursive);
  font-size: 1.08rem;
  letter-spacing: 0.03em;
  line-height: 1.2;
  box-shadow:
    0 6px 16px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 246, 232, 0.26);
}

.bside-mood-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  backdrop-filter: blur(4px);
}

.bside-epilogue-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.7rem;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #f6cf8a;
  background: rgba(124, 84, 24, 0.42);
  border: 1px solid rgba(232, 179, 101, 0.44);
}

.bside-rewind-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(105, 214, 226, 0.42);
  background: linear-gradient(135deg, rgba(24, 58, 68, 0.72), rgba(36, 30, 48, 0.8));
  color: #b7f1f7;
  font-size: 0.77rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  transition: transform 120ms ease, border-color 140ms ease, box-shadow 140ms ease, background 140ms ease;
}

.bside-rewind-pill:hover {
  border-color: rgba(138, 234, 245, 0.75);
  box-shadow: 0 0 16px rgba(87, 198, 214, 0.28);
  transform: translateY(-1px);
}

.bside-rewind-pill--holding {
  transform: scale(0.97);
  border-color: #f2c16b;
  color: #fff3d4;
  background: linear-gradient(135deg, rgba(44, 114, 128, 0.88), rgba(145, 92, 32, 0.84));
  box-shadow:
    0 0 22px rgba(96, 224, 236, 0.42),
    0 0 12px rgba(242, 193, 107, 0.35);
}

.bside-dialogue-text-wrap {
  animation: bsideDialogueFadeIn 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bside-dialogue-text {
  margin: 0;
  font-size: clamp(1rem, 1.35vw, 1.13rem);
  line-height: 1.62;
  color: #f4eee3;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  letter-spacing: 0.008em;
}

.bside-dialogue-text--narrator {
  font-style: italic;
  color: #e4ddd0;
}

.bside-choices-grid {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}

.bside-choices-grid--single-col {
  grid-template-columns: minmax(0, 1fr);
}

.bside-choice-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  width: 100%;
  text-align: left;
  padding: 11px 14px;
  background: linear-gradient(145deg, rgba(38, 34, 42, 0.9), rgba(24, 22, 29, 0.94));
  border: 1.5px solid rgba(232, 220, 200, 0.24);
  color: #f5efe4;
  cursor: pointer;
  transition:
    transform 130ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 150ms ease,
    background 150ms ease,
    box-shadow 150ms ease;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.36);
}

.bside-choice-btn:hover,
.bside-choice-btn:focus-visible {
  outline: none;
  transform: translateY(-2px) rotate(-0.35deg);
  border-color: rgba(244, 232, 212, 0.64);
  background: linear-gradient(145deg, rgba(52, 46, 56, 0.96), rgba(32, 29, 38, 0.98));
  box-shadow: 0 10px 22px rgba(0, 0, 0, 0.5);
}

.bside-choice-btn:active {
  transform: translateY(0) scale(0.99);
}

.bside-choice-btn--insight {
  border-color: rgba(94, 218, 228, 0.58);
  background: linear-gradient(
    140deg,
    rgba(24, 56, 66, 0.9) 0%,
    rgba(30, 32, 44, 0.95) 62%,
    rgba(66, 48, 24, 0.88) 100%
  );
  animation: bsideInsightShimmer 2.8s ease-in-out infinite;
}

.bside-choice-btn--insight:hover,
.bside-choice-btn--insight:focus-visible {
  border-color: rgba(154, 242, 248, 0.9);
  background: linear-gradient(
    140deg,
    rgba(31, 74, 86, 0.96) 0%,
    rgba(38, 38, 52, 0.98) 58%,
    rgba(88, 63, 28, 0.92) 100%
  );
}

.bside-choice-btn--major {
  border-color: rgba(242, 162, 74, 0.62);
  background: linear-gradient(
    145deg,
    rgba(62, 34, 26, 0.92) 0%,
    rgba(28, 21, 26, 0.96) 100%
  );
  animation: bsideMajorPulse 2.6s ease-in-out infinite;
}

.bside-choice-btn--major:hover,
.bside-choice-btn--major:focus-visible {
  border-color: rgba(252, 198, 114, 0.92);
  background: linear-gradient(
    145deg,
    rgba(82, 42, 30, 0.96) 0%,
    rgba(36, 25, 30, 0.98) 100%
  );
}

.bside-choice-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
}

.bside-keycap {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
  padding: 2px 7px;
  border-radius: 5px;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #e8decb;
  background: rgba(14, 13, 18, 0.72);
  border: 1px solid rgba(235, 224, 206, 0.3);
}

.bside-choice-label {
  font-size: 0.96rem;
  line-height: 1.42;
  font-weight: 500;
  color: #f7f1e7;
}

.bside-choice-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  padding-left: 34px;
}

.bside-tag-insight {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.69rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #d8fbff;
  background: linear-gradient(90deg, rgba(44, 152, 168, 0.68), rgba(188, 128, 44, 0.68));
  border: 1px solid rgba(132, 238, 246, 0.65);
  box-shadow: 0 0 12px rgba(87, 208, 222, 0.3);
}

.bside-tag-major {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.69rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #ffe2b3;
  background: rgba(172, 68, 34, 0.52);
  border: 1px solid rgba(246, 174, 88, 0.65);
}

.bside-consequence-hint {
  margin: 0;
  padding-left: 34px;
  font-family: var(--font-hand, 'Caveat', cursive);
  font-size: 1.02rem;
  line-height: 1.25;
  color: #d7ccb8;
}

.bside-footer-row {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.bside-continue-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 8px 12px 9px 11px;
  background: rgba(244, 234, 216, 0.08);
  border: 1px solid rgba(244, 234, 216, 0.28);
  color: #f3e8d6;
  font-family: var(--font-typewriter, 'Special Elite', monospace);
  font-size: 0.82rem;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
}

.bside-continue-btn:hover,
.bside-continue-btn:focus-visible {
  outline: none;
  background: rgba(244, 234, 216, 0.16);
  border-color: rgba(244, 234, 216, 0.56);
  transform: translateY(-1px);
}

.bside-continue-chevron {
  animation: bsidePromptNudge 1.4s ease-in-out infinite;
}

@media (max-width: 680px) {
  .bside-dialogue-root {
    padding: 28px 12px 12px;
  }

  .bside-torn-band {
    padding: 24px 16px 14px;
  }

  .bside-dialogue-top-layout {
    gap: 11px;
  }

  .bside-dialogue-portrait {
    width: 66px;
    margin-top: -32px;
    padding: 4px 4px 10px;
  }

  .bside-choices-grid {
    grid-template-columns: minmax(0, 1fr);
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
  const moodMeta =
    node.mood && node.mood !== 'neutral' ? MOOD_META[node.mood] : null;
  const hasOptions = availableOptions.length > 0;
  const useSingleColumn =
    availableOptions.length === 1 || availableOptions.length === 3;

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

  const handleBandClick = useCallback(() => {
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
        endRewindHold();
      }
    },
    [endRewindHold],
  );

  const MoodIcon = moodMeta?.Icon;
  const showPortrait = node.speaker !== 'narrator';
  const portraitSrc = showPortrait ? `./art/portrait_${node.speaker}.jpg` : null;
  const portraitGlowColor = moodMeta?.color ?? speakerTheme.accent;

  return (
    <div
      className="bside-dialogue-root dialogue-overlay"
      role="region"
      aria-label="Dialogue"
    >
      <style>{OVERLAY_STYLES}</style>

      <div className="bside-dialogue-shell">
        <div
          className={`bside-torn-band torn-paper-band charcoal-wash${
            !hasOptions ? ' bside-torn-band--clickable' : ''
          }${node.isEpilogue ? ' bside-torn-band--epilogue' : ''}`}
          style={
            {
              '--bside-speaker-wash': speakerTheme.washTint,
            } as React.CSSProperties
          }
          onClick={handleBandClick}
        >
          <svg
            className="bside-torn-edge-top"
            viewBox="0 0 800 10"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0,7 L34,3 L72,8 L118,2 L166,7 L215,3 L264,8 L315,2 L362,6 L414,2 L468,7 L518,3 L572,8 L624,2 L678,7 L734,3 L800,6"
              fill="none"
              stroke={speakerTheme.accent}
              strokeOpacity="0.48"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>

          <div className="bside-tape-strip" aria-hidden="true" />

          <div className="bside-dialogue-top-layout">
            {showPortrait && portraitSrc && (
              <div
                className="bside-dialogue-portrait dialogue-portrait-polaroid"
                style={{
                  borderColor: portraitGlowColor,
                  boxShadow: `0 10px 24px rgba(0, 0, 0, 0.58), 0 0 18px ${portraitGlowColor}55, inset 0 0 0 1px ${portraitGlowColor}44`,
                }}
              >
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
                      style={{
                        background: speakerTheme.badgeBg,
                        color: speakerTheme.badgeText,
                      }}
                      aria-hidden="true"
                    >
                      {speakerDisplayName.charAt(0)}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="bside-dialogue-main-col">
              <div className="bside-header-row">
                <div className="bside-speaker-cluster">
                  <div
                    className="bside-speaker-badge hand-lettered"
                    style={{
                      background: speakerTheme.badgeBg,
                      color: speakerTheme.badgeText,
                      borderBottom: `2.5px solid ${speakerTheme.accent}`,
                      transform: `rotate(${speakerTheme.tiltDeg})`,
                    }}
                  >
                    <span>{speakerDisplayName}</span>
                  </div>

                  {moodMeta && MoodIcon && (
                    <span
                      className="bside-mood-tag"
                      style={{
                        color: moodMeta.color,
                        background: moodMeta.bg,
                        border: `1px solid ${moodMeta.border}`,
                      }}
                    >
                      <MoodIcon size={12} strokeWidth={2.2} aria-hidden />
                      <span>{moodMeta.label}</span>
                    </span>
                  )}

                  {node.isEpilogue && (
                    <span className="bside-epilogue-tag">
                      <Bookmark size={11} strokeWidth={2.2} aria-hidden />
                      <span>Epilogue</span>
                    </span>
                  )}
                </div>

                {canRewind && (
                  <button
                    type="button"
                    className={`bside-rewind-pill${
                      holdingRewind ? ' bside-rewind-pill--holding' : ''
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
                    title="Hold R (or hold this pill) to rewind time"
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
              className={`bside-choices-grid${
                useSingleColumn ? ' bside-choices-grid--single-col' : ''
              }`}
              role="group"
              aria-label="Dialogue choices"
            >
              {availableOptions.map((opt, index) => {
                const shape = CHOICE_SHAPES[index % CHOICE_SHAPES.length];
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
                    style={{ borderRadius: shape }}
                    onClick={(event) => {
                      event.stopPropagation();
                      onChooseOption(opt.id);
                    }}
                  >
                    <div className="bside-choice-main">
                      <span className="bside-keycap">[{index + 1}]</span>
                      <span className="bside-choice-label">{opt.text}</span>
                    </div>

                    {(opt.isRewindInsight || opt.isMajorChoice) && (
                      <div className="bside-choice-tags">
                        {opt.isRewindInsight && (
                          <span className="bside-tag-insight">
                            <Sparkles size={11} strokeWidth={2.4} aria-hidden />
                            <span>↺ REWIND INSIGHT</span>
                          </span>
                        )}
                        {opt.isMajorChoice && (
                          <span className="bside-tag-major">
                            <AlertTriangle size={11} strokeWidth={2.4} aria-hidden />
                            <span>Major Choice</span>
                          </span>
                        )}
                      </div>
                    )}

                    {opt.consequenceHint && (
                      <p className="bside-consequence-hint">
                        {opt.consequenceHint}
                      </p>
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
    </div>
  );
}

export default DialogueOverlay;
