import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createPainterlyMaterial } from './shaders';

interface LoadedGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const livingGlbCache = new Map<string, Promise<LoadedGlbAsset | null>>();
let livingGltfLoader: GLTFLoader | null = null;

function getLivingGltfLoader(): GLTFLoader {
  if (!livingGltfLoader) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./draco/');
    livingGltfLoader = new GLTFLoader();
    livingGltfLoader.setDRACOLoader(dracoLoader);
  }
  return livingGltfLoader;
}

function loadLivingGlb(url: string): Promise<LoadedGlbAsset | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = livingGlbCache.get(url);
  if (existing) {
    return existing;
  }
  const promise = getLivingGltfLoader()
    .loadAsync(url)
    .then((gltf) => (gltf.scene ? { scene: gltf.scene, animations: gltf.animations ?? [] } : null))
    .catch(() => null);
  livingGlbCache.set(url, promise);
  return promise;
}

function makeRoadGlowTexture(): THREE.CanvasTexture | null {
  const created = tryCreateCanvas(128, 128);
  if (!created) return null;
  const { canvas, ctx } = created;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 226, 160, 0.9)');
  grad.addColorStop(0.45, 'rgba(255, 204, 120, 0.42)');
  grad.addColorStop(1, 'rgba(255, 190, 100, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface LivingWorldController {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    beatEnergy?: number,
    playerPos?: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

export interface ClubCrowdMemberSpec {
  position: [number, number, number];
  yaw: number;
  shirtColor: number;
  jacketColor: number;
  hairColor: number;
  seed: number;
}

export interface GlidingBirdsOptions {
  count: number;
  center: [number, number, number];
  radius: number;
  height: number;
  color: number;
  speed?: number;
}

export interface RainRippleBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface FloatingMemoryBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let state = (seed * 2654435761) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function tryCreateCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function createSolidFallbackTexture(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDisposableTracker(group: THREE.Group): {
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T;
  trackMat: <T extends THREE.Material>(mat: T) => T;
  trackTex: <T extends THREE.Texture>(tex: T) => T;
  dispose: () => void;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  let disposed = false;

  return {
    trackGeo: <T extends THREE.BufferGeometry>(geo: T): T => {
      geometries.add(geo);
      return geo;
    },
    trackMat: <T extends THREE.Material>(mat: T): T => {
      materials.add(mat);
      return mat;
    },
    trackTex: <T extends THREE.Texture>(tex: T): T => {
      textures.add(tex);
      return tex;
    },
    dispose: (): void => {
      if (disposed) return;
      disposed = true;

      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          geometries.add(obj.geometry);
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) materials.add(m);
          } else if (obj.material) {
            materials.add(obj.material);
          }
        }
      });

      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}

// ============================================================================
// 1. Club Crowd
// ============================================================================

export function createClubCrowd(
  specs: Array<ClubCrowdMemberSpec>,
): {
  group: THREE.Group;
  update: (dt: number, elapsed: number, beatEnergy?: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'ClubCrowd';
  const tracker = createDisposableTracker(group);

  // Shared geometries across all audience silhouettes
  const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.86, 8));
  const pelvisGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.16));
  const torsoShirtGeo = tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.4, 0.16));
  const jacketSideGeo = tracker.trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.18));
  const jacketBackGeo = tracker.trackGeo(new THREE.BoxGeometry(0.35, 0.42, 0.08));
  const neckGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.045, 0.052, 0.09, 8));
  const headGeo = tracker.trackGeo(new THREE.SphereGeometry(0.105, 12, 10));
  const upperArmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.044, 0.038, 0.24, 8));
  const forearmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.036, 0.03, 0.22, 8));
  const handGeo = tracker.trackGeo(new THREE.BoxGeometry(0.044, 0.065, 0.05));
  const hairCapGeo = tracker.trackGeo(new THREE.SphereGeometry(0.112, 12, 10));
  const hairTuftGeo = tracker.trackGeo(new THREE.ConeGeometry(0.034, 0.075, 6));
  const hairBobGeo = tracker.trackGeo(new THREE.CapsuleGeometry(0.034, 0.11, 4, 8));
  const beanieGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.095, 0.115, 0.09, 10));
  const cupGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.034, 0.025, 0.095, 10));

  const sharedDarkPantsMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x181722,
      roughness: 0.88,
      rimColor: 0x9c4892,
      rimStrength: 0.24,
    }),
  );
  const sharedSilhouetteSkinMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x9b796c,
      roughness: 0.74,
      rimColor: 0xb2548e,
      rimStrength: 0.28,
    }),
  );
  const sharedCupMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9964e,
      emissive: new THREE.Color(0x5a2a0c),
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.78,
      roughness: 0.25,
    }),
  );

  interface CrowdRigEntry {
    root: THREE.Group;
    fallbackGroup: THREE.Group;
    torso: THREE.Group;
    head: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    rightElbow: THREE.Group;
    seed: number;
    hasDrink: boolean;
    baseTorsoY: number;
    modelWrapper: THREE.Group | null;
    mixer: THREE.AnimationMixer | null;
    idleAction: THREE.AnimationAction | null;
    swayAction: THREE.AnimationAction | null;
    isFemale: boolean;
    baseModelY: number;
    torsoBone: THREE.Object3D | null;
    neckBone: THREE.Object3D | null;
  }

  const members: CrowdRigEntry[] = [];
  let crowdDisposed = false;

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    const rand = mulberry32(Math.floor(spec.seed * 1000) + i * 37 + 11);
    const scaleJitter = 0.93 + rand() * 0.13;

    const root = new THREE.Group();
    root.name = `CrowdMember_${i}`;
    root.position.set(spec.position[0], spec.position[1], spec.position[2]);
    root.rotation.y = spec.yaw;

    const fallbackGroup = new THREE.Group();
    fallbackGroup.name = 'CrowdFallback';
    fallbackGroup.scale.setScalar(scaleJitter);
    root.add(fallbackGroup);

    const rimTint = i % 2 === 0 ? 0xa84896 : 0x5aa6d6;
    const shirtMat = tracker.trackMat(
      createPainterlyMaterial({
        color: spec.shirtColor,
        roughness: 0.85,
        rimColor: rimTint,
        rimStrength: 0.28,
      }),
    );
    const jacketMat = tracker.trackMat(
      createPainterlyMaterial({
        color: spec.jacketColor,
        roughness: 0.76,
        rimColor: rimTint,
        rimStrength: 0.34,
      }),
    );
    const hairMat = tracker.trackMat(
      createPainterlyMaterial({
        color: spec.hairColor,
        roughness: 0.8,
        rimColor: rimTint,
        rimStrength: 0.26,
      }),
    );

    // Legs & pelvis
    const leftLeg = new THREE.Mesh(legGeo, sharedDarkPantsMat);
    leftLeg.position.set(0.085, 0.43, 0);
    const rightLeg = new THREE.Mesh(legGeo, sharedDarkPantsMat);
    rightLeg.position.set(-0.085, 0.43, 0);
    const pelvis = new THREE.Mesh(pelvisGeo, sharedDarkPantsMat);
    pelvis.position.set(0, 0.86, 0);
    fallbackGroup.add(leftLeg, rightLeg, pelvis);

    // Articulated upper body
    const baseTorsoY = 0.9;
    const torso = new THREE.Group();
    torso.position.set(0, baseTorsoY, 0);
    fallbackGroup.add(torso);

    const shirtMesh = new THREE.Mesh(torsoShirtGeo, shirtMat);
    shirtMesh.position.set(0, 0.21, 0.012);
    const jacketLeft = new THREE.Mesh(jacketSideGeo, jacketMat);
    jacketLeft.position.set(0.125, 0.21, 0);
    const jacketRight = new THREE.Mesh(jacketSideGeo, jacketMat);
    jacketRight.position.set(-0.125, 0.21, 0);
    const jacketBack = new THREE.Mesh(jacketBackGeo, jacketMat);
    jacketBack.position.set(0, 0.21, -0.055);
    const neck = new THREE.Mesh(neckGeo, sharedSilhouetteSkinMat);
    neck.position.set(0, 0.44, 0);
    torso.add(shirtMesh, jacketLeft, jacketRight, jacketBack, neck);

    // Head & varied hair silhouette
    const head = new THREE.Group();
    head.position.set(0, 0.48, 0);
    torso.add(head);

    const headMesh = new THREE.Mesh(headGeo, sharedSilhouetteSkinMat);
    headMesh.position.set(0, 0.1, 0);
    headMesh.scale.set(0.92, 1.05, 0.96);
    head.add(headMesh);

    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.position.set(0, 0.13, -0.016);
    hairCap.scale.set(1.02, 0.96, 1.03);
    head.add(hairCap);

    const hairStyle = Math.floor(rand() * 4);
    if (hairStyle === 0) {
      // Indie spiky tufts
      for (let t = 0; t < 4; t += 1) {
        const tuft = new THREE.Mesh(hairTuftGeo, hairMat);
        tuft.position.set((t - 1.5) * 0.036, 0.205, 0.015 - (t % 2) * 0.03);
        tuft.rotation.set(0.25, 0, (1.5 - t) * 0.22);
        head.add(tuft);
      }
    } else if (hairStyle === 1) {
      // Sleek bob
      const sideL = new THREE.Mesh(hairBobGeo, hairMat);
      sideL.position.set(0.09, 0.075, 0.005);
      sideL.rotation.z = -0.14;
      const sideR = new THREE.Mesh(hairBobGeo, hairMat);
      sideR.position.set(-0.09, 0.075, 0.005);
      sideR.rotation.z = 0.14;
      head.add(sideL, sideR);
    } else if (hairStyle === 2) {
      // Curly crown puffs
      for (const offset of [
        [-0.06, 0.185, 0.02],
        [0.06, 0.185, 0.02],
        [0, 0.205, -0.02],
      ] as const) {
        const puff = new THREE.Mesh(headGeo, hairMat);
        puff.position.set(offset[0], offset[1], offset[2]);
        puff.scale.setScalar(0.5);
        head.add(puff);
      }
    } else {
      // Knit beanie
      const beanie = new THREE.Mesh(beanieGeo, shirtMat);
      beanie.position.set(0, 0.175, -0.015);
      beanie.rotation.x = -0.22;
      head.add(beanie);
    }

    // Left arm (relaxed sway)
    const leftArm = new THREE.Group();
    leftArm.position.set(0.2, 0.39, 0);
    torso.add(leftArm);
    const lUpper = new THREE.Mesh(upperArmGeo, jacketMat);
    lUpper.position.set(0, -0.12, 0);
    const lFore = new THREE.Mesh(forearmGeo, jacketMat);
    lFore.position.set(0, -0.32, 0.03);
    lFore.rotation.x = -0.24;
    leftArm.add(lUpper, lFore);

    // Right arm + elbow (raises drink or pumps gently on beat)
    const rightArm = new THREE.Group();
    rightArm.position.set(-0.2, 0.39, 0);
    torso.add(rightArm);
    const rUpper = new THREE.Mesh(upperArmGeo, jacketMat);
    rUpper.position.set(0, -0.12, 0);
    rightArm.add(rUpper);

    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -0.24, 0);
    rightArm.add(rightElbow);
    const rFore = new THREE.Mesh(forearmGeo, jacketMat);
    rFore.position.set(0, -0.11, 0);
    const rHand = new THREE.Mesh(handGeo, sharedSilhouetteSkinMat);
    rHand.position.set(0, -0.23, 0.01);
    rightElbow.add(rFore, rHand);

    const hasDrink = rand() > 0.42;
    if (hasDrink) {
      const cup = new THREE.Mesh(cupGeo, sharedCupMat);
      cup.position.set(0, -0.245, 0.045);
      cup.rotation.x = 0.25;
      rightElbow.add(cup);
    }

    group.add(root);
    const isFemale = i % 2 === 1;
    const entry: CrowdRigEntry = {
      root,
      fallbackGroup,
      torso,
      head,
      leftArm,
      rightArm,
      rightElbow,
      seed: spec.seed,
      hasDrink,
      baseTorsoY,
      modelWrapper: null,
      mixer: null,
      idleAction: null,
      swayAction: null,
      isFemale,
      baseModelY: 0,
      torsoBone: null,
      neckBone: null,
    };
    members.push(entry);

    const baseHeight = isFemale ? 1.67 : 1.78;
    const targetHeight = baseHeight * (0.96 + rand() * 0.08);
    const modelUrl = isFemale
      ? './models/char_crowd_f.glb'
      : './models/char_crowd_m.glb';
    const animSeedOffset = rand();

    void loadLivingGlb(modelUrl).then((asset) => {
      if (!asset || crowdDisposed) return;

      const clone = SkeletonUtils.clone(asset.scene) as THREE.Group;
      const mixer = new THREE.AnimationMixer(clone);
      let idleAction: THREE.AnimationAction | null = null;
      let swayAction: THREE.AnimationAction | null = null;

      const idleClip =
        THREE.AnimationClip.findByName(asset.animations, 'Idle') ??
        asset.animations[0] ??
        null;
      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.setLoop(THREE.LoopRepeat, Infinity);
        idleAction.enabled = true;
        idleAction.setEffectiveWeight(1);
        idleAction.play();
        idleAction.time = animSeedOffset * Math.max(idleClip.duration, 0.1);
      }

      const swayClip = THREE.AnimationClip.findByName(asset.animations, 'Sway');
      if (swayClip && swayClip !== idleClip) {
        swayAction = mixer.clipAction(swayClip);
        swayAction.setLoop(THREE.LoopRepeat, Infinity);
        swayAction.enabled = true;
        swayAction.setEffectiveWeight(0);
        swayAction.play();
        swayAction.time = animSeedOffset * Math.max(swayClip.duration, 0.1);
      }
      mixer.update(0);

      const wrapper = new THREE.Group();
      wrapper.name = isFemale ? 'CrowdFemaleModel' : 'CrowdMaleModel';
      wrapper.add(clone);
      wrapper.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(wrapper, true);
      if (!bounds.isEmpty()) {
        const size = new THREE.Vector3();
        bounds.getSize(size);
        const scaleFactor = targetHeight / Math.max(size.y, 1e-5);
        wrapper.scale.multiplyScalar(scaleFactor);
        wrapper.updateMatrixWorld(true);

        bounds.setFromObject(wrapper, true);
        const center = new THREE.Vector3();
        bounds.getCenter(center);
        wrapper.position.x -= center.x;
        wrapper.position.z -= center.z;
        if (Number.isFinite(bounds.min.y)) {
          wrapper.position.y -= bounds.min.y;
        }
      }

      // Subtly vary clothing hues while keeping skin, eyes, lashes, and hair untouched.
      const subtleShirtTint = new THREE.Color(0xffffff).lerp(
        new THREE.Color(spec.shirtColor),
        0.32,
      );
      const subtleJacketTint = new THREE.Color(0xffffff).lerp(
        new THREE.Color(spec.jacketColor),
        0.32,
      );

      wrapper.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = false;
        node.receiveShadow = true;
        if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
          node.frustumCulled = false;
        }

        const tintClothingOnly = (mat: THREE.Material): THREE.Material => {
          const cloned = mat.clone();
          if (cloned instanceof THREE.MeshStandardMaterial) {
            const matName = cloned.name;
            const isProtected =
              matName.includes('Skin') ||
              matName.includes('Eye') ||
              matName.includes('Lash') ||
              matName.includes('Hair') ||
              matName.includes('Sole') ||
              matName.includes('Metal');

            if (!isProtected) {
              if (matName.includes('Shirt')) {
                cloned.color.multiply(subtleShirtTint);
              } else if (matName.includes('Jacket')) {
                cloned.color.multiply(subtleJacketTint);
              }
            }
          }
          return cloned;
        };

        node.material = Array.isArray(node.material)
          ? node.material.map(tintClothingOnly)
          : tintClothingOnly(node.material);
      });

      entry.modelWrapper = wrapper;
      entry.mixer = mixer;
      entry.idleAction = idleAction;
      entry.swayAction = swayAction;
      entry.baseModelY = wrapper.position.y;
      entry.torsoBone =
        clone.getObjectByName('mixamorigSpine1') ??
        clone.getObjectByName('mixamorigSpine') ??
        clone.getObjectByName('mixamorig:Spine1') ??
        clone.getObjectByName('mixamorig:Spine') ??
        null;
      entry.neckBone =
        clone.getObjectByName('mixamorigHead') ??
        clone.getObjectByName('mixamorigNeck') ??
        clone.getObjectByName('mixamorig:Head') ??
        clone.getObjectByName('mixamorig:Neck') ??
        null;

      fallbackGroup.visible = false;
      root.add(wrapper);
    });
  }

  let smoothedBeat = 0;

  return {
    group,
    update: (dt: number, elapsed: number, beatEnergy = 0): void => {
      const safeDt = Math.min(Math.max(dt, 0), 0.1);
      const clampedEnergy = THREE.MathUtils.clamp(beatEnergy, 0, 1.5);
      smoothedBeat = safeDt > 0 ? damp(smoothedBeat, clampedEnergy, 10, safeDt) : clampedEnergy;

      const energyBoost = 1 + smoothedBeat * 0.95;

      for (let i = 0; i < members.length; i += 1) {
        const m = members[i];
        const phase = elapsed * 3.55 + m.seed * 6.283;
        const swayPhase = elapsed * 1.75 + m.seed * 4.17;

        const nod = Math.sin(phase) * (0.08 + smoothedBeat * 0.09);
        const sway = Math.sin(swayPhase) * 0.055 * energyBoost;
        const bounce = Math.abs(Math.sin(phase)) * (0.012 + smoothedBeat * 0.022);

        if (m.modelWrapper) {
          if (m.mixer) {
            const rate = 0.72 + smoothedBeat * 0.65;
            const swayWeight = THREE.MathUtils.clamp(
              0.16 + smoothedBeat * 0.64,
              0,
              0.85,
            );
            if (m.idleAction) {
              m.idleAction.enabled = true;
              m.idleAction.paused = false;
              m.idleAction.setEffectiveWeight(m.swayAction ? 1 - swayWeight : 1);
            }
            if (m.swayAction) {
              m.swayAction.enabled = true;
              m.swayAction.paused = false;
              m.swayAction.setEffectiveWeight(swayWeight);
            }
            m.mixer.update(safeDt * rate);
          }

          m.modelWrapper.position.y = m.baseModelY + bounce * 0.55;
          m.modelWrapper.rotation.z = sway * 0.45;
          if (m.torsoBone) {
            m.torsoBone.rotation.x += Math.max(0, nod) * 0.35;
            m.torsoBone.rotation.z += sway * 0.6;
          }
          if (m.neckBone) {
            m.neckBone.rotation.x += nod * 0.7;
          }
          continue;
        }

        m.torso.position.y = m.baseTorsoY + bounce;
        m.torso.rotation.z = sway;
        m.torso.rotation.y = Math.cos(swayPhase * 0.7) * 0.065;
        m.torso.rotation.x = 0.04 + Math.max(0, nod) * 0.25;

        m.head.rotation.x = 0.05 + nod;
        m.head.rotation.y = Math.sin(swayPhase * 0.5) * 0.08;
        m.head.rotation.z = -sway * 0.5;

        m.leftArm.rotation.z = 0.1 + Math.sin(swayPhase) * 0.04;
        m.leftArm.rotation.x = -0.14 + Math.sin(phase + 0.8) * 0.07;

        if (m.hasDrink) {
          const raise = Math.max(0, Math.sin(phase * 0.5 + 0.4)) * smoothedBeat * 0.22;
          m.rightArm.rotation.x = -0.38 - raise;
          m.rightArm.rotation.z = -0.12 - sway * 0.4;
          m.rightElbow.rotation.x = -1.18 - raise * 0.45 + Math.sin(phase) * 0.06;
        } else {
          const pump = Math.sin(phase) * (0.1 + smoothedBeat * 0.22);
          m.rightArm.rotation.x = -0.32 - smoothedBeat * 0.35 + pump;
          m.rightArm.rotation.z = -0.14;
          m.rightElbow.rotation.x = -0.92 - smoothedBeat * 0.32 + pump * 0.5;
        }
      }
    },
    dispose: (): void => {
      crowdDisposed = true;
      for (const m of members) {
        if (m.mixer) {
          m.mixer.stopAllAction();
          m.mixer.uncacheRoot(m.mixer.getRoot());
        }
        if (m.modelWrapper) {
          m.root.remove(m.modelWrapper);
          m.modelWrapper.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              if (Array.isArray(obj.material)) {
                for (const mat of obj.material) mat.dispose();
              } else if (obj.material) {
                obj.material.dispose();
              }
            }
          });
          m.modelWrapper = null;
        }
      }
      tracker.dispose();
    },
  };
}

// ============================================================================
// 2. Gliding Birds
// ============================================================================

export function createGlidingBirds(opts: GlidingBirdsOptions): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'GlidingBirds';
  const tracker = createDisposableTracker(group);

  const count = Math.max(1, Math.floor(opts.count));
  const baseSpeed = opts.speed ?? 0.32;

  const bodyGeo = tracker.trackGeo(new THREE.ConeGeometry(0.055, 0.36, 7));
  bodyGeo.rotateX(Math.PI / 2);

  const tailGeo = tracker.trackGeo(new THREE.ConeGeometry(0.085, 0.18, 4));
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.scale(1.1, 0.22, 1);

  // Swept inner wing (+X = left wing) & outer wingtip
  const innerWingGeo = tracker.trackGeo(new THREE.BufferGeometry());
  innerWingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, 0.07,
        0.34, 0, 0.02,
        0.34, 0, -0.09,
        0, 0, -0.09,
      ]),
      3,
    ),
  );
  innerWingGeo.setIndex([0, 1, 2, 0, 2, 3]);
  innerWingGeo.computeVertexNormals();

  const outerWingGeo = tracker.trackGeo(new THREE.BufferGeometry());
  outerWingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, 0.055,
        0.36, 0, -0.08,
        0.24, 0, -0.14,
        0, 0, -0.055,
      ]),
      3,
    ),
  );
  outerWingGeo.setIndex([0, 1, 2, 0, 2, 3]);
  outerWingGeo.computeVertexNormals();

  const birdMat = tracker.trackMat(
    createPainterlyMaterial({
      color: opts.color,
      roughness: 0.74,
      rimColor: 0xffd2a0,
      rimStrength: 0.26,
      side: THREE.DoubleSide,
    }),
  );

  interface BirdEntry {
    root: THREE.Group;
    leftInner: THREE.Group;
    leftOuter: THREE.Group;
    rightInner: THREE.Group;
    rightOuter: THREE.Group;
    radiusX: number;
    radiusZ: number;
    baseHeight: number;
    angularSpeed: number;
    phase: number;
    flapRate: number;
    flapOffset: number;
    direction: number;
  }

  const birds: BirdEntry[] = [];
  const rand = mulberry32(count * 101 + Math.round(opts.radius * 13));

  for (let i = 0; i < count; i += 1) {
    const birdRoot = new THREE.Group();
    birdRoot.name = `Bird_${i}`;
    birdRoot.scale.setScalar(0.85 + rand() * 0.35);

    const body = new THREE.Mesh(bodyGeo, birdMat);
    const tail = new THREE.Mesh(tailGeo, birdMat);
    tail.position.set(0, 0.005, -0.2);
    birdRoot.add(body, tail);

    const leftInner = new THREE.Group();
    leftInner.position.set(0.03, 0.015, 0.02);
    leftInner.add(new THREE.Mesh(innerWingGeo, birdMat));

    const leftOuter = new THREE.Group();
    leftOuter.position.set(0.33, 0, -0.03);
    leftOuter.add(new THREE.Mesh(outerWingGeo, birdMat));
    leftInner.add(leftOuter);

    const rightInner = new THREE.Group();
    rightInner.position.set(-0.03, 0.015, 0.02);
    const rightInnerMesh = new THREE.Mesh(innerWingGeo, birdMat);
    rightInnerMesh.scale.x = -1;
    rightInner.add(rightInnerMesh);

    const rightOuter = new THREE.Group();
    rightOuter.position.set(-0.33, 0, -0.03);
    const rightOuterMesh = new THREE.Mesh(outerWingGeo, birdMat);
    rightOuterMesh.scale.x = -1;
    rightOuter.add(rightOuterMesh);
    rightInner.add(rightOuter);

    birdRoot.add(leftInner, rightInner);
    group.add(birdRoot);

    birds.push({
      root: birdRoot,
      leftInner,
      leftOuter,
      rightInner,
      rightOuter,
      radiusX: opts.radius * (0.76 + rand() * 0.44),
      radiusZ: opts.radius * (0.74 + rand() * 0.46),
      baseHeight: opts.height + (rand() - 0.35) * 3.2,
      angularSpeed: baseSpeed * (0.82 + rand() * 0.36),
      phase: (i / count) * Math.PI * 2 + rand() * 0.8,
      flapRate: 6.8 + rand() * 2.4,
      flapOffset: rand() * Math.PI * 2,
      direction: i % 3 === 0 ? -1 : 1,
    });
  }

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      const [cx, cy, cz] = opts.center;

      for (let i = 0; i < birds.length; i += 1) {
        const b = birds[i];
        const theta = elapsed * b.angularSpeed * b.direction + b.phase;
        const thermalLift = Math.sin(elapsed * 0.45 + b.flapOffset) * 0.65;

        const x = cx + Math.cos(theta) * b.radiusX;
        const z = cz + Math.sin(theta) * b.radiusZ;
        const y = cy + b.baseHeight + thermalLift;

        // Tangent velocity for heading
        const vx = -Math.sin(theta) * b.radiusX * b.direction;
        const vz = Math.cos(theta) * b.radiusZ * b.direction;

        b.root.position.set(x, y, z);
        b.root.rotation.order = 'YXZ';
        b.root.rotation.y = Math.atan2(vx, vz);
        b.root.rotation.z = -0.26 * b.direction + Math.sin(elapsed * 0.9 + b.phase) * 0.06;
        b.root.rotation.x = Math.cos(elapsed * 0.45 + b.flapOffset) * -0.07;

        // Alternate smoothly between active wing-flapping bursts and V-dihedral gliding
        const glideCycle = (elapsed * 0.24 + b.flapOffset) % 1;
        const flapEnvelope =
          glideCycle < 0.42
            ? Math.sin((glideCycle / 0.42) * Math.PI)
            : 0;

        const flapWave = Math.sin(elapsed * b.flapRate + b.flapOffset);
        const outerLagWave = Math.sin(elapsed * b.flapRate + b.flapOffset - 0.65);

        const dihedralBase = 0.16;
        const innerAngle = dihedralBase + flapEnvelope * flapWave * 0.56;
        const outerAngle = -0.08 + flapEnvelope * outerLagWave * 0.52;

        b.leftInner.rotation.z = innerAngle;
        b.leftOuter.rotation.z = outerAngle;
        b.rightInner.rotation.z = -innerAngle;
        b.rightOuter.rotation.z = -outerAngle;
      }
    },
    dispose: tracker.dispose,
  };
}

// ============================================================================
// 3. Moored Skiff
// ============================================================================

function createWeatheredBoatWoodTexture(): THREE.Texture {
  const size = 256;
  const created = tryCreateCanvas(size, size);
  if (!created) {
    return createSolidFallbackTexture(108, 86, 68);
  }
  const { canvas, ctx } = created;
  const rand = mulberry32(4217);

  ctx.fillStyle = '#6c5643';
  ctx.fillRect(0, 0, size, size);

  const plankH = size / 6;
  for (let p = 0; p < 6; p += 1) {
    const y0 = p * plankH;
    ctx.fillStyle = p % 2 === 0 ? '#78614c' : '#5e4b3a';
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, y0, size, plankH - 2);

    for (let g = 0; g < 14; g += 1) {
      ctx.strokeStyle = rand() > 0.4 ? '#423327' : '#967c63';
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.2;
      const gy = y0 + 4 + rand() * (plankH - 8);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(size, gy + (rand() - 0.5) * 4);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#2c221a';
    ctx.fillRect(0, y0, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createMooredSkiff(position: [number, number, number]): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'MooredSkiff';
  group.position.set(position[0], position[1], position[2]);
  const tracker = createDisposableTracker(group);

  const woodTex = tracker.trackTex(createWeatheredBoatWoodTexture());
  const hullWoodMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0xd0c2b2,
      customTexture: woodTex,
      roughness: 0.84,
      rimColor: 0x8db2cc,
      rimStrength: 0.28,
    }),
  );
  const paintedTrimMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x3f5e72,
      roughness: 0.78,
      rimColor: 0x9ac0d8,
      rimStrength: 0.3,
    }),
  );
  const oarWoodMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x8e6b4a,
      roughness: 0.76,
      rimColor: 0x8db2cc,
      rimStrength: 0.24,
    }),
  );
  const ropeMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0xb09f7e,
      roughness: 0.92,
      rimColor: 0x88a4bd,
      rimStrength: 0.18,
    }),
  );
  const metalMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x454a50,
      roughness: 0.48,
      metalness: 0.45,
      rimColor: 0xa2b8cc,
      rimStrength: 0.24,
    }),
  );

  // Floating hull pivot so rope anchor on pier side stays grounded while boat rocks
  const hullPivot = new THREE.Group();
  hullPivot.name = 'SkiffHull';
  group.add(hullPivot);

  // Sculpted plank hull built from keel, bottom floor, tapered port/starboard sides & transom
  const bottomGeo = tracker.trackGeo(new THREE.BoxGeometry(0.76, 0.06, 2.05));
  const bottomMesh = new THREE.Mesh(bottomGeo, hullWoodMat);
  bottomMesh.position.set(0, 0.02, -0.08);
  hullPivot.add(bottomMesh);

  // Bow tapered bottom wedge
  const bowFloorGeo = tracker.trackGeo(new THREE.ConeGeometry(0.42, 0.82, 4));
  bowFloorGeo.rotateY(Math.PI / 4);
  bowFloorGeo.rotateX(Math.PI / 2);
  bowFloorGeo.scale(1.22, 0.12, 1);
  const bowFloor = new THREE.Mesh(bowFloorGeo, hullWoodMat);
  bowFloor.position.set(0, 0.05, 1.12);
  hullPivot.add(bowFloor);

  // Side strakes (angled outward like a classic lapstrake skiff)
  const sideStrakeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.055, 0.44, 2.08));
  const trimStrakeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.065, 0.11, 2.1));
  const bowPlankGeo = tracker.trackGeo(new THREE.BoxGeometry(0.055, 0.45, 0.84));
  const bowTrimGeo = tracker.trackGeo(new THREE.BoxGeometry(0.064, 0.11, 0.85));

  for (const side of [-1, 1] as const) {
    const strake = new THREE.Mesh(sideStrakeGeo, hullWoodMat);
    strake.position.set(side * 0.44, 0.22, -0.06);
    strake.rotation.z = side * -0.22;
    hullPivot.add(strake);

    const trim = new THREE.Mesh(trimStrakeGeo, paintedTrimMat);
    trim.position.set(side * 0.49, 0.39, -0.06);
    trim.rotation.z = side * -0.22;
    hullPivot.add(trim);

    const bowPlank = new THREE.Mesh(bowPlankGeo, hullWoodMat);
    bowPlank.position.set(side * 0.24, 0.24, 1.24);
    bowPlank.rotation.set(0.06, side * -0.49, side * -0.2);
    hullPivot.add(bowPlank);

    const bowTrim = new THREE.Mesh(bowTrimGeo, paintedTrimMat);
    bowTrim.position.set(side * 0.28, 0.41, 1.24);
    bowTrim.rotation.set(0.06, side * -0.49, side * -0.2);
    hullPivot.add(bowTrim);
  }

  // Stern transom & bow stem post
  const transom = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.92, 0.44, 0.065)), paintedTrimMat);
  transom.position.set(0, 0.22, -1.08);
  transom.rotation.x = -0.14;
  hullPivot.add(transom);

  const bowStem = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.48, 0.1)), hullWoodMat);
  bowStem.position.set(0, 0.26, 1.59);
  bowStem.rotation.x = 0.24;
  hullPivot.add(bowStem);

  // Rib frames & thwart benches
  const ribGeo = tracker.trackGeo(new THREE.BoxGeometry(0.76, 0.04, 0.05));
  for (const rz of [-0.68, -0.2, 0.28, 0.74]) {
    const rib = new THREE.Mesh(ribGeo, hullWoodMat);
    rib.position.set(0, 0.06, rz);
    hullPivot.add(rib);
  }

  const thwartGeo = tracker.trackGeo(new THREE.BoxGeometry(0.86, 0.045, 0.22));
  for (const tz of [-0.46, 0.34]) {
    const thwart = new THREE.Mesh(thwartGeo, hullWoodMat);
    thwart.position.set(0, 0.31, tz);
    hullPivot.add(thwart);
  }

  const bowSeat = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.56, 0.045, 0.34)), hullWoodMat);
  bowSeat.position.set(0, 0.32, 1.05);
  hullPivot.add(bowSeat);

  // Oarlocks
  const oarlockGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 8));
  for (const side of [-1, 1] as const) {
    const lock = new THREE.Mesh(oarlockGeo, metalMat);
    lock.position.set(side * 0.5, 0.47, 0.08);
    hullPivot.add(lock);
  }

  // Pair of wooden oars resting diagonally inside the skiff
  const oarShaftGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 1.75, 8));
  const oarBladeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.11, 0.016, 0.46));
  const oarCollarGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8));

  for (const side of [-1, 1] as const) {
    const oar = new THREE.Group();
    oar.position.set(side * 0.2, 0.35, -0.1);
    oar.rotation.set(0.04, side * 0.08, side * 0.06);

    const shaft = new THREE.Mesh(oarShaftGeo, oarWoodMat);
    shaft.rotation.x = Math.PI / 2;
    const collar = new THREE.Mesh(oarCollarGeo, metalMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.24;
    const blade = new THREE.Mesh(oarBladeGeo, paintedTrimMat);
    blade.position.z = -0.84;

    oar.add(shaft, collar, blade);
    hullPivot.add(oar);
  }

  // Bow iron ring + sagging mooring rope extending toward pier
  const bowRing = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(0.042, 0.01, 8, 14)), metalMat);
  bowRing.position.set(0, 0.41, 1.66);
  bowRing.rotation.y = Math.PI / 2;
  hullPivot.add(bowRing);

  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.4, 1.67),
    new THREE.Vector3(0.18, 0.14, 2.25),
    new THREE.Vector3(0.45, 0.12, 2.85),
    new THREE.Vector3(0.68, 0.58, 3.38),
  ]);
  const ropeMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.TubeGeometry(ropeCurve, 16, 0.017, 6, false)),
    ropeMat,
  );
  hullPivot.add(ropeMesh);

  hullPivot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      // Multi-frequency ocean swell matching shaders.ts wave cadence
      const heave =
        Math.sin(elapsed * 1.15) * 0.075 +
        Math.sin(elapsed * 1.65 + 0.8) * 0.035;
      const pitch =
        Math.cos(elapsed * 1.15 + 0.35) * 0.048 +
        Math.sin(elapsed * 1.9) * 0.018;
      const roll =
        Math.sin(elapsed * 1.38 + 1.1) * 0.062 +
        Math.cos(elapsed * 2.15) * 0.022;
      const yawDrift = Math.sin(elapsed * 0.42) * 0.045;

      hullPivot.position.y = heave;
      hullPivot.rotation.set(pitch, yawDrift, roll);
    },
    dispose: tracker.dispose,
  };
}

// ============================================================================
// 4. Rain Splash Ripples
// ============================================================================

export function createRainSplashRipples(
  bounds: RainRippleBounds,
  count = 28,
): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'RainSplashRipples';
  const tracker = createDisposableTracker(group);

  const rippleCount = Math.max(1, Math.floor(count));
  const outerRingGeo = tracker.trackGeo(new THREE.RingGeometry(0.76, 1.0, 24));
  outerRingGeo.rotateX(-Math.PI / 2);

  const innerRingGeo = tracker.trackGeo(new THREE.RingGeometry(0.38, 0.5, 20));
  innerRingGeo.rotateX(-Math.PI / 2);

  interface RippleSlot {
    container: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
    innerMat: THREE.MeshBasicMaterial;
    period: number;
    phase: number;
    maxRadius: number;
    spots: Array<[number, number]>;
  }

  const slots: RippleSlot[] = [];
  const spanX = Math.max(0.2, bounds.maxX - bounds.minX);
  const spanZ = Math.max(0.2, bounds.maxZ - bounds.minZ);
  const rand = mulberry32(rippleCount * 73 + Math.round(bounds.y * 100));

  for (let i = 0; i < rippleCount; i += 1) {
    const container = new THREE.Group();
    container.position.y = bounds.y + 0.008;

    const outerMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xcbe2f8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const innerMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6f2ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );

    const outerMesh = new THREE.Mesh(outerRingGeo, outerMat);
    const innerMesh = new THREE.Mesh(innerRingGeo, innerMat);
    container.add(outerMesh, innerMesh);
    group.add(container);

    const spots: Array<[number, number]> = [];
    for (let s = 0; s < 3; s += 1) {
      spots.push([
        bounds.minX + rand() * spanX,
        bounds.minZ + rand() * spanZ,
      ]);
    }

    slots.push({
      container,
      outerMat,
      innerMat,
      period: 1.05 + rand() * 0.8,
      phase: rand() * 2.0,
      maxRadius: 0.24 + rand() * 0.26,
      spots,
    });
  }

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      for (let i = 0; i < slots.length; i += 1) {
        const slot = slots[i];
        const cycleTime = elapsed + slot.phase;
        const cycleIndex = Math.max(0, Math.floor(cycleTime / slot.period));
        const progress = (cycleTime % slot.period) / slot.period;

        const spot = slot.spots[cycleIndex % slot.spots.length];
        slot.container.position.x = spot[0];
        slot.container.position.z = spot[1];

        const eased = 1 - Math.pow(1 - progress, 2.2);
        const radius = THREE.MathUtils.lerp(0.04, slot.maxRadius, eased);
        slot.container.scale.setScalar(radius);

        const fadeIn = THREE.MathUtils.smoothstep(progress, 0, 0.14);
        const fadeOut = Math.pow(Math.max(0, 1 - progress), 1.55);
        const alpha = fadeIn * fadeOut;

        slot.outerMat.opacity = alpha * 0.46;
        slot.innerMat.opacity = alpha * 0.3;
      }
    },
    dispose: tracker.dispose,
  };
}

// ============================================================================
// 5. Fluttering Curtains
// ============================================================================

export function createFlutteringCurtains(
  position: [number, number, number],
  width = 1.6,
  height = 2.1,
): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'FlutteringCurtains';
  group.position.set(position[0], position[1], position[2]);
  const tracker = createDisposableTracker(group);

  // Curtain rod & brass finials at top
  const rodMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x3b2c22,
      roughness: 0.52,
      metalness: 0.32,
      rimColor: 0xffc784,
      rimStrength: 0.24,
    }),
  );
  const rodGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.016, 0.016, width + 0.28, 10));
  rodGeo.rotateZ(Math.PI / 2);
  const rodMesh = new THREE.Mesh(rodGeo, rodMat);
  rodMesh.position.set(0, height * 0.5 + 0.03, 0);
  group.add(rodMesh);

  const finialGeo = tracker.trackGeo(new THREE.SphereGeometry(0.032, 10, 8));
  for (const side of [-1, 1] as const) {
    const finial = new THREE.Mesh(finialGeo, rodMat);
    finial.position.set(side * (width * 0.5 + 0.15), height * 0.5 + 0.03, 0);
    group.add(finial);
  }

  // Sheer cream/amber fabric material
  const curtainMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4e3c3,
      emissive: new THREE.Color(0x6e4722),
      emissiveIntensity: 0.18,
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const panelW = width * 0.46;
  const segX = 10;
  const segY = 18;

  interface CurtainPanel {
    mesh: THREE.Mesh;
    geometry: THREE.PlaneGeometry;
    restPos: Float32Array;
    side: -1 | 1;
  }

  const panels: CurtainPanel[] = [];

  for (const side of [-1, 1] as const) {
    const geo = tracker.trackGeo(new THREE.PlaneGeometry(panelW, height, segX, segY));
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    // Bake subtle natural vertical pleats into the rest geometry
    for (let idx = 0; idx < arr.length; idx += 3) {
      const vx = arr[idx];
      const u = vx / panelW + 0.5;
      arr[idx + 2] += Math.sin(u * Math.PI * 5) * 0.025;
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();

    const restPos = new Float32Array(arr);
    const mesh = new THREE.Mesh(geo, curtainMat);
    mesh.position.set(side * (width * 0.27), 0, 0);
    group.add(mesh);

    // Subtle brass rings along top edge
    const ringGeo = tracker.trackGeo(new THREE.TorusGeometry(0.024, 0.005, 6, 12));
    for (let r = 0; r < 4; r += 1) {
      const ring = new THREE.Mesh(ringGeo, rodMat);
      const rx = side * (width * 0.27) + (r / 3 - 0.5) * (panelW * 0.82);
      ring.position.set(rx, height * 0.5 + 0.025, 0);
      ring.rotation.y = Math.PI / 2;
      group.add(ring);
    }

    panels.push({ mesh, geometry: geo, restPos, side });
  }

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      const gust = 0.65 + 0.35 * Math.sin(elapsed * 0.55);

      for (let p = 0; p < panels.length; p += 1) {
        const panel = panels[p];
        const posAttr = panel.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const rest = panel.restPos;
        const phaseOffset = panel.side * 0.85;

        for (let idx = 0; idx < arr.length; idx += 3) {
          const rx = rest[idx];
          const ry = rest[idx + 1];
          const rz = rest[idx + 2];

          // 0 at top rod, 1 at bottom hem
          const hangFactor = THREE.MathUtils.clamp((height * 0.5 - ry) / height, 0, 1);
          const billowWeight = Math.pow(hangFactor, 1.35);

          const waveA = Math.sin(elapsed * 1.45 - hangFactor * 2.8 + rx * 2.4 + phaseOffset);
          const waveB = Math.cos(elapsed * 2.35 - hangFactor * 4.1 + rx * 4.2 - phaseOffset);
          const breezePush =
            (0.065 * gust + waveA * 0.085 + waveB * 0.028) * billowWeight;

          arr[idx] = rx + Math.sin(elapsed * 1.1 + hangFactor * 2.2 + phaseOffset) * 0.022 * billowWeight;
          arr[idx + 1] = ry + Math.abs(breezePush) * 0.08;
          arr[idx + 2] = rz + breezePush;
        }

        posAttr.needsUpdate = true;
        panel.geometry.computeVertexNormals();
      }
    },
    dispose: tracker.dispose,
  };
}

// ============================================================================
// 6. Floating Memory Pages
// ============================================================================

function createMemorySheetTexture(variant: 'sketch' | 'lyrics' | 'vinyl'): THREE.Texture {
  const size = 256;
  const created = tryCreateCanvas(size, size);
  if (!created) {
    return variant === 'vinyl'
      ? createSolidFallbackTexture(36, 30, 42)
      : createSolidFallbackTexture(232, 222, 202);
  }
  const { canvas, ctx } = created;
  const rand = mulberry32(variant === 'sketch' ? 911 : variant === 'lyrics' ? 1987 : 3133);

  if (variant === 'vinyl') {
    ctx.fillStyle = '#25212d';
    ctx.fillRect(0, 0, size, size);

    // Worn ring-wear circle on sleeve
    ctx.strokeStyle = 'rgba(218, 206, 188, 0.22)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, size * 0.4, 0, Math.PI * 2);
    ctx.stroke();

    // Diagonal zine accent stripe
    ctx.fillStyle = '#9c3648';
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.18);
    ctx.lineTo(size, size * 0.08);
    ctx.lineTo(size, size * 0.28);
    ctx.lineTo(0, size * 0.38);
    ctx.closePath();
    ctx.fill();

    // Inner waveform emblem
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#efe2c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 28; x <= size - 28; x += 6) {
      const y = size * 0.62 + Math.sin(x * 0.1) * 18 + Math.cos(x * 0.25) * 9;
      if (x === 28) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else {
    // Aged sketchbook / notebook paper
    ctx.fillStyle = '#e8dec9';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(176, 148, 114, 0.16)';
    for (let i = 0; i < 14; i += 1) {
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 14 + rand() * 32, 0, Math.PI * 2);
      ctx.fill();
    }

    if (variant === 'sketch') {
      // Expressive charcoal wing/silhouette strokes
      ctx.strokeStyle = '#1f1c20';
      ctx.lineCap = 'round';
      for (let s = 0; s < 16; s += 1) {
        ctx.globalAlpha = 0.45 + rand() * 0.4;
        ctx.lineWidth = 2 + rand() * 4;
        ctx.beginPath();
        const sx = size * 0.22 + rand() * size * 0.15;
        const sy = size * 0.25 + s * 8;
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(size * 0.55, sy - 26 + rand() * 30, size * 0.82, sy + 14);
        ctx.stroke();
      }
    } else {
      // Notebook rules & handwritten lyric squiggles
      ctx.strokeStyle = 'rgba(98, 128, 168, 0.45)';
      ctx.lineWidth = 1.5;
      for (let y = 32; y < size - 20; y += 22) {
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(size - 16, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#242026';
      ctx.lineWidth = 2.2;
      for (let y = 29; y < size - 32; y += 22) {
        if (rand() < 0.22) continue;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        const lineLen = size * (0.35 + rand() * 0.45);
        ctx.moveTo(28, y);
        for (let x = 36; x < lineLen; x += 12) {
          ctx.lineTo(x, y + (rand() - 0.5) * 6);
        }
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFloatingMemoryPages(
  count: number,
  bounds: FloatingMemoryBounds,
): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'FloatingMemoryPages';
  const tracker = createDisposableTracker(group);

  const sketchTex = tracker.trackTex(createMemorySheetTexture('sketch'));
  const lyricsTex = tracker.trackTex(createMemorySheetTexture('lyrics'));
  const vinylTex = tracker.trackTex(createMemorySheetTexture('vinyl'));

  const sketchMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0xffffff,
      customTexture: sketchTex,
      roughness: 0.9,
      rimColor: 0x9fc4e8,
      rimStrength: 0.34,
      side: THREE.DoubleSide,
    }),
  );
  const lyricsMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0xffffff,
      customTexture: lyricsTex,
      roughness: 0.9,
      rimColor: 0xffce98,
      rimStrength: 0.32,
      side: THREE.DoubleSide,
    }),
  );
  const vinylSleeveMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0xffffff,
      customTexture: vinylTex,
      roughness: 0.76,
      rimColor: 0xb298e8,
      rimStrength: 0.38,
    }),
  );
  const vinylDiscMat = tracker.trackMat(
    createPainterlyMaterial({
      color: 0x15141a,
      roughness: 0.35,
      rimColor: 0xa0c8f0,
      rimStrength: 0.4,
    }),
  );

  // Gently curled sketchbook sheet geometry
  const sheetGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.32, 0.42, 4, 4));
  const sheetPos = sheetGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sheetPos.count; i += 1) {
    const x = sheetPos.getX(i);
    const y = sheetPos.getY(i);
    sheetPos.setZ(i, Math.sin(x * 7.5 + y * 3.2) * 0.024);
  }
  sheetPos.needsUpdate = true;
  sheetGeo.computeVertexNormals();

  const sleeveGeo = tracker.trackGeo(new THREE.BoxGeometry(0.34, 0.34, 0.01));
  const discGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.004, 18));
  discGeo.rotateX(Math.PI / 2);

  interface MemoryItem {
    node: THREE.Object3D;
    baseX: number;
    baseY: number;
    baseZ: number;
    driftSpeedY: number;
    swayAmpX: number;
    swayAmpZ: number;
    freqX: number;
    freqZ: number;
    rotSpeed: [number, number, number];
    phase: number;
  }

  const items: MemoryItem[] = [];
  const itemCount = Math.max(1, Math.floor(count));
  const spanX = Math.max(0.5, bounds.maxX - bounds.minX);
  const spanY = Math.max(0.5, bounds.maxY - bounds.minY);
  const spanZ = Math.max(0.5, bounds.maxZ - bounds.minZ);
  const rand = mulberry32(itemCount * 53 + 701);

  for (let i = 0; i < itemCount; i += 1) {
    const isVinyl = i % 3 === 2;
    let node: THREE.Object3D;

    if (isVinyl) {
      const sleeveGroup = new THREE.Group();
      const sleeve = new THREE.Mesh(sleeveGeo, vinylSleeveMat);
      const disc = new THREE.Mesh(discGeo, vinylDiscMat);
      disc.position.set(0.075, 0.01, -0.001);
      sleeveGroup.add(sleeve, disc);
      node = sleeveGroup;
    } else {
      node = new THREE.Mesh(sheetGeo, i % 2 === 0 ? sketchMat : lyricsMat);
    }

    const scale = 0.82 + rand() * 0.42;
    node.scale.setScalar(scale);
    group.add(node);

    items.push({
      node,
      baseX: bounds.minX + rand() * spanX,
      baseY: rand() * spanY,
      baseZ: bounds.minZ + rand() * spanZ,
      driftSpeedY: 0.14 + rand() * 0.18,
      swayAmpX: 0.28 + rand() * 0.45,
      swayAmpZ: 0.25 + rand() * 0.42,
      freqX: 0.32 + rand() * 0.36,
      freqZ: 0.26 + rand() * 0.32,
      rotSpeed: [
        (rand() - 0.5) * 0.48,
        (rand() - 0.5) * 0.56,
        (rand() - 0.5) * 0.42,
      ],
      phase: rand() * Math.PI * 2,
    });
  }

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        const yWrapped = (it.baseY + elapsed * it.driftSpeedY) % spanY;
        const y = bounds.minY + yWrapped;

        // Smooth edge scale-fade near top/bottom bounds so pages loop seamlessly
        const edgeDist = Math.min(yWrapped, spanY - yWrapped);
        const edgeFade = THREE.MathUtils.smoothstep(edgeDist, 0, Math.min(0.65, spanY * 0.2));

        const x = THREE.MathUtils.clamp(
          it.baseX + Math.sin(elapsed * it.freqX + it.phase) * it.swayAmpX,
          bounds.minX,
          bounds.maxX,
        );
        const z = THREE.MathUtils.clamp(
          it.baseZ + Math.cos(elapsed * it.freqZ + it.phase * 1.3) * it.swayAmpZ,
          bounds.minZ,
          bounds.maxZ,
        );

        it.node.position.set(x, y, z);
        it.node.scale.setScalar(0.88 * (0.2 + 0.8 * edgeFade));
        it.node.rotation.set(
          it.phase + elapsed * it.rotSpeed[0],
          it.phase * 0.7 + elapsed * it.rotSpeed[1],
          it.phase * 1.3 + elapsed * it.rotSpeed[2],
        );
      }
    },
    dispose: tracker.dispose,
  };
}

// ============================================================================
// 7. Distant Traffic Headlights
// ============================================================================

export function createDistantTrafficHeadlights(
  zPos: number,
  xSpan: number,
): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'DistantTrafficHeadlights';
  group.position.set(0, 0, zPos);
  const tracker = createDisposableTracker(group);

  const sweepRig = new THREE.Group();
  sweepRig.name = 'PassingCarLightSweep';
  group.add(sweepRig);

  const roadGlowTex = makeRoadGlowTexture();
  if (roadGlowTex) tracker.trackTex(roadGlowTex);

  const roadPoolMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd28a,
      map: roadGlowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const poolGeo = tracker.trackGeo(new THREE.CircleGeometry(3.8, 24));
  poolGeo.rotateX(-Math.PI / 2);

  const roadPool = new THREE.Mesh(poolGeo, roadPoolMat);
  roadPool.position.set(2.8, 0.03, 0);
  roadPool.scale.set(1.55, 1, 0.74);
  sweepRig.add(roadPool);

  const sweepLight = new THREE.PointLight(0xffcb82, 0, 16, 1.65);
  sweepLight.position.set(1.6, 0.9, 0);
  sweepRig.add(sweepLight);

  const cyclePeriod = 9.0;
  const passDuration = 4.3;

  return {
    group,
    update: (_dt: number, elapsed: number): void => {
      const cycleIndex = Math.floor(elapsed / cyclePeriod);
      const cycleTime = elapsed % cyclePeriod;

      if (cycleTime > passDuration) {
        sweepRig.visible = false;
        sweepLight.intensity = 0;
        roadPoolMat.opacity = 0;
        return;
      }

      sweepRig.visible = true;
      const progress = cycleTime / passDuration;
      const dir = cycleIndex % 2 === 0 ? 1 : -1;
      const halfSpan = xSpan * 0.5;

      const x = THREE.MathUtils.lerp(-halfSpan * dir, halfSpan * dir, progress);
      sweepRig.position.set(x, 0, dir > 0 ? -0.6 : 0.6);
      sweepRig.rotation.y = dir > 0 ? 0 : Math.PI;

      // Soft edge fade as headlight sweep washes across the distant autumn treeline
      const fadeIn = THREE.MathUtils.smoothstep(progress, 0, 0.22);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(progress, 0.78, 1.0);
      const visibility = fadeIn * fadeOut;

      roadPoolMat.opacity = 0.22 * visibility;
      sweepLight.intensity = 1.8 * visibility;
    },
    dispose: tracker.dispose,
  };
}
