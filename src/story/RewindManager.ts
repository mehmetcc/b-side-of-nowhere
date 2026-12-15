import type {
  ActId,
  InventoryItem,
  MajorChoiceId,
  MajorChoiceRecord,
  RewindSnapshot,
  StoryState,
} from '../types';

const MAX_SNAPSHOTS = 24;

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

function cloneSnapshot(snapshot: RewindSnapshot): RewindSnapshot {
  return {
    id: snapshot.id,
    label: snapshot.label,
    timestamp: snapshot.timestamp,
    act: snapshot.act,
    flags: { ...snapshot.flags },
    trust: { ...snapshot.trust },
    majorChoices: cloneMajorChoices(snapshot.majorChoices),
    transientInventory: cloneInventory(snapshot.transientInventory),
    currentObjective: snapshot.currentObjective,
  };
}

export class RewindManager {
  private snapshots: RewindSnapshot[] = [];
  private sequence = 0;

  captureSnapshot(state: StoryState, label: string): RewindSnapshot {
    this.sequence += 1;
    const timestamp = Date.now();
    const snapshot: RewindSnapshot = {
      id: `snap_${state.currentAct}_${timestamp}_${this.sequence}`,
      label,
      timestamp,
      act: state.currentAct,
      flags: { ...state.flags },
      trust: { ...state.trust },
      majorChoices: cloneMajorChoices(state.majorChoices),
      transientInventory: cloneInventory(
        state.inventory.filter((item) => !item.persistsAcrossRewind),
      ),
      currentObjective: state.currentObjective,
    };

    this.snapshots.push(snapshot);
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots = this.snapshots.slice(this.snapshots.length - MAX_SNAPSHOTS);
    }

    return cloneSnapshot(snapshot);
  }

  canRewind(currentAct: ActId): boolean {
    return this.snapshots.some((snapshot) => snapshot.act === currentAct);
  }

  getSnapshots(currentAct: ActId): RewindSnapshot[] {
    return this.snapshots
      .filter((snapshot) => snapshot.act === currentAct)
      .map(cloneSnapshot);
  }

  rewindOne(
    state: StoryState,
  ): { nextState: StoryState; restoredLabel: string } | null {
    let targetIndex = -1;
    for (let i = this.snapshots.length - 1; i >= 0; i -= 1) {
      if (this.snapshots[i].act === state.currentAct) {
        targetIndex = i;
        break;
      }
    }

    if (targetIndex === -1) {
      return null;
    }

    const [snapshot] = this.snapshots.splice(targetIndex, 1);

    const persistentInventory = cloneInventory(
      state.inventory.filter((item) => item.persistsAcrossRewind),
    );
    const restoredTransient = cloneInventory(snapshot.transientInventory);
    const persistentIds = new Set(persistentInventory.map((item) => item.id));
    const mergedInventory: InventoryItem[] = [
      ...persistentInventory,
      ...restoredTransient.filter((item) => !persistentIds.has(item.id)),
    ];

    const nextState: StoryState = {
      currentAct: state.currentAct,
      flags: { ...snapshot.flags },
      trust: { ...snapshot.trust },
      majorChoices: cloneMajorChoices(snapshot.majorChoices),
      currentObjective: snapshot.currentObjective,
      inventory: mergedInventory,
      knownClues: [...state.knownClues],
      rewindInsights: [...state.rewindInsights],
      collectedVinyls: [...state.collectedVinyls],
      unlockedSketches: [...state.unlockedSketches],
      unlockedJournalIds: [...state.unlockedJournalIds],
      completedMomentsOfCalm: [...state.completedMomentsOfCalm],
      selectedGigSong: state.selectedGigSong,
      activeEnding: state.activeEnding,
      rewindCount: state.rewindCount + 1,
    };

    return {
      nextState,
      restoredLabel: snapshot.label,
    };
  }

  clearForAct(act: ActId): void {
    this.snapshots = this.snapshots.filter((snapshot) => snapshot.act !== act);
  }

  clearAll(): void {
    this.snapshots = [];
  }
}
