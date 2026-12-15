import * as THREE from 'three';
import type { Vec3 } from '../types';

export type CameraMode = 'follow' | 'dialogue' | 'moment_of_calm' | 'title';

const DEFAULT_FOLLOW_DISTANCE = 4.15;
const DEFAULT_FOLLOW_HEIGHT = 2.15;
const DEFAULT_SHOULDER_OFFSET = 0.62;
const DEFAULT_LOOK_HEIGHT = 1.48;
const DEFAULT_PITCH = 0.16;
const MIN_PITCH = -0.22;
const MAX_PITCH = 0.58;

export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;

  private yaw = 0;
  private pitch = DEFAULT_PITCH;

  private readonly currentPos = new THREE.Vector3(0, 2.2, 4.2);
  private readonly currentLookAt = new THREE.Vector3(0, 1.48, 0);
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();

  private readonly tempForward = new THREE.Vector3();
  private readonly tempRight = new THREE.Vector3();
  private readonly tempDir = new THREE.Vector3();
  private readonly tempMid = new THREE.Vector3();

  private dialogueTarget: THREE.Vector3 | null = null;
  private dialoguePeytonPos = new THREE.Vector3();
  private dialogueMode: 'speaker' | 'wide' | null = null;

  private momentOfCalmState: { position: Vec3; lookAt: Vec3 } | null = null;

  private titleOrbitEnabled = false;
  private titleAnchor = new THREE.Vector3(0, 0, 0);
  private titleElapsed = 0;

  private initialized = false;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public getCameraYaw(): number {
    return this.yaw;
  }

  public getMode(): CameraMode {
    if (this.titleOrbitEnabled) return 'title';
    if (this.momentOfCalmState) return 'moment_of_calm';
    if (this.dialogueTarget && this.dialogueMode) return 'dialogue';
    return 'follow';
  }

  public setYaw(yaw: number): void {
    this.yaw = yaw;
  }

  public orbitBy(deltaYaw: number, deltaPitch = 0): void {
    this.yaw += deltaYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + deltaPitch, MIN_PITCH, MAX_PITCH);
  }

  public snapToFollow(playerPos: THREE.Vector3, yaw?: number): void {
    if (yaw !== undefined) {
      this.yaw = yaw;
    }
    this.computeFollowTargets(playerPos, 0, this.currentPos, this.currentLookAt);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
    this.initialized = true;
  }

  public setDialogueFocus(
    targetPos: THREE.Vector3 | null,
    peytonPos: THREE.Vector3,
    mode: 'speaker' | 'wide' | null,
  ): void {
    if (!targetPos || !mode) {
      this.dialogueTarget = null;
      this.dialogueMode = null;
      return;
    }
    this.dialogueTarget = targetPos.clone();
    this.dialoguePeytonPos.copy(peytonPos);
    this.dialogueMode = mode;
  }

  public setMomentOfCalmCamera(camState: { position: Vec3; lookAt: Vec3 } | null): void {
    this.momentOfCalmState = camState;
  }

  public setTitleOrbit(enabled: boolean, anchor: Vec3, elapsed: number): void {
    this.titleOrbitEnabled = enabled;
    this.titleAnchor.set(anchor.x, anchor.y, anchor.z);
    this.titleElapsed = elapsed;
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    if (!this.initialized) {
      this.snapToFollow(playerPos);
      return;
    }

    let dampSpeed = 7.5;

    if (this.titleOrbitEnabled) {
      const t = this.titleElapsed > 0 ? this.titleElapsed : elapsed;
      const angle = t * 0.11 + 0.45;
      const radius = 6.9;
      const bob = Math.sin(t * 0.35) * 0.28;
      this.desiredPos.set(
        this.titleAnchor.x + Math.sin(angle) * radius,
        this.titleAnchor.y + 2.45 + bob,
        this.titleAnchor.z + Math.cos(angle) * radius,
      );
      this.desiredLookAt.set(
        this.titleAnchor.x,
        this.titleAnchor.y + 1.35 + Math.cos(t * 0.25) * 0.08,
        this.titleAnchor.z,
      );
      dampSpeed = 3.6;
    } else if (this.momentOfCalmState) {
      const { position, lookAt } = this.momentOfCalmState;
      this.desiredPos.set(position.x, position.y, position.z);
      this.desiredLookAt.set(lookAt.x, lookAt.y, lookAt.z);
      dampSpeed = 4.2;
    } else if (this.dialogueTarget && this.dialogueMode) {
      this.computeDialogueTargets(elapsed);
      dampSpeed = 5.4;
    } else {
      this.computeFollowTargets(playerPos, elapsed, this.desiredPos, this.desiredLookAt);
      dampSpeed = 8.2;
    }

    // Prevent camera from dipping below ground level
    if (this.desiredPos.y < 0.45) {
      this.desiredPos.y = 0.45;
    }

    const alpha = 1 - Math.exp(-dampSpeed * Math.min(dt, 0.1));
    this.currentPos.lerp(this.desiredPos, alpha);
    this.currentLookAt.lerp(this.desiredLookAt, alpha);

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }

  private computeFollowTargets(
    playerPos: THREE.Vector3,
    elapsed: number,
    outPos: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void {
    // Camera forward in XZ plane when looking from behind player
    this.tempForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.tempRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const horizDist = DEFAULT_FOLLOW_DISTANCE * Math.cos(this.pitch);
    const vertOffset = DEFAULT_FOLLOW_HEIGHT + DEFAULT_FOLLOW_DISTANCE * Math.sin(this.pitch) * 0.65;

    // Gentle Life-is-Strange style handheld breathing sway
    const swayX = Math.sin(elapsed * 1.05) * 0.022;
    const swayY = Math.cos(elapsed * 0.78) * 0.016;

    outPos
      .copy(playerPos)
      .addScaledVector(this.tempForward, -horizDist)
      .addScaledVector(this.tempRight, DEFAULT_SHOULDER_OFFSET + swayX);
    outPos.y = playerPos.y + vertOffset + swayY;

    outLookAt
      .copy(playerPos)
      .addScaledVector(this.tempRight, 0.28 + swayX * 0.35)
      .addScaledVector(this.tempForward, 1.15);
    outLookAt.y = playerPos.y + DEFAULT_LOOK_HEIGHT + swayY * 0.5;
  }

  private computeDialogueTargets(elapsed: number): void {
    if (!this.dialogueTarget) return;

    this.tempDir.subVectors(this.dialogueTarget, this.dialoguePeytonPos);
    this.tempDir.y = 0;

    const dist = this.tempDir.length();
    if (dist < 0.25) {
      // Self-dialogue or close object: fall back to current camera view direction
      this.tempDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      this.tempDir.divideScalar(dist);
    }

    // Right vector relative to axis from Peyton toward dialogue target
    this.tempRight.set(-this.tempDir.z, 0, this.tempDir.x);

    const breatheX = Math.sin(elapsed * 0.9) * 0.015;
    const breatheY = Math.cos(elapsed * 0.7) * 0.012;

    if (this.dialogueMode === 'wide') {
      this.tempMid.addVectors(this.dialoguePeytonPos, this.dialogueTarget).multiplyScalar(0.5);
      const framingDist = THREE.MathUtils.clamp(dist * 1.15 + 2.1, 3.0, 5.2);

      this.desiredPos
        .copy(this.tempMid)
        .addScaledVector(this.tempRight, framingDist)
        .addScaledVector(this.tempDir, -0.55);
      this.desiredPos.y = Math.max(this.dialoguePeytonPos.y, this.dialogueTarget.y) + 1.62 + breatheY;

      this.desiredLookAt.copy(this.tempMid);
      this.desiredLookAt.y = (this.dialoguePeytonPos.y + this.dialogueTarget.y) * 0.5 + 1.32;
      this.desiredLookAt.x += breatheX * 0.5;
      return;
    }

    // 'speaker' mode: intimate over-the-shoulder shot framing the speaker
    this.desiredPos
      .copy(this.dialoguePeytonPos)
      .addScaledVector(this.tempDir, -0.85)
      .addScaledVector(this.tempRight, 0.78 + breatheX);
    this.desiredPos.y = this.dialoguePeytonPos.y + 1.66 + breatheY;

    this.desiredLookAt
      .copy(this.dialogueTarget)
      .addScaledVector(this.tempRight, -0.08);
    this.desiredLookAt.y = this.dialogueTarget.y + 1.46;
  }
}
