import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PolyHavenModelId =
  | 'desk_lamp_arm_01'
  | 'bar_chair_round_01'
  | 'hanging_industrial_lamp'
  | 'industrial_wall_lamp'
  | 'vintage_radio_transceiver'
  | 'wooden_crate_01'
  | 'spray_paint_bottles'
  | 'wooden_barrels_01';

export interface LoadGltfPropOptions {
  targetHeight?: number;
  position?: [number, number, number];
  rotationY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const modelCache = new Map<PolyHavenModelId, Promise<THREE.Group | null>>();
let sharedLoader: GLTFLoader | null = null;

function getGltfLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
  }
  return sharedLoader;
}

function loadCachedModelTemplate(
  modelId: PolyHavenModelId,
): Promise<THREE.Group | null> {
  const cached = modelCache.get(modelId);
  if (cached) {
    return cached;
  }

  const url = `./models/${modelId}/model.gltf`;
  const promise = getGltfLoader()
    .loadAsync(url)
    .then((gltf) => {
      const root = gltf.scene ?? new THREE.Group();
      return root;
    })
    .catch(() => null);

  modelCache.set(modelId, promise);
  return promise;
}

/**
 * Loads a Poly Haven glTF prop asynchronously into an immediate anchor Group.
 * Normalizes scale to `opts.targetHeight` (when provided), grounds the bounding-box
 * bottom to local y = 0, and configures mesh shadow flags.
 * Safe in Node/Vitest environments where `window` or `fetch` is unavailable.
 */
export function loadGltfProp(
  modelId: PolyHavenModelId,
  opts?: LoadGltfPropOptions,
): THREE.Group {
  const anchor = new THREE.Group();
  anchor.name = `GltfProp_${modelId}`;

  if (opts?.position) {
    anchor.position.set(opts.position[0], opts.position[1], opts.position[2]);
  }
  if (opts?.rotationY !== undefined) {
    anchor.rotation.y = opts.rotationY;
  }

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return anchor;
  }

  const castShadow = opts?.castShadow ?? true;
  const receiveShadow = opts?.receiveShadow ?? true;

  void loadCachedModelTemplate(modelId).then((template) => {
    if (!template) {
      return;
    }

    const instance = template.clone(true);
    instance.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(instance);
    if (!bounds.isEmpty()) {
      const size = new THREE.Vector3();
      bounds.getSize(size);

      if (
        opts?.targetHeight !== undefined &&
        opts.targetHeight > 0 &&
        size.y > 1e-5
      ) {
        const scaleFactor = opts.targetHeight / size.y;
        instance.scale.multiplyScalar(scaleFactor);
        instance.updateMatrixWorld(true);
        bounds.setFromObject(instance);
      }

      if (Number.isFinite(bounds.min.y)) {
        instance.position.y -= bounds.min.y;
      }
    }

    instance.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
      }
    });

    anchor.add(instance);
  });

  return anchor;
}
