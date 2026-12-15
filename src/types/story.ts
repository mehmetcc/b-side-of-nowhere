import type { TrackId, SfxId } from './audio';

export type ActId = 1 | 2 | 3 | 4 | 5;

export type CharacterId =
  | 'peyton'
  | 'jude'
  | 'sloane'
  | 'cole'
  | 'mara'
  | 'julian'
  | 'elena';

export type NpcCharacterId = Exclude<CharacterId, 'peyton'>;

export type MajorChoiceId =
  | 'choice_act1_jude_debt'
  | 'choice_act2_open_mic'
  | 'choice_act3_jude_promise'
  | 'choice_act4_broadcast_deal';

export type EndingId =
  | 'play_the_b_side'
  | 'rewind_to_october'
  | 'burn_the_highway'
  | 'static_forever';

export interface DialogueCondition {
  flag?: string;
  notFlag?: string;
  flagEquals?: { key: string; value: boolean | string | number };
  hasClue?: string;
  notClue?: string;
  hasItem?: string;
  minTrust?: { character: NpcCharacterId; value: number };
  maxTrust?: { character: NpcCharacterId; value: number };
  choiceEquals?: { choiceId: MajorChoiceId; value: string };
  minRewinds?: number;
  anyOf?: DialogueCondition[];
}

export interface InventoryItem {
  id: string;
  label: string;
  persistsAcrossRewind: boolean;
}

export interface DialogueEffect {
  setFlag?: Record<string, boolean | string | number>;
  clearFlags?: string[];
  addClue?: string;
  addItem?: InventoryItem;
  removeItem?: string;
  addRewindInsight?: string;
  trustDelta?: Partial<Record<NpcCharacterId, number>>;
  recordMajorChoice?: {
    choiceId: MajorChoiceId;
    optionId: string;
    title: string;
    summary: string;
  };
  unlockSketch?: string;
  unlockJournal?: string;
  unlockVinyl?: TrackId;
  setObjective?: string;
  playTrack?: TrackId;
  playSfx?: SfxId;
  showConsequence?: string;
  triggerMinigame?: 'live_gig' | 'tape_splice';
  advanceToAct?: ActId;
  triggerEnding?: EndingId;
  captureRewindCheckpoint?: boolean;
}

export interface DialogueOption {
  id: string;
  text: string;
  nextNodeId: string | null;
  condition?: DialogueCondition;
  isRewindInsight?: boolean;
  isMajorChoice?: boolean;
  consequenceHint?: string;
  effects?: DialogueEffect;
}

export type SpeakerMood =
  | 'neutral'
  | 'guarded'
  | 'warm'
  | 'vulnerable'
  | 'angry'
  | 'ghostly'
  | 'desperate';

export interface DialogueNode {
  id: string;
  speaker: CharacterId | 'narrator';
  speakerLabel?: string;
  mood?: SpeakerMood;
  text: string;
  nextNodeId?: string | null;
  options?: DialogueOption[];
  autoEffects?: DialogueEffect;
  cameraFocus?: CharacterId | 'hotspot' | 'wide';
  isEpilogue?: boolean;
}

export type DialogueTree = Record<string, DialogueNode>;

export type HotspotAction = 'LOOK' | 'TALK' | 'USE' | 'LISTEN' | 'SIT';

export interface HotspotDefinition {
  id: string;
  label: string;
  action: HotspotAction;
  dialogueStartNodeId: string;
  condition?: DialogueCondition;
  oneShotFlag?: string;
  isMomentOfCalm?: boolean;
  momentOfCalmId?: string;
  isExitToNextAct?: boolean;
}

export interface ConsequenceRecord {
  id: string;
  text: string;
  timestamp: number;
}

export interface MajorChoiceRecord {
  optionId: string;
  title: string;
  summary: string;
}

export interface RewindSnapshot {
  id: string;
  label: string;
  timestamp: number;
  act: ActId;
  flags: Record<string, boolean | string | number>;
  trust: Record<NpcCharacterId, number>;
  majorChoices: Partial<Record<MajorChoiceId, MajorChoiceRecord>>;
  transientInventory: InventoryItem[];
  currentObjective: string;
}

export interface StoryState {
  currentAct: ActId;
  flags: Record<string, boolean | string | number>;
  knownClues: string[];
  rewindInsights: string[];
  inventory: InventoryItem[];
  trust: Record<NpcCharacterId, number>;
  majorChoices: Partial<Record<MajorChoiceId, MajorChoiceRecord>>;
  unlockedSketches: string[];
  unlockedJournalIds: string[];
  collectedVinyls: TrackId[];
  currentObjective: string;
  rewindCount: number;
  activeEnding: EndingId | null;
  completedMomentsOfCalm: string[];
  selectedGigSong: TrackId | null;
}

export interface MomentOfCalmScript {
  id: string;
  title: string;
  trackId: TrackId;
  lines: string[];
  durationSeconds: number;
}

export interface ActScript {
  act: ActId;
  title: string;
  subtitle: string;
  epigraph: string;
  initialObjective: string;
  defaultTrack: TrackId;
  hotspots: Record<string, HotspotDefinition>;
  dialogues: DialogueTree;
  momentOfCalm: MomentOfCalmScript;
  endingNodes?: Partial<Record<EndingId, string>>;
}
