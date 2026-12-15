import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Disc3,
  Download,
  FastForward,
  Headphones,
  History,
  Layers,
  MapPin,
  Menu,
  Music,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings,
  Sliders,
  Sparkles,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from './audio/AudioEngine';
import { TRACK_CATALOG } from './audio/tracks';
import { GameEngine } from './engine/GameEngine';
import { buildSceneForAct } from './scenes/sceneRegistry';
import { StoryEngine } from './story/StoryEngine';
import { SaveManager } from './story/SaveManager';
import { ACT_SCRIPTS, getActScript } from './story/acts';
import { createChapterStartState, createInitialStoryState } from './story/initialState';
import { CHARACTER_BIOS, MAJOR_CHOICE_SUMMARY_META } from './story/lore/charactersBio';
import { JOURNAL_CATALOG } from './story/lore/journalTemplates';
import { SKETCH_CATALOG } from './story/lore/sketches';
import { VINYL_CATALOG } from './story/lore/vinylCatalog';
import type {
  ActId,
  ActiveMinigame,
  AmbientId,
  CharacterId,
  ConsequenceRecord,
  DialogueNode,
  DialogueOption,
  EndingId,
  GraphicsSettings,
  ProjectedHotspot,
  SaveSlotMeta,
  StoryState,
  TrackId,
  UIModal,
} from './types';
import { LiveGigOverlay } from './ui/LiveGigOverlay';
import { TapeSpliceOverlay } from './ui/TapeSpliceOverlay';

type GamePhase = 'title' | 'transition' | 'playing' | 'calm' | 'ending';
type SketchbookTab = 'sketches' | 'journal' | 'characters' | 'vinyls' | 'choices';

const ACT_AMBIENT: Record<ActId, AmbientId> = {
  1: 'autumn_wind',
  2: 'club_murmur',
  3: 'coastal_rain',
  4: 'radio_static',
  5: 'storm_rooftop',
};

const REWIND_HOLD_MS = 550;

const DEFAULT_SETTINGS: GraphicsSettings = {
  quality: 'high',
  shadows: true,
  paperGrain: true,
  masterVolume: 0.85,
  musicVolume: 0.78,
  sfxVolume: 0.85,
  muted: false,
};

const ENDING_META: Record<
  EndingId,
  { title: string; subtitle: string; summary: string; accent: string }
> = {
  play_the_b_side: {
    title: 'Ending I · Play the B-Side Live',
    subtitle: 'Side B Clears the Static',
    summary:
      'You shattered the 1984 Walkman on the rooftop concrete and let Elena’s unmastered B-side roar over 91.7 FM alongside Cole, Sloane, and Jude. Pinehaven heard every crooked chord in the dark.',
    accent: '#e6a64c',
  },
  rewind_to_october: {
    title: 'Ending II · Rewind to October',
    subtitle: 'One More Golden Afternoon',
    summary:
      'Unwilling to lose another piece of the people you love, you held REW until lightning froze in the sky and the Mercury Comet rolled back into amber autumn sunlight.',
    accent: '#57b8c4',
  },
  burn_the_highway: {
    title: 'Ending III · Burn the Highway South',
    subtitle: 'Unless You Leave Together',
    summary:
      'You took Jude’s hand, tossed the 4-track into your backpack, and pointed the 1963 Mercury Comet down Highway 101 into the wet coastal night—choosing each other over a town full of ghosts.',
    accent: '#d95d4a',
  },
  static_forever: {
    title: 'Ending IV · Let the Signal Fade',
    subtitle: 'After the Needle Lifts',
    summary:
      'With ten seconds left on the spool, you let the Walkman stop gently on its own—standing shoulder-to-shoulder on the storm-washed roof while Pinehaven woke quiet and ordinary.',
    accent: '#9aaec7',
  },
};

function getSpeakerDisplay(node: DialogueNode): { name: string; bg: string } {
  if (node.speaker === 'narrator') {
    return { name: node.speakerLabel ?? 'Narrator', bg: '#dfd3bc' };
  }
  if (node.speaker === 'peyton') {
    return { name: node.speakerLabel ?? 'Peyton Vance', bg: '#e6a64c' };
  }
  const bio = CHARACTER_BIOS.find((b) => b.id === node.speaker);
  return {
    name: node.speakerLabel ?? bio?.name ?? node.speaker,
    bg: bio?.themeColor ?? '#c8b8a8',
  };
}

function toRomanAct(act: ActId): string {
  const romans: Record<ActId, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' };
  return romans[act];
}

// ============================================================================
// React ErrorBoundary
// ============================================================================

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="modal-backdrop" style={{ background: '#0e0b11' }}>
          <div className="torn-paper" style={{ maxWidth: '520px', padding: '28px 32px' }}>
            <div className="font-typewriter" style={{ fontSize: '0.75rem', color: '#b93640' }}>
              TAPE JAMMED · RECOVERY MODE
            </div>
            <h1 className="font-marker" style={{ margin: '6px 0 10px', fontSize: '1.8rem' }}>
              Something Tangled on the Reel
            </h1>
            <p style={{ margin: '0 0 16px', fontSize: '0.92rem', lineHeight: 1.5 }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="zine-btn zine-btn--primary"
            >
              <RotateCcw size={16} />
              <span>RELOAD B-SIDE OF NOWHERE</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// Main Application Component
// ============================================================================

export const App: React.FC = () => {
  return (
    <AppErrorBoundary>
      <GameRoot />
    </AppErrorBoundary>
  );
};

const GameRoot: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameEngineRef = useRef<GameEngine | null>(null);
  const storyEngineRef = useRef<StoryEngine | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [storyState, setStoryState] = useState<StoryState>(() => createInitialStoryState());
  const [activeNode, setActiveNode] = useState<DialogueNode | null>(null);
  const [projectedHotspots, setProjectedHotspots] = useState<ProjectedHotspot[]>([]);
  const [consequences, setConsequences] = useState<ConsequenceRecord[]>([]);
  const [activeMinigame, setActiveMinigame] = useState<ActiveMinigame>(null);
  const [activeModal, setActiveModal] = useState<UIModal>(null);
  const [sketchTab, setSketchTab] = useState<SketchbookTab>('sketches');
  const [settings, setSettings] = useState<GraphicsSettings>(DEFAULT_SETTINGS);
  const [currentTrack, setCurrentTrack] = useState<TrackId | null>('october_static');
  const [hasAutosave, setHasAutosave] = useState<boolean>(() => SaveManager.loadAutosave() !== null);
  const [saveSlots, setSaveSlots] = useState<SaveSlotMeta[]>(() => SaveManager.listSlots());
  const [importText, setImportText] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Rewind hold UI state
  const [rewindHoldProgress, setRewindHoldProgress] = useState<number | null>(null);
  const rewindRafRef = useRef<number | null>(null);
  const rewindHoldingRef = useRef(false);

  // Moment of Calm state
  const [calmElapsed, setCalmElapsed] = useState(0);

  // Live refs for event listeners & callbacks
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const activeModalRef = useRef(activeModal);
  activeModalRef.current = activeModal;
  const activeMinigameRef = useRef(activeMinigame);
  activeMinigameRef.current = activeMinigame;
  const activeNodeRef = useRef(activeNode);
  activeNodeRef.current = activeNode;

  const pushConsequence = useCallback((text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record: ConsequenceRecord = { id, text, timestamp: Date.now() };
    setConsequences((prev) => [...prev.slice(-2), record]);
    window.setTimeout(() => {
      setConsequences((prev) => prev.filter((item) => item.id !== id));
    }, 4400);
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  // Initialize StoryEngine + GameEngine once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const storyEngine = new StoryEngine(ACT_SCRIPTS);
    storyEngineRef.current = storyEngine;

    let engine: GameEngine;
    try {
      engine = new GameEngine(canvas, {
        onHotspotsUpdated: (hotspots) => {
          setProjectedHotspots(hotspots);
        },
        onInteractHotspot: (hotspotId) => {
          void audioEngine.unlock();
          const se = storyEngineRef.current;
          if (!se || phaseRef.current !== 'playing') return;
          if (activeMinigameRef.current || activeModalRef.current) return;

          const actScript = se.getCurrentActScript();
          const hotspot = actScript.hotspots[hotspotId];
          if (!hotspot) return;

          if (hotspot.isMomentOfCalm) {
            cancelRewindHold();
            se.startHotspot(hotspotId);
            se.activeNode = null;
            se.activeHotspotId = null;
            setActiveNode(null);
            setStoryState({ ...se.state });
            engine.setMovementEnabled(false);
            engine.setDialogueFocus(null, null);
            audioEngine.playTrack(actScript.momentOfCalm.trackId);
            setCurrentTrack(actScript.momentOfCalm.trackId);
            setCalmElapsed(0);
            setPhase('calm');
            return;
          }

          audioEngine.playSfx('ink_click');
          engine.setActiveHotspot(hotspotId);
          const node = se.startHotspot(hotspotId);
          setActiveNode(node);
          setStoryState({ ...se.state });
          engine.updateHotspotsMeta(actScript.hotspots, se.state);
        },
        onFootstep: () => {
          audioEngine.playSfx('footstep');
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create a WebGL 3D context.';
      setWebglError(msg);
      return;
    }

    gameEngineRef.current = engine;

    storyEngine.setCallbacks({
      onStateChange: (nextState) => {
        setStoryState(nextState);
      },
      onConsequence: (record) => {
        setConsequences((prev) => [...prev.slice(-2), record]);
        window.setTimeout(() => {
          setConsequences((prev) => prev.filter((item) => item.id !== record.id));
        }, 4800);
      },
      onPlayTrack: (trackId) => {
        audioEngine.playTrack(trackId);
        setCurrentTrack(trackId);
      },
      onPlaySfx: (sfxId) => {
        audioEngine.playSfx(sfxId);
      },
      onTriggerMinigame: (minigame) => {
        setActiveMinigame(minigame);
      },
      onActAdvance: (nextAct, nextActScript) => {
        setActiveNode(null);
        setActiveMinigame(null);
        engine.setDialogueFocus(null, null);
        engine.setMovementEnabled(false);
        engine.loadScene(buildSceneForAct(nextAct), storyEngine.state, nextActScript.hotspots);
        audioEngine.playTrack(nextActScript.defaultTrack);
        audioEngine.playAmbient(ACT_AMBIENT[nextAct]);
        setCurrentTrack(nextActScript.defaultTrack);
        SaveManager.saveAutosave(storyEngine.state, nextActScript.title);
        setHasAutosave(true);
        setPhase('transition');
      },
      onEnding: (_endingId, finalState) => {
        setActiveNode(null);
        setActiveMinigame(null);
        setActiveModal(null);
        engine.setDialogueFocus(null, null);
        engine.setMovementEnabled(false);
        setStoryState(finalState);
        SaveManager.saveAutosave(finalState, storyEngine.getCurrentActScript().title);
        setHasAutosave(true);
        setPhase('ending');
      },
    });

    // Boot Title Screen with live Act 1 golden-hour orbit
    const act1 = getActScript(1);
    engine.loadScene(buildSceneForAct(1), storyEngine.state, act1.hotspots);
    engine.setTitleOrbit(true);
    engine.setMovementEnabled(false);
    audioEngine.playTrack(act1.defaultTrack);
    audioEngine.playAmbient(ACT_AMBIENT[1]);
    setCurrentTrack(act1.defaultTrack);

    return () => {
      if (rewindRafRef.current !== null) {
        cancelAnimationFrame(rewindRafRef.current);
      }
      audioEngine.stopRewindLoop();
      engine.dispose();
      gameEngineRef.current = null;
      storyEngineRef.current = null;
    };
  }, []);

  // Sync audio & graphics settings
  useEffect(() => {
    audioEngine.setVolumes({
      master: settings.masterVolume,
      music: settings.musicVolume,
      sfx: settings.sfxVolume,
      muted: settings.muted,
    });
    gameEngineRef.current?.setGraphicsSettings({
      quality: settings.quality,
      shadows: settings.shadows,
    });
  }, [settings]);

  // Sync camera focus, movement lock, and pause state
  useEffect(() => {
    const engine = gameEngineRef.current;
    if (!engine) return;

    const isPausedModal = activeModal !== null;
    engine.setPaused(isPausedModal && phase !== 'title');

    if (phase === 'title') {
      engine.setTitleOrbit(true);
      engine.setMovementEnabled(false);
      engine.setDialogueFocus(null, null);
      return;
    }

    engine.setTitleOrbit(false);

    if (phase !== 'playing' || activeMinigame !== null || activeModal !== null) {
      engine.setMovementEnabled(false);
      if (phase !== 'playing') {
        engine.setDialogueFocus(null, null);
      }
      return;
    }

    if (activeNode) {
      engine.setMovementEnabled(false);
      const focusTarget: CharacterId | 'hotspot' | 'wide' = activeNode.cameraFocus ?? 'hotspot';
      const focusMode: 'speaker' | 'wide' = focusTarget === 'wide' ? 'wide' : 'speaker';
      engine.setDialogueFocus(focusTarget, focusMode);
    } else {
      engine.setDialogueFocus(null, null);
      engine.setMovementEnabled(true);
    }
  }, [activeMinigame, activeModal, activeNode, phase]);

  // Moment of Calm animation loop
  const exitMomentOfCalm = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine || phaseRef.current !== 'calm') return;

    const actScript = se.getCurrentActScript();
    se.completeMomentOfCalm(actScript.momentOfCalm.id);
    engine.setMomentOfCalmProgress(null);
    engine.updateHotspotsMeta(actScript.hotspots, se.state);
    engine.setMovementEnabled(true);
    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
    setPhase('playing');
  }, []);

  useEffect(() => {
    if (phase !== 'calm') return;
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    const duration = Math.max(10, se.getCurrentActScript().momentOfCalm.durationSeconds);
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      const loopedProgress = (elapsedSec % duration) / duration;
      setCalmElapsed(elapsedSec);
      engine.setMomentOfCalmProgress(loopedProgress);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      engine.setMomentOfCalmProgress(null);
    };
  }, [phase]);

  // Start / Load State Helper
  const bootIntoStoryState = useCallback((nextState: StoryState, showTransitionCard: boolean) => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    void audioEngine.unlock();
    audioEngine.setStaticMix(1);
    se.loadState(nextState);
    const actScript = se.getCurrentActScript();

    setActiveNode(null);
    setActiveMinigame(null);
    setActiveModal(null);
    setStoryState({ ...se.state });

    engine.setTitleOrbit(false);
    engine.setDialogueFocus(null, null);
    engine.loadScene(buildSceneForAct(se.state.currentAct), se.state, actScript.hotspots);
    audioEngine.playTrack(actScript.defaultTrack);
    audioEngine.playAmbient(ACT_AMBIENT[se.state.currentAct]);
    setCurrentTrack(actScript.defaultTrack);

    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
    setPhase(showTransitionCard ? 'transition' : 'playing');
  }, []);

  const handleNewStory = useCallback(() => {
    SaveManager.clearAutosave();
    bootIntoStoryState(createInitialStoryState(), true);
  }, [bootIntoStoryState]);

  const handleContinueAutosave = useCallback(() => {
    const saved = SaveManager.loadAutosave();
    if (!saved) return;
    bootIntoStoryState(saved.storyState, false);
  }, [bootIntoStoryState]);

  const handleStartChapter = useCallback(
    (act: ActId) => {
      bootIntoStoryState(createChapterStartState(act), true);
    },
    [bootIntoStoryState],
  );

  const handleReturnToTitle = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    const initial = createInitialStoryState();
    se.loadState(initial);
    const act1 = getActScript(1);
    setActiveNode(null);
    setActiveMinigame(null);
    setActiveModal(null);
    setStoryState(initial);
    engine.setDialogueFocus(null, null);
    engine.setMovementEnabled(false);
    engine.loadScene(buildSceneForAct(1), initial, act1.hotspots);
    engine.setTitleOrbit(true);
    audioEngine.playTrack(act1.defaultTrack);
    audioEngine.playAmbient(ACT_AMBIENT[1]);
    setCurrentTrack(act1.defaultTrack);
    setHasAutosave(SaveManager.loadAutosave() !== null);
    setPhase('title');
  }, []);

  // Dialogue Advance & Option Selection
  const handleAdvanceDialogue = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;
    void audioEngine.unlock();

    const next = se.advanceDialogue();
    setActiveNode(next);
    const actScript = se.getCurrentActScript();
    setStoryState({ ...se.state });
    engine.updateHotspotsMeta(actScript.hotspots, se.state);
    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
  }, []);

  const handleChooseOption = useCallback((option: DialogueOption) => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;
    void audioEngine.unlock();
    audioEngine.playSfx('ink_click');

    const next = se.chooseOption(option.id);
    setActiveNode(next);
    const actScript = se.getCurrentActScript();
    setStoryState({ ...se.state });
    engine.updateHotspotsMeta(actScript.hotspots, se.state);
    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
  }, []);

  // Hold [R] Rewind Mechanics
  const cancelRewindHold = useCallback(() => {
    if (!rewindHoldingRef.current) return;
    rewindHoldingRef.current = false;
    if (rewindRafRef.current !== null) {
      cancelAnimationFrame(rewindRafRef.current);
      rewindRafRef.current = null;
    }
    setRewindHoldProgress(null);
    audioEngine.stopRewindLoop();
    gameEngineRef.current?.setRewindActive(false);
  }, []);

  const executeRewind = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    rewindHoldingRef.current = false;
    setRewindHoldProgress(null);
    audioEngine.stopRewindLoop();
    audioEngine.playSfx('rewind_stop');
    engine.setRewindActive(false);

    const res = se.rewind();
    if (!res) return;

    setActiveNode(null);
    engine.setDialogueFocus(null, null);
    engine.setMovementEnabled(true);
    engine.triggerRewindPulse();

    const actScript = se.getCurrentActScript();
    engine.updateHotspotsMeta(actScript.hotspots, res.state);
    setStoryState(res.state);
    SaveManager.saveAutosave(res.state, actScript.title);
    setHasAutosave(true);
    pushConsequence(`Rewound tape to: ${res.restoredLabel}`);
  }, [pushConsequence]);

  const startRewindHold = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine || rewindHoldingRef.current) return;

    if (!se.rewindManager.canRewind(se.state.currentAct)) {
      pushConsequence('No tape memory to rewind in this scene yet.');
      return;
    }

    void audioEngine.unlock();
    rewindHoldingRef.current = true;
    audioEngine.startRewindLoop();
    engine.setRewindActive(true);
    setRewindHoldProgress(0);

    const startTime = performance.now();
    const step = (now: number) => {
      if (!rewindHoldingRef.current) return;
      const t = Math.min(1, (now - startTime) / REWIND_HOLD_MS);
      setRewindHoldProgress(t);
      if (t >= 1) {
        rewindRafRef.current = null;
        executeRewind();
        return;
      }
      rewindRafRef.current = requestAnimationFrame(step);
    };

    rewindRafRef.current = requestAnimationFrame(step);
  }, [executeRewind, pushConsequence]);

  // Minigame Callbacks
  const handleLiveGigSelectSong = useCallback((trackId: TrackId) => {
    void audioEngine.unlock();
    audioEngine.playTrack(trackId);
    setCurrentTrack(trackId);
  }, []);

  const handleLiveGigComplete = useCallback((songId: TrackId, score: number) => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    cancelRewindHold();
    setActiveMinigame(null);
    se.completeMinigame('live_gig', { songId, score, success: true });

    const actScript = se.getCurrentActScript();
    if (!se.state.flags.flag_act2_choice_made) {
      const advanced = se.advanceDialogue();
      if (advanced) {
        setActiveNode(advanced);
      } else {
        const directNode = se.startDialogueNode('act2_post_gig_mic', 'act2_stage_rig');
        setActiveNode(directNode);
      }
    } else {
      se.activeNode = null;
      se.activeHotspotId = null;
      setActiveNode(null);
    }

    setStoryState({ ...se.state });
    engine.updateHotspotsMeta(actScript.hotspots, se.state);
    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
  }, [cancelRewindHold]);

  const handleTapeFrequencyChange = useCallback((clarity01: number) => {
    audioEngine.setStaticMix(clarity01);
  }, []);

  const handleTapeSpliceComplete = useCallback((success: boolean) => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    if (!se || !engine) return;

    cancelRewindHold();
    audioEngine.setStaticMix(1);
    setActiveMinigame(null);
    se.completeMinigame('tape_splice', { success });

    const actScript = se.getCurrentActScript();
    if (success) {
      engine.setActiveHotspot('act3_four_track');
      const decodedNode = se.startDialogueNode('act3_four_track_decoded_1', 'act3_four_track');
      setActiveNode(decodedNode);
    } else {
      se.activeNode = null;
      se.activeHotspotId = null;
      setActiveNode(null);
    }

    setStoryState({ ...se.state });
    engine.updateHotspotsMeta(actScript.hotspots, se.state);
    SaveManager.saveAutosave(se.state, actScript.title);
    setHasAutosave(true);
  }, [cancelRewindHold]);

  const handleTapeSpliceCancel = useCallback(() => {
    const se = storyEngineRef.current;
    const engine = gameEngineRef.current;
    audioEngine.setStaticMix(1);
    setActiveMinigame(null);
    if (se && engine) {
      se.activeNode = null;
      se.activeHotspotId = null;
      setActiveNode(null);
      engine.setDialogueFocus(null, null);
      engine.setMovementEnabled(true);
    }
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const curPhase = phaseRef.current;
      const curModal = activeModalRef.current;
      const curMinigame = activeMinigameRef.current;
      const curNode = activeNodeRef.current;
      const se = storyEngineRef.current;
      const engine = gameEngineRef.current;

      // Transition card quick enter
      if (curPhase === 'transition' && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        void audioEngine.unlock();
        setPhase('playing');
        return;
      }

      // Moment of Calm exit via [SPACE]
      if (curPhase === 'calm') {
        if ((e.code === 'Space' || e.code === 'Escape') && !e.repeat) {
          e.preventDefault();
          exitMomentOfCalm();
        }
        return;
      }

      // Minigames manage their own Space/Escape
      if (curMinigame !== null) {
        return;
      }

      // Escape closes modal or toggles Pause during play
      if (e.key === 'Escape' && !e.repeat) {
        e.preventDefault();
        cancelRewindHold();
        if (curModal !== null) {
          setActiveModal(null);
        } else if (curPhase === 'playing') {
          setActiveModal('pause');
        }
        return;
      }

      // Tab toggles Sketchbook during gameplay (when no other modal is blocking)
      if (
        e.key === 'Tab' &&
        !e.repeat &&
        curPhase === 'playing' &&
        (curModal === null || curModal === 'sketchbook')
      ) {
        e.preventDefault();
        cancelRewindHold();
        setActiveModal((prev) => (prev === 'sketchbook' ? null : 'sketchbook'));
        return;
      }

      if (curPhase !== 'playing' || curModal !== null || !se || !engine) {
        return;
      }

      // Dialogue controls
      if (curNode) {
        const opts = se.getAvailableOptions(curNode);
        if (opts.length > 0 && ['1', '2', '3', '4'].includes(e.key) && !e.repeat) {
          const idx = Number(e.key) - 1;
          if (opts[idx]) {
            e.preventDefault();
            handleChooseOption(opts[idx]);
          }
          return;
        }
        if (opts.length === 0 && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          e.preventDefault();
          handleAdvanceDialogue();
          return;
        }
      }

      // Prevent Space from re-activating focused HUD buttons during exploration
      if (!curNode && e.code === 'Space') {
        e.preventDefault();
      }

      // Exploration controls: [E] Interact nearest, Hold [R] Rewind
      if (!curNode && e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        engine.triggerPrimaryInteract();
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        startRewindHold();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') {
        cancelRewindHold();
      }
    };

    const onBlur = () => {
      cancelRewindHold();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    cancelRewindHold,
    exitMomentOfCalm,
    handleAdvanceDialogue,
    handleChooseOption,
    startRewindHold,
  ]);

  // Derived data for active dialogue & act
  const currentActScript = getActScript(storyState.currentAct);
  const availableOptions = useMemo(() => {
    if (!activeNode || !storyEngineRef.current) return [];
    return storyEngineRef.current.getAvailableOptions(activeNode);
  }, [activeNode, storyState]);

  const canRewindNow = storyEngineRef.current?.rewindManager.canRewind(storyState.currentAct) ?? false;
  const letterboxOpen = phase === 'calm' || Boolean(activeNode?.isEpilogue);

  // Save Slot Handlers
  const handleSaveToSlot = (slotId: string) => {
    const se = storyEngineRef.current;
    if (!se) return;
    const actTitle = se.getCurrentActScript().title;
    SaveManager.saveToSlot(slotId, `Slot ${slotId.replace('slot_', '')}`, se.state, actTitle);
    setSaveSlots(SaveManager.listSlots());
    flashStatus('Saved to analog tape slot.');
  };

  const handleLoadFromSlot = (slotId: string) => {
    const loaded = SaveManager.loadFromSlot(slotId);
    if (!loaded) return;
    bootIntoStoryState(loaded.storyState, false);
    flashStatus('Loaded saved tape slot.');
  };

  const handleExportJson = () => {
    const se = storyEngineRef.current;
    if (!se) return;
    const raw = SaveManager.exportJson(se.state);
    setImportText(raw);
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(raw).catch(() => {});
    }
    flashStatus('Exported save JSON below (and copied if permitted).');
  };

  const handleImportJson = () => {
    const imported = SaveManager.importJson(importText);
    if (!imported) {
      flashStatus('Invalid save JSON — check formatting.');
      return;
    }
    bootIntoStoryState(imported, false);
    flashStatus('Imported story state cleanly.');
  };

  // Current Moment of Calm line
  const calmLines = currentActScript.momentOfCalm.lines;
  const calmPerLineSec = currentActScript.momentOfCalm.durationSeconds / Math.max(1, calmLines.length);
  const activeCalmLine =
    calmLines[Math.floor(calmElapsed / calmPerLineSec) % calmLines.length] ?? calmLines[0];

  return (
    <div className={`game-shell ${letterboxOpen ? 'letterbox-active' : ''}`}>
      {/* Fullscreen Three.js Canvas */}
      <canvas ref={canvasRef} className="game-canvas" />

      {/* WebGL Context Creation Fallback Notice */}
      {webglError && (
        <div className="modal-backdrop" style={{ zIndex: 60 }}>
          <div className="torn-paper" style={{ maxWidth: '540px', padding: '28px 32px' }}>
            <div className="font-typewriter" style={{ fontSize: '0.75rem', color: '#b93640' }}>
              GRAPHICS FALLBACK NOTICE
            </div>
            <h2 className="font-marker" style={{ margin: '6px 0 10px', fontSize: '1.75rem' }}>
              WebGL 3D Context Unavailable
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: '0.92rem', lineHeight: 1.55 }}>
              <em>B-Side of Nowhere</em> renders its painterly Pacific Northwest stages in Three.js
              WebGL, which could not initialize in this browser context ({webglError}).
            </p>
            <p style={{ margin: '0 0 18px', fontSize: '0.85rem', color: '#5a4e50' }}>
              Enable hardware acceleration in browser settings or switch to a WebGL-capable browser,
              then reload.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="zine-btn zine-btn--primary"
            >
              <RotateCcw size={16} />
              <span>RETRY INITIALIZATION</span>
            </button>
          </div>
        </div>
      )}

      {/* Painterly Vignette, 2.39:1 Letterbox Bars, and Paper Grain */}
      <div className="painterly-vignette" />
      <div className="letterbox-bar letterbox-bar--top" />
      <div className="letterbox-bar letterbox-bar--bottom" />
      {settings.paperGrain && <div className="paper-grain-overlay" />}

      {/* ====================================================================
          TITLE SCREEN (Live Golden-Hour Act 1 Orbit)
         ==================================================================== */}
      {phase === 'title' && !webglError && (
        <div className="title-screen">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tape-strip font-typewriter" style={{ padding: '4px 12px', fontSize: '0.72rem', color: '#1e191c' }}>
              KPINE 91.7 FM · PINEHAVEN, OREGON
            </span>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
              className="zine-btn zine-btn--sm"
              aria-label="Toggle audio mute"
            >
              {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              <span>{settings.muted ? 'MUTED' : 'AUDIO ON'}</span>
            </button>
          </div>

          <div className="title-hero animate-float-in">
            <div className="torn-paper title-kicker">
              A 3D Narrative Indie Rock Story
            </div>
            <h1 className="title-logo">B-SIDE OF NOWHERE</h1>
            <p className="title-tagline">
              Five acts of salt rain, tube amps, torn charcoal sketchbooks, and a 1984 Walkman that
              remembers what the town tried to erase.
            </p>

            <div className="title-actions">
              {hasAutosave && (
                <button
                  type="button"
                  onClick={handleContinueAutosave}
                  className="zine-btn zine-btn--primary"
                >
                  <Play size={16} />
                  <span>CONTINUE AUTOSAVE</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleNewStory}
                className={`zine-btn ${!hasAutosave ? 'zine-btn--primary' : ''}`}
              >
                <Sparkles size={16} />
                <span>NEW STORY (ACT I)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('chapters')}
                className="zine-btn"
              >
                <Layers size={16} />
                <span>CHAPTER SELECT (ACTS I–V)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="zine-btn"
              >
                <Settings size={16} />
                <span>AUDIO &amp; GRAPHICS</span>
              </button>
            </div>
          </div>

          <div className="title-footer">
            <span>WASD / ARROWS MOVE · DRAG OR Q/C ORBIT · E INTERACT · HOLD R REWIND</span>
            <span>ORIGINAL PROCEDURAL WEBAUDIO INDIE ROCK SCORE</span>
          </div>
        </div>
      )}

      {/* ====================================================================
          ACT TRANSITION CARD
         ==================================================================== */}
      {phase === 'transition' && (
        <div className="act-transition-screen">
          <div className="torn-paper act-transition-card animate-float-in">
            <div
              className="font-typewriter"
              style={{
                fontSize: '0.8rem',
                letterSpacing: '0.16em',
                color: '#b93640',
                marginBottom: '8px',
              }}
            >
              ACT {toRomanAct(currentActScript.act)} OF V
            </div>
            <h1
              className="font-marker"
              style={{ margin: '0 0 6px', fontSize: 'clamp(1.9rem, 4vw, 2.7rem)', color: '#1e191c' }}
            >
              {currentActScript.title}
            </h1>
            <div
              className="font-typewriter"
              style={{ fontSize: '0.86rem', color: '#5a4e50', marginBottom: '20px' }}
            >
              {currentActScript.subtitle}
            </div>
            <blockquote
              className="font-hand"
              style={{
                margin: '0 auto 26px',
                maxWidth: '520px',
                fontSize: '1.5rem',
                lineHeight: 1.25,
                color: '#2c2225',
              }}
            >
              &ldquo;{currentActScript.epigraph}&rdquo;
            </blockquote>
            <button
              type="button"
              onClick={() => {
                void audioEngine.unlock();
                setPhase('playing');
              }}
              className="zine-btn zine-btn--primary"
              style={{ padding: '12px 28px', fontSize: '0.96rem' }}
            >
              <Play size={16} />
              <span>ENTER SCENE [SPACE]</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          EXPLORATION HUD + DIEGETIC 3D PROMPTS
         ==================================================================== */}
      {phase === 'playing' && (
        <div className="ui-layer">
          {/* Diegetic 3D Hotspot Prompts */}
          {!activeNode &&
            !activeMinigame &&
            !activeModal &&
            projectedHotspots.map((h) => {
              if (!h.visible) return null;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => gameEngineRef.current?.interactWithHotspot(h.id)}
                  className="chalk-prompt"
                  style={{
                    left: `${h.screenX}px`,
                    top: `${h.screenY}px`,
                    opacity: h.isNearest ? 1 : 0.84,
                  }}
                >
                  <span
                    className={`chalk-tag ${h.isNearest ? 'chalk-tag--nearest' : ''} ${
                      h.isMomentOfCalm ? 'chalk-tag--calm' : ''
                    } ${h.isExit ? 'chalk-tag--exit' : ''}`}
                  >
                    {h.isNearest && <span className="chalk-keycap">E</span>}
                    <span className="chalk-action-verb">{h.action}</span>
                    <span>{h.label}</span>
                  </span>
                </button>
              );
            })}

          {/* Top HUD Bar */}
          <div className="hud-top">
            <div className="torn-paper hud-objective-card">
              <div className="hud-act-label">
                ACT {toRomanAct(storyState.currentAct)} · {currentActScript.title}
              </div>
              <div className="hud-objective-text">{storyState.currentObjective}</div>
              {canRewindNow && (
                <div className="hud-rewind-pill">
                  <History size={13} />
                  <span>HOLD [R] TO REWIND · {storyState.rewindCount} USED</span>
                </div>
              )}
            </div>

            <div className="hud-top-right">
              <div className="hud-toolbar">
                <button
                  type="button"
                  onClick={() => setActiveModal('sketchbook')}
                  className="zine-btn zine-btn--sm"
                >
                  <BookOpen size={15} />
                  <span>SKETCHBOOK [TAB]</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
                  className="zine-btn zine-btn--sm"
                  aria-label="Toggle audio mute"
                >
                  {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('pause')}
                  className="zine-btn zine-btn--sm"
                  aria-label="Pause menu"
                >
                  <Menu size={15} />
                  <span>[ESC]</span>
                </button>
              </div>

              {currentTrack && (
                <div className="hud-walkman-badge hud-hide-mobile">
                  <Headphones size={14} color="#e6a64c" />
                  <span>
                    {TRACK_CATALOG[currentTrack].title} — {TRACK_CATALOG[currentTrack].artist}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Consequence Toasts & Controls Legend */}
          <div className="hud-bottom">
            <div className="consequence-stack">
              {consequences.map((c) => (
                <div key={c.id} className="consequence-toast animate-float-in">
                  <div
                    className="font-typewriter"
                    style={{ fontSize: '0.66rem', color: '#e6a64c', marginBottom: '2px' }}
                  >
                    THIS ACTION WILL HAVE CONSEQUENCES
                  </div>
                  <div className="font-hand" style={{ fontSize: '1.22rem', lineHeight: 1.15 }}>
                    {c.text}
                  </div>
                </div>
              ))}
            </div>

            {!activeNode && (
              <div className="hud-controls-hint hud-hide-mobile">
                WASD MOVE · DRAG / Q C ORBIT · E INTERACT · HOLD R REWIND · TAB SKETCHBOOK
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          DIALOGUE & CHOICE OVERLAY
         ==================================================================== */}
      {phase === 'playing' && activeNode && !activeMinigame && !activeModal && (
        <div className="dialogue-dock animate-float-in">
          <div className="dialogue-box">
            {(() => {
              const speaker = getSpeakerDisplay(activeNode);
              return (
                <div className="dialogue-header">
                  <span
                    className="dialogue-speaker-pill"
                    style={{ background: speaker.bg }}
                  >
                    {speaker.name}
                  </span>
                  {activeNode.mood && (
                    <span className="dialogue-mood-tag">{activeNode.mood}</span>
                  )}
                </div>
              );
            })()}

            <p className="dialogue-body">{activeNode.text}</p>

            {availableOptions.length > 0 ? (
              <div className="dialogue-options">
                {availableOptions.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseOption(opt)}
                    className={`dialogue-option-btn ${
                      opt.isMajorChoice ? 'dialogue-option-btn--major' : ''
                    } ${opt.isRewindInsight ? 'dialogue-option-btn--rewind' : ''}`}
                  >
                    <div className="dialogue-option-row">
                      <span className="chalk-keycap">{idx + 1}</span>
                      <span style={{ fontSize: '0.95rem', fontWeight: 500 }}>{opt.text}</span>
                      {opt.isRewindInsight && (
                        <span
                          className="font-typewriter"
                          style={{
                            marginLeft: 'auto',
                            fontSize: '0.66rem',
                            color: '#7fe2ee',
                          }}
                        >
                          REWIND MEMORY
                        </span>
                      )}
                      {opt.isMajorChoice && (
                        <span
                          className="font-typewriter"
                          style={{
                            marginLeft: 'auto',
                            fontSize: '0.66rem',
                            color: '#f48fb1',
                          }}
                        >
                          MAJOR CHOICE
                        </span>
                      )}
                    </div>
                    {opt.consequenceHint && (
                      <div className="dialogue-option-hint">{opt.consequenceHint}</div>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="dialogue-continue-row">
                <span
                  className="font-typewriter"
                  style={{ fontSize: '0.72rem', color: 'rgba(244,236,220,0.58)' }}
                >
                  {canRewindNow ? 'Hold [R] anytime to rewind a choice' : 'Click or press Space'}
                </span>
                <button
                  type="button"
                  onClick={handleAdvanceDialogue}
                  className="zine-btn zine-btn--primary zine-btn--sm"
                >
                  <span>{activeNode.nextNodeId ? 'CONTINUE [SPACE]' : 'CLOSE [SPACE]'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          VHS HOLD-[R] REWIND OVERLAY
         ==================================================================== */}
      {rewindHoldProgress !== null && (
        <div className="rewind-overlay">
          <div className="rewind-tracking-bar" />
          <div className="rewind-card">
            <div
              className="rewind-chromatic-text font-marker"
              style={{ fontSize: '1.75rem', color: '#e4fbff' }}
            >
              ◀◀ REWINDING TAPE
            </div>
            <div
              className="font-typewriter"
              style={{ marginTop: '6px', fontSize: '0.76rem', color: '#9ee8f2' }}
            >
              HOLD [R] TO SNAP BACK TO LAST CHECKPOINT
            </div>
            <div className="rewind-progress-track">
              <div
                className="rewind-progress-fill"
                style={{ width: `${Math.round(rewindHoldProgress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MOMENT OF CALM OVERLAY (2.39:1 Letterbox + Poetic Reflection)
         ==================================================================== */}
      {phase === 'calm' && (
        <div className="calm-overlay-content">
          <div className="calm-header">
            <div
              className="font-typewriter"
              style={{
                padding: '6px 12px',
                borderRadius: '3px',
                background: 'rgba(13, 11, 18, 0.72)',
                border: '1px solid rgba(87, 184, 196, 0.4)',
                fontSize: '0.74rem',
                color: '#bfeff5',
              }}
            >
              MOMENT OF CALM · {currentActScript.momentOfCalm.title}
            </div>
            <div
              className="font-typewriter"
              style={{
                padding: '6px 12px',
                borderRadius: '3px',
                background: 'rgba(13, 11, 18, 0.72)',
                fontSize: '0.74rem',
                color: '#f5d287',
              }}
            >
              ♪ {TRACK_CATALOG[currentActScript.momentOfCalm.trackId].title}
            </div>
          </div>

          <div className="calm-line-card animate-float-in">
            <p className="font-hand" style={{ margin: 0, fontSize: '1.65rem', lineHeight: 1.28 }}>
              {activeCalmLine}
            </p>
          </div>

          <div className="calm-footer">
            <button
              type="button"
              onClick={exitMomentOfCalm}
              className="zine-btn zine-btn--cyan"
            >
              <span>STAND BACK UP [SPACE]</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          MINIGAME OVERLAYS (Act 2 Live Gig & Act 3 Tape Splice)
         ==================================================================== */}
      {activeMinigame === 'live_gig' && (
        <LiveGigOverlay
          onSelectSong={handleLiveGigSelectSong}
          onComplete={handleLiveGigComplete}
        />
      )}

      {activeMinigame === 'tape_splice' && (
        <TapeSpliceOverlay
          onFrequencyChange={handleTapeFrequencyChange}
          onComplete={handleTapeSpliceComplete}
          onCancel={handleTapeSpliceCancel}
        />
      )}

      {/* ====================================================================
          SKETCHBOOK MODAL ([TAB])
         ==================================================================== */}
      {activeModal === 'sketchbook' && (
        <div className="modal-backdrop">
          <div className="deckled-card modal-panel animate-float-in">
            <div className="modal-header">
              <div>
                <div className="font-typewriter" style={{ fontSize: '0.72rem', color: '#b93640' }}>
                  PEYTON VANCE · SPIRAL SKETCHBOOK &amp; TAPE ARCHIVE
                </div>
                <h2 className="font-marker" style={{ margin: '2px 0 0', fontSize: '1.6rem' }}>
                  Field Notes from Pinehaven
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="zine-btn zine-btn--paper zine-btn--sm"
              >
                <X size={15} />
                <span>CLOSE [TAB]</span>
              </button>
            </div>

            <div className="modal-tabs">
              {(
                [
                  ['sketches', 'Sketches', BookOpen],
                  ['journal', 'Journal', Compass],
                  ['characters', 'People & Trust', Users],
                  ['vinyls', 'Vinyl Crate', Disc3],
                  ['choices', 'Choices & Bag', MapPin],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSketchTab(id)}
                  className={`modal-tab-btn ${sketchTab === id ? 'modal-tab-btn--active' : ''}`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="modal-body zine-scroll">
              {sketchTab === 'sketches' && (
                <div className="two-col-grid">
                  {SKETCH_CATALOG.map((sketch) => {
                    const unlocked = storyState.unlockedSketches.includes(sketch.id);
                    return (
                      <div key={sketch.id} className="polaroid-frame">
                        {unlocked ? (
                          <>
                            <div
                              style={{
                                width: '100%',
                                aspectRatio: '360 / 260',
                                overflow: 'hidden',
                                border: '1px solid rgba(30,25,28,0.14)',
                              }}
                              dangerouslySetInnerHTML={{ __html: sketch.svgMarkup }}
                            />
                            <div style={{ marginTop: '10px' }}>
                              <div className="font-typewriter" style={{ fontSize: '0.68rem', color: '#8f4739' }}>
                                ACT {toRomanAct(sketch.act)} · {sketch.subtitle}
                              </div>
                              <h3 className="font-marker" style={{ margin: '2px 0 4px', fontSize: '1.15rem' }}>
                                {sketch.title}
                              </h3>
                              <p className="font-hand" style={{ margin: 0, fontSize: '1.18rem', lineHeight: 1.2 }}>
                                {sketch.peytonNote}
                              </p>
                            </div>
                          </>
                        ) : (
                          <div
                            style={{
                              padding: '44px 16px',
                              textAlign: 'center',
                              background: '#ebe1cc',
                              color: '#6b5e58',
                            }}
                          >
                            <div className="font-typewriter" style={{ fontSize: '0.72rem' }}>
                              BLANK PAGE · ACT {toRomanAct(sketch.act)}
                            </div>
                            <div className="font-hand" style={{ marginTop: '6px', fontSize: '1.25rem' }}>
                              Explore &amp; take Moments of Calm to sketch this memory.
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {sketchTab === 'journal' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {storyState.unlockedJournalIds.map((jid) => {
                    const entry = JOURNAL_CATALOG[jid];
                    if (!entry) return null;
                    return (
                      <article
                        key={entry.id}
                        style={{
                          padding: '16px 18px',
                          background: '#fbf6eb',
                          border: '1px solid rgba(30,25,28,0.16)',
                          borderLeft: '4px solid #b93640',
                        }}
                      >
                        <div
                          className="font-typewriter"
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.72rem',
                            color: '#6e5b59',
                            marginBottom: '4px',
                          }}
                        >
                          <span>{entry.dateLabel}</span>
                          <span>{entry.moodTag}</span>
                        </div>
                        <h3 className="font-marker" style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>
                          {entry.title}
                        </h3>
                        <p style={{ margin: 0, whiteSpace: 'pre-line', fontSize: '0.9rem', lineHeight: 1.55 }}>
                          {entry.body}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}

              {sketchTab === 'characters' && (
                <div className="two-col-grid">
                  {CHARACTER_BIOS.map((bio) => {
                    const trustVal = storyState.trust[bio.id] ?? 50;
                    const note = trustVal >= 60 ? bio.highTrustNote : bio.lowTrustNote;
                    return (
                      <div
                        key={bio.id}
                        style={{
                          padding: '16px',
                          background: '#fbf6eb',
                          border: '1px solid rgba(30,25,28,0.18)',
                          borderRadius: '3px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <div>
                            <h3 className="font-marker" style={{ margin: 0, fontSize: '1.25rem' }}>
                              {bio.name}
                            </h3>
                            <div className="font-typewriter" style={{ fontSize: '0.7rem', color: '#5a4e50' }}>
                              {bio.role} · {bio.age}
                            </div>
                          </div>
                          <span
                            className="font-typewriter"
                            style={{
                              padding: '3px 8px',
                              borderRadius: '2px',
                              background: bio.themeColor,
                              color: '#161214',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                            }}
                          >
                            TRUST {trustVal}%
                          </span>
                        </div>
                        <div className="trust-meter-track" style={{ marginBottom: '10px' }}>
                          <div
                            className="trust-meter-fill"
                            style={{ width: `${trustVal}%`, background: bio.themeColor }}
                          />
                        </div>
                        <p className="font-hand" style={{ margin: '0 0 8px', fontSize: '1.2rem', color: '#7a2e2e' }}>
                          {bio.quote}
                        </p>
                        <p style={{ margin: '0 0 8px', fontSize: '0.82rem', lineHeight: 1.48 }}>
                          {bio.baseSummary}
                        </p>
                        <p style={{ margin: 0, fontSize: '0.78rem', fontStyle: 'italic', color: '#4d4142' }}>
                          {note}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {sketchTab === 'vinyls' && (
                <div className="two-col-grid">
                  {VINYL_CATALOG.map((vinyl) => {
                    const owned = storyState.collectedVinyls.includes(vinyl.trackId);
                    const playing = currentTrack === vinyl.trackId;
                    return (
                      <div
                        key={vinyl.trackId}
                        style={{
                          padding: '14px',
                          borderRadius: '4px',
                          background: vinyl.sleeveColor,
                          color: '#f7efe0',
                          opacity: owned ? 1 : 0.45,
                          display: 'flex',
                          gap: '14px',
                          alignItems: 'center',
                        }}
                      >
                        <div
                          className={`vinyl-disc ${playing ? 'vinyl-disc--spinning' : ''}`}
                          style={{ width: '64px', height: '64px' }}
                        >
                          <div
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '9999px',
                              background: vinyl.accentColor,
                            }}
                          />
                        </div>
                        <div style={{ flex: 1 }}>
                          <div className="font-typewriter" style={{ fontSize: '0.66rem', color: vinyl.accentColor }}>
                            SIDE {vinyl.side} · {vinyl.label} ({vinyl.year})
                          </div>
                          <div className="font-marker" style={{ fontSize: '1.1rem' }}>
                            {owned ? vinyl.title : '??? (Undiscovered Pressing)'}
                          </div>
                          <div style={{ fontSize: '0.75rem', opacity: 0.8, marginBottom: '6px' }}>
                            {owned ? vinyl.artist : 'Keep exploring Pinehaven'}
                          </div>
                          {owned && (
                            <>
                              <p style={{ margin: '0 0 8px', fontSize: '0.74rem', lineHeight: 1.38, opacity: 0.88 }}>
                                {vinyl.linerNote}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  void audioEngine.unlock();
                                  audioEngine.playTrack(vinyl.trackId);
                                  setCurrentTrack(vinyl.trackId);
                                }}
                                className="zine-btn zine-btn--sm"
                              >
                                <Music size={13} />
                                <span>{playing ? 'SPINNING NOW' : 'PLAY IN WALKMAN'}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {sketchTab === 'choices' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <h3 className="font-marker" style={{ margin: '0 0 10px', fontSize: '1.25rem' }}>
                      Major Crossroads
                    </h3>
                    <div className="two-col-grid">
                      {MAJOR_CHOICE_SUMMARY_META.map((item) => {
                        const recorded = storyState.majorChoices[item.choiceId];
                        return (
                          <div
                            key={item.choiceId}
                            style={{
                              padding: '12px 14px',
                              background: '#fbf6eb',
                              border: '1px solid rgba(30,25,28,0.16)',
                            }}
                          >
                            <div className="font-typewriter" style={{ fontSize: '0.68rem', color: '#8f4739' }}>
                              ACT {toRomanAct(item.act)} · {item.promptTitle}
                            </div>
                            <div className="font-hand" style={{ fontSize: '1.25rem', fontWeight: 700, margin: '4px 0' }}>
                              {recorded ? recorded.title : 'Not yet decided'}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#4d4142' }}>
                              {recorded ? recorded.summary : `Options: ${item.optionA.label} / ${item.optionB.label}`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="two-col-grid">
                    <div style={{ padding: '14px', background: '#fbf6eb', border: '1px solid rgba(30,25,28,0.16)' }}>
                      <h4 className="font-marker" style={{ margin: '0 0 8px' }}>Jacket Inventory</h4>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem', lineHeight: 1.6 }}>
                        {storyState.inventory.map((item) => (
                          <li key={item.id}>
                            {item.label}{' '}
                            {item.persistsAcrossRewind && (
                              <span style={{ fontSize: '0.72rem', color: '#0f766e' }}>(Survives Rewind)</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ padding: '14px', background: '#fbf6eb', border: '1px solid rgba(30,25,28,0.16)' }}>
                      <h4 className="font-marker" style={{ margin: '0 0 8px' }}>Clues &amp; Rewind Insights</h4>
                      <div style={{ fontSize: '0.84rem', lineHeight: 1.55 }}>
                        <div>Clues Uncovered: {storyState.knownClues.length}</div>
                        <div>Rewind Insights: {storyState.rewindInsights.length}</div>
                        <div>Moments of Calm: {storyState.completedMomentsOfCalm.length} / 5</div>
                        <div>Total Rewinds: {storyState.rewindCount}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PAUSE / CHAPTERS / SETTINGS MODALS
         ==================================================================== */}
      {activeModal === 'pause' && (
        <div className="modal-backdrop">
          <div className="dark-zine-panel minigame-panel animate-float-in zine-scroll" style={{ maxWidth: '640px' }}>
            <div className="minigame-header">
              <div className="minigame-title-group">
                <div className="minigame-icon-box">
                  <Pause size={22} />
                </div>
                <div>
                  <div className="font-typewriter" style={{ fontSize: '0.72rem', color: '#e6a64c' }}>
                    CASSETTE PAUSED · ACT {toRomanAct(storyState.currentAct)}
                  </div>
                  <h2 className="font-marker" style={{ margin: 0, fontSize: '1.55rem' }}>
                    {currentActScript.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="zine-btn zine-btn--primary zine-btn--sm"
              >
                <Play size={14} />
                <span>RESUME [ESC]</span>
              </button>
            </div>

            {statusNote && (
              <div
                className="font-typewriter"
                style={{
                  marginBottom: '12px',
                  padding: '8px 12px',
                  borderRadius: '3px',
                  background: 'rgba(87, 184, 196, 0.16)',
                  border: '1px solid rgba(87, 184, 196, 0.45)',
                  fontSize: '0.78rem',
                  color: '#cff6fb',
                }}
              >
                {statusNote}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
              <button
                type="button"
                onClick={() => setActiveModal('sketchbook')}
                className="zine-btn"
              >
                <BookOpen size={16} />
                <span>OPEN SKETCHBOOK</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('chapters')}
                className="zine-btn"
              >
                <Layers size={16} />
                <span>CHAPTER SELECT (ACTS I–V)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="zine-btn"
              >
                <Settings size={16} />
                <span>AUDIO &amp; GRAPHICS SETTINGS</span>
              </button>
            </div>

            {/* Save Slots + JSON Backup */}
            <div
              style={{
                padding: '14px',
                borderRadius: '4px',
                border: '1px solid rgba(244,236,220,0.16)',
                background: 'rgba(0,0,0,0.32)',
                marginBottom: '16px',
              }}
            >
              <div className="font-typewriter" style={{ fontSize: '0.74rem', color: '#e6a64c', marginBottom: '10px' }}>
                TAPE SAVE SLOTS &amp; JSON BACKUP
              </div>

              <div className="three-col-grid" style={{ marginBottom: '12px' }}>
                {(['slot_1', 'slot_2', 'slot_3'] as const).map((slotId) => {
                  const meta = saveSlots.find((s) => s.slotId === slotId);
                  return (
                    <div
                      key={slotId}
                      style={{
                        padding: '10px',
                        borderRadius: '3px',
                        border: '1px solid rgba(244,236,220,0.16)',
                        background: 'rgba(20,16,24,0.75)',
                      }}
                    >
                      <div className="font-typewriter" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                        {slotId.toUpperCase()}
                      </div>
                      <div style={{ fontSize: '0.74rem', opacity: 0.78, margin: '4px 0 8px', minHeight: '32px' }}>
                        {meta ? `Act ${toRomanAct(meta.act)}: ${meta.actTitle}` : 'Empty Cassette'}
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleSaveToSlot(slotId)}
                          className="zine-btn zine-btn--sm"
                          style={{ flex: 1 }}
                        >
                          <Save size={12} />
                          <span>SAVE</span>
                        </button>
                        <button
                          type="button"
                          disabled={!meta}
                          onClick={() => handleLoadFromSlot(slotId)}
                          className="zine-btn zine-btn--sm"
                          style={{ flex: 1 }}
                        >
                          <span>LOAD</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <button type="button" onClick={handleExportJson} className="zine-btn zine-btn--sm">
                  <Download size={13} />
                  <span>EXPORT JSON</span>
                </button>
                <button
                  type="button"
                  disabled={!importText.trim()}
                  onClick={handleImportJson}
                  className="zine-btn zine-btn--sm"
                >
                  <Upload size={13} />
                  <span>IMPORT JSON</span>
                </button>
              </div>

              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste exported save JSON here to load..."
                rows={2}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '3px',
                  border: '1px solid rgba(244,236,220,0.2)',
                  background: '#0b090e',
                  color: '#f4ecdc',
                  fontFamily: 'monospace',
                  fontSize: '0.72rem',
                  resize: 'vertical',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={handleReturnToTitle} className="zine-btn">
                <span>RETURN TO TITLE SCREEN</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'chapters' && (
        <div className="modal-backdrop">
          <div className="dark-zine-panel minigame-panel animate-float-in zine-scroll" style={{ maxWidth: '720px' }}>
            <div className="minigame-header">
              <div>
                <div className="font-typewriter" style={{ fontSize: '0.72rem', color: '#e6a64c' }}>
                  CHAPTER SELECT
                </div>
                <h2 className="font-marker" style={{ margin: 0, fontSize: '1.55rem' }}>
                  Jump Directly to Any Act
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(phase === 'title' ? null : 'pause')}
                className="zine-btn zine-btn--sm"
              >
                <X size={15} />
                <span>BACK</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {([1, 2, 3, 4, 5] as ActId[]).map((actNum) => {
                const script = getActScript(actNum);
                return (
                  <div
                    key={actNum}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '14px 16px',
                      borderRadius: '4px',
                      border: '1px solid rgba(244,236,220,0.2)',
                      background: 'rgba(0,0,0,0.34)',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div className="font-typewriter" style={{ fontSize: '0.7rem', color: '#e6a64c' }}>
                        ACT {toRomanAct(actNum)} · {script.subtitle}
                      </div>
                      <div className="font-marker" style={{ fontSize: '1.22rem', margin: '2px 0' }}>
                        {script.title}
                      </div>
                      <div style={{ fontSize: '0.78rem', opacity: 0.78 }}>
                        ♪ {TRACK_CATALOG[script.defaultTrack].title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartChapter(actNum)}
                      className="zine-btn zine-btn--primary zine-btn--sm"
                    >
                      <FastForward size={14} />
                      <span>PLAY ACT {toRomanAct(actNum)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'settings' && (
        <div className="modal-backdrop">
          <div className="dark-zine-panel minigame-panel animate-float-in zine-scroll" style={{ maxWidth: '540px' }}>
            <div className="minigame-header">
              <div className="minigame-title-group">
                <div className="minigame-icon-box">
                  <Sliders size={20} />
                </div>
                <div>
                  <div className="font-typewriter" style={{ fontSize: '0.72rem', color: '#e6a64c' }}>
                    STUDIO PREFERENCES
                  </div>
                  <h2 className="font-marker" style={{ margin: 0, fontSize: '1.5rem' }}>
                    Audio &amp; Graphics
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(phase === 'title' ? null : 'pause')}
                className="zine-btn zine-btn--sm"
              >
                <X size={15} />
                <span>DONE</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.82rem' }}>
                  <span className="font-typewriter">MASTER VOLUME</span>
                  <span>{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, masterVolume: parseFloat(e.target.value) }))
                  }
                  className="analog-slider"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.82rem' }}>
                  <span className="font-typewriter">INDIE ROCK SCORE</span>
                  <span>{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, musicVolume: parseFloat(e.target.value) }))
                  }
                  className="analog-slider"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.82rem' }}>
                  <span className="font-typewriter">SFX &amp; TAPE MOTOR</span>
                  <span>{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, sfxVolume: parseFloat(e.target.value) }))
                  }
                  className="analog-slider"
                />
              </div>

              <div className="two-col-grid">
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      quality: s.quality === 'high' ? 'medium' : 'high',
                    }))
                  }
                  className="zine-btn"
                >
                  <span>QUALITY: {settings.quality.toUpperCase()}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, shadows: !s.shadows }))}
                  className="zine-btn"
                >
                  <span>SHADOWS: {settings.shadows ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, paperGrain: !s.paperGrain }))}
                  className="zine-btn"
                >
                  <span>PAPER GRAIN: {settings.paperGrain ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
                  className="zine-btn"
                >
                  <span>MUTE: {settings.muted ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          ENDING SUMMARY SCREEN
         ==================================================================== */}
      {phase === 'ending' && (
        <div className="modal-backdrop" style={{ background: 'rgba(10, 8, 14, 0.92)' }}>
          <div className="torn-paper modal-panel animate-float-in" style={{ maxWidth: '820px' }}>
            {(() => {
              const endingKey = storyState.activeEnding ?? 'play_the_b_side';
              const meta = ENDING_META[endingKey];
              return (
                <>
                  <div
                    className="modal-header"
                    style={{ borderBottom: '2px solid rgba(30,25,28,0.16)' }}
                  >
                    <div>
                      <div className="font-typewriter" style={{ fontSize: '0.76rem', color: '#b93640' }}>
                        {meta.subtitle}
                      </div>
                      <h1 className="font-marker" style={{ margin: '4px 0 0', fontSize: '2rem' }}>
                        {meta.title}
                      </h1>
                    </div>
                    <div
                      className="vinyl-disc vinyl-disc--spinning"
                      style={{ width: '58px', height: '58px' }}
                    >
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '9999px',
                          background: meta.accent,
                        }}
                      />
                    </div>
                  </div>

                  <div className="modal-body zine-scroll">
                    <p
                      className="font-hand"
                      style={{ margin: '0 0 18px', fontSize: '1.5rem', lineHeight: 1.25 }}
                    >
                      {meta.summary}
                    </p>

                    <h3 className="font-marker" style={{ margin: '0 0 10px', fontSize: '1.2rem' }}>
                      Your Story Across Pinehaven
                    </h3>
                    <div className="two-col-grid" style={{ marginBottom: '18px' }}>
                      {MAJOR_CHOICE_SUMMARY_META.map((item) => {
                        const chosen = storyState.majorChoices[item.choiceId];
                        return (
                          <div
                            key={item.choiceId}
                            style={{
                              padding: '12px',
                              background: '#fbf6eb',
                              border: '1px solid rgba(30,25,28,0.18)',
                            }}
                          >
                            <div className="font-typewriter" style={{ fontSize: '0.68rem', color: '#8f4739' }}>
                              ACT {toRomanAct(item.act)} · {item.promptTitle}
                            </div>
                            <div className="font-hand" style={{ fontSize: '1.22rem', fontWeight: 700 }}>
                              {chosen ? chosen.title : 'Unresolved'}
                            </div>
                            {chosen && (
                              <div style={{ fontSize: '0.78rem', color: '#4d4142' }}>
                                {chosen.summary}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div
                      className="three-col-grid"
                      style={{
                        marginBottom: '20px',
                        padding: '12px',
                        background: '#efe3ca',
                        border: '1px solid rgba(30,25,28,0.16)',
                      }}
                    >
                      <div>
                        <div className="font-typewriter" style={{ fontSize: '0.7rem' }}>REWINDS USED</div>
                        <div className="font-marker" style={{ fontSize: '1.35rem' }}>{storyState.rewindCount}</div>
                      </div>
                      <div>
                        <div className="font-typewriter" style={{ fontSize: '0.7rem' }}>VINYLS COLLECTED</div>
                        <div className="font-marker" style={{ fontSize: '1.35rem' }}>
                          {storyState.collectedVinyls.length} / {VINYL_CATALOG.length}
                        </div>
                      </div>
                      <div>
                        <div className="font-typewriter" style={{ fontSize: '0.7rem' }}>SKETCHES DRAWN</div>
                        <div className="font-marker" style={{ fontSize: '1.35rem' }}>
                          {storyState.unlockedSketches.length} / {SKETCH_CATALOG.length}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setActiveModal('chapters')}
                        className="zine-btn zine-btn--paper"
                      >
                        <Layers size={15} />
                        <span>REPLAY AN ACT</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNewStory}
                        className="zine-btn zine-btn--primary"
                      >
                        <RotateCcw size={15} />
                        <span>PLAY AGAIN (NEW STORY)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleReturnToTitle}
                        className="zine-btn zine-btn--paper"
                      >
                        <span>TITLE SCREEN</span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
