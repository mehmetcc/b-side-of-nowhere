import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Disc3,
  FileText,
  GitBranch,
  Lock,
  Music,
  Pencil,
  Play,
  Quote,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { TRACK_CATALOG } from '../audio/tracks';
import { CHARACTER_BIOS, MAJOR_CHOICE_SUMMARY_META } from '../story/lore/charactersBio';
import { JOURNAL_CATALOG } from '../story/lore/journalTemplates';
import { SKETCH_CATALOG } from '../story/lore/sketches';
import { VINYL_CATALOG } from '../story/lore/vinylCatalog';
import type { ActId, SketchArtwork, StoryState, TrackId } from '../types';

export type SketchbookTab = 'sketches' | 'journal' | 'people' | 'vinyls' | 'choices';

export interface CapturedSketch {
  id: string;
  act: ActId;
  label: string;
  dataUrl: string;
  capturedAt: string;
}

export interface SketchbookModalProps {
  storyState: StoryState;
  currentTrack: TrackId | null;
  initialTab?: SketchbookTab;
  jukeboxUnlockAll?: boolean;
  capturedSketches?: CapturedSketch[];
  onPlayTrack: (trackId: TrackId) => void;
  onClose: () => void;
}

const ROMAN_ACTS: Record<ActId, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
};

const SPIRAL_RINGS = Array.from({ length: 14 }, (_, idx) => idx);

const VINYL_COVER_ART: Record<TrackId, string> = {
  october_static: './art/poster_bside_vinyl.jpg',
  velvet_feedback: './art/poster_static_room.jpg',
  burn_the_feedback: './art/poster_static_room.jpg',
  ghost_on_91_7: './art/poster_static_room.jpg',
  moms_vinyl: './art/poster_bside_vinyl.jpg',
  pier_rain_elegy: './art/poster_bside_vinyl.jpg',
  needle_in_the_red: './art/poster_static_room.jpg',
  people_always_leave: './art/poster_bside_vinyl.jpg',
};

function getTrustDescriptor(score: number, isJulian: boolean): { label: string; tone: string } {
  if (isJulian) {
    if (score >= 60) return { label: 'Leveraged', tone: '#9aaec7' };
    if (score >= 35) return { label: 'Wary', tone: '#d98a2b' };
    return { label: 'Adversarial', tone: '#a83238' };
  }
  if (score >= 80) return { label: 'Unbreakable', tone: '#2d7a6e' };
  if (score >= 60) return { label: 'Trusted', tone: '#3f6a8a' };
  if (score >= 40) return { label: 'Guarded', tone: '#b87624' };
  return { label: 'Strained', tone: '#a83238' };
}

const SKETCHBOOK_STYLES = `
  @keyframes sketchbook-fade-in {
    from { opacity: 0; transform: translateY(10px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes sketchbook-vinyl-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  @keyframes sketchbook-eq-pulse {
    0%, 100% { transform: scaleY(0.4); }
    50% { transform: scaleY(1); }
  }
  .sketchbook-overlay {
    position: fixed;
    inset: 0;
    z-index: 60;
    pointer-events: auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 18px;
    background: radial-gradient(circle at 50% 35%, rgba(30, 22, 24, 0.84), rgba(11, 9, 11, 0.94));
    backdrop-filter: blur(6px);
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    color: var(--ink-charcoal, #1e191b);
  }
  .sketchbook-book {
    position: relative;
    width: min(1120px, 100%);
    height: min(86vh, 780px);
    display: flex;
    flex-direction: column;
    background-color: var(--paper-warm, #f4ead5);
    background-image:
      radial-gradient(circle at 18% 20%, rgba(168, 50, 56, 0.045) 0%, transparent 45%),
      radial-gradient(circle at 85% 82%, rgba(217, 138, 43, 0.06) 0%, transparent 42%),
      linear-gradient(180deg, rgba(255, 252, 244, 0.5) 0%, rgba(226, 211, 184, 0.38) 100%);
    border: 2px solid #2b2225;
    border-radius: 6px 14px 14px 6px;
    box-shadow:
      0 24px 64px rgba(0, 0, 0, 0.65),
      inset 0 0 42px rgba(92, 68, 42, 0.14),
      -8px 8px 0 #261d20;
    overflow: hidden;
    animation: sketchbook-fade-in 0.22s ease-out;
  }
  .sketchbook-spiral-rail {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 38px;
    background: linear-gradient(90deg, rgba(35, 27, 30, 0.18) 0%, rgba(35, 27, 30, 0.05) 68%, transparent 100%);
    border-right: 1px dashed rgba(43, 34, 37, 0.18);
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 16px 0;
    pointer-events: none;
    z-index: 4;
  }
  .sketchbook-spiral-coil {
    position: relative;
    width: 34px;
    height: 16px;
    display: flex;
    align-items: center;
  }
  .sketchbook-spiral-hole {
    position: absolute;
    right: 3px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #231b1e;
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.75);
  }
  .sketchbook-spiral-wire {
    position: relative;
    left: -6px;
    width: 32px;
    height: 8px;
    border-radius: 999px;
    background: linear-gradient(180deg, #b8b2ab 0%, #5c5652 50%, #242021 100%);
    border: 1px solid #181416;
    box-shadow: 0 2px 3px rgba(0, 0, 0, 0.35);
    transform: rotate(-7deg);
  }
  .sketchbook-inner {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding-left: 40px;
    min-height: 0;
  }
  .sketchbook-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 24px 12px 18px;
    border-bottom: 2px solid rgba(35, 27, 30, 0.16);
    background: linear-gradient(180deg, rgba(235, 222, 198, 0.65), rgba(244, 235, 217, 0.2));
  }
  .sketchbook-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 10px 24px 0 18px;
    border-bottom: 2px solid #2b2225;
    background: rgba(43, 34, 37, 0.045);
  }
  .sketchbook-tab-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 9px 14px;
    border: 1.5px solid #2b2225;
    border-bottom: none;
    border-radius: 7px 7px 0 0;
    background: #e5d6bb;
    color: #3a2f32;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 13px;
    cursor: pointer;
    transition: transform 0.14s ease, background-color 0.14s ease, color 0.14s ease;
    box-shadow: inset 0 -3px 6px rgba(43, 34, 37, 0.09);
  }
  .sketchbook-tab-btn:hover {
    background: #efe3cc;
    transform: translateY(-2px);
  }
  .sketchbook-tab-btn.is-active {
    background: var(--paper-warm, #f4ead5);
    color: #161113;
    font-weight: 700;
    transform: translateY(2px);
    padding-bottom: 11px;
    box-shadow:
      0 -2px 0 #a83238 inset,
      inset 4px 0 10px rgba(168, 50, 56, 0.08);
  }
  .sketchbook-scroll-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 20px 24px 26px 18px;
    scrollbar-width: thin;
    scrollbar-color: rgba(43, 34, 37, 0.35) transparent;
  }
  .sketchbook-grid-sketches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
    gap: 18px;
  }
  .sketchbook-sketch-card {
    position: relative;
    display: flex;
    flex-direction: column;
    background: #faf3e5;
    border: 1.5px solid #2b2225;
    border-radius: 4px;
    padding: 10px 10px 12px;
    box-shadow: 3px 4px 0 rgba(35, 27, 30, 0.16);
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }
  .sketchbook-sketch-card.is-unlocked {
    cursor: pointer;
  }
  .sketchbook-sketch-card.is-unlocked:hover {
    transform: translateY(-3px) rotate(-0.4deg);
    box-shadow: 5px 7px 0 rgba(168, 50, 56, 0.26);
  }
  .sketchbook-sketch-card.is-locked {
    background: #e9dec7;
    border-style: dashed;
    border-color: rgba(43, 34, 37, 0.45);
    box-shadow: none;
  }
  .sketchbook-torn-placeholder {
    position: relative;
    width: 100%;
    aspect-ratio: 360 / 260;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 16px;
    background:
      radial-gradient(circle at 50% 45%, rgba(30, 24, 27, 0.12), rgba(30, 24, 27, 0.24)),
      repeating-linear-gradient(
        -45deg,
        rgba(30, 24, 27, 0.04) 0px,
        rgba(30, 24, 27, 0.04) 6px,
        transparent 6px,
        transparent 12px
      );
    clip-path: polygon(
      2% 4%, 14% 1%, 28% 5%, 45% 2%, 63% 6%, 82% 1%, 97% 5%,
      99% 25%, 96% 48%, 99% 73%, 96% 96%,
      79% 99%, 61% 95%, 42% 99%, 22% 95%, 4% 98%,
      1% 78%, 4% 52%, 1% 28%
    );
    color: #2f2629;
  }
  .sketchbook-mural-banner {
    display: grid;
    grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
    gap: 16px;
    align-items: center;
    background: linear-gradient(155deg, #fbf4e6 0%, #efe1c6 100%);
    border: 1.5px solid #2b2225;
    border-radius: 6px;
    padding: 12px;
    margin-bottom: 18px;
    box-shadow: 4px 5px 0 rgba(35, 27, 30, 0.16);
    cursor: pointer;
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }
  .sketchbook-mural-banner:hover {
    transform: translateY(-2px);
    box-shadow: 5px 7px 0 rgba(168, 50, 56, 0.24);
  }
  .sketchbook-polaroid-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 20px;
  }
  @media (max-width: 680px) {
    .sketchbook-mural-banner {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .sketchbook-polaroid {
    position: relative;
    background: #fcf7ec;
    border: 1.5px solid #2b2225;
    padding: 12px 12px 16px;
    box-shadow: 4px 6px 0 rgba(30, 24, 27, 0.18);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .sketchbook-vinyl-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 18px;
  }
  .sketchbook-vinyl-disc {
    width: 78px;
    height: 78px;
    border-radius: 50%;
    background:
      radial-gradient(circle at center, transparent 0 11px, rgba(244, 235, 217, 0.18) 12px, transparent 13px),
      repeating-radial-gradient(circle at center, #141113 0 2px, #252023 2px 4px);
    border: 2px solid #0e0b0d;
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .sketchbook-vinyl-disc.is-spinning {
    animation: sketchbook-vinyl-spin 2.8s linear infinite;
  }
  .sketchbook-close-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 12px;
    border: 1.5px solid #2b2225;
    border-radius: 6px;
    background: #231b1e;
    color: #f4ebd9;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 12px;
    cursor: pointer;
    transition: background-color 0.15s ease, transform 0.15s ease;
  }
  .sketchbook-close-btn:hover {
    background: #a83238;
    transform: translateY(-1px);
  }
  .sketchbook-play-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 13px;
    border: 1.5px solid #1e191b;
    border-radius: 5px;
    font-family: 'Special Elite', 'Courier New', monospace;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.12s ease, background-color 0.12s ease;
  }
  .sketchbook-play-btn:hover {
    transform: translateY(-1px);
  }
  @media (max-width: 640px) {
    .sketchbook-overlay {
      padding: 8px;
    }
    .sketchbook-book {
      height: 94vh;
    }
    .sketchbook-spiral-rail {
      width: 24px;
    }
    .sketchbook-spiral-wire {
      width: 22px;
      height: 6px;
    }
    .sketchbook-spiral-hole {
      width: 7px;
      height: 7px;
    }
    .sketchbook-inner {
      padding-left: 26px;
    }
    .sketchbook-header,
    .sketchbook-tabs,
    .sketchbook-scroll-body {
      padding-left: 12px;
      padding-right: 12px;
    }
  }
  .sketchbook-field-sketches {
    margin-bottom: 20px;
    padding: 14px 16px 12px;
    background: linear-gradient(160deg, #f7efe0 0%, #efe2c8 100%);
    border: 1.5px solid #2b2225;
    border-radius: 6px;
    box-shadow: 4px 5px 0 rgba(35, 27, 30, 0.14);
  }
  .sketchbook-field-sketches-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .sketchbook-field-sketches-strip {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    padding: 4px 2px 12px;
    scrollbar-width: thin;
    scrollbar-color: rgba(43, 34, 37, 0.35) transparent;
  }
  .sketchbook-field-sketch {
    position: relative;
    flex: 0 0 auto;
    width: 168px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: #fcf7ec;
    border: 1.5px solid #2b2225;
    padding: 9px 9px 12px;
    box-shadow: 3px 4px 0 rgba(30, 24, 27, 0.18);
    cursor: pointer;
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }
  .sketchbook-field-sketch:nth-child(odd) {
    transform: rotate(-1deg);
  }
  .sketchbook-field-sketch:nth-child(even) {
    transform: rotate(1deg);
  }
  .sketchbook-field-sketch:hover,
  .sketchbook-field-sketch:focus-visible {
    transform: translateY(-3px) rotate(0deg);
    box-shadow: 5px 7px 0 rgba(168, 50, 56, 0.24);
    outline: none;
  }
`;

export const SketchbookModal: React.FC<SketchbookModalProps> = ({
  storyState,
  currentTrack,
  initialTab = 'sketches',
  jukeboxUnlockAll = false,
  capturedSketches,
  onPlayTrack,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SketchbookTab>(initialTab);
  const [actFilter, setActFilter] = useState<'all' | ActId>('all');
  const [zoomedSketch, setZoomedSketch] = useState<SketchArtwork | null>(null);
  const [zoomedMural, setZoomedMural] = useState(false);
  const [zoomedCapturedSketch, setZoomedCapturedSketch] = useState<CapturedSketch | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const unlockedSketchSet = useMemo(
    () => new Set(storyState.unlockedSketches),
    [storyState.unlockedSketches],
  );

  const unlockedSketchesOrdered = useMemo(
    () => SKETCH_CATALOG.filter((sketch) => unlockedSketchSet.has(sketch.id)),
    [unlockedSketchSet],
  );

  const filteredSketches = useMemo(() => {
    if (actFilter === 'all') {
      return SKETCH_CATALOG;
    }
    return SKETCH_CATALOG.filter((sketch) => sketch.act === actFilter);
  }, [actFilter]);

  const chronologicalJournalEntries = useMemo(
    () =>
      Object.values(JOURNAL_CATALOG).filter((entry) =>
        storyState.unlockedJournalIds.includes(entry.id),
      ),
    [storyState.unlockedJournalIds],
  );

  const unlockedVinylCount = useMemo(() => {
    if (jukeboxUnlockAll) {
      return VINYL_CATALOG.length;
    }
    return VINYL_CATALOG.filter((v) => storyState.collectedVinyls.includes(v.trackId)).length;
  }, [jukeboxUnlockAll, storyState.collectedVinyls]);

  const completedChoiceCount = useMemo(
    () =>
      MAJOR_CHOICE_SUMMARY_META.filter((item) => Boolean(storyState.majorChoices[item.choiceId]))
        .length,
    [storyState.majorChoices],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (zoomedCapturedSketch) {
          setZoomedCapturedSketch(null);
          return;
        }
        if (zoomedMural) {
          setZoomedMural(false);
          return;
        }
        if (zoomedSketch) {
          setZoomedSketch(null);
          return;
        }
        onClose();
        return;
      }

      if (zoomedCapturedSketch && capturedSketches && capturedSketches.length > 1) {
        const idx = capturedSketches.findIndex((s) => s.id === zoomedCapturedSketch.id);
        if (idx === -1) return;
        if (event.key === 'ArrowRight') {
          setZoomedCapturedSketch(capturedSketches[(idx + 1) % capturedSketches.length]);
        } else if (event.key === 'ArrowLeft') {
          setZoomedCapturedSketch(
            capturedSketches[(idx - 1 + capturedSketches.length) % capturedSketches.length],
          );
        }
      }

      if (zoomedSketch && unlockedSketchesOrdered.length > 1) {
        const idx = unlockedSketchesOrdered.findIndex((s) => s.id === zoomedSketch.id);
        if (idx === -1) return;
        if (event.key === 'ArrowRight') {
          const next = unlockedSketchesOrdered[(idx + 1) % unlockedSketchesOrdered.length];
          setZoomedSketch(next);
        } else if (event.key === 'ArrowLeft') {
          const prev =
            unlockedSketchesOrdered[
              (idx - 1 + unlockedSketchesOrdered.length) % unlockedSketchesOrdered.length
            ];
          setZoomedSketch(prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [capturedSketches, onClose, unlockedSketchesOrdered, zoomedCapturedSketch, zoomedMural, zoomedSketch]);

  const handleSelectTab = (tab: SketchbookTab) => {
    setActiveTab(tab);
    audioEngine.playSfx('page_turn');
  };

  const handleOpenSketch = (sketch: SketchArtwork) => {
    setZoomedSketch(sketch);
    audioEngine.playSfx('ink_click');
  };

  const handleNavigateZoom = (direction: -1 | 1) => {
    if (!zoomedSketch || unlockedSketchesOrdered.length === 0) return;
    const currentIndex = unlockedSketchesOrdered.findIndex((s) => s.id === zoomedSketch.id);
    if (currentIndex === -1) return;
    const nextIndex =
      (currentIndex + direction + unlockedSketchesOrdered.length) %
      unlockedSketchesOrdered.length;
    setZoomedSketch(unlockedSketchesOrdered[nextIndex]);
    audioEngine.playSfx('page_turn');
  };

  const handleNavigateCapturedZoom = (direction: -1 | 1) => {
    if (!zoomedCapturedSketch || !capturedSketches || capturedSketches.length === 0) return;
    const currentIndex = capturedSketches.findIndex((s) => s.id === zoomedCapturedSketch.id);
    if (currentIndex === -1) return;
    const nextIndex =
      (currentIndex + direction + capturedSketches.length) % capturedSketches.length;
    setZoomedCapturedSketch(capturedSketches[nextIndex]);
    audioEngine.playSfx('page_turn');
  };

  const handlePlayVinyl = (trackId: TrackId) => {
    audioEngine.playSfx('walkman_click');
    onPlayTrack(trackId);
  };

  const currentTrackMeta = currentTrack ? TRACK_CATALOG[currentTrack] : null;
  const totalJournalEntries = Object.keys(JOURNAL_CATALOG).length;

  const tabs: Array<{
    id: SketchbookTab;
    label: string;
    badge: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'sketches',
      label: 'Sketchbook',
      badge: `${unlockedSketchesOrdered.length}/${SKETCH_CATALOG.length}`,
      icon: <Pencil size={14} />,
    },
    {
      id: 'journal',
      label: 'Journal',
      badge: `${chronologicalJournalEntries.length}/${totalJournalEntries}`,
      icon: <BookOpen size={14} />,
    },
    {
      id: 'people',
      label: 'People',
      badge: `${CHARACTER_BIOS.length}`,
      icon: <Users size={14} />,
    },
    {
      id: 'vinyls',
      label: 'Vinyl Crate',
      badge: `${unlockedVinylCount}/${VINYL_CATALOG.length}`,
      icon: <Disc3 size={14} />,
    },
    {
      id: 'choices',
      label: 'Choices',
      badge: `${completedChoiceCount}/${MAJOR_CHOICE_SUMMARY_META.length}`,
      icon: <GitBranch size={14} />,
    },
  ];

  return (
    <div
      className="sketchbook-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Peyton's Spiral-Bound Sketchbook"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <style>{SKETCHBOOK_STYLES}</style>

      <div className="sketchbook-book">
        {/* Spiral wire binding along left spine */}
        <div className="sketchbook-spiral-rail" aria-hidden="true">
          {SPIRAL_RINGS.map((ring) => (
            <div key={ring} className="sketchbook-spiral-coil">
              <span className="sketchbook-spiral-hole" />
              <span className="sketchbook-spiral-wire" />
            </div>
          ))}
        </div>

        <div className="sketchbook-inner">
          {/* Sketchbook Header */}
          <header className="sketchbook-header">
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                    fontSize: 'clamp(1.15rem, 2.2vw, 1.55rem)',
                    letterSpacing: '0.03em',
                    color: '#1b1517',
                  }}
                >
                  PEYTON&apos;S SKETCHBOOK
                </h2>
                <span
                  style={{
                    padding: '2px 9px',
                    borderRadius: '999px',
                    background: '#231b1e',
                    color: '#f4ebd9',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '11px',
                    letterSpacing: '0.06em',
                  }}
                >
                  ACT {ROMAN_ACTS[storyState.currentAct]} OF V
                </span>
                {storyState.rewindCount > 0 && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'rgba(91, 192, 203, 0.16)',
                      border: '1px solid rgba(47, 127, 140, 0.45)',
                      color: '#1f5a64',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '11px',
                    }}
                  >
                    <RotateCcw size={11} />
                    {storyState.rewindCount} {storyState.rewindCount === 1 ? 'Rewind' : 'Rewinds'}
                  </span>
                )}
              </div>
              <p
                style={{
                  margin: '3px 0 0',
                  fontFamily: "'Caveat', cursive",
                  fontSize: '16px',
                  color: '#5a4842',
                }}
              >
                Pinehaven &amp; Gray Harbor, OR — Charcoal, Tape Hiss &amp; Stolen Records
              </p>
            </div>

            <button
              type="button"
              className="sketchbook-close-btn"
              onClick={onClose}
              aria-label="Close sketchbook"
            >
              <X size={15} />
              <span>Close</span>
            </button>
          </header>

          {/* Ink-Stained Tabs */}
          <nav className="sketchbook-tabs" role="tablist" aria-label="Sketchbook sections">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`sketchbook-tab-btn${isActive ? ' is-active' : ''}`}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '1px 6px',
                      borderRadius: '999px',
                      background: isActive
                        ? 'rgba(168, 50, 56, 0.14)'
                        : 'rgba(43, 34, 37, 0.1)',
                      color: isActive ? '#8d2429' : '#4a3d40',
                    }}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Main Tab Content */}
          <div className="sketchbook-scroll-body">
            {/* ============================================================== */}
            {/* TAB 1: SKETCHBOOK                                              */}
            {/* ============================================================== */}
            {activeTab === 'sketches' && (
              <section aria-label="Charcoal Sketches">
                {/* Field Sketches (Captured Live) — fresh charcoal taped above the catalog */}
                {capturedSketches && capturedSketches.length > 0 && (
                  <div className="sketchbook-field-sketches">
                    <div className="sketchbook-field-sketches-header">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '9px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: '#a83238',
                            color: '#f4ead5',
                            fontFamily: "'Special Elite', monospace",
                            fontSize: '10px',
                            letterSpacing: '0.07em',
                          }}
                        >
                          <Sparkles size={11} />
                          CAPTURED LIVE
                        </span>
                        <h3
                          style={{
                            margin: 0,
                            fontFamily: "'Permanent Marker', cursive, sans-serif",
                            fontSize: '17px',
                            color: '#1b1517',
                          }}
                        >
                          Field Sketches
                        </h3>
                      </div>
                      <span
                        style={{
                          fontFamily: "'Special Elite', monospace",
                          fontSize: '11px',
                          color: '#6b5b53',
                        }}
                      >
                        {capturedSketches.length}{' '}
                        {capturedSketches.length === 1 ? 'page' : 'pages'} snapped in the field —
                        click to zoom
                      </span>
                    </div>

                    <div className="sketchbook-field-sketches-strip">
                      {capturedSketches.map((sketch) => (
                        <article
                          key={sketch.id}
                          className="sketchbook-field-sketch"
                          role="button"
                          tabIndex={0}
                          aria-label={`Inspect captured field sketch: ${sketch.label}`}
                          onClick={() => {
                            setZoomedCapturedSketch(sketch);
                            audioEngine.playSfx('ink_click');
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setZoomedCapturedSketch(sketch);
                              audioEngine.playSfx('ink_click');
                            }
                          }}
                        >
                          <div
                            style={{
                              position: 'relative',
                              width: '100%',
                              aspectRatio: '4 / 3',
                              border: '1px solid rgba(35, 27, 30, 0.35)',
                              background: '#f3ead8',
                              overflow: 'hidden',
                            }}
                          >
                            <img
                              src={sketch.dataUrl}
                              alt={`${sketch.label} field sketch`}
                              style={{
                                display: 'block',
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                              }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: '6px',
                                left: '6px',
                                padding: '2px 6px',
                                background: 'rgba(27, 21, 23, 0.85)',
                                color: '#f4ead5',
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '9px',
                                borderRadius: '3px',
                              }}
                            >
                              ACT {ROMAN_ACTS[sketch.act]}
                            </span>
                            <span
                              style={{
                                position: 'absolute',
                                bottom: '6px',
                                right: '6px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '2px 6px',
                                background: 'rgba(244, 234, 213, 0.92)',
                                border: '1px solid #2b2225',
                                borderRadius: '3px',
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '9px',
                                color: '#1e191b',
                              }}
                            >
                              <ZoomIn size={10} />
                              Zoom
                            </span>
                          </div>

                          <div
                            style={{
                              fontFamily: "'Caveat', cursive",
                              fontSize: '15px',
                              lineHeight: 1.25,
                              color: '#2e2427',
                            }}
                          >
                            {sketch.label}
                          </div>

                          <div
                            style={{
                              marginTop: 'auto',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '9px',
                              letterSpacing: '0.04em',
                              color: '#7a2f32',
                              borderTop: '1px dashed rgba(43, 34, 37, 0.22)',
                              paddingTop: '6px',
                            }}
                          >
                            <Calendar size={11} />
                            {sketch.capturedAt}
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '16px',
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                      color: '#3f3437',
                    }}
                  >
                    {unlockedSketchesOrdered.length} / {SKETCH_CATALOG.length} charcoal memories
                    captured — click any unlocked page to inspect closer.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(['all', 1, 2, 3, 4, 5] as const).map((filterVal) => {
                      const selected = actFilter === filterVal;
                      return (
                        <button
                          key={String(filterVal)}
                          type="button"
                          onClick={() => setActFilter(filterVal)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            border: '1px solid #2b2225',
                            background: selected ? '#231b1e' : 'transparent',
                            color: selected ? '#f4ebd9' : '#2b2225',
                            fontFamily: "'Special Elite', monospace",
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          {filterVal === 'all' ? 'All 15' : `Act ${ROMAN_ACTS[filterVal]}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Featured Hand-Painted Wall Mural Study */}
                <article
                  className="sketchbook-mural-banner"
                  role="button"
                  tabIndex={0}
                  aria-label="Inspect featured Wall Mural Study"
                  onClick={() => {
                    setZoomedMural(true);
                    audioEngine.playSfx('ink_click');
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setZoomedMural(true);
                      audioEngine.playSfx('ink_click');
                    }
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '16 / 10',
                      border: '1.5px solid #2b2225',
                      borderRadius: '3px',
                      overflow: 'hidden',
                      background: '#221a1e',
                    }}
                  >
                    {!failedImages.mural_study ? (
                      <img
                        src="./art/mural_people_always_leave.jpg"
                        alt="Wall Mural Study: People Always Leave"
                        onError={() => markImageFailed('mural_study')}
                        style={{
                          display: 'block',
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#f4ebd9',
                          fontFamily: "'Permanent Marker', cursive",
                          fontSize: '15px',
                          padding: '12px',
                          textAlign: 'center',
                        }}
                      >
                        PEOPLE ALWAYS LEAVE
                      </div>
                    )}
                    <span
                      style={{
                        position: 'absolute',
                        top: '7px',
                        left: '7px',
                        padding: '2px 7px',
                        borderRadius: '3px',
                        background: 'rgba(27, 21, 23, 0.88)',
                        color: '#f4ebd9',
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '10px',
                        letterSpacing: '0.06em',
                      }}
                    >
                      FEATURED STUDY
                    </span>
                    <span
                      style={{
                        position: 'absolute',
                        bottom: '7px',
                        right: '7px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 7px',
                        background: 'rgba(244, 235, 217, 0.92)',
                        border: '1px solid #2b2225',
                        borderRadius: '3px',
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '10px',
                        color: '#1e191b',
                      }}
                    >
                      <ZoomIn size={11} />
                      Inspect
                    </span>
                  </div>

                  <div>
                    <div
                      style={{
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '11px',
                        color: '#7a2f32',
                        letterSpacing: '0.05em',
                      }}
                    >
                      PEYTON&apos;S BEDROOM WALL // ACRYL &amp; CHARCOAL
                    </div>
                    <h3
                      style={{
                        margin: '4px 0 4px',
                        fontFamily: "'Permanent Marker', cursive, sans-serif",
                        fontSize: '20px',
                        color: '#1b1517',
                      }}
                    >
                      Wall Mural Study
                    </h3>
                    <p
                      style={{
                        margin: '0 0 8px',
                        fontSize: '13px',
                        lineHeight: 1.45,
                        color: '#3f3437',
                      }}
                    >
                      A painted study of the weathered bedroom mural—&ldquo;People Always
                      Leave&rdquo;—above Peyton&apos;s bed before October unspools.
                    </p>
                    <p
                      style={{
                        margin: 0,
                        fontFamily: "'Caveat', cursive",
                        fontSize: '17px',
                        lineHeight: 1.3,
                        color: '#2e2427',
                        borderTop: '1px dashed rgba(43, 34, 37, 0.22)',
                        paddingTop: '7px',
                      }}
                    >
                      &ldquo;Painted it in sophomore fall after Mom&apos;s tape stopped spinning.
                      Mara wrote the second half in silver ink.&rdquo;
                    </p>
                  </div>
                </article>

                <div className="sketchbook-grid-sketches">
                  {filteredSketches.map((sketch) => {
                    const isUnlocked = unlockedSketchSet.has(sketch.id);

                    if (!isUnlocked) {
                      return (
                        <article
                          key={sketch.id}
                          className="sketchbook-sketch-card is-locked"
                          aria-label={`Locked sketch from Act ${sketch.act}`}
                        >
                          <div className="sketchbook-torn-placeholder">
                            <Lock
                              size={22}
                              style={{ marginBottom: '8px', opacity: 0.65, color: '#3b3033' }}
                            />
                            <span
                              style={{
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '12px',
                                lineHeight: 1.45,
                                maxWidth: '190px',
                              }}
                            >
                              Explore Pinehaven to sketch this memory
                            </span>
                          </div>
                          <div
                            style={{
                              marginTop: '10px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              color: '#6b5b53',
                            }}
                          >
                            <span>ACT {ROMAN_ACTS[sketch.act]} MEMORY</span>
                            <span>UNSKETCHED</span>
                          </div>
                        </article>
                      );
                    }

                    return (
                      <article
                        key={sketch.id}
                        className="sketchbook-sketch-card is-unlocked"
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect sketch: ${sketch.title}`}
                        onClick={() => handleOpenSketch(sketch)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleOpenSketch(sketch);
                          }
                        }}
                      >
                        <div
                          style={{
                            position: 'relative',
                            width: '100%',
                            aspectRatio: '360 / 260',
                            border: '1px solid rgba(35, 27, 30, 0.3)',
                            background: '#f3ead8',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{ width: '100%', height: '100%' }}
                            dangerouslySetInnerHTML={{ __html: sketch.svgMarkup }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              top: '7px',
                              left: '7px',
                              padding: '2px 7px',
                              background: 'rgba(27, 21, 23, 0.85)',
                              color: '#f4ebd9',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '10px',
                              borderRadius: '3px',
                            }}
                          >
                            ACT {ROMAN_ACTS[sketch.act]}
                          </span>
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '7px',
                              right: '7px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 7px',
                              background: 'rgba(244, 235, 217, 0.92)',
                              border: '1px solid #2b2225',
                              borderRadius: '3px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '10px',
                              color: '#1e191b',
                            }}
                          >
                            <ZoomIn size={11} />
                            Zoom
                          </span>
                        </div>

                        <div style={{ marginTop: '10px' }}>
                          <h3
                            style={{
                              margin: 0,
                              fontFamily: "'Permanent Marker', cursive, sans-serif",
                              fontSize: '16px',
                              color: '#1b1517',
                            }}
                          >
                            {sketch.title}
                          </h3>
                          <p
                            style={{
                              margin: '2px 0 8px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              color: '#7a2f32',
                            }}
                          >
                            {sketch.subtitle}
                          </p>
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "'Caveat', cursive",
                              fontSize: '16px',
                              lineHeight: 1.35,
                              color: '#342a2d',
                              borderTop: '1px dashed rgba(43, 34, 37, 0.22)',
                              paddingTop: '7px',
                            }}
                          >
                            “{sketch.peytonNote}”
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ============================================================== */}
            {/* TAB 2: JOURNAL                                                 */}
            {/* ============================================================== */}
            {activeTab === 'journal' && (
              <section aria-label="Peyton's Journal Entries">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '16px',
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                      color: '#3f3437',
                    }}
                  >
                    Chronological field notes — {chronologicalJournalEntries.length} of{' '}
                    {totalJournalEntries} entries inked.
                  </p>
                </div>

                {chronologicalJournalEntries.length === 0 ? (
                  <div
                    style={{
                      padding: '32px',
                      textAlign: 'center',
                      border: '1.5px dashed rgba(43, 34, 37, 0.4)',
                      borderRadius: '6px',
                      fontFamily: "'Caveat', cursive",
                      fontSize: '20px',
                      color: '#5a4a44',
                    }}
                  >
                    No pages inked yet. Look around Pinehaven to start writing.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {chronologicalJournalEntries.map((entry) => (
                      <article
                        key={entry.id}
                        style={{
                          position: 'relative',
                          background:
                            'repeating-linear-gradient(180deg, #faf3e5 0px, #faf3e5 27px, rgba(91, 134, 165, 0.14) 28px)',
                          border: '1.5px solid #2b2225',
                          borderLeft: '5px solid #a83238',
                          borderRadius: '4px',
                          padding: '16px 20px',
                          boxShadow: '3px 4px 0 rgba(35, 27, 30, 0.14)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            marginBottom: '8px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '12px',
                                color: '#7a2f32',
                              }}
                            >
                              <Calendar size={13} />
                              {entry.dateLabel}
                            </span>
                            <span
                              style={{
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '11px',
                                padding: '2px 7px',
                                borderRadius: '3px',
                                background: '#231b1e',
                                color: '#f4ebd9',
                              }}
                            >
                              ACT {ROMAN_ACTS[entry.act]}
                            </span>
                          </div>

                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              border: '1px solid rgba(43, 34, 37, 0.35)',
                              background: 'rgba(217, 138, 43, 0.16)',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              color: '#4a3214',
                            }}
                          >
                            <FileText size={11} />
                            {entry.moodTag}
                          </span>
                        </div>

                        <h3
                          style={{
                            margin: '0 0 10px',
                            fontFamily: "'Permanent Marker', cursive, sans-serif",
                            fontSize: '19px',
                            color: '#1b1517',
                          }}
                        >
                          {entry.title}
                        </h3>

                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            fontFamily: "'Caveat', cursive",
                            fontSize: '19px',
                            lineHeight: 1.48,
                            color: '#282022',
                          }}
                        >
                          {entry.body.split('\n\n').map((paragraph, index) => (
                            <p key={index} style={{ margin: 0 }}>
                              {paragraph}
                            </p>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ============================================================== */}
            {/* TAB 3: PEOPLE (POLAROID CARDS + LIVE TRUST)                    */}
            {/* ============================================================== */}
            {activeTab === 'people' && (
              <section aria-label="People of Pinehaven">
                <p
                  style={{
                    margin: '0 0 16px',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '13px',
                    color: '#3f3437',
                  }}
                >
                  Polaroids taped inside the back flap — relationships shift with every promise
                  kept or broken.
                </p>

                <div className="sketchbook-polaroid-grid">
                  {CHARACTER_BIOS.map((bio, index) => {
                    const trustValue = Math.max(
                      0,
                      Math.min(100, Math.round(storyState.trust[bio.id] ?? 50)),
                    );
                    const isHighTrust = trustValue >= 60;
                    const relationshipNote = isHighTrust ? bio.highTrustNote : bio.lowTrustNote;
                    const trustMeta = getTrustDescriptor(trustValue, bio.id === 'julian');
                    const tiltDeg = index % 2 === 0 ? -0.7 : 0.7;

                    return (
                      <article
                        key={bio.id}
                        className="sketchbook-polaroid"
                        style={{ transform: `rotate(${tiltDeg}deg)` }}
                      >
                        {/* Masking tape strip */}
                        <div
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: '-8px',
                            left: '50%',
                            transform: 'translateX(-50%) rotate(-2deg)',
                            width: '68px',
                            height: '16px',
                            background: 'rgba(232, 207, 150, 0.78)',
                            border: '1px solid rgba(43, 34, 37, 0.2)',
                          }}
                        />

                        {/* Polaroid photo frame with painted character portrait */}
                        <div
                          style={{
                            position: 'relative',
                            border: '1px solid #2b2225',
                            background: '#1e181b',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              position: 'relative',
                              width: '100%',
                              height: '188px',
                              overflow: 'hidden',
                              background: `linear-gradient(135deg, ${bio.themeColor}45 0%, #241c1f 100%)`,
                            }}
                          >
                            {!failedImages[`portrait_${bio.id}`] ? (
                              <img
                                src={`./art/portrait_${bio.id}.jpg`}
                                alt={`${bio.name} painted portrait`}
                                onError={() => markImageFailed(`portrait_${bio.id}`)}
                                style={{
                                  display: 'block',
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover',
                                  objectPosition: 'center 18%',
                                }}
                              />
                            ) : (
                              <div
                                aria-hidden="true"
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <div
                                  style={{
                                    width: '68px',
                                    height: '68px',
                                    borderRadius: '50%',
                                    background: bio.themeColor,
                                    border: '2px solid #f4ebd9',
                                    color: '#171214',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                                    fontSize: '28px',
                                  }}
                                >
                                  {bio.name.charAt(0)}
                                </div>
                              </div>
                            )}

                            <span
                              style={{
                                position: 'absolute',
                                top: '8px',
                                right: '8px',
                                padding: '2px 7px',
                                borderRadius: '3px',
                                background: 'rgba(23, 18, 20, 0.84)',
                                border: `1px solid ${bio.themeColor}`,
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '10px',
                                color: '#f4ebd9',
                              }}
                            >
                              Age {bio.age}
                            </span>
                          </div>

                          <div
                            style={{
                              padding: '10px 12px',
                              background: `linear-gradient(135deg, ${bio.themeColor}28 0%, #221a1d 100%)`,
                              borderTop: `2px solid ${bio.themeColor}`,
                              color: '#f4ebd9',
                            }}
                          >
                            <h3
                              style={{
                                margin: 0,
                                fontFamily: "'Permanent Marker', cursive, sans-serif",
                                fontSize: '19px',
                                color: '#faf3e5',
                              }}
                            >
                              {bio.name}
                            </h3>
                            <p
                              style={{
                                margin: '2px 0 0',
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '11px',
                                color: '#dfd1b6',
                                lineHeight: 1.35,
                              }}
                            >
                              {bio.role}
                            </p>
                          </div>
                        </div>

                        {/* Live Trust Gauge */}
                        <div
                          style={{
                            padding: '8px 10px',
                            background: 'rgba(43, 34, 37, 0.05)',
                            border: '1px solid rgba(43, 34, 37, 0.16)',
                            borderRadius: '4px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginBottom: '5px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                            }}
                          >
                            <span style={{ fontWeight: 700, color: '#2b2225' }}>
                              TRUST STANDING — {trustMeta.label.toUpperCase()}
                            </span>
                            <span style={{ fontWeight: 700, color: trustMeta.tone }}>
                              {trustValue} / 100
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-valuenow={trustValue}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${bio.name} trust level`}
                            style={{
                              width: '100%',
                              height: '9px',
                              borderRadius: '999px',
                              background: '#dfd2ba',
                              border: '1px solid #2b2225',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${trustValue}%`,
                                height: '100%',
                                background: `linear-gradient(90deg, ${bio.themeColor}, ${trustMeta.tone})`,
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>
                        </div>

                        {/* Quote */}
                        <blockquote
                          style={{
                            margin: 0,
                            display: 'flex',
                            gap: '7px',
                            alignItems: 'flex-start',
                            fontFamily: "'Caveat', cursive",
                            fontSize: '17px',
                            lineHeight: 1.3,
                            color: '#472124',
                          }}
                        >
                          <Quote
                            size={14}
                            style={{ flexShrink: 0, marginTop: '3px', opacity: 0.65 }}
                          />
                          <span>{bio.quote}</span>
                        </blockquote>

                        {/* Bio Summary */}
                        <p
                          style={{
                            margin: 0,
                            fontSize: '12.5px',
                            lineHeight: 1.5,
                            color: '#342a2d',
                          }}
                        >
                          {bio.baseSummary}
                        </p>

                        {/* Dynamic High/Low Trust Relationship Note */}
                        <div
                          style={{
                            marginTop: 'auto',
                            padding: '9px 10px',
                            borderRadius: '4px',
                            background: isHighTrust
                              ? 'rgba(45, 122, 110, 0.1)'
                              : 'rgba(168, 50, 56, 0.08)',
                            borderLeft: `3px solid ${isHighTrust ? '#2d7a6e' : '#a83238'}`,
                          }}
                        >
                          <div
                            style={{
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '10px',
                              letterSpacing: '0.06em',
                              color: isHighTrust ? '#1f5e54' : '#85252a',
                              marginBottom: '3px',
                            }}
                          >
                            {isHighTrust ? 'HIGH TRUST NOTE' : 'LOW TRUST / GUARDED NOTE'}
                          </div>
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "'Caveat', cursive",
                              fontSize: '16px',
                              lineHeight: 1.32,
                              color: '#1e191b',
                            }}
                          >
                            {relationshipNote}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ============================================================== */}
            {/* TAB 4: VINYL CRATE (PLAYABLE WALKMAN JUKEBOX)                  */}
            {/* ============================================================== */}
            {activeTab === 'vinyls' && (
              <section aria-label="Vinyl Crate Walkman Jukebox">
                {/* Walkman Jukebox Deck Banner */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    padding: '14px 16px',
                    marginBottom: '18px',
                    borderRadius: '6px',
                    background: 'linear-gradient(135deg, #211b1e 0%, #34292d 100%)',
                    border: '2px solid #141012',
                    color: '#f4ebd9',
                    boxShadow: '4px 5px 0 rgba(35, 27, 30, 0.22)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '8px',
                        background: currentTrackMeta ? '#a83238' : '#3a3033',
                        border: '1.5px solid #f4ebd9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {currentTrackMeta ? <Volume2 size={20} /> : <Music size={20} />}
                    </div>
                    <div>
                      <div
                        style={{
                          fontFamily: "'Special Elite', monospace",
                          fontSize: '11px',
                          letterSpacing: '0.08em',
                          color: '#e8b365',
                        }}
                      >
                        1984 WALKMAN JUKEBOX //{' '}
                        {jukeboxUnlockAll ? 'ALL PRESSINGS UNLOCKED' : `${unlockedVinylCount} / ${VINYL_CATALOG.length} COLLECTED`}
                      </div>
                      <div
                        style={{
                          fontFamily: "'Permanent Marker', cursive, sans-serif",
                          fontSize: '17px',
                          marginTop: '2px',
                        }}
                      >
                        {currentTrackMeta
                          ? `Now Spinning: ${currentTrackMeta.title} — ${currentTrackMeta.artist}`
                          : 'Deck Idle — Drop a needle on any unlocked record'}
                      </div>
                    </div>
                  </div>

                  {currentTrackMeta && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '11px',
                        color: '#dfd1b6',
                      }}
                    >
                      <span>{currentTrackMeta.bpm} BPM</span>
                      <span>•</span>
                      <span>{currentTrackMeta.durationLabel}</span>
                    </div>
                  )}
                </div>

                <div className="sketchbook-vinyl-grid">
                  {VINYL_CATALOG.map((record) => {
                    const isUnlocked =
                      jukeboxUnlockAll || storyState.collectedVinyls.includes(record.trackId);
                    const isPlaying = currentTrack === record.trackId;
                    const trackMeta = TRACK_CATALOG[record.trackId];

                    if (!isUnlocked) {
                      return (
                        <article
                          key={record.trackId}
                          style={{
                            display: 'flex',
                            gap: '14px',
                            alignItems: 'center',
                            padding: '14px',
                            borderRadius: '6px',
                            border: '1.5px dashed rgba(43, 34, 37, 0.4)',
                            background: '#e7dcc5',
                            color: '#4f423e',
                          }}
                        >
                          <div
                            style={{
                              width: '72px',
                              height: '72px',
                              borderRadius: '4px',
                              background: '#cfc0a5',
                              border: '1.5px solid rgba(43, 34, 37, 0.35)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Lock size={22} opacity={0.65} />
                          </div>
                          <div>
                            <div
                              style={{
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '11px',
                                color: '#78665d',
                              }}
                            >
                              SIDE {record.side} // LOCKED PRESSING
                            </div>
                            <h3
                              style={{
                                margin: '3px 0 4px',
                                fontFamily: "'Permanent Marker', cursive, sans-serif",
                                fontSize: '15px',
                                color: '#3b302d',
                              }}
                            >
                              Unknown Seven-Inch
                            </h3>
                            <p
                              style={{
                                margin: 0,
                                fontFamily: "'Caveat', cursive",
                                fontSize: '16px',
                                lineHeight: 1.3,
                              }}
                            >
                              Explore Pinehaven or inspect turntables &amp; crates to collect this
                              pressing.
                            </p>
                          </div>
                        </article>
                      );
                    }

                    return (
                      <article
                        key={record.trackId}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          padding: '14px',
                          borderRadius: '6px',
                          background: isPlaying ? '#fff8ea' : '#faf3e5',
                          border: isPlaying ? `2px solid ${record.accentColor}` : '1.5px solid #2b2225',
                          boxShadow: isPlaying
                            ? `4px 6px 0 ${record.sleeveColor}`
                            : '3px 4px 0 rgba(35, 27, 30, 0.16)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          {/* Sleeve + Spinning Vinyl Disc */}
                          <div
                            style={{
                              position: 'relative',
                              display: 'flex',
                              alignItems: 'center',
                              width: '122px',
                              flexShrink: 0,
                            }}
                          >
                            <div
                              style={{
                                position: 'relative',
                                zIndex: 2,
                                width: '78px',
                                height: '78px',
                                borderRadius: '3px',
                                background: record.sleeveColor,
                                border: '1.5px solid #141012',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                color: '#f4ebd9',
                                boxShadow: '2px 3px 8px rgba(0, 0, 0, 0.36)',
                              }}
                            >
                              {!failedImages[`vinyl_${record.trackId}`] && (
                                <img
                                  src={VINYL_COVER_ART[record.trackId]}
                                  alt={`${record.title} album cover`}
                                  onError={() => markImageFailed(`vinyl_${record.trackId}`)}
                                  style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                  }}
                                />
                              )}
                              <div
                                aria-hidden="true"
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  background:
                                    'linear-gradient(180deg, rgba(16,12,15,0.58) 0%, rgba(16,12,15,0.12) 48%, rgba(16,12,15,0.82) 100%)',
                                }}
                              />
                              <span
                                style={{
                                  position: 'relative',
                                  zIndex: 1,
                                  padding: '5px 6px 0',
                                  fontFamily: "'Special Elite', monospace",
                                  fontSize: '9px',
                                  letterSpacing: '0.07em',
                                  color: record.accentColor,
                                  textShadow: '0 1px 2px rgba(0,0,0,0.85)',
                                }}
                              >
                                SIDE {record.side}
                              </span>
                              <span
                                style={{
                                  position: 'relative',
                                  zIndex: 1,
                                  padding: '0 6px 5px',
                                  fontFamily: "'Permanent Marker', cursive, sans-serif",
                                  fontSize: '10px',
                                  lineHeight: 1.1,
                                  overflow: 'hidden',
                                  textShadow: '0 1px 3px rgba(0,0,0,0.9)',
                                }}
                              >
                                {record.artist}
                              </span>
                            </div>

                            <div
                              className={`sketchbook-vinyl-disc${isPlaying ? ' is-spinning' : ''}`}
                              style={{ marginLeft: '-30px', zIndex: 1 }}
                              aria-hidden="true"
                            >
                              <div
                                style={{
                                  width: '28px',
                                  height: '28px',
                                  borderRadius: '50%',
                                  background: record.accentColor,
                                  border: '1.5px solid #141012',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <div
                                  style={{
                                    width: '7px',
                                    height: '7px',
                                    borderRadius: '50%',
                                    background: '#f4ebd9',
                                  }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Metadata + Play */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontFamily: "'Special Elite', monospace",
                                fontSize: '11px',
                                color: '#7a2f32',
                              }}
                            >
                              {record.label} • {record.year}
                            </div>
                            <h3
                              style={{
                                margin: '2px 0 3px',
                                fontFamily: "'Permanent Marker', cursive, sans-serif",
                                fontSize: '17px',
                                color: '#1b1517',
                              }}
                            >
                              {record.title}
                            </h3>
                            <div
                              style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: '#3b3033',
                                marginBottom: '8px',
                              }}
                            >
                              {record.artist} • {trackMeta.durationLabel} ({trackMeta.bpm} BPM)
                            </div>

                            <button
                              type="button"
                              className="sketchbook-play-btn"
                              onClick={() => handlePlayVinyl(record.trackId)}
                              aria-label={
                                isPlaying
                                  ? `Now playing ${record.title}`
                                  : `Play ${record.title}`
                              }
                              style={{
                                background: isPlaying ? '#a83238' : '#231b1e',
                                color: '#f4ebd9',
                              }}
                            >
                              {isPlaying ? (
                                <>
                                  <Volume2 size={13} />
                                  <span>Spinning</span>
                                </>
                              ) : (
                                <>
                                  <Play size={13} />
                                  <span>Play Side {record.side}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <p
                          style={{
                            margin: 0,
                            fontFamily: "'Caveat', cursive",
                            fontSize: '16.5px',
                            lineHeight: 1.35,
                            color: '#2e2427',
                            borderTop: '1px dashed rgba(43, 34, 37, 0.22)',
                            paddingTop: '8px',
                          }}
                        >
                          {record.linerNote}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ============================================================== */}
            {/* TAB 5: CHOICES TIMELINE                                        */}
            {/* ============================================================== */}
            {activeTab === 'choices' && (
              <section aria-label="Major Choices Timeline">
                <p
                  style={{
                    margin: '0 0 18px',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '13px',
                    color: '#3f3437',
                  }}
                >
                  Four forks in the magnetic ribbon across Pinehaven — {completedChoiceCount} of{' '}
                  {MAJOR_CHOICE_SUMMARY_META.length} major decisions locked onto tape.
                </p>

                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '18px',
                    paddingLeft: '24px',
                    borderLeft: '2.5px dashed rgba(43, 34, 37, 0.35)',
                    marginLeft: '10px',
                  }}
                >
                  {MAJOR_CHOICE_SUMMARY_META.map((item) => {
                    const recorded = storyState.majorChoices[item.choiceId];
                    const choseA = recorded?.optionId === item.optionA.id;
                    const choseB = recorded?.optionId === item.optionB.id;

                    return (
                      <article
                        key={item.choiceId}
                        style={{
                          position: 'relative',
                          background: recorded ? '#faf3e5' : '#eadec8',
                          border: recorded
                            ? '1.5px solid #2b2225'
                            : '1.5px dashed rgba(43, 34, 37, 0.4)',
                          borderRadius: '6px',
                          padding: '14px 16px',
                          boxShadow: recorded ? '3px 4px 0 rgba(35, 27, 30, 0.14)' : 'none',
                        }}
                      >
                        {/* Timeline node dot */}
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            left: '-34px',
                            top: '18px',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            background: recorded ? '#a83238' : '#e6d8be',
                            border: '2px solid #2b2225',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#f4ebd9',
                          }}
                        />

                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            marginBottom: '6px',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              padding: '2px 8px',
                              borderRadius: '3px',
                              background: recorded ? '#231b1e' : '#6b5e57',
                              color: '#f4ebd9',
                            }}
                          >
                            ACT {ROMAN_ACTS[item.act]} MAJOR CHOICE
                          </span>

                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11px',
                              color: recorded ? '#2d7a6e' : '#6c5d56',
                            }}
                          >
                            {recorded ? (
                              <>
                                <CheckCircle2 size={13} />
                                <span>Recorded on Tape</span>
                              </>
                            ) : (
                              <>
                                <CircleDashed size={13} />
                                <span>Unwritten Yet</span>
                              </>
                            )}
                          </span>
                        </div>

                        <h3
                          style={{
                            margin: '0 0 8px',
                            fontFamily: "'Permanent Marker', cursive, sans-serif",
                            fontSize: '18px',
                            color: '#1b1517',
                          }}
                        >
                          {item.promptTitle}
                        </h3>

                        {recorded ? (
                          <>
                            <div
                              style={{
                                padding: '10px 12px',
                                borderRadius: '4px',
                                background: 'rgba(168, 50, 56, 0.08)',
                                borderLeft: '3px solid #a83238',
                                marginBottom: '10px',
                              }}
                            >
                              <div
                                style={{
                                  fontFamily: "'Special Elite', monospace",
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  color: '#7a2226',
                                }}
                              >
                                {recorded.title}
                              </div>
                              <p
                                style={{
                                  margin: '4px 0 0',
                                  fontFamily: "'Caveat', cursive",
                                  fontSize: '17px',
                                  lineHeight: 1.35,
                                  color: '#231c1e',
                                }}
                              >
                                {recorded.summary}
                              </p>
                            </div>

                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                                gap: '8px',
                              }}
                            >
                              {[
                                { opt: item.optionA, chosen: choseA },
                                { opt: item.optionB, chosen: choseB },
                              ].map(({ opt, chosen }) => (
                                <div
                                  key={opt.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '7px',
                                    padding: '7px 10px',
                                    borderRadius: '4px',
                                    border: chosen
                                      ? '1.5px solid #2b2225'
                                      : '1px dashed rgba(43, 34, 37, 0.25)',
                                    background: chosen ? '#efe2c8' : 'transparent',
                                    opacity: chosen ? 1 : 0.55,
                                    fontFamily: "'Special Elite', monospace",
                                    fontSize: '11.5px',
                                    textDecoration: chosen ? 'none' : 'line-through',
                                  }}
                                >
                                  {chosen ? (
                                    <CheckCircle2 size={13} color="#a83238" />
                                  ) : (
                                    <CircleDashed size={13} />
                                  )}
                                  <span>{opt.label}</span>
                                </div>
                              ))}
                            </div>
                          </>
                        ) : (
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "'Caveat', cursive",
                              fontSize: '17px',
                              color: '#5c4d46',
                            }}
                          >
                            Reach Act {ROMAN_ACTS[item.act]} to face this turning point.
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Notebook marginalia tally */}
                <div
                  style={{
                    marginTop: '20px',
                    padding: '12px 16px',
                    borderRadius: '6px',
                    border: '1.5px solid rgba(43, 34, 37, 0.25)',
                    background: 'rgba(43, 34, 37, 0.05)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '18px',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '12px',
                    color: '#2b2225',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <RotateCcw size={13} />
                    Walkman Rewinds: <strong>{storyState.rewindCount}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={13} />
                    Clues Uncovered: <strong>{storyState.knownClues.length}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Music size={13} />
                    Moments of Calm: <strong>{storyState.completedMomentsOfCalm.length}</strong>
                  </span>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Lightbox Zoom Overlay for Wall Mural Study */}
      {zoomedMural && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed study: Wall Mural Study"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setZoomedMural(false);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(10, 8, 10, 0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: 'min(820px, 100%)',
              background: '#f4ead5',
              border: '2px solid #2b2225',
              borderRadius: '8px',
              padding: '18px 20px',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.7)',
              color: '#1e191b',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '12px',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '11px',
                    color: '#8d2429',
                  }}
                >
                  FEATURED STUDY // PEYTON&apos;S BEDROOM WALL
                </div>
                <h3
                  style={{
                    margin: '2px 0 0',
                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                    fontSize: '22px',
                  }}
                >
                  Wall Mural Study — &ldquo;People Always Leave&rdquo;
                </h3>
              </div>

              <button
                type="button"
                className="sketchbook-close-btn"
                onClick={() => setZoomedMural(false)}
                aria-label="Close zoomed mural study"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>

            <div
              style={{
                width: '100%',
                aspectRatio: '16 / 10',
                border: '1.5px solid #2b2225',
                background: '#1e181b',
                overflow: 'hidden',
              }}
            >
              <img
                src="./art/mural_people_always_leave.jpg"
                alt="Wall Mural Study: People Always Leave"
                style={{
                  display: 'block',
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
            </div>

            <p
              style={{
                margin: '14px 0 0',
                fontFamily: "'Caveat', cursive",
                fontSize: '20px',
                lineHeight: 1.4,
                color: '#282022',
              }}
            >
              &ldquo;Painted it in sophomore fall after Mom&apos;s tape stopped spinning. Mara
              wrote the second half in silver ink.&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* Lightbox Zoom Overlay for Sketches */}
      {zoomedSketch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed sketch: ${zoomedSketch.title}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setZoomedSketch(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(10, 8, 10, 0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: 'min(760px, 100%)',
              background: '#f4ead5',
              border: '2px solid #2b2225',
              borderRadius: '8px',
              padding: '18px 20px',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.7)',
              color: '#1e191b',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '12px',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '11px',
                    color: '#8d2429',
                  }}
                >
                  ACT {ROMAN_ACTS[zoomedSketch.act]} // {zoomedSketch.subtitle}
                </div>
                <h3
                  style={{
                    margin: '2px 0 0',
                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                    fontSize: '22px',
                  }}
                >
                  {zoomedSketch.title}
                </h3>
              </div>

              <button
                type="button"
                className="sketchbook-close-btn"
                onClick={() => setZoomedSketch(null)}
                aria-label="Close zoomed sketch"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>

            <div
              style={{
                width: '100%',
                aspectRatio: '360 / 260',
                border: '1.5px solid #2b2225',
                background: '#f3ead8',
                overflow: 'hidden',
              }}
              dangerouslySetInnerHTML={{ __html: zoomedSketch.svgMarkup }}
            />

            <p
              style={{
                margin: '14px 0 0',
                fontFamily: "'Caveat', cursive",
                fontSize: '20px',
                lineHeight: 1.4,
                color: '#282022',
              }}
            >
              “{zoomedSketch.peytonNote}”
            </p>

            {unlockedSketchesOrdered.length > 1 && (
              <div
                style={{
                  marginTop: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  className="sketchbook-close-btn"
                  onClick={() => handleNavigateZoom(-1)}
                >
                  <ChevronLeft size={14} />
                  <span>Previous Page</span>
                </button>
                <span
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '12px',
                    color: '#5a4a44',
                  }}
                >
                  {unlockedSketchesOrdered.findIndex((s) => s.id === zoomedSketch.id) + 1} /{' '}
                  {unlockedSketchesOrdered.length}
                </span>
                <button
                  type="button"
                  className="sketchbook-close-btn"
                  onClick={() => handleNavigateZoom(1)}
                >
                  <span>Next Page</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Zoom Overlay for Captured Field Sketches */}
      {zoomedCapturedSketch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed field sketch: ${zoomedCapturedSketch.label}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setZoomedCapturedSketch(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(10, 8, 10, 0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: 'min(640px, 100%)',
              background: '#f4ead5',
              border: '2px solid #2b2225',
              borderRadius: '8px',
              padding: '18px 20px',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.7)',
              color: '#1e191b',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '12px',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '11px',
                    color: '#8d2429',
                  }}
                >
                  FIELD SKETCH // CAPTURED LIVE // ACT {ROMAN_ACTS[zoomedCapturedSketch.act]}
                </div>
                <h3
                  style={{
                    margin: '2px 0 0',
                    fontFamily: "'Permanent Marker', cursive, sans-serif",
                    fontSize: '22px',
                  }}
                >
                  {zoomedCapturedSketch.label}
                </h3>
              </div>

              <button
                type="button"
                className="sketchbook-close-btn"
                onClick={() => setZoomedCapturedSketch(null)}
                aria-label="Close zoomed field sketch"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>

            <div
              style={{
                width: '100%',
                border: '1.5px solid #2b2225',
                background: '#221a1e',
                overflow: 'hidden',
              }}
            >
              <img
                src={zoomedCapturedSketch.dataUrl}
                alt={`${zoomedCapturedSketch.label} field sketch`}
                style={{ display: 'block', width: '100%', height: 'auto' }}
              />
            </div>

            <div
              style={{
                marginTop: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: "'Special Elite', monospace",
                fontSize: '12px',
                color: '#5a4a44',
              }}
            >
              <Calendar size={13} />
              {zoomedCapturedSketch.capturedAt}
            </div>

            {capturedSketches && capturedSketches.length > 1 && (
              <div
                style={{
                  marginTop: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  className="sketchbook-close-btn"
                  onClick={() => handleNavigateCapturedZoom(-1)}
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <span
                  style={{
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '12px',
                    color: '#5a4a44',
                  }}
                >
                  {capturedSketches.findIndex((s) => s.id === zoomedCapturedSketch.id) + 1} /{' '}
                  {capturedSketches.length}
                </span>
                <button
                  type="button"
                  className="sketchbook-close-btn"
                  onClick={() => handleNavigateCapturedZoom(1)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SketchbookModal;
