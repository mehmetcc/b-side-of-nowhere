import * as THREE from 'three';
import type {
  AABB,
  CharacterRig,
  HotspotAnchor,
  SceneBuilderResult,
  Vec3,
} from '../types/scene';
import type { CharacterId, StoryState } from '../types/story';
import {
  getTexture,
  createPosterTexture,
  type PainterlyTextureId,
} from '../art/textures';
import {
  createPainterlyMaterial,
  createGodRayCone,
  createEmissiveGlowMaterial,
} from '../art/shaders';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import {
  createAmpStack,
  createDrumKit,
  createElectricGuitar,
  createMicStand,
  createNeonSign,
  createVinylCrate,
  createRadioConsole,
  createTapeReelDeck,
  createDarkroomPhotoLine,
  createFairyLights,
  createBenchOrCrate,
} from '../art/props';
import { loadGltfProp } from '../art/modelLoader';
import { createClubCrowd, type ClubCrowdMemberSpec } from '../art/livingWorld';
import { audioEngine } from '../audio/AudioEngine';

function makeLocalCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  localTextures: THREE.Texture[],
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  localTextures.push(texture);
  return texture;
}

function makeInwardWall(
  width: number,
  height: number,
  mat: THREE.Material,
  pos: [number, number, number],
  rotY: number,
): THREE.Mesh {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  wall.position.set(pos[0], pos[1], pos[2]);
  wall.rotation.y = rotY;
  wall.receiveShadow = true;
  wall.castShadow = false;
  return wall;
}

export function buildAct2Scene(): SceneBuilderResult {
  const group = new THREE.Group();
  group.name = 'Act2StaticRoomScene';

  const localTextures: THREE.Texture[] = [];
  const sharedTextures = new Set<THREE.Texture>();
  const lights: THREE.Light[] = [];
  const trackLight = <T extends THREE.Light>(light: T): T => {
    lights.push(light);
    return light;
  };

  const trackSharedTex = (
    id: PainterlyTextureId,
    rx = 1,
    ry = 1,
  ): THREE.Texture => {
    const tex = getTexture(id, rx, ry);
    sharedTextures.add(tex);
    return tex;
  };

  // Shared painterly materials
  const clubBrickFloorMat = createPainterlyMaterial({
    color: 0x3a2c38,
    customTexture: trackSharedTex('stage_wood', 6, 5),
    roughness: 0.78,
    rimColor: 0x72386c,
    rimStrength: 0.2,
  });

  const greenroomFloorMat = createPainterlyMaterial({
    color: 0x45352d,
    customTexture: trackSharedTex('wood_floor', 3, 4),
    roughness: 0.84,
    rimColor: 0x9b6642,
    rimStrength: 0.18,
  });

  const clubWallMainMat = createPainterlyMaterial({
    color: 0x947a8e,
    customTexture: trackSharedTex('club_brick', 5, 2),
    roughness: 0.88,
    rimColor: 0x8a3a6a,
    rimStrength: 0.18,
  });

  const clubWallSideMat = createPainterlyMaterial({
    color: 0x947a8e,
    customTexture: trackSharedTex('club_brick', 4, 2),
    roughness: 0.88,
    rimColor: 0x8a3a6a,
    rimStrength: 0.18,
  });

  const greenroomWallMat = createPainterlyMaterial({
    color: 0x8d727e,
    customTexture: trackSharedTex('club_brick', 3, 2),
    roughness: 0.88,
    rimColor: 0xc27b48,
    rimStrength: 0.18,
  });

  const stageWoodMat = createPainterlyMaterial({
    color: 0x8e6b54,
    customTexture: trackSharedTex('stage_wood', 3, 2),
    roughness: 0.72,
    rimColor: 0xffa65c,
    rimStrength: 0.24,
  });

  const ceilingMat = createPainterlyMaterial({
    color: 0x110d17,
    roughness: 0.95,
    rimStrength: 0.05,
  });

  const darkBeamMat = createPainterlyMaterial({
    color: 0x1c1722,
    roughness: 0.85,
    metalness: 0.2,
    rimColor: 0x5c3664,
    rimStrength: 0.15,
  });

  const velvetMat = createPainterlyMaterial({
    color: 0x8c1e3a,
    customTexture: trackSharedTex('velvet_curtain', 2, 2),
    roughness: 0.86,
    rimColor: 0xdf5884,
    rimStrength: 0.28,
  });

  const mahoganyMat = createPainterlyMaterial({
    color: 0x56281c,
    customTexture: trackSharedTex('wood_floor', 2, 1),
    roughness: 0.42,
    metalness: 0.08,
    rimColor: 0x45e8ff,
    rimStrength: 0.24,
  });

  const wetBarTopMat = new THREE.MeshPhysicalMaterial({
    color: 0x56281c,
    map: trackSharedTex('wood_floor', 2, 1),
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 0.94,
    clearcoatRoughness: 0.1,
  });

  const chromeMat = createPainterlyMaterial({
    color: 0xd0d8e0,
    roughness: 0.24,
    metalness: 0.86,
    rimColor: 0x99e8ff,
    rimStrength: 0.3,
  });

  const darkMetalMat = createPainterlyMaterial({
    color: 0x22242c,
    roughness: 0.56,
    metalness: 0.65,
    rimColor: 0x627391,
    rimStrength: 0.2,
  });

  const tolexMat = createPainterlyMaterial({
    color: 0x26252b,
    customTexture: trackSharedTex('amp_tolex', 2, 2),
    roughness: 0.84,
    rimColor: 0x9c7b62,
    rimStrength: 0.2,
  });

  // ---------------------------------------------------------------------------
  // 1. ARCHITECTURE: MAIN CLUB (X: -8..8, Z: -7..7) + BACKSTAGE GREENROOM (X: -14..-8, Z: -4..5)
  // ---------------------------------------------------------------------------
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), clubBrickFloorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Scuffed club center rug / floor runner
  const clubRug = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 3.6),
    createPainterlyMaterial({
      color: 0x481a2f,
      customTexture: trackSharedTex('velvet_curtain', 2, 2),
      roughness: 0.94,
      rimStrength: 0.1,
    }),
  );
  clubRug.rotation.x = -Math.PI / 2;
  clubRug.position.set(-0.6, 0.006, 0.2);
  clubRug.receiveShadow = true;
  group.add(clubRug);

  const greenroomFloor = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), greenroomFloorMat);
  greenroomFloor.rotation.x = -Math.PI / 2;
  greenroomFloor.position.set(-11, 0, 0.5);
  greenroomFloor.receiveShadow = true;
  group.add(greenroomFloor);

  const greenroomRug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 3.8),
    createPainterlyMaterial({
      color: 0x5c2f24,
      customTexture: trackSharedTex('velvet_curtain', 2, 2),
      roughness: 0.95,
      rimStrength: 0.12,
    }),
  );
  greenroomRug.rotation.x = -Math.PI / 2;
  greenroomRug.position.set(-11.2, 0.007, 0.7);
  greenroomRug.receiveShadow = true;
  group.add(greenroomRug);

  // Ceilings (inward facing -Y so camera stays unobstructed if ever near top)
  const clubCeiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), ceilingMat);
  clubCeiling.rotation.x = Math.PI / 2;
  clubCeiling.position.set(0, 5.0, 0);
  group.add(clubCeiling);

  const greenroomCeiling = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), ceilingMat);
  greenroomCeiling.rotation.x = Math.PI / 2;
  greenroomCeiling.position.set(-11, 4.5, 0.5);
  group.add(greenroomCeiling);

  // Main Club ceiling exposed beams
  for (const bz of [-5.2, -2.0, 1.4, 4.6]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.22, 0.24), darkBeamMat);
    beam.position.set(0, 4.88, bz);
    group.add(beam);
  }

  // Main Club inward perimeter walls (height 5.0)
  group.add(makeInwardWall(16, 5.0, clubWallMainMat, [0, 2.5, -7], 0)); // North
  group.add(makeInwardWall(16, 5.0, clubWallMainMat, [0, 2.5, 7], Math.PI)); // South
  group.add(makeInwardWall(14, 5.0, clubWallSideMat, [8, 2.5, 0], -Math.PI / 2)); // East

  // Club front entrance double doors on South wall (non-interactive backdrop behind spawn)
  const frontDoorGroup = new THREE.Group();
  frontDoorGroup.position.set(0, 0, 6.92);
  group.add(frontDoorGroup);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.55, 0.14), darkBeamMat);
  doorFrame.position.y = 1.275;
  frontDoorGroup.add(doorFrame);
  for (const sx of [-0.52, 0.52]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.38, 0.08), darkMetalMat);
    leaf.position.set(sx, 1.2, -0.04);
    frontDoorGroup.add(leaf);
  }

  // Dividing Wall at X = -8 with Open Archway (Z = -1.5 to Z = 2.0)
  // Outer back segment (Z: -7..-4, only faces Main Club +X)
  group.add(makeInwardWall(3.0, 5.0, clubWallSideMat, [-8, 2.5, -5.5], Math.PI / 2));
  // Outer front segment (Z: 5..7, only faces Main Club +X)
  group.add(makeInwardWall(2.0, 5.0, clubWallSideMat, [-8, 2.5, 6.0], Math.PI / 2));

  // Shared dividing wall segments visible from BOTH sides
  const divBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.5, 2.5), clubWallSideMat);
  divBack.position.set(-8, 2.25, -2.75);
  divBack.castShadow = true;
  divBack.receiveShadow = true;
  group.add(divBack);

  const divFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.5, 3.0), clubWallSideMat);
  divFront.position.set(-8, 2.25, 3.5);
  divFront.castShadow = true;
  divFront.receiveShadow = true;
  group.add(divFront);

  // Archway header & upper club wall above greenroom roof (Y = 4.5..5.0)
  const archHeader = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.4, 3.5), darkBeamMat);
  archHeader.position.set(-8, 3.8, 0.25);
  group.add(archHeader);
  group.add(makeInwardWall(9.0, 0.5, clubWallSideMat, [-8, 4.75, 0.5], Math.PI / 2));

  // Archway timber posts & parted velvet backstage curtains
  for (const az of [-1.42, 1.92]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.15, 0.16), darkBeamMat);
    post.position.set(-8, 1.575, az);
    group.add(post);

    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 3.05, 10), velvetMat);
    curtain.position.set(-8.08, 1.525, az + (az < 0 ? 0.22 : -0.22));
    curtain.castShadow = true;
    group.add(curtain);
  }

  // Greenroom inward perimeter walls (height 4.5)
  group.add(makeInwardWall(6, 4.5, greenroomWallMat, [-11, 2.25, -4], 0)); // Greenroom North
  group.add(makeInwardWall(6, 4.5, greenroomWallMat, [-11, 2.25, 5], Math.PI)); // Greenroom South
  group.add(makeInwardWall(9, 4.5, greenroomWallMat, [-14, 2.25, 0.5], Math.PI / 2)); // Greenroom West

  // Backstage graffiti & band flyer decals on Greenroom brick walls
  const graffitiTex = makeLocalCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.strokeStyle = '#ff4b91';
      ctx.lineWidth = 7;
      ctx.font = 'italic bold 54px sans-serif';
      ctx.translate(42, 118);
      ctx.rotate(-0.06);
      ctx.strokeText('NO ENCORE', 0, 0);
      ctx.fillStyle = '#38f2ff';
      ctx.font = 'bold 30px monospace';
      ctx.fillText('91.7 LIVES', 46, 56);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(365, -24, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
    localTextures,
  );
  if (graffitiTex) {
    const grafMat = new THREE.MeshBasicMaterial({
      map: graffitiTex,
      transparent: true,
      depthWrite: false,
    });
    const grafWall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), grafMat);
    grafWall.position.set(-13.97, 2.05, -0.5);
    grafWall.rotation.y = Math.PI / 2;
    group.add(grafWall);
  }

  // Gig Posters around Main Club & Greenroom
  const posterSpecs: Array<{
    title: string;
    sub: string;
    bg: string;
    accent: string;
    pos: [number, number, number];
    rotY: number;
  }> = [
    {
      title: 'GLASS MARIGOLD',
      sub: 'FRI 10PM // NO COVER',
      bg: '#1c1828',
      accent: '#ff4e91',
      pos: [-5.8, 2.15, -6.96],
      rotY: 0,
    },
    {
      title: 'VELVET FEEDBACK',
      sub: 'ALL AGES // PINEHAVEN',
      bg: '#162834',
      accent: '#3cf0ff',
      pos: [3.6, 2.15, -6.96],
      rotY: 0,
    },
    {
      title: 'STATIC CHOIR',
      sub: 'TOUR ' + '94',
      bg: '#2b161c',
      accent: '#f5b041',
      pos: [-12.5, 2.0, -3.96],
      rotY: 0,
    },
    {
      title: 'KPINE 91.7',
      sub: 'DEAD AIR SESSIONS',
      bg: '#121b26',
      accent: '#ff6644',
      pos: [-9.2, 1.95, 4.96],
      rotY: Math.PI,
    },
  ];
  for (const spec of posterSpecs) {
    const pTex = createPosterTexture(spec.title, spec.sub, spec.bg, spec.accent);
    localTextures.push(pTex);
    const pMat = createPainterlyMaterial({
      color: 0xffffff,
      customTexture: pTex,
      roughness: 0.72,
      rimStrength: 0.14,
    });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.1), pMat);
    poster.position.set(...spec.pos);
    poster.rotation.y = spec.rotY;
    group.add(poster);
  }

  // ---------------------------------------------------------------------------
  // 2. ELEVATED WOODEN STAGE & RIGGING (X: -4.2..2.8, Z: -6.8..-3.4, Y = 0.45)
  // ---------------------------------------------------------------------------
  const stageTop = 0.45;
  const stageGroup = new THREE.Group();
  stageGroup.name = 'ClubStage';
  group.add(stageGroup);

  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(7.0, stageTop, 3.4), stageWoodMat);
  stageDeck.position.set(-0.7, stageTop * 0.5, -5.1);
  stageDeck.castShadow = true;
  stageDeck.receiveShadow = true;
  stageGroup.add(stageDeck);

  // Stage front step & dark fascia trim
  const stageFascia = new THREE.Mesh(new THREE.BoxGeometry(7.04, 0.12, 0.08), darkMetalMat);
  stageFascia.position.set(-0.7, 0.41, -3.38);
  stageGroup.add(stageFascia);

  const stageStep = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.42), stageWoodMat);
  stageStep.position.set(-0.6, 0.11, -3.19);
  stageStep.receiveShadow = true;
  stageGroup.add(stageStep);

  // Stage-left Hero Amp Stack (subject of flag_act2_amp_blown)
  const stageAmpHero = createAmpStack();
  stageAmpHero.position.set(-2.4, stageTop, -4.85);
  stageAmpHero.rotation.y = 0.25;
  stageGroup.add(stageAmpHero);
  const heroAmpBasePos = stageAmpHero.position.clone();

  // Stage-right Twin Amp Stack
  const stageAmpRight = createAmpStack();
  stageAmpRight.position.set(1.7, stageTop, -5.05);
  stageAmpRight.rotation.y = -0.28;
  stageGroup.add(stageAmpRight);
  const rightAmpBasePos = stageAmpRight.position.clone();

  // Drum kit upstage center
  const drumKit = createDrumKit();
  drumKit.position.set(-0.35, stageTop, -5.55);
  stageGroup.add(drumKit);

  // Vocal Mic Stand downstage center
  const micStand = createMicStand();
  micStand.position.set(-0.6, stageTop, -3.9);
  stageGroup.add(micStand);

  // Floor wedge monitors along stage lip (flat-bottomed extruded trapezoid flush on stageTop)
  const wedgeProfile = new THREE.Shape();
  wedgeProfile.moveTo(-0.18, 0);
  wedgeProfile.lineTo(0.18, 0);
  wedgeProfile.lineTo(0.18, 0.09);
  wedgeProfile.lineTo(-0.08, 0.25);
  wedgeProfile.lineTo(-0.18, 0.22);
  wedgeProfile.closePath();
  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeProfile, {
    depth: 0.54,
    bevelEnabled: false,
  });
  wedgeGeo.translate(0, 0, -0.27);
  wedgeGeo.rotateY(Math.PI / 2);

  for (const wx of [-1.55, 0.35]) {
    const wedge = new THREE.Mesh(wedgeGeo, tolexMat);
    wedge.position.set(wx, stageTop, -3.72);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    stageGroup.add(wedge);
  }

  // Indie Electric Guitars resting cleanly on tubular A-frame stands at stageTop
  const addGuitarAFrameStand = (gx: number, gz: number, rotY: number): void => {
    const stand = new THREE.Group();
    stand.position.set(gx, stageTop, gz);
    stand.rotation.y = rotY;
    for (const sx of [-0.14, 0.14]) {
      const frontFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.38, 8), darkMetalMat);
      frontFoot.rotation.x = Math.PI / 2;
      frontFoot.position.set(sx, 0.011, 0.04);
      stand.add(frontFoot);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), darkMetalMat);
      leg.position.set(sx, 0.21, -0.08);
      leg.rotation.x = 0.32;
      stand.add(leg);

      const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), darkMetalMat);
      cradle.rotation.x = Math.PI / 2;
      cradle.position.set(sx, 0.045, 0.12);
      stand.add(cradle);
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 8), darkMetalMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 0.38, -0.14);
    stand.add(crossBar);
    stageGroup.add(stand);
  };

  addGuitarAFrameStand(-1.55, -4.35, -0.32);
  const guitarRed = createElectricGuitar(0xc94a38);
  guitarRed.position.set(-1.55, stageTop + 0.03, -4.35);
  guitarRed.rotation.set(-0.18, -0.32, 0);
  stageGroup.add(guitarRed);

  addGuitarAFrameStand(1.05, -4.6, 0.36);
  const guitarTeal = createElectricGuitar(0x3a7d8c);
  guitarTeal.position.set(1.05, stageTop + 0.03, -4.6);
  guitarTeal.rotation.set(-0.18, 0.36, 0);
  stageGroup.add(guitarTeal);

  // Blown Amp Spark & Smoke VFX Group attached to stageAmpHero
  const blownAmpFx = new THREE.Group();
  blownAmpFx.name = 'BlownAmpVFX';
  blownAmpFx.position.set(-2.4, 1.35, -4.65);
  blownAmpFx.visible = false;
  stageGroup.add(blownAmpFx);

  const ampSparkLight = new THREE.PointLight(0xff6b1a, 2.8, 4.8, 1.6);
  ampSparkLight.position.set(0, 0.15, 0.2);
  blownAmpFx.add(ampSparkLight);

  const sparkCoreMat = createEmissiveGlowMaterial(0xff9436, 2.6);
  const sparkMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.032, 0),
      sparkCoreMat,
    );
    spark.position.set((i - 2.5) * 0.1, 0.05 + (i % 2) * 0.08, 0.08);
    blownAmpFx.add(spark);
    sparkMeshes.push(spark);
  }

  const smokePuffs: THREE.Mesh[] = [];
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x3b261e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + i * 0.025, 10, 8), smokeMat);
    puff.position.set((i - 2) * 0.07, 0.2 + i * 0.18, 0.05);
    blownAmpFx.add(puff);
    smokePuffs.push(puff);
  }

  // Overhead Lighting Truss & Volumetric Spotlights (amber + magenta -> victory glow)
  const trussBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 7.2, 10), darkMetalMat);
  trussBar.rotation.z = Math.PI / 2;
  trussBar.position.set(-0.7, 4.15, -3.25);
  group.add(trussBar);

  interface StageSpotRecord {
    light: THREE.SpotLight;
    cone: THREE.Mesh;
    baseColor: number;
    victoryColor: number;
    baseOpacity: number;
    phase: number;
  }
  const stageSpots: StageSpotRecord[] = [];
  const spotConfigs: Array<{
    x: number;
    targetX: number;
    targetZ: number;
    baseColor: number;
    victoryColor: number;
    phase: number;
  }> = [
    { x: -2.6, targetX: -2.2, targetZ: -4.8, baseColor: 0xff9436, victoryColor: 0xffcf64, phase: 0.0 },
    { x: -0.9, targetX: -0.6, targetZ: -4.2, baseColor: 0xff3898, victoryColor: 0xff60c4, phase: 1.3 },
    { x: 0.6, targetX: -0.2, targetZ: -5.2, baseColor: 0xffa644, victoryColor: 0xffe07d, phase: 2.5 },
    { x: 2.0, targetX: 1.5, targetZ: -4.9, baseColor: 0xe6369c, victoryColor: 0xff6ac8, phase: 3.8 },
  ];

  const stageSpotTargets: THREE.Object3D[] = [];
  for (const cfg of spotConfigs) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.24, 12), darkMetalMat);
    can.position.set(cfg.x, 4.02, -3.25);
    can.rotation.x = -0.52;
    group.add(can);

    const targetObj = new THREE.Object3D();
    targetObj.position.set(cfg.targetX, stageTop, cfg.targetZ);
    group.add(targetObj);
    stageSpotTargets.push(targetObj);

    const spot = trackLight(new THREE.SpotLight(cfg.baseColor, 24, 13, 0.44, 0.62, 1.35));
    spot.position.set(cfg.x, 3.96, -3.32);
    spot.target = targetObj;
    spot.castShadow = true;
    spot.shadow.mapSize.set(512, 512);
    group.add(spot);

    const cone = createGodRayCone({
      color: cfg.baseColor,
      opacity: 0.21,
      radiusTop: 0.14,
      radiusBottom: 1.55,
      height: 4.1,
    });
    const midX = (cfg.x + cfg.targetX) * 0.5;
    const midY = (3.96 + 0.55) * 0.5;
    const midZ = (-3.32 + cfg.targetZ) * 0.5;
    cone.position.set(midX, midY, midZ);
    cone.lookAt(cfg.targetX, 0.55, cfg.targetZ);
    cone.rotateX(-Math.PI / 2);
    group.add(cone);

    stageSpots.push({
      light: spot,
      cone,
      baseColor: cfg.baseColor,
      victoryColor: cfg.victoryColor,
      baseOpacity: 0.21,
      phase: cfg.phase,
    });
  }

  // Warm amber upstage back-rim lights behind drum kit & amps for deep stage contrast
  const upstageRimLight = trackLight(new THREE.PointLight(0xff8e32, 2.65, 8.8, 1.45));
  upstageRimLight.position.set(-0.45, 2.35, -6.25);
  group.add(upstageRimLight);

  const upstageAmpRimLeft = trackLight(new THREE.PointLight(0xff9438, 1.85, 5.8, 1.55));
  upstageAmpRimLeft.position.set(-2.55, 1.75, -6.15);
  group.add(upstageAmpRimLeft);

  const upstageAmpRimRight = trackLight(new THREE.PointLight(0xff9438, 1.85, 5.8, 1.55));
  upstageAmpRimRight.position.set(1.85, 1.75, -6.25);
  group.add(upstageAmpRimRight);

  // ---------------------------------------------------------------------------
  // 3. NEON BAR & COLE + "THE STATIC ROOM" SIGN (East Wall North, X: 5..7.9, Z: -5.5..-1.1)
  // ---------------------------------------------------------------------------
  const barGroup = new THREE.Group();
  barGroup.name = 'NeonBarCounter';
  group.add(barGroup);

  const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.04, 4.2), mahoganyMat);
  barBase.position.set(5.55, 0.52, -3.3);
  barBase.castShadow = true;
  barBase.receiveShadow = true;
  barGroup.add(barBase);

  const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 4.35), wetBarTopMat);
  barTop.position.set(5.52, 1.08, -3.3);
  barTop.castShadow = true;
  barTop.receiveShadow = true;
  barGroup.add(barTop);

  // Brass foot rail along patron side
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.1, 10), chromeMat);
  footRail.rotation.x = Math.PI / 2;
  footRail.position.set(5.05, 0.18, -3.3);
  barGroup.add(footRail);

  // Four Poly Haven barstools lined along the neon bar counter
  const stoolConfigs: Array<{ z: number; rotY: number }> = [
    { z: -4.75, rotY: Math.PI / 2 - 0.08 },
    { z: -3.78, rotY: Math.PI / 2 + 0.12 },
    { z: -2.82, rotY: Math.PI / 2 - 0.14 },
    { z: -1.85, rotY: Math.PI / 2 + 0.06 },
  ];
  for (const cfg of stoolConfigs) {
    const stool = loadGltfProp('bar_chair_round_01', {
      targetHeight: 0.78,
      position: [4.74, 0, cfg.z],
      rotationY: cfg.rotY,
      castShadow: true,
      receiveShadow: true,
    });
    barGroup.add(stool);
  }

  // Cyan neon under-counter accent strip pulsing with the bar sign
  const barUnderStripMat = createEmissiveGlowMaterial(0x38f2ff, 1.55);
  const barUnderStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.035, 4.18),
    barUnderStripMat,
  );
  barUnderStrip.position.set(5.12, 1.02, -3.3);
  barGroup.add(barUnderStrip);

  // Hanging industrial lamp suspended over the neon bar counter
  const barLamp = loadGltfProp('hanging_industrial_lamp', {
    targetHeight: 0.52,
    position: [5.52, 3.05, -3.3],
    rotationY: 0,
    castShadow: true,
    receiveShadow: true,
  });
  barGroup.add(barLamp);
  const barLampCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.48, 6),
    darkMetalMat,
  );
  barLampCord.position.set(5.52, 4.28, -3.3);
  barGroup.add(barLampCord);
  const barLampLight = trackLight(new THREE.PointLight(0x5aeaff, 1.75, 5.5, 1.55));
  barLampLight.position.set(5.52, 2.95, -3.3);
  barGroup.add(barLampLight);

  // Smooth neon reflection highlight sweeping across the wet bar counter & framing Cole/bar patrons
  const barNeonSheenTarget = new THREE.Object3D();
  barNeonSheenTarget.position.set(5.22, 1.12, -2.55);
  group.add(barNeonSheenTarget);

  const barNeonSheenSpot = trackLight(
    new THREE.SpotLight(0x46efff, 6.2, 7.8, Math.PI * 0.28, 0.84, 1.35),
  );
  barNeonSheenSpot.position.set(7.4, 2.55, -4.65);
  barNeonSheenSpot.target = barNeonSheenTarget;
  group.add(barNeonSheenSpot);

  const barRimLight = trackLight(new THREE.PointLight(0x48ebff, 1.35, 5.2, 1.5));
  barRimLight.position.set(5.1, 1.48, -3.3);
  barGroup.add(barRimLight);

  // Warm amber back-bar shelf glow framing Cole against the neon cyan sign
  const backBarAmberLight = trackLight(new THREE.PointLight(0xff9d48, 1.75, 4.6, 1.55));
  backBarAmberLight.position.set(7.35, 1.75, -3.3);
  barGroup.add(backBarAmberLight);

  // Cracked Tip Pickle Jar & Green "SAVE THE STATIC" flyer on counter
  const jarGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9f2ee,
    transparent: true,
    opacity: 0.45,
    roughness: 0.15,
  });
  const tipJar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.19, 14), jarGlassMat);
  tipJar.position.set(5.26, 1.215, -2.05);
  barGroup.add(tipJar);

  const cashInside = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10),
    createPainterlyMaterial({ color: 0x628b65, roughness: 0.9 }),
  );
  cashInside.position.set(5.26, 1.17, -2.05);
  barGroup.add(cashInside);

  const saveFlyer = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.28),
    createPainterlyMaterial({ color: 0x6ec488, roughness: 0.85 }),
  );
  saveFlyer.rotation.x = -Math.PI / 2;
  saveFlyer.rotation.z = 0.24;
  saveFlyer.position.set(5.48, 1.124, -1.72);
  barGroup.add(saveFlyer);

  // Vintage Cash Register & Beer Taps
  const register = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.3), darkMetalMat);
  register.position.set(5.52, 1.24, -2.55);
  barGroup.add(register);

  const tapTower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.36), chromeMat);
  tapTower.position.set(5.55, 1.29, -3.75);
  barGroup.add(tapTower);

  // Back bar liquor shelf against East wall
  const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.0, 4.0), mahoganyMat);
  backBar.position.set(7.72, 0.5, -3.3);
  barGroup.add(backBar);

  const bottlePalette = [0x3b8a5a, 0xc97b2c, 0x7a2b3d, 0x3b6894, 0xd4b252];
  for (let i = 0; i < 10; i++) {
    const bMat = createPainterlyMaterial({
      color: bottlePalette[i % bottlePalette.length],
      roughness: 0.2,
      metalness: 0.1,
    });
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 10), bMat);
    bottle.position.set(7.68, 1.12, -4.9 + i * 0.35);
    barGroup.add(bottle);
  }

  // Neon "THE STATIC ROOM" Sign behind bar on East wall
  const staticRoomNeon = createNeonSign('THE STATIC ROOM', '#38f2ff');
  staticRoomNeon.position.set(7.92, 2.55, -3.3);
  staticRoomNeon.rotation.y = -Math.PI / 2;
  group.add(staticRoomNeon);

  const neonTubeMats: THREE.MeshStandardMaterial[] = [];
  const neonLights: THREE.PointLight[] = [barLampLight];
  staticRoomNeon.traverse((obj) => {
    if (obj instanceof THREE.PointLight) {
      neonLights.push(obj);
    } else if (
      obj instanceof THREE.Mesh &&
      obj.material instanceof THREE.MeshStandardMaterial &&
      obj.material.emissiveIntensity > 0
    ) {
      neonTubeMats.push(obj.material);
    }
  });

  // ---------------------------------------------------------------------------
  // 4. FOH SOUNDBOARD & KPINE 91.7 BOOTH
  // ---------------------------------------------------------------------------
  // 4A. Club Soundboard FOH Island (X = 2.8, Z = 2.6)
  const soundboardGroup = new THREE.Group();
  soundboardGroup.name = 'ClubSoundboard';
  soundboardGroup.position.set(2.8, 0, 2.6);
  group.add(soundboardGroup);

  const fohDesk = createBenchOrCrate(1.7, 0.85, 0.86);
  soundboardGroup.add(fohDesk);

  const mixerRiser = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.055, 0.54), darkMetalMat);
  mixerRiser.position.set(-0.22, 0.888, 0);
  soundboardGroup.add(mixerRiser);

  const mackieMixer = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.56), darkMetalMat);
  mackieMixer.position.set(-0.22, 0.92, 0);
  mackieMixer.rotation.x = 0.14;
  soundboardGroup.add(mackieMixer);

  // Mixer fader caps & LED bars
  for (let i = 0; i < 8; i++) {
    const fader = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.035), chromeMat);
    fader.position.set(-0.56 + i * 0.09, 0.99, 0.05 + ((i * 3) % 4) * 0.03);
    soundboardGroup.add(fader);
  }

  // Torn yellow setlist sheet taped beside master fader
  const setlistMat = createPainterlyMaterial({
    color: 0xf4df84,
    customTexture: trackSharedTex('notebook_paper', 1, 1),
    roughness: 0.9,
  });
  const tornSetlist = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), setlistMat);
  tornSetlist.rotation.x = -Math.PI / 2 + 0.14;
  tornSetlist.rotation.z = -0.18;
  tornSetlist.position.set(0.32, 0.9, 0.12);
  soundboardGroup.add(tornSetlist);

  // Tape reel deck spinning beside the Mackie board
  const fohReelDeck = createTapeReelDeck();
  fohReelDeck.position.set(0.54, 0.86, -0.1);
  fohReelDeck.rotation.y = -0.35;
  fohReelDeck.scale.setScalar(0.85);
  soundboardGroup.add(fohReelDeck);
  const fohReelLeft = fohReelDeck.getObjectByName('reelLeft') ?? null;
  const fohReelRight = fohReelDeck.getObjectByName('reelRight') ?? null;

  const fohLight = new THREE.PointLight(0xffbe6b, 1.4, 3.6, 1.8);
  fohLight.position.set(0, 1.55, 0.1);
  soundboardGroup.add(fohLight);

  // 4B. KPINE 91.7 Remote Booth (X = 6.2, Z = 2.4)
  const kpineGroup = new THREE.Group();
  kpineGroup.name = 'KPINEBooth';
  kpineGroup.position.set(6.2, 0, 2.4);
  group.add(kpineGroup);

  const radioConsole = createRadioConsole();
  radioConsole.rotation.y = -Math.PI / 2;
  radioConsole.position.set(0, 0, 0);
  kpineGroup.add(radioConsole);
  const kpinePlatterL = radioConsole.getObjectByName('leftPlatter') ?? null;
  const kpinePlatterR = radioConsole.getObjectByName('rightPlatter') ?? null;

  // Stack of LSAT prep manuals & silver reel case on desk (flush on deskDeck top y = 0.80)
  const lsatColors = [0x2c4a6e, 0x8c2e2e, 0xd8d0bd];
  for (let i = 0; i < 3; i++) {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.048, 0.22),
      createPainterlyMaterial({ color: lsatColors[i], roughness: 0.78 }),
    );
    book.position.set(-0.22, 0.824 + i * 0.048, 0.78);
    book.rotation.y = (i - 1) * 0.12;
    kpineGroup.add(book);
  }

  // Red ON AIR / REMOTE LED sign & light + cool cyan console bounce for Sloane
  const onAirMat = createEmissiveGlowMaterial(0xff2c38, 2.0);
  const onAirLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.44), onAirMat);
  onAirLed.position.set(-0.34, 1.24, -0.78);
  kpineGroup.add(onAirLed);

  const onAirLight = new THREE.PointLight(0xff3b58, 1.85, 4.2, 1.6);
  onAirLight.position.set(-0.25, 1.6, 0);
  kpineGroup.add(onAirLight);

  const kpineDeskBounce = trackLight(new THREE.PointLight(0x64dcff, 1.35, 3.8, 1.65));
  kpineDeskBounce.position.set(-0.35, 1.45, 0);
  kpineGroup.add(kpineDeskBounce);

  // Studio chair behind KPINE console for Sloane (grounded disc base at y = 0)
  const sloaneChair = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16), darkMetalMat);
  sloaneChair.position.set(0.68, 0.46, 0);
  kpineGroup.add(sloaneChair);
  const sloaneChairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.44, 10), chromeMat);
  sloaneChairStem.position.set(0.68, 0.22, 0);
  kpineGroup.add(sloaneChairStem);
  const sloaneChairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.024, 16), darkMetalMat);
  sloaneChairBase.position.set(0.68, 0.012, 0);
  kpineGroup.add(sloaneChairBase);

  // ---------------------------------------------------------------------------
  // 5. INDIE MERCH TABLE (X = 5.4, Z = 5.6)
  // ---------------------------------------------------------------------------
  const merchGroup = new THREE.Group();
  merchGroup.name = 'IndieMerchTable';
  merchGroup.position.set(5.4, 0, 5.6);
  group.add(merchGroup);

  const merchTableTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.8), velvetMat);
  merchTableTop.position.y = 0.78;
  merchTableTop.castShadow = true;
  merchTableTop.receiveShadow = true;
  merchGroup.add(merchTableTop);

  // Draped velvet tablecloth skirt
  const merchSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 0.76), velvetMat);
  merchSkirt.position.y = 0.56;
  merchGroup.add(merchSkirt);

  for (const [lx, lz] of [
    [-0.78, -0.32],
    [0.78, -0.32],
    [-0.78, 0.32],
    [0.78, 0.32],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 8), chromeMat);
    leg.position.set(lx, 0.375, lz);
    merchGroup.add(leg);
  }

  const merchCrate = createVinylCrate();
  merchCrate.position.set(-0.44, 0.81, 0);
  merchCrate.rotation.y = 0.18;
  merchGroup.add(merchCrate);

  // Cassette stack & enamel pin display tray
  for (let c = 0; c < 4; c++) {
    const cass = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.022, 0.07),
      createPainterlyMaterial({ color: c % 2 === 0 ? 0xe09f42 : 0x45a3b8, roughness: 0.5 }),
    );
    cass.position.set(0.22 + c * 0.13, 0.822, 0.1);
    cass.rotation.y = (c - 1.5) * 0.2;
    merchGroup.add(cass);
  }

  const merchLight = new THREE.PointLight(0xffc97a, 1.5, 3.8, 1.7);
  merchLight.position.set(0, 1.55, -0.15);
  merchGroup.add(merchLight);

  // Hanging industrial lamp suspended over the merch table
  const merchLamp = loadGltfProp('hanging_industrial_lamp', {
    targetHeight: 0.52,
    position: [0, 2.55, 0],
    rotationY: 0.35,
    castShadow: true,
    receiveShadow: true,
  });
  merchGroup.add(merchLamp);
  const merchLampCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.98, 6),
    darkMetalMat,
  );
  merchLampCord.position.set(0, 4.02, 0);
  merchGroup.add(merchLampCord);

  // ---------------------------------------------------------------------------
  // 6. VIP VELVET CORNER & JULIAN CROSS (South-West, X: -7.5..-4.8, Z: 4.8..6.7)
  // ---------------------------------------------------------------------------
  const vipGroup = new THREE.Group();
  vipGroup.name = 'VIPVelvetCorner';
  group.add(vipGroup);

  // Raised corner platform & velvet booth sofa + plush seat cushions (top y = 0.48)
  const vipSofaSeat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.44, 0.78), velvetMat);
  vipSofaSeat.position.set(-6.15, 0.22, 6.08);
  vipSofaSeat.castShadow = true;
  vipSofaSeat.receiveShadow = true;
  vipGroup.add(vipSofaSeat);

  for (const cx of [-6.64, -5.66]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.72), velvetMat);
    cushion.position.set(cx, 0.45, 6.06);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    vipGroup.add(cushion);
  }

  const vipSofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.92, 0.22), velvetMat);
  vipSofaBack.position.set(-6.15, 0.46, 6.45);
  vipSofaBack.castShadow = true;
  vipGroup.add(vipSofaBack);

  const vipSideArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 1.15), velvetMat);
  vipSideArm.position.set(-7.15, 0.36, 5.9);
  vipGroup.add(vipSideArm);

  // Small brass & marble VIP cocktail table
  const vipTableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.26, 0.64, 14), darkMetalMat);
  vipTableBase.position.set(-5.85, 0.32, 5.22);
  vipGroup.add(vipTableBase);

  const vipTableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.045, 20),
    createPainterlyMaterial({ color: 0x22262e, roughness: 0.25, metalness: 0.25 }),
  );
  vipTableTop.position.set(-5.85, 0.65, 5.22);
  vipTableTop.castShadow = true;
  vipGroup.add(vipTableTop);

  // Leather portfolio & sparkling water glass on VIP table
  const portfolio = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.032, 0.24),
    createPainterlyMaterial({ color: 0x2b1d19, roughness: 0.65 }),
  );
  portfolio.position.set(-5.74, 0.69, 5.26);
  portfolio.rotation.y = 0.22;
  vipGroup.add(portfolio);

  const waterGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.13, 12), jarGlassMat);
  waterGlass.position.set(-6.05, 0.735, 5.14);
  vipGroup.add(waterGlass);

  // Velvet VIP warm amber sconce + subtle magenta cross-rim so Julian pops
  const vipLight = new THREE.PointLight(0xffae52, 2.15, 4.8, 1.55);
  vipLight.position.set(-6.15, 2.25, 5.5);
  vipGroup.add(vipLight);

  const vipMagentaRim = new THREE.PointLight(0xd93c98, 1.05, 4.2, 1.6);
  vipMagentaRim.position.set(-4.9, 2.1, 4.6);
  vipGroup.add(vipMagentaRim);

  // ---------------------------------------------------------------------------
  // 7. MARA MEMORIAL POLAROID WALL (West wall north of archway: X = -7.82, Z = -2.85)
  // ---------------------------------------------------------------------------
  const maraWallGroup = new THREE.Group();
  maraWallGroup.name = 'MaraMemorialWall';
  maraWallGroup.position.set(-7.82, 1.55, -2.85);
  maraWallGroup.rotation.y = Math.PI / 2;
  group.add(maraWallGroup);

  const corkBoardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 0.05), mahoganyMat);
  maraWallGroup.add(corkBoardFrame);

  const corkSurface = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 1.12, 0.03),
    createPainterlyMaterial({
      color: 0xa67c52,
      customTexture: trackSharedTex('wood_porch', 2, 1),
      roughness: 0.92,
    }),
  );
  corkSurface.position.z = 0.02;
  maraWallGroup.add(corkSurface);

  // Grid of miniature Polaroid cards pinned with brass tacks
  const polaroidColors = [0x3b7a8c, 0xc96444, 0x2a3b4c, 0x8c5678, 0xd8a84a, 0x526b5c];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const px = -0.75 + col * 0.3 + ((row % 2) - 0.5) * 0.04;
      const py = 0.34 - row * 0.34;
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, 0.01),
        createPainterlyMaterial({ color: 0xeee6d8, roughness: 0.8 }),
      );
      card.position.set(px, py, 0.042);
      card.rotation.z = ((row * 6 + col) % 3 - 1) * 0.07;
      maraWallGroup.add(card);

      const photo = new THREE.Mesh(
        new THREE.PlaneGeometry(0.145, 0.14),
        createPainterlyMaterial({
          color: polaroidColors[(row * 6 + col) % polaroidColors.length],
          roughness: 0.55,
        }),
      );
      photo.position.set(0, 0.015, 0.007);
      card.add(photo);
    }
  }

  // Hanging Darkroom Photo Line strung right across the top of Mara's tribute board
  const photoLine = createDarkroomPhotoLine();
  photoLine.scale.set(0.8, 0.8, 0.8);
  photoLine.position.set(0, 0.72, 0.09);
  maraWallGroup.add(photoLine);

  const maraLight = new THREE.PointLight(0xffb482, 1.5, 3.6, 1.7);
  maraLight.position.set(0, 0.45, 0.55);
  maraWallGroup.add(maraLight);

  // ---------------------------------------------------------------------------
  // 8. BACKSTAGE GREENROOM PROPS (X: -14..-8, Z: -4..5)
  // ---------------------------------------------------------------------------
  // 8A. Stacked Amp Crates (Moment of Calm: act2_amp_calm at X = -13.1, Z = -2.4)
  const ampCalmGroup = new THREE.Group();
  ampCalmGroup.name = 'BackstageAmpCalm';
  ampCalmGroup.position.set(-13.1, 0, -2.4);
  ampCalmGroup.rotation.y = 0.52;
  group.add(ampCalmGroup);

  const greenroomCrateBase = createBenchOrCrate(1.3, 0.72, 0.52);
  ampCalmGroup.add(greenroomCrateBase);

  const greenroomAmp = createAmpStack();
  greenroomAmp.position.set(-0.18, 0.52, -0.04);
  greenroomAmp.scale.setScalar(0.88);
  ampCalmGroup.add(greenroomAmp);

  // Half-empty cherry soda bottle sitting on top of the crate beside the amp
  const sodaBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, 0.2, 10),
    createPainterlyMaterial({ color: 0xa62134, roughness: 0.2 }),
  );
  sodaBottle.position.set(0.38, 0.62, 0.14);
  ampCalmGroup.add(sodaBottle);

  // 8B. Tampered Fuse Box (North Greenroom wall: X = -10.6, Z = -3.88)
  const fuseBoxGroup = new THREE.Group();
  fuseBoxGroup.name = 'BackstageFuseBox';
  fuseBoxGroup.position.set(-10.6, 1.45, -3.88);
  group.add(fuseBoxGroup);

  const fuseCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.74, 0.18), darkMetalMat);
  fuseCabinet.castShadow = true;
  fuseBoxGroup.add(fuseCabinet);

  const fuseDoor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.03), darkMetalMat);
  fuseDoor.position.set(-0.24, 0, 0.1);
  fuseDoor.rotation.y = -0.38;
  fuseDoor.translateX(0.24);
  fuseBoxGroup.add(fuseDoor);

  // Cloth-insulated breaker rows inside
  for (let row = 0; row < 4; row++) {
    const breaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.07, 0.05),
      createPainterlyMaterial({ color: 0x353944, roughness: 0.7 }),
    );
    breaker.position.set(0, 0.18 - row * 0.12, 0.075);
    fuseBoxGroup.add(breaker);
  }

  // Sabotaged copper jumper wire (hidden once disarmed)
  const jumperWireMat = createEmissiveGlowMaterial(0xd97d36, 0.9);
  const jumperWire = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 16, Math.PI), jumperWireMat);
  jumperWire.position.set(0.06, 0.02, 0.11);
  fuseBoxGroup.add(jumperWire);

  // Fuse Box Indicator LED + Spill Light
  const fuseLedMat = createEmissiveGlowMaterial(0xff3824, 2.4);
  const fuseLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), fuseLedMat);
  fuseLedMesh.position.set(0.18, 0.28, 0.11);
  fuseBoxGroup.add(fuseLedMesh);

  const fuseLight = new THREE.PointLight(0xff4a24, 1.6, 3.2, 1.8);
  fuseLight.position.set(0.1, 0.25, 0.35);
  fuseBoxGroup.add(fuseLight);

  // 8C. Flight Cases behind Jude (X = -9.2, Z = -2.45)
  const flightCaseStack = createBenchOrCrate(1.1, 0.65, 0.85);
  flightCaseStack.position.set(-9.2, 0, -2.45);
  flightCaseStack.rotation.y = 0.12;
  group.add(flightCaseStack);

  // 8D. Stickered Greenroom Mirror & Vanity (South Greenroom wall: X = -11.2, Z = 4.65)
  const vanityGroup = new THREE.Group();
  vanityGroup.name = 'GreenroomMirrorVanity';
  vanityGroup.position.set(-11.2, 0, 4.65);
  vanityGroup.rotation.y = Math.PI;
  group.add(vanityGroup);

  const vanityDesk = createBenchOrCrate(1.9, 0.56, 0.82);
  vanityGroup.add(vanityDesk);

  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.08, 0.07), mahoganyMat);
  mirrorFrame.position.set(0, 1.48, -0.22);
  vanityGroup.add(mirrorFrame);

  const mirrorTex = makeLocalCanvasTexture(
    256,
    192,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#5d6b7c');
      grad.addColorStop(0.5, '#9db2c4');
      grad.addColorStop(1, '#44505e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Tour stickers around edges
      const stickers = [
        { x: 18, y: 18, w: 68, h: 28, rot: -0.14, bg: '#e84a7f', txt: 'STATIC' },
        { x: 170, y: 20, w: 66, h: 26, rot: 0.12, bg: '#32d9e8', txt: '91.7' },
        { x: 16, y: 136, w: 72, h: 28, rot: 0.08, bg: '#f2c14e', txt: 'N.FERRY' },
        { x: 172, y: 138, w: 62, h: 28, rot: -0.16, bg: '#d9534f', txt: 'OCT 14' },
      ];
      for (const s of stickers) {
        ctx.save();
        ctx.translate(s.x + s.w * 0.5, s.y + s.h * 0.5);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.bg;
        ctx.fillRect(-s.w * 0.5, -s.h * 0.5, s.w, s.h);
        ctx.fillStyle = '#141216';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.txt, 0, 0);
        ctx.restore();
      }
      // Silver paint pen crooked heart
      ctx.strokeStyle = '#eef5ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(48, 92);
      ctx.arc(42, 86, 6, Math.PI, 0);
      ctx.arc(54, 86, 6, Math.PI, 0);
      ctx.lineTo(48, 102);
      ctx.closePath();
      ctx.stroke();
    },
    localTextures,
  );
  const mirrorGlassMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: mirrorTex ?? undefined,
    roughness: 0.12,
    metalness: 0.72,
    rimColor: 0xffd088,
    rimStrength: 0.32,
  });
  const mirrorPane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.92), mirrorGlassMat);
  mirrorPane.position.set(0, 1.48, -0.18);
  vanityGroup.add(mirrorPane);

  // Amber vanity bulbs along top of mirror
  const vanityBulbMat = createEmissiveGlowMaterial(0xffcf78, 1.9);
  for (let b = 0; b < 5; b++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), vanityBulbMat);
    bulb.position.set(-0.6 + b * 0.3, 1.98, -0.16);
    vanityGroup.add(bulb);
  }
  const vanityLight = new THREE.PointLight(0xffbe6e, 1.8, 4.4, 1.6);
  vanityLight.position.set(0, 1.95, 0.28);
  vanityGroup.add(vanityLight);

  // 8E. Back Alley Load-In Exit Door (Greenroom West wall: X = -13.9, Z = 1.6)
  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.name = 'BackAlleyExitDoor';
  exitDoorGroup.position.set(-13.92, 0, 1.6);
  exitDoorGroup.rotation.y = Math.PI / 2;
  group.add(exitDoorGroup);

  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.34, 0.14), darkBeamMat);
  exitFrame.position.y = 1.17;
  exitDoorGroup.add(exitFrame);

  const exitDoorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 2.2, 0.08),
    createPainterlyMaterial({ color: 0x30363f, roughness: 0.65, metalness: 0.45 }),
  );
  exitDoorLeaf.position.set(0, 1.12, 0.02);
  exitDoorGroup.add(exitDoorLeaf);

  const crashBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.07), chromeMat);
  crashBar.position.set(0, 1.05, 0.08);
  exitDoorGroup.add(crashBar);

  const exitSignMat = createEmissiveGlowMaterial(0xff2e34, 2.0);
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.06), exitSignMat);
  exitSign.position.set(0, 2.52, 0.06);
  exitDoorGroup.add(exitSign);

  const exitDoorLight = new THREE.PointLight(0xff4242, 1.3, 3.6, 1.8);
  exitDoorLight.position.set(0, 2.45, 0.35);
  exitDoorGroup.add(exitDoorLight);

  // Overhead Fairy Lights across the Backstage Greenroom
  const greenroomFairy = createFairyLights(
    [
      new THREE.Vector3(-13.6, 3.45, -3.5),
      new THREE.Vector3(-11.0, 3.35, -0.5),
      new THREE.Vector3(-8.4, 3.45, 2.5),
      new THREE.Vector3(-13.4, 3.45, 4.2),
    ],
    0xffc773,
  );
  group.add(greenroomFairy);

  // Backstage wooden crate & spray paint bottles beneath the "NO ENCORE" graffiti wall
  const greenroomPropCrate = loadGltfProp('wooden_crate_01', {
    targetHeight: 0.56,
    position: [-13.45, 0, -0.45],
    rotationY: 0.28,
    castShadow: true,
    receiveShadow: true,
  });
  group.add(greenroomPropCrate);

  const greenroomSprayBottles = loadGltfProp('spray_paint_bottles', {
    targetHeight: 0.24,
    position: [-13.45, 0.56, -0.45],
    rotationY: -0.42,
    castShadow: true,
    receiveShadow: true,
  });
  group.add(greenroomSprayBottles);

  // Hanging industrial lamp suspended over the backstage greenroom
  const greenroomLamp = loadGltfProp('hanging_industrial_lamp', {
    targetHeight: 0.52,
    position: [-11.2, 2.85, 0.2],
    rotationY: -0.25,
    castShadow: true,
    receiveShadow: true,
  });
  group.add(greenroomLamp);
  const greenroomLampCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.18, 6),
    darkMetalMat,
  );
  greenroomLampCord.position.set(-11.2, 3.92, 0.2);
  group.add(greenroomLampCord);

  // ---------------------------------------------------------------------------
  // 9. AMBIENT CLUB LIGHTING & LIVING CLUB CROWD
  // ---------------------------------------------------------------------------
  const hemiLight = trackLight(new THREE.HemisphereLight(0x825cb2, 0x1a1024, 0.5));
  group.add(hemiLight);

  const danceFloorFill = trackLight(new THREE.PointLight(0xd93fa2, 1.95, 11.5, 1.35));
  danceFloorFill.position.set(-0.8, 3.6, -0.8);
  group.add(danceFloorFill);

  const greenroomFill = trackLight(new THREE.PointLight(0xffae5e, 1.85, 8.5, 1.4));
  greenroomFill.position.set(-11.2, 2.78, 0.2);
  group.add(greenroomFill);

  const archwayVioletRim = trackLight(new THREE.PointLight(0x8864c8, 1.15, 5.5, 1.55));
  archwayVioletRim.position.set(-8.3, 2.6, 0.2);
  group.add(archwayVioletRim);

  // 16 animated clubgoers: front-of-stage crowd, bar patrons, and merch browsers
  const crowdSpecs: ClubCrowdMemberSpec[] = [
    // Front of stage (10 clubgoers)
    { position: [-3.4, 0, -2.65], yaw: Math.PI - 0.25, shirtColor: 0xd94878, jacketColor: 0x1e1b26, hairColor: 0x241918, seed: 0.11 },
    { position: [-2.5, 0, -2.35], yaw: Math.PI - 0.12, shirtColor: 0x45a3b8, jacketColor: 0x2b2434, hairColor: 0x5c3622, seed: 0.23 },
    { position: [-1.75, 0, -2.75], yaw: Math.PI - 0.08, shirtColor: 0xe3b34c, jacketColor: 0x22262e, hairColor: 0x16141a, seed: 0.37 },
    { position: [0.45, 0, -2.65], yaw: Math.PI + 0.1, shirtColor: 0x72b078, jacketColor: 0x2e2124, hairColor: 0x8f4e2a, seed: 0.49 },
    { position: [1.35, 0, -2.4], yaw: Math.PI + 0.18, shirtColor: 0xc95a42, jacketColor: 0x1c1e26, hairColor: 0x2c221d, seed: 0.61 },
    { position: [2.25, 0, -2.75], yaw: Math.PI + 0.28, shirtColor: 0x8862b8, jacketColor: 0x23242b, hairColor: 0xc29854, seed: 0.73 },
    { position: [-3.05, 0, -1.55], yaw: Math.PI - 0.2, shirtColor: 0x4b6e9c, jacketColor: 0x362228, hairColor: 0x1e1818, seed: 0.85 },
    { position: [-1.95, 0, -1.35], yaw: Math.PI - 0.05, shirtColor: 0xd88844, jacketColor: 0x1f242c, hairColor: 0x4c2d1f, seed: 0.97 },
    { position: [-0.35, 0, -1.25], yaw: Math.PI + 0.04, shirtColor: 0xb84886, jacketColor: 0x25202e, hairColor: 0x1a1720, seed: 1.09 },
    { position: [0.95, 0, -1.5], yaw: Math.PI + 0.15, shirtColor: 0x5ca89a, jacketColor: 0x2a2424, hairColor: 0x724a30, seed: 1.21 },
    // Leaning at the neon bar (3 clubgoers)
    { position: [4.35, 0, -4.28], yaw: Math.PI / 2 - 0.15, shirtColor: 0xc4586a, jacketColor: 0x20222a, hairColor: 0x2a1d18, seed: 1.33 },
    { position: [4.22, 0, -3.3], yaw: Math.PI / 2 + 0.2, shirtColor: 0x5c8ab8, jacketColor: 0x2d2226, hairColor: 0xb5864a, seed: 1.45 },
    { position: [4.42, 0, -1.35], yaw: Math.PI / 2 + 0.35, shirtColor: 0xd4a44a, jacketColor: 0x1c1e24, hairColor: 0x19161b, seed: 1.57 },
    // Nodding near the indie merch table (3 clubgoers)
    { position: [4.05, 0, 5.45], yaw: Math.PI / 2 - 0.2, shirtColor: 0x8462a6, jacketColor: 0x22262e, hairColor: 0x3d2820, seed: 1.69 },
    { position: [6.65, 0, 5.35], yaw: -Math.PI / 2 - 0.25, shirtColor: 0x4ca284, jacketColor: 0x2e2128, hairColor: 0x18161a, seed: 1.81 },
    { position: [4.95, 0, 4.55], yaw: 0.15, shirtColor: 0xd06848, jacketColor: 0x24242c, hairColor: 0x6a4228, seed: 1.93 },
  ];
  const clubCrowd = createClubCrowd(crowdSpecs);
  group.add(clubCrowd.group);

  // ---------------------------------------------------------------------------
  // 10. NPC RIGS: COLE, SLOANE, JULIAN, JUDE
  // ---------------------------------------------------------------------------
  const coleRig = createCharacterRig('cole');
  coleRig.root.position.set(6.55, 0, -3.25);
  coleRig.root.rotation.y = -Math.PI / 2;
  coleRig.setPose('idle');
  group.add(coleRig.root);

  const sloaneRig = createCharacterRig('sloane');
  sloaneRig.root.position.set(6.88, 0, 2.4);
  sloaneRig.root.rotation.y = -Math.PI / 2;
  sloaneRig.setPose('sit');
  group.add(sloaneRig.root);

  const julianRig = createCharacterRig('julian');
  julianRig.root.position.set(-6.15, 0, 5.92);
  julianRig.root.rotation.y = Math.PI - 0.25;
  julianRig.setPose('sit');
  group.add(julianRig.root);

  const judeRig = createCharacterRig('jude', { heldProp: 'guitar' });
  judeRig.root.position.set(-9.3, 0, -1.65);
  judeRig.root.rotation.y = 0.45;
  judeRig.setPose('guitar_play');
  group.add(judeRig.root);

  const npcRigs: Partial<Record<CharacterId, CharacterRig>> = {
    cole: coleRig,
    sloane: sloaneRig,
    julian: julianRig,
    jude: judeRig,
  };

  // ---------------------------------------------------------------------------
  // 11. COLLIDERS, BOUNDS, SPAWN & ALL 13 HOTSPOTS
  // ---------------------------------------------------------------------------
  const bounds: AABB = {
    minX: -13.65,
    maxX: 7.65,
    minZ: -6.65,
    maxZ: 6.65,
  };

  const colliders: AABB[] = [
    // Exterior voids outside L/T-shaped club + greenroom footprint
    { minX: -14.5, maxX: -8.0, minZ: -7.5, maxZ: -4.0 },
    { minX: -14.5, maxX: -8.0, minZ: 5.0, maxZ: 7.5 },
    // Main club & greenroom outer perimeter walls (thin colliders for WASM camera ray-occlusion)
    { minX: -8.14, maxX: 8.14, minZ: -7.14, maxZ: -6.96 },
    { minX: -8.14, maxX: 8.14, minZ: 6.96, maxZ: 7.14 },
    { minX: 7.96, maxX: 8.14, minZ: -7.14, maxZ: 7.14 },
    { minX: -14.14, maxX: -13.96, minZ: -4.14, maxZ: 5.14 },
    // Dividing wall around greenroom leaving wide 3.5m archway (Z: -1.5..2.0) completely open
    { minX: -8.14, maxX: -7.86, minZ: -7.0, maxZ: -1.5 },
    { minX: -8.14, maxX: -7.86, minZ: 2.0, maxZ: 7.0 },
    // Elevated Stage
    { minX: -4.25, maxX: 2.85, minZ: -6.85, maxZ: -3.35 },
    // Neon Bar & Barstools + Behind-Bar
    { minX: 4.95, maxX: 7.9, minZ: -5.5, maxZ: -1.1 },
    // FOH Soundboard Island
    { minX: 1.85, maxX: 3.75, minZ: 2.05, maxZ: 3.15 },
    // KPINE 91.7 Remote Booth
    { minX: 5.45, maxX: 7.9, minZ: 1.25, maxZ: 3.55 },
    // Indie Merch Table
    { minX: 4.45, maxX: 6.35, minZ: 5.15, maxZ: 6.05 },
    // VIP Velvet Corner (Julian Cross)
    { minX: -7.8, maxX: -4.9, minZ: 4.85, maxZ: 6.8 },
    // Greenroom Stacked Amps
    { minX: -13.85, maxX: -12.15, minZ: -3.35, maxZ: -1.65 },
    // Greenroom Tampered Fuse Box
    { minX: -11.0, maxX: -10.2, minZ: -4.0, maxZ: -3.55 },
    // Greenroom Flight Cases & Jude
    { minX: -9.85, maxX: -8.55, minZ: -2.85, maxZ: -2.05 },
    { minX: -9.65, maxX: -8.95, minZ: -2.0, maxZ: -1.3 },
    // Greenroom Vanity Mirror
    { minX: -12.3, maxX: -10.1, minZ: 4.25, maxZ: 5.0 },
    // Greenroom Load-in Exit Door frame
    { minX: -14.1, maxX: -13.65, minZ: 0.9, maxZ: 2.3 },
  ];

  const hotspots: HotspotAnchor[] = [
    {
      id: 'act2_stage_rig',
      position: { x: -0.6, y: 1.25, z: -3.25 },
      radius: 2.6,
      cameraTarget: { x: -1.1, y: 1.15, z: -4.5 },
    },
    {
      id: 'act2_fuse_box',
      position: { x: -10.6, y: 1.4, z: -3.55 },
      radius: 2.6,
      cameraTarget: { x: -10.6, y: 1.45, z: -3.88 },
    },
    {
      id: 'act2_soundboard',
      position: { x: 2.8, y: 1.15, z: 2.6 },
      radius: 2.6,
      cameraTarget: { x: 2.8, y: 1.0, z: 2.5 },
    },
    {
      id: 'act2_neon_bar',
      position: { x: 5.3, y: 1.25, z: -2.0 },
      radius: 2.6,
      cameraTarget: { x: 6.2, y: 1.5, z: -2.6 },
    },
    {
      id: 'act2_merch_table',
      position: { x: 5.4, y: 1.1, z: 5.55 },
      radius: 2.6,
      cameraTarget: { x: 5.4, y: 0.95, z: 5.6 },
    },
    {
      id: 'act2_mara_wall',
      position: { x: -7.45, y: 1.45, z: -2.85 },
      radius: 2.6,
      cameraTarget: { x: -7.8, y: 1.5, z: -2.85 },
    },
    {
      id: 'act2_greenroom_mirror',
      position: { x: -11.2, y: 1.45, z: 4.35 },
      radius: 2.6,
      cameraTarget: { x: -11.2, y: 1.55, z: 4.85 },
    },
    {
      id: 'act2_amp_calm',
      position: { x: -12.5, y: 1.1, z: -2.0 },
      radius: 2.6,
      cameraTarget: { x: -13.1, y: 1.0, z: -2.4 },
    },
    {
      id: 'act2_cole_talk',
      position: { x: 6.0, y: 1.45, z: -3.4 },
      radius: 2.8,
      cameraTarget: { x: 6.55, y: 1.45, z: -3.25 },
    },
    {
      id: 'act2_sloane_talk',
      position: { x: 6.1, y: 1.35, z: 2.4 },
      radius: 2.6,
      cameraTarget: { x: 6.88, y: 1.2, z: 2.4 },
    },
    {
      id: 'act2_julian_talk',
      position: { x: -5.8, y: 1.35, z: 5.1 },
      radius: 2.6,
      cameraTarget: { x: -6.15, y: 1.2, z: 5.92 },
    },
    {
      id: 'act2_jude_backstage',
      position: { x: -9.3, y: 1.45, z: -1.65 },
      radius: 2.6,
      cameraTarget: { x: -9.3, y: 1.4, z: -1.65 },
    },
    {
      id: 'act2_exit_pier',
      position: { x: -13.45, y: 1.35, z: 1.6 },
      radius: 2.6,
      cameraTarget: { x: -13.9, y: 1.4, z: 1.6 },
    },
  ];

  // ---------------------------------------------------------------------------
  // 12. VISUAL STATE, UPDATE LOOP, CAMERA & DISPOSE
  // ---------------------------------------------------------------------------
  let isAmpBlownVisible = false;
  let isGigDone = false;
  let isFuseDisarmed = false;

  const applyVisualState = (storyState: StoryState): void => {
    const flags = storyState.flags;
    isFuseDisarmed = Boolean(flags.flag_act2_fuse_disarmed);
    isAmpBlownVisible = Boolean(flags.flag_act2_amp_blown) && !isFuseDisarmed;
    isGigDone = Boolean(flags.flag_act2_gig_done);
    const choiceMade = Boolean(flags.flag_act2_choice_made);

    blownAmpFx.visible = isAmpBlownVisible;

    // Update fuse box LED & copper jumper visibility
    jumperWire.visible = !isFuseDisarmed;
    if (isFuseDisarmed) {
      fuseLedMat.color.setHex(0x36ff88);
      fuseLedMat.emissive.setHex(0x22e870);
      fuseLight.color.setHex(0x36ff88);
    } else {
      fuseLedMat.color.setHex(0xff3824);
      fuseLedMat.emissive.setHex(0xff3824);
      fuseLight.color.setHex(0xff4a24);
    }

    // Shift stage spotlights & god-ray beams to warm golden-magenta victory glow after gig
    for (const spot of stageSpots) {
      const targetHex = isGigDone ? spot.victoryColor : spot.baseColor;
      spot.light.color.setHex(targetHex);
      const coneMat = spot.cone.material as THREE.ShaderMaterial;
      if (coneMat.uniforms?.uColor) {
        (coneMat.uniforms.uColor.value as THREE.Color).setHex(targetHex);
      }
      if (coneMat.uniforms?.uOpacity) {
        coneMat.uniforms.uOpacity.value = isGigDone ? 0.27 : spot.baseOpacity;
      }
    }

    // Update Jude's pose (warming up on guitar pre-gig, relaxed idle post-gig)
    judeRig.setPose(isGigDone ? 'idle' : 'guitar_play');

    // Subtle cool cyan beacon on Back Alley Exit door once Act 2 choice is made
    if (choiceMade) {
      exitDoorLight.color.setHex(0x52d6ff);
      exitDoorLight.intensity = 2.0;
    } else {
      exitDoorLight.color.setHex(0xff4242);
      exitDoorLight.intensity = 1.3;
    }
  };

  const update = (dt: number, elapsed: number, storyState: StoryState): void => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const beatEnergy = audioEngine.getBeatEnergy();
    const gigMultiplier = isGigDone ? 1.45 : 1.0;

    // Sync NPC animations via updateCharacterRigAnimation
    updateCharacterRigAnimation(coleRig, safeDt, elapsed, 0, 0.3);
    updateCharacterRigAnimation(sloaneRig, safeDt, elapsed, 0, 1.7);
    updateCharacterRigAnimation(julianRig, safeDt, elapsed, 0, 3.1);
    updateCharacterRigAnimation(judeRig, safeDt, elapsed, 0, 4.4);

    // Living club crowd swaying & nodding on beat
    clubCrowd.update(safeDt, elapsed, beatEnergy * gigMultiplier);

    // Spin broadcast turntables & FOH tape reels
    if (kpinePlatterL) kpinePlatterL.rotation.y -= safeDt * 1.85;
    if (kpinePlatterR) kpinePlatterR.rotation.y -= safeDt * 1.85;
    if (fohReelLeft) fohReelLeft.rotation.z -= safeDt * 2.1;
    if (fohReelRight) fohReelRight.rotation.z -= safeDt * 2.1;

    // Subtle electric buzz on KPINE ON AIR LED and Fuse Box LED
    onAirLight.intensity = 1.55 + Math.sin(elapsed * 4.5) * 0.25;
    fuseLight.intensity = isFuseDisarmed
      ? 1.15
      : 1.3 + Math.abs(Math.sin(elapsed * 7.5)) * 0.65;

    // Audio-reactive stage spotlights & god-ray beams (intensifying after gig)
    const pulseSpeed = isGigDone ? 3.1 : 1.65;
    const baseSpotIntensity = isGigDone ? 30 : 24;
    const beatSpotBoost = 1 + beatEnergy * (isGigDone ? 0.65 : 0.42);
    for (const spot of stageSpots) {
      spot.light.intensity =
        (baseSpotIntensity + Math.sin(elapsed * pulseSpeed + spot.phase) * 3.0) *
        beatSpotBoost;
      const coneMat = spot.cone.material as THREE.ShaderMaterial;
      if (coneMat.uniforms?.uOpacity) {
        const baseConeOpacity = isGigDone ? 0.3 : spot.baseOpacity;
        coneMat.uniforms.uOpacity.value =
          baseConeOpacity * (0.88 + beatEnergy * (isGigDone ? 0.48 : 0.28));
      }
    }
    danceFloorFill.intensity =
      (isGigDone ? 2.5 : 1.95) + beatEnergy * (isGigDone ? 1.4 : 0.95);

    const rimDrive = (isGigDone ? 1.25 : 1.0) + beatEnergy * (isGigDone ? 0.55 : 0.35);
    upstageRimLight.intensity = 2.65 * rimDrive;
    upstageAmpRimLeft.intensity = 1.85 * rimDrive;
    upstageAmpRimRight.intensity = 1.85 * rimDrive;

    // Audio-reactive neon bar pulse
    const barPulse =
      0.85 +
      Math.sin(elapsed * 5.2) * 0.08 +
      beatEnergy * (isGigDone ? 0.95 : 0.6);
    for (const neonMat of neonTubeMats) {
      neonMat.emissiveIntensity = (isGigDone ? 2.4 : 1.9) * barPulse;
    }
    for (const neonLight of neonLights) {
      neonLight.intensity = (isGigDone ? 1.6 : 1.2) * barPulse;
    }
    barUnderStripMat.emissiveIntensity = (isGigDone ? 2.1 : 1.55) * barPulse;
    barNeonSheenSpot.intensity = (isGigDone ? 7.2 : 6.2) * (0.9 + beatEnergy * 0.25);
    barRimLight.intensity = (isGigDone ? 1.55 : 1.35) * (0.92 + beatEnergy * 0.22);

    // Audio-reactive amp speaker cabinet vibration
    const ampDrive = beatEnergy * gigMultiplier;
    const heroAmpDrive = isAmpBlownVisible ? ampDrive * 0.35 : ampDrive;
    const heroThump = Math.max(0, Math.sin(elapsed * 42.0)) * heroAmpDrive;
    const rightThump = Math.max(0, Math.sin(elapsed * 42.0 + 0.7)) * ampDrive;

    stageAmpHero.scale.set(
      1 + heroThump * 0.022,
      1 - heroThump * 0.012,
      1 + heroThump * 0.032,
    );
    stageAmpHero.position.set(
      heroAmpBasePos.x,
      heroAmpBasePos.y + heroThump * 0.008,
      heroAmpBasePos.z + Math.sin(elapsed * 58.0) * 0.004 * heroAmpDrive,
    );

    stageAmpRight.scale.set(
      1 + rightThump * 0.024,
      1 - rightThump * 0.014,
      1 + rightThump * 0.035,
    );
    stageAmpRight.position.set(
      rightAmpBasePos.x,
      rightAmpBasePos.y + rightThump * 0.009,
      rightAmpBasePos.z + Math.cos(elapsed * 58.0) * 0.0045 * ampDrive,
    );

    // Flickering orange spark & rising smoke on blown stage amp stack
    if (isAmpBlownVisible) {
      const flicker =
        0.55 +
        0.45 * Math.sin(elapsed * 29.0) * Math.cos(elapsed * 17.0);
      ampSparkLight.intensity = 1.6 + flicker * 2.8;

      for (let i = 0; i < sparkMeshes.length; i++) {
        const sp = sparkMeshes[i];
        const cycle = (elapsed * 6.5 + i * 0.37) % 1;
        sp.position.x = Math.sin(i * 2.1 + elapsed * 14) * (0.08 + cycle * 0.16);
        sp.position.y = 0.04 + cycle * 0.36;
        sp.position.z = 0.06 + Math.cos(i * 1.7 + elapsed * 11) * 0.08;
        const sc = Math.max(0.15, 1.0 - cycle);
        sp.scale.setScalar(sc);
      }

      for (let i = 0; i < smokePuffs.length; i++) {
        const puff = smokePuffs[i];
        const rise = (elapsed * 0.45 + i * 0.2) % 1;
        puff.position.y = 0.18 + rise * 0.95;
        puff.position.x = Math.sin(elapsed * 1.4 + i) * 0.12;
        const s = 0.7 + rise * 1.1;
        puff.scale.setScalar(s);
      }
    }

    void storyState;
  };

  const momentOfCalmCamera = (
    t: number,
  ): { position: Vec3; lookAt: Vec3 } => {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const smooth = clamped * clamped * (3 - 2 * clamped);
    const angle = THREE.MathUtils.lerp(-0.42, 0.38, smooth);
    const radius = THREE.MathUtils.lerp(2.65, 1.85, smooth);

    const anchorX = -13.05;
    const anchorZ = -2.35;

    const posX = anchorX + Math.cos(angle) * radius;
    const posZ = anchorZ + Math.sin(angle) * radius + 0.55;
    const posY = THREE.MathUtils.lerp(1.42, 1.78, Math.sin(smooth * Math.PI * 0.85));

    const lookX = THREE.MathUtils.lerp(-13.1, -12.6, smooth);
    const lookY = THREE.MathUtils.lerp(0.95, 1.18, smooth);
    const lookZ = THREE.MathUtils.lerp(-2.4, -2.0, smooth);

    return {
      position: { x: posX, y: posY, z: posZ },
      lookAt: { x: lookX, y: lookY, z: lookZ },
    };
  };

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    clubCrowd.dispose();

    for (const rig of Object.values(npcRigs)) {
      rig?.dispose();
    }

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const sceneLights = new Set<THREE.Light>(lights);

    group.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        sceneLights.add(obj);
      } else if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        const mat = obj.material;
        if (Array.isArray(mat)) {
          for (const m of mat) materials.add(m);
        } else if (mat) {
          materials.add(mat);
        }
      }
    });

    for (const light of sceneLights) {
      light.dispose();
      light.removeFromParent();
    }
    lights.length = 0;
    barNeonSheenTarget.removeFromParent();
    for (const target of stageSpotTargets) {
      target.removeFromParent();
    }
    stageSpotTargets.length = 0;

    for (const geom of geometries) {
      geom.dispose();
    }
    for (const mat of materials) {
      const matAny = mat as unknown as Record<string, unknown>;
      const mapTex = matAny.map;
      if (
        mapTex &&
        mapTex instanceof THREE.Texture &&
        !sharedTextures.has(mapTex)
      ) {
        mapTex.dispose();
      }
      mat.dispose();
    }
    for (const tex of localTextures) {
      tex.dispose();
    }
    localTextures.length = 0;
    sharedTextures.clear();
  };

  return {
    act: 2,
    group,
    colliders,
    bounds,
    spawnPoint: { x: 0, y: 0, z: 4.5 },
    spawnYaw: Math.PI,
    skyPreset: 'neon_club',
    ambientId: 'club_murmur',
    defaultTrack: 'velvet_feedback',
    hotspots,
    npcRigs,
    update,
    applyVisualState,
    momentOfCalmCamera,
    dispose,
  };
}
