import type * as THREE from 'three';
import type { ActId, CharacterId, StoryState } from './story';
import type { AmbientId, TrackId } from './audio';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type SkyPreset =
  | 'golden_hour'
  | 'neon_club'
  | 'indigo_rain'
  | 'red_darkroom'
  | 'storm_twilight';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'talk'
  | 'sit'
  | 'guitar_play'
  | 'emotional_slump'
  | 'rewind_hold';

export interface CharacterRig {
  characterId: CharacterId;
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  propAnchor: THREE.Group;
  pose: CharacterPose;
  lookTarget: THREE.Vector3 | null;
  setPose: (pose: CharacterPose) => void;
  setGhostOpacity?: (opacity: number) => void;
  dispose: () => void;
}

export interface HotspotAnchor {
  id: string;
  position: Vec3;
  radius: number;
  cameraTarget?: Vec3;
}

export interface SceneBuilderResult {
  act: ActId;
  group: THREE.Group;
  colliders: AABB[];
  bounds: AABB;
  spawnPoint: Vec3;
  spawnYaw: number;
  skyPreset: SkyPreset;
  ambientId: AmbientId;
  defaultTrack: TrackId;
  hotspots: HotspotAnchor[];
  npcRigs: Partial<Record<CharacterId, CharacterRig>>;
  update: (dt: number, elapsed: number, storyState: StoryState) => void;
  applyVisualState: (storyState: StoryState) => void;
  momentOfCalmCamera: (t: number) => { position: Vec3; lookAt: Vec3 };
  dispose: () => void;
}
