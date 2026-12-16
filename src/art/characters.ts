import * as THREE from 'three';
import type { CharacterId } from '../types/story';
import type { CharacterPose, CharacterRig } from '../types/scene';
import { createFaceTexture, type PainterlyTextureId } from './textures';
import { createPainterlyMaterial } from './shaders';
import {
  cloneGlbNormalized,
  loadRawGlb,
  type LoadedGlbAsset,
} from './modelLoader';

export type HeldPropType = 'guitar' | 'sketchbook' | 'walkman' | 'mic' | 'coffee';

export interface CreateCharacterRigOptions {
  ghost?: boolean;
  heldProp?: HeldPropType;
}

interface MaterialRecord {
  material: THREE.Material;
  baseTransparent: boolean;
  baseOpacity: number;
}

interface CharacterPalette {
  skin: number;
  hair: number;
  hairAccent?: number;
  jacket: number;
  shirt: number;
  shirtAccent?: number;
  pants: number;
  boots: number;
  sole: number;
  rimColor: number;
  rimStrength: number;
  shoulderWidth: number;
  chestDepth: number;
  bootHeight: number;
}

const CHARACTER_PALETTES: Record<CharacterId, CharacterPalette> = {
  peyton: {
    skin: 0xebd0bc,
    hair: 0xd4ae5c,
    hairAccent: 0xb98d3f,
    jacket: 0x1d1a1f,
    shirt: 0x6b1d2b,
    shirtAccent: 0x161418,
    pants: 0x1e2430,
    boots: 0x151317,
    sole: 0x0d0c0f,
    rimColor: 0xdba96e,
    rimStrength: 0.34,
    shoulderWidth: 0.37,
    chestDepth: 0.19,
    bootHeight: 0.14,
  },
  jude: {
    skin: 0xcf9e7e,
    hair: 0x1c1b21,
    hairAccent: 0xe3d5a8,
    jacket: 0x4b6a8c,
    shirt: 0x2c2e34,
    shirtAccent: 0x24262b,
    pants: 0x3b485e,
    boots: 0x28292e,
    sole: 0xd9d2c3,
    rimColor: 0x89a8d6,
    rimStrength: 0.32,
    shoulderWidth: 0.39,
    chestDepth: 0.2,
    bootHeight: 0.08,
  },
  sloane: {
    skin: 0xe2c2b2,
    hair: 0x7d2f21,
    hairAccent: 0x632216,
    jacket: 0xc98d26,
    shirt: 0x222229,
    shirtAccent: 0xb48638,
    pants: 0x1f1e24,
    boots: 0x2b1d19,
    sole: 0x15100e,
    rimColor: 0xe8b96a,
    rimStrength: 0.34,
    shoulderWidth: 0.35,
    chestDepth: 0.18,
    bootHeight: 0.15,
  },
  cole: {
    skin: 0xe0b89c,
    hair: 0x4f5157,
    hairAccent: 0xa6acb3,
    jacket: 0x73472e,
    shirt: 0x8f2424,
    shirtAccent: 0x2b1718,
    pants: 0x3a4d63,
    boots: 0x5e3c23,
    sole: 0x1c1714,
    rimColor: 0xd99b66,
    rimStrength: 0.3,
    shoulderWidth: 0.44,
    chestDepth: 0.225,
    bootHeight: 0.13,
  },
  mara: {
    skin: 0xaa7456,
    hair: 0x1a1d29,
    hairAccent: 0x2a3145,
    jacket: 0x578c96,
    shirt: 0xc2cbd1,
    shirtAccent: 0x6ba0ab,
    pants: 0x323d4a,
    boots: 0x21242b,
    sole: 0x14161b,
    rimColor: 0x84dce8,
    rimStrength: 0.52,
    shoulderWidth: 0.38,
    chestDepth: 0.195,
    bootHeight: 0.11,
  },
  julian: {
    skin: 0xd8b49e,
    hair: 0x17181f,
    hairAccent: 0x4e525c,
    jacket: 0x24262e,
    shirt: 0xd3d7de,
    shirtAccent: 0x191a20,
    pants: 0x1f2128,
    boots: 0x121317,
    sole: 0x0a0b0d,
    rimColor: 0x9aaec7,
    rimStrength: 0.3,
    shoulderWidth: 0.41,
    chestDepth: 0.205,
    bootHeight: 0.08,
  },
  elena: {
    skin: 0xe5cfc6,
    hair: 0xa36438,
    hairAccent: 0xc88d52,
    jacket: 0xe0d5bf,
    shirt: 0x9e7a74,
    shirtAccent: 0x75553b,
    pants: 0x4b433e,
    boots: 0x4e372b,
    sole: 0x241a15,
    rimColor: 0xffc67a,
    rimStrength: 0.58,
    shoulderWidth: 0.36,
    chestDepth: 0.185,
    bootHeight: 0.09,
  },
};

function compensateTexturedColor(
  baseHex: number,
  textureId?: PainterlyTextureId,
): number {
  if (textureId !== 'leather_jacket' && textureId !== 'denim_fabric') {
    return baseHex;
  }

  const base = new THREE.Color(baseHex);
  const ref =
    textureId === 'leather_jacket'
      ? { r: 0.16, g: 0.125, b: 0.135 }
      : { r: 0.24, g: 0.31, b: 0.45 };

  // Compensate for the texture's base value while keeping darks slightly lifted
  // so PBR grain, twill, and specular highlights remain legible.
  let rr = (base.r * 1.18) / ref.r;
  let rg = (base.g * 1.18) / ref.g;
  let rb = (base.b * 1.18) / ref.b;
  const maxChannel = Math.max(rr, rg, rb, 0.001);
  if (maxChannel > 0.96) {
    const scale = 0.96 / maxChannel;
    rr *= scale;
    rg *= scale;
    rb *= scale;
  }

  return new THREE.Color(
    THREE.MathUtils.clamp(rr, 0.12, 1),
    THREE.MathUtils.clamp(rg, 0.12, 1),
    THREE.MathUtils.clamp(rb, 0.12, 1),
  ).getHex();
}

function createMaterialRecorder(
  records: MaterialRecord[],
  defaultRimColor: number,
  defaultRimStrength: number,
) {
  return (opts: {
    color: number;
    roughness?: number;
    metalness?: number;
    rimColor?: number;
    rimStrength?: number;
    textureId?: PainterlyTextureId;
    customTexture?: THREE.Texture;
    transparent?: boolean;
    opacity?: number;
  }): THREE.Material => {
    const baseTransparent = opts.transparent ?? false;
    const baseOpacity = opts.opacity ?? 1;
    const resolvedColor = compensateTexturedColor(opts.color, opts.textureId);
    const material = createPainterlyMaterial({
      color: resolvedColor,
      textureId: opts.textureId,
      customTexture: opts.customTexture,
      roughness: opts.roughness ?? 0.72,
      metalness: opts.metalness,
      rimColor: opts.rimColor ?? defaultRimColor,
      rimStrength: opts.rimStrength ?? defaultRimStrength,
      transparent: baseTransparent,
      opacity: baseOpacity,
    });
    records.push({ material, baseTransparent, baseOpacity });
    return material;
  };
}

type MaterialFactory = ReturnType<typeof createMaterialRecorder>;

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos?: readonly [number, number, number],
  rot?: readonly [number, number, number],
  scale?: readonly [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  parent.add(mesh);
  return mesh;
}

function buildHeadAndHair(
  head: THREE.Group,
  characterId: CharacterId,
  palette: CharacterPalette,
  makeMat: MaterialFactory,
): void {
  const faceTexture = createFaceTexture(characterId);
  const faceMat = makeMat({
    color: 0xffffff,
    customTexture: faceTexture,
    roughness: 0.64,
    rimStrength: palette.rimStrength * 0.85,
  });
  const skinMat = makeMat({
    color: palette.skin,
    roughness: 0.66,
  });
  const hairMat = makeMat({
    color: palette.hair,
    roughness: 0.78,
  });
  const hairAccentMat = makeMat({
    color: palette.hairAccent ?? palette.hair,
    roughness: 0.76,
  });

  // Front face hemisphere (phi 0..PI centers u=0.5 directly forward along +Z)
  addMesh(
    head,
    new THREE.SphereGeometry(0.114, 22, 18, 0, Math.PI),
    faceMat,
    [0, 0.115, 0],
    [0, 0, 0],
    [0.92, 1.07, 0.96],
  );
  // Seamless matching skin back hemisphere
  addMesh(
    head,
    new THREE.SphereGeometry(0.1135, 16, 14, Math.PI, Math.PI),
    skinMat,
    [0, 0.115, 0],
    [0, 0, 0],
    [0.92, 1.07, 0.96],
  );

  // Subtle sculpted nose and ears for 3D side-profile silhouette
  addMesh(
    head,
    new THREE.ConeGeometry(0.017, 0.044, 6),
    skinMat,
    [0, 0.105, 0.108],
    [0.32, 0, 0],
    [0.8, 1, 0.9],
  );
  addMesh(head, new THREE.SphereGeometry(0.022, 10, 8), skinMat, [0.104, 0.11, -0.004], [0, 0, 0], [0.55, 1.15, 0.8]);
  addMesh(head, new THREE.SphereGeometry(0.022, 10, 8), skinMat, [-0.104, 0.11, -0.004], [0, 0, 0], [0.55, 1.15, 0.8]);

  // Articulated eyelids aligned with the painted eyes on createFaceTexture for blinking
  const eyelidColor = new THREE.Color(palette.skin).lerp(new THREE.Color(0x3a2420), 0.12).getHex();
  const eyelidMat = makeMat({
    color: eyelidColor,
    roughness: 0.68,
    rimStrength: palette.rimStrength * 0.65,
  });
  const lashColor = characterId === 'elena' ? 0x241d28 : 0x161116;
  const lashMat = makeMat({
    color: lashColor,
    roughness: 0.72,
    rimStrength: 0.12,
  });
  const lidGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const lashGeo = new THREE.BoxGeometry(0.036, 0.0028, 0.005);

  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? 1 : -1;
    const eyelid = new THREE.Group();
    eyelid.name = side === 'left' ? 'LeftEyelid' : 'RightEyelid';
    eyelid.rotation.order = 'YXZ';
    eyelid.position.set(sign * 0.0475, 0.1575, 0.09);
    eyelid.rotation.set(-0.2, sign * 0.46, 0);
    eyelid.scale.set(1, 0.08, 1);
    eyelid.userData.openScaleY = 0.08;
    eyelid.userData.closedScaleY = 1.08;

    const lidMesh = addMesh(eyelid, lidGeo, eyelidMat, [0, -0.0145, 0.002], undefined, [1.02, 0.72, 0.28]);
    lidMesh.castShadow = false;
    const lashMesh = addMesh(eyelid, lashGeo, lashMat, [0, -0.027, 0.004]);
    lashMesh.castShadow = false;
    head.add(eyelid);
  }

  switch (characterId) {
    case 'peyton': {
      // Messy layered blonde curls (multiple overlapping curl puffs & strands)
      addMesh(head, new THREE.SphereGeometry(0.118, 16, 12), hairMat, [0, 0.145, -0.018], [0, 0, 0], [1.03, 0.96, 1.04]);
      const curlSpecs: Array<{ pos: [number, number, number]; r: number; scale?: [number, number, number]; accent?: boolean }> = [
        { pos: [-0.085, 0.175, 0.045], r: 0.056 },
        { pos: [0.082, 0.172, 0.042], r: 0.054, accent: true },
        { pos: [-0.03, 0.215, 0.032], r: 0.058 },
        { pos: [0.038, 0.21, 0.022], r: 0.055, accent: true },
        { pos: [-0.105, 0.125, -0.01], r: 0.054 },
        { pos: [0.106, 0.122, -0.012], r: 0.052, accent: true },
        { pos: [-0.095, 0.068, -0.032], r: 0.048 },
        { pos: [0.096, 0.072, -0.028], r: 0.047 },
        { pos: [0, 0.155, -0.095], r: 0.068 },
        { pos: [-0.062, 0.095, -0.095], r: 0.058, accent: true },
        { pos: [0.064, 0.095, -0.092], r: 0.056 },
        // Asymmetrical fringe strands framing forehead
        { pos: [-0.048, 0.185, 0.085], r: 0.036, scale: [1.1, 0.85, 0.9] },
        { pos: [0.058, 0.17, 0.082], r: 0.032, scale: [0.95, 1.1, 0.85], accent: true },
      ];
      for (const curl of curlSpecs) {
        addMesh(
          head,
          new THREE.SphereGeometry(curl.r, 12, 10),
          curl.accent ? hairAccentMat : hairMat,
          curl.pos,
          undefined,
          curl.scale,
        );
      }
      break;
    }

    case 'jude': {
      // Tousled dark hair with bleached tips
      addMesh(head, new THREE.SphereGeometry(0.116, 16, 12), hairMat, [0, 0.145, -0.015], [0, 0, 0], [1.0, 0.95, 1.02]);
      const tufts: Array<{ pos: [number, number, number]; rot: [number, number, number]; tip?: boolean }> = [
        { pos: [0, 0.228, 0.02], rot: [0.35, 0, 0.12], tip: true },
        { pos: [-0.055, 0.215, 0.045], rot: [0.48, -0.25, 0.38], tip: true },
        { pos: [0.058, 0.215, 0.04], rot: [0.42, 0.22, -0.34], tip: true },
        { pos: [-0.085, 0.17, 0.02], rot: [0.2, -0.3, 0.65] },
        { pos: [0.088, 0.168, 0.018], rot: [0.2, 0.3, -0.62] },
        { pos: [-0.035, 0.215, -0.045], rot: [-0.45, 0, 0.22], tip: true },
        { pos: [0.045, 0.212, -0.045], rot: [-0.42, 0, -0.24] },
        { pos: [0, 0.14, -0.095], rot: [-0.85, 0, 0] },
      ];
      for (const tuft of tufts) {
        addMesh(head, new THREE.ConeGeometry(0.036, 0.082, 7), hairMat, tuft.pos, tuft.rot);
        if (tuft.tip) {
          addMesh(
            head,
            new THREE.ConeGeometry(0.021, 0.042, 6),
            hairAccentMat,
            [tuft.pos[0], tuft.pos[1] + 0.026, tuft.pos[2] + 0.008],
            tuft.rot,
          );
        }
      }
      break;
    }

    case 'sloane': {
      // Sleek auburn bob haircut with straight bangs
      addMesh(head, new THREE.SphereGeometry(0.12, 18, 14), hairMat, [0, 0.135, -0.015], [0, 0, 0], [1.04, 1.0, 1.04]);
      // Side bob panels framing jawline
      addMesh(head, new THREE.CapsuleGeometry(0.034, 0.12, 6, 10), hairMat, [0.098, 0.085, 0.015], [0.06, 0, -0.14], [0.75, 1, 1.35]);
      addMesh(head, new THREE.CapsuleGeometry(0.034, 0.12, 6, 10), hairMat, [-0.098, 0.085, 0.015], [0.06, 0, 0.14], [0.75, 1, 1.35]);
      // Back bob curtain
      addMesh(head, new THREE.CylinderGeometry(0.112, 0.122, 0.15, 14, 1, false, Math.PI * 0.6, Math.PI * 0.8), hairAccentMat, [0, 0.08, -0.01]);
      // Clean straight bangs
      addMesh(head, new THREE.BoxGeometry(0.148, 0.042, 0.045), hairMat, [0, 0.186, 0.084], [0.22, 0, 0]);
      break;
    }

    case 'cole': {
      // Weathered salt-and-pepper hair & full beard
      addMesh(head, new THREE.SphereGeometry(0.117, 16, 12), hairMat, [0, 0.145, -0.018], [0, 0, 0], [1.02, 0.94, 1.02]);
      // Silver-grey temple streaks & top wave
      addMesh(head, new THREE.BoxGeometry(0.12, 0.042, 0.085), hairAccentMat, [0, 0.212, 0.025], [-0.15, 0, 0]);
      addMesh(head, new THREE.BoxGeometry(0.03, 0.068, 0.06), hairAccentMat, [0.095, 0.132, 0.012]);
      addMesh(head, new THREE.BoxGeometry(0.03, 0.068, 0.06), hairAccentMat, [-0.095, 0.132, 0.012]);
      // Salt-and-pepper beard & mustache
      addMesh(head, new THREE.SphereGeometry(0.092, 14, 10), hairMat, [0, 0.042, 0.034], [0.15, 0, 0], [0.95, 0.92, 0.88]);
      addMesh(head, new THREE.SphereGeometry(0.068, 12, 8), hairAccentMat, [0, 0.022, 0.048], [0.15, 0, 0], [0.88, 0.82, 0.72]);
      addMesh(head, new THREE.BoxGeometry(0.072, 0.02, 0.032), hairAccentMat, [0, 0.068, 0.096], [0.1, 0, 0]);
      break;
    }

    case 'mara': {
      // Long wavy dark hair cascading past shoulders
      addMesh(head, new THREE.SphereGeometry(0.118, 16, 12), hairMat, [0, 0.138, -0.018], [0, 0, 0], [1.02, 1.0, 1.03]);
      // Cascading back waves (note: extends slightly below neck in head space for dramatic flow)
      addMesh(head, new THREE.CapsuleGeometry(0.082, 0.21, 8, 12), hairMat, [0, 0.015, -0.082], [0.16, 0, 0], [1.22, 1, 0.58]);
      addMesh(head, new THREE.CapsuleGeometry(0.042, 0.2, 6, 10), hairAccentMat, [0.084, 0.01, -0.025], [0.08, 0, -0.14], [0.85, 1, 0.9]);
      addMesh(head, new THREE.CapsuleGeometry(0.042, 0.2, 6, 10), hairAccentMat, [-0.084, 0.01, -0.025], [0.08, 0, 0.14], [0.85, 1, 0.9]);
      // Soft parted fringe
      addMesh(head, new THREE.CapsuleGeometry(0.025, 0.08, 6, 8), hairMat, [-0.048, 0.175, 0.078], [0.25, 0, 0.52]);
      addMesh(head, new THREE.CapsuleGeometry(0.025, 0.08, 6, 8), hairMat, [0.048, 0.175, 0.078], [0.25, 0, -0.52]);
      break;
    }

    case 'julian': {
      // Slicked-back dark hair with subtle silver temple glint
      addMesh(head, new THREE.SphereGeometry(0.116, 16, 12), hairMat, [0, 0.142, -0.022], [-0.14, 0, 0], [0.97, 0.98, 1.06]);
      addMesh(head, new THREE.BoxGeometry(0.125, 0.045, 0.135), hairMat, [0, 0.205, -0.012], [-0.18, 0, 0]);
      // Crisp swept temples
      addMesh(head, new THREE.BoxGeometry(0.022, 0.056, 0.068), hairAccentMat, [0.095, 0.13, -0.008], [-0.1, 0, 0]);
      addMesh(head, new THREE.BoxGeometry(0.022, 0.056, 0.068), hairAccentMat, [-0.095, 0.13, -0.008], [-0.1, 0, 0]);
      break;
    }

    case 'elena': {
      // Warm auburn-blonde updo/waves with softly pinned chignon bun
      addMesh(head, new THREE.SphereGeometry(0.117, 16, 12), hairMat, [0, 0.142, -0.015], [0, 0, 0], [1.02, 0.98, 1.02]);
      // Soft chignon bun at back
      addMesh(head, new THREE.SphereGeometry(0.062, 14, 12), hairAccentMat, [0, 0.125, -0.118], [0, 0, 0], [1.05, 0.95, 0.85]);
      // Framing side waves
      addMesh(head, new THREE.CapsuleGeometry(0.028, 0.09, 6, 8), hairAccentMat, [0.075, 0.155, 0.058], [0.2, 0, -0.45]);
      addMesh(head, new THREE.CapsuleGeometry(0.028, 0.09, 6, 8), hairAccentMat, [-0.075, 0.155, 0.058], [0.2, 0, 0.45]);
      break;
    }
  }
}

function buildOutfitDetails(
  characterId: CharacterId,
  palette: CharacterPalette,
  hips: THREE.Group,
  torso: THREE.Group,
  leftArm: THREE.Group,
  rightArm: THREE.Group,
  leftElbow: THREE.Group,
  rightElbow: THREE.Group,
  makeMat: MaterialFactory,
): void {
  const jacketTexture: PainterlyTextureId | undefined =
    characterId === 'peyton' || characterId === 'cole' || characterId === 'julian'
      ? 'leather_jacket'
      : characterId === 'jude' || characterId === 'mara'
        ? 'denim_fabric'
        : undefined;
  const jacketRoughness =
    jacketTexture === 'leather_jacket' ? (characterId === 'julian' ? 0.64 : 0.58) : 0.84;
  const jacketMetalness = jacketTexture === 'leather_jacket' ? 0.08 : 0.04;
  const jacketMat = makeMat({
    color: palette.jacket,
    textureId: jacketTexture,
    roughness: jacketRoughness,
    metalness: jacketMetalness,
  });
  const shirtMat = makeMat({ color: palette.shirt, roughness: 0.82 });
  const accentMat = makeMat({ color: palette.shirtAccent ?? palette.jacket, roughness: 0.75 });
  const silverMat = makeMat({ color: 0xcbd2db, roughness: 0.32, metalness: 0.35, rimStrength: 0.45 });

  const chestW = palette.shoulderWidth;
  const chestD = palette.chestDepth;

  // Base inner shirt front visible down center chest
  addMesh(torso, new THREE.BoxGeometry(chestW * 0.44, 0.39, chestD * 0.86), shirtMat, [0, 0.255, 0.018]);

  // Open outer jacket / vest / cardigan left & right panels
  const sidePanelW = chestW * 0.31;
  const sideOffsetX = chestW * 0.345;
  addMesh(torso, new THREE.BoxGeometry(sidePanelW, 0.42, chestD * 0.98), jacketMat, [sideOffsetX, 0.245, 0.004]);
  addMesh(torso, new THREE.BoxGeometry(sidePanelW, 0.42, chestD * 0.98), jacketMat, [-sideOffsetX, 0.245, 0.004]);
  // Jacket back panel
  addMesh(torso, new THREE.BoxGeometry(chestW * 0.96, 0.43, chestD * 0.48), jacketMat, [0, 0.245, -chestD * 0.28]);

  // Character-specific torso/limb silhouette details
  switch (characterId) {
    case 'peyton': {
      // Wide leather jacket notched collar / lapels
      addMesh(torso, new THREE.BoxGeometry(0.068, 0.16, 0.032), jacketMat, [0.095, 0.37, 0.098], [0, 0, -0.26]);
      addMesh(torso, new THREE.BoxGeometry(0.068, 0.16, 0.032), jacketMat, [-0.095, 0.37, 0.098], [0, 0, 0.26]);
      // Silver jacket zipper & shoulder studs
      addMesh(torso, new THREE.BoxGeometry(0.012, 0.24, 0.012), silverMat, [-0.062, 0.22, 0.103], [0, 0, -0.05]);
      // Burgundy / black horizontal shirt stripes across chest
      for (let i = 0; i < 4; i++) {
        addMesh(torso, new THREE.BoxGeometry(chestW * 0.42, 0.022, 0.018), accentMat, [0, 0.13 + i * 0.072, 0.096]);
      }
      break;
    }

    case 'jude': {
      // Charcoal hoodie hood draped behind neck
      addMesh(torso, new THREE.TorusGeometry(0.092, 0.034, 8, 16, Math.PI * 1.25), shirtMat, [0, 0.455, -0.035], [1.15, 0, Math.PI * 0.87]);
      // Contrasting patches on denim vest
      const patchRed = makeMat({ color: 0x913b31, roughness: 0.85 });
      const patchTan = makeMat({ color: 0xb89b5a, roughness: 0.85 });
      const patchGreen = makeMat({ color: 0x3b5e4c, roughness: 0.85 });
      addMesh(torso, new THREE.BoxGeometry(0.055, 0.042, 0.012), patchRed, [0.125, 0.31, 0.104], [0, 0, 0.08]);
      addMesh(torso, new THREE.BoxGeometry(0.048, 0.048, 0.012), patchTan, [-0.125, 0.18, 0.104], [0, 0, -0.1]);
      addMesh(torso, new THREE.BoxGeometry(0.078, 0.065, 0.012), patchGreen, [0.05, 0.29, -0.105], [0, 0, 0.05]);
      // Diagonal bass/guitar strap across chest (left shoulder +X to right hip -X)
      const strapMat = makeMat({ color: 0x261e1c, textureId: 'leather_jacket', roughness: 0.58 });
      addMesh(torso, new THREE.BoxGeometry(0.046, 0.56, 0.016), strapMat, [0, 0.24, 0.108], [0, 0, -0.58]);
      addMesh(torso, new THREE.BoxGeometry(0.046, 0.56, 0.016), strapMat, [0, 0.24, -0.106], [0, 0, 0.58]);
      addMesh(torso, new THREE.BoxGeometry(0.054, 0.028, 0.022), silverMat, [0.075, 0.34, 0.114], [0, 0, -0.58]);
      break;
    }

    case 'sloane': {
      // Mustard cardigan soft shawl collar + small dark buttons
      addMesh(torso, new THREE.BoxGeometry(0.045, 0.34, 0.024), jacketMat, [0.072, 0.27, 0.095], [0, 0, -0.08]);
      addMesh(torso, new THREE.BoxGeometry(0.045, 0.34, 0.024), jacketMat, [-0.072, 0.27, 0.095], [0, 0, 0.08]);
      // Chunky retro studio headphones resting around neck
      const hpBandMat = makeMat({ color: 0x24262c, textureId: 'leather_jacket', roughness: 0.52 });
      const hpCopperMat = makeMat({ color: 0xb8844c, roughness: 0.42 });
      addMesh(torso, new THREE.TorusGeometry(0.092, 0.014, 8, 18, Math.PI * 1.2), hpBandMat, [0, 0.46, 0.005], [1.35, 0, Math.PI * 0.9]);
      addMesh(torso, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 14), hpBandMat, [0.092, 0.42, 0.078], [0.3, 0.35, Math.PI / 2]);
      addMesh(torso, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 14), hpBandMat, [-0.092, 0.42, 0.078], [0.3, -0.35, Math.PI / 2]);
      addMesh(torso, new THREE.CylinderGeometry(0.026, 0.026, 0.032, 12), hpCopperMat, [0.092, 0.42, 0.078], [0.3, 0.35, Math.PI / 2]);
      addMesh(torso, new THREE.CylinderGeometry(0.026, 0.026, 0.032, 12), hpCopperMat, [-0.092, 0.42, 0.078], [0.3, -0.35, Math.PI / 2]);
      // Plaid pleated skirt attached to hips
      const skirtMat = makeMat({ color: 0x5c232b, roughness: 0.82 });
      addMesh(hips, new THREE.CylinderGeometry(0.145, 0.205, 0.31, 16), skirtMat, [0, -0.10, 0]);
      addMesh(hips, new THREE.CylinderGeometry(0.175, 0.19, 0.025, 16), accentMat, [0, -0.19, 0]);
      addMesh(hips, new THREE.CylinderGeometry(0.16, 0.172, 0.018, 16), shirtMat, [0, -0.11, 0]);
      break;
    }

    case 'cole': {
      // Red flannel plaid cross-bands & rolled-up sleeve cuffs
      addMesh(torso, new THREE.BoxGeometry(chestW * 0.45, 0.024, chestD * 0.9), accentMat, [0, 0.33, 0.019]);
      addMesh(torso, new THREE.BoxGeometry(chestW * 0.45, 0.024, chestD * 0.9), accentMat, [0, 0.19, 0.019]);
      // Leather vest pockets
      addMesh(torso, new THREE.BoxGeometry(0.075, 0.075, 0.016), jacketMat, [0.135, 0.16, 0.116]);
      addMesh(torso, new THREE.BoxGeometry(0.075, 0.075, 0.016), jacketMat, [-0.135, 0.16, 0.116]);
      // Rolled flannel cuffs at elbows
      addMesh(leftElbow, new THREE.CylinderGeometry(0.049, 0.047, 0.048, 10), shirtMat, [0, -0.01, 0]);
      addMesh(rightElbow, new THREE.CylinderGeometry(0.049, 0.047, 0.048, 10), shirtMat, [0, -0.01, 0]);
      // Vest collar
      addMesh(torso, new THREE.BoxGeometry(0.055, 0.11, 0.03), jacketMat, [0.105, 0.40, 0.105], [0, 0, -0.22]);
      addMesh(torso, new THREE.BoxGeometry(0.055, 0.11, 0.03), jacketMat, [-0.105, 0.40, 0.105], [0, 0, 0.22]);
      break;
    }

    case 'mara': {
      // Oversized faded teal denim jacket drop-shoulders & wide collar
      addMesh(torso, new THREE.BoxGeometry(chestW * 1.08, 0.09, chestD * 1.08), jacketMat, [0, 0.40, 0]);
      addMesh(torso, new THREE.BoxGeometry(0.07, 0.13, 0.032), accentMat, [0.09, 0.38, 0.098], [0, 0, -0.24]);
      addMesh(torso, new THREE.BoxGeometry(0.07, 0.13, 0.032), accentMat, [-0.09, 0.38, 0.098], [0, 0, 0.24]);
      // Slightly baggy lower hem
      addMesh(hips, new THREE.BoxGeometry(chestW * 0.98, 0.12, chestD * 0.96), jacketMat, [0, 0.04, 0]);
      break;
    }

    case 'julian': {
      // Sharp charcoal trench coat lapels, tie, long coat skirt, silver lapel pin & watch
      addMesh(torso, new THREE.BoxGeometry(0.034, 0.29, 0.018), accentMat, [0, 0.28, 0.098]);
      addMesh(torso, new THREE.BoxGeometry(0.068, 0.20, 0.03), jacketMat, [0.088, 0.36, 0.104], [0, 0, -0.24]);
      addMesh(torso, new THREE.BoxGeometry(0.068, 0.20, 0.03), jacketMat, [-0.088, 0.36, 0.104], [0, 0, 0.24]);
      // High collar back
      addMesh(torso, new THREE.CylinderGeometry(0.086, 0.092, 0.075, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9), jacketMat, [0, 0.48, -0.015]);
      // Belt & buckle
      const beltMat = makeMat({ color: 0x191a20, textureId: 'leather_jacket', roughness: 0.54, metalness: 0.08 });
      addMesh(torso, new THREE.BoxGeometry(chestW * 1.02, 0.042, chestD * 1.08), beltMat, [0, 0.06, 0]);
      addMesh(torso, new THREE.BoxGeometry(0.045, 0.048, 0.016), silverMat, [0, 0.06, 0.112]);
      // Long trench coat skirt extending over hips/thighs
      addMesh(hips, new THREE.CylinderGeometry(0.16, 0.20, 0.38, 14, 1, false, Math.PI * 0.18, Math.PI * 1.64), jacketMat, [0, -0.14, -0.01]);
      // Silver lapel pin on left lapel
      addMesh(torso, new THREE.CylinderGeometry(0.013, 0.013, 0.012, 10), silverMat, [0.095, 0.35, 0.122], [Math.PI / 2, 0, 0]);
      // Silver wristwatch on left wrist
      addMesh(leftElbow, new THREE.CylinderGeometry(0.041, 0.041, 0.022, 12), silverMat, [0, -0.205, 0]);
      addMesh(leftElbow, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12), silverMat, [0, -0.205, 0.036], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'elena': {
      // Vintage cream cardigan placket & warm wooden buttons
      addMesh(torso, new THREE.BoxGeometry(0.044, 0.36, 0.022), jacketMat, [0.065, 0.26, 0.094], [0, 0, -0.06]);
      addMesh(torso, new THREE.BoxGeometry(0.044, 0.36, 0.022), jacketMat, [-0.065, 0.26, 0.094], [0, 0, 0.06]);
      for (let i = 0; i < 4; i++) {
        addMesh(torso, new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8), accentMat, [0.056, 0.12 + i * 0.075, 0.106], [Math.PI / 2, 0, 0]);
      }
      // Subtle knee-length vintage skirt drape
      addMesh(hips, new THREE.CylinderGeometry(0.142, 0.185, 0.36, 14), makeMat({ color: palette.pants, roughness: 0.85 }), [0, -0.12, 0]);
      break;
    }
  }

  // Keep references to arms cleanly used even when only elbows are adorned
  void leftArm;
  void rightArm;
}

function buildArm(
  side: 'left' | 'right',
  characterId: CharacterId,
  palette: CharacterPalette,
  shoulderX: number,
  makeMat: MaterialFactory,
): { arm: THREE.Group; elbow: THREE.Group } {
  const arm = new THREE.Group();
  arm.name = side === 'left' ? 'LeftArm' : 'RightArm';
  arm.position.set(shoulderX, 0.415, 0);

  const elbow = new THREE.Group();
  elbow.name = side === 'left' ? 'LeftElbow' : 'RightElbow';
  elbow.position.set(0, -0.245, 0);
  arm.add(elbow);

  const isSleevelessVest = characterId === 'jude' || characterId === 'cole';
  const sleeveTexture: PainterlyTextureId | undefined =
    characterId === 'peyton' || characterId === 'julian'
      ? 'leather_jacket'
      : characterId === 'mara'
        ? 'denim_fabric'
        : undefined;
  const sleeveRoughness = sleeveTexture === 'leather_jacket' ? (characterId === 'julian' ? 0.64 : 0.58) : 0.82;
  const upperSleeveMat = makeMat({
    color: isSleevelessVest ? palette.shirt : palette.jacket,
    textureId: isSleevelessVest ? undefined : sleeveTexture,
    roughness: sleeveRoughness,
    metalness: sleeveTexture === 'leather_jacket' ? 0.08 : 0.04,
  });
  const forearmMat = makeMat({
    color:
      characterId === 'cole'
        ? palette.skin // Rolled sleeves exposing weathered forearms
        : characterId === 'jude'
          ? palette.shirt
          : palette.jacket,
    textureId: characterId === 'cole' || characterId === 'jude' ? undefined : sleeveTexture,
    roughness: characterId === 'cole' ? 0.66 : sleeveRoughness,
    metalness: characterId !== 'cole' && characterId !== 'jude' && sleeveTexture === 'leather_jacket' ? 0.08 : 0.04,
  });
  const skinMat = makeMat({ color: palette.skin, roughness: 0.66 });

  const armRadiusScale = characterId === 'cole' ? 1.14 : characterId === 'mara' ? 1.12 : 1.0;

  // Shoulder cap & upper arm
  addMesh(arm, new THREE.SphereGeometry(0.048 * armRadiusScale, 10, 8), upperSleeveMat, [0, 0, 0]);
  addMesh(
    arm,
    new THREE.CylinderGeometry(0.046 * armRadiusScale, 0.04 * armRadiusScale, 0.245, 10),
    upperSleeveMat,
    [0, -0.122, 0],
  );

  // Elbow cap & forearm
  addMesh(elbow, new THREE.SphereGeometry(0.04 * armRadiusScale, 10, 8), forearmMat, [0, 0, 0]);
  addMesh(
    elbow,
    new THREE.CylinderGeometry(0.039 * armRadiusScale, 0.033 * armRadiusScale, 0.225, 10),
    forearmMat,
    [0, -0.112, 0],
  );

  // Hand
  addMesh(
    elbow,
    new THREE.BoxGeometry(0.046, 0.075, 0.056),
    skinMat,
    [0, -0.252, 0.01],
    [0.08, 0, 0],
  );

  return { arm, elbow };
}

function getPantsTexture(characterId: CharacterId): PainterlyTextureId | undefined {
  return characterId === 'peyton' ||
    characterId === 'jude' ||
    characterId === 'cole' ||
    characterId === 'mara' ||
    characterId === 'sloane' ||
    characterId === 'julian'
    ? 'denim_fabric'
    : undefined;
}

function buildLeg(
  side: 'left' | 'right',
  characterId: CharacterId,
  palette: CharacterPalette,
  hipX: number,
  makeMat: MaterialFactory,
): { leg: THREE.Group; knee: THREE.Group } {
  const leg = new THREE.Group();
  leg.name = side === 'left' ? 'LeftLeg' : 'RightLeg';
  leg.position.set(hipX, 0, 0);

  const knee = new THREE.Group();
  knee.name = side === 'left' ? 'LeftKnee' : 'RightKnee';
  knee.position.set(0, -0.43, 0);
  leg.add(knee);

  const pantsTexture = getPantsTexture(characterId);
  const pantsMat = makeMat({ color: palette.pants, textureId: pantsTexture, roughness: 0.85 });
  const bootMat = makeMat({
    color: palette.boots,
    textureId: 'leather_jacket',
    roughness: characterId === 'julian' ? 0.5 : 0.6,
    metalness: 0.08,
  });
  const soleMat = makeMat({ color: palette.sole, roughness: 0.88 });

  const thighR = characterId === 'cole' ? 0.072 : 0.064;

  // Thigh (0 down to -0.43)
  addMesh(leg, new THREE.CylinderGeometry(thighR, thighR * 0.82, 0.43, 12), pantsMat, [0, -0.215, 0]);
  // Knee sphere
  addMesh(knee, new THREE.SphereGeometry(thighR * 0.8, 10, 8), pantsMat, [0, 0, 0]);

  // Shin from 0 down to -(0.47 - bootHeight)
  const lowerLen = 0.47 - palette.bootHeight;
  addMesh(
    knee,
    new THREE.CylinderGeometry(thighR * 0.8, thighR * 0.68, lowerLen, 12),
    pantsMat,
    [0, -lowerLen * 0.5, 0],
  );

  // Boot shaft + foot + sole (bottom exact at y = -0.47 in knee space -> -0.90 in hips space -> 0.00 world)
  const bootTopY = -lowerLen;
  const soleH = 0.026;
  const shaftH = Math.max(0.02, palette.bootHeight - 0.055);
  addMesh(
    knee,
    new THREE.CylinderGeometry(thighR * 0.76, thighR * 0.74, shaftH, 12),
    bootMat,
    [0, bootTopY - shaftH * 0.5, 0],
  );
  // Foot body
  addMesh(
    knee,
    new THREE.BoxGeometry(0.095, 0.052, 0.21),
    bootMat,
    [0, -0.47 + soleH + 0.026, 0.035],
  );
  // Sole resting on y = -0.47
  addMesh(
    knee,
    new THREE.BoxGeometry(0.102, soleH, 0.22),
    soleMat,
    [0, -0.47 + soleH * 0.5, 0.035],
  );

  // Combat boot lace bars for Peyton
  if (characterId === 'peyton') {
    const laceMat = makeMat({ color: 0x3b353c, roughness: 0.65 });
    for (let i = 0; i < 3; i++) {
      addMesh(knee, new THREE.BoxGeometry(0.048, 0.008, 0.016), laceMat, [0, -0.37 - i * 0.022, 0.046]);
    }
  }

  return { leg, knee };
}

function buildHeldProp(
  propAnchor: THREE.Group,
  propType: HeldPropType,
  makeMat: MaterialFactory,
): void {
  switch (propType) {
    case 'guitar': {
      const guitarGroup = new THREE.Group();
      guitarGroup.name = 'HeldGuitar';
      // Oriented so when right arm is in guitar_play or relaxed hold, guitar sits naturally
      guitarGroup.position.set(0.14, 0.06, 0.07);
      guitarGroup.rotation.set(0.15, 0.12, -0.52);

      const bodyMat = makeMat({ color: 0x6b221e, roughness: 0.42, rimStrength: 0.4 });
      const pickguardMat = makeMat({ color: 0xe6dcc8, roughness: 0.5 });
      const neckMat = makeMat({ color: 0x2a1d17, roughness: 0.65 });
      const hardwareMat = makeMat({ color: 0xc8cfd8, roughness: 0.3 });

      // Lower & upper bouts
      addMesh(guitarGroup, new THREE.CylinderGeometry(0.145, 0.145, 0.052, 16), bodyMat, [0, -0.05, 0], [Math.PI / 2, 0, 0], [1.0, 1.0, 1.12]);
      addMesh(guitarGroup, new THREE.CylinderGeometry(0.11, 0.11, 0.052, 16), bodyMat, [0, 0.11, 0], [Math.PI / 2, 0, 0], [1.0, 1.0, 1.06]);
      addMesh(guitarGroup, new THREE.BoxGeometry(0.13, 0.09, 0.03), pickguardMat, [0.03, 0.02, 0.018]);
      addMesh(guitarGroup, new THREE.BoxGeometry(0.07, 0.028, 0.016), hardwareMat, [0, -0.06, 0.03]);
      // Neck & headstock
      addMesh(guitarGroup, new THREE.BoxGeometry(0.042, 0.48, 0.024), neckMat, [0, 0.40, 0.008]);
      addMesh(guitarGroup, new THREE.BoxGeometry(0.064, 0.12, 0.024), bodyMat, [0.008, 0.69, 0.008], [0, 0, -0.08]);
      propAnchor.add(guitarGroup);
      break;
    }

    case 'sketchbook': {
      const coverMat = makeMat({ color: 0x2f343d, roughness: 0.82 });
      const pagesMat = makeMat({ color: 0xebe3cf, textureId: 'notebook_paper', roughness: 0.9 });
      const pencilMat = makeMat({ color: 0xc28a3a, roughness: 0.6 });
      const book = new THREE.Group();
      book.name = 'HeldSketchbook';
      book.rotation.set(0.35, 0.25, 0.15);
      addMesh(book, new THREE.BoxGeometry(0.20, 0.26, 0.022), coverMat, [0, 0, 0]);
      addMesh(book, new THREE.BoxGeometry(0.188, 0.246, 0.016), pagesMat, [0.004, 0, 0]);
      addMesh(book, new THREE.CylinderGeometry(0.005, 0.005, 0.17, 6), pencilMat, [0.06, 0.02, 0.016], [0, 0, 0.22]);
      propAnchor.add(book);
      break;
    }

    case 'walkman': {
      const casingMat = makeMat({ color: 0x455263, roughness: 0.44, rimStrength: 0.45 });
      const windowMat = makeMat({ color: 0x16191f, roughness: 0.25 });
      const buttonMat = makeMat({ color: 0xd96b27, roughness: 0.5 });
      const tapeMat = makeMat({ color: 0xc8ccd4, roughness: 0.4 });
      const walkman = new THREE.Group();
      walkman.name = 'HeldWalkman';
      walkman.rotation.set(-0.35, 0.2, 0.12);
      addMesh(walkman, new THREE.BoxGeometry(0.088, 0.122, 0.032), casingMat, [0, 0, 0]);
      addMesh(walkman, new THREE.BoxGeometry(0.056, 0.072, 0.008), windowMat, [0, 0.008, 0.016]);
      addMesh(walkman, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10), tapeMat, [0, 0.024, 0.018], [Math.PI / 2, 0, 0]);
      addMesh(walkman, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10), tapeMat, [0, -0.012, 0.018], [Math.PI / 2, 0, 0]);
      addMesh(walkman, new THREE.BoxGeometry(0.012, 0.024, 0.012), buttonMat, [0.048, 0.032, 0]);
      propAnchor.add(walkman);
      break;
    }

    case 'mic': {
      const handleMat = makeMat({ color: 0x202226, roughness: 0.48 });
      const grilleMat = makeMat({ color: 0xbac2cc, roughness: 0.35, rimStrength: 0.42 });
      const mic = new THREE.Group();
      mic.name = 'HeldMic';
      mic.rotation.set(-0.85, 0, 0);
      addMesh(mic, new THREE.CylinderGeometry(0.018, 0.013, 0.15, 10), handleMat, [0, 0.02, 0]);
      addMesh(mic, new THREE.SphereGeometry(0.028, 12, 10), grilleMat, [0, 0.112, 0]);
      addMesh(mic, new THREE.CylinderGeometry(0.021, 0.021, 0.014, 10), grilleMat, [0, 0.092, 0]);
      propAnchor.add(mic);
      break;
    }

    case 'coffee': {
      const cupMat = makeMat({ color: 0xe3dac9, roughness: 0.72 });
      const lidMat = makeMat({ color: 0x25211f, roughness: 0.55 });
      const sleeveMat = makeMat({ color: 0x8f6642, roughness: 0.85 });
      const cup = new THREE.Group();
      cup.name = 'HeldCoffee';
      cup.rotation.set(0.1, 0, 0);
      addMesh(cup, new THREE.CylinderGeometry(0.04, 0.03, 0.11, 12), cupMat, [0, 0.01, 0]);
      addMesh(cup, new THREE.CylinderGeometry(0.038, 0.034, 0.048, 12), sleeveMat, [0, 0.005, 0]);
      addMesh(cup, new THREE.CylinderGeometry(0.043, 0.042, 0.018, 12), lidMat, [0, 0.068, 0]);
      propAnchor.add(cup);
      break;
    }
  }
}

interface RealCharacterSpec {
  url: string;
  animUrl?: string;
  filterPositionTracks?: boolean;
  targetHeight: number;
  kind: 'mixamo' | 'cesium';
  recolor?: Record<string, number>;
  tintAll?: number;
  rimColor: number;
  rimStrength: number;
  emissiveColor?: number;
  emissiveIntensity?: number;
}

const REAL_CHARACTER_SPECS: Record<CharacterId, RealCharacterSpec> = {
  peyton: {
    url: './models/char_hvgirl.glb',
    targetHeight: 1.67,
    kind: 'mixamo',
    recolor: {
      hair: 0xd4ae5c,
      'T-shirt': 0x5e1824,
      short: 0x1c202a,
      belt: 0x1c202a,
      brown: 0x151317,
    },
    rimColor: 0xdba96e,
    rimStrength: 0.36,
  },
  sloane: {
    url: './models/char_hvgirl.glb',
    targetHeight: 1.69,
    kind: 'mixamo',
    recolor: {
      hair: 0x7a2c1e,
      'T-shirt': 0xc28422,
      short: 0x1d1d24,
    },
    rimColor: 0xe8b96a,
    rimStrength: 0.34,
  },
  elena: {
    url: './models/char_hvgirl.glb',
    targetHeight: 1.68,
    kind: 'mixamo',
    recolor: {
      hair: 0xa86a3a,
      'T-shirt': 0xe2d7c1,
    },
    rimColor: 0xffc67a,
    rimStrength: 0.58,
    emissiveColor: 0x422a14,
    emissiveIntensity: 0.16,
  },
  mara: {
    url: './models/char_michelle.glb',
    animUrl: './models/char_hvgirl.glb',
    filterPositionTracks: true,
    targetHeight: 1.68,
    kind: 'mixamo',
    rimColor: 0x7ae2f0,
    rimStrength: 0.56,
    emissiveColor: 0x163847,
    emissiveIntensity: 0.16,
  },
  jude: {
    url: './models/char_cesium_man.glb',
    targetHeight: 1.77,
    kind: 'cesium',
    tintAll: 0x6e85a6,
    rimColor: 0x89a8d6,
    rimStrength: 0.32,
  },
  cole: {
    url: './models/char_cesium_man.glb',
    targetHeight: 1.8,
    kind: 'cesium',
    tintAll: 0x9e6d55,
    rimColor: 0xd99b66,
    rimStrength: 0.3,
  },
  julian: {
    url: './models/char_cesium_man.glb',
    targetHeight: 1.81,
    kind: 'cesium',
    tintAll: 0x4a505e,
    rimColor: 0x9aaec7,
    rimStrength: 0.3,
  },
};

function findObjectByNames(
  root: THREE.Object3D,
  names: readonly string[],
): THREE.Object3D | null {
  for (const name of names) {
    const found = root.getObjectByName(name);
    if (found) return found;
  }
  return null;
}

function attachGlbFresnelRim(
  material: THREE.MeshStandardMaterial,
  rimColor: number,
  rimStrength: number,
): void {
  const rimUniforms = {
    uRimColor: { value: new THREE.Color(rimColor) },
    uRimStrength: { value: rimStrength },
  };
  material.userData.rimUniforms = rimUniforms;
  material.userData.baseRimStrength = rimStrength;
  material.customProgramCacheKey = () => 'glb_character_fresnel_rim_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniforms.uRimColor;
    shader.uniforms.uRimStrength = rimUniforms.uRimStrength;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRimColor;
uniform float uRimStrength;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `{
  vec3 cViewDir = normalize(vViewPosition);
  vec3 cNormal = normalize(normal);
  float cFresnel = pow(1.0 - clamp(abs(dot(cNormal, cViewDir)), 0.0, 1.0), 2.4);
  gl_FragColor.rgb += uRimColor * cFresnel * uRimStrength;
}
#include <dithering_fragment>`,
      );
  };
}

function cloneAndStyleRealMaterials(
  realModel: THREE.Group,
  spec: RealCharacterSpec,
  records: MaterialRecord[],
): void {
  const clonedMap = new Map<THREE.Material, THREE.Material>();

  const cloneOne = (orig: THREE.Material): THREE.Material => {
    const existing = clonedMap.get(orig);
    if (existing) return existing;

    const cloned = orig.clone();
    if (cloned instanceof THREE.MeshStandardMaterial) {
      const matName = cloned.name;
      if (spec.recolor && matName in spec.recolor) {
        cloned.color.setHex(spec.recolor[matName]);
        if (matName === 'belt') {
          cloned.roughness = Math.max(cloned.roughness, 0.55);
          cloned.metalness = Math.min(cloned.metalness, 0.25);
        }
      } else if (spec.tintAll !== undefined) {
        cloned.color.setHex(spec.tintAll);
      }

      if (spec.emissiveColor !== undefined) {
        cloned.emissive.setHex(spec.emissiveColor);
        cloned.emissiveIntensity = spec.emissiveIntensity ?? 0.15;
      }

      attachGlbFresnelRim(cloned, spec.rimColor, spec.rimStrength);
      cloned.needsUpdate = true;
    }

    clonedMap.set(orig, cloned);
    records.push({
      material: cloned,
      baseTransparent: cloned.transparent,
      baseOpacity: cloned.opacity ?? 1,
    });
    return cloned;
  };

  realModel.traverse((node) => {
    if (!(node as THREE.Mesh).isMesh) return;
    const mesh = node as THREE.Mesh;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(cloneOne);
    } else if (mesh.material) {
      mesh.material = cloneOne(mesh.material);
    }
  });
}

function applyOpacityToMaterialRecords(
  records: readonly MaterialRecord[],
  opacity: number,
): void {
  for (const record of records) {
    const mat = record.material;
    const nextOpacity = record.baseOpacity * opacity;
    const setOpacityFn = mat.userData.setOpacity as ((op: number) => void) | undefined;
    if (typeof setOpacityFn === 'function') {
      setOpacityFn(nextOpacity);
      continue;
    }

    const shouldBeTransparent = record.baseTransparent || opacity < 0.999;
    if (mat.transparent !== shouldBeTransparent) {
      mat.transparent = shouldBeTransparent;
      mat.needsUpdate = true;
    }
    mat.opacity = nextOpacity;
    mat.depthWrite = !shouldBeTransparent;
  }
}

function filterQuaternionOnlyClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  cloned.tracks = cloned.tracks.filter(
    (track) => track.name.endsWith('.quaternion') && !track.name.endsWith('.position'),
  );
  return cloned;
}

export function createCharacterRig(
  characterId: CharacterId,
  options?: CreateCharacterRigOptions,
): CharacterRig {
  const palette = CHARACTER_PALETTES[characterId];
  const materialRecords: MaterialRecord[] = [];
  const realMaterialRecords: MaterialRecord[] = [];
  const makeMat = createMaterialRecorder(materialRecords, palette.rimColor, palette.rimStrength);

  const root = new THREE.Group();
  root.name = `Character_${characterId}`;

  const fallback = new THREE.Group();
  fallback.name = 'ProceduralFallback';
  root.add(fallback);

  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.9, 0);
  hips.userData.baseY = 0.9;
  hips.userData.characterId = characterId;
  fallback.add(hips);

  const pelvisMat = makeMat({
    color: palette.pants,
    textureId: getPantsTexture(characterId),
    roughness: 0.85,
  });
  addMesh(hips, new THREE.BoxGeometry(palette.shoulderWidth * 0.74, 0.13, palette.chestDepth * 0.86), pelvisMat, [0, 0.02, 0]);

  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.075, 0);
  hips.add(torso);

  // Core torso ribcage + neck
  const coreMat = makeMat({ color: palette.shirt, roughness: 0.82 });
  const skinMat = makeMat({ color: palette.skin, roughness: 0.66 });
  addMesh(
    torso,
    new THREE.BoxGeometry(palette.shoulderWidth * 0.86, 0.42, palette.chestDepth * 0.9),
    coreMat,
    [0, 0.24, 0],
  );
  addMesh(torso, new THREE.CylinderGeometry(0.048, 0.056, 0.1, 10), skinMat, [0, 0.48, 0]);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.52, 0);
  head.rotation.order = 'YXZ';
  torso.add(head);

  buildHeadAndHair(head, characterId, palette, makeMat);

  const shoulderOffsetX = palette.shoulderWidth * 0.54;
  const { arm: leftArm, elbow: leftElbow } = buildArm('left', characterId, palette, shoulderOffsetX, makeMat);
  const { arm: rightArm, elbow: rightElbow } = buildArm('right', characterId, palette, -shoulderOffsetX, makeMat);
  torso.add(leftArm);
  torso.add(rightArm);

  const propAnchor = new THREE.Group();
  propAnchor.name = 'PropAnchor';
  propAnchor.position.set(0, -0.25, 0.042);
  rightElbow.add(propAnchor);

  if (options?.heldProp) {
    buildHeldProp(propAnchor, options.heldProp, makeMat);
  }

  const hipSocketX = 0.095;
  const { leg: leftLeg } = buildLeg('left', characterId, palette, hipSocketX, makeMat);
  const { leg: rightLeg } = buildLeg('right', characterId, palette, -hipSocketX, makeMat);
  hips.add(leftLeg);
  hips.add(rightLeg);

  buildOutfitDetails(
    characterId,
    palette,
    hips,
    torso,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    makeMat,
  );

  let currentGhostOpacity = options?.ghost ? 0.56 : 1;
  let disposed = false;

  const setGhostOpacity = (opacity: number): void => {
    const clamped = THREE.MathUtils.clamp(opacity, 0, 1);
    currentGhostOpacity = clamped;
    root.visible = clamped > 0.001;
    applyOpacityToMaterialRecords(materialRecords, clamped);
    applyOpacityToMaterialRecords(realMaterialRecords, clamped);
  };

  if (options?.ghost) {
    setGhostOpacity(0.56);
  }

  const rig: CharacterRig = {
    characterId,
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    propAnchor,
    pose: 'idle',
    lookTarget: null,
    setPose: (pose: CharacterPose): void => {
      rig.pose = pose;
    },
    setGhostOpacity,
    dispose: (): void => {
      if (disposed) return;
      disposed = true;

      const mixer = root.userData.mixer as THREE.AnimationMixer | undefined;
      const realModel = root.userData.realModel as THREE.Object3D | undefined;
      if (mixer) {
        mixer.stopAllAction();
        if (realModel) {
          mixer.uncacheRoot(realModel);
        }
      }

      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();

      // Dispose freshly allocated procedural geometries (fallback + held props).
      // Shared geometries inside RealCharacterModel belong to the loadRawGlb cache.
      for (const container of [fallback, propAnchor]) {
        container.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            geometries.add(obj.geometry);
            if (Array.isArray(obj.material)) {
              for (const mat of obj.material) materials.add(mat);
            } else {
              materials.add(obj.material);
            }
          }
        });
      }

      for (const record of materialRecords) {
        materials.add(record.material);
      }
      for (const record of realMaterialRecords) {
        materials.add(record.material);
      }

      for (const geom of geometries) {
        geom.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      materialRecords.length = 0;
      realMaterialRecords.length = 0;
    },
  };

  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    const spec = REAL_CHARACTER_SPECS[characterId];
    const assetPromise: Promise<[LoadedGlbAsset | null, LoadedGlbAsset | null]> = spec.animUrl
      ? Promise.all([loadRawGlb(spec.url), loadRawGlb(spec.animUrl)])
      : loadRawGlb(spec.url).then((asset) => [asset, null]);

    void assetPromise.then(([asset, animAsset]) => {
      if (disposed || !asset) return;

      const realModel = cloneGlbNormalized(asset, {
        targetHeight: spec.targetHeight,
        rotationY: 0,
        castShadow: true,
        receiveShadow: true,
      });
      realModel.name = 'RealCharacterModel';

      cloneAndStyleRealMaterials(realModel, spec, realMaterialRecords);
      applyOpacityToMaterialRecords(realMaterialRecords, currentGhostOpacity);

      const headBone = findObjectByNames(realModel, [
        'mixamorigHead',
        'mixamorig:Head',
        'Skeleton_neck_joint_2',
      ]);
      const spineBone = findObjectByNames(realModel, [
        'mixamorigSpine1',
        'mixamorig:Spine1',
        'mixamorigSpine',
        'mixamorig:Spine',
        'Skeleton_torso_joint_2',
      ]);
      const rightHandBone = findObjectByNames(realModel, [
        'mixamorigRightHand',
        'mixamorig:RightHand',
        'Skeleton_arm_joint_R__3_',
      ]);

      const mixer = new THREE.AnimationMixer(realModel);
      let idleAction: THREE.AnimationAction | null = null;
      let walkAction: THREE.AnimationAction | null = null;

      if (spec.kind === 'mixamo') {
        const sourceClips = animAsset?.animations ?? asset.animations;
        const rawIdle = sourceClips.find((c) => c.name === 'Idle') ?? sourceClips[0];
        const rawWalk = sourceClips.find((c) => c.name === 'Walking') ?? rawIdle;

        const idleClip = rawIdle
          ? spec.filterPositionTracks
            ? filterQuaternionOnlyClip(rawIdle)
            : rawIdle
          : null;
        const walkClip = rawWalk
          ? spec.filterPositionTracks
            ? filterQuaternionOnlyClip(rawWalk)
            : rawWalk
          : null;

        if (idleClip) {
          idleAction = mixer.clipAction(idleClip);
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.enabled = true;
          idleAction.setEffectiveWeight(1);
          idleAction.play();
        }
        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.enabled = true;
          walkAction.setEffectiveWeight(idleAction ? 0 : 1);
          walkAction.play();
        }
        mixer.update(0);
      } else {
        const walkClip =
          asset.animations.find((c) => c.name === 'Anim_0' || c.name === 'animation_0') ??
          asset.animations[0];
        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.enabled = true;
          walkAction.setEffectiveWeight(1);
          walkAction.time = 0.28;
          walkAction.paused = true;
          walkAction.play();
          mixer.update(0);
        }
      }

      root.userData.realModel = realModel;
      root.userData.mixer = mixer;
      root.userData.modelKind = spec.kind;
      root.userData.actions = { idle: idleAction, walk: walkAction };
      root.userData.walkBlend = 0;
      root.userData.headBone = headBone;
      root.userData.spineBone = spineBone;
      root.userData.rightHandBone = rightHandBone;
      root.userData.realMaterials = realMaterialRecords.map((r) => r.material);

      fallback.visible = false;
      root.add(realModel);

      if (options?.heldProp) {
        root.add(propAnchor);
        propAnchor.position.set(-0.22, 0.85, 0.14);
      }
    });
  }

  return rig;
}
