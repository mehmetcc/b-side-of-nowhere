import * as THREE from 'three';
import type { CharacterRig } from '../types/scene';

interface JointTargets {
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

const _localLookTarget = new THREE.Vector3();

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

  const t = elapsed + seedOffset;
  const baseHipsY = typeof rig.hips.userData.baseY === 'number' ? rig.hips.userData.baseY : 0.9;
  const isJulian = rig.characterId === 'julian';
  const isEthereal = rig.characterId === 'mara' || rig.characterId === 'elena';

  const breathFreq = isEthereal ? 1.45 : isJulian ? 1.35 : 1.75;
  const breathWave = Math.sin(t * breathFreq);
  const breathCounter = Math.sin(t * breathFreq - 0.55);
  const idleSway = Math.sin(t * 0.72);

  const postureRigidity = isJulian ? 0.35 : 1.0;

  const targets: JointTargets = {
    hipsY: baseHipsY + breathWave * 0.007 * postureRigidity,
    hipsRotX: 0,
    hipsRotY: idleSway * 0.024 * postureRigidity,
    hipsRotZ: Math.cos(t * 0.65) * 0.012 * postureRigidity,
    torsoRotX: (isJulian ? -0.025 : 0.02) + breathCounter * 0.014,
    torsoRotY: -idleSway * 0.018 * postureRigidity,
    torsoRotZ: -Math.cos(t * 0.65) * 0.01 * postureRigidity,
    headRotX: breathCounter * 0.018,
    headRotY: Math.sin(t * 0.43) * 0.035 * postureRigidity,
    headRotZ: Math.cos(t * 0.51) * 0.018 * postureRigidity,
    leftArmX: -0.04 + breathWave * 0.018 * postureRigidity,
    leftArmY: 0.04,
    leftArmZ: (isJulian ? 0.055 : 0.095) + breathWave * 0.012,
    rightArmX: -0.04 - breathWave * 0.018 * postureRigidity,
    rightArmY: -0.04,
    rightArmZ: -(isJulian ? 0.055 : 0.095) - breathWave * 0.012,
    leftElbowX: isJulian ? -0.07 : -0.14,
    rightElbowX: isJulian ? -0.07 : -0.14,
    leftLegX: 0,
    leftLegZ: isJulian ? 0.02 : 0.035,
    rightLegX: 0,
    rightLegZ: isJulian ? -0.02 : -0.035,
    leftKneeX: 0.03,
    rightKneeX: 0.03,
  };

  switch (rig.pose) {
    case 'idle': {
      if (isEthereal) {
        targets.hipsY = baseHipsY + Math.sin(t * 1.45) * 0.011;
      }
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

  rig.hips.position.y = damp(rig.hips.position.y, targets.hipsY, bodyLambda, safeDt);
  dampEuler(rig.hips, targets.hipsRotX, targets.hipsRotY, targets.hipsRotZ, bodyLambda, safeDt);
  dampEuler(rig.torso, targets.torsoRotX, targets.torsoRotY, targets.torsoRotZ, bodyLambda, safeDt);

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
}
