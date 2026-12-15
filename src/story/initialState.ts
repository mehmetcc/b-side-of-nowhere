import type {
  ActId,
  InventoryItem,
  MajorChoiceId,
  MajorChoiceRecord,
  NpcCharacterId,
  StoryState,
} from '../types';

const DEFAULT_TRUST: Record<NpcCharacterId, number> = {
  jude: 55,
  sloane: 50,
  cole: 60,
  mara: 50,
  julian: 20,
  elena: 80,
};

function cloneMajorChoices(
  choices: Partial<Record<MajorChoiceId, MajorChoiceRecord>>,
): Partial<Record<MajorChoiceId, MajorChoiceRecord>> {
  const cloned: Partial<Record<MajorChoiceId, MajorChoiceRecord>> = {};
  for (const key of Object.keys(choices) as MajorChoiceId[]) {
    const record = choices[key];
    if (record) {
      cloned[key] = { ...record };
    }
  }
  return cloned;
}

function cloneInventory(items: InventoryItem[]): InventoryItem[] {
  return items.map((item) => ({ ...item }));
}

export function cloneStoryState(state: StoryState): StoryState {
  return {
    currentAct: state.currentAct,
    flags: { ...state.flags },
    knownClues: [...state.knownClues],
    rewindInsights: [...state.rewindInsights],
    inventory: cloneInventory(state.inventory),
    trust: { ...state.trust },
    majorChoices: cloneMajorChoices(state.majorChoices),
    unlockedSketches: [...state.unlockedSketches],
    unlockedJournalIds: [...state.unlockedJournalIds],
    collectedVinyls: [...state.collectedVinyls],
    currentObjective: state.currentObjective,
    rewindCount: state.rewindCount,
    activeEnding: state.activeEnding,
    completedMomentsOfCalm: [...state.completedMomentsOfCalm],
    selectedGigSong: state.selectedGigSong,
  };
}

export function createInitialStoryState(): StoryState {
  return {
    currentAct: 1,
    flags: {},
    knownClues: [],
    rewindInsights: [],
    inventory: [
      {
        id: 'item_moms_walkman',
        label: "Mom's 1984 Walkman",
        persistsAcrossRewind: true,
      },
    ],
    trust: { ...DEFAULT_TRUST },
    majorChoices: {},
    unlockedSketches: ['sketch_people_always_leave'],
    unlockedJournalIds: ['journal_act1_arrival'],
    collectedVinyls: ['october_static'],
    currentObjective:
      'Look around your room, then step onto the driveway and talk to Jude by the Comet.',
    rewindCount: 0,
    activeEnding: null,
    completedMomentsOfCalm: [],
    selectedGigSong: null,
  };
}

export function createChapterStartState(act: ActId): StoryState {
  const base = createInitialStoryState();
  if (act === 1) {
    return base;
  }

  base.currentAct = act;
  base.flags.act1_completed = true;
  base.flags.flag_act1_ready_to_drive = true;
  base.knownClues.push('clue_pawn_ticket', 'clue_eviction_notice');
  base.majorChoices.choice_act1_jude_debt = {
    optionId: 'cover_for_jude',
    title: 'Covered for Jude',
    summary: 'Peyton protected Jude’s pride and promised to tell Cole the amp simply blew a tube.',
  };
  base.trust.jude = 65;
  base.trust.cole = 62;
  base.unlockedSketches.push('sketch_1963_comet', 'sketch_jude_amp');
  base.unlockedJournalIds.push('journal_act1_pawn_secret', 'journal_act1_choice_cover', 'journal_act2_static_room');
  base.collectedVinyls.push('moms_vinyl', 'velvet_feedback');
  base.completedMomentsOfCalm.push('calm_act1_comet');
  base.currentObjective = 'Check the stage rig, talk to Cole and Sloane, and play tonight’s set.';

  if (act === 2) {
    return base;
  }

  base.flags.act2_completed = true;
  base.flags.flag_act2_fuse_disarmed = true;
  base.flags.flag_act2_gig_done = true;
  base.flags.minigame_live_gig_completed = true;
  base.flags.flag_act2_choice_made = true;
  base.knownClues.push('clue_pier4_tape', 'clue_sloane_frequency');
  base.rewindInsights.push('insight_saved_amp');
  base.inventory.push({
    id: 'item_kpine_keycard',
    label: 'KPINE 91.7 FM Keycard',
    persistsAcrossRewind: true,
  });
  base.majorChoices.choice_act2_open_mic = {
    optionId: 'expose_julian_live',
    title: 'Called Out Julian Over the PA',
    summary: 'Peyton put Julian Cross on blast in front of the whole crowd at The Static Room.',
  };
  base.selectedGigSong = 'burn_the_feedback';
  base.trust.sloane = 65;
  base.trust.mara = 58;
  base.trust.julian = 10;
  base.rewindCount = 1;
  base.unlockedSketches.push('sketch_static_room_neon', 'sketch_girls_with_guitars', 'sketch_sloane_headphones');
  base.unlockedJournalIds.push('journal_act2_gig_aftermath', 'journal_act3_pier_rain');
  base.collectedVinyls.push('burn_the_feedback', 'ghost_on_91_7');
  base.completedMomentsOfCalm.push('calm_act2_backstage');
  base.currentObjective = 'Search Mara’s teal van at Pinehaven Pier and decode the 4-track tape.';

  if (act === 3) {
    return base;
  }

  base.flags.act3_completed = true;
  base.flags.flag_act3_tape_decoded = true;
  base.flags.tape_spliced = true;
  base.flags.flag_act3_ready_for_kpine = true;
  base.knownClues.push('clue_van_chord_chart', 'clue_vault_code', 'clue_jude_guilt');
  base.rewindInsights.push('insight_b_side_splice');
  base.majorChoices.choice_act3_jude_promise = {
    optionId: 'run_away_together',
    title: 'Promised to Run South With Jude',
    summary: 'Peyton promised Jude that after tonight they would take the Comet down the coast together.',
  };
  base.trust.jude = 78;
  base.trust.elena = 85;
  base.rewindCount = 2;
  base.unlockedSketches.push('sketch_pier_rain', 'sketch_maras_van', 'sketch_lighthouse_beam');
  base.unlockedJournalIds.push('journal_act3_maras_voice', 'journal_act3_jude_edge', 'journal_act4_red_darkroom');
  base.collectedVinyls.push('pier_rain_elegy');
  base.completedMomentsOfCalm.push('calm_act3_lighthouse');
  base.currentObjective = 'Unlock the KPINE 91.7 FM darkroom vault and recover Elena and Mara’s master reel.';

  if (act === 4) {
    return base;
  }

  base.flags.act4_completed = true;
  base.flags.flag_act4_vault_open = true;
  base.flags.flag_act4_has_master = true;
  base.flags.flag_act4_on_air_live = true;
  base.flags.flag_act4_ready_for_finale = true;
  base.knownClues.push('clue_elena_mara_session', 'clue_buyout_blackmail');
  base.majorChoices.choice_act4_broadcast_deal = {
    optionId: 'broadcast_side_b',
    title: 'Put the B-Side On Air',
    summary: 'Peyton pushed the needle into the red so all of Pinehaven could hear Elena and Mara.',
  };
  base.trust.sloane = 75;
  base.trust.mara = 68;
  base.trust.julian = 5;
  base.rewindCount = 3;
  base.unlockedSketches.push('sketch_red_darkroom', 'sketch_cassette_ribbons');
  base.unlockedJournalIds.push('journal_act4_elenas_song', 'journal_act4_choice_deal', 'journal_act5_memory_walk');
  base.collectedVinyls.push('needle_in_the_red');
  base.completedMomentsOfCalm.push('calm_act4_booth');
  base.currentObjective = 'Walk the Memory Corridor and climb to the storm-torn rooftop.';

  return base;
}
