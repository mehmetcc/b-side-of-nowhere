import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  Disc3,
  Flame,
  GitBranch,
  Pencil,
  Quote,
  Radio,
  RotateCcw,
  Users,
  Waves,
} from 'lucide-react';
import { CHARACTER_BIOS, MAJOR_CHOICE_SUMMARY_META } from '../story/lore/charactersBio';
import { SKETCH_CATALOG } from '../story/lore/sketches';
import { VINYL_CATALOG } from '../story/lore/vinylCatalog';
import type { ActId, EndingId, StoryState } from '../types';

export interface EndingSummaryProps {
  endingId: EndingId;
  storyState: StoryState;
  onReplayChapters: () => void;
  onReturnToTitle: () => void;
}

interface EndingMeta {
  code: string;
  stampLabel: string;
  title: string;
  subtitle: string;
  quote: string;
  epilogue: string[];
  accentColor: string;
  secondaryColor: string;
  badgeBg: string;
  postcardImg: string;
  postcardAlt: string;
  postcardFilter: string;
  postcardTintOverlay: string;
  icon: React.ReactNode;
}

const ROMAN_ACTS: Record<ActId, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
};

const ENDING_METADATA: Record<EndingId, EndingMeta> = {
  play_the_b_side: {
    code: 'ENDING I',
    stampLabel: '91.7 FM // DAWN BROADCAST',
    title: 'Play the B-Side Live',
    subtitle: 'You shattered the Walkman and broadcast the truth across Pinehaven.',
    quote:
      '“People always leave—except when you turn the amplifier loud enough to remind them there’s a home to come back to.”',
    epilogue: [
      'On the rain-lashed rooftop of The Static Room, Peyton cracked the 1984 Walkman open against the parapet and fed the spliced ribbon straight into the storm.',
      'With Cole bracing the tube cabinet, Sloane aiming the pirate repeater toward the lighthouse, and Jude locking his bass beneath her Stratocaster, Elena Mercer and Mara Vance’s B-Side caught fire across a hundred car stereos in the harbor until the gale broke into silver dawn.',
    ],
    accentColor: '#a83238',
    secondaryColor: '#e8b365',
    badgeBg: 'linear-gradient(135deg, #2e171a 0%, #522922 100%)',
    postcardImg: './art/ending_play_b_side.jpg',
    postcardAlt: 'Painted epilogue postcard: Playing the B-Side live across Pinehaven at dawn',
    postcardFilter: 'saturate(1.06) contrast(1.03)',
    postcardTintOverlay:
      'linear-gradient(180deg, rgba(232, 179, 101, 0.08) 0%, rgba(18, 12, 16, 0.56) 100%)',
    icon: <Radio size={26} />,
  },
  rewind_to_october: {
    code: 'ENDING II',
    stampLabel: 'OCT 14 // GOLDEN HOUR REEL',
    title: 'Rewind to October',
    subtitle: 'You spent the final ten seconds of tape to fold time back to autumn.',
    quote:
      '“We only get so many turns of the reel before the ribbon thins—but for one golden afternoon, everyone I love is still on the A-Side.”',
    epilogue: [
      'Refusing to risk tearing the fragile splice in the squall, Peyton held down the cold silver REW key until storm lightning froze mid-fork and raindrops climbed backward into the clouds.',
      'She woke to cedar sunlight, fresh Sharpie ink, and Mara’s turquoise scarf hanging untouched beside the door—with the unbroken Walkman warm in her palm and one more golden afternoon to hold onto.',
    ],
    accentColor: '#c97b1e',
    secondaryColor: '#5bc0cb',
    badgeBg: 'linear-gradient(135deg, #241c14 0%, #3e3123 100%)',
    postcardImg: './art/ending_play_b_side.jpg',
    postcardAlt: 'Painted epilogue postcard tinted in golden October rewind light',
    postcardFilter: 'sepia(0.32) saturate(1.24) hue-rotate(-8deg) brightness(1.02)',
    postcardTintOverlay:
      'linear-gradient(135deg, rgba(217, 138, 43, 0.25) 0%, rgba(91, 192, 203, 0.14) 54%, rgba(20, 14, 12, 0.56) 100%)',
    icon: <RotateCcw size={26} />,
  },
  burn_the_highway: {
    code: 'ENDING III',
    stampLabel: 'HWY 101 // SOUTHBOUND',
    title: 'Burn the Highway South',
    subtitle: 'You grabbed Jude, left the tower to the storm, and outran Pinehaven.',
    quote: '“People always leave—unless you leave together.”',
    epilogue: [
      'For once, Peyton chose saving herself and the boy beside her over rescuing an entire town. Taking the fire escape three steps at a time with Cole shouting a blessing behind them, she and Jude threw the tape deck into the 1963 Mercury Comet.',
      'The convertible caught on the second turn and fishtailed south onto Highway 101, Pinehaven’s neon bleeding out in the side mirror as black Pacific asphalt unspooled ahead.',
    ],
    accentColor: '#c93b42',
    secondaryColor: '#5bc0cb',
    badgeBg: 'linear-gradient(135deg, #1b1721 0%, #3a1f28 100%)',
    postcardImg: './art/ending_burn_highway.jpg',
    postcardAlt: 'Painted epilogue postcard: Southbound Mercury Comet on Highway 101',
    postcardFilter: 'saturate(1.08) contrast(1.04)',
    postcardTintOverlay:
      'linear-gradient(180deg, rgba(201, 59, 66, 0.08) 0%, rgba(16, 12, 18, 0.54) 100%)',
    icon: <Flame size={26} />,
  },
  static_forever: {
    code: 'ENDING IV',
    stampLabel: 'HARBOR // MORNING STATIC',
    title: 'Let the Signal Fade into Static',
    subtitle: 'You let the last ten seconds spool peacefully into quiet morning.',
    quote:
      '“Pinehaven wakes gray and ordinary beneath the clearing sky, and for the first time since my mother died, I let a song finish.”',
    epilogue: [
      'Releasing every button on the Walkman, Peyton stood in the rain as the final inches of brown ribbon crossed the tape head and clicked silently to a stop.',
      'Sloane lowered the antenna without a word, Cole draped his dry wool overshirt over her shoulders, and Jude stayed beside her on the wet parapet until the storm drifted out to sea.',
    ],
    accentColor: '#486c87',
    secondaryColor: '#9aaec7',
    badgeBg: 'linear-gradient(135deg, #171d24 0%, #273440 100%)',
    postcardImg: './art/ending_play_b_side.jpg',
    postcardAlt: 'Painted epilogue postcard washed in quiet slate morning static',
    postcardFilter: 'saturate(0.54) contrast(0.94) brightness(0.92) hue-rotate(14deg)',
    postcardTintOverlay:
      'linear-gradient(180deg, rgba(72, 108, 135, 0.34) 0%, rgba(23, 29, 36, 0.62) 100%)',
    icon: <Waves size={26} />,
  },
};

const ENDING_STYLES = `
  @keyframes es-postcard-enter {
    from { opacity: 0; transform: translateY(16px) rotate(-2.2deg); }
    to { opacity: 1; transform: translateY(0) rotate(-1.4deg); }
  }
  @keyframes es-rise {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .es-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    pointer-events: auto;
    overflow-y: auto;
    padding: clamp(22px, 4vh, 44px) 18px 48px;
    background:
      radial-gradient(ellipse at 50% 0%, rgba(var(--es-accent-rgb), 0.14) 0%, transparent 55%),
      radial-gradient(ellipse at 50% 110%, rgba(var(--es-secondary-rgb), 0.1) 0%, transparent 60%),
      #0f0b0d;
    color: #f4ecdc;
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
  }
  .es-backdrop::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background-image:
      radial-gradient(rgba(255, 240, 210, 0.05) 1px, transparent 0),
      repeating-linear-gradient(0deg, rgba(255, 248, 232, 0.012) 0 1px, transparent 1px 3px);
    background-size: 22px 22px, 100% 3px;
    mix-blend-mode: overlay;
  }
  .es-sheet {
    position: relative;
    z-index: 1;
    width: min(980px, 100%);
    margin: 0 auto;
  }

  /* Painted Polaroid postcard */
  .es-postcard {
    width: min(470px, 92%);
    margin: 0 auto clamp(26px, 4vw, 40px);
    background: #fbf6ea;
    padding: 13px 13px 15px;
    border-radius: 3px;
    box-shadow:
      0 30px 70px rgba(0, 0, 0, 0.65),
      0 6px 18px rgba(0, 0, 0, 0.45);
    transform: rotate(-1.4deg);
    animation: es-postcard-enter 0.5s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .es-postcard-img {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    background: var(--es-badge);
  }
  .es-postcard-img img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center center;
  }
  .es-postcard-tint {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .es-postcard-stamp {
    position: absolute;
    top: 12px;
    left: 12px;
    padding: 4px 9px;
    border-radius: 2px;
    background: rgba(14, 10, 13, 0.78);
    border: 1px solid var(--es-secondary);
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 9.5px;
    letter-spacing: 0.12em;
    color: #f4ecdc;
  }
  .es-postcard-caption {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 11px 4px 1px;
    color: #241c1f;
  }
  .es-postcard-caption-date {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 9.5px;
    letter-spacing: 0.1em;
    color: #8a7a70;
    text-transform: uppercase;
  }
  .es-postcard-caption-note {
    font-family: 'Caveat', cursive;
    font-size: 19px;
    line-height: 1;
    color: #241c1f;
    transform: rotate(-0.6deg);
  }

  /* Indie-film epilogue credits */
  .es-credits {
    text-align: center;
    max-width: 720px;
    margin: 0 auto clamp(28px, 4vw, 44px);
  }
  .es-kicker {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 11px;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--es-secondary);
  }
  .es-kicker::before,
  .es-kicker::after {
    content: '';
    width: 34px;
    height: 1px;
    background: var(--es-secondary);
    opacity: 0.6;
  }
  .es-title {
    margin: 14px 0 10px;
    font-family: 'Permanent Marker', cursive, sans-serif;
    font-size: clamp(2rem, 4.6vw, 3.1rem);
    line-height: 1.02;
    color: #faf3e6;
    text-shadow: 0 4px 26px rgba(0, 0, 0, 0.6);
  }
  .es-subtitle {
    margin: 0 auto;
    max-width: 56ch;
    font-family: 'Caveat', cursive;
    font-size: clamp(1.35rem, 2.4vw, 1.6rem);
    line-height: 1.3;
    color: #d9cbb2;
  }
  .es-quote {
    margin: 26px auto 0;
    padding: 0 18px;
    font-family: 'Caveat', cursive;
    font-size: clamp(1.3rem, 2.2vw, 1.5rem);
    line-height: 1.4;
    color: #efe3c8;
    display: flex;
    gap: 12px;
    align-items: flex-start;
    justify-content: center;
    text-align: left;
    max-width: 60ch;
  }
  .es-quote svg {
    flex-shrink: 0;
    margin-top: 5px;
    color: var(--es-secondary);
  }
  .es-epilogue {
    margin: 26px auto 0;
    max-width: 64ch;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .es-epilogue p {
    margin: 0;
    font-size: 0.98rem;
    line-height: 1.72;
    color: #cfc3ac;
  }

  /* Stats strip */
  .es-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0;
    max-width: 820px;
    margin: 0 auto clamp(34px, 4vw, 48px);
    border-top: 1px solid rgba(244, 236, 220, 0.14);
    border-bottom: 1px solid rgba(244, 236, 220, 0.14);
  }
  .es-stat {
    padding: 18px 12px;
    text-align: center;
  }
  .es-stat + .es-stat {
    border-left: 1px solid rgba(244, 236, 220, 0.1);
  }
  .es-stat-icon {
    display: inline-flex;
    margin-bottom: 8px;
    color: var(--es-secondary);
  }
  .es-stat-value {
    font-family: 'Permanent Marker', cursive, sans-serif;
    font-size: 1.9rem;
    line-height: 1;
    color: #faf3e6;
  }
  .es-stat-label {
    margin-top: 6px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #a89c88;
  }

  /* Two-column breakdown */
  .es-columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: clamp(24px, 4vw, 48px);
  }
  .es-column-head {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 16px;
    color: #f4ecdc;
  }
  .es-column-head h2 {
    margin: 0;
    font-family: 'Permanent Marker', cursive, sans-serif;
    font-size: 1.25rem;
    letter-spacing: 0.03em;
    color: #f4ecdc;
  }
  .es-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .es-card {
    background: rgba(244, 236, 220, 0.035);
    border: 1px solid rgba(244, 236, 220, 0.1);
    border-left: 2px solid var(--es-accent);
    border-radius: 5px;
    padding: 13px 15px;
  }
  .es-card--muted {
    border-left-color: #6f635a;
  }
  .es-card-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }
  .es-card-kicker {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--es-secondary);
  }
  .es-card-title {
    font-family: 'Permanent Marker', cursive, sans-serif;
    font-size: 15px;
    color: #f4ecdc;
  }
  .es-card-path {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10.5px;
    color: #9c907e;
    margin-top: 2px;
  }
  .es-card-note {
    margin: 5px 0 0;
    font-family: 'Caveat', cursive;
    font-size: 16.5px;
    line-height: 1.32;
    color: #cdc1ab;
  }
  .es-card-note--skipped {
    color: #8a7f70;
  }
  .es-standing {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 8px;
  }
  .es-standing-name {
    font-family: 'Permanent Marker', cursive, sans-serif;
    font-size: 15px;
    color: #f4ecdc;
  }
  .es-standing-role {
    margin-left: 7px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 10px;
    letter-spacing: 0.04em;
    color: #9c907e;
  }
  .es-standing-score {
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 11.5px;
    font-weight: 700;
    color: #e6d9bf;
    flex-shrink: 0;
  }
  .es-trust-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: rgba(244, 236, 220, 0.12);
    overflow: hidden;
    margin-bottom: 8px;
  }
  .es-trust-fill {
    height: 100%;
    border-radius: 999px;
  }

  /* Footer actions */
  .es-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    margin-top: clamp(34px, 5vw, 56px);
    padding-top: 26px;
    border-top: 1px solid rgba(244, 236, 220, 0.14);
  }
  .es-signoff {
    font-family: 'Caveat', cursive;
    font-size: 1.3rem;
    color: #a89c88;
  }
  .es-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .es-btn {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 12px 22px;
    border: none;
    border-radius: 999px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 13px;
    letter-spacing: 0.06em;
    cursor: pointer;
    transition: transform 0.15s ease, background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  }
  .es-btn:hover {
    transform: translateY(-2px);
  }
  .es-btn--replay {
    background: var(--es-accent);
    color: #fdf6ea;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.4);
  }
  .es-btn--replay:hover {
    filter: brightness(1.1);
    box-shadow: 0 14px 30px rgba(0, 0, 0, 0.5);
  }
  .es-btn--title {
    background: transparent;
    color: #cfc3ac;
    box-shadow: inset 0 0 0 1px rgba(244, 236, 220, 0.28);
  }
  .es-btn--title:hover {
    color: #f4ecdc;
    box-shadow: inset 0 0 0 1px rgba(244, 236, 220, 0.6);
  }

  @media (max-width: 640px) {
    .es-stats { grid-template-columns: 1fr; }
    .es-stat + .es-stat { border-left: none; border-top: 1px solid rgba(244, 236, 220, 0.1); }
    .es-footer { justify-content: center; text-align: center; }
    .es-actions { justify-content: center; }
  }
`;

export const EndingSummary: React.FC<EndingSummaryProps> = ({
  endingId,
  storyState,
  onReplayChapters,
  onReturnToTitle,
}) => {
  const [postcardError, setPostcardError] = useState(false);

  useEffect(() => {
    setPostcardError(false);
  }, [endingId]);

  const meta = ENDING_METADATA[endingId] ?? ENDING_METADATA.play_the_b_side;
  const sketchesUnlockedCount = SKETCH_CATALOG.filter((s) =>
    storyState.unlockedSketches.includes(s.id),
  ).length;
  const vinylsCollectedCount = VINYL_CATALOG.filter((v) =>
    storyState.collectedVinyls.includes(v.trackId),
  ).length;

  const accentRgb = hexToRgb(meta.accentColor);
  const secondaryRgb = hexToRgb(meta.secondaryColor);

  const themeStyle = {
    '--es-accent': meta.accentColor,
    '--es-secondary': meta.secondaryColor,
    '--es-badge': meta.badgeBg,
    '--es-accent-rgb': accentRgb,
    '--es-secondary-rgb': secondaryRgb,
  } as React.CSSProperties;

  return (
    <div
      className="es-backdrop"
      role="region"
      aria-label={`Ending Breakdown: ${meta.title}`}
      style={themeStyle}
    >
      <style>{ENDING_STYLES}</style>

      <div className="es-sheet">
        {/* Painted Polaroid postcard */}
        <figure className="es-postcard" aria-label={meta.postcardAlt}>
          <div className="es-postcard-img">
            {!postcardError ? (
              <img
                src={meta.postcardImg}
                alt={meta.postcardAlt}
                onError={() => setPostcardError(true)}
                style={{ filter: meta.postcardFilter }}
              />
            ) : null}
            <div
              aria-hidden="true"
              className="es-postcard-tint"
              style={{ background: meta.postcardTintOverlay }}
            />
            <div className="es-postcard-stamp">PINEHAVEN, OREGON // {meta.stampLabel}</div>
          </div>
          <figcaption className="es-postcard-caption">
            <span className="es-postcard-caption-date">POSTMARKED OCT 15 · ACT V</span>
            <span className="es-postcard-caption-note">Wish you were here on 91.7 FM</span>
          </figcaption>
        </figure>

        {/* Indie-film epilogue credits */}
        <header className="es-credits">
          <div className="es-kicker">{meta.code} — PINEHAVEN POSTCARD</div>
          <h1 className="es-title">{meta.title}</h1>
          <p className="es-subtitle">{meta.subtitle}</p>

          <blockquote className="es-quote">
            <Quote size={20} aria-hidden="true" />
            <span>{meta.quote}</span>
          </blockquote>

          <div className="es-epilogue">
            {meta.epilogue.map((para, index) => (
              <p key={index}>{para}</p>
            ))}
          </div>
        </header>

        {/* Journey totals */}
        <section className="es-stats" aria-label="Journey Totals">
          <div className="es-stat">
            <span className="es-stat-icon">
              <Pencil size={20} aria-hidden="true" />
            </span>
            <div className="es-stat-value">
              {sketchesUnlockedCount} / {SKETCH_CATALOG.length}
            </div>
            <div className="es-stat-label">Sketches Unlocked</div>
          </div>

          <div className="es-stat">
            <span className="es-stat-icon">
              <Disc3 size={20} aria-hidden="true" />
            </span>
            <div className="es-stat-value">
              {vinylsCollectedCount} / {VINYL_CATALOG.length}
            </div>
            <div className="es-stat-label">Vinyls Collected</div>
          </div>

          <div className="es-stat">
            <span className="es-stat-icon">
              <RotateCcw size={20} aria-hidden="true" />
            </span>
            <div className="es-stat-value">{storyState.rewindCount}</div>
            <div className="es-stat-label">Walkman Rewinds Used</div>
          </div>
        </section>

        {/* Two-column breakdown */}
        <div className="es-columns">
          <section aria-label="Major Choices Made">
            <div className="es-column-head">
              <GitBranch size={18} color={meta.accentColor} aria-hidden="true" />
              <h2>Your 4 Major Choices</h2>
            </div>

            <div className="es-list">
              {MAJOR_CHOICE_SUMMARY_META.map((item) => {
                const recorded = storyState.majorChoices[item.choiceId];
                const matchingOption = recorded
                  ? [item.optionA, item.optionB].find((opt) => opt.id === recorded.optionId)
                  : undefined;

                return (
                  <article
                    key={item.choiceId}
                    className={`es-card ${recorded ? '' : 'es-card--muted'}`}
                  >
                    <div className="es-card-top">
                      <span className="es-card-kicker">
                        ACT {ROMAN_ACTS[item.act]} // {item.promptTitle}
                      </span>
                      {recorded ? (
                        <CheckCircle2 size={15} color="#57c2a2" aria-hidden="true" />
                      ) : (
                        <CircleDashed size={15} color="#8a7f70" aria-hidden="true" />
                      )}
                    </div>

                    {recorded ? (
                      <>
                        <div className="es-card-title">{recorded.title}</div>
                        {matchingOption && matchingOption.label !== recorded.title && (
                          <div className="es-card-path">Path: {matchingOption.label}</div>
                        )}
                        <p className="es-card-note">{recorded.summary}</p>
                      </>
                    ) : (
                      <p className="es-card-note es-card-note--skipped">
                        Choice skipped via chapter jump.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section aria-label="Final Character Trust Standings">
            <div className="es-column-head">
              <Users size={18} color={meta.secondaryColor} aria-hidden="true" />
              <h2>Final Character Standings</h2>
            </div>

            <div className="es-list">
              {CHARACTER_BIOS.map((bio) => {
                const trustScore = Math.max(
                  0,
                  Math.min(100, Math.round(storyState.trust[bio.id] ?? 50)),
                );
                const isHighTrust = trustScore >= 60;
                const note = isHighTrust ? bio.highTrustNote : bio.lowTrustNote;

                return (
                  <article key={bio.id} className="es-card es-card--muted">
                    <div className="es-standing">
                      <div>
                        <span className="es-standing-name">{bio.name}</span>
                        <span className="es-standing-role">{bio.role}</span>
                      </div>
                      <span className="es-standing-score">{trustScore} / 100</span>
                    </div>

                    <div
                      role="progressbar"
                      aria-valuenow={trustScore}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${bio.name} final trust`}
                      className="es-trust-track"
                    >
                      <div
                        className="es-trust-fill"
                        style={{ width: `${trustScore}%`, background: bio.themeColor }}
                      />
                    </div>

                    <p className="es-card-note">{note}</p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer actions */}
        <footer className="es-footer">
          <span className="es-signoff">
            B-Side of Nowhere — Thank you for listening on 91.7 FM.
          </span>

          <div className="es-actions">
            <button
              type="button"
              className="es-btn es-btn--replay"
              onClick={onReplayChapters}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              className="es-btn es-btn--title"
              onClick={onReturnToTitle}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Title</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

function hexToRgb(hex: string): string {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : normalized;
  const int = parseInt(full, 16);
  if (Number.isNaN(int) || full.length !== 6) {
    return '168, 50, 56';
  }
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `${r}, ${g}, ${b}`;
}

export default EndingSummary;
