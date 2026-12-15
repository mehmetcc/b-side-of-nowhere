import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  Disc3,
  Flame,
  GitBranch,
  Layers,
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
  @keyframes ending-postcard-enter {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .ending-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    pointer-events: auto;
    overflow-y: auto;
    padding: 28px 16px 44px;
    background:
      radial-gradient(circle at 20% 15%, rgba(168, 50, 56, 0.2), transparent 46%),
      radial-gradient(circle at 80% 85%, rgba(91, 192, 203, 0.14), transparent 48%),
      #120d10;
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    color: var(--ink-charcoal, #1e191b);
  }
  .ending-sheet {
    width: min(1040px, 100%);
    margin: 0 auto;
    background-color: var(--paper-warm, #f4ebd9);
    background-image:
      radial-gradient(circle at 90% 10%, rgba(217, 138, 43, 0.08) 0%, transparent 40%),
      linear-gradient(180deg, rgba(255, 251, 243, 0.65) 0%, rgba(229, 215, 190, 0.45) 100%);
    border: 2px solid #2b2225;
    border-radius: 8px;
    box-shadow:
      0 26px 70px rgba(0, 0, 0, 0.65),
      -8px 8px 0 #261d20;
    overflow: hidden;
    animation: ending-postcard-enter 0.35s ease-out;
  }
  .ending-stats-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    padding: 18px 26px;
    background: rgba(43, 34, 37, 0.055);
    border-top: 2px dashed rgba(43, 34, 37, 0.22);
    border-bottom: 2px dashed rgba(43, 34, 37, 0.22);
  }
  .ending-columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 24px;
    padding: 24px 26px;
  }
  .ending-action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 11px 20px;
    border: 2px solid #1e191b;
    border-radius: 6px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.14s ease, box-shadow 0.14s ease, background-color 0.14s ease;
  }
  .ending-action-btn:hover {
    transform: translateY(-2px);
    box-shadow: 3px 4px 0 #1e191b;
  }
  @media (max-width: 640px) {
    .ending-backdrop {
      padding: 12px 10px 28px;
    }
    .ending-stats-strip,
    .ending-columns {
      padding: 16px;
    }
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

  return (
    <div
      className="ending-backdrop"
      role="region"
      aria-label={`Ending Breakdown: ${meta.title}`}
    >
      <style>{ENDING_STYLES}</style>

      <div className="ending-sheet">
        {/* ================================================================ */}
        {/* PAINTED EPILOGUE POSTCARD                                        */}
        {/* ================================================================ */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 'clamp(210px, 31vw, 310px)',
            overflow: 'hidden',
            background: meta.badgeBg,
            borderBottom: `3px solid ${meta.accentColor}`,
          }}
        >
          {!postcardError ? (
            <img
              src={meta.postcardImg}
              alt={meta.postcardAlt}
              onError={() => setPostcardError(true)}
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center center',
                filter: meta.postcardFilter,
              }}
            />
          ) : null}

          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: meta.postcardTintOverlay,
              pointerEvents: 'none',
            }}
          />

          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '12px',
              border: '1px dashed rgba(244, 235, 217, 0.34)',
              borderRadius: '4px',
              pointerEvents: 'none',
            }}
          />

          <div
            style={{
              position: 'absolute',
              top: '20px',
              left: '22px',
              padding: '4px 10px',
              borderRadius: '3px',
              background: 'rgba(18, 13, 16, 0.78)',
              border: `1px solid ${meta.secondaryColor}`,
              fontFamily: "'Special Elite', monospace",
              fontSize: '10.5px',
              letterSpacing: '0.1em',
              color: '#f4ebd9',
            }}
          >
            PINEHAVEN, OREGON // {meta.stampLabel}
          </div>

          <div
            style={{
              position: 'absolute',
              bottom: '18px',
              right: '22px',
              fontFamily: "'Caveat', cursive",
              fontSize: '20px',
              color: '#faf3e5',
              textShadow: '0 2px 8px rgba(0, 0, 0, 0.85)',
            }}
          >
            Wish you were here on 91.7 FM
          </div>
        </div>

        {/* ================================================================ */}
        {/* EMOTIONAL POSTCARD HEADER & EPILOGUE                             */}
        {/* ================================================================ */}
        <header
          style={{
            position: 'relative',
            padding: '28px 26px 24px',
            background: meta.badgeBg,
            color: '#f4ebd9',
            borderBottom: `4px solid ${meta.accentColor}`,
          }}
        >
          {/* Decorative Postcard Stamp + Postmark Waves */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '16px',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '10px',
                  background: meta.accentColor,
                  border: '2px solid #f4ebd9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#faf3e5',
                  flexShrink: 0,
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.35)',
                }}
              >
                {meta.icon}
              </div>
              <div>
                <div
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '12px',
                    letterSpacing: '0.1em',
                    color: meta.secondaryColor,
                  }}
                >
                  {meta.code} // PINEHAVEN POSTCARD
                </div>
                <h1
                  style={{
                    margin: '4px 0 0',
                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                    fontSize: 'clamp(1.5rem, 3.2vw, 2.25rem)',
                    lineHeight: 1.12,
                    color: '#faf3e5',
                  }}
                >
                  {meta.title}
                </h1>
              </div>
            </div>

            {/* Perforated Postage Stamp */}
            <div
              style={{
                padding: '8px 12px',
                border: `2px dashed ${meta.secondaryColor}`,
                borderRadius: '4px',
                background: 'rgba(244, 235, 217, 0.08)',
                textAlign: 'right',
                fontFamily: "'Special Elite', monospace",
              }}
            >
              <div style={{ fontSize: '10px', letterSpacing: '0.08em', color: meta.secondaryColor }}>
                POSTMARKED OCT 15
              </div>
              <div style={{ fontSize: '12px', marginTop: '2px', color: '#f4ebd9' }}>
                {meta.stampLabel}
              </div>
            </div>
          </div>

          <p
            style={{
              margin: '0 0 14px',
              fontFamily: "'Special Elite', monospace",
              fontSize: '14px',
              color: '#eadbc0',
            }}
          >
            {meta.subtitle}
          </p>

          <blockquote
            style={{
              margin: '0 0 16px',
              padding: '12px 16px',
              borderLeft: `3px solid ${meta.secondaryColor}`,
              background: 'rgba(0, 0, 0, 0.24)',
              borderRadius: '0 6px 6px 0',
              fontFamily: "'Caveat', cursive",
              fontSize: '21px',
              lineHeight: 1.35,
              color: '#f9efe0',
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start',
            }}
          >
            <Quote size={18} style={{ flexShrink: 0, marginTop: '4px', color: meta.secondaryColor }} />
            <span>{meta.quote}</span>
          </blockquote>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              fontSize: '14px',
              lineHeight: 1.6,
              color: '#e8dcc7',
              maxWidth: '82ch',
            }}
          >
            {meta.epilogue.map((para, index) => (
              <p key={index} style={{ margin: 0 }}>
                {para}
              </p>
            ))}
          </div>
        </header>

        {/* ================================================================ */}
        {/* COLLECTIBLES & REWIND TELEMETRY STRIP                            */}
        {/* ================================================================ */}
        <section className="ending-stats-strip" aria-label="Journey Totals">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 14px',
              background: '#faf3e5',
              border: '1.5px solid #2b2225',
              borderRadius: '6px',
            }}
          >
            <Pencil size={20} color="#a83238" />
            <div>
              <div
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '11px',
                  color: '#6b5b53',
                }}
              >
                SKETCHES UNLOCKED
              </div>
              <div
                style={{
                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                  fontSize: '20px',
                  color: '#1b1517',
                }}
              >
                {sketchesUnlockedCount} / {SKETCH_CATALOG.length}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 14px',
              background: '#faf3e5',
              border: '1.5px solid #2b2225',
              borderRadius: '6px',
            }}
          >
            <Disc3 size={20} color="#c97b1e" />
            <div>
              <div
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '11px',
                  color: '#6b5b53',
                }}
              >
                VINYLS COLLECTED
              </div>
              <div
                style={{
                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                  fontSize: '20px',
                  color: '#1b1517',
                }}
              >
                {vinylsCollectedCount} / {VINYL_CATALOG.length}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 14px',
              background: '#faf3e5',
              border: '1.5px solid #2b2225',
              borderRadius: '6px',
            }}
          >
            <RotateCcw size={20} color="#2f7f8c" />
            <div>
              <div
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '11px',
                  color: '#6b5b53',
                }}
              >
                WALKMAN REWINDS USED
              </div>
              <div
                style={{
                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                  fontSize: '20px',
                  color: '#1b1517',
                }}
              >
                {storyState.rewindCount}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* TWO-COLUMN BREAKDOWN: 4 MAJOR CHOICES + TRUST STANDINGS          */}
        {/* ================================================================ */}
        <div className="ending-columns">
          {/* 4 Major Choices Breakdown */}
          <section aria-label="Major Choices Made">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '14px',
              }}
            >
              <GitBranch size={18} color="#a83238" />
              <h2
                style={{
                  margin: 0,
                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                  fontSize: '20px',
                  color: '#1b1517',
                }}
              >
                Your 4 Major Choices
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {MAJOR_CHOICE_SUMMARY_META.map((item) => {
                const recorded = storyState.majorChoices[item.choiceId];
                const matchingOption = recorded
                  ? [item.optionA, item.optionB].find((opt) => opt.id === recorded.optionId)
                  : undefined;

                return (
                  <article
                    key={item.choiceId}
                    style={{
                      background: '#faf3e5',
                      border: '1.5px solid #2b2225',
                      borderLeft: `4px solid ${recorded ? meta.accentColor : '#8a7c73'}`,
                      borderRadius: '5px',
                      padding: '12px 14px',
                      boxShadow: '2px 3px 0 rgba(35, 27, 30, 0.12)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '4px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "'Special Elite', monospace",
                          fontSize: '11px',
                          color: '#7a2f32',
                        }}
                      >
                        ACT {ROMAN_ACTS[item.act]} // {item.promptTitle}
                      </span>
                      {recorded ? (
                        <CheckCircle2 size={15} color="#2d7a6e" />
                      ) : (
                        <CircleDashed size={15} color="#7a6d65" />
                      )}
                    </div>

                    {recorded ? (
                      <>
                        <div
                          style={{
                            fontFamily: "'Permanent Marker', cursive, sans-serif",
                            fontSize: '15px',
                            color: '#1b1517',
                          }}
                        >
                          {recorded.title}
                        </div>
                        {matchingOption && matchingOption.label !== recorded.title && (
                          <div
                            style={{
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              color: '#5a4a44',
                              marginTop: '2px',
                            }}
                          >
                            Path: {matchingOption.label}
                          </div>
                        )}
                        <p
                          style={{
                            margin: '5px 0 0',
                            fontFamily: "'Caveat', cursive",
                            fontSize: '17px',
                            lineHeight: 1.32,
                            color: '#342a2d',
                          }}
                        >
                          {recorded.summary}
                        </p>
                      </>
                    ) : (
                      <p
                        style={{
                          margin: '4px 0 0',
                          fontFamily: "'Caveat', cursive",
                          fontSize: '17px',
                          color: '#6b5b53',
                        }}
                      >
                        Choice skipped via chapter jump.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Final Character Trust Standings */}
          <section aria-label="Final Character Trust Standings">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '14px',
              }}
            >
              <Users size={18} color="#2f7f8c" />
              <h2
                style={{
                  margin: 0,
                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                  fontSize: '20px',
                  color: '#1b1517',
                }}
              >
                Final Character Standings
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {CHARACTER_BIOS.map((bio) => {
                const trustScore = Math.max(
                  0,
                  Math.min(100, Math.round(storyState.trust[bio.id] ?? 50)),
                );
                const isHighTrust = trustScore >= 60;
                const note = isHighTrust ? bio.highTrustNote : bio.lowTrustNote;

                return (
                  <article
                    key={bio.id}
                    style={{
                      background: '#faf3e5',
                      border: '1.5px solid #2b2225',
                      borderRadius: '5px',
                      padding: '11px 14px',
                      boxShadow: '2px 3px 0 rgba(35, 27, 30, 0.12)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: '8px',
                        marginBottom: '6px',
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontFamily: "'Permanent Marker', cursive, sans-serif",
                            fontSize: '16px',
                            color: '#1b1517',
                          }}
                        >
                          {bio.name}
                        </span>
                        <span
                          style={{
                            marginLeft: '8px',
                            fontFamily: "'Special Elite', monospace",
                            fontSize: '11px',
                            color: '#6b5b53',
                          }}
                        >
                          {bio.role}
                        </span>
                      </div>
                      <span
                        style={{
                          fontFamily: "'Special Elite', monospace",
                          fontSize: '12px',
                          fontWeight: 700,
                          color: '#231b1e',
                          flexShrink: 0,
                        }}
                      >
                        {trustScore} / 100
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-valuenow={trustScore}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${bio.name} final trust`}
                      style={{
                        width: '100%',
                        height: '8px',
                        borderRadius: '999px',
                        background: '#e0d3bb',
                        border: '1px solid #2b2225',
                        overflow: 'hidden',
                        marginBottom: '7px',
                      }}
                    >
                      <div
                        style={{
                          width: `${trustScore}%`,
                          height: '100%',
                          background: bio.themeColor,
                        }}
                      />
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontFamily: "'Caveat', cursive",
                        fontSize: '16.5px',
                        lineHeight: 1.32,
                        color: '#342a2d',
                      }}
                    >
                      {note}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* ================================================================ */}
        {/* FOOTER ACTIONS: CHAPTER SELECT / PLAY AGAIN & TITLE              */}
        {/* ================================================================ */}
        <footer
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '18px 26px',
            background: '#eadcc3',
            borderTop: '2px solid #2b2225',
          }}
        >
          <span
            style={{
              fontFamily: "'Caveat', cursive",
              fontSize: '18px',
              color: '#4f3f3a',
            }}
          >
            B-Side of Nowhere — Thank you for listening on 91.7 FM.
          </span>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              className="ending-action-btn"
              onClick={onReplayChapters}
              style={{
                background: '#a83238',
                color: '#faf3e5',
              }}
            >
              <Layers size={15} />
              <span>Play Again / Chapter Select</span>
            </button>

            <button
              type="button"
              className="ending-action-btn"
              onClick={onReturnToTitle}
              style={{
                background: '#231b1e',
                color: '#f4ebd9',
              }}
            >
              <ArrowLeft size={15} />
              <span>Return to Title</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default EndingSummary;
