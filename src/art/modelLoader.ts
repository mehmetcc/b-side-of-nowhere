import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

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

export interface LoadedGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface CloneGlbNormalizedOptions {
  targetHeight?: number;
  targetLength?: number;
  rotationY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const modelCache = new Map<PolyHavenModelId, Promise<THREE.Group | null>>();
const rawGlbCache = new Map<string, Promise<LoadedGlbAsset | null>>();
let sharedLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function getGltfLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('./draco/');
    sharedLoader.setDRACOLoader(sharedDracoLoader);
  }
  return sharedLoader;
}

function sanitizeGlbMaterial(material: THREE.Material): void {
  if ((material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = material as THREE.MeshStandardMaterial;
    std.roughness = Number.isFinite(std.roughness)
      ? Math.max(std.roughness, 0.08)
      : 0.55;
    std.metalness = Number.isFinite(std.metalness)
      ? THREE.MathUtils.clamp(std.metalness, 0, 1)
      : 0;
  }
  if ((material as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
    const phys = material as THREE.MeshPhysicalMaterial;
    // Skip heavyweight WebGL clearcoat BRDF lobe on subtle matte/fabric glTF materials
    if (Number.isFinite(phys.clearcoat) && phys.clearcoat <= 0.25) {
      phys.clearcoat = 0;
    }
    phys.clearcoatRoughness = Number.isFinite(phys.clearcoatRoughness)
      ? Math.max(phys.clearcoatRoughness, 0.08)
      : 0.14;
    if (phys.transmission > 0) {
      phys.transmission = 0;
      phys.transparent = true;
      phys.opacity = Math.min(Number.isFinite(phys.opacity) ? phys.opacity : 1, 0.36);
      phys.depthWrite = false;
      phys.needsUpdate = true;
    }
  }
}

function sanitizeGlbHierarchy(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node as THREE.Mesh).isMesh) return;
    const mesh = node as THREE.Mesh;
    if (Array.isArray(mesh.material)) {
      for (const mat of mesh.material) {
        if (mat) sanitizeGlbMaterial(mat);
      }
    } else if (mesh.material) {
      sanitizeGlbMaterial(mesh.material);
    }
  });
}

/**
 * Loads and caches a raw GLB asset (scene + animations) by URL.
 * Returns `null` in Node/Vitest environments where `window` or `fetch` is unavailable.
 */
export function loadRawGlb(url: string): Promise<LoadedGlbAsset | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  const cached = rawGlbCache.get(url);
  if (cached) {
    return cached;
  }

  const promise = getGltfLoader()
    .loadAsync(url)
    .then((gltf) => {
      const scene = gltf.scene ?? new THREE.Group();
      sanitizeGlbHierarchy(scene);
      return {
        scene,
        animations: gltf.animations ?? [],
      };
    })
    .catch(() => null);

  rawGlbCache.set(url, promise);
  return promise;
}

/**
 * Clones a loaded GLB asset (preserving SkinnedMesh skeletons via SkeletonUtils),
 * uniformly scales it to `targetHeight` or `targetLength`, centers X/Z to 0,
 * shifts Y so the bottom rests flush on Y = 0, applies shadow flags, and wraps
 * inside a pivot Group rotated by `opts.rotationY ?? 0`.
 */
export function cloneGlbNormalized(
  asset: LoadedGlbAsset,
  opts: CloneGlbNormalizedOptions = {},
): THREE.Group {
  const cloned = cloneSkeleton(asset.scene) as THREE.Group;
  cloned.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(cloned);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    box.getSize(size);

    let scaleFactor = 1;
    if (opts.targetHeight !== undefined && opts.targetHeight > 0 && size.y > 1e-5) {
      scaleFactor = opts.targetHeight / size.y;
    } else if (opts.targetLength !== undefined && opts.targetLength > 0) {
      const maxHoriz = Math.max(size.x, size.z);
      if (maxHoriz > 1e-5) {
        scaleFactor = opts.targetLength / maxHoriz;
      }
    }

    if (Math.abs(scaleFactor - 1) > 1e-6) {
      cloned.scale.multiplyScalar(scaleFactor);
      cloned.updateMatrixWorld(true);
      box.setFromObject(cloned);
    }

    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      box.getCenter(center);
      if (Number.isFinite(center.x)) {
        cloned.position.x -= center.x;
      }
      if (Number.isFinite(center.z)) {
        cloned.position.z -= center.z;
      }
      if (Number.isFinite(box.min.y)) {
        cloned.position.y -= box.min.y;
      }
      cloned.updateMatrixWorld(true);
    }
  }

  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;

  cloned.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const mesh = node as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      if (Array.isArray(mesh.material)) {
        for (const mat of mesh.material) {
          if (mat) sanitizeGlbMaterial(mat);
        }
      } else if (mesh.material) {
        sanitizeGlbMaterial(mesh.material);
      }
    }
  });

  const pivot = new THREE.Group();
  pivot.rotation.y = opts.rotationY ?? 0;
  pivot.add(cloned);
  return pivot;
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
