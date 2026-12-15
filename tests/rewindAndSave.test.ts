import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT_SCRIPTS } from '../src/story/acts';
import { RewindManager } from '../src/story/RewindManager';
import { SaveManager } from '../src/story/SaveManager';
import { StoryEngine } from '../src/story/StoryEngine';
import { createChapterStartState, createInitialStoryState } from '../src/story/initialState';
import type { ActId, NpcCharacterId, StoryState } from '../src/types';

function createMockLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      const keys = Array.from(store.keys());
      return keys[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Act 1 Rewind Puzzle & StoryEngine.rewind()', () => {
  it('restores flag_act1_vinyl_shattered to falsy while preserving clue_pawn_ticket, incrementing rewindCount, and unlocking Jude Rewind Insight', () => {
    const engine = new StoryEngine(ACT_SCRIPTS, createInitialStoryState());
    const initialJudeTrust = engine.state.trust.jude;

    // Start Jude conversation (captures rewind snapshot)
    const entry = engine.startHotspot('act1_jude_talk');
    expect(entry?.id).toBe('jude_entry');
    expect(engine.rewindManager.canRewind(1)).toBe(true);

    // Before shattering vinyl, Rewind Insight option should NOT be unlocked
    expect(
      engine.getAvailableOptions(entry!).some((opt) => opt.id === 'jude_opt_rewind_catch'),
    ).toBe(false);

    // Push through argument until vinyl shatters
    expect(engine.chooseOption('jude_opt_push_mara')?.id).toBe('jude_arg_mara');
    expect(engine.advanceDialogue()?.id).toBe('jude_arg_escalate');
    expect(engine.advanceDialogue()?.id).toBe('jude_arg_peak');

    const shatterNode = engine.chooseOption('jude_peak_brace');
    expect(shatterNode?.id).toBe('jude_shatter_moment');
    expect(engine.state.flags.flag_act1_vinyl_shattered).toBe(true);
    expect(engine.state.flags.flag_act1_jude_stage).toBe('shattered');
    expect(engine.state.knownClues).toContain('clue_pawn_ticket');
    expect(engine.state.trust.jude).toBe(initialJudeTrust - 8);
    expect(engine.state.rewindCount).toBe(0);

    // Pause to rewind
    expect(engine.advanceDialogue()?.id).toBe('jude_after_shatter');
    expect(engine.chooseOption('jude_opt_pause_to_rewind')).toBeNull();

    // Perform rewind
    const rewindResult = engine.rewind();
    expect(rewindResult).not.toBeNull();
    expect(rewindResult!.restoredLabel).toBe('Jude (by the Comet)');
    expect(engine.activeNode).toBeNull();
    expect(engine.activeHotspotId).toBeNull();

    // Shattered state & trust delta are undone, clue persists, rewindCount increments
    expect(engine.state.flags.flag_act1_vinyl_shattered).toBeFalsy();
    expect(engine.state.flags.flag_act1_jude_stage).toBeUndefined();
    expect(engine.state.trust.jude).toBe(initialJudeTrust);
    expect(engine.state.knownClues).toContain('clue_pawn_ticket');
    expect(engine.state.rewindCount).toBe(1);

    // Talking to Jude again unlocks the isRewindInsight dialogue option
    const entryAfterRewind = engine.startHotspot('act1_jude_talk');
    expect(entryAfterRewind?.id).toBe('jude_entry');

    const options = engine.getAvailableOptions(entryAfterRewind!);
    const rewindInsightOption = options.find((opt) => opt.id === 'jude_opt_rewind_catch');
    expect(rewindInsightOption).toBeDefined();
    expect(rewindInsightOption?.isRewindInsight).toBe(true);

    // Selecting the Rewind Insight saves the vinyl & records the insight
    const caughtNode = engine.chooseOption('jude_opt_rewind_catch');
    expect(caughtNode?.id).toBe('jude_rewind_caught');
    expect(engine.state.flags.flag_act1_vinyl_saved).toBe(true);
    expect(engine.state.flags.flag_act1_vinyl_shattered).toBeFalsy();
    expect(engine.state.rewindInsights).toContain('insight_jude_pawned_amp');
  });
});

describe('RewindManager persistent vs transient inventory items', () => {
  it('preserves persistsAcrossRewind: true items and reverts transient items on rewindOne', () => {
    const rewindManager = new RewindManager();
    const state = createInitialStoryState();
    state.currentAct = 3;
    state.inventory.push({
      id: 'item_transient_before',
      label: 'Wet Brass Key',
      persistsAcrossRewind: false,
    });

    rewindManager.captureSnapshot(state, 'Pier Arrival');

    // Mutate state after snapshot:
    // 1. Add a persistent item
    state.inventory.push({
      id: 'item_persistent_after',
      label: 'KPINE Master Keycard',
      persistsAcrossRewind: true,
    });
    // 2. Add a transient item
    state.inventory.push({
      id: 'item_transient_after',
      label: 'Spare 30A Fuse',
      persistsAcrossRewind: false,
    });
    // 3. Consume the transient item that existed at snapshot time
    state.inventory = state.inventory.filter((item) => item.id !== 'item_transient_before');
    state.flags.after_snapshot_flag = true;

    const result = rewindManager.rewindOne(state);
    expect(result).not.toBeNull();
    expect(result!.restoredLabel).toBe('Pier Arrival');

    const nextIds = result!.nextState.inventory.map((item) => item.id);
    // Persistent items (both initial and gained post-snapshot) are kept
    expect(nextIds).toContain('item_moms_walkman');
    expect(nextIds).toContain('item_persistent_after');
    // Transient item present at snapshot time is restored
    expect(nextIds).toContain('item_transient_before');
    // Transient item gained after snapshot is discarded
    expect(nextIds).not.toContain('item_transient_after');

    expect(result!.nextState.flags.after_snapshot_flag).toBeUndefined();
    expect(result!.nextState.rewindCount).toBe(1);
  });

  it('only rewinds snapshots matching currentAct and returns null when none exist', () => {
    const rewindManager = new RewindManager();
    const state = createInitialStoryState();
    state.currentAct = 1;
    rewindManager.captureSnapshot(state, 'Act 1 Snap');

    state.currentAct = 2;
    expect(rewindManager.canRewind(2)).toBe(false);
    expect(rewindManager.rewindOne(state)).toBeNull();

    state.currentAct = 1;
    expect(rewindManager.canRewind(1)).toBe(true);
    expect(rewindManager.rewindOne(state)?.restoredLabel).toBe('Act 1 Snap');
    expect(rewindManager.canRewind(1)).toBe(false);
  });
});

describe('SaveManager persistence & JSON serialization', () => {
  const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'localStorage',
  );

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-18T21:00:00.000Z'));
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMockLocalStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('round-trips StoryState via SaveManager.exportJson and SaveManager.importJson', () => {
    const state = createChapterStartState(4);
    state.knownClues.push('clue_elena_mara_session');
    state.rewindInsights.push('insight_darkroom_open_mic');
    state.inventory.push({
      id: 'item_test_transient',
      label: 'Darkroom Loupe',
      persistsAcrossRewind: false,
    });
    state.activeEnding = 'play_the_b_side';

    const exported = SaveManager.exportJson(state);
    const imported = SaveManager.importJson(exported);

    expect(imported).not.toBeNull();
    expect(imported).toEqual(state);
    // Ensure imported state is a deep clone, not referencing original arrays/objects
    expect(imported).not.toBe(state);
    expect(imported!.flags).not.toBe(state.flags);
    expect(imported!.inventory).not.toBe(state.inventory);
  });

  it('returns null from SaveManager.importJson for malformed JSON or invalid StoryState', () => {
    expect(SaveManager.importJson('{not valid json')).toBeNull();
    expect(SaveManager.importJson(JSON.stringify({ currentAct: 99 }))).toBeNull();
    expect(
      SaveManager.importJson(
        JSON.stringify({
          version: 1,
          savedAt: '2026-10-18T21:00:00.000Z',
          storyState: { currentAct: 1 },
        }),
      ),
    ).toBeNull();
  });

  it('saves, loads, and clears autosave via localStorage', () => {
    const state = createChapterStartState(2);
    state.flags.custom_autosave_test = 'ok';

    expect(SaveManager.loadAutosave()).toBeNull();

    SaveManager.saveAutosave(state, 'Feedback Loop');
    const loaded = SaveManager.loadAutosave();

    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(1);
    expect(loaded!.savedAt).toBe('2026-10-18T21:00:00.000Z');
    expect(loaded!.storyState).toEqual(state);

    SaveManager.clearAutosave();
    expect(SaveManager.loadAutosave()).toBeNull();
  });

  it('saves to slots, loads from slots, and lists slots sorted newest-first', () => {
    const state1 = createChapterStartState(1);
    const meta1 = SaveManager.saveToSlot('slot_1', 'Driveway', state1, 'Side A: October Static');
    expect(meta1).toMatchObject({
      slotId: 'slot_1',
      label: 'Driveway',
      act: 1,
      actTitle: 'Side A: October Static',
      rewindCount: 0,
    });

    vi.advanceTimersByTime(5000);
    const state3 = createChapterStartState(3);
    state3.rewindCount = 4;
    const meta3 = SaveManager.saveToSlot('slot_3', 'Pier Rain', state3, 'The B-Side of Nowhere');
    expect(meta3.rewindCount).toBe(4);

    vi.advanceTimersByTime(5000);
    const state5 = createChapterStartState(5);
    SaveManager.saveToSlot('slot_5', 'Rooftop', state5, "People Always Leave (Unless They Don't)");

    // Add unrelated & corrupted localStorage keys to ensure listSlots ignores them safely
    globalThis.localStorage.setItem('unrelated_key', 'ignored');
    globalThis.localStorage.setItem('bson_save_v1_slot_broken', '{corrupted');

    const slots = SaveManager.listSlots();
    expect(slots.map((s) => s.slotId)).toEqual(['slot_5', 'slot_3', 'slot_1']);

    const loaded3 = SaveManager.loadFromSlot('slot_3');
    expect(loaded3).not.toBeNull();
    expect(loaded3!.storyState).toEqual(state3);

    expect(SaveManager.loadFromSlot('non_existent')).toBeNull();
    expect(SaveManager.loadFromSlot('broken')).toBeNull();
  });
});

describe('createChapterStartState(1..5)', () => {
  const NPC_IDS: NpcCharacterId[] = ['jude', 'sloane', 'cole', 'mara', 'julian', 'elena'];

  it.each<ActId>([1, 2, 3, 4, 5])(
    'produces a valid, SaveManager-serializable state for Act %i',
    (actId) => {
      const state: StoryState = createChapterStartState(actId);

      expect(state.currentAct).toBe(actId);
      expect(state.activeEnding).toBeNull();
      expect(state.currentObjective.length).toBeGreaterThan(0);
      expect(state.inventory.some((item) => item.id === 'item_moms_walkman')).toBe(true);

      for (const npc of NPC_IDS) {
        expect(typeof state.trust[npc]).toBe('number');
        expect(state.trust[npc]).toBeGreaterThanOrEqual(0);
        expect(state.trust[npc]).toBeLessThanOrEqual(100);
      }

      // Verify state passes full SaveManager schema validation via export/import round-trip
      const roundTripped = SaveManager.importJson(SaveManager.exportJson(state));
      expect(roundTripped).toEqual(state);

      if (actId >= 2) {
        expect(state.flags.act1_completed).toBe(true);
        expect(state.majorChoices.choice_act1_jude_debt).toBeDefined();
      }
      if (actId >= 3) {
        expect(state.flags.act2_completed).toBe(true);
        expect(state.majorChoices.choice_act2_open_mic).toBeDefined();
        expect(state.inventory.some((item) => item.id === 'item_kpine_keycard')).toBe(true);
      }
      if (actId >= 4) {
        expect(state.flags.act3_completed).toBe(true);
        expect(state.majorChoices.choice_act3_jude_promise).toBeDefined();
      }
      if (actId === 5) {
        expect(state.flags.act4_completed).toBe(true);
        expect(state.majorChoices.choice_act4_broadcast_deal).toBeDefined();
      }
    },
  );

  it('prevents Act 3 soft-lock when rewinding after completing the 4-track tape splice', () => {
    const engine = new StoryEngine(ACT_SCRIPTS, createChapterStartState(3));
    const entry = engine.startHotspot('act3_four_track');
    expect(entry?.id).toBe('act3_four_track_start');

    const launchOpt = engine
      .getAvailableOptions(entry!)
      .find((o) => o.id === 'four_track_launch_splice');
    expect(launchOpt).toBeDefined();
    engine.chooseOption('four_track_launch_splice');
    engine.completeMinigame('tape_splice', { success: true });

    // Rewind back to pre-splice snapshot; clue_spliced_b_side persists while flag clears
    const rewound = engine.rewind();
    expect(rewound).not.toBeNull();
    expect(engine.state.knownClues).toContain('clue_spliced_b_side');
    expect(engine.state.flags.flag_act3_tape_decoded).toBeFalsy();

    // Player must still be able to re-run the tape splice and never get soft-locked
    const reEntry = engine.startHotspot('act3_four_track');
    const availableIds = engine.getAvailableOptions(reEntry!).map((o) => o.id);
    expect(availableIds).toContain('four_track_launch_splice');
  });
});
