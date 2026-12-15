import { describe, expect, it } from 'vitest';
import { ACT_SCRIPTS } from '../src/story/acts';
import { StoryEngine } from '../src/story/StoryEngine';
import { createChapterStartState, createInitialStoryState } from '../src/story/initialState';
import type { ActId, ActScript, DialogueNode, EndingId, StoryState } from '../src/types';

const ALL_ACT_IDS: ActId[] = [1, 2, 3, 4, 5];
const ALL_ENDING_IDS: EndingId[] = [
  'play_the_b_side',
  'rewind_to_october',
  'burn_the_highway',
  'static_forever',
];

function advanceUntilOptionsOrEnd(engine: StoryEngine, maxSteps = 20): DialogueNode | null {
  let steps = 0;
  while (engine.activeNode && engine.getAvailableOptions(engine.activeNode).length === 0) {
    const next = engine.advanceDialogue();
    steps += 1;
    if (steps > maxSteps) {
      throw new Error(`Exceeded ${maxSteps} linear advanceDialogue steps at node ${engine.activeNode?.id}`);
    }
    if (!next) {
      return null;
    }
  }
  return engine.activeNode;
}

describe('ACT_SCRIPTS story graph integrity', () => {
  it('contains all 5 acts keyed by ActId 1..5', () => {
    expect(Object.keys(ACT_SCRIPTS).map(Number).sort((a, b) => a - b)).toEqual(ALL_ACT_IDS);
    for (const actId of ALL_ACT_IDS) {
      expect(ACT_SCRIPTS[actId].act).toBe(actId);
    }
  });

  describe.each(ALL_ACT_IDS)('Act %i dialogue & hotspot graph', (actId) => {
    const actScript: ActScript = ACT_SCRIPTS[actId];

    it('every hotspot.dialogueStartNodeId exists in actScript.dialogues', () => {
      const hotspots = Object.values(actScript.hotspots);
      expect(hotspots.length).toBeGreaterThan(0);

      for (const hotspot of hotspots) {
        expect(
          actScript.dialogues[hotspot.dialogueStartNodeId],
          `Act ${actId} hotspot "${hotspot.id}" points to missing dialogueStartNodeId "${hotspot.dialogueStartNodeId}"`,
        ).toBeDefined();
      }
    });

    it('every non-null node.nextNodeId exists in actScript.dialogues', () => {
      for (const node of Object.values(actScript.dialogues)) {
        if (node.nextNodeId !== undefined && node.nextNodeId !== null) {
          expect(
            actScript.dialogues[node.nextNodeId],
            `Act ${actId} node "${node.id}" has missing nextNodeId "${node.nextNodeId}"`,
          ).toBeDefined();
        }
      }
    });

    it('every non-null option.nextNodeId exists in actScript.dialogues', () => {
      for (const node of Object.values(actScript.dialogues)) {
        for (const option of node.options ?? []) {
          if (option.nextNodeId !== null) {
            expect(
              actScript.dialogues[option.nextNodeId],
              `Act ${actId} node "${node.id}" option "${option.id}" has missing nextNodeId "${option.nextNodeId}"`,
            ).toBeDefined();
          }
        }
      }
    });

    it('contains no unreachable dialogue nodes from hotspot entry points', () => {
      const reachable = new Set<string>();
      const queue: string[] = Object.values(actScript.hotspots).map(
        (hotspot) => hotspot.dialogueStartNodeId,
      );

      while (queue.length > 0) {
        const nodeId = queue.shift()!;
        if (reachable.has(nodeId)) {
          continue;
        }
        const node = actScript.dialogues[nodeId];
        if (!node) {
          continue;
        }
        reachable.add(nodeId);

        if (node.nextNodeId) {
          queue.push(node.nextNodeId);
        }
        for (const option of node.options ?? []) {
          if (option.nextNodeId) {
            queue.push(option.nextNodeId);
          }
        }
      }

      const unreachable = Object.keys(actScript.dialogues).filter((id) => !reachable.has(id));
      expect(
        unreachable,
        `Act ${actId} has unreachable dialogue nodes: ${unreachable.join(', ')}`,
      ).toEqual([]);
    });

    it('contains no self-looping or cyclic linear nextNodeId chains', () => {
      // Check both unconditional nextNodeId edges and non-option linear chains
      const state = new Map<string, 'visiting' | 'visited'>();

      const hasLinearCycle = (nodeId: string): boolean => {
        const currentState = state.get(nodeId);
        if (currentState === 'visiting') {
          return true;
        }
        if (currentState === 'visited') {
          return false;
        }

        state.set(nodeId, 'visiting');
        const node = actScript.dialogues[nodeId];
        if (node?.nextNodeId) {
          expect(
            node.nextNodeId,
            `Act ${actId} node "${node.id}" nextNodeId points to itself`,
          ).not.toBe(node.id);
          if (hasLinearCycle(node.nextNodeId)) {
            return true;
          }
        }
        state.set(nodeId, 'visited');
        return false;
      };

      for (const nodeId of Object.keys(actScript.dialogues)) {
        expect(
          hasLinearCycle(nodeId),
          `Act ${actId} has a linear nextNodeId cycle involving "${nodeId}"`,
        ).toBe(false);
      }

      // Also verify no non-option node chain cycles
      for (const startNode of Object.values(actScript.dialogues)) {
        if (startNode.options && startNode.options.length > 0) {
          continue;
        }
        const seen = new Set<string>();
        let cursor: DialogueNode | undefined = startNode;
        while (cursor && (!cursor.options || cursor.options.length === 0)) {
          expect(
            seen.has(cursor.id),
            `Act ${actId} has an infinite non-option cycle at "${cursor.id}"`,
          ).toBe(false);
          seen.add(cursor.id);
          cursor = cursor.nextNodeId ? actScript.dialogues[cursor.nextNodeId] : undefined;
        }
      }
    });

    it('has at least one isMomentOfCalm hotspot matching actScript.momentOfCalm.id', () => {
      const calmHotspots = Object.values(actScript.hotspots).filter(
        (hotspot) => hotspot.isMomentOfCalm === true,
      );
      expect(calmHotspots.length).toBeGreaterThanOrEqual(1);
      expect(
        calmHotspots.some((hotspot) => hotspot.momentOfCalmId === actScript.momentOfCalm.id),
      ).toBe(true);
    });
  });

  describe.each<ActId>([1, 2, 3, 4])('Act %i exit hotspot', (actId) => {
    it(`has an isExitToNextAct hotspot whose condition can be satisfied and advances to Act ${actId + 1}`, () => {
      const actScript = ACT_SCRIPTS[actId];
      const exitHotspots = Object.values(actScript.hotspots).filter(
        (hotspot) => hotspot.isExitToNextAct === true,
      );
      expect(exitHotspots.length).toBeGreaterThanOrEqual(1);

      const exitHotspot = exitHotspots[0];
      const nextAct = (actId + 1) as ActId;

      // Construct a state that satisfies the exit condition (e.g. chapter start of nextAct with currentAct set to actId)
      const satisfiedState: StoryState = {
        ...createChapterStartState(nextAct),
        currentAct: actId,
      };
      if (exitHotspot.condition?.flag) {
        satisfiedState.flags[exitHotspot.condition.flag] = true;
      }

      const advancedActs: ActId[] = [];
      const engine = new StoryEngine(ACT_SCRIPTS, satisfiedState);
      engine.setCallbacks({
        onActAdvance: (act) => {
          advancedActs.push(act);
        },
      });

      const availableIds = engine.getAvailableHotspots().map((h) => h.id);
      expect(availableIds).toContain(exitHotspot.id);

      const startNode = engine.startHotspot(exitHotspot.id);
      expect(startNode).not.toBeNull();

      // Advance linearly or pick the option that advances to act + 1
      const atNode = advanceUntilOptionsOrEnd(engine);
      if (atNode) {
        const options = engine.getAvailableOptions(atNode);
        const advanceOption = options.find((opt) => opt.effects?.advanceToAct === nextAct);
        expect(advanceOption).toBeDefined();
        engine.chooseOption(advanceOption!.id);
      }

      expect(engine.state.currentAct).toBe(nextAct);
      expect(advancedActs).toContain(nextAct);
    });
  });

  describe('Act 5 endings & act5_jude_rooftop reachability', () => {
    const act5 = ACT_SCRIPTS[5];

    it('defines endingNodes for all 4 EndingIds and they are reachable from act5_jude_rooftop', () => {
      expect(act5.endingNodes).toBeDefined();
      for (const endingId of ALL_ENDING_IDS) {
        const nodeId = act5.endingNodes?.[endingId];
        expect(nodeId, `Missing endingNodes entry for "${endingId}"`).toBeDefined();
        expect(act5.dialogues[nodeId!]).toBeDefined();
      }

      // BFS from act5_jude_rooftop start node
      const judeHotspot = act5.hotspots.act5_jude_rooftop;
      expect(judeHotspot).toBeDefined();

      const reachableFromJude = new Set<string>();
      const queue: string[] = [judeHotspot.dialogueStartNodeId];
      while (queue.length > 0) {
        const currentId = queue.shift()!;
        if (reachableFromJude.has(currentId)) {
          continue;
        }
        reachableFromJude.add(currentId);
        const node = act5.dialogues[currentId];
        if (node.nextNodeId) {
          queue.push(node.nextNodeId);
        }
        for (const opt of node.options ?? []) {
          if (opt.nextNodeId) {
            queue.push(opt.nextNodeId);
          }
        }
      }

      for (const endingId of ALL_ENDING_IDS) {
        const endingStartNodeId = act5.endingNodes![endingId]!;
        expect(
          reachableFromJude.has(endingStartNodeId),
          `Ending "${endingId}" (${endingStartNodeId}) is not reachable from act5_jude_rooftop`,
        ).toBe(true);
      }
    });

    it.each<[EndingId, string]>([
      ['play_the_b_side', 'act5_choice_play_b_side'],
      ['rewind_to_october', 'act5_choice_rewind_october'],
      ['burn_the_highway', 'act5_choice_burn_highway'],
      ['static_forever', 'act5_choice_static_forever'],
    ])(
      'can reach and trigger ending "%s" via StoryEngine on act5_jude_rooftop',
      (endingId, optionId) => {
        const startState = createChapterStartState(5);
        const triggeredEndings: EndingId[] = [];
        const engine = new StoryEngine(ACT_SCRIPTS, startState);
        engine.setCallbacks({
          onEnding: (id) => {
            triggeredEndings.push(id);
          },
        });

        // Cross rooftop threshold
        expect(engine.startHotspot('act5_rooftop_threshold')).not.toBeNull();
        expect(engine.chooseOption('act5_thresh_enter_early')).not.toBeNull();
        advanceUntilOptionsOrEnd(engine);
        expect(engine.state.flags.flag_act5_on_rooftop).toBe(true);

        // Talk to Jude on the rooftop
        expect(engine.startHotspot('act5_jude_rooftop')).not.toBeNull();
        const choiceNode = advanceUntilOptionsOrEnd(engine);
        expect(choiceNode?.id).toBe('act5_jude_hand');

        const availableOptions = engine.getAvailableOptions(choiceNode!);
        expect(availableOptions.map((o) => o.id)).toContain(optionId);

        const endingStart = engine.chooseOption(optionId);
        expect(endingStart?.id).toBe(act5.endingNodes![endingId]);

        advanceUntilOptionsOrEnd(engine);

        expect(engine.state.activeEnding).toBe(endingId);
        expect(triggeredEndings).toEqual([endingId]);
      },
    );
  });
});

describe('Full Act 1 -> Act 5 StoryEngine walkthrough', () => {
  it('completes a full walkthrough exercising Major Choices 1-4 and Rewind Insights', () => {
    const engine = new StoryEngine(ACT_SCRIPTS, createInitialStoryState());
    const actAdvances: ActId[] = [];
    const triggeredMinigames: Array<'live_gig' | 'tape_splice'> = [];
    const triggeredEndings: EndingId[] = [];

    engine.setCallbacks({
      onActAdvance: (act) => actAdvances.push(act),
      onTriggerMinigame: (mg) => triggeredMinigames.push(mg),
      onEnding: (ending) => triggeredEndings.push(ending),
    });

    // === ACT 1 ===
    expect(engine.state.currentAct).toBe(1);

    // Check Walkman & Mailbox & Moment of Calm
    expect(engine.startHotspot('act1_walkman')).not.toBeNull();
    engine.chooseOption('walkman_opt_note');
    advanceUntilOptionsOrEnd(engine);

    expect(engine.startHotspot('act1_mailbox')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.knownClues).toContain('clue_eviction_notice');

    expect(engine.startHotspot('act1_comet_calm')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    engine.completeMomentOfCalm('calm_act1_comet');
    expect(engine.state.completedMomentsOfCalm).toContain('calm_act1_comet');

    // Core Act 1 Rewind Puzzle with Jude
    expect(engine.startHotspot('act1_jude_talk')).not.toBeNull();
    engine.chooseOption('jude_opt_push_mara');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('jude_arg_peak');

    engine.chooseOption('jude_peak_brace');
    expect(engine.state.flags.flag_act1_vinyl_shattered).toBe(true);
    expect(engine.state.knownClues).toContain('clue_pawn_ticket');
    advanceUntilOptionsOrEnd(engine);
    engine.chooseOption('jude_opt_pause_to_rewind');
    expect(engine.activeNode).toBeNull();

    // Rewind before the vinyl shattered
    const act1Rewind = engine.rewind();
    expect(act1Rewind).not.toBeNull();
    expect(engine.state.flags.flag_act1_vinyl_shattered).toBeFalsy();
    expect(engine.state.knownClues).toContain('clue_pawn_ticket');
    expect(engine.state.rewindCount).toBe(1);

    // Use Rewind Insight option with Jude
    expect(engine.startHotspot('act1_jude_talk')).not.toBeNull();
    const judeOptionsAfterRewind = engine.getAvailableOptions(engine.activeNode!);
    const act1Insight = judeOptionsAfterRewind.find((o) => o.id === 'jude_opt_rewind_catch');
    expect(act1Insight?.isRewindInsight).toBe(true);

    engine.chooseOption('jude_opt_rewind_catch');
    expect(engine.state.flags.flag_act1_vinyl_saved).toBe(true);
    expect(engine.state.rewindInsights).toContain('insight_jude_pawned_amp');

    engine.chooseOption('jude_rewind_gentle');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('jude_major_choice');

    // Major Choice 1
    engine.chooseOption('cover_for_jude');
    expect(engine.state.majorChoices.choice_act1_jude_debt?.optionId).toBe('cover_for_jude');
    expect(engine.state.flags.flag_act1_ready_to_drive).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Exit Act 1 -> Act 2
    expect(engine.startHotspot('act1_comet_drive')).not.toBeNull();
    engine.chooseOption('comet_drive_go');
    expect(engine.state.currentAct).toBe(2);

    // === ACT 2 ===
    // Rewind Puzzle A: Stage rig sabotage -> rewind -> disarm fuse box via Rewind Insight
    expect(engine.startHotspot('act2_stage_rig')).not.toBeNull();
    engine.chooseOption('rig_opt_unpowered');
    engine.chooseOption('rig_opt_sabotage_trigger');
    expect(engine.state.flags.flag_act2_amp_blown).toBe(true);
    expect(engine.state.knownClues).toContain('clue_pier4_tape');
    advanceUntilOptionsOrEnd(engine);

    expect(engine.rewind()).not.toBeNull();
    expect(engine.state.flags.flag_act2_amp_blown).toBeFalsy();
    expect(engine.state.knownClues).toContain('clue_pier4_tape');
    expect(engine.state.rewindCount).toBe(2);

    expect(engine.startHotspot('act2_fuse_box')).not.toBeNull();
    engine.chooseOption('fuse_opt_open_panel');
    const fuseDisarmOption = engine
      .getAvailableOptions(engine.activeNode!)
      .find((o) => o.id === 'fuse_opt_rewind_disarm');
    expect(fuseDisarmOption?.isRewindInsight).toBe(true);
    engine.chooseOption('fuse_opt_rewind_disarm');
    expect(engine.state.flags.flag_act2_fuse_disarmed).toBe(true);
    expect(engine.state.rewindInsights).toContain('insight_saved_amp');
    advanceUntilOptionsOrEnd(engine);

    // Rewind Puzzle B: Sloane KPINE booth -> learn law pressure -> rewind -> Rewind Insight
    expect(engine.startHotspot('act2_sloane_talk')).not.toBeNull();
    engine.chooseOption('sloane_opt_approach_desk');
    engine.chooseOption('sloane_opt_first_talk');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.knownClues).toContain('clue_sloane_law_pressure');

    expect(engine.rewind()).not.toBeNull();
    expect(engine.state.rewindCount).toBe(3);

    expect(engine.startHotspot('act2_sloane_talk')).not.toBeNull();
    engine.chooseOption('sloane_opt_approach_desk');
    const sloaneInsight = engine
      .getAvailableOptions(engine.activeNode!)
      .find((o) => o.id === 'sloane_opt_rewind_empathy');
    expect(sloaneInsight?.isRewindInsight).toBe(true);
    engine.chooseOption('sloane_opt_rewind_empathy');
    expect(engine.state.rewindInsights).toContain('insight_sloane_armor');
    expect(engine.state.inventory.some((item) => item.id === 'item_kpine_keycard')).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Play Live Gig & Major Choice 2
    expect(engine.startHotspot('act2_stage_rig')).not.toBeNull();
    engine.chooseOption('rig_opt_play_safe');
    advanceUntilOptionsOrEnd(engine);
    expect(triggeredMinigames).toContain('live_gig');
    expect(engine.activeNode?.id).toBe('act2_post_gig_mic');

    engine.completeMinigame('live_gig', {
      songId: 'velvet_feedback',
      score: 96,
      success: true,
    });
    expect(engine.state.selectedGigSong).toBe('velvet_feedback');

    engine.chooseOption('expose_julian_live');
    expect(engine.state.majorChoices.choice_act2_open_mic?.optionId).toBe('expose_julian_live');
    expect(engine.state.flags.flag_act2_choice_made).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Exit Act 2 -> Act 3
    expect(engine.startHotspot('act2_exit_pier')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.currentAct).toBe(3);

    // === ACT 3 ===
    expect(engine.startHotspot('act3_mara_van_door')).not.toBeNull();
    engine.chooseOption('van_open_glovebox');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.flags.flag_act3_van_searched).toBe(true);

    // 4-Track tape splice minigame
    expect(engine.startHotspot('act3_four_track')).not.toBeNull();
    engine.chooseOption('four_track_launch_splice');
    expect(triggeredMinigames).toContain('tape_splice');

    engine.completeMinigame('tape_splice', { score: 100, success: true });
    expect(engine.state.flags.flag_act3_tape_decoded).toBe(true);
    expect(engine.state.knownClues).toContain('clue_vault_code');
    expect(engine.state.rewindInsights).toContain('insight_b_side_splice');

    engine.chooseOption('four_track_after_splice_play');
    advanceUntilOptionsOrEnd(engine);

    // Confront Jude on the pier -> slip -> rewind -> Rewind Insight catch
    expect(engine.startHotspot('act3_jude_rain')).not.toBeNull();
    engine.chooseOption('jude_after_tape');
    engine.chooseOption('jude_confront_first_time');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('act3_jude_slip');
    expect(engine.state.flags.flag_act3_jude_slipped).toBe(true);
    expect(engine.state.knownClues).toContain('clue_jude_guilt');

    expect(engine.rewind()).not.toBeNull();
    expect(engine.state.flags.flag_act3_jude_slipped).toBeFalsy();
    expect(engine.state.knownClues).toContain('clue_jude_guilt');
    expect(engine.state.rewindCount).toBe(4);

    expect(engine.startHotspot('act3_jude_rain')).not.toBeNull();
    engine.chooseOption('jude_after_tape');
    const pierInsight = engine
      .getAvailableOptions(engine.activeNode!)
      .find((o) => o.id === 'jude_rewind_sleeve_catch');
    expect(pierInsight?.isRewindInsight).toBe(true);
    engine.chooseOption('jude_rewind_sleeve_catch');
    expect(engine.state.rewindInsights).toContain('insight_pier_confession');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('act3_jude_major_choice');

    // Major Choice 3
    engine.chooseOption('run_away_together');
    expect(engine.state.majorChoices.choice_act3_jude_promise?.optionId).toBe(
      'run_away_together',
    );
    expect(engine.state.flags.flag_act3_ready_for_kpine).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Exit Act 3 -> Act 4
    expect(engine.startHotspot('act3_exit_kpine')).not.toBeNull();
    engine.chooseOption('exit_to_kpine_confirm');
    expect(engine.state.currentAct).toBe(4);

    // === ACT 4 ===
    expect(engine.startHotspot('act4_darkroom_photos')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.flags.flag_act4_has_elena_mara_clue).toBe(true);

    expect(engine.startHotspot('act4_julian_contracts')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.knownClues).toContain('clue_buyout_blackmail');

    expect(engine.startHotspot('act4_vault_keypad')).not.toBeNull();
    engine.chooseOption('vault_opt_mara_code');
    expect(engine.state.flags.flag_act4_vault_open).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    expect(engine.startHotspot('act4_mom_reel')).not.toBeNull();
    engine.chooseOption('mom_reel_opt_take');
    expect(engine.state.flags.flag_act4_has_master).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Confront Julian with Rewind Insight & Major Choice 4
    expect(engine.startHotspot('act4_julian_confront')).not.toBeNull();
    engine.chooseOption('julian_opt_confront_master');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('julian_standoff_threat');

    const standoffInsight = engine
      .getAvailableOptions(engine.activeNode!)
      .find((o) => o.id === 'standoff_opt_expose_mic');
    expect(standoffInsight?.isRewindInsight).toBe(true);
    engine.chooseOption('standoff_opt_expose_mic');
    expect(engine.state.rewindInsights).toContain('insight_darkroom_open_mic');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.activeNode?.id).toBe('julian_major_choice');

    engine.chooseOption('choice_opt_broadcast_side_b');
    expect(engine.state.majorChoices.choice_act4_broadcast_deal?.optionId).toBe(
      'broadcast_side_b',
    );
    expect(engine.state.flags.flag_act4_ready_for_finale).toBe(true);
    advanceUntilOptionsOrEnd(engine);

    // Exit Act 4 -> Act 5
    expect(engine.startHotspot('act4_exit_memory')).not.toBeNull();
    engine.chooseOption('exit_opt_climb');
    expect(engine.state.currentAct).toBe(5);

    // === ACT 5 ===
    expect(engine.startHotspot('act5_monolith_1')).not.toBeNull();
    engine.chooseOption('act5_m1_opt_cover');
    advanceUntilOptionsOrEnd(engine);

    expect(engine.startHotspot('act5_elena_turntable')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    engine.chooseOption('act5_elena_opt_song');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.flags.flag_act5_elena_visited).toBe(true);

    expect(engine.startHotspot('act5_rooftop_threshold')).not.toBeNull();
    engine.chooseOption('act5_thresh_enter_visited');
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.flags.flag_act5_on_rooftop).toBe(true);

    expect(engine.startHotspot('act5_mara_echo')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    expect(engine.state.knownClues).toContain('clue_mara_final_truth');

    expect(engine.startHotspot('act5_jude_rooftop')).not.toBeNull();
    advanceUntilOptionsOrEnd(engine);
    engine.chooseOption('act5_choice_play_b_side');
    advanceUntilOptionsOrEnd(engine);

    expect(actAdvances).toEqual([2, 3, 4, 5]);
    expect(Object.keys(engine.state.majorChoices)).toEqual([
      'choice_act1_jude_debt',
      'choice_act2_open_mic',
      'choice_act3_jude_promise',
      'choice_act4_broadcast_deal',
    ]);
    expect(engine.state.rewindInsights).toEqual(
      expect.arrayContaining([
        'insight_jude_pawned_amp',
        'insight_saved_amp',
        'insight_sloane_armor',
        'insight_b_side_splice',
        'insight_pier_confession',
        'insight_darkroom_open_mic',
      ]),
    );
    expect(engine.state.activeEnding).toBe('play_the_b_side');
    expect(triggeredEndings).toEqual(['play_the_b_side']);
  });
});
