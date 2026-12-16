import * as THREE from 'three';
import type { Vec3 } from '../types';
import type { PhysicsWorld } from './WasmBridge';

export type CameraMode = 'follow' | 'dialogue' | 'moment_of_calm' | 'title' | 'viewfinder';

const DEFAULT_FOLLOW_DISTANCE = 4.15;
const DEFAULT_FOLLOW_HEIGHT = 2.15;
const DEFAULT_SHOULDER_OFFSET = 0.62;
const DEFAULT_LOOK_HEIGHT = 1.48;
const DEFAULT_PITCH = 0.16;
const MIN_PITCH = -0.22;
const MAX_PITCH = 0.58;

const VIEWFINDER_EYE_HEIGHT = 1.56;
const VIEWFINDER_LOOK_DISTANCE = 5.0;
const DEFAULT_VIEWFINDER_ZOOM = 1.0;
const MIN_VIEWFINDER_ZOOM = 0.85;
const MAX_VIEWFINDER_ZOOM = 2.4;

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
  private readonly tempOcclusion = new THREE.Vector3();

  private dialogueTarget: THREE.Vector3 | null = null;
  private dialoguePeytonPos = new THREE.Vector3();
  private dialogueMode: 'speaker' | 'wide' | null = null;

  private momentOfCalmState: { position: Vec3; lookAt: Vec3 } | null = null;

  private titleOrbitEnabled = false;
  private titleAnchor = new THREE.Vector3(0, 0, 0);
  private titleElapsed = 0;

  private initialized = false;

  private viewfinderActive = false;
  private viewfinderZoom = DEFAULT_VIEWFINDER_ZOOM;
  private physicsWorld: PhysicsWorld | null = null;

  private readonly baseFov: number;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.baseFov = camera.fov;
  }

  public getCameraYaw(): number {
    return this.yaw;
  }

  public getMode(): CameraMode {
    if (this.titleOrbitEnabled) return 'title';
    if (this.viewfinderActive) return 'viewfinder';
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

  public setPhysicsWorld(world: PhysicsWorld | null): void {
    this.physicsWorld = world;
  }

  public setViewfinderMode(active: boolean, zoom?: number): void {
    this.viewfinderActive = active;
    if (!active) {
      this.viewfinderZoom = DEFAULT_VIEWFINDER_ZOOM;
    } else if (zoom !== undefined) {
      this.viewfinderZoom = THREE.MathUtils.clamp(zoom, MIN_VIEWFINDER_ZOOM, MAX_VIEWFINDER_ZOOM);
    } else {
      this.viewfinderZoom = DEFAULT_VIEWFINDER_ZOOM;
    }
    this.syncViewfinderFov();
  }

  public adjustViewfinderZoom(delta: number): void {
    this.viewfinderZoom = THREE.MathUtils.clamp(
      this.viewfinderZoom + delta,
      MIN_VIEWFINDER_ZOOM,
      MAX_VIEWFINDER_ZOOM,
    );
    this.syncViewfinderFov();
  }

  public getViewfinderZoom(): number {
    return this.viewfinderZoom;
  }

  public getTargetFov(): number {
    return this.getMode() === 'viewfinder' ? this.baseFov / this.viewfinderZoom : this.baseFov;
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
    } else if (this.viewfinderActive) {
      this.computeViewfinderTargets(playerPos, elapsed);
      dampSpeed = 9.5;
    } else if (this.dialogueTarget && this.dialogueMode) {
      this.computeDialogueTargets(elapsed);
      dampSpeed = 5.4;
    } else {
      this.computeFollowTargets(playerPos, elapsed, this.desiredPos, this.desiredLookAt);
      this.applyFollowOcclusion(playerPos);
      dampSpeed = 8.2;
    }

    // Prevent camera from dipping below ground level
    if (this.desiredPos.y < 0.45) {
      this.desiredPos.y = 0.45;
    }

    this.syncViewfinderFov();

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

  private computeViewfinderTargets(playerPos: THREE.Vector3, elapsed: number): void {
    // First-person sketching view at Peyton's eye height, looking along yaw/pitch.
    this.tempForward.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );

    // Subtle handheld sketcher sway — a hand holding charcoal, not a tripod.
    const swayX = Math.sin(elapsed * 1.35) * 0.02;
    const swayY = Math.cos(elapsed * 1.05) * 0.014;
    const swayZ = Math.sin(elapsed * 0.9 + 0.6) * 0.012;

    this.desiredPos.set(
      playerPos.x + swayX,
      playerPos.y + VIEWFINDER_EYE_HEIGHT + swayY,
      playerPos.z + swayZ,
    );

    this.desiredLookAt
      .copy(this.desiredPos)
      .addScaledVector(this.tempForward, VIEWFINDER_LOOK_DISTANCE);
    // Drift the aim slightly for a living, human frame.
    this.desiredLookAt.x += Math.sin(elapsed * 0.8 + 1.2) * 0.012;
    this.desiredLookAt.y += Math.cos(elapsed * 0.65) * 0.01;
  }

  private applyFollowOcclusion(playerPos: THREE.Vector3): void {
    if (!this.physicsWorld) return;

    const ox = playerPos.x;
    const oy = playerPos.y + 1.45;
    const oz = playerPos.z;

    let fraction = 1.0;
    try {
      fraction = this.physicsWorld.raycast_camera(
        ox,
        oy,
        oz,
        this.desiredPos.x,
        this.desiredPos.y,
        this.desiredPos.z,
        0.28,
      );
    } catch {
      this.physicsWorld = null;
      return;
    }

    // 1.0 means unobstructed; anything lower means a wall blocks the camera.
    if (!Number.isFinite(fraction) || fraction >= 1.0) return;

    // Pull the camera inward along the ray from Peyton's head to the desired
    // position, keeping it just clear of the occluding wall.
    this.tempOcclusion.set(
      ox + (this.desiredPos.x - ox) * fraction,
      oy + (this.desiredPos.y - oy) * fraction,
      oz + (this.desiredPos.z - oz) * fraction,
    );
    this.desiredPos.copy(this.tempOcclusion);
  }

  private syncViewfinderFov(): void {
    const target = this.getTargetFov();
    if (Math.abs(this.camera.fov - target) > 0.0001) {
      this.camera.fov = target;
      this.camera.updateProjectionMatrix();
    }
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
