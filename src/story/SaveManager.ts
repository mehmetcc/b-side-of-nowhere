import type {
  ActId,
  EndingId,
  NpcCharacterId,
  SaveData,
  SaveSlotMeta,
  StoryState,
  TrackId,
} from '../types';
import { cloneStoryState } from './initialState';

const SAVE_VERSION = 1;
const AUTOSAVE_KEY = 'bson_save_v1_autosave';
const SLOT_PREFIX = 'bson_save_v1_slot_';

const VALID_ACTS = new Set<ActId>([1, 2, 3, 4, 5]);
const NPC_IDS: NpcCharacterId[] = ['jude', 'sloane', 'cole', 'mara', 'julian', 'elena'];
const VALID_ENDINGS = new Set<EndingId>([
  'play_the_b_side',
  'rewind_to_october',
  'burn_the_highway',
  'static_forever',
]);
const VALID_TRACKS = new Set<TrackId>([
  'october_static',
  'velvet_feedback',
  'burn_the_feedback',
  'ghost_on_91_7',
  'moms_vinyl',
  'pier_rain_elegy',
  'needle_in_the_red',
  'people_always_leave',
]);

interface StoredSlotEnvelope {
  meta: SaveSlotMeta;
  data: SaveData;
}

interface StoredAutosaveEnvelope extends SaveData {
  actTitle?: string;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidStoryState(value: unknown): value is StoryState {
  if (!isPlainObject(value)) {
    return false;
  }

  if (typeof value.currentAct !== 'number' || !VALID_ACTS.has(value.currentAct as ActId)) {
    return false;
  }

  if (!isPlainObject(value.flags)) {
    return false;
  }
  for (const flagVal of Object.values(value.flags)) {
    const t = typeof flagVal;
    if (t !== 'boolean' && t !== 'string' && (t !== 'number' || !Number.isFinite(flagVal))) {
      return false;
    }
  }

  if (
    !isStringArray(value.knownClues) ||
    !isStringArray(value.rewindInsights) ||
    !isStringArray(value.unlockedSketches) ||
    !isStringArray(value.unlockedJournalIds) ||
    !isStringArray(value.completedMomentsOfCalm)
  ) {
    return false;
  }

  if (
    !Array.isArray(value.collectedVinyls) ||
    !value.collectedVinyls.every(
      (track) => typeof track === 'string' && VALID_TRACKS.has(track as TrackId),
    )
  ) {
    return false;
  }

  if (!Array.isArray(value.inventory)) {
    return false;
  }
  for (const item of value.inventory) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.persistsAcrossRewind !== 'boolean'
    ) {
      return false;
    }
  }

  if (!isPlainObject(value.trust)) {
    return false;
  }
  for (const npc of NPC_IDS) {
    const score = value.trust[npc];
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      return false;
    }
  }

  if (!isPlainObject(value.majorChoices)) {
    return false;
  }
  for (const record of Object.values(value.majorChoices)) {
    if (record === undefined) {
      continue;
    }
    if (
      !isPlainObject(record) ||
      typeof record.optionId !== 'string' ||
      typeof record.title !== 'string' ||
      typeof record.summary !== 'string'
    ) {
      return false;
    }
  }

  if (typeof value.currentObjective !== 'string') {
    return false;
  }

  if (
    typeof value.rewindCount !== 'number' ||
    !Number.isFinite(value.rewindCount) ||
    value.rewindCount < 0
  ) {
    return false;
  }

  if (
    value.activeEnding !== null &&
    (typeof value.activeEnding !== 'string' ||
      !VALID_ENDINGS.has(value.activeEnding as EndingId))
  ) {
    return false;
  }

  if (
    value.selectedGigSong !== null &&
    (typeof value.selectedGigSong !== 'string' ||
      !VALID_TRACKS.has(value.selectedGigSong as TrackId))
  ) {
    return false;
  }

  return true;
}

function isValidSaveData(value: unknown): value is SaveData {
  if (!isPlainObject(value)) {
    return false;
  }
  if (typeof value.version !== 'number' || typeof value.savedAt !== 'string') {
    return false;
  }
  return isValidStoryState(value.storyState);
}

function isValidSaveSlotMeta(value: unknown): value is SaveSlotMeta {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value.slotId === 'string' &&
    typeof value.label === 'string' &&
    typeof value.act === 'number' &&
    VALID_ACTS.has(value.act as ActId) &&
    typeof value.actTitle === 'string' &&
    typeof value.objective === 'string' &&
    typeof value.savedAt === 'string' &&
    typeof value.rewindCount === 'number' &&
    Number.isFinite(value.rewindCount)
  );
}

function toCleanSaveData(raw: SaveData): SaveData {
  const result: SaveData = {
    version: raw.version,
    savedAt: raw.savedAt,
    storyState: cloneStoryState(raw.storyState),
  };
  if (raw.playerPosition) {
    result.playerPosition = { ...raw.playerPosition };
  }
  return result;
}

export class SaveManager {
  static saveAutosave(state: StoryState, actTitle: string): void {
    const storage = getStorage();
    if (!storage) {
      return;
    }

    const payload: StoredAutosaveEnvelope = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      storyState: cloneStoryState(state),
      actTitle,
    };

    try {
      storage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or serialization errors in restricted environments.
    }
  }

  static loadAutosave(): SaveData | null {
    const storage = getStorage();
    if (!storage) {
      return null;
    }

    try {
      const raw = storage.getItem(AUTOSAVE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isValidSaveData(parsed)) {
        return null;
      }
      return toCleanSaveData(parsed);
    } catch {
      return null;
    }
  }

  static saveToSlot(
    slotId: string,
    label: string,
    state: StoryState,
    actTitle: string,
  ): SaveSlotMeta {
    const savedAt = new Date().toISOString();
    const meta: SaveSlotMeta = {
      slotId,
      label,
      act: state.currentAct,
      actTitle,
      objective: state.currentObjective,
      savedAt,
      rewindCount: state.rewindCount,
    };

    const storage = getStorage();
    if (!storage) {
      return meta;
    }

    const data: SaveData = {
      version: SAVE_VERSION,
      savedAt,
      storyState: cloneStoryState(state),
    };

    const envelope: StoredSlotEnvelope = { meta, data };

    try {
      storage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify(envelope));
    } catch {
      // Ignore storage quota errors cleanly.
    }

    return meta;
  }

  static loadFromSlot(slotId: string): SaveData | null {
    const storage = getStorage();
    if (!storage) {
      return null;
    }

    try {
      const raw = storage.getItem(`${SLOT_PREFIX}${slotId}`);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isPlainObject(parsed)) {
        return null;
      }

      if ('data' in parsed && isValidSaveData(parsed.data)) {
        return toCleanSaveData(parsed.data);
      }

      if (isValidSaveData(parsed)) {
        return toCleanSaveData(parsed);
      }

      return null;
    } catch {
      return null;
    }
  }

  static listSlots(): SaveSlotMeta[] {
    const storage = getStorage();
    if (!storage) {
      return [];
    }

    const slots: SaveSlotMeta[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(SLOT_PREFIX)) {
        continue;
      }

      try {
        const raw = storage.getItem(key);
        if (!raw) {
          continue;
        }
        const parsed: unknown = JSON.parse(raw);
        if (isPlainObject(parsed) && isValidSaveSlotMeta(parsed.meta)) {
          slots.push({ ...parsed.meta });
        }
      } catch {
        // Skip corrupted entries.
      }
    }

    slots.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    return slots;
  }

  static exportJson(state: StoryState): string {
    const payload: SaveData = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      storyState: cloneStoryState(state),
    };
    return JSON.stringify(payload, null, 2);
  }

  static importJson(raw: string): StoryState | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isValidSaveData(parsed)) {
        return cloneStoryState(parsed.storyState);
      }
      if (isValidStoryState(parsed)) {
        return cloneStoryState(parsed);
      }
      return null;
    } catch {
      return null;
    }
  }

  static clearAutosave(): void {
    const storage = getStorage();
    if (!storage) {
      return;
    }
    try {
      storage.removeItem(AUTOSAVE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  saveAutosave(state: StoryState, actTitle: string): void {
    SaveManager.saveAutosave(state, actTitle);
  }

  loadAutosave(): SaveData | null {
    return SaveManager.loadAutosave();
  }

  saveToSlot(
    slotId: string,
    label: string,
    state: StoryState,
    actTitle: string,
  ): SaveSlotMeta {
    return SaveManager.saveToSlot(slotId, label, state, actTitle);
  }

  loadFromSlot(slotId: string): SaveData | null {
    return SaveManager.loadFromSlot(slotId);
  }

  listSlots(): SaveSlotMeta[] {
    return SaveManager.listSlots();
  }

  exportJson(state: StoryState): string {
    return SaveManager.exportJson(state);
  }

  importJson(raw: string): StoryState | null {
    return SaveManager.importJson(raw);
  }

  clearAutosave(): void {
    SaveManager.clearAutosave();
  }
}

export const saveAutosave = SaveManager.saveAutosave;
export const loadAutosave = SaveManager.loadAutosave;
export const saveToSlot = SaveManager.saveToSlot;
export const loadFromSlot = SaveManager.loadFromSlot;
export const listSlots = SaveManager.listSlots;
export const exportJson = SaveManager.exportJson;
export const importJson = SaveManager.importJson;
export const clearAutosave = SaveManager.clearAutosave;
export const saveManager = new SaveManager();
