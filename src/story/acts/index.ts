import type { ActId, ActScript } from '../../types';
import { act1Script } from './act1';
import { act2Script } from './act2';
import { act3Script } from './act3';
import { act4Script } from './act4';
import { act5Script } from './act5';

export const ACT_SCRIPTS: Record<ActId, ActScript> = {
  1: act1Script,
  2: act2Script,
  3: act3Script,
  4: act4Script,
  5: act5Script,
};

export function getActScript(act: ActId): ActScript {
  return ACT_SCRIPTS[act];
}
