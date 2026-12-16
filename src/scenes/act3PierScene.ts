import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type {
  AABB,
  CharacterRig,
  HotspotAnchor,
  SceneBuilderResult,
  StoryState,
  Vec3,
} from '../types';
import { getTexture, type PainterlyTextureId } from '../art/textures';
import {
  createEmissiveGlowMaterial,
  createGodRayCone,
  createPainterlyMaterial,
  createWaterMesh,
} from '../art/shaders';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import { createBenchOrCrate, createLighthouse, createPayphoneBooth } from '../art/props';
import { createVintageVan } from '../art/vehicles';
import { loadGltfProp } from '../art/modelLoader';
import {
  createGlidingBirds,
  createMooredSkiff,
  createRainSplashRipples,
} from '../art/livingWorld';

function makeBumperStickerTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#efe5ce';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#1d3238';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);

  ctx.fillStyle = '#18262b';
  ctx.font = 'bold 17px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TRUST ANALOG,', 128, 22);
  ctx.fillStyle = '#992b24';
  ctx.fillText('NOT LANDLORDS', 128, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCoastalSignTexture(
  topLine: string,
  bottomLine: string,
  bgHex: string,
  fgHex: string,
  accentHex: string,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topLine, 256, 56);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.fillText(bottomLine, 256, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeInitialsPlaqueTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#4e392a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#241811';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#e8dcc6';
  ctx.font = 'italic bold 36px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M + P + E', 128, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: THREE.MathUtils.lerp(a.x, b.x, t),
    y: THREE.MathUtils.lerp(a.y, b.y, t),
    z: THREE.MathUtils.lerp(a.z, b.z, t),
  };
}

const rawGlbCache = new Map<string, Promise<THREE.Group | null>>();
let sharedGlbLoader: GLTFLoader | null = null;

function getRawGlbLoader(): GLTFLoader {
  if (!sharedGlbLoader) {
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./draco/');
    loader.setDRACOLoader(dracoLoader);
    sharedGlbLoader = loader;
  }
  return sharedGlbLoader;
}

function loadRawGlb(url: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const cached = rawGlbCache.get(url);
  if (cached) return cached;

  const promise = getRawGlbLoader()
    .loadAsync(url)
    .then((gltf) => gltf.scene ?? new THREE.Group())
    .catch(() => null);
  rawGlbCache.set(url, promise);
  return promise;
}

interface CloneGlbNormalizedOptions {
  targetHeight?: number;
  centerXZ?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  sharedTextures?: Set<THREE.Texture>;
}

function cloneGlbNormalized(
  template: THREE.Group,
  opts: CloneGlbNormalizedOptions = {},
): THREE.Group {
  const instance = template.clone(true);
  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;

  instance.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (node.geometry) {
        node.geometry = node.geometry.clone();
      }
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => {
          const cloned = m.clone();
          if (opts.sharedTextures) {
            for (const val of Object.values(cloned as unknown as Record<string, unknown>)) {
              if (val && typeof val === 'object' && 'isTexture' in val) {
                opts.sharedTextures.add(val as THREE.Texture);
              }
            }
          }
          return cloned;
        });
      } else if (node.material) {
        const cloned = node.material.clone();
        if (opts.sharedTextures) {
          for (const val of Object.values(cloned as unknown as Record<string, unknown>)) {
            if (val && typeof val === 'object' && 'isTexture' in val) {
              opts.sharedTextures.add(val as THREE.Texture);
            }
          }
        }
        node.material = cloned;
      }
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;
    }
  });

  instance.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(instance);
  if (!bounds.isEmpty()) {
    const size = new THREE.Vector3();
    bounds.getSize(size);
    if (opts.targetHeight !== undefined && opts.targetHeight > 0 && size.y > 1e-5) {
      const scaleFactor = opts.targetHeight / size.y;
      instance.scale.multiplyScalar(scaleFactor);
      instance.updateMatrixWorld(true);
      bounds.setFromObject(instance);
    }
    if (opts.centerXZ) {
      const center = new THREE.Vector3();
      bounds.getCenter(center);
      instance.position.x -= center.x;
      instance.position.z -= center.z;
    }
    if (Number.isFinite(bounds.min.y)) {
      instance.position.y -= bounds.min.y;
    }
  }
  return instance;
}

const _groundBox = new THREE.Box3();
const _legBox = new THREE.Box3();

function alignObjectMinY(obj: THREE.Object3D, targetY = 0): void {
  obj.updateMatrixWorld(true);
  _groundBox.setFromObject(obj);
  if (!_groundBox.isEmpty() && Number.isFinite(_groundBox.min.y)) {
    obj.position.y += targetY - _groundBox.min.y;
    obj.updateMatrixWorld(true);
  }
}

function alignRigFeetToY(rig: CharacterRig, targetY = 0): void {
  rig.root.updateMatrixWorld(true);
  _groundBox.makeEmpty();
  _legBox.setFromObject(rig.leftLeg);
  if (!_legBox.isEmpty()) _groundBox.union(_legBox);
  _legBox.setFromObject(rig.rightLeg);
  if (!_legBox.isEmpty()) _groundBox.union(_legBox);
  if (_groundBox.isEmpty()) {
    _groundBox.setFromObject(rig.root);
  }
  if (!_groundBox.isEmpty() && Number.isFinite(_groundBox.min.y)) {
    rig.root.position.y += targetY - _groundBox.min.y;
  }
}

export function buildAct3Scene(): SceneBuilderResult {
  const group = new THREE.Group();
  group.name = 'Act3PierAndLighthouseScene';

  const sharedTextures = new Set<THREE.Texture>();
  const localTextures: THREE.Texture[] = [];
  let disposed = false;

  const getCachedTex = (
    id: PainterlyTextureId,
    repeatX = 1,
    repeatY = 1,
  ): THREE.Texture => {
    const tex = getTexture(id, repeatX, repeatY);
    sharedTextures.add(tex);
    return tex;
  };

  const registerLocalTexture = <T extends THREE.Texture>(tex: T | null): T | null => {
    if (tex) localTextures.push(tex);
    return tex;
  };

  // -------------------------------------------------------------------------
  // 1. Lighting & Indigo Rain Atmosphere
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0x52729e, 0x162233, 0.72);
  group.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x9bbce6, 0.92);
  moonLight.position.set(-14, 19, -11);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 52;
  moonLight.shadow.camera.left = -18;
  moonLight.shadow.camera.right = 18;
  moonLight.shadow.camera.top = 18;
  moonLight.shadow.camera.bottom = -18;
  moonLight.shadow.bias = -0.0008;
  group.add(moonLight);

  // Subtle distant coastal sheet-lightning flash light
  const stormFlashLight = new THREE.DirectionalLight(0xcbe2ff, 0);
  stormFlashLight.position.set(18, 22, 16);
  group.add(stormFlashLight);

  // -------------------------------------------------------------------------
  // 2. Surrounding Animated Dark Reflective Ocean (Y < -1.2)
  // -------------------------------------------------------------------------
  const water = createWaterMesh(260, 260);
  water.mesh.position.set(0, -1.32, 18);
  group.add(water.mesh);

  const seabedMat = new THREE.MeshStandardMaterial({
    color: 0x07101c,
    roughness: 0.95,
  });
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), seabedMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.set(0, -2.4, 18);
  group.add(seabed);

  // -------------------------------------------------------------------------
  // 3. Wet Asphalt Coastal Parking Pullout (Z: -10 .. -3) & Coast Road
  // -------------------------------------------------------------------------
  const wetAsphaltMat = createPainterlyMaterial({
    customTexture: getCachedTex('asphalt_wet', 5, 3),
    roughness: 0.24,
    metalness: 0.18,
    rimColor: 0x6f94bd,
    rimStrength: 0.24,
  });
  const seawallMat = createPainterlyMaterial({
    customTexture: getCachedTex('concrete_rooftop', 6, 1),
    color: 0x676f78,
    roughness: 0.86,
    rimColor: 0x6888ad,
    rimStrength: 0.18,
  });
  const coastalShoulderMat = createPainterlyMaterial({
    customTexture: getCachedTex('asphalt_wet', 10, 8),
    color: 0x2c3642,
    roughness: 0.72,
    metalness: 0.08,
    rimColor: 0x577599,
    rimStrength: 0.16,
  });

  // Main parking pullout deck (top at y = 0)
  const pulloutSlab = new THREE.Mesh(
    new THREE.BoxGeometry(19.2, 1.4, 7.6),
    wetAsphaltMat,
  );
  pulloutSlab.position.set(0, -0.7, -6.7);
  pulloutSlab.receiveShadow = true;
  group.add(pulloutSlab);

  // Expanded coastal shoreline shoulders & backdrop terrain so no slab edges float over water
  const westShoulder = new THREE.Mesh(
    new THREE.BoxGeometry(36, 1.6, 11.2),
    coastalShoulderMat,
  );
  westShoulder.position.set(-27.5, -0.94, -8.5);
  westShoulder.receiveShadow = true;
  group.add(westShoulder);

  const eastShoulder = new THREE.Mesh(
    new THREE.BoxGeometry(36, 1.6, 11.2),
    coastalShoulderMat,
  );
  eastShoulder.position.set(27.5, -0.94, -8.5);
  eastShoulder.receiveShadow = true;
  group.add(eastShoulder);

  const northShoreBackdrop = new THREE.Mesh(
    new THREE.BoxGeometry(180, 2.2, 76),
    coastalShoulderMat,
  );
  northShoreBackdrop.position.set(0, -1.26, -48.5);
  northShoreBackdrop.receiveShadow = true;
  group.add(northShoreBackdrop);

  // Concrete seawall curb along water edge outside pier span + flanking shoreline wings
  for (const [cx, cw] of [
    [-6.4, 6.4],
    [6.4, 6.4],
  ] as [number, number][]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.26, 0.36), seawallMat);
    curb.position.set(cx, 0.13, -3.05);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }
  for (const side of [-1, 1]) {
    const wingWall = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 0.55), seawallMat);
    wingWall.position.set(side * 17.6, -0.45, -3.12);
    wingWall.receiveShadow = true;
    group.add(wingWall);
  }

  // Visual coast road extending north behind the gate cleanly into the coastal bluff
  const coastRoadMat = createPainterlyMaterial({
    customTexture: getCachedTex('asphalt_wet', 2, 10),
    roughness: 0.28,
    metalness: 0.14,
    rimColor: 0x698eb8,
    rimStrength: 0.2,
  });
  const coastRoad = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.2, 44),
    coastRoadMat,
  );
  coastRoad.position.set(0, -0.62, -32.0);
  coastRoad.receiveShadow = true;
  group.add(coastRoad);

  // Faint yellow parking stall lines & wheel stop beneath Mara's van
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xc29e4a,
    roughness: 0.72,
  });
  for (const [sx, sz, rot] of [
    [-6.5, -6.5, 0.45],
    [-3.7, -6.5, 0.45],
  ] as [number, number, number][]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 4.4), stripeMat);
    line.position.set(sx, 0.008, sz);
    line.rotation.y = rot;
    group.add(line);
  }
  const wheelStop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.2), seawallMat);
  wheelStop.position.set(-4.35, 0.07, -4.3);
  wheelStop.rotation.y = 0.45;
  wheelStop.castShadow = true;
  group.add(wheelStop);

  // -------------------------------------------------------------------------
  // 4. Mara's Faded Teal Vintage Van + Open Door + 4-Track Deck
  // -------------------------------------------------------------------------
  const vanResult = createVintageVan();
  const vanGroup = vanResult.group;
  vanGroup.position.set(-5.2, 0, -6.4);
  vanGroup.rotation.y = 0.45;
  alignObjectMinY(vanGroup, 0);
  group.add(vanGroup);

  // Peeling bumper sticker on rear bumper
  const stickerTex = registerLocalTexture(makeBumperStickerTexture());
  const stickerMat = stickerTex
    ? new THREE.MeshStandardMaterial({ map: stickerTex, roughness: 0.65 })
    : new THREE.MeshStandardMaterial({ color: 0xefe5ce, roughness: 0.65 });
  const bumperSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.105),
    stickerMat,
  );
  bumperSticker.position.set(-0.44, 0.36, -2.238);
  bumperSticker.rotation.y = Math.PI;
  bumperSticker.rotation.z = 0.04;
  vanGroup.add(bumperSticker);

  // Open passenger cab door swung out toward the parking pullout
  const openDoorPivot = new THREE.Group();
  openDoorPivot.name = 'MaraVanOpenDoor';
  openDoorPivot.position.set(0.86, 0.42, 1.76);
  openDoorPivot.rotation.y = -0.82;
  vanGroup.add(openDoorPivot);

  const vanTealMat = new THREE.MeshStandardMaterial({
    color: 0x4c7e7a,
    roughness: 0.64,
    metalness: 0.14,
  });
  const vanCreamMat = new THREE.MeshStandardMaterial({
    color: 0xe0d9c6,
    roughness: 0.68,
    metalness: 0.06,
  });
  const vanGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7aa0a8,
    transparent: true,
    opacity: 0.4,
    roughness: 0.15,
    side: THREE.DoubleSide,
  });

  const doorLower = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.76, 0.82),
    vanTealMat,
  );
  doorLower.position.set(0, 0.38, -0.41);
  doorLower.castShadow = true;
  openDoorPivot.add(doorLower);

  const doorUpperFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.56, 0.82),
    vanCreamMat,
  );
  doorUpperFrame.position.set(0, 1.04, -0.41);
  openDoorPivot.add(doorUpperFrame);

  const doorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.42),
    vanGlassMat,
  );
  doorGlass.rotation.y = Math.PI / 2;
  doorGlass.position.set(0.028, 1.04, -0.41);
  openDoorPivot.add(doorGlass);

  // Warm interior cab dome glow when door is open
  const vanCabLight = new THREE.PointLight(0xffcb82, 0.85, 3.2, 1.8);
  vanCabLight.position.set(0.55, 1.55, 1.35);
  vanGroup.add(vanCabLight);

  // 4-Track Cassette Deck mounted under the dashboard, visible from open doorway
  const fourTrackGroup = new THREE.Group();
  fourTrackGroup.name = 'FourTrackCassetteDeck';
  fourTrackGroup.position.set(0.46, 1.06, 1.54);
  fourTrackGroup.rotation.y = 0.52;
  vanGroup.add(fourTrackGroup);

  const deckChassisMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.52,
    metalness: 0.42,
  });
  const deckFaceMat = new THREE.MeshStandardMaterial({
    color: 0xa4acb5,
    roughness: 0.36,
    metalness: 0.72,
  });
  const deckBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.24),
    deckChassisMat,
  );
  fourTrackGroup.add(deckBody);

  const deckFace = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.12, 0.014),
    deckFaceMat,
  );
  deckFace.position.set(0, 0, -0.122);
  fourTrackGroup.add(deckFace);

  // Spinning mini cassette tape reels inside 4-track window
  const reelMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd0,
    roughness: 0.45,
  });
  const fourTrackReels: THREE.Group[] = [];
  for (const rx of [-0.065, 0.035]) {
    const reel = new THREE.Group();
    reel.position.set(rx, 0.02, -0.132);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12),
      reelMat,
    );
    hub.rotation.x = Math.PI / 2;
    reel.add(hub);
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.006, 0.01),
      deckChassisMat,
    );
    reel.add(spoke);
    fourTrackGroup.add(reel);
    fourTrackReels.push(reel);
  }

  // Dual amber VU meters on the 4-track
  const vuGlowMat = createEmissiveGlowMaterial(0xffb44c, 1.1);
  for (const vx of [-0.08, -0.02]) {
    const vu = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.008), vuGlowMat);
    vu.position.set(vx, -0.032, -0.13);
    fourTrackGroup.add(vu);
  }

  // 4-track status LED & indicator strip (turns bright cyan when flag_act3_tape_decoded is set)
  const fourTrackLedMat = createEmissiveGlowMaterial(0xff8c2a, 0.9);
  const fourTrackLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 10, 10),
    fourTrackLedMat,
  );
  fourTrackLed.position.set(0.11, 0.03, -0.134);
  fourTrackGroup.add(fourTrackLed);

  const fourTrackIndicatorBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.016, 0.008),
    fourTrackLedMat,
  );
  fourTrackIndicatorBar.position.set(0.095, -0.028, -0.132);
  fourTrackGroup.add(fourTrackIndicatorBar);

  const fourTrackCyanLight = new THREE.PointLight(0x36f0ff, 0, 2.4, 1.8);
  fourTrackCyanLight.position.set(0.08, 0.04, -0.22);
  fourTrackGroup.add(fourTrackCyanLight);

  // Amber hazard blinker lenses & spill lights on Mara's van
  const hazardMat = createEmissiveGlowMaterial(0xff941a, 0);
  const hazardOffsets: [number, number, number][] = [
    [-0.73, 0.56, 2.16],
    [0.73, 0.56, 2.16],
    [-0.74, 0.6, -2.105],
    [0.74, 0.6, -2.105],
  ];
  for (const [hx, hy, hz] of hazardOffsets) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.036), hazardMat);
    lens.position.set(hx, hy, hz);
    vanGroup.add(lens);
  }
  const hazardFrontLight = new THREE.PointLight(0xff8f1f, 0, 3.2, 1.8);
  hazardFrontLight.position.set(0, 0.62, 2.45);
  vanGroup.add(hazardFrontLight);

  const hazardRearLight = new THREE.PointLight(0xff8f1f, 0, 3.0, 1.8);
  hazardRearLight.position.set(0, 0.66, -2.42);
  vanGroup.add(hazardRearLight);

  // -------------------------------------------------------------------------
  // 5. Flickering Glass Payphone Booth
  // -------------------------------------------------------------------------
  const payphone = createPayphoneBooth();
  payphone.position.set(4.5, 0, -4.4);
  payphone.rotation.y = -0.42;
  group.add(payphone);

  let payphoneLight: THREE.PointLight | null = null;
  let payphoneMarqueeMat: THREE.MeshStandardMaterial | null = null;
  payphone.traverse((obj) => {
    if (obj instanceof THREE.PointLight) {
      payphoneLight = obj;
    } else if (
      obj instanceof THREE.Mesh &&
      obj.material instanceof THREE.MeshStandardMaterial &&
      obj.material.emissiveIntensity > 0.5 &&
      obj.material.emissive.getHex() === 0xffdea0
    ) {
      payphoneMarqueeMat = obj.material;
    }
  });

  // -------------------------------------------------------------------------
  // 6. Boathouse Facade with Chain & Padlock
  // -------------------------------------------------------------------------
  const boathouse = new THREE.Group();
  boathouse.name = 'BoathouseFacade';
  boathouse.position.set(7.8, 0, -6.8);
  group.add(boathouse);

  const boathouseWoodMat = createPainterlyMaterial({
    customTexture: getCachedTex('wood_porch', 2, 2),
    color: 0x807265,
    roughness: 0.88,
    rimColor: 0x6c8aad,
    rimStrength: 0.2,
  });
  const boathouseRoofMat = createPainterlyMaterial({
    customTexture: getCachedTex('rusty_metal', 2, 2),
    color: 0x5c4640,
    roughness: 0.78,
    metalness: 0.35,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: 0x2f251e,
    roughness: 0.9,
  });
  const galvanizedMat = new THREE.MeshStandardMaterial({
    color: 0x9fa8b0,
    roughness: 0.45,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a044,
    roughness: 0.36,
    metalness: 0.82,
  });

  const bhBody = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.8, 4.0),
    boathouseWoodMat,
  );
  bhBody.position.set(0, 1.4, 0);
  bhBody.castShadow = true;
  bhBody.receiveShadow = true;
  boathouse.add(bhBody);

  // Pitched corrugated roof
  for (const side of [-1, 1]) {
    const roofSlope = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.1, 4.3),
      boathouseRoofMat,
    );
    roofSlope.position.set(side * 0.85, 3.12, 0);
    roofSlope.rotation.z = -side * 0.42;
    roofSlope.castShadow = true;
    boathouse.add(roofSlope);
  }

  // Double cedar doors facing -X toward pullout
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.24, 1.92),
    darkTimberMat,
  );
  doorFrame.position.set(-1.62, 1.12, 0);
  boathouse.add(doorFrame);

  for (const dz of [-0.44, 0.44]) {
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.1, 0.84),
      boathouseWoodMat,
    );
    leaf.position.set(-1.67, 1.08, dz);
    leaf.castShadow = true;
    boathouse.add(leaf);
  }

  // Galvanized chain & brass padlock across handles
  const chainLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.022, 8, 18),
    galvanizedMat,
  );
  chainLoop.rotation.y = Math.PI / 2;
  chainLoop.scale.set(1.6, 0.65, 1);
  chainLoop.position.set(-1.73, 1.16, 0);
  boathouse.add(chainLoop);

  const padlockBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.11, 0.09),
    brassMat,
  );
  padlockBody.position.set(-1.75, 1.07, 0);
  boathouse.add(padlockBody);

  const padlockShackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.008, 8, 14, Math.PI),
    galvanizedMat,
  );
  padlockShackle.rotation.y = Math.PI / 2;
  padlockShackle.position.set(-1.75, 1.13, 0);
  boathouse.add(padlockShackle);

  // KPN-HOLDINGS sign & warm bulkhead lantern
  const bhSignTex = registerLocalTexture(
    makeCoastalSignTexture('KPN-HOLDINGS', 'NO TRESPASSING', '#1e242a', '#d4d9df', '#c49246'),
  );
  const bhSignMat = bhSignTex
    ? new THREE.MeshStandardMaterial({ map: bhSignTex, roughness: 0.72 })
    : darkTimberMat;
  const bhSign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.38), bhSignMat);
  bhSign.rotation.y = -Math.PI / 2;
  bhSign.position.set(-1.62, 2.48, 0);
  boathouse.add(bhSign);

  const bhLampMat = createEmissiveGlowMaterial(0xffb454, 1.5);
  const bhBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bhLampMat);
  bhBulb.position.set(-1.74, 2.25, 0);
  boathouse.add(bhBulb);

  const bhLight = new THREE.PointLight(0xffae4d, 1.4, 5.5, 1.7);
  bhLight.position.set(-2.0, 2.2, 0);
  boathouse.add(bhLight);

  // Real Poly Haven industrial wall lamp on boathouse facade casting warm amber spill
  const wallLampProp = loadGltfProp('industrial_wall_lamp', {
    targetHeight: 0.36,
    position: [-1.61, 2.08, 1.05],
    rotationY: -Math.PI / 2,
    castShadow: true,
    receiveShadow: true,
  });
  boathouse.add(wallLampProp);

  const wallLampSpill = new THREE.SpotLight(
    0xffaa44,
    2.6,
    7.5,
    Math.PI * 0.34,
    0.68,
    1.45,
  );
  wallLampSpill.position.set(-1.82, 2.18, 1.05);
  const wallLampTarget = new THREE.Object3D();
  wallLampTarget.position.set(-2.9, 0.0, 1.35);
  boathouse.add(wallLampTarget);
  wallLampSpill.target = wallLampTarget;
  boathouse.add(wallLampSpill);

  const wallLampGlow = new THREE.PointLight(0xffae4d, 0.9, 4.0, 1.7);
  wallLampGlow.position.set(-1.88, 2.15, 1.05);
  boathouse.add(wallLampGlow);

  // Poly Haven wooden barrels beside the boathouse & pier entrance
  const barrelsProp = loadGltfProp('wooden_barrels_01', {
    targetHeight: 0.92,
    position: [7.25, 0, -5.2],
    rotationY: Math.PI,
    castShadow: true,
    receiveShadow: true,
  });
  group.add(barrelsProp);

  // -------------------------------------------------------------------------
  // 7. Coast Road Gate to KPINE 91.7 FM & Distant Bluff Radio Tower
  // -------------------------------------------------------------------------
  const gateGroup = new THREE.Group();
  gateGroup.name = 'CoastRoadGate';
  gateGroup.position.set(0, 0, -9.9);
  group.add(gateGroup);

  const pillarMat = createPainterlyMaterial({
    customTexture: getCachedTex('autumn_brick', 1, 2),
    color: 0x736966,
    roughness: 0.9,
  });
  const ironGateMat = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: 0.56,
    metalness: 0.72,
  });

  for (const gx of [-2.25, 2.25]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.6, 0.65), pillarMat);
    pillar.position.set(gx, 1.3, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    gateGroup.add(pillar);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.78), seawallMat);
    cap.position.set(gx, 2.66, 0);
    gateGroup.add(cap);
  }

  // Open-barred iron gate leaves (slightly ajar once ready for KPINE)
  const leftGateLeaf = new THREE.Group();
  leftGateLeaf.position.set(-1.92, 0, 0);
  gateGroup.add(leftGateLeaf);

  const rightGateLeaf = new THREE.Group();
  rightGateLeaf.position.set(1.92, 0, 0);
  gateGroup.add(rightGateLeaf);

  for (const [leaf, dir] of [
    [leftGateLeaf, 1],
    [rightGateLeaf, -1],
  ] as [THREE.Group, number][]) {
    for (const ry of [0.35, 1.65]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 0.05), ironGateMat);
      rail.position.set(dir * 0.94, ry, 0);
      leaf.add(rail);
    }
    for (let i = 0; i <= 7; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.85, 6), ironGateMat);
      bar.position.set(dir * (0.12 + i * 0.24), 1.0, 0);
      leaf.add(bar);
    }
  }

  // Overhead archway sign + sodium floodlight
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 0.18), ironGateMat);
  archBeam.position.set(0, 2.84, 0);
  gateGroup.add(archBeam);

  const gateSignTex = registerLocalTexture(
    makeCoastalSignTexture('BLUFF RD // KPINE 91.7 FM', 'PINEHAVEN HARBOR', '#141d26', '#f2e8d4', '#e8a23e'),
  );
  const gateSignMat = gateSignTex
    ? new THREE.MeshStandardMaterial({ map: gateSignTex, roughness: 0.6 })
    : ironGateMat;
  const gateSign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 0.08), gateSignMat);
  gateSign.position.set(0, 3.18, 0.04);
  gateGroup.add(gateSign);

  const gateLampMat = createEmissiveGlowMaterial(0xffb552, 1.4);
  const gateLampMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.2), gateLampMat);
  gateLampMesh.position.set(0, 2.74, 0.16);
  gateGroup.add(gateLampMesh);

  const gateLight = new THREE.PointLight(0xffb44c, 1.6, 8.5, 1.6);
  gateLight.position.set(0, 2.6, 0.45);
  gateGroup.add(gateLight);

  // Distant Pinehaven Bluff Ridge & pulsing red KPINE 91.7 FM radio tower strobe
  const bluffMat = new THREE.MeshStandardMaterial({
    color: 0x101724,
    roughness: 0.96,
  });
  const bluffHill = new THREE.Mesh(new THREE.ConeGeometry(16, 11, 7), bluffMat);
  bluffHill.position.set(-7, 3.2, -36);
  bluffHill.scale.set(1.4, 1, 0.8);
  group.add(bluffHill);

  const farBluffSpecs: [number, number, number, number, number][] = [
    [19, 2.4, -40, 18, 9],
    [-26, 2.8, -42, 20, 10],
    [38, 1.6, -34, 16, 7],
    [-42, 1.9, -32, 17, 8],
  ];
  for (const [bx, by, bz, br, bh] of farBluffSpecs) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(br, bh, 7), bluffMat);
    ridge.position.set(bx, by, bz);
    ridge.scale.set(1.3, 1, 0.75);
    group.add(ridge);
  }

  const towerMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.34, 13, 6),
    ironGateMat,
  );
  towerMast.position.set(-7, 14.5, -36);
  group.add(towerMast);

  const towerStrobeMat = createEmissiveGlowMaterial(0xff2c2c, 2.6);
  const towerStrobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    towerStrobeMat,
  );
  towerStrobe.position.set(-7, 21.1, -36);
  group.add(towerStrobe);

  // -------------------------------------------------------------------------
  // 8. Long Rain-Slick Wooden Pier (wood_pier, Z: -3..14, X: -3.2..3.2)
  // -------------------------------------------------------------------------
  const pierWoodMat = createPainterlyMaterial({
    customTexture: getCachedTex('wood_pier', 2, 6),
    roughness: 0.34,
    metalness: 0.1,
    rimColor: 0x7699bd,
    rimStrength: 0.26,
  });
  pierWoodMat.envMapIntensity = 1.15;
  const pilingMat = createPainterlyMaterial({
    customTexture: getCachedTex('wood_pier', 1, 2),
    color: 0x45413e,
    roughness: 0.86,
    rimColor: 0x5c7c9e,
    rimStrength: 0.2,
  });

  // Main pier deck (Z: -3..14, X: -3.2..3.2, top surface at y = 0)
  const pierDeck = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.24, 17.0),
    pierWoodMat,
  );
  pierDeck.position.set(0, -0.12, 5.5);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  group.add(pierDeck);

  // Under-deck stringers & barnacle-darkened wooden pilings into the ocean
  const pilingZCoords = [-2.4, 0.8, 4.2, 7.6, 10.8, 13.75];
  for (const pz of pilingZCoords) {
    const crossBeam = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.24, 0.26),
      pilingMat,
    );
    crossBeam.position.set(0, -0.34, pz);
    group.add(crossBeam);

    for (const px of [-3.02, -1.0, 1.0, 3.02]) {
      const isEdge = Math.abs(px) > 2.5;
      const topY = isEdge ? 1.18 : -0.22;
      const botY = -2.7;
      const h = topY - botY;
      const piling = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.17, h, 10),
        pilingMat,
      );
      piling.position.set(px, botY + h * 0.5, pz);
      piling.castShadow = true;
      piling.receiveShadow = true;
      group.add(piling);
    }
  }

  // Side cedar railings along the pier (leaving breakwater opening X=+3.02, Z: 5.5..8.5 clear!)
  const addPierRailSpan = (x: number, z0: number, z1: number): void => {
    const len = z1 - z0;
    const midZ = (z0 + z1) * 0.5;
    for (const ry of [0.54, 0.94]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.08, len),
        pilingMat,
      );
      rail.position.set(x, ry, midZ);
      rail.castShadow = true;
      group.add(rail);
    }
  };
  addPierRailSpan(-3.02, -2.4, 13.75);
  addPierRailSpan(3.02, -2.4, 5.4);
  addPierRailSpan(3.02, 8.6, 13.75);

  // Seaward end railing at Z = 13.8 (with sheared corner rail at X = -2.1, Z = 13.8)
  const intactEndRail = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 0.08, 0.1),
    pilingMat,
  );
  intactEndRail.position.set(1.02, 0.94, 13.78);
  intactEndRail.castShadow = true;
  group.add(intactEndRail);

  const lowerEndRail = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 0.07, 0.09),
    pilingMat,
  );
  lowerEndRail.position.set(1.02, 0.54, 13.78);
  group.add(lowerEndRail);

  // Center-end piling post at (0, 0, 13.75) and (-1.0, 0, 13.75)
  const shearedRailPivot = new THREE.Group();
  shearedRailPivot.name = 'ShearedPierRail';
  shearedRailPivot.position.set(-1.02, 0.94, 13.78);
  shearedRailPivot.rotation.z = -0.18;
  shearedRailPivot.rotation.x = 0.08;
  group.add(shearedRailPivot);

  const shearedBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.02, 0.085, 0.1),
    pilingMat,
  );
  shearedBoard.position.set(-1.0, 0, 0);
  shearedBoard.castShadow = true;
  shearedRailPivot.add(shearedBoard);

  // Glowing Amber Harbor Lamps along the pier + lighthouse walkway
  const harborLampMat = createEmissiveGlowMaterial(0xffbc5e, 1.85);
  const harborLamps: {
    pivot: THREE.Group;
    light: THREE.PointLight;
    baseIntensity: number;
    phase: number;
  }[] = [];

  const addHarborLamp = (x: number, z: number, phase: number): void => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 2.55, 8),
      ironGateMat,
    );
    post.position.set(x, 1.275, z);
    post.castShadow = true;
    group.add(post);

    const pivot = new THREE.Group();
    pivot.position.set(x, 2.78, z);
    group.add(pivot);

    const lanternHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.28, 8),
      harborLampMat,
    );
    lanternHead.position.set(0, -0.12, 0);
    pivot.add(lanternHead);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.14, 8),
      ironGateMat,
    );
    cap.position.set(0, 0.08, 0);
    pivot.add(cap);

    const cone = createGodRayCone({
      color: 0xffba5c,
      opacity: 0.13,
      radiusTop: 0.18,
      radiusBottom: 1.55,
      height: 2.5,
    });
    cone.position.set(0, -1.4, 0);
    pivot.add(cone);

    const light = new THREE.PointLight(0xffb554, 1.65, 9.5, 1.55);
    light.position.set(0, -0.23, 0);
    pivot.add(light);
    harborLamps.push({ pivot, light, baseIntensity: 1.65, phase });
  };

  addHarborLamp(2.95, 4.6, 1.5);
  addHarborLamp(-2.95, 9.8, 2.8);
  addHarborLamp(5.15, 8.6, 5.2);

  // 3 real sculpted ./models/street_lamp.glb harbor posts along the pier edge & coastal pullout
  const sculptedLampMistPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffb85c,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sculptedLampSpecs: { x: number; z: number; rotY: number; phase: number }[] = [
    { x: -7.85, z: -3.45, rotY: 0.42, phase: 0.4 },
    { x: -2.95, z: 2.4, rotY: Math.PI * 0.5, phase: 1.9 },
    { x: 2.95, z: 12.6, rotY: -Math.PI * 0.5, phase: 3.7 },
  ];
  const sculptedLampAnchors: THREE.Group[] = [];
  for (const spec of sculptedLampSpecs) {
    const anchor = new THREE.Group();
    anchor.name = 'SculptedHarborStreetLamp';
    anchor.position.set(spec.x, 0, spec.z);
    anchor.rotation.y = spec.rotY;
    group.add(anchor);
    sculptedLampAnchors.push(anchor);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      harborLampMat,
    );
    bulb.position.set(0, 2.94, 0.98);
    anchor.add(bulb);

    const mistCone = createGodRayCone({
      color: 0xffba5c,
      opacity: 0.16,
      radiusTop: 0.2,
      radiusBottom: 1.85,
      height: 3.0,
    });
    mistCone.position.set(0, 1.48, 0.98);
    anchor.add(mistCone);

    const mistPool = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 24),
      sculptedLampMistPoolMat,
    );
    mistPool.rotation.x = -Math.PI / 2;
    mistPool.position.set(0, 0.015, 0.98);
    anchor.add(mistPool);

    const light = new THREE.PointLight(0xffb554, 1.95, 11.0, 1.45);
    light.position.set(0, 2.86, 0.98);
    anchor.add(light);
    harborLamps.push({ pivot: anchor, light, baseIntensity: 1.95, phase: spec.phase });
  }

  void loadRawGlb('./models/street_lamp.glb').then((template) => {
    if (!template || disposed) return;
    for (const anchor of sculptedLampAnchors) {
      const lampMesh = cloneGlbNormalized(template, {
        targetHeight: 3.4,
        castShadow: true,
        receiveShadow: true,
        sharedTextures,
      });
      anchor.add(lampMesh);
    }
  });

  // Expanding rain splash ripples across the rain-slick wooden pier planks
  const pierRainRipples = createRainSplashRipples(
    { minX: -2.85, maxX: 2.85, minZ: -2.6, maxZ: 13.4, y: 0 },
    36,
  );
  group.add(pierRainRipples.group);

  // Wooden coastal skiff moored alongside the west pier pilings
  const mooredSkiff = createMooredSkiff([-4.02, -1.42, 4.25]);
  mooredSkiff.group.rotation.y = 0.1;
  group.add(mooredSkiff.group);

  // Distant harbor channel buoy with soft red blink light out in the dark ocean
  const buoyGroup = new THREE.Group();
  buoyGroup.name = 'HarborChannelBuoy';
  buoyGroup.position.set(-18, -1.32, 26);
  group.add(buoyGroup);

  const buoyHullMat = new THREE.MeshStandardMaterial({
    color: 0x7d2328,
    roughness: 0.68,
    metalness: 0.32,
  });
  const buoySteelMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.54,
    metalness: 0.68,
  });

  const buoyFloat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.44, 0.72, 10),
    buoyHullMat,
  );
  buoyFloat.position.y = 0.08;
  buoyGroup.add(buoyFloat);

  const buoyCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.12, 10),
    buoySteelMat,
  );
  buoyCollar.position.y = 0.28;
  buoyGroup.add(buoyCollar);

  for (const [sx, sz] of [
    [-0.24, -0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [0.24, 0.24],
  ] as [number, number][]) {
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.034, 1.24, 6),
      buoySteelMat,
    );
    strut.position.set(sx * 0.72, 0.98, sz * 0.72);
    strut.rotation.z = sx * 0.34;
    strut.rotation.x = -sz * 0.34;
    buoyGroup.add(strut);
  }

  const buoyCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.08, 10),
    buoySteelMat,
  );
  buoyCrown.position.y = 1.58;
  buoyGroup.add(buoyCrown);

  const buoyBeaconMat = createEmissiveGlowMaterial(0xff2c38, 0.35);
  const buoyBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.2, 10),
    buoyBeaconMat,
  );
  buoyBeacon.position.y = 1.72;
  buoyGroup.add(buoyBeacon);

  const buoyCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.14, 10),
    buoySteelMat,
  );
  buoyCap.position.y = 1.89;
  buoyGroup.add(buoyCap);

  const buoyHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff2c38,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const buoyHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 12, 10),
    buoyHaloMat,
  );
  buoyHalo.position.y = 1.72;
  buoyGroup.add(buoyHalo);

  const buoyLight = new THREE.PointLight(0xff3040, 0.35, 22, 1.4);
  buoyLight.position.set(0, 1.78, 0);
  buoyGroup.add(buoyLight);

  // -------------------------------------------------------------------------
  // 9. Rain-Soaked Memorial Lilies & Guitar Picks on Pier 4 (-3.02, 0, 4.2)
  // -------------------------------------------------------------------------
  const flowersGroup = new THREE.Group();
  flowersGroup.name = 'PierMemorialLilies';
  flowersGroup.position.set(-2.92, 0.78, 4.2);
  group.add(flowersGroup);

  const tapeMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.6 });
  const tapeWrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.14, 12),
    tapeMat,
  );
  tapeWrap.position.set(-0.1, 0, 0);
  flowersGroup.add(tapeWrap);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f5438, roughness: 0.8 });
  const lilyPetalMat = new THREE.MeshStandardMaterial({
    color: 0xedeae4,
    roughness: 0.42,
    emissive: 0x2a3340,
    emissiveIntensity: 0.25,
  });
  const stamenMat = new THREE.MeshStandardMaterial({ color: 0xd9a83b, roughness: 0.5 });

  for (let i = 0; i < 6; i++) {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.01, 0.34, 6),
      stemMat,
    );
    stem.position.set(0.06, 0.08, (i - 2.5) * 0.055);
    stem.rotation.z = -0.35 + (i % 2) * 0.12;
    stem.rotation.x = (i - 2.5) * 0.08;
    flowersGroup.add(stem);

    const flower = new THREE.Mesh(
      new THREE.ConeGeometry(0.048, 0.09, 6, 1, true),
      lilyPetalMat,
    );
    flower.position.set(0.14, 0.22 + (i % 3) * 0.03, (i - 2.5) * 0.075);
    flower.rotation.z = -0.85;
    flowersGroup.add(flower);

    const stamen = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), stamenMat);
    stamen.position.copy(flower.position);
    flowersGroup.add(stamen);
  }

  // Three guitar picks wedged into the tape ribbon (2 tortoiseshell, 1 pearloid)
  const tortMat = new THREE.MeshStandardMaterial({ color: 0x7a3418, roughness: 0.35 });
  const pearlMat = new THREE.MeshStandardMaterial({ color: 0xf2eee4, roughness: 0.28 });
  for (const [pz, py, mat] of [
    [-0.08, 0.04, tortMat],
    [0.02, 0.05, tortMat],
    [0.11, 0.03, pearlMat],
  ] as [number, number, THREE.Material][]) {
    const pick = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.038, 3), mat);
    pick.position.set(0.065, py, pz);
    pick.rotation.z = -Math.PI / 2;
    flowersGroup.add(pick);
  }

  // -------------------------------------------------------------------------
  // 10. Breakwater Walkway, Bench & Harbor Tackle Box
  // -------------------------------------------------------------------------
  const breakwaterDeck = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.24, 3.0),
    pierWoodMat,
  );
  breakwaterDeck.position.set(4.3, -0.12, 7.0);
  breakwaterDeck.receiveShadow = true;
  breakwaterDeck.castShadow = true;
  group.add(breakwaterDeck);

  // Breakwater pilings
  for (const [bx, bz] of [
    [3.8, 5.65],
    [3.8, 8.35],
    [4.9, 5.65],
    [4.9, 8.35],
  ] as [number, number][]) {
    const bp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 2.6, 10),
      pilingMat,
    );
    bp.position.set(bx, -1.4, bz);
    group.add(bp);
  }

  const breakwaterBench = createBenchOrCrate(1.3, 0.46, 0.45);
  breakwaterBench.position.set(4.55, 0, 5.72);
  group.add(breakwaterBench);

  // Salt-pitted orange metal harbor tackle box beside the breakwater bench
  const tackleBoxGroup = new THREE.Group();
  tackleBoxGroup.name = 'HarborTackleBox';
  tackleBoxGroup.position.set(3.72, 0, 5.88);
  tackleBoxGroup.rotation.y = 0.28;
  group.add(tackleBoxGroup);

  const tackleOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xc24f25,
    roughness: 0.54,
    metalness: 0.38,
  });
  const tackleTrayMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2c3,
    roughness: 0.72,
  });

  const tackleBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.2, 0.26),
    tackleOrangeMat,
  );
  tackleBase.position.y = 0.1;
  tackleBase.castShadow = true;
  tackleBoxGroup.add(tackleBase);

  const tackleTray = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.04, 0.22),
    tackleTrayMat,
  );
  tackleTray.position.y = 0.19;
  tackleBoxGroup.add(tackleTray);

  // Brass overlook key & neon-taped capo inside tray (hidden once looted)
  const tackleLootGroup = new THREE.Group();
  tackleLootGroup.name = 'TackleBoxLoot';
  tackleBoxGroup.add(tackleLootGroup);

  const brassKeyRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.005, 6, 12),
    brassMat,
  );
  brassKeyRing.rotation.x = Math.PI / 2;
  brassKeyRing.position.set(-0.08, 0.215, 0.02);
  tackleLootGroup.add(brassKeyRing);

  const brassKeyBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.008, 0.014),
    brassMat,
  );
  brassKeyBlade.position.set(-0.035, 0.215, 0.02);
  tackleLootGroup.add(brassKeyBlade);

  const neonCapo = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.018, 0.022),
    createEmissiveGlowMaterial(0x52ff7e, 0.65),
  );
  neonCapo.position.set(0.09, 0.218, -0.02);
  neonCapo.rotation.y = 0.4;
  tackleLootGroup.add(neonCapo);

  const tackleLidPivot = new THREE.Group();
  tackleLidPivot.position.set(0, 0.2, -0.13);
  tackleLidPivot.rotation.x = -0.28; // half-unlatched initially
  tackleBoxGroup.add(tackleLidPivot);

  const tackleLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.47, 0.07, 0.27),
    tackleOrangeMat,
  );
  tackleLid.position.set(0, 0.035, 0.13);
  tackleLid.castShadow = true;
  tackleLidPivot.add(tackleLid);

  const tackleHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.01, 6, 12, Math.PI),
    ironGateMat,
  );
  tackleHandle.position.set(0, 0.075, 0.13);
  tackleLidPivot.add(tackleHandle);

  // Poly Haven wooden crate stacked near the harbor tackle box & breakwater bench
  const crateProp = loadGltfProp('wooden_crate_01', {
    targetHeight: 0.65,
    position: [6.02, 0, 5.72],
    rotationY: -0.24,
    castShadow: true,
    receiveShadow: true,
  });
  group.add(crateProp);

  const stackedUpperCrate = createBenchOrCrate(0.56, 0.32, 0.36);
  stackedUpperCrate.position.set(6.06, 0.65, 5.72);
  stackedUpperCrate.rotation.y = 0.32;
  group.add(stackedUpperCrate);

  // -------------------------------------------------------------------------
  // 11. Rocky Headland & Towering Pinehaven Lighthouse (X: 8, Z: 11)
  // -------------------------------------------------------------------------
  const headlandGroup = new THREE.Group();
  headlandGroup.name = 'LighthouseRockyHeadland';
  group.add(headlandGroup);

  const headlandDeckMat = createPainterlyMaterial({
    customTexture: getCachedTex('concrete_rooftop', 3, 3),
    color: 0x5c646e,
    roughness: 0.72,
    metalness: 0.08,
    rimColor: 0x7093b8,
    rimStrength: 0.22,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x353c45,
    roughness: 0.92,
    flatShading: true,
  });

  // Walkable flat headland apron (X: 4.8 .. 11.6, Z: 5.2 .. 14.4, surface at y = 0)
  const headlandApron = new THREE.Mesh(
    new THREE.BoxGeometry(6.9, 1.5, 9.3),
    headlandDeckMat,
  );
  headlandApron.position.set(8.2, -0.75, 9.8);
  headlandApron.receiveShadow = true;
  headlandGroup.add(headlandApron);

  // North-approach shoreline basalt ledges (outer headland uses 4 real sculpted coastal_rock.glb boulders)
  const boulderSpecs: [number, number, number, number, number, number][] = [
    [11.8, -0.55, 6.2, 1.2, 1.0, 1.4],
    [6.6, -0.65, 4.9, 1.4, 0.85, 1.0],
    [9.4, -0.55, 4.85, 1.6, 0.95, 1.2],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of boulderSpecs) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), rockMat);
    boulder.position.set(rx, ry, rz);
    boulder.scale.set(sx, sy, sz);
    boulder.rotation.set(rx * 0.3, rz * 0.4, sx * 0.2);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    headlandGroup.add(boulder);
  }

  // 4 real sculpted ./models/coastal_rock.glb boulders clustering around Lighthouse headland in ocean surf
  const coastalRockSpecs: {
    x: number;
    y: number;
    z: number;
    targetHeight: number;
    rotY: number;
  }[] = [
    { x: 11.85, y: -1.68, z: 9.25, targetHeight: 2.15, rotY: 0.45 },
    { x: 11.75, y: -1.55, z: 12.15, targetHeight: 2.65, rotY: 2.15 },
    { x: 10.25, y: -1.72, z: 13.95, targetHeight: 1.95, rotY: -1.15 },
    { x: 6.25, y: -1.72, z: 13.85, targetHeight: 2.25, rotY: 1.35 },
  ];
  const coastalRockAnchors: { anchor: THREE.Group; targetHeight: number }[] = [];
  for (const spec of coastalRockSpecs) {
    const anchor = new THREE.Group();
    anchor.name = 'SculptedCoastalRock';
    anchor.position.set(spec.x, spec.y, spec.z);
    anchor.rotation.y = spec.rotY;
    headlandGroup.add(anchor);
    coastalRockAnchors.push({ anchor, targetHeight: spec.targetHeight });
  }

  void loadRawGlb('./models/coastal_rock.glb').then((template) => {
    if (!template || disposed) return;
    for (const entry of coastalRockAnchors) {
      const rockMesh = cloneGlbNormalized(template, {
        targetHeight: entry.targetHeight,
        centerXZ: true,
        castShadow: true,
        receiveShadow: true,
        sharedTextures,
      });
      entry.anchor.add(rockMesh);
    }
  });

  // Towering Pinehaven Lighthouse at (8, 0, 11), rotated so door faces breakwater approach
  const lighthouse = createLighthouse();
  lighthouse.position.set(8.0, 0, 11.0);
  lighthouse.rotation.y = -Math.PI * 0.65;
  group.add(lighthouse);

  const beamPivot = lighthouse.getObjectByName('beamPivot') ?? null;
  if (beamPivot) {
    // Sweeping spotlight synced with the rotating beamPivot
    const sweepSpot = new THREE.SpotLight(0xffe19c, 4.5, 36, Math.PI * 0.16, 0.65, 1.2);
    sweepSpot.position.set(0, 0, 0.4);
    const sweepTarget = new THREE.Object3D();
    sweepTarget.position.set(0, -10.5, 16);
    beamPivot.add(sweepTarget);
    sweepSpot.target = sweepTarget;
    beamPivot.add(sweepSpot);
  }

  // Carved "M + P + E" plaque & interior doorway glow when unlocked
  const plaqueTex = registerLocalTexture(makeInitialsPlaqueTexture());
  const plaqueMat = plaqueTex
    ? new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.78 })
    : darkTimberMat;
  const doorPlaque = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), plaqueMat);
  doorPlaque.position.set(0, 1.42, 2.115);
  lighthouse.add(doorPlaque);

  const lighthouseDoorGlowMat = createEmissiveGlowMaterial(0xffc978, 0);
  const lighthouseDoorSlit = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 1.62),
    lighthouseDoorGlowMat,
  );
  lighthouseDoorSlit.position.set(0, 1.32, 2.112);
  lighthouseDoorSlit.visible = false;
  lighthouse.add(lighthouseDoorSlit);

  const lighthouseDoorLight = new THREE.PointLight(0xffc66e, 0, 4.5, 1.8);
  lighthouseDoorLight.position.set(0, 1.5, 2.45);
  lighthouse.add(lighthouseDoorLight);

  // Lighthouse Overlook Railing & Sit Spot (act3_lighthouse_calm) at (8.4, 0, 13.85)
  const overlookGroup = new THREE.Group();
  overlookGroup.name = 'LighthouseOverlook';
  group.add(overlookGroup);

  for (const ox of [6.4, 7.4, 8.4, 9.4, 10.4]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 1.02, 8),
      galvanizedMat,
    );
    post.position.set(ox, 0.51, 13.95);
    post.castShadow = true;
    overlookGroup.add(post);
  }
  for (const ry of [0.5, 0.98]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 4.08, 8),
      galvanizedMat,
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.set(8.4, ry, 13.95);
    overlookGroup.add(rail);
  }

  const overlookStepBench = createBenchOrCrate(1.4, 0.42, 0.38);
  overlookStepBench.position.set(8.4, 0, 13.52);
  overlookGroup.add(overlookStepBench);

  // 7 coastal seagulls wheeling through the indigo storm sky above the lighthouse
  const coastalSeagulls = createGlidingBirds({
    count: 7,
    center: [8.0, 0, 11.0],
    radius: 13.5,
    height: 16.5,
    color: 0xd8e2ee,
    speed: 0.34,
  });
  group.add(coastalSeagulls.group);

  // -------------------------------------------------------------------------
  // 12. Jude Standing Soaked in the Rain on the Pier
  // -------------------------------------------------------------------------
  const judeRig = createCharacterRig('jude');
  judeRig.root.position.set(0.8, 0, 12.2);
  judeRig.root.rotation.y = Math.PI;
  judeRig.setPose('idle');
  alignRigFeetToY(judeRig, 0);
  group.add(judeRig.root);

  const npcRigs: Partial<Record<CharacterRig['characterId'], CharacterRig>> = {
    jude: judeRig,
  };

  // -------------------------------------------------------------------------
  // 13. Walkable Bounds, Unobstructed Colliders & All 11 Hotspot Anchors
  // -------------------------------------------------------------------------
  const bounds: AABB = {
    minX: -9.2,
    maxX: 11.4,
    minZ: -9.8,
    maxZ: 14.2,
  };

  const colliders: AABB[] = [
    // Ocean perimeter blockers keeping Peyton on asphalt, pier, breakwater & headland
    { minX: -9.4, maxX: -3.12, minZ: -3.05, maxZ: 14.4 },
    { minX: 3.12, maxX: 11.6, minZ: -3.05, maxZ: 5.48 },
    { minX: 3.12, maxX: 4.82, minZ: 8.52, maxZ: 14.4 },
    { minX: 9.2, maxX: 11.6, minZ: -9.9, maxZ: -3.05 },

    // Mara's van (two staggered AABBs so open cab door side stays approachable)
    { minX: -6.58, maxX: -4.68, minZ: -8.25, maxZ: -6.35 },
    { minX: -5.72, maxX: -3.82, minZ: -6.45, maxZ: -4.55 },

    // Flickering payphone booth
    { minX: 3.95, maxX: 5.05, minZ: -4.95, maxZ: -3.85 },

    // Boathouse facade
    { minX: 6.2, maxX: 9.6, minZ: -8.8, maxZ: -4.8 },

    // Coast road gateposts (center opening remains walkable up to gate hotspot)
    { minX: -2.6, maxX: -1.9, minZ: -10.2, maxZ: -9.5 },
    { minX: 1.9, maxX: 2.6, minZ: -10.2, maxZ: -9.5 },

    // Breakwater bench & tackle box (clear of Z: 6.1..8.5 walkway)
    { minX: 3.45, maxX: 5.2, minZ: 5.45, maxZ: 6.08 },

    // Pinehaven Lighthouse circular plinth approximation (all 4 sides walkable)
    { minX: 6.0, maxX: 10.0, minZ: 9.3, maxZ: 12.7 },
    { minX: 6.4, maxX: 9.6, minZ: 8.85, maxZ: 13.15 },

    // Overlook low bench
    { minX: 7.7, maxX: 9.1, minZ: 13.32, maxZ: 13.72 },

    // Coastal pullout streetlamp base
    { minX: -8.15, maxX: -7.55, minZ: -3.75, maxZ: -3.15 },

    // Jude standing on the pier
    { minX: 0.48, maxX: 1.12, minZ: 11.88, maxZ: 12.52 },
  ];

  const hotspots: HotspotAnchor[] = [
    {
      id: 'act3_mara_van_door',
      position: { x: -3.72, y: 1.05, z: -6.15 },
      radius: 2.6,
      cameraTarget: { x: -4.65, y: 1.0, z: -6.35 },
    },
    {
      id: 'act3_four_track',
      position: { x: -4.15, y: 1.18, z: -4.92 },
      radius: 2.6,
      cameraTarget: { x: -4.6, y: 1.12, z: -5.2 },
    },
    {
      id: 'act3_payphone',
      position: { x: 3.95, y: 1.25, z: -3.95 },
      radius: 2.6,
      cameraTarget: { x: 4.5, y: 1.32, z: -4.4 },
    },
    {
      id: 'act3_boathouse_lock',
      position: { x: 6.02, y: 1.16, z: -6.8 },
      radius: 2.6,
      cameraTarget: { x: 6.12, y: 1.15, z: -6.8 },
    },
    {
      id: 'act3_pier_flowers',
      position: { x: -2.85, y: 0.96, z: 4.2 },
      radius: 2.6,
      cameraTarget: { x: -2.98, y: 0.88, z: 4.2 },
    },
    {
      id: 'act3_lantern_crate',
      position: { x: 3.72, y: 0.46, z: 5.92 },
      radius: 2.6,
      cameraTarget: { x: 3.72, y: 0.28, z: 5.88 },
    },
    {
      id: 'act3_lighthouse_door',
      position: { x: 6.12, y: 1.28, z: 10.02 },
      radius: 2.8,
      cameraTarget: { x: 6.38, y: 1.35, z: 10.18 },
    },
    {
      id: 'act3_lighthouse_calm',
      position: { x: 8.4, y: 0.95, z: 13.7 },
      radius: 2.8,
      cameraTarget: { x: 8.4, y: 1.05, z: 15.2 },
    },
    {
      id: 'act3_pier_edge',
      position: { x: -2.05, y: 0.96, z: 13.75 },
      radius: 2.6,
      cameraTarget: { x: -2.1, y: 0.86, z: 13.9 },
    },
    {
      id: 'act3_jude_rain',
      position: { x: 0.8, y: 1.48, z: 12.2 },
      radius: 2.8,
      cameraTarget: { x: 0.8, y: 1.46, z: 12.2 },
    },
    {
      id: 'act3_exit_kpine',
      position: { x: 0.0, y: 1.35, z: -9.5 },
      radius: 2.8,
      cameraTarget: { x: 0.0, y: 1.5, z: -11.0 },
    },
  ];

  // -------------------------------------------------------------------------
  // 14. Dynamic Visual State & Per-Frame Update
  // -------------------------------------------------------------------------
  let isTapeDecoded = false;
  let nextStormFlashAt = 8.5;
  let stormFlashIntensity = 0;
  let hazardFilament = 0;

  const applyVisualState = (storyState: StoryState): void => {
    const flags = storyState.flags;
    isTapeDecoded = Boolean(flags.flag_act3_tape_decoded || flags.tape_spliced);

    if (isTapeDecoded) {
      fourTrackLedMat.color.setHex(0x52f7ff);
      fourTrackLedMat.emissive.setHex(0x28ebff);
      fourTrackLedMat.emissiveIntensity = 2.8;
      fourTrackCyanLight.intensity = 1.65;
      vanResult.setHeadlightsFlicker(1.0);
    } else {
      fourTrackLedMat.color.setHex(0xff8c2a);
      fourTrackLedMat.emissive.setHex(0xff6b14);
      fourTrackLedMat.emissiveIntensity = 0.85;
      fourTrackCyanLight.intensity = 0;
    }

    const crateLooted = Boolean(flags.flag_act3_crate_looted);
    tackleLootGroup.visible = !crateLooted;
    tackleLidPivot.rotation.x = crateLooted ? -1.15 : -0.28;

    const lighthouseOpened = Boolean(flags.flag_act3_lighthouse_opened);
    lighthouseDoorSlit.visible = lighthouseOpened;
    lighthouseDoorGlowMat.emissiveIntensity = lighthouseOpened ? 1.35 : 0;
    lighthouseDoorLight.intensity = lighthouseOpened ? 1.55 : 0;

    const judeSlipped = Boolean(flags.flag_act3_jude_slipped);
    const readyForKpine = Boolean(flags.flag_act3_ready_for_kpine);
    shearedRailPivot.rotation.z = judeSlipped ? -0.58 : -0.18;
    shearedRailPivot.rotation.x = judeSlipped ? 0.36 : 0.08;

    if (judeSlipped && !readyForKpine) {
      judeRig.setPose('emotional_slump');
    } else {
      judeRig.setPose('idle');
    }

    leftGateLeaf.rotation.y = readyForKpine ? -0.55 : 0;
    rightGateLeaf.rotation.y = readyForKpine ? 0.55 : 0;
    gateLight.intensity = readyForKpine ? 2.4 : 1.5;
  };

  const update = (dt: number, elapsed: number, storyState: StoryState): void => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    water.update(elapsed);
    coastalSeagulls.update(safeDt, elapsed);
    mooredSkiff.update(safeDt, elapsed);
    pierRainRipples.update(safeDt, elapsed);

    // Sweeping Pinehaven Lighthouse volumetric beam (4-second cadence across opposing cones)
    if (beamPivot) {
      beamPivot.rotation.y += dt * (Math.PI / 4);
    }

    // 4-track tape reels spin gently once decoded (or twitch slowly before)
    const reelSpeed = isTapeDecoded ? 1.85 : 0.12 * Math.max(0, Math.sin(elapsed * 2.2));
    for (const reel of fourTrackReels) {
      reel.rotation.z -= dt * reelSpeed;
    }

    // Van headlights: drained battery sputter until decoded, steady beam afterward
    if (isTapeDecoded) {
      vanResult.setHeadlightsFlicker(1.0);
    } else {
      const sputter =
        Math.sin(elapsed * 19.0) * Math.sin(elapsed * 7.3) > 0.45 ? 0.08 : 0.38;
      const flicker = sputter + 0.12 * Math.sin(elapsed * 3.4);
      vanResult.setHeadlightsFlicker(flicker);
    }

    // Mara's van amber hazard blinkers with realistic incandescent relay warm-up/fade
    const hazardCycle = (elapsed % 0.94) / 0.94;
    const hazardOn = hazardCycle < 0.46;
    const filamentFlutter = isTapeDecoded
      ? 1.0
      : 0.86 + 0.14 * Math.sin(elapsed * 18.5);
    const hazardTarget = hazardOn ? filamentFlutter : 0;
    const hazardLambda = hazardOn ? 24 : 15;
    hazardFilament =
      safeDt > 0
        ? THREE.MathUtils.lerp(
            hazardFilament,
            hazardTarget,
            1 - Math.exp(-hazardLambda * safeDt),
          )
        : hazardTarget;
    hazardMat.emissiveIntensity = hazardFilament * 2.35;
    hazardFrontLight.intensity = hazardFilament * 0.65;
    hazardRearLight.intensity = hazardFilament * 0.55;

    // Flickering glass payphone booth ballast
    const boothPulse = Math.sin(elapsed * 27.0) * Math.cos(elapsed * 11.4);
    const boothFactor = boothPulse > 0.62 ? 0.22 : 0.88 + 0.12 * Math.sin(elapsed * 6.0);
    if (payphoneLight) {
      payphoneLight.intensity = 1.15 * boothFactor;
    }
    if (payphoneMarqueeMat) {
      payphoneMarqueeMat.emissiveIntensity = 0.85 * boothFactor;
    }

    // Harbor lamp gentle wind-pendulum sway & rain-wind shimmer
    const windGust = 0.85 + 0.25 * Math.sin(elapsed * 0.62);
    for (const lamp of harborLamps) {
      if (lamp.pivot.name !== 'SculptedHarborStreetLamp') {
        lamp.pivot.rotation.z =
          (Math.sin(elapsed * 2.15 + lamp.phase) * 0.044 +
            Math.sin(elapsed * 0.85 + lamp.phase * 1.3) * 0.022) *
          windGust;
        lamp.pivot.rotation.x =
          Math.cos(elapsed * 1.7 + lamp.phase) * 0.028 * windGust;
      }
      lamp.light.intensity =
        lamp.baseIntensity + Math.sin(elapsed * 3.1 + lamp.phase) * 0.14;
    }

    // Distant KPINE 91.7 FM bluff tower red aircraft warning strobe
    const strobeWave = Math.pow(Math.max(0, Math.sin(elapsed * 2.4)), 6);
    towerStrobeMat.emissiveIntensity = 0.4 + strobeWave * 3.2;

    // Gentle distant harbor buoy swell bob & soft red blink pulsing through coastal mist
    buoyGroup.position.y = -1.32 + Math.sin(elapsed * 1.15 + 0.7) * 0.09;
    buoyGroup.rotation.z = Math.sin(elapsed * 0.9 + 0.4) * 0.075;
    buoyGroup.rotation.x = Math.cos(elapsed * 0.75 + 1.1) * 0.055;
    const buoyPulse = Math.pow(Math.max(0, Math.sin(elapsed * 1.35 + 0.8)), 4);
    buoyBeaconMat.emissiveIntensity = 0.22 + buoyPulse * 2.85;
    buoyHaloMat.opacity = 0.05 + buoyPulse * 0.34;
    buoyHalo.scale.setScalar(0.82 + buoyPulse * 0.65);
    buoyLight.intensity = 0.15 + buoyPulse * 2.25;

    // Periodic distant storm lightning flash across the ocean
    if (elapsed >= nextStormFlashAt) {
      stormFlashIntensity = 1.0;
      nextStormFlashAt = elapsed + 10.5 + ((elapsed * 3.7) % 6.5);
    }
    if (stormFlashIntensity > 0) {
      stormFlashIntensity = Math.max(0, stormFlashIntensity - dt * 4.8);
    }
    stormFlashLight.intensity = stormFlashIntensity * 1.45;

    // Jude soaked in the rain on the pier
    const judeSlipped = Boolean(storyState.flags.flag_act3_jude_slipped);
    const readyForKpine = Boolean(storyState.flags.flag_act3_ready_for_kpine);
    if (judeSlipped && !readyForKpine) {
      judeRig.setPose('emotional_slump');
    } else {
      judeRig.setPose('idle');
    }
    updateCharacterRigAnimation(judeRig, dt, elapsed, 0, 1.7);
    alignRigFeetToY(judeRig, 0);
  };

  // -------------------------------------------------------------------------
  // 15. Moment of Calm Camera Sweep (Lighthouse Overlook in Indigo Rain)
  // -------------------------------------------------------------------------
  const momentOfCalmCamera = (t: number): { position: Vec3; lookAt: Vec3 } => {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);

    const posA: Vec3 = { x: 8.9, y: 1.65, z: 13.0 };
    const posB: Vec3 = { x: 6.4, y: 3.1, z: 15.8 };
    const posC: Vec3 = { x: 1.4, y: 4.8, z: 16.4 };

    const lookA: Vec3 = { x: 3.6, y: 0.75, z: 13.8 };
    const lookB: Vec3 = { x: 6.2, y: 4.6, z: 11.2 };
    const lookC: Vec3 = { x: 2.2, y: 2.6, z: 3.5 };

    if (clamped < 0.5) {
      const k = smoothstep(0, 0.5, clamped);
      return {
        position: lerpVec3(posA, posB, k),
        lookAt: lerpVec3(lookA, lookB, k),
      };
    }

    const k = smoothstep(0.5, 1.0, clamped);
    return {
      position: lerpVec3(posB, posC, k),
      lookAt: lerpVec3(lookB, lookC, k),
    };
  };

  // -------------------------------------------------------------------------
  // 16. Dispose Resources Cleanly
  // -------------------------------------------------------------------------
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    judeRig.dispose();
    water.dispose();
    coastalSeagulls.dispose();
    mooredSkiff.dispose();
    pierRainRipples.dispose();

    const disposedGeometries = new Set<THREE.BufferGeometry>();
    const disposedMaterials = new Set<THREE.Material>();

    group.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        obj.dispose();
        return;
      }
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeometries.has(obj.geometry)) {
          disposedGeometries.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || disposedMaterials.has(mat)) continue;
          disposedMaterials.add(mat);

          const matRecord = mat as unknown as Record<string, unknown>;
          for (const val of Object.values(matRecord)) {
            if (
              val &&
              typeof val === 'object' &&
              'isTexture' in val &&
              !sharedTextures.has(val as THREE.Texture)
            ) {
              (val as THREE.Texture).dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    for (const tex of localTextures) {
      tex.dispose();
    }
    localTextures.length = 0;
  };

  return {
    act: 3,
    group,
    colliders,
    bounds,
    spawnPoint: { x: 0.0, y: 0.0, z: -7.6 },
    spawnYaw: 0,
    skyPreset: 'indigo_rain',
    ambientId: 'coastal_rain',
    defaultTrack: 'pier_rain_elegy',
    hotspots,
    npcRigs,
    update,
    applyVisualState,
    momentOfCalmCamera,
    dispose,
  };
}
