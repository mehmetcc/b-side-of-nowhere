import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, Flame, Guitar, Music2, Sparkles, Volume2 } from 'lucide-react';
import { TRACK_CATALOG } from '../audio/tracks';
import type { TrackId } from '../types';

export interface LiveGigOverlayProps {
  onSelectSong: (trackId: TrackId) => void;
  onComplete: (songId: TrackId, score: number) => void;
}

interface SongBeatScript {
  chord: string;
  lyric: string;
  cue: string;
}

interface GigSongConfig {
  id: Extract<TrackId, 'burn_the_feedback' | 'ghost_on_91_7' | 'moms_vinyl'>;
  stageTag: string;
  accent: string;
  sleeveBg: string;
  beats: [SongBeatScript, SongBeatScript, SongBeatScript, SongBeatScript];
}

const GIG_SONGS: GigSongConfig[] = [
  {
    id: 'burn_the_feedback',
    stageTag: 'FAST & DEFIANT · GARAGE PUNK',
    accent: '#e05347',
    sleeveBg: '#34191d',
    beats: [
      {
        chord: 'E5 (Open)',
        lyric: '“Turn the Twin past eight and let the floorboards shake—”',
        cue: 'Hit the downstroke hard enough to rattle Julian’s glass.',
      },
      {
        chord: 'G5 → A5',
        lyric: '“They sold the pier in red ink, called it clean air—”',
        cue: 'Jude locks the snare behind you—ride the momentum.',
      },
      {
        chord: 'Cadd9',
        lyric: '“We’re the static in your ceiling, we’re the buzz you couldn’t clear!”',
        cue: 'Hold the feedback bend as Sloane slams the stage lights pink.',
      },
      {
        chord: 'B7sus4 → E5',
        lyric: '“Burn the feedback—let the whole coast hear!”',
        cue: 'Final power chord—leave the speakers howling.',
      },
    ],
  },
  {
    id: 'ghost_on_91_7',
    stageTag: 'HYPNOTIC · NOCTURNAL SHOEGAZE',
    accent: '#57b8c4',
    sleeveBg: '#16242d',
    beats: [
      {
        chord: 'Am9',
        lyric: '“Midnight carrier humming across dark tide—”',
        cue: 'Let the Jazzmaster reverb bloom across the room.',
      },
      {
        chord: 'Fmaj7',
        lyric: '“Mara’s voice in the dash tape, nothing left to hide—”',
        cue: 'Thirty townies go dead silent along the stage rail.',
      },
      {
        chord: 'Dm9',
        lyric: '“Every vanished chord still spinning in the static tide—”',
        cue: 'Sloane mouths the chorus from behind the booth glass.',
      },
      {
        chord: 'Em7 → Am9',
        lyric: '“Stay on ninety-one seven until morning arrives.”',
        cue: 'Resolve the shimmer cleanly over Jude’s brushed cymbals.',
      },
    ],
  },
  {
    id: 'moms_vinyl',
    stageTag: 'TENDER & RAW · ELENA’S 1989 B-SIDE',
    accent: '#e8b365',
    sleeveBg: '#382a1f',
    beats: [
      {
        chord: 'D (Open)',
        lyric: '“Cedar rain on the porch rail, September eighty-nine—”',
        cue: 'Cole freezes behind the taps—he knows this opening chord.',
      },
      {
        chord: 'G6 / B',
        lyric: '“They took the clean A-side and left the truth behind—”',
        cue: 'Play it gentle; let every acoustic overtone ring true.',
      },
      {
        chord: 'Bm7',
        lyric: '“Mom, I kept your crooked chords alive inside the pine—”',
        cue: 'Your voice steadies as the whole room leans in.',
      },
      {
        chord: 'A7sus4 → D',
        lyric: '“Side B’s spinning louder now—and this time it’s mine.”',
        cue: 'Final resonant ring—warm enough to cut through October.',
      },
    ],
  },
];

const BEAT_AUTO_TIMEOUT_MS = 5600;
const INTER_BEAT_DELAY_MS = 780;

interface BeatResult {
  beatIndex: number;
  rating: 'ELECTRIC!' | 'LOCKED IN' | 'RAW FEEDBACK' | 'DRIFTED';
  points: number;
  reaction: string;
}

export const LiveGigOverlay: React.FC<LiveGigOverlayProps> = ({
  onSelectSong,
  onComplete,
}) => {
  const [selectedConfig, setSelectedConfig] = useState<GigSongConfig | null>(null);
  const [beatIndex, setBeatIndex] = useState(0);
  const [markerPos, setMarkerPos] = useState(15);
  const [score, setScore] = useState(0);
  const [crowdHype, setCrowdHype] = useState(24);
  const [beatFeedback, setBeatFeedback] = useState<BeatResult | null>(null);
  const [finished, setFinished] = useState(false);

  const markerPosRef = useRef(15);
  const beatResolvedRef = useRef(false);
  const scoreRef = useRef(0);
  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearAdvanceTimer();
    };
  }, []);

  const handlePickSong = useCallback(
    (song: GigSongConfig) => {
      onSelectSong(song.id);
      setSelectedConfig(song);
      setBeatIndex(0);
      setScore(0);
      scoreRef.current = 0;
      setCrowdHype(28);
      setBeatFeedback(null);
      setFinished(false);
      beatResolvedRef.current = false;
    },
    [onSelectSong],
  );

  const resolveCurrentBeat = useCallback(
    (timedOut: boolean) => {
      if (!selectedConfig || finished || beatResolvedRef.current) return;
      beatResolvedRef.current = true;

      const pos = markerPosRef.current;
      const dist = Math.abs(pos - 50);

      let rating: BeatResult['rating'];
      let points: number;
      let hypeDelta: number;
      let reaction: string;

      if (timedOut) {
        rating = 'DRIFTED';
        points = 6;
        hypeDelta = 8;
        reaction = 'The feedback drifts slightly, yet Jude catches the groove right behind you.';
      } else if (dist <= 10) {
        rating = 'ELECTRIC!';
        points = 25;
        hypeDelta = 22;
        reaction = 'Dead center! The Static Room floor erupts as the tubes glow cherry red!';
      } else if (dist <= 20) {
        rating = 'LOCKED IN';
        points = 18;
        hypeDelta = 16;
        reaction = 'Tight pocket—Sloane raises a fist behind the booth glass!';
      } else {
        rating = 'RAW FEEDBACK';
        points = 10;
        hypeDelta = 11;
        reaction = 'Scrappy and loud—punk grit rattling the neon signs!';
      }

      const nextScore = scoreRef.current + points;
      scoreRef.current = nextScore;
      setScore(nextScore);
      setCrowdHype((prev) => Math.min(100, prev + hypeDelta));
      setBeatFeedback({
        beatIndex,
        rating,
        points,
        reaction,
      });

      clearAdvanceTimer();
      advanceTimerRef.current = window.setTimeout(() => {
        if (beatIndex + 1 >= 4) {
          setFinished(true);
        } else {
          setBeatIndex((idx) => idx + 1);
          setBeatFeedback(null);
          beatResolvedRef.current = false;
        }
      }, INTER_BEAT_DELAY_MS);
    },
    [beatIndex, finished, selectedConfig],
  );

  useEffect(() => {
    if (!selectedConfig || finished || beatFeedback) return;

    beatResolvedRef.current = false;
    const trackMeta = TRACK_CATALOG[selectedConfig.id];
    const cyclesPerSec = Math.max(0.55, Math.min(1.05, trackMeta.bpm / 145));
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsedMs = now - startTime;
      const elapsedSec = elapsedMs / 1000;
      const wave = 0.5 - 0.5 * Math.cos(elapsedSec * cyclesPerSec * Math.PI * 2);
      const pos = 8 + wave * 84;
      markerPosRef.current = pos;
      setMarkerPos(pos);

      if (elapsedMs >= BEAT_AUTO_TIMEOUT_MS) {
        resolveCurrentBeat(true);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [beatFeedback, beatIndex, finished, resolveCurrentBeat, selectedConfig]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (!selectedConfig) {
        if (e.key === '1') {
          e.preventDefault();
          handlePickSong(GIG_SONGS[0]);
        } else if (e.key === '2') {
          e.preventDefault();
          handlePickSong(GIG_SONGS[1]);
        } else if (e.key === '3') {
          e.preventDefault();
          handlePickSong(GIG_SONGS[2]);
        }
        return;
      }

      if (finished) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          onComplete(selectedConfig.id, scoreRef.current);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        resolveCurrentBeat(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, handlePickSong, onComplete, resolveCurrentBeat, selectedConfig]);

  const crowdVerdict =
    crowdHype >= 85
      ? 'ELECTRIC — THE STATIC ROOM IS YOURS'
      : crowdHype >= 60
        ? 'ROARING — PINEHAVEN IS LISTENING'
        : 'ALIVE — RAW COASTAL FEEDBACK';

  return (
    <div
      className="modal-backdrop"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, rgba(65, 22, 34, 0.78) 0%, rgba(11, 8, 15, 0.9) 72%)',
      }}
    >
      <div className="dark-zine-panel minigame-panel animate-float-in zine-scroll">
        <div className="minigame-header">
          <div className="minigame-title-group">
            <div className="minigame-icon-box">
              <Guitar size={24} />
            </div>
            <div>
              <div
                className="font-typewriter"
                style={{ fontSize: '0.72rem', letterSpacing: '0.1em', color: '#e6a64c' }}
              >
                ACT II · THE STATIC ROOM LIVE SET
              </div>
              <h2 className="font-marker" style={{ margin: '2px 0 0', fontSize: '1.55rem' }}>
                {selectedConfig
                  ? TRACK_CATALOG[selectedConfig.id].title
                  : "Pick Tonight's Setlist Song"}
              </h2>
            </div>
          </div>

          {selectedConfig && (
            <div
              style={{
                padding: '6px 12px',
                borderRadius: '4px',
                border: '1px solid rgba(230, 166, 76, 0.32)',
                background: 'rgba(0, 0, 0, 0.35)',
                textAlign: 'right',
              }}
            >
              <div
                className="font-typewriter"
                style={{ fontSize: '0.65rem', color: 'rgba(244,236,220,0.7)' }}
              >
                CROWD HYPE
              </div>
              <div className="font-marker" style={{ fontSize: '1.2rem', color: '#e6a64c' }}>
                {crowdHype}%
              </div>
            </div>
          )}
        </div>

        {/* STAGE 1: Song Picker */}
        {!selectedConfig && (
          <div>
            <p className="font-hand" style={{ margin: '0 0 18px', fontSize: '1.35rem', color: '#f3dec0' }}>
              Plug the Jazzmaster into the Twin Reverb and count Jude in. Choosing a song kicks the
              live WebAudio track in immediately:
            </p>

            <div className="song-grid">
              {GIG_SONGS.map((song, idx) => {
                const meta = TRACK_CATALOG[song.id];
                return (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() => handlePickSong(song)}
                    className="song-card"
                    style={{ background: song.sleeveBg }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '12px',
                        }}
                      >
                        <span className="chalk-keycap">{idx + 1}</span>
                        <div
                          className="vinyl-disc vinyl-disc--spinning"
                          style={{ width: '48px', height: '48px' }}
                          aria-hidden="true"
                        >
                          <div
                            style={{
                              width: '16px',
                              height: '16px',
                              borderRadius: '9999px',
                              background: song.accent,
                              border: '1px solid rgba(0,0,0,0.45)',
                            }}
                          />
                        </div>
                      </div>

                      <div
                        className="font-typewriter"
                        style={{
                          fontSize: '0.68rem',
                          letterSpacing: '0.08em',
                          color: song.accent,
                          marginBottom: '4px',
                        }}
                      >
                        {song.stageTag}
                      </div>
                      <h3 className="font-marker" style={{ margin: '0 0 4px', fontSize: '1.25rem' }}>
                        {meta.title}
                      </h3>
                      <div
                        className="font-typewriter"
                        style={{ fontSize: '0.75rem', color: 'rgba(244,236,220,0.72)', marginBottom: '8px' }}
                      >
                        {meta.artist} · {meta.bpm} BPM
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.78rem',
                          lineHeight: 1.45,
                          color: 'rgba(244,236,220,0.82)',
                        }}
                      >
                        {meta.description}
                      </p>
                    </div>

                    <div
                      className="font-typewriter"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                        marginTop: '14px',
                        paddingTop: '10px',
                        borderTop: '1px solid rgba(255,255,255,0.12)',
                        fontSize: '0.75rem',
                        color: '#f5d287',
                      }}
                    >
                      <Volume2 size={14} />
                      <span>PLAY LIVE ON STAGE</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STAGE 2: 4-Beat Soulful Performance */}
        {selectedConfig && !finished && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="two-col-grid">
              <div
                style={{
                  padding: '12px',
                  borderRadius: '4px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(0,0,0,0.32)',
                }}
              >
                <div
                  className="font-typewriter"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.74rem',
                    marginBottom: '8px',
                    color: 'rgba(244,236,220,0.8)',
                  }}
                >
                  <span>PERFORMANCE BEAT</span>
                  <span>{beatIndex + 1} / 4</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      style={{
                        height: '10px',
                        flex: 1,
                        borderRadius: '2px',
                        background:
                          i < beatIndex
                            ? selectedConfig.accent
                            : i === beatIndex
                              ? '#f5d287'
                              : 'rgba(255,255,255,0.14)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div
                style={{
                  padding: '12px',
                  borderRadius: '4px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(0,0,0,0.32)',
                }}
              >
                <div
                  className="font-typewriter"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.74rem',
                    marginBottom: '8px',
                    color: 'rgba(244,236,220,0.8)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Flame size={14} color="#e6a64c" />
                    CROWD ELECTRICITY
                  </span>
                  <span>SCORE {score}</span>
                </div>
                <div className="trust-meter-track" style={{ background: 'rgba(255,255,255,0.12)', height: '10px' }}>
                  <div
                    className="trust-meter-fill"
                    style={{
                      width: `${crowdHype}%`,
                      background: `linear-gradient(90deg, ${selectedConfig.accent}, #f4cb68)`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div
              className="torn-paper"
              style={{
                padding: '20px 22px',
                textAlign: 'center',
                borderLeft: `6px solid ${selectedConfig.accent}`,
              }}
            >
              <div
                className="font-typewriter"
                style={{
                  fontSize: '0.76rem',
                  letterSpacing: '0.1em',
                  color: '#5a4e50',
                  marginBottom: '6px',
                }}
              >
                CHORD · {selectedConfig.beats[beatIndex].chord}
              </div>
              <div
                className="font-hand"
                style={{ fontSize: '1.85rem', fontWeight: 700, lineHeight: 1.2, color: '#1e191c' }}
              >
                {selectedConfig.beats[beatIndex].lyric}
              </div>
              <div style={{ marginTop: '8px', fontSize: '0.82rem', color: '#453b3d' }}>
                {selectedConfig.beats[beatIndex].cue}
              </div>
            </div>

            <div className="pulse-meter-box">
              <div
                className="font-typewriter"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.74rem',
                  marginBottom: '10px',
                  color: 'rgba(244,236,220,0.8)',
                }}
              >
                <span>RHYTHM &amp; EMOTION PULSE</span>
                <span>STRUM IN THE GOLD SWEET SPOT</span>
              </div>

              <div className="pulse-track">
                <div className="pulse-zone-outer" />
                <div className="pulse-zone-inner" />
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '50%',
                    width: '2px',
                    background: 'rgba(255, 245, 220, 0.7)',
                  }}
                />
                <div className="pulse-needle" style={{ left: `${markerPos}%` }} />
              </div>

              <div
                style={{
                  marginTop: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '52px',
                }}
              >
                {!beatFeedback ? (
                  <button
                    type="button"
                    onClick={() => resolveCurrentBeat(false)}
                    className="zine-btn zine-btn--primary pulse-glow"
                    style={{ padding: '12px 26px', fontSize: '0.96rem' }}
                  >
                    <Music2 size={18} />
                    <span>STRUM {selectedConfig.beats[beatIndex].chord} [SPACE]</span>
                  </button>
                ) : (
                  <div className="animate-float-in" style={{ textAlign: 'center' }}>
                    <div className="font-marker" style={{ fontSize: '1.4rem', color: '#e6a64c' }}>
                      {beatFeedback.rating} (+{beatFeedback.points})
                    </div>
                    <div className="font-hand" style={{ fontSize: '1.3rem', color: '#f7e6c4' }}>
                      {beatFeedback.reaction}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3: Finale Summary */}
        {selectedConfig && finished && (
          <div
            className="animate-float-in"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '18px',
              padding: '12px 0',
            }}
          >
            <div
              className="vinyl-disc vinyl-disc--fast"
              style={{ width: '92px', height: '92px' }}
            >
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '9999px',
                  background: selectedConfig.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Disc3 size={20} color="#181216" />
              </div>
            </div>

            <div>
              <div
                className="font-typewriter"
                style={{ fontSize: '0.78rem', letterSpacing: '0.1em', color: '#e6a64c' }}
              >
                {crowdVerdict}
              </div>
              <h3 className="font-marker" style={{ margin: '6px 0 8px', fontSize: '1.85rem' }}>
                Feedback Rings Across The Static Room
              </h3>
              <p
                className="font-hand"
                style={{
                  margin: '0 auto',
                  maxWidth: '540px',
                  fontSize: '1.4rem',
                  lineHeight: 1.25,
                  color: '#f3dec0',
                }}
              >
                Crowd Hype: {crowdHype}% · Performance Score: {score}/100. The PA mic is still live
                in front of your mouth, and Julian Cross is watching from the corner.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onComplete(selectedConfig.id, score)}
              className="zine-btn zine-btn--primary"
              style={{ padding: '12px 28px', fontSize: '0.96rem' }}
            >
              <Sparkles size={18} />
              <span>STEP TO THE OPEN MIC [SPACE]</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
