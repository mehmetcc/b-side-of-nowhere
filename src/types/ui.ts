import type { ActId, HotspotAction, StoryState } from './story';

export interface ProjectedHotspot {
  id: string;
  label: string;
  action: HotspotAction;
  screenX: number;
  screenY: number;
  distance: number;
  isNearest: boolean;
  isMomentOfCalm: boolean;
  isExit: boolean;
  visible: boolean;
}

export type ActiveMinigame = null | 'live_gig' | 'tape_splice';

export type UIModal = null | 'sketchbook' | 'pause' | 'chapters' | 'settings';

export interface GraphicsSettings {
  quality: 'high' | 'medium';
  shadows: boolean;
  paperGrain: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
}

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  act: ActId;
  actTitle: string;
  objective: string;
  savedAt: string;
  rewindCount: number;
}

export interface SaveData {
  version: number;
  savedAt: string;
  storyState: StoryState;
  playerPosition?: { x: number; y: number; z: number };
}
