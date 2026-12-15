import { describe, expect, it } from 'vitest';
import { audioEngine } from '../src/audio/AudioEngine';
import { TRACK_ARRANGEMENTS, TRACK_CATALOG } from '../src/audio/tracks';
import { buildSceneForAct } from '../src/scenes/sceneRegistry';
import { ACT_SCRIPTS } from '../src/story/acts';
import { createInitialStoryState } from '../src/story/initialState';
import { CHARACTER_BIOS, MAJOR_CHOICE_SUMMARY_META } from '../src/story/lore/charactersBio';
import { JOURNAL_CATALOG } from '../src/story/lore/journalTemplates';
import { SKETCH_CATALOG } from '../src/story/lore/sketches';
import { VINYL_CATALOG } from '../src/story/lore/vinylCatalog';
import type { ActId, TrackId } from '../src/types';

const ALL_ACTS: ActId[] = [1, 2, 3, 4, 5];

const ALL_TRACK_IDS: TrackId[] = [
  'october_static',
  'velvet_feedback',
  'burn_the_feedback',
  'ghost_on_91_7',
  'moms_vinyl',
  'pier_rain_elegy',
  'needle_in_the_red',
  'people_always_leave',
];

describe('3D Scenes and Act Script Hotspot Parity', () => {
  it.each(ALL_ACTS)(
    'Act %i builds cleanly, matches ACT_SCRIPTS hotspots 1-to-1, and runs lifecycle methods',
    (act) => {
      const scene = buildSceneForAct(act);
      const script = ACT_SCRIPTS[act];
      const state = {
        ...createInitialStoryState(),
        currentAct: act,
      };

      expect(scene.act).toBe(act);

      const scriptHotspotKeys = Object.keys(script.hotspots);
      const sceneHotspotIds = scene.hotspots.map((anchor) => anchor.id);

      expect(scene.hotspots.length).toBe(scriptHotspotKeys.length);

      const sceneIdSet = new Set(sceneHotspotIds);
      const scriptKeySet = new Set(scriptHotspotKeys);

      expect(sceneIdSet.size).toBe(scriptHotspotKeys.length);
      expect(sceneIdSet).toEqual(scriptKeySet);

      for (const anchor of scene.hotspots) {
        expect(script.hotspots[anchor.id]).toBeDefined();
        expect(anchor.radius).toBeGreaterThan(0);
      }

      expect(() => scene.update(0.016, 1.0, state)).not.toThrow();
      expect(() => scene.applyVisualState(state)).not.toThrow();

      let camPose: ReturnType<typeof scene.momentOfCalmCamera> | undefined;
      expect(() => {
        camPose = scene.momentOfCalmCamera(0.5);
      }).not.toThrow();
      expect(camPose).toBeDefined();
      expect(Number.isFinite(camPose?.position.x)).toBe(true);
      expect(Number.isFinite(camPose?.position.y)).toBe(true);
      expect(Number.isFinite(camPose?.position.z)).toBe(true);
      expect(Number.isFinite(camPose?.lookAt.x)).toBe(true);
      expect(Number.isFinite(camPose?.lookAt.y)).toBe(true);
      expect(Number.isFinite(camPose?.lookAt.z)).toBe(true);

      expect(() => scene.dispose()).not.toThrow();
    },
  );
});

describe('Audio Tracks & Node-Safe AudioEngine', () => {
  it('contains all 8 TrackIds in both TRACK_CATALOG and TRACK_ARRANGEMENTS', () => {
    expect(Object.keys(TRACK_CATALOG)).toHaveLength(8);
    expect(Object.keys(TRACK_ARRANGEMENTS)).toHaveLength(8);

    for (const trackId of ALL_TRACK_IDS) {
      const metadata = TRACK_CATALOG[trackId];
      const arrangement = TRACK_ARRANGEMENTS[trackId];

      expect(metadata).toBeDefined();
      expect(metadata.id).toBe(trackId);
      expect(metadata.title.length).toBeGreaterThan(0);
      expect(metadata.bpm).toBeGreaterThan(0);

      expect(arrangement).toBeDefined();
      expect(arrangement.id).toBe(trackId);
      expect(arrangement.bpm).toBe(metadata.bpm);
      expect(arrangement.chords.length).toBeGreaterThan(0);
      expect(arrangement.leadMelody.length).toBeGreaterThan(0);
      expect(arrangement.bassLine.length).toBeGreaterThan(0);
    }
  });

  it('runs audioEngine methods as safe no-ops in Node without throwing', async () => {
    await expect(audioEngine.unlock()).resolves.toBeUndefined();
    expect(() => audioEngine.playTrack('october_static')).not.toThrow();
    expect(() => audioEngine.playAmbient('autumn_wind')).not.toThrow();
    expect(() => audioEngine.playSfx('ink_click')).not.toThrow();
    expect(() => audioEngine.setStaticMix(0.5)).not.toThrow();
    expect(() => audioEngine.stopMusic()).not.toThrow();
  });
});

describe('Lore Catalogs Integrity', () => {
  it('SKETCH_CATALOG has all 15 sketches with valid <svg markup', () => {
    expect(SKETCH_CATALOG).toHaveLength(15);

    const ids = new Set<string>();
    for (const sketch of SKETCH_CATALOG) {
      expect(sketch.id.length).toBeGreaterThan(0);
      expect(sketch.title.length).toBeGreaterThan(0);
      expect(sketch.svgMarkup).toContain('<svg');
      expect(sketch.svgMarkup).toContain('</svg>');
      ids.add(sketch.id);
    }
    expect(ids.size).toBe(15);
  });

  it('JOURNAL_CATALOG has all 14 entries', () => {
    const entries = Object.values(JOURNAL_CATALOG);
    expect(entries).toHaveLength(14);

    for (const entry of entries) {
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.body.length).toBeGreaterThan(0);
    }
  });

  it('VINYL_CATALOG has all 8 records matching TrackIds', () => {
    expect(VINYL_CATALOG).toHaveLength(8);
    const catalogTrackIds = new Set(VINYL_CATALOG.map((record) => record.trackId));
    expect(catalogTrackIds).toEqual(new Set(ALL_TRACK_IDS));
  });

  it('CHARACTER_BIOS has all 6 NPCs', () => {
    expect(CHARACTER_BIOS).toHaveLength(6);
    const npcIds = new Set(CHARACTER_BIOS.map((bio) => bio.id));
    expect(npcIds).toEqual(new Set(['jude', 'sloane', 'cole', 'mara', 'julian', 'elena']));
  });

  it('MAJOR_CHOICE_SUMMARY_META has all 4 major choices', () => {
    expect(MAJOR_CHOICE_SUMMARY_META).toHaveLength(4);
    const choiceIds = new Set(MAJOR_CHOICE_SUMMARY_META.map((item) => item.choiceId));
    expect(choiceIds).toEqual(
      new Set([
        'choice_act1_jude_debt',
        'choice_act2_open_mic',
        'choice_act3_jude_promise',
        'choice_act4_broadcast_deal',
      ]),
    );
  });
});
