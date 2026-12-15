import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Disc3,
  Gamepad2,
  LogOut,
  Music,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/AudioEngine';
import { getActScript } from '../story/acts';
import type { GraphicsSettings, SaveSlotMeta, StoryState } from '../types';

export interface PauseMenuProps {
  storyState: StoryState;
  settings: GraphicsSettings;
  slots: SaveSlotMeta[];
  onResume: () => void;
  onSaveSlot: (slotId: string) => void;
  onLoadSlot: (slotId: string) => void;
  onUpdateSettings: (next: GraphicsSettings) => void;
  onOpenChapters: () => void;
  onQuitToTitle: () => void;
}

type PauseTab = 'resume' | 'saves' | 'settings' | 'controls';

interface ManualSlotConfig {
  slotId: string;
  label: string;
}

const MANUAL_SLOTS: ManualSlotConfig[] = [
  { slotId: 'slot_1', label: 'Cassette Slot 01' },
  { slotId: 'slot_2', label: 'Cassette Slot 02' },
  { slotId: 'slot_3', label: 'Cassette Slot 03' },
];

interface ControlBindingItem {
  keys: string;
  action: string;
  detail: string;
}

const CONTROL_BINDINGS: ControlBindingItem[] = [
  {
    keys: 'W A S D / Arrows',
    action: 'Move Peyton',
    detail: 'Walk through Pinehaven scenes relative to the camera.',
  },
  {
    keys: 'Shift',
    action: 'Sprint',
    detail: 'Move briskly along the pier, alley, or rooftop.',
  },
  {
    keys: 'Drag / Q & C',
    action: 'Orbit Camera',
    detail: 'Click and drag or use Q / C to frame the scene.',
  },
  {
    keys: 'E / Left Click',
    action: 'Interact',
    detail: 'Examine objects, talk to characters, or sit for a Moment of Calm.',
  },
  {
    keys: 'Hold R',
    action: "Mom's Walkman Rewind",
    detail: 'Rewind the tape to undo recent choices while keeping rewind insights.',
  },
  {
    keys: 'Tab',
    action: 'Sketchbook & Vinyls',
    detail: 'Open sketches, journal entries, clues, bios, and the jukebox.',
  },
  {
    keys: 'Space / Enter',
    action: 'Advance Dialogue',
    detail: 'Step through conversations and dismiss Act title cards.',
  },
  {
    keys: 'Esc',
    action: 'Pause Menu',
    detail: 'Open or close this tape deck menu anytime.',
  },
];

const PAUSE_STYLES = `
  .bson-pause-tab {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 14px;
    border: 2px solid transparent;
    border-radius: 3px;
    background: transparent;
    color: rgba(244, 234, 213, 0.72);
    font-family: 'Special Elite', monospace;
    font-size: 13.5px;
    letter-spacing: 0.04em;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
  }

  .bson-pause-tab:hover,
  .bson-pause-tab:focus-visible {
    outline: none;
    color: #f4ead5;
    background: rgba(244, 234, 213, 0.08);
  }

  .bson-pause-tab-active {
    background: #e8b365;
    border-color: #171314;
    color: #171314;
    font-weight: 700;
    box-shadow: 3px 3px 0 #100d0e;
  }

  .bson-pause-tab-active:hover,
  .bson-pause-tab-active:focus-visible {
    background: #f0be74;
    color: #171314;
  }

  .bson-pause-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 16px;
    border: 2px solid #171314;
    border-radius: 3px;
    background: #f4ead5;
    color: #171314;
    font-family: 'Special Elite', monospace;
    font-size: 14px;
    cursor: pointer;
    box-shadow: 3px 3px 0 #100d0e;
    transition: transform 140ms ease, background-color 140ms ease, box-shadow 140ms ease;
  }

  .bson-pause-btn:hover:not(:disabled),
  .bson-pause-btn:focus-visible:not(:disabled) {
    outline: none;
    transform: translate(-1px, -1px);
    background: #fff4df;
    box-shadow: 5px 5px 0 #100d0e;
  }

  .bson-pause-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
    box-shadow: none;
  }

  .bson-pause-btn-amber {
    background: #e8b365;
  }

  .bson-pause-btn-amber:hover:not(:disabled),
  .bson-pause-btn-amber:focus-visible:not(:disabled) {
    background: #f2c37c;
  }

  .bson-pause-btn-dark {
    background: rgba(29, 24, 25, 0.92);
    border-color: rgba(244, 234, 213, 0.55);
    color: #f4ead5;
  }

  .bson-pause-btn-dark:hover:not(:disabled),
  .bson-pause-btn-dark:focus-visible:not(:disabled) {
    background: rgba(45, 37, 38, 0.98);
    border-color: #e8b365;
  }

  .bson-pause-btn-danger {
    background: #c93b42;
    color: #fdf5ea;
  }

  .bson-pause-btn-danger:hover:not(:disabled),
  .bson-pause-btn-danger:focus-visible:not(:disabled) {
    background: #d94a51;
  }

  .bson-range-slider {
    width: 100%;
    accent-color: #e8b365;
    cursor: pointer;
  }
`;

function formatSavedTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  storyState,
  settings,
  slots,
  onResume,
  onSaveSlot,
  onLoadSlot,
  onUpdateSettings,
  onOpenChapters,
  onQuitToTitle,
}) => {
  const [activeTab, setActiveTab] = useState<PauseTab>('resume');
  const [recentlySavedSlot, setRecentlySavedSlot] = useState<string | null>(null);

  const actScript = getActScript(storyState.currentAct);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioEngine.playSfx('ink_click');
        onResume();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onResume]);

  const handleTabSwitch = (tab: PauseTab): void => {
    audioEngine.playSfx('page_turn');
    setActiveTab(tab);
  };

  const handleSaveSlot = (slotId: string): void => {
    audioEngine.playSfx('walkman_click');
    onSaveSlot(slotId);
    setRecentlySavedSlot(slotId);
    window.setTimeout(() => {
      setRecentlySavedSlot((curr) => (curr === slotId ? null : curr));
    }, 1800);
  };

  const handleLoadSlot = (slotId: string): void => {
    audioEngine.playSfx('walkman_click');
    onLoadSlot(slotId);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pause Menu"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'rgba(13, 10, 11, 0.78)',
        backdropFilter: 'blur(6px)',
      }}
    >
      <style>{PAUSE_STYLES}</style>

      <div
        style={{
          width: 'min(880px, 100%)',
          maxHeight: 'min(640px, 92vh)',
          display: 'flex',
          flexDirection: 'column',
          background: '#1c1718',
          border: '2.5px solid #f4ead5',
          borderRadius: '4px',
          boxShadow: '10px 10px 0 #0b090a',
          color: '#f4ead5',
          overflow: 'hidden',
        }}
      >
        {/* Top cassette deck header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '16px 22px',
            background: '#141011',
            borderBottom: '2px solid rgba(244, 234, 213, 0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '4px 10px',
                background: '#e8b365',
                color: '#171314',
                border: '1.5px solid #171314',
                borderRadius: '2px',
                fontFamily: "'Special Elite', monospace",
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.08em',
              }}
            >
              TAPE PAUSED
            </span>
            <div>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "'Permanent Marker', cursive",
                  fontSize: '22px',
                  lineHeight: 1.1,
                  color: '#f4ead5',
                }}
              >
                Act {storyState.currentAct}: {actScript.title}
              </h2>
              <div
                style={{
                  fontFamily: "'Special Elite', monospace",
                  fontSize: '12px',
                  color: 'rgba(244, 234, 213, 0.68)',
                  marginTop: '2px',
                }}
              >
                {actScript.subtitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="bson-pause-btn bson-pause-btn-amber"
            onClick={() => {
              audioEngine.playSfx('ink_click');
              onResume();
            }}
          >
            <Play size={15} />
            <span>Resume [Esc]</span>
          </button>
        </div>

        {/* Navigation tabs */}
        <div
          role="tablist"
          aria-label="Pause Menu Sections"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            padding: '12px 22px',
            background: '#181314',
            borderBottom: '1px solid rgba(244, 234, 213, 0.14)',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'resume'}
            className={`bson-pause-tab ${activeTab === 'resume' ? 'bson-pause-tab-active' : ''}`}
            onClick={() => handleTabSwitch('resume')}
          >
            <Play size={15} />
            <span>Resume</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saves'}
            className={`bson-pause-tab ${activeTab === 'saves' ? 'bson-pause-tab-active' : ''}`}
            onClick={() => handleTabSwitch('saves')}
          >
            <Save size={15} />
            <span>Save / Load</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            className={`bson-pause-tab ${activeTab === 'settings' ? 'bson-pause-tab-active' : ''}`}
            onClick={() => handleTabSwitch('settings')}
          >
            <Sliders size={15} />
            <span>Audio &amp; Graphics</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            className={`bson-pause-tab ${activeTab === 'controls' ? 'bson-pause-tab-active' : ''}`}
            onClick={() => handleTabSwitch('controls')}
          >
            <Gamepad2 size={15} />
            <span>Controls</span>
          </button>
        </div>

        {/* Tab content body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '22px',
          }}
        >
          {activeTab === 'resume' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Current objective paper card */}
              <div
                style={{
                  padding: '18px 20px',
                  background: '#f4ead5',
                  color: '#171314',
                  border: '2px solid #171314',
                  borderRadius: '3px',
                  boxShadow: '5px 5px 0 #0f0c0d',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontFamily: "'Special Elite', monospace",
                    fontSize: '12px',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#8f4c17',
                    marginBottom: '6px',
                  }}
                >
                  <Compass size={15} />
                  <span>Current Objective</span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontFamily: "'Inter', sans-serif",
                    fontSize: '15.5px',
                    lineHeight: 1.5,
                    fontWeight: 500,
                  }}
                >
                  {storyState.currentObjective}
                </p>
              </div>

              {/* Tape progress summary pills */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    padding: '12px 14px',
                    background: 'rgba(244, 234, 213, 0.05)',
                    border: '1.5px solid rgba(244, 234, 213, 0.2)',
                    borderRadius: '3px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '12px',
                      color: '#57a8b5',
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>Rewinds</span>
                  </div>
                  <div
                    style={{
                      marginTop: '4px',
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '22px',
                    }}
                  >
                    {storyState.rewindCount}
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    background: 'rgba(244, 234, 213, 0.05)',
                    border: '1.5px solid rgba(244, 234, 213, 0.2)',
                    borderRadius: '3px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '12px',
                      color: '#e8b365',
                    }}
                  >
                    <Disc3 size={14} />
                    <span>Vinyls Found</span>
                  </div>
                  <div
                    style={{
                      marginTop: '4px',
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '22px',
                    }}
                  >
                    {storyState.collectedVinyls.length}
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    background: 'rgba(244, 234, 213, 0.05)',
                    border: '1.5px solid rgba(244, 234, 213, 0.2)',
                    borderRadius: '3px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '12px',
                      color: '#d98a2b',
                    }}
                  >
                    <BookOpen size={14} />
                    <span>Sketches</span>
                  </div>
                  <div
                    style={{
                      marginTop: '4px',
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '22px',
                    }}
                  >
                    {storyState.unlockedSketches.length}
                  </div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    background: 'rgba(244, 234, 213, 0.05)',
                    border: '1.5px solid rgba(244, 234, 213, 0.2)',
                    borderRadius: '3px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '12px',
                      color: '#c98899',
                    }}
                  >
                    <Sparkles size={14} />
                    <span>Clues</span>
                  </div>
                  <div
                    style={{
                      marginTop: '4px',
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '22px',
                    }}
                  >
                    {storyState.knownClues.length}
                  </div>
                </div>
              </div>

              {/* Navigation actions */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '12px',
                  paddingTop: '8px',
                }}
              >
                <button
                  type="button"
                  className="bson-pause-btn bson-pause-btn-amber"
                  onClick={() => {
                    audioEngine.playSfx('ink_click');
                    onResume();
                  }}
                >
                  <Play size={16} />
                  <span>Resume Story</span>
                </button>

                <button
                  type="button"
                  className="bson-pause-btn bson-pause-btn-dark"
                  onClick={() => {
                    audioEngine.playSfx('ink_click');
                    onOpenChapters();
                  }}
                >
                  <BookOpen size={16} />
                  <span>Chapter Select</span>
                </button>

                <button
                  type="button"
                  className="bson-pause-btn bson-pause-btn-danger"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => {
                    audioEngine.playSfx('ink_click');
                    onQuitToTitle();
                  }}
                >
                  <LogOut size={16} />
                  <span>Quit to Title</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'saves' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p
                style={{
                  margin: 0,
                  fontFamily: "'Caveat', cursive",
                  fontSize: '20px',
                  color: '#dfd2ba',
                }}
              >
                Record your current Act and choices onto one of three manual cassettes.
              </p>

              {MANUAL_SLOTS.map(({ slotId, label }) => {
                const meta = slots.find((s) => s.slotId === slotId);
                const wasSaved = recentlySavedSlot === slotId;

                return (
                  <div
                    key={slotId}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '14px',
                      padding: '15px 18px',
                      background: meta
                        ? 'rgba(244, 234, 213, 0.08)'
                        : 'rgba(244, 234, 213, 0.03)',
                      border: `2px solid ${
                        meta ? 'rgba(232, 179, 101, 0.52)' : 'rgba(244, 234, 213, 0.2)'
                      }`,
                      borderRadius: '3px',
                    }}
                  >
                    <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'Permanent Marker', cursive",
                            fontSize: '17px',
                            color: '#e8b365',
                          }}
                        >
                          {label}
                        </span>
                        {meta ? (
                          <span
                            style={{
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11.5px',
                              padding: '2px 8px',
                              background: 'rgba(87, 168, 181, 0.18)',
                              border: '1px solid rgba(87, 168, 181, 0.45)',
                              color: '#8ad4df',
                              borderRadius: '2px',
                            }}
                          >
                            Act {meta.act} · {meta.actTitle}
                          </span>
                        ) : (
                          <span
                            style={{
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11.5px',
                              color: 'rgba(244, 234, 213, 0.5)',
                            }}
                          >
                            Empty Tape
                          </span>
                        )}
                      </div>

                      {meta ? (
                        <>
                          <div
                            style={{
                              marginTop: '6px',
                              fontFamily: "'Inter', sans-serif",
                              fontSize: '13.5px',
                              color: '#f4ead5',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {meta.objective}
                          </div>
                          <div
                            style={{
                              marginTop: '4px',
                              fontFamily: "'Special Elite', monospace",
                              fontSize: '11.5px',
                              color: 'rgba(244, 234, 213, 0.64)',
                            }}
                          >
                            Saved {formatSavedTimestamp(meta.savedAt)} · {meta.rewindCount} rewind
                            {meta.rewindCount === 1 ? '' : 's'}
                          </div>
                        </>
                      ) : (
                        <div
                          style={{
                            marginTop: '6px',
                            fontFamily: "'Caveat', cursive",
                            fontSize: '17px',
                            color: 'rgba(244, 234, 213, 0.55)',
                          }}
                        >
                          No recording written to this cassette yet.
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <button
                        type="button"
                        className="bson-pause-btn bson-pause-btn-amber"
                        onClick={() => handleSaveSlot(slotId)}
                      >
                        {wasSaved ? <Check size={15} /> : <Save size={15} />}
                        <span>{wasSaved ? 'Saved!' : meta ? 'Overwrite' : 'Save'}</span>
                      </button>

                      <button
                        type="button"
                        className="bson-pause-btn bson-pause-btn-dark"
                        disabled={!meta}
                        onClick={() => handleLoadSlot(slotId)}
                      >
                        <Upload size={15} />
                        <span>Load</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'settings' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '20px',
              }}
            >
              {/* Audio settings card */}
              <div
                style={{
                  padding: '18px',
                  background: 'rgba(244, 234, 213, 0.05)',
                  border: '1.5px solid rgba(244, 234, 213, 0.22)',
                  borderRadius: '3px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Music size={17} color="#e8b365" />
                    <h3
                      style={{
                        margin: 0,
                        fontFamily: "'Permanent Marker', cursive",
                        fontSize: '18px',
                        color: '#f4ead5',
                      }}
                    >
                      Audio Mix
                    </h3>
                  </div>

                  <button
                    type="button"
                    className={`bson-pause-btn ${
                      settings.muted ? 'bson-pause-btn-danger' : 'bson-pause-btn-dark'
                    }`}
                    style={{ padding: '6px 12px', fontSize: '12.5px' }}
                    onClick={() => {
                      onUpdateSettings({ ...settings, muted: !settings.muted });
                    }}
                  >
                    {settings.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    <span>{settings.muted ? 'Muted' : 'Mute Off'}</span>
                  </button>
                </div>

                {/* Master Volume */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                    }}
                  >
                    <span>Master Volume</span>
                    <span style={{ color: '#e8b365' }}>
                      {Math.round(settings.masterVolume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    className="bson-range-slider"
                    min={0}
                    max={1}
                    step={0.01}
                    value={settings.masterVolume}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        masterVolume: Number(e.target.value),
                      })
                    }
                  />
                </label>

                {/* Music Volume */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                    }}
                  >
                    <span>Music &amp; Tape Score</span>
                    <span style={{ color: '#e8b365' }}>
                      {Math.round(settings.musicVolume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    className="bson-range-slider"
                    min={0}
                    max={1}
                    step={0.01}
                    value={settings.musicVolume}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        musicVolume: Number(e.target.value),
                      })
                    }
                  />
                </label>

                {/* SFX Volume */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                    }}
                  >
                    <span>SFX &amp; Ambience</span>
                    <span style={{ color: '#e8b365' }}>
                      {Math.round(settings.sfxVolume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    className="bson-range-slider"
                    min={0}
                    max={1}
                    step={0.01}
                    value={settings.sfxVolume}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        sfxVolume: Number(e.target.value),
                      })
                    }
                  />
                </label>
              </div>

              {/* Graphics settings card */}
              <div
                style={{
                  padding: '18px',
                  background: 'rgba(244, 234, 213, 0.05)',
                  border: '1.5px solid rgba(244, 234, 213, 0.22)',
                  borderRadius: '3px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={17} color="#57a8b5" />
                  <h3
                    style={{
                      margin: 0,
                      fontFamily: "'Permanent Marker', cursive",
                      fontSize: '18px',
                      color: '#f4ead5',
                    }}
                  >
                    Visuals &amp; Ink
                  </h3>
                </div>

                {/* Quality selector */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span
                    style={{
                      fontFamily: "'Special Elite', monospace",
                      fontSize: '13px',
                    }}
                  >
                    Render Quality
                  </span>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {(['high', 'medium'] as const).map((q) => {
                      const active = settings.quality === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          className={`bson-pause-btn ${
                            active ? 'bson-pause-btn-amber' : 'bson-pause-btn-dark'
                          }`}
                          style={{ flex: 1, textTransform: 'capitalize' }}
                          onClick={() => {
                            audioEngine.playSfx('ink_click');
                            onUpdateSettings({ ...settings, quality: q });
                          }}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Shadows toggle */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    paddingTop: '4px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '13.5px',
                      }}
                    >
                      Dynamic Shadows
                    </div>
                    <div
                      style={{
                        fontFamily: "'Inter', sans-serif",
                        fontSize: '12px',
                        color: 'rgba(244, 234, 213, 0.62)',
                      }}
                    >
                      Soft golden-hour and stage shadow maps
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`bson-pause-btn ${
                      settings.shadows ? 'bson-pause-btn-amber' : 'bson-pause-btn-dark'
                    }`}
                    style={{ minWidth: '80px', padding: '7px 12px', fontSize: '12.5px' }}
                    onClick={() => {
                      audioEngine.playSfx('ink_click');
                      onUpdateSettings({ ...settings, shadows: !settings.shadows });
                    }}
                  >
                    {settings.shadows ? <Check size={14} /> : <X size={14} />}
                    <span>{settings.shadows ? 'On' : 'Off'}</span>
                  </button>
                </div>

                {/* Paper Grain toggle */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '13.5px',
                      }}
                    >
                      Painterly Paper Grain
                    </div>
                    <div
                      style={{
                        fontFamily: "'Inter', sans-serif",
                        fontSize: '12px',
                        color: 'rgba(244, 234, 213, 0.62)',
                      }}
                    >
                      Watercolor tooth &amp; vintage film overlay
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`bson-pause-btn ${
                      settings.paperGrain ? 'bson-pause-btn-amber' : 'bson-pause-btn-dark'
                    }`}
                    style={{ minWidth: '80px', padding: '7px 12px', fontSize: '12.5px' }}
                    onClick={() => {
                      audioEngine.playSfx('ink_click');
                      onUpdateSettings({ ...settings, paperGrain: !settings.paperGrain });
                    }}
                  >
                    {settings.paperGrain ? <Check size={14} /> : <X size={14} />}
                    <span>{settings.paperGrain ? 'On' : 'Off'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'controls' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '12px',
              }}
            >
              {CONTROL_BINDINGS.map((item) => (
                <div
                  key={item.keys}
                  style={{
                    padding: '13px 15px',
                    background: 'rgba(244, 234, 213, 0.05)',
                    border: '1.5px solid rgba(244, 234, 213, 0.2)',
                    borderRadius: '3px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '14px',
                        color: '#f4ead5',
                      }}
                    >
                      {item.action}
                    </span>
                    <kbd
                      style={{
                        padding: '3px 8px',
                        background: '#e8b365',
                        color: '#171314',
                        border: '1.5px solid #171314',
                        borderRadius: '2px',
                        fontFamily: "'Special Elite', monospace",
                        fontSize: '11.5px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.keys}
                    </kbd>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontFamily: "'Inter', sans-serif",
                      fontSize: '12.5px',
                      lineHeight: 1.45,
                      color: 'rgba(244, 234, 213, 0.72)',
                    }}
                  >
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
