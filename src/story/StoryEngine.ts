import type {
  ActId,
  ActScript,
  ConsequenceRecord,
  DialogueCondition,
  DialogueEffect,
  DialogueNode,
  DialogueOption,
  EndingId,
  HotspotDefinition,
  NpcCharacterId,
  SfxId,
  StoryState,
  TrackId,
} from '../types';
import { RewindManager } from './RewindManager';
import { cloneStoryState, createInitialStoryState } from './initialState';

export interface StoryEngineCallbacks {
  onStateChange?: (state: StoryState) => void;
  onConsequence?: (record: ConsequenceRecord) => void;
  onPlayTrack?: (trackId: TrackId) => void;
  onPlaySfx?: (sfxId: SfxId) => void;
  onTriggerMinigame?: (minigame: 'live_gig' | 'tape_splice') => void;
  onActAdvance?: (act: ActId, actScript: ActScript) => void;
  onEnding?: (endingId: EndingId, state: StoryState) => void;
}

export function evaluateCondition(
  cond: DialogueCondition | undefined,
  state: StoryState,
): boolean {
  if (!cond) {
    return true;
  }

  if (cond.flag !== undefined && !state.flags[cond.flag]) {
    return false;
  }

  if (cond.notFlag !== undefined && Boolean(state.flags[cond.notFlag])) {
    return false;
  }

  if (
    cond.flagEquals !== undefined &&
    state.flags[cond.flagEquals.key] !== cond.flagEquals.value
  ) {
    return false;
  }

  if (cond.hasClue !== undefined && !state.knownClues.includes(cond.hasClue)) {
    return false;
  }

  if (cond.notClue !== undefined && state.knownClues.includes(cond.notClue)) {
    return false;
  }

  if (
    cond.hasItem !== undefined &&
    !state.inventory.some((item) => item.id === cond.hasItem)
  ) {
    return false;
  }

  if (cond.minTrust !== undefined) {
    const score = state.trust[cond.minTrust.character] ?? 0;
    if (score < cond.minTrust.value) {
      return false;
    }
  }

  if (cond.maxTrust !== undefined) {
    const score = state.trust[cond.maxTrust.character] ?? 0;
    if (score > cond.maxTrust.value) {
      return false;
    }
  }

  if (cond.choiceEquals !== undefined) {
    const chosen = state.majorChoices[cond.choiceEquals.choiceId]?.optionId;
    if (chosen !== cond.choiceEquals.value) {
      return false;
    }
  }

  if (cond.minRewinds !== undefined && state.rewindCount < cond.minRewinds) {
    return false;
  }

  if (cond.anyOf !== undefined && cond.anyOf.length > 0) {
    const anyMatched = cond.anyOf.some((sub) => evaluateCondition(sub, state));
    if (!anyMatched) {
      return false;
    }
  }

  return true;
}

function clampTrust(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function hasMutableAutoEffects(effect: DialogueEffect | undefined): boolean {
  if (!effect) {
    return false;
  }
  return Boolean(
    effect.setFlag ||
      effect.clearFlags ||
      effect.trustDelta ||
      effect.recordMajorChoice ||
      effect.addItem ||
      effect.removeItem ||
      effect.setObjective ||
      effect.advanceToAct ||
      effect.triggerEnding ||
      effect.captureRewindCheckpoint,
  );
}

export class StoryEngine {
  private readonly acts: Record<ActId, ActScript>;
  private consequenceSeq = 0;

  public state: StoryState;
  public readonly rewindManager: RewindManager;
  public activeNode: DialogueNode | null = null;
  public activeHotspotId: string | null = null;

  public onStateChange?: (state: StoryState) => void;
  public onConsequence?: (record: ConsequenceRecord) => void;
  public onPlayTrack?: (trackId: TrackId) => void;
  public onPlaySfx?: (sfxId: SfxId) => void;
  public onTriggerMinigame?: (minigame: 'live_gig' | 'tape_splice') => void;
  public onActAdvance?: (act: ActId, actScript: ActScript) => void;
  public onEnding?: (endingId: EndingId, state: StoryState) => void;

  constructor(acts: Record<ActId, ActScript>, initialState?: StoryState) {
    this.acts = acts;
    this.state = initialState ? cloneStoryState(initialState) : createInitialStoryState();
    this.rewindManager = new RewindManager();
  }

  setCallbacks(callbacks: StoryEngineCallbacks): void {
    this.onStateChange = callbacks.onStateChange;
    this.onConsequence = callbacks.onConsequence;
    this.onPlayTrack = callbacks.onPlayTrack;
    this.onPlaySfx = callbacks.onPlaySfx;
    this.onTriggerMinigame = callbacks.onTriggerMinigame;
    this.onActAdvance = callbacks.onActAdvance;
    this.onEnding = callbacks.onEnding;
  }

  getCurrentActScript(): ActScript {
    return this.acts[this.state.currentAct];
  }

  getAvailableHotspots(): HotspotDefinition[] {
    const actScript = this.getCurrentActScript();
    return Object.values(actScript.hotspots).filter((hotspot) => {
      if (hotspot.oneShotFlag && Boolean(this.state.flags[hotspot.oneShotFlag])) {
        return false;
      }
      return evaluateCondition(hotspot.condition, this.state);
    });
  }

  getAvailableOptions(node: DialogueNode): DialogueOption[] {
    if (!node.options || node.options.length === 0) {
      return [];
    }
    return node.options.filter((option) => evaluateCondition(option.condition, this.state));
  }

  startHotspot(hotspotId: string): DialogueNode | null {
    const actScript = this.getCurrentActScript();
    const hotspot = actScript.hotspots[hotspotId];
    if (!hotspot) {
      return null;
    }

    if (hotspot.oneShotFlag && Boolean(this.state.flags[hotspot.oneShotFlag])) {
      return null;
    }

    if (!evaluateCondition(hotspot.condition, this.state)) {
      return null;
    }

    const startNode = actScript.dialogues[hotspot.dialogueStartNodeId];
    if (!startNode) {
      return null;
    }

    if (
      this.isSignificantDialogue(hotspot, startNode, actScript) ||
      startNode.autoEffects?.captureRewindCheckpoint
    ) {
      this.rewindManager.captureSnapshot(this.state, hotspot.label);
    }

    this.activeHotspotId = hotspotId;
    this.activeNode = startNode;

    if (startNode.autoEffects) {
      this.applyEffects(startNode.autoEffects, startNode.text, true);
    }

    return this.activeNode;
  }

  startDialogueNode(nodeId: string, hotspotId: string | null = this.activeHotspotId): DialogueNode | null {
    const actScript = this.getCurrentActScript();
    const node = actScript.dialogues[nodeId] ?? null;
    if (!node) {
      this.activeNode = null;
      this.activeHotspotId = null;
      return null;
    }

    this.activeHotspotId = hotspotId;
    this.activeNode = node;

    if (node.autoEffects) {
      this.applyEffects(node.autoEffects, node.text, true);
    }

    return this.activeNode;
  }

  advanceDialogue(): DialogueNode | null {
    if (!this.activeNode) {
      return null;
    }

    if (this.getAvailableOptions(this.activeNode).length > 0) {
      return this.activeNode;
    }

    const nextId = this.activeNode.nextNodeId ?? null;
    if (!nextId) {
      this.activeNode = null;
      this.activeHotspotId = null;
      return null;
    }

    const nextNode = this.getCurrentActScript().dialogues[nextId] ?? null;
    this.activeNode = nextNode;

    if (!nextNode) {
      this.activeHotspotId = null;
      return null;
    }

    if (nextNode.autoEffects) {
      if (nextNode.autoEffects.captureRewindCheckpoint) {
        this.rewindManager.captureSnapshot(this.state, nextNode.text.slice(0, 64));
      }
      this.applyEffects(nextNode.autoEffects, nextNode.text, true);
    }

    return this.activeNode;
  }

  chooseOption(optionId: string): DialogueNode | null {
    if (!this.activeNode) {
      return null;
    }

    const option = this.getAvailableOptions(this.activeNode).find(
      (opt) => opt.id === optionId,
    );
    if (!option) {
      return null;
    }

    if (option.effects?.captureRewindCheckpoint) {
      this.rewindManager.captureSnapshot(this.state, option.text);
    }

    if (option.effects) {
      this.applyEffects(option.effects, option.text, true);
    }

    if (!option.nextNodeId) {
      this.activeNode = null;
      this.activeHotspotId = null;
      return null;
    }

    const nextNode = this.getCurrentActScript().dialogues[option.nextNodeId] ?? null;
    this.activeNode = nextNode;

    if (!nextNode) {
      this.activeHotspotId = null;
      return null;
    }

    if (nextNode.autoEffects) {
      if (nextNode.autoEffects.captureRewindCheckpoint) {
        this.rewindManager.captureSnapshot(this.state, nextNode.text.slice(0, 64));
      }
      this.applyEffects(nextNode.autoEffects, nextNode.text, true);
    }

    return this.activeNode;
  }

  rewind(): { restoredLabel: string; state: StoryState } | null {
    const result = this.rewindManager.rewindOne(this.state);
    if (!result) {
      return null;
    }

    this.state = result.nextState;
    this.activeNode = null;
    this.activeHotspotId = null;

    const snapshot = cloneStoryState(this.state);
    this.onStateChange?.(snapshot);

    return {
      restoredLabel: result.restoredLabel,
      state: snapshot,
    };
  }

  completeMinigame(
    minigame: 'live_gig' | 'tape_splice',
    payload: { songId?: TrackId; score?: number; success: boolean },
  ): void {
    if (minigame === 'live_gig') {
      this.state.flags.minigame_live_gig_completed = true;
      this.state.flags.flag_act2_gig_done = true;
      this.state.flags.minigame_live_gig_success = payload.success;
      if (payload.score !== undefined) {
        this.state.flags.minigame_live_gig_score = payload.score;
      }
      if (payload.songId) {
        this.state.selectedGigSong = payload.songId;
        this.state.flags.gig_song_played = payload.songId;
        if (!this.state.collectedVinyls.includes(payload.songId)) {
          this.state.collectedVinyls.push(payload.songId);
        }
      }
      if (payload.success) {
        this.state.trust.jude = clampTrust(this.state.trust.jude + 5);
        this.state.trust.sloane = clampTrust(this.state.trust.sloane + 5);
        this.state.trust.cole = clampTrust(this.state.trust.cole + 5);
      }
    } else {
      this.state.flags.minigame_tape_splice_completed = true;
      this.state.flags.minigame_tape_splice_success = payload.success;
      if (payload.score !== undefined) {
        this.state.flags.minigame_tape_splice_score = payload.score;
      }
      if (payload.success) {
        this.state.flags.tape_spliced = true;
        this.state.flags.flag_act3_tape_decoded = true;
        if (!this.state.knownClues.includes('clue_vault_code')) {
          this.state.knownClues.push('clue_vault_code');
        }
        if (!this.state.knownClues.includes('clue_spliced_b_side')) {
          this.state.knownClues.push('clue_spliced_b_side');
        }
        if (!this.state.rewindInsights.includes('insight_b_side_splice')) {
          this.state.rewindInsights.push('insight_b_side_splice');
        }
      }
    }

    this.onStateChange?.(cloneStoryState(this.state));
  }

  completeMomentOfCalm(id: string): void {
    if (!this.state.completedMomentsOfCalm.includes(id)) {
      this.state.completedMomentsOfCalm.push(id);
    }

    const actScript = this.getCurrentActScript();
    for (const hotspot of Object.values(actScript.hotspots)) {
      if (hotspot.momentOfCalmId === id && hotspot.oneShotFlag) {
        this.state.flags[hotspot.oneShotFlag] = true;
      }
    }

    this.onStateChange?.(cloneStoryState(this.state));
  }

  loadState(state: StoryState): void {
    this.state = cloneStoryState(state);
    this.activeNode = null;
    this.activeHotspotId = null;
    this.rewindManager.clearAll();
    this.onStateChange?.(cloneStoryState(this.state));
  }

  computeRecommendedEnding(state: StoryState): EndingId {
    const friendAvg =
      (state.trust.jude + state.trust.sloane + state.trust.cole + state.trust.mara) / 4;

    const scores: Record<EndingId, number> = {
      play_the_b_side: 0,
      rewind_to_october: 0,
      burn_the_highway: 0,
      static_forever: 0,
    };

    // Play the B-Side: grounded connection with the band, truths uncovered, calm presence
    if (friendAvg >= 60) {
      scores.play_the_b_side += 3;
    } else if (friendAvg >= 50) {
      scores.play_the_b_side += 1;
    }
    if (state.knownClues.length >= 4) {
      scores.play_the_b_side += 2;
    }
    if (state.completedMomentsOfCalm.length >= 2) {
      scores.play_the_b_side += 2;
    }
    if (
      state.majorChoices.choice_act4_broadcast_deal?.optionId === 'broadcast_side_b' ||
      state.majorChoices.choice_act4_broadcast_deal?.optionId === 'reject_julian'
    ) {
      scores.play_the_b_side += 2;
    }
    if (state.rewindCount <= 3) {
      scores.play_the_b_side += 1;
    }

    // Rewind to October: clinging to the past via frequent rewinds and Elena's pull
    if (state.rewindCount >= 5) {
      scores.rewind_to_october += 4;
    } else if (state.rewindCount >= 3) {
      scores.rewind_to_october += 2;
    }
    if (state.trust.elena >= 85) {
      scores.rewind_to_october += 2;
    }
    if (state.rewindInsights.length >= 2) {
      scores.rewind_to_october += 2;
    }

    // Burn the Highway: cutting ties, defiance, burning bridges
    if (friendAvg < 45) {
      scores.burn_the_highway += 3;
    }
    if (state.trust.julian <= 20) {
      scores.burn_the_highway += 1;
    }
    if (state.selectedGigSong === 'burn_the_feedback') {
      scores.burn_the_highway += 2;
    }
    if (
      state.majorChoices.choice_act3_jude_promise?.optionId === 'run_away_together' ||
      state.majorChoices.choice_act3_jude_promise?.optionId === 'leave_town'
    ) {
      scores.burn_the_highway += 3;
    }
    if (
      state.majorChoices.choice_act1_jude_debt?.optionId === 'force_the_truth' ||
      state.majorChoices.choice_act1_jude_debt?.optionId === 'refuse_jude'
    ) {
      scores.burn_the_highway += 2;
    }

    // Static Forever: signing with Julian / surrendering the signal to broadcast control
    if (state.trust.julian >= 55) {
      scores.static_forever += 4;
    } else if (state.trust.julian >= 40) {
      scores.static_forever += 2;
    }
    if (
      state.majorChoices.choice_act4_broadcast_deal?.optionId === 'take_devils_bargain' ||
      state.majorChoices.choice_act4_broadcast_deal?.optionId === 'accept_julian'
    ) {
      scores.static_forever += 4;
    }
    if (state.trust.jude < 45 || state.trust.sloane < 45) {
      scores.static_forever += 2;
    }

    const priorityOrder: EndingId[] = [
      'play_the_b_side',
      'rewind_to_october',
      'burn_the_highway',
      'static_forever',
    ];

    let bestEnding: EndingId = 'play_the_b_side';
    let bestScore = -Infinity;
    for (const ending of priorityOrder) {
      if (scores[ending] > bestScore) {
        bestScore = scores[ending];
        bestEnding = ending;
      }
    }

    return bestEnding;
  }

  private isSignificantDialogue(
    hotspot: HotspotDefinition,
    startNode: DialogueNode,
    actScript: ActScript,
  ): boolean {
    if (hotspot.isMomentOfCalm) {
      return false;
    }
    if (hotspot.action === 'TALK' || hotspot.action === 'USE') {
      return true;
    }

    const visited = new Set<string>();
    const queue: DialogueNode[] = [startNode];

    while (queue.length > 0) {
      const node = queue.shift()!;
      if (visited.has(node.id)) {
        continue;
      }
      visited.add(node.id);

      if (node.options && node.options.length > 0) {
        return true;
      }
      if (hasMutableAutoEffects(node.autoEffects)) {
        return true;
      }

      if (node.nextNodeId) {
        const next = actScript.dialogues[node.nextNodeId];
        if (next && !visited.has(next.id)) {
          queue.push(next);
        }
      }
    }

    return false;
  }

  private applyEffects(
    effects: DialogueEffect,
    checkpointLabel: string,
    skipCheckpointCapture: boolean,
  ): void {
    if (!skipCheckpointCapture && effects.captureRewindCheckpoint) {
      this.rewindManager.captureSnapshot(this.state, checkpointLabel);
    }

    if (effects.setFlag) {
      for (const [key, value] of Object.entries(effects.setFlag)) {
        this.state.flags[key] = value;
      }
    }

    if (effects.clearFlags) {
      for (const key of effects.clearFlags) {
        delete this.state.flags[key];
      }
    }

    if (effects.addClue && !this.state.knownClues.includes(effects.addClue)) {
      this.state.knownClues.push(effects.addClue);
    }

    if (effects.addItem) {
      const exists = this.state.inventory.some((item) => item.id === effects.addItem!.id);
      if (!exists) {
        this.state.inventory.push({ ...effects.addItem });
      }
    }

    if (effects.removeItem) {
      this.state.inventory = this.state.inventory.filter(
        (item) => item.id !== effects.removeItem,
      );
    }

    if (
      effects.addRewindInsight &&
      !this.state.rewindInsights.includes(effects.addRewindInsight)
    ) {
      this.state.rewindInsights.push(effects.addRewindInsight);
    }

    if (effects.trustDelta) {
      for (const [npcKey, delta] of Object.entries(effects.trustDelta)) {
        if (delta === undefined) {
          continue;
        }
        const npc = npcKey as NpcCharacterId;
        const current = this.state.trust[npc] ?? 50;
        this.state.trust[npc] = clampTrust(current + delta);
      }
    }

    if (effects.recordMajorChoice) {
      const { choiceId, optionId, title, summary } = effects.recordMajorChoice;
      this.state.majorChoices[choiceId] = {
        optionId,
        title,
        summary,
      };
    }

    if (
      effects.unlockSketch &&
      !this.state.unlockedSketches.includes(effects.unlockSketch)
    ) {
      this.state.unlockedSketches.push(effects.unlockSketch);
    }

    if (
      effects.unlockJournal &&
      !this.state.unlockedJournalIds.includes(effects.unlockJournal)
    ) {
      this.state.unlockedJournalIds.push(effects.unlockJournal);
    }

    if (
      effects.unlockVinyl &&
      !this.state.collectedVinyls.includes(effects.unlockVinyl)
    ) {
      this.state.collectedVinyls.push(effects.unlockVinyl);
    }

    if (effects.setObjective) {
      this.state.currentObjective = effects.setObjective;
    }

    if (effects.playTrack) {
      this.onPlayTrack?.(effects.playTrack);
    }

    if (effects.playSfx) {
      this.onPlaySfx?.(effects.playSfx);
    }

    if (effects.showConsequence) {
      this.consequenceSeq += 1;
      this.onConsequence?.({
        id: `consequence_${Date.now()}_${this.consequenceSeq}`,
        text: effects.showConsequence,
        timestamp: Date.now(),
      });
    }

    if (effects.triggerMinigame) {
      this.onTriggerMinigame?.(effects.triggerMinigame);
    }

    if (effects.advanceToAct !== undefined) {
      this.state.currentAct = effects.advanceToAct;
      const nextActScript = this.acts[effects.advanceToAct];
      if (nextActScript && !effects.setObjective) {
        this.state.currentObjective = nextActScript.initialObjective;
      }
      if (nextActScript) {
        this.onActAdvance?.(effects.advanceToAct, nextActScript);
      }
    }

    if (effects.triggerEnding) {
      this.state.activeEnding = effects.triggerEnding;
      this.onEnding?.(effects.triggerEnding, cloneStoryState(this.state));
    }

    this.onStateChange?.(cloneStoryState(this.state));
  }
}
