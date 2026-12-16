import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type {
  AABB,
  CharacterId,
  CharacterRig,
  HotspotAnchor,
  SceneBuilderResult,
  StoryState,
  Vec3,
} from '../types';
import {
  createCharcoalWallTexture,
  createPosterTexture,
  getTexture,
} from '../art/textures';
import {
  createEmissiveGlowMaterial,
  createGodRayCone,
  createPainterlyMaterial,
  createWaterMesh,
} from '../art/shaders';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import { loadGltfProp } from '../art/modelLoader';
import {
  createFloatingMemoryPages,
  createRainSplashRipples,
} from '../art/livingWorld';
import { audioEngine } from '../audio/AudioEngine';
import {
  createAmpStack,
  createBenchOrCrate,
  createBrokenVinylCluster,
  createFairyLights,
  createLighthouse,
  createMemoryMonolith,
  createMicStand,
  createNeonSign,
  createRadioConsole,
  createTapeReelDeck,
  createTurntable,
  createVinylCrate,
} from '../art/props';

interface MonolithVisual {
  root: THREE.Group;
  body: THREE.Object3D | null;
  ring: THREE.Object3D | null;
  light: THREE.PointLight | null;
  baseIntensity: number;
  phase: number;
  seenFlag: string;
  isSeen: boolean;
}

interface OverheadSculpture {
  pivot: THREE.Group;
  baseY: number;
  spinSpeed: number;
  bobPhase: number;
  axis: 'y' | 'z';
}

interface StormCloudCluster {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
}

interface HarborWindowBucket {
  material: THREE.MeshStandardMaterial;
  baseIntensity: number;
  speed: number;
  phase: number;
  amp: number;
}

function addBoxMesh(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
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

const _rigFootBox = new THREE.Box3();
const _rigLegBox = new THREE.Box3();

function alignRigFeetToY(rig: CharacterRig, targetY = 0): void {
  rig.root.updateMatrixWorld(true);
  _rigFootBox.makeEmpty();
  _rigLegBox.setFromObject(rig.leftLeg);
  if (!_rigLegBox.isEmpty()) _rigFootBox.union(_rigLegBox);
  _rigLegBox.setFromObject(rig.rightLeg);
  if (!_rigLegBox.isEmpty()) _rigFootBox.union(_rigLegBox);
  if (_rigFootBox.isEmpty()) {
    _rigFootBox.setFromObject(rig.root);
  }
  if (!_rigFootBox.isEmpty() && Number.isFinite(_rigFootBox.min.y)) {
    rig.root.position.y += targetY - _rigFootBox.min.y;
  }
}

function createGiantVinylSculpture(
  radius: number,
  labelColor: number,
  grooveTexture: THREE.Texture,
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = 'GiantVinylSculpture';

  const discMat = new THREE.MeshPhysicalMaterial({
    color: 0x151722,
    map: grooveTexture,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.08, 40),
    discMat,
  );
  pivot.add(disc);

  const rimGlow = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.02, 0.028, 10, 48),
    createEmissiveGlowMaterial(labelColor, 1.35),
  );
  rimGlow.rotation.x = Math.PI / 2;
  pivot.add(rimGlow);

  const labelMat = new THREE.MeshStandardMaterial({
    color: labelColor,
    emissive: labelColor,
    emissiveIntensity: 0.48,
    roughness: 0.45,
  });
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, 0.09, 28),
    labelMat,
  );
  pivot.add(label);

  const spindleHole = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.06, radius * 0.06, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: 0x0b0c12, roughness: 0.8 }),
  );
  pivot.add(spindleHole);

  return pivot;
}

function createGiantCassetteReel(radius: number, accentColor: number): THREE.Group {
  const reel = new THREE.Group();
  reel.name = 'GiantCassetteReel';

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xbec8d8,
    roughness: 0.32,
    metalness: 0.78,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0x261816,
    roughness: 0.45,
    metalness: 0.15,
  });
  const accentMat = createEmissiveGlowMaterial(accentColor, 1.45);

  const backRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.26, radius, 28),
    metalMat,
  );
  backRing.position.z = -0.09;
  backRing.material.side = THREE.DoubleSide;
  reel.add(backRing);

  const frontRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.26, radius, 28),
    metalMat,
  );
  frontRing.position.z = 0.09;
  frontRing.material.side = THREE.DoubleSide;
  reel.add(frontRing);

  const outerGlow = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.022, 8, 36),
    accentMat,
  );
  outerGlow.position.z = 0.095;
  reel.add(outerGlow);

  const tapeSpool = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, 0.16, 28),
    tapeMat,
  );
  tapeSpool.rotation.x = Math.PI / 2;
  reel.add(tapeSpool);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.22, 18),
    metalMat,
  );
  hub.rotation.x = Math.PI / 2;
  reel.add(hub);

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 0.14, radius * 0.68, 0.025),
      metalMat,
    );
    spoke.position.set(
      Math.cos(angle) * radius * 0.56,
      Math.sin(angle) * radius * 0.56,
      0.095,
    );
    spoke.rotation.z = angle - Math.PI / 2;
    reel.add(spoke);
  }

  return reel;
}

function createWaterTower(
  woodTexture: THREE.Texture,
  rustTexture: THREE.Texture,
): THREE.Group {
  const tower = new THREE.Group();
  tower.name = 'RooftopWaterTower';

  const steelMat = createPainterlyMaterial({
    color: 0x3b414c,
    customTexture: rustTexture,
    roughness: 0.74,
    metalness: 0.52,
    rimColor: 0x8da4d0,
    rimStrength: 0.24,
  });
  const cedarMat = createPainterlyMaterial({
    color: 0x6f513b,
    customTexture: woodTexture,
    roughness: 0.85,
    rimColor: 0x8ba2d4,
    rimStrength: 0.22,
  });
  const hoopMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    roughness: 0.5,
    metalness: 0.72,
  });

  // 4 splayed steel legs grounded at y = 0
  const legCorners: [number, number][] = [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ];
  for (const [lx, lz] of legCorners) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 3.35, 0.14),
      steelMat,
    );
    leg.position.set(lx * 0.88, 1.65, lz * 0.88);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    leg.rotation.x = lz > 0 ? -0.08 : 0.08;
    leg.castShadow = true;
    leg.receiveShadow = true;
    tower.add(leg);

    const footPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.32),
      hoopMat,
    );
    footPad.position.set(lx, 0.04, lz);
    tower.add(footPad);
  }

  // Cross-bracing beams
  for (const by of [1.2, 2.35]) {
    for (const side of [-1, 1]) {
      addBoxMesh(tower, 1.78, 0.08, 0.08, steelMat, 0, by, side * 0.82);
      addBoxMesh(tower, 0.08, 0.08, 1.78, steelMat, side * 0.82, by, 0);
    }
  }

  // Timber platform under tank
  addBoxMesh(tower, 2.4, 0.16, 2.4, steelMat, 0, 3.28, 0);

  // Cylindrical cedar tank
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.28, 1.32, 2.25, 22),
    cedarMat,
  );
  tank.position.y = 4.48;
  tank.castShadow = true;
  tank.receiveShadow = true;
  tower.add(tank);

  // Iron tension hoops around tank
  for (const hy of [3.65, 4.15, 4.7, 5.25]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(1.315, 0.025, 8, 28),
      hoopMat,
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    tower.add(hoop);
  }

  // Conical weathered roof + finial
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.48, 0.95, 22),
    steelMat,
  );
  roof.position.y = 6.06;
  roof.castShadow = true;
  tower.add(roof);

  const finial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.04, 0.55, 8),
    hoopMat,
  );
  finial.position.y = 6.72;
  tower.add(finial);

  // Maintenance ladder along +X side
  for (const lz of [-0.18, 0.18]) {
    addBoxMesh(tower, 0.04, 5.2, 0.04, hoopMat, 1.24, 2.6, lz);
  }
  for (let r = 0; r < 14; r++) {
    addBoxMesh(tower, 0.03, 0.03, 0.36, hoopMat, 1.24, 0.4 + r * 0.35, 0);
  }

  return tower;
}

function createFmRepeaterMast(
  rustTexture: THREE.Texture,
): { group: THREE.Group; beaconMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.name = 'FmRepeaterMast';

  const alumMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    roughness: 0.35,
    metalness: 0.82,
  });
  const baseMat = createPainterlyMaterial({
    color: 0x4b505a,
    customTexture: rustTexture,
    roughness: 0.72,
    metalness: 0.45,
  });

  // Heavy weighted tripod base plate
  addBoxMesh(group, 1.15, 0.1, 1.15, baseMat, 0, 0.05, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.045, 1.35, 8),
      alumMat,
    );
    strut.position.set(Math.cos(ang) * 0.28, 0.62, Math.sin(ang) * 0.28);
    strut.rotation.z = Math.cos(ang) * 0.4;
    strut.rotation.x = -Math.sin(ang) * 0.4;
    strut.castShadow = true;
    group.add(strut);
  }

  // Telescoping aluminum mast
  const lowerMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.065, 3.2, 12),
    alumMat,
  );
  lowerMast.position.y = 1.65;
  lowerMast.castShadow = true;
  group.add(lowerMast);

  const upperMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.045, 3.1, 10),
    alumMat,
  );
  upperMast.position.y = 4.65;
  upperMast.castShadow = true;
  group.add(upperMast);

  // Cross-dipole Yagi/FM arms near top
  for (const [armY, armLen, rotY] of [
    [4.6, 1.35, 0.2],
    [5.2, 1.15, 0.2],
    [5.75, 0.88, Math.PI / 2 + 0.2],
  ] as [number, number, number][]) {
    const dipole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, armLen, 8),
      alumMat,
    );
    dipole.rotation.z = Math.PI / 2;
    dipole.rotation.y = rotY;
    dipole.position.y = armY;
    group.add(dipole);
  }

  // Blinking red/amber aircraft beacon on top
  const beaconMat = createEmissiveGlowMaterial(0xff3848, 2.2);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), beaconMat);
  beacon.position.y = 6.22;
  group.add(beacon);

  // Guy-wires staked down toward rooftop floor
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x20242c,
    roughness: 0.6,
    metalness: 0.5,
  });
  for (const [wx, wz] of [
    [-0.95, 0.95],
    [0.95, 0.95],
    [0.85, -0.95],
  ] as [number, number][]) {
    const start = new THREE.Vector3(0, 4.1, 0);
    const end = new THREE.Vector3(wx, 0.05, wz);
    const curve = new THREE.LineCurve3(start, end);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.008, 5, false), wireMat);
    group.add(wire);
  }

  return { group, beaconMat };
}

function createStarfieldPoints(): THREE.Points {
  const count = 420;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  let seed = 91789;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const side = rand() > 0.5 ? 1 : -1;
    const x = side * (5.5 + rand() * 22);
    const y = -10 + rand() * 22;
    const z = -26 + rand() * 32;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const tint = rand();
    if (tint < 0.5) {
      colors[i * 3] = 0.72;
      colors[i * 3 + 1] = 0.8;
      colors[i * 3 + 2] = 1.0;
    } else if (tint < 0.85) {
      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.84;
      colors[i * 3 + 2] = 0.58;
    } else {
      colors[i * 3] = 0.96;
      colors[i * 3 + 1] = 0.55;
      colors[i * 3 + 2] = 0.88;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'CorridorStarlitVoid';
  return points;
}

function createLightningBoltMesh(): {
  mesh: THREE.LineSegments;
  material: THREE.LineBasicMaterial;
} {
  const vertices: number[] = [];
  const addBranch = (
    sx: number,
    sy: number,
    sz: number,
    segments: number,
    stepY: number,
    spread: number,
    seedInit: number,
  ): void => {
    let seed = seedInit;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let cx = sx;
    let cy = sy;
    let cz = sz;
    for (let i = 0; i < segments; i++) {
      const nx = cx + (rand() - 0.5) * spread;
      const ny = cy - stepY;
      const nz = cz + (rand() - 0.5) * (spread * 0.4);
      vertices.push(cx, cy, cz, nx, ny, nz);
      cx = nx;
      cy = ny;
      cz = nz;
    }
  };

  addBranch(-11, 34, 58, 9, 3.1, 3.8, 101);
  addBranch(14, 36, 62, 8, 3.0, 3.4, 202);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0xdceeff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const mesh = new THREE.LineSegments(geo, material);
  mesh.name = 'StormLightningBolts';
  return { mesh, material };
}

export function buildAct5Scene(): SceneBuilderResult {
  const group = new THREE.Group();
  group.name = 'Act5StormFinaleScene';

  const colliders: AABB[] = [];
  const sharedTextures = new Set<THREE.Texture>();
  const customTextures: THREE.Texture[] = [];

  const trackShared = (tex: THREE.Texture): THREE.Texture => {
    sharedTextures.add(tex);
    return tex;
  };
  const trackCustom = (tex: THREE.Texture): THREE.Texture => {
    customTextures.push(tex);
    return tex;
  };

  const woodPierTex = trackShared(getTexture('wood_pier', 4, 8));
  const woodCrateTex = trackShared(getTexture('wood_floor', 2, 2));
  const vinylGrooveTex = trackShared(getTexture('vinyl_groove', 1, 1));
  const concreteRoofTex = trackShared(getTexture('concrete_rooftop', 6, 6));
  const clubBrickTex = trackShared(getTexture('club_brick', 5, 1.5));
  const rustyMetalTex = trackShared(getTexture('rusty_metal', 2, 2));

  const charcoalTex = trackCustom(createCharcoalWallTexture());
  const posterBsideTex = trackCustom(
    createPosterTexture('SIDE B', '91.7 FM', '#17192d', '#ffb85c'),
  );
  const posterStaticTex = trackCustom(
    createPosterTexture('THE STATIC ROOM', 'PINEHAVEN', '#1d1229', '#e852ff'),
  );

  // =========================================================================
  // LIGHTING & STORM ATMOSPHERE
  // =========================================================================
  const stormFog = new THREE.FogExp2(0x1e2438, 0.0145);

  const hemiLight = new THREE.HemisphereLight(0x7084c4, 0x16182c, 0.95);
  group.add(hemiLight);

  const moonKeyLight = new THREE.DirectionalLight(0xa3bef5, 1.05);
  moonKeyLight.position.set(11, 22, -6);
  moonKeyLight.castShadow = true;
  moonKeyLight.shadow.mapSize.set(2048, 2048);
  moonKeyLight.shadow.camera.near = 2;
  moonKeyLight.shadow.camera.far = 55;
  moonKeyLight.shadow.camera.left = -16;
  moonKeyLight.shadow.camera.right = 16;
  moonKeyLight.shadow.camera.top = 24;
  moonKeyLight.shadow.camera.bottom = -24;
  moonKeyLight.shadow.bias = -0.0005;
  group.add(moonKeyLight);

  const stormLightningLight = new THREE.DirectionalLight(0xd9ecff, 0);
  stormLightningLight.position.set(-14, 28, 30);
  group.add(stormLightningLight);

  const { mesh: lightningBolts, material: lightningBoltMat } =
    createLightningBoltMesh();
  group.add(lightningBolts);

  // =========================================================================
  // ZONE 1: INK-AND-VINYL MEMORY CORRIDOR (Z: -18..0, X: -4.5..4.5)
  // =========================================================================
  const corridorGroup = new THREE.Group();
  corridorGroup.name = 'MemoryCorridorZone';
  group.add(corridorGroup);

  // Surreal midnight-indigo floating wooden catwalk
  const catwalkMat = createPainterlyMaterial({
    color: 0x3b416c,
    customTexture: woodPierTex,
    roughness: 0.78,
    metalness: 0.08,
    rimColor: 0x8094ff,
    rimStrength: 0.34,
  });
  addBoxMesh(corridorGroup, 9.0, 0.24, 18.2, catwalkMat, 0, -0.12, -8.9, false, true);

  // Dark indigo timber cross-ties & edge rails along X = +-4.42
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x1f2238,
    roughness: 0.72,
    metalness: 0.25,
  });
  const edgeGlowMat = createEmissiveGlowMaterial(0x5268ff, 1.1);

  for (let z = -17.5; z <= -0.5; z += 2.5) {
    addBoxMesh(corridorGroup, 9.3, 0.14, 0.22, railMat, 0, -0.25, z, false, false);
    for (const side of [-1, 1]) {
      addBoxMesh(corridorGroup, 0.1, 0.85, 0.1, railMat, side * 4.42, 0.42, z);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), edgeGlowMat);
      cap.position.set(side * 4.42, 0.87, z);
      corridorGroup.add(cap);
    }
  }
  for (const side of [-1, 1]) {
    addBoxMesh(corridorGroup, 0.05, 0.04, 17.8, railMat, side * 4.42, 0.78, -9.0);
    addBoxMesh(corridorGroup, 0.04, 0.03, 17.8, edgeGlowMat, side * 4.42, 0.02, -9.0, false, false);
  }

  // Keep player safely on the floating wooden catwalk in Zone 1
  colliders.push(
    { minX: -9.0, maxX: -4.4, minZ: -18.5, maxZ: -0.15 },
    { minX: 4.4, maxX: 9.0, minZ: -18.5, maxZ: -0.15 },
  );

  // Starlit void & floating ink-sketchbook fragments outside the catwalk
  const starfield = createStarfieldPoints();
  corridorGroup.add(starfield);

  // Drifting & tumbling memory pages and vinyl sleeves along the Memory Corridor catwalk
  const memoryPages = createFloatingMemoryPages(22, {
    minX: -4.2,
    maxX: 4.2,
    minY: 0.45,
    maxY: 6.2,
    minZ: -16.8,
    maxZ: -1.4,
  });
  corridorGroup.add(memoryPages.group);

  const inkBackdropMat = new THREE.MeshStandardMaterial({
    map: charcoalTex,
    color: 0x6c75a8,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const posterMatA = new THREE.MeshStandardMaterial({
    map: posterBsideTex,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const posterMatB = new THREE.MeshStandardMaterial({
    map: posterStaticTex,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });

  const floatingSketchSpecs: {
    x: number;
    y: number;
    z: number;
    ry: number;
    rz: number;
    w: number;
    h: number;
    mat: THREE.Material;
  }[] = [
    { x: -7.4, y: 2.5, z: -15.0, ry: 0.65, rz: -0.06, w: 2.6, h: 3.2, mat: inkBackdropMat },
    { x: 7.8, y: 3.1, z: -12.5, ry: -0.72, rz: 0.08, w: 2.4, h: 3.4, mat: posterMatA },
    { x: -7.9, y: 2.8, z: -7.0, ry: 0.78, rz: 0.05, w: 2.3, h: 3.3, mat: posterMatB },
    { x: 7.5, y: 2.3, z: -4.2, ry: -0.6, rz: -0.07, w: 2.8, h: 3.1, mat: inkBackdropMat },
  ];
  const floatingPanels: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  for (let i = 0; i < floatingSketchSpecs.length; i++) {
    const spec = floatingSketchSpecs[i];
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.w, spec.h),
      spec.mat,
    );
    panel.position.set(spec.x, spec.y, spec.z);
    panel.rotation.set(0, spec.ry, spec.rz);
    corridorGroup.add(panel);
    floatingPanels.push({ mesh: panel, baseY: spec.y, phase: i * 1.4 });
  }

  // Giant slowly rotating Vinyl & Cassette Reel sculptures overhead
  const overheadSculptures: OverheadSculpture[] = [];

  const vinylSpecs: {
    x: number;
    y: number;
    z: number;
    r: number;
    color: number;
    rx: number;
    rz: number;
    spin: number;
  }[] = [
    { x: -1.6, y: 6.1, z: -13.6, r: 2.05, color: 0xff9e3d, rx: 0.38, rz: -0.22, spin: 0.22 },
    { x: 1.9, y: 6.5, z: -8.6, r: 2.3, color: 0xff3d9a, rx: 0.34, rz: 0.25, spin: -0.18 },
    { x: -0.3, y: 6.8, z: -3.4, r: 1.95, color: 0x3de0ff, rx: 0.42, rz: 0.08, spin: 0.2 },
  ];
  for (let i = 0; i < vinylSpecs.length; i++) {
    const vs = vinylSpecs[i];
    const holder = new THREE.Group();
    holder.position.set(vs.x, vs.y, vs.z);
    holder.rotation.set(vs.rx, 0, vs.rz);
    const vinyl = createGiantVinylSculpture(vs.r, vs.color, vinylGrooveTex);
    holder.add(vinyl);
    corridorGroup.add(holder);
    overheadSculptures.push({
      pivot: vinyl,
      baseY: 0,
      spinSpeed: vs.spin,
      bobPhase: i * 1.1,
      axis: 'y',
    });
  }

  const reelBridgeSpecs: { z: number; y: number; color: number }[] = [
    { z: -11.0, y: 5.5, color: 0x8e72ff },
    { z: -5.6, y: 5.7, color: 0xff5a9d },
  ];
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x1d1314,
    roughness: 0.38,
    metalness: 0.2,
  });
  for (let i = 0; i < reelBridgeSpecs.length; i++) {
    const rb = reelBridgeSpecs[i];
    for (const side of [-1, 1]) {
      const reel = createGiantCassetteReel(0.95, rb.color);
      reel.position.set(side * 1.65, rb.y, rb.z);
      reel.rotation.y = side * -0.18;
      corridorGroup.add(reel);
      overheadSculptures.push({
        pivot: reel,
        baseY: rb.y,
        spinSpeed: side * -0.36,
        bobPhase: i * 1.7 + (side > 0 ? 0.5 : 0),
        axis: 'z',
      });
    }
    const tapeCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-1.65, rb.y - 0.72, rb.z),
      new THREE.Vector3(0, rb.y - 1.25, rb.z + 0.15),
      new THREE.Vector3(1.65, rb.y - 0.72, rb.z),
    );
    const tapeRibbon = new THREE.Mesh(
      new THREE.TubeGeometry(tapeCurve, 18, 0.032, 6, false),
      ribbonMat,
    );
    corridorGroup.add(tapeRibbon);
  }

  // 4 Glowing Color-Coded Memory Monoliths (act5_monolith_1..4)
  const monolithSpecs: {
    id: string;
    flag: string;
    color: number;
    x: number;
    z: number;
    rotY: number;
  }[] = [
    {
      id: 'act5_monolith_1',
      flag: 'flag_act5_m1_seen',
      color: 0xff9e3d,
      x: -2.85,
      z: -13.5,
      rotY: 0.42,
    },
    {
      id: 'act5_monolith_2',
      flag: 'flag_act5_m2_seen',
      color: 0xff3d9a,
      x: 2.85,
      z: -11.0,
      rotY: -0.42,
    },
    {
      id: 'act5_monolith_3',
      flag: 'flag_act5_m3_seen',
      color: 0x3de0ff,
      x: -2.85,
      z: -8.5,
      rotY: 0.42,
    },
    {
      id: 'act5_monolith_4',
      flag: 'flag_act5_m4_seen',
      color: 0xff3838,
      x: 2.85,
      z: -6.0,
      rotY: -0.42,
    },
  ];

  const monolithVisuals: MonolithVisual[] = [];
  for (let i = 0; i < monolithSpecs.length; i++) {
    const ms = monolithSpecs[i];
    const monolith = createMemoryMonolith(ms.color);
    monolith.position.set(ms.x, 0, ms.z);
    monolith.rotation.y = ms.rotY;
    corridorGroup.add(monolith);

    // Subtle obsidian/brass plinth disc beneath each monolith
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.86, 0.08, 16),
      railMat,
    );
    plinth.position.set(ms.x, 0.04, ms.z);
    plinth.receiveShadow = true;
    corridorGroup.add(plinth);

    const body = monolith.children[0] ?? null;
    let ring: THREE.Object3D | null = null;
    let light: THREE.PointLight | null = null;
    monolith.traverse((child) => {
      if (child instanceof THREE.PointLight) {
        light = child;
      } else if (
        child instanceof THREE.Mesh &&
        child.geometry instanceof THREE.TorusGeometry
      ) {
        ring = child;
      }
    });

    monolithVisuals.push({
      root: monolith,
      body,
      ring,
      light,
      baseIntensity: light ? (light as THREE.PointLight).intensity : 1.6,
      phase: i * 1.25,
      seenFlag: ms.flag,
      isSeen: false,
    });

    colliders.push({
      minX: ms.x - 0.7,
      maxX: ms.x + 0.7,
      minZ: ms.z - 0.55,
      maxZ: ms.z + 0.55,
    });
  }

  // Shattered vinyl accent near corridor entrance
  const brokenVinyl = createBrokenVinylCluster();
  brokenVinyl.position.set(1.5, 0.01, -15.2);
  brokenVinyl.rotation.y = -0.4;
  corridorGroup.add(brokenVinyl);

  // Elena's Sunlit Turntable Island (Z = -3.0, X = 0)
  const elenaIsland = new THREE.Group();
  elenaIsland.name = 'ElenaSunlitIsland';
  corridorGroup.add(elenaIsland);

  const sunlitWoodMat = createPainterlyMaterial({
    color: 0xdca86c,
    customTexture: woodCrateTex,
    roughness: 0.65,
    rimColor: 0xffe4a0,
    rimStrength: 0.35,
  });
  addBoxMesh(elenaIsland, 2.8, 0.04, 2.4, sunlitWoodMat, 0.2, 0.02, -3.05, false, true);

  const sunPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffdf96,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sunPool = new THREE.Mesh(new THREE.CircleGeometry(1.75, 32), sunPoolMat);
  sunPool.rotation.x = -Math.PI / 2;
  sunPool.position.set(0.2, 0.045, -3.05);
  elenaIsland.add(sunPool);

  // Turntable stand + walnut turntable + vinyl crate
  const turntableStand = createBenchOrCrate(0.86, 0.54, 0.74);
  turntableStand.position.set(-0.05, 0.04, -3.0);
  elenaIsland.add(turntableStand);

  const elenaTurntable = createTurntable(true);
  elenaTurntable.position.set(-0.05, 0.78, -3.0);
  elenaIsland.add(elenaTurntable);
  const elenaPlatter = elenaTurntable.getObjectByName('platter') ?? null;

  const elenaCrate = createVinylCrate();
  elenaCrate.position.set(-0.72, 0.04, -3.08);
  elenaCrate.rotation.y = 0.22;
  elenaIsland.add(elenaCrate);

  colliders.push({
    minX: -0.98,
    maxX: 0.45,
    minZ: -3.38,
    maxZ: -2.62,
  });

  // Warm golden god-ray shaft + warm light
  const elenaGodRay = createGodRayCone({
    color: 0xffd584,
    opacity: 0.25,
    radiusTop: 0.55,
    radiusBottom: 2.35,
    height: 9.2,
  });
  elenaGodRay.position.set(0.2, 4.62, -3.05);
  elenaIsland.add(elenaGodRay);
  const elenaGodRayMat = elenaGodRay.material as THREE.ShaderMaterial;

  const elenaSunLight = new THREE.PointLight(0xffcf78, 3.0, 9.5, 1.4);
  elenaSunLight.position.set(0.2, 3.8, -2.85);
  elenaIsland.add(elenaSunLight);

  // Subtle warm golden-amber accent lights flanking Elena's turntable island
  // to deepen the intimate contrast against the cold void and storm rooftop
  const elenaAmberDeckLight = new THREE.PointLight(0xffb44c, 1.05, 6.2, 1.6);
  elenaAmberDeckLight.position.set(-0.9, 1.05, -3.25);
  elenaIsland.add(elenaAmberDeckLight);

  const elenaAmberHaloLight = new THREE.PointLight(0xffcc6e, 0.9, 6.8, 1.5);
  elenaAmberHaloLight.position.set(1.35, 1.5, -2.35);
  elenaIsland.add(elenaAmberHaloLight);

  // Translucent Elena standing softly beside the turntable (flush on sunlit deck y = 0.04)
  const elenaRig = createCharacterRig('elena', { ghost: true });
  elenaRig.root.position.set(0.95, 0.04, -3.15);
  elenaRig.root.rotation.y = -2.42;
  elenaRig.setPose('idle');
  elenaRig.setGhostOpacity?.(0.62);
  alignRigFeetToY(elenaRig, 0.04);
  elenaIsland.add(elenaRig.root);

  colliders.push({
    minX: 0.62,
    maxX: 1.28,
    minZ: -3.48,
    maxZ: -2.82,
  });

  // =========================================================================
  // NEON THRESHOLD PORTAL (Z = 0)
  // =========================================================================
  const thresholdGroup = new THREE.Group();
  thresholdGroup.name = 'NeonThreshold';
  group.add(thresholdGroup);

  const brickWallMat = createPainterlyMaterial({
    color: 0x5c414f,
    customTexture: clubBrickTex,
    roughness: 0.84,
    rimColor: 0xff77be,
    rimStrength: 0.22,
  });
  const doorSteelMat = createPainterlyMaterial({
    color: 0x3b404c,
    customTexture: rustyMetalTex,
    roughness: 0.62,
    metalness: 0.55,
  });

  // Flanking bulkhead walls leaving clear 3.5m doorway X: -1.75..1.75
  addBoxMesh(thresholdGroup, 6.45, 3.1, 0.55, brickWallMat, -4.975, 1.55, 0);
  addBoxMesh(thresholdGroup, 6.45, 3.1, 0.55, brickWallMat, 4.975, 1.55, 0);
  addBoxMesh(thresholdGroup, 3.7, 0.6, 0.58, brickWallMat, 0, 2.8, 0);

  colliders.push(
    { minX: -8.25, maxX: -1.75, minZ: -0.35, maxZ: 0.35 },
    { minX: 1.75, maxX: 8.25, minZ: -0.35, maxZ: 0.35 },
  );

  // Cracked pink neon frame outlining the threshold portal
  const thresholdNeonMat = createEmissiveGlowMaterial(0xff42a1, 2.0);
  for (const side of [-1, 1]) {
    const postTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 2.48, 8),
      thresholdNeonMat,
    );
    postTube.position.set(side * 1.72, 1.24, -0.28);
    thresholdGroup.add(postTube);
  }
  const topNeonTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 3.5, 8),
    thresholdNeonMat,
  );
  topNeonTube.rotation.z = Math.PI / 2;
  topNeonTube.position.set(0, 2.48, -0.28);
  thresholdGroup.add(topNeonTube);

  const thresholdLight = new THREE.PointLight(0xff42a1, 1.8, 6.8, 1.6);
  thresholdLight.position.set(0, 2.25, -0.55);
  thresholdGroup.add(thresholdLight);

  // Hinged steel fire door tucked cleanly against the left jamb when open
  const thresholdDoorPivot = new THREE.Group();
  thresholdDoorPivot.name = 'ThresholdFireDoor';
  thresholdDoorPivot.position.set(-1.66, 0, 0.14);
  thresholdDoorPivot.rotation.y = -1.18;
  thresholdGroup.add(thresholdDoorPivot);

  addBoxMesh(thresholdDoorPivot, 1.28, 2.42, 0.07, doorSteelMat, 0.64, 1.21, 0);
  const crashBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xc8cfd8, roughness: 0.3, metalness: 0.8 }),
  );
  crashBar.position.set(0.64, 1.08, -0.05);
  thresholdDoorPivot.add(crashBar);

  // Real Poly Haven industrial wall lamp mounted on the rooftop parapet exit bulkhead
  const exitWallLamp = loadGltfProp('industrial_wall_lamp', {
    targetHeight: 0.35,
    position: [2.05, 2.02, 0.275],
    rotationY: 0,
    castShadow: true,
    receiveShadow: true,
  });
  thresholdGroup.add(exitWallLamp);

  const exitWallLampLight = new THREE.PointLight(0xffca80, 0.9, 4.5, 1.8);
  exitWallLampLight.position.set(2.05, 2.05, 0.52);
  thresholdGroup.add(exitWallLampLight);

  // Real sculpted ./models/street_lamp.glb near the Memory Corridor / Rooftop exit threshold
  const thresholdLampAnchor = new THREE.Group();
  thresholdLampAnchor.name = 'ThresholdSculptedStreetLamp';
  thresholdLampAnchor.position.set(3.35, 0, -1.35);
  thresholdLampAnchor.rotation.y = -Math.PI * 0.35;
  corridorGroup.add(thresholdLampAnchor);

  const thresholdLampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 10, 8),
    createEmissiveGlowMaterial(0xffc068, 1.9),
  );
  thresholdLampBulb.position.set(0, 2.86, 0.95);
  thresholdLampAnchor.add(thresholdLampBulb);

  const thresholdLampCone = createGodRayCone({
    color: 0xffbc62,
    opacity: 0.15,
    radiusTop: 0.18,
    radiusBottom: 1.65,
    height: 2.9,
  });
  thresholdLampCone.position.set(0, 1.44, 0.95);
  thresholdLampAnchor.add(thresholdLampCone);

  const thresholdLampPool = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffba5c,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  thresholdLampPool.rotation.x = -Math.PI / 2;
  thresholdLampPool.position.set(0, 0.014, 0.95);
  thresholdLampAnchor.add(thresholdLampPool);

  const thresholdStreetLampLight = new THREE.PointLight(0xffb85c, 1.95, 9.5, 1.45);
  thresholdStreetLampLight.position.set(0, 2.78, 0.95);
  thresholdLampAnchor.add(thresholdStreetLampLight);

  colliders.push({ minX: 3.05, maxX: 3.65, minZ: -1.65, maxZ: -1.05 });

  void loadRawGlb('./models/street_lamp.glb').then((template) => {
    if (!template || disposed) return;
    const lampMesh = cloneGlbNormalized(template, {
      targetHeight: 3.3,
      castShadow: true,
      receiveShadow: true,
      sharedTextures,
    });
    thresholdLampAnchor.add(lampMesh);
  });

  // =========================================================================
  // ZONE 2: STORM-TORN ROOFTOP OF THE STATIC ROOM (Z: 0..16, X: -8..8)
  // =========================================================================
  const rooftopGroup = new THREE.Group();
  rooftopGroup.name = 'StormRooftopZone';
  group.add(rooftopGroup);

  const concreteRoofMat = createPainterlyMaterial({
    color: 0x626b7c,
    customTexture: concreteRoofTex,
    roughness: 0.34,
    metalness: 0.16,
    rimColor: 0x9bc0ff,
    rimStrength: 0.28,
  });
  addBoxMesh(rooftopGroup, 16.4, 0.4, 16.4, concreteRoofMat, 0, -0.2, 8.0, false, true);

  // Reflective rainwater puddles across the concrete roof
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2234,
    roughness: 0.06,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.72,
  });
  for (const [px, pz, rx, rz, rot] of [
    [-0.8, 3.8, 1.8, 1.2, 0.4],
    [1.4, 8.6, 2.1, 1.45, -0.35],
    [-1.2, 12.6, 1.6, 1.05, 0.25],
  ] as [number, number, number, number, number][]) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.rotation.z = rot;
    puddle.scale.set(rx, rz, 1);
    puddle.position.set(px, 0.008, pz);
    puddle.receiveShadow = true;
    rooftopGroup.add(puddle);
  }

  // Living rain splash ripples across the storm-drenched rooftop concrete
  const rainRipples = createRainSplashRipples(
    {
      minX: -7.2,
      maxX: 7.2,
      minZ: 0.8,
      maxZ: 15.2,
      y: 0.004,
    },
    34,
  );
  rooftopGroup.add(rainRipples.group);

  // Brick parapet walls & stone coping around perimeter
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0x828894,
    roughness: 0.74,
  });
  // Left parapet (X = -8)
  addBoxMesh(rooftopGroup, 0.45, 1.04, 16.1, brickWallMat, -7.95, 0.52, 8.05);
  addBoxMesh(rooftopGroup, 0.52, 0.1, 16.2, copingMat, -7.95, 1.07, 8.05);
  // Right parapet (X = +8)
  addBoxMesh(rooftopGroup, 0.45, 1.04, 16.1, brickWallMat, 7.95, 0.52, 8.05);
  addBoxMesh(rooftopGroup, 0.52, 0.1, 16.2, copingMat, 7.95, 1.07, 8.05);
  // Back parapet overlooking harbor (Z = +16)
  addBoxMesh(rooftopGroup, 16.35, 1.04, 0.45, brickWallMat, 0, 0.52, 15.95);
  addBoxMesh(rooftopGroup, 16.45, 0.1, 0.52, copingMat, 0, 1.07, 15.95);

  colliders.push(
    { minX: -8.35, maxX: -7.7, minZ: 0.1, maxZ: 16.25 },
    { minX: 7.7, maxX: 8.35, minZ: 0.1, maxZ: 16.25 },
    { minX: -8.35, maxX: 8.35, minZ: 15.7, maxZ: 16.35 },
  );

  // Rooftop HVAC vent housing near front-right corner
  addBoxMesh(rooftopGroup, 1.65, 0.92, 1.4, doorSteelMat, 5.6, 0.46, 2.2);
  addBoxMesh(rooftopGroup, 1.4, 0.08, 1.15, copingMat, 5.6, 0.95, 2.2);
  colliders.push({ minX: 4.72, maxX: 6.48, minZ: 1.45, maxZ: 2.95 });

  // Snaking rooftop audio/power cables connecting Cole's amp rig, Sloane's repeater & sign
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x16181f,
    roughness: 0.78,
  });
  const cablePaths: THREE.Vector3[][] = [
    [
      new THREE.Vector3(-4.8, 0.02, 5.1),
      new THREE.Vector3(-1.8, 0.02, 6.2),
      new THREE.Vector3(1.6, 0.02, 5.7),
      new THREE.Vector3(5.2, 0.02, 6.6),
    ],
    [
      new THREE.Vector3(-4.9, 0.02, 5.8),
      new THREE.Vector3(-2.6, 0.02, 8.6),
      new THREE.Vector3(-3.5, 0.02, 11.4),
    ],
    [
      new THREE.Vector3(5.3, 0.02, 7.2),
      new THREE.Vector3(3.8, 0.02, 10.2),
      new THREE.Vector3(3.1, 0.02, 13.8),
    ],
  ];
  for (const pts of cablePaths) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.022, 6, false),
      cableMat,
    );
    rooftopGroup.add(cable);
  }

  // String of warm/violet fairy lights across the rooftop corners (without extra heavy lights)
  const leftFairy = createFairyLights(
    [
      new THREE.Vector3(-2.1, 2.75, 0.3),
      new THREE.Vector3(-7.4, 2.45, 5.0),
      new THREE.Vector3(-5.0, 3.35, 11.1),
    ],
    0xffcf7a,
  );
  leftFairy.traverse((obj) => {
    if (obj instanceof THREE.PointLight) obj.intensity = 0;
  });
  rooftopGroup.add(leftFairy);

  const rightFairy = createFairyLights(
    [
      new THREE.Vector3(2.1, 2.75, 0.3),
      new THREE.Vector3(5.8, 3.05, 6.4),
      new THREE.Vector3(4.1, 3.2, 14.0),
    ],
    0xff9ad8,
  );
  rightFairy.traverse((obj) => {
    if (obj instanceof THREE.PointLight) obj.intensity = 0;
  });
  rooftopGroup.add(rightFairy);

  // Bruised indigo/violet storm clouds brooding high over the rooftop & harbor
  const rooftopStormClouds = new THREE.Group();
  rooftopStormClouds.name = 'RooftopBruisedStormClouds';
  rooftopGroup.add(rooftopStormClouds);

  const cloudCoreGeo = new THREE.DodecahedronGeometry(1, 1);
  const cloudWispGeo = new THREE.IcosahedronGeometry(1, 1);

  const cloudIndigoMat = new THREE.MeshStandardMaterial({
    color: 0x1b1738,
    emissive: 0x261a4b,
    emissiveIntensity: 0.45,
    roughness: 0.96,
    metalness: 0.02,
    transparent: true,
    opacity: 0.88,
    fog: true,
  });
  const cloudVioletMat = new THREE.MeshStandardMaterial({
    color: 0x2a1e4d,
    emissive: 0x3e266b,
    emissiveIntensity: 0.52,
    roughness: 0.93,
    metalness: 0.02,
    transparent: true,
    opacity: 0.8,
    fog: true,
  });
  const cloudVeilMat = new THREE.MeshStandardMaterial({
    color: 0x3c2c66,
    emissive: 0x56398f,
    emissiveIntensity: 0.42,
    roughness: 0.9,
    metalness: 0.0,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    fog: true,
  });

  const stormCloudSpecs: {
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    driftAmp: number;
    driftSpeed: number;
    phase: number;
  }[] = [
    { x: -11.5, y: 12.6, z: 4.5, scale: 1.25, rotY: 0.35, driftAmp: 0.95, driftSpeed: 0.18, phase: 0.2 },
    { x: 11.0, y: 12.9, z: 5.5, scale: 1.3, rotY: -0.45, driftAmp: 1.05, driftSpeed: 0.16, phase: 1.4 },
    { x: -4.2, y: 14.2, z: 8.5, scale: 1.4, rotY: 0.15, driftAmp: 1.2, driftSpeed: 0.14, phase: 2.3 },
    { x: 5.4, y: 14.8, z: 10.2, scale: 1.35, rotY: -0.22, driftAmp: 1.15, driftSpeed: 0.15, phase: 3.1 },
    { x: -13.8, y: 13.4, z: 15.0, scale: 1.5, rotY: 0.62, driftAmp: 1.25, driftSpeed: 0.13, phase: 4.0 },
    { x: 13.5, y: 13.6, z: 16.5, scale: 1.55, rotY: -0.58, driftAmp: 1.3, driftSpeed: 0.12, phase: 5.2 },
    { x: -6.5, y: 15.6, z: 21.5, scale: 1.7, rotY: 0.28, driftAmp: 1.45, driftSpeed: 0.11, phase: 1.9 },
    { x: 7.2, y: 15.9, z: 23.0, scale: 1.75, rotY: -0.32, driftAmp: 1.5, driftSpeed: 0.1, phase: 3.7 },
    { x: -17.5, y: 14.6, z: 27.5, scale: 1.85, rotY: 0.4, driftAmp: 1.6, driftSpeed: 0.09, phase: 0.8 },
    { x: 17.0, y: 14.9, z: 29.0, scale: 1.8, rotY: -0.5, driftAmp: 1.55, driftSpeed: 0.1, phase: 2.8 },
  ];

  const cloudPuffOffsets: {
    ox: number;
    oy: number;
    oz: number;
    sx: number;
    sy: number;
    sz: number;
    kind: 'indigo' | 'violet' | 'veil';
  }[] = [
    { ox: 0, oy: 0.15, oz: 0, sx: 3.4, sy: 1.25, sz: 2.4, kind: 'indigo' },
    { ox: -2.2, oy: -0.1, oz: 0.5, sx: 2.5, sy: 1.05, sz: 2.0, kind: 'violet' },
    { ox: 2.3, oy: 0.05, oz: -0.4, sx: 2.6, sy: 1.1, sz: 2.1, kind: 'indigo' },
    { ox: 0.3, oy: 0.72, oz: 0.25, sx: 2.2, sy: 1.0, sz: 1.75, kind: 'violet' },
    { ox: -0.4, oy: -0.55, oz: -0.2, sx: 3.8, sy: 0.55, sz: 2.7, kind: 'veil' },
  ];

  const stormCloudClusters: StormCloudCluster[] = [];
  for (const spec of stormCloudSpecs) {
    const cluster = new THREE.Group();
    cluster.position.set(spec.x, spec.y, spec.z);
    cluster.rotation.y = spec.rotY;
    cluster.scale.setScalar(spec.scale);

    for (const puff of cloudPuffOffsets) {
      const geo = puff.kind === 'veil' ? cloudWispGeo : cloudCoreGeo;
      const mat =
        puff.kind === 'indigo'
          ? cloudIndigoMat
          : puff.kind === 'violet'
            ? cloudVioletMat
            : cloudVeilMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(puff.ox, puff.oy, puff.oz);
      mesh.scale.set(puff.sx, puff.sy, puff.sz);
      cluster.add(mesh);
    }

    rooftopStormClouds.add(cluster);
    stormCloudClusters.push({
      group: cluster,
      baseX: spec.x,
      baseY: spec.y,
      driftAmp: spec.driftAmp,
      driftSpeed: spec.driftSpeed,
      phase: spec.phase,
    });
  }

  const rooftopStormVioletLight = new THREE.PointLight(0x6945b8, 1.25, 26, 1.35);
  rooftopStormVioletLight.position.set(0, 10.8, 9.0);
  rooftopGroup.add(rooftopStormVioletLight);

  // -------------------------------------------------------------------------
  // Rooftop Water Tower + Mara's Echo (act5_mara_echo)
  // -------------------------------------------------------------------------
  const waterTower = createWaterTower(woodCrateTex, rustyMetalTex);
  waterTower.position.set(-5.4, 0, 12.2);
  waterTower.rotation.y = 0.32;
  rooftopGroup.add(waterTower);
  colliders.push({ minX: -6.75, maxX: -4.05, minZ: 10.85, maxZ: 13.55 });

  // Mara's feedback guitar amp with pulsing turquoise-blue pilot jewel
  const maraAmp = createAmpStack();
  maraAmp.scale.setScalar(0.84);
  maraAmp.position.set(-3.55, 0, 11.45);
  maraAmp.rotation.y = 0.65;
  rooftopGroup.add(maraAmp);

  const maraAmpLight = new THREE.PointLight(0x3de0ff, 1.35, 5.5, 1.7);
  maraAmpLight.position.set(-3.35, 0.95, 11.35);
  rooftopGroup.add(maraAmpLight);

  const maraJewelMat = createEmissiveGlowMaterial(0x3de0ff, 2.4);
  const maraJewel = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 10),
    maraJewelMat,
  );
  maraJewel.position.set(-3.36, 0.72, 11.58);
  rooftopGroup.add(maraJewel);

  const maraRig = createCharacterRig('mara', { ghost: true, heldProp: 'guitar' });
  maraRig.root.position.set(-4.0, 0, 10.55);
  maraRig.root.rotation.y = 0.72;
  maraRig.setPose('guitar_play');
  maraRig.setGhostOpacity?.(0.42);
  alignRigFeetToY(maraRig, 0);
  rooftopGroup.add(maraRig.root);

  colliders.push({ minX: -4.45, maxX: -3.15, minZ: 10.15, maxZ: 11.95 });

  // -------------------------------------------------------------------------
  // Cole & Portable Rooftop Amp Rig (act5_cole_rooftop)
  // -------------------------------------------------------------------------
  const coleAmpA = createAmpStack();
  coleAmpA.position.set(-5.8, 0, 5.15);
  coleAmpA.rotation.y = 1.45;
  rooftopGroup.add(coleAmpA);

  const coleAmpB = createAmpStack();
  coleAmpB.scale.setScalar(0.88);
  coleAmpB.position.set(-5.15, 0, 4.65);
  coleAmpB.rotation.y = 1.15;
  rooftopGroup.add(coleAmpB);

  // Real Poly Haven wooden crate anchoring Cole's portable rooftop equipment rig
  const coleAnchorCrate = loadGltfProp('wooden_crate_01', {
    targetHeight: 0.68,
    position: [-5.48, 0, 6.15],
    rotationY: 0.06,
    castShadow: true,
    receiveShadow: true,
  });
  rooftopGroup.add(coleAnchorCrate);

  const coleTapeDeck = createTapeReelDeck();
  coleTapeDeck.position.set(-5.55, 0.68, 6.15);
  coleTapeDeck.rotation.y = 0.06;
  rooftopGroup.add(coleTapeDeck);
  const coleReelLeft = coleTapeDeck.getObjectByName('reelLeft') ?? null;
  const coleReelRight = coleTapeDeck.getObjectByName('reelRight') ?? null;

  const coleFootCrate = createBenchOrCrate(0.45, 0.45, 0.34);
  coleFootCrate.position.set(-5.05, 0, 5.4);
  rooftopGroup.add(coleFootCrate);

  const coleMic = createMicStand();
  coleMic.position.set(-4.75, 0, 4.95);
  coleMic.rotation.y = 1.25;
  rooftopGroup.add(coleMic);

  const coleRig = createCharacterRig('cole');
  coleRig.root.position.set(-4.45, 0, 5.35);
  coleRig.root.rotation.y = 1.35;
  coleRig.setPose('idle');
  alignRigFeetToY(coleRig, 0);
  rooftopGroup.add(coleRig.root);

  colliders.push({ minX: -6.35, maxX: -4.1, minZ: 4.3, maxZ: 6.6 });

  // -------------------------------------------------------------------------
  // Sloane & FM Repeater Antenna (act5_sloane_rooftop)
  // -------------------------------------------------------------------------
  const { group: repeaterMast, beaconMat: repeaterBeaconMat } =
    createFmRepeaterMast(rustyMetalTex);
  repeaterMast.position.set(5.85, 0, 6.4);
  rooftopGroup.add(repeaterMast);

  const radioConsole = createRadioConsole();
  radioConsole.scale.setScalar(0.76);
  radioConsole.position.set(5.3, 0, 7.35);
  radioConsole.rotation.y = -2.1;
  rooftopGroup.add(radioConsole);
  const sloanePlatterL = radioConsole.getObjectByName('leftPlatter') ?? null;
  const sloanePlatterR = radioConsole.getObjectByName('rightPlatter') ?? null;

  const sloaneRig = createCharacterRig('sloane');
  sloaneRig.root.position.set(4.55, 0, 6.2);
  sloaneRig.root.rotation.y = -1.45;
  sloaneRig.setPose('talk');
  alignRigFeetToY(sloaneRig, 0);
  rooftopGroup.add(sloaneRig.root);

  colliders.push({ minX: 4.2, maxX: 6.6, minZ: 5.4, maxZ: 7.9 });

  // -------------------------------------------------------------------------
  // Parapet Moment of Calm Overlook (act5_rooftop_calm)
  // -------------------------------------------------------------------------
  const calmBench = createBenchOrCrate(1.45, 0.52, 0.46);
  calmBench.position.set(-1.6, 0, 14.95);
  rooftopGroup.add(calmBench);
  colliders.push({ minX: -2.35, maxX: -0.85, minZ: 14.65, maxZ: 15.32 });

  // -------------------------------------------------------------------------
  // Humming "THE STATIC ROOM" Neon Sign & Jude (act5_jude_rooftop)
  // -------------------------------------------------------------------------
  const signGantry = new THREE.Group();
  signGantry.name = 'StaticRoomSignGantry';
  signGantry.position.set(3.2, 0, 14.15);
  signGantry.rotation.y = Math.PI + 0.25;
  rooftopGroup.add(signGantry);

  for (const sx of [-1.35, 1.35]) {
    addBoxMesh(signGantry, 0.12, 3.25, 0.12, doorSteelMat, sx, 1.625, 0);
    addBoxMesh(signGantry, 0.36, 0.08, 0.52, doorSteelMat, sx, 0.04, 0);
  }
  addBoxMesh(signGantry, 2.9, 0.1, 0.1, doorSteelMat, 0, 2.35, 0);
  addBoxMesh(signGantry, 2.9, 0.1, 0.1, doorSteelMat, 0, 3.12, 0);

  const staticRoomSign = createNeonSign('THE STATIC ROOM', '#e852ff');
  staticRoomSign.scale.setScalar(1.12);
  staticRoomSign.position.set(0, 2.74, 0.08);
  signGantry.add(staticRoomSign);

  let neonSignLight: THREE.PointLight | null = null;
  staticRoomSign.traverse((child) => {
    if (child instanceof THREE.PointLight) {
      neonSignLight = child;
      child.intensity = 1.85;
      child.distance = 8.5;
    }
  });

  const judeRig = createCharacterRig('jude', { heldProp: 'walkman' });
  judeRig.root.position.set(2.95, 0, 12.8);
  judeRig.root.rotation.y = -2.75;
  judeRig.setPose('rewind_hold');
  alignRigFeetToY(judeRig, 0);
  rooftopGroup.add(judeRig.root);

  colliders.push(
    { minX: 1.55, maxX: 4.85, minZ: 13.7, maxZ: 14.65 },
    { minX: 2.6, maxX: 3.3, minZ: 12.45, maxZ: 13.15 },
  );

  // =========================================================================
  // HARBOR BACKDROP: STORM OCEAN, PINEHAVEN TOWN & LIGHTHOUSE
  // =========================================================================
  const backdropGroup = new THREE.Group();
  backdropGroup.name = 'PinehavenHarborBackdrop';
  group.add(backdropGroup);

  const waterController = createWaterMesh(260, 200);
  waterController.mesh.position.set(0, -11.0, 72);
  backdropGroup.add(waterController.mesh);

  const stormSeabed = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 320),
    new THREE.MeshStandardMaterial({ color: 0x0b101d, roughness: 0.96 }),
  );
  stormSeabed.rotation.x = -Math.PI / 2;
  stormSeabed.position.set(0, -11.4, 72);
  backdropGroup.add(stormSeabed);

  const lighthouse = createLighthouse();
  lighthouse.position.set(-18, -11.0, 46);
  backdropGroup.add(lighthouse);
  const lighthouseBeamPivot = lighthouse.getObjectByName('beamPivot') ?? null;

  // Distant Pinehaven roof silhouettes & tiny amber/cyan harbor lights below the parapet
  const silhouetteMat = new THREE.MeshStandardMaterial({
    color: 0x161926,
    roughness: 0.92,
  });

  const harborWindowBuckets: HarborWindowBucket[] = [
    {
      material: createEmissiveGlowMaterial(0xffb657, 1.45),
      baseIntensity: 1.45,
      speed: 1.35,
      phase: 0.2,
      amp: 0.22,
    },
    {
      material: createEmissiveGlowMaterial(0xffd27f, 1.6),
      baseIntensity: 1.6,
      speed: 1.75,
      phase: 1.4,
      amp: 0.26,
    },
    {
      material: createEmissiveGlowMaterial(0xff943e, 1.35),
      baseIntensity: 1.35,
      speed: 1.15,
      phase: 2.7,
      amp: 0.2,
    },
    {
      material: createEmissiveGlowMaterial(0x4ce4ff, 1.5),
      baseIntensity: 1.5,
      speed: 1.9,
      phase: 0.9,
      amp: 0.28,
    },
    {
      material: createEmissiveGlowMaterial(0x7af5ea, 1.4),
      baseIntensity: 1.4,
      speed: 1.55,
      phase: 3.6,
      amp: 0.24,
    },
  ];
  for (const wb of harborWindowBuckets) {
    wb.material.fog = true;
  }

  const tinyWindowGeo = new THREE.PlaneGeometry(0.24, 0.34);
  const wideWindowGeo = new THREE.PlaneGeometry(0.42, 0.28);
  const harborLampGeo = new THREE.SphereGeometry(0.16, 8, 6);

  const harborBuildings: [number, number, number, number, number][] = [
    [-34, 33, 6.2, 5.8, 4.5],
    [-28, 25, 5.4, 6.6, 4.2],
    [-24, 29, 6.0, 6.2, 4.4],
    [-12, 24, 5.5, 7.5, 4.5],
    [-4, 27, 6.2, 6.0, 4.2],
    [5, 25, 5.8, 7.0, 4.8],
    [13, 28, 6.4, 8.2, 5.0],
    [23, 30, 5.8, 6.4, 4.4],
    [30, 26, 5.6, 6.9, 4.3],
    [36, 34, 6.4, 5.6, 4.6],
    [-16, 33, 4.8, 5.5, 4.0],
    [11, 35, 5.2, 5.8, 4.0],
    [-2, 38, 6.6, 5.2, 4.6],
    [20, 40, 5.4, 5.0, 4.2],
    [-26, 41, 6.0, 4.8, 4.2],
    [29, 42, 5.8, 4.9, 4.4],
  ];

  let harborSeed = 42817;
  const harborRand = (): number => {
    harborSeed = (harborSeed * 1664525 + 1013904223) >>> 0;
    return harborSeed / 4294967296;
  };

  for (let bi = 0; bi < harborBuildings.length; bi++) {
    const [bx, bz, bw, bh, bd] = harborBuildings[bi];
    addBoxMesh(
      backdropGroup,
      bw,
      bh,
      bd,
      silhouetteMat,
      bx,
      -11.0 + bh * 0.5,
      bz,
      false,
      false,
    );

    // Occasional stepped rooftop penthouse / dormer silhouette below the parapet
    if (bi % 3 === 0) {
      const capH = 0.85 + (bi % 2) * 0.45;
      addBoxMesh(
        backdropGroup,
        bw * 0.44,
        capH,
        bd * 0.46,
        silhouetteMat,
        bx + (bi % 2 === 0 ? -0.45 : 0.45),
        -11.0 + bh + capH * 0.5,
        bz,
        false,
        false,
      );
    }

    // Tiny amber & cyan window grids across the facade facing the rooftop
    const cols = Math.max(3, Math.floor((bw - 0.8) / 0.88));
    const rows = Math.max(2, Math.floor((bh - 1.2) / 1.12));
    const startX = bx - ((cols - 1) * 0.82) * 0.5;
    const baseWinY = -11.0 + 1.15;
    const facadeZ = bz - bd * 0.5 - 0.04;

    for (let r = 0; r < rows; r++) {
      const wy = baseWinY + r * 1.04;
      for (let c = 0; c < cols; c++) {
        if (harborRand() < 0.36) continue;
        const wx = startX + c * 0.82 + (harborRand() - 0.5) * 0.06;
        // Favor warm amber town windows (~68%) mixed with cool cyan harbor windows (~32%)
        const pick = harborRand();
        const bucketIdx =
          pick < 0.26 ? 0 : pick < 0.5 ? 1 : pick < 0.68 ? 2 : pick < 0.85 ? 3 : 4;
        const winGeo = r === 0 && harborRand() > 0.55 ? wideWindowGeo : tinyWindowGeo;
        const win = new THREE.Mesh(winGeo, harborWindowBuckets[bucketIdx].material);
        win.position.set(wx, wy, facadeZ);
        win.rotation.y = Math.PI;
        backdropGroup.add(win);
      }
    }

    // Inward-facing side windows on wide flanking buildings so parapet views feel full
    if (Math.abs(bx) >= 16) {
      const sideSign = bx > 0 ? -1 : 1;
      const sideX = bx + sideSign * (bw * 0.5 + 0.04);
      const sideRotY = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      const sideCols = Math.max(2, Math.floor((bd - 0.8) / 1.05));
      const startSideZ = bz - ((sideCols - 1) * 0.96) * 0.5;
      for (let r = 0; r < rows; r++) {
        const wy = baseWinY + r * 1.04;
        for (let sc = 0; sc < sideCols; sc++) {
          if (harborRand() < 0.44) continue;
          const pick = harborRand();
          const bucketIdx = pick < 0.64 ? (sc % 3) : 3 + (r % 2);
          const win = new THREE.Mesh(
            tinyWindowGeo,
            harborWindowBuckets[bucketIdx].material,
          );
          win.position.set(sideX, wy, startSideZ + sc * 0.96);
          win.rotation.y = sideRotY;
          backdropGroup.add(win);
        }
      }
    }
  }

  // Distant Pinehaven coastal headland ridge & harbor streetlight pinpoints fading into FogExp2
  for (const [rx, rz, rr, rh] of [
    [-28, 42, 16, 8],
    [28, 44, 18, 9],
    [0, 52, 24, 7],
  ] as [number, number, number, number][]) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(rr, rh, 7), silhouetteMat);
    ridge.position.set(rx, -11.0 + rh * 0.35, rz);
    ridge.scale.set(1.4, 1, 0.8);
    backdropGroup.add(ridge);
  }
  const harborLampSpecs: [number, number, number, number][] = [
    [-26, -9.85, 22.8, 0],
    [-19, -9.8, 22.0, 3],
    [-13, -9.85, 21.4, 1],
    [-8, -9.8, 21.5, 0],
    [-3, -9.75, 22.2, 4],
    [2, -9.8, 22.0, 1],
    [9, -9.8, 21.5, 3],
    [14, -9.85, 22.4, 2],
    [18, -9.8, 22.5, 0],
    [25, -9.85, 23.0, 4],
  ];
  for (const [lx, ly, lz, bucketIdx] of harborLampSpecs) {
    const dot = new THREE.Mesh(
      harborLampGeo,
      harborWindowBuckets[bucketIdx].material,
    );
    dot.position.set(lx, ly, lz);
    backdropGroup.add(dot);
  }

  // =========================================================================
  // NPC RIGS & ALL 11 HOTSPOT ANCHORS
  // =========================================================================
  const npcRigs: Partial<Record<CharacterId, CharacterRig>> = {
    elena: elenaRig,
    cole: coleRig,
    sloane: sloaneRig,
    mara: maraRig,
    jude: judeRig,
  };

  const hotspots: HotspotAnchor[] = [
    {
      id: 'act5_monolith_1',
      position: { x: -1.95, y: 1.45, z: -13.5 },
      radius: 2.6,
      cameraTarget: { x: -2.85, y: 1.55, z: -13.5 },
    },
    {
      id: 'act5_monolith_2',
      position: { x: 1.95, y: 1.45, z: -11.0 },
      radius: 2.6,
      cameraTarget: { x: 2.85, y: 1.55, z: -11.0 },
    },
    {
      id: 'act5_monolith_3',
      position: { x: -1.95, y: 1.45, z: -8.5 },
      radius: 2.6,
      cameraTarget: { x: -2.85, y: 1.55, z: -8.5 },
    },
    {
      id: 'act5_monolith_4',
      position: { x: 1.95, y: 1.45, z: -6.0 },
      radius: 2.6,
      cameraTarget: { x: 2.85, y: 1.55, z: -6.0 },
    },
    {
      id: 'act5_elena_turntable',
      position: { x: 0.2, y: 1.25, z: -2.4 },
      radius: 2.8,
      cameraTarget: { x: 0.35, y: 1.25, z: -3.05 },
    },
    {
      id: 'act5_rooftop_threshold',
      position: { x: 0, y: 1.35, z: -0.35 },
      radius: 2.7,
      cameraTarget: { x: 0, y: 1.4, z: 0.15 },
    },
    {
      id: 'act5_rooftop_calm',
      position: { x: -1.6, y: 0.95, z: 14.4 },
      radius: 2.8,
      cameraTarget: { x: -1.6, y: 1.1, z: 16.5 },
    },
    {
      id: 'act5_cole_rooftop',
      position: { x: -3.85, y: 1.35, z: 5.35 },
      radius: 2.7,
      cameraTarget: { x: -4.75, y: 1.3, z: 5.35 },
    },
    {
      id: 'act5_sloane_rooftop',
      position: { x: 3.9, y: 1.35, z: 6.2 },
      radius: 2.7,
      cameraTarget: { x: 4.9, y: 1.35, z: 6.3 },
    },
    {
      id: 'act5_mara_echo',
      position: { x: -2.9, y: 1.25, z: 10.8 },
      radius: 2.7,
      cameraTarget: { x: -3.75, y: 1.25, z: 11.0 },
    },
    {
      id: 'act5_jude_rooftop',
      position: { x: 2.65, y: 1.35, z: 12.15 },
      radius: 2.8,
      cameraTarget: { x: 2.95, y: 1.45, z: 13.0 },
    },
  ];

  // =========================================================================
  // DYNAMIC STATE, ANIMATION & DISPOSAL
  // =========================================================================
  let elenaVisited = false;
  let onRooftop = false;
  let maraHeard = false;
  let endingChosen: string | null = null;
  let smoothedBeat = 0;
  let disposed = false;

  const syncSceneFog = (): void => {
    if (group.parent instanceof THREE.Scene && group.parent.fog !== stormFog) {
      group.parent.fog = stormFog;
    }
  };

  const applyVisualState = (storyState: StoryState): void => {
    if (disposed) return;
    syncSceneFog();

    const flags = storyState.flags;
    elenaVisited = Boolean(flags.flag_act5_elena_visited);
    onRooftop = Boolean(flags.flag_act5_on_rooftop);
    maraHeard = Boolean(flags.flag_act5_mara_heard);
    endingChosen =
      typeof flags.flag_act5_ending_chosen === 'string'
        ? flags.flag_act5_ending_chosen
        : null;

    for (const mv of monolithVisuals) {
      mv.isSeen = Boolean(flags[mv.seenFlag]);
    }

    // Threshold door swings wide open once Peyton pushes onto the roof
    thresholdDoorPivot.rotation.y = onRooftop ? -1.54 : -1.16;
    thresholdNeonMat.emissiveIntensity = onRooftop ? 2.5 : 1.85;
    thresholdLight.intensity = onRooftop ? 2.2 : 1.55;

    // Elena's sunlit island warms after visiting her
    elenaSunLight.intensity = elenaVisited ? 3.55 : 2.95;
    elenaAmberDeckLight.intensity = elenaVisited ? 1.28 : 1.05;
    elenaAmberHaloLight.intensity = elenaVisited ? 1.12 : 0.9;
    sunPoolMat.opacity = elenaVisited ? 0.32 : 0.22;

    // Mara's echo solidifies slightly after hearing her transmission
    maraRig.setGhostOpacity?.(maraHeard ? 0.68 : 0.42);
    maraAmpLight.intensity = maraHeard ? 1.85 : 1.25;
  };

  const windBraceRigs: ReadonlyArray<{
    rig: CharacterRig;
    baseYaw: number;
    phase: number;
  }> = [
    { rig: coleRig, baseYaw: 1.35, phase: 0.4 },
    { rig: sloaneRig, baseYaw: -1.45, phase: 1.9 },
    { rig: judeRig, baseYaw: -2.75, phase: 3.3 },
  ];

  const update = (dt: number, elapsed: number, storyState: StoryState): void => {
    if (disposed) return;
    syncSceneFog();
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    // Sync ending/flags cheaply if changed mid-dialogue
    const nextOnRooftop = Boolean(storyState.flags.flag_act5_on_rooftop);
    if (nextOnRooftop !== onRooftop) {
      applyVisualState(storyState);
    }

    // Smooth beat energy from AudioEngine for Elena's glow & Mara's rooftop shimmer
    const rawBeat = audioEngine.getBeatEnergy();
    const beatAlpha = 1 - Math.exp(-9 * safeDt);
    smoothedBeat = THREE.MathUtils.lerp(smoothedBeat, rawBeat, beatAlpha);

    // Living Memory Corridor pages & storm rooftop rain splash ripples
    memoryPages.update(safeDt, elapsed);
    rainRipples.update(safeDt, elapsed);

    // Rotate overhead giant vinyls & cassette reels
    for (const sc of overheadSculptures) {
      if (sc.axis === 'y') {
        sc.pivot.rotation.y += safeDt * sc.spinSpeed;
      } else {
        sc.pivot.rotation.z += safeDt * sc.spinSpeed;
        sc.pivot.position.y = sc.baseY + Math.sin(elapsed * 0.8 + sc.bobPhase) * 0.12;
      }
    }

    // Gentle drift on floating sketchbook/poster panels in the void
    for (const fp of floatingPanels) {
      fp.mesh.position.y = fp.baseY + Math.sin(elapsed * 0.65 + fp.phase) * 0.16;
    }

    // Animate the 4 Memory Monoliths
    for (const mv of monolithVisuals) {
      if (mv.body) {
        mv.body.position.y = 1.55 + Math.sin(elapsed * 1.35 + mv.phase) * 0.08;
      }
      if (mv.ring) {
        mv.ring.rotation.z += safeDt * (mv.isSeen ? 0.9 : 0.45);
      }
      if (mv.light) {
        const pulse = 0.88 + 0.18 * Math.sin(elapsed * 2.1 + mv.phase);
        mv.light.intensity = mv.baseIntensity * (mv.isSeen ? 1.35 : 1.0) * pulse;
      }
    }

    // Spin Elena's turntable & rooftop reels/platters
    if (elenaPlatter) {
      elenaPlatter.rotation.y -= safeDt * 1.85;
    }
    if (coleReelLeft) coleReelLeft.rotation.z -= safeDt * 2.2;
    if (coleReelRight) coleReelRight.rotation.z -= safeDt * 2.55;
    if (sloanePlatterL) sloanePlatterL.rotation.y -= safeDt * 1.75;
    if (sloanePlatterR) sloanePlatterR.rotation.y -= safeDt * 1.75;

    // Gentle breathing opacity & beat-reactive glow on Elena & Mara ghosts
    const elenaBaseOpacity = elenaVisited ? 0.72 : 0.6;
    elenaRig.setGhostOpacity?.(
      elenaBaseOpacity + Math.sin(elapsed * 1.4) * 0.05 + smoothedBeat * 0.06,
    );
    elenaSunLight.intensity =
      (elenaVisited ? 3.55 : 2.95) +
      smoothedBeat * 0.95 +
      Math.sin(elapsed * 1.6) * 0.12;
    elenaAmberDeckLight.intensity =
      (elenaVisited ? 1.28 : 1.05) +
      Math.sin(elapsed * 2.0 + 0.6) * 0.08 +
      smoothedBeat * 0.32;
    elenaAmberHaloLight.intensity =
      (elenaVisited ? 1.12 : 0.9) +
      Math.sin(elapsed * 1.7 + 2.1) * 0.07 +
      smoothedBeat * 0.26;
    sunPoolMat.opacity =
      (elenaVisited ? 0.32 : 0.22) + smoothedBeat * 0.11;
    if (elenaGodRayMat.uniforms?.uOpacity) {
      elenaGodRayMat.uniforms.uOpacity.value =
        (elenaVisited ? 0.28 : 0.23) +
        smoothedBeat * 0.12 +
        Math.sin(elapsed * 1.4) * 0.02;
    }

    const maraBaseOpacity = maraHeard ? 0.66 : 0.4;
    const maraShimmer = Math.sin(elapsed * 7.5) * 0.024 * (0.4 + smoothedBeat);
    maraRig.setGhostOpacity?.(
      maraBaseOpacity +
        Math.sin(elapsed * 2.1) * 0.06 +
        maraShimmer +
        smoothedBeat * 0.12,
    );

    // Update all NPC character animations
    updateCharacterRigAnimation(elenaRig, safeDt, elapsed, 0, 1.3);
    updateCharacterRigAnimation(coleRig, safeDt, elapsed, 0, 2.7);
    updateCharacterRigAnimation(sloaneRig, safeDt, elapsed, 0, 4.1);
    updateCharacterRigAnimation(maraRig, safeDt, elapsed, 0, 5.5);
    updateCharacterRigAnimation(judeRig, safeDt, elapsed, 0, 7.2);

    // Keep Jude, Sloane, and Cole bracing naturally against rooftop storm gusts
    const windGust =
      0.52 +
      0.28 * Math.sin(elapsed * 1.15) +
      0.2 * Math.sin(elapsed * 2.45 + 0.7);
    const braceAlpha = 1 - Math.exp(-5.5 * safeDt);
    const yawAlpha = 1 - Math.exp(-4.0 * safeDt);
    for (const entry of windBraceRigs) {
      const localGust =
        windGust + 0.14 * Math.sin(elapsed * 3.1 + entry.phase);
      const leanMag = 0.022 + Math.max(0, localGust) * 0.024;
      const sinY = Math.sin(entry.baseYaw);
      const cosY = Math.cos(entry.baseYaw);
      const targetRotX = (0.38 * sinY + 0.925 * cosY) * leanMag;
      const targetRotZ = -(0.38 * cosY - 0.925 * sinY) * leanMag;
      const targetRotY =
        entry.baseYaw + Math.sin(elapsed * 0.9 + entry.phase) * 0.032;

      entry.rig.root.rotation.order = 'YXZ';
      entry.rig.root.rotation.x = THREE.MathUtils.lerp(
        entry.rig.root.rotation.x,
        targetRotX,
        braceAlpha,
      );
      entry.rig.root.rotation.z = THREE.MathUtils.lerp(
        entry.rig.root.rotation.z,
        targetRotZ,
        braceAlpha,
      );
      entry.rig.root.rotation.y = THREE.MathUtils.lerp(
        entry.rig.root.rotation.y,
        targetRotY,
        yawAlpha,
      );
    }

    // Keep all 5 NPCs grounded flush on their catwalk/rooftop deck surfaces
    alignRigFeetToY(elenaRig, 0.04);
    alignRigFeetToY(coleRig, 0);
    alignRigFeetToY(sloaneRig, 0);
    alignRigFeetToY(maraRig, 0);
    alignRigFeetToY(judeRig, 0);

    thresholdStreetLampLight.intensity = 1.95 + Math.sin(elapsed * 3.4) * 0.12;

    // Rooftop neon sign buzz & repeater beacon blink
    const neonFlicker =
      0.92 +
      0.08 * Math.sin(elapsed * 29.0) * Math.cos(elapsed * 11.0) +
      (Math.sin(elapsed * 4.7) > 0.96 ? -0.25 : 0);
    if (neonSignLight) {
      const endingBoost = endingChosen === 'static_forever' ? 0.45 : 1.0;
      neonSignLight.intensity = 1.85 * neonFlicker * endingBoost;
    }
    repeaterBeaconMat.emissiveIntensity =
      Math.sin(elapsed * 3.4) > 0.25 ? 2.6 : 0.45;
    maraAmpLight.intensity =
      (maraHeard ? 1.85 : 1.25) +
      Math.sin(elapsed * 5.2) * 0.22 +
      smoothedBeat * 0.85;
    maraJewelMat.emissiveIntensity =
      2.1 + smoothedBeat * 1.4 + Math.sin(elapsed * 6.0) * 0.25;

    // Sweep Pinehaven Lighthouse beam & storm ocean waves
    if (lighthouseBeamPivot) {
      lighthouseBeamPivot.rotation.y += safeDt * 0.55;
    }
    waterController.update(elapsed);

    // Periodic dramatic sky lightning flashes (double-flicker storm envelope)
    const cycle = elapsed % 7.4;
    let lightningIntensity = 0;
    if (cycle > 6.35 && cycle < 6.48) {
      lightningIntensity = 1.0;
    } else if (cycle >= 6.53 && cycle < 6.72) {
      const t = (cycle - 6.53) / 0.19;
      lightningIntensity = (1.0 - t) * 0.72;
    }
    stormLightningLight.intensity = lightningIntensity * 3.4;
    lightningBoltMat.opacity = lightningIntensity * 0.92;

    // Bruised indigo/violet storm clouds drift overhead & catch lightning flashes
    for (const sc of stormCloudClusters) {
      sc.group.position.x =
        sc.baseX + Math.sin(elapsed * sc.driftSpeed + sc.phase) * sc.driftAmp;
      sc.group.position.y =
        sc.baseY + Math.cos(elapsed * sc.driftSpeed * 0.8 + sc.phase) * 0.18;
    }
    cloudIndigoMat.emissiveIntensity = 0.45 + lightningIntensity * 0.55;
    cloudVioletMat.emissiveIntensity = 0.52 + lightningIntensity * 0.65;
    cloudVeilMat.emissiveIntensity = 0.42 + lightningIntensity * 0.48;
    rooftopStormVioletLight.intensity =
      1.25 + Math.sin(elapsed * 0.7) * 0.1 + lightningIntensity * 0.95;

    // Gentle asynchronous shimmer across distant Pinehaven harbor windows
    for (const wb of harborWindowBuckets) {
      wb.material.emissiveIntensity =
        wb.baseIntensity +
        Math.sin(elapsed * wb.speed + wb.phase) * wb.amp +
        Math.sin(elapsed * (wb.speed * 2.3) + wb.phase * 1.7) * (wb.amp * 0.4);
    }
  };

  const momentOfCalmCamera = (t: number): { position: Vec3; lookAt: Vec3 } => {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const smooth = clamped * clamped * (3 - 2 * clamped);

    // Sweep smoothly from the west parapet overlooking Pinehaven Harbor & lighthouse,
    // across Peyton's vantage point, to a wide framing of the storm-lit rooftop & neon sign
    const angle = -0.55 + smooth * 1.15;
    const posX = -4.2 + Math.sin(angle) * 5.2 + smooth * 2.4;
    const posY = 2.35 + Math.sin(smooth * Math.PI) * 1.45 + smooth * 1.15;
    const posZ = 12.2 - smooth * 4.4;

    const lookX = -2.4 + smooth * 4.6;
    const lookY = 1.2 + (1 - smooth) * -1.4 + smooth * 1.1;
    const lookZ = 22.0 - smooth * 8.2;

    return {
      position: { x: posX, y: posY, z: posZ },
      lookAt: { x: lookX, y: lookY, z: lookZ },
    };
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    if (group.parent instanceof THREE.Scene && group.parent.fog === stormFog) {
      group.parent.fog = null;
    }

    for (const rig of Object.values(npcRigs)) {
      rig?.dispose();
    }

    memoryPages.dispose();
    rainRipples.dispose();
    waterController.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    group.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        obj.dispose();
      }
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
        if (obj.geometry) {
          geometries.add(obj.geometry);
        }
        const mat = obj.material;
        if (Array.isArray(mat)) {
          for (const m of mat) materials.add(m);
        } else if (mat) {
          materials.add(mat);
        }
      }
    });

    for (const mat of materials) {
      const matRecord = mat as unknown as Record<string, unknown>;
      for (const value of Object.values(matRecord)) {
        if (
          value &&
          typeof value === 'object' &&
          'isTexture' in value &&
          !sharedTextures.has(value as THREE.Texture)
        ) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }

    for (const tex of customTextures) {
      tex.dispose();
    }
    for (const geom of geometries) {
      geom.dispose();
    }

    stormCloudClusters.length = 0;
    harborWindowBuckets.length = 0;
    sharedTextures.clear();
    customTextures.length = 0;
  };

  return {
    act: 5,
    group,
    colliders,
    bounds: { minX: -7.8, maxX: 7.8, minZ: -17.8, maxZ: 15.8 },
    spawnPoint: { x: 0, y: 0, z: -16.2 },
    spawnYaw: 0,
    skyPreset: 'storm_twilight',
    ambientId: 'storm_rooftop',
    defaultTrack: 'people_always_leave',
    hotspots,
    npcRigs,
    update,
    applyVisualState,
    momentOfCalmCamera,
    dispose,
  };
}
