import type { SceneBuilderResult } from '../types/scene';
import type { ActId } from '../types/story';
import { buildAct1Scene } from './act1BedroomScene';
import { buildAct2Scene } from './act2StaticRoomScene';
import { buildAct3Scene } from './act3PierScene';
import { buildAct4Scene } from './act4RadioVaultScene';
import { buildAct5Scene } from './act5StormFinaleScene';

type SceneBuilder = () => SceneBuilderResult;

const SCENE_BUILDERS: Record<ActId, SceneBuilder> = {
  1: buildAct1Scene,
  2: buildAct2Scene,
  3: buildAct3Scene,
  4: buildAct4Scene,
  5: buildAct5Scene,
};

/**
 * Builds and returns the 3D scene definition for the requested story act.
 */
export function buildSceneForAct(act: ActId): SceneBuilderResult {
  const builder = SCENE_BUILDERS[act];
  if (!builder) {
    throw new Error(`Unknown act id: ${String(act)}`);
  }
  return builder();
}
