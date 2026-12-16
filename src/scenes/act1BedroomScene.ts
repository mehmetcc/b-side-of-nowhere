import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { AABB, HotspotAnchor, SceneBuilderResult, Vec3 } from '../types/scene';
import type { StoryState } from '../types/story';
import {
  createCharcoalWallTexture,
  createPosterTexture,
  getTexture,
} from '../art/textures';
import {
  createEmissiveGlowMaterial,
  createGodRayCone,
  createPainterlyMaterial,
} from '../art/shaders';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import {
  createAmpStack,
  createAutumnTree,
  createBedroomBed,
  createBenchOrCrate,
  createBrokenVinylCluster,
  createDeskWithSketchbook,
  createElectricGuitar,
  createFairyLights,
  createTurntable,
  createVinylCrate,
} from '../art/props';
import { createMercuryComet } from '../art/vehicles';
import { loadGltfProp } from '../art/modelLoader';
import {
  createDistantTrafficHeadlights,
  createFlutteringCurtains,
  createGlidingBirds,
} from '../art/livingWorld';

interface LeafParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  startY: number;
  speed: number;
  swayAmp: number;
  phase: number;
}

const rawGlbCache = new Map<string, Promise<THREE.Group | null>>();
let sharedRawGlbLoader: GLTFLoader | null = null;

function getRawGlbLoader(): GLTFLoader {
  if (!sharedRawGlbLoader) {
    sharedRawGlbLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./draco/');
    sharedRawGlbLoader.setDRACOLoader(dracoLoader);
  }
  return sharedRawGlbLoader;
}

function loadRawGlb(url: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = rawGlbCache.get(url);
  if (existing) {
    return existing;
  }
  const promise = getRawGlbLoader()
    .loadAsync(url)
    .then((gltf) => gltf.scene ?? new THREE.Group())
    .catch(() => null);
  rawGlbCache.set(url, promise);
  return promise;
}

function cloneGlbNormalized(
  template: THREE.Group,
  opts: {
    targetHeight?: number;
    rotationY?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
  } = {},
): THREE.Group {
  const wrapper = new THREE.Group();
  const instance = template.clone(true);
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
    if (Number.isFinite(bounds.min.y)) {
      instance.position.y -= bounds.min.y;
    }
  }

  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;
  instance.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      // Clone geometry/material per scene instance so scene.dispose() never corrupts cached templates
      node.geometry = node.geometry.clone();
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => m.clone());
      } else if (node.material) {
        node.material = node.material.clone();
      }
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;
    }
  });

  if (opts.rotationY !== undefined) {
    wrapper.rotation.y = opts.rotationY;
  }
  wrapper.add(instance);
  return wrapper;
}

function makeCanvasTex(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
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
  return tex;
}

function enableGroupShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mat = child.material;
      const isTransparentOrAdditive =
        !Array.isArray(mat) &&
        (mat.blending === THREE.AdditiveBlending ||
          (mat.transparent && mat.depthWrite === false));
      child.castShadow = !isTransparentOrAdditive;
      child.receiveShadow = !isTransparentOrAdditive;
    }
  });
}

function createAreaRug(customTextures: THREE.Texture[]): THREE.Mesh {
  const rugTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5f252c';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#c88d4b';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.strokeStyle = '#d9cbb2';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    // Woven geometric diamond motifs
    ctx.strokeStyle = '#9e5334';
    ctx.lineWidth = 6;
    for (let i = 0; i < 3; i += 1) {
      const cx = w * (0.28 + i * 0.22);
      const cy = h * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 38);
      ctx.lineTo(cx + 28, cy);
      ctx.lineTo(cx, cy + 38);
      ctx.lineTo(cx - 28, cy);
      ctx.closePath();
      ctx.stroke();
    }
  });

  if (rugTex) customTextures.push(rugTex);

  const rugMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: rugTex ?? undefined,
    roughness: 0.94,
    rimStrength: 0.14,
  });
  if (!rugTex) rugMat.color.setHex(0x6b2a32);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.012, 2.3), rugMat);
  rug.name = 'BedroomRug';
  rug.receiveShadow = true;
  return rug;
}

function createWalkmanProp(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MomsWalkman1984';

  const metalBlueMat = createPainterlyMaterial({
    color: 0x5c7188,
    roughness: 0.36,
    metalness: 0.55,
    rimColor: 0xffd29a,
  });
  const silverMat = createPainterlyMaterial({
    color: 0xcfd6de,
    roughness: 0.28,
    metalness: 0.78,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.18,
    metalness: 0.2,
  });
  const rewMat = createPainterlyMaterial({
    color: 0xd99043,
    roughness: 0.42,
    metalness: 0.5,
  });
  const foamMat = createPainterlyMaterial({ color: 0xd96828, roughness: 0.92 });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d34,
    roughness: 0.42,
    metalness: 0.65,
  });

  // Sony WM-style chassis lying flat on desk blotter
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.032, 0.158), metalBlueMat);
  body.position.y = 0.016;
  group.add(body);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.158), silverMat);
  trim.position.set(-0.042, 0.017, 0);
  group.add(trim);

  // Cassette window & visible tape spools
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.004, 0.088), windowMat);
  win.position.set(0.014, 0.033, 0.01);
  group.add(win);

  for (const rz of [-0.015, 0.035]) {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 12), silverMat);
    spool.position.set(0.014, 0.034, rz);
    group.add(spool);
  }

  // Worn brass REW button
  const rewBtn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.024), rewMat);
  rewBtn.position.set(-0.062, 0.022, -0.032);
  group.add(rewBtn);

  // Vintage orange-foam headphones curled beside Walkman
  const headphones = new THREE.Group();
  headphones.position.set(0.14, 0.018, 0.04);
  headphones.rotation.y = 0.45;
  group.add(headphones);

  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.005, 8, 20, Math.PI * 1.15),
    bandMat,
  );
  headband.rotation.x = Math.PI / 2;
  headband.rotation.z = -Math.PI * 0.08;
  headphones.add(headband);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 14), foamMat);
    pad.rotation.z = Math.PI / 2;
    pad.position.set(side * 0.082, 0, -0.02);
    headphones.add(pad);
  }

  enableGroupShadows(group);
  return group;
}

function createNightstandAndAnsweringMachine(): {
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.name = 'NightstandAnsweringMachine';

  const woodMat = createPainterlyMaterial({
    color: 0x5c3b27,
    textureId: 'wood_floor',
    roughness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29e53,
    roughness: 0.35,
    metalness: 0.8,
  });
  const casingMat = createPainterlyMaterial({ color: 0x28292e, roughness: 0.56 });
  const warmPlasticMat = createPainterlyMaterial({ color: 0xcabca4, roughness: 0.65 });

  // Nightstand cabinet (top at y = 0.58)
  for (const [lx, lz] of [
    [-0.22, -0.18],
    [0.22, -0.18],
    [-0.22, 0.18],
    [0.22, 0.18],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), woodMat);
    leg.position.set(lx, 0.28, lz);
    group.add(leg);
  }

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.4), woodMat);
  body.position.set(0, 0.4, 0);
  group.add(body);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.032, 0.46), woodMat);
  top.position.set(0, 0.568, 0);
  group.add(top);

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), brassMat);
  knob.position.set(0, 0.46, 0.21);
  group.add(knob);

  // Retro microcassette answering machine + phone handset
  const machine = new THREE.Group();
  machine.position.set(0, 0.584, 0);
  group.add(machine);

  const phoneBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.22), casingMat);
  phoneBase.position.set(0, 0.032, 0);
  machine.add(phoneBase);

  const slopedFace = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.12), warmPlasticMat);
  slopedFace.position.set(0, 0.065, 0.035);
  slopedFace.rotation.x = 0.24;
  machine.add(slopedFace);

  // Coiled handset resting across cradle
  const handset = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.046), casingMat);
  handset.position.set(0, 0.082, -0.055);
  machine.add(handset);

  // Blinking unread voicemail LED
  const ledMat = createEmissiveGlowMaterial(0xff2b22, 1.8);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), ledMat);
  led.position.set(0.09, 0.082, 0.058);
  machine.add(led);

  enableGroupShadows(group);
  return { group, ledMat };
}

function createChairWithJudeJacket(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DeskChairJudeJacket';

  const woodMat = createPainterlyMaterial({
    color: 0x623d26,
    textureId: 'wood_floor',
    roughness: 0.72,
  });
  const denimMat = createPainterlyMaterial({
    color: 0x456386,
    textureId: 'denim_fabric',
    roughness: 0.85,
  });
  const liningMat = createPainterlyMaterial({ color: 0x262930, roughness: 0.88 });
  const patchRedMat = createPainterlyMaterial({ color: 0x99342d, roughness: 0.85 });
  const patchCreamMat = createPainterlyMaterial({ color: 0xdccda9, roughness: 0.88 });

  // Four wooden legs + seat at y = 0.45
  for (const [lx, lz] of [
    [-0.19, -0.19],
    [0.19, -0.19],
    [-0.19, 0.19],
    [0.19, 0.19],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.44, 8), woodMat);
    leg.position.set(lx, 0.22, lz);
    group.add(leg);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.44), woodMat);
  seat.position.set(0, 0.45, 0);
  group.add(seat);

  // Backrest posts + curved rail
  for (const sx of [-0.19, 0.19]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.5, 8), woodMat);
    post.position.set(sx, 0.71, -0.19);
    post.rotation.x = -0.08;
    group.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.032), woodMat);
  topRail.position.set(0, 0.92, -0.21);
  topRail.rotation.x = -0.08;
  group.add(topRail);

  // Jude's patched denim jacket slung carelessly over backrest
  const jacket = new THREE.Group();
  jacket.position.set(0.01, 0.76, -0.205);
  jacket.rotation.set(-0.08, 0.06, -0.05);
  group.add(jacket);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.065), denimMat);
  backPanel.position.set(0, -0.04, -0.035);
  jacket.add(backPanel);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.08), denimMat);
  collar.position.set(0, 0.19, 0.005);
  jacket.add(collar);

  const shearling = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.07), liningMat);
  shearling.position.set(0, 0.18, 0.018);
  jacket.add(shearling);

  // Draped sleeves hanging forward over the sides
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.38, 10), denimMat);
    sleeve.position.set(side * 0.22, -0.08, 0.05);
    sleeve.rotation.set(0.28, 0, side * 0.16);
    jacket.add(sleeve);
  }

  // Fraying Replacements / punk band patches on shoulder & back
  const mainPatch = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.01), patchCreamMat);
  mainPatch.position.set(0.02, 0.03, -0.072);
  mainPatch.rotation.z = 0.09;
  jacket.add(mainPatch);

  const redPatch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.048, 0.01), patchRedMat);
  redPatch.position.set(-0.12, 0.1, -0.072);
  redPatch.rotation.z = -0.14;
  jacket.add(redPatch);

  enableGroupShadows(group);
  return group;
}

function createClosetMirrorAndJacketStand(customTextures: THREE.Texture[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ClosetMirrorAndJacketStand';

  const frameWoodMat = createPainterlyMaterial({
    color: 0x4e3221,
    textureId: 'wood_floor',
    roughness: 0.68,
  });
  const leatherMat = createPainterlyMaterial({
    color: 0x1d1a1f,
    textureId: 'leather_jacket',
    roughness: 0.62,
  });
  const crimsonMat = createPainterlyMaterial({ color: 0x7b1d28, roughness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd5dce3,
    roughness: 0.22,
    metalness: 0.88,
  });

  // Peeling silvered glass mirror texture
  const mirrorTex = makeCanvasTex(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c8d6df');
    grad.addColorStop(0.55, '#8ea2b2');
    grad.addColorStop(1, '#586875');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm golden-hour reflection streak
    ctx.fillStyle = 'rgba(255, 212, 148, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.22);
    ctx.lineTo(w, h * 0.08);
    ctx.lineTo(w, h * 0.42);
    ctx.lineTo(0, h * 0.56);
    ctx.closePath();
    ctx.fill();

    // Peeling silvering spots along bottom
    ctx.fillStyle = 'rgba(34, 28, 30, 0.65)';
    for (let x = 10; x < w - 10; x += 18) {
      const spotH = 12 + ((x * 37) % 34);
      ctx.fillRect(x, h - spotH, 12, spotH);
    }
  });
  if (mirrorTex) customTextures.push(mirrorTex);

  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6e2ea,
    map: mirrorTex ?? null,
    roughness: 0.14,
    metalness: 0.72,
    clearcoat: 0.9,
  });

  // Tall cheval closet mirror (facing +Z in local space)
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(-0.5, 0, 0);
  mirrorGroup.rotation.y = 0.22;
  group.add(mirrorGroup);

  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.72, 0.045), frameWoodMat);
  frameBack.position.set(0, 0.94, 0);
  frameBack.rotation.x = -0.06;
  mirrorGroup.add(frameBack);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.58), mirrorGlassMat);
  glass.position.set(0, 0.94, 0.025);
  glass.rotation.x = -0.06;
  mirrorGroup.add(glass);

  for (const sx of [-0.41, 0.41]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.05), frameWoodMat);
    leg.position.set(sx, 0.47, 0);
    mirrorGroup.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.42), frameWoodMat);
    foot.position.set(sx, 0.025, 0.02);
    mirrorGroup.add(foot);
  }

  // Coat / Leather Jacket Stand beside the mirror
  const stand = new THREE.Group();
  stand.position.set(0.55, 0, 0.12);
  group.add(stand);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.66, 10), frameWoodMat);
  pole.position.y = 0.83;
  stand.add(pole);

  for (let i = 0; i < 3; i += 1) {
    const ang = (i / 3) * Math.PI * 2;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.28), frameWoodMat);
    foot.position.set(Math.sin(ang) * 0.14, 0.025, Math.cos(ang) * 0.14);
    foot.rotation.y = ang;
    stand.add(foot);
  }

  const hangerBar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.03), frameWoodMat);
  hangerBar.position.set(0, 1.56, 0);
  stand.add(hangerBar);

  // Mom's 1988 moto leather jacket hanging on stand
  const moto = new THREE.Group();
  moto.position.set(0, 1.32, 0.02);
  moto.rotation.y = 0.18;
  stand.add(moto);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.11), leatherMat);
  moto.add(torso);

  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.02), leatherMat);
  lapelL.position.set(-0.08, 0.14, 0.06);
  lapelL.rotation.z = 0.24;
  moto.add(lapelL);

  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.02), leatherMat);
  lapelR.position.set(0.08, 0.14, 0.06);
  lapelR.rotation.z = -0.24;
  moto.add(lapelR);

  const lining = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.02), crimsonMat);
  lining.position.set(0, 0.01, 0.054);
  moto.add(lining);

  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.4, 0.014), chromeMat);
  zipper.position.set(-0.05, -0.02, 0.062);
  moto.add(zipper);

  // CBGB patch on pocket
  const cbgbPatch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.035, 0.01), crimsonMat);
  cbgbPatch.position.set(0.11, 0.06, 0.06);
  moto.add(cbgbPatch);

  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.46, 10), leatherMat);
    sleeve.position.set(side * 0.23, -0.02, 0);
    sleeve.rotation.z = side * 0.1;
    moto.add(sleeve);
  }

  enableGroupShadows(group);
  return group;
}

function createGigFlyerMesh(customTextures: THREE.Texture[]): THREE.Mesh {
  const flyerTex = makeCanvasTex(256, 340, (ctx, w, h) => {
    ctx.fillStyle = '#eb4e88';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#151218';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    ctx.fillStyle = '#151218';
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('THE STATIC', w / 2, 56);
    ctx.fillText('ROOM', w / 2, 86);

    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText('TONIGHT // 9 PM', w / 2, 130);
    ctx.fillText('OPEN MIC & SHOWCASE', w / 2, 158);

    ctx.fillStyle = '#ffeef4';
    ctx.fillRect(26, 184, w - 52, 92);
    ctx.fillStyle = '#b41926';
    ctx.font = 'italic bold 16px serif';
    ctx.fillText('P - Cross is circling', w / 2, 214);
    ctx.fillText("Cole's office w/ buyout.", w / 2, 238);
    ctx.fillText("Don't bail! — S.", w / 2, 262);

    // Masking tape strips
    ctx.fillStyle = 'rgba(235, 218, 172, 0.85)';
    ctx.fillRect(w / 2 - 36, 0, 72, 18);
  });
  if (flyerTex) customTextures.push(flyerTex);

  const mat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: flyerTex ?? undefined,
    roughness: 0.72,
    rimStrength: 0.15,
  });
  if (!flyerTex) mat.color.setHex(0xeb4e88);

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), mat);
  mesh.name = 'StaticRoomFlyer';
  return mesh;
}

function createIntactVinylSleeveProp(customTextures: THREE.Texture[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'IntactCedarAndGoldVinyl';

  const sleeveTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a333d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c85a32';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.54, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2dfba';
    ctx.font = 'bold 24px serif';
    ctx.fillText('CEDAR & GOLD', 28, 44);
    ctx.font = 'bold 16px serif';
    ctx.fillText('ELENA MERCER // 1989', 28, 70);
  });
  if (sleeveTex) customTextures.push(sleeveTex);

  const sleeveMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: sleeveTex ?? undefined,
    roughness: 0.75,
  });
  if (!sleeveTex) sleeveMat.color.setHex(0x2a333d);

  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.012), sleeveMat);
  sleeve.position.y = 0.16;
  sleeve.rotation.x = -0.18;
  group.add(sleeve);

  // Peeking vinyl edge
  const discMat = new THREE.MeshPhysicalMaterial({
    color: 0x111216,
    roughness: 0.22,
    clearcoat: 0.7,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.004, 24), discMat);
  disc.rotation.x = Math.PI / 2 - 0.18;
  disc.position.set(0.05, 0.21, -0.008);
  group.add(disc);

  // Padded gig bag leaning right beside the sleeve on the porch
  const bagMat = createPainterlyMaterial({ color: 0x1e2026, roughness: 0.85 });
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.96, 0.12), bagMat);
  bag.position.set(0.32, 0.46, -0.04);
  bag.rotation.set(-0.18, -0.22, 0.08);
  group.add(bag);

  enableGroupShadows(group);
  return group;
}

function createDrivewayMailbox(customTextures: THREE.Texture[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DrivewayMailbox';

  const postMat = createPainterlyMaterial({
    color: 0x6b4c34,
    textureId: 'wood_porch',
    roughness: 0.85,
  });
  const tinMat = createPainterlyMaterial({
    color: 0x3b4852,
    roughness: 0.42,
    metalness: 0.68,
  });
  const flagMat = createPainterlyMaterial({ color: 0xc92c28, roughness: 0.48 });

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.07, 0.11), postMat);
  post.position.y = 0.515;
  group.add(post);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.1), postMat);
  arm.position.set(-0.08, 1.02, 0);
  group.add(arm);

  // Classic arched rural mailbox facing -X toward driveway
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.22), tinMat);
  boxBody.position.set(-0.1, 1.12, 0);
  group.add(boxBody);

  const roofArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.44, 16, 1, false, 0, Math.PI),
    tinMat,
  );
  roofArch.rotation.z = Math.PI / 2;
  roofArch.rotation.x = Math.PI / 2;
  roofArch.position.set(-0.1, 1.19, 0);
  group.add(roofArch);

  // Slightly open mailbox door & red-stamped notice peeking out
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.19, 0.21), tinMat);
  door.position.set(-0.37, 1.09, 0);
  door.rotation.z = 1.05;
  group.add(door);

  const noticeTex = makeCanvasTex(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#efe6d2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b91e22';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 18, w - 20, 40);
    ctx.fillStyle = '#b91e22';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('FINAL NOTICE', 16, 44);
  });
  if (noticeTex) customTextures.push(noticeTex);

  const noticeMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: noticeTex ?? undefined,
    roughness: 0.85,
  });
  const notice = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.01, 0.14), noticeMat);
  notice.position.set(-0.29, 1.1, 0);
  notice.rotation.z = 0.08;
  group.add(notice);

  // Raised red flag
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.045), flagMat);
  flag.position.set(-0.04, 1.24, 0.125);
  flag.rotation.x = -0.15;
  group.add(flag);

  enableGroupShadows(group);
  return group;
}

export function buildAct1Scene(): SceneBuilderResult {
  const group = new THREE.Group();
  group.name = 'Act1BedroomAndDriveway';

  const customTextures: THREE.Texture[] = [];

  const lights: THREE.Light[] = [];
  const trackLight = <T extends THREE.Light>(light: T): T => {
    lights.push(light);
    return light;
  };

  // ---------------------------------------------------------------------------
  // 1. Golden-hour Lighting
  // ---------------------------------------------------------------------------
  const hemiLight = trackLight(new THREE.HemisphereLight(0xffddb0, 0x4c3648, 0.78));
  group.add(hemiLight);

  const sunLight = trackLight(new THREE.DirectionalLight(0xffb468, 2.25));
  sunLight.position.set(16, 8.5, 11);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 56;
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  group.add(sunLight);

  const bedroomFillLight = trackLight(new THREE.PointLight(0xffcf8a, 1.4, 11, 1.45));
  bedroomFillLight.position.set(-1.0, 2.55, -1.6);
  group.add(bedroomFillLight);

  // Warm golden-hour sunset bounce spilling inside through the open French doors
  const bedroomSunsetBounce = trackLight(new THREE.PointLight(0xff9c52, 1.15, 8.5, 1.45));
  bedroomSunsetBounce.position.set(-0.45, 0.85, 0.55);
  group.add(bedroomSunsetBounce);

  const porchLight = trackLight(new THREE.PointLight(0xffb462, 1.45, 9.5, 1.45));
  porchLight.position.set(-0.2, 2.45, 2.45);
  group.add(porchLight);

  // ---------------------------------------------------------------------------
  // 2. Floors, Porch, Steps, Lawn & Autumn Asphalt Driveway
  // ---------------------------------------------------------------------------
  const woodFloorMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('wood_floor', 4, 3),
    roughness: 0.68,
    rimColor: 0xffc688,
    rimStrength: 0.16,
  });
  const bedroomFloor = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.16, 6.6), woodFloorMat);
  bedroomFloor.position.set(-1.0, -0.08, -1.7);
  bedroomFloor.receiveShadow = true;
  group.add(bedroomFloor);

  const areaRug = createAreaRug(customTextures);
  areaRug.position.set(-1.1, 0.006, -1.55);
  group.add(areaRug);

  const woodPorchMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('wood_porch', 5, 1.5),
    roughness: 0.8,
    rimColor: 0xffbf7a,
    rimStrength: 0.18,
  });
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.16, 1.85), woodPorchMat);
  porchDeck.position.set(-1.0, -0.095, 2.5);
  porchDeck.receiveShadow = true;
  porchDeck.castShadow = true;
  group.add(porchDeck);

  // Wide wooden porch steps descending smoothly toward the driveway
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.08, 0.36), woodPorchMat);
  step1.position.set(-0.2, -0.075, 3.57);
  step1.receiveShadow = true;
  step1.castShadow = true;
  group.add(step1);

  const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.06, 0.36), woodPorchMat);
  step2.position.set(-0.2, -0.08, 3.92);
  step2.receiveShadow = true;
  step2.castShadow = true;
  group.add(step2);

  // Exterior lawn & autumn asphalt driveway + neighborhood road
  const grassMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('autumn_grass', 42, 42),
    roughness: 0.92,
    rimColor: 0xffb866,
    rimStrength: 0.15,
  });
  const yardGround = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), grassMat);
  yardGround.rotation.x = -Math.PI / 2;
  yardGround.position.set(-0.5, -0.072, 14.0);
  yardGround.receiveShadow = true;
  group.add(yardGround);

  const asphaltMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('asphalt_wet', 3, 6),
    roughness: 0.78,
    rimColor: 0xffb470,
    rimStrength: 0.14,
  });
  const driveway = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.02, 13.85), asphaltMat);
  driveway.position.set(-0.1, -0.068, 10.675);
  driveway.receiveShadow = true;
  group.add(driveway);

  // Subtle weathered brick/stone driveway curbs
  const brickCurbMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('autumn_brick', 6, 1),
    roughness: 0.88,
  });
  for (const cx of [-4.25, 4.05]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 13.8), brickCurbMat);
    curb.position.set(cx, -0.045, 10.7);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Neighborhood asphalt road intersecting driveway cleanly at z = 17.6..24.8 (center z = 21.2)
  const roadAsphaltMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('asphalt_wet', 36, 2),
    roughness: 0.8,
    rimColor: 0xffb470,
    rimStrength: 0.14,
  });
  const neighborhoodRoad = new THREE.Mesh(new THREE.BoxGeometry(180, 0.02, 7.2), roadAsphaltMat);
  neighborhoodRoad.name = 'NeighborhoodRoad';
  neighborhoodRoad.position.set(-0.5, -0.068, 21.2);
  neighborhoodRoad.receiveShadow = true;
  group.add(neighborhoodRoad);

  // Dashed weathered amber center line along neighborhood road
  const roadStripeMat = createPainterlyMaterial({
    color: 0xd9a24b,
    roughness: 0.88,
    rimStrength: 0.08,
  });
  const roadStripeGeo = new THREE.BoxGeometry(2.4, 0.002, 0.14);
  for (let sx = -48; sx <= 48; sx += 5.4) {
    const stripe = new THREE.Mesh(roadStripeGeo, roadStripeMat);
    stripe.position.set(sx, -0.057, 21.2);
    stripe.receiveShadow = true;
    group.add(stripe);
  }

  // Front lawn split-rail yard fence along z = 16.8 flanking the driveway
  const fencePostGeo = new THREE.BoxGeometry(0.12, 1.02, 0.12);
  const fenceWings: Array<{ startX: number; endX: number; step: number }> = [
    { startX: -23.6, endX: -4.4, step: 2.4 },
    { startX: 4.2, endX: 23.4, step: 2.4 },
  ];
  for (const wing of fenceWings) {
    const posts: number[] = [];
    for (let px = wing.startX; px <= wing.endX + 0.01; px += wing.step) {
      posts.push(px);
      const post = new THREE.Mesh(fencePostGeo, woodPorchMat);
      post.position.set(px, 0.43, 16.8);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
    }
    const spanWidth = posts[posts.length - 1] - posts[0];
    const spanCenterX = (posts[0] + posts[posts.length - 1]) * 0.5;
    for (const ry of [0.34, 0.72]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(spanWidth, 0.075, 0.05),
        woodPorchMat,
      );
      rail.position.set(spanCenterX, ry, 16.8);
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Bedroom Walls, Brick Accent, Open French Doors & Porch Architecture
  // ---------------------------------------------------------------------------
  const wallpaperMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('wallpaper_stripes', 4, 1.5),
    roughness: 0.84,
    rimColor: 0xffc688,
    rimStrength: 0.14,
  });
  const brickMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: getTexture('autumn_brick', 2, 2.5),
    roughness: 0.88,
    rimColor: 0xffb474,
    rimStrength: 0.18,
  });
  const trimWoodMat = createPainterlyMaterial({
    color: 0x3b261b,
    textureId: 'wood_floor',
    roughness: 0.72,
  });
  const clapboardMat = createPainterlyMaterial({
    color: 0xd9cdb6,
    textureId: 'plaster_warm',
    roughness: 0.84,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe4bc,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  const wallH = 2.85;

  // North wall (Z = -5.0)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(10.2, wallH, 0.18), wallpaperMat);
  northWall.position.set(-1.0, wallH * 0.5, -5.08);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  group.add(northWall);

  // Brick chimney accent column on North wall
  const brickAccent = new THREE.Mesh(new THREE.BoxGeometry(1.15, wallH, 0.2), brickMat);
  brickAccent.position.set(0.25, wallH * 0.5, -4.96);
  brickAccent.castShadow = true;
  brickAccent.receiveShadow = true;
  group.add(brickAccent);

  // West wall (X = -6.0)
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, 6.7), wallpaperMat);
  westWall.position.set(-6.08, wallH * 0.5, -1.7);
  westWall.castShadow = true;
  westWall.receiveShadow = true;
  group.add(westWall);

  // East wall (X = 4.0)
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, 6.7), wallpaperMat);
  eastWall.position.set(4.08, wallH * 0.5, -1.7);
  eastWall.castShadow = true;
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // Interior dark wood baseboards
  const northBase = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.15, 0.04), trimWoodMat);
  northBase.position.set(-1.0, 0.075, -4.98);
  group.add(northBase);
  for (const bx of [-5.98, 3.98]) {
    const sideBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 6.6), trimWoodMat);
    sideBase.position.set(bx, 0.075, -1.7);
    group.add(sideBase);
  }

  // South wall flanking Open French Doors (Z = 1.6, doorway opening X: -2.1..1.7)
  for (const [wx, ww] of [
    [-4.05, 3.9],
    [2.85, 2.3],
  ] as [number, number][]) {
    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.88, 0.18), wallpaperMat);
    lowerWall.position.set(wx, 0.44, 1.6);
    lowerWall.castShadow = true;
    lowerWall.receiveShadow = true;
    group.add(lowerWall);

    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.42, 0.18), clapboardMat);
    upperWall.position.set(wx, 2.64, 1.6);
    upperWall.castShadow = true;
    group.add(upperWall);

    // Picture window panes letting golden sunlight pour in
    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.55, 1.48), glassMat);
    winPane.position.set(wx, 1.64, 1.6);
    group.add(winPane);

    for (const px of [wx - (ww - 0.45) * 0.5, wx + (ww - 0.45) * 0.5]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.56, 0.2), clapboardMat);
      mullion.position.set(px, 1.66, 1.6);
      mullion.castShadow = true;
      group.add(mullion);
    }
  }

  // French doorway header beam & threshold
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.36, 0.2), clapboardMat);
  doorHeader.position.set(-0.2, 2.67, 1.6);
  doorHeader.castShadow = true;
  group.add(doorHeader);

  // Two tall French door leaves swung wide open onto the porch
  for (const [hingeX, openAngle, dir] of [
    [-2.08, -2.05, 1],
    [1.68, 2.05, -1],
  ] as [number, number, number][]) {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(hingeX, 0, 1.66);
    doorPivot.rotation.y = openAngle;
    group.add(doorPivot);

    const leafW = 0.96;
    const leafH = 2.42;
    const cx = dir * (leafW * 0.5);

    const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.08, leafH, 0.05), clapboardMat);
    stileL.position.set(cx - leafW * 0.46, leafH * 0.5, 0);
    doorPivot.add(stileL);

    const stileR = new THREE.Mesh(new THREE.BoxGeometry(0.08, leafH, 0.05), clapboardMat);
    stileR.position.set(cx + leafW * 0.46, leafH * 0.5, 0);
    doorPivot.add(stileR);

    const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.34, 0.05), clapboardMat);
    bottomRail.position.set(cx, 0.17, 0);
    doorPivot.add(bottomRail);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.05), clapboardMat);
    topRail.position.set(cx, leafH - 0.06, 0);
    doorPivot.add(topRail);

    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.14, leafH - 0.48), glassMat);
    doorGlass.position.set(cx, 1.32, 0);
    doorPivot.add(doorGlass);
  }

  // Open timber ceiling beams (keeps top view unobstructed for follow camera)
  for (const bz of [-4.2, -2.5, -0.8, 0.9]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.14, 0.16), trimWoodMat);
    beam.position.set(-1.0, 2.88, bz);
    beam.castShadow = true;
    group.add(beam);
  }

  // Porch posts, overhang eaves & railings
  const porchEave = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.12, 2.15), trimWoodMat);
  porchEave.position.set(-1.0, 2.86, 2.58);
  porchEave.castShadow = true;
  group.add(porchEave);

  for (const px of [-5.92, -2.14, 1.74, 3.92]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.88, 0.14), clapboardMat);
    post.position.set(px, 1.42, 3.36);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Front porch railings flanking the steps
  for (const [rx, rw] of [
    [-4.03, 3.78],
    [2.83, 2.18],
  ] as [number, number][]) {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.07, 0.1), clapboardMat);
    topBar.position.set(rx, 0.88, 3.36);
    topBar.castShadow = true;
    group.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.05, 0.08), clapboardMat);
    botBar.position.set(rx, 0.14, 3.36);
    group.add(botBar);

    const balusterCount = Math.max(3, Math.floor(rw / 0.28));
    for (let i = 1; i < balusterCount; i += 1) {
      const bx = rx - rw * 0.5 + (i / balusterCount) * rw;
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, 0.036), clapboardMat);
      bal.position.set(bx, 0.51, 3.36);
      bal.castShadow = true;
      group.add(bal);
    }
  }

  // Side porch railings
  for (const sx of [-5.95, 3.95]) {
    const sideTop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 1.75), clapboardMat);
    sideTop.position.set(sx, 0.88, 2.5);
    group.add(sideTop);
    for (let i = 0; i < 5; i += 1) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, 0.036), clapboardMat);
      bal.position.set(sx, 0.51, 1.85 + i * 0.32);
      group.add(bal);
    }
  }

  // Warm diagonal golden-hour sunbeams pouring through open French doors onto porch & bedroom
  const godRayLeft = createGodRayCone({
    color: 0xffd286,
    opacity: 0.16,
    radiusTop: 0.55,
    radiusBottom: 2.35,
    height: 7.4,
  });
  godRayLeft.position.set(-0.95, 2.05, 1.85);
  godRayLeft.rotation.set(-0.96, 0, -0.34);
  group.add(godRayLeft);

  const godRayRight = createGodRayCone({
    color: 0xffc670,
    opacity: 0.14,
    radiusTop: 0.45,
    radiusBottom: 2.0,
    height: 6.8,
  });
  godRayRight.position.set(0.7, 2.0, 1.85);
  godRayRight.rotation.set(-0.98, 0, -0.28);
  group.add(godRayRight);

  // ---------------------------------------------------------------------------
  // 4. Bedroom Furniture & Storytelling Props
  // ---------------------------------------------------------------------------
  // Iron/wood bed
  const bed = createBedroomBed();
  bed.position.set(-4.7, 0, -3.7);
  group.add(bed);

  // Nightstand + Answering Machine (act1_voicemail_phone)
  const { group: nightstandGroup, ledMat: voicemailLedMat } =
    createNightstandAndAnsweringMachine();
  nightstandGroup.position.set(-3.4, 0, -4.58);
  group.add(nightstandGroup);

  // Charcoal "PEOPLE ALWAYS LEAVE" wall mural (act1_sketch_wall)
  const charcoalTex = createCharcoalWallTexture();
  customTextures.push(charcoalTex);
  const charcoalMat = createPainterlyMaterial({
    color: 0xffffff,
    customTexture: charcoalTex,
    roughness: 0.9,
    rimStrength: 0.12,
  });
  const charcoalPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 1.48), charcoalMat);
  charcoalPanel.name = 'CharcoalMuralPanel';
  charcoalPanel.position.set(-1.35, 1.48, -4.96);
  charcoalPanel.receiveShadow = true;
  group.add(charcoalPanel);

  // Desk with sketchbook & lamp (createDeskWithSketchbook) + 1984 Walkman (act1_walkman)
  const desk = createDeskWithSketchbook();
  desk.position.set(1.65, 0, -4.48);
  group.add(desk);

  // Replace boxy procedural desk lamp mesh with real Poly Haven articulated arm lamp + warm amber bulb glow
  const deskLampLight = desk.getObjectByName('lampLight') as THREE.PointLight | undefined;
  if (deskLampLight?.parent) {
    deskLampLight.parent.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.visible = false;
      }
    });
  }

  const deskLampProp = loadGltfProp('desk_lamp_arm_01', {
    targetHeight: 0.44,
    position: [1.21, 0.74, -4.66],
    rotationY: Math.PI - 0.52,
  });
  const deskBulbGlowMat = createEmissiveGlowMaterial(0xffc978, 1.85);
  const deskBulbGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 10),
    deskBulbGlowMat,
  );
  deskBulbGlow.position.set(0, 0.37, -0.088);
  deskLampProp.add(deskBulbGlow);

  const deskBulbHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffb85c,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const deskBulbHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 12, 10),
    deskBulbHaloMat,
  );
  deskBulbHalo.position.set(0, 0.36, -0.088);
  deskLampProp.add(deskBulbHalo);

  const deskAmberBulbLight = trackLight(new THREE.PointLight(0xffb964, 1.05, 3.4, 1.7));
  deskAmberBulbLight.position.set(0, 0.35, -0.09);
  deskLampProp.add(deskAmberBulbLight);
  group.add(deskLampProp);

  // Spray paint bottles clustered near Peyton's charcoal art wall & desk
  const sprayPaintProp = loadGltfProp('spray_paint_bottles', {
    targetHeight: 0.24,
    position: [-0.34, 0, -4.7],
    rotationY: 0.34,
  });
  group.add(sprayPaintProp);

  // Industrial wall lamp mounted by the bedroom porch doorway
  const porchWallLampProp = loadGltfProp('industrial_wall_lamp', {
    targetHeight: 0.34,
    position: [1.76, 2.44, 1.69],
    rotationY: 0,
  });
  const porchWallLampBulbMat = createEmissiveGlowMaterial(0xffc272, 1.5);
  const porchWallLampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 10, 8),
    porchWallLampBulbMat,
  );
  porchWallLampBulb.position.set(0, 0.17, 0.06);
  porchWallLampProp.add(porchWallLampBulb);

  const porchSconceLight = trackLight(new THREE.PointLight(0xffa952, 1.35, 7.2, 1.6));
  porchSconceLight.position.set(0, 0.13, 0.12);
  porchWallLampProp.add(porchSconceLight);
  group.add(porchWallLampProp);

  // Sheer curtains at the open French doors billowing softly in the October breeze
  const frenchDoorCurtains = createFlutteringCurtains([-0.2, 1.24, 1.48], 3.55, 2.28);
  frenchDoorCurtains.group.rotation.y = Math.PI;
  group.add(frenchDoorCurtains.group);

  const walkman = createWalkmanProp();
  walkman.position.set(2.12, 0.742, -4.32);
  walkman.rotation.y = -0.22;
  group.add(walkman);

  // Desk chair with Jude's patched denim jacket (act1_jude_jacket)
  const chairWithJacket = createChairWithJudeJacket();
  chairWithJacket.position.set(2.68, 0, -3.35);
  chairWithJacket.rotation.y = -0.58;
  group.add(chairWithJacket);

  // Turntable credenza + Mom's spinning turntable (act1_turntable)
  const credenzaMat = createPainterlyMaterial({
    color: 0x5c3721,
    textureId: 'wood_floor',
    roughness: 0.68,
  });
  const credenza = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.94), credenzaMat);
  credenza.position.set(3.62, 0.39, -1.75);
  credenza.castShadow = true;
  credenza.receiveShadow = true;
  group.add(credenza);

  const turntable = createTurntable(true);
  turntable.position.set(3.62, 0.78, -1.75);
  turntable.rotation.y = -Math.PI / 2;
  group.add(turntable);
  const turntablePlatter = turntable.getObjectByName('platter');

  // Milk crate of 7-inches (act1_vinyl_crate)
  const vinylCrate = createVinylCrate();
  vinylCrate.position.set(3.62, 0, -0.7);
  vinylCrate.rotation.y = -Math.PI / 2 + 0.08;
  group.add(vinylCrate);

  // Amp stack, electric guitar & Static Room neon-pink flyer (act1_gig_flyer)
  const ampStack = createAmpStack();
  ampStack.position.set(3.55, 0, 0.55);
  ampStack.rotation.y = -Math.PI / 2;
  group.add(ampStack);

  const guitar = createElectricGuitar(0xb8382c);
  guitar.position.set(3.72, 0, 1.15);
  guitar.rotation.set(-0.14, -Math.PI / 2 - 0.25, 0);
  group.add(guitar);

  const gigFlyer = createGigFlyerMesh(customTextures);
  gigFlyer.position.set(3.96, 1.56, 0.55);
  gigFlyer.rotation.y = -Math.PI / 2;
  group.add(gigFlyer);

  // Closet mirror & leather jacket stand (act1_closet_mirror)
  const closetCorner = createClosetMirrorAndJacketStand(customTextures);
  closetCorner.position.set(-5.55, 0, -0.2);
  closetCorner.rotation.y = Math.PI / 2;
  group.add(closetCorner);

  // Band posters (createPosterTexture)
  const posterSpecs: Array<{
    title: string;
    subtitle: string;
    bg: string;
    accent: string;
    pos: [number, number, number];
    rotY: number;
  }> = [
    {
      title: 'VELVET STATIC',
      subtitle: 'OCT 19 // GRAY HARBOR',
      bg: '#231b2b',
      accent: '#e25b3d',
      pos: [-5.96, 1.72, -3.55],
      rotY: Math.PI / 2,
    },
    {
      title: 'HARBOR & PINE',
      subtitle: 'B-SIDE SESSIONS',
      bg: '#1b2836',
      accent: '#e0a448',
      pos: [1.65, 1.78, -4.96],
      rotY: 0,
    },
    {
      title: '91.7 FM STATIC',
      subtitle: 'MIDNIGHT BROADCAST',
      bg: '#2c151d',
      accent: '#d84a62',
      pos: [3.96, 1.74, -2.85],
      rotY: -Math.PI / 2,
    },
  ];
  for (const spec of posterSpecs) {
    const tex = createPosterTexture(spec.title, spec.subtitle, spec.bg, spec.accent);
    customTextures.push(tex);
    const posterMat = createPainterlyMaterial({
      color: 0xffffff,
      customTexture: tex,
      roughness: 0.78,
      rimStrength: 0.14,
    });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.92), posterMat);
    poster.position.set(...spec.pos);
    poster.rotation.y = spec.rotY;
    group.add(poster);
  }

  // Fairy lights strung along North wall & above French doors
  const northFairyLights = createFairyLights(
    [
      new THREE.Vector3(-5.7, 2.55, -4.85),
      new THREE.Vector3(-2.6, 2.5, -4.85),
      new THREE.Vector3(0.5, 2.55, -4.85),
      new THREE.Vector3(3.7, 2.5, -4.85),
    ],
    0xffd17d,
  );
  group.add(northFairyLights);

  const porchFairyLights = createFairyLights(
    [
      new THREE.Vector3(-5.8, 2.65, 3.28),
      new THREE.Vector3(-2.14, 2.62, 3.28),
      new THREE.Vector3(1.74, 2.62, 3.28),
      new THREE.Vector3(3.85, 2.65, 3.28),
    ],
    0xffc76e,
  );
  group.add(porchFairyLights);

  // ---------------------------------------------------------------------------
  // 5. Porch Bench, Intact Vinyl Sleeve vs Broken Vinyl Shards
  // ---------------------------------------------------------------------------
  const porchBench = createBenchOrCrate(1.1, 0.46, 0.44);
  porchBench.position.set(2.85, -0.015, 2.15);
  group.add(porchBench);

  const intactVinylSleeve = createIntactVinylSleeveProp(customTextures);
  intactVinylSleeve.position.set(2.55, 0.425, 2.15);
  group.add(intactVinylSleeve);

  const brokenVinylCluster = createBrokenVinylCluster();
  brokenVinylCluster.position.set(0.62, -0.056, 7.65);
  brokenVinylCluster.visible = false;
  group.add(brokenVinylCluster);

  // ---------------------------------------------------------------------------
  // 6. Driveway: 1963 Mercury Comet, Jude Rig, Mailbox, Streetlamp & Autumn Trees
  // ---------------------------------------------------------------------------
  let disposed = false;

  const mercuryComet = createMercuryComet();
  mercuryComet.position.set(-1.1, -0.058, 9.2);
  mercuryComet.rotation.y = 0.28;
  group.add(mercuryComet);

  // Subtle golden-hour rim/spot highlight framing the 1963 Mercury Comet on the wet asphalt
  const cometRimTarget = new THREE.Object3D();
  cometRimTarget.position.set(-1.05, 0.68, 9.15);
  group.add(cometRimTarget);

  const cometRimSpot = trackLight(
    new THREE.SpotLight(0xffbe6e, 5.2, 13.5, Math.PI * 0.23, 0.78, 1.3),
  );
  cometRimSpot.position.set(-3.8, 3.25, 12.6);
  cometRimSpot.target = cometRimTarget;
  group.add(cometRimSpot);

  const cometAsphaltSheen = trackLight(new THREE.PointLight(0xffa85c, 0.95, 6.5, 1.6));
  cometAsphaltSheen.position.set(-1.25, 1.15, 11.35);
  group.add(cometAsphaltSheen);

  const judeRig = createCharacterRig('jude', { heldProp: 'guitar' });
  judeRig.root.position.set(1.65, -0.058, 8.4);
  judeRig.root.rotation.y = 2.78;
  judeRig.setPose('guitar_play');
  group.add(judeRig.root);

  const mailbox = createDrivewayMailbox(customTextures);
  mailbox.position.set(4.35, -0.068, 11.3);
  group.add(mailbox);

  // Real sculpted vintage streetlamp mounted by the driveway curb
  const streetLampAnchor = new THREE.Group();
  streetLampAnchor.name = 'DrivewayStreetLamp';
  streetLampAnchor.position.set(4.6, -0.06, 14.2);
  group.add(streetLampAnchor);

  // Grounded stone footing collar anchoring post base cleanly into -0.072 lawn
  const lampFootingMat = createPainterlyMaterial({
    color: 0x5c5750,
    textureId: 'concrete_rooftop',
    roughness: 0.9,
  });
  const lampFooting = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.04, 14),
    lampFootingMat,
  );
  lampFooting.position.y = -0.002;
  lampFooting.receiveShadow = true;
  lampFooting.castShadow = true;
  streetLampAnchor.add(lampFooting);

  const streetLampHeadPivot = new THREE.Group();
  streetLampHeadPivot.rotation.y = -Math.PI * 0.45;
  streetLampAnchor.add(streetLampHeadPivot);

  const streetLampLight = trackLight(new THREE.PointLight(0xffb45c, 2.35, 14.5, 1.5));
  streetLampLight.position.set(0, 3.04, 1.05);
  streetLampHeadPivot.add(streetLampLight);

  const streetLampBulbMat = createEmissiveGlowMaterial(0xffd282, 2.1);
  const streetLampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    streetLampBulbMat,
  );
  streetLampBulb.position.set(0, 3.08, 1.05);
  streetLampHeadPivot.add(streetLampBulb);

  const streetLampHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffb85c,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streetLampHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    streetLampHaloMat,
  );
  streetLampHalo.position.set(0, 3.06, 1.05);
  streetLampHeadPivot.add(streetLampHalo);

  void loadRawGlb('./models/street_lamp.glb').then((template) => {
    if (disposed || !template) return;
    const lampMesh = cloneGlbNormalized(template, {
      targetHeight: 3.45,
      rotationY: -Math.PI * 0.45,
      castShadow: true,
      receiveShadow: true,
    });
    streetLampAnchor.add(lampMesh);

    const lampBox = new THREE.Box3().setFromObject(lampMesh);
    if (!lampBox.isEmpty()) {
      const localArmTipZ = 1.08;
      const localBulbY = 3.06;
      streetLampLight.position.set(0, localBulbY, localArmTipZ);
      streetLampBulb.position.set(0, localBulbY + 0.02, localArmTipZ);
      streetLampHalo.position.set(0, localBulbY, localArmTipZ);
    }
  });

  // Autumn trees flanking driveway, yard & ring of 12 background trees framing the sunset road
  const treeSpecs: Array<{ x: number; z: number; seed: number; scale: number }> = [
    // Yard & driveway trees
    { x: -7.5, z: 5.6, seed: 11, scale: 1.05 },
    { x: -7.6, z: 12.6, seed: 23, scale: 1.15 },
    { x: 6.8, z: 5.2, seed: 37, scale: 1.0 },
    { x: 7.0, z: 13.0, seed: 41, scale: 1.12 },
    { x: -11.2, z: 15.6, seed: 53, scale: 1.24 },
    { x: 10.6, z: 15.8, seed: 79, scale: 1.2 },
    // Ring of 12 background trees framing the far side of the neighborhood road (z = 25..36, x = -24..24)
    { x: -24.0, z: 26.8, seed: 101, scale: 1.32 },
    { x: -19.5, z: 31.5, seed: 109, scale: 1.42 },
    { x: -15.0, z: 26.2, seed: 127, scale: 1.26 },
    { x: -10.5, z: 33.4, seed: 139, scale: 1.38 },
    { x: -6.2, z: 27.0, seed: 151, scale: 1.28 },
    { x: -1.8, z: 34.8, seed: 67, scale: 1.45 },
    { x: 2.8, z: 26.5, seed: 163, scale: 1.24 },
    { x: 7.4, z: 32.8, seed: 179, scale: 1.36 },
    { x: 12.2, z: 26.0, seed: 193, scale: 1.28 },
    { x: 16.8, z: 34.2, seed: 211, scale: 1.44 },
    { x: 20.5, z: 27.4, seed: 227, scale: 1.3 },
    { x: 24.0, z: 31.8, seed: 241, scale: 1.38 },
  ];
  const autumnTrees: Array<{ group: THREE.Group; phase: number }> = [];
  for (const t of treeSpecs) {
    const tree = createAutumnTree(t.seed);
    tree.position.set(t.x, -0.074, t.z);
    tree.scale.setScalar(t.scale);
    group.add(tree);
    autumnTrees.push({ group: tree, phase: t.seed * 0.37 });
  }

  // Circling autumn birds high over the sunset driveway & distant passing headlights along road
  const glidingBirds = createGlidingBirds({
    count: 6,
    center: [-0.5, 0, 11.0],
    radius: 10.5,
    height: 11.5,
    color: 0x1e1b24,
    speed: 0.28,
  });
  group.add(glidingBirds.group);

  const distantTraffic = createDistantTrafficHeadlights(21.2, 42);
  distantTraffic.group.position.y = -0.058;
  group.add(distantTraffic.group);

  // Scattered fallen amber/crimson autumn leaves on lawn & driveway (flush with each surface)
  const leafColors = [0xc94a28, 0xd97826, 0xe39e32, 0xa82e22];
  const staticLeafGeo = new THREE.PlaneGeometry(0.14, 0.09);
  staticLeafGeo.rotateX(-Math.PI / 2);
  const staticLeafMats = leafColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.88,
        side: THREE.DoubleSide,
      }),
  );
  for (let i = 0; i < 36; i += 1) {
    const lx = -5.2 + ((i * 1.93) % 10.6);
    const lz = 3.8 + ((i * 2.71) % 10.2);
    const onDriveway = lx >= -4.2 && lx <= 4.0 && lz >= 3.75 && lz <= 17.6;
    const leaf = new THREE.Mesh(staticLeafGeo, staticLeafMats[i % staticLeafMats.length]);
    leaf.position.set(lx, onDriveway ? -0.055 : -0.069, lz);
    leaf.rotation.y = (i * 1.1) % (Math.PI * 2);
    group.add(leaf);
  }

  // Drifting falling autumn leaves in the yard
  const fallingLeaves: LeafParticle[] = [];
  const fallingLeafGeo = new THREE.PlaneGeometry(0.13, 0.08);
  for (let i = 0; i < 16; i += 1) {
    const mesh = new THREE.Mesh(fallingLeafGeo, staticLeafMats[i % staticLeafMats.length]);
    const baseX = -5.4 + ((i * 2.37) % 11.2);
    const baseZ = 4.6 + ((i * 1.83) % 9.2);
    const startY = 2.6 + (i % 4) * 0.65;
    mesh.position.set(baseX, startY, baseZ);
    group.add(mesh);
    fallingLeaves.push({
      mesh,
      baseX,
      baseZ,
      startY,
      speed: 0.34 + (i % 5) * 0.06,
      swayAmp: 0.35 + (i % 3) * 0.12,
      phase: i * 0.77,
    });
  }

  // ---------------------------------------------------------------------------
  // 7. Walkable Bounds & Colliders
  // ---------------------------------------------------------------------------
  const bounds: AABB = {
    minX: -7.0,
    maxX: 6.0,
    minZ: -5.2,
    maxZ: 14.5,
  };

  const colliders: AABB[] = [
    // Bedroom perimeter walls (thin colliders matching 0.18m wall segments for clean camera ray-occlusion)
    { minX: -6.17, maxX: -5.99, minZ: -5.17, maxZ: 1.69 }, // West wall
    { minX: -6.17, maxX: 4.17, minZ: -5.17, maxZ: -4.99 }, // North wall
    { minX: 3.99, maxX: 4.17, minZ: -5.17, maxZ: 1.69 }, // East wall

    // South wall segments flanking the open French doors (X: -2.10..1.70 completely clear & walkable)
    { minX: -6.17, maxX: -2.10, minZ: 1.51, maxZ: 1.69 },
    { minX: 1.70, maxX: 4.17, minZ: 1.51, maxZ: 1.69 },

    // Open French door leaves tucked along porch edges
    { minX: -2.55, maxX: -2.08, minZ: 1.66, maxZ: 2.52 },
    { minX: 1.68, maxX: 2.15, minZ: 1.66, maxZ: 2.52 },

    // Porch railings (steps X: -2.08..1.68 open)
    { minX: -6.15, maxX: -2.08, minZ: 3.28, maxZ: 3.52 },
    { minX: 1.68, maxX: 4.15, minZ: 3.28, maxZ: 3.52 },
    { minX: -6.15, maxX: -5.88, minZ: 1.65, maxZ: 3.52 },
    { minX: 3.88, maxX: 4.15, minZ: 1.65, maxZ: 3.52 },

    // Bedroom furniture
    { minX: -5.5, maxX: -3.9, minZ: -4.85, maxZ: -2.6 }, // Bed
    { minX: -3.75, maxX: -3.05, minZ: -4.9, maxZ: -4.28 }, // Nightstand & answering machine
    { minX: 0.9, maxX: 2.4, minZ: -4.92, maxZ: -4.05 }, // Desk
    { minX: 2.34, maxX: 3.02, minZ: -3.68, maxZ: -3.02 }, // Desk chair & Jude jacket
    { minX: 3.12, maxX: 4.05, minZ: -2.28, maxZ: 1.38 }, // East music corner (turntable, crate, amp, guitar)
    { minX: -6.05, maxX: -5.12, minZ: -1.4, maxZ: 0.72 }, // Closet mirror & leather jacket stand

    // Porch bench
    { minX: 2.28, maxX: 3.42, minZ: 1.85, maxZ: 2.45 },

    // Driveway props
    { minX: -2.65, maxX: 0.45, minZ: 6.75, maxZ: 11.65 }, // 1963 Mercury Comet
    { minX: 1.3, maxX: 2.0, minZ: 8.05, maxZ: 8.75 }, // Jude
    { minX: 4.0, maxX: 4.7, minZ: 10.95, maxZ: 11.65 }, // Driveway mailbox
    { minX: 4.35, maxX: 4.85, minZ: 13.95, maxZ: 14.45 }, // Driveway streetlamp post
  ];

  // ---------------------------------------------------------------------------
  // 8. Hotspots (All 12 Required Act 1 Anchors)
  // ---------------------------------------------------------------------------
  const hotspots: HotspotAnchor[] = [
    {
      id: 'act1_turntable',
      position: { x: 3.45, y: 1.02, z: -1.75 },
      radius: 2.4,
      cameraTarget: { x: 3.62, y: 0.92, z: -1.75 },
    },
    {
      id: 'act1_sketch_wall',
      position: { x: -1.35, y: 1.4, z: -4.65 },
      radius: 2.4,
      cameraTarget: { x: -1.35, y: 1.48, z: -4.96 },
    },
    {
      id: 'act1_walkman',
      position: { x: 2.12, y: 0.9, z: -4.25 },
      radius: 2.3,
      cameraTarget: { x: 2.12, y: 0.78, z: -4.32 },
    },
    {
      id: 'act1_vinyl_crate',
      position: { x: 3.45, y: 0.45, z: -0.7 },
      radius: 2.3,
      cameraTarget: { x: 3.62, y: 0.35, z: -0.7 },
    },
    {
      id: 'act1_voicemail_phone',
      position: { x: -3.4, y: 0.78, z: -4.48 },
      radius: 2.3,
      cameraTarget: { x: -3.4, y: 0.68, z: -4.58 },
    },
    {
      id: 'act1_closet_mirror',
      position: { x: -5.25, y: 1.25, z: -0.2 },
      radius: 2.5,
      cameraTarget: { x: -5.58, y: 1.25, z: -0.2 },
    },
    {
      id: 'act1_gig_flyer',
      position: { x: 3.62, y: 1.52, z: 0.55 },
      radius: 2.4,
      cameraTarget: { x: 3.96, y: 1.56, z: 0.55 },
    },
    {
      id: 'act1_jude_jacket',
      position: { x: 2.68, y: 0.88, z: -3.35 },
      radius: 2.3,
      cameraTarget: { x: 2.68, y: 0.78, z: -3.35 },
    },
    {
      id: 'act1_mailbox',
      position: { x: 4.35, y: 1.05, z: 11.3 },
      radius: 2.5,
      cameraTarget: { x: 4.35, y: 1.0, z: 11.3 },
    },
    {
      id: 'act1_comet_calm',
      position: { x: -0.71, y: 0.92, z: 10.55 },
      radius: 2.8,
      cameraTarget: { x: -0.85, y: 0.86, z: 10.1 },
    },
    {
      id: 'act1_jude_talk',
      position: { x: 1.65, y: 1.38, z: 8.4 },
      radius: 2.7,
      cameraTarget: { x: 1.65, y: 1.42, z: 8.4 },
    },
    {
      id: 'act1_comet_drive',
      position: { x: -1.82, y: 0.92, z: 9.48 },
      radius: 2.8,
      cameraTarget: { x: -1.15, y: 0.86, z: 9.2 },
    },
  ];

  // ---------------------------------------------------------------------------
  // 9. State Application, Per-Frame Update, Moment of Calm & Cleanup
  // ---------------------------------------------------------------------------
  const applyVisualState = (storyState: StoryState): void => {
    const vinylShattered = Boolean(storyState.flags['flag_act1_vinyl_shattered']);
    intactVinylSleeve.visible = !vinylShattered;
    brokenVinylCluster.visible = vinylShattered;

    if (storyState.flags['flag_act1_jude_stage'] === 'shattered' && vinylShattered) {
      judeRig.setPose('emotional_slump');
    } else if (storyState.flags['flag_act1_ready_to_drive']) {
      judeRig.setPose('idle');
    } else {
      judeRig.setPose('guitar_play');
    }
  };

  const judeLookTarget = new THREE.Vector3();

  const update = (dt: number, elapsed: number, storyState: StoryState): void => {
    // Spin Mom's turntable platter
    if (turntablePlatter) {
      turntablePlatter.rotation.y += dt * 1.85;
    }

    // Answering machine red LED: 3 rapid blinks, pause, 3 rapid blinks
    const cycle = elapsed % 3.2;
    const isBlinkWindow =
      (cycle >= 0.0 && cycle < 0.16) ||
      (cycle >= 0.28 && cycle < 0.44) ||
      (cycle >= 0.56 && cycle < 0.72);
    voicemailLedMat.emissiveIntensity = isBlinkWindow ? 2.4 : 0.18;

    // Subtle warm golden-hour flicker on desk lamp and porch sconce
    const lampFlicker = Math.sin(elapsed * 5.2) * 0.05;
    if (deskLampLight) {
      deskLampLight.intensity = 0.65 + lampFlicker * 0.6;
    }
    deskAmberBulbLight.intensity = 1.05 + lampFlicker;
    deskBulbGlowMat.emissiveIntensity = 1.85 + Math.sin(elapsed * 4.4) * 0.12;
    deskBulbHaloMat.opacity = 0.23 + Math.sin(elapsed * 4.4) * 0.03;

    const porchPulse = Math.sin(elapsed * 2.1 + 0.7);
    porchLight.intensity = 1.45 + porchPulse * 0.08;
    porchSconceLight.intensity = 1.35 + porchPulse * 0.1;
    porchWallLampBulbMat.emissiveIntensity = 1.55 + porchPulse * 0.12;
    bedroomSunsetBounce.intensity = 1.15 + Math.sin(elapsed * 0.9) * 0.05;

    const lampBuzz = Math.sin(elapsed * 3.1 + 1.4) * 0.08 + Math.sin(elapsed * 9.7) * 0.03;
    streetLampLight.intensity = 2.35 + lampBuzz;
    streetLampBulbMat.emissiveIntensity = 2.1 + lampBuzz * 0.8;
    streetLampHaloMat.opacity = 0.24 + Math.sin(elapsed * 3.1 + 1.4) * 0.025;

    // Living world updates: billowing French door curtains, circling autumn birds, distant traffic
    frenchDoorCurtains.update(dt, elapsed);
    glidingBirds.update(dt, elapsed);
    distantTraffic.update(dt, elapsed);

    // Subtle gentle wind sway on autumn trees
    for (const treeEntry of autumnTrees) {
      treeEntry.group.rotation.z =
        Math.sin(elapsed * 0.95 + treeEntry.phase) * 0.014 +
        Math.sin(elapsed * 2.15 + treeEntry.phase * 1.7) * 0.006;
      treeEntry.group.rotation.x = Math.cos(elapsed * 0.78 + treeEntry.phase) * 0.009;
    }

    // Gentle drifting autumn leaves
    for (const leaf of fallingLeaves) {
      const fallSpan = leaf.startY + 0.06;
      const yOffset = (elapsed * leaf.speed + leaf.phase) % fallSpan;
      leaf.mesh.position.y = leaf.startY - yOffset;
      leaf.mesh.position.x =
        leaf.baseX + Math.sin(elapsed * 1.15 + leaf.phase) * leaf.swayAmp;
      leaf.mesh.position.z =
        leaf.baseZ + Math.cos(elapsed * 0.9 + leaf.phase) * (leaf.swayAmp * 0.65);
      leaf.mesh.rotation.x = Math.sin(elapsed * 1.8 + leaf.phase) * 0.7;
      leaf.mesh.rotation.z = Math.cos(elapsed * 1.4 + leaf.phase) * 0.6;
    }

    // Update Jude's pose animation, subtle head-tracking & chord-strumming idle life
    if (storyState.flags['flag_act1_jude_stage'] === 'shattered' && storyState.flags['flag_act1_vinyl_shattered']) {
      judeRig.setPose('emotional_slump');
      judeRig.lookTarget = null;
      judeRig.propAnchor.rotation.z = 0;
    } else if (storyState.flags['flag_act1_ready_to_drive']) {
      judeRig.setPose('idle');
      judeLookTarget.set(
        0.1 + Math.sin(elapsed * 0.35) * 1.2,
        1.42 + Math.sin(elapsed * 0.48) * 0.08,
        3.8,
      );
      judeRig.lookTarget = judeLookTarget;
      judeRig.propAnchor.rotation.z = 0;
    } else {
      judeRig.setPose('guitar_play');
      const glanceToFretboard = THREE.MathUtils.smoothstep(Math.sin(elapsed * 0.42), 0.55, 0.95);
      const porchX = 0.2 + Math.sin(elapsed * 0.34) * 1.35;
      const porchY = 1.42 + Math.sin(elapsed * 0.5) * 0.1;
      judeLookTarget.set(
        THREE.MathUtils.lerp(porchX, 1.82, glanceToFretboard),
        THREE.MathUtils.lerp(porchY, 0.95, glanceToFretboard),
        THREE.MathUtils.lerp(3.6, 7.55, glanceToFretboard),
      );
      judeRig.lookTarget = judeLookTarget;
      judeRig.propAnchor.rotation.z = Math.sin(elapsed * 3.8) * 0.035;
    }
    updateCharacterRigAnimation(judeRig, dt, elapsed, 0, 1.3);
  };

  const momentOfCalmCamera = (t: number): { position: Vec3; lookAt: Vec3 } => {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const s = clamped * clamped * (3 - 2 * clamped);
    const inv = 1 - s;

    // Smooth quadratic Bezier arc from Comet hood close-up to wide golden-hour yard vista
    const p0 = { x: 1.75, y: 1.08, z: 12.2 };
    const p1 = { x: -2.4, y: 1.82, z: 13.0 };
    const p2 = { x: -3.8, y: 2.75, z: 11.4 };

    const l0 = { x: -0.85, y: 0.92, z: 10.0 };
    const l1 = { x: -0.4, y: 1.04, z: 8.6 };
    const l2 = { x: 0.0, y: 1.25, z: 5.0 };

    return {
      position: {
        x: inv * inv * p0.x + 2 * inv * s * p1.x + s * s * p2.x,
        y: inv * inv * p0.y + 2 * inv * s * p1.y + s * s * p2.y,
        z: inv * inv * p0.z + 2 * inv * s * p1.z + s * s * p2.z,
      },
      lookAt: {
        x: inv * inv * l0.x + 2 * inv * s * l1.x + s * s * l2.x,
        y: inv * inv * l0.y + 2 * inv * s * l1.y + s * s * l2.y,
        z: inv * inv * l0.z + 2 * inv * s * l1.z + s * s * l2.z,
      },
    };
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    frenchDoorCurtains.dispose();
    glidingBirds.dispose();
    distantTraffic.dispose();
    judeRig.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const sceneLights = new Set<THREE.Light>(lights);

    group.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        sceneLights.add(obj);
      } else if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) materials.add(mat);
        } else if (obj.material) {
          materials.add(obj.material);
        }
      }
    });

    for (const light of sceneLights) {
      light.dispose();
      light.removeFromParent();
    }
    lights.length = 0;
    cometRimTarget.removeFromParent();

    for (const geom of geometries) {
      geom.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
    for (const tex of customTextures) {
      tex.dispose();
    }
    customTextures.length = 0;
  };

  return {
    act: 1,
    group,
    colliders,
    bounds,
    spawnPoint: { x: -0.4, y: 0, z: 0.0 },
    spawnYaw: 0,
    skyPreset: 'golden_hour',
    ambientId: 'autumn_wind',
    defaultTrack: 'october_static',
    hotspots,
    npcRigs: { jude: judeRig },
    update,
    applyVisualState,
    momentOfCalmCamera,
    dispose,
  };
}
