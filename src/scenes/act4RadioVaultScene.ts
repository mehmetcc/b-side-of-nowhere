import * as THREE from 'three';
import type {
  AABB,
  CharacterId,
  CharacterRig,
  HotspotAnchor,
  SceneBuilderResult,
  StoryState,
  Vec3,
} from '../types';
import { getTexture, createPosterTexture } from '../art/textures';
import {
  createPainterlyMaterial,
  createWaterMesh,
  createGodRayCone,
  createEmissiveGlowMaterial,
  type WaterMeshController,
} from '../art/shaders';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import { loadGltfProp } from '../art/modelLoader';
import { audioEngine } from '../audio/AudioEngine';
import {
  createRadioConsole,
  createTapeReelDeck,
  createNeonSign,
  createDarkroomPhotoLine,
  createVinylCrate,
  createElectricGuitar,
  createAutumnTree,
  createBenchOrCrate,
} from '../art/props';

interface VuLedEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  channel: number;
  levelIndex: number;
}

interface PhotoHangerEntry {
  group: THREE.Object3D;
  baseRotZ: number;
  phase: number;
}

function createLocalCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  localTextures: THREE.Texture[],
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

function enableGroupShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      const isAdditiveOrGlass =
        !Array.isArray(mat) &&
        (mat.blending === THREE.AdditiveBlending ||
          (mat.transparent && mat.depthWrite === false));
      obj.castShadow = !isAdditiveOrGlass;
      obj.receiveShadow = !isAdditiveOrGlass;
    }
  });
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

function createSchematicTexture(
  localTextures: THREE.Texture[],
): THREE.CanvasTexture | null {
  return createLocalCanvasTexture(
    512,
    384,
    (ctx, w, h) => {
      ctx.fillStyle = '#ede3cc';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(64, 110, 148, 0.25)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 24; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      ctx.strokeStyle = '#1f2836';
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 20, w - 40, h - 40);

      ctx.fillStyle = '#1b2430';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('KPINE 91.7 FM // EXCITER ROUTING', 36, 56);

      // Signal routing blocks
      ctx.strokeStyle = '#253548';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(48, 96, 128, 64);
      ctx.strokeRect(210, 96, 128, 64);
      ctx.strokeRect(368, 96, 102, 64);

      ctx.font = 'bold 16px monospace';
      ctx.fillText('STUDER CH.4', 60, 134);
      ctx.fillText('PATCH 7B', 236, 134);
      ctx.fillText('ROOF 50KW', 378, 134);

      ctx.beginPath();
      ctx.moveTo(176, 128);
      ctx.lineTo(210, 128);
      ctx.moveTo(338, 128);
      ctx.lineTo(368, 128);
      ctx.stroke();

      // Red-circled hard bypass callout
      ctx.strokeStyle = '#c82332';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(274, 232, 134, 42, -0.04, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#b81d2c';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('BOOTH MIC HARD-BYPASS', 152, 238);

      ctx.fillStyle = '#3c3832';
      ctx.font = '15px monospace';
      ctx.fillText('NOTE: TALKBACK OVER SINK IS LIVE ON 7B', 54, 314);
      ctx.fillText('FIRE OVERRIDE: 041989#  //  S.MERCER', 54, 340);
    },
    localTextures,
  );
}

function createDistantHorizon(group: THREE.Group): {
  water: WaterMeshController;
  towerBeacons: THREE.Mesh[];
  towerBeaconHalo: THREE.Mesh;
  beaconLight: THREE.PointLight;
} {
  const horizonGroup = new THREE.Group();
  horizonGroup.name = 'DawnTownHorizon';
  group.add(horizonGroup);

  // Misty coastal bay far below studio cliff (-X / -Z)
  const water = createWaterMesh(64, 52);
  water.mesh.position.set(-28, -4.8, -14);
  horizonGroup.add(water.mesh);

  // Dark pinehaven coastal bluffs & distant town hills
  const bluffMat = createPainterlyMaterial({
    color: 0x16121b,
    roughness: 0.94,
    rimColor: 0xc2483c,
    rimStrength: 0.28,
  });
  const hillSpecs: [number, number, number, number, number, number][] = [
    [-22, -3.2, -16, 16, 4.4, 18],
    [-28, -2.5, -2, 14, 5.2, 22],
    [-19, -3.6, 12, 15, 3.8, 16],
    [-8, -3.6, -24, 24, 4.6, 12],
  ];
  for (const [x, y, z, w, h, d] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bluffMat);
    hill.position.set(x, y, z);
    hill.rotation.y = 0.14;
    horizonGroup.add(hill);
  }

  // Distant coastal pine silhouettes along the bluff rim
  const treePositions: [number, number, number, number][] = [
    [-15.5, -1.3, -9.5, 0.9],
    [-17.2, -1.2, -4.2, 1.15],
    [-16.4, -1.3, 2.8, 0.95],
    [-11.5, -1.4, -13.5, 1.05],
    [-6.2, -1.5, -14.2, 0.85],
  ];
  for (let i = 0; i < treePositions.length; i++) {
    const [tx, ty, tz, s] = treePositions[i];
    const tree = createAutumnTree(40 + i * 7);
    tree.position.set(tx, ty, tz);
    tree.scale.setScalar(s);
    horizonGroup.add(tree);
  }

  // Distant Pinehaven town building silhouettes + warm dawn window specks
  const townMat = createPainterlyMaterial({
    color: 0x1e1622,
    roughness: 0.88,
    rimColor: 0xe66544,
    rimStrength: 0.34,
  });
  const winGlowMat = createEmissiveGlowMaterial(0xffb45c, 1.4);

  const buildings: [number, number, number, number, number, number][] = [
    [-24, 0.4, -12, 3.2, 3.8, 2.8],
    [-26, 0.9, -7, 2.8, 4.8, 3.2],
    [-23, 0.2, -2, 3.6, 3.2, 3.0],
    [-25, 0.6, 3.5, 2.6, 4.1, 2.6],
    [-14, 0.3, -18, 4.2, 3.4, 2.8],
    [-9, 0.7, -19, 3.0, 4.4, 2.5],
  ];
  for (let b = 0; b < buildings.length; b++) {
    const [bx, by, bz, bw, bh, bd] = buildings[b];
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), townMat);
    bldg.position.set(bx, by, bz);
    horizonGroup.add(bldg);

    // Subtle lit town windows facing studio
    for (let w = 0; w < 2; w++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.38), winGlowMat);
      win.position.set(bx + bw * 0.5 + 0.02, by + 0.4 - w * 0.9, bz + (w - 0.5) * 0.8);
      win.rotation.y = Math.PI / 2;
      horizonGroup.add(win);
    }
  }

  // Distant coastal radio relay mast on the bluff + window-visible lattice transmission tower
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0x2a242c,
    roughness: 0.6,
    metalness: 0.7,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 11.5, 8), mastMat);
  mast.position.set(-22.5, 4.2, -10.5);
  horizonGroup.add(mast);

  const beaconMat = createEmissiveGlowMaterial(0xff283c, 2.4);
  const farTowerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), beaconMat);
  farTowerBeacon.position.set(-22.5, 10.0, -10.5);
  horizonGroup.add(farTowerBeacon);

  // Closer bluff radio transmission lattice tower directly visible outside the studio dawn window
  const relayTowerGroup = new THREE.Group();
  relayTowerGroup.name = 'DawnRadioTransmissionTower';
  relayTowerGroup.position.set(-18.8, -1.6, -7.2);
  horizonGroup.add(relayTowerGroup);

  const towerStrutOffsets: [number, number][] = [
    [-0.24, -0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [0.24, 0.24],
  ];
  for (const [sx, sz] of towerStrutOffsets) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.042, 4.85, 6), mastMat);
    leg.position.set(sx * 0.72, 2.42, sz * 0.72);
    leg.rotation.z = sx * 0.085;
    leg.rotation.x = -sz * 0.085;
    relayTowerGroup.add(leg);
  }
  for (let tier = 0; tier < 4; tier++) {
    const ty = 0.8 + tier * 1.1;
    const tWidth = 0.42 - tier * 0.065;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(tWidth, 0.035, tWidth), mastMat);
    collar.position.y = ty;
    relayTowerGroup.add(collar);
  }
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.82), mastMat);
  crossArm.position.y = 4.25;
  relayTowerGroup.add(crossArm);

  const antennaSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.85, 6), mastMat);
  antennaSpire.position.y = 5.15;
  relayTowerGroup.add(antennaSpire);

  const midTowerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), beaconMat);
  midTowerBeacon.position.set(0, 3.65, 0);
  relayTowerGroup.add(midTowerBeacon);

  const windowTowerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), beaconMat);
  windowTowerBeacon.position.set(0, 5.6, 0);
  relayTowerGroup.add(windowTowerBeacon);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xff283c,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const towerBeaconHalo = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), haloMat);
  towerBeaconHalo.position.copy(windowTowerBeacon.position);
  relayTowerGroup.add(towerBeaconHalo);

  const beaconLight = new THREE.PointLight(0xff3044, 1.8, 16, 1.4);
  beaconLight.position.set(-18.8, 4.0, -7.2);
  horizonGroup.add(beaconLight);

  // Subtle dawn horizon backlight glow plane
  const dawnLight = new THREE.DirectionalLight(0xe86452, 0.85);
  dawnLight.position.set(-26, 7.5, -16);
  horizonGroup.add(dawnLight);

  return {
    water,
    towerBeacons: [farTowerBeacon, windowTowerBeacon, midTowerBeacon],
    towerBeaconHalo,
    beaconLight,
  };
}

export function buildAct4Scene(): SceneBuilderResult {
  const group = new THREE.Group();
  group.name = 'Act4_RadioVaultScene';

  const localTextures: THREE.Texture[] = [];
  const npcRigs: Partial<Record<CharacterId, CharacterRig>> = {};

  // ---------------------------------------------------------------------------
  // 1. Lighting & Atmosphere
  // ---------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0x6e4a5e, 0x1c1016, 0.72);
  group.add(hemiLight);

  const studioKeyLight = new THREE.DirectionalLight(0xffb88c, 1.05);
  studioKeyLight.position.set(-5.5, 6.2, 3.8);
  studioKeyLight.castShadow = true;
  studioKeyLight.shadow.mapSize.set(1024, 1024);
  studioKeyLight.shadow.camera.near = 0.5;
  studioKeyLight.shadow.camera.far = 26;
  studioKeyLight.shadow.camera.left = -12;
  studioKeyLight.shadow.camera.right = 14;
  studioKeyLight.shadow.camera.top = 10;
  studioKeyLight.shadow.camera.bottom = -10;
  studioKeyLight.shadow.bias = -0.0008;
  group.add(studioKeyLight);

  // Warm studio overhead fill
  const studioWarmFill = new THREE.PointLight(0xffbe7d, 1.65, 13, 1.5);
  studioWarmFill.position.set(-3.4, 3.1, 0.2);
  group.add(studioWarmFill);

  // Cool dawn window bounce light & subtle rim behind Sloane's station
  const windowDawnFill = new THREE.PointLight(0x7c8eb8, 0.95, 10, 1.6);
  windowDawnFill.position.set(-6.8, 2.1, -2.6);
  group.add(windowDawnFill);

  const sloaneDawnRim = new THREE.PointLight(0x88a4dc, 1.2, 5.2, 1.6);
  sloaneDawnRim.position.set(-7.35, 1.95, -0.85);
  group.add(sloaneDawnRim);

  // Darkroom crimson safelights + subtle slate fill + cinematic crimson rim light on Julian
  const darkroomRedLightA = new THREE.PointLight(0xff1e34, 2.3, 11, 1.5);
  darkroomRedLightA.position.set(3.8, 2.7, -2.5);
  group.add(darkroomRedLightA);

  const darkroomRedLightB = new THREE.PointLight(0xe61a2e, 2.45, 11, 1.5);
  darkroomRedLightB.position.set(7.0, 2.55, 0.75);
  group.add(darkroomRedLightB);

  const darkroomSlateFill = new THREE.PointLight(0x526488, 0.85, 12, 1.6);
  darkroomSlateFill.position.set(5.4, 2.9, 1.6);
  group.add(darkroomSlateFill);

  const crimsonRimTarget = new THREE.Object3D();
  crimsonRimTarget.position.set(6.3, 1.45, 0.4);
  group.add(crimsonRimTarget);

  const crimsonRimSpot = new THREE.SpotLight(0xff1e3a, 4.6, 7.5, Math.PI * 0.28, 0.65, 1.35);
  crimsonRimSpot.position.set(7.65, 2.35, -0.65);
  crimsonRimSpot.target = crimsonRimTarget;
  group.add(crimsonRimSpot);

  const julianKeySpot = new THREE.SpotLight(0xc2cde0, 1.75, 6.8, Math.PI * 0.3, 0.78, 1.5);
  julianKeySpot.position.set(4.45, 2.25, 1.15);
  julianKeySpot.target = crimsonRimTarget;
  group.add(julianKeySpot);

  // ---------------------------------------------------------------------------
  // 2. Architectural Shells: Broadcast Studio (X: -8..1) & Darkroom (X: 1..11)
  // ---------------------------------------------------------------------------
  const studioFloorMat = createPainterlyMaterial({
    textureId: 'wood_floor',
    customTexture: getTexture('wood_floor', 4, 4),
    roughness: 0.72,
    rimColor: 0xffa878,
    rimStrength: 0.16,
  });
  const studioFloor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 10.2), studioFloorMat);
  studioFloor.position.set(-3.5, -0.08, 0);
  studioFloor.receiveShadow = true;
  group.add(studioFloor);

  // Acoustic studio rug beneath console & walkway
  const rugMat = createPainterlyMaterial({
    color: 0x5c1f2b,
    textureId: 'velvet_curtain',
    customTexture: getTexture('velvet_curtain', 2, 2),
    roughness: 0.92,
    rimStrength: 0.12,
  });
  const studioRug = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.018, 4.4), rugMat);
  studioRug.position.set(-3.2, 0.009, 0.2);
  studioRug.receiveShadow = true;
  group.add(studioRug);

  const darkroomFloorMat = createPainterlyMaterial({
    textureId: 'darkroom_tile',
    customTexture: getTexture('darkroom_tile', 5, 5),
    roughness: 0.48,
    metalness: 0.08,
    rimColor: 0xff3048,
    rimStrength: 0.24,
  });
  const darkroomFloor = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.16, 10.2), darkroomFloorMat);
  darkroomFloor.position.set(6.1, -0.08, 0);
  darkroomFloor.receiveShadow = true;
  group.add(darkroomFloor);

  const studioWallMat = createPainterlyMaterial({
    color: 0x3b353c,
    textureId: 'plaster_warm',
    customTexture: getTexture('plaster_warm', 3, 1.5),
    roughness: 0.84,
    rimColor: 0xe68468,
    rimStrength: 0.18,
  });
  const darkroomWallMat = createPainterlyMaterial({
    color: 0x3a1c24,
    textureId: 'club_brick',
    customTexture: getTexture('club_brick', 4, 2),
    roughness: 0.84,
    rimColor: 0xff3b52,
    rimStrength: 0.22,
  });
  const steelMat = createPainterlyMaterial({
    color: 0x2e333c,
    roughness: 0.46,
    metalness: 0.65,
    rimColor: 0x90a4c2,
    rimStrength: 0.22,
  });
  const acousticFoamMat = createPainterlyMaterial({
    color: 0x1d1d24,
    roughness: 0.94,
    rimColor: 0x8a4452,
    rimStrength: 0.14,
  });
  const boothGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9cc0d4,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const redGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb81a2c,
    emissive: 0x45060e,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Low cutaway south curb (Z = +5.0) so follow camera from +Z is never occluded
  const southCurbStudio = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.42, 0.24), studioWallMat);
  southCurbStudio.position.set(-3.5, 0.21, 5.0);
  group.add(southCurbStudio);

  const southCurbDarkroom = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 0.24), darkroomWallMat);
  southCurbDarkroom.position.set(6.1, 0.21, 5.0);
  group.add(southCurbDarkroom);

  // West glass-front studio window wall (X = -8.0, Z: -5..5)
  const westLowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 10.2), studioWallMat);
  westLowerWall.position.set(-8.0, 0.39, 0);
  group.add(westLowerWall);

  const westUpperHeader = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 10.2), steelMat);
  westUpperHeader.position.set(-8.0, 3.18, 0);
  group.add(westUpperHeader);

  const westGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.2), boothGlassMat);
  westGlass.rotation.y = Math.PI / 2;
  westGlass.position.set(-8.0, 1.88, 0);
  group.add(westGlass);

  for (const mz of [-4.8, -2.4, 0, 2.4, 4.8]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.24, 0.12), steelMat);
    mullion.position.set(-8.0, 1.88, mz);
    group.add(mullion);
  }

  // North-West glass-front studio window (X: -8..-4.2, Z = -5.0)
  const nwLowerWall = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.78, 0.24), studioWallMat);
  nwLowerWall.position.set(-6.05, 0.39, -5.0);
  group.add(nwLowerWall);

  const nwUpperHeader = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.42, 0.26), steelMat);
  nwUpperHeader.position.set(-6.05, 3.18, -5.0);
  group.add(nwUpperHeader);

  const nwGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.2), boothGlassMat);
  nwGlass.position.set(-6.05, 1.88, -5.0);
  group.add(nwGlass);

  // North studio bulkhead wall (X: -4.2..1.0, Z = -5.0)
  const northStudioBulkhead = new THREE.Mesh(new THREE.BoxGeometry(5.3, 3.4, 0.26), studioWallMat);
  northStudioBulkhead.position.set(-1.55, 1.7, -5.0);
  group.add(northStudioBulkhead);

  // Acoustic foam ribbed panels on north studio bulkhead
  for (let i = 0; i < 6; i++) {
    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.55, 0.06), acousticFoamMat);
    foam.position.set(-3.75 + i * 0.48, 1.42, -4.84);
    group.add(foam);
  }

  // Framed studio posters on west/north-east acoustic walls
  const posterStaticTex = createPosterTexture('91.7 FM KPINE', 'NIGHT SHIFT // LIVE', '#22141e', '#ff3b52');
  localTextures.push(posterStaticTex);
  const posterStaticMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.98),
    createPainterlyMaterial({ customTexture: posterStaticTex, roughness: 0.72 }),
  );
  posterStaticMesh.position.set(-3.45, 1.72, -4.81);
  group.add(posterStaticMesh);

  // North darkroom wall (X: 1.0..11.2, Z = -5.0)
  const northDarkroomWall = new THREE.Mesh(new THREE.BoxGeometry(10.2, 3.4, 0.26), darkroomWallMat);
  northDarkroomWall.position.set(6.1, 1.7, -5.0);
  group.add(northDarkroomWall);

  // Studio-to-Darkroom Dividing Wall at X = 1.0 with wide open doorway (Z: -1.45..1.85)
  const divNorthLower = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 3.55), studioWallMat);
  divNorthLower.position.set(1.0, 0.525, -3.225);
  group.add(divNorthLower);

  const divNorthUpper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 3.55), studioWallMat);
  divNorthUpper.position.set(1.0, 2.875, -3.225);
  group.add(divNorthUpper);

  // Frame posts & crisp glass partition reflection frame around the interior red-glass darkroom window (Z: -4.22..-1.88)
  for (const wz of [-4.45, -1.65]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.35, 0.45), steelMat);
    post.position.set(1.0, 1.7, wz);
    group.add(post);
  }
  const partitionFrameGroup = new THREE.Group();
  partitionFrameGroup.name = 'BroadcastDarkroomGlassFrame';
  group.add(partitionFrameGroup);

  const partitionTrimMat = new THREE.MeshStandardMaterial({
    color: 0xaab4c2,
    roughness: 0.22,
    metalness: 0.86,
  });

  // Outer perimeter steel casing & central vertical mullion
  for (const [py, ph, pz, pd] of [
    [1.05, 0.07, -3.05, 2.42],
    [2.35, 0.07, -3.05, 2.42],
  ] as [number, number, number, number][]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.36, ph, pd), steelMat);
    rail.position.set(1.0, py, pz);
    partitionFrameGroup.add(rail);

    for (const faceX of [0.818, 1.182]) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.022, pd),
        partitionTrimMat,
      );
      trim.position.set(faceX, py, pz);
      partitionFrameGroup.add(trim);
    }
  }
  for (const [pz, pw] of [
    [-4.21, 0.06],
    [-3.05, 0.055],
    [-1.89, 0.06],
  ] as [number, number][]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.26, pw), steelMat);
    mullion.position.set(1.0, 1.7, pz);
    partitionFrameGroup.add(mullion);

    for (const faceX of [0.826, 1.174]) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 1.24, 0.018),
        partitionTrimMat,
      );
      trim.position.set(faceX, 1.7, pz);
      partitionFrameGroup.add(trim);
    }
  }

  const obsRedGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.3), redGlassMat);
  obsRedGlass.rotation.y = Math.PI / 2;
  obsRedGlass.position.set(1.0, 1.7, -3.05);
  partitionFrameGroup.add(obsRedGlass);

  // Crisp specular glass reflection highlight strips visible from both studio & darkroom
  const obsGlassSheenMat = new THREE.MeshBasicMaterial({
    color: 0xffcdd6,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const [sx, sz, rotX] of [
    [0.985, -3.62, 0.34],
    [1.015, -2.48, 0.34],
  ] as [number, number, number][]) {
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.18), obsGlassSheenMat);
    sheen.rotation.set(rotX, Math.PI / 2, 0);
    sheen.position.set(sx, 1.7, sz);
    partitionFrameGroup.add(sheen);
  }

  // South segment of dividing wall (Z: 1.85..5.0)
  const divSouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 3.15), studioWallMat);
  divSouth.position.set(1.0, 1.7, 3.425);
  group.add(divSouth);

  // Wide doorway header & jambs (Z: -1.45..1.85)
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 3.45), steelMat);
  doorHeader.position.set(1.0, 3.04, 0.2);
  group.add(doorHeader);

  for (const jz of [-1.45, 1.85]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.7, 0.14), steelMat);
    jamb.position.set(1.0, 1.35, jz);
    group.add(jamb);
  }

  // Crimson safelight bleed bulb over the darkroom doorway
  const doorSafelightMat = createEmissiveGlowMaterial(0xff2238, 1.7);
  const doorSafelight = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), doorSafelightMat);
  doorSafelight.position.set(1.0, 2.62, 0.2);
  group.add(doorSafelight);

  const doorBleedLight = new THREE.PointLight(0xff2238, 1.25, 5.5, 1.7);
  doorBleedLight.position.set(0.75, 2.4, 0.2);
  group.add(doorBleedLight);

  // Exposed dark acoustic ceiling trusses (open between beams so high camera never clips)
  for (const bx of [-6.0, -2.5, 1.0, 4.5, 8.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 10.1), steelMat);
    beam.position.set(bx, 3.42, 0);
    group.add(beam);
  }

  // ---------------------------------------------------------------------------
  // 3. Distant Dawn Town Horizon outside glass window
  // ---------------------------------------------------------------------------
  const { water, towerBeacons, towerBeaconHalo, beaconLight } = createDistantHorizon(group);

  // ---------------------------------------------------------------------------
  // 4. KPINE 91.7 FM Broadcast Studio Props & Hotspots
  // ---------------------------------------------------------------------------
  // 4a. Broadcast Mixing Console + Studer Tape Deck + Animated VU Meter LEDs
  const consoleGroup = createRadioConsole();
  consoleGroup.position.set(-2.5, 0, -2.25);
  group.add(consoleGroup);

  const leftPlatter = consoleGroup.getObjectByName('leftPlatter') ?? null;
  const rightPlatter = consoleGroup.getObjectByName('rightPlatter') ?? null;

  // Compact walnut equipment riser on left-rear console deck for Poly Haven transceiver
  const transceiverRiserMat = createPainterlyMaterial({ color: 0x4b2f20, roughness: 0.66 });
  const transceiverRiserDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.028, 0.28),
    transceiverRiserMat,
  );
  transceiverRiserDeck.position.set(-0.75, 0.866, -0.3);
  transceiverRiserDeck.castShadow = true;
  transceiverRiserDeck.receiveShadow = true;
  consoleGroup.add(transceiverRiserDeck);

  for (const [rx, rz] of [
    [-0.95, -0.41],
    [-0.55, -0.41],
    [-0.95, -0.19],
    [-0.55, -0.19],
  ] as [number, number][]) {
    const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.056, 8), steelMat);
    standoff.position.set(rx, 0.828, rz);
    consoleGroup.add(standoff);
  }

  const vintageTransceiver = loadGltfProp('vintage_radio_transceiver', {
    targetHeight: 0.34,
    position: [-0.75, 0.88, -0.3],
    rotationY: 0.18,
    castShadow: true,
    receiveShadow: true,
  });
  consoleGroup.add(vintageTransceiver);

  // Studer 1/4" Reel-to-Reel Tape Deck on walnut rack stand beside console
  const tapeRackGroup = new THREE.Group();
  tapeRackGroup.name = 'StuderTapeStand';
  tapeRackGroup.position.set(-1.02, 0, -2.25);
  group.add(tapeRackGroup);

  const rackMat = createPainterlyMaterial({ color: 0x3b281c, roughness: 0.7 });
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.44), rackMat);
  rackBase.position.y = 0.38;
  tapeRackGroup.add(rackBase);

  const studerDeck = createTapeReelDeck();
  studerDeck.position.set(0, 0.76, 0);
  tapeRackGroup.add(studerDeck);

  const studerReelLeft = studerDeck.getObjectByName('reelLeft') ?? null;
  const studerReelRight = studerDeck.getObjectByName('reelRight') ?? null;

  // Cued/Live tape status indicator on Studer deck
  const cuedStatusMat = createEmissiveGlowMaterial(0x4a4d55, 0.4);
  const cuedStatusLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), cuedStatusMat);
  cuedStatusLed.position.set(0.16, 0.96, 0.14);
  tapeRackGroup.add(cuedStatusLed);

  // Animated VU meter LED bar array above console meter bridge
  const vuLeds: VuLedEntry[] = [];
  const vuStripBacking = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.055, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5 }),
  );
  vuStripBacking.position.set(-2.5, 1.11, -2.51);
  vuStripBacking.rotation.x = -0.2;
  group.add(vuStripBacking);

  for (let ch = 0; ch < 2; ch++) {
    for (let i = 0; i < 6; i++) {
      const baseColor = i >= 4 ? 0xff263c : i >= 3 ? 0xffb830 : 0x38e672;
      const ledMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: new THREE.Color(baseColor),
        emissiveIntensity: 0.15,
        roughness: 0.25,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.012), ledMat);
      const xPos = -2.81 + ch * 0.36 + i * 0.048;
      led.position.set(xPos, 1.11, -2.492);
      led.rotation.x = -0.2;
      group.add(led);
      vuLeds.push({
        mesh: led,
        material: ledMat,
        channel: ch,
        levelIndex: i,
      });
    }
  }

  // Vinyl crate & electric guitar beside console
  const studioCrate = createVinylCrate();
  studioCrate.position.set(-3.85, 0, -2.15);
  studioCrate.rotation.y = 0.28;
  group.add(studioCrate);

  const studioGuitar = createElectricGuitar(0x8c2824);
  studioGuitar.position.set(-3.95, 0.02, -4.45);
  studioGuitar.rotation.set(-0.14, 0.26, 0);
  group.add(studioGuitar);

  // 4b. Glowing Crimson ON AIR Neon Box
  const onAirSign = createNeonSign('ON AIR', '#ff2a4b');
  onAirSign.position.set(-2.2, 2.38, -4.82);
  group.add(onAirSign);

  const onAirPointLight = onAirSign.children.find(
    (c): c is THREE.PointLight => c instanceof THREE.PointLight,
  ) ?? null;

  const onAirTubeMats: THREE.MeshStandardMaterial[] = [];
  onAirSign.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      obj.material instanceof THREE.MeshStandardMaterial &&
      obj.material.emissiveIntensity > 0.5 &&
      !onAirTubeMats.includes(obj.material)
    ) {
      onAirTubeMats.push(obj.material);
    }
  });

  const onAirCone = createGodRayCone({
    color: 0xff2a4b,
    opacity: 0.12,
    radiusTop: 0.25,
    radiusBottom: 1.45,
    height: 2.6,
  });
  onAirCone.position.set(-2.2, 1.55, -4.25);
  onAirCone.rotation.x = 0.35;
  group.add(onAirCone);
  const onAirConeMat = onAirCone.material as THREE.ShaderMaterial;

  // 4c. Sloane's Binder Desk, Auxiliary Cart Rack & Transmitter Schematic
  const sloaneDeskGroup = new THREE.Group();
  sloaneDeskGroup.name = 'SloaneStudioDesk';
  sloaneDeskGroup.position.set(-5.55, 0, 0.2);
  group.add(sloaneDeskGroup);

  const deskWoodMat = createPainterlyMaterial({
    color: 0x5c3c27,
    textureId: 'wood_floor',
    roughness: 0.68,
  });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 1.85), deskWoodMat);
  deskTop.position.set(0, 0.74, 0);
  sloaneDeskGroup.add(deskTop);

  for (const [lx, lz] of [
    [-0.36, -0.84],
    [0.36, -0.84],
    [-0.36, 0.84],
    [0.36, 0.84],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), steelMat);
    leg.position.set(lx, 0.36, lz);
    sloaneDeskGroup.add(leg);
  }

  // Auxiliary cart rack & patch bay on north half of Sloane's desk
  const cartRack = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.38, 0.56),
    createPainterlyMaterial({ textureId: 'radio_panel', roughness: 0.52 }),
  );
  cartRack.position.set(-0.18, 0.955, -0.42);
  sloaneDeskGroup.add(cartRack);

  // Sloane's schematic sheet (act4_sloane_notes) on angled stand
  const schematicTex = createSchematicTexture(localTextures);
  const schematicMat = schematicTex
    ? new THREE.MeshStandardMaterial({ map: schematicTex, roughness: 0.78 })
    : new THREE.MeshStandardMaterial({ color: 0xede3cc, roughness: 0.82 });
  const schematicMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.36), schematicMat);
  schematicMesh.position.set(0.16, 0.785, -0.58);
  schematicMesh.rotation.set(0.04, 0.22, -0.06);
  sloaneDeskGroup.add(schematicMesh);

  // Stacked studio binders & broadcast cart tapes
  const binderColors = [0x9e342d, 0x2f5a6e, 0xd49b38];
  for (let b = 0; b < binderColors.length; b++) {
    const binder = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.045, 0.31),
      createPainterlyMaterial({ color: binderColors[b], roughness: 0.76 }),
    );
    binder.position.set(0.05, 0.79 + b * 0.046, 0.42);
    binder.rotation.y = (b - 1) * 0.14;
    sloaneDeskGroup.add(binder);
  }

  // Green-shaded studio desk lamp on Sloane's desk (tuned for warm dialogue close-ups)
  const sloaneLampLight = new THREE.PointLight(0xffcf82, 2.15, 5.5, 1.45);
  sloaneLampLight.position.set(-0.12, 1.12, 0.65);
  sloaneDeskGroup.add(sloaneLampLight);

  const sloaneDeskSpotTarget = new THREE.Object3D();
  sloaneDeskSpotTarget.position.set(-0.62, 1.15, 0.05);
  sloaneDeskGroup.add(sloaneDeskSpotTarget);

  const sloaneDeskSpot = new THREE.SpotLight(0xffca7a, 3.2, 5.8, Math.PI * 0.32, 0.72, 1.4);
  sloaneDeskSpot.position.set(-0.12, 1.14, 0.65);
  sloaneDeskSpot.target = sloaneDeskSpotTarget;
  sloaneDeskGroup.add(sloaneDeskSpot);

  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 10, 8),
    createEmissiveGlowMaterial(0xffd78e, 1.75),
  );
  lampBulb.position.set(-0.12, 1.11, 0.65);
  sloaneDeskGroup.add(lampBulb);

  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.09, 0.09, 12),
    createPainterlyMaterial({ color: 0x2c6648, emissive: 0x2c6e46, emissiveIntensity: 0.75 }),
  );
  lampShade.position.set(-0.12, 1.15, 0.65);
  sloaneDeskGroup.add(lampShade);

  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.36, 8), steelMat);
  lampStem.position.set(-0.12, 0.96, 0.65);
  sloaneDeskGroup.add(lampStem);

  // Studio task stool for Sloane (height matched so seated boots rest flush at y = 0)
  const sloaneChair = new THREE.Group();
  sloaneChair.position.set(-6.22, 0, 0.2);
  group.add(sloaneChair);
  const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 14), steelMat);
  chairBase.position.y = 0.02;
  sloaneChair.add(chairBase);
  const chairPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 10), steelMat);
  chairPost.position.y = 0.26;
  sloaneChair.add(chairPost);
  const chairSeat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.2, 0.06, 16),
    createPainterlyMaterial({ color: 0x262228, roughness: 0.78 }),
  );
  chairSeat.position.y = 0.51;
  sloaneChair.add(chairSeat);

  enableGroupShadows(sloaneDeskGroup);
  enableGroupShadows(sloaneChair);

  // Sloane NPC Rig
  const sloaneRig = createCharacterRig('sloane', { heldProp: 'coffee' });
  sloaneRig.root.position.set(-6.22, 0, 0.2);
  sloaneRig.root.rotation.y = Math.PI * 0.5;
  sloaneRig.setPose('sit');
  alignRigFeetToY(sloaneRig, 0);
  group.add(sloaneRig.root);
  npcRigs.sloane = sloaneRig;

  // 4d. Quiet Window Seat (act4_booth_calm)
  const calmNook = new THREE.Group();
  calmNook.name = 'BoothWindowSeat';
  calmNook.position.set(-6.6, 0, -3.3);
  group.add(calmNook);

  const stoolLegMat = steelMat;
  for (const [sx, sz] of [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.48, 8), stoolLegMat);
    leg.position.set(sx, 0.24, sz);
    calmNook.add(leg);
  }
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.25, 0.09, 18),
    createPainterlyMaterial({ color: 0x6b202b, roughness: 0.72 }),
  );
  cushion.position.y = 0.5;
  calmNook.add(cushion);

  const sideCrate = createBenchOrCrate(0.54, 0.4, 0.42);
  sideCrate.position.set(-0.56, 0, -0.45);
  sideCrate.rotation.y = 0.32;
  calmNook.add(sideCrate);

  enableGroupShadows(calmNook);

  // 4e. Rooftop Access Stairwell (act4_exit_memory)
  const stairwellGroup = new THREE.Group();
  stairwellGroup.name = 'RooftopStairwell';
  stairwellGroup.position.set(0.0, 0, -4.62);
  group.add(stairwellGroup);

  const stairFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.48, 0.36), steelMat);
  stairFrame.position.set(0, 1.24, -0.12);
  stairwellGroup.add(stairFrame);

  const fireDoorMat = createPainterlyMaterial({
    color: 0x3b424c,
    textureId: 'rusty_metal',
    roughness: 0.62,
    metalness: 0.48,
  });
  const fireDoor = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.26, 0.08), fireDoorMat);
  fireDoor.position.set(0, 1.14, 0.04);
  stairwellGroup.add(fireDoor);

  const doorWindow = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.48), boothGlassMat);
  doorWindow.position.set(0, 1.62, 0.09);
  stairwellGroup.add(doorWindow);

  const pushBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.06, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xc5ccd6, roughness: 0.28, metalness: 0.85 }),
  );
  pushBar.position.set(0, 1.04, 0.1);
  stairwellGroup.add(pushBar);

  const roofExitSign = createNeonSign('ROOF', '#48e692');
  roofExitSign.scale.setScalar(0.55);
  roofExitSign.position.set(0, 2.66, 0.14);
  stairwellGroup.add(roofExitSign);

  const stairwellDraftLight = new THREE.PointLight(0x7cb8ff, 0.0, 5.2, 1.6);
  stairwellDraftLight.position.set(0, 1.5, 0.35);
  stairwellGroup.add(stairwellDraftLight);

  const stairwellDraftCone = createGodRayCone({
    color: 0x7cb8ff,
    opacity: 0.16,
    radiusTop: 0.18,
    radiusBottom: 0.95,
    height: 2.3,
  });
  stairwellDraftCone.position.set(0, 1.15, 0.45);
  stairwellDraftCone.rotation.x = 0.28;
  stairwellDraftCone.visible = false;
  stairwellGroup.add(stairwellDraftCone);

  enableGroupShadows(stairwellGroup);

  // ---------------------------------------------------------------------------
  // 5. Red-Safelit Darkroom & Vinyl Vault (X: 1..11, Z: -5..5)
  // ---------------------------------------------------------------------------
  // 5a. Darkroom Chemical Sink & Hanging Photo Lines (act4_darkroom_photos)
  const sinkGroup = new THREE.Group();
  sinkGroup.name = 'DarkroomChemicalSink';
  sinkGroup.position.set(3.8, 0, -4.25);
  group.add(sinkGroup);

  const stainlessMat = createPainterlyMaterial({
    color: 0x7d8690,
    roughness: 0.32,
    metalness: 0.78,
    rimColor: 0xff3b52,
    rimStrength: 0.32,
  });
  const sinkTable = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.86, 0.85), steelMat);
  sinkTable.position.y = 0.43;
  sinkGroup.add(sinkTable);

  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.12, 0.74), stainlessMat);
  sinkBasin.position.y = 0.88;
  sinkGroup.add(sinkBasin);

  // Three developing chemical trays (developer, stop bath, fixer) with subtle red-lit glow
  const trayLiquidMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b0810,
    emissive: new THREE.Color(0x9e1226),
    emissiveIntensity: 0.52,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
  });
  const trayGlowRimMat = createEmissiveGlowMaterial(0xff243c, 0.72);
  const trayPrintMat = new THREE.MeshStandardMaterial({
    color: 0xe8d0cc,
    emissive: 0x4f0a14,
    emissiveIntensity: 0.35,
    roughness: 0.32,
  });
  for (let t = -1; t <= 1; t++) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.48), stainlessMat);
    tray.position.set(t * 0.86, 0.95, 0.02);
    sinkGroup.add(tray);

    const glowInset = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.012, 0.44), trayGlowRimMat);
    glowInset.position.set(t * 0.86, 0.974, 0.02);
    sinkGroup.add(glowInset);

    const bath = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.42), trayLiquidMat);
    bath.position.set(t * 0.86, 0.985, 0.02);
    sinkGroup.add(bath);

    if (t <= 0) {
      const print = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.005, 0.18), trayPrintMat);
      print.position.set(t * 0.86 + t * 0.04, 0.994, 0.03);
      print.rotation.y = t === -1 ? 0.18 : -0.14;
      sinkGroup.add(print);
    }
  }
  const trayGlowLight = new THREE.PointLight(0xff243c, 0.85, 2.8, 1.8);
  trayGlowLight.position.set(0, 1.18, 0.08);
  sinkGroup.add(trayGlowLight);

  // Hanging red-safelit photo lines above the chemical sink
  const photoLineA = createDarkroomPhotoLine();
  photoLineA.position.set(3.35, 2.02, -3.72);
  group.add(photoLineA);

  const photoLineB = createDarkroomPhotoLine();
  photoLineB.position.set(4.25, 1.96, -3.52);
  photoLineB.rotation.y = 0.08;
  group.add(photoLineB);

  const photoHangers: PhotoHangerEntry[] = [];
  for (const [lineIdx, line] of [photoLineA, photoLineB].entries()) {
    line.children.forEach((child, idx) => {
      if (child instanceof THREE.Group) {
        photoHangers.push({
          group: child,
          baseRotZ: child.rotation.z,
          phase: lineIdx * 1.9 + idx * 0.72,
        });
      }
    });
  }

  // Two Poly Haven hanging industrial lamps suspended from trusses over darkroom worktable & vault corridor
  const hangingLampConfigs: { x: number; y: number; z: number; rotY: number }[] = [
    { x: 4.5, y: 2.83, z: -2.6, rotY: 0.15 },
    { x: 8.0, y: 2.83, z: 0.0, rotY: 0.0 },
  ];
  const industrialBulbMat = createEmissiveGlowMaterial(0xff243a, 1.9);
  for (const cfg of hangingLampConfigs) {
    const lampFixture = loadGltfProp('hanging_industrial_lamp', {
      targetHeight: 0.48,
      position: [cfg.x, cfg.y, cfg.z],
      rotationY: cfg.rotY,
      castShadow: true,
      receiveShadow: true,
    });
    group.add(lampFixture);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), industrialBulbMat);
    bulb.position.set(cfg.x, cfg.y + 0.048, cfg.z);
    group.add(bulb);
  }

  // Red safelight dome & volumetric cone above photo line
  const safelightFixture = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 10),
    createEmissiveGlowMaterial(0xff1e34, 1.8),
  );
  safelightFixture.position.set(3.8, 2.86, -3.9);
  group.add(safelightFixture);

  const safelightCone = createGodRayCone({
    color: 0xff1e34,
    opacity: 0.14,
    radiusTop: 0.16,
    radiusBottom: 1.6,
    height: 2.5,
  });
  safelightCone.position.set(3.8, 1.65, -3.85);
  group.add(safelightCone);

  enableGroupShadows(sinkGroup);

  // 5b. Tall Master Tape Racks (act4_master_racks)
  const buildTapeRack = (x: number, z: number, rotY: number): THREE.Group => {
    const rack = new THREE.Group();
    rack.position.set(x, 0, z);
    rack.rotation.y = rotY;

    const shelfFrameMat = steelMat;
    const width = 2.6;
    const depth = 0.72;
    const height = 2.38;

    for (const sx of [-width * 0.5 + 0.04, width * 0.5 - 0.04]) {
      for (const sz of [-depth * 0.5 + 0.04, depth * 0.5 - 0.04]) {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.06), shelfFrameMat);
        upright.position.set(sx, height * 0.5, sz);
        rack.add(upright);
      }
    }

    const tapeBoxColors = [0x8c3a2c, 0x3b383c, 0xa86b3a, 0x5c2424, 0xc4b89c, 0x32424d];
    const barcodeMat = new THREE.MeshStandardMaterial({ color: 0xefe9dd, roughness: 0.65 });

    for (let tier = 0; tier < 4; tier++) {
      const sy = 0.34 + tier * 0.56;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), shelfFrameMat);
      shelf.position.y = sy;
      rack.add(shelf);

      for (let b = 0; b < 7; b++) {
        const bx = -1.04 + b * 0.34;
        const boxMat = createPainterlyMaterial({
          color: tapeBoxColors[(tier * 3 + b) % tapeBoxColors.length],
          roughness: 0.78,
        });
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.36), boxMat);
        box.position.set(bx, sy + 0.18, 0);
        box.rotation.y = ((b + tier) % 3 - 1) * 0.06;
        rack.add(box);

        // Corporate barcode sticker
        const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), barcodeMat);
        sticker.position.set(bx, sy + 0.16, 0.185);
        rack.add(sticker);
      }
    }

    enableGroupShadows(rack);
    return rack;
  };

  group.add(buildTapeRack(7.55, -4.25, 0));
  group.add(buildTapeRack(7.6, 4.18, Math.PI));

  // 5c. Julian's Contract Desk & Photo Enlarger (act4_julian_contracts)
  const julianDesk = new THREE.Group();
  julianDesk.name = 'JulianContractDesk';
  julianDesk.position.set(4.1, 0, 3.05);
  group.add(julianDesk);

  const mahoganyMat = createPainterlyMaterial({ color: 0x3b1f1a, roughness: 0.56 });
  const julianTop = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.92), mahoganyMat);
  julianTop.position.y = 0.75;
  julianDesk.add(julianTop);

  for (const [lx, lz] of [
    [-0.8, -0.38],
    [0.8, -0.38],
    [-0.8, 0.38],
    [0.8, 0.38],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.73, 0.06), steelMat);
    leg.position.set(lx, 0.365, lz);
    julianDesk.add(leg);
  }

  // Photo enlarger tower on left end of Julian's desk
  const enlargerBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.44), steelMat);
  enlargerBase.position.set(-0.56, 0.8, 0);
  julianDesk.add(enlargerBase);
  const enlargerColumn = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 0.05), steelMat);
  enlargerColumn.position.set(-0.56, 1.15, -0.14);
  julianDesk.add(enlargerColumn);
  const enlargerHead = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 12), steelMat);
  enlargerHead.position.set(-0.56, 1.28, 0.04);
  julianDesk.add(enlargerHead);

  // Leather accordion NDA folder + contract sheets + brass Zippo
  const folder = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.065, 0.28),
    createPainterlyMaterial({ color: 0x5c2c20, textureId: 'leather_jacket', roughness: 0.72 }),
  );
  folder.position.set(0.14, 0.815, -0.06);
  folder.rotation.y = -0.18;
  julianDesk.add(folder);

  const paperMat = new THREE.MeshStandardMaterial({ color: 0xeae2cf, roughness: 0.88 });
  for (let p = 0; p < 3; p++) {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.31), paperMat);
    sheet.position.set(0.42 + p * 0.04, 0.785 + p * 0.009, 0.12 - p * 0.03);
    sheet.rotation.y = 0.22 - p * 0.19;
    julianDesk.add(sheet);
  }

  const zippo = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.055, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xd4a64a, roughness: 0.26, metalness: 0.88 }),
  );
  zippo.position.set(0.68, 0.81, -0.18);
  julianDesk.add(zippo);

  const julianDeskLight = new THREE.PointLight(0xffb46b, 0.95, 3.5, 1.8);
  julianDeskLight.position.set(0.2, 1.35, 0);
  julianDesk.add(julianDeskLight);

  enableGroupShadows(julianDesk);

  // 5d. Julian Cross NPC guarding the darkroom
  const julianRig = createCharacterRig('julian');
  julianRig.root.position.set(6.3, 0, 0.4);
  julianRig.root.rotation.y = -Math.PI * 0.55;
  julianRig.setPose('idle');
  alignRigFeetToY(julianRig, 0);
  group.add(julianRig.root);
  npcRigs.julian = julianRig;

  // 5e. Heavy Steel Vinyl Vault Wall, Swinging Door, Keypad & Golden B-Side Demo Reel
  const vaultGroup = new THREE.Group();
  vaultGroup.name = 'VinylVault';
  group.add(vaultGroup);

  const vaultWallMat = createPainterlyMaterial({
    color: 0x262930,
    textureId: 'rusty_metal',
    roughness: 0.54,
    metalness: 0.58,
    rimColor: 0xff3b52,
    rimStrength: 0.24,
  });

  // Flanking steel bulkhead walls around vault entrance (X = 9.45)
  const vaultWallNorth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 4.2), vaultWallMat);
  vaultWallNorth.position.set(9.55, 1.7, -2.9);
  vaultGroup.add(vaultWallNorth);

  const vaultWallSouth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 4.2), vaultWallMat);
  vaultWallSouth.position.set(9.55, 1.7, 2.9);
  vaultGroup.add(vaultWallSouth);

  const vaultHeader = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 1.8), vaultWallMat);
  vaultHeader.position.set(9.55, 2.925, 0);
  vaultGroup.add(vaultHeader);

  // Vault interior recessed chamber (X: 9.55..11.15, Z: -1.1..1.1)
  const vaultBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 2.5), vaultWallMat);
  vaultBackWall.position.set(11.12, 1.7, 0);
  vaultGroup.add(vaultBackWall);

  const vaultSideNorth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.4, 0.16), vaultWallMat);
  vaultSideNorth.position.set(10.35, 1.7, -1.12);
  vaultGroup.add(vaultSideNorth);

  const vaultSideSouth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.4, 0.16), vaultWallMat);
  vaultSideSouth.position.set(10.35, 1.7, 1.12);
  vaultGroup.add(vaultSideSouth);

  const vaultCeiling = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 2.4), vaultWallMat);
  vaultCeiling.position.set(10.35, 2.56, 0);
  vaultGroup.add(vaultCeiling);

  // Acoustic velvet shelf inside the vault
  const velvetShelfMat = createPainterlyMaterial({
    color: 0x4b1822,
    textureId: 'velvet_curtain',
    roughness: 0.9,
    rimColor: 0xffd175,
    rimStrength: 0.35,
  });
  const vaultPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 1.62), steelMat);
  vaultPedestal.position.set(10.35, 0.48, 0);
  vaultGroup.add(vaultPedestal);

  const velvetCradle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 1.46), velvetShelfMat);
  velvetCradle.position.set(10.35, 0.985, 0);
  vaultGroup.add(velvetCradle);

  // Golden-lit Elena & Mara B-Side Demo Reel inside vault (act4_mom_reel)
  const momReelGroup = new THREE.Group();
  momReelGroup.name = 'ElenaMaraBSideReel';
  momReelGroup.position.set(10.22, 1.01, 0);
  vaultGroup.add(momReelGroup);

  const reelBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.052, 0.32),
    createPainterlyMaterial({
      color: 0xd9c7a3,
      roughness: 0.78,
      rimColor: 0xffd275,
      rimStrength: 0.45,
    }),
  );
  reelBox.position.y = 0.026;
  momReelGroup.add(reelBox);

  // Faded blue painter's tape strip holding box shut
  const painterTape = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.012, 0.048),
    createPainterlyMaterial({ color: 0x4b7ea8, roughness: 0.7 }),
  );
  painterTape.position.y = 0.054;
  painterTape.rotation.y = 0.14;
  momReelGroup.add(painterTape);

  // Anodized silver 1/4" master reel resting slightly offset atop box
  const goldChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6d6b0,
    roughness: 0.24,
    metalness: 0.88,
  });
  const masterFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.018, 24),
    goldChromeMat,
  );
  masterFlange.position.set(-0.04, 0.068, 0.02);
  momReelGroup.add(masterFlange);

  const tapeWind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.022, 24),
    new THREE.MeshStandardMaterial({ color: 0x201816, roughness: 0.45 }),
  );
  tapeWind.position.set(-0.04, 0.068, 0.02);
  momReelGroup.add(tapeWind);

  const vaultInteriorLight = new THREE.PointLight(0xffcb66, 1.3, 4.8, 1.5);
  vaultInteriorLight.position.set(10.2, 2.05, 0);
  vaultGroup.add(vaultInteriorLight);

  const vaultGoldenCone = createGodRayCone({
    color: 0xffcb66,
    opacity: 0.22,
    radiusTop: 0.12,
    radiusBottom: 0.68,
    height: 1.45,
  });
  vaultGoldenCone.position.set(10.22, 1.65, 0);
  vaultGroup.add(vaultGoldenCone);

  // Swinging Heavy Steel Vault Door hinged at (9.45, 0, -0.8)
  const vaultDoorPivot = new THREE.Group();
  vaultDoorPivot.name = 'VaultDoorPivot';
  vaultDoorPivot.position.set(9.45, 0, -0.8);
  vaultGroup.add(vaultDoorPivot);

  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.42, 1.6), vaultWallMat);
  doorLeaf.position.set(0, 1.21, 0.8);
  vaultDoorPivot.add(doorLeaf);

  // Recessed wire-mesh viewing grille in upper door so player can peer inside when locked
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.56), steelMat);
  grilleFrame.position.set(0, 1.55, 0.8);
  vaultDoorPivot.add(grilleFrame);

  for (let b = -2; b <= 2; b++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 8), goldChromeMat);
    bar.position.set(-0.06, 1.55, 0.8 + b * 0.1);
    vaultDoorPivot.add(bar);
  }

  // Vault locking wheel on outer (-X) face
  const vaultWheel = new THREE.Group();
  vaultWheel.position.set(-0.12, 1.12, 0.8);
  vaultDoorPivot.add(vaultWheel);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 24), goldChromeMat);
  wheelRim.rotation.y = Math.PI / 2;
  vaultWheel.add(wheelRim);

  for (let s = 0; s < 3; s++) {
    const ang = (s / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), goldChromeMat);
    spoke.rotation.x = ang;
    vaultWheel.add(spoke);
  }

  // Steel Keypad beside the vault door (act4_vault_keypad)
  const keypadGroup = new THREE.Group();
  keypadGroup.name = 'VaultKeypad';
  keypadGroup.position.set(9.38, 1.28, 1.18);
  vaultGroup.add(keypadGroup);

  const keypadBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.28, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xb0b8c4, roughness: 0.34, metalness: 0.78 }),
  );
  keypadGroup.add(keypadBox);

  const keypadLedMat = createEmissiveGlowMaterial(0xff2438, 1.6);
  const keypadLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), keypadLedMat);
  keypadLed.position.set(-0.044, 0.09, 0);
  keypadGroup.add(keypadLed);

  enableGroupShadows(vaultGroup);

  // ---------------------------------------------------------------------------
  // 6. Colliders & Walkable World Perimeter
  // ---------------------------------------------------------------------------
  const bounds: AABB = {
    minX: -7.75,
    maxX: 10.75,
    minZ: -4.75,
    maxZ: 4.75,
  };

  const colliders: AABB[] = [
    // Perimeter booth/darkroom walls for WASM spring-arm camera occlusion (outside walkable bounds)
    { minX: -8.24, maxX: -7.88, minZ: -5.25, maxZ: 5.15 }, // West studio glass wall
    { minX: -8.24, maxX: 11.2, minZ: -5.25, maxZ: -4.87 }, // North studio & darkroom bulkhead wall
    // Mixing console + Studer rack
    { minX: -3.65, maxX: -0.7, minZ: -2.75, maxZ: -1.72 },
    // Sloane's studio desk & chair
    { minX: -6.62, maxX: -5.05, minZ: -0.82, maxZ: 1.18 },
    // Quiet window seat stool & crate
    { minX: -7.35, maxX: -6.22, minZ: -3.98, maxZ: -2.92 },
    // Rooftop stairwell frame
    { minX: -0.78, maxX: 0.78, minZ: -4.95, maxZ: -4.32 },
    // Studio-to-Darkroom dividing wall (wide open doorway Z: -1.45..1.85 unobstructed for walking)
    { minX: 0.84, maxX: 1.18, minZ: -5.25, maxZ: -1.45 },
    { minX: 0.84, maxX: 1.18, minZ: 1.85, maxZ: 5.25 },
    // Darkroom chemical sink
    { minX: 2.15, maxX: 5.45, minZ: -4.85, maxZ: -3.72 },
    // Tall master tape racks (north-east & south-east)
    { minX: 6.18, maxX: 8.95, minZ: -4.85, maxZ: -3.75 },
    { minX: 6.22, maxX: 8.98, minZ: 3.65, maxZ: 4.85 },
    // Julian's contract desk
    { minX: 3.15, maxX: 5.05, minZ: 2.52, maxZ: 3.62 },
    // Julian Cross standing guard
    { minX: 5.95, maxX: 6.65, minZ: 0.05, maxZ: 0.75 },
    // Steel Vinyl Vault wall & chamber threshold
    { minX: 9.35, maxX: 11.2, minZ: -5.25, maxZ: 5.25 },
  ];

  // ---------------------------------------------------------------------------
  // 7. All 12 Required HotspotAnchors
  // ---------------------------------------------------------------------------
  const hotspots: HotspotAnchor[] = [
    {
      id: 'act4_mixing_console',
      position: { x: -2.2, y: 1.05, z: -2.05 },
      radius: 2.6,
      cameraTarget: { x: -2.2, y: -0.45, z: -2.3 },
    },
    {
      id: 'act4_on_air_sign',
      position: { x: -2.2, y: 1.85, z: -4.15 },
      radius: 2.8,
      cameraTarget: { x: -2.2, y: 0.9, z: -4.68 },
    },
    {
      id: 'act4_sloane_notes',
      position: { x: -5.15, y: 1.05, z: -0.7 },
      radius: 2.6,
      cameraTarget: { x: -5.45, y: -0.25, z: -0.65 },
    },
    {
      id: 'act4_booth_calm',
      position: { x: -6.4, y: 0.78, z: -3.1 },
      radius: 2.6,
      cameraTarget: { x: -7.6, y: -0.15, z: -3.5 },
    },
    {
      id: 'act4_sloane_studio',
      position: { x: -5.75, y: 1.25, z: 0.2 },
      radius: 2.8,
      cameraTarget: { x: -6.22, y: 0.0, z: 0.2 },
    },
    {
      id: 'act4_exit_memory',
      position: { x: 0.0, y: 1.25, z: -4.05 },
      radius: 2.6,
      cameraTarget: { x: 0.0, y: 0.0, z: -4.62 },
    },
    {
      id: 'act4_darkroom_photos',
      position: { x: 3.8, y: 1.5, z: -3.5 },
      radius: 2.7,
      cameraTarget: { x: 3.8, y: 0.25, z: -3.85 },
    },
    {
      id: 'act4_master_racks',
      position: { x: 7.55, y: 1.3, z: -3.55 },
      radius: 2.7,
      cameraTarget: { x: 7.55, y: -0.1, z: -4.25 },
    },
    {
      id: 'act4_julian_contracts',
      position: { x: 4.1, y: 0.95, z: 2.55 },
      radius: 2.6,
      cameraTarget: { x: 4.1, y: -0.55, z: 3.05 },
    },
    {
      id: 'act4_julian_confront',
      position: { x: 6.3, y: 1.45, z: 0.4 },
      radius: 2.8,
      cameraTarget: { x: 6.3, y: 0.0, z: 0.4 },
    },
    {
      id: 'act4_vault_keypad',
      position: { x: 9.28, y: 1.28, z: 1.18 },
      radius: 2.6,
      cameraTarget: { x: 9.4, y: -0.15, z: 1.18 },
    },
    {
      id: 'act4_mom_reel',
      position: { x: 10.1, y: 1.12, z: 0.0 },
      radius: 2.7,
      cameraTarget: { x: 10.22, y: -0.35, z: 0.0 },
    },
  ];

  // ---------------------------------------------------------------------------
  // 8. State Sync, Update Loop, Moment of Calm Camera & Dispose
  // ---------------------------------------------------------------------------
  const applyVisualState = (storyState: StoryState): void => {
    const flags = storyState.flags;
    const isVaultOpen = Boolean(flags.flag_act4_vault_open);
    const hasMaster = Boolean(flags.flag_act4_has_master);
    const isReelCued = Boolean(flags.flag_act4_reel_cued);
    const isOnAirLive = Boolean(flags.flag_act4_on_air_live);
    const isDevilsBargain = Boolean(flags.flag_act4_devils_bargain);
    const isReadyForFinale = Boolean(flags.flag_act4_ready_for_finale);

    momReelGroup.visible = !hasMaster;

    if (isVaultOpen) {
      keypadLedMat.color.setHex(0x2ee67a);
      keypadLedMat.emissive.setHex(0x2ee67a);
      keypadLedMat.emissiveIntensity = 1.9;
      vaultInteriorLight.intensity = hasMaster ? 1.1 : 2.5;
      vaultGoldenCone.visible = !hasMaster;
    } else {
      keypadLedMat.color.setHex(0xff2438);
      keypadLedMat.emissive.setHex(0xff2438);
      keypadLedMat.emissiveIntensity = 1.4;
      vaultInteriorLight.intensity = 0.75;
      vaultGoldenCone.visible = false;
    }

    if (isOnAirLive) {
      cuedStatusMat.color.setHex(0xff2a4b);
      cuedStatusMat.emissive.setHex(0xff2a4b);
      cuedStatusMat.emissiveIntensity = 2.0;
    } else if (isReelCued) {
      cuedStatusMat.color.setHex(0x38e672);
      cuedStatusMat.emissive.setHex(0x38e672);
      cuedStatusMat.emissiveIntensity = 1.6;
    } else if (isDevilsBargain) {
      cuedStatusMat.color.setHex(0x222428);
      cuedStatusMat.emissive.setHex(0x000000);
      cuedStatusMat.emissiveIntensity = 0.1;
    } else {
      cuedStatusMat.color.setHex(0xe8a848);
      cuedStatusMat.emissive.setHex(0xe8a848);
      cuedStatusMat.emissiveIntensity = 0.75;
    }

    stairwellDraftLight.intensity = isReadyForFinale ? 1.85 : 0.0;
    stairwellDraftCone.visible = isReadyForFinale;
  };

  let prevVaultAngle = 0;

  const update = (dt: number, elapsed: number, storyState: StoryState): void => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const flags = storyState.flags;
    const isVaultOpen = Boolean(flags.flag_act4_vault_open);
    const hasMaster = Boolean(flags.flag_act4_has_master);
    const isReelCued = Boolean(flags.flag_act4_reel_cued);
    const isOnAirLive = Boolean(flags.flag_act4_on_air_live);
    const isDevilsBargain = Boolean(flags.flag_act4_devils_bargain);
    const beatEnergy = audioEngine.getBeatEnergy();

    // Animate heavy steel vault door swing & wheel spin
    const targetDoorAngle = isVaultOpen ? -1.72 : 0;
    vaultDoorPivot.rotation.y = THREE.MathUtils.lerp(
      vaultDoorPivot.rotation.y,
      targetDoorAngle,
      1 - Math.exp(-4.2 * safeDt),
    );
    const doorDelta = vaultDoorPivot.rotation.y - prevVaultAngle;
    prevVaultAngle = vaultDoorPivot.rotation.y;
    vaultWheel.rotation.x += doorDelta * 3.8;

    // Spin console turntables & Studer master tape reels dynamically with beatEnergy
    const platterDrive = 0.85 + beatEnergy * 0.45;
    const platterSpeed = (isOnAirLive ? 2.4 : isDevilsBargain ? 0.35 : 1.35) * platterDrive;
    if (leftPlatter) leftPlatter.rotation.y += platterSpeed * safeDt;
    if (rightPlatter) rightPlatter.rotation.y += platterSpeed * 0.72 * safeDt;

    const baseReelSpeed = isOnAirLive ? 3.2 : isReelCued ? 1.15 : isDevilsBargain ? 0.0 : 0.48;
    const reelSpeed = baseReelSpeed * (0.78 + beatEnergy * 0.85);
    if (studerReelLeft) studerReelLeft.rotation.z -= reelSpeed * safeDt;
    if (studerReelRight) studerReelRight.rotation.z -= reelSpeed * 1.15 * safeDt;

    if (isOnAirLive || isReelCued) {
      cuedStatusMat.emissiveIntensity = (isOnAirLive ? 1.65 : 1.25) + beatEnergy * 0.85;
    }

    // Drive console VU meter LEDs dynamically with audioEngine.getBeatEnergy()
    for (const entry of vuLeds) {
      const channelShimmer =
        Math.sin(elapsed * 9.2 + entry.channel * 1.85) * 0.08 +
        Math.cos(elapsed * 14.6 + entry.channel * 0.9) * 0.05;
      let energy = 0.14 + beatEnergy * 0.52 + channelShimmer;
      if (isOnAirLive) {
        energy = 0.34 + beatEnergy * 0.78 + channelShimmer;
      } else if (isReelCued) {
        energy = 0.24 + beatEnergy * 0.62 + channelShimmer;
      } else if (isDevilsBargain) {
        energy = 0.03;
      }
      const threshold = (entry.levelIndex + 0.55) / 6.0;
      const lit = energy >= threshold;
      const peakBoost = 0.85 + beatEnergy * 0.5;
      entry.material.emissiveIntensity = lit
        ? (entry.levelIndex >= 4 ? 2.1 : 1.5) * peakBoost
        : 0.1;
    }

    // Crimson ON AIR sign glow & god-ray cone driven by beatEnergy
    const onAirBase = isDevilsBargain ? 0.25 : isOnAirLive ? 1.55 : 0.95;
    const onAirDynamic = isDevilsBargain ? 0.0 : beatEnergy * (isOnAirLive ? 1.25 : 0.65);
    const onAirHum = Math.sin(elapsed * (isOnAirLive ? 5.2 : 2.1)) * (isOnAirLive ? 0.18 : 0.08);
    const onAirGlow = Math.max(0.15, onAirBase + onAirDynamic + onAirHum);
    if (onAirPointLight) {
      onAirPointLight.intensity = onAirGlow;
    }
    for (const tubeMat of onAirTubeMats) {
      tubeMat.emissiveIntensity = isDevilsBargain
        ? 0.35
        : 1.45 + beatEnergy * (isOnAirLive ? 1.45 : 0.85);
    }
    if (onAirConeMat.uniforms?.uOpacity) {
      onAirConeMat.uniforms.uOpacity.value = isDevilsBargain
        ? 0.02
        : (isOnAirLive ? 0.13 : 0.08) + beatEnergy * (isOnAirLive ? 0.11 : 0.05);
    }

    // Darkroom safelight & vault tension pulse + warm studio desk lamp filament breath
    const tensionPulse = Math.sin(elapsed * (isOnAirLive ? 3.8 : 1.7)) * 0.14;
    darkroomRedLightA.intensity = (isVaultOpen ? 2.15 : 2.35) + tensionPulse;
    darkroomRedLightB.intensity = (isVaultOpen ? 2.25 : 2.5) - tensionPulse * 0.8;
    crimsonRimSpot.intensity = (isVaultOpen ? 4.35 : 4.75) + tensionPulse * 1.4;
    sloaneLampLight.intensity = 2.15 + Math.sin(elapsed * 2.3) * 0.08;
    sloaneDeskSpot.intensity = 3.2 + Math.sin(elapsed * 2.3) * 0.1;
    doorBleedLight.intensity = 1.2 + Math.sin(elapsed * 2.4 + 0.7) * 0.12;
    industrialBulbMat.emissiveIntensity = 1.75 + Math.sin(elapsed * 2.1) * 0.2;
    trayGlowLight.intensity = 0.85 + Math.sin(elapsed * 2.2 + 0.5) * 0.09;
    trayLiquidMat.emissiveIntensity = 0.48 + Math.sin(elapsed * 2.2 + 0.5) * 0.06;

    if (isVaultOpen && !hasMaster) {
      vaultInteriorLight.intensity = 2.4 + Math.sin(elapsed * 2.6) * 0.25;
    }

    // Keypad red blink when locked
    if (!isVaultOpen) {
      keypadLedMat.emissiveIntensity = 0.7 + Math.max(0, Math.sin(elapsed * 3.8)) * 1.1;
    }

    // Gently sway hanging darkroom photo strips in the studio ventilation draft
    photoLineA.rotation.x = Math.sin(elapsed * 0.95) * 0.028 + Math.sin(elapsed * 2.15) * 0.009;
    photoLineB.rotation.x =
      Math.sin(elapsed * 0.82 + 1.4) * 0.032 + Math.cos(elapsed * 1.95 + 0.6) * 0.01;
    for (const hanger of photoHangers) {
      hanger.group.rotation.x =
        Math.sin(elapsed * 1.45 + hanger.phase) * 0.048 +
        Math.sin(elapsed * 2.7 + hanger.phase * 1.3) * 0.016;
      hanger.group.rotation.z =
        hanger.baseRotZ + Math.cos(elapsed * 1.12 + hanger.phase * 0.8) * 0.024;
    }

    // Distant coastal water & blinking red radio transmission tower light outside dawn window
    water.update(elapsed);
    const beaconPulse = Math.pow(Math.max(0, Math.sin(elapsed * 2.2)), 4);
    const liveBeaconBoost = isOnAirLive ? 0.35 + beatEnergy * 0.45 : 0.0;
    beaconLight.intensity = 0.45 + beaconPulse * (2.6 + liveBeaconBoost);
    for (const beacon of towerBeacons) {
      const beaconMat = beacon.material as THREE.MeshStandardMaterial;
      beaconMat.emissiveIntensity = 0.55 + beaconPulse * (2.5 + liveBeaconBoost);
    }
    const haloMat = towerBeaconHalo.material as THREE.MeshBasicMaterial;
    haloMat.opacity = 0.08 + beaconPulse * 0.48;
    const haloScale = 0.85 + beaconPulse * 0.55;
    towerBeaconHalo.scale.setScalar(haloScale);

    // Update NPC rigs (Sloane at desk, Julian in darkroom)
    sloaneRig.lookTarget = new THREE.Vector3(
      -2.8 + Math.sin(elapsed * 0.45) * 0.8,
      1.2,
      -1.8 + Math.cos(elapsed * 0.35) * 0.6,
    );
    updateCharacterRigAnimation(sloaneRig, safeDt, elapsed, 0, 0.4);
    alignRigFeetToY(sloaneRig, 0);

    julianRig.lookTarget = new THREE.Vector3(
      1.2,
      1.42 + Math.sin(elapsed * 0.5) * 0.08,
      0.2 + Math.sin(elapsed * 0.38) * 1.4,
    );
    updateCharacterRigAnimation(julianRig, safeDt, elapsed, 0, 2.1);
    alignRigFeetToY(julianRig, 0);
  };

  const momentOfCalmCamera = (t: number): { position: Vec3; lookAt: Vec3 } => {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const smooth = clamped * clamped * (3 - 2 * clamped);

    // Sweeping shot: starts near Peyton at window stool overlooking dawn bluffs -> pans across console & ON AIR -> ends looking toward red darkroom doorway
    const posX = THREE.MathUtils.lerp(-5.35, -0.35, smooth);
    const posY = 1.55 + Math.sin(smooth * Math.PI) * 0.48;
    const posZ = THREE.MathUtils.lerp(-2.55, 2.35, smooth);

    const lookX = THREE.MathUtils.lerp(-12.5, 3.6, smooth);
    const lookY = THREE.MathUtils.lerp(1.15, 1.55, smooth);
    const lookZ = THREE.MathUtils.lerp(-4.2, -1.35, smooth);

    return {
      position: { x: posX, y: posY, z: posZ },
      lookAt: { x: lookX, y: lookY, z: lookZ },
    };
  };

  let disposed = false;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    for (const rig of Object.values(npcRigs)) {
      rig?.dispose();
    }
    water.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    group.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        obj.dispose();
        return;
      }
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) {
            materials.add(mat);
          }
        } else if (obj.material) {
          materials.add(obj.material);
        }
      }
    });

    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
    for (const tex of localTextures) {
      tex.dispose();
    }
  };

  return {
    act: 4,
    group,
    colliders,
    bounds,
    spawnPoint: { x: -4.9, y: 0, z: 3.1 },
    spawnYaw: Math.PI * 0.88,
    skyPreset: 'red_darkroom',
    ambientId: 'radio_static',
    defaultTrack: 'needle_in_the_red',
    hotspots,
    npcRigs,
    update,
    applyVisualState,
    momentOfCalmCamera,
    dispose,
  };
}
