import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Radio, Sparkles, Wind } from 'lucide-react';
import type { ActId, StoryState } from '../types';

export interface AmbientChatterProps {
  act: ActId;
  visible: boolean;
  storyState: StoryState;
}

type ChatterTone = 'thought' | 'overheard' | 'radio' | 'ambient';

interface ChatterLine {
  id: string;
  text: string;
  tone: ChatterTone;
}

const MIN_INTERVAL_MS = 11000;
const MAX_INTERVAL_MS = 16000;
const VISIBLE_DURATION_MS = 6000;

function randomDelayMs(): number {
  return MIN_INTERVAL_MS + Math.floor(Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS + 1));
}

function buildChatterPool(act: ActId, storyState: StoryState): ChatterLine[] {
  const pool: ChatterLine[] = [];

  switch (act) {
    case 1:
      pool.push(
        {
          id: 'act1_mom_scratch',
          tone: 'thought',
          text: "Peyton: 'Mom always said every scratch on a record is proof somebody listened.'",
        },
        {
          id: 'act1_comet_radio',
          tone: 'radio',
          text: "Radio bleed from the Comet: '...ninety-one point seven, dead air until midnight...'",
        },
        {
          id: 'act1_mara_lighter',
          tone: 'thought',
          text: "Peyton: 'Mara left her turquoise lighter on my windowsill sixteen days ago and never came back.'",
        },
        {
          id: 'act1_pine_needles',
          tone: 'ambient',
          text: 'Pine needles brush the bedroom screen like static on an empty side B.',
        },
      );
      if (storyState.rewindCount > 0) {
        pool.push({
          id: 'act1_ozone_rewind',
          tone: 'thought',
          text: "Peyton: 'My fingertips still taste like ozone and copper every time the reel snaps back.'",
        });
      }
      if (storyState.knownClues.length > 0) {
        pool.push({
          id: 'act1_clue_thread',
          tone: 'thought',
          text: "Peyton: 'Thirty-four dollars short, a pawn ticket, and a missing van. Everything ties to tonight.'",
        });
      }
      break;

    case 2:
      pool.push(
        {
          id: 'act2_crowd_mara',
          tone: 'overheard',
          text: "Crowd chatter: 'Wait—isn't that Mara's old bandmate?'",
        },
        {
          id: 'act2_jude_tuning',
          tone: 'overheard',
          text: "Jude tuning backstage: '...sharp on the B string again...'",
        },
        {
          id: 'act2_cole_gain',
          tone: 'overheard',
          text: "Cole wiping the bar: 'Keep the gain under seven or Julian's amp tech cries.'",
        },
        {
          id: 'act2_neon_brick',
          tone: 'ambient',
          text: 'Magenta neon hums against rain-slick brick outside The Static Room alley door.',
        },
      );
      if (storyState.majorChoices.choice_act1_jude_debt?.optionId === 'cover_for_jude') {
        pool.push({
          id: 'act2_jude_cover',
          tone: 'overheard',
          text: "Jude mutters near the risers: 'Thanks for covering with Cole. Just get us through soundcheck.'",
        });
      }
      break;

    case 3:
      pool.push(
        {
          id: 'act3_foghorn',
          tone: 'ambient',
          text: 'Distant foghorn groans across Pinehaven harbor...',
        },
        {
          id: 'act3_teal_van',
          tone: 'ambient',
          text: "Salt spray hisses against Mara's rusted teal van parked beside the pilings.",
        },
        {
          id: 'act3_tide_gulls',
          tone: 'thought',
          text: "Peyton: 'Tide's climbing fast—even the gull cries sound pitch-shifted through the squall.'",
        },
        {
          id: 'act3_comet_hood',
          tone: 'ambient',
          text: "Rain drums a crooked 4/4 rhythm across the Mercury Comet's hood.",
        },
      );
      if (storyState.knownClues.length >= 2) {
        pool.push({
          id: 'act3_clues_vault',
          tone: 'thought',
          text: "Peyton: 'Every receipt and tape splice points straight back to Julian's 91.7 darkroom.'",
        });
      }
      break;

    case 4:
      pool.push(
        {
          id: 'act4_sloane_meter',
          tone: 'overheard',
          text: "Sloane on headphones: 'Meter's still pinned red, keep your voice down...'",
        },
        {
          id: 'act4_ballast',
          tone: 'ambient',
          text: 'A fluorescent ballast ticks inside the red-safelit darkroom.',
        },
        {
          id: 'act4_tape_shelves',
          tone: 'ambient',
          text: 'Master reels whisper behind steel shelving—thirty years of locked Pinehaven songs.',
        },
        {
          id: 'act4_intercom',
          tone: 'radio',
          text: "KPINE studio monitor: '...carrier wave steady on ninety-one point seven...'",
        },
      );
      if (storyState.rewindCount >= 2) {
        pool.push({
          id: 'act4_sloane_flicker',
          tone: 'overheard',
          text: "Sloane whispers: 'Did that ON AIR lamp just flicker twice, or is the transformer dying?'",
        });
      }
      break;

    case 5:
      pool.push(
        {
          id: 'act5_chimes_static',
          tone: 'radio',
          text: "Wind chimes in the static: '...people always leave, unless they don't...'",
        },
        {
          id: 'act5_lightning_harbor',
          tone: 'ambient',
          text: "Lightning sketches white chalk lines over Gray Harbor's breakwater.",
        },
        {
          id: 'act5_repeater_hum',
          tone: 'ambient',
          text: 'The rooftop repeater tower hums like a bow drawn across cold steel.',
        },
        {
          id: 'act5_jude_rooftop',
          tone: 'overheard',
          text: "Jude shouts over the squall: 'Whatever you spin on 91.7, we're right behind you!'",
        },
      );
      if (storyState.collectedVinyls.length >= 5) {
        pool.push({
          id: 'act5_bag_vinyls',
          tone: 'thought',
          text: "Peyton: 'All those stolen pressings in my bag—and ten seconds left on Mom's tape.'",
        });
      }
      break;
  }

  return pool;
}

function ToneIcon({ tone }: { tone: ChatterTone }): React.ReactElement {
  switch (tone) {
    case 'radio':
      return <Radio size={13} strokeWidth={2} aria-hidden="true" />;
    case 'overheard':
      return <Headphones size={13} strokeWidth={2} aria-hidden="true" />;
    case 'ambient':
      return <Wind size={13} strokeWidth={2} aria-hidden="true" />;
    case 'thought':
    default:
      return <Sparkles size={13} strokeWidth={2} aria-hidden="true" />;
  }
}

export const AmbientChatter: React.FC<AmbientChatterProps> = ({ act, visible, storyState }) => {
  const [activeLine, setActiveLine] = useState<ChatterLine | null>(null);
  const [isShowing, setIsShowing] = useState(false);

  const lastShownIdRef = useRef<string | null>(null);
  const poolRef = useRef<ChatterLine[]>([]);

  const pool = useMemo(() => buildChatterPool(act, storyState), [act, storyState]);
  poolRef.current = pool;

  useEffect(() => {
    if (!visible) {
      setIsShowing(false);
      const clearTimer = window.setTimeout(() => {
        setActiveLine(null);
      }, 280);
      return () => window.clearTimeout(clearTimer);
    }

    let cancelled = false;
    let spawnTimer: number | null = null;
    let hideTimer: number | null = null;
    let clearTimer: number | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      spawnTimer = window.setTimeout(() => {
        if (cancelled) return;
        const currentPool = poolRef.current;
        if (currentPool.length === 0) return;

        const candidates =
          currentPool.length > 1
            ? currentPool.filter((item) => item.id !== lastShownIdRef.current)
            : currentPool;
        const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? currentPool[0];
        lastShownIdRef.current = picked.id;

        setActiveLine(picked);
        setIsShowing(true);

        hideTimer = window.setTimeout(() => {
          if (cancelled) return;
          setIsShowing(false);
          clearTimer = window.setTimeout(() => {
            if (!cancelled) {
              setActiveLine(null);
              scheduleNext();
            }
          }, 420);
        }, VISIBLE_DURATION_MS);
      }, randomDelayMs());
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (spawnTimer !== null) window.clearTimeout(spawnTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [act, visible]);

  if (!activeLine) {
    return null;
  }

  return (
    <div
      className={`bsn-ambient-chatter${isShowing ? ' is-visible' : ''} bsn-ambient-chatter--${activeLine.tone}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="bsn-ambient-chatter__icon">
        <ToneIcon tone={activeLine.tone} />
      </span>
      <span className="bsn-ambient-chatter__text">{activeLine.text}</span>
    </div>
  );
};

export default AmbientChatter;
