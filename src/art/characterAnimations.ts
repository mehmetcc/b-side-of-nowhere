import * as THREE from 'three';
import type { CharacterRig } from '../types/scene';

interface JointTargets {
  hipsX: number;
  hipsY: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  leftArmX: number;
  leftArmY: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmY: number;
  rightArmZ: number;
  leftElbowX: number;
  rightElbowX: number;
  leftLegX: number;
  leftLegZ: number;
  rightLegX: number;
  rightLegZ: number;
  leftKneeX: number;
  rightKneeX: number;
}

interface BlinkState {
  nextBlinkAt: number;
  blinkStart: number;
  blinkDuration: number;
  blinkCount: number;
  lastElapsed: number;
}

const blinkStates = new WeakMap<CharacterRig, BlinkState>();
const _localLookTarget = new THREE.Vector3();
const _headLocalPos = new THREE.Vector3();
const _handLocalPos = new THREE.Vector3();
const _qRootWorld = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qParentInRoot = new THREE.Quaternion();
const _qParentInRootInv = new THREE.Quaternion();
const _qRootDelta = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');

interface RealRigActions {
  idle?: THREE.AnimationAction | null;
  walk?: THREE.AnimationAction | null;
}

function applyRootSpaceRotationDelta(
  bone: THREE.Object3D,
  root: THREE.Object3D,
  pitch: number,
  yaw: number,
  roll = 0,
): void {
  if (
    Math.abs(pitch) < 1e-5 &&
    Math.abs(yaw) < 1e-5 &&
    Math.abs(roll) < 1e-5
  ) {
    return;
  }
  const parent = bone.parent;
  if (!parent) return;

  root.getWorldQuaternion(_qRootWorld);
  parent.getWorldQuaternion(_qParentWorld);
  _qParentInRoot.copy(_qRootWorld).invert().multiply(_qParentWorld);
  _qParentInRootInv.copy(_qParentInRoot).invert();

  _eulerTmp.set(pitch, yaw, roll, 'YXZ');
  _qRootDelta.setFromEuler(_eulerTmp);

  _qLocalDelta.copy(_qParentInRootInv).multiply(_qRootDelta).multiply(_qParentInRoot);
  bone.quaternion.premultiply(_qLocalDelta);
}

function updateRealCharacterAnimation(
  rig: CharacterRig,
  safeDt: number,
  elapsed: number,
  moveSpeed: number | undefined,
  seedOffset: number,
): void {
  const userData = rig.root.userData;
  const mixer = userData.mixer as THREE.AnimationMixer;
  const modelKind = userData.modelKind as 'mixamo' | 'cesium' | undefined;
  const actions = (userData.actions ?? {}) as RealRigActions;
  const isWalking = rig.pose === 'walk' && (moveSpeed === undefined || moveSpeed > 0.05);

  if (modelKind === 'cesium') {
    const walkAction = actions.walk;
    if (walkAction) {
      walkAction.enabled = true;
      walkAction.setEffectiveWeight(1);
      if (isWalking) {
        walkAction.paused = false;
        walkAction.setEffectiveTimeScale(
          THREE.MathUtils.clamp((moveSpeed ?? 1.8) / 1.8, 0.7, 1.55),
        );
      } else {
        walkAction.paused = true;
        const duration = walkAction.getClip().duration;
        const standFrame = Math.min(0.28, duration * 0.5);
        if (duration > 1e-4) {
          const wrapped = ((walkAction.time % duration) + duration) % duration;
          const target = wrapped > standFrame + duration * 0.5 ? standFrame + duration : standFrame;
          const damped = damp(wrapped, target, 7.5, safeDt);
          walkAction.time = damped >= duration ? damped - duration : damped;
        } else {
          walkAction.time = 0;
        }
      }
    }
  } else {
    const idleAction = actions.idle;
    const walkAction = actions.walk;
    const prevBlend = typeof userData.walkBlend === 'number' ? userData.walkBlend : 0;
    const nextBlend = damp(prevBlend, isWalking ? 1 : 0, 8.5, safeDt);
    userData.walkBlend = nextBlend;

    if (idleAction && walkAction) {
      idleAction.enabled = true;
      walkAction.enabled = true;
      idleAction.setEffectiveWeight(1 - nextBlend);
      walkAction.setEffectiveWeight(nextBlend);
      walkAction.setEffectiveTimeScale(
        THREE.MathUtils.clamp((moveSpeed ?? 1.8) / 1.8, 0.65, 1.6),
      );
    } else if (idleAction) {
      idleAction.enabled = true;
      idleAction.setEffectiveWeight(1);
    } else if (walkAction) {
      walkAction.enabled = true;
      walkAction.setEffectiveWeight(1);
    }
  }

  mixer.update(safeDt);
  rig.root.updateMatrixWorld(true);

  const t = elapsed + seedOffset;
  const isJulian = rig.characterId === 'julian';
  const isEthereal = rig.characterId === 'mara' || rig.characterId === 'elena';
  const breathFreq = isEthereal ? 1.45 : isJulian ? 1.35 : 1.75;
  const breathWave = Math.sin(t * breathFreq);
  const postureRigidity = isJulian ? 0.42 : 1.0;

  const spineBone = userData.spineBone as THREE.Object3D | null | undefined;
  if (spineBone) {
    let spinePitch = breathWave * 0.018 * postureRigidity;
    let spineYaw = Math.sin(t * 0.68) * 0.024 * postureRigidity;
    let spineRoll = Math.cos(t * 0.52) * 0.014 * postureRigidity;

    if (rig.pose === 'emotional_slump') {
      spinePitch += 0.22;
      spineRoll += 0.03;
    } else if (rig.pose === 'talk') {
      spinePitch += 0.035 + Math.sin(t * 2.4) * 0.018 * postureRigidity;
      spineYaw += Math.sin(t * 1.25) * 0.055 * postureRigidity;
    } else if (rig.pose === 'guitar_play') {
      spinePitch += 0.06 + Math.sin(t * 3.8) * 0.025;
      spineYaw += Math.sin(t * 1.9) * 0.04;
    } else if (rig.pose === 'rewind_hold') {
      spinePitch += 0.08;
    }

    applyRootSpaceRotationDelta(spineBone, rig.root, spinePitch, spineYaw, spineRoll);
    spineBone.updateMatrixWorld(true);
  }

  const headBone = userData.headBone as THREE.Object3D | null | undefined;
  if (headBone) {
    let idleHeadPitch = breathWave * 0.02 * postureRigidity;
    let idleHeadYaw = Math.sin(t * 0.43) * 0.04 * postureRigidity;
    let idleHeadRoll = Math.cos(t * 0.51) * 0.02 * postureRigidity;

    if (rig.pose === 'emotional_slump') {
      idleHeadPitch += 0.22;
      idleHeadRoll += 0.04;
    } else if (rig.pose === 'talk') {
      idleHeadPitch += Math.sin(t * 2.8) * 0.04 * postureRigidity;
      idleHeadYaw += Math.sin(t * 1.35) * 0.065 * postureRigidity;
    } else if (rig.pose === 'guitar_play') {
      idleHeadPitch += 0.08 + Math.sin(t * 5.25) * 0.04;
    } else if (rig.pose === 'rewind_hold') {
      idleHeadPitch += 0.16;
    }

    let desiredPitch = idleHeadPitch;
    let desiredYaw = idleHeadYaw;

    if (rig.lookTarget !== null) {
      headBone.getWorldPosition(_headLocalPos);
      rig.root.worldToLocal(_headLocalPos);
      _localLookTarget.copy(rig.lookTarget);
      rig.root.worldToLocal(_localLookTarget);

      const dx = _localLookTarget.x - _headLocalPos.x;
      const dy = _localLookTarget.y - _headLocalPos.y;
      const dz = _localLookTarget.z - _headLocalPos.z;
      const horiz = Math.hypot(dx, dz);

      if (horiz > 0.05 && dz / horiz > -0.25) {
        const lookYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.72, 0.72);
        const lookPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.36, 0.34);
        desiredYaw = lookYaw + idleHeadYaw * 0.25;
        desiredPitch = lookPitch + idleHeadPitch * 0.25;
      }
    }

    const curYaw = typeof userData.headLookYaw === 'number' ? userData.headLookYaw : 0;
    const curPitch = typeof userData.headLookPitch === 'number' ? userData.headLookPitch : 0;
    const curRoll = typeof userData.headLookRoll === 'number' ? userData.headLookRoll : 0;

    const nextYaw = damp(curYaw, desiredYaw, 7.5, safeDt);
    const nextPitch = damp(curPitch, desiredPitch, 7.5, safeDt);
    const nextRoll = damp(curRoll, idleHeadRoll, 7.5, safeDt);

    userData.headLookYaw = nextYaw;
    userData.headLookPitch = nextPitch;
    userData.headLookRoll = nextRoll;

    applyRootSpaceRotationDelta(headBone, rig.root, nextPitch, nextYaw, nextRoll);
  }

  const rightHandBone = userData.rightHandBone as THREE.Object3D | null | undefined;
  if (rightHandBone && rig.propAnchor.parent === rig.root) {
    rightHandBone.getWorldPosition(_handLocalPos);
    rig.root.worldToLocal(_handLocalPos);
    rig.propAnchor.position.copy(_handLocalPos);
  }

  if (isEthereal && Array.isArray(userData.realMaterials)) {
    const shimmer = 0.9 + Math.sin(t * 2.1) * 0.16;
    for (const mat of userData.realMaterials as THREE.Material[]) {
      const uniforms = mat.userData.rimUniforms as { uRimStrength?: { value: number } } | undefined;
      const baseStrength = mat.userData.baseRimStrength as number | undefined;
      if (uniforms?.uRimStrength && typeof baseStrength === 'number') {
        uniforms.uRimStrength.value = baseStrength * shimmer;
      }
    }
  }
}

function hashUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function getCharacterSeed(rig: CharacterRig, seedOffset: number): number {
  let acc = seedOffset * 13.37;
  for (let i = 0; i < rig.characterId.length; i += 1) {
    acc += rig.characterId.charCodeAt(i) * (i + 1) * 0.73;
  }
  return acc;
}

function computeBlinkFactor(rig: CharacterRig, elapsed: number, seedOffset: number): number {
  const baseSeed = getCharacterSeed(rig, seedOffset);
  let state = blinkStates.get(rig);

  if (!state) {
    const initialDelay = 1.1 + hashUnit(baseSeed + 1.9) * 3.1;
    state = {
      nextBlinkAt: elapsed + initialDelay,
      blinkStart: -10,
      blinkDuration: 0.17,
      blinkCount: 0,
      lastElapsed: elapsed,
    };
    blinkStates.set(rig, state);
  }

  // Handle timeline jumps backwards (e.g., rewind or reset)
  if (elapsed < state.lastElapsed - 0.25) {
    state.blinkStart = -10;
    state.nextBlinkAt = elapsed + 1.4 + hashUnit(baseSeed + elapsed) * 2.4;
  }
  state.lastElapsed = elapsed;

  if (elapsed >= state.nextBlinkAt) {
    state.blinkCount += 1;
    state.blinkStart = elapsed;
    const durRand = hashUnit(baseSeed + state.blinkCount * 7.13);
    const intervalRand = hashUnit(baseSeed + state.blinkCount * 19.47);
    const doubleRand = hashUnit(baseSeed + state.blinkCount * 31.11);

    state.blinkDuration = rig.pose === 'emotional_slump' ? 0.21 + durRand * 0.05 : 0.15 + durRand * 0.05;
    // Occasional natural quick double-blink (~14%), otherwise 3.2 - 5.5 seconds
    const isDouble = doubleRand < 0.14 && state.blinkCount % 2 === 1;
    state.nextBlinkAt = elapsed + (isDouble ? 0.32 : 3.2 + intervalRand * 2.3);
  }

  const blinkElapsed = elapsed - state.blinkStart;
  if (blinkElapsed < 0 || blinkElapsed >= state.blinkDuration) {
    return 0;
  }

  const u = blinkElapsed / state.blinkDuration;
  // Biological blink curve: swift close (0..0.34), brief hold (0.34..0.48), softer open (0.48..1)
  if (u < 0.34) {
    return Math.sin((u / 0.34) * (Math.PI * 0.5));
  }
  if (u < 0.48) {
    return 1;
  }
  const openU = (u - 0.48) / 0.52;
  return Math.cos(openU * (Math.PI * 0.5));
}

function applyEyeBlink(rig: CharacterRig, elapsed: number, seedOffset: number): void {
  const blink = computeBlinkFactor(rig, elapsed, seedOffset);

  const leftEyelid = rig.head.getObjectByName('LeftEyelid');
  const rightEyelid = rig.head.getObjectByName('RightEyelid');
  if (leftEyelid || rightEyelid) {
    for (const lid of [leftEyelid, rightEyelid]) {
      if (!lid) continue;
      const openScaleY = typeof lid.userData.openScaleY === 'number' ? lid.userData.openScaleY : 0.08;
      const closedScaleY = typeof lid.userData.closedScaleY === 'number' ? lid.userData.closedScaleY : 1.08;
      lid.scale.y = THREE.MathUtils.lerp(openScaleY, closedScaleY, blink);
    }
    return;
  }

  // Fallback if a rig uses scaleY eye meshes directly
  const leftEye = rig.head.getObjectByName('LeftEye');
  const rightEye = rig.head.getObjectByName('RightEye');
  const eyeScaleY = THREE.MathUtils.lerp(1, 0.08, blink);
  if (leftEye) leftEye.scale.y = eyeScaleY;
  if (rightEye) rightEye.scale.y = eyeScaleY;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function dampEuler(
  obj: THREE.Object3D,
  tx: number,
  ty: number,
  tz: number,
  lambda: number,
  dt: number,
): void {
  obj.rotation.x = damp(obj.rotation.x, tx, lambda, dt);
  obj.rotation.y = damp(obj.rotation.y, ty, lambda, dt);
  obj.rotation.z = damp(obj.rotation.z, tz, lambda, dt);
}

export function updateCharacterRigAnimation(
  rig: CharacterRig,
  dt: number,
  elapsed: number,
  moveSpeed?: number,
  seedOffset = 0,
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.1);
  if (safeDt <= 0) return;

  if (rig.root.userData.mixer) {
    updateRealCharacterAnimation(rig, safeDt, elapsed, moveSpeed, seedOffset);
    return;
  }

  const t = elapsed + seedOffset;
  const baseHipsY = typeof rig.hips.userData.baseY === 'number' ? rig.hips.userData.baseY : 0.9;
  const isJulian = rig.characterId === 'julian';
  const isEthereal = rig.characterId === 'mara' || rig.characterId === 'elena';

  const breathFreq = isEthereal ? 1.45 : isJulian ? 1.35 : 1.75;
  const breathWave = Math.sin(t * breathFreq);
  const breathCounter = Math.sin(t * breathFreq - 0.55);
  const idleSway = Math.sin(t * 0.72);
  const weightShift = Math.sin(t * 0.48) * 0.72 + Math.sin(t * 0.27 + 1.3) * 0.28;

  const postureRigidity = isJulian ? 0.42 : 1.0;

  const targets: JointTargets = {
    hipsX: 0,
    hipsY: baseHipsY + breathWave * 0.008 * postureRigidity,
    hipsRotX: 0,
    hipsRotY: idleSway * 0.026 * postureRigidity,
    hipsRotZ: Math.cos(t * 0.65) * 0.012 * postureRigidity,
    torsoRotX: (isJulian ? -0.022 : 0.02) + breathCounter * 0.016,
    torsoRotY: -idleSway * 0.02 * postureRigidity,
    torsoRotZ: -Math.cos(t * 0.65) * 0.01 * postureRigidity,
    headRotX: breathCounter * 0.02,
    headRotY: Math.sin(t * 0.43) * 0.038 * postureRigidity,
    headRotZ: Math.cos(t * 0.51) * 0.02 * postureRigidity,
    leftArmX: -0.04 + breathWave * 0.02 * postureRigidity,
    leftArmY: 0.04,
    leftArmZ: (isJulian ? 0.055 : 0.095) + breathWave * 0.014,
    rightArmX: -0.04 - breathWave * 0.02 * postureRigidity,
    rightArmY: -0.04,
    rightArmZ: -(isJulian ? 0.055 : 0.095) - breathWave * 0.014,
    leftElbowX: (isJulian ? -0.07 : -0.15) + breathCounter * 0.018 * postureRigidity,
    rightElbowX: (isJulian ? -0.07 : -0.15) - breathCounter * 0.018 * postureRigidity,
    leftLegX: 0,
    leftLegZ: isJulian ? 0.02 : 0.035,
    rightLegX: 0,
    rightLegZ: isJulian ? -0.02 : -0.035,
    leftKneeX: 0.03,
    rightKneeX: 0.03,
  };

  switch (rig.pose) {
    case 'idle': {
      // Subtle organic weight shifting between left and right foot + breathing warmth
      const shiftAmount = weightShift * postureRigidity;
      targets.hipsX = shiftAmount * 0.017;
      targets.hipsY = baseHipsY + breathWave * (isEthereal ? 0.011 : 0.0085) - Math.abs(shiftAmount) * 0.004;
      targets.hipsRotZ = shiftAmount * 0.022 + Math.cos(t * 0.65) * 0.008 * postureRigidity;
      targets.torsoRotZ = -shiftAmount * 0.018 - Math.cos(t * 0.65) * 0.007 * postureRigidity;
      targets.torsoRotX = (isJulian ? -0.02 : 0.022) + breathCounter * 0.019;

      // Unloaded leg softens slightly at the knee & hip
      targets.leftLegX = -Math.max(0, -shiftAmount) * 0.034;
      targets.rightLegX = -Math.max(0, shiftAmount) * 0.034;
      targets.leftKneeX = 0.03 + Math.max(0, -shiftAmount) * 0.068;
      targets.rightKneeX = 0.03 + Math.max(0, shiftAmount) * 0.068;

      targets.headRotY = (Math.sin(t * 0.43) * 0.038 + Math.sin(t * 0.21 + 0.9) * 0.024) * postureRigidity;
      targets.headRotZ = (Math.cos(t * 0.51) * 0.018 - shiftAmount * 0.014) * postureRigidity;
      break;
    }

    case 'walk': {
      const effectiveSpeed = moveSpeed ?? 1.8;
      if (effectiveSpeed > 0.02) {
        const speedScale = THREE.MathUtils.clamp(effectiveSpeed / 1.8, 0.35, 1.85);
        const stride = THREE.MathUtils.clamp(effectiveSpeed / 1.45, 0.25, 1.15);
        const walkPhase = t * 7.2 * speedScale;
        const swing = Math.sin(walkPhase);
        const cosSwing = Math.cos(walkPhase);
        const bounce = Math.abs(swing);
        const armSwingScale = isJulian ? 0.28 : 0.44;

        targets.hipsY = baseHipsY + bounce * 0.034 * stride - 0.014 * stride;
        targets.hipsRotY = cosSwing * 0.055 * stride * postureRigidity;
        targets.hipsRotZ = swing * 0.022 * stride * postureRigidity;

        targets.torsoRotX = (isJulian ? 0.025 : 0.065) * stride;
        targets.torsoRotY = -cosSwing * 0.05 * stride * postureRigidity;
        targets.torsoRotZ = -swing * 0.018 * stride * postureRigidity;

        targets.leftLegX = swing * 0.54 * stride;
        targets.rightLegX = -swing * 0.54 * stride;
        targets.leftLegZ = 0.02;
        targets.rightLegZ = -0.02;

        targets.leftKneeX = Math.max(0, -cosSwing) * 0.62 * stride + 0.08;
        targets.rightKneeX = Math.max(0, cosSwing) * 0.62 * stride + 0.08;

        targets.leftArmX = -swing * armSwingScale * stride - 0.05;
        targets.rightArmX = swing * armSwingScale * stride - 0.05;
        targets.leftArmZ = isJulian ? 0.06 : 0.09;
        targets.rightArmZ = isJulian ? -0.06 : -0.09;

        targets.leftElbowX = -0.18 - Math.max(0, swing) * 0.24 * stride;
        targets.rightElbowX = -0.18 - Math.max(0, -swing) * 0.24 * stride;

        targets.headRotX = -0.02 + bounce * 0.018 * stride;
        targets.headRotY = cosSwing * 0.02 * stride;
      }
      break;
    }

    case 'talk': {
      const gestureA = Math.sin(t * 3.1);
      const gestureB = Math.cos(t * 2.25);
      const gestureC = Math.sin(t * 2.4 + 1.1);

      targets.hipsY = baseHipsY + breathWave * 0.008;
      targets.hipsRotY = Math.sin(t * 0.85) * 0.04 * postureRigidity;
      targets.torsoRotX = (isJulian ? 0.01 : 0.05) + breathCounter * 0.016;
      targets.torsoRotY = Math.sin(t * 1.15) * 0.055 * postureRigidity;

      targets.rightArmX = -0.44 + gestureA * 0.14 * postureRigidity;
      targets.rightArmY = 0.18;
      targets.rightArmZ = -0.16 + gestureB * 0.06 * postureRigidity;
      targets.rightElbowX = -0.88 + gestureB * 0.2 * postureRigidity;

      targets.leftArmX = -0.26 + gestureC * 0.1 * postureRigidity;
      targets.leftArmY = -0.12;
      targets.leftArmZ = 0.14 + gestureC * 0.05 * postureRigidity;
      targets.leftElbowX = -0.62 - gestureA * 0.14 * postureRigidity;

      targets.headRotX = 0.02 + Math.sin(t * 2.8) * 0.045;
      targets.headRotY = Math.sin(t * 1.35) * 0.07;
      targets.headRotZ = Math.cos(t * 1.7) * 0.045 * postureRigidity;
      break;
    }

    case 'sit': {
      targets.hipsY = baseHipsY - 0.39 + breathWave * 0.005;
      targets.hipsRotX = -0.04;
      targets.hipsRotY = 0;
      targets.hipsRotZ = 0;

      targets.torsoRotX = (isJulian ? 0.01 : 0.06) + breathCounter * 0.015;
      targets.torsoRotY = Math.sin(t * 0.55) * 0.025 * postureRigidity;

      targets.leftLegX = -1.42;
      targets.rightLegX = -1.39;
      targets.leftLegZ = 0.06;
      targets.rightLegZ = -0.06;
      targets.leftKneeX = 1.38;
      targets.rightKneeX = 1.36;

      targets.leftArmX = -0.34 + breathWave * 0.015;
      targets.leftArmY = -0.12;
      targets.leftArmZ = 0.06;
      targets.leftElbowX = -0.78;

      targets.rightArmX = -0.34 + breathWave * 0.015;
      targets.rightArmY = 0.12;
      targets.rightArmZ = -0.06;
      targets.rightElbowX = -0.78;

      targets.headRotX = 0.03 + breathCounter * 0.02;
      break;
    }

    case 'guitar_play': {
      const groove = Math.sin(t * 3.8);
      const chordShift = Math.sin(t * 2.6);
      const strum = Math.sin(t * 10.5);

      targets.hipsY = baseHipsY - 0.028 + Math.abs(groove) * 0.012;
      targets.hipsRotY = 0.08 + groove * 0.035;
      targets.hipsRotZ = groove * 0.022;

      targets.torsoRotX = 0.09 + groove * 0.028;
      targets.torsoRotY = 0.12 + Math.sin(t * 1.9) * 0.045;
      targets.torsoRotZ = -groove * 0.02;

      // Left arm reaches out to support guitar neck / fretboard
      targets.leftArmX = -0.58 + chordShift * 0.04;
      targets.leftArmY = 0.28;
      targets.leftArmZ = 0.22;
      targets.leftElbowX = -1.05 + chordShift * 0.09;

      // Right arm strums across torso center
      targets.rightArmX = -0.36 + strum * 0.05;
      targets.rightArmY = -0.32;
      targets.rightArmZ = -0.12;
      targets.rightElbowX = -1.14 + strum * 0.19;

      targets.leftLegX = -0.06;
      targets.rightLegX = 0.04;
      targets.leftLegZ = 0.085;
      targets.rightLegZ = -0.085;
      targets.leftKneeX = 0.1;
      targets.rightKneeX = 0.08;

      targets.headRotX = 0.14 + Math.sin(t * 5.25) * 0.05;
      targets.headRotY = 0.12 + groove * 0.04;
      targets.headRotZ = 0.05;
      break;
    }

    case 'emotional_slump': {
      const heavyBreath = Math.sin(t * 1.05);
      targets.hipsY = baseHipsY - 0.048 + heavyBreath * 0.006;
      targets.hipsRotX = 0.06;
      targets.hipsRotY = 0;

      targets.torsoRotX = 0.27 + heavyBreath * 0.022;
      targets.torsoRotY = Math.sin(t * 0.4) * 0.018;
      targets.torsoRotZ = 0.02;

      targets.leftArmX = 0.08 + heavyBreath * 0.012;
      targets.leftArmY = -0.06;
      targets.leftArmZ = 0.04;
      targets.leftElbowX = -0.24;

      targets.rightArmX = 0.08 + heavyBreath * 0.012;
      targets.rightArmY = 0.06;
      targets.rightArmZ = -0.04;
      targets.rightElbowX = -0.24;

      targets.leftLegX = -0.08;
      targets.rightLegX = -0.04;
      targets.leftKneeX = 0.14;
      targets.rightKneeX = 0.1;

      targets.headRotX = 0.34 + heavyBreath * 0.028;
      targets.headRotY = -0.04;
      targets.headRotZ = 0.06;
      break;
    }

    case 'rewind_hold': {
      const pulse = Math.sin(t * 2.4);
      targets.hipsY = baseHipsY - 0.01 + breathWave * 0.005;
      targets.hipsRotY = -0.06;

      targets.torsoRotX = 0.11 + pulse * 0.012;
      targets.torsoRotY = 0.06;

      // Right hand lifts Walkman / tape in front of chest
      targets.rightArmX = -0.52 + pulse * 0.015;
      targets.rightArmY = 0.32;
      targets.rightArmZ = -0.08;
      targets.rightElbowX = -1.26;

      // Left hand hovers near tape/headphones to press rewind
      targets.leftArmX = -0.46 - pulse * 0.018;
      targets.leftArmY = -0.26;
      targets.leftArmZ = 0.08;
      targets.leftElbowX = -0.98 + Math.sin(t * 5.2) * 0.03;

      targets.leftLegX = -0.04;
      targets.rightLegX = 0.03;
      targets.leftKneeX = 0.08;
      targets.rightKneeX = 0.05;

      targets.headRotX = 0.23 + pulse * 0.015;
      targets.headRotY = -0.06;
      targets.headRotZ = -0.03;
      break;
    }
  }

  // Smoothly apply body & limb joint targets
  const bodyLambda = rig.pose === 'walk' ? 10 : 7.5;
  const limbLambda = rig.pose === 'guitar_play' ? 13 : rig.pose === 'walk' ? 11 : 8.5;

  rig.hips.position.x = damp(rig.hips.position.x, targets.hipsX, bodyLambda, safeDt);
  rig.hips.position.y = damp(rig.hips.position.y, targets.hipsY, bodyLambda, safeDt);
  dampEuler(rig.hips, targets.hipsRotX, targets.hipsRotY, targets.hipsRotZ, bodyLambda, safeDt);
  dampEuler(rig.torso, targets.torsoRotX, targets.torsoRotY, targets.torsoRotZ, bodyLambda, safeDt);

  // Subtle ribcage breathing warmth
  const chestExpand = rig.pose === 'walk' ? 0.005 : 0.014;
  rig.torso.scale.x = damp(rig.torso.scale.x, 1 + breathWave * chestExpand * 0.75, 6, safeDt);
  rig.torso.scale.y = damp(rig.torso.scale.y, 1 + breathWave * chestExpand * 0.45, 6, safeDt);
  rig.torso.scale.z = damp(rig.torso.scale.z, 1 + breathWave * chestExpand, 6, safeDt);

  dampEuler(rig.leftArm, targets.leftArmX, targets.leftArmY, targets.leftArmZ, limbLambda, safeDt);
  dampEuler(rig.rightArm, targets.rightArmX, targets.rightArmY, targets.rightArmZ, limbLambda, safeDt);

  const leftElbow = rig.leftArm.getObjectByName('LeftElbow');
  const rightElbow = rig.rightArm.getObjectByName('RightElbow');
  if (leftElbow) leftElbow.rotation.x = damp(leftElbow.rotation.x, targets.leftElbowX, limbLambda, safeDt);
  if (rightElbow) rightElbow.rotation.x = damp(rightElbow.rotation.x, targets.rightElbowX, limbLambda, safeDt);

  dampEuler(rig.leftLeg, targets.leftLegX, 0, targets.leftLegZ, limbLambda, safeDt);
  dampEuler(rig.rightLeg, targets.rightLegX, 0, targets.rightLegZ, limbLambda, safeDt);

  const leftKnee = rig.leftLeg.getObjectByName('LeftKnee');
  const rightKnee = rig.rightLeg.getObjectByName('RightKnee');
  if (leftKnee) leftKnee.rotation.x = damp(leftKnee.rotation.x, targets.leftKneeX, limbLambda, safeDt);
  if (rightKnee) rightKnee.rotation.x = damp(rightKnee.rotation.x, targets.rightKneeX, limbLambda, safeDt);

  // Head tracking toward rig.lookTarget when set
  rig.head.rotation.order = 'YXZ';
  let desiredHeadX = targets.headRotX;
  let desiredHeadY = targets.headRotY;
  const desiredHeadZ = targets.headRotZ;

  if (rig.lookTarget !== null) {
    rig.root.updateMatrixWorld(true);
    _localLookTarget.copy(rig.lookTarget);
    rig.torso.worldToLocal(_localLookTarget);

    const dx = _localLookTarget.x - rig.head.position.x;
    const dy = _localLookTarget.y - (rig.head.position.y + 0.11);
    const dz = _localLookTarget.z - rig.head.position.z;
    const horiz = Math.hypot(dx, dz);

    if (horiz > 0.05 && dz / horiz > -0.25) {
      const lookYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.85, 0.85);
      const lookPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.45, 0.42);
      desiredHeadY = lookYaw + targets.headRotY * 0.22;
      desiredHeadX = lookPitch + targets.headRotX * 0.28;
    }
  }

  dampEuler(rig.head, desiredHeadX, desiredHeadY, desiredHeadZ, 7.5, safeDt);
  applyEyeBlink(rig, elapsed, seedOffset);
}
